import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { ADMIN_EMAIL } from '../lib/constants';
import type { UserPrivate, UserProfile } from '../types';

export type ThemeMode = 'light' | 'dark';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  privateData: UserPrivate | null;
  authReady: boolean;
  isAdmin: boolean;
  needsOnboarding: boolean;
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  profile: null,
  privateData: null,
  authReady: false,
  isAdmin: false,
  needsOnboarding: false,
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  refreshProfile: async () => {},
  signOut: async () => {},
});

const THEME_KEY = 'bingo_theme_mode';

function applyThemeClass(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateData, setPrivateData] = useState<UserPrivate | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    applyThemeClass(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      applyThemeClass(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setPrivateData(null);
        setIsAdmin(false);
        setProfileLoaded(true);
        setAuthReady(true);
        return;
      }

      setProfileLoaded(false);
      // Verify admin strictly via verified email or /admins/{uid} doc
      let adminFlag =
        user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() && Boolean(user.emailVerified);
      if (!adminFlag) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          adminFlag = adminSnap.exists();
        } catch {
          adminFlag = false;
        }
      }
      setIsAdmin(adminFlag);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Subscribe to own public profile + private settings in real time
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        setProfile(snap.exists() ? (snap.data() as UserProfile) : null);
        setProfileLoaded(true);
      },
      () => {
        setProfile(null);
        setProfileLoaded(true);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users_private', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserPrivate;
          setPrivateData(data);
        } else {
          setPrivateData(null);
        }
      },
      () => setPrivateData(null)
    );

    return () => {
      unsubUser();
      unsubPrivate();
    };
  }, [firebaseUser]);

  const refreshProfile = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
      setProfile(snap.exists() ? (snap.data() as UserProfile) : null);
    } catch {
      // ignore
    }
  }, [firebaseUser]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setProfile(null);
    setPrivateData(null);
    setIsAdmin(false);
  }, []);

  const needsOnboarding = Boolean(firebaseUser && profileLoaded && !profile);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        privateData,
        authReady: authReady && (!firebaseUser || profileLoaded),
        isAdmin,
        needsOnboarding,
        theme,
        setTheme,
        toggleTheme,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
