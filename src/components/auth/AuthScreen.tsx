import { useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile as updateFirebaseAuthProfile,
} from 'firebase/auth';
import { Camera, Check, Loader2, Moon, Sun, AlertCircle } from 'lucide-react';
import { auth, parseFriendlyError, uploadMediaFile } from '../../lib/firebase';
import { BINGO_ASSETS } from '../../lib/constants';
import {
  checkUsernameAvailable,
  createUserProfileWithHandle,
} from '../../lib/socialService';
import { isValidUsernameFormat, sanitizeUsername } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { BingoWordmark } from '../ui/BingoBrand';
import { Avatar } from '../ui/Avatar';

type AuthMode = 'login' | 'signup' | 'forgot';

export function AuthScreen() {
  const { firebaseUser, needsOnboarding, refreshProfile, theme, toggleTheme, signOut } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Sign-up / onboarding fields
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [photoURL, setPhotoURL] = useState(firebaseUser?.photoURL || '');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');

  useEffect(() => {
    if (needsOnboarding && firebaseUser) {
      setFullName(firebaseUser.displayName || '');
      setPhotoURL(firebaseUser.photoURL || '');
      const suggested = sanitizeUsername(
        (firebaseUser.email || firebaseUser.displayName || 'creator').split('@')[0]
      );
      if (suggested.length >= 3) setUsername(suggested);
    }
  }, [needsOnboarding, firebaseUser]);

  // Debounced live username uniqueness check
  useEffect(() => {
    if (mode !== 'signup' && !needsOnboarding) return;
    const clean = sanitizeUsername(username);
    if (!clean) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsernameFormat(clean)) {
      setUsernameStatus('invalid');
      return;
    }
    let cancelled = false;
    setUsernameStatus('checking');
    const t = window.setTimeout(async () => {
      try {
        const avail = await checkUsernameAvailable(clean, firebaseUser?.uid);
        if (!cancelled) setUsernameStatus(avail ? 'available' : 'taken');
      } catch {
        if (!cancelled) setUsernameStatus('idle');
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [username, mode, needsOnboarding, firebaseUser?.uid]);

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim() || !password) {
      setError('Please enter your email address and password.');
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      showToast('Welcome back to BINGO!', 'success');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleanUsername = sanitizeUsername(username);
    if (!fullName.trim()) return setError('Please enter your full name.');
    if (!isValidUsernameFormat(cleanUsername)) {
      return setError('Username must be 3–30 characters (lowercase letters, numbers, dots, underscores).');
    }
    if (usernameStatus === 'taken') return setError('That username is already taken.');
    if (!email.trim()) return setError('Please enter your email address.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    if (!acceptedTerms) return setError('Please accept the Terms of Service and Privacy Policy.');

    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateFirebaseAuthProfile(cred.user, {
        displayName: fullName.trim(),
        photoURL: photoURL && photoURL.startsWith('http') ? photoURL : undefined,
      }).catch(() => {});
      await sendEmailVerification(cred.user).catch(() => {});
      await createUserProfileWithHandle({
        uid: cred.user.uid,
        email: cred.user.email || email.trim(),
        displayName: fullName.trim(),
        username: cleanUsername,
        phone,
        photoURL,
        acceptedTerms: true,
      });
      await refreshProfile();
      showToast('Your BINGO account is ready!', 'success');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError('');
    const cleanUsername = sanitizeUsername(username);
    if (!fullName.trim()) return setError('Please enter your full name.');
    if (!isValidUsernameFormat(cleanUsername)) {
      return setError('Username must be 3–30 characters (lowercase letters, numbers, dots, underscores).');
    }
    if (usernameStatus === 'taken') return setError('That username is already taken.');
    if (!acceptedTerms) return setError('Please accept the Terms of Service and Privacy Policy.');

    setBusy(true);
    try {
      await createUserProfileWithHandle({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: fullName.trim(),
        username: cleanUsername,
        phone,
        photoURL: photoURL || firebaseUser.photoURL || '',
        acceptedTerms: true,
      });
      await refreshProfile();
      showToast('Welcome to BINGO!', 'success');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim()) return setError('Enter the email address for your account.');
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo('Password reset link sent. Check your inbox and spam folder.');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarUpload = async (file?: File | null) => {
    if (!file) return;
    setUploadingPhoto(true);
    setError('');
    try {
      const url = await uploadMediaFile(file, 'avatars');
      setPhotoURL(url);
      showToast('Profile picture ready', 'success');
    } catch (err) {
      setError(parseFriendlyError(err));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#161A22] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] transition-colors';

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#0B0D11]">
      {/* Left editorial showcase (desktop) */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-slate-900">
        <img
          src={BINGO_ASSETS.authShowcase}
          alt="Friends connecting on a sunlit city rooftop terrace"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20" />
        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 w-full text-white">
          <div className="inline-flex items-center gap-2.5">
            <BingoWordmark size="md" />
          </div>
          <div className="max-w-lg space-y-4">
            <h1 className="font-display text-4xl xl:text-5xl font-bold tracking-tight leading-[1.08] [text-wrap:balance]">
              Bringing the world together, one moment at a time.
            </h1>
            <p className="text-base text-white/80 leading-relaxed">
              Share photo carousels, 24-hour Stories, and vertical Reels. Message friends in real time and discover creators across BETA&apos;s global social network.
            </p>
            <div className="flex items-center gap-3 pt-2 text-xs text-white/70">
              <span>Stories &amp; Highlights</span>
              <span aria-hidden="true">·</span>
              <span>Short-Form Reels</span>
              <span aria-hidden="true">·</span>
              <span>Real-Time Messaging</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right authentication panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col min-h-screen">
        <div className="flex items-center justify-between px-6 py-4">
          <div className="lg:hidden">
            <BingoWordmark size="sm" showSub />
          </div>
          <div className="hidden lg:block text-xs font-medium text-slate-500 dark:text-slate-400">
            BETA Social Network
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>

        <div className="flex-1 flex items-center justify-center px-6 py-8">
          <div className="w-full max-w-[400px] space-y-6">
            {needsOnboarding && firebaseUser ? (
              <form onSubmit={handleOnboardingSubmit} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    Complete your profile
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Choose your unique BINGO username to join the community.
                  </p>
                </div>

                {error && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex items-center gap-4">
                  <div className="relative">
                    <Avatar src={photoURL} name={fullName || firebaseUser.email || 'B'} size="lg" />
                    <label className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#1877F2] text-white flex items-center justify-center cursor-pointer shadow hover:bg-[#1464D0]">
                      {uploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          handleAvatarUpload(f);
                        }}
                      />
                    </label>
                  </div>
                  <div className="flex-1 text-xs text-slate-500 dark:text-slate-400">
                    <p className="font-medium text-slate-700 dark:text-slate-200">{firebaseUser.email}</p>
                    <p className="mt-0.5">Tap camera icon to change photo or keep your Google picture.</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full name
                  </label>
                  <input
                    className={inputClass}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">@</span>
                    <input
                      className={`${inputClass} pl-8 pr-9`}
                      value={username}
                      onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
                      placeholder="alexmorgan"
                      required
                    />
                    {usernameStatus === 'checking' && (
                      <Loader2 className="w-4 h-4 animate-spin text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    )}
                    {usernameStatus === 'available' && (
                      <Check className="w-4 h-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  {usernameStatus === 'taken' && (
                    <p className="text-xs text-rose-500 mt-1">That username is already taken.</p>
                  )}
                  {usernameStatus === 'invalid' && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                      3–30 chars: lowercase letters, numbers, dots, or underscores.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Phone number (optional)
                  </label>
                  <input
                    type="tel"
                    className={inputClass}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 555 000 0000"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 rounded accent-[#1877F2]"
                  />
                  <span>
                    I agree to BINGO&apos;s Terms of Service and Privacy Policy operated by BETA.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy || usernameStatus === 'taken'}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Finish creating account
                </button>

                <button
                  type="button"
                  onClick={() => signOut()}
                  className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Use a different account
                </button>
              </form>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="hidden lg:block mb-4">
                    <BingoWordmark size="lg" showSub />
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {mode === 'login'
                      ? 'Sign in to BINGO'
                      : mode === 'signup'
                        ? 'Create your account'
                        : 'Reset your password'}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {mode === 'login'
                      ? 'Stay connected with friends, Reels, and creators.'
                      : mode === 'signup'
                        ? 'Join BETA’s global community in seconds.'
                        : 'We’ll email you a secure password reset link.'}
                  </p>
                </div>

                {error && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs leading-relaxed">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}
                {info && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs leading-relaxed">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{info}</span>
                  </div>
                )}

                {mode !== 'forgot' && (
                  <>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={busy}
                      className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A22] hover:bg-slate-50 dark:hover:bg-[#1D222D] text-sm font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                        />
                      </svg>
                      Continue with Google to BINGO
                    </button>

                    <div className="flex items-center gap-3 text-xs text-slate-400">
                      <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                      <span>or with email</span>
                      <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                    </div>
                  </>
                )}

                {mode === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-3.5">
                    <input
                      type="email"
                      className={inputClass}
                      placeholder="Email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                    <input
                      type="password"
                      className={inputClass}
                      placeholder="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setInfo('');
                          setMode('forgot');
                        }}
                        className="text-xs font-medium text-[#1877F2] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      Sign in
                    </button>
                  </form>
                )}

                {mode === 'signup' && (
                  <form onSubmit={handleSignUp} className="space-y-3">
                    <input
                      className={inputClass}
                      placeholder="Full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                    <div>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">@</span>
                        <input
                          className={`${inputClass} pl-8 pr-9`}
                          placeholder="Unique username"
                          value={username}
                          onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
                          required
                        />
                        {usernameStatus === 'checking' && (
                          <Loader2 className="w-4 h-4 animate-spin text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                        )}
                        {usernameStatus === 'available' && (
                          <Check className="w-4 h-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />
                        )}
                      </div>
                      {usernameStatus === 'taken' && (
                        <p className="text-xs text-rose-500 mt-1">Username already taken.</p>
                      )}
                    </div>
                    <input
                      type="email"
                      className={inputClass}
                      placeholder="Email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                    <input
                      type="tel"
                      className={inputClass}
                      placeholder="Phone number (optional)"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="password"
                        className={inputClass}
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                      <input
                        type="password"
                        className={inputClass}
                        placeholder="Confirm password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                    </div>
                    <input
                      type="url"
                      className={inputClass}
                      placeholder="Profile picture URL (optional)"
                      value={photoURL}
                      onChange={(e) => setPhotoURL(e.target.value)}
                    />
                    <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 rounded accent-[#1877F2]"
                      />
                      <span>I accept BINGO&apos;s Terms of Service and Privacy Policy (BETA).</span>
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      Create account
                    </button>
                  </form>
                )}

                {mode === 'forgot' && (
                  <form onSubmit={handleForgotPassword} className="space-y-3.5">
                    <input
                      type="email"
                      className={inputClass}
                      placeholder="Email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      Send reset link
                    </button>
                  </form>
                )}

                <div className="pt-2 text-center text-sm text-slate-600 dark:text-slate-400">
                  {mode === 'login' ? (
                    <>
                      New to BINGO?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setInfo('');
                          setMode('signup');
                        }}
                        className="font-semibold text-[#1877F2] hover:underline"
                      >
                        Create an account
                      </button>
                    </>
                  ) : (
                    <>
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setInfo('');
                          setMode('login');
                        }}
                        className="font-semibold text-[#1877F2] hover:underline"
                      >
                        Sign in
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <footer className="px-6 py-4 text-center text-xs text-slate-400 dark:text-slate-500">
          © {new Date().getFullYear()} BETA · BINGO Social Network
        </footer>
      </div>
    </div>
  );
}
