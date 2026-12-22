import { useEffect, useState } from 'react';
import { sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth';
import {
  Ban,
  Bell,
  CheckCircle2,
  Eye,
  FileText,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Monitor,
  Moon,
  Palette,
  Phone,
  Search,
  Shield,
  ShieldCheck,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { auth, parseFriendlyError, uploadMediaFile } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchMyVerificationRequests,
  fetchSuggestedUsers,
  fetchUserProfile,
  resubmitVerificationRequest,
  submitVerificationRequest,
  toggleBlockUser,
  updateUserPrivateSettings,
  updateUserProfile,
} from '../../lib/socialService';
import { VERIFICATION_CATEGORIES } from '../../lib/constants';
import { formatTimeAgo } from '../../lib/format';
import type { UserProfile, VerificationRequest } from '../../types';
import { Avatar } from '../ui/Avatar';
import { VerifiedBadge } from '../ui/BingoBrand';
import { EditProfileModal } from '../profile/EditProfileModal';

type SettingsSection =
  | 'account'
  | 'privacy'
  | 'appearance'
  | 'notifications'
  | 'verification'
  | 'security'
  | 'help';

function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 disabled:opacity-50 ${
        checked ? 'bg-[#1877F2]' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SettingsView() {
  const { firebaseUser, profile, privateData, theme, setTheme, refreshProfile, signOut } = useAuth();
  const { showToast } = useToast();

  const [section, setSection] = useState<SettingsSection>('account');
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  // Account & Phone
  const [phone, setPhone] = useState(privateData?.phone || '');
  const [savingPhone, setSavingPhone] = useState(false);

  // Appearance preference
  const [prefMode, setPrefMode] = useState<'light' | 'dark' | 'system'>(
    privateData?.themePreference || theme
  );

  // Privacy & Blocked users
  const [blockedProfiles, setBlockedProfiles] = useState<UserProfile[]>([]);
  const [blockedLoading, setBlockedLoading] = useState(false);
  const [blockSearch, setBlockSearch] = useState('');
  const [blockSuggestions, setBlockSuggestions] = useState<UserProfile[]>([]);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // Security
  const [sendingVerify, setSendingVerify] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  // Verification form
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [vLoading, setVLoading] = useState(false);
  const [vFullName, setVFullName] = useState(profile?.displayName || '');
  const [vCategory, setVCategory] = useState(VERIFICATION_CATEGORIES[0]);
  const [vReason, setVReason] = useState('');
  const [vLinks, setVLinks] = useState('');
  const [vDocUrl, setVDocUrl] = useState('');
  const [vDocName, setVDocName] = useState('');
  const [vSubmitting, setVSubmitting] = useState(false);
  const [vUploading, setVUploading] = useState(false);

  useEffect(() => {
    setPhone(privateData?.phone || '');
  }, [privateData?.phone]);

  useEffect(() => {
    if (privateData?.themePreference) {
      setPrefMode(privateData.themePreference);
    }
  }, [privateData?.themePreference]);

  useEffect(() => {
    if (!profile || section !== 'verification') return;
    setVLoading(true);
    fetchMyVerificationRequests(profile.uid)
      .then(setRequests)
      .catch(() => {})
      .finally(() => setVLoading(false));
  }, [profile?.uid, section]);

  const blockedUidsKey = (privateData?.blockedUids || []).join(',');
  useEffect(() => {
    if (!profile || section !== 'privacy') return;
    const uids = privateData?.blockedUids || [];
    let cancelled = false;
    setBlockedLoading(true);
    Promise.all([
      Promise.all(uids.map((id) => fetchUserProfile(id))),
      fetchSuggestedUsers(profile.uid, 20),
    ])
      .then(([loaded, suggested]) => {
        if (cancelled) return;
        setBlockedProfiles(loaded.filter(Boolean) as UserProfile[]);
        setBlockSuggestions(suggested);
      })
      .catch(() => {
        if (!cancelled) {
          setBlockedProfiles([]);
        }
      })
      .finally(() => {
        if (!cancelled) setBlockedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.uid, section, blockedUidsKey]);

  if (!profile) return null;

  const fallbackEmail = firebaseUser?.email || '';
  const blockedUids = privateData?.blockedUids || [];

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPhone(true);
    try {
      await updateUserPrivateSettings(
        profile.uid,
        { phone: phone.trim().slice(0, 32) },
        fallbackEmail
      );
      showToast('Phone number saved', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSavingPhone(false);
    }
  };

  const togglePrivacy = async () => {
    try {
      await updateUserProfile(profile, { isPrivate: !profile.isPrivate });
      await refreshProfile();
      showToast(!profile.isPrivate ? 'Account set to private' : 'Account set to public', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const updatePrivacySetting = async <
    K extends 'showActivityStatus' | 'allowMessagesFrom' | 'allowCommentsFrom' | 'allowStoryRepliesFrom'
  >(
    key: K,
    value: NonNullable<typeof privateData>[K]
  ) => {
    try {
      await updateUserPrivateSettings(profile.uid, { [key]: value }, fallbackEmail);
      showToast('Privacy setting updated', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleToggleBlock = async (target: UserProfile) => {
    if (busyUid) return;
    setBusyUid(target.uid);
    try {
      const next = await toggleBlockUser(profile.uid, target.uid, blockedUids, fallbackEmail);
      const nowBlocked = next.includes(target.uid);
      showToast(nowBlocked ? `Blocked @${target.username}` : `Unblocked @${target.username}`, 'info');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSelectAppearance = async (mode: 'light' | 'dark' | 'system') => {
    setPrefMode(mode);
    if (mode === 'system') {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      setTheme(prefersDark ? 'dark' : 'light');
    } else {
      setTheme(mode);
    }
    try {
      await updateUserPrivateSettings(profile.uid, { themePreference: mode }, fallbackEmail);
    } catch {
      // Theme still applied locally
    }
  };

  const toggleNotif = async (
    key: 'notifLikes' | 'notifComments' | 'notifFollows' | 'notifMessages' | 'notifStories' | 'notifMentions'
  ) => {
    const current = privateData?.[key] ?? true;
    try {
      await updateUserPrivateSettings(profile.uid, { [key]: !current }, fallbackEmail);
      showToast('Notification preference updated', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handlePasswordReset = async () => {
    if (!firebaseUser?.email) return;
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, firebaseUser.email);
      showToast('Password reset email sent to your inbox.', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSendingReset(false);
    }
  };

  const handleSendEmailVerification = async () => {
    if (!firebaseUser || firebaseUser.emailVerified) return;
    setSendingVerify(true);
    try {
      await sendEmailVerification(firebaseUser);
      showToast('Verification link sent to your email.', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSendingVerify(false);
    }
  };

  const handleUploadDoc = async (file: File | undefined, resetInput: () => void) => {
    if (!file) {
      resetInput();
      return;
    }
    setVUploading(true);
    try {
      const url = await uploadMediaFile(file, 'verification_docs');
      setVDocUrl(url);
      setVDocName(file.name);
      showToast('Supporting document uploaded', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      resetInput();
      setVUploading(false);
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vReason.trim().length < 10) {
      showToast('Please provide at least 10 characters explaining your request.', 'error');
      return;
    }
    setVSubmitting(true);
    try {
      const linksArr = vLinks
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 5);
      const moreInfoReq = requests.find((r) => r.status === 'more_info');
      if (moreInfoReq) {
        await resubmitVerificationRequest(moreInfoReq.id, {
          reason: vReason,
          links: linksArr,
          documentUrl: vDocUrl,
          documentName: vDocName,
        });
        showToast('Verification application updated and resubmitted.', 'success');
      } else {
        await submitVerificationRequest({
          user: profile,
          fullName: vFullName || profile.displayName,
          category: vCategory,
          reason: vReason,
          links: linksArr,
          documentUrl: vDocUrl,
          documentName: vDocName,
        });
        showToast('Verification application submitted!', 'success');
      }
      setVReason('');
      setVLinks('');
      setVDocUrl('');
      setVDocName('');
      const refreshed = await fetchMyVerificationRequests(profile.uid);
      setRequests(refreshed);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setVSubmitting(false);
    }
  };

  const navGroups: {
    group: string;
    items: { id: SettingsSection; label: string; icon: typeof Shield }[];
  }[] = [
    {
      group: 'Your account',
      items: [
        { id: 'account', label: 'Account & Profile', icon: User },
        { id: 'security', label: 'Security & Login', icon: KeyRound },
        { id: 'verification', label: 'Verification Badge', icon: CheckCircle2 },
      ],
    },
    {
      group: 'How you use BINGO',
      items: [
        { id: 'privacy', label: 'Privacy & Safety', icon: Lock },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'appearance', label: 'Appearance', icon: Palette },
      ],
    },
    {
      group: 'More info and support',
      items: [{ id: 'help', label: 'Terms, Privacy & Help', icon: HelpCircle }],
    },
  ];

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#171B23] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30';

  const latestPending = requests.find((r) => r.status === 'pending');
  const needsMoreInfo = requests.find((r) => r.status === 'more_info');

  const trimmedQuery = blockSearch.trim().toLowerCase();
  const blockCandidates = trimmedQuery
    ? blockSuggestions
        .filter(
          (u) =>
            !blockedUids.includes(u.uid) &&
            (u.username.toLowerCase().includes(trimmedQuery) ||
              u.displayName.toLowerCase().includes(trimmedQuery))
        )
        .slice(0, 6)
    : [];

  return (
    <div className="max-w-[960px] mx-auto px-4 md:px-6 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
          Settings &amp; Privacy
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Manage your account, privacy controls, appearance, notifications, and verification.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8">
        {/* Structured Instagram-style Sidebar */}
        <nav className="md:col-span-4 space-y-5 md:border-r md:border-slate-200 dark:md:border-slate-800 md:pr-5">
          <div className="flex md:flex-col gap-2 md:gap-5 overflow-x-auto no-scrollbar pb-2 md:pb-0">
            {navGroups.map((g) => (
              <div key={g.group} className="flex md:flex-col gap-1 shrink-0">
                <p className="hidden md:block px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {g.group}
                </p>
                {g.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSection(item.id)}
                      className={`flex items-center gap-3 px-3.5 min-h-[42px] rounded-xl text-sm whitespace-nowrap shrink-0 text-left transition-colors ${
                        active
                          ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#1877F2]' : ''}`} />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => signOut()}
            className="hidden md:flex w-full items-center gap-3 px-3.5 min-h-[42px] rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Log out
          </button>
        </nav>

        {/* Panel Content */}
        <div className="md:col-span-8 space-y-6">
          {/* 1. ACCOUNT & PROFILE */}
          {section === 'account' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar src={profile.photoURL} name={profile.displayName} size="lg" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                        {profile.displayName}
                      </h2>
                      {profile.isVerified && <VerifiedBadge size="sm" />}
                    </div>
                    <p className="text-xs text-slate-500 truncate">@{profile.username}</p>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {privateData?.email || firebaseUser?.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(true)}
                  className="px-4 min-h-[40px] rounded-xl bg-[#1877F2] text-white text-xs font-semibold hover:bg-[#1464D0] whitespace-nowrap shrink-0"
                >
                  Edit profile
                </button>
              </div>

              <form
                onSubmit={handleSavePhone}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#1877F2]" />
                  <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                    Personal contact details
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  Your email and phone number are strictly private and never displayed publicly on your profile.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Email address
                    </label>
                    <input
                      value={privateData?.email || firebaseUser?.email || ''}
                      disabled
                      className={`${inputClass} opacity-70`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Phone number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      maxLength={32}
                      placeholder="+1 555 000 0000"
                      className={inputClass}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPhone}
                    className="px-4 min-h-[40px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-2"
                  >
                    {savingPhone && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save contact info
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 2. PRIVACY & SAFETY */}
          {section === 'privacy' && (
            <div className="space-y-5">
              {/* Account Privacy & Activity */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="pb-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[#1877F2]" />
                      Private account
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      When enabled, only approved followers can see your posts and reels grid.
                    </p>
                  </div>
                  <ToggleSwitch
                    label="Private account"
                    checked={Boolean(profile.isPrivate)}
                    onChange={togglePrivacy}
                  />
                </div>

                <div className="pt-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <Eye className="w-4 h-4 text-[#1877F2]" />
                      Show activity status
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Allow accounts you follow to see when you were recently active.
                    </p>
                  </div>
                  <ToggleSwitch
                    label="Show activity status"
                    checked={privateData?.showActivityStatus ?? true}
                    onChange={() =>
                      updatePrivacySetting(
                        'showActivityStatus',
                        !(privateData?.showActivityStatus ?? true)
                      )
                    }
                  />
                </div>
              </div>

              {/* Interaction Controls */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#1877F2]" />
                  <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                    Interactions &amp; messaging controls
                  </h3>
                </div>

                <div className="space-y-4 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        Who can message you
                      </p>
                      <p className="text-xs text-slate-500">Choose who can start direct chats</p>
                    </div>
                    <select
                      value={privateData?.allowMessagesFrom || 'everyone'}
                      onChange={(e) =>
                        updatePrivacySetting(
                          'allowMessagesFrom',
                          e.target.value as 'everyone' | 'following'
                        )
                      }
                      className="sm:w-48 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171B23] text-xs font-medium text-slate-900 dark:text-white"
                    >
                      <option value="everyone">Everyone</option>
                      <option value="following">People you follow</option>
                    </select>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        Who can comment
                      </p>
                      <p className="text-xs text-slate-500">Control replies on your posts &amp; reels</p>
                    </div>
                    <select
                      value={privateData?.allowCommentsFrom || 'everyone'}
                      onChange={(e) =>
                        updatePrivacySetting(
                          'allowCommentsFrom',
                          e.target.value as 'everyone' | 'following'
                        )
                      }
                      className="sm:w-48 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171B23] text-xs font-medium text-slate-900 dark:text-white"
                    >
                      <option value="everyone">Everyone</option>
                      <option value="following">People you follow</option>
                    </select>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        Story replies
                      </p>
                      <p className="text-xs text-slate-500">Control who can reply to your stories</p>
                    </div>
                    <select
                      value={privateData?.allowStoryRepliesFrom || 'everyone'}
                      onChange={(e) =>
                        updatePrivacySetting(
                          'allowStoryRepliesFrom',
                          e.target.value as 'everyone' | 'following' | 'off'
                        )
                      }
                      className="sm:w-48 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171B23] text-xs font-medium text-slate-900 dark:text-white"
                    >
                      <option value="everyone">Everyone</option>
                      <option value="following">People you follow</option>
                      <option value="off">Off</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Blocked Accounts */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ban className="w-4 h-4 text-rose-500" />
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                      Blocked accounts
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 font-mono-nums">
                    {blockedUids.length}
                  </span>
                </div>

                {/* Quick search to block an account */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={blockSearch}
                    onChange={(e) => setBlockSearch(e.target.value)}
                    placeholder="Search someone to block..."
                    className={`${inputClass} pl-10`}
                  />
                </div>

                {blockCandidates.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                    {blockCandidates.map((u) => (
                      <div key={u.uid} className="p-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              @{u.username}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{u.displayName}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyUid === u.uid}
                          onClick={async () => {
                            await handleToggleBlock(u);
                            setBlockSearch('');
                          }}
                          className="px-3 min-h-[32px] rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-semibold shrink-0"
                        >
                          Block
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {blockedLoading ? (
                  <div className="py-6 flex justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                  </div>
                ) : blockedProfiles.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    You have not blocked any accounts. Blocked users cannot message you or interact with your profile.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {blockedProfiles.map((u) => (
                      <div key={u.uid} className="p-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                @{u.username}
                              </span>
                              {u.isVerified && <VerifiedBadge size="xs" />}
                            </div>
                            <p className="text-xs text-slate-500 truncate">{u.displayName}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyUid === u.uid}
                          onClick={() => handleToggleBlock(u)}
                          className="px-3.5 min-h-[34px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-900 dark:text-white shrink-0 disabled:opacity-50"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. APPEARANCE */}
          {section === 'appearance' && (
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Theme &amp; Display
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose how BINGO looks across your device.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    { id: 'light' as const, label: 'Light', desc: 'Bright crisp interface', icon: Sun },
                    { id: 'dark' as const, label: 'Dark', desc: 'Low-light sleek theme', icon: Moon },
                    { id: 'system' as const, label: 'System', desc: 'Match device setting', icon: Monitor },
                  ]
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = prefMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectAppearance(opt.id)}
                      className={`p-4 rounded-2xl border text-left transition-all ${
                        active
                          ? 'border-[#1877F2] bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-[#1877F2]/20'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <Icon className={`w-5 h-5 mb-2 ${active ? 'text-[#1877F2]' : 'text-slate-500'}`} />
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{opt.label}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {(
                [
                  ['notifLikes', 'Likes', 'Notify when someone likes your post or reel'],
                  ['notifComments', 'Comments & Replies', 'Notify on new comments and threaded replies'],
                  ['notifFollows', 'New Followers', 'Notify when someone follows your profile'],
                  ['notifMessages', 'Direct Messages', 'Notify on new chat messages'],
                  ['notifStories', 'Story Interactions', 'Notify on story replies and reactions'],
                  ['notifMentions', 'Mentions & Tags', 'Notify when someone tags @' + profile.username],
                ] as const
              ).map(([key, title, desc]) => {
                const enabled = privateData?.[key] ?? true;
                return (
                  <div key={key} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{title}</p>
                      <p className="text-xs text-slate-500">{desc}</p>
                    </div>
                    <ToggleSwitch label={title} checked={enabled} onChange={() => toggleNotif(key)} />
                  </div>
                );
              })}
            </div>
          )}

          {/* 5. VERIFICATION BADGE */}
          {section === 'verification' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2">
                  <VerifiedBadge size="md" />
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Account Verification
                  </h2>
                </div>
                {profile.isVerified ? (
                  <p className="text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 rounded-xl">
                    Your account is officially verified on BINGO. Your blue verification badge appears beside your username across profiles, posts, comments, messages, and search.
                  </p>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    The blue verification badge confirms an authentic account belonging to a notable creator, public figure, journalist, or brand. Only approved applications reviewed by BINGO administrators receive the badge.
                  </p>
                )}
              </div>

              {!profile.isVerified && (!latestPending || needsMoreInfo) && (
                <form
                  onSubmit={handleSubmitVerification}
                  className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4"
                >
                  <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                    {needsMoreInfo ? 'Provide additional information' : 'Apply for verification'}
                  </h3>
                  {needsMoreInfo?.adminNote && (
                    <p className="text-xs p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
                      Reviewer note: {needsMoreInfo.adminNote}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Full legal name
                      </label>
                      <input
                        value={vFullName}
                        onChange={(e) => setVFullName(e.target.value)}
                        className={inputClass}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Username
                      </label>
                      <input value={`@${profile.username}`} disabled className={`${inputClass} opacity-70`} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Category
                    </label>
                    <select
                      value={vCategory}
                      onChange={(e) => setVCategory(e.target.value)}
                      className={inputClass}
                    >
                      {VERIFICATION_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Why should this account be verified?
                    </label>
                    <textarea
                      value={vReason}
                      onChange={(e) => setVReason(e.target.value)}
                      rows={4}
                      maxLength={1500}
                      placeholder="Describe your public presence, notable work, or official brand..."
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Supporting links (one per line, up to 5)
                    </label>
                    <textarea
                      value={vLinks}
                      onChange={(e) => setVLinks(e.target.value)}
                      rows={2}
                      placeholder="https://press-article.com/..."
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Supporting document (optional)
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1877F2] cursor-pointer">
                        {vUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        Upload document
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="sr-only"
                          onChange={(e) => {
                            const input = e.target;
                            handleUploadDoc(input.files?.[0], () => {
                              input.value = '';
                            });
                          }}
                        />
                      </label>
                    </div>
                    {vDocName && (
                      <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <FileText className="w-3.5 h-3.5" />
                        <span>{vDocName}</span>
                      </div>
                    )}
                    <input
                      value={vDocUrl.startsWith('data:') ? '' : vDocUrl}
                      onChange={(e) => setVDocUrl(e.target.value)}
                      placeholder={
                        vDocUrl.startsWith('data:')
                          ? 'Uploaded document attached'
                          : 'Or paste document URL (https://...)'
                      }
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={vSubmitting || vUploading}
                    className="w-full py-2.5 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    {vSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {needsMoreInfo ? 'Resubmit application' : 'Submit application'}
                  </button>
                </form>
              )}

              {/* Application History */}
              <div className="space-y-3">
                <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                  Application status &amp; history
                </h3>
                {vLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                ) : requests.length === 0 ? (
                  <p className="text-xs text-slate-500">You have not submitted a verification application yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    {requests.map((r) => (
                      <div key={r.id} className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {r.category}
                          </span>
                          <span className="text-xs font-semibold capitalize text-[#1877F2]">
                            {r.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{r.reason}</p>
                        {r.adminNote && (
                          <p className="text-xs text-slate-500 italic">Reviewer note: {r.adminNote}</p>
                        )}
                        <p className="text-[11px] text-slate-400">{formatTimeAgo(r.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 6. SECURITY & LOGIN */}
          {section === 'security' && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#1877F2]" />
                      Email verification
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {firebaseUser?.emailVerified
                        ? `Your email (${firebaseUser.email}) is verified.`
                        : 'Confirm your email address to strengthen account recovery.'}
                    </p>
                  </div>
                  {firebaseUser?.emailVerified ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold shrink-0 w-fit">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={sendingVerify}
                      onClick={handleSendEmailVerification}
                      className="px-4 min-h-[38px] rounded-xl bg-[#1877F2] text-white text-xs font-semibold hover:bg-[#1464D0] shrink-0 disabled:opacity-60"
                    >
                      {sendingVerify ? 'Sending...' : 'Send link'}
                    </button>
                  )}
                </div>

                <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Password</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Receive a secure link to update or reset your password.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={sendingReset}
                    onClick={handlePasswordReset}
                    className="px-4 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 disabled:opacity-60"
                  >
                    {sendingReset ? 'Sending...' : 'Reset password'}
                  </button>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                      Session
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sign out of BINGO on this browser.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-semibold shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Log out
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 7. TERMS, PRIVACY & HELP */}
          {section === 'help' && (
            <div className="space-y-4 text-sm text-slate-600 dark:text-slate-400">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="font-display font-semibold text-slate-900 dark:text-white">
                  Terms of Service
                </h3>
                <p className="text-xs leading-relaxed">
                  BINGO is operated by BETA. By using BINGO you agree to share lawful, respectful content, respect intellectual property rights, and refrain from impersonation, harassment, or spam.
                </p>
              </div>
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="font-display font-semibold text-slate-900 dark:text-white">
                  Privacy Policy
                </h3>
                <p className="text-xs leading-relaxed">
                  Private account details including your email, phone number, notification settings, saved collections, blocked accounts, and direct messages are isolated and accessible only to authorized participants.
                </p>
              </div>
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="font-display font-semibold text-slate-900 dark:text-white">
                  Help &amp; Support
                </h3>
                <p className="text-xs leading-relaxed">
                  Need help with account recovery, verification, or moderation reports? Submit a report directly on any post or profile, or review your verification application status under Settings &amp; Privacy → Verification Badge.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Logout Button */}
      <button
        type="button"
        onClick={() => signOut()}
        className="md:hidden mt-8 w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-rose-200 dark:border-rose-900/60 text-sm font-semibold text-rose-600 dark:text-rose-400"
      >
        <LogOut className="w-4 h-4" />
        Log out
      </button>

      <EditProfileModal
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        user={profile}
        onSaved={() => refreshProfile()}
      />
    </div>
  );
}
