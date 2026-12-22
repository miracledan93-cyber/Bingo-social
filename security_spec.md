# BINGO Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **PII Isolation**: User `email`, `phone`, `blockedUids`, and notification preferences live exclusively in `/users_private/{uid}` and are readable/writable only by the owner or an authorized administrator.
2. **Self-Verification Prevention**: Users cannot set `isVerified: true` or `isSuspended: false` (from true) on their own `/users/{uid}` profile; only verified admins can mutate verification or suspension status.
3. **Admin Escalation Prevention**: Admin privileges are checked exclusively against `/admins/{uid}` or `request.auth.token.email == 'drawingcoachoffical@gmail.com' && request.auth.token.email_verified == true`. Unverified email spoofing is rejected.
4. **Unique Follows & No Self-Follow**: `/follows/{followerUid}_{followingUid}` strictly enforces `followerUid == request.auth.uid && followerUid != followingUid`.
5. **Unique Views & Likes**: `/posts/{id}/views/{viewerId}`, `/posts/{id}/likes/{uid}`, `/reels/{id}/views/{viewerId}`, `/reels/{id}/likes/{uid}`, and `/stories/{id}/viewers/{uid}` use deterministic user-scoped document IDs so refreshes or repeated taps never duplicate counts.
6. **Private Saved Collections**: `/saved/{uid}/items/{itemId}` is strictly readable and writable only by `uid == request.auth.uid`.
7. **Conversation Isolation**: Only users listed in `participantIds` on `/conversations/{conversationId}` (or admins during abuse review) can read/send messages in that conversation.
8. **Verification & Reports Integrity**: Users can only create verification requests with `status == 'pending'`; only admins can set `approved`, `rejected`, or `more_info`.

## 2. Dirty Dozen Malicious Payloads (All Must Be Denied)
1. **Shadow Verification Attack**: Creating `/users/u1` with `{ ..., isVerified: true }`.
2. **Self-Promotion to Admin**: Writing `/admins/u1` as non-admin user `u1`.
3. **Email Spoof Attack**: Accessing `/verificationRequests` with `token.email == 'drawingcoachoffical@gmail.com'` and `token.email_verified == false`.
4. **PII Cross-Read**: User `u2` reading `/users_private/u1`.
5. **Saved Collection Snooping**: User `u2` listing `/saved/u1/items`.
6. **Self-Follow**: Creating `/follows/u1_u1` with `followerUid: 'u1', followingUid: 'u1'`.
7. **Counter Inflation**: Updating `/posts/p1` with `likesCount: 99999` (delta != 1).
8. **Shadow Ghost Field**: Updating `/posts/p1` with `{ caption: 'ok', isFeatured: true }`.
9. **Verification Self-Approval**: Updating `/verificationRequests/vr1` as applicant to `{ status: 'approved' }`.
10. **Conversation Intrusion**: User `u3` reading `/conversations/u1_u2/messages`.
11. **ID Poisoning**: Creating `/posts/<1500-char-id>` or invalid chars.
12. **Fake Ad Injection**: Regular user creating `/ads/ad1` directly.
