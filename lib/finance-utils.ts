import {
  CapAlertItem,
  CategoryCap,
  CategorySummary,
  MonthlyReportComputed,
  Transaction,
  TransactionType,
  WeekBucket,
} from './types';

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries & Market',
  'Transport & Ride',
  'Coffee & Snacks',
  'Bills & Utilities',
  'Shopping & Lifestyle',
  'Family & Transfers',
  'Health & Pharmacy',
  'Entertainment',
  'Other',
] as const;

export const DEFAULT_INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Bonus',
  'Family Support',
  'Other Income',
] as const;

export const DEFAULT_CATEGORY_CAP_SUGGESTIONS: Record<string, number> = {
  'Food & Dining': 50000,
  'Groceries & Market': 35000,
  'Transport & Ride': 25000,
  'Coffee & Snacks': 15000,
  'Bills & Utilities': 25000,
  'Shopping & Lifestyle': 30000,
  'Family & Transfers': 40000,
  'Health & Pharmacy': 15000,
  Entertainment: 20000,
};

// Curated editorial ledger chart palette (high contrast on light paper canvas)
export const CATEGORY_PALETTE = [
  '#15803D', // Deep forest
  '#B45309', // Warm ochre
  '#1D4ED8', // Editorial ink blue
  '#B91C1C', // Ledger crimson
  '#0F766E', // Spruce teal
  '#6D28D9', // Deep plum
  '#4D7C0F', // Olive moss
  '#BE185D', // Berry ink
  '#334155', // Slate charcoal
  '#C2410C', // Burnt sienna
] as const;

export function getCategoryColor(
  category: string,
  categoryColorsMap?: Record<string, string>
): string {
  if (categoryColorsMap && categoryColorsMap[category]) {
    return categoryColorsMap[category];
  }
  const defaultIdx = (DEFAULT_EXPENSE_CATEGORIES as readonly string[]).indexOf(
    category
  );
  if (defaultIdx >= 0) {
    return CATEGORY_PALETTE[defaultIdx % CATEGORY_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) | 0;
  }
  return CATEGORY_PALETTE[Math.abs(hash) % CATEGORY_PALETTE.length];
}

export function slugifyCategoryKey(category: string): string {
  const cleaned = category
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned) return cleaned.slice(0, 64);
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = ((hash << 5) - hash + category.charCodeAt(i)) | 0;
  }
  return `cat_${Math.abs(hash).toString(36)}`;
}

// --- Real-Time Local Calendar Helpers ---

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateISO(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate()
  )}`;
}

export function getTodayLocalISO(now: Date = new Date()): string {
  return toLocalDateISO(now);
}

export function getCurrentMonthKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const [y, m] = monthKey.split('-').map(Number);
  return { year: y || new Date().getFullYear(), month: m || 1 };
}

export function getDaysInMonth(monthKey: string): number {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(year, month, 0).getDate();
}

export function getDaysRemainingInMonth(todayISO: string): number {
  const monthKey = todayISO.slice(0, 7);
  const totalDays = getDaysInMonth(monthKey);
  const currentDay = Number(todayISO.slice(8, 10));
  return Math.max(0, totalDays - currentDay);
}

export function getPreviousMonthKey(monthKey: string, offset = 1): string {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(year, month - 1 - offset, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function formatMonthLabel(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${MONTH_NAMES[(month - 1) % 12]} ${year}`;
}

