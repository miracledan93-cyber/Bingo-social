import { useEffect, useState } from 'react';
import { AlertCircle, Camera, Loader2, Trash2, Upload } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { parseFriendlyError, uploadMediaFile } from '../../lib/firebase';
import { updateUserProfile } from '../../lib/socialService';
import { sanitizeUsername } from '../../lib/format';
import type { UserProfile } from '../../types';
import { Modal } from '../ui/Modal';
import { Avatar } from '../ui/Avatar';

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  onSaved: (updated: UserProfile) => void;
}

export function EditProfileModal({ open, onClose, user, onSaved }: EditProfileModalProps) {
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState(user.displayName);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio || '');
  const [website, setWebsite] = useState(user.website || '');
  const [photoURL, setPhotoURL] = useState(user.photoURL || '');
  const [bannerURL, setBannerURL] = useState(user.bannerURL || '');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setDisplayName(user.displayName);
    setUsername(user.username);
    setBio(user.bio || '');
    setWebsite(user.website || '');
    setPhotoURL(user.photoURL || '');
    setBannerURL(user.bannerURL || '');
    setFormError('');
    setUploading(null);
  }, [open, user]);

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(kind);
    setFormError('');
    try {
      const url = await uploadMediaFile(file, kind === 'avatar' ? 'avatars' : 'banners');
      if (kind === 'avatar') setPhotoURL(url);
      else setBannerURL(url);
      showToast(
        `${kind === 'avatar' ? 'Profile picture' : 'Banner'} ready — tap Save profile to apply`,
        'success'
      );
    } catch (err) {
      const msg = parseFriendlyError(err);
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setUploading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!displayName.trim()) {
      setFormError('Full name is required.');
      return;
    }
    setBusy(true);
    try {
      const updated = await updateUserProfile(user, {
        displayName,
        username,
        bio,
        website,
        photoURL,
        bannerURL,
      });
      onSaved(updated);
      showToast('Profile updated!', 'success');
      onClose();
    } catch (err) {
      const msg = parseFriendlyError(err);
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#171B23] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2]';

  return (
    <Modal open={open} onClose={onClose} title="Edit profile" maxWidthClass="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {/* Banner Preview */}
        <div className="relative h-32 rounded-xl overflow-hidden bg-gradient-to-r from-[#0F172A] via-[#1877F2] to-indigo-600">
          {bannerURL && (
            <img
              src={bannerURL}
              alt="Profile banner"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent pointer-events-none" />
          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2">
            {bannerURL && (
              <button
                type="button"
                onClick={() => setBannerURL('')}
                aria-label="Remove banner"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/65 hover:bg-black/80 text-white text-xs font-medium cursor-pointer backdrop-blur-sm transition-colors">
              {uploading === 'banner' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {uploading === 'banner' ? 'Optimizing...' : 'Change banner'}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleUpload(e, 'banner')}
              />
            </label>
          </div>
        </div>

        {/* Avatar Preview */}
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <Avatar src={photoURL} name={displayName} size="lg" />
            <label className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#1877F2] hover:bg-[#1464D0] text-white flex items-center justify-center cursor-pointer shadow transition-colors">
              {uploading === 'avatar' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleUpload(e, 'avatar')}
              />
            </label>
          </div>
          <div className="flex-1 space-y-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Profile photo &amp; cover banner
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Upload any JPG, PNG, or WebP photo directly from your device — automatically optimized for fast loading.
            </p>
            {photoURL && (
              <button
                type="button"
                onClick={() => setPhotoURL('')}
                className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
              >
                Remove profile photo
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Full name
            </label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Username
            </label>
            <input
              value={username}
              onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
              maxLength={30}
              required
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Bio
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            maxLength={300}
            placeholder="Tell the world what you create..."
            className={inputClass}
          />
          <p className="text-[11px] text-slate-400 text-right mt-0.5 font-mono-nums">
            {bio.length}/300
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Website
          </label>
          <input
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            maxLength={200}
            placeholder="https://yoursite.com"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Avatar URL (optional)
            </label>
            <input
              value={photoURL.startsWith('data:') ? '' : photoURL}
              onChange={(e) => setPhotoURL(e.target.value)}
              placeholder={photoURL.startsWith('data:') ? 'Uploaded image selected' : 'https://...'}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Banner URL (optional)
            </label>
            <input
              value={bannerURL.startsWith('data:') ? '' : bannerURL}
              onChange={(e) => setBannerURL(e.target.value)}
              placeholder={bannerURL.startsWith('data:') ? 'Uploaded banner selected' : 'https://...'}
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || uploading !== null}
            className="px-5 py-2 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 inline-flex items-center gap-2"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Save profile
          </button>
        </div>
      </form>
    </Modal>
  );
}
