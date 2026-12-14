import React from 'react';

export const SaraLogo: React.FC<{ size?: number }> = ({ size = 34 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="saraRingGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00E5FF" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
        <radialGradient id="saraCoreGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E0F7FF" />
          <stop offset="55%" stopColor="#00E5FF" />
          <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.1" />
        </radialGradient>
      </defs>
      <circle cx="20" cy="20" r="17.5" stroke="url(#saraRingGrad)" strokeWidth="1.6" strokeDasharray="6 3" />
      <circle cx="20" cy="20" r="12.5" stroke="url(#saraRingGrad)" strokeWidth="1.4" opacity="0.85" />
      <path
        d="M20 5.5L23.5 16.5L34.5 20L23.5 23.5L20 34.5L16.5 23.5L5.5 20L16.5 16.5L20 5.5Z"
        stroke="#38BDF8"
        strokeWidth="1.2"
        fill="url(#saraCoreGrad)"
        fillOpacity="0.35"
      />
      <circle cx="20" cy="20" r="4.5" fill="url(#saraCoreGrad)" />
    </svg>
  );
};
