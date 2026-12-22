import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Ban,
  Bookmark,
  Camera,
  Clapperboard,
  Copy,
  ExternalLink,
  Flag,
  Grid3X3,
  Heart,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Play,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { parseFriendlyError, uploadMediaFile } from '../../lib/firebase';
import {
  createHighlight,
  deleteHighlight,
  fetchFollowersAndFollowing,
  fetchFollowingIds,
  fetchPostById,
  fetchReels,
  fetchSavedItems,
  fetchUserHighlights,
  fetchUserPosts,
  fetchUserProfile,
  isFollowingUser,
  submitReport,
  toggleBlockUser,
  toggleFollow,
  updateUserProfile,
} from '../../lib/socialService';
import { REPORT_REASONS } from '../../lib/constants';
import { formatCount } from '../../lib/format';
import type { Highlight, Post, Reel, SavedItem, UserProfile } from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';
import { MediaImage } from '../ui/MediaImage';
import { Modal } from '../ui/Modal';
import { PostCard } from '../feed/PostCard';
import { AdminDashboard } from '../admin/AdminDashboard';
import { EditProfileModal } from './EditProfileModal';

interface ProfileViewProps {
  targetUid: string;
  onStartMessage: (targetUid: string) => void;
  onOpenSettings: () => void;
  onOpenProfile: (uid: string) => void;
}

type ProfileTab = 'posts' | 'reels' | 'saved' | 'tagged' | 'admin';

