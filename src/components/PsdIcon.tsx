import React from 'react';

interface PsdIconProps {
  className?: string;
}

/** Crisp Adobe Photoshop-style "Ps" badge icon for PSD export buttons. */
export const PsdIcon: React.FC<PsdIconProps> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <rect x="1.5" y="1.5" width="21" height="21" rx="4.5" fill="#001E36" stroke="#31A8FF" strokeWidth="1.75" />
    <text
      x="12"
      y="16"
      textAnchor="middle"
      fill="#31A8FF"
      fontFamily="system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
      fontSize="11.5"
      fontWeight="800"
      letterSpacing="-0.4"
    >
      Ps
    </text>
  </svg>
);
