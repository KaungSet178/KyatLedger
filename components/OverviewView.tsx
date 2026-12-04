'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLedger } from './LedgerProvider';
import { NavTab, Transaction } from '@/lib/types';
import {
  computeCapAlerts,
  computeCategoryBreakdown,
  computeDailyComparisonSeries,
  formatCompactMMK,
  formatMMK,
  formatMonthLabel,
  formatShortDate,
  formatSignedMMK,
  getTransactionsForWeek,
  sumByType,
} from '@/lib/finance-utils';

interface OverviewViewProps {
  onOpenNew: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewView({
  onOpenNew,
  onEditTransaction,
  onNavigate,
}: OverviewViewProps) {
  const {
    currentMonthKey,
    daysRemainingInMonth,
    currentMonthWeeks,
    activeWeekIndex,
    setActiveWeekIndex,
    currentRealtimeWeekIndex,
    currentMonthTransactions,
    archivedMonthKeys,
    monthlyReportsMap,
    settings,
    categoryCapsMap,
    categoryColorsMap,
    hasSampleData,
    loadSampleData,
    clearSampleData,
    busyAction,
  } = useLedger();

  const [dismissedMonthBanner, setDismissedMonthBanner] = useState(false);

  const selectedWeek = useMemo(
    () =>
      currentMonthWeeks.find((w) => w.weekIndex === activeWeekIndex) ??
      currentMonthWeeks[currentMonthWeeks.length - 1],
    [currentMonthWeeks, activeWeekIndex]
  );

  const previousWeek = useMemo(
    () =>
      activeWeekIndex > 1
        ? currentMonthWeeks.find((w) => w.weekIndex === activeWeekIndex - 1)
        : undefined,
    [currentMonthWeeks, activeWeekIndex]
  );

  const weekTransactions = useMemo(
    () => getTransactionsForWeek(currentMonthTransactions, selectedWeek),
    [currentMonthTransactions, selectedWeek]
  );

  const prevWeekTransactions = useMemo(
    () => getTransactionsForWeek(currentMonthTransactions, previousWeek),
    [currentMonthTransactions, previousWeek]
  );

  const monthIncomeLogged = useMemo(
    () => sumByType(currentMonthTransactions, 'income'),
    [currentMonthTransactions]
  );
  const monthExpense = useMemo(
    () => sumByType(currentMonthTransactions, 'expense'),
    [currentMonthTransactions]
  );
  const effectiveMonthIncome =
    monthIncomeLogged > 0 ? monthIncomeLogged : settings.monthlyIncomeTarget;
  const monthIncomeRemaining = effectiveMonthIncome - monthExpense;
  const monthIncomeUsedPct =
    effectiveMonthIncome > 0
      ? Math.round((monthExpense / effectiveMonthIncome) * 100)
      : 0;

  const weekExpense = useMemo(
    () => sumByType(weekTransactions, 'expense'),
    [weekTransactions]
  );
  const prevWeekExpense = useMemo(
    () => sumByType(prevWeekTransactions, 'expense'),
    [prevWeekTransactions]
  );
  const weekDeltaAmount = previousWeek ? weekExpense - prevWeekExpense : null;
  const weekDeltaPct =
    previousWeek && prevWeekExpense > 0
      ? Math.round(((weekExpense - prevWeekExpense) / prevWeekExpense) * 100)
      : null;

  const overallCap = settings.overallWeeklyCap;
  const overallCapRemaining = overallCap - weekExpense;
  const overallCapPct =
    overallCap > 0 ? Math.round((weekExpense / overallCap) * 100) : 0;
  const overallCapStatus =
    overallCap <= 0
      ? 'Uncapped'
      : overallCapPct >= 100
      ? 'Over Cap'
      : overallCapPct >= settings.warningThresholdPct
      ? 'Near Cap'
      : 'On Track';

  const alerts = useMemo(
    () =>
      computeCapAlerts(
        weekTransactions,
        settings.overallWeeklyCap,
        categoryCapsMap,
        settings.warningThresholdPct
      ),
    [
      weekTransactions,
      settings.overallWeeklyCap,
      categoryCapsMap,
      settings.warningThresholdPct,
    ]
  );

  const dailySeries = useMemo(
    () =>
      computeDailyComparisonSeries(
        selectedWeek,
        previousWeek,
        currentMonthTransactions
      ),
    [selectedWeek, previousWeek, currentMonthTransactions]
  );

  const categoryBreakdown = useMemo(
    () =>
      computeCategoryBreakdown(
        weekTransactions,
        categoryCapsMap,
        settings.warningThresholdPct,
        categoryColorsMap
      ),
    [
      weekTransactions,
      categoryCapsMap,
      settings.warningThresholdPct,
      categoryColorsMap,
    ]
  );

  const latestArchivedMonthKey = archivedMonthKeys[0];
  const latestArchivedReport = latestArchivedMonthKey
    ? monthlyReportsMap[latestArchivedMonthKey]
    : null;

  const showEndOfMonthNotice =
    !dismissedMonthBanner &&
    (daysRemainingInMonth <= 3 || Boolean(latestArchivedReport));

  const isCurrentMonthEmpty = currentMonthTransactions.length === 0;

  return (
    <div className="space-y-6">
      {/* Month-End / Archive Notice Banner */}
      {showEndOfMonthNotice && (
        <div className="bg-white border border-[#E7E5E0] rounded-2xl px-4 py-3.5 sm:px-5 flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <Archive className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-xs sm:text-sm text-[#18181B] leading-snug">
              {daysRemainingInMonth <= 3 ? (
                <>
                  <strong>{formatMonthLabel(currentMonthKey)}</strong> closes in{' '}
                  {daysRemainingInMonth === 0
                    ? 'today'
                    : `${daysRemainingInMonth} ${
                        daysRemainingInMonth === 1 ? 'day' : 'days'
                      }`}
                  . Preview your end-of-month summary in Monthly Archive.
                </>
              ) : (
                <>
                  <strong>{latestArchivedReport?.monthLabel}</strong> closed at{' '}
                  <span className="font-mono tabular-nums">
                    {formatMMK(latestArchivedReport?.totalExpense ?? 0)}
                  </span>{' '}
                  spent. Previous records stay tucked safely in Monthly Archive.
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('archive')}
              className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap cursor-pointer"
            >
              Open Archive
            </button>
            <button
              type="button"
              onClick={() => setDismissedMonthBanner(true)}
              aria-label="Dismiss notice"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#64635E] hover:text-[#18181B] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Sample Data Strip (quiet unboxed metadata) */}
      {hasSampleData && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#64635E]">
          <span>
            Viewing sample Myanmar Kyats entries across {formatMonthLabel(currentMonthKey)} & 2 archived months
          </span>
          <button
            type="button"
            onClick={clearSampleData}
            disabled={busyAction}
            className="font-semibold text-[#B91C1C] hover:underline disabled:opacity-50 cursor-pointer"
          >
            {busyAction ? 'Clearing...' : 'Clear sample data'}
          </button>
        </div>
      )}

      {/* Current-Month Week Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-[#64635E]">
            {formatMonthLabel(currentMonthKey)} · Current Month Only
          </p>
          <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#18181B] mt-0.5">
            {selectedWeek?.label} ({selectedWeek?.rangeLabel})
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {activeWeekIndex !== currentRealtimeWeekIndex && (
            <button
              type="button"
              onClick={() => setActiveWeekIndex(currentRealtimeWeekIndex)}
              className="min-h-[44px] px-3 rounded-xl bg-white border border-[#E7E5E0] text-xs font-medium text-[#15803D] hover:border-[#15803D]/40 transition-colors whitespace-nowrap cursor-pointer"
            >
              This Week
            </button>
          )}
          <div className="inline-flex items-center bg-white border border-[#E7E5E0] rounded-xl p-0.5">
            <button
              type="button"
              disabled={activeWeekIndex <= 1}
              onClick={() => setActiveWeekIndex(Math.max(1, activeWeekIndex - 1))}
              aria-label="Previous week"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#18181B] hover:bg-[#FAF9F6] disabled:opacity-30 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-mono text-xs font-medium text-[#18181B] tabular-nums whitespace-nowrap">
              W{activeWeekIndex} / W{currentMonthWeeks.length}
            </span>
            <button
              type="button"
              disabled={activeWeekIndex >= currentMonthWeeks.length}
              onClick={() =>
                setActiveWeekIndex(
                  Math.min(currentMonthWeeks.length, activeWeekIndex + 1)
                )
              }
              aria-label="Next week"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#18181B] hover:bg-[#FAF9F6] disabled:opacity-30 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty State for Current Month */}
      {isCurrentMonthEmpty ? (
        <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 sm:p-10 text-center space-y-5">
          <div className="max-w-md mx-auto space-y-2">
            <p className="text-xs font-medium text-[#15803D]">
              Fresh Slate · {formatMonthLabel(currentMonthKey)}
            </p>
            <h3 className="font-serif text-2xl font-semibold text-[#18181B] [text-wrap:balance]">
              No entries logged yet this month
            </h3>
            <p className="text-sm text-[#64635E] leading-relaxed">
              Start by logging your monthly income or today&apos;s expenses in
              Myanmar Kyats, or load realistic sample data to preview weekly
              comparison charts and past monthly archive reports.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenNew}
              className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Log First Transaction
            </button>
            <button
              type="button"
              onClick={loadSampleData}
              disabled={busyAction}
              className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-[#FAF9F6] border border-[#D6D3CD] hover:border-[#18181B]/40 text-sm font-medium text-[#18181B] transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#B45309]" />
              {busyAction ? 'Loading Sample Data...' : 'Load Sample MMK Data'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 2x2 Mobile / 4-Col Desktop Editorial KPI Strip */}
          <section
            aria-label="Key monthly and weekly figures"
            className="bg-white border border-[#E7E5E0] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E7E5E0] overflow-hidden"
          >
            {/* 1. Selected Week Spend */}
            <div className="p-4 sm:p-5 space-y-1.5">
              <p className="text-xs text-[#64635E]">
                {selectedWeek?.label} Spend
              </p>
              <p className="font-mono text-lg sm:text-2xl font-semibold text-[#18181B] tabular-nums tracking-tight">
                {formatMMK(weekExpense)}
              </p>
              <p className="text-[11px] sm:text-xs font-mono tabular-nums text-[#64635E]">
                {weekDeltaAmount !== null ? (
                  <span
                    className={
                      weekDeltaAmount > 0
                        ? 'text-[#B91C1C]'
                        : weekDeltaAmount < 0
                        ? 'text-[#15803D]'
                        : 'text-[#64635E]'
                    }
                  >
                    {formatSignedMMK(weekDeltaAmount)}
                    {weekDeltaPct !== null ? ` (${weekDeltaPct > 0 ? '+' : ''}${weekDeltaPct}%)` : ''}{' '}
                    vs W{activeWeekIndex - 1}
                  </span>
                ) : (
                  'First week of month'
                )}
              </p>
            </div>

            {/* 2. Weekly Cap Status */}
            <div className="p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#64635E]">Weekly Cap</p>
                <span
                  className={`text-[11px] font-semibold ${
                    overallCapStatus === 'Over Cap'
                      ? 'text-[#B91C1C]'
                      : overallCapStatus === 'Near Cap'
                      ? 'text-[#B45309]'
                      : 'text-[#15803D]'
                  }`}
                >
                  {overallCapStatus}
                </span>
              </div>
              <p
                className={`font-mono text-lg sm:text-2xl font-semibold tabular-nums tracking-tight ${
                  overallCapRemaining < 0 ? 'text-[#B91C1C]' : 'text-[#18181B]'
                }`}
              >
                {overallCap > 0
                  ? overallCapRemaining >= 0
                    ? `${formatMMK(overallCapRemaining)}`
                    : `-${formatMMK(Math.abs(overallCapRemaining))}`
                  : 'No Cap'}
              </p>
              <p className="text-[11px] sm:text-xs font-mono text-[#64635E] tabular-nums">
                {overallCap > 0
                  ? overallCapRemaining >= 0
                    ? `Left of ${formatMMK(overallCap)} (${overallCapPct}%)`
                    : `Over ${formatMMK(overallCap)} (${overallCapPct}%)`
                  : 'Set a cap in Caps tab'}
              </p>
            </div>

            {/* 3. Month Income */}
            <div className="p-4 sm:p-5 space-y-1.5">
              <p className="text-xs text-[#64635E]">
                {monthIncomeLogged > 0 ? 'Month Income' : 'Income Target'}
              </p>
              <p className="font-mono text-lg sm:text-2xl font-semibold text-[#15803D] tabular-nums tracking-tight">
                {formatMMK(effectiveMonthIncome)}
              </p>
              <p className="text-[11px] sm:text-xs text-[#64635E]">
                {monthIncomeLogged > 0
                  ? `Spent ${formatMMK(monthExpense)} this month`
                  : 'Log salary to replace target'}
              </p>
            </div>

            {/* 4. Remaining Monthly Income */}
            <div className="p-4 sm:p-5 space-y-1.5">
              <p className="text-xs text-[#64635E]">Income Remaining</p>
              <p
                className={`font-mono text-lg sm:text-2xl font-semibold tabular-nums tracking-tight ${
                  monthIncomeRemaining < 0 ? 'text-[#B91C1C]' : 'text-[#18181B]'
                }`}
              >
                {formatMMK(monthIncomeRemaining)}
              </p>
              <p className="text-[11px] sm:text-xs font-mono tabular-nums text-[#64635E]">
                {effectiveMonthIncome > 0
                  ? `${monthIncomeUsedPct}% of month income used`
                  : 'Add income to track ratio'}
              </p>
            </div>
          </section>

          {/* Overspend & Cap Alert Panel */}
          {alerts.length > 0 && (
            <section
              aria-label="Weekly cap alerts"
              className="bg-white border border-[#FECACA] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                  <h3 className="text-sm font-semibold text-[#18181B]">
                    Weekly Spending Guardrail Alerts ({alerts.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('caps')}
                  className="text-xs font-semibold text-[#18181B] hover:text-[#15803D] flex items-center gap-1 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Adjust Caps
                </button>
              </div>

              <div className="divide-y divide-[#F3ECEA]">
                {alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm">
                      <span
                        className={`font-semibold ${
                          alert.status === 'over'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                        }`}
                      >
                        {alert.status === 'over' ? 'Over Cap' : 'Near Cap'}
                      </span>
                      <span className="text-[#D6D3CD]" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-medium text-[#18181B]">
                        {alert.label}
                      </span>
                    </div>
                    <div className="font-mono text-xs tabular-nums text-[#64635E]">
                      <span className="text-[#18181B] font-medium">
                        {formatMMK(alert.spent)}
                      </span>{' '}
                      / {formatMMK(alert.limit)} ({alert.pct}% ·{' '}
                      {alert.diff > 0
                        ? `exceeded by ${formatMMK(alert.diff)}`
                        : `${formatMMK(Math.abs(alert.diff))} left`}
                      )
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Side-by-Side Desktop / Stacked Mobile Visual Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Daily Spend vs Last Week Comparison Chart */}
            <section className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-2xl p-4 sm:p-6 flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                    Daily Spending Comparison
                  </h3>
                  <p className="text-xs text-[#64635E] mt-0.5">
                    {previousWeek
                      ? `${selectedWeek?.label} (${selectedWeek?.shortRangeLabel}) vs. ${previousWeek.label} (${previousWeek.shortRangeLabel})`
                      : `${selectedWeek?.label} (${selectedWeek?.rangeLabel}) daily spend`}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#64635E]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#18181B]" />
                    {selectedWeek?.label}
                  </span>
                  {previousWeek && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#D6D3CD]" />
                      {previousWeek.label}
                    </span>
                  )}
                </div>
              </div>

              <div className="w-full h-[250px] sm:h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailySeries}
                    margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
                    barGap={4}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EFECE6"
                    />
                    <XAxis
                      dataKey="day"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#64635E', fontSize: 12 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatCompactMMK(v)}
                      tick={{ fill: '#64635E', fontSize: 11 }}
                      width={48}
                    />
                    <Tooltip
                      cursor={{ fill: '#FAF9F6' }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        return (
                          <div className="bg-white border border-[#E7E5E0] rounded-xl px-3.5 py-2.5 shadow-sm text-xs space-y-1">
                            <p className="font-semibold text-[#18181B]">
                              {label}
                            </p>
                            {payload.map((entry) => (
                              <p
                                key={String(entry.dataKey)}
                                className="font-mono tabular-nums text-[#64635E]"
                              >
                                {entry.name}:{' '}
                                <span className="text-[#18181B] font-medium">
                                  {formatMMK(Number(entry.value || 0))}
                                </span>
                              </p>
                            ))}
                          </div>
                        );
                      }}
                    />
                    {previousWeek && (
                      <Bar
                        dataKey="previous"
                        name={previousWeek.label}
                        fill="#D6D3CD"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                      />
                    )}
                    <Bar
                      dataKey="current"
                      name={selectedWeek?.label || 'This Week'}
                      fill="#18181B"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Spending by Category Donut & Ranked Cap Bars */}
            <section className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-2xl p-4 sm:p-6 flex flex-col space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                    Where Your Kyats Went
                  </h3>
                  <p className="text-xs text-[#64635E] mt-0.5">
                    {selectedWeek?.label} category share & weekly caps
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Full Report
                </button>
              </div>

              {categoryBreakdown.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-10 text-center text-xs text-[#64635E]">
                  No expenses logged during {selectedWeek?.label} yet.
                </div>
              ) : (
                <>
                  <div className="w-full h-[170px] relative">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryBreakdown}
                          dataKey="spent"
                          nameKey="category"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={76}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {categoryBreakdown.map((item) => (
                            <Cell key={item.category} fill={item.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const d = payload[0].payload;
                            return (
                              <div className="bg-white border border-[#E7E5E0] rounded-xl px-3 py-2 shadow-sm text-xs">
                                <p className="font-semibold text-[#18181B]">
                                  {d.category}
                                </p>
                                <p className="font-mono tabular-nums text-[#64635E]">
                                  {formatMMK(d.spent)} ({d.sharePct}%)
                                </p>
                              </div>
                            );
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[11px] text-[#64635E]">Total</span>
                      <span className="font-mono text-sm font-semibold text-[#18181B] tabular-nums">
                        {formatCompactMMK(weekExpense)} Ks
                      </span>
                    </div>
                  </div>

                  {/* Ranked Category List with Cap Bars */}
                  <div className="space-y-3 pt-1">
                    {categoryBreakdown.slice(0, 5).map((cat) => {
                      const barPct =
                        cat.capPct !== null
                          ? Math.min(100, cat.capPct)
                          : Math.min(100, cat.sharePct);
                      const barColor =
                        cat.status === 'over'
                          ? '#B91C1C'
                          : cat.status === 'near'
                          ? '#B45309'
                          : cat.color;
                      return (
                        <div key={cat.category} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="font-medium text-[#18181B] truncate">
                              {cat.category}
                            </span>
                            <span className="font-mono tabular-nums text-[#18181B] shrink-0">
                              {formatMMK(cat.spent)}
                              <span className="text-[#64635E]">
                                {' '}
                                · {cat.sharePct}%
                              </span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#F1EFEA] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${barPct}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          </div>
                          {cat.weeklyLimit > 0 && (
                            <p className="text-[11px] font-mono tabular-nums text-[#64635E] flex items-center justify-between">
                              <span>
                                Cap: {formatMMK(cat.weeklyLimit)} ({cat.capPct}%)
                              </span>
                              <span
                                className={
                                  cat.status === 'over'
                                    ? 'text-[#B91C1C] font-semibold'
                                    : cat.status === 'near'
                                    ? 'text-[#B45309] font-semibold'
                                    : 'text-[#15803D]'
                                }
                              >
                                {cat.status === 'over'
                                  ? 'Over Cap'
                                  : cat.status === 'near'
                                  ? 'Near Cap'
                                  : 'On Track'}
                              </span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>

          {/* Selected Week Entries (Tap-to-Edit Mobile Rows / Crisp Desktop Table) */}
          <section className="bg-white border border-[#E7E5E0] rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                  {selectedWeek?.label} Entries
                </h3>
                <p className="text-xs text-[#64635E]">
                  {weekTransactions.length}{' '}
                  {weekTransactions.length === 1 ? 'record' : 'records'} · Tap any
                  row to edit
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('ledger')}
                className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap cursor-pointer"
              >
                All Month Entries
              </button>
            </div>

            {weekTransactions.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-3">
                <p className="text-sm text-[#64635E]">
                  No transactions recorded in {selectedWeek?.label} (
                  {selectedWeek?.rangeLabel}).
                </p>
                <button
                  type="button"
                  onClick={onOpenNew}
                  className="min-h-[44px] px-4 rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-[#27272A] transition-colors cursor-pointer"
                >
                  Log Entry
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#EFECE6]">
                {weekTransactions.slice(0, 10).map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onEditTransaction(tx)}
                    className="w-full min-h-[60px] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF9F6] active:bg-[#F3F1EC] transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          tx.type === 'income'
                            ? 'bg-[#F0FDF4] text-[#15803D]'
                            : 'bg-[#FAF9F6] border border-[#E7E5E0] text-[#18181B]'
                        }`}
                      >
                        {tx.type === 'income' ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#18181B] truncate">
                          {tx.note || tx.category}
                        </p>
                        <p className="text-xs text-[#64635E] truncate">
                          {tx.category} · {formatShortDate(tx.date)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                        tx.type === 'income'
                          ? 'text-[#15803D]'
                          : 'text-[#18181B]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatMMK(tx.amount)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
