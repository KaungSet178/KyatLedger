'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useLedger } from './LedgerProvider';
import { formatFullDateLabel } from '@/lib/finance-utils';

export function AuthGate() {
  const { signInWithGoogle, signingIn, authError, todayISO } = useLedger();

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#18181B] flex flex-col">
      {/* Minimal editorial header */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between">
        <span className="font-serif text-xl font-semibold tracking-tight text-[#18181B]">
          KyatLedger
        </span>
        <span className="font-mono text-xs text-[#64635E] tabular-nums">
          {formatFullDateLabel(todayISO)}
        </span>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 lg:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left: Editorial headline & primary Google Sign-In CTA */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 space-y-6"
          >
            <p className="text-xs font-medium text-[#15803D] tracking-wide">
              Personal Finance in Myanmar Kyats (MMK)
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-[#18181B] leading-[1.12] [text-wrap:balance]">
              Know where every Kyat goes before your income runs dry.
            </h1>
            <p className="text-[15px] sm:text-base text-[#64635E] leading-relaxed max-w-xl">
              Log daily spending in seconds from your phone, stay inside weekly
              caps with honest overspend alerts, and watch each finished month
              roll automatically into its own archive report.
            </p>

            <div className="pt-2 space-y-3 max-w-sm">
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] active:scale-[0.99] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {signingIn ? 'Connecting Google Account...' : 'Sign in with Google'}
                </span>
                {!signingIn && <ArrowRight className="w-4 h-4" />}
              </button>

              {authError && (
                <p
                  role="alert"
                  className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5"
                >
                  {authError}
                </p>
              )}

              <p className="text-xs text-[#64635E] leading-relaxed">
                Your ledger syncs privately to your own Google account. Zero
                shared access, zero cluttered previous-month carryover.
              </p>
            </div>
          </motion.div>

          {/* Right: Structured editorial ledger specimen preview */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <div className="bg-white border border-[#E7E5E0] rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex items-baseline justify-between border-b border-[#E7E5E0] pb-4">
                <div>
                  <p className="text-xs text-[#64635E]">Weekly Guardrail Snapshot</p>
                  <p className="font-serif text-lg font-semibold text-[#18181B] mt-0.5">
                    Built for daily Kyat clarity
                  </p>
                </div>
                <span className="font-mono text-xs text-[#15803D] font-medium tabular-nums">
                  MMK · Ks
                </span>
              </div>

              <div className="divide-y divide-[#E7E5E0]">
                <div className="py-4 first:pt-0 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] flex items-center justify-center shrink-0 text-[#15803D]">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Weekly caps & live overspend alerts
                    </h2>
                    <p className="text-xs text-[#64635E] leading-relaxed">
                      Set an overall weekly ceiling plus category limits. See
                      exact cap impact before you save an expense.
                    </p>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] flex items-center justify-center shrink-0 text-[#B45309]">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Visual category breakdown & week comparisons
                    </h2>
                    <p className="text-xs text-[#64635E] leading-relaxed">
                      Compare Mon–Sun daily spend against last week and pinpoint
                      which categories drain your paycheck fastest.
                    </p>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] flex items-center justify-center shrink-0 text-[#18181B]">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Clean monthly rollover & archive reports
                    </h2>
                    <p className="text-xs text-[#64635E] leading-relaxed">
                      Your main dashboard strictly shows the live current month.
                      Every closed month automatically becomes an archived report.
                    </p>
                  </div>
                </div>

                <div className="pt-4 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] flex items-center justify-center shrink-0 text-[#15803D]">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-[#18181B]">
                      Private real-time cloud sync
                    </h2>
                    <p className="text-xs text-[#64635E] leading-relaxed">
                      Protected by strict per-user Firestore rules—log on your
                      phone and review deep reports on desktop anytime.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
