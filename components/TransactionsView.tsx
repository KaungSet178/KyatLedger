'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Plus,
  Search,
} from 'lucide-react';
import { useLedger } from './LedgerProvider';
import { NavTab, Transaction } from '@/lib/types';
import {
  exportTransactionsToCSV,
  formatMMK,
  formatMonthLabel,
  formatShortDate,
  getTransactionsForWeek,
  sumByType,
} from '@/lib/finance-utils';

interface TransactionsViewProps {
  onOpenNew: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onNavigate: (tab: NavTab) => void;
}

export function TransactionsView({
  onOpenNew,
  onEditTransaction,
  onNavigate,
}: TransactionsViewProps) {
  const {
    currentMonthKey,
    currentMonthWeeks,
    currentMonthTransactions,
    archivedMonthKeys,
    expenseCategories,
    incomeCategories,
    pushToast,
  } = useLedger();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>(
    'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [weekFilter, setWeekFilter] = useState<string>('all');

  const allCategoryOptions = useMemo(() => {
    const present = currentMonthTransactions.map((t) => t.category);
    return Array.from(
      new Set([...expenseCategories, ...incomeCategories, ...present])
    );
  }, [currentMonthTransactions, expenseCategories, incomeCategories]);

  const filteredTransactions = useMemo(() => {
    let list = currentMonthTransactions;

    if (weekFilter !== 'all') {
      const targetWeek = currentMonthWeeks.find(
        (w) => String(w.weekIndex) === weekFilter
      );
      list = getTransactionsForWeek(list, targetWeek);
    }

    if (typeFilter !== 'all') {
      list = list.filter((t) => t.type === typeFilter);
    }

    if (categoryFilter !== 'all') {
      list = list.filter((t) => t.category === categoryFilter);
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          t.note.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.date.includes(q)
      );
    }

    return list;
  }, [
    currentMonthTransactions,
    weekFilter,
    currentMonthWeeks,
    typeFilter,
    categoryFilter,
    search,
  ]);

  const filteredExpense = useMemo(
    () => sumByType(filteredTransactions, 'expense'),
    [filteredTransactions]
  );
  const filteredIncome = useMemo(
    () => sumByType(filteredTransactions, 'income'),
    [filteredTransactions]
  );

  const handleExport = () => {
    if (filteredTransactions.length === 0) return;
    exportTransactionsToCSV(
      filteredTransactions,
      `kyatledger-${currentMonthKey}.csv`
    );
    pushToast({
      title: 'CSV exported',
      description: `${filteredTransactions.length} entries from ${formatMonthLabel(
        currentMonthKey
      )}`,
      tone: 'success',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#64635E]">
            {formatMonthLabel(currentMonthKey)} · Current Month Only
          </p>
          <h2 className="font-serif text-2xl font-semibold text-[#18181B] mt-0.5">
            Transactions Ledger
          </h2>
        </div>

        <button
          type="button"
          disabled={filteredTransactions.length === 0}
          onClick={handleExport}
          className="min-h-[44px] px-4 rounded-xl bg-white border border-[#E7E5E0] hover:border-[#18181B]/30 text-xs font-semibold text-[#18181B] inline-flex items-center gap-2 disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* Filter Bar */}
      <section className="bg-white border border-[#E7E5E0] rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#64635E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search note, merchant, or category..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] focus:bg-white focus:border-[#15803D] focus:outline-none text-sm text-[#18181B] placeholder:text-[#9C9990]"
            />
          </div>

          {/* Type Segmented Control */}
          <div className="md:col-span-3 grid grid-cols-3 gap-1 p-1 bg-[#F2EFEA] rounded-xl">
            {(['all', 'expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`min-h-[36px] rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${
                  typeFilter === t
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#64635E] hover:text-[#18181B]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Category Dropdown */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] text-xs font-medium text-[#18181B] focus:outline-none focus:border-[#15803D]"
            >
              <option value="all">All Categories</option>
              {allCategoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Week Dropdown */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by week"
              value={weekFilter}
              onChange={(e) => setWeekFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] text-xs font-medium text-[#18181B] focus:outline-none focus:border-[#15803D]"
            >
              <option value="all">All Weeks</option>
              {currentMonthWeeks.map((w) => (
                <option key={w.id} value={String(w.weekIndex)}>
                  {w.label} ({w.shortRangeLabel})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Unboxed Filter Summary Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#64635E]">
          <span>
            Showing <strong className="text-[#18181B]">{filteredTransactions.length}</strong>{' '}
            {filteredTransactions.length === 1 ? 'entry' : 'entries'} in{' '}
            {formatMonthLabel(currentMonthKey)}
          </span>
          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span className="text-[#15803D]">+{formatMMK(filteredIncome)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#18181B]">-{formatMMK(filteredExpense)}</span>
          </div>
        </div>
      </section>

      {/* Ledger Listing */}
      <section className="bg-white border border-[#E7E5E0] rounded-2xl overflow-hidden">
        {filteredTransactions.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-[#18181B]">
              No matching entries in {formatMonthLabel(currentMonthKey)}
            </p>
            <p className="text-xs text-[#64635E]">
              {currentMonthTransactions.length === 0
                ? 'Log your first expense or income entry for this month.'
                : 'Try adjusting your search or filter selections.'}
            </p>
            {currentMonthTransactions.length === 0 && (
              <button
                type="button"
                onClick={onOpenNew}
                className="min-h-[44px] px-4 rounded-xl bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Log Transaction
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Tap-to-Edit Rows */}
            <div className="lg:hidden divide-y divide-[#EFECE6]">
              {filteredTransactions.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onEditTransaction(tx)}
                  className="w-full min-h-[62px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF9F6] active:bg-[#F3F1EC] text-left transition-colors cursor-pointer"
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
                      tx.type === 'income' ? 'text-[#15803D]' : 'text-[#18181B]'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatMMK(tx.amount)}
                  </span>
                </button>
              ))}
            </div>

            {/* Desktop High-Density Editorial Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E5E0] bg-[#FAF9F6] text-xs text-[#64635E]">
                    <th className="py-3 pl-6 pr-3 font-medium">Date</th>
                    <th className="py-3 px-3 font-medium">Description</th>
                    <th className="py-3 px-3 font-medium">Category</th>
                    <th className="py-3 px-3 font-medium">Type</th>
                    <th className="py-3 pl-3 pr-6 font-medium text-right">
                      Amount (MMK)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EFE9] text-sm">
                  {filteredTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => onEditTransaction(tx)}
                      className="hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                    >
                      <td className="py-3 pl-6 pr-3 font-mono text-xs text-[#64635E] tabular-nums whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-3 px-3 font-medium text-[#18181B] max-w-[320px] truncate">
                        {tx.note || '—'}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#64635E] whitespace-nowrap">
                        {tx.category}
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            tx.type === 'income'
                              ? 'text-[#15803D] font-medium'
                              : 'text-[#64635E]'
                          }
                        >
                          {tx.type === 'income' ? 'Income' : 'Expense'}
                        </span>
                      </td>
                      <td
                        className={`py-3 pl-3 pr-6 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-[#15803D]'
                            : 'text-[#18181B]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatMMK(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Quiet Link to Previous Months Archive */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-1 text-xs text-[#64635E]">
        <div className="flex items-center gap-2">
          <Archive className="w-4 h-4 text-[#18181B] shrink-0" />
          <span>
            Previous months&apos; records are kept separate from this main view (
            {archivedMonthKeys.length}{' '}
            {archivedMonthKeys.length === 1 ? 'archived month' : 'archived months'}
            ).
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('archive')}
          className="font-semibold text-[#15803D] hover:underline whitespace-nowrap cursor-pointer"
        >
          View Monthly Archive
        </button>
      </div>
    </div>
  );
}
