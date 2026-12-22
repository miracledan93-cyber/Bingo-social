import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Music2,
  Send,
  Trash2,
  X,
  BookmarkPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  createHighlight,
  deleteStory,
  ensureConversationAndSendMessage,
  fetchStoryViewers,
  reactToStory,
  recordUniqueStoryView,
} from '../../lib/socialService';
import { QUICK_REACTIONS } from '../../lib/constants';
import { formatTimeAgo } from '../../lib/format';
import type { Story, StoryViewer } from '../../types';
import type { StoryGroup } from './StoriesBar';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';
import { MediaImage } from '../ui/MediaImage';

interface StoryViewerProps {
  groups: StoryGroup[];
  initialGroupIndex: number;
  onClose: () => void;
  onStorySeen: (storyId: string) => void;
  onDeleted: () => void;
  onOpenProfile: (uid: string) => void;
}

export function StoryViewer({
  groups,
  initialGroupIndex,
  onClose,
  onStorySeen,
  onDeleted,
  onOpenProfile,
}: StoryViewerProps) {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [viewers, setViewers] = useState<StoryViewer[] | null>(null);
  const [showHighlightInput, setShowHighlightInput] = useState(false);
  const [highlightTitle, setHighlightTitle] = useState('');

  const group = groups[groupIdx];
  const story: Story | undefined = group?.stories[storyIdx];
  const isOwner = Boolean(profile && story && story.authorId === profile.uid);

  // Record unique view once per story
  useEffect(() => {
    if (!story || !profile) return;
    onStorySeen(story.id);
    if (story.authorId !== profile.uid) {
      recordUniqueStoryView(story.id, profile);
    }
    setViewers(null);
    setShowHighlightInput(false);
  }, [story?.id, profile?.uid]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!group || !story) return null;

  const goNext = () => {
    if (storyIdx < group.stories.length - 1) {
      setStoryIdx((i) => i + 1);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
    } else if (groupIdx > 0) {
      const prevIdx = groupIdx - 1;
      setGroupIdx(prevIdx);
      setStoryIdx(Math.max(0, groups[prevIdx].stories.length - 1));
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !replyText.trim() || story.authorId === profile.uid) return;
    setSending(true);
    try {
      await ensureConversationAndSendMessage({
        sender: profile,
        recipientUid: story.authorId,
        type: 'story_reply',
        text: replyText.trim(),
        sharedTargetId: story.id,
        sharedPreviewUrl: story.mediaUrl || '',
        sharedCaption: story.overlayText || story.caption || 'Story',
        sharedAuthorUsername: story.authorUsername,
      });
      setReplyText('');
      showToast('Reply sent via Messages', 'success');
    } catch {
      showToast('Could not send reply', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (emoji: string) => {
    if (!profile || story.authorId === profile.uid) return;
    try {
      await reactToStory(story, profile, emoji);
      showToast(`Reacted ${emoji}`, 'success');
    } catch {
      showToast('Could not react', 'error');
    }
  };

  const handleDelete = async () => {
    if (!isOwner) return;
    try {
      await deleteStory(story.id);
      showToast('Story deleted', 'success');
      onDeleted();
      onClose();
    } catch {
      showToast('Could not delete story', 'error');
    }
  };

  const handleLoadViewers = async () => {
    if (viewers !== null) {
      setViewers(null);
      return;
    }
    const list = await fetchStoryViewers(story.id);
    setViewers(list);
  };

  const handleSaveHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !highlightTitle.trim()) return;
    try {
      await createHighlight({
        ownerId: profile.uid,
        title: highlightTitle.trim(),
        coverUrl: story.mediaUrl || profile.photoURL || '',
        storyIds: [story.id],
      });
      setShowHighlightInput(false);
      setHighlightTitle('');
      showToast('Saved to profile highlights', 'success');
    } catch {
      showToast('Could not create highlight', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/95 flex items-center justify-center p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${group.authorUsername}'s story`}
    >
      {/* Desktop Prev Button */}
      {(groupIdx > 0 || storyIdx > 0) && (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous story"
          className="hidden md:flex absolute left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {/* Story Frame */}
      <div className="relative w-full h-full md:w-[420px] md:h-[min(86vh,760px)] md:rounded-2xl overflow-hidden bg-slate-950 flex flex-col">
        {/* Background Media */}
        <div
          className="absolute inset-0"
          style={
            story.mediaType === 'text'
              ? { background: story.bgGradient || 'linear-gradient(135deg,#0F172A,#1877F2)' }
              : undefined
          }
        >
          {story.mediaType === 'video' && story.mediaUrl ? (
            <video
              src={story.mediaUrl}
              autoPlay
              playsInline
              controls={false}
              loop
              className="w-full h-full object-cover"
            />
          ) : story.mediaType === 'image' && story.mediaUrl ? (
            <MediaImage src={story.mediaUrl} alt={story.caption || 'Story'} className="w-full h-full object-cover" />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/75 pointer-events-none" />
        </div>

        {/* Left/Right Tap Areas for Mobile */}
        <div className="absolute inset-y-20 left-0 w-1/3 z-10" onClick={goPrev} />
        <div className="absolute inset-y-20 right-0 w-1/3 z-10" onClick={goNext} />

        {/* Top Progress Bars + Author Header */}
        <div className="relative z-20 p-3.5 pt-safe space-y-3">
          <div className="flex gap-1">
            {group.stories.map((s, idx) => (
              <div key={s.id} className="h-0.5 flex-1 rounded-full bg-white/30 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-300"
                  style={{ width: idx <= storyIdx ? '100%' : '0%' }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(group.authorId);
              }}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <Avatar src={group.authorPhotoURL} name={group.authorName} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-white text-sm font-semibold">
                  <span className="truncate">{group.authorUsername}</span>
                  {group.authorIsVerified && <VerifiedBadge size="xs" />}
                </div>
                <p className="text-[11px] text-white/75">{formatTimeAgo(story.createdAt)}</p>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {isOwner && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowHighlightInput((v) => !v)}
                    aria-label="Save to highlights"
                    className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-white/90 hover:bg-white/15"
                  >
                    <BookmarkPlus className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    aria-label="Delete story"
                    className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-white/90 hover:bg-white/15"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-white hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {story.musicLabel && (
            <div className="inline-flex items-center gap-1.5 text-[11px] text-white/90 bg-black/35 backdrop-blur-sm px-2.5 py-1 rounded-full">
              <Music2 className="w-3 h-3" />
              <span>{story.musicLabel}</span>
            </div>
          )}
        </div>

        {/* Center Overlay Text / Sticker */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center pointer-events-none gap-3">
          {story.stickerText && (
            <span className="px-3.5 py-1.5 rounded-xl bg-white text-slate-900 font-display font-bold text-xs tracking-wide shadow-lg">
              {story.stickerText}
            </span>
          )}
          {story.overlayText && (
            <p className="font-display font-bold text-2xl md:text-3xl text-white drop-shadow-md leading-snug max-w-xs">
              {story.overlayText}
            </p>
          )}
        </div>

        {/* Save Highlight Popover */}
        {showHighlightInput && isOwner && (
          <form
            onSubmit={handleSaveHighlight}
            className="relative z-30 mx-4 mb-2 p-3 rounded-xl bg-black/80 backdrop-blur-md flex items-center gap-2"
          >
            <input
              value={highlightTitle}
              onChange={(e) => setHighlightTitle(e.target.value)}
              placeholder="Highlight name (e.g. Travel)"
              maxLength={40}
              className="flex-1 px-3 py-2 rounded-lg bg-white/15 text-white text-xs placeholder:text-white/60 focus:outline-none"
              required
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-[#1877F2] text-white text-xs font-semibold"
            >
              Save
            </button>
          </form>
        )}

        {/* Viewers List Sheet (Owner only) */}
        {viewers !== null && isOwner && (
          <div className="relative z-30 mx-3 mb-2 max-h-48 overflow-y-auto rounded-xl bg-black/85 backdrop-blur-md p-3 space-y-2.5 text-white">
            <div className="flex items-center justify-between text-xs font-semibold border-b border-white/15 pb-1.5">
              <span>Viewers ({viewers.length})</span>
              <button type="button" onClick={() => setViewers(null)} className="text-white/70">
                Close
              </button>
            </div>
            {viewers.length === 0 ? (
              <p className="text-xs text-white/60">No viewers yet.</p>
            ) : (
              viewers.map((v) => (
                <div key={v.uid} className="flex items-center gap-2.5 text-xs">
                  <Avatar src={v.photoURL} name={v.displayName} size="xs" />
                  <span className="font-medium">{v.username}</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Footer Caption & Controls */}
        <div className="relative z-20 p-4 pb-safe space-y-3">
          {story.caption && (
            <p className="text-sm text-white/95 drop-shadow leading-snug">{story.caption}</p>
          )}

          {isOwner ? (
            <button
              type="button"
              onClick={handleLoadViewers}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-medium"
            >
              <Eye className="w-4 h-4" />
              <span className="font-mono-nums">{story.viewsCount}</span>
              <span>{story.viewsCount === 1 ? 'view' : 'views'}</span>
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 justify-center">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleReact(emoji)}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center text-base transition-transform hover:scale-110"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <form onSubmit={handleReply} className="flex items-center gap-2">
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${group.authorUsername}...`}
                  className="flex-1 px-4 py-2.5 rounded-full bg-white/15 border border-white/25 text-sm text-white placeholder:text-white/65 focus:outline-none focus:border-white"
                />
                <button
                  type="button"
                  onClick={() => handleReact('❤️')}
                  aria-label="Send heart reaction"
                  className="min-w-[42px] min-h-[42px] rounded-full flex items-center justify-center text-white hover:bg-white/15"
                >
                  <Heart className="w-5 h-5" />
                </button>
                <button
                  type="submit"
                  disabled={!replyText.trim() || sending}
                  aria-label="Send reply"
                  className="min-w-[42px] min-h-[42px] rounded-full bg-[#1877F2] text-white flex items-center justify-center disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Desktop Next Button */}
      <button
        type="button"
        onClick={goNext}
        aria-label="Next story"
        className="hidden md:flex absolute right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center"
      >
        <ChevronRight className="w-6 h-6" />
      </button>
    </div>
  );
}
