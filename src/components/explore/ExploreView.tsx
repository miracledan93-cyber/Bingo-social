import { useEffect, useMemo, useState } from 'react';
import { Clapperboard, Loader2, Search, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchFeedPosts,
  fetchFollowingIds,
  fetchReels,
  fetchSuggestedUsers,
  toggleFollow,
} from '../../lib/socialService';
import { parseFriendlyError } from '../../lib/firebase';
import { formatCount } from '../../lib/format';
import type { Post, Reel, UserProfile } from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';
import { MediaImage } from '../ui/MediaImage';
import { Modal } from '../ui/Modal';
import { PostCard } from '../feed/PostCard';

interface ExploreViewProps {
  initialQuery?: string;
  onOpenProfile: (uid: string) => void;
  onOpenReels: () => void;
}

type ExploreFilter = 'all' | 'people' | 'posts' | 'reels' | 'hashtags';

export function ExploreView({ initialQuery = '', onOpenProfile, onOpenReels }: ExploreViewProps) {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [queryText, setQueryText] = useState(initialQuery);
  const [filter, setFilter] = useState<ExploreFilter>('all');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [posts, setPosts] = useState<Post[]>([]);
  const [reels, setReels] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);

  useEffect(() => {
    setQueryText(initialQuery);
    if (initialQuery.startsWith('#')) setFilter('hashtags');
  }, [initialQuery]);

  useEffect(() => {
    if (!profile) return;
    setLoading(true);
    Promise.all([
      fetchSuggestedUsers(profile.uid, 50),
      fetchFeedPosts(60),
      fetchReels(30),
      fetchFollowingIds(profile.uid),
    ])
      .then(([u, p, r, fIds]) => {
        setUsers(u);
        setPosts(p);
        setReels(r);
        const map: Record<string, boolean> = {};
        fIds.forEach((id) => {
          map[id] = true;
        });
        setFollowingMap(map);
      })
      .finally(() => setLoading(false));
  }, [profile?.uid]);

  const handleToggleFollow = async (target: UserProfile) => {
    if (!profile) return;
    const prev = Boolean(followingMap[target.uid]);
    setFollowingMap((m) => ({ ...m, [target.uid]: !prev }));
    try {
      const actual = await toggleFollow(profile, target.uid, prev);
      setFollowingMap((m) => ({ ...m, [target.uid]: actual }));
      setUsers((list) =>
        list.map((item) =>
          item.uid === target.uid
            ? { ...item, followersCount: Math.max(0, item.followersCount + (actual ? 1 : -1)) }
            : item
        )
      );
      showToast(actual ? `Following @${target.username}` : `Unfollowed @${target.username}`, 'info');
    } catch (err) {
      setFollowingMap((m) => ({ ...m, [target.uid]: prev }));
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const term = queryText.trim().toLowerCase().replace(/^#/, '');

  const topHashtags = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => (p.hashtags || []).forEach((h) => counts.set(h, (counts.get(h) || 0) + 1)));
    reels.forEach((r) => (r.hashtags || []).forEach((h) => counts.set(h, (counts.get(h) || 0) + 1)));
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [posts, reels]);

  const filteredUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          !term ||
          u.username.toLowerCase().includes(term) ||
          u.displayName.toLowerCase().includes(term) ||
          (u.bio || '').toLowerCase().includes(term)
      ),
    [users, term]
  );

  const filteredPosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          !term ||
          p.caption.toLowerCase().includes(term) ||
          p.authorUsername.toLowerCase().includes(term) ||
          (p.hashtags || []).some((h) => h.toLowerCase().includes(term)) ||
          (p.location || '').toLowerCase().includes(term)
      ),
    [posts, term]
  );

  const filteredReels = useMemo(
    () =>
      reels.filter(
        (r) =>
          !term ||
          r.caption.toLowerCase().includes(term) ||
          r.authorUsername.toLowerCase().includes(term) ||
          (r.hashtags || []).some((h) => h.toLowerCase().includes(term))
      ),
    [reels, term]
  );

  return (
    <div className="max-w-[960px] mx-auto px-4 md:px-6 py-5 md:py-8 space-y-6">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search people, posts, reels, or #hashtags..."
          className="w-full pl-12 pr-10 py-3 rounded-2xl bg-slate-100 dark:bg-[#161A22] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
        />
        {queryText && (
          <button
            type="button"
            onClick={() => setQueryText('')}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Interactive Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#161A22] overflow-x-auto no-scrollbar">
        {(['all', 'people', 'posts', 'reels', 'hashtags'] as ExploreFilter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold capitalize whitespace-nowrap shrink-0 transition-colors ${
              filter === f
                ? 'bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#1877F2]" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* Hashtags */}
          {(filter === 'all' || filter === 'hashtags') && topHashtags.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                Trending hashtags
              </h2>
              <div className="flex flex-wrap gap-2">
                {topHashtags.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setQueryText(`#${tag}`);
                      setFilter('posts');
                    }}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#1877F2] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    <span className="font-semibold text-[#1877F2]">#{tag}</span>
                    <span className="text-slate-400 ml-1.5 font-mono-nums">{count}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* People */}
          {(filter === 'all' || filter === 'people') && filteredUsers.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                People
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredUsers.slice(0, filter === 'all' ? 6 : 30).map((u) => {
                  const isF = Boolean(followingMap[u.uid]);
                  return (
                    <div
                      key={u.uid}
                      className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 flex items-center justify-between gap-3 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(u.uid)}
                        className="flex items-center gap-3 min-w-0 text-left flex-1"
                      >
                        <Avatar src={u.photoURL} name={u.displayName} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="truncate">{u.username}</span>
                            {u.isVerified && <VerifiedBadge size="xs" />}
                          </div>
                          <p className="text-xs text-slate-500 truncate">{u.displayName}</p>
                          <p className="text-[11px] text-slate-400 font-mono-nums mt-0.5">
                            {formatCount(u.followersCount)} followers
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFollow(u)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                          isF
                            ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                            : 'bg-[#1877F2] hover:bg-[#1464D0] text-white'
                        }`}
                      >
                        {isF ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Reels */}
          {(filter === 'all' || filter === 'reels') && filteredReels.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                  Reels
                </h2>
                <button
                  type="button"
                  onClick={onOpenReels}
                  className="text-xs font-semibold text-[#1877F2] hover:underline"
                >
                  Open Reels
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {filteredReels.slice(0, 8).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={onOpenReels}
                    className="aspect-[9/14] relative rounded-xl overflow-hidden bg-black group text-left"
                  >
                    <video src={r.videoUrl} poster={r.coverUrl} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <Clapperboard className="w-4 h-4 text-white absolute top-2 right-2 drop-shadow" />
                    <span className="absolute bottom-2 left-2 text-[11px] font-semibold text-white font-mono-nums">
                      {formatCount(r.viewsCount)} views
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Posts Grid */}
          {(filter === 'all' || filter === 'posts') && (
            <section className="space-y-3">
              <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                {term ? `Posts matching "${term}"` : 'Explore posts'}
              </h2>
              {filteredPosts.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">No matching posts found.</p>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {filteredPosts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPost(p)}
                      className="aspect-square relative overflow-hidden bg-slate-100 dark:bg-slate-900 group text-left"
                    >
                      {p.mediaUrls?.[0] ? (
                        <MediaImage src={p.mediaUrls[0]} alt={p.caption} />
                      ) : (
                        <div className="w-full h-full p-3 flex items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 dark:from-[#161A23] dark:to-[#182235]">
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-200 line-clamp-4 text-center">
                            {p.caption}
                          </p>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100 text-white text-xs font-semibold gap-4 font-mono-nums">
                        <span>{formatCount(p.likesCount)} likes</span>
                        <span>{formatCount(p.commentsCount)}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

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
            isFollowingAuthor={Boolean(followingMap[selectedPost.authorId])}
            onFollowChange={(uid, next) => setFollowingMap((m) => ({ ...m, [uid]: next }))}
            onOpenProfile={(uid) => {
              setSelectedPost(null);
              onOpenProfile(uid);
            }}
            onDeleted={(id) => {
              setPosts((prev) => prev.filter((p) => p.id !== id));
              setSelectedPost(null);
            }}
            onHashtagClick={(t) => {
              setSelectedPost(null);
              setQueryText(`#${t}`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
