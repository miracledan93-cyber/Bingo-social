import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, PlusSquare, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchActiveAds,
  fetchActiveStories,
  fetchFeedPosts,
  fetchFollowingIds,
  fetchSuggestedUsers,
  toggleFollow,
} from '../../lib/socialService';
import { parseFriendlyError } from '../../lib/firebase';
import type { AdPlacement, Post, Story, UserProfile } from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';
import { StoriesBar, type StoryGroup } from '../stories/StoriesBar';
import { StoryViewer } from '../stories/StoryViewer';
import { PostCard } from './PostCard';
import { BannerAdCard, SponsoredFeedCard } from '../ads/AdUnits';

const SEEN_STORIES_KEY = 'bingo_seen_stories_v1';

interface HomeFeedProps {
  refreshSignal: number;
  onOpenCreate: (tab?: 'post' | 'reel' | 'story') => void;
  onOpenProfile: (uid: string) => void;
  onHashtagClick: (tag: string) => void;
}

export function HomeFeed({
  refreshSignal,
  onOpenCreate,
  onOpenProfile,
  onHashtagClick,
}: HomeFeedProps) {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [posts, setPosts] = useState<Post[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [suggested, setSuggested] = useState<UserProfile[]>([]);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [ads, setAds] = useState<AdPlacement[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeStoryGroupIdx, setActiveStoryGroupIdx] = useState<number | null>(null);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(SEEN_STORIES_KEY);
      if (raw) return new Set(JSON.parse(raw));
    } catch {
      // ignore
    }
    return new Set();
  });

  const loadFeed = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [feedPosts, activeStories, users, activeAds, followingIds] = await Promise.all([
        fetchFeedPosts(40),
        fetchActiveStories(),
        fetchSuggestedUsers(profile.uid, 12),
        fetchActiveAds(),
        fetchFollowingIds(profile.uid),
      ]);
      setPosts(feedPosts);
      setStories(activeStories);
      setSuggested(users.slice(0, 6));
      setAds(activeAds);

      const nextMap: Record<string, boolean> = {};
      followingIds.forEach((id) => {
        nextMap[id] = true;
      });
      setFollowingMap(nextMap);
    } catch {
      showToast('Could not load feed right now', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile?.uid]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed, refreshSignal]);

  const storyGroups: StoryGroup[] = useMemo(() => {
    const map = new Map<string, StoryGroup>();
    stories.forEach((s) => {
      const existing = map.get(s.authorId);
      const isSeen = seenIds.has(s.id);
      if (existing) {
        existing.stories.push(s);
        if (!isSeen) existing.hasUnseen = true;
      } else {
        map.set(s.authorId, {
          authorId: s.authorId,
          authorUsername: s.authorUsername,
          authorName: s.authorName,
          authorPhotoURL: s.authorPhotoURL,
          authorIsVerified: s.authorIsVerified,
          stories: [s],
          hasUnseen: !isSeen,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.authorId === profile?.uid) return -1;
      if (b.authorId === profile?.uid) return 1;
      return Number(b.hasUnseen) - Number(a.hasUnseen);
    });
  }, [stories, seenIds, profile?.uid]);

  const markStorySeen = (storyId: string) => {
    setSeenIds((prev) => {
      if (prev.has(storyId)) return prev;
      const next = new Set(prev);
      next.add(storyId);
      try {
        localStorage.setItem(SEEN_STORIES_KEY, JSON.stringify(Array.from(next).slice(-200)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleFollowChange = (targetUid: string, nextFollowing: boolean) => {
    setFollowingMap((m) => ({ ...m, [targetUid]: nextFollowing }));
  };

  const handleToggleFollow = async (target: UserProfile) => {
    if (!profile) return;
    const prev = Boolean(followingMap[target.uid]);
    setFollowingMap((m) => ({ ...m, [target.uid]: !prev }));
    try {
      const actual = await toggleFollow(profile, target.uid, prev);
      setFollowingMap((m) => ({ ...m, [target.uid]: actual }));
      showToast(actual ? `Following @${target.username}` : `Unfollowed @${target.username}`, 'info');
    } catch (err) {
      setFollowingMap((m) => ({ ...m, [target.uid]: prev }));
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const sponsoredFeedAds = ads.filter((a) => a.placement === 'feed_sponsored');
  const bannerAd = ads.find((a) => a.placement === 'banner');

  if (!profile) return null;

  return (
    <div className="max-w-[970px] mx-auto px-0 md:px-6 lg:px-8 md:pt-7 flex justify-center gap-12 lg:gap-16">
      {/* Main Feed Column */}
      <section className="min-w-0 max-w-[490px] w-full">
        <StoriesBar
          currentUser={profile}
          groups={storyGroups}
          onOpenGroup={(idx) => setActiveStoryGroupIdx(idx)}
          onAddStory={() => onOpenCreate('story')}
        />

        {loading ? (
          <div className="py-20 flex flex-col items-center gap-3 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#1877F2]" />
            <span className="text-sm">Loading your feed...</span>
          </div>
        ) : posts.length === 0 ? (
          <div className="mx-4 md:mx-0 my-8 p-10 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-[#1877F2] flex items-center justify-center mx-auto">
              <PlusSquare className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Share the first moment on BINGO
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Publish a photo carousel, video, or text update to start building your community feed.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenCreate('post')}
                className="px-5 py-2.5 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] transition-colors"
              >
                Create a post
              </button>
              <button
                type="button"
                onClick={loadFeed}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh
              </button>
            </div>
          </div>
        ) : (
          <div>
            {posts.map((post, idx) => (
              <Fragment key={post.id}>
                <PostCard
                  post={post}
                  isFollowingAuthor={Boolean(followingMap[post.authorId])}
                  onFollowChange={handleFollowChange}
                  onOpenProfile={onOpenProfile}
                  onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                  onHashtagClick={onHashtagClick}
                />
                {sponsoredFeedAds.length > 0 && (idx + 1) % 4 === 0 && (
                  <SponsoredFeedCard ad={sponsoredFeedAds[Math.floor(idx / 4) % sponsoredFeedAds.length]} />
                )}
              </Fragment>
            ))}
          </div>
        )}
      </section>

      {/* Desktop Right Rail (Instagram style) */}
      <aside className="hidden lg:block w-[319px] shrink-0 space-y-6 pt-2">
        {/* Current user quick card */}
        <button
          type="button"
          onClick={() => onOpenProfile(profile.uid)}
          className="w-full flex items-center justify-between gap-3 text-left group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={profile.photoURL} name={profile.displayName} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
                <span className="truncate group-hover:underline">{profile.username}</span>
                {profile.isVerified && <VerifiedBadge size="xs" />}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{profile.displayName}</p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#1877F2]">View</span>
        </button>

        {/* Suggested Creators */}
        {suggested.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Suggested for you
              </h3>
            </div>
            <div className="space-y-3">
              {suggested.map((u) => {
                const isF = Boolean(followingMap[u.uid]);
                return (
                  <div key={u.uid} className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(u.uid)}
                      className="flex items-center gap-2.5 min-w-0 text-left group"
                    >
                      <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-white">
                          <span className="truncate group-hover:underline">{u.username}</span>
                          {u.isVerified && <VerifiedBadge size="xs" />}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{u.displayName}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFollow(u)}
                      className={`text-xs font-semibold transition-colors shrink-0 ${
                        isF
                          ? 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                          : 'text-[#1877F2] hover:text-[#1464D0]'
                      }`}
                    >
                      {isF ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Banner ad (ONLY shown when admin activates one) */}
        {bannerAd && <BannerAdCard ad={bannerAd} />}

        <div className="pt-2 text-[11px] text-slate-400 dark:text-slate-500 space-y-1">
          <p>About · Help · Terms · Privacy · Verification</p>
          <p>© {new Date().getFullYear()} BINGO by BETA</p>
        </div>
      </aside>

      {/* Full-Screen Story Viewer */}
      {activeStoryGroupIdx !== null && storyGroups[activeStoryGroupIdx] && (
        <StoryViewer
          groups={storyGroups}
          initialGroupIndex={activeStoryGroupIdx}
          onClose={() => setActiveStoryGroupIdx(null)}
          onStorySeen={markStorySeen}
          onDeleted={loadFeed}
          onOpenProfile={onOpenProfile}
        />
      )}
    </div>
  );
}
