import { useEffect, useState } from 'react';
import { Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './lib/firebase';
import { fetchActiveAds } from './lib/socialService';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import type { AdPlacement, AppRoute, Conversation, NotificationItem } from './types';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { BingoLogoMark } from './components/ui/BingoBrand';
import { AuthScreen } from './components/auth/AuthScreen';
import { AppShell } from './components/layout/AppShell';
import { HomeFeed } from './components/feed/HomeFeed';
import { ExploreView } from './components/explore/ExploreView';
import { ReelsView } from './components/reels/ReelsView';
import { ProfileView } from './components/profile/ProfileView';
import { MessagesView } from './components/messages/MessagesView';
import { NotificationsView } from './components/notifications/NotificationsView';
import { SettingsView } from './components/settings/SettingsView';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { CreateModal, type CreateTab } from './components/create/CreateModal';
import { InterstitialAdModal } from './components/ads/AdUnits';

function BingoApp() {
  const { firebaseUser, profile, authReady, isAdmin, needsOnboarding, signOut } = useAuth();

  const [route, setRoute] = useState<AppRoute>('home');
  const [profileUid, setProfileUid] = useState<string>('');
  const [messagePeerUid, setMessagePeerUid] = useState<string | null>(null);
  const [exploreQuery, setExploreQuery] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createTab, setCreateTab] = useState<CreateTab>('post');
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [interstitialAd, setInterstitialAd] = useState<AdPlacement | null>(null);

  // Sync own UID when profile loads
  useEffect(() => {
    if (profile && !profileUid) setProfileUid(profile.uid);
  }, [profile, profileUid]);

  const isLockedOut = Boolean(profile && !isAdmin && (profile.isDisabled || profile.isSuspended));

  // Real-time notifications listener
  useEffect(() => {
    if (!profile || isLockedOut) {
      setNotifications([]);
      return;
    }
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', profile.uid),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as NotificationItem)
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setNotifications(list);
      },
      () => {}
    );
    return unsub;
  }, [profile?.uid, isLockedOut]);

  // Real-time unread DM indicator
  useEffect(() => {
    if (!profile || isLockedOut) {
      setUnreadMessages(0);
      return;
    }
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', profile.uid),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const count = snap.docs
          .map((d) => d.data() as Conversation)
          .filter(
            (c) =>
              Boolean(c.lastMessageSenderId) &&
              c.lastMessageSenderId !== profile.uid &&
              !(Array.isArray(c.readBy) && c.readBy.includes(profile.uid))
          ).length;
        setUnreadMessages(count);
      },
      () => {}
    );
    return unsub;
  }, [profile?.uid, isLockedOut]);

  // Frequency-controlled interstitial ad check (never fires on arrival, waits >= 12s)
  useEffect(() => {
    if (!profile || isLockedOut) return;
    const timer = window.setTimeout(async () => {
      try {
        const ads = await fetchActiveAds();
        const candidate = ads.find((a) => a.placement === 'interstitial' && a.frequencyPerSession > 0);
        if (!candidate) return;
        const key = `bingo_ad_seen_${candidate.id}`;
        const seen = Number(sessionStorage.getItem(key) || '0');
        if (seen < candidate.frequencyPerSession) {
          sessionStorage.setItem(key, String(seen + 1));
          setInterstitialAd(candidate);
        }
      } catch {
        // ignore
      }
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [profile?.uid, isLockedOut]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-white dark:bg-[#0B0D11]">
        <BingoLogoMark size={44} />
        <Loader2 className="w-5 h-5 animate-spin text-[#1877F2]" />
      </div>
    );
  }

  if (!firebaseUser || needsOnboarding || !profile) {
    return <AuthScreen />;
  }

  if (isLockedOut) {
    const disabled = Boolean(profile.isDisabled);
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-[#FAFAFB] dark:bg-[#0B0D11] text-[#111827] dark:text-[#F3F4F6]">
        <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] dark:border-[#1F2430] bg-white dark:bg-[#12151C] p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">
            {disabled ? 'Account Disabled' : 'Account Suspended'}
          </h1>
          <p className="mt-2 text-sm text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
            {disabled
              ? `Your BINGO account (@${profile.username}) has been disabled by an administrator. You can no longer access the platform while this restriction is active.`
              : `Your BINGO account (@${profile.username}) has been temporarily suspended by an administrator. Please contact support if you believe this is a mistake.`}
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1877F2] hover:bg-[#1565D8] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      </div>
    );
  }

  const openProfile = (uid: string) => {
    setProfileUid(uid);
    setRoute('profile');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const openCreate = (tab: CreateTab = 'post') => {
    setCreateTab(tab);
    setCreateOpen(true);
  };

  const handleNavigate = (next: AppRoute) => {
    if (next === 'profile') {
      setProfileUid(profile.uid);
    }
    if (next === 'explore' && route !== 'explore') {
      setExploreQuery('');
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenNotification = (n: NotificationItem) => {
    if (n.targetType === 'profile') openProfile(n.actorUid);
    else if (n.targetType === 'conversation') {
      setMessagePeerUid(n.actorUid);
      setRoute('messages');
    } else if (n.targetType === 'verification') {
      setRoute('settings');
    } else if (n.targetType === 'reel') {
      setRoute('reels');
    } else {
      setRoute('home');
    }
  };

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  return (
    <AppShell
      route={route}
      onNavigate={handleNavigate}
      onOpenCreate={() => openCreate('post')}
      unreadNotifications={unreadNotifications}
      unreadMessages={route === 'messages' ? 0 : unreadMessages}
    >
      {route === 'home' && (
        <HomeFeed
          refreshSignal={refreshSignal}
          onOpenCreate={openCreate}
          onOpenProfile={openProfile}
          onHashtagClick={(tag) => {
            setExploreQuery(`#${tag}`);
            setRoute('explore');
          }}
        />
      )}

      {route === 'explore' && (
        <ExploreView
          initialQuery={exploreQuery}
          onOpenProfile={openProfile}
          onOpenReels={() => setRoute('reels')}
        />
      )}

      {route === 'reels' && (
        <ReelsView
          refreshSignal={refreshSignal}
          onOpenCreate={() => openCreate('reel')}
          onOpenProfile={openProfile}
        />
      )}

      {route === 'messages' && (
        <MessagesView
          initialPeerUid={messagePeerUid}
          onOpenProfile={openProfile}
        />
      )}

      {route === 'notifications' && (
        <NotificationsView
          items={notifications}
          onOpenItem={handleOpenNotification}
        />
      )}

      {route === 'profile' && (
        <ProfileView
          targetUid={profileUid || profile.uid}
          onStartMessage={(peerUid) => {
            setMessagePeerUid(peerUid);
            setRoute('messages');
          }}
          onOpenSettings={() => setRoute('settings')}
          onOpenProfile={openProfile}
        />
      )}

      {route === 'settings' && <SettingsView />}

      {route === 'admin' && <AdminDashboard />}

      <CreateModal
        open={createOpen}
        initialTab={createTab}
        onClose={() => setCreateOpen(false)}
        onCreated={(kind) => {
          setRefreshSignal((s) => s + 1);
          if (kind === 'reel') setRoute('reels');
          else setRoute('home');
        }}
      />

      {interstitialAd && (
        <InterstitialAdModal ad={interstitialAd} onClose={() => setInterstitialAd(null)} />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BingoApp />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
