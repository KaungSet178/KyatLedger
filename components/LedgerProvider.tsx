'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, testConnection } from '@/lib/firebase';
import { handleFirestoreError, OperationType } from '@/lib/firestore-errors';
import {
  CategoryCap,
  CategoryItem,
  MonthlyReportComputed,
  MonthlyReportSnapshot,
  ToastMessage,
  Transaction,
  TransactionType,
  UserSettings,
  WeekBucket,
} from '@/lib/types';
import {
  CATEGORY_PALETTE,
  DEFAULT_CATEGORY_CAP_SUGGESTIONS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  buildSampleMMKDataset,
  computeMonthlyReport,
  findWeekIndexForDate,
  getCategoryColor,
  getCurrentMonthKey,
  getDaysRemainingInMonth,
  getPreviousMonthKey,
  getTodayLocalISO,
  getWeeksInMonth,
  slugifyCategoryKey,
} from '@/lib/finance-utils';

const DEFAULT_SETTINGS: Omit<UserSettings, 'ownerId'> = {
  overallWeeklyCap: 150000,
  monthlyIncomeTarget: 750000,
  warningThresholdPct: 80,
  customCategories: [],
};

interface TransactionInput {
  type: TransactionType;
  amount: number;
  category: string;
  note: string;
  date: string;
}

interface LedgerContextValue {
  // Auth & loading
  user: User | null;
  authReady: boolean;
  dataLoading: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;

  // Live real-time calendar clock
  todayISO: string;
  currentMonthKey: string;
  daysRemainingInMonth: number;
  currentMonthWeeks: WeekBucket[];
  activeWeekIndex: number;
  setActiveWeekIndex: (idx: number) => void;
  currentRealtimeWeekIndex: number;

  // Settings, Categories & Caps
  settings: UserSettings;
  categories: CategoryItem[];
  expenseCategoryItems: CategoryItem[];
  incomeCategoryItems: CategoryItem[];
  categoryColorsMap: Record<string, string>;
  categoryCaps: CategoryCap[];
  categoryCapsMap: Record<string, CategoryCap>;
  expenseCategories: string[];
  incomeCategories: string[];

  // Strictly partitioned transactions
  currentMonthTransactions: Transaction[];
  archivedMonthKeys: string[];
  monthlyReportsMap: Record<string, MonthlyReportComputed>;
  currentMonthReport: MonthlyReportComputed;
  hasSampleData: boolean;

