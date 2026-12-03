# AG BATTLE Security Specification (Phase 0)

## 1. Data Invariants
1. **Admin Identity**: Only `adhikarygamingyt@gmail.com` (with `email_verified == true`) or UIDs present in `/admins/{uid}` possess `isAdmin()` privileges.
2. **PII Isolation**: `/users/{userId}` contains `email` and is readable/listable ONLY by the owner (`request.auth.uid == userId`) or `isAdmin()`.
3. **Self-Credit Prevention**: Players cannot increase their own `coins` during profile creation (`coins == 0`) or updates, except for a single bounded referral claim where `existing().refBy == ''` and `incoming().refBy` resolves to an existing `/referralCodes/{code}`.
4. **Atomic Slot Booking**: A player can only join an `open` tournament if they have not already registered, their account is not `banned`, `filledSlots` increments by `+1` within `slots` capacity, and their `/tournaments/{tid}/slots/{slotId}` document uses their own `request.auth.uid`.
5. **Credential Gating**: `/tournaments/{tid}/private/credentials` (Room ID & Password) is readable ONLY by `isAdmin()` or players whose `/tournaments/{tid}/registrations/{request.auth.uid}` document exists.
6. **Terminal Payment Locking**: `/payments/{paymentId}` starts as `pending` with `userId == request.auth.uid`. Once `approved` or `rejected` by an admin, no further edits are permitted.
7. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Token `{ email: "adhikarygamingyt@gmail.com", email_verified: false }` reading `/users`.
2. **Self-Coin Injection on Create**: Player creating `/users/{uid}` with `{ coins: 50000 }`.
3. **Self-Coin Injection on Update**: Player updating `/users/{uid}` changing `coins` from `10` to `10000`.
4. **Unban Self**: Banned player updating `/users/{uid}` with `{ banned: false }`.
5. **Shadow Field Injection**: Player creating `/payments/{id}` with extra field `{ isVerified: true }`.
6. **Impersonated Payment Submission**: Player A creating `/payments/{id}` with `{ userId: "playerB" }`.
7. **Self-Approval of Payment**: Player updating `/payments/{id}` to `{ status: "approved" }`.
8. **Double-Approve Approved Payment**: Admin or user updating an already `approved` payment.
9. **Unregistered Room Credential Peek**: Signed-in player reading `/tournaments/{tid}/private/credentials` without a registration doc.
10. **Other User PII Scrape**: Player A querying `list` on `/users` or `get` on `/users/playerB`.
11. **Oversized ID Poisoning**: Creating `/tournaments/{1500_char_id}`.
12. **Client Timestamp Spoofing**: Creating `/payments/{id}` with a backdated client `createdAt` not equal to `request.time`.
