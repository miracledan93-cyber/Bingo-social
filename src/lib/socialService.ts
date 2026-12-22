import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  increment,
  writeBatch,
  Timestamp,
  arrayUnion,
} from 'firebase/firestore';
import { db, handleFirestoreError } from './firebase';
import { BINGO_ASSETS } from './constants';
import {
  extractHashtags,
  extractMentions,
  getConversationId,
  makeSafeId,
  sanitizeUsername,
} from './format';
import {
  OperationType,
  type AdPlacement,
  type CommentItem,
  type Conversation,
  type DirectMessage,
  type Highlight,
  type MessageType,
  type ModerationReport,
  type NotificationItem,
  type NotificationType,
  type Post,
  type PostType,
  type Reel,
  type SavedItem,
  type Story,
  type StoryViewer,
  type UserPrivate,
  type UserProfile,
  type VerificationRequest,
  type VerificationStatus,
} from '../types';

// -----------------------------------------------------------------
// Users & Username Uniqueness
// -----------------------------------------------------------------
export async function checkUsernameAvailable(username: string, currentUid?: string): Promise<boolean> {
  const clean = sanitizeUsername(username);
  if (clean.length < 3) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', clean));
    if (!snap.exists()) return true;
    return snap.data().uid === currentUid;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${clean}`);
  }
}

export async function createUserProfileWithHandle(params: {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  phone?: string;
  photoURL?: string;
  bannerURL?: string;
  bio?: string;
  acceptedTerms: boolean;
}): Promise<UserProfile> {
  const cleanUsername = sanitizeUsername(params.username);
  if (cleanUsername.length < 3) {
    throw new Error('Username must be at least 3 characters (letters, numbers, dots, underscores).');
  }

  const available = await checkUsernameAvailable(cleanUsername, params.uid);
  if (!available) {
    throw new Error(`The username @${cleanUsername} is already taken. Please pick another.`);
  }

  const batch = writeBatch(db);
  const userRef = doc(db, 'users', params.uid);
  const privateRef = doc(db, 'users_private', params.uid);
  const handleRef = doc(db, 'usernames', cleanUsername);

  const profileData: Omit<UserProfile, 'createdAt' | 'updatedAt' | 'lastActiveAt'> & {
    createdAt: ReturnType<typeof serverTimestamp>;
    updatedAt: ReturnType<typeof serverTimestamp>;
    lastActiveAt: ReturnType<typeof serverTimestamp>;
  } = {
    uid: params.uid,
    username: cleanUsername,
    displayName: params.displayName.trim().slice(0, 80),
    bio: (params.bio || '').trim().slice(0, 300),
    website: '',
    photoURL: (params.photoURL || '').slice(0, 80000),
    bannerURL: (params.bannerURL || BINGO_ASSETS.bannerHorizon).slice(0, 160000),
    isVerified: false,
    isPrivate: false,
    isSuspended: false,
    isDisabled: false,
    postsCount: 0,
    followersCount: 0,
    followingCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  };

  batch.set(userRef, profileData);
  batch.set(handleRef, {
    uid: params.uid,
    username: cleanUsername,
    createdAt: serverTimestamp(),
  });
  batch.set(privateRef, {
    uid: params.uid,
    email: params.email.slice(0, 254),
    phone: (params.phone || '').slice(0, 32),
    acceptedTerms: params.acceptedTerms,
    acceptedTermsAt: serverTimestamp(),
    notifLikes: true,
    notifComments: true,
    notifFollows: true,
    notifMessages: true,
    notifStories: true,
    notifMentions: true,
    showActivityStatus: true,
    allowMessagesFrom: 'everyone',
    allowCommentsFrom: 'everyone',
    allowStoryRepliesFrom: 'everyone',
    themePreference: 'light',
    blockedUids: [],
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const created = await getDoc(userRef);
    return created.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function updateUserProfile(
  current: UserProfile,
  updates: {
    displayName?: string;
    username?: string;
    bio?: string;
    website?: string;
    photoURL?: string;
    bannerURL?: string;
    isPrivate?: boolean;
  }
): Promise<UserProfile> {
  const newUsername = updates.username ? sanitizeUsername(updates.username) : current.username;
  if (newUsername.length < 3) {
    throw new Error('Username must be at least 3 characters.');
  }

  const usernameChanged = newUsername !== current.username;
  if (usernameChanged) {
    const available = await checkUsernameAvailable(newUsername, current.uid);
    if (!available) throw new Error(`@${newUsername} is already taken.`);
  }

  const batch = writeBatch(db);
  const userRef = doc(db, 'users', current.uid);
  const nextFields: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.displayName !== undefined) nextFields.displayName = updates.displayName.trim().slice(0, 80);
  if (updates.username !== undefined) nextFields.username = newUsername;
  if (updates.bio !== undefined) nextFields.bio = updates.bio.trim().slice(0, 300);
  if (updates.website !== undefined) nextFields.website = updates.website.trim().slice(0, 200);
  if (updates.photoURL !== undefined) nextFields.photoURL = updates.photoURL.slice(0, 80000);
  if (updates.bannerURL !== undefined) nextFields.bannerURL = updates.bannerURL.slice(0, 160000);
  if (updates.isPrivate !== undefined) nextFields.isPrivate = updates.isPrivate;

  batch.update(userRef, nextFields);
  if (usernameChanged) {
    batch.set(doc(db, 'usernames', newUsername), {
      uid: current.uid,
      username: newUsername,
      createdAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'usernames', current.username));
  }

  try {
    await batch.commit();
    // Best-effort sync of updated profile picture/name/handle onto the user's recent posts
    if (
      updates.photoURL !== undefined ||
      updates.displayName !== undefined ||
      usernameChanged
    ) {
      getDocs(
        query(collection(db, 'posts'), where('authorId', '==', current.uid), limit(15))
      )
        .then((postsSnap) => {
          if (postsSnap.empty) return;
          const syncBatch = writeBatch(db);
          postsSnap.docs.forEach((d) => {
            syncBatch.update(d.ref, {
              ...(updates.photoURL !== undefined
                ? { authorPhotoURL: updates.photoURL.slice(0, 80000) }
                : {}),
              ...(updates.displayName !== undefined
                ? { authorName: updates.displayName.trim().slice(0, 80) }
                : {}),
              ...(usernameChanged ? { authorUsername: newUsername } : {}),
              updatedAt: serverTimestamp(),
            });
          });
          return syncBatch.commit();
        })
        .catch(() => {
          // Non-critical denormalized sync
        });
    }
    const snap = await getDoc(userRef);
    return snap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${current.uid}`);
  }
}