export function formatShortMonthLabel(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${MONTH_SHORT[(month - 1) % 12]} ${year}`;
}

export function formatShortDate(dateISO: string): string {
  const parts = dateISO.split('-').map(Number);
  if (parts.length !== 3) return dateISO;
  const [, month, day] = parts;
  return `${MONTH_SHORT[(month - 1) % 12]} ${day}`;
}

export function formatFullDateLabel(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const dateObj = new Date(y, m - 1, d);
  const weekdayIdx = (dateObj.getDay() + 6) % 7;
  return `${WEEKDAY_SHORT[weekdayIdx]}, ${MONTH_SHORT[m - 1]} ${d}, ${y}`;
}

/**
 * Generates Monday–Sunday calendar weeks strictly contained within a given calendar month.
 * No dates from previous or next months ever bleed into these buckets.
 */
export function getWeeksInMonth(monthKey: string): WeekBucket[] {
  const { year, month } = parseMonthKey(monthKey);
  const totalDays = getDaysInMonth(monthKey);
  const monthShort = MONTH_SHORT[(month - 1) % 12];

  const buckets: WeekBucket[] = [];
  let currentDays: WeekBucket['days'] = [];

  for (let day = 1; day <= totalDays; day++) {
    const d = new Date(year, month - 1, day);
    const weekdayIndex = (d.getDay() + 6) % 7; // 0 = Mon ... 6 = Sun
    const dateISO = `${year}-${pad2(month)}-${pad2(day)}`;

    if (weekdayIndex === 0 && currentDays.length > 0) {
      const idx = buckets.length + 1;
      const first = currentDays[0];
      const last = currentDays[currentDays.length - 1];
      buckets.push({
        weekIndex: idx,
        id: `${monthKey}-W${idx}`,
        label: `Week ${idx}`,
        rangeLabel:
          first.dayNum === last.dayNum
            ? `${monthShort} ${first.dayNum}`
            : `${monthShort} ${first.dayNum} – ${monthShort} ${last.dayNum}`,
        shortRangeLabel:
          first.dayNum === last.dayNum
            ? `${monthShort} ${first.dayNum}`
            : `${monthShort} ${first.dayNum}–${last.dayNum}`,
        startDate: first.date,
        endDate: last.date,
        days: currentDays,
      });
      currentDays = [];
    }

    currentDays.push({
      date: dateISO,
      dayShort: WEEKDAY_SHORT[weekdayIndex],
      dayNum: day,
      weekdayIndex,
    });
  }

  if (currentDays.length > 0) {
    const idx = buckets.length + 1;
    const first = currentDays[0];
    const last = currentDays[currentDays.length - 1];
    buckets.push({
      weekIndex: idx,
      id: `${monthKey}-W${idx}`,
      label: `Week ${idx}`,
      rangeLabel:
        first.dayNum === last.dayNum
          ? `${monthShort} ${first.dayNum}`
          : `${monthShort} ${first.dayNum} – ${monthShort} ${last.dayNum}`,
      shortRangeLabel:
        first.dayNum === last.dayNum
          ? `${monthShort} ${first.dayNum}`
          : `${monthShort} ${first.dayNum}–${last.dayNum}`,
      startDate: first.date,
      endDate: last.date,
      days: currentDays,
    });
  }

  return buckets;
}

export function findWeekIndexForDate(
  weeks: WeekBucket[],
  dateISO: string
): number {
  const found = weeks.find(
    (w) => dateISO >= w.startDate && dateISO <= w.endDate
  );
  return found ? found.weekIndex : weeks[weeks.length - 1]?.weekIndex ?? 1;
}

export function getTransactionsForWeek(
  transactions: Transaction[],
  week: WeekBucket | undefined
): Transaction[] {
  if (!week) return [];
  return transactions.filter(
    (tx) => tx.date >= week.startDate && tx.date <= week.endDate
  );
}

// --- Myanmar Kyat (MMK) Formatters ---

const intFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

export function formatMMK(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${intFormatter.format(abs)} Ks`;
}

export function formatSignedMMK(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return '0 Ks';
  const prefix = rounded > 0 ? '+' : '-';
  return `${prefix}${intFormatter.format(Math.abs(rounded))} Ks`;
}

export function formatCompactMMK(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1);
    return `${sign}${val}M`;
  }
  if (abs >= 1_000) {
    const val = (abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 0);
    return `${sign}${val}K`;
  }
  return `${sign}${Math.round(abs)}`;
}

