/**
 * KyatLedger Firestore Rules Security Test Specification
 * Verifies the "Dirty Dozen" adversarial payloads documented in security_spec.md.
 * Every adversarial scenario below must be rejected by firestore.rules with PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SECURITY_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on user transactions',
    operation: 'list',
    path: '/users/alice/transactions',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email spoof write',
    operation: 'create',
    path: '/users/alice/transactions/tx_001',
    auth: { uid: 'alice', email_verified: false },
    payload: {
      ownerId: 'alice',
      type: 'expense',
      amount: 5000,
      category: 'Food & Dining',
      note: 'Lunch',
      date: '2026-11-27',
      monthKey: '2026-11',
      isSample: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-user transaction read attempt',
    operation: 'get',
    path: '/users/alice/transactions/tx_001',
    auth: { uid: 'bob', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'OwnerId spoofing in document payload',
    operation: 'create',
    path: '/users/alice/transactions/tx_002',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'bob',
      type: 'expense',
      amount: 10000,
      category: 'Transport',
      note: 'Grab',
      date: '2026-11-27',
      monthKey: '2026-11',
      isSample: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow / ghost field injection on create',
    operation: 'create',
    path: '/users/alice/transactions/tx_003',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'alice',
      type: 'expense',
      amount: 8000,
      category: 'Coffee & Snacks',
      note: 'Tea shop',
      date: '2026-11-27',
      monthKey: '2026-11',
      isSample: false,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Negative or non-integer MMK amount',
    operation: 'create',
    path: '/users/alice/transactions/tx_004',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'alice',
      type: 'expense',
      amount: -5000,
      category: 'Food & Dining',
      note: 'Invalid negative',
      date: '2026-11-27',
      monthKey: '2026-11',
      isSample: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'MonthKey mismatch with transaction date',
    operation: 'create',
    path: '/users/alice/transactions/tx_005',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'alice',
      type: 'expense',
      amount: 12000,
      category: 'Groceries',
      note: 'Market',
      date: '2026-11-27',
      monthKey: '2026-10',
      isSample: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable ownerId/createdAt mutation on update',
    operation: 'update',
    path: '/users/alice/transactions/tx_001',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'charlie',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/users/alice/categoryCaps/food',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'alice',
      category: 'Food & Dining',
      weeklyLimit: 50000,
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID poisoning with oversized / illegal document ID',
    operation: 'create',
    path: '/users/alice/transactions/invalid$id!with*badchars',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      ownerId: 'alice',
      type: 'expense',
      amount: 3000,
      category: 'Food & Dining',
      note: 'Snack',
      date: '2026-11-27',
      monthKey: '2026-11',
      isSample: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized note (> 140 chars) or customCategories (> 15)',
    operation: 'update',
    path: '/users/alice',
    auth: { uid: 'alice', email_verified: true },
    payload: {
      customCategories: Array.from({ length: 20 }, (_, i) => `Cat${i}`),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned subcollection write without parent workspace document',
    operation: 'create',
    path: '/users/newuser/transactions/tx_orphan',
    auth: { uid: 'newuser', email_verified: true },
    payload: {
      ownerId: 'newuser',
      type: 'income',
      amount: 500000,
      category: 'Salary',
      note: 'Monthly pay',
      date: '2026-11-27',
      monthKey: '2026-11',
      isSample: false,
    },
    expected: 'PERMISSION_DENIED',
  },
];
