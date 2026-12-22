import { useEffect, useState } from 'react';
import { Heart, Loader2, Pencil, Reply, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  addComment,
  deleteComment,
  fetchComments,
  toggleCommentLike,
  updateComment,
} from '../../lib/socialService';
import { formatTimeAgo } from '../../lib/format';
import type { CommentItem } from '../../types';
import { Modal } from '../ui/Modal';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';

interface CommentsDrawerProps {
  open: boolean;
  onClose: () => void;
  kind: 'posts' | 'reels';
  targetId: string;
  targetAuthorId: string;
  onCountChange?: (delta: number) => void;
  onOpenProfile: (uid: string) => void;
}

export function CommentsDrawer({
  open,
  onClose,
  kind,
  targetId,
  targetAuthorId,
  onCountChange,
  onOpenProfile,
}: CommentsDrawerProps) {
  const { profile, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  useEffect(() => {
    if (!open || !targetId) return;
    let cancelled = false;
    setLoading(true);
    fetchComments(kind, targetId)
      .then((list) => {
        if (!cancelled) setComments(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, kind, targetId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !text.trim()) return;
    setSubmitting(true);
    try {
      const created = await addComment({
        kind,
        targetId,
        targetAuthorId,
        author: profile,
        text: text.trim(),
        parentCommentId: replyTo?.id,
      });
      setComments((prev) => [...prev, created]);
      setText('');
      setReplyTo(null);
      onCountChange?.(1);
    } catch {
      showToast('Failed to post comment', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!editText.trim()) return;
    try {
      await updateComment(kind, targetId, commentId, editText.trim());
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, text: editText.trim() } : c))
      );
      setEditingId(null);
      setEditText('');
    } catch {
      showToast('Could not edit comment', 'error');
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await deleteComment(kind, targetId, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      onCountChange?.(-1);
    } catch {
      showToast('Could not delete comment', 'error');
    }
  };

  const handleLike = async (commentId: string) => {
    if (!profile) return;
    try {
      const liked = await toggleCommentLike(kind, targetId, commentId, profile.uid);
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, likesCount: Math.max(0, (c.likesCount || 0) + (liked ? 1 : -1)) }
            : c
        )
      );
    } catch {
      showToast('Could not update like', 'error');
    }
  };

  const topLevel = comments.filter((c) => !c.parentCommentId);
  const repliesFor = (id: string) => comments.filter((c) => c.parentCommentId === id);

  const renderRow = (c: CommentItem, isReply = false) => {
    const canManage = profile?.uid === c.authorId || isAdmin;
    return (
      <div key={c.id} className={`flex gap-3 ${isReply ? 'ml-10 mt-2.5' : ''}`}>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenProfile(c.authorId);
          }}
          className="shrink-0"
        >
          <Avatar src={c.authorPhotoURL} name={c.authorName} size="xs" />
        </button>
        <div className="flex-1 min-w-0">
          {editingId === c.id ? (
            <div className="flex gap-2">
              <input
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                autoFocus
              />
              <button
                type="button"
                onClick={() => handleSaveEdit(c.id)}
                className="px-3 py-1 rounded-lg bg-[#1877F2] text-white text-xs font-semibold"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-2 py-1 text-xs text-slate-500"
              >
                Cancel
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-800 dark:text-slate-100 leading-snug break-words">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile(c.authorId);
                }}
                className="inline-flex items-center gap-1 font-semibold mr-1.5 hover:underline"
              >
                <span>{c.authorUsername}</span>
                {c.authorIsVerified && <VerifiedBadge size="xs" />}
              </button>
              {c.text}
            </p>
          )}
          <div className="flex items-center gap-3.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{formatTimeAgo(c.createdAt)}</span>
            {c.likesCount > 0 && (
              <span className="font-mono-nums">{c.likesCount} likes</span>
            )}
            <button
              type="button"
              onClick={() => {
                setReplyTo(c);
                setText(`@${c.authorUsername} `);
              }}
              className="inline-flex items-center gap-1 font-medium hover:text-slate-800 dark:hover:text-white"
            >
              <Reply className="w-3 h-3" />
              Reply
            </button>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(c.id);
                    setEditText(c.text);
                  }}
                  aria-label="Edit comment"
                  className="hover:text-slate-800 dark:hover:text-white"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c.id)}
                  aria-label="Delete comment"
                  className="hover:text-rose-500"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => handleLike(c.id)}
          aria-label="Like comment"
          className="self-start p-1.5 text-slate-400 hover:text-rose-500 transition-colors"
        >
          <Heart className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return (
    <Modal open={open} onClose={onClose} title="Comments" maxWidthClass="max-w-lg" noPadding>
      <div className="flex flex-col h-[60vh] max-h-[520px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            </div>
          ) : comments.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <p className="font-display font-semibold text-slate-800 dark:text-slate-200">
                No comments yet
              </p>
              <p className="text-xs text-slate-500">Start the conversation below.</p>
            </div>
          ) : (
            topLevel.map((c) => (
              <div key={c.id}>
                {renderRow(c)}
                {repliesFor(c.id).map((r) => renderRow(r, true))}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-100 dark:border-slate-800 p-3 space-y-2 bg-white dark:bg-[#13161C]"
        >
          {replyTo && (
            <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300">
              <span>Replying to @{replyTo.authorUsername}</span>
              <button
                type="button"
                onClick={() => {
                  setReplyTo(null);
                  setText('');
                }}
                className="font-semibold text-[#1877F2]"
              >
                Cancel
              </button>
            </div>
          )}
          <div className="flex items-center gap-2.5">
            <Avatar src={profile?.photoURL} name={profile?.displayName} size="xs" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add a comment..."
              maxLength={1000}
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none py-2"
            />
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-semibold disabled:opacity-40"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Post
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
