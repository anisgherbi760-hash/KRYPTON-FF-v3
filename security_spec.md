# KRYPTON FF — Firestore Security Specification

## 1. Data Invariants
1. No unauthenticated caller may read or write any Firestore document.
2. No user with `request.auth.token.email_verified != true` may read or write any user profile or private PII document.
3. Every user document `/users/{userId}` MUST satisfy `uid == request.auth.uid` and `userId == request.auth.uid`, with no self-assigned role or privilege fields.
4. PII (`email`, `phone`) is strictly isolated in `/users/{userId}/private/{infoId}` and readable only by the verified owner (`request.auth.uid == userId`) or a verified admin.
5. Immutable fields (`uid`, `createdAt`) cannot be altered after document creation, and timestamps (`createdAt`, `updatedAt`) MUST match `request.time`.
6. Users cannot create, update, or delete documents in `/admins/{adminId}` (only bootstrapped verified super_admin may manage admin markers).

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read on `/users/uid123`**: `auth: null` -> Denied.
2. **Unverified email write on `/users/uid123`**: `auth: { uid: 'uid123', token: { email_verified: false } }` -> Denied.
3. **Cross-user profile read**: `auth: { uid: 'attacker', token: { email_verified: true } }` reading `/users/victim` -> Denied.
4. **Cross-user PII read**: `auth: { uid: 'attacker', token: { email_verified: true } }` reading `/users/victim/private/info` -> Denied.
5. **Identity spoofing on create**: `auth: { uid: 'attacker', token: { email_verified: true } }` writing `/users/attacker` with `uid: 'victim'` -> Denied.
6. **Shadow / ghost field injection**: creating `/users/uid123` with `{ ..., role: 'admin', isAdmin: true }` -> Denied by `hasOnly`.
7. **Unverified admin email spoofing**: `auth: { uid: 'fake', token: { email: 'anisgherbi760@gmail.com', email_verified: false } }` -> Denied.
8. **Invalid document ID poisoning**: writing `/users/bad..id` or >128 chars -> Denied by `isValidId`.
9. **Oversized string DoS**: `displayName` > 80 chars -> Denied by `.size() <= 80`.
10. **Timestamp forgery**: creating `/users/uid123` with client-provided past `createdAt` instead of `request.time` -> Denied.
11. **Immutable field mutation**: updating `/users/uid123` to modify `createdAt` or `uid` -> Denied.
12. **Privilege escalation into `/admins/attacker`**: authenticated verified user creating `/admins/attacker` -> Denied.
