export type TransactionType = 'expense' | 'income';

export type NavTab = 'overview' | 'reports' | 'ledger' | 'caps' | 'archive';

export interface UserSettings {
  ownerId: string;
  overallWeeklyCap: number;
  monthlyIncomeTarget: number;
  warningThresholdPct: number;
  customCategories: string[];
}

export interface Transaction {
  id: string;
  ownerId: string;
  type: TransactionType;
  amount: number; // Whole Myanmar Kyats (MMK)
  category: string;
  note: string;
  date: string; // Local YYYY-MM-DD
  monthKey: string; // Local YYYY-MM
  isSample: boolean;
}

export interface CategoryItem {
  id: string;
  ownerId: string;
  name: string;
  type: TransactionType;
  color: string;
  sortOrder: number;
}

export interface CategoryCap {
  id: string;
  ownerId: string;
  category: string;
  weeklyLimit: number; // Whole Myanmar Kyats (MMK)
}

export interface MonthlyReportSnapshot {
  id: string; // monthKey YYYY-MM
  ownerId: string;
  monthKey: string;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  overallWeeklyCapAtClose: number;
  topCategory: string;
  transactionCount: number;
}

export interface WeekBucket {
  weekIndex: number; // 1-based within the month
  id: string; // e.g. "2026-11-W4"
  label: string; // e.g. "Week 4"
  rangeLabel: string; // e.g. "Nov 23 – Nov 29"
  shortRangeLabel: string; // e.g. "23–29"
  startDate: string; // YYYY-MM-DD (clamped to month)
  endDate: string; // YYYY-MM-DD (clamped to month)
  days: {
    date: string;
    dayShort: string; // Mon, Tue, ...
    dayNum: number;
    weekdayIndex: number; // 0 = Mon ... 6 = Sun
  }[];
}

export interface CapAlertItem {
  id: string;
  scope: 'overall' | 'category';
  label: string;
  spent: number;
  limit: number;
  pct: number;
  status: 'near' | 'over';
  diff: number; // Positive = over by X, Negative = remaining X
}

export interface CategorySummary {
  category: string;
  spent: number;
  sharePct: number;
  weeklyLimit: number;
  capPct: number | null;
  status: 'on-track' | 'near' | 'over' | 'uncapped';
  color: string;
  count: number;
}

export interface MonthlyReportComputed {
  monthKey: string;
  monthLabel: string; // e.g. "October 2026"
  shortMonthLabel: string; // e.g. "Oct 2026"
  isCurrentMonth: boolean;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  savingsRatePct: number | null;
  dailyAverageExpense: number;
  transactionCount: number;
  topCategory: string;
  topCategoryAmount: number;
  categories: CategorySummary[];
  weeklyBreakdown: {
    weekIndex: number;
    label: string;
    shortRangeLabel: string;
    income: number;
    expense: number;
    cap: number;
    overCap: boolean;
  }[];
  transactions: Transaction[];
  previousMonthDeltaPct: number | null;
  previousMonthDeltaAmount: number | null;
  previousMonthLabel: string | null;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}
