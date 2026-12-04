'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileBarChart2,
  Search,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLedger } from './LedgerProvider';
import { Transaction } from '@/lib/types';
import {
  exportTransactionsToCSV,
  formatCompactMMK,
  formatMMK,
  formatMonthLabel,
  formatShortDate,
  formatSignedMMK,
} from '@/lib/finance-utils';

interface MonthlyArchiveViewProps {
  onEditTransaction: (tx: Transaction) => void;
}

export function MonthlyArchiveView({
  onEditTransaction,
}: MonthlyArchiveViewProps) {
  const {
    currentMonthKey,
    daysRemainingInMonth,
    archivedMonthKeys,
    monthlyReportsMap,
    currentMonthReport,
    pushToast,
  } = useLedger();

  // Default to the latest closed past month if available, otherwise current month closing draft
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [archiveSearch, setArchiveSearch] = useState('');

  const effectiveMonthKey =
    selectedMonthKey &&
    (selectedMonthKey === currentMonthKey ||
      archivedMonthKeys.includes(selectedMonthKey))
      ? selectedMonthKey
      : archivedMonthKeys[0] ?? currentMonthKey;

  const activeReport =
    effectiveMonthKey === currentMonthKey
      ? currentMonthReport
      : monthlyReportsMap[effectiveMonthKey] ?? currentMonthReport;

  const filteredArchivedTxs = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    if (!q) return activeReport.transactions;
    return activeReport.transactions.filter(
      (t) =>
        t.note.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.date.includes(q)
    );
  }, [activeReport.transactions, archiveSearch]);

  const handleExportMonth = () => {
    if (activeReport.transactions.length === 0) return;
    exportTransactionsToCSV(
      activeReport.transactions,
      `kyatledger-report-${activeReport.monthKey}.csv`
    );
    pushToast({
      title: 'Monthly CSV exported',
      description: `${activeReport.monthLabel} (${activeReport.transactions.length} entries)`,
      tone: 'success',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#64635E]">
            Separate Historical Ledger & Automatic End-of-Month Summaries
          </p>
          <h2 className="font-serif text-2xl font-semibold text-[#18181B] mt-0.5">
            Monthly Archive & Reports
          </h2>
        </div>

        <button
          type="button"
          disabled={activeReport.transactions.length === 0}
          onClick={handleExportMonth}
          className="min-h-[44px] px-4 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#18181B]/30 text-xs font-semibold text-[#18181B] inline-flex items-center gap-2 disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export Month CSV
        </button>
      </div>

      {/* Month Switcher Strip (Horizontal scroll on mobile, clean wrapped row on desktop) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {archivedMonthKeys.map((mk) => {
          const rep = monthlyReportsMap[mk];
          const active = effectiveMonthKey === mk;
          return (
            <button
              key={mk}
              type="button"
              onClick={() => {
                setSelectedMonthKey(mk);
                setArchiveSearch('');
              }}
              className={`min-h-[54px] px-4 py-2 rounded-xl border text-left shrink-0 transition-all cursor-pointer ${
                active
                  ? 'bg-[#18181B] border-[#18181B] text-white'
                  : 'bg-white border-[#E7E5E0] text-[#18181B] hover:border-[#18181B]/35'
              }`}
            >
              <p className="text-xs font-semibold whitespace-nowrap">
                {rep?.monthLabel ?? formatMonthLabel(mk)}
              </p>
              <p
                className={`font-mono text-[11px] tabular-nums mt-0.5 whitespace-nowrap ${
                  active ? 'text-[#D6D3CD]' : 'text-[#64635E]'
                }`}
              >
                {rep ? `Spent ${formatCompactMMK(rep.totalExpense)} Ks` : 'Closed'}
              </p>
            </button>
          );
        })}

        {/* Current Month Closing Preview Tab */}
        <button
          type="button"
          onClick={() => {
            setSelectedMonthKey(currentMonthKey);
            setArchiveSearch('');
          }}
          className={`min-h-[54px] px-4 py-2 rounded-xl border text-left shrink-0 transition-all cursor-pointer ${
            effectiveMonthKey === currentMonthKey
              ? 'bg-[#15803D] border-[#15803D] text-white'
              : 'bg-white border-[#E7E5E0] text-[#18181B] hover:border-[#15803D]/40'
          }`}
        >
          <p className="text-xs font-semibold whitespace-nowrap">
            {formatMonthLabel(currentMonthKey)} (In Progress)
          </p>
          <p
            className={`font-mono text-[11px] tabular-nums mt-0.5 whitespace-nowrap ${
              effectiveMonthKey === currentMonthKey
                ? 'text-white/80'
                : 'text-[#64635E]'
            }`}
          >
            {daysRemainingInMonth === 0
              ? 'Closes tonight'
              : `Closes in ${daysRemainingInMonth}d`}
          </p>
        </button>
      </div>

      {/* Note when no past months exist yet */}
      {archivedMonthKeys.length === 0 && (
        <div className="bg-white border border-[#E7E5E0] rounded-2xl px-4 py-3.5 text-xs text-[#64635E] flex items-start gap-2.5">
          <Archive className="w-4 h-4 text-[#18181B] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            No previous completed months are archived yet. At the end of{' '}
            <strong className="text-[#18181B]">
              {formatMonthLabel(currentMonthKey)}
            </strong>
            , your full monthly report will automatically move here and your
            main workspace will reset cleanly for the new month. Below is your
            live end-of-month preview.
          </p>
        </div>
      )}

      {/* Report Title Banner */}
      <section className="bg-white border border-[#E7E5E0] rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E7E5E0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <FileBarChart2 className="w-4 h-4 text-[#15803D] shrink-0" />
            <div>
              <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                {activeReport.monthLabel} Monthly Report
              </h3>
              <p className="text-xs text-[#64635E]">
                {activeReport.isCurrentMonth
                  ? 'Live end-of-month closing draft'
                  : 'Completed month archive · Hidden from main UI'}{' '}
                · {activeReport.transactionCount} entries
              </p>
            </div>
          </div>

          {activeReport.previousMonthDeltaAmount !== null && (
            <div className="text-right">
              <p className="text-[11px] text-[#64635E]">
                vs {activeReport.previousMonthLabel}
              </p>
              <p
                className={`font-mono text-xs font-semibold tabular-nums ${
                  activeReport.previousMonthDeltaAmount > 0
                    ? 'text-[#B91C1C]'
                    : 'text-[#15803D]'
                }`}
              >
                {formatSignedMMK(activeReport.previousMonthDeltaAmount)}
                {activeReport.previousMonthDeltaPct !== null
                  ? ` (${
                      activeReport.previousMonthDeltaPct > 0 ? '+' : ''
                    }${activeReport.previousMonthDeltaPct}%)`
                  : ''}
              </p>
            </div>
          )}
        </div>

        {/* 2x2 Mobile / 4-col Desktop Executive Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E7E5E0]">
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-[#64635E]">Total Income</p>
            <p className="font-mono text-lg sm:text-2xl font-semibold text-[#15803D] tabular-nums">
              {formatMMK(activeReport.totalIncome)}
            </p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-[#64635E]">Total Spent</p>
            <p className="font-mono text-lg sm:text-2xl font-semibold text-[#18181B] tabular-nums">
              {formatMMK(activeReport.totalExpense)}
            </p>
            <p className="font-mono text-[11px] text-[#64635E] tabular-nums">
              Avg {formatMMK(activeReport.dailyAverageExpense)} / day
            </p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-[#64635E]">
              {activeReport.netBalance >= 0 ? 'Net Saved' : 'Net Overspent'}
            </p>
            <p
              className={`font-mono text-lg sm:text-2xl font-semibold tabular-nums ${
                activeReport.netBalance >= 0
                  ? 'text-[#15803D]'
                  : 'text-[#B91C1C]'
              }`}
            >
              {formatSignedMMK(activeReport.netBalance)}
            </p>
            <p className="font-mono text-[11px] text-[#64635E] tabular-nums">
              {activeReport.savingsRatePct !== null
                ? `Savings rate: ${activeReport.savingsRatePct}%`
                : 'No income logged'}
            </p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-xs text-[#64635E]">Top Expense Category</p>
            <p className="text-base sm:text-lg font-semibold text-[#18181B] truncate">
              {activeReport.topCategory}
            </p>
            <p className="font-mono text-[11px] text-[#64635E] tabular-nums">
              {formatMMK(activeReport.topCategoryAmount)}
            </p>
          </div>
        </div>
      </section>

      {/* Charts: Weekly Progression & Category Breakdown */}
      {activeReport.transactions.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Week-by-Week Inside Month Chart */}
          <section className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-2xl p-4 sm:p-6 space-y-4">
            <div>
              <h4 className="font-serif text-lg font-semibold text-[#18181B]">
                Week-by-Week Spending ({activeReport.shortMonthLabel})
              </h4>
              <p className="text-xs text-[#64635E] mt-0.5">
                How spending unfolded across each week of the month
              </p>
            </div>

            <div className="w-full h-[240px] sm:h-[270px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activeReport.weeklyBreakdown}
                  margin={{ top: 12, right: 8, left: -12, bottom: 0 }}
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
                    width={48}
                  />
                  <Tooltip
                    cursor={{ fill: '#FAF9F6' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="bg-white border border-[#E7E5E0] rounded-xl px-3.5 py-2.5 shadow-sm text-xs space-y-1">
                          <p className="font-semibold text-[#18181B]">
                            {d.label} ({d.shortRangeLabel})
                          </p>
                          <p className="font-mono tabular-nums text-[#18181B]">
                            Spent: {formatMMK(d.expense)}
                          </p>
                          {d.income > 0 && (
                            <p className="font-mono tabular-nums text-[#15803D]">
                              Income: +{formatMMK(d.income)}
                            </p>
                          )}
                        </div>
                      );
                    }}
                  />
                  {activeReport.weeklyBreakdown[0]?.cap > 0 && (
                    <ReferenceLine
                      y={activeReport.weeklyBreakdown[0].cap}
                      stroke="#B45309"
                      strokeDasharray="5 4"
                      strokeWidth={1.5}
                    />
                  )}
                  <Bar dataKey="expense" radius={[6, 6, 0, 0]} maxBarSize={42}>
                    {activeReport.weeklyBreakdown.map((w) => (
                      <Cell
                        key={w.label}
                        fill={w.overCap ? '#B91C1C' : '#18181B'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Category Breakdown Donut & Table */}
          <section className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-2xl p-4 sm:p-6 space-y-4">
            <div>
              <h4 className="font-serif text-lg font-semibold text-[#18181B]">
                Category Breakdown
              </h4>
              <p className="text-xs text-[#64635E] mt-0.5">
                Full-month spending distribution in Myanmar Kyats
              </p>
            </div>

            {activeReport.categories.length === 0 ? (
              <p className="text-xs text-[#64635E] py-8 text-center">
                No expenses recorded for this month.
              </p>
            ) : (
              <>
                <div className="w-full h-[165px] relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={activeReport.categories}
                        dataKey="spent"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={74}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {activeReport.categories.map((c) => (
                          <Cell key={c.category} fill={c.color} />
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
                    <span className="text-[11px] text-[#64635E]">Spent</span>
                    <span className="font-mono text-sm font-semibold text-[#18181B] tabular-nums">
                      {formatCompactMMK(activeReport.totalExpense)} Ks
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 max-h-[200px] overflow-y-auto pr-1">
                  {activeReport.categories.map((c) => (
                    <div
                      key={c.category}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="font-medium text-[#18181B] truncate">
                          {c.category}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[#18181B] shrink-0">
                        {formatMMK(c.spent)}{' '}
                        <span className="text-[#64635E]">({c.sharePct}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Archived Month Complete Ledger */}
      <section className="bg-white border border-[#E7E5E0] rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E7E5E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-serif text-lg font-semibold text-[#18181B]">
              {activeReport.monthLabel} Records ({filteredArchivedTxs.length})
            </h4>
            <p className="text-xs text-[#64635E]">
              Complete archived history · Tap any record if you need to correct it
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#64635E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={archiveSearch}
              onChange={(e) => setArchiveSearch(e.target.value)}
              placeholder="Search archived month..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] text-xs text-[#18181B] focus:bg-white focus:border-[#15803D] focus:outline-none"
            />
          </div>
        </div>

        {filteredArchivedTxs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64635E]">
            No entries recorded for {activeReport.monthLabel}.
          </div>
        ) : (
          <div className="divide-y divide-[#EFECE6]">
            {filteredArchivedTxs.map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => onEditTransaction(tx)}
                className="w-full min-h-[58px] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF9F6] text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      tx.type === 'income'
                        ? 'bg-[#F0FDF4] text-[#15803D]'
                        : 'bg-[#FAF9F6] border border-[#E7E5E0] text-[#18181B]'
                    }`}
                  >
                    {tx.type === 'income' ? (
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowUpRight className="w-3.5 h-3.5" />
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
                    tx.type === 'income' ? 'text-[#15803D]' : 'text-[#18181B]'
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
    </div>
  );
}
