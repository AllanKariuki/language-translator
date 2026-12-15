import type { ReactNode } from 'react';

function Svg({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const LogoIcon = ({ size = 20 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M4 5h8" />
    <path d="M8 3v2" />
    <path d="M5 9c1.5 3 4 5 7 6" />
    <path d="M11 5c-1 4-3.5 7.5-7 10" />
    <path d="M13 21l4-9 4 9" />
    <path d="M14.5 18h5" />
  </Svg>
);
export const ArrowRightIcon = () => (
  <Svg size={18}>
    <path d="M5 12h14" />
    <path d="M13 6l6 6-6 6" />
  </Svg>
);
export const CheckIcon = () => (
  <Svg size={16}>
    <path d="M20 6L9 17l-5-5" />
  </Svg>
);
export const BackIcon = () => (
  <Svg size={20}>
    <path d="M15 6l-6 6 6 6" />
  </Svg>
);
export const ChevronDownIcon = () => (
  <Svg size={18}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
);
export const SwapIcon = () => (
  <Svg size={20}>
    <path d="M4 8h15" />
    <path d="M15 4l4 4-4 4" />
    <path d="M20 16H5" />
    <path d="M9 12l-4 4 4 4" />
  </Svg>
);
export const CopyIcon = () => (
  <Svg size={14}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </Svg>
);
export const ThumbUpIcon = () => (
  <Svg size={20}>
    <path d="M7 10v11H4V10z" />
    <path d="M7 10l4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 18.2 21H7" />
  </Svg>
);
export const ThumbDownIcon = () => (
  <Svg size={20}>
    <path d="M17 14V3h3v11z" />
    <path d="M17 14l-4 8a3 3 0 0 1-3-3v-4H4.5a2 2 0 0 1-2-2.3l1.3-8A2 2 0 0 1 5.8 3H17" />
  </Svg>
);
export const CloseIcon = () => (
  <Svg size={18}>
    <path d="M6 6l12 12" />
    <path d="M18 6L6 18" />
  </Svg>
);
export const SearchIcon = () => (
  <Svg size={18}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </Svg>
);
export const CheckCircleIcon = ({ filled, onDark }: { filled: boolean; onDark?: boolean }) =>
  filled ? (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" fill={onDark ? '#fff' : '#0a0a0a'} />
      <path
        d="M7 12.5l3 3 7-7"
        fill="none"
        stroke={onDark ? '#0a0a0a' : '#fff'}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#767676"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M8 12.5l2.5 2.5 5.5-5.5" />
    </svg>
  );
