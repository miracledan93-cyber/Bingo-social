import { formatDistanceToNowStrict } from 'date-fns';
import type { Timestamp } from 'firebase/firestore';

export function formatCount(num?: number): string {
  const n = Math.max(0, Number(num || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

export function formatTimeAgo(ts?: Timestamp | Date | number | null): string {
  if (!ts) return 'just now';
  try {
    const date =
      typeof (ts as Timestamp).toDate === 'function'
        ? (ts as Timestamp).toDate()
        : ts instanceof Date
          ? ts
          : new Date(ts as number);
    if (Number.isNaN(date.getTime())) return 'just now';
    return formatDistanceToNowStrict(date, { addSuffix: true })
      .replace(' seconds', 's')
      .replace(' second', 's')
      .replace(' minutes', 'm')
      .replace(' minute', 'm')
      .replace(' hours', 'h')
      .replace(' hour', 'h')
      .replace(' days', 'd')
      .replace(' day', 'd')
      .replace(' weeks', 'w')
      .replace(' week', 'w');
  } catch {
    return 'just now';
  }
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]+/g) || [];
  return Array.from(new Set(matches.map((t) => t.slice(1).toLowerCase()))).slice(0, 20);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@[a-zA-Z0-9._]+/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 15);
}

export function sanitizeUsername(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 30);
}

export function isValidUsernameFormat(username: string): boolean {
  return /^[a-z0-9._]{3,30}$/.test(username);
}

export function getConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function makeSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function isValidHttpOrAssetUrl(url: string): boolean {
  if (!url) return false;
  return url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/src/assets/');
}

export function initialsFor(name?: string): string {
  if (!name) return 'B';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