  // Mutations
  addTransaction: (input: TransactionInput) => Promise<{ archived: boolean }>;
  updateTransaction: (id: string, input: TransactionInput) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  updateSettings: (
    patch: Partial<Omit<UserSettings, 'ownerId'>>
  ) => Promise<void>;
  createCategory: (input: {
    name: string;
    type: TransactionType;
    color: string;
  }) => Promise<CategoryItem>;
  updateCategory: (
    id: string,
    patch: { name: string; color: string; renameTransactions?: boolean }
  ) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  restoreDefaultCategories: (type?: TransactionType) => Promise<void>;
  saveCategoryCap: (category: string, weeklyLimit: number) => Promise<void>;
  deleteCategoryCap: (capId: string) => Promise<void>;
  loadSampleData: () => Promise<void>;
  clearSampleData: () => Promise<void>;
  busyAction: boolean;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

function sanitizeInt(val: number, min: number, max: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function sanitizeString(val: string, maxLen: number): string {
  return String(val ?? '')
    .trim()
    .slice(0, maxLen);
}

function safeGetStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota / private-browsing SecurityError
  }
}

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Real-time local calendar date state (auto-refreshes across midnight/month rollovers)
  const [todayISO, setTodayISO] = useState<string>(() => getTodayLocalISO());
  const currentMonthKey = todayISO.slice(0, 7);
  const daysRemainingInMonth = useMemo(
    () => getDaysRemainingInMonth(todayISO),
    [todayISO]
  );

  const currentMonthWeeks = useMemo(
    () => getWeeksInMonth(currentMonthKey),
    [currentMonthKey]
  );
  const currentRealtimeWeekIndex = useMemo(
    () => findWeekIndexForDate(currentMonthWeeks, todayISO),
    [currentMonthWeeks, todayISO]
  );

  const [activeWeekIndex, setActiveWeekIndex] = useState<number>(() =>
    findWeekIndexForDate(getWeeksInMonth(getCurrentMonthKey()), getTodayLocalISO())
  );

  // Keep activeWeekIndex synced when month rolls over in real time
  const prevMonthKeyRef = useRef(currentMonthKey);
  useEffect(() => {
    if (prevMonthKeyRef.current !== currentMonthKey) {
      prevMonthKeyRef.current = currentMonthKey;
      setActiveWeekIndex(currentRealtimeWeekIndex);
    }
  }, [currentMonthKey, currentRealtimeWeekIndex]);

  useEffect(() => {
    const syncClock = () => {
      const latest = getTodayLocalISO();
      setTodayISO((prev) => (prev === latest ? prev : latest));
    };
    const interval = window.setInterval(syncClock, 30_000);
    window.addEventListener('focus', syncClock);
    document.addEventListener('visibilitychange', syncClock);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, []);

  // Firestore synced state
  const [settings, setSettings] = useState<UserSettings>({
    ownerId: '',
    ...DEFAULT_SETTINGS,
  });
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [categoryCaps, setCategoryCaps] = useState<CategoryCap[]>([]);
  const [storedSnapshots, setStoredSnapshots] = useState<
    Record<string, MonthlyReportSnapshot>
  >({});
  const seededCategoriesRef = useRef<Record<string, boolean>>({});

  // Toast system
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  // Throw fatal Firestore errors to ErrorBoundary during render
  if (fatalError) {
    throw fatalError;
  }

  // Test Firestore connectivity and handle any pending OAuth redirect once on boot
  useEffect(() => {
    testConnection();
    getRedirectResult(auth).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg) {
        setAuthError(msg);
      }
    });
  }, []);

  // Auth listener & workspace parent doc initialization (Master Gate)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setWorkspaceReady(false);
        setDataLoading(false);
        setAllTransactions([]);
        setCategories([]);
        setCategoryCaps([]);
        setStoredSnapshots({});
        setSettings({ ownerId: '', ...DEFAULT_SETTINGS });
        return;
      }

      setDataLoading(true);
      const userDocPath = `users/${firebaseUser.uid}`;
      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            ownerId: firebaseUser.uid,
            overallWeeklyCap: DEFAULT_SETTINGS.overallWeeklyCap,
            monthlyIncomeTarget: DEFAULT_SETTINGS.monthlyIncomeTarget,
            warningThresholdPct: DEFAULT_SETTINGS.warningThresholdPct,
            customCategories: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setWorkspaceReady(true);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, userDocPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    });

    return () => unsub();
  }, []);

  // Attach Firestore real-time listeners strictly after authReady + workspaceReady
  useEffect(() => {
    if (!authReady || !user || !workspaceReady) return;

    const uid = user.uid;
    let loadedSettings = false;
    let loadedCategories = false;
    let loadedTxs = false;
    let loadedCaps = false;

    const maybeFinishLoading = () => {
      if (loadedSettings && loadedCategories && loadedTxs && loadedCaps) {
        setDataLoading(false);
      }
    };

    const userPath = `users/${uid}`;
    const unsubSettings = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setSettings({
            ownerId: uid,
            overallWeeklyCap: Number(data.overallWeeklyCap ?? DEFAULT_SETTINGS.overallWeeklyCap),
            monthlyIncomeTarget: Number(
              data.monthlyIncomeTarget ?? DEFAULT_SETTINGS.monthlyIncomeTarget
            ),
            warningThresholdPct: Number(
              data.warningThresholdPct ?? DEFAULT_SETTINGS.warningThresholdPct
            ),
            customCategories: Array.isArray(data.customCategories)
              ? data.customCategories.filter((c): c is string => typeof c === 'string')
              : [],
          });
        }
        loadedSettings = true;
        maybeFinishLoading();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, userPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const catPath = `users/${uid}/categories`;
    const catQuery = query(
      collection(db, 'users', uid, 'categories'),
      where('ownerId', '==', uid)
    );
    const unsubCategories = onSnapshot(
      catQuery,
      (snap) => {
        const list: CategoryItem[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: String(data.ownerId || uid),
              name: String(data.name || 'Other'),
              type: (data.type === 'income' ? 'income' : 'expense') as TransactionType,
              color:
                typeof data.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(data.color)
                  ? data.color
                  : CATEGORY_PALETTE[0],
              sortOrder: Number(data.sortOrder ?? 0),
            };
          })
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

        // First-time starter category seed (only if user has never initialized categories)
        const storageFlag = `kyatledger_cats_init_${uid}`;
        const alreadyInitialized =
          seededCategoriesRef.current[uid] ||
          safeGetStorage(storageFlag) === '1';

        if (list.length === 0 && !alreadyInitialized) {
          seededCategoriesRef.current[uid] = true;
          safeSetStorage(storageFlag, '1');
          const batch = writeBatch(db);
          DEFAULT_EXPENSE_CATEGORIES.forEach((name, idx) => {
            const id = `exp_${slugifyCategoryKey(name)}`;
            batch.set(doc(db, 'users', uid, 'categories', id), {
              ownerId: uid,
              name,
              type: 'expense',
              color: getCategoryColor(name),
              sortOrder: idx,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          DEFAULT_INCOME_CATEGORIES.forEach((name, idx) => {
            const id = `inc_${slugifyCategoryKey(name)}`;
            batch.set(doc(db, 'users', uid, 'categories', id), {
              ownerId: uid,
              name,
              type: 'income',
              color: CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
              sortOrder: idx,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          batch.commit().catch((err) => {
            console.warn('Starter category seed skipped:', err);
          });
        } else if (list.length > 0) {
          safeSetStorage(storageFlag, '1');
        }

        setCategories(list);
        loadedCategories = true;
        maybeFinishLoading();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, catPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const txPath = `users/${uid}/transactions`;
    const txQuery = query(
      collection(db, 'users', uid, 'transactions'),
      where('ownerId', '==', uid)
    );
    const unsubTxs = onSnapshot(
      txQuery,
      (snap) => {
        const list: Transaction[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || uid),
            type: data.type === 'income' ? 'income' : 'expense',
            amount: Number(data.amount || 0),
            category: String(data.category || 'Other'),
            note: String(data.note || ''),
            date: String(data.date || todayISO),
            monthKey: String(data.monthKey || String(data.date || todayISO).slice(0, 7)),
            isSample: Boolean(data.isSample),
          };
        });
        setAllTransactions(list);
        loadedTxs = true;
        maybeFinishLoading();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, txPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const capPath = `users/${uid}/categoryCaps`;
    const capQuery = query(
      collection(db, 'users', uid, 'categoryCaps'),
      where('ownerId', '==', uid)
    );
    const unsubCaps = onSnapshot(
      capQuery,
      (snap) => {
        const list: CategoryCap[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || uid),
            category: String(data.category || ''),
            weeklyLimit: Number(data.weeklyLimit || 0),
          };
        });
        setCategoryCaps(list);
        loadedCaps = true;
        maybeFinishLoading();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, capPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const reportsPath = `users/${uid}/monthlyReports`;
    const reportsQuery = query(
      collection(db, 'users', uid, 'monthlyReports'),
      where('ownerId', '==', uid)
    );
    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        const map: Record<string, MonthlyReportSnapshot> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          map[d.id] = {
            id: d.id,
            ownerId: String(data.ownerId || uid),
            monthKey: String(data.monthKey || d.id),
            totalIncome: Number(data.totalIncome || 0),
            totalExpense: Number(data.totalExpense || 0),
            netBalance: Number(data.netBalance || 0),
            overallWeeklyCapAtClose: Number(data.overallWeeklyCapAtClose || 0),
            topCategory: String(data.topCategory || ''),
            transactionCount: Number(data.transactionCount || 0),
          };
        });
        setStoredSnapshots(map);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, reportsPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    return () => {
      unsubSettings();
      unsubCategories();
      unsubTxs();
      unsubCaps();
      unsubReports();
    };
  }, [authReady, user, workspaceReady, todayISO]);

  // Derived category maps & strict month partitioning
  const categoryCapsMap = useMemo(() => {
    const map: Record<string, CategoryCap> = {};
    for (const c of categoryCaps) {
      map[c.id] = c;
    }
    return map;
  }, [categoryCaps]);

  const expenseCategoryItems = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const incomeCategoryItems = useMemo(
    () => categories.filter((c) => c.type === 'income'),
    [categories]
  );

  const categoryColorsMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) {
      map[c.name] = c.color;
    }
    return map;
  }, [categories]);

  const expenseCategories = useMemo(
    () => expenseCategoryItems.map((c) => c.name),
    [expenseCategoryItems]
  );

  const incomeCategories = useMemo(
    () => incomeCategoryItems.map((c) => c.name),
    [incomeCategoryItems]
  );

  // Strict Current-Month Partition (previous months NEVER appear in main UI)
  const { currentMonthTransactions, byMonthMap, archivedMonthKeys } = useMemo(() => {
    const map: Record<string, Transaction[]> = {};
    for (const tx of allTransactions) {
      const mk = tx.monthKey || tx.date.slice(0, 7);
      if (!map[mk]) map[mk] = [];
      map[mk].push(tx);
    }

    const currentTxs = (map[currentMonthKey] || []).sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    // Past completed months strictly earlier than currentMonthKey
    const pastSet = new Set<string>();
    for (const mk of Object.keys(map)) {
      if (mk < currentMonthKey && map[mk].length > 0) {
        pastSet.add(mk);
      }
    }
    for (const mk of Object.keys(storedSnapshots)) {
      if (mk < currentMonthKey) {
        pastSet.add(mk);
      }
    }

    const sortedPast = Array.from(pastSet).sort((a, b) => b.localeCompare(a));
    return {
      currentMonthTransactions: currentTxs,
      byMonthMap: map,
      archivedMonthKeys: sortedPast,
    };
  }, [allTransactions, currentMonthKey, storedSnapshots]);

  // Build computed Monthly Reports for all archived months + current month closing preview
  const { monthlyReportsMap, currentMonthReport } = useMemo(() => {
    const map: Record<string, MonthlyReportComputed> = {};

    for (const mk of archivedMonthKeys) {
      const prevMk = getPreviousMonthKey(mk, 1);
      const prevTxs = byMonthMap[prevMk] || null;
      const capForMonth =
        storedSnapshots[mk]?.overallWeeklyCapAtClose || settings.overallWeeklyCap;
      map[mk] = computeMonthlyReport(
        mk,
        byMonthMap[mk] || [],
        prevTxs,
        prevTxs && prevTxs.length > 0 ? prevMk : null,
        capForMonth,
        categoryCapsMap,
        settings.warningThresholdPct,
        false,
        todayISO,
        categoryColorsMap
      );
    }

    const prevOfCurrentKey = getPreviousMonthKey(currentMonthKey, 1);
    const prevOfCurrentTxs = byMonthMap[prevOfCurrentKey] || null;
    const currentReport = computeMonthlyReport(
      currentMonthKey,
      currentMonthTransactions,
      prevOfCurrentTxs,
      prevOfCurrentTxs && prevOfCurrentTxs.length > 0 ? prevOfCurrentKey : null,
      settings.overallWeeklyCap,
      categoryCapsMap,
      settings.warningThresholdPct,
      true,
      todayISO,
      categoryColorsMap
    );

    return { monthlyReportsMap: map, currentMonthReport: currentReport };
  }, [
    archivedMonthKeys,
    byMonthMap,
    categoryCapsMap,
    categoryColorsMap,
    currentMonthKey,
    currentMonthTransactions,
    settings.overallWeeklyCap,
    settings.warningThresholdPct,
    storedSnapshots,
    todayISO,
  ]);

  // Automatically sync/refresh closed past month snapshots into Firestore monthlyReports/{monthKey}
  const lastSyncedSignatureRef = useRef<Record<string, string>>({});
  useEffect(() => {
    if (!user || !workspaceReady || dataLoading) return;
    const uid = user.uid;

    for (const mk of archivedMonthKeys) {
      const report = monthlyReportsMap[mk];
      if (!report || report.transactionCount === 0) continue;
      const existing = storedSnapshots[mk];
      const signature = `${report.totalIncome}|${report.totalExpense}|${report.netBalance}|${report.topCategory}|${report.transactionCount}`;
      const existingSig = existing
        ? `${existing.totalIncome}|${existing.totalExpense}|${existing.netBalance}|${existing.topCategory}|${existing.transactionCount}`
        : '';

      if (
        signature === existingSig ||
        lastSyncedSignatureRef.current[mk] === signature
      ) {
        continue;
      }

      lastSyncedSignatureRef.current[mk] = signature;
      const docRef = doc(db, 'users', uid, 'monthlyReports', mk);
      const reportPath = `users/${uid}/monthlyReports/${mk}`;

      if (!existing) {
        setDoc(docRef, {
          ownerId: uid,
          monthKey: mk,
          totalIncome: sanitizeInt(report.totalIncome, 0, 2000000000),
          totalExpense: sanitizeInt(report.totalExpense, 0, 2000000000),
          netBalance: sanitizeInt(report.netBalance, -2000000000, 2000000000),
          overallWeeklyCapAtClose: sanitizeInt(
            settings.overallWeeklyCap,
            0,
            1000000000
          ),
          topCategory: sanitizeString(report.topCategory, 40),
          transactionCount: sanitizeInt(report.transactionCount, 0, 10000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Auto monthly report snapshot create skipped:', reportPath, err);
        });
      } else {
        updateDoc(docRef, {
          totalIncome: sanitizeInt(report.totalIncome, 0, 2000000000),
          totalExpense: sanitizeInt(report.totalExpense, 0, 2000000000),
          netBalance: sanitizeInt(report.netBalance, -2000000000, 2000000000),
          overallWeeklyCapAtClose: sanitizeInt(
            existing.overallWeeklyCapAtClose || settings.overallWeeklyCap,
            0,
            1000000000
          ),
          topCategory: sanitizeString(report.topCategory, 40),
          transactionCount: sanitizeInt(report.transactionCount, 0, 10000),
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Auto monthly report snapshot update skipped:', reportPath, err);
        });
      }
    }
  }, [
    archivedMonthKeys,
    dataLoading,
    monthlyReportsMap,
    settings.overallWeeklyCap,
    storedSnapshots,
    user,
    workspaceReady,
  ]);

  const hasSampleData = useMemo(
    () => allTransactions.some((t) => t.isSample),
    [allTransactions]
  );

  // --- Auth Actions ---

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isInAppWebView = /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Telegram|\bwv\b/i.test(
      ua
    );
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const message =
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked.';

      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        message.includes('popup-blocked')
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          setAuthError(
            'Your browser blocked the Google sign-in popup. Please allow popups or open in Chrome/Safari and try again.'
          );
          return;
        }
      }
      if (
        code === 'auth/unauthorized-domain' ||
        message.includes('unauthorized-domain')
      ) {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthError(
          `This domain (${host}) is not yet authorized in Firebase Auth. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, then refresh and sign in again.`
        );
      } else if (isInAppWebView) {
        setAuthError(
          'In-app browsers block Google sign-in. Tap the menu (••• / Share) and open this link in Chrome or Safari.'
        );
      } else if (
        code === 'auth/popup-closed-by-user' ||
        message.includes('popup-closed-by-user')
      ) {
        setAuthError('Sign-in window was closed before completing.');
      } else {
        setAuthError(message);
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  // --- Firestore CRUD Mutations (Validated against firebase-blueprint.json) ---

  const addTransaction = useCallback(
    async (input: TransactionInput): Promise<{ archived: boolean }> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const txId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
        ? input.date
        : todayISO;
      const monthKey = dateStr.slice(0, 7);
      const path = `users/${uid}/transactions/${txId}`;

      try {
        await setDoc(doc(db, 'users', uid, 'transactions', txId), {
          ownerId: uid,
          type: input.type === 'income' ? 'income' : 'expense',
          amount: sanitizeInt(input.amount, 1, 1000000000),
          category: sanitizeString(input.category, 40) || 'Other',
          note: sanitizeString(input.note, 140),
          date: dateStr,
          monthKey,
          isSample: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { archived: monthKey < currentMonthKey };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [currentMonthKey, todayISO, user]
  );

  const updateTransaction = useCallback(
    async (id: string, input: TransactionInput): Promise<void> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
        ? input.date
        : todayISO;
      const monthKey = dateStr.slice(0, 7);
      const path = `users/${uid}/transactions/${id}`;

      try {
        await updateDoc(doc(db, 'users', uid, 'transactions', id), {
          type: input.type === 'income' ? 'income' : 'expense',
          amount: sanitizeInt(input.amount, 1, 1000000000),
          category: sanitizeString(input.category, 40) || 'Other',
          note: sanitizeString(input.note, 140),
          date: dateStr,
          monthKey,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [todayISO, user]
  );

  const deleteTransaction = useCallback(
    async (id: string): Promise<void> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const path = `users/${uid}/transactions/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'transactions', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const updateSettings = useCallback(
    async (patch: Partial<Omit<UserSettings, 'ownerId'>>): Promise<void> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const path = `users/${uid}`;
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.overallWeeklyCap !== undefined) {
        payload.overallWeeklyCap = sanitizeInt(
          patch.overallWeeklyCap,
          0,
          1000000000
        );
      }
      if (patch.monthlyIncomeTarget !== undefined) {
        payload.monthlyIncomeTarget = sanitizeInt(
          patch.monthlyIncomeTarget,
          0,
          1000000000
        );
      }
      if (patch.warningThresholdPct !== undefined) {
        payload.warningThresholdPct = sanitizeInt(
          patch.warningThresholdPct,
          50,
          100
        );
      }
      if (patch.customCategories !== undefined) {
        payload.customCategories = patch.customCategories
          .map((c) => sanitizeString(c, 40))
          .filter(Boolean)
          .slice(0, 15);
      }
      try {
        await updateDoc(doc(db, 'users', uid), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const createCategory = useCallback(
    async (input: {
      name: string;
      type: TransactionType;
      color: string;
    }): Promise<CategoryItem> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const cleanName = sanitizeString(input.name, 40);
      if (!cleanName) throw new Error('Category name is required.');
      const cleanType: TransactionType =
        input.type === 'income' ? 'income' : 'expense';
      const cleanColor = /^#[0-9A-Fa-f]{6}$/.test(input.color)
        ? input.color
        : CATEGORY_PALETTE[0];

      const duplicate = categories.some(
        (c) =>
          c.type === cleanType &&
          c.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicate) {
        throw new Error(`"${cleanName}" already exists.`);
      }

      const nextOrder = Math.min(
        1000,
        categories.filter((c) => c.type === cleanType).length
      );
      const id = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const path = `users/${uid}/categories/${id}`;

      try {
        await setDoc(doc(db, 'users', uid, 'categories', id), {
          ownerId: uid,
          name: cleanName,
          type: cleanType,
          color: cleanColor,
          sortOrder: nextOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          id,
          ownerId: uid,
          name: cleanName,
          type: cleanType,
          color: cleanColor,
          sortOrder: nextOrder,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [categories, user]
  );

  const updateCategory = useCallback(
    async (
      id: string,
      patch: { name: string; color: string; renameTransactions?: boolean }
    ): Promise<void> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const target = categories.find((c) => c.id === id);
      if (!target) throw new Error('Category not found.');

      const cleanName = sanitizeString(patch.name, 40);
      if (!cleanName) throw new Error('Category name cannot be empty.');
      const cleanColor = /^#[0-9A-Fa-f]{6}$/.test(patch.color)
        ? patch.color
        : target.color;

      const duplicate = categories.some(
        (c) =>
          c.id !== id &&
          c.type === target.type &&
          c.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicate) {
        throw new Error(`Another ${target.type} category is already named "${cleanName}".`);
      }

      const path = `users/${uid}/categories/${id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'categories', id), {
          name: cleanName,
          color: cleanColor,
          updatedAt: serverTimestamp(),
        });

        const renamed = cleanName !== target.name;
        if (renamed) {
          // Migrate weekly cap if this expense category had one
          const oldCapId = slugifyCategoryKey(target.name);
          const newCapId = slugifyCategoryKey(cleanName);
          const existingCap = categoryCapsMap[oldCapId];
          if (existingCap && existingCap.weeklyLimit > 0) {
            if (oldCapId === newCapId) {
              await updateDoc(doc(db, 'users', uid, 'categoryCaps', oldCapId), {
                category: cleanName,
                updatedAt: serverTimestamp(),
              });
            } else {
              const capBatch = writeBatch(db);
              capBatch.set(doc(db, 'users', uid, 'categoryCaps', newCapId), {
                ownerId: uid,
                category: cleanName,
                weeklyLimit: existingCap.weeklyLimit,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              capBatch.delete(doc(db, 'users', uid, 'categoryCaps', oldCapId));
              await capBatch.commit();
            }
          }

          // Update existing transactions referencing old category name so charts stay unified
          if (patch.renameTransactions !== false) {
            const matchingTxs = allTransactions.filter(
              (t) => t.type === target.type && t.category === target.name
            );
            for (let i = 0; i < matchingTxs.length; i += 400) {
              const chunk = matchingTxs.slice(i, i + 400);
              const txBatch = writeBatch(db);
              for (const tx of chunk) {
                txBatch.update(doc(db, 'users', uid, 'transactions', tx.id), {
                  category: cleanName,
                  updatedAt: serverTimestamp(),
                });
              }
              await txBatch.commit();
            }
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [allTransactions, categories, categoryCapsMap, user]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<void> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const target = categories.find((c) => c.id === id);
      const path = `users/${uid}/categories/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'categories', id));
        if (target) {
          const capId = slugifyCategoryKey(target.name);
          if (categoryCapsMap[capId]) {
            await deleteDoc(doc(db, 'users', uid, 'categoryCaps', capId));
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [categories, categoryCapsMap, user]
  );

  const restoreDefaultCategories = useCallback(
    async (type?: TransactionType): Promise<void> => {
      if (!user) return;
      const uid = user.uid;
      const path = `users/${uid}/categories`;
      try {
        const batch = writeBatch(db);
        let added = 0;
        const typesToRestore: TransactionType[] = type
          ? [type]
          : ['expense', 'income'];

        for (const t of typesToRestore) {
          const defaults =
            t === 'income'
              ? DEFAULT_INCOME_CATEGORIES
              : DEFAULT_EXPENSE_CATEGORIES;
          const existingNames = new Set(
            categories
              .filter((c) => c.type === t)
              .map((c) => c.name.toLowerCase())
          );
          let nextOrder = categories.filter((c) => c.type === t).length;
          defaults.forEach((name, idx) => {
            if (!existingNames.has(name.toLowerCase())) {
              const id = `${t === 'income' ? 'inc' : 'exp'}_${slugifyCategoryKey(
                name
              )}_${Date.now().toString(36).slice(-4)}`;
              batch.set(doc(db, 'users', uid, 'categories', id), {
                ownerId: uid,
                name,
                type: t,
                color:
                  t === 'expense'
                    ? getCategoryColor(name)
                    : CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
                sortOrder: Math.min(1000, nextOrder++),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              added++;
            }
          });
        }

        if (added > 0) {
          await batch.commit();
          pushToast({
            title: 'Starter categories restored',
            description: `Added ${added} missing default ${
              added === 1 ? 'category' : 'categories'
            }.`,
            tone: 'success',
          });
        } else {
          pushToast({
            title: 'All starter categories are already present',
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [categories, pushToast, user]
  );

  const saveCategoryCap = useCallback(
    async (category: string, weeklyLimit: number): Promise<void> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const capId = slugifyCategoryKey(category);
      const path = `users/${uid}/categoryCaps/${capId}`;
      const existing = categoryCapsMap[capId];
      const cleanLimit = sanitizeInt(weeklyLimit, 0, 1000000000);
      const cleanCat = sanitizeString(category, 40) || 'Other';

      try {
        if (existing) {
          await updateDoc(doc(db, 'users', uid, 'categoryCaps', capId), {
            category: cleanCat,
            weeklyLimit: cleanLimit,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'categoryCaps', capId), {
            ownerId: uid,
            category: cleanCat,
            weeklyLimit: cleanLimit,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          path
        );
      }
    },
    [categoryCapsMap, user]
  );

  const deleteCategoryCap = useCallback(
    async (capId: string): Promise<void> => {
      if (!user) throw new Error('Not signed in');
      const uid = user.uid;
      const path = `users/${uid}/categoryCaps/${capId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'categoryCaps', capId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const loadSampleData = useCallback(async () => {
    if (!user || busyAction) return;
    setBusyAction(true);
    const uid = user.uid;
    try {
      const sampleEntries = buildSampleMMKDataset(todayISO);
      const batch = writeBatch(db);
      sampleEntries.forEach((entry, i) => {
        const txId = `sample_${Date.now()}_${i}`;
        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          ownerId: uid,
          type: entry.type,
          amount: sanitizeInt(entry.amount, 1, 1000000000),
          category: sanitizeString(entry.category, 40),
          note: sanitizeString(entry.note, 140),
          date: entry.date,
          monthKey: entry.monthKey,
          isSample: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      // Seed suggested category caps if none exist yet
      if (categoryCaps.length === 0) {
        for (const [cat, limit] of Object.entries(
          DEFAULT_CATEGORY_CAP_SUGGESTIONS
        )) {
          const capId = slugifyCategoryKey(cat);
          batch.set(doc(db, 'users', uid, 'categoryCaps', capId), {
            ownerId: uid,
            category: cat,
            weeklyLimit: limit,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      setActiveWeekIndex(currentRealtimeWeekIndex);
      pushToast({
        title: 'Sample MMK ledger loaded',
        description:
          'Current month weeks and 2 archived monthly reports are ready to explore.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not load sample data',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'danger',
      });
    } finally {
      setBusyAction(false);
    }
  }, [
    busyAction,
    categoryCaps.length,
    currentRealtimeWeekIndex,
    pushToast,
    todayISO,
    user,
  ]);

  const clearSampleData = useCallback(async () => {
    if (!user || busyAction) return;
    setBusyAction(true);
    const uid = user.uid;
    try {
      const sampleTxs = allTransactions.filter((t) => t.isSample);
      const affectedPastMonths = new Set<string>();
      const batch = writeBatch(db);
      for (const tx of sampleTxs) {
        batch.delete(doc(db, 'users', uid, 'transactions', tx.id));
        if (tx.monthKey < currentMonthKey) {
          affectedPastMonths.add(tx.monthKey);
        }
      }
      // Remove monthlyReports snapshots for past months that only had sample data
      for (const mk of affectedPastMonths) {
        const remainingReal = allTransactions.some(
          (t) => t.monthKey === mk && !t.isSample
        );
        if (!remainingReal && storedSnapshots[mk]) {
          batch.delete(doc(db, 'users', uid, 'monthlyReports', mk));
        }
      }
      await batch.commit();
      pushToast({
        title: 'Sample data cleared',
        description: 'Your ledger is clean and ready for your real entries.',
        tone: 'default',
      });
    } catch (err) {
      pushToast({
        title: 'Could not clear sample data',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'danger',
      });
    } finally {
      setBusyAction(false);
    }
  }, [
    allTransactions,
    busyAction,
    currentMonthKey,
    pushToast,
    storedSnapshots,
    user,
  ]);

  const value: LedgerContextValue = {
    user,
    authReady,
    dataLoading,
    signingIn,
    authError,
    signInWithGoogle,
    signOutUser,
    todayISO,
    currentMonthKey,
    daysRemainingInMonth,
    currentMonthWeeks,
    activeWeekIndex,
    setActiveWeekIndex,
    currentRealtimeWeekIndex,
    settings,
    categories,
    expenseCategoryItems,
    incomeCategoryItems,
    categoryColorsMap,
    categoryCaps,
    categoryCapsMap,
    expenseCategories,
    incomeCategories,
    currentMonthTransactions,
    archivedMonthKeys,
    monthlyReportsMap,
    currentMonthReport,
    hasSampleData,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    updateSettings,
    createCategory,
    updateCategory,
    deleteCategory,
    restoreDefaultCategories,
    saveCategoryCap,
    deleteCategoryCap,
    loadSampleData,
    clearSampleData,
    busyAction,
    toasts,
    pushToast,
    dismissToast,
  };

  return (
    <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
  );
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error('useLedger must be used inside LedgerProvider');
  }
  return ctx;
}
