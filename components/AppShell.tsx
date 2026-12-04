'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  BarChart3,
  LayoutDashboard,
  LogOut,
  Plus,
  ReceiptText,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useLedger } from './LedgerProvider';
import { AuthGate } from './AuthGate';
import { OverviewView } from './OverviewView';
import { WeeklyReportsView } from './WeeklyReportsView';
import { TransactionsView } from './TransactionsView';
import { WeeklyCapsView } from './WeeklyCapsView';
import { MonthlyArchiveView } from './MonthlyArchiveView';
import { TransactionSheet } from './TransactionSheet';
import { NavTab, Transaction } from '@/lib/types';
import { formatFullDateLabel, formatMonthLabel } from '@/lib/finance-utils';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  section: 'current' | 'archive';
}> = [
  {
    id: 'overview',
    label: 'Overview',
    mobileLabel: 'Overview',
    icon: LayoutDashboard,
    section: 'current',
  },
  {
    id: 'reports',
    label: 'Weekly Reports',
    mobileLabel: 'Reports',
    icon: BarChart3,
    section: 'current',
  },
  {
    id: 'ledger',
    label: 'Transactions',
    mobileLabel: 'Ledger',
    icon: ReceiptText,
    section: 'current',
  },
  {
    id: 'caps',
    label: 'Caps & Categories',
    mobileLabel: 'Caps',
    icon: SlidersHorizontal,
    section: 'current',
  },
  {
    id: 'archive',
    label: 'Monthly Archive',
    mobileLabel: 'Archive',
    icon: Archive,
    section: 'archive',
  },
];

function WorkspaceSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-3 w-36 bg-[#E7E5E0] rounded" />
        <div className="h-7 w-64 bg-[#E7E5E0] rounded" />
      </div>
      <div className="bg-white border border-[#E7E5E0] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E7E5E0]">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-5 space-y-2.5">
            <div className="h-3 w-20 bg-[#EFECE6] rounded" />
            <div className="h-7 w-28 bg-[#E7E5E0] rounded" />
            <div className="h-3 w-24 bg-[#EFECE6] rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-2xl h-[330px]" />
        <div className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-2xl h-[330px]" />
      </div>
    </div>
  );
}

