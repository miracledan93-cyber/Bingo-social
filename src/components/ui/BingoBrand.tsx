import { memo } from 'react';

export function BingoLogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="url(#bingoMarkGrad)" />
      {/* Interlocking geometric B / globe spark motif */}
      <path
        d="M13 11H21.5C24.8137 11 27.5 13.4624 27.5 16.5C27.5 18.2345 26.6203 19.7815 25.245 20.7885C27.1438 21.6789 28.45 23.5916 28.45 25.8C28.45 28.948 25.8256 31.5 22.588 31.5H13V11Z"
        stroke="white"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path d="M13 20.8H22.2" stroke="white" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="29.5" cy="10.5" r="2.5" fill="white" />
      <defs>
        <linearGradient id="bingoMarkGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1877F2" />
          <stop offset="0.6" stopColor="#4F46E5" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function BingoWordmark({
  size = 'md',
  showSub = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  showSub?: boolean;
}) {
  const textClass =
    size === 'lg' ? 'text-3xl tracking-tight' : size === 'sm' ? 'text-lg tracking-tight' : 'text-xl tracking-tight';
  const markSize = size === 'lg' ? 38 : size === 'sm' ? 28 : 32;

  return (
    <div className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <BingoLogoMark size={markSize} />
      <div className="flex flex-col leading-none">
        <span className={`font-display font-extrabold text-slate-900 dark:text-white ${textClass}`}>
          BINGO
        </span>
        {showSub && (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 tracking-wide">
            by BETA
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Authentic Facebook-style circular blue verified badge with crisp white checkmark.
 * Displayed strictly for accounts with admin-approved isVerified === true.
 */
export const VerifiedBadge = memo(function VerifiedBadge({
  size = 'sm',
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const px = size === 'xs' ? 13 : size === 'sm' ? 15 : size === 'md' ? 18 : 22;
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 align-middle ${className}`}
      role="img"
      aria-label="Verified account"
    >
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path
        d="M7.5 12.2L10.4 15.1L16.7 8.8"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
});