export function ProfileView({
  targetUid,
  onStartMessage,
  onOpenSettings,
  onOpenProfile,
}: ProfileViewProps) {
  const { firebaseUser, profile: me, privateData, isAdmin, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const isOwner = Boolean(me && me.uid === targetUid);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reels, setReels] = useState<Reel[]>([]);
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [following, setFollowing] = useState(false);
  const [tab, setTab] = useState<ProfileTab>('posts');
  const [loading, setLoading] = useState(true);
  const [openingSavedId, setOpeningSavedId] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [followListMode, setFollowListMode] = useState<'followers' | 'following' | null>(null);
  const [followUsers, setFollowUsers] = useState<UserProfile[]>([]);
  const [followLoading, setFollowLoading] = useState(false);
  const [myFollowingMap, setMyFollowingMap] = useState<Record<string, boolean>>({});
  const [followBusyUid, setFollowBusyUid] = useState<string | null>(null);

  const [highlightModalOpen, setHighlightModalOpen] = useState(false);
  const [hlTitle, setHlTitle] = useState('');
  const [hlCover, setHlCover] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [blockingBusy, setBlockingBusy] = useState(false);

  const blockedUids = privateData?.blockedUids || [];
  const isBlocked = !isOwner && blockedUids.includes(targetUid);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    if (moreMenuOpen) {
      document.addEventListener('mousedown', onDocClick);
    }
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [moreMenuOpen]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, postsRes, reelsRes, highlightsRes] = await Promise.allSettled([
        fetchUserProfile(targetUid),
        fetchUserPosts(targetUid),
        fetchReels(50),
        fetchUserHighlights(targetUid),
      ]);

      const u = uRes.status === 'fulfilled' ? uRes.value : null;
      setUser(u);
      setPosts(postsRes.status === 'fulfilled' ? postsRes.value : []);
      setReels(
        reelsRes.status === 'fulfilled'
          ? reelsRes.value.filter((r) => r.authorId === targetUid)
          : []
      );
      setHighlights(highlightsRes.status === 'fulfilled' ? highlightsRes.value : []);

      if (uRes.status === 'rejected') {
        showToast('Could not load profile', 'error');
      }

      if (me && targetUid === me.uid) {
        try {
          const mySaved = await fetchSavedItems(me.uid);
          setSaved(mySaved);
        } catch {
          setSaved([]);
        }
      } else if (me && u) {
        try {
          const isF = await isFollowingUser(me.uid, targetUid);
          setFollowing(isF);
        } catch {
          setFollowing(false);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [targetUid, me?.uid]);

  useEffect(() => {
    setTab('posts');
    setMoreMenuOpen(false);
    loadAll();
  }, [loadAll]);

  const handleQuickImageUpload = async (
    file: File | undefined,
    kind: 'avatars' | 'banners',
    resetInput: () => void
  ) => {
    if (!file || !user || !isOwner) {
      resetInput();
      return;
    }
    if (kind === 'avatars') setUploadingAvatar(true);
    else setUploadingBanner(true);

    try {
      const url = await uploadMediaFile(file, kind);
      const updated = await updateUserProfile(
        user,
        kind === 'avatars' ? { photoURL: url } : { bannerURL: url }
      );
      setUser(updated);
      await refreshProfile();
      showToast(kind === 'avatars' ? 'Profile picture updated' : 'Banner updated', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      resetInput();
      if (kind === 'avatars') setUploadingAvatar(false);
      else setUploadingBanner(false);
    }
  };

  const handleToggleFollow = async () => {
    if (!me || !user || isOwner) return;
    const prev = following;
    setFollowing(!prev);
    setUser((curr) =>
      curr ? { ...curr, followersCount: Math.max(0, curr.followersCount + (!prev ? 1 : -1)) } : curr
    );
    try {
      const actualNext = await toggleFollow(me, user.uid, prev);
      setFollowing(actualNext);
      if (actualNext === prev) {
        // Reconcile if live edge differed from optimistic state
        const refreshed = await fetchUserProfile(user.uid);
        if (refreshed) setUser(refreshed);
      }
      showToast(actualNext ? `Following @${user.username}` : `Unfollowed @${user.username}`, 'info');
    } catch (err) {
      setFollowing(prev);
      setUser((curr) =>
        curr ? { ...curr, followersCount: Math.max(0, curr.followersCount + (prev ? 1 : -1)) } : curr
      );
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleToggleBlock = async () => {
    if (!me || !user || isOwner) return;
    setMoreMenuOpen(false);
    setBlockingBusy(true);
    try {
      const next = await toggleBlockUser(me.uid, user.uid, blockedUids, firebaseUser?.email || '');
      const nowBlocked = next.includes(user.uid);
      showToast(nowBlocked ? `Blocked @${user.username}` : `Unblocked @${user.username}`, 'info');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setBlockingBusy(false);
    }
  };

  const handleCopyProfileLink = async () => {
    setMoreMenuOpen(false);
    if (!user) return;
    const link = `${window.location.origin}/?u=${user.username}`;
    try {
      await navigator.clipboard.writeText(link);
      showToast('Profile handle copied', 'success');
    } catch {
      showToast(`@${user.username}`, 'info');
    }
  };

  const openFollowList = async (mode: 'followers' | 'following') => {
    setFollowListMode(mode);
    setFollowLoading(true);
    try {
      const [res, myIds] = await Promise.all([
        fetchFollowersAndFollowing(targetUid),
        me ? fetchFollowingIds(me.uid) : Promise.resolve([]),
      ]);
      setFollowUsers(mode === 'followers' ? res.followers : res.following);
      const map: Record<string, boolean> = {};
      myIds.forEach((id) => {
        map[id] = true;
      });
      setMyFollowingMap(map);
    } catch {
      setFollowUsers([]);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleFollowFromList = async (target: UserProfile) => {
    if (!me || target.uid === me.uid || followBusyUid) return;
    const prev = Boolean(myFollowingMap[target.uid]);
    setFollowBusyUid(target.uid);
    setMyFollowingMap((curr) => ({ ...curr, [target.uid]: !prev }));
    try {
      const next = await toggleFollow(me, target.uid, prev);
      setMyFollowingMap((curr) => ({ ...curr, [target.uid]: next }));
      if (isOwner) {
        setUser((curr) =>
          curr
            ? {
                ...curr,
                followingCount: Math.max(0, curr.followingCount + (next ? 1 : -1)),
              }
            : curr
        );
      }
      if (target.uid === targetUid) {
        setFollowing(next);
      }
    } catch (err) {
      setMyFollowingMap((curr) => ({ ...curr, [target.uid]: prev }));
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setFollowBusyUid(null);
    }
  };

  const handleOpenSavedItem = async (item: SavedItem) => {
    if (item.targetType === 'reel') {
      showToast('Open Reels to watch your saved reel.', 'info');
      return;
    }
    setOpeningSavedId(item.id);
    try {
      const post = await fetchPostById(item.targetId);
      if (post) {
        setSelectedPost(post);
      } else {
        showToast('This saved post is no longer available.', 'info');
      }
    } catch {
      showToast('Could not open saved post.', 'error');
    } finally {
      setOpeningSavedId(null);
    }
  };

  const handleCreateHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me || !hlTitle.trim()) return;
    try {
      const created = await createHighlight({
        ownerId: me.uid,
        title: hlTitle.trim(),
        coverUrl: hlCover.trim() || me.photoURL || '',
        storyIds: [],
      });
      setHighlights((prev) => [...prev, created]);
      setHlTitle('');
      setHlCover('');
      setHighlightModalOpen(false);
      showToast('Highlight created', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleDeleteHighlight = async (id: string) => {
    try {
      await deleteHighlight(id);
      setHighlights((prev) => prev.filter((h) => h.id !== id));
      showToast('Highlight removed', 'info');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleReportUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me || !user) return;
    try {
      await submitReport({
        reporterUid: me.uid,
        targetType: 'user',
        targetId: user.uid,
        targetLabel: `@${user.username}`,
        reason: reportReason,
      });
      setReportOpen(false);
      showToast('Report submitted', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  if (loading) {
    return (
      <div className="py-28 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#1877F2]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="py-24 px-6 text-center space-y-2">
        <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">Profile not found</h2>
        <p className="text-sm text-slate-500">This account may have been removed.</p>
      </div>
    );
  }

  const isLockedPrivate = user.isPrivate && !isOwner && !following;

  return (
    <div className="max-w-[935px] mx-auto pb-12">
      {/* Profile Banner */}
      <div className="relative h-36 sm:h-48 md:h-56 w-full md:rounded-b-2xl overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1877F2] to-indigo-600 group">
        {user.bannerURL && (
          <MediaImage src={user.bannerURL} alt={`${user.displayName}'s banner`} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10" />
        {isOwner && (
          <label
            title="Change banner photo"
            className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-sm text-white text-xs font-semibold cursor-pointer transition-colors min-h-[36px]"
          >
            {uploadingBanner ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{uploadingBanner ? 'Saving...' : 'Edit banner'}</span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={uploadingBanner}
              onChange={(e) => {
                const input = e.target;
                handleQuickImageUpload(input.files?.[0], 'banners', () => {
                  input.value = '';
                });
              }}
            />
          </label>
        )}
      </div>

      {/* Instagram-inspired Profile Header */}
      <div className="px-4 md:px-6 -mt-11 sm:-mt-14 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-end gap-4 sm:gap-6">
            <div className="relative rounded-full ring-4 ring-white dark:ring-[#0B0D11] bg-white dark:bg-[#0B0D11] shrink-0">
              <Avatar src={user.photoURL} name={user.displayName} size="2xl" />
              {isOwner && (
                <label
                  title="Change profile picture"
                  className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-[#1877F2] hover:bg-[#1464D0] text-white ring-2 ring-white dark:ring-[#0B0D11] flex items-center justify-center cursor-pointer shadow-md transition-colors"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={uploadingAvatar}
                    onChange={(e) => {
                      const input = e.target;
                      handleQuickImageUpload(input.files?.[0], 'avatars', () => {
                        input.value = '';
                      });
                    }}
                  />
                </label>
              )}
            </div>

            <div className="pb-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white truncate">
                  {user.username}
                </h1>
                {user.isVerified && <VerifiedBadge size="md" />}
                {user.isPrivate && <Lock className="w-4 h-4 text-slate-400" />}
              </div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
                {user.displayName}
              </p>
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {isOwner ? (
              <>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setTab('admin')}
                    className={`inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                      tab === 'admin'
                        ? 'bg-[#1877F2] text-white'
                        : 'bg-blue-50 text-[#1877F2] hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-400'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Admin Dashboard
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="px-4 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-semibold text-slate-900 dark:text-white transition-colors whitespace-nowrap"
                >
                  Edit profile
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="Account settings"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                {isBlocked ? (
                  <button
                    type="button"
                    disabled={blockingBusy}
                    onClick={handleToggleBlock}
                    className="inline-flex items-center gap-1.5 px-5 min-h-[40px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold whitespace-nowrap disabled:opacity-60"
                  >
                    <Ban className="w-4 h-4" />
                    Unblock
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleFollow}
                    className={`inline-flex items-center gap-1.5 px-5 min-h-[40px] rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                      following
                        ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                        : 'bg-[#1877F2] hover:bg-[#1464D0] text-white'
                    }`}
                  >
                    {following ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                    {following ? 'Following' : 'Follow'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onStartMessage(user.uid)}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Message
                </button>

                {/* More Menu (Block / Copy / Report) */}
                <div className="relative" ref={moreMenuRef}>
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    aria-label="More options"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                  {moreMenuOpen && (
                    <div className="absolute right-0 top-12 z-30 w-48 rounded-2xl bg-white dark:bg-[#171B23] border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 overflow-hidden">
                      <button
                        type="button"
                        onClick={handleCopyProfileLink}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                      >
                        <Copy className="w-4 h-4" />
                        Copy profile link
                      </button>
                      <button
                        type="button"
                        disabled={blockingBusy}
                        onClick={handleToggleBlock}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Ban className="w-4 h-4" />
                        {isBlocked ? 'Unblock user' : 'Block user'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          setReportOpen(true);
                        }}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Flag className="w-4 h-4" />
                        Report user
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Bio & Website */}
        <div className="mt-4 space-y-2">
          {user.bio && (
            <p className="text-sm text-slate-800 dark:text-slate-200 max-w-2xl whitespace-pre-wrap leading-relaxed">
              {user.bio}
            </p>
          )}
          {user.website && (
            <a
              href={user.website.startsWith('http') ? user.website : `https://${user.website}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1877F2] hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {user.website.replace(/^https?:\/\//, '')}
            </a>
          )}
        </div>

        {/* Stats Row (Instagram crisp metrics) */}
        <div className="mt-5 grid grid-cols-3 sm:flex sm:items-center sm:gap-10 py-3 sm:py-0 border-y sm:border-0 border-slate-100 dark:border-slate-800/80 text-center sm:text-left text-sm">
          <div>
            <span className="block sm:inline font-display font-bold text-base sm:text-sm text-slate-900 dark:text-white font-mono-nums">
              {formatCount(user.postsCount)}
            </span>{' '}
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">posts</span>
          </div>
          <button
            type="button"
            onClick={() => openFollowList('followers')}
            className="hover:opacity-75 transition-opacity"
          >
            <span className="block sm:inline font-display font-bold text-base sm:text-sm text-slate-900 dark:text-white font-mono-nums">
              {formatCount(user.followersCount)}
            </span>{' '}
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">followers</span>
          </button>
          <button
            type="button"
            onClick={() => openFollowList('following')}
            className="hover:opacity-75 transition-opacity"
          >
            <span className="block sm:inline font-display font-bold text-base sm:text-sm text-slate-900 dark:text-white font-mono-nums">
              {formatCount(user.followingCount)}
            </span>{' '}
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">following</span>
          </button>
        </div>

        {/* Story Highlights */}
        {(highlights.length > 0 || isOwner) && (
          <div className="mt-5 flex items-start gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
            {isOwner && (
              <button
                type="button"
                onClick={() => setHighlightModalOpen(true)}
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 sm:w-[74px]"
              >
                <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center text-slate-500 hover:border-[#1877F2] hover:text-[#1877F2] transition-colors">
                  <Plus className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">New</span>
              </button>
            )}
            {highlights.map((h) => (
              <div key={h.id} className="relative flex flex-col items-center gap-1.5 shrink-0 w-16 sm:w-[74px] group">
                <Avatar src={h.coverUrl} name={h.title} size="lg" ring="seen" />
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate w-full text-center">
                  {h.title}
                </span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handleDeleteHighlight(h.id)}
                    aria-label="Delete highlight"
                    className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-rose-500 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 flex items-center justify-center transition-opacity"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Section Tabs (Instagram centered uppercase bar) */}
        <div className="mt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-around sm:justify-center sm:gap-12">
          {[
            { id: 'posts' as const, label: 'Posts', icon: Grid3X3 },
            { id: 'reels' as const, label: 'Reels', icon: Clapperboard },
            ...(isOwner ? [{ id: 'saved' as const, label: 'Saved', icon: Bookmark }] : []),
            { id: 'tagged' as const, label: 'Tagged', icon: Users },
            ...(isOwner && isAdmin ? [{ id: 'admin' as const, label: 'Admin', icon: ShieldCheck }] : []),
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 py-3.5 text-[11px] tracking-wider uppercase font-semibold border-t -mt-px transition-colors ${
                  active
                    ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden xs:inline sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Grid Content */}
        {isBlocked ? (
          <div className="py-16 text-center space-y-2">
            <Ban className="w-8 h-8 mx-auto text-slate-400" />
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              You blocked @{user.username}
            </h3>
            <p className="text-sm text-slate-500">Unblock this account to view their posts and interact again.</p>
          </div>
        ) : isLockedPrivate ? (
          <div className="py-16 text-center space-y-2">
            <Lock className="w-8 h-8 mx-auto text-slate-400" />
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              This account is private
            </h3>
            <p className="text-sm text-slate-500">Follow @{user.username} to view their posts and reels.</p>
          </div>
        ) : (
          <div className="mt-1">
            {tab === 'posts' && (
              posts.length === 0 ? (
                <div className="py-20 text-center space-y-2">
                  <div className="w-14 h-14 mx-auto rounded-full border-2 border-slate-300 dark:border-slate-700 flex items-center justify-center">
                    <Camera className="w-6 h-6 text-slate-400" />
                  </div>
                  <p className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    No Posts Yet
                  </p>
                  <p className="text-xs text-slate-500">
                    {isOwner ? 'Share your first photo or update to populate your grid.' : 'When they post, it will appear here.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {posts.map((p) => {
                    const isVideo = p.mediaTypes?.[0]?.startsWith('video') || p.postType === 'video';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPost(p)}
                        className="aspect-square relative bg-slate-100 dark:bg-slate-900 overflow-hidden group text-left"
                      >
                        {p.mediaUrls?.[0] ? (
                          isVideo ? (
                            <video
                              src={p.mediaUrls[0]}
                              className="w-full h-full object-cover"
                              muted
                              playsInline
                            />
                          ) : (
                            <MediaImage src={p.mediaUrls[0]} alt={p.caption} />
                          )
                        ) : (
                          <div className="w-full h-full p-3 flex items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 dark:from-[#161A23] dark:to-[#182235]">
                            <p className="text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 line-clamp-4 text-center">
                              {p.caption}
                            </p>
                          </div>
                        )}

                        {/* Corner indicators */}
                        {p.mediaUrls?.length > 1 && (
                          <Layers className="w-4 h-4 text-white drop-shadow absolute top-2 right-2" />
                        )}
                        {isVideo && p.mediaUrls?.length <= 1 && (
                          <Play className="w-4 h-4 text-white fill-white drop-shadow absolute top-2 right-2" />
                        )}

                        {/* Instagram hover stats overlay */}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 sm:gap-6 text-white text-xs sm:text-sm font-bold">
                          <span className="inline-flex items-center gap-1.5">
                            <Heart className="w-4 h-4 fill-white" />
                            {formatCount(p.likesCount)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MessageCircle className="w-4 h-4 fill-white" />
                            {formatCount(p.commentsCount)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            )}

            {tab === 'reels' && (
              reels.length === 0 ? (
                <div className="py-20 text-center space-y-2">
                  <Clapperboard className="w-8 h-8 mx-auto text-slate-400" />
                  <p className="text-sm text-slate-500">No reels published yet.</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {reels.map((r) => (
                    <div
                      key={r.id}
                      className="aspect-[9/14] relative overflow-hidden bg-black group"
                    >
                      <video
                        src={r.videoUrl}
                        poster={r.coverUrl}
                        className="w-full h-full object-cover"
                        muted
                        playsInline
                      />
                      <div className="absolute bottom-2 left-2 inline-flex items-center gap-1 text-[11px] font-semibold text-white drop-shadow font-mono-nums">
                        <Play className="w-3 h-3 fill-white" />
                        {formatCount(r.viewsCount)}
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {tab === 'saved' && isOwner && (
              saved.length === 0 ? (
                <div className="py-20 text-center space-y-2">
                  <Bookmark className="w-8 h-8 mx-auto text-slate-400" />
                  <p className="text-sm text-slate-500">
                    Posts and reels you save are private and only visible to you.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {saved.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenSavedItem(item)}
                      className="aspect-square relative overflow-hidden bg-slate-100 dark:bg-slate-900 group text-left"
                    >
                      {item.previewUrl ? (
                        <MediaImage src={item.previewUrl} alt={item.caption || 'Saved item'} />
                      ) : (
                        <div className="w-full h-full p-3 flex items-center justify-center text-xs text-slate-600 dark:text-slate-300 text-center">
                          {item.caption || 'Saved item'}
                        </div>
                      )}
                      {item.targetType === 'reel' && (
                        <Clapperboard className="w-4 h-4 text-white drop-shadow absolute top-2 right-2" />
                      )}
                      {openingSavedId === item.id && (
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <Loader2 className="w-5 h-5 text-white animate-spin" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )
            )}

            {tab === 'tagged' && (
              <p className="py-20 text-center text-sm text-slate-500">
                Posts where @{user.username} is tagged will appear here.
              </p>
            )}

            {tab === 'admin' && isOwner && isAdmin && (
              <AdminDashboard embedded />
            )}
          </div>
        )}
      </div>

      {/* Selected Post Modal */}
      <Modal
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title="Post"
        maxWidthClass="max-w-xl"
        noPadding
      >
        {selectedPost && (
          <PostCard
            post={selectedPost}
            isFollowingAuthor={
              selectedPost.authorId === targetUid ? following : undefined
            }
            onFollowChange={(authorUid, nextFollowing) => {
              if (authorUid === targetUid) {
                setFollowing(nextFollowing);
                setUser((curr) =>
                  curr
                    ? {
                        ...curr,
                        followersCount: Math.max(
                          0,
                          curr.followersCount + (nextFollowing ? 1 : -1)
                        ),
                      }
                    : curr
                );
              }
            }}
            onOpenProfile={(uid) => {
              setSelectedPost(null);
              onOpenProfile(uid);
            }}
            onDeleted={(id) => {
              setPosts((prev) => prev.filter((p) => p.id !== id));
              setSelectedPost(null);
            }}
          />
        )}
      </Modal>

      {/* Edit Profile Modal */}
      {isOwner && (
        <EditProfileModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          user={user}
          onSaved={async (updated) => {
            setUser(updated);
            await refreshProfile();
          }}
        />
      )}

      {/* Followers / Following Modal with Follow buttons */}
      <Modal
        open={followListMode !== null}
        onClose={() => setFollowListMode(null)}
        title={followListMode === 'followers' ? 'Followers' : 'Following'}
        maxWidthClass="max-w-sm"
      >
        {followLoading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
          </div>
        ) : followUsers.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">None yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[60vh] overflow-y-auto">
            {followUsers.map((u) => {
              const isSelf = me?.uid === u.uid;
              const isRowFollowing = Boolean(myFollowingMap[u.uid]);
              return (
                <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setFollowListMode(null);
                      onOpenProfile(u.uid);
                    }}
                    className="flex items-center gap-3 min-w-0 text-left hover:opacity-80 flex-1"
                  >
                    <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
                        <span className="truncate">{u.username}</span>
                        {u.isVerified && <VerifiedBadge size="xs" />}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{u.displayName}</p>
                    </div>
                  </button>
                  {me && !isSelf && (
                    <button
                      type="button"
                      disabled={followBusyUid === u.uid}
                      onClick={() => handleFollowFromList(u)}
                      className={`px-3.5 min-h-[34px] rounded-xl text-xs font-semibold shrink-0 transition-colors disabled:opacity-60 ${
                        isRowFollowing
                          ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                          : 'bg-[#1877F2] hover:bg-[#1464D0] text-white'
                      }`}
                    >
                      {isRowFollowing ? 'Following' : 'Follow'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Create Highlight Modal */}
      <Modal
        open={highlightModalOpen}
        onClose={() => setHighlightModalOpen(false)}
        title="New story highlight"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateHighlight} className="space-y-4">
          <input
            value={hlTitle}
            onChange={(e) => setHlTitle(e.target.value)}
            maxLength={40}
            placeholder="Highlight title (e.g. Travel)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm text-slate-900 dark:text-white"
            required
          />
          <input
            value={hlCover}
            onChange={(e) => setHlCover(e.target.value)}
            placeholder="Cover image URL (optional)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0]"
          >
            Create highlight
          </button>
        </form>
      </Modal>

      {/* Report User Modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title={`Report @${user.username}`} maxWidthClass="max-w-sm">
        <form onSubmit={handleReportUser} className="space-y-4">
          <select
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171B22] text-sm text-slate-900 dark:text-white"
          >
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
          >
            Submit report
          </button>
        </form>
      </Modal>
    </div>
  );
}
