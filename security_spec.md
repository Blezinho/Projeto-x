# Security Specification — Pagefy Firestore Rules

## 1. Data Invariants
1. A user document can only be created for `request.auth.uid`, and cannot self-assign `role == 'admin'` unless verified email matches the configured admin email (`levegildoalfredo@gmail.com`).
2. Only verified admin can create, update, or delete e-books in `/ebooks/{ebookId}`. Published e-books are readable publicly; draft e-books are readable only by admin; unlisted e-books are gettable by direct ID only.
3. Orders created by customers must have `userId == request.auth.uid`, `origin == 'marketplace'`, `status == 'pending'`, and a matching `ebookId` that exists and is published. Only admin can confirm, cancel, refund, or issue WhatsApp activation orders.
4. Entitlements (`/entitlements/{entitlementId}`) can only be created or modified by admin (or during verified single-use activation token claim in Stage 3+). Customers can only read their own entitlements (`resource.data.userId == request.auth.uid`).
5. Reading progress and bookmarks are strictly private to their owner (`userId == request.auth.uid`) and require an active entitlement for writes.
6. Reviews are public to read when `hidden == false` (or to the author / admin), and can only be created/updated by the owner when they hold an active entitlement.
7. Refunds can only be created by the order owner (`userId == request.auth.uid`) for their own confirmed order, and only admin can mark them `completed` or `rejected`.
8. Private e-book binaries (`/ebookFiles/{ebookId}` and `/ebookFiles/{ebookId}/chunks/{chunkId}`) can only be written/deleted by verified admin (`pagefy01@gmail.com`) and read (`get`) only by verified admin or a verified user holding an active entitlement for that `ebookId` (no unauthenticated reads, no `list` on chunks).

## 2. Dirty Dozen Payloads (Expected PERMISSION_DENIED)
1. Self-escalation: User creates `/users/uid1` with `role: "admin"` using a non-admin email.
2. Role tampering: User updates `/users/uid1` changing `role` from `"user"` to `"admin"`.
3. Shadow field injection: User creates `/users/uid1` with extra `isVip: true` ghost field.
4. PII scraping: User B calls `get` or `list` on `/users/uidA`.
5. Unverified email spoof: Token with `email: "pagefy01@gmail.com"` and `email_verified: false` attempts admin write on `/ebooks/book1`.
6. Catalog tampering: Non-admin user tries to create or update `/ebooks/book1`.
7. Order price forgery / pre-confirmed order: User creates `/orders/o1` with `status: "confirmed"`.
8. Order hijacking: User B tries to read or list `/orders` belonging to User A.
9. Entitlement forgery: User creates `/entitlements/e1` with `status: "active"` directly.
10. Progress poisoning / ID overflow: User writes `/readingProgress/p1` with 2KB ID or another `userId`.
11. Unauthorized e-book binary exfiltration: User without active entitlement attempts `get` on `/ebookFiles/book1/chunks/chunk_0000` or `list` on `/ebookFiles/book1/chunks`.
12. Refund tampering: User updates `/refunds/r1` setting `status: "completed"` directly.