export async function updateUserPrivateSettings(
  uid: string,
  updates: Partial<UserPrivate>,
  fallbackEmail = ''
): Promise<void> {
  const ref = doc(db, 'users_private', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: (updates.email ?? fallbackEmail).slice(0, 254),
        acceptedTerms: true,
        notifLikes: true,
        notifComments: true,
        notifFollows: true,
        notifMessages: true,
        notifStories: true,
        notifMentions: true,
        showActivityStatus: true,
        allowMessagesFrom: 'everyone',
        allowCommentsFrom: 'everyone',
        allowStoryRepliesFrom: 'everyone',
        blockedUids: [],
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users_private/${uid}`);
  }
}

export async function toggleBlockUser(
  myUid: string,
  targetUid: string,
  currentlyBlockedUids: string[],
  fallbackEmail = ''
): Promise<string[]> {
  if (!myUid || !targetUid || myUid === targetUid) return currentlyBlockedUids;
  const isBlocked = currentlyBlockedUids.includes(targetUid);
  const next = isBlocked
    ? currentlyBlockedUids.filter((id) => id !== targetUid)
    : Array.from(new Set([...currentlyBlockedUids, targetUid])).slice(0, 100);
  await updateUserPrivateSettings(myUid, { blockedUids: next }, fallbackEmail);
  return next;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function fetchSuggestedUsers(currentUid: string, maxCount = 24): Promise<UserProfile[]> {
  try {
    const q = query(
      collection(db, 'users'),
      where('isSuspended', '==', false),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .filter((u) => u.uid !== currentUid);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchAllUsersForAdmin(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

// -----------------------------------------------------------------
// Notifications (Deduplicated via deterministic IDs)
// -----------------------------------------------------------------
export async function sendNotification(params: {
  id: string;
  recipientUid: string;
  actor: UserProfile;
  type: NotificationType;
  targetId: string;
  targetType: NotificationItem['targetType'];
  text: string;
}): Promise<void> {
  if (!params.recipientUid || params.recipientUid === params.actor.uid) return;
  const safeId = params.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 180);
  const notifRef = doc(db, 'notifications', safeId);
  try {
    const existing = await getDoc(notifRef);
    if (existing.exists()) return; // Prevent duplicate notification for same event
    await setDoc(notifRef, {
      id: safeId,
      recipientUid: params.recipientUid,
      actorUid: params.actor.uid,
      actorUsername: params.actor.username,
      actorName: params.actor.displayName,
      actorPhotoURL: (params.actor.photoURL || '').slice(0, 80000),
      actorIsVerified: Boolean(params.actor.isVerified),
      type: params.type,
      targetId: params.targetId.slice(0, 180),
      targetType: params.targetType,
      text: params.text.slice(0, 300),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-critical side effect — do not break main interaction if recipient notif fails
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (!unread.length) return;
  const batch = writeBatch(db);
  unread.slice(0, 50).forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), { read: true });
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

// -----------------------------------------------------------------
// Follows (Unique composite ID, no self-follow)
// -----------------------------------------------------------------
export async function isFollowingUser(followerUid: string, followingUid: string): Promise<boolean> {
  if (!followerUid || !followingUid || followerUid === followingUid) return false;
  try {
    const snap = await getDoc(doc(db, 'follows', `${followerUid}_${followingUid}`));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleFollow(
  actor: UserProfile,
  targetUid: string,
  _currentlyFollowing?: boolean
): Promise<boolean> {
  if (actor.uid === targetUid) throw new Error('You cannot follow yourself.');
  const followId = `${actor.uid}_${targetUid}`;
  const followRef = doc(db, 'follows', followId);
  const targetRef = doc(db, 'users', targetUid);
  const actorRef = doc(db, 'users', actor.uid);

  try {
    // Check live follow edge so counters never double-increment or go negative
    const existingSnap = await getDoc(followRef);
    const isCurrentlyFollowing = existingSnap.exists();
    const batch = writeBatch(db);

    if (isCurrentlyFollowing) {
      batch.delete(followRef);
      batch.update(targetRef, { followersCount: increment(-1) });
      batch.update(actorRef, { followingCount: increment(-1) });
    } else {
      batch.set(followRef, {
        followerUid: actor.uid,
        followingUid: targetUid,
        createdAt: serverTimestamp(),
      });
      batch.update(targetRef, { followersCount: increment(1) });
      batch.update(actorRef, { followingCount: increment(1) });
    }

    await batch.commit();
    if (!isCurrentlyFollowing) {
      await sendNotification({
        id: `follow_${actor.uid}_${targetUid}`,
        recipientUid: targetUid,
        actor,
        type: 'follow',
        targetId: actor.uid,
        targetType: 'profile',
        text: 'started following you',
      });
    }
    return !isCurrentlyFollowing;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function fetchFollowingIds(uid: string): Promise<string[]> {
  if (!uid) return [];
  try {
    const q = query(collection(db, 'follows'), where('followerUid', '==', uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data().followingUid as string).filter(Boolean);
  } catch {
    return [];
  }
}

export async function fetchFollowersAndFollowing(uid: string): Promise<{
  followers: UserProfile[];
  following: UserProfile[];
}> {
  try {
    const [inSnap, outSnap] = await Promise.all([
      getDocs(query(collection(db, 'follows'), where('followingUid', '==', uid), limit(60))),
      getDocs(query(collection(db, 'follows'), where('followerUid', '==', uid), limit(60))),
    ]);
    const followerIds = Array.from(new Set(inSnap.docs.map((d) => d.data().followerUid as string)));
    const followingIds = Array.from(new Set(outSnap.docs.map((d) => d.data().followingUid as string)));

    const [followers, following] = await Promise.all([
      Promise.all(followerIds.slice(0, 40).map((id) => fetchUserProfile(id))),
      Promise.all(followingIds.slice(0, 40).map((id) => fetchUserProfile(id))),
    ]);

    return {
      followers: followers.filter(Boolean) as UserProfile[],
      following: following.filter(Boolean) as UserProfile[],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'follows');
  }
}

// -----------------------------------------------------------------
// Posts (Carousels, Videos, Text)
// -----------------------------------------------------------------
export async function createPost(params: {
  author: UserProfile;
  postType: PostType;
  mediaUrls: string[];
  mediaTypes: string[];
  caption: string;
  location?: string;
  visibility?: 'public' | 'followers';
}): Promise<Post> {
  const id = makeSafeId('post');
  const hashtags = extractHashtags(params.caption);
  const taggedUsernames = extractMentions(params.caption);
  const postRef = doc(db, 'posts', id);
  const batch = writeBatch(db);

  batch.set(postRef, {
    id,
    authorId: params.author.uid,
    authorUsername: params.author.username,
    authorName: params.author.displayName,
    authorPhotoURL: (params.author.photoURL || '').slice(0, 80000),
    authorIsVerified: Boolean(params.author.isVerified),
    postType: params.postType,
    mediaUrls: params.mediaUrls.slice(0, 10),
    mediaTypes: params.mediaTypes.slice(0, 10),
    caption: params.caption.trim().slice(0, 2200),
    hashtags,
    taggedUsernames,
    location: (params.location || '').trim().slice(0, 120),
    visibility: params.visibility || 'public',
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    sharesCount: 0,
    savesCount: 0,
    isRemoved: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.author.uid), { postsCount: increment(1) });

  try {
    await batch.commit();
    const snap = await getDoc(postRef);
    return snap.data() as Post;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `posts/${id}`);
  }
}

export async function updatePost(
  postId: string,
  updates: { caption: string; location?: string; visibility?: 'public' | 'followers' }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      caption: updates.caption.trim().slice(0, 2200),
      hashtags: extractHashtags(updates.caption),
      taggedUsernames: extractMentions(updates.caption),
      location: (updates.location || '').trim().slice(0, 120),
      visibility: updates.visibility || 'public',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePost(postId: string, authorId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'posts', postId));
  batch.update(doc(db, 'users', authorId), { postsCount: increment(-1) });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function fetchFeedPosts(maxCount = 40): Promise<Post[]> {
  try {
    const q = query(
      collection(db, 'posts'),
      where('isRemoved', '==', false),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Post);
  } catch {
    // Fallback without orderBy if composite index isn't yet created
    try {
      const q = query(collection(db, 'posts'), where('isRemoved', '==', false), limit(maxCount));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => d.data() as Post);
      return list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'posts');
    }
  }
}

export async function fetchUserPosts(uid: string): Promise<Post[]> {
  try {
    const q = query(
      collection(db, 'posts'),
      where('authorId', '==', uid),
      where('isRemoved', '==', false),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Post)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'posts');
  }
}

export async function fetchPostById(postId: string): Promise<Post | null> {
  if (!postId) return null;
  try {
    const snap = await getDoc(doc(db, 'posts', postId));
    if (!snap.exists()) return null;
    const p = snap.data() as Post;
    return p.isRemoved ? null : p;
  } catch {
    return null;
  }
}

export async function checkLiked(kind: 'posts' | 'reels', targetId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, kind, targetId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleLike(
  kind: 'posts' | 'reels',
  targetId: string,
  targetAuthorId: string,
  actor: UserProfile,
  currentlyLiked: boolean
): Promise<boolean> {
  const likeRef = doc(db, kind, targetId, 'likes', actor.uid);
  const targetRef = doc(db, kind, targetId);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(targetRef, { likesCount: increment(-1) });
  } else {
    batch.set(likeRef, { uid: actor.uid, createdAt: serverTimestamp() });
    batch.update(targetRef, { likesCount: increment(1) });
  }

  try {
    await batch.commit();
    if (!currentlyLiked) {
      await sendNotification({
        id: `like_${kind}_${targetId}_${actor.uid}`,
        recipientUid: targetAuthorId,
        actor,
        type: 'like',
        targetId,
        targetType: kind === 'posts' ? 'post' : 'reel',
        text: kind === 'posts' ? 'liked your post' : 'liked your reel',
      });
    }
    return !currentlyLiked;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${kind}/${targetId}/likes/${actor.uid}`);
  }
}

