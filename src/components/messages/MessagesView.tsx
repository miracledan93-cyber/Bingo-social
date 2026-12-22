import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  Image as ImageIcon,
  Loader2,
  Mic,
  Reply,
  Search,
  Send,
  ShieldBan,
  SmilePlus,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db, parseFriendlyError, uploadMediaFile } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  deleteMessage,
  ensureConversationAndSendMessage,
  fetchSuggestedUsers,
  fetchUserProfile,
  isFollowingUser,
  markMessagesRead,
  reactToMessage,
  toggleFollow,
} from '../../lib/socialService';
import { formatTimeAgo, getConversationId } from '../../lib/format';
import { QUICK_REACTIONS } from '../../lib/constants';
import type { Conversation, DirectMessage, UserProfile } from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';
import { MediaImage } from '../ui/MediaImage';

interface MessagesViewProps {
  initialPeerUid?: string | null;
  onOpenProfile: (uid: string) => void;
}

export function MessagesView({ initialPeerUid, onOpenProfile }: MessagesViewProps) {
  const { profile, privateData } = useAuth();
  const { showToast } = useToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [usersCache, setUsersCache] = useState<Record<string, UserProfile>>({});
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [activePeerUid, setActivePeerUid] = useState<string | null>(initialPeerUid || null);
  const [isFollowingPeer, setIsFollowingPeer] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<DirectMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reactMsgId, setReactMsgId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const blockedUids = privateData?.blockedUids || [];

  useEffect(() => {
    if (initialPeerUid) setActivePeerUid(initialPeerUid);
  }, [initialPeerUid]);

  // Real-time conversations listener
  useEffect(() => {
    if (!profile) return;
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', profile.uid),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Conversation)
          .sort((a, b) => (b.lastMessageAt?.toMillis?.() || 0) - (a.lastMessageAt?.toMillis?.() || 0));
        setConversations(list);
      },
      (err) => {
        showToast(parseFriendlyError(err), 'error');
      }
    );
    return unsub;
  }, [profile?.uid]);

  // Load directory users for starting new conversations
  useEffect(() => {
    if (!profile) return;
    fetchSuggestedUsers(profile.uid, 50)
      .then((list) => {
        setAllUsers(list);
        setUsersCache((prev) => {
          const next = { ...prev };
          list.forEach((u) => {
            next[u.uid] = u;
          });
          return next;
        });
      })
      .catch(() => {});
  }, [profile?.uid]);

  // Ensure peer profiles exist in cache
  useEffect(() => {
    if (!profile) return;
    const needed = new Set<string>();
    conversations.forEach((c) => {
      c.participantIds.forEach((id) => {
        if (id !== profile.uid && !usersCache[id]) needed.add(id);
      });
    });
    if (activePeerUid && !usersCache[activePeerUid]) needed.add(activePeerUid);
    needed.forEach((uid) => {
      fetchUserProfile(uid)
        .then((u) => {
          if (u) setUsersCache((prev) => ({ ...prev, [uid]: u }));
        })
        .catch(() => {});
    });
  }, [conversations, activePeerUid, profile?.uid]);

  // Check follow status with active peer
  useEffect(() => {
    if (!profile || !activePeerUid || activePeerUid === profile.uid) {
      setIsFollowingPeer(false);
      return;
    }
    let cancelled = false;
    isFollowingUser(profile.uid, activePeerUid).then((val) => {
      if (!cancelled) setIsFollowingPeer(val);
    });
    return () => {
      cancelled = true;
    };
  }, [profile?.uid, activePeerUid]);

  // Real-time messages listener for active conversation
  useEffect(() => {
    if (!profile || !activePeerUid) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }
    setLoadingMessages(true);
    setReactMsgId(null);
    setReplyTo(null);
    const convId = getConversationId(profile.uid, activePeerUid);
    const q = query(collection(db, 'conversations', convId, 'messages'), limit(150));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as DirectMessage)
          .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
        setMessages(list);
        setLoadingMessages(false);
        markMessagesRead(convId, list, profile.uid);
      },
      () => {
        setMessages([]);
        setLoadingMessages(false);
      }
    );
    return unsub;
  }, [profile?.uid, activePeerUid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activePeerUid]);

  const handleToggleFollowPeer = async () => {
    if (!profile || !activePeerUid || followBusy) return;
    setFollowBusy(true);
    const prev = isFollowingPeer;
    setIsFollowingPeer(!prev);
    try {
      const next = await toggleFollow(profile, activePeerUid, prev);
      setIsFollowingPeer(next);
      showToast(
        next ? `Following @${activePeer?.username || 'user'}` : `Unfollowed @${activePeer?.username || 'user'}`,
        'info'
      );
    } catch (err) {
      setIsFollowingPeer(prev);
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !activePeerUid || !draft.trim() || sending) return;
    if (blockedUids.includes(activePeerUid)) {
      showToast('Unblock this account in Settings to send messages.', 'error');
      return;
    }
    const textToSend = draft.trim();
    const replySnapshot = replyTo;
    setSending(true);
    try {
      await ensureConversationAndSendMessage({
        sender: profile,
        recipientUid: activePeerUid,
        type: 'text',
        text: textToSend,
        replyToMessageId: replySnapshot?.id,
        replyToText: replySnapshot?.text?.slice(0, 120),
      });
      setDraft('');
      setReplyTo(null);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleAttachment = async (file: File | undefined | null, type: 'image' | 'video' | 'voice') => {
    if (!file || !profile || !activePeerUid) return;
    if (blockedUids.includes(activePeerUid)) {
      showToast('Unblock this account in Settings to send media.', 'error');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadMediaFile(file, 'messages');
      await ensureConversationAndSendMessage({
        sender: profile,
        recipientUid: activePeerUid,
        type,
        text: type === 'voice' ? 'Voice message' : type === 'video' ? 'Video attachment' : 'Photo',
        mediaUrl: url,
      });
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  if (!profile) return null;

  const activePeer = activePeerUid ? usersCache[activePeerUid] : null;
  const activeConvId = activePeerUid ? getConversationId(profile.uid, activePeerUid) : '';
  const isPeerBlocked = activePeerUid ? blockedUids.includes(activePeerUid) : false;
  const searchTerm = search.trim().toLowerCase();

  const matchingUsers = searchTerm
    ? allUsers.filter(
        (u) =>
          u.username.toLowerCase().includes(searchTerm) ||
          u.displayName.toLowerCase().includes(searchTerm)
      )
    : [];

  return (
    <div className="h-[calc(100vh-108px)] md:h-screen flex bg-white dark:bg-[#0B0D11]">
      {/* Conversation List Column */}
      <aside
        className={`${
          activePeerUid ? 'hidden md:flex' : 'flex'
        } w-full md:w-[320px] lg:w-[360px] flex-col border-r border-slate-200 dark:border-slate-800`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="font-display font-bold text-xl text-slate-900 dark:text-white tracking-tight">
              {profile.username}
            </h1>
            <span className="text-xs font-medium text-slate-400">Messages</span>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people to message..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-[#171B23] text-sm focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100/80 dark:divide-slate-800/60">
          {searchTerm ? (
            matchingUsers.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">No users match &quot;{search}&quot;</p>
            ) : (
              matchingUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => {
                    setActivePeerUid(u.uid);
                    setSearch('');
                  }}
                  className="w-full p-3.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-left"
                >
                  <Avatar src={u.photoURL} name={u.displayName} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="truncate">{u.displayName}</span>
                      {u.isVerified && <VerifiedBadge size="xs" />}
                    </div>
                    <p className="text-xs text-slate-500 truncate">@{u.username}</p>
                  </div>
                </button>
              ))
            )
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center space-y-4">
              <p className="text-sm text-slate-500">
                Search for someone above or tap a creator below to start chatting.
              </p>
              <div className="space-y-1 text-left">
                {allUsers.slice(0, 8).map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => setActivePeerUid(u.uid)}
                    className="w-full p-2.5 rounded-xl flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-white">
                        <span className="truncate">{u.username}</span>
                        {u.isVerified && <VerifiedBadge size="xs" />}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{u.displayName}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            conversations.map((conv) => {
              const peerId = conv.participantIds.find((id) => id !== profile.uid) || '';
              const peer = usersCache[peerId];
              const isSelected = activePeerUid === peerId;
              const isUnread =
                Boolean(conv.lastMessageSenderId) &&
                conv.lastMessageSenderId !== profile.uid &&
                !(Array.isArray(conv.readBy) && conv.readBy.includes(profile.uid));
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActivePeerUid(peerId)}
                  className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors ${
                    isSelected
                      ? 'bg-slate-100/90 dark:bg-slate-800/60'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <Avatar src={peer?.photoURL} name={peer?.displayName || 'User'} size="md" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 text-sm truncate ${
                          isUnread
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'font-semibold text-slate-900 dark:text-white'
                        }`}
                      >
                        <span className="truncate">{peer?.displayName || peer?.username || 'BINGO User'}</span>
                        {peer?.isVerified && <VerifiedBadge size="xs" />}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {formatTimeAgo(conv.lastMessageAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-xs truncate ${
                          isUnread
                            ? 'font-semibold text-slate-800 dark:text-slate-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {conv.lastMessageSenderId === profile.uid ? 'You: ' : ''}
                        {conv.lastMessageText}
                      </p>
                      {isUnread && <span className="w-2 h-2 rounded-full bg-[#1877F2] shrink-0" />}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active Chat Column */}
      <section
        className={`${
          !activePeerUid ? 'hidden md:flex' : 'flex'
        } flex-1 flex-col min-w-0`}
      >
        {!activePeerUid ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full border-2 border-slate-900 dark:border-white flex items-center justify-center">
              <Send className="w-7 h-7 text-slate-900 dark:text-white" />
            </div>
            <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              Your messages
            </h2>
            <p className="text-sm text-slate-500 max-w-xs">
              Send private messages, photos, videos, voice notes, posts, and reels in real time.
            </p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <header className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setActivePeerUid(null)}
                  aria-label="Back to conversations"
                  className="md:hidden min-w-[40px] min-h-[40px] -ml-2 flex items-center justify-center rounded-full"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => activePeer && onOpenProfile(activePeer.uid)}
                  className="flex items-center gap-3 min-w-0 text-left"
                >
                  <Avatar src={activePeer?.photoURL} name={activePeer?.displayName || 'User'} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="truncate">{activePeer?.displayName || activePeer?.username || 'BINGO User'}</span>
                      {activePeer?.isVerified && <VerifiedBadge size="xs" />}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {activePeer ? `@${activePeer.username}` : 'Loading profile...'}
                    </p>
                  </div>
                </button>
              </div>

              {activePeer && activePeer.uid !== profile.uid && !isPeerBlocked && (
                <button
                  type="button"
                  onClick={handleToggleFollowPeer}
                  disabled={followBusy}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                    isFollowingPeer
                      ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                      : 'bg-[#1877F2] hover:bg-[#1464D0] text-white'
                  }`}
                >
                  {isFollowingPeer ? (
                    <UserCheck className="w-3.5 h-3.5" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  {isFollowingPeer ? 'Following' : 'Follow'}
                </button>
              )}
            </header>

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingMessages ? (
                <div className="py-14 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-[#1877F2]" />
                </div>
              ) : messages.length === 0 ? (
                <div className="py-12 flex flex-col items-center text-center space-y-2">
                  <Avatar src={activePeer?.photoURL} name={activePeer?.displayName || 'User'} size="lg" />
                  <p className="font-display font-semibold text-base text-slate-900 dark:text-white">
                    {activePeer?.displayName || 'BINGO User'}
                  </p>
                  <p className="text-xs text-slate-500">
                    @{activePeer?.username || 'user'} · Say hello to start your conversation!
                  </p>
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === profile.uid;
                  const seenByPeer = m.readBy?.some((id) => id !== profile.uid);
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'} group`}
                    >
                      <div className="flex items-end gap-1.5 max-w-[85%] sm:max-w-[68%]">
                        {!mine && !m.deleted && (
                          <div className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                            <button
                              type="button"
                              onClick={() => setReplyTo(m)}
                              aria-label="Reply"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setReactMsgId(reactMsgId === m.id ? null : m.id)}
                              aria-label="React to message"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                            >
                              <SmilePlus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div
                          className={`relative rounded-2xl px-3.5 py-2.5 text-sm break-words ${
                            m.deleted
                              ? 'italic bg-slate-100 dark:bg-slate-800/50 text-slate-400'
                              : mine
                                ? 'bg-[#1877F2] text-white'
                                : 'bg-slate-100 dark:bg-[#191E28] text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {m.replyToText && (
                            <div
                              className={`text-[11px] mb-1.5 pb-1 border-b ${
                                mine
                                  ? 'border-white/25 text-white/80'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-500'
                              }`}
                            >
                              {m.replyToText}
                            </div>
                          )}

                          {!m.deleted &&
                            (m.type === 'post_share' ||
                              m.type === 'reel_share' ||
                              m.type === 'story_reply') && (
                              <div className="mb-1.5 rounded-xl overflow-hidden bg-black/15">
                                {m.sharedPreviewUrl && (
                                  <div className="w-48 aspect-[4/3]">
                                    <MediaImage
                                      src={m.sharedPreviewUrl}
                                      alt={m.sharedCaption || 'Shared'}
                                    />
                                  </div>
                                )}
                                <div className="p-2 text-[11px]">
                                  <span className="font-semibold">
                                    @{m.sharedAuthorUsername || 'creator'}
                                  </span>
                                  {m.sharedCaption && (
                                    <p className="line-clamp-2 opacity-90">{m.sharedCaption}</p>
                                  )}
                                </div>
                              </div>
                            )}

                          {!m.deleted && m.type === 'image' && m.mediaUrl && (
                            <div className="w-56 aspect-[4/3] rounded-xl overflow-hidden mb-1.5">
                              <MediaImage src={m.mediaUrl} alt="Shared photo" />
                            </div>
                          )}

                          {!m.deleted && m.type === 'video' && m.mediaUrl && (
                            <video src={m.mediaUrl} controls className="w-56 rounded-xl mb-1.5" />
                          )}

                          {!m.deleted && m.type === 'voice' && m.mediaUrl && (
                            <audio src={m.mediaUrl} controls className="w-56 mb-1" />
                          )}

                          <p className="leading-snug whitespace-pre-wrap">{m.text}</p>

                          {m.reaction && (
                            <span className="absolute -bottom-2.5 right-2 px-1.5 py-0.5 rounded-full bg-white dark:bg-[#171B22] border border-slate-200 dark:border-slate-700 text-[11px] shadow-sm">
                              {m.reaction}
                            </span>
                          )}
                        </div>

                        {mine && !m.deleted && (
                          <div className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                            <button
                              type="button"
                              onClick={() => setReplyTo(m)}
                              aria-label="Reply"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                deleteMessage(activeConvId, m.id).catch((err) =>
                                  showToast(parseFriendlyError(err), 'error')
                                )
                              }
                              aria-label="Delete message"
                              className="p-1 text-slate-400 hover:text-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {reactMsgId === m.id && (
                        <div className="mt-1 flex gap-1 bg-white dark:bg-[#171B22] border border-slate-200 dark:border-slate-700 rounded-full px-2 py-1 shadow-md">
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                reactToMessage(activeConvId, m.id, emoji).catch((err) =>
                                  showToast(parseFriendlyError(err), 'error')
                                );
                                setReactMsgId(null);
                              }}
                              className="hover:scale-125 transition-transform px-1 text-sm"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-slate-400">
                        <span>{formatTimeAgo(m.createdAt)}</span>
                        {mine && !m.deleted && (
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${seenByPeer ? 'text-[#1877F2]' : 'text-slate-400'}`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Reply preview + Message Composer */}
            {isPeerBlocked ? (
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-500">
                <ShieldBan className="w-4 h-4 text-rose-500" />
                <span>You have blocked this account. Unblock in Settings → Privacy to resume messaging.</span>
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0"
              >
                {replyTo && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
                    <span className="truncate text-slate-600 dark:text-slate-300">
                      Replying to: {replyTo.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      className="font-semibold text-[#1877F2] ml-2"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <label
                    aria-label="Send photo or video"
                    className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    {uploading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-5 h-5" />
                    )}
                    <input
                      type="file"
                      accept="image/*,video/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) handleAttachment(f, f.type.startsWith('video/') ? 'video' : 'image');
                      }}
                    />
                  </label>
                  <label
                    aria-label="Send audio clip"
                    className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <Mic className="w-5 h-5" />
                    <input
                      type="file"
                      accept="audio/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        handleAttachment(f, 'voice');
                      }}
                    />
                  </label>
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Message..."
                    maxLength={2000}
                    className="flex-1 px-4 py-2.5 rounded-full bg-slate-100 dark:bg-[#171B23] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    aria-label="Send message"
                    className="min-w-[42px] min-h-[42px] rounded-full bg-[#1877F2] text-white flex items-center justify-center disabled:opacity-40 hover:bg-[#1464D0] shrink-0 transition-colors"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
