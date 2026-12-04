'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useLedger } from './LedgerProvider';
import { Transaction, TransactionType } from '@/lib/types';
import {
  CATEGORY_PALETTE,
  findWeekIndexForDate,
  formatMMK,
  formatMonthLabel,
  getCategoryColor,
  getTransactionsForWeek,
  slugifyCategoryKey,
  sumByType,
} from '@/lib/finance-utils';

interface TransactionSheetProps {
  open: boolean;
  editingTransaction: Transaction | null;
  defaultType?: TransactionType;
  onClose: () => void;
}

const QUICK_CHIPS_EXPENSE = [3000, 5000, 10000, 25000, 50000];
const QUICK_CHIPS_INCOME = [50000, 100000, 300000, 500000];

function TransactionSheetPanel({
  editingTransaction,
  defaultType,
  onClose,
}: {
  editingTransaction: Transaction | null;
  defaultType: TransactionType;
  onClose: () => void;
}) {
  const {
    todayISO,
    currentMonthKey,
    currentMonthWeeks,
    currentMonthTransactions,
    settings,
    categoryCapsMap,
    categoryColorsMap,
    expenseCategories,
    incomeCategories,
    createCategory,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    pushToast,
  } = useLedger();

  const initialType: TransactionType = editingTransaction?.type ?? defaultType;
  const initialCategory =
    editingTransaction?.category ??
    (initialType === 'income'
      ? incomeCategories[0] || 'Salary'
      : expenseCategories[0] || 'Food & Dining');

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountRaw, setAmountRaw] = useState(
    editingTransaction ? String(editingTransaction.amount) : ''
  );
  const [category, setCategory] = useState<string>(initialCategory);
  const [date, setDate] = useState<string>(
    editingTransaction?.date ?? todayISO
  );
  const [note, setNote] = useState(editingTransaction?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Quick inline category creator
  const [showNewCat, setShowNewCat] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickCatColor, setQuickCatColor] = useState<string>(
    CATEGORY_PALETTE[0]
  );
  const [addingQuickCat, setAddingQuickCat] = useState(false);

  const categoriesForType = useMemo(() => {
    const base = type === 'income' ? incomeCategories : expenseCategories;
    if (
      editingTransaction &&
      editingTransaction.type === type &&
      editingTransaction.category &&
      !base.includes(editingTransaction.category)
    ) {
      return [editingTransaction.category, ...base];
    }
    return base;
  }, [type, incomeCategories, expenseCategories, editingTransaction]);

  const handleQuickCreateCategory = async () => {
    const trimmed = quickCatName.trim().slice(0, 40);
    if (!trimmed) return;
    setAddingQuickCat(true);
    setFormError(null);
    try {
      const created = await createCategory({
        name: trimmed,
        type,
        color: quickCatColor,
      });
      setCategory(created.name);
      setQuickCatName('');
      setShowNewCat(false);
      pushToast({
        title: 'Category created',
        description: `Selected "${created.name}"`,
        tone: 'success',
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to create category.'
      );
    } finally {
      setAddingQuickCat(false);
    }
  };

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const nextList =
      nextType === 'income' ? incomeCategories : expenseCategories;
    if (!nextList.includes(category)) {
      setCategory(nextList[0] || 'Other');
    }
  };

  const parsedAmount = useMemo(() => {
    const digits = amountRaw.replace(/[^0-9]/g, '');
    return digits ? Math.min(1000000000, parseInt(digits, 10)) : 0;
  }, [amountRaw]);

  const handleQuickAdd = (increment: number) => {
    const next = Math.min(1000000000, parsedAmount + increment);
    setAmountRaw(String(next));
    setFormError(null);
  };

  const selectedMonthKey = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date.slice(0, 7)
    : currentMonthKey;
  const isPastMonthDate = selectedMonthKey < currentMonthKey;
  const isCurrentMonthDate = selectedMonthKey === currentMonthKey;

  const capImpact = useMemo(() => {
    if (type !== 'expense' || !isCurrentMonthDate || parsedAmount <= 0) {
      return null;
    }

    const weekIdx = findWeekIndexForDate(currentMonthWeeks, date);
    const targetWeek = currentMonthWeeks.find((w) => w.weekIndex === weekIdx);
    if (!targetWeek) return null;

    const existingWeekTxs = getTransactionsForWeek(
      currentMonthTransactions,
      targetWeek
    ).filter((t) => t.id !== editingTransaction?.id);

    const overallBefore = sumByType(existingWeekTxs, 'expense');
    const overallAfter = overallBefore + parsedAmount;
    const overallLimit = settings.overallWeeklyCap;
    const overallPct =
      overallLimit > 0 ? Math.round((overallAfter / overallLimit) * 100) : null;

    const catCap = categoryCapsMap[slugifyCategoryKey(category)];
    const catLimit = catCap?.weeklyLimit ?? 0;
    const catBefore = existingWeekTxs
      .filter((t) => t.type === 'expense' && t.category === category)
      .reduce((acc, t) => acc + t.amount, 0);
    const catAfter = catBefore + parsedAmount;
    const catPct =
      catLimit > 0 ? Math.round((catAfter / catLimit) * 100) : null;

    if (overallPct === null && catPct === null) return null;

    const isOver =
      (overallPct !== null && overallPct >= 100) ||
      (catPct !== null && catPct >= 100);
    const isNear =
      !isOver &&
      ((overallPct !== null && overallPct >= settings.warningThresholdPct) ||
        (catPct !== null && catPct >= settings.warningThresholdPct));

    return {
      weekLabel: targetWeek.label,
      overallAfter,
      overallLimit,
      overallPct,
      catAfter,
      catLimit,
      catPct,
      tone: isOver ? 'danger' : isNear ? 'warning' : 'ok',
    };
  }, [
    type,
    isCurrentMonthDate,
    parsedAmount,
    currentMonthWeeks,
    date,
    currentMonthTransactions,
    editingTransaction?.id,
    settings.overallWeeklyCap,
    settings.warningThresholdPct,
    categoryCapsMap,
    category,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0) {
      setFormError('Enter an amount greater than 0 Ks.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('Choose a valid calendar date.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, {
          type,
          amount: parsedAmount,
          category,
          note,
          date,
        });
        pushToast({
          title: 'Entry updated',
          description: `${formatMMK(parsedAmount)} · ${category}`,
          tone: 'success',
        });
      } else {
        const res = await addTransaction({
          type,
          amount: parsedAmount,
          category,
          note,
          date,
        });
        pushToast({
          title: res.archived
            ? `Filed to ${formatMonthLabel(selectedMonthKey)} Archive`
            : `${type === 'income' ? 'Income' : 'Expense'} logged`,
          description: `${formatMMK(parsedAmount)} · ${category}`,
          tone: capImpact?.tone === 'danger' ? 'danger' : 'success',
        });
      }
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save entry.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTransaction) return;
    setSaving(true);
    try {
      await deleteTransaction(editingTransaction.id);
      pushToast({
        title: 'Entry removed',
        description: `${formatMMK(editingTransaction.amount)} · ${editingTransaction.category}`,
      });
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to delete entry.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ y: '100%', opacity: 0.96 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: '100%', opacity: 0.96 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="relative z-10 w-full lg:max-w-[440px] max-h-[92vh] lg:max-h-screen lg:h-full bg-[#FAF9F6] lg:bg-white rounded-t-3xl lg:rounded-none border-t lg:border-t-0 lg:border-l border-[#E7E5E0] flex flex-col overflow-hidden"
    >
      {/* Mobile drag handle */}
      <div className="lg:hidden pt-3 pb-1 flex justify-center shrink-0">
        <div className="w-10 h-1.5 rounded-full bg-[#D6D3CD]" />
      </div>

      {/* Sheet Header */}
      <div className="px-5 sm:px-6 pt-3 pb-4 border-b border-[#E7E5E0] flex items-center justify-between shrink-0 bg-[#FAF9F6] lg:bg-white">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#18181B]">
            {editingTransaction ? 'Edit Entry' : 'Log Transaction'}
          </h2>
          <p className="text-xs text-[#64635E] mt-0.5">
            Amounts are recorded in whole Myanmar Kyats (Ks)
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl flex items-center justify-center text-[#64635E] hover:text-[#18181B] hover:bg-[#E7E5E0]/50 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Form Body */}
      <form
        id="kyat-tx-form"
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5"
      >
        {/* Segmented Expense / Income Control */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFEDE8] rounded-xl">
          <button
            type="button"
            onClick={() => handleTypeSwitch('expense')}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              type === 'expense'
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-[#64635E] hover:text-[#18181B]'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => handleTypeSwitch('income')}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              type === 'income'
                ? 'bg-white text-[#15803D] shadow-xs'
                : 'text-[#64635E] hover:text-[#18181B]'
            }`}
          >
            Income
          </button>
        </div>

        {/* Amount Input in MMK */}
        <div className="space-y-2.5">
          <label
            htmlFor="mmk-amount"
            className="block text-xs font-medium text-[#64635E]"
          >
            Amount (Myanmar Kyats)
          </label>
          <div className="relative bg-white border border-[#D6D3CD] focus-within:border-[#15803D] focus-within:ring-2 focus-within:ring-[#15803D]/15 rounded-2xl px-4 py-3 flex items-baseline justify-between gap-2 transition-all">
            <input
              id="mmk-amount"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={
                parsedAmount > 0 ? parsedAmount.toLocaleString('en-US') : ''
              }
              onChange={(e) => {
                setAmountRaw(e.target.value.replace(/[^0-9]/g, ''));
                setFormError(null);
              }}
              className="w-full bg-transparent font-mono text-3xl font-semibold text-[#18181B] placeholder:text-[#C7C4BC] focus:outline-none tabular-nums"
            />
            <span className="font-mono text-sm font-medium text-[#64635E] shrink-0">
              Ks
            </span>
          </div>

          {/* One-tap Quick Kyat Increments */}
          <div className="flex flex-wrap gap-2">
            {(type === 'income' ? QUICK_CHIPS_INCOME : QUICK_CHIPS_EXPENSE).map(
              (inc) => (
                <button
                  key={inc}
                  type="button"
                  onClick={() => handleQuickAdd(inc)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E7E5E0] hover:border-[#18181B]/30 active:scale-[0.97] font-mono text-xs font-medium text-[#18181B] tabular-nums transition-all cursor-pointer"
                >
                  +{inc.toLocaleString('en-US')}
                </button>
              )
            )}
            {parsedAmount > 0 && (
              <button
                type="button"
                onClick={() => setAmountRaw('')}
                className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#64635E] hover:text-[#B91C1C] transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Live Cap Impact Preview */}
        {capImpact && (
          <div
            className={`rounded-xl px-4 py-3 border text-xs space-y-1.5 ${
              capImpact.tone === 'danger'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                : capImpact.tone === 'warning'
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {capImpact.tone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>
                {capImpact.tone === 'danger'
                  ? `Over Cap Preview (${capImpact.weekLabel})`
                  : capImpact.tone === 'warning'
                  ? `Near Cap Preview (${capImpact.weekLabel})`
                  : `Within Cap (${capImpact.weekLabel})`}
              </span>
            </div>
            <div className="space-y-0.5 font-mono text-[11px] tabular-nums">
              {capImpact.catPct !== null && (
                <p>
                  {category}: {formatMMK(capImpact.catAfter)} /{' '}
                  {formatMMK(capImpact.catLimit)} ({capImpact.catPct}%)
                </p>
              )}
              {capImpact.overallPct !== null && (
                <p>
                  Overall week: {formatMMK(capImpact.overallAfter)} /{' '}
                  {formatMMK(capImpact.overallLimit)} ({capImpact.overallPct}%)
                </p>
              )}
            </div>
          </div>
        )}

        {/* Category Selector + Quick Custom Category Creator */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-medium text-[#64635E]">
              Category
            </label>
            <button
              type="button"
              onClick={() => setShowNewCat((prev) => !prev)}
              className="text-xs font-semibold text-[#15803D] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {showNewCat ? 'Close' : 'New Category'}
            </button>
          </div>

          {showNewCat && (
            <div className="p-3 rounded-xl bg-white border border-[#D6D3CD] space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={quickCatName}
                  onChange={(e) => setQuickCatName(e.target.value)}
                  placeholder={`New ${type} category name...`}
                  className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] focus:bg-white focus:border-[#15803D] focus:outline-none text-xs text-[#18181B]"
                />
                <button
                  type="button"
                  disabled={!quickCatName.trim() || addingQuickCat}
                  onClick={handleQuickCreateCategory}
                  className="min-h-[40px] px-3.5 rounded-lg bg-[#18181B] text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  {addingQuickCat ? '...' : 'Add'}
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {CATEGORY_PALETTE.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setQuickCatColor(swatch)}
                    aria-label={`Color ${swatch}`}
                    className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${
                      quickCatColor === swatch
                        ? 'ring-2 ring-offset-1 ring-[#18181B]'
                        : 'opacity-80'
                    }`}
                    style={{ backgroundColor: swatch }}
                  >
                    {quickCatColor === swatch && (
                      <Check className="w-3 h-3 text-white" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {categoriesForType.length === 0 ? (
            <p className="text-xs text-[#64635E] py-2">
              No {type} categories yet—tap &ldquo;New Category&rdquo; above to
              create one.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {categoriesForType.map((cat) => {
                const active = category === cat;
                const swatch = getCategoryColor(cat, categoryColorsMap);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#18181B] border-[#18181B] text-white'
                        : 'bg-white border-[#E7E5E0] text-[#18181B] hover:border-[#18181B]/30'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: swatch }}
                    />
                    <span className="truncate">{cat}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Date & Note */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="tx-date"
              className="block text-xs font-medium text-[#64635E]"
            >
              Date (Real-time local)
            </label>
            <input
              id="tx-date"
              type="date"
              value={date}
              max={todayISO}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#D6D3CD] focus:border-[#15803D] focus:outline-none rounded-xl font-mono text-sm text-[#18181B]"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="tx-note"
              className="block text-xs font-medium text-[#64635E]"
            >
              Note (optional)
            </label>
            <input
              id="tx-note"
              type="text"
              maxLength={140}
              placeholder="e.g., Tea shop, Grab, Salary"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#D6D3CD] focus:border-[#15803D] focus:outline-none rounded-xl text-sm text-[#18181B] placeholder:text-[#A8A49B]"
            />
          </div>
        </div>

        {/* Backdated to Archive Notice */}
        {isPastMonthDate && (
          <div className="rounded-xl px-4 py-3 bg-[#F5F4EF] border border-[#E7E5E0] flex items-start gap-2.5 text-xs text-[#64635E]">
            <Archive className="w-4 h-4 shrink-0 mt-0.5 text-[#18181B]" />
            <p className="leading-relaxed">
              Because <span className="font-mono text-[#18181B]">{date}</span>{' '}
              belongs to a previous month, this entry will be filed directly into{' '}
              <strong className="text-[#18181B]">Monthly Archive</strong> (
              {formatMonthLabel(selectedMonthKey)}) and kept out of your
              current-month dashboard.
            </p>
          </div>
        )}

        {formError && (
          <p
            role="alert"
            className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5"
          >
            {formError}
          </p>
        )}

        {/* Edit mode Delete Control */}
        {editingTransaction && (
          <div className="pt-2 border-t border-[#E7E5E0]">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[44px] text-xs font-medium text-[#B91C1C] hover:underline flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete this entry
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                <span className="text-xs font-medium text-[#991B1B]">
                  Permanently delete this entry?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[36px] px-3 rounded-lg bg-white border border-[#E7E5E0] text-xs font-medium text-[#18181B] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={saving}
                    className="min-h-[36px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </form>

      {/* Pinned Thumb-Zone Action Footer */}
      <div className="px-5 sm:px-6 pt-3 pb-safe bg-white border-t border-[#E7E5E0] shrink-0">
        <button
          type="submit"
          form="kyat-tx-form"
          disabled={saving}
          className="w-full min-h-[48px] mb-2 rounded-xl bg-[#15803D] hover:bg-[#166534] active:scale-[0.99] text-white text-sm font-semibold transition-all disabled:opacity-60 cursor-pointer"
        >
          {saving
            ? 'Saving to cloud...'
            : editingTransaction
            ? 'Save Changes'
            : type === 'income'
            ? `Log Income${parsedAmount > 0 ? ` · ${formatMMK(parsedAmount)}` : ''}`
            : `Log Expense${parsedAmount > 0 ? ` · ${formatMMK(parsedAmount)}` : ''}`}
        </button>
      </div>
    </motion.div>
  );
}

export function TransactionSheet({
  open,
  editingTransaction,
  defaultType = 'expense',
  onClose,
}: TransactionSheetProps) {
  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end lg:items-stretch lg:justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingTransaction ? 'Edit Transaction' : 'Log Transaction'
          }
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#18181B]/45 backdrop-blur-[2px]"
          />
          <TransactionSheetPanel
            key={editingTransaction?.id ?? `new-${defaultType}`}
            editingTransaction={editingTransaction}
            defaultType={defaultType}
            onClose={onClose}
          />
        </div>
      )}
    </AnimatePresence>
  );
}