// Unique View Tracking — NEVER inflates on refresh or repeat visits!
export async function recordUniqueView(
  kind: 'posts' | 'reels',
  targetId: string,
  viewerUid: string
): Promise<boolean> {
  if (!viewerUid || !targetId) return false;
  const viewRef = doc(db, kind, targetId, 'views', viewerUid);
  try {
    const snap = await getDoc(viewRef);
    if (snap.exists()) return false;
    const batch = writeBatch(db);
    batch.set(viewRef, { viewerId: viewerUid, createdAt: serverTimestamp() });
    batch.update(doc(db, kind, targetId), { viewsCount: increment(1) });
    await batch.commit();
    return true;
  } catch {
    return false;
  }
}

export async function incrementShareCount(kind: 'posts' | 'reels', targetId: string): Promise<void> {
  try {
    await updateDoc(doc(db, kind, targetId), { sharesCount: increment(1) });
  } catch {
    // Non-critical
  }
}

// -----------------------------------------------------------------
// Saved Collection (Strictly private per user)
// -----------------------------------------------------------------
export async function isItemSaved(uid: string, targetType: 'post' | 'reel', targetId: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'saved', uid, 'items', `${targetType}_${targetId}`));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleSaveItem(params: {
  uid: string;
  targetId: string;
  targetType: 'post' | 'reel';
  previewUrl?: string;
  caption?: string;
  authorUsername?: string;
  currentlySaved: boolean;
}): Promise<boolean> {
  const itemId = `${params.targetType}_${params.targetId}`;
  const saveRef = doc(db, 'saved', params.uid, 'items', itemId);
  const parentRef = doc(db, params.targetType === 'post' ? 'posts' : 'reels', params.targetId);
  const batch = writeBatch(db);

  if (params.currentlySaved) {
    batch.delete(saveRef);
    batch.update(parentRef, { savesCount: increment(-1) });
  } else {
    batch.set(saveRef, {
      id: itemId,
      uid: params.uid,
      targetId: params.targetId,
      targetType: params.targetType,
      previewUrl: (params.previewUrl || '').slice(0, 180000),
      caption: (params.caption || '').slice(0, 300),
      authorUsername: (params.authorUsername || '').slice(0, 30),
      createdAt: serverTimestamp(),
    });
    batch.update(parentRef, { savesCount: increment(1) });
  }

  try {
    await batch.commit();
    return !params.currentlySaved;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saved/${params.uid}/items/${itemId}`);
  }
}

export async function fetchSavedItems(uid: string): Promise<SavedItem[]> {
  try {
    const q = query(
      collection(db, 'saved', uid, 'items'),
      where('uid', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SavedItem)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `saved/${uid}/items`);
  }
}

// -----------------------------------------------------------------
// Comments & Replies
// -----------------------------------------------------------------
export async function fetchComments(kind: 'posts' | 'reels', targetId: string): Promise<CommentItem[]> {
  try {
    const q = query(
      collection(db, kind, targetId, 'comments'),
      where('targetId', '==', targetId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CommentItem)
      .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${kind}/${targetId}/comments`);
  }
}

