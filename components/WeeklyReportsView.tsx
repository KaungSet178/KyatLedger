'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  CheckCircle2,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLedger } from './LedgerProvider';
import {
  computeCategoryBreakdown,
  formatCompactMMK,
  formatMMK,
  formatMonthLabel,
  formatShortDate,
  formatSignedMMK,
  getTransactionsForWeek,
  sumByType,
} from '@/lib/finance-utils';

interface WeeklyReportsViewProps {
  onOpenNew: () => void;
}

export function WeeklyReportsView({ onOpenNew }: WeeklyReportsViewProps) {
  const {
    currentMonthKey,
    currentMonthWeeks,
    currentRealtimeWeekIndex,
    currentMonthTransactions,
    settings,
    categoryCapsMap,
  } = useLedger();

  const [selectedWeekA, setSelectedWeekA] = useState<number | null>(null);
  const [selectedWeekB, setSelectedWeekB] = useState<number | null>(null);

  const maxWeek = currentMonthWeeks.length || 1;
  const weekAIdx =
    selectedWeekA !== null && selectedWeekA >= 1 && selectedWeekA <= maxWeek
      ? selectedWeekA
      : currentRealtimeWeekIndex;
  const weekBIdx =
    selectedWeekB !== null && selectedWeekB >= 1 && selectedWeekB <= maxWeek
      ? selectedWeekB
      : Math.max(1, currentRealtimeWeekIndex - 1);

  const weeklyOverviewData = useMemo(() => {
    return currentMonthWeeks.map((week) => {
      const txs = getTransactionsForWeek(currentMonthTransactions, week);
      const spent = sumByType(txs, 'expense');
      const income = sumByType(txs, 'income');
      const overCap =
        settings.overallWeeklyCap > 0 && spent > settings.overallWeeklyCap;
      return {
        weekIndex: week.weekIndex,
        label: week.label,
        rangeLabel: week.shortRangeLabel,
        spent,
        income,
        overCap,
      };
    });
  }, [currentMonthWeeks, currentMonthTransactions, settings.overallWeeklyCap]);

  const weekA = useMemo(
    () =>
      currentMonthWeeks.find((w) => w.weekIndex === weekAIdx) ??
      currentMonthWeeks[0],
    [currentMonthWeeks, weekAIdx]
  );
  const weekB = useMemo(
    () =>
      currentMonthWeeks.find((w) => w.weekIndex === weekBIdx) ??
      currentMonthWeeks[0],
    [currentMonthWeeks, weekBIdx]
  );

  const weekATxs = useMemo(
    () => getTransactionsForWeek(currentMonthTransactions, weekA),
    [currentMonthTransactions, weekA]
  );
  const weekBTxs = useMemo(
    () => getTransactionsForWeek(currentMonthTransactions, weekB),
    [currentMonthTransactions, weekB]
  );

  const weekASpent = useMemo(() => sumByType(weekATxs, 'expense'), [weekATxs]);
  const weekBSpent = useMemo(() => sumByType(weekBTxs, 'expense'), [weekBTxs]);
  const weekADailyAvg = weekA
    ? Math.round(weekASpent / Math.max(1, weekA.days.length))
    : 0;
  const weekBDailyAvg = weekB
    ? Math.round(weekBSpent / Math.max(1, weekB.days.length))
    : 0;

  const spendDiff = weekASpent - weekBSpent;
  const spendDiffPct =
    weekBSpent > 0 ? Math.round((spendDiff / weekBSpent) * 100) : null;

  const categoryComparison = useMemo(() => {
    const mapA: Record<string, number> = {};
    const mapB: Record<string, number> = {};
    for (const tx of weekATxs) {
      if (tx.type === 'expense') {
        mapA[tx.category] = (mapA[tx.category] || 0) + tx.amount;
      }
    }
    for (const tx of weekBTxs) {
      if (tx.type === 'expense') {
        mapB[tx.category] = (mapB[tx.category] || 0) + tx.amount;
      }
    }

    const cats = Array.from(new Set([...Object.keys(mapA), ...Object.keys(mapB)]));
    return cats
      .map((category) => {
        const a = mapA[category] || 0;
        const b = mapB[category] || 0;
        const diff = a - b;
        const pct = b > 0 ? Math.round((diff / b) * 100) : null;
        return { category, weekA: a, weekB: b, diff, pct };
      })
      .sort((x, y) => Math.max(y.weekA, y.weekB) - Math.max(x.weekA, x.weekB));
  }, [weekATxs, weekBTxs]);

  // Plain-language weekly digest highlights for Week A
  const digest = useMemo(() => {
    const breakdown = computeCategoryBreakdown(
      weekATxs,
      categoryCapsMap,
      settings.warningThresholdPct
    );
    const topCategory = breakdown[0] ?? null;

    const byDate: Record<string, number> = {};
    for (const tx of weekATxs) {
      if (tx.type === 'expense') {
        byDate[tx.date] = (byDate[tx.date] || 0) + tx.amount;
      }
    }
    const peakDayEntry = Object.entries(byDate).sort((a, b) => b[1] - a[1])[0];

    const cappedCategories = breakdown.filter((c) => c.weeklyLimit > 0);
    const overCapCats = cappedCategories.filter((c) => c.status === 'over');
    const healthyCats = cappedCategories.filter((c) => c.status !== 'over');

    return {
      topCategory,
      peakDay: peakDayEntry
        ? { date: peakDayEntry[0], amount: peakDayEntry[1] }
        : null,
      overCapCats,
      healthyCats,
    };
  }, [weekATxs, categoryCapsMap, settings.warningThresholdPct]);

  if (currentMonthTransactions.length === 0) {
    return (
      <div className="bg-white border border-[#E7E5E0] rounded-2xl p-8 text-center space-y-4">
        <h2 className="font-serif text-xl font-semibold text-[#18181B]">
          No weekly reports for {formatMonthLabel(currentMonthKey)} yet
        </h2>
        <p className="text-sm text-[#64635E] max-w-md mx-auto">
          Log transactions in the current month to unlock week-by-week spending
          charts, cap trends, and category comparisons.
        </p>
        <button
          type="button"
          onClick={onOpenNew}
          className="min-h-[44px] px-5 rounded-xl bg-[#15803D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Log Entry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-xs text-[#64635E]">
          {formatMonthLabel(currentMonthKey)} · Current Month Analysis
        </p>
        <h2 className="font-serif text-2xl font-semibold text-[#18181B] mt-0.5">
          Weekly Reports & Comparisons
        </h2>
      </div>

      {/* Section 1: Weekly Spend vs Weekly Cap Trend */}
      <section className="bg-white border border-[#E7E5E0] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#18181B]">
              Weekly Spending vs. Cap ({formatMonthLabel(currentMonthKey)})
            </h3>
            <p className="text-xs text-[#64635E] mt-0.5">
              Crimson bars mark weeks that exceeded your{' '}
              <span className="font-mono text-[#18181B]">
                {formatMMK(settings.overallWeeklyCap)}
              </span>{' '}
              weekly cap
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#64635E]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#15803D]" />
              Within Cap
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#B91C1C]" />
              Over Cap
            </span>
          </div>
        </div>

        <div className="w-full h-[250px] sm:h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weeklyOverviewData}
              margin={{ top: 14, right: 10, left: -10, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#EFECE6"
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64635E', fontSize: 12 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => formatCompactMMK(v)}
                tick={{ fill: '#64635E', fontSize: 11 }}
                width={50}
              />
              <Tooltip
                cursor={{ fill: '#FAF9F6' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0].payload;
                  return (
                    <div className="bg-white border border-[#E7E5E0] rounded-xl px-3.5 py-2.5 shadow-sm text-xs space-y-1">
                      <p className="font-semibold text-[#18181B]">
                        {row.label} ({row.rangeLabel})
                      </p>
                      <p className="font-mono tabular-nums text-[#64635E]">
                        Spent:{' '}
                        <span
                          className={`font-semibold ${
                            row.overCap ? 'text-[#B91C1C]' : 'text-[#18181B]'
                          }`}
                        >
                          {formatMMK(row.spent)}
                        </span>
                      </p>
                      {row.income > 0 && (
                        <p className="font-mono tabular-nums text-[#15803D]">
                          Income: +{formatMMK(row.income)}
                        </p>
                      )}
                      {settings.overallWeeklyCap > 0 && (
                        <p className="font-mono tabular-nums text-[#64635E]">
                          Status: {row.overCap ? 'Over Weekly Cap' : 'Within Cap'}
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              {settings.overallWeeklyCap > 0 && (
                <ReferenceLine
                  y={settings.overallWeeklyCap}
                  stroke="#B45309"
                  strokeDasharray="5 4"
                  strokeWidth={1.5}
                />
              )}
              <Bar dataKey="spent" radius={[6, 6, 0, 0]} maxBarSize={44}>
                {weeklyOverviewData.map((entry) => (
                  <Cell
                    key={entry.label}
                    fill={entry.overCap ? '#B91C1C' : '#15803D'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Section 2: Side-by-Side Week Comparator */}
      <section className="bg-white border border-[#E7E5E0] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E7E5E0]">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#18181B]">
              Side-by-Side Week Comparator
            </h3>
            <p className="text-xs text-[#64635E] mt-0.5">
              Compare any two weeks in {formatMonthLabel(currentMonthKey)} to spot
              spending shifts
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Primary week"
              value={weekAIdx}
              onChange={(e) => setSelectedWeekA(Number(e.target.value))}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#D6D3CD] text-xs font-semibold text-[#18181B] focus:outline-none focus:border-[#15803D]"
            >
              {currentMonthWeeks.map((w) => (
                <option key={w.id} value={w.weekIndex}>
                  {w.label} ({w.shortRangeLabel})
                </option>
              ))}
            </select>
            <ArrowLeftRight className="w-4 h-4 text-[#64635E] shrink-0" />
            <select
              aria-label="Comparison week"
              value={weekBIdx}
              onChange={(e) => setSelectedWeekB(Number(e.target.value))}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#D6D3CD] text-xs font-semibold text-[#18181B] focus:outline-none focus:border-[#15803D]"
            >
              {currentMonthWeeks.map((w) => (
                <option key={w.id} value={w.weekIndex}>
                  {w.label} ({w.shortRangeLabel})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Comparison Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x divide-[#E7E5E0]">
          <div className="sm:pr-5 space-y-1">
            <p className="text-xs text-[#64635E]">
              {weekA?.label} vs {weekB?.label} Spend
            </p>
            <p className="font-mono text-xl font-semibold text-[#18181B] tabular-nums">
              {formatMMK(weekASpent)}
            </p>
            <p className="text-xs font-mono tabular-nums text-[#64635E]">
              vs {formatMMK(weekBSpent)} ·{' '}
              <span
                className={
                  spendDiff > 0
                    ? 'text-[#B91C1C] font-semibold'
                    : spendDiff < 0
                    ? 'text-[#15803D] font-semibold'
                    : ''
                }
              >
                {formatSignedMMK(spendDiff)}
                {spendDiffPct !== null
                  ? ` (${spendDiffPct > 0 ? '+' : ''}${spendDiffPct}%)`
                  : ''}
              </span>
            </p>
          </div>

          <div className="sm:px-5 space-y-1">
            <p className="text-xs text-[#64635E]">Daily Average ({weekA?.label})</p>
            <p className="font-mono text-xl font-semibold text-[#18181B] tabular-nums">
              {formatMMK(weekADailyAvg)}
            </p>
            <p className="text-xs font-mono tabular-nums text-[#64635E]">
              {weekB?.label} avg: {formatMMK(weekBDailyAvg)} / day
            </p>
          </div>

          <div className="sm:pl-5 space-y-1">
            <p className="text-xs text-[#64635E]">Biggest Driver ({weekA?.label})</p>
            <p className="text-base font-semibold text-[#18181B] truncate">
              {digest.topCategory ? digest.topCategory.category : 'No expenses'}
            </p>
            <p className="text-xs font-mono tabular-nums text-[#64635E]">
              {digest.topCategory
                ? `${formatMMK(digest.topCategory.spent)} (${digest.topCategory.sharePct}% of week)`
                : 'Log expenses to compare'}
            </p>
          </div>
        </div>

        {/* Category-by-Category Comparison Table */}
        {categoryComparison.length > 0 && (
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E5E0] text-xs text-[#64635E]">
                  <th className="py-2.5 pr-3 font-medium">Category</th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {weekA?.label}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {weekB?.label}
                  </th>
                  <th className="py-2.5 pl-3 font-medium text-right">
                    Variance
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EFE9] text-xs sm:text-sm">
                {categoryComparison.map((row) => (
                  <tr key={row.category} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 pr-3 font-medium text-[#18181B]">
                      {row.category}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#18181B]">
                      {formatMMK(row.weekA)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#64635E]">
                      {formatMMK(row.weekB)}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-mono tabular-nums font-medium ${
                        row.diff > 0
                          ? 'text-[#B91C1C]'
                          : row.diff < 0
                          ? 'text-[#15803D]'
                          : 'text-[#64635E]'
                      }`}
                    >
                      {formatSignedMMK(row.diff)}
                      {row.pct !== null && (
                        <span className="text-[11px] opacity-80">
                          {' '}
                          ({row.pct > 0 ? '+' : ''}
                          {row.pct}%)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 3: Computed Plain-Language Weekly Digest */}
      <section className="bg-white border border-[#E7E5E0] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-[#15803D]" />
          <h3 className="font-serif text-lg font-semibold text-[#18181B]">
            {weekA?.label} Digest Summary
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 divide-y md:divide-y-0 md:divide-x divide-[#E7E5E0]">
          <div className="pt-2 md:pt-0 md:pr-5 space-y-1">
            <p className="text-xs text-[#64635E]">Peak Spending Day</p>
            <p className="text-sm font-semibold text-[#18181B]">
              {digest.peakDay
                ? `${formatShortDate(digest.peakDay.date)} · ${formatMMK(
                    digest.peakDay.amount
                  )}`
                : 'No spending recorded'}
            </p>
            <p className="text-xs text-[#64635E]">
              Watch out for recurring triggers on your highest-spend days.
            </p>
          </div>

          <div className="pt-4 md:pt-0 md:px-5 space-y-1">
            <p className="text-xs text-[#64635E]">Categories Over Cap</p>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#18181B]">
              {digest.overCapCats.length > 0 ? (
                <>
                  <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
                  <span className="text-[#B91C1C]">
                    {digest.overCapCats.map((c) => c.category).join(', ')}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                  <span className="text-[#15803D]">Zero caps exceeded</span>
                </>
              )}
            </div>
            <p className="text-xs text-[#64635E]">
              {digest.overCapCats.length > 0
                ? 'Trim these categories next week to protect monthly savings.'
                : 'Every capped category stayed within its weekly guardrail.'}
            </p>
          </div>

          <div className="pt-4 md:pt-0 md:pl-5 space-y-1">
            <p className="text-xs text-[#64635E]">Within Guardrails</p>
            <p className="text-sm font-semibold text-[#18181B]">
              {digest.healthyCats.length}{' '}
              {digest.healthyCats.length === 1 ? 'category' : 'categories'} on
              track
            </p>
            <p className="text-xs text-[#64635E]">
              {digest.healthyCats.length > 0
                ? digest.healthyCats
                    .slice(0, 3)
                    .map((c) => c.category)
                    .join(' · ')
                : 'Add category weekly caps in the Caps tab for granular tracking.'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
