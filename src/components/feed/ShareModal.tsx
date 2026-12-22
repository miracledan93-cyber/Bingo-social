import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Search, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  ensureConversationAndSendMessage,
  fetchSuggestedUsers,
  incrementShareCount,
} from '../../lib/socialService';
import type { UserProfile } from '../../types';
import { Modal } from '../ui/Modal';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  targetType: 'post' | 'reel';
  targetId: string;
  previewUrl?: string;
  caption?: string;
  authorUsername?: string;
  onShared?: () => void;
}

export function ShareModal({
  open,
  onClose,
  targetType,
  targetId,
  previewUrl,
  caption,
  authorUsername,
  onShared,
}: ShareModalProps) {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !profile) return;
    setLoading(true);
    setSentIds(new Set());
    fetchSuggestedUsers(profile.uid, 30)
      .then(setUsers)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, profile?.uid]);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });

  const handleSendToUser = async (recipient: UserProfile) => {
    if (!profile) return;
    try {
      await ensureConversationAndSendMessage({
        sender: profile,
        recipientUid: recipient.uid,
        type: targetType === 'post' ? 'post_share' : 'reel_share',
        text: caption || `Shared a ${targetType}`,
        sharedTargetId: targetId,
        sharedPreviewUrl: previewUrl || '',
        sharedCaption: (caption || '').slice(0, 280),
        sharedAuthorUsername: authorUsername || '',
      });
      await incrementShareCount(targetType === 'post' ? 'posts' : 'reels', targetId);
      setSentIds((prev) => new Set(prev).add(recipient.uid));
      onShared?.();
      showToast(`Sent to @${recipient.username}`, 'success');
    } catch {
      showToast('Could not share right now', 'error');
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/?${targetType}=${encodeURIComponent(targetId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      await incrementShareCount(targetType === 'post' ? 'posts' : 'reels', targetId);
      onShared?.();
      showToast('Link copied to clipboard', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Unable to copy link', 'error');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Share ${targetType}`} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people to send to..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#1B202A] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30"
          />
        </div>

        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {loading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No matching users found yet.
            </p>
          ) : (
            filtered.map((u) => {
              const sent = sentIds.has(u.uid);
              return (
                <div key={u.uid} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
                        <span className="truncate">{u.username}</span>
                        {u.isVerified && <VerifiedBadge size="xs" />}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{u.displayName}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={sent}
                    onClick={() => handleSendToUser(u)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      sent
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-[#1877F2] text-white hover:bg-[#1464D0]'
                    }`}
                  >
                    {sent ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                    {sent ? 'Sent' : 'Send'}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={handleCopyLink}
          className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Link copied' : 'Copy share link'}
        </button>
      </div>
    </Modal>
  );
}