export async function addComment(params: {
  kind: 'posts' | 'reels';
  targetId: string;
  targetAuthorId: string;
  author: UserProfile;
  text: string;
  parentCommentId?: string;
}): Promise<CommentItem> {
  const id = makeSafeId('cmt');
  const commentRef = doc(db, params.kind, params.targetId, 'comments', id);
  const parentRef = doc(db, params.kind, params.targetId);
  const batch = writeBatch(db);

  batch.set(commentRef, {
    id,
    targetId: params.targetId,
    authorId: params.author.uid,
    authorUsername: params.author.username,
    authorName: params.author.displayName,
    authorPhotoURL: (params.author.photoURL || '').slice(0, 80000),
    authorIsVerified: Boolean(params.author.isVerified),
    text: params.text.trim().slice(0, 1000),
    parentCommentId: params.parentCommentId || '',
    likesCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(parentRef, { commentsCount: increment(1) });

  try {
    await batch.commit();
    await sendNotification({
      id: `cmt_${id}`,
      recipientUid: params.targetAuthorId,
      actor: params.author,
      type: params.parentCommentId ? 'reply' : 'comment',
      targetId: params.targetId,
      targetType: params.kind === 'posts' ? 'post' : 'reel',
      text: params.parentCommentId ? `replied: ${params.text.slice(0, 80)}` : `commented: ${params.text.slice(0, 80)}`,
    });
    const snap = await getDoc(commentRef);
    return snap.data() as CommentItem;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${params.kind}/${params.targetId}/comments/${id}`);
  }
}

export async function updateComment(
  kind: 'posts' | 'reels',
  targetId: string,
  commentId: string,
  text: string
): Promise<void> {
  try {
    await updateDoc(doc(db, kind, targetId, 'comments', commentId), {
      text: text.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${kind}/${targetId}/comments/${commentId}`);
  }
}

export async function deleteComment(kind: 'posts' | 'reels', targetId: string, commentId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, kind, targetId, 'comments', commentId));
  batch.update(doc(db, kind, targetId), { commentsCount: increment(-1) });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${kind}/${targetId}/comments/${commentId}`);
  }
}

export async function toggleCommentLike(
  kind: 'posts' | 'reels',
  targetId: string,
  commentId: string,
  uid: string
): Promise<boolean> {
  const likeRef = doc(db, kind, targetId, 'comments', commentId, 'likes', uid);
  const cmtRef = doc(db, kind, targetId, 'comments', commentId);
  try {
    const snap = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (snap.exists()) {
      batch.delete(likeRef);
      batch.update(cmtRef, { likesCount: increment(-1) });
      await batch.commit();
      return false;
    }
    batch.set(likeRef, { uid, createdAt: serverTimestamp() });
    batch.update(cmtRef, { likesCount: increment(1) });
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${kind}/${targetId}/comments/${commentId}/likes/${uid}`);
  }
}

