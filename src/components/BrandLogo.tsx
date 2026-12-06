import React from 'react';
import { cn } from '../lib/utils';

interface BrandLogoProps {
  className?: string;
  iconOnly?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ className, iconOnly = false, size = 'md' }: BrandLogoProps) {
  const dim = size === 'sm' ? 24 : size === 'lg' ? 36 : 28;
  const textSize = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';

  return (
    <span className={cn('inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none', className)}>
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="ds_shield_stroke" x1="4" y1="3" x2="32" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#14b8a6" />
          </linearGradient>
          <linearGradient id="ds_shield_fill" x1="18" y1="4" x2="18" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0e2942" />
            <stop offset="100%" stopColor="#071324" />
          </linearGradient>
        </defs>
        {/* Outer precision security shield */}
        <path
          d="M18 3L30.5 7.6V17.4C30.5 24.9 25.1 30.8 18 33C10.9 30.8 5.5 24.9 5.5 17.4V7.6L18 3Z"
          fill="url(#ds_shield_fill)"
          stroke="url(#ds_shield_stroke)"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        {/* Neural lattice links inside shield */}
        <path
          d="M12.5 13.5L18 10.5L23.5 13.5M12.5 13.5L18 18.5M23.5 13.5L18 18.5M12.5 13.5V20.5L18 24.8L23.5 20.5V13.5M18 18.5V24.8"
          stroke="#22d3ee"
          strokeOpacity="0.65"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Neural lattice nodes */}
        <circle cx="18" cy="10.5" r="1.8" fill="#22d3ee" />
        <circle cx="12.5" cy="13.5" r="1.6" fill="#38bdf8" />
        <circle cx="23.5" cy="13.5" r="1.6" fill="#38bdf8" />
        <circle cx="18" cy="18.5" r="2.2" fill="#f8fafc" stroke="#06b6d4" strokeWidth="1.1" />
        <circle cx="12.5" cy="20.5" r="1.5" fill="#14b8a6" />
        <circle cx="23.5" cy="20.5" r="1.5" fill="#14b8a6" />
        <circle cx="18" cy="24.8" r="1.8" fill="#22d3ee" />
      </svg>
      {!iconOnly && (
        <span className={cn('font-display font-bold tracking-tight text-white', textSize)}>
          DATASHIELD <span className="text-cyan-400">AI</span>
        </span>
      )}
    </span>
  );
}
