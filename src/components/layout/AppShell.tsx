import type { ReactNode } from 'react';
import {
  Home,
  Search,
  PlusSquare,
  Clapperboard,
  MessageCircle,
  Bell,
  Settings,
  ShieldCheck,
  Sun,
  Moon,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { AppRoute } from '../../types';
import { BingoLogoMark, BingoWordmark, VerifiedBadge } from '../ui/BingoBrand';
import { Avatar } from '../ui/Avatar';

interface AppShellProps {
  route: AppRoute;
  onNavigate: (next: AppRoute) => void;
  onOpenCreate: () => void;
  unreadNotifications: number;
  unreadMessages: number;
  children: ReactNode;
}

export function AppShell({
  route,
  onNavigate,
  onOpenCreate,
  unreadNotifications,
  unreadMessages,
  children,
}: AppShellProps) {
  const { profile, isAdmin, theme, toggleTheme, signOut } = useAuth();

  const desktopItems: {
    id: AppRoute | 'create';
    label: string;
    icon: typeof Home;
    badge?: number;
    onClick: () => void;
  }[] = [
    { id: 'home', label: 'Home', icon: Home, onClick: () => onNavigate('home') },
    { id: 'explore', label: 'Explore', icon: Search, onClick: () => onNavigate('explore') },
    { id: 'reels', label: 'Reels', icon: Clapperboard, onClick: () => onNavigate('reels') },
    {
      id: 'messages',
      label: 'Messages',
      icon: MessageCircle,
      badge: unreadMessages,
      onClick: () => onNavigate('messages'),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications,
      onClick: () => onNavigate('notifications'),
    },
    { id: 'create', label: 'Create', icon: PlusSquare, onClick: onOpenCreate },
  ];

  const isReels = route === 'reels';

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B0D11] text-slate-900 dark:text-slate-100">
      {/* Desktop Left Sidebar Navigation */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-30 w-[72px] xl:w-[244px] flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0B0D11] px-2.5 xl:px-4 py-5">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center justify-center xl:justify-start px-1.5 mb-7 min-h-[44px] text-left"
          aria-label="BINGO Home"
        >
          <span className="xl:hidden">
            <BingoLogoMark size={32} />
          </span>
          <span className="hidden xl:inline-flex">
            <BingoWordmark size="md" showSub />
          </span>
        </button>

        <nav className="flex-1 flex flex-col gap-1" aria-label="Primary navigation">
          {desktopItems.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`group flex items-center justify-center xl:justify-start gap-3.5 px-3 min-h-[44px] rounded-xl text-[15px] transition-colors whitespace-nowrap ${
                  active
                    ? 'font-semibold bg-slate-100 text-slate-900 dark:bg-slate-800/80 dark:text-white'
                    : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40'
                }`}
              >
                <span className="relative flex items-center justify-center shrink-0">
                  <Icon
                    className={`w-[22px] h-[22px] transition-transform duration-150 group-hover:scale-105 ${
                      active ? 'stroke-[2.4] text-[#1877F2]' : 'stroke-[1.9]'
                    }`}
                  />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center font-mono-nums">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className={`group flex items-center justify-center xl:justify-start gap-3.5 px-3 min-h-[44px] rounded-xl text-[15px] transition-colors whitespace-nowrap ${
              route === 'profile'
                ? 'font-semibold bg-slate-100 text-slate-900 dark:bg-slate-800/80 dark:text-white'
                : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40'
            }`}
          >
            <Avatar
              src={profile?.photoURL}
              name={profile?.displayName}
              size="xs"
              className={route === 'profile' ? 'ring-2 ring-[#1877F2]' : ''}
            />
            <span className="hidden xl:inline-flex items-center gap-1.5 truncate">
              <span className="truncate">Profile</span>
              {profile?.isVerified && <VerifiedBadge size="xs" />}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`group flex items-center justify-center xl:justify-start gap-3.5 px-3 min-h-[44px] rounded-xl text-[15px] transition-colors whitespace-nowrap ${
                route === 'admin'
                  ? 'font-semibold bg-blue-50 text-[#1877F2] dark:bg-blue-950/40 dark:text-blue-400'
                  : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40'
              }`}
            >
              <ShieldCheck className="w-[22px] h-[22px] stroke-[1.9] shrink-0" />
              <span className="hidden xl:inline">Admin</span>
            </button>
          )}
        </nav>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-col gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center justify-center xl:justify-start gap-3.5 px-3 min-h-[42px] rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/40 transition-colors whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5 shrink-0" /> : <Moon className="w-5 h-5 shrink-0" />}
            <span className="hidden xl:inline">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className={`flex items-center justify-center xl:justify-start gap-3.5 px-3 min-h-[42px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
              route === 'settings'
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800/80 dark:text-white'
                : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/40'
            }`}
          >
            <Settings className="w-5 h-5 shrink-0" />
            <span className="hidden xl:inline">Settings</span>
          </button>
          <button
            type="button"
            onClick={() => signOut()}
            className="flex items-center justify-center xl:justify-start gap-3.5 px-3 min-h-[42px] rounded-xl text-sm font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50/70 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span className="hidden xl:inline">Log out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar (52px — combined with 56px bottom nav stays <= 15% cap) */}
      {!isReels && (
        <header className="md:hidden sticky top-0 z-30 h-[52px] px-4 flex items-center justify-between bg-white/92 dark:bg-[#0B0D11]/92 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <BingoWordmark size="sm" />
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              aria-label="Notifications"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
            >
              <Bell className={`w-5 h-5 ${route === 'notifications' ? 'text-[#1877F2]' : ''}`} />
              {unreadNotifications > 0 && (
                <span className="absolute top-2 right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center font-mono-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              aria-label="Direct messages"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
            >
              <MessageCircle className={`w-5 h-5 ${route === 'messages' ? 'text-[#1877F2]' : ''}`} />
              {unreadMessages > 0 && (
                <span className="absolute top-2 right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center font-mono-nums">
                  {unreadMessages > 9 ? '9+' : unreadMessages}
                </span>
              )}
            </button>
          </div>
        </header>
      )}

      {/* Main Content Canvas */}
      <main
        className={`md:pl-[72px] xl:pl-[244px] ${
          isReels ? 'pb-14 md:pb-0' : 'pb-[68px] md:pb-10'
        } min-h-screen`}
      >
        {children}
      </main>

      {/* Mobile Fixed Bottom Navigation (56px, 5 balanced thumb targets) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[56px] pb-safe grid grid-cols-5 items-center bg-white/95 dark:bg-[#0B0D11]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
      >
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-label="Home"
          className="h-full flex flex-col items-center justify-center"
        >
          <Home className={`w-[22px] h-[22px] ${route === 'home' ? 'text-[#1877F2] stroke-[2.4]' : 'text-slate-600 dark:text-slate-300'}`} />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('explore')}
          aria-label="Explore"
          className="h-full flex flex-col items-center justify-center"
        >
          <Search className={`w-[22px] h-[22px] ${route === 'explore' ? 'text-[#1877F2] stroke-[2.4]' : 'text-slate-600 dark:text-slate-300'}`} />
        </button>
        <button
          type="button"
          onClick={onOpenCreate}
          aria-label="Create"
          className="h-full flex flex-col items-center justify-center"
        >
          <PlusSquare className="w-[24px] h-[24px] text-slate-900 dark:text-white" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('reels')}
          aria-label="Reels"
          className="h-full flex flex-col items-center justify-center"
        >
          <Clapperboard className={`w-[22px] h-[22px] ${route === 'reels' ? 'text-[#1877F2] stroke-[2.4]' : 'text-slate-600 dark:text-slate-300'}`} />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          aria-label="Profile"
          className="h-full flex flex-col items-center justify-center"
        >
          <Avatar
            src={profile?.photoURL}
            name={profile?.displayName}
            size="xs"
            className={route === 'profile' ? 'ring-2 ring-[#1877F2]' : ''}
          />
        </button>
      </nav>
    </div>
  );
}
