import { useEffect, useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { recordAdMetric } from '../../lib/socialService';
import type { AdPlacement } from '../../types';
import { MediaImage } from '../ui/MediaImage';

export function SponsoredFeedCard({ ad }: { ad: AdPlacement }) {
  const counted = useRef(false);

  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    recordAdMetric(ad.id, 'impressionsCount');
  }, [ad.id]);

  const handleClick = () => {
    recordAdMetric(ad.id, 'clicksCount');
  };

  return (
    <article className="border-b border-slate-200 dark:border-slate-800/90 py-4">
      <div className="flex items-center justify-between px-4 md:px-0 mb-3">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
            {ad.advertiserName}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sponsored · {ad.providerLabel}
          </p>
        </div>
      </div>

      {ad.imageUrl && (
        <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-900 md:rounded-xl overflow-hidden mb-3">
          <MediaImage src={ad.imageUrl} alt={ad.headline} fallbackLabel={ad.advertiserName} />
        </div>
      )}

      <div className="px-4 md:px-0 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {ad.headline}
          </h3>
          {ad.description && (
            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-0.5">
              {ad.description}
            </p>
          )}
        </div>
        {ad.ctaUrl && (
          <a
            href={ad.ctaUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={handleClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1877F2] text-white text-xs font-semibold hover:bg-[#1464D0] transition-colors shrink-0 whitespace-nowrap"
          >
            <span>{ad.ctaLabel || 'Learn more'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </article>
  );
}

export function BannerAdCard({ ad }: { ad: AdPlacement }) {
  const counted = useRef(false);

  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    recordAdMetric(ad.id, 'impressionsCount');
  }, [ad.id]);

  return (
    <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#13161C] space-y-2.5">
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span className="font-medium">{ad.advertiserName}</span>
        <span>Sponsored · {ad.providerLabel}</span>
      </div>
      {ad.imageUrl && (
        <div className="aspect-[16/9] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800">
          <MediaImage src={ad.imageUrl} alt={ad.headline} />
        </div>
      )}
      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">{ad.headline}</p>
      {ad.description && (
        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{ad.description}</p>
      )}
      {ad.ctaUrl && (
        <a
          href={ad.ctaUrl}
          target="_blank"
          rel="noopener noreferrer sponsored"
          onClick={() => recordAdMetric(ad.id, 'clicksCount')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1877F2] hover:underline"
        >
          <span>{ad.ctaLabel || 'Learn more'}</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
}

export function InterstitialAdModal({
  ad,
  onClose,
}: {
  ad: AdPlacement;
  onClose: () => void;
}) {
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    recordAdMetric(ad.id, 'impressionsCount');
  }, [ad.id]);

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Sponsored by ${ad.advertiserName}`}
    >
      <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Sponsored by {ad.advertiserName} · {ad.providerLabel}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ad"
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {ad.imageUrl && (
          <div className="aspect-[16/10] w-full bg-slate-100 dark:bg-slate-900">
            <MediaImage src={ad.imageUrl} alt={ad.headline} />
          </div>
        )}
        <div className="p-5 space-y-3">
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            {ad.headline}
          </h3>
          {ad.description && (
            <p className="text-sm text-slate-600 dark:text-slate-400">{ad.description}</p>
          )}
          <div className="flex items-center gap-2 pt-1">
            {ad.ctaUrl && (
              <a
                href={ad.ctaUrl}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={() => {
                  recordAdMetric(ad.id, 'clicksCount');
                  onClose();
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold text-center hover:bg-[#1464D0]"
              >
                {ad.ctaLabel || 'Learn more'}
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
