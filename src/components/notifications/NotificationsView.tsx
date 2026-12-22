import { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { markAllNotificationsRead, markNotificationRead } from '../../lib/socialService';
import { formatTimeAgo } from '../../lib/format';
import type { NotificationItem } from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';

interface NotificationsViewProps {
  items: NotificationItem[];
  onOpenItem: (item: NotificationItem) => void;
}

export function NotificationsView({ items, onOpenItem }: NotificationsViewProps) {
  const { profile } = useAuth();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const unreadCount = items.filter((n) => !n.read).length;
  const visible = filter === 'unread' ? items.filter((n) => !n.read) : items;

  if (!profile) return null;

  return (
    <div className="max-w-[680px] mx-auto px-4 py-6 md:py-8 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            Notifications
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {unreadCount > 0 ? `${unreadCount} unread updates` : 'You are all caught up'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllNotificationsRead(items)}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <CheckCheck className="w-4 h-4 text-[#1877F2]" />
            Mark all read
          </button>
        )}
      </div>

      {items.length > 0 && (
        <div className="flex items-center gap-2">
          {(['all', 'unread'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilter(mode)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                filter === mode
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {mode === 'all' ? 'All' : `Unread (${unreadCount})`}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="py-20 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <Bell className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
          <p className="font-display font-semibold text-slate-800 dark:text-slate-200">
            {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          </p>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">
            Likes, comments, new followers, story reactions, messages, and verification updates will show up here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-100 dark:border-slate-800/80">
          {visible.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (!n.read) markNotificationRead(n.id);
                onOpenItem(n);
              }}
              className={`w-full py-3.5 px-3 flex items-center gap-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30 ${
                !n.read ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
              }`}
            >
              <Avatar src={n.actorPhotoURL} name={n.actorName} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-snug">
                  <span className="inline-flex items-center gap-1 font-semibold mr-1.5">
                    <span>{n.actorUsername}</span>
                    {n.actorIsVerified && <VerifiedBadge size="xs" />}
                  </span>
                  {n.text}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">{formatTimeAgo(n.createdAt)}</p>
              </div>
              {!n.read && <span className="w-2 h-2 rounded-full bg-[#1877F2] shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
