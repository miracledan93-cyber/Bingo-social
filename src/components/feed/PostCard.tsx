import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  addComment,
  checkLiked,
  deletePost,
  isFollowingUser,
  isItemSaved,
  recordUniqueView,
  submitReport,
  toggleFollow,
  toggleLike,
  toggleSaveItem,
  updatePost,
} from '../../lib/socialService';
import { parseFriendlyError } from '../../lib/firebase';
import { REPORT_REASONS } from '../../lib/constants';
import { formatCount, formatTimeAgo } from '../../lib/format';
import type { Post } from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';
import { MediaImage } from '../ui/MediaImage';
import { Modal } from '../ui/Modal';
import { CommentsDrawer } from './CommentsDrawer';
import { ShareModal } from './ShareModal';

interface PostCardProps {
  post: Post;
  isFollowingAuthor?: boolean;
  onFollowChange?: (authorUid: string, nextFollowing: boolean) => void;
  onOpenProfile: (uid: string) => void;
  onDeleted: (postId: string) => void;
  onHashtagClick?: (tag: string) => void;
}

export function PostCard({
  post,
  isFollowingAuthor,
  onFollowChange,
  onOpenProfile,
  onDeleted,
  onHashtagClick,
}: PostCardProps) {
  const { profile, isAdmin } = useAuth();
  const { showToast } = useToast();

  const cardRef = useRef<HTMLElement | null>(null);
  const viewRecorded = useRef(false);

  const [slide, setSlide] = useState(0);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(post.likesCount || 0);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount || 0);
  const [viewsCount, setViewsCount] = useState(post.viewsCount || 0);
  const [sharesCount, setSharesCount] = useState(post.sharesCount || 0);
  const [saved, setSaved] = useState(false);
  const [caption, setCaption] = useState(post.caption);
  const [location, setLocation] = useState(post.location || '');
  const [showLikePop, setShowLikePop] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editCaption, setEditCaption] = useState(post.caption);
  const [editLocation, setEditLocation] = useState(post.location || '');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [likeBusy, setLikeBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [localFollowing, setLocalFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [quickComment, setQuickComment] = useState('');
  const [quickCommentBusy, setQuickCommentBusy] = useState(false);

  const isOwner = Boolean(profile && profile.uid === post.authorId);
  const isFollowing = isFollowingAuthor !== undefined ? isFollowingAuthor : localFollowing;
  const mediaList = Array.isArray(post.mediaUrls) ? post.mediaUrls.filter(Boolean) : [];
  const totalSlides = mediaList.length;

  useEffect(() => {
    setSlide(0);
    setLikesCount(post.likesCount || 0);
    setCommentsCount(post.commentsCount || 0);
    setViewsCount(post.viewsCount || 0);
    setSharesCount(post.sharesCount || 0);
    setCaption(post.caption);
    setLocation(post.location || '');
  }, [post.id]);

  // Load initial liked, saved, and follow state for current user
  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    Promise.all([
      checkLiked('posts', post.id, profile.uid),
      isItemSaved(profile.uid, 'post', post.id),
      isFollowingAuthor === undefined && profile.uid !== post.authorId
        ? isFollowingUser(profile.uid, post.authorId)
        : Promise.resolve(Boolean(isFollowingAuthor)),
    ]).then(([isL, isS, isF]) => {
      if (!cancelled) {
        setLiked(isL);
        setSaved(isS);
        if (isFollowingAuthor === undefined) setLocalFollowing(isF);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [post.id, post.authorId, profile?.uid, isFollowingAuthor]);

  // Unique View Tracking when post enters viewport (never double-counts on refresh!)
  useEffect(() => {
    if (!profile || viewRecorded.current || !cardRef.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !viewRecorded.current) {
          viewRecorded.current = true;
          recordUniqueView('posts', post.id, profile.uid).then((incremented) => {
            if (incremented) setViewsCount((c) => c + 1);
          });
          obs.disconnect();
        }
      },
      { threshold: 0.5 }
    );
    obs.observe(cardRef.current);
    return () => obs.disconnect();
  }, [post.id, profile?.uid]);

  const handleToggleLike = async () => {
    if (!profile || likeBusy) return;
    setLikeBusy(true);
    const prevLiked = liked;
    const nextLiked = !prevLiked;
    setLiked(nextLiked);
    setLikesCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));
    try {
      await toggleLike('posts', post.id, post.authorId, profile, prevLiked);
    } catch {
      setLiked(prevLiked);
      setLikesCount((c) => Math.max(0, c + (prevLiked ? 1 : -1)));
      showToast('Could not update like', 'error');
    } finally {
      setLikeBusy(false);
    }
  };

  const handleDoubleTap = () => {
    setShowLikePop(true);
    window.setTimeout(() => setShowLikePop(false), 700);
    if (!liked) {
      handleToggleLike();
    }
  };

  const handleToggleSave = async () => {
    if (!profile || saveBusy) return;
    setSaveBusy(true);
    const prevSaved = saved;
    setSaved(!prevSaved);
    try {
      await toggleSaveItem({
        uid: profile.uid,
        targetId: post.id,
        targetType: 'post',
        previewUrl: mediaList[0] || '',
        caption: caption.slice(0, 180),
        authorUsername: post.authorUsername,
        currentlySaved: prevSaved,
      });
      showToast(!prevSaved ? 'Saved to your collection' : 'Removed from saved', 'info');
    } catch {
      setSaved(prevSaved);
      showToast('Could not update saved state', 'error');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updatePost(post.id, { caption: editCaption, location: editLocation });
      setCaption(editCaption.trim());
      setLocation(editLocation.trim());
      setEditOpen(false);
      showToast('Post updated', 'success');
    } catch {
      showToast('Could not update post', 'error');
    }
  };

  const handleDelete = async () => {
    try {
      await deletePost(post.id, post.authorId);
      onDeleted(post.id);
      showToast('Post deleted', 'success');
    } catch {
      showToast('Could not delete post', 'error');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    try {
      await submitReport({
        reporterUid: profile.uid,
        targetType: 'post',
        targetId: post.id,
        targetLabel: `@${post.authorUsername}: ${caption.slice(0, 60)}`,
        reason: reportReason,
        details: reportDetails,
      });
      setReportOpen(false);
      setReportDetails('');
      showToast('Report submitted for review', 'success');
    } catch {
      showToast('Could not submit report', 'error');
    }
  };

  const handleFollowClick = async () => {
    if (!profile || isOwner || followBusy) return;
    setFollowBusy(true);
    const prev = isFollowing;
    const optimistic = !prev;
    if (onFollowChange) onFollowChange(post.authorId, optimistic);
    else setLocalFollowing(optimistic);
    try {
      const actual = await toggleFollow(profile, post.authorId, prev);
      if (onFollowChange) onFollowChange(post.authorId, actual);
      else setLocalFollowing(actual);
      showToast(
        actual ? `Following @${post.authorUsername}` : `Unfollowed @${post.authorUsername}`,
        'info'
      );
    } catch (err) {
      if (onFollowChange) onFollowChange(post.authorId, prev);
      else setLocalFollowing(prev);
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleQuickComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !quickComment.trim() || quickCommentBusy) return;
    setQuickCommentBusy(true);
    try {
      await addComment({
        kind: 'posts',
        targetId: post.id,
        targetAuthorId: post.authorId,
        author: profile,
        text: quickComment.trim(),
      });
      setQuickComment('');
      setCommentsCount((c) => c + 1);
      showToast('Comment posted', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setQuickCommentBusy(false);
    }
  };

  const renderCaption = (text: string) => {
    const parts = text.split(/(#[a-zA-Z0-9_]+)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('#') && part.length > 1) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onHashtagClick?.(part.slice(1).toLowerCase())}
            className="text-[#1877F2] hover:underline font-medium"
          >
            {part}
          </button>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const currentMediaUrl = mediaList[slide] || mediaList[0];
  const currentMediaType = post.mediaTypes?.[slide] || 'image';

  return (
    <article
      ref={cardRef}
      className="border-b border-slate-200/80 dark:border-slate-800/80 py-4 bg-white dark:bg-[#0B0D11]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 md:px-0 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile(post.authorId)}
            className="flex items-center gap-3 min-w-0 text-left group"
          >
            <Avatar src={post.authorPhotoURL} name={post.authorName} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                <span className="truncate group-hover:underline">{post.authorUsername}</span>
                {post.authorIsVerified && <VerifiedBadge size="xs" />}
                <span className="text-slate-400 font-normal">·</span>
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400 shrink-0">
                  {formatTimeAgo(post.createdAt)}
                </span>
              </div>
              {location && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {location}
                </p>
              )}
            </div>
          </button>

          {!isOwner && (
            <>
              <span className="text-slate-300 dark:text-slate-700 text-xs" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={handleFollowClick}
                disabled={followBusy}
                className={`text-xs font-semibold shrink-0 transition-colors ${
                  isFollowing
                    ? 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    : 'text-[#1877F2] hover:text-[#1464D0]'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>
            </>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowMenu((v) => !v)}
            aria-label="Post options"
            className="min-w-[40px] min-h-[40px] -mr-2 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {showMenu && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setShowMenu(false)} />
              <div className="absolute right-0 top-10 z-30 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171B22] shadow-xl py-1 overflow-hidden">
                {(isOwner || isAdmin) && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMenu(false);
                        setEditCaption(caption);
                        setEditLocation(location);
                        setEditOpen(true);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit post
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMenu(false);
                        handleDelete();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete post
                    </button>
                  </>
                )}
                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      setReportOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2.5"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report post
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Media / Text Post Body */}
      {totalSlides > 0 ? (
        <div
          className="relative w-full aspect-[4/4.3] sm:aspect-[4/4.8] max-h-[585px] md:rounded-md overflow-hidden bg-slate-100 dark:bg-slate-900 select-none border-y md:border border-slate-200/70 dark:border-slate-800/80"
          onDoubleClick={handleDoubleTap}
        >
          {currentMediaType === 'video' ? (
            <video
              key={currentMediaUrl}
              src={currentMediaUrl}
              controls
              playsInline
              className="w-full h-full object-cover bg-black"
            />
          ) : (
            <MediaImage
              key={currentMediaUrl}
              src={currentMediaUrl}
              alt={caption || `Post by ${post.authorUsername}`}
              fallbackLabel={`@${post.authorUsername}`}
            />
          )}

          {/* Heart double-tap animation */}
          {showLikePop && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Heart className="w-24 h-24 text-white fill-white drop-shadow-xl animate-like-pop" />
            </div>
          )}

          {/* Multi-Photo Carousel Navigation Controls */}
          {totalSlides > 1 && (
            <>
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm text-white text-[11px] font-medium font-mono-nums">
                {slide + 1} / {totalSlides}
              </div>
              {slide > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSlide((s) => Math.max(0, s - 1));
                  }}
                  aria-label="Previous slide"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              {slide < totalSlides - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSlide((s) => Math.min(totalSlides - 1, s + 1));
                  }}
                  aria-label="Next slide"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
                {mediaList.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSlide(idx);
                    }}
                    aria-label={`Go to slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === slide ? 'w-5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="mx-4 md:mx-0 p-6 md:p-8 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-blue-50/50 dark:from-[#131720] dark:via-[#11151C] dark:to-[#162033] border border-slate-200/80 dark:border-slate-800">
          <p className="font-display text-lg md:text-xl font-medium text-slate-900 dark:text-white leading-relaxed whitespace-pre-wrap">
            {renderCaption(caption)}
          </p>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex items-center justify-between px-3 md:px-0 pt-2">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleToggleLike}
            aria-label={liked ? 'Unlike post' : 'Like post'}
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-transform active:scale-90 ${
              liked
                ? 'text-rose-500'
                : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Heart className={`w-[23px] h-[23px] ${liked ? 'fill-rose-500' : 'stroke-[1.9]'}`} />
          </button>
          <button
            type="button"
            onClick={() => setCommentsOpen(true)}
            aria-label="Open comments"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
          >
            <MessageCircle className="w-[23px] h-[23px] stroke-[1.9]" />
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="Share post"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
          >
            <Send className="w-[22px] h-[22px] stroke-[1.9]" />
          </button>
        </div>
        <button
          type="button"
          onClick={handleToggleSave}
          aria-label={saved ? 'Remove from saved' : 'Save post'}
          className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors ${
            saved
              ? 'text-[#1877F2]'
              : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <Bookmark className={`w-[22px] h-[22px] ${saved ? 'fill-[#1877F2]' : 'stroke-[1.9]'}`} />
        </button>
      </div>

      {/* Counts & Caption */}
      <div className="px-4 md:px-0 space-y-1.5">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-900 dark:text-white font-mono-nums">
            {formatCount(likesCount)} {likesCount === 1 ? 'like' : 'likes'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-nums">{formatCount(viewsCount)} views</span>
          {sharesCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">{formatCount(sharesCount)} shares</span>
            </>
          )}
        </div>

        {totalSlides > 0 && caption && (
          <p className="text-sm text-slate-800 dark:text-slate-200 leading-snug break-words">
            <button
              type="button"
              onClick={() => onOpenProfile(post.authorId)}
              className="inline-flex items-center gap-1 font-semibold mr-1.5 hover:underline text-slate-900 dark:text-white"
            >
              <span>{post.authorUsername}</span>
              {post.authorIsVerified && <VerifiedBadge size="xs" />}
            </button>
            {renderCaption(caption)}
          </p>
        )}

        {commentsCount > 0 && (
          <button
            type="button"
            onClick={() => setCommentsOpen(true)}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 pt-0.5 block"
          >
            View all {formatCount(commentsCount)} {commentsCount === 1 ? 'comment' : 'comments'}
          </button>
        )}

        {/* Inline Quick Comment Input (Instagram style) */}
        <form onSubmit={handleQuickComment} className="flex items-center gap-2 pt-1">
          <input
            value={quickComment}
            onChange={(e) => setQuickComment(e.target.value)}
            placeholder="Add a comment..."
            maxLength={1000}
            className="flex-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none py-1"
          />
          {quickComment.trim() && (
            <button
              type="submit"
              disabled={quickCommentBusy}
              className="text-xs font-semibold text-[#1877F2] hover:text-[#1464D0] disabled:opacity-50"
            >
              {quickCommentBusy ? 'Posting...' : 'Post'}
            </button>
          )}
        </form>
      </div>

      {/* Comments Drawer */}
      <CommentsDrawer
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        kind="posts"
        targetId={post.id}
        targetAuthorId={post.authorId}
        onCountChange={(d) => setCommentsCount((c) => Math.max(0, c + d))}
        onOpenProfile={onOpenProfile}
      />

      {/* Share Modal */}
      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        targetType="post"
        targetId={post.id}
        previewUrl={mediaList[0]}
        caption={caption}
        authorUsername={post.authorUsername}
        onShared={() => setSharesCount((c) => c + 1)}
      />

      {/* Edit Post Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit post" maxWidthClass="max-w-md">
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Caption
            </label>
            <textarea
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              rows={4}
              maxLength={2200}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Location
            </label>
            <input
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
              maxLength={120}
              placeholder="City or venue"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0]"
            >
              Save changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Report Modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report post" maxWidthClass="max-w-md">
        <form onSubmit={handleReportSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Reason
            </label>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171B22] text-sm"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Additional details (optional)
            </label>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Help our moderation team understand the issue..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
            >
              Submit report
            </button>
          </div>
        </form>
      </Modal>
    </article>
  );
}
