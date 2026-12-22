import type { Timestamp } from 'firebase/firestore';

export type AppRoute =
  | 'home'
  | 'explore'
  | 'reels'
  | 'messages'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'admin';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio?: string;
  website?: string;
  photoURL?: string;
  bannerURL?: string;
  isVerified: boolean;
  isPrivate: boolean;
  isSuspended: boolean;
  isDisabled?: boolean;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  lastActiveAt?: Timestamp;
  verifiedAt?: Timestamp;
}

export interface UserPrivate {
  uid: string;
  email: string;
  phone?: string;
  acceptedTerms: boolean;
  acceptedTermsAt?: Timestamp;
  notifLikes?: boolean;
  notifComments?: boolean;
  notifFollows?: boolean;
  notifMessages?: boolean;
  notifStories?: boolean;
  notifMentions?: boolean;
  showActivityStatus?: boolean;
  allowMessagesFrom?: 'everyone' | 'following';
  allowCommentsFrom?: 'everyone' | 'following';
  allowStoryRepliesFrom?: 'everyone' | 'following' | 'off';
  themePreference?: 'light' | 'dark' | 'system';
  blockedUids?: string[];
  updatedAt?: Timestamp;
}

export type PostType = 'image' | 'carousel' | 'video' | 'text';

export interface Post {
  id: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorPhotoURL?: string;
  authorIsVerified?: boolean;
  postType: PostType;
  mediaUrls: string[];
  mediaTypes: string[];
  caption: string;
  hashtags: string[];
  taggedUsernames: string[];
  location?: string;
  visibility: 'public' | 'followers';
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  sharesCount: number;
  savesCount: number;
  isRemoved: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Reel {
  id: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorPhotoURL?: string;
  authorIsVerified?: boolean;
  videoUrl: string;
  coverUrl?: string;
  caption: string;
  description?: string;
  audioName?: string;
  hashtags: string[];
  taggedUsernames: string[];
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  sharesCount: number;
  savesCount: number;
  isRemoved: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Story {
  id: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorPhotoURL?: string;
  authorIsVerified?: boolean;
  mediaUrl?: string;
  mediaType: 'image' | 'video' | 'text';
  bgGradient?: string;
  overlayText?: string;
  caption?: string;
  musicLabel?: string;
  stickerText?: string;
  viewsCount: number;
  createdAt?: Timestamp;
  expiresAt?: Timestamp;
}

export interface StoryViewer {
  uid: string;
  username: string;
  displayName: string;
  photoURL?: string;
  viewedAt?: Timestamp;
}

export interface Highlight {
  id: string;
  ownerId: string;
  title: string;
  coverUrl?: string;
  storyIds: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CommentItem {
  id: string;
  targetId: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorPhotoURL?: string;
  authorIsVerified?: boolean;
  text: string;
  parentCommentId?: string;
  likesCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SavedItem {
  id: string;
  uid: string;
  targetId: string;
  targetType: 'post' | 'reel';
  previewUrl?: string;
  caption?: string;
  authorUsername?: string;
  createdAt?: Timestamp;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  lastMessageText: string;
  lastMessageSenderId: string;
  lastMessageType?: string;
  readBy?: string[];
  lastMessageAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type MessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'voice'
  | 'post_share'
  | 'reel_share'
  | 'story_reply';

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  text: string;
  mediaUrl?: string;
  sharedTargetId?: string;
  sharedPreviewUrl?: string;
  sharedCaption?: string;
  sharedAuthorUsername?: string;
  replyToMessageId?: string;
  replyToText?: string;
  reaction?: string;
  readBy: string[];
  deleted: boolean;
  createdAt?: Timestamp;
}

export type NotificationType =
  | 'follow'
  | 'like'
  | 'comment'
  | 'reply'
  | 'mention'
  | 'story_reaction'
  | 'story_reply'
  | 'message'
  | 'verification_update';

export interface NotificationItem {
  id: string;
  recipientUid: string;
  actorUid: string;
  actorUsername: string;
  actorName: string;
  actorPhotoURL?: string;
  actorIsVerified?: boolean;
  type: NotificationType;
  targetId: string;
  targetType: 'post' | 'reel' | 'story' | 'profile' | 'conversation' | 'verification';
  text: string;
  read: boolean;
  createdAt?: Timestamp;
}

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | 'more_info';

export interface VerificationRequest {
  id: string;
  uid: string;
  fullName: string;
  username: string;
  category: string;
  reason: string;
  links: string[];
  documentUrl?: string;
  documentName?: string;
  status: VerificationStatus;
  adminNote?: string;
  reviewedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ModerationReport {
  id: string;
  reporterUid: string;
  targetType: 'post' | 'reel' | 'user' | 'comment';
  targetId: string;
  targetLabel?: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  adminNote?: string;
  reviewedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdPlacement {
  id: string;
  title: string;
  advertiserName: string;
  headline: string;
  description?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  imageUrl?: string;
  placement: 'feed_sponsored' | 'banner' | 'interstitial';
  providerLabel: string;
  frequencyPerSession: number;
  active: boolean;
  impressionsCount: number;
  clicksCount: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
