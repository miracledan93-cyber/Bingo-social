import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Database,
  Flag,
  Loader2,
  Megaphone,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db, parseFriendlyError } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  adminSetPostRemoved,
  adminSetReelRemoved,
  adminToggleDisableUser,
  adminToggleSuspendUser,
  adminToggleVerifyUser,
  adminUpdateReport,
  createAdPlacement,
  deleteAdPlacement,
  fetchAllAdsForAdmin,
  fetchAllUsersForAdmin,
  reviewVerificationRequest,
  seedStarterCommunity,
  updateAdPlacement,
} from '../../lib/socialService';
import { formatCount, formatTimeAgo } from '../../lib/format';
import type {
  AdPlacement,
  ModerationReport,
  Post,
  Reel,
  UserProfile,
  VerificationRequest,
} from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';

type AdminTab = 'overview' | 'verification' | 'users' | 'content' | 'reports' | 'ads';

export function AdminDashboard({ embedded = false }: { embedded?: boolean }) {
  const { profile, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>(embedded ? 'users' : 'overview');
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'verified' | 'suspended' | 'disabled'>('all');
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reels, setReels] = useState<Reel[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [ads, setAds] = useState<AdPlacement[]>([]);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [seeding, setSeeding] = useState(false);

  // New Ad Form
  const [adTitle, setAdTitle] = useState('');
  const [adAdvertiser, setAdAdvertiser] = useState('');
  const [adHeadline, setAdHeadline] = useState('');
  const [adDescription, setAdDescription] = useState('');
  const [adCtaLabel, setAdCtaLabel] = useState('Learn more');
  const [adCtaUrl, setAdCtaUrl] = useState('');
  const [adImageUrl, setAdImageUrl] = useState('');
  const [adPlacement, setAdPlacement] = useState<AdPlacement['placement']>('feed_sponsored');
  const [adProviderLabel, setAdProviderLabel] = useState('Direct Sponsor');
  const [adFrequency, setAdFrequency] = useState(1);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [uList, vrSnap, pSnap, rSnap, repSnap, adList] = await Promise.all([
        fetchAllUsersForAdmin(),
        getDocs(query(collection(db, 'verificationRequests'), limit(80))),
        getDocs(query(collection(db, 'posts'), limit(60))),
        getDocs(query(collection(db, 'reels'), limit(60))),
        getDocs(query(collection(db, 'reports'), limit(80))),
        fetchAllAdsForAdmin(),
      ]);
      setUsers(uList);
      setRequests(
        vrSnap.docs
          .map((d) => d.data() as VerificationRequest)
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
      setPosts(pSnap.docs.map((d) => d.data() as Post));
      setReels(rSnap.docs.map((d) => d.data() as Reel));
      setReports(repSnap.docs.map((d) => d.data() as ModerationReport));
      setAds(adList);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  // Strict authorization gate
  if (!isAdmin || !profile) {
    return (
      <div className="max-w-md mx-auto py-24 px-6 text-center space-y-3">
        <ShieldCheck className="w-10 h-10 mx-auto text-slate-400" />
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-white">
          Administrator access required
        </h1>
        <p className="text-sm text-slate-500">
          This area is protected by server-side authorization rules and is accessible only to authorized BINGO administrators.
        </p>
      </div>
    );
  }

  const handleSeedStarter = async () => {
    setSeeding(true);
    try {
      const res = await seedStarterCommunity(profile);
      showToast(res.message, res.seeded ? 'success' : 'info');
      await loadAdminData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdPlacement(profile.uid, {
        title: adTitle,
        advertiserName: adAdvertiser,
        headline: adHeadline,
        description: adDescription,
        ctaLabel: adCtaLabel,
        ctaUrl: adCtaUrl,
        imageUrl: adImageUrl,
        placement: adPlacement,
        providerLabel: adProviderLabel || 'Direct Sponsor',
        frequencyPerSession: adFrequency,
        active: true,
      });
      setAdTitle('');
      setAdAdvertiser('');
      setAdHeadline('');
      setAdDescription('');
      setAdCtaUrl('');
      setAdImageUrl('');
      showToast('Ad placement created', 'success');
      loadAdminData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const pendingVerifications = requests.filter((r) => r.status === 'pending').length;
  const openReports = reports.filter((r) => r.status === 'open').length;

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#171B23] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30';

  return (
    <div className={embedded ? 'py-4 space-y-5' : 'max-w-[1160px] mx-auto px-4 md:px-6 py-6 md:py-8 space-y-6'}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className={`font-display font-bold text-slate-900 dark:text-white ${embedded ? 'text-lg' : 'text-2xl'}`}>
            BINGO Admin Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify accounts, suspend or disable users, review requests, and manage platform content
          </p>
        </div>
        <button
          type="button"
          onClick={handleSeedStarter}
          disabled={seeding}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-60 self-start"
        >
          {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
          Publish starter showcase
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#161A22] overflow-x-auto no-scrollbar">
        {(
          [
            ['overview', 'Overview'],
            ['verification', `Verification (${pendingVerifications})`],
            ['users', `Users (${users.length})`],
            ['content', 'Posts & Reels'],
            ['reports', `Reports (${openReports})`],
            ['ads', 'Advertising'],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              tab === id
                ? 'bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#1877F2]" />
        </div>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total users', value: users.length },
                { label: 'Published posts', value: posts.filter((p) => !p.isRemoved).length },
                { label: 'Published reels', value: reels.filter((r) => !r.isRemoved).length },
                { label: 'Verified accounts', value: users.filter((u) => u.isVerified).length },
                { label: 'Suspended users', value: users.filter((u) => u.isSuspended).length },
                { label: 'Disabled users', value: users.filter((u) => u.isDisabled).length },
                { label: 'Pending verification', value: pendingVerifications },
                { label: 'Open reports', value: openReports },
                { label: 'Active ad units', value: ads.filter((a) => a.active).length },
                {
                  label: 'Total ad impressions',
                  value: ads.reduce((sum, a) => sum + (a.impressionsCount || 0), 0),
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                  <p className="font-display font-bold text-2xl text-slate-900 dark:text-white font-mono-nums">
                    {formatCount(stat.value)}
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === 'verification' && (
            <div className="space-y-4">
              {requests.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  No verification applications submitted yet.
                </p>
              ) : (
                requests.map((r) => (
                  <div
                    key={r.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                          {r.fullName}{' '}
                          <span className="font-normal text-sm text-slate-500">@{r.username}</span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {r.category} · Submitted {formatTimeAgo(r.createdAt)}
                        </p>
                      </div>
                      <span className="text-xs font-semibold capitalize text-[#1877F2]">
                        {r.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{r.reason}</p>
                    {r.links?.length > 0 && (
                      <div className="text-xs space-y-1">
                        {r.links.map((l) => (
                          <a
                            key={l}
                            href={l}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-[#1877F2] hover:underline truncate"
                          >
                            {l}
                          </a>
                        ))}
                      </div>
                    )}
                    {r.documentUrl && (
                      <a
                        href={r.documentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block text-xs font-semibold text-[#1877F2] hover:underline"
                      >
                        View supporting document ({r.documentName || 'Attachment'})
                      </a>
                    )}
                    <input
                      value={adminNotes[r.id] ?? r.adminNote ?? ''}
                      onChange={(e) => setAdminNotes((m) => ({ ...m, [r.id]: e.target.value }))}
                      placeholder="Optional reviewer note sent to applicant..."
                      className={inputClass}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewVerificationRequest({
                            request: r,
                            status: 'approved',
                            admin: profile,
                            adminNote: adminNotes[r.id] || '',
                          });
                          showToast(`Verified @${r.username}`, 'success');
                          loadAdminData();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-semibold"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewVerificationRequest({
                            request: r,
                            status: 'more_info',
                            admin: profile,
                            adminNote: adminNotes[r.id] || 'Please upload supporting documentation.',
                          });
                          showToast('Requested more info', 'info');
                          loadAdminData();
                        }}
                        className="px-3.5 py-2 rounded-xl bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200 text-xs font-semibold"
                      >
                        Request info
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewVerificationRequest({
                            request: r,
                            status: 'rejected',
                            admin: profile,
                            adminNote: adminNotes[r.id] || '',
                          });
                          showToast('Application rejected', 'info');
                          loadAdminData();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200 text-xs font-semibold"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search users by name or @username..."
                    className={`${inputClass} pl-9`}
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#161A22] overflow-x-auto no-scrollbar">
                  {(['all', 'verified', 'suspended', 'disabled'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setUserFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold capitalize whitespace-nowrap transition-colors ${
                        userFilter === f
                          ? 'bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                {users
                  .filter((u) => {
                    const q = userSearch.trim().toLowerCase();
                    const matchQ =
                      !q ||
                      u.username.toLowerCase().includes(q) ||
                      u.displayName.toLowerCase().includes(q);
                    if (!matchQ) return false;
                    if (userFilter === 'verified') return u.isVerified;
                    if (userFilter === 'suspended') return u.isSuspended;
                    if (userFilter === 'disabled') return Boolean(u.isDisabled);
                    return true;
                  })
                  .map((u) => (
                    <div key={u.uid} className="p-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="truncate">{u.displayName}</span>
                            {u.isVerified && <VerifiedBadge size="xs" />}
                          </div>
                          <p className="text-xs text-slate-500">
                            @{u.username} · {formatCount(u.followersCount)} followers
                            {u.isSuspended ? ' · Suspended' : ''}
                            {u.isDisabled ? ' · Disabled' : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminToggleVerifyUser(u.uid, !u.isVerified);
                              showToast(u.isVerified ? 'Verification revoked' : `Verified @${u.username}`, 'success');
                              loadAdminData();
                            } catch (err) {
                              showToast(parseFriendlyError(err), 'error');
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            u.isVerified
                              ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                              : 'bg-[#1877F2] text-white hover:bg-[#1464D0]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {u.isVerified ? 'Revoke badge' : 'Verify'}
                        </button>
                        {u.uid !== profile.uid && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await adminToggleSuspendUser(u.uid, !u.isSuspended);
                                  showToast(
                                    u.isSuspended ? `Restored @${u.username}` : `Suspended @${u.username}`,
                                    'info'
                                  );
                                  loadAdminData();
                                } catch (err) {
                                  showToast(parseFriendlyError(err), 'error');
                                }
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                u.isSuspended
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                              }`}
                            >
                              {u.isSuspended ? 'Unsuspend' : 'Suspend'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await adminToggleDisableUser(u.uid, !u.isDisabled);
                                  showToast(
                                    u.isDisabled ? `Enabled @${u.username}` : `Disabled @${u.username}`,
                                    'info'
                                  );
                                  loadAdminData();
                                } catch (err) {
                                  showToast(parseFriendlyError(err), 'error');
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                u.isDisabled
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                              }`}
                            >
                              <Ban className="w-3.5 h-3.5" />
                              {u.isDisabled ? 'Enable' : 'Disable'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tab === 'content' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4" /> Posts ({posts.length})
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl">
                  {posts.map((p) => (
                    <div key={p.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          @{p.authorUsername} {p.isRemoved ? '(Hidden)' : ''}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{p.caption}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminSetPostRemoved(p.id, !p.isRemoved);
                          loadAdminData();
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold shrink-0"
                      >
                        {p.isRemoved ? 'Restore' : 'Hide'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                  Reels ({reels.length})
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl">
                  {reels.map((r) => (
                    <div key={r.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          @{r.authorUsername} {r.isRemoved ? '(Hidden)' : ''}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{r.caption}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminSetReelRemoved(r.id, !r.isRemoved);
                          loadAdminData();
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold shrink-0"
                      >
                        {r.isRemoved ? 'Restore' : 'Hide'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-3">
              {reports.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">No moderation reports submitted.</p>
              ) : (
                reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                        <Flag className="w-4 h-4 text-rose-500" />
                        {rep.targetType} · {rep.reason}
                      </span>
                      <span className="text-xs font-semibold capitalize text-slate-500">{rep.status}</span>
                    </div>
                    {rep.targetLabel && <p className="text-xs text-slate-600 dark:text-slate-400">{rep.targetLabel}</p>}
                    {rep.details && <p className="text-xs text-slate-500">{rep.details}</p>}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminUpdateReport(rep.id, profile.uid, 'resolved', 'Action taken');
                          loadAdminData();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-semibold"
                      >
                        Mark resolved
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminUpdateReport(rep.id, profile.uid, 'dismissed', 'No violation');
                          loadAdminData();
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'ads' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateAd}
                className="lg:col-span-5 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
              >
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#1877F2]" />
                  New ad placement
                </h2>
                <p className="text-[11px] text-slate-500">
                  No third-party ad network is connected yet. Placements are clearly labeled as sponsored direct campaigns.
                </p>
                <input
                  value={adTitle}
                  onChange={(e) => setAdTitle(e.target.value)}
                  placeholder="Internal campaign name"
                  className={inputClass}
                  required
                />
                <input
                  value={adAdvertiser}
                  onChange={(e) => setAdAdvertiser(e.target.value)}
                  placeholder="Advertiser name"
                  className={inputClass}
                  required
                />
                <input
                  value={adHeadline}
                  onChange={(e) => setAdHeadline(e.target.value)}
                  placeholder="Ad headline"
                  className={inputClass}
                  required
                />
                <textarea
                  value={adDescription}
                  onChange={(e) => setAdDescription(e.target.value)}
                  rows={2}
                  placeholder="Short description"
                  className={inputClass}
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={adPlacement}
                    onChange={(e) => setAdPlacement(e.target.value as AdPlacement['placement'])}
                    className={inputClass}
                  >
                    <option value="feed_sponsored">Sponsored Feed</option>
                    <option value="banner">Right Rail Banner</option>
                    <option value="interstitial">Interstitial Popup</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={adFrequency}
                    onChange={(e) => setAdFrequency(Number(e.target.value))}
                    placeholder="Freq / session"
                    className={inputClass}
                  />
                </div>
                <input
                  value={adProviderLabel}
                  onChange={(e) => setAdProviderLabel(e.target.value)}
                  placeholder="Provider label (e.g. Direct Sponsor)"
                  className={inputClass}
                />
                <input
                  value={adCtaLabel}
                  onChange={(e) => setAdCtaLabel(e.target.value)}
                  placeholder="CTA button label"
                  className={inputClass}
                />
                <input
                  value={adCtaUrl}
                  onChange={(e) => setAdCtaUrl(e.target.value)}
                  placeholder="Destination URL (https://...)"
                  className={inputClass}
                />
                <input
                  value={adImageUrl}
                  onChange={(e) => setAdImageUrl(e.target.value)}
                  placeholder="Creative image URL (https://...)"
                  className={inputClass}
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#1877F2] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Create placement
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Configured placements ({ads.length})
                </h2>
                {ads.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                    No advertising placements are active. Create one when you are ready to run sponsored content.
                  </p>
                ) : (
                  ads.map((ad) => (
                    <div
                      key={ad.id}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {ad.title} · {ad.advertiserName}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{ad.headline}</p>
                        <p className="text-[11px] text-slate-500 font-mono-nums">
                          {ad.placement} · {ad.impressionsCount} views · {ad.clicksCount} clicks · {ad.active ? 'Active' : 'Paused'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateAdPlacement(ad.id, { active: !ad.active });
                            loadAdminData();
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          {ad.active ? 'Pause' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAdPlacement(ad.id);
                            loadAdminData();
                          }}
                          aria-label="Delete ad"
                          className="p-1.5 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