// --- Analytics & Guardrail Calculations ---

export function sumByType(
  transactions: Transaction[],
  type: TransactionType
): number {
  return transactions.reduce(
    (acc, tx) => (tx.type === type ? acc + tx.amount : acc),
    0
  );
}

export function computeCategoryBreakdown(
  transactions: Transaction[],
  categoryCapsMap: Record<string, CategoryCap>,
  warningThresholdPct: number,
  categoryColorsMap?: Record<string, string>
): CategorySummary[] {
  const expenses = transactions.filter((t) => t.type === 'expense');
  const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);

  const grouped: Record<string, { spent: number; count: number }> = {};
  for (const tx of expenses) {
    if (!grouped[tx.category]) {
      grouped[tx.category] = { spent: 0, count: 0 };
    }
    grouped[tx.category].spent += tx.amount;
    grouped[tx.category].count += 1;
  }

  return Object.entries(grouped)
    .map(([category, info]) => {
      const capDoc = categoryCapsMap[slugifyCategoryKey(category)];
      const weeklyLimit = capDoc?.weeklyLimit ?? 0;
      const capPct =
        weeklyLimit > 0 ? Math.round((info.spent / weeklyLimit) * 100) : null;
      let status: CategorySummary['status'] = 'uncapped';
      if (capPct !== null) {
        if (capPct >= 100) status = 'over';
        else if (capPct >= warningThresholdPct) status = 'near';
        else status = 'on-track';
      }
      return {
        category,
        spent: info.spent,
        sharePct:
          totalExpense > 0
            ? Math.round((info.spent / totalExpense) * 1000) / 10
            : 0,
        weeklyLimit,
        capPct,
        status,
        color: getCategoryColor(category, categoryColorsMap),
        count: info.count,
      };
    })
    .sort((a, b) => b.spent - a.spent);
}

export function computeCapAlerts(
  weekTransactions: Transaction[],
  overallWeeklyCap: number,
  categoryCapsMap: Record<string, CategoryCap>,
  warningThresholdPct: number
): CapAlertItem[] {
  const alerts: CapAlertItem[] = [];
  const weekExpense = sumByType(weekTransactions, 'expense');

  if (overallWeeklyCap > 0) {
    const pct = Math.round((weekExpense / overallWeeklyCap) * 100);
    if (pct >= warningThresholdPct) {
      alerts.push({
        id: 'overall',
        scope: 'overall',
        label: 'Overall Weekly Cap',
        spent: weekExpense,
        limit: overallWeeklyCap,
        pct,
        status: pct >= 100 ? 'over' : 'near',
        diff: weekExpense - overallWeeklyCap,
      });
    }
  }

  const categoryTotals: Record<string, number> = {};
  for (const tx of weekTransactions) {
    if (tx.type === 'expense') {
      categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
    }
  }

  for (const cap of Object.values(categoryCapsMap)) {
    if (cap.weeklyLimit <= 0) continue;
    const spent = categoryTotals[cap.category] || 0;
    const pct = Math.round((spent / cap.weeklyLimit) * 100);
    if (pct >= warningThresholdPct) {
      alerts.push({
        id: cap.id,
        scope: 'category',
        label: cap.category,
        spent,
        limit: cap.weeklyLimit,
        pct,
        status: pct >= 100 ? 'over' : 'near',
        diff: spent - cap.weeklyLimit,
      });
    }
  }

  return alerts.sort((a, b) => {
    if (a.scope === 'overall') return -1;
    if (b.scope === 'overall') return 1;
    return b.pct - a.pct;
  });
}

