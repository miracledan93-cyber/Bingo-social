import { useEffect, useState } from 'react';
import { initialsFor } from '../../lib/format';

interface AvatarProps {
  src?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  ring?: 'none' | 'unseen' | 'seen';
  className?: string;
}

const SIZE_MAP = {
  xs: { outer: 'w-7 h-7', text: 'text-[10px]' },
  sm: { outer: 'w-9 h-9', text: 'text-xs' },
  md: { outer: 'w-11 h-11', text: 'text-sm' },
  lg: { outer: 'w-16 h-16', text: 'text-lg' },
  xl: { outer: 'w-24 h-24', text: 'text-2xl' },
  '2xl': { outer: 'w-28 h-28 md:w-32 md:h-32', text: 'text-3xl' },
};

export function Avatar({ src, name, size = 'sm', ring = 'none', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const { outer, text } = SIZE_MAP[size];
  const hasImg = Boolean(src && !failed);

  const inner = (
    <div
      className={`${outer} rounded-full overflow-hidden shrink-0 flex items-center justify-center font-display font-semibold bg-gradient-to-br from-slate-200 to-slate-300 text-slate-700 dark:from-slate-700 dark:to-slate-800 dark:text-slate-100 select-none ${
        ring !== 'none' ? 'border-2 border-white dark:border-[#0B0D11]' : ''
      } ${className}`}
    >
      {hasImg ? (
        <img
          src={src}
          alt={name || 'User avatar'}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className={text}>{initialsFor(name)}</span>
      )}
    </div>
  );

  if (ring === 'none') return inner;

  return (
    <div
      className={`p-[2.5px] rounded-full shrink-0 inline-flex items-center justify-center ${
        ring === 'unseen' ? 'story-ring-unseen' : 'story-ring-seen'
      }`}
    >
      {inner}
    </div>
  );
}
