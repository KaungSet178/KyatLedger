# KyatLedger Firestore Security Specification

## 1. Data Invariants

1. **Strict Ownership Isolation**: Every document in `/users/{userId}` and its subcollections (`transactions`, `categoryCaps`, `monthlyReports`) can only be read or mutated by the verified authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Master Gate Parent Consistency**: Creating, updating, or deleting any subcollection record (`transactions`, `categoryCaps`, `monthlyReports`) requires the parent `/users/{userId}` document to exist with `ownerId == request.auth.uid`.
3. **Immutable Identity & Creation Timestamps**: `ownerId` and `createdAt` can never be modified after document creation, and `createdAt` / `updatedAt` must strictly equal `request.time`.
4. **Month Partition Integrity**: Every `Transaction` must store a valid `YYYY-MM-DD` `date` and a `YYYY-MM` `monthKey` strictly matching `date[0:7]`, and every `MonthlyReportSnapshot` must match its `{monthKey}` document ID.
5. **Bounded Volumetric Constraints**: Every string, number, array, and document ID is strictly type-checked and bounded to prevent resource exhaustion or shadow-field injection.
6. **Zero PII in Firestore**: No emails, phone numbers, or physical addresses are stored in Firestore documents; authentication profile display stays client-side via Firebase Auth.
7. **Secure List Queries**: Every `allow list` rule enforces `resource.data.ownerId == request.auth.uid` without `get()` calls, preventing cross-user scraping and read-cost amplification.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Fail with PERMISSION_DENIED)

1. **Unauthenticated Read/Write**: Reading `/users/alice/transactions` with `auth == null`.
2. **Unverified Email Spoofing**: Writing a transaction with `auth.uid == "alice"` and `auth.token.email_verified == false`.
3. **Cross-User Identity Theft**: Authenticated as `"bob"`, attempting to read or write `/users/alice/transactions/tx1`.
4. **OwnerId Spoofing in Body**: Authenticated as `"alice"`, creating `/users/alice/transactions/tx1` with `ownerId: "bob"`.
5. **Shadow / Ghost Field Injection**: Creating or updating a transaction with an extra undeclared field `isAdmin: true`.
6. **Negative / Non-Integer MMK Amount**: Creating a transaction with `amount: -5000` or `amount: 12.5` or `amount: "5000"`.
7. **MonthKey Desynchronization**: Creating a transaction with `date: "2026-11-27"` and `monthKey: "2026-10"`.
8. **Immutable Field Tampering**: Updating an existing transaction's `createdAt` or `ownerId`.
9. **Client Timestamp Forgery**: Creating a transaction with a backdated client timestamp `createdAt != request.time`.
10. **ID Poisoning Attack**: Creating a transaction with a 200-character or special-character document ID (`"../../evil"`).
11. **Oversized Array / String Exhaustion**: Updating `/users/alice` with 50 `customCategories` (> 15 max) or a 1,000-character `note` (> 140 max).
12. **Orphaned Subcollection Write**: Creating `/users/alice/transactions/tx1` when the parent `/users/alice` workspace document does not exist.
