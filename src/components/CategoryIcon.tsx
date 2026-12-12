import { Disc3, Film, Gamepad2, Guitar, Sparkles } from 'lucide-react';
import type { CategoryIconName } from '../types/game';

interface CategoryIconProps {
  name: CategoryIconName;
  className?: string;
}

export function CategoryIcon({ name, className = 'w-5 h-5' }: CategoryIconProps) {
  switch (name) {
    case 'film':
      return <Film className={className} aria-hidden="true" />;
    case 'guitar':
      return <Guitar className={className} aria-hidden="true" />;
    case 'disc':
      return <Disc3 className={className} aria-hidden="true" />;
    case 'gamepad':
      return <Gamepad2 className={className} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    default:
      return <Disc3 className={className} aria-hidden="true" />;
  }
}

export function StudioVinylMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="#1C1722" stroke="rgba(245, 166, 35, 0.35)" />
      <circle cx="20" cy="20" r="13.2" stroke="#F5A623" strokeWidth="1.5" strokeOpacity="0.88" />
      <circle cx="20" cy="20" r="9.4" stroke="#F7F3EB" strokeWidth="1" strokeOpacity="0.24" />
      <circle cx="20" cy="20" r="6.1" stroke="#F5A623" strokeWidth="1.2" strokeOpacity="0.52" />
      <circle cx="20" cy="20" r="3" fill="#F5A623" />
      <path
        d="M27.8 9.2L30.8 12.6"
        stroke="#F5A623"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.7"
      />
    </svg>
  );
}
