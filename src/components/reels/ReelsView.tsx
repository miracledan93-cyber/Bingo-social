import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Clapperboard,
  Heart,
  Loader2,
  MessageCircle,
  Music2,
  Pause,
  Play,
  PlusSquare,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  checkLiked,
  deleteReel,
  fetchReels,
  isFollowingUser,
  isItemSaved,
  recordUniqueView,
  toggleFollow,
  toggleLike,
  toggleSaveItem,
} from '../../lib/socialService';
import { formatCount } from '../../lib/format';
import type { Reel } from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';
import { CommentsDrawer } from '../feed/CommentsDrawer';
import { ShareModal } from '../feed/ShareModal';

interface ReelsViewProps {
  refreshSignal: number;
  onOpenCreate: () => void;
  onOpenProfile: (uid: string) => void;
}

function ReelSlideItem({
  reel,
  isActive,
  muted,
  onToggleMute,
  onOpenProfile,
  onDeleted,
}: {
  reel: Reel;
  isActive: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenProfile: (uid: string) => void;
  onDeleted: (id: string) => void;
}) {
  const { profile, isAdmin } = useAuth();
  const { showToast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewed = useRef(false);

  const [playing, setPlaying] = useState(true);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [following, setFollowing] = useState(false);
  const [likesCount, setLikesCount] = useState(reel.likesCount || 0);
  const [commentsCount, setCommentsCount] = useState(reel.commentsCount || 0);
  const [viewsCount, setViewsCount] = useState(reel.viewsCount || 0);
  const [showPop, setShowPop] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const isOwner = Boolean(profile && profile.uid === reel.authorId);

  useEffect(() => {
    if (!profile) return;
    Promise.all([
      checkLiked('reels', reel.id, profile.uid),
      isItemSaved(profile.uid, 'reel', reel.id),
      isOwner ? Promise.resolve(false) : isFollowingUser(profile.uid, reel.authorId),
    ]).then(([l, s, f]) => {
      setLiked(l);
      setSaved(s);
      setFollowing(f);
    });
  }, [reel.id, profile?.uid, isOwner]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (isActive) {
      v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      if (profile && !viewed.current) {
        viewed.current = true;
        recordUniqueView('reels', reel.id, profile.uid).then((inc) => {
          if (inc) setViewsCount((c) => c + 1);
        });
      }
    } else {
      v.pause();
      setPlaying(false);
    }
  }, [isActive, profile?.uid, reel.id]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const handleLike = async () => {
    if (!profile) return;
    const prev = liked;
    setLiked(!prev);
    setLikesCount((c) => Math.max(0, c + (!prev ? 1 : -1)));
    try {
      await toggleLike('reels', reel.id, reel.authorId, profile, prev);
    } catch {
      setLiked(prev);
      setLikesCount((c) => Math.max(0, c + (prev ? 1 : -1)));
    }
  };

  const handleDoubleTap = () => {
    setShowPop(true);
    window.setTimeout(() => setShowPop(false), 700);
    if (!liked) handleLike();
  };

  const handleSave = async () => {
    if (!profile) return;
    const prev = saved;
    setSaved(!prev);
    try {
      await toggleSaveItem({
        uid: profile.uid,
        targetId: reel.id,
        targetType: 'reel',
        previewUrl: reel.coverUrl || '',
        caption: reel.caption.slice(0, 180),
        authorUsername: reel.authorUsername,
        currentlySaved: prev,
      });
      showToast(!prev ? 'Reel saved' : 'Removed from saved', 'info');
    } catch {
      setSaved(prev);
    }
  };

  const handleFollow = async () => {
    if (!profile || isOwner) return;
    const prev = following;
    setFollowing(!prev);
    try {
      await toggleFollow(profile, reel.authorId, prev);
    } catch {
      setFollowing(prev);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteReel(reel.id);
      onDeleted(reel.id);
      showToast('Reel deleted', 'success');
    } catch {
      showToast('Could not delete reel', 'error');
    }
  };

  return (
    <div className="reel-slide relative w-full h-[calc(100vh-56px)] md:h-screen flex items-center justify-center bg-black md:py-4">
      <div
        className="relative w-full h-full md:w-[min(440px,calc((100vh-32px)*9/16))] md:rounded-2xl overflow-hidden bg-slate-950 select-none"
        onClick={togglePlay}
        onDoubleClick={handleDoubleTap}
      >
        <video
          ref={videoRef}
          src={reel.videoUrl}
          poster={reel.coverUrl || undefined}
          loop
          playsInline
          muted={muted}
          preload="metadata"
          className="w-full h-full object-cover"
        />

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

        {!playing && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white">
              <Play className="w-7 h-7 fill-white ml-1" />
            </div>
          </div>
        )}

        {showPop && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Heart className="w-24 h-24 text-white fill-white drop-shadow-xl animate-like-pop" />
          </div>
        )}

        {/* Top Mute & Play Controls */}
        <div
          className="absolute top-4 right-4 z-10 flex items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause reel' : 'Play reel'}
            className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-sm text-white flex items-center justify-center"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute reel' : 'Mute reel'}
            className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-sm text-white flex items-center justify-center"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Right Side Engagement Rail */}
        <div
          className="absolute right-3 bottom-20 z-10 flex flex-col items-center gap-4 text-white"
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" onClick={handleLike} className="flex flex-col items-center gap-1">
            <Heart className={`w-7 h-7 drop-shadow ${liked ? 'text-rose-500 fill-rose-500' : 'text-white'}`} />
            <span className="text-[11px] font-semibold font-mono-nums">{formatCount(likesCount)}</span>
          </button>
          <button
            type="button"
            onClick={() => setCommentsOpen(true)}
            className="flex flex-col items-center gap-1"
          >
            <MessageCircle className="w-7 h-7 drop-shadow" />
            <span className="text-[11px] font-semibold font-mono-nums">{formatCount(commentsCount)}</span>
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="flex flex-col items-center gap-1"
          >
            <Send className="w-6 h-6 drop-shadow" />
            <span className="text-[11px] font-semibold">Share</span>
          </button>
          <button type="button" onClick={handleSave} className="flex flex-col items-center gap-1">
            <Bookmark className={`w-6 h-6 drop-shadow ${saved ? 'text-[#1877F2] fill-[#1877F2]' : 'text-white'}`} />
            <span className="text-[11px] font-semibold">{saved ? 'Saved' : 'Save'}</span>
          </button>
          {(isOwner || isAdmin) && (
            <button type="button" onClick={handleDelete} aria-label="Delete reel" className="p-2 text-white/80 hover:text-rose-400">
              <Trash2 className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Bottom Creator Info & Caption */}
        <div
          className="absolute bottom-5 left-4 right-16 z-10 text-white space-y-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenProfile(reel.authorId)}
              className="flex items-center gap-2 min-w-0"
            >
              <Avatar src={reel.authorPhotoURL} name={reel.authorName} size="sm" />
              <span className="text-sm font-semibold truncate">{reel.authorUsername}</span>
              {reel.authorIsVerified && <VerifiedBadge size="xs" />}
            </button>
            {!isOwner && (
              <button
                type="button"
                onClick={handleFollow}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  following
                    ? 'border-white/40 bg-white/15 text-white'
                    : 'border-white bg-white text-slate-900'
                }`}
              >
                {following ? 'Following' : 'Follow'}
              </button>
            )}
          </div>

          <p className="text-sm leading-snug line-clamp-2 drop-shadow">{reel.caption}</p>

          <div className="flex items-center gap-3 text-[11px] text-white/80">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Music2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{reel.audioName || `Original audio · ${reel.authorUsername}`}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums shrink-0">{formatCount(viewsCount)} views</span>
          </div>
        </div>
      </div>

      <CommentsDrawer
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        kind="reels"
        targetId={reel.id}
        targetAuthorId={reel.authorId}
        onCountChange={(d) => setCommentsCount((c) => Math.max(0, c + d))}
        onOpenProfile={onOpenProfile}
      />

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        targetType="reel"
        targetId={reel.id}
        previewUrl={reel.coverUrl}
        caption={reel.caption}
        authorUsername={reel.authorUsername}
      />
    </div>
  );
}

export function ReelsView({ refreshSignal, onOpenCreate, onOpenProfile }: ReelsViewProps) {
  const [reels, setReels] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [muted, setMuted] = useState(true);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchReels(30)
      .then(setReels)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [refreshSignal]);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIdx) setActiveIdx(idx);
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-56px)] md:h-screen bg-black flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-white" />
      </div>
    );
  }

  if (reels.length === 0) {
    return (
      <div className="h-[calc(100vh-56px)] md:h-screen bg-black flex items-center justify-center p-6 text-white text-center">
        <div className="max-w-sm space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto">
            <Clapperboard className="w-7 h-7" />
          </div>
          <h2 className="font-display text-xl font-bold">No Reels published yet</h2>
          <p className="text-sm text-white/70">
            Upload your first vertical video reel directly to BINGO with captions, hashtags, and audio labels.
          </p>
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0]"
          >
            <PlusSquare className="w-4 h-4" />
            Upload a Reel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollerRef}
      onScroll={handleScroll}
      className="reels-snap h-[calc(100vh-56px)] md:h-screen overflow-y-scroll bg-black no-scrollbar"
    >
      {reels.map((reel, idx) => (
        <ReelSlideItem
          key={reel.id}
          reel={reel}
          isActive={idx === activeIdx}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onOpenProfile={onOpenProfile}
          onDeleted={(id) => setReels((prev) => prev.filter((r) => r.id !== id))}
        />
      ))}
    </div>
  );
}
