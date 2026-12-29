# Software Hub Security Specification

## Data Invariants
1. Default deny on all unmatched paths in Firestore.
2. Public visitors may only read published `software` documents, `categories`, and `settings`. Draft software is restricted to admins.
3. Only verified administrators (`request.auth.token.email_verified == true` and email matching owner or presence in `/admins/{uid}`) may create, update, or delete `software`, `categories`, and `settings`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` and are bounded to 128 characters.
5. Every string and array field is type-checked and strictly bounded.
6. Client SDKs cannot self-assign or modify `/admins/{uid}` documents.
7. Timestamps on writes must equal `request.time`.

## Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/software/test-app`.
2. Unauthenticated read of unpublished `/software/draft-app` (`published: false`).
3. Spoofed admin email with `email_verified: false` attempting write to `/settings/public`.
4. Non-admin user creating `/admins/{uid}` to escalate privileges.
5. Shadow field injection (`isVerified: true`) on `/software/test-app` create.
6. Oversized document ID (150 characters) on `/categories/{longId}`.
7. Invalid `downloadCount` type (string instead of number) on `/software/test-app`.
8. Unbounded `osList` array (15 items) on `/software/test-app`.
9. Oversized `description` (> 5000 chars) on `/software/test-app`.
10. Client-forged `updatedAt` timestamp not equal to `request.time`.
11. Deleting `/categories/windows` as an unauthenticated or non-admin user.
12. Querying unpublished software via `list` without admin credentials.
