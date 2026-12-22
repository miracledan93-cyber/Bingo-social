import { useEffect, useState } from 'react';
import {
  Clapperboard,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { parseFriendlyError, uploadMediaFile } from '../../lib/firebase';
import { createPost, createReel, createStory } from '../../lib/socialService';
import { STORY_GRADIENTS } from '../../lib/constants';
import type { PostType } from '../../types';
import { Modal } from '../ui/Modal';

export type CreateTab = 'post' | 'reel' | 'story';

interface CreateModalProps {
  open: boolean;
  initialTab?: CreateTab;
  onClose: () => void;
  onCreated: (kind: CreateTab) => void;
}

interface MediaDraft {
  url: string;
  type: 'image' | 'video';
}

export function CreateModal({ open, initialTab = 'post', onClose, onCreated }: CreateModalProps) {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<CreateTab>(initialTab);
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  // Post fields
  const [mediaDrafts, setMediaDrafts] = useState<MediaDraft[]>([]);
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [mediaTypeChoice, setMediaTypeChoice] = useState<'image' | 'video'>('image');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'followers'>('public');

  // Reel fields
  const [reelVideoUrl, setReelVideoUrl] = useState('');
  const [reelCoverUrl, setReelCoverUrl] = useState('');
  const [reelCaption, setReelCaption] = useState('');
  const [reelDescription, setReelDescription] = useState('');
  const [reelAudio, setReelAudio] = useState('');

  // Story fields
  const [storyMode, setStoryMode] = useState<'media' | 'text'>('media');
  const [storyMediaUrl, setStoryMediaUrl] = useState('');
  const [storyMediaType, setStoryMediaType] = useState<'image' | 'video'>('image');
  const [storyGradient, setStoryGradient] = useState(STORY_GRADIENTS[0].value);
  const [storyOverlayText, setStoryOverlayText] = useState('');
  const [storyCaption, setStoryCaption] = useState('');
  const [storyMusic, setStoryMusic] = useState('');
  const [storySticker, setStorySticker] = useState('');

  const resetAll = () => {
    setMediaDrafts([]);
    setMediaUrlInput('');
    setCaption('');
    setLocation('');
    setReelVideoUrl('');
    setReelCoverUrl('');
    setReelCaption('');
    setReelDescription('');
    setReelAudio('');
    setStoryMediaUrl('');
    setStoryOverlayText('');
    setStoryCaption('');
    setStoryMusic('');
    setStorySticker('');
    setUploadPct(null);
  };

  const handleFileUpload = async (
    file: File | undefined | null,
    folder: string,
    onDone: (url: string, isVideo: boolean) => void
  ) => {
    if (!file) return;
    setUploadPct(1);
    try {
      const url = await uploadMediaFile(file, folder, (p) => setUploadPct(p));
      onDone(url, file.type.startsWith('video/'));
      showToast('Media uploaded', 'success');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setUploadPct(null);
    }
  };

  const addMediaUrlDraft = () => {
    const trimmed = mediaUrlInput.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://') && !trimmed.startsWith('/src/assets/')) {
      showToast('Enter a valid https:// media URL', 'error');
      return;
    }
    if (mediaDrafts.length >= 10) {
      showToast('Up to 10 slides per carousel post', 'error');
      return;
    }
    setMediaDrafts((prev) => [...prev, { url: trimmed, type: mediaTypeChoice }]);
    setMediaUrlInput('');
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (mediaDrafts.length === 0 && !caption.trim()) {
      showToast('Add a photo, video, or write a caption first.', 'error');
      return;
    }
    setBusy(true);
    try {
      let postType: PostType = 'text';
      if (mediaDrafts.length > 1) postType = 'carousel';
      else if (mediaDrafts.length === 1) postType = mediaDrafts[0].type === 'video' ? 'video' : 'image';

      await createPost({
        author: profile,
        postType,
        mediaUrls: mediaDrafts.map((m) => m.url),
        mediaTypes: mediaDrafts.map((m) => m.type),
        caption,
        location,
        visibility,
      });
      showToast('Post published!', 'success');
      resetAll();
      onCreated('post');
      onClose();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishReel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!reelVideoUrl.trim()) {
      showToast('Upload a video or provide a video URL for your Reel.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createReel({
        author: profile,
        videoUrl: reelVideoUrl.trim(),
        coverUrl: reelCoverUrl.trim(),
        caption: reelCaption,
        description: reelDescription,
        audioName: reelAudio.trim() || undefined,
      });
      showToast('Reel published!', 'success');
      resetAll();
      onCreated('reel');
      onClose();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (storyMode === 'media' && !storyMediaUrl.trim()) {
      showToast('Add a photo or video, or switch to Text Story.', 'error');
      return;
    }
    if (storyMode === 'text' && !storyOverlayText.trim()) {
      showToast('Write text for your story.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createStory({
        author: profile,
        mediaType: storyMode === 'text' ? 'text' : storyMediaType,
        mediaUrl: storyMode === 'media' ? storyMediaUrl.trim() : '',
        bgGradient: storyMode === 'text' ? storyGradient : '',
        overlayText: storyOverlayText.trim(),
        caption: storyCaption.trim(),
        musicLabel: storyMusic.trim(),
        stickerText: storySticker.trim(),
      });
      showToast('Story published for 24 hours!', 'success');
      resetAll();
      onCreated('story');
      onClose();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-[#171B23] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2]';

  return (
    <Modal open={open} onClose={onClose} title="Create" maxWidthClass="max-w-xl">
      <div className="space-y-5">
        {/* Segmented Tab Switch */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#1B202A]">
          {[
            { id: 'post' as const, label: 'Post', icon: ImageIcon },
            { id: 'reel' as const, label: 'Reel', icon: Clapperboard },
            { id: 'story' as const, label: 'Story', icon: Sparkles },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#0E1117] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        {uploadPct !== null && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Uploading media...</span>
              <span className="font-mono-nums">{uploadPct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-[#1877F2] transition-all" style={{ width: `${uploadPct}%` }} />
            </div>
          </div>
        )}

        {/* POST FORM */}
        {tab === 'post' && (
          <form onSubmit={handlePublishPost} className="space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Photos or Video ({mediaDrafts.length}/10)
                </span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-[#1877F2] text-xs font-semibold cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-950/70">
                  <Upload className="w-3.5 h-3.5" />
                  Upload file
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      handleFileUpload(f, 'posts', (url, isVideo) => {
                        const kind: 'image' | 'video' = isVideo ? 'video' : 'image';
                        setMediaDrafts((prev) => [...prev, { url, type: kind }].slice(0, 10));
                      });
                    }}
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  value={mediaUrlInput}
                  onChange={(e) => setMediaUrlInput(e.target.value)}
                  placeholder="Or paste an image/video https:// URL"
                  className={`${inputClass} flex-1`}
                />
                <select
                  value={mediaTypeChoice}
                  onChange={(e) => setMediaTypeChoice(e.target.value as 'image' | 'video')}
                  className="px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171B23] text-xs"
                >
                  <option value="image">Photo</option>
                  <option value="video">Video</option>
                </select>
                <button
                  type="button"
                  onClick={addMediaUrlDraft}
                  aria-label="Add media slide"
                  className="px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>

              {mediaDrafts.length > 0 && (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {mediaDrafts.map((m, i) => (
                    <div key={`${m.url}_${i}`} className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
                      {m.type === 'video' ? (
                        <video src={m.url} className="w-full h-full object-cover" />
                      ) : (
                        <img src={m.url} alt="" className="w-full h-full object-cover" />
                      )}
                      <button
                        type="button"
                        onClick={() => setMediaDrafts((prev) => prev.filter((_, idx) => idx !== i))}
                        aria-label="Remove slide"
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-[9px] text-white font-mono-nums">
                        {i + 1}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={3}
              maxLength={2200}
              placeholder="Write a caption, add #hashtags or @tag friends..."
              className={inputClass}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={120}
                placeholder="Add location (optional)"
                className={inputClass}
              />
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'followers')}
                className={inputClass}
              >
                <option value="public">Public audience</option>
                <option value="followers">Followers only</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={busy || uploadPct !== null}
              className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mediaDrafts.length > 1 ? `Share carousel (${mediaDrafts.length} slides)` : 'Share post'}
            </button>
          </form>
        )}

        {/* REEL FORM */}
        {tab === 'reel' && (
          <form onSubmit={handlePublishReel} className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Short Vertical Video
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-[#1877F2] text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload video
                <input
                  type="file"
                  accept="video/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    handleFileUpload(f, 'reels', (url) => setReelVideoUrl(url));
                  }}
                />
              </label>
            </div>
            <input
              value={reelVideoUrl}
              onChange={(e) => setReelVideoUrl(e.target.value)}
              placeholder="Video URL (https://...mp4 or uploaded above)"
              className={inputClass}
              required
            />
            <input
              value={reelCoverUrl}
              onChange={(e) => setReelCoverUrl(e.target.value)}
              placeholder="Cover image URL (optional)"
              className={inputClass}
            />
            <input
              value={reelCaption}
              onChange={(e) => setReelCaption(e.target.value)}
              placeholder="Reel headline / caption with #hashtags"
              maxLength={1000}
              className={inputClass}
              required
            />
            <textarea
              value={reelDescription}
              onChange={(e) => setReelDescription(e.target.value)}
              rows={2}
              maxLength={2200}
              placeholder="Description & @tags (optional)"
              className={inputClass}
            />
            <input
              value={reelAudio}
              onChange={(e) => setReelAudio(e.target.value)}
              maxLength={120}
              placeholder="Audio title (defaults to Original audio)"
              className={inputClass}
            />
            <button
              type="submit"
              disabled={busy || uploadPct !== null}
              className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Publish reel
            </button>
          </form>
        )}

        {/* STORY FORM */}
        {tab === 'story' && (
          <form onSubmit={handlePublishStory} className="space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStoryMode('media')}
                className={`flex-1 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  storyMode === 'media'
                    ? 'border-[#1877F2] bg-blue-50/70 text-[#1877F2] dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Photo / Video
              </button>
              <button
                type="button"
                onClick={() => setStoryMode('text')}
                className={`flex-1 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  storyMode === 'text'
                    ? 'border-[#1877F2] bg-blue-50/70 text-[#1877F2] dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                Text Story
              </button>
            </div>

            {storyMode === 'media' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Expires automatically after 24 hours</span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-[#1877F2] text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload
                    <input
                      type="file"
                      accept="image/*,video/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        handleFileUpload(f, 'stories', (url, isVideo) => {
                          setStoryMediaUrl(url);
                          setStoryMediaType(isVideo ? 'video' : 'image');
                        });
                      }}
                    />
                  </label>
                </div>
                <div className="flex gap-2">
                  <input
                    value={storyMediaUrl}
                    onChange={(e) => setStoryMediaUrl(e.target.value)}
                    placeholder="Or paste photo/video https:// URL"
                    className={`${inputClass} flex-1`}
                  />
                  <select
                    value={storyMediaType}
                    onChange={(e) => setStoryMediaType(e.target.value as 'image' | 'video')}
                    className="px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171B23] text-xs"
                  >
                    <option value="image">Photo</option>
                    <option value="video">Video</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div
                  className="h-36 rounded-2xl p-5 flex items-center justify-center text-center text-white font-display font-bold text-xl"
                  style={{ background: storyGradient }}
                >
                  {storyOverlayText || 'Your story text appears here'}
                </div>
                <div className="flex gap-2">
                  {STORY_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setStoryGradient(g.value)}
                      aria-label={g.label}
                      className={`w-8 h-8 rounded-full border-2 ${
                        storyGradient === g.value ? 'border-[#1877F2] scale-110' : 'border-transparent'
                      }`}
                      style={{ background: g.value }}
                    />
                  ))}
                </div>
              </div>
            )}

            <input
              value={storyOverlayText}
              onChange={(e) => setStoryOverlayText(e.target.value)}
              maxLength={280}
              placeholder="On-screen story text (optional)"
              className={inputClass}
            />
            <input
              value={storyCaption}
              onChange={(e) => setStoryCaption(e.target.value)}
              maxLength={500}
              placeholder="Caption (optional)"
              className={inputClass}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={storyMusic}
                onChange={(e) => setStoryMusic(e.target.value)}
                maxLength={120}
                placeholder="Music label (optional)"
                className={inputClass}
              />
              <input
                value={storySticker}
                onChange={(e) => setStorySticker(e.target.value)}
                maxLength={80}
                placeholder="Sticker text (optional)"
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={busy || uploadPct !== null}
              className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#1464D0] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Share story
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
}