// -----------------------------------------------------------------
// Reels
// -----------------------------------------------------------------
export async function createReel(params: {
  author: UserProfile;
  videoUrl: string;
  coverUrl?: string;
  caption: string;
  description?: string;
  audioName?: string;
}): Promise<Reel> {
  const id = makeSafeId('reel');
  const reelRef = doc(db, 'reels', id);
  try {
    await setDoc(reelRef, {
      id,
      authorId: params.author.uid,
      authorUsername: params.author.username,
      authorName: params.author.displayName,
      authorPhotoURL: (params.author.photoURL || '').slice(0, 80000),
      authorIsVerified: Boolean(params.author.isVerified),
      videoUrl: params.videoUrl.slice(0, 2000),
      coverUrl: (params.coverUrl || '').slice(0, 180000),
      caption: params.caption.trim().slice(0, 1000),
      description: (params.description || '').trim().slice(0, 2200),
      audioName: (params.audioName || `Original audio · ${params.author.username}`).slice(0, 120),
      hashtags: extractHashtags(`${params.caption} ${params.description || ''}`),
      taggedUsernames: extractMentions(`${params.caption} ${params.description || ''}`),
      likesCount: 0,
      commentsCount: 0,
      viewsCount: 0,
      sharesCount: 0,
      savesCount: 0,
      isRemoved: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(reelRef);
    return snap.data() as Reel;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reels/${id}`);
  }
}

export async function fetchReels(maxCount = 30): Promise<Reel[]> {
  try {
    const q = query(collection(db, 'reels'), where('isRemoved', '==', false), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Reel)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reels');
  }
}

export async function deleteReel(reelId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reels', reelId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reels/${reelId}`);
  }
}

// -----------------------------------------------------------------
// Stories & Story Highlights
// -----------------------------------------------------------------
export async function createStory(params: {
  author: UserProfile;
  mediaType: 'image' | 'video' | 'text';
  mediaUrl?: string;
  bgGradient?: string;
  overlayText?: string;
  caption?: string;
  musicLabel?: string;
  stickerText?: string;
}): Promise<Story> {
  const id = makeSafeId('story');
  const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
  const storyRef = doc(db, 'stories', id);
  try {
    await setDoc(storyRef, {
      id,
      authorId: params.author.uid,
      authorUsername: params.author.username,
      authorName: params.author.displayName,
      authorPhotoURL: (params.author.photoURL || '').slice(0, 80000),
      authorIsVerified: Boolean(params.author.isVerified),
      mediaUrl: (params.mediaUrl || '').slice(0, 260000),
      mediaType: params.mediaType,
      bgGradient: (params.bgGradient || '').slice(0, 120),
      overlayText: (params.overlayText || '').slice(0, 280),
      caption: (params.caption || '').slice(0, 500),
      musicLabel: (params.musicLabel || '').slice(0, 120),
      stickerText: (params.stickerText || '').slice(0, 80),
      viewsCount: 0,
      createdAt: serverTimestamp(),
      expiresAt,
    });
    const snap = await getDoc(storyRef);
    return snap.data() as Story;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `stories/${id}`);
  }
}

export async function fetchActiveStories(): Promise<Story[]> {
  try {
    const threshold = Timestamp.fromMillis(Date.now() - 5 * 60 * 1000);
    const q = query(
      collection(db, 'stories'),
      where('expiresAt', '>', threshold),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Story)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch {
    return [];
  }
}

export async function recordUniqueStoryView(storyId: string, viewer: UserProfile): Promise<void> {
  const viewerRef = doc(db, 'stories', storyId, 'viewers', viewer.uid);
  try {
    const existing = await getDoc(viewerRef);
    if (existing.exists()) return;
    const batch = writeBatch(db);
    batch.set(viewerRef, {
      uid: viewer.uid,
      username: viewer.username,
      displayName: viewer.displayName,
      photoURL: viewer.photoURL || '',
      viewedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'stories', storyId), { viewsCount: increment(1) });
    await batch.commit();
  } catch {
    // Non-critical
  }
}

export async function fetchStoryViewers(storyId: string): Promise<StoryViewer[]> {
  try {
    const snap = await getDocs(query(collection(db, 'stories', storyId, 'viewers'), limit(50)));
    return snap.docs.map((d) => d.data() as StoryViewer);
  } catch {
    return [];
  }
}

export async function reactToStory(story: Story, actor: UserProfile, emoji: string): Promise<void> {
  try {
    await setDoc(doc(db, 'stories', story.id, 'reactions', actor.uid), {
      uid: actor.uid,
      emoji,
      username: actor.username,
      createdAt: serverTimestamp(),
    });
    await sendNotification({
      id: `sreact_${story.id}_${actor.uid}`,
      recipientUid: story.authorId,
      actor,
      type: 'story_reaction',
      targetId: story.id,
      targetType: 'story',
      text: `reacted ${emoji} to your story`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `stories/${story.id}/reactions/${actor.uid}`);
  }
}

export async function deleteStory(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `stories/${storyId}`);
  }
}