export function computeDailyComparisonSeries(
  selectedWeek: WeekBucket | undefined,
  previousWeek: WeekBucket | undefined,
  currentMonthTransactions: Transaction[]
) {
  const selectedTxs = getTransactionsForWeek(
    currentMonthTransactions,
    selectedWeek
  ).filter((t) => t.type === 'expense');
  const prevTxs = getTransactionsForWeek(
    currentMonthTransactions,
    previousWeek
  ).filter((t) => t.type === 'expense');

  const selectedByWeekday = new Array<number>(7).fill(0);
  const prevByWeekday = new Array<number>(7).fill(0);

  if (selectedWeek) {
    const dateToWeekday = new Map(
      selectedWeek.days.map((d) => [d.date, d.weekdayIndex])
    );
    for (const tx of selectedTxs) {
      const idx = dateToWeekday.get(tx.date);
      if (idx !== undefined) selectedByWeekday[idx] += tx.amount;
    }
  }

  if (previousWeek) {
    const dateToWeekday = new Map(
      previousWeek.days.map((d) => [d.date, d.weekdayIndex])
    );
    for (const tx of prevTxs) {
      const idx = dateToWeekday.get(tx.date);
      if (idx !== undefined) prevByWeekday[idx] += tx.amount;
    }
  }

  return WEEKDAY_SHORT.map((day, idx) => ({
    day,
    current: selectedByWeekday[idx],
    previous: prevByWeekday[idx],
    inCurrentWeek:
      selectedWeek?.days.some((d) => d.weekdayIndex === idx) ?? false,
  }));
}

export function computeMonthlyReport(
  monthKey: string,
  monthTransactions: Transaction[],
  prevMonthTransactions: Transaction[] | null,
  prevMonthKey: string | null,
  overallWeeklyCap: number,
  categoryCapsMap: Record<string, CategoryCap>,
  warningThresholdPct: number,
  isCurrentMonth: boolean,
  todayISO: string,
  categoryColorsMap?: Record<string, string>
): MonthlyReportComputed {
  const totalIncome = sumByType(monthTransactions, 'income');
  const totalExpense = sumByType(monthTransactions, 'expense');
  const netBalance = totalIncome - totalExpense;
  const savingsRatePct =
    totalIncome > 0
      ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100)
      : null;

  const daysInMonth = getDaysInMonth(monthKey);
  const elapsedDays = isCurrentMonth
    ? Math.max(1, Number(todayISO.slice(8, 10)))
    : daysInMonth;
  const dailyAverageExpense = Math.round(totalExpense / elapsedDays);

  const categories = computeCategoryBreakdown(
    monthTransactions,
    categoryCapsMap,
    warningThresholdPct,
    categoryColorsMap
  );
  const topCat = categories[0];

  const weeks = getWeeksInMonth(monthKey);
  const weeklyBreakdown = weeks.map((w) => {
    const wTxs = getTransactionsForWeek(monthTransactions, w);
    const expense = sumByType(wTxs, 'expense');
    const income = sumByType(wTxs, 'income');
    return {
      weekIndex: w.weekIndex,
      label: w.label,
      shortRangeLabel: w.shortRangeLabel,
      income,
      expense,
      cap: overallWeeklyCap,
      overCap: overallWeeklyCap > 0 && expense > overallWeeklyCap,
    };
  });

  let previousMonthDeltaPct: number | null = null;
  let previousMonthDeltaAmount: number | null = null;
  if (prevMonthTransactions && prevMonthTransactions.length > 0) {
    const prevExpense = sumByType(prevMonthTransactions, 'expense');
    previousMonthDeltaAmount = totalExpense - prevExpense;
    if (prevExpense > 0) {
      previousMonthDeltaPct = Math.round(
        ((totalExpense - prevExpense) / prevExpense) * 100
      );
    }
  }

  return {
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    shortMonthLabel: formatShortMonthLabel(monthKey),
    isCurrentMonth,
    totalIncome,
    totalExpense,
    netBalance,
    savingsRatePct,
    dailyAverageExpense,
    transactionCount: monthTransactions.length,
    topCategory: topCat?.category ?? 'None',
    topCategoryAmount: topCat?.spent ?? 0,
    categories,
    weeklyBreakdown,
    transactions: [...monthTransactions].sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    previousMonthDeltaPct,
    previousMonthDeltaAmount,
    previousMonthLabel: prevMonthKey ? formatShortMonthLabel(prevMonthKey) : null,
  };
}

