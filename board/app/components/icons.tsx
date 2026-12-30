// Small stroke icons shared by the board's components. Decorative: hidden from
// assistive tech, coloured by the surrounding text.

import type { ReactNode } from 'react';

interface IconProps {
  /** Width and height, in pixels. */
  size?: number;
  strokeWidth?: number;
  className?: string;
}

function Icon({
  size = 14,
  strokeWidth = 2,
  className,
  name,
  children,
}: IconProps & { name: string; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon={name}
      className={`shrink-0 ${className ?? ''}`}
    >
      {children}
    </svg>
  );
}

export function LockIcon({ strokeWidth = 2.4, ...props }: IconProps) {
  return (
    <Icon name="lock" strokeWidth={strokeWidth} {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </Icon>
  );
}

export function CheckIcon({ strokeWidth = 2.6, ...props }: IconProps) {
  return (
    <Icon name="check" strokeWidth={strokeWidth} {...props}>
      <path d="M5 12l5 5L20 7" />
    </Icon>
  );
}

export function ArrowIcon({ strokeWidth = 3, ...props }: IconProps) {
  return (
    <Icon name="arrow" strokeWidth={strokeWidth} {...props}>
      <path d="M7 17L17 7M8 7h9v9" />
    </Icon>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <Icon name="link" {...props}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </Icon>
  );
}