export function AppShell() {
  const {
    user,
    authReady,
    dataLoading,
    signOutUser,
    todayISO,
    currentMonthKey,
    archivedMonthKeys,
    toasts,
    dismissToast,
  } = useLedger();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const handleOpenNew = () => {
    setEditingTx(null);
    setSheetOpen(true);
  };

  const handleEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setSheetOpen(true);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-serif text-2xl font-semibold text-[#18181B]">
            KyatLedger
          </p>
          <p className="text-xs text-[#64635E]">Opening your private ledger...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const activeNavMeta =
    NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const primaryItems = NAV_ITEMS.filter((i) => i.section === 'current');
  const archiveItems = NAV_ITEMS.filter((i) => i.section === 'archive');

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#18181B] flex flex-col lg:flex-row">
      {/* Desktop Fixed Left Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#E7E5E0] z-30">
        <div className="px-6 py-5 border-b border-[#E7E5E0]">
          <span className="font-serif text-xl font-semibold tracking-tight text-[#18181B] block">
            KyatLedger
          </span>
          <p className="text-xs text-[#64635E] mt-1">
            {formatMonthLabel(currentMonthKey)} · MMK
          </p>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-6 overflow-y-auto">
          <div className="space-y-1">
            <p className="px-3 pb-1.5 text-[11px] font-medium text-[#64635E]">
              Current Month
            </p>
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#18181B] text-white'
                      : 'text-[#64635E] hover:text-[#18181B] hover:bg-[#FAF9F6]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#E7E5E0] space-y-1">
            <p className="px-3 pb-1.5 text-[11px] font-medium text-[#64635E]">
              Past Months
            </p>
            {archiveItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#18181B] text-white'
                      : 'text-[#64635E] hover:text-[#18181B] hover:bg-[#FAF9F6]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {archivedMonthKeys.length > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-[#D6D3CD]' : 'text-[#64635E]'
                      }`}
                    >
                      {archivedMonthKeys.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Signed-in User Footer */}
        <div className="px-4 py-4 border-t border-[#E7E5E0] space-y-2.5">
          <div className="px-2 min-w-0">
            <p className="text-xs font-semibold text-[#18181B] truncate">
              {user.displayName || 'Google Account'}
            </p>
            <p className="text-[11px] text-[#64635E] truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={signOutUser}
            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-medium text-[#64635E] hover:text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[248px]">
        {/* Mobile Scrollable Top Header (Non-sticky to preserve >85% viewport height) */}
        <header className="lg:hidden px-4 pt-4 pb-3 border-b border-[#E7E5E0] bg-[#FAF9F6] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="font-serif text-lg font-semibold tracking-tight text-[#18181B] block leading-tight">
              KyatLedger
            </span>
            <span className="font-mono text-[11px] text-[#64635E] tabular-nums">
              {formatFullDateLabel(todayISO)}
            </span>
          </div>

          <button
            type="button"
            onClick={signOutUser}
            aria-label="Sign out"
            className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#64635E] hover:text-[#18181B] hover:bg-[#EFECE6] inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </header>

        {/* Desktop Sticky Top Workspace Bar */}
        <header className="hidden lg:flex items-center justify-between gap-8 px-8 py-4 border-b border-[#E7E5E0] bg-[#FAF9F6]/90 backdrop-blur-sm sticky top-0 z-20">
          <div className="flex items-baseline gap-3 min-w-0">
            <h1 className="text-sm font-semibold text-[#18181B] whitespace-nowrap">
              {activeNavMeta.label}
            </h1>
            <span className="text-[#D6D3CD]" aria-hidden="true">
              /
            </span>
            <span className="font-mono text-xs text-[#64635E] tabular-nums whitespace-nowrap">
              {formatFullDateLabel(todayISO)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenNew}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log Transaction
          </button>
        </header>

        {/* Active Viewport Content */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-32 lg:py-8">
          {dataLoading ? (
            <WorkspaceSkeleton />
          ) : (
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'overview' && (
                <OverviewView
                  onOpenNew={handleOpenNew}
                  onEditTransaction={handleEditTx}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'reports' && (
                <WeeklyReportsView onOpenNew={handleOpenNew} />
              )}
              {activeTab === 'ledger' && (
                <TransactionsView
                  onOpenNew={handleOpenNew}
                  onEditTransaction={handleEditTx}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'caps' && <WeeklyCapsView />}
              {activeTab === 'archive' && (
                <MonthlyArchiveView onEditTransaction={handleEditTx} />
              )}
            </motion.div>
          )}
        </main>
      </div>

      {/* Mobile Thumb-Zone Floating Primary CTA */}
      <button
        type="button"
        onClick={handleOpenNew}
        aria-label="Log Transaction"
        className="lg:hidden fixed bottom-[76px] right-4 z-30 min-h-[48px] px-4 rounded-full bg-[#15803D] hover:bg-[#166534] active:scale-[0.96] text-white text-sm font-semibold shadow-md shadow-[#15803D]/25 inline-flex items-center gap-1.5 transition-transform cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span>Log Ks</span>
      </button>

      {/* Mobile Fixed Bottom Tab Bar (5 Thumb-Zone Destinations, <= 10% viewport height) */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-md border-t border-[#E7E5E0] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#15803D]' : 'text-[#64635E]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span
                  className={`text-[10px] tracking-tight whitespace-nowrap ${
                    active ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Bottom Sheet / Desktop Slide-Over Drawer */}
      <TransactionSheet
        open={sheetOpen}
        editingTransaction={editingTx}
        onClose={() => {
          setSheetOpen(false);
          setEditingTx(null);
        }}
      />

      {/* Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-24 left-4 right-4 lg:bottom-6 lg:left-auto lg:right-6 lg:w-80 z-50 space-y-2 pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-sm flex items-start justify-between gap-3 bg-white ${
                toast.tone === 'danger'
                  ? 'border-[#FECACA]'
                  : toast.tone === 'warning'
                  ? 'border-[#FDE68A]'
                  : toast.tone === 'success'
                  ? 'border-[#BBF7D0]'
                  : 'border-[#E7E5E0]'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-xs font-semibold ${
                    toast.tone === 'danger'
                      ? 'text-[#B91C1C]'
                      : toast.tone === 'warning'
                      ? 'text-[#B45309]'
                      : toast.tone === 'success'
                      ? 'text-[#15803D]'
                      : 'text-[#18181B]'
                  }`}
                >
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="text-[11px] text-[#64635E] mt-0.5 leading-snug">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-[#64635E] hover:text-[#18181B] p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
