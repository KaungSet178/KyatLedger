'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useLedger } from './LedgerProvider';
import { CategoryItem, TransactionType } from '@/lib/types';
import {
  CATEGORY_PALETTE,
  formatMMK,
  getTransactionsForWeek,
  slugifyCategoryKey,
  sumByType,
} from '@/lib/finance-utils';

const THRESHOLD_PRESETS = [70, 75, 80, 85, 90];

export function WeeklyCapsView() {
  const {
    settings,
    expenseCategoryItems,
    incomeCategoryItems,
    categoryCapsMap,
    currentMonthWeeks,
    currentRealtimeWeekIndex,
    currentMonthTransactions,
    updateSettings,
    createCategory,
    updateCategory,
    deleteCategory,
    restoreDefaultCategories,
    saveCategoryCap,
    deleteCategoryCap,
    pushToast,
  } = useLedger();

  // Global guardrails state
  const [overallCapDraft, setOverallCapDraft] = useState<string | null>(null);
  const [monthlyIncomeDraft, setMonthlyIncomeDraft] = useState<string | null>(
    null
  );
  const [thresholdDraft, setThresholdDraft] = useState<number | null>(null);
  const [savingGlobal, setSavingGlobal] = useState(false);

  // Per-category weekly cap drafts
  const [capDrafts, setCapDrafts] = useState<Record<string, string>>({});
  const [savingCatCap, setSavingCatCap] = useState<string | null>(null);

  // Category customization state
  const [categoryTab, setCategoryTab] = useState<TransactionType>('expense');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(CATEGORY_PALETTE[0]);
  const [creatingCat, setCreatingCat] = useState(false);

  // Inline category editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<string>(CATEGORY_PALETTE[0]);
  const [renameExistingTxs, setRenameExistingTxs] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const overallCapRaw = overallCapDraft ?? String(settings.overallWeeklyCap);
  const monthlyIncomeRaw =
    monthlyIncomeDraft ?? String(settings.monthlyIncomeTarget);
  const thresholdPct = thresholdDraft ?? settings.warningThresholdPct;

  const currentWeek = useMemo(
    () =>
      currentMonthWeeks.find((w) => w.weekIndex === currentRealtimeWeekIndex) ??
      currentMonthWeeks[currentMonthWeeks.length - 1],
    [currentMonthWeeks, currentRealtimeWeekIndex]
  );

  const currentWeekTxs = useMemo(
    () => getTransactionsForWeek(currentMonthTransactions, currentWeek),
    [currentMonthTransactions, currentWeek]
  );

  const currentWeekSpent = useMemo(
    () => sumByType(currentWeekTxs, 'expense'),
    [currentWeekTxs]
  );

  const spentByCategoryThisWeek = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of currentWeekTxs) {
      if (tx.type === 'expense') {
        map[tx.category] = (map[tx.category] || 0) + tx.amount;
      }
    }
    return map;
  }, [currentWeekTxs]);

  const activeItems =
    categoryTab === 'income' ? incomeCategoryItems : expenseCategoryItems;

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGlobal(true);
    try {
      const capVal = parseInt(overallCapRaw.replace(/[^0-9]/g, '') || '0', 10);
      const incomeVal = parseInt(
        monthlyIncomeRaw.replace(/[^0-9]/g, '') || '0',
        10
      );
      await updateSettings({
        overallWeeklyCap: capVal,
        monthlyIncomeTarget: incomeVal,
        warningThresholdPct: thresholdPct,
      });
      setOverallCapDraft(null);
      setMonthlyIncomeDraft(null);
      setThresholdDraft(null);
      pushToast({
        title: 'Weekly guardrails updated',
        description: `Overall weekly cap set to ${formatMMK(capVal)}`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not save guardrails',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'danger',
      });
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleSaveCategoryCap = async (categoryName: string) => {
    setSavingCatCap(categoryName);
    try {
      const capId = slugifyCategoryKey(categoryName);
      const savedLimit = categoryCapsMap[capId]?.weeklyLimit ?? 0;
      const raw =
        capDrafts[categoryName] ?? (savedLimit > 0 ? String(savedLimit) : '');
      const val = parseInt(raw.replace(/[^0-9]/g, '') || '0', 10);
      if (val <= 0 && categoryCapsMap[capId]) {
        await deleteCategoryCap(capId);
        pushToast({
          title: 'Category cap removed',
          description: `${categoryName} is now uncapped.`,
        });
      } else if (val > 0) {
        await saveCategoryCap(categoryName, val);
        pushToast({
          title: 'Category cap saved',
          description: `${categoryName}: ${formatMMK(val)} / week`,
          tone: 'success',
        });
      }
      setCapDrafts((prev) => {
        const next = { ...prev };
        delete next[categoryName];
        return next;
      });
    } catch (err) {
      pushToast({
        title: 'Could not update category cap',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'danger',
      });
    } finally {
      setSavingCatCap(null);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim().slice(0, 40);
    if (!trimmed) return;
    setCreatingCat(true);
    try {
      await createCategory({
        name: trimmed,
        type: categoryTab,
        color: newColor,
      });
      setNewName('');
      const nextColorIdx =
        (CATEGORY_PALETTE.indexOf(newColor as (typeof CATEGORY_PALETTE)[number]) +
          1) %
        CATEGORY_PALETTE.length;
      setNewColor(CATEGORY_PALETTE[nextColorIdx]);
      pushToast({
        title: `${categoryTab === 'income' ? 'Income' : 'Expense'} category added`,
        description: `${trimmed} is now available across your ledger.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not add category',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'warning',
      });
    } finally {
      setCreatingCat(false);
    }
  };

  const startEdit = (item: CategoryItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditColor(item.color);
    setRenameExistingTxs(true);
    setConfirmDeleteId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (item: CategoryItem) => {
    const trimmed = editName.trim().slice(0, 40);
    if (!trimmed) return;
    setSavingEdit(true);
    try {
      await updateCategory(item.id, {
        name: trimmed,
        color: editColor,
        renameTransactions: renameExistingTxs,
      });
      setEditingId(null);
      pushToast({
        title: 'Category updated',
        description:
          trimmed !== item.name
            ? `Renamed "${item.name}" to "${trimmed}"`
            : `Updated color for ${trimmed}`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not update category',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'warning',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (item: CategoryItem) => {
    setSavingEdit(true);
    try {
      await deleteCategory(item.id);
      setEditingId(null);
      setConfirmDeleteId(null);
      pushToast({
        title: 'Category deleted',
        description: `${item.name} was removed. Past records keep their historical label.`,
      });
    } catch (err) {
      pushToast({
        title: 'Could not delete category',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'danger',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setRestoring(true);
    try {
      await restoreDefaultCategories(categoryTab);
    } catch (err) {
      pushToast({
        title: 'Could not restore defaults',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'danger',
      });
    } finally {
      setRestoring(false);
    }
  };

  const overallPct =
    settings.overallWeeklyCap > 0
      ? Math.round((currentWeekSpent / settings.overallWeeklyCap) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-[#64635E]">
          Budget Guardrails & Custom Categories · Myanmar Kyats (Ks)
        </p>
        <h2 className="font-serif text-2xl font-semibold text-[#18181B] mt-0.5">
          Weekly Caps & Categories
        </h2>
      </div>

      {/* Global Weekly Cap & Income Reference */}
      <form
        onSubmit={handleSaveGlobal}
        className="bg-white border border-[#E7E5E0] rounded-2xl p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#E7E5E0]">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#18181B]">
              Overall Spending Ceiling
            </h3>
            <p className="text-xs text-[#64635E] mt-0.5">
              This week ({currentWeek?.label}):{' '}
              <span className="font-mono text-[#18181B] tabular-nums">
                {formatMMK(currentWeekSpent)}
              </span>{' '}
              spent ({overallPct}% of current cap)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="overall-weekly-cap"
              className="block text-xs font-medium text-[#64635E]"
            >
              Overall Weekly Cap (Ks)
            </label>
            <input
              id="overall-weekly-cap"
              type="text"
              inputMode="numeric"
              value={
                overallCapRaw
                  ? Number(overallCapRaw.replace(/[^0-9]/g, '')).toLocaleString(
                      'en-US'
                    )
                  : ''
              }
              onChange={(e) =>
                setOverallCapDraft(e.target.value.replace(/[^0-9]/g, ''))
              }
              placeholder="150,000"
              className="w-full min-h-[46px] px-4 py-2 bg-[#FAF9F6] border border-[#D6D3CD] focus:bg-white focus:border-[#15803D] focus:outline-none rounded-xl font-mono text-base font-semibold text-[#18181B] tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="monthly-income-target"
              className="block text-xs font-medium text-[#64635E]"
            >
              Baseline Monthly Income Reference (Ks)
            </label>
            <input
              id="monthly-income-target"
              type="text"
              inputMode="numeric"
              value={
                monthlyIncomeRaw
                  ? Number(
                      monthlyIncomeRaw.replace(/[^0-9]/g, '')
                    ).toLocaleString('en-US')
                  : ''
              }
              onChange={(e) =>
                setMonthlyIncomeDraft(e.target.value.replace(/[^0-9]/g, ''))
              }
              placeholder="750,000"
              className="w-full min-h-[46px] px-4 py-2 bg-[#FAF9F6] border border-[#D6D3CD] focus:bg-white focus:border-[#15803D] focus:outline-none rounded-xl font-mono text-base font-semibold text-[#18181B] tabular-nums"
            />
          </div>
        </div>

        {/* Warning Threshold Selector */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#64635E]">
            Warn me as &ldquo;Near Cap&rdquo; once weekly spending reaches:
          </p>
          <div className="flex flex-wrap gap-2">
            {THRESHOLD_PRESETS.map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setThresholdDraft(pct)}
                className={`min-h-[40px] px-3.5 rounded-xl font-mono text-xs font-semibold border transition-all cursor-pointer ${
                  thresholdPct === pct
                    ? 'bg-[#18181B] border-[#18181B] text-white'
                    : 'bg-white border-[#E7E5E0] text-[#18181B] hover:border-[#18181B]/40'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={savingGlobal}
            className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {savingGlobal ? 'Saving Guardrails...' : 'Save Weekly Guardrails'}
          </button>
        </div>
      </form>

      {/* Fully Customizable Categories & Per-Category Caps */}
      <section className="bg-white border border-[#E7E5E0] rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E7E5E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#18181B]">
              Customize Categories & Weekly Caps
            </h3>
            <p className="text-xs text-[#64635E] mt-0.5">
              Create, rename, recolor, or delete any expense or income category.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Expense / Income Segmented Switch */}
            <div className="inline-grid grid-cols-2 gap-1 p-1 bg-[#F2EFEA] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setCategoryTab('expense');
                  setEditingId(null);
                }}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  categoryTab === 'expense'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#64635E] hover:text-[#18181B]'
                }`}
              >
                Expenses ({expenseCategoryItems.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategoryTab('income');
                  setEditingId(null);
                }}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  categoryTab === 'income'
                    ? 'bg-white text-[#15803D] shadow-xs'
                    : 'text-[#64635E] hover:text-[#18181B]'
                }`}
              >
                Income ({incomeCategoryItems.length})
              </button>
            </div>
          </div>
        </div>

        {/* Add New Category Bar */}
        <form
          onSubmit={handleCreateCategory}
          className="px-4 sm:px-6 py-4 bg-[#FAF9F6] border-b border-[#E7E5E0] space-y-3"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              type="text"
              maxLength={40}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={
                categoryTab === 'income'
                  ? 'New income category (e.g., Dividends, Tutoring, Rent)'
                  : 'New expense category (e.g., Gym, Tea Shop, Tuition)'
              }
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D6D3CD] focus:border-[#15803D] focus:outline-none text-sm text-[#18181B] placeholder:text-[#9C9990]"
            />
            <button
              type="submit"
              disabled={!newName.trim() || creatingCat}
              className="min-h-[44px] px-4 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {creatingCat ? 'Adding...' : 'Add Category'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-[#64635E] mr-1">Color:</span>
              {CATEGORY_PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setNewColor(swatch)}
                  aria-label={`Select color ${swatch}`}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                    newColor === swatch
                      ? 'ring-2 ring-offset-2 ring-[#18181B]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: swatch }}
                >
                  {newColor === swatch && (
                    <Check className="w-3.5 h-3.5 text-white" />
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleRestoreDefaults}
              disabled={restoring}
              className="min-h-[34px] text-xs font-medium text-[#64635E] hover:text-[#18181B] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {restoring ? 'Restoring...' : 'Restore starter defaults'}
            </button>
          </div>
        </form>

        {/* Category List */}
        {activeItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-[#18181B]">
              No {categoryTab} categories yet
            </p>
            <p className="text-xs text-[#64635E]">
              Create your own categories above or restore starter defaults.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFECE6]">
            {activeItems.map((item) => {
              const isEditing = editingId === item.id;
              const capId = slugifyCategoryKey(item.name);
              const savedCap = categoryCapsMap[capId]?.weeklyLimit ?? 0;
              const spent = spentByCategoryThisWeek[item.name] || 0;
              const pct =
                categoryTab === 'expense' && savedCap > 0
                  ? Math.round((spent / savedCap) * 100)
                  : null;
              const isOver = pct !== null && pct >= 100;
              const isNear =
                pct !== null && !isOver && pct >= settings.warningThresholdPct;

              const rawDisplay =
                capDrafts[item.name] ??
                (savedCap > 0 ? String(savedCap) : '');
              const draftNum = parseInt(
                rawDisplay.replace(/[^0-9]/g, '') || '0',
                10
              );
              const dirty = draftNum !== savedCap;

              return (
                <div key={item.id} className="px-4 sm:px-6 py-4 space-y-3">
                  {!isEditing ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-sm font-semibold text-[#18181B] truncate">
                            {item.name}
                          </span>
                          {pct !== null && (
                            <span
                              className={`text-xs font-semibold shrink-0 ${
                                isOver
                                  ? 'text-[#B91C1C]'
                                  : isNear
                                  ? 'text-[#B45309]'
                                  : 'text-[#15803D]'
                              }`}
                            >
                              {isOver
                                ? 'Over Cap'
                                : isNear
                                ? 'Near Cap'
                                : 'On Track'}
                            </span>
                          )}
                        </div>

                        {categoryTab === 'expense' && (
                          <>
                            <p className="font-mono text-xs text-[#64635E] tabular-nums pl-[22px]">
                              This week: {formatMMK(spent)}
                              {savedCap > 0
                                ? ` / ${formatMMK(savedCap)} (${pct}%)`
                                : ' · No cap set'}
                            </p>
                            {savedCap > 0 && (
                              <div className="h-1.5 w-full max-w-xs ml-[22px] rounded-full bg-[#F1EFEA] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${Math.min(100, pct ?? 0)}%`,
                                    backgroundColor: isOver
                                      ? '#B91C1C'
                                      : isNear
                                      ? '#B45309'
                                      : item.color,
                                  }}
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {categoryTab === 'expense' && (
                          <>
                            <div className="relative w-32 sm:w-36">
                              <input
                                aria-label={`${item.name} weekly cap`}
                                type="text"
                                inputMode="numeric"
                                placeholder="No cap"
                                value={
                                  rawDisplay
                                    ? Number(
                                        rawDisplay.replace(/[^0-9]/g, '')
                                      ).toLocaleString('en-US')
                                    : ''
                                }
                                onChange={(e) =>
                                  setCapDrafts((prev) => ({
                                    ...prev,
                                    [item.name]: e.target.value.replace(
                                      /[^0-9]/g,
                                      ''
                                    ),
                                  }))
                                }
                                className="w-full min-h-[44px] pl-3 pr-8 py-2 rounded-xl bg-[#FAF9F6] border border-[#D6D3CD] focus:bg-white focus:border-[#15803D] focus:outline-none font-mono text-xs font-semibold text-[#18181B] tabular-nums"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[#64635E]">
                                Ks
                              </span>
                            </div>

                            <button
                              type="button"
                              disabled={!dirty || savingCatCap === item.name}
                              onClick={() => handleSaveCategoryCap(item.name)}
                              className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 transition-all cursor-pointer ${
                                dirty
                                  ? 'bg-[#18181B] text-white hover:bg-[#27272A]'
                                  : 'bg-[#F2EFEA] text-[#9C9990] cursor-not-allowed'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              {savingCatCap === item.name ? '...' : 'Cap'}
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Customize ${item.name}`}
                          className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-[#E7E5E0] text-[#64635E] hover:text-[#18181B] hover:border-[#18181B]/30 inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Inline Category Customization Editor */
                    <div className="bg-[#FAF9F6] border border-[#E7E5E0] rounded-xl p-4 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#18181B]">
                          Edit {item.type === 'income' ? 'Income' : 'Expense'}{' '}
                          Category
                        </p>
                        <button
                          type="button"
                          onClick={cancelEdit}
                          aria-label="Cancel editing"
                          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#64635E] hover:text-[#18181B] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor={`edit-cat-${item.id}`}
                          className="block text-[11px] font-medium text-[#64635E]"
                        >
                          Category Name
                        </label>
                        <input
                          id={`edit-cat-${item.id}`}
                          type="text"
                          maxLength={40}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D6D3CD] focus:border-[#15803D] focus:outline-none text-sm font-medium text-[#18181B]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-medium text-[#64635E]">
                          Chart & Swatch Color
                        </span>
                        <div className="flex items-center gap-2 flex-wrap">
                          {CATEGORY_PALETTE.map((swatch) => (
                            <button
                              key={swatch}
                              type="button"
                              onClick={() => setEditColor(swatch)}
                              aria-label={`Choose color ${swatch}`}
                              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                                editColor === swatch
                                  ? 'ring-2 ring-offset-2 ring-[#18181B]'
                                  : 'opacity-80 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: swatch }}
                            >
                              {editColor === swatch && (
                                <Check className="w-4 h-4 text-white" />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>

                      {editName.trim() !== item.name && (
                        <label className="flex items-center gap-2.5 text-xs text-[#64635E] cursor-pointer select-none pt-0.5">
                          <input
                            type="checkbox"
                            checked={renameExistingTxs}
                            onChange={(e) =>
                              setRenameExistingTxs(e.target.checked)
                            }
                            className="w-4 h-4 rounded accent-[#15803D]"
                          />
                          <span>
                            Also update existing entries labeled &ldquo;
                            {item.name}&rdquo; to keep reports unified
                          </span>
                        </label>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E7E5E0]">
                        {confirmDeleteId !== item.id ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="min-h-[40px] text-xs font-medium text-[#B91C1C] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete category
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-[#991B1B]">
                              Delete &ldquo;{item.name}&rdquo;?
                            </span>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => handleConfirmDelete(item)}
                              className="min-h-[36px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-white border border-[#E7E5E0] text-xs font-medium text-[#18181B] cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        )}

                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="min-h-[40px] px-3.5 rounded-xl bg-white border border-[#E7E5E0] text-xs font-medium text-[#18181B] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!editName.trim() || savingEdit}
                            onClick={() => handleSaveEdit(item)}
                            className="min-h-[40px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            {savingEdit ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
