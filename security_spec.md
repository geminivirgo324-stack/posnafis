# Security Specification — RetailHub POS

## 1. Data Invariants
1. **Multi-Tenant Isolation**: Every document in all 18 store/org collections must carry a valid `organizationId` (and `storeId` for store-scoped records). Users can only read/write documents matching their verified `/users/{uid}.organizationId` and (for non-OWNER roles) their `assignedStoreIds`.
2. **No Self-Assigned Privileges**: A user creating their own profile during organization onboarding may only initialize as `OWNER` of an organization where `ownerUid == request.auth.uid`; existing users cannot escalate their `role`, `organizationId`, or `status`. Only `OWNER` (and `MANAGER` for non-OWNER staff) may provision or update staff roles.
3. **Immutable Historical & Audit Records**: `orders`, `payments`, `stock_movements`, and `audit_logs` cannot be deleted or have financial totals altered once finalized. Only authorized kitchen/manager roles may transition `kitchenStatus` on orders or mark `paymentStatus` as `VOID`/`REFUNDED` (by `OWNER`/`MANAGER`/`SUPERVISOR`).
4. **Integer IDR & Temporal Integrity**: All monetary values (`price`, `subtotal`, `grandTotal`, `amountDue`, `currentCost`) must be non-negative integers. `createdAt` is immutable and validated against `request.time`; `updatedAt` equals `request.time`.
5. **PII Isolation**: User emails and customer phone/address data are readable only by authenticated members of the same organization/store with appropriate roles (never blanket `isSignedIn()` reads).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Order Injection**: `POST /orders/{id}` with `organizationId` belonging to another tenant. -> Expect `PERMISSION_DENIED`.
2. **Self-Role Escalation**: `UPDATE /users/{myUid}` attempting to change `role: 'CASHIER'` to `role: 'OWNER'`. -> Expect `PERMISSION_DENIED`.
3. **Ghost Shadow Field on Product**: `CREATE /products/{id}` including undocumented `isDiscountBypassed: true`. -> Expect `PERMISSION_DENIED`.
4. **Unverified Email Spoofing**: Request with `email: 'geminivirgo324@gmail.com'` and `email_verified: false`. -> Expect `PERMISSION_DENIED`.
5. **Negative Price Poisoning**: `CREATE /products/{id}` with `price: -50000`. -> Expect `PERMISSION_DENIED`.
6. **1MB ID Poisoning**: `CREATE /categories/{giantId}` where `categoryId.size() > 128` or contains `/..`. -> Expect `PERMISSION_DENIED`.
7. **Blanket User List Scraping**: `LIST /users` without `organizationId` filter or by non-manager cashier. -> Expect `PERMISSION_DENIED`.
8. **Immutable Timestamp Forgery**: `CREATE /orders/{id}` with backdated `createdAt` != `request.time`. -> Expect `PERMISSION_DENIED`.
9. **Audit Log Tampering**: `UPDATE` or `DELETE /audit_logs/{id}` by any user including `OWNER`. -> Expect `PERMISSION_DENIED`.
10. **Cashier Modifying Product Master Price**: `UPDATE /products/{id}` by a user with `role: 'CASHIER'`. -> Expect `PERMISSION_DENIED`.
11. **Kitchen Staff Closing Cashier Shift**: `UPDATE /cash_sessions/{id}` by `role: 'KITCHEN'`. -> Expect `PERMISSION_DENIED`.
12. **Terminal State Mutation on Voided Order**: `UPDATE /orders/{id}` when `existing().paymentStatus == 'VOID'` by cashier. -> Expect `PERMISSION_DENIED`.