// --- CSV Export ---

export function exportTransactionsToCSV(
  transactions: Transaction[],
  filename: string
): void {
  const headers = ['Date', 'Type', 'Category', 'Amount (MMK)', 'Note'];
  const escapeCell = (v: string | number) => {
    const str = String(v);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const rows = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) =>
      [tx.date, tx.type, tx.category, tx.amount, tx.note]
        .map(escapeCell)
        .join(',')
    );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// --- Real-Time Relative Sample MMK Dataset ---

export interface SampleSeedEntry {
  type: TransactionType;
  amount: number;
  category: string;
  note: string;
  date: string;
  monthKey: string;
}

/**
 * Generates realistic Myanmar Kyats transactions anchored dynamically to the user's real-time todayISO:
 * - Current calendar month (up to todayISO) for Overview, Weekly Reports & Ledger
 * - Previous 2 completed calendar months for Monthly Archive reports
 */
export function buildSampleMMKDataset(todayISO: string): SampleSeedEntry[] {
  const currentMonthKey = todayISO.slice(0, 7);
  const todayDay = Number(todayISO.slice(8, 10));
  const entries: SampleSeedEntry[] = [];

  const pushEntry = (
    monthKey: string,
    day: number,
    type: TransactionType,
    amount: number,
    category: string,
    note: string
  ) => {
    const maxDay = getDaysInMonth(monthKey);
    const clampedDay = Math.min(Math.max(1, day), maxDay);
    const date = `${monthKey}-${pad2(clampedDay)}`;
    entries.push({ type, amount, category, note, date, monthKey });
  };

  // Helper to seed a full completed month with realistic Yangon MMK spending
  const seedCompletedMonth = (monthKey: string, variant: 1 | 2) => {
    const daysInM = getDaysInMonth(monthKey);
    pushEntry(monthKey, 1, 'income', variant === 1 ? 720000 : 680000, 'Salary', 'Monthly salary deposit');
    if (variant === 1) {
      pushEntry(monthKey, 16, 'income', 140000, 'Freelance', 'Weekend design project');
    } else {
      pushEntry(monthKey, 18, 'income', 95000, 'Freelance', 'Side consulting fee');
    }

    const monthlyBlueprint: Array<[number, number, string, string]> = [
      [2, 42000, 'Groceries & Market', 'City Mart weekly essentials'],
      [3, 14500, 'Food & Dining', 'Shan noodles & dinner with friends'],
      [4, 18000, 'Transport & Ride', 'Grab rides across downtown'],
      [5, 38000, 'Bills & Utilities', 'Home fiber internet & electricity'],
      [6, 12000, 'Coffee & Snacks', 'Tea shop mohinga & iced coffee'],
      [8, 85000, 'Family & Transfers', 'KBZPay transfer to parents'],
      [9, 26000, 'Food & Dining', 'Hotpot dinner outing'],
      [11, 34000, 'Groceries & Market', 'Fresh produce & rice bag'],
      [12, 16500, 'Transport & Ride', 'Weekday commute & taxi'],
      [14, variant === 1 ? 58000 : 88000, 'Shopping & Lifestyle', variant === 1 ? 'Work shirt & sandals' : 'Sneakers & headphones'],
      [15, 19500, 'Food & Dining', 'Lunch bowls & takeout'],
      [17, 13000, 'Coffee & Snacks', 'Cafe latte & bakery snacks'],
      [19, 22000, 'Entertainment', 'Cinema tickets & popcorn'],
      [21, 39000, 'Groceries & Market', 'Supermarket restock'],
      [22, 15000, 'Health & Pharmacy', 'Vitamins & pharmacy supplies'],
      [24, 24000, 'Food & Dining', 'Weekend BBQ & drinks'],
      [25, 17000, 'Transport & Ride', 'Rainy week Grab rides'],
      [Math.min(27, daysInM), variant === 1 ? 32000 : 48000, 'Shopping & Lifestyle', 'Personal care & accessories'],
      [Math.min(28, daysInM), 14000, 'Food & Dining', 'Month-end dinner'],
    ];

    for (const [day, amt, cat, note] of monthlyBlueprint) {
      pushEntry(monthKey, day, 'expense', amt, cat, note);
    }
  };

  // Seed 2 previous archived months
  const prev1 = getPreviousMonthKey(currentMonthKey, 1);
  const prev2 = getPreviousMonthKey(currentMonthKey, 2);
  seedCompletedMonth(prev1, 1);
  seedCompletedMonth(prev2, 2);

  // Seed current calendar month strictly up to todayDay so every date is real-time valid
  pushEntry(currentMonthKey, 1, 'income', 750000, 'Salary', 'Monthly salary deposit');

  const currentMonthTemplates: Array<[number, number, string, string]> = [
    [1, 36000, 'Bills & Utilities', 'Fiber internet & power bill'],
    [2, 28000, 'Groceries & Market', 'City Mart fresh groceries'],
    [3, 14000, 'Food & Dining', 'Lunch & Shan noodles'],
    [4, 11500, 'Transport & Ride', 'Grab rides to office'],
    [5, 9500, 'Coffee & Snacks', 'Tea shop breakfast & iced latte'],
    [7, 45000, 'Family & Transfers', 'Family support transfer'],
    [8, 22000, 'Food & Dining', 'Weekend dinner with friends'],
    [9, 31000, 'Groceries & Market', 'Market veggies & pantry restock'],
    [10, 14500, 'Transport & Ride', 'Commute & evening taxi'],
    [11, 12500, 'Coffee & Snacks', 'Cafe catch-up & pastries'],
    [13, 52000, 'Shopping & Lifestyle', 'Clothes & phone charger'],
    [14, 19000, 'Food & Dining', 'Thai lunch & dinner delivery'],
    [16, 26000, 'Entertainment', 'Weekend bowling & snacks'],
    [17, 16000, 'Transport & Ride', 'Airport drop-off & Grab'],
    [18, 34000, 'Groceries & Market', 'Weekly grocery run'],
    [20, 29000, 'Food & Dining', 'BBQ night out'],
    [21, 15000, 'Health & Pharmacy', 'Clinic checkup & pharmacy'],
    [22, 13000, 'Coffee & Snacks', 'Iced americano & snacks'],
    [24, 38000, 'Food & Dining', 'Team lunch & dinner takeout'],
    [25, 42000, 'Shopping & Lifestyle', 'Online order & accessories'],
    [26, 21000, 'Transport & Ride', 'Multiple Grab rides across town'],
    [27, 24500, 'Food & Dining', 'Hotpot & milk tea'],
    [28, 16500, 'Coffee & Snacks', 'Specialty coffee & dessert'],
    [29, 32000, 'Groceries & Market', 'End-of-month pantry restock'],
    [30, 18000, 'Food & Dining', 'Evening dinner with family'],
  ];

  // Add all current-month items on or before todayDay
  let addedCurrent = 0;
  for (const [day, amt, cat, note] of currentMonthTemplates) {
    if (day <= todayDay) {
      pushEntry(currentMonthKey, day, 'expense', amt, cat, note);
      addedCurrent++;
    }
  }

  // If today is Day 1 or 2 of the month, add a couple extra entries on Day 1/today so charts look immediate
  if (addedCurrent < 4) {
    pushEntry(currentMonthKey, todayDay, 'expense', 14500, 'Food & Dining', 'Lunch & tea shop');
    pushEntry(currentMonthKey, todayDay, 'expense', 9500, 'Transport & Ride', 'Grab ride');
    pushEntry(currentMonthKey, todayDay, 'expense', 24000, 'Groceries & Market', 'Weekly groceries');
  }

  return entries;
}