export async function fetchUserHighlights(ownerId: string): Promise<Highlight[]> {
  try {
    const q = query(collection(db, 'highlights'), where('ownerId', '==', ownerId), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Highlight);
  } catch {
    return [];
  }
}

export async function createHighlight(params: {
  ownerId: string;
  title: string;
  coverUrl?: string;
  storyIds: string[];
}): Promise<Highlight> {
  const id = makeSafeId('hl');
  const hlRef = doc(db, 'highlights', id);
  try {
    await setDoc(hlRef, {
      id,
      ownerId: params.ownerId,
      title: params.title.trim().slice(0, 40),
      coverUrl: (params.coverUrl || '').slice(0, 180000),
      storyIds: params.storyIds.slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(hlRef);
    return snap.data() as Highlight;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `highlights/${id}`);
  }
}

export async function addStoryToHighlight(highlightId: string, storyId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'highlights', highlightId), {
      storyIds: arrayUnion(storyId),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `highlights/${highlightId}`);
  }
}

export async function deleteHighlight(highlightId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'highlights', highlightId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `highlights/${highlightId}`);
  }
}

// -----------------------------------------------------------------
// Direct Messaging
// -----------------------------------------------------------------
export async function ensureConversationAndSendMessage(params: {
  sender: UserProfile;
  recipientUid: string;
  type: MessageType;
  text: string;
  mediaUrl?: string;
  sharedTargetId?: string;
  sharedPreviewUrl?: string;
  sharedCaption?: string;
  sharedAuthorUsername?: string;
  replyToMessageId?: string;
  replyToText?: string;
}): Promise<{ conversationId: string; messageId: string }> {
  const conversationId = getConversationId(params.sender.uid, params.recipientUid);
  const convRef = doc(db, 'conversations', conversationId);
  const msgId = makeSafeId('msg');
  const msgRef = doc(db, 'conversations', conversationId, 'messages', msgId);

  const summary =
    params.type === 'image'
      ? 'Sent a photo'
      : params.type === 'video'
        ? 'Sent a video'
        : params.type === 'voice'
          ? 'Sent a voice message'
          : params.type === 'post_share'
            ? 'Shared a post'
            : params.type === 'reel_share'
              ? 'Shared a reel'
              : params.type === 'story_reply'
                ? `Replied to story: ${params.text}`
                : params.text;

  try {
    const convSnap = await getDoc(convRef);
    const batch = writeBatch(db);
    if (!convSnap.exists()) {
      batch.set(convRef, {
        id: conversationId,
        participantIds: [params.sender.uid, params.recipientUid].sort(),
        lastMessageText: summary.slice(0, 500),
        lastMessageSenderId: params.sender.uid,
        lastMessageType: params.type,
        readBy: [params.sender.uid],
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(convRef, {
        lastMessageText: summary.slice(0, 500),
        lastMessageSenderId: params.sender.uid,
        lastMessageType: params.type,
        readBy: [params.sender.uid],
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      id: msgId,
      conversationId,
      senderId: params.sender.uid,
      type: params.type,
      text: params.text.trim().slice(0, 2000),
      mediaUrl: (params.mediaUrl || '').slice(0, 240000),
      sharedTargetId: (params.sharedTargetId || '').slice(0, 128),
      sharedPreviewUrl: (params.sharedPreviewUrl || '').slice(0, 200000),
      sharedCaption: (params.sharedCaption || '').slice(0, 300),
      sharedAuthorUsername: (params.sharedAuthorUsername || '').slice(0, 30),
      replyToMessageId: (params.replyToMessageId || '').slice(0, 128),
      replyToText: (params.replyToText || '').slice(0, 200),
      reaction: '',
      readBy: [params.sender.uid],
      deleted: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    await sendNotification({
      id: `msg_${msgId}`,
      recipientUid: params.recipientUid,
      actor: params.sender,
      type: params.type === 'story_reply' ? 'story_reply' : 'message',
      targetId: conversationId,
      targetType: 'conversation',
      text: summary.slice(0, 120),
    });

    return { conversationId, messageId: msgId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${conversationId}`);
  }
}

export async function reactToMessage(conversationId: string, messageId: string, emoji: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      reaction: emoji.slice(0, 16),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function deleteMessage(conversationId: string, messageId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      deleted: true,
      text: 'This message was deleted',
      mediaUrl: '',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function markMessagesRead(conversationId: string, messages: DirectMessage[], uid: string): Promise<void> {
  const unread = messages.filter((m) => m.senderId !== uid && !m.readBy?.includes(uid));
  const batch = writeBatch(db);
  let hasWrites = false;

  if (unread.length) {
    unread.slice(0, 20).forEach((m) => {
      const nextReadBy = Array.from(new Set([...(m.readBy || []), uid])).slice(0, 2);
      batch.update(doc(db, 'conversations', conversationId, 'messages', m.id), {
        readBy: nextReadBy,
      });
      hasWrites = true;
    });
  }

  try {
    const convRef = doc(db, 'conversations', conversationId);
    const convSnap = await getDoc(convRef);
    if (convSnap.exists()) {
      const convData = convSnap.data() as Conversation;
      const existingReadBy = Array.isArray(convData.readBy) ? convData.readBy : [];
      if (!existingReadBy.includes(uid)) {
        const nextConvReadBy = Array.from(new Set([...existingReadBy, uid])).slice(0, 2);
        batch.update(convRef, { readBy: nextConvReadBy });
        hasWrites = true;
      }
    }
    if (hasWrites) await batch.commit();
  } catch {
    // Non-critical
  }
}

// -----------------------------------------------------------------
// Verification System
// -----------------------------------------------------------------
export async function submitVerificationRequest(params: {
  user: UserProfile;
  fullName: string;
  category: string;
  reason: string;
  links: string[];
  documentUrl?: string;
  documentName?: string;
}): Promise<VerificationRequest> {
  const id = makeSafeId('vr');
  const vrRef = doc(db, 'verificationRequests', id);
  try {
    await setDoc(vrRef, {
      id,
      uid: params.user.uid,
      fullName: params.fullName.trim().slice(0, 100),
      username: params.user.username,
      category: params.category.slice(0, 60),
      reason: params.reason.trim().slice(0, 1500),
      links: params.links.filter(Boolean).slice(0, 5),
      documentUrl: (params.documentUrl || '').slice(0, 240000),
      documentName: (params.documentName || '').slice(0, 160),
      status: 'pending',
      adminNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(vrRef);
    return snap.data() as VerificationRequest;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `verificationRequests/${id}`);
  }
}

export async function resubmitVerificationRequest(
  requestId: string,
  updates: { reason: string; links: string[]; documentUrl?: string; documentName?: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'verificationRequests', requestId), {
      reason: updates.reason.trim().slice(0, 1500),
      links: updates.links.filter(Boolean).slice(0, 5),
      documentUrl: (updates.documentUrl || '').slice(0, 240000),
      documentName: (updates.documentName || '').slice(0, 160),
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `verificationRequests/${requestId}`);
  }
}

export async function fetchMyVerificationRequests(uid: string): Promise<VerificationRequest[]> {
  try {
    const q = query(
      collection(db, 'verificationRequests'),
      where('uid', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as VerificationRequest)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'verificationRequests');
  }
}

export async function reviewVerificationRequest(params: {
  request: VerificationRequest;
  status: VerificationStatus;
  admin: UserProfile;
  adminNote: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'verificationRequests', params.request.id), {
    status: params.status,
    adminNote: params.adminNote.trim().slice(0, 500),
    reviewedBy: params.admin.uid,
    updatedAt: serverTimestamp(),
  });

  if (params.status === 'approved') {
    batch.update(doc(db, 'users', params.request.uid), {
      isVerified: true,
      verifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else if (params.status === 'rejected') {
    batch.update(doc(db, 'users', params.request.uid), {
      isVerified: false,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    const labelMap: Record<VerificationStatus, string> = {
      approved: 'Congratulations! Your account has been verified.',
      rejected: `Verification update: Application not approved. ${params.adminNote || ''}`.trim(),
      more_info: `More info requested for verification: ${params.adminNote || 'Please update your application.'}`,
      pending: 'Your verification application is back under review.',
    };
    await sendNotification({
      id: `ver_${params.request.id}_${params.status}`,
      recipientUid: params.request.uid,
      actor: params.admin,
      type: 'verification_update',
      targetId: params.request.id,
      targetType: 'verification',
      text: labelMap[params.status].slice(0, 280),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `verificationRequests/${params.request.id}`);
  }
}

// -----------------------------------------------------------------
// Moderation Reports
// -----------------------------------------------------------------
export async function submitReport(params: {
  reporterUid: string;
  targetType: ModerationReport['targetType'];
  targetId: string;
  targetLabel?: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const id = makeSafeId('rep');
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      reporterUid: params.reporterUid,
      targetType: params.targetType,
      targetId: params.targetId,
      targetLabel: (params.targetLabel || '').slice(0, 160),
      reason: params.reason.slice(0, 120),
      details: (params.details || '').slice(0, 1000),
      status: 'open',
      adminNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

// -----------------------------------------------------------------
// Admin Actions
// -----------------------------------------------------------------
export async function adminToggleVerifyUser(uid: string, verify: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isVerified: verify,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminToggleSuspendUser(uid: string, suspended: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isSuspended: suspended,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminToggleDisableUser(uid: string, disabled: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isDisabled: disabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminSetPostRemoved(postId: string, removed: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      isRemoved: removed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function adminSetReelRemoved(reelId: string, removed: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'reels', reelId), {
      isRemoved: removed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reels/${reelId}`);
  }
}

export async function adminUpdateReport(
  reportId: string,
  adminUid: string,
  status: ModerationReport['status'],
  adminNote: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      adminNote: adminNote.slice(0, 500),
      reviewedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

// -----------------------------------------------------------------
// Advertising Placements (Admin-managed, honest provider state)
// -----------------------------------------------------------------
export async function fetchActiveAds(): Promise<AdPlacement[]> {
  try {
    const q = query(collection(db, 'ads'), where('active', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdPlacement);
  } catch {
    return [];
  }
}

export async function fetchAllAdsForAdmin(): Promise<AdPlacement[]> {
  try {
    const snap = await getDocs(query(collection(db, 'ads'), limit(50)));
    return snap.docs.map((d) => d.data() as AdPlacement);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'ads');
  }
}

export async function createAdPlacement(
  adminUid: string,
  params: Omit<AdPlacement, 'id' | 'impressionsCount' | 'clicksCount' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<AdPlacement> {
  const id = makeSafeId('ad');
  const adRef = doc(db, 'ads', id);
  try {
    await setDoc(adRef, {
      ...params,
      id,
      title: params.title.trim().slice(0, 100),
      advertiserName: params.advertiserName.trim().slice(0, 80),
      headline: params.headline.trim().slice(0, 120),
      description: (params.description || '').trim().slice(0, 300),
      ctaLabel: (params.ctaLabel || 'Learn more').slice(0, 40),
      ctaUrl: (params.ctaUrl || '').slice(0, 500),
      imageUrl: (params.imageUrl || '').slice(0, 2000),
      providerLabel: params.providerLabel.slice(0, 60),
      frequencyPerSession: Math.max(0, Math.min(20, Number(params.frequencyPerSession || 1))),
      impressionsCount: 0,
      clicksCount: 0,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(adRef);
    return snap.data() as AdPlacement;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `ads/${id}`);
  }
}

export async function updateAdPlacement(adId: string, updates: Partial<AdPlacement>): Promise<void> {
  try {
    await updateDoc(doc(db, 'ads', adId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `ads/${adId}`);
  }
}

export async function deleteAdPlacement(adId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ads', adId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ads/${adId}`);
  }
}

export async function recordAdMetric(adId: string, field: 'impressionsCount' | 'clicksCount'): Promise<void> {
  try {
    await updateDoc(doc(db, 'ads', adId), { [field]: increment(1) });
  } catch {
    // Non-critical metric
  }
}

// -----------------------------------------------------------------
// One-Click Admin Starter Community Seeding (Guarded by sentinel doc)
// -----------------------------------------------------------------
export async function seedStarterCommunity(admin: UserProfile): Promise<{ seeded: boolean; message: string }> {
  const sentinelRef = doc(db, 'settings', 'seed_flag');
  const existing = await getDoc(sentinelRef);
  if (existing.exists()) {
    return { seeded: false, message: 'Starter showcase content has already been created.' };
  }

  const batch = writeBatch(db);
  const nowExpires = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);

  // 3 curated editorial posts using the bundled generated photography assets
  const p1 = 'post_bingo_welcome_1';
  const p2 = 'post_bingo_welcome_2';
  const p3 = 'post_bingo_welcome_3';

  batch.set(doc(db, 'posts', p1), {
    id: p1,
    authorId: admin.uid,
    authorUsername: admin.username,
    authorName: admin.displayName,
    authorPhotoURL: admin.photoURL || '',
    authorIsVerified: Boolean(admin.isVerified),
    postType: 'carousel',
    mediaUrls: [BINGO_ASSETS.feedCoffee, BINGO_ASSETS.feedStudio],
    mediaTypes: ['image', 'image'],
    caption: 'Slow mornings and quiet light in the studio before the city wakes up. Swipe to see the desk setup. #design #morning #bingo',
    hashtags: ['design', 'morning', 'bingo'],
    taggedUsernames: [],
    location: 'London, UK',
    visibility: 'public',
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    sharesCount: 0,
    savesCount: 0,
    isRemoved: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'posts', p2), {
    id: p2,
    authorId: admin.uid,
    authorUsername: admin.username,
    authorName: admin.displayName,
    authorPhotoURL: admin.photoURL || '',
    authorIsVerified: Boolean(admin.isVerified),
    postType: 'image',
    mediaUrls: [BINGO_ASSETS.feedCity],
    mediaTypes: ['image'],
    caption: 'Blue hour reflections right after the rain cleared the square. Always worth keeping the camera handy. #travel #streetphotography #beta',
    hashtags: ['travel', 'streetphotography', 'beta'],
    taggedUsernames: [],
    location: 'Brussels, Belgium',
    visibility: 'public',
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    sharesCount: 0,
    savesCount: 0,
    isRemoved: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'posts', p3), {
    id: p3,
    authorId: admin.uid,
    authorUsername: admin.username,
    authorName: admin.displayName,
    authorPhotoURL: admin.photoURL || '',
    authorIsVerified: Boolean(admin.isVerified),
    postType: 'text',
    mediaUrls: [],
    mediaTypes: [],
    caption: 'Welcome to BINGO by BETA — Bringing the world together. Share stories, multi-photo carousels, short-form reels, and connect with creators across the globe. #welcome #bingo #community',
    hashtags: ['welcome', 'bingo', 'community'],
    taggedUsernames: [],
    location: 'Global',
    visibility: 'public',
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    sharesCount: 0,
    savesCount: 0,
    isRemoved: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'stories', 'story_bingo_welcome'), {
    id: 'story_bingo_welcome',
    authorId: admin.uid,
    authorUsername: admin.username,
    authorName: admin.displayName,
    authorPhotoURL: admin.photoURL || '',
    authorIsVerified: Boolean(admin.isVerified),
    mediaUrl: BINGO_ASSETS.reelSunset,
    mediaType: 'image',
    bgGradient: '',
    overlayText: 'Welcome to BINGO',
    caption: 'Bringing the world together — by BETA',
    musicLabel: 'Golden Hour · Ambient',
    stickerText: 'NEW PLATFORM',
    viewsCount: 0,
    createdAt: serverTimestamp(),
    expiresAt: nowExpires,
  });

  batch.update(doc(db, 'users', admin.uid), { postsCount: increment(3) });
  batch.set(sentinelRef, { seededBy: admin.uid, seededAt: serverTimestamp() });

  try {
    await batch.commit();
    return { seeded: true, message: 'Starter carousel, photo, text post, and story published!' };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/seed_flag');
  }
}

export async function fetchConversationsForUser(uid: string): Promise<Conversation[]> {
  try {
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Conversation)
      .sort((a, b) => (b.lastMessageAt?.toMillis?.() || 0) - (a.lastMessageAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'conversations');
  }
}
