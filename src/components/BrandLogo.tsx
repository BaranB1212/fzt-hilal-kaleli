import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  light?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showText = true,
  subtitle = 'Fizyoterapi & Online Danışmanlık',
  light = false,
}) => {
  const dims = size === 'sm' ? 'w-10 h-10' : size === 'lg' ? 'w-16 h-16' : 'w-12 h-12';
  const titleSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-[22px]';

  return (
    <div className="flex items-center gap-3 select-none">
      <div className={`${dims} shrink-0 rounded-full shadow-md overflow-hidden ring-1 ring-[#C9A875]/35`}>
        <svg viewBox="0 0 160 160" fill="none" className="w-full h-full">
          <defs>
            <linearGradient id={`bg_${size}`} x1="0" y1="0" x2="160" y2="160" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={light ? '#FAF8F5' : '#2B5046'} />
              <stop offset="100%" stopColor={light ? '#EFEAE1' : '#1C352E'} />
            </linearGradient>
            <linearGradient id={`gold_${size}`} x1="28" y1="20" x2="132" y2="140" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={light ? '#3B665B' : '#E7D3B0'} />
              <stop offset="50%" stopColor={light ? '#25423B' : '#C9A875'} />
              <stop offset="100%" stopColor={light ? '#4A7C6F' : '#E2CAA1'} />
            </linearGradient>
          </defs>
          <circle cx="80" cy="80" r="78" fill={`url(#bg_${size})`} />
          <circle cx="80" cy="80" r="70" stroke={`url(#gold_${size})`} strokeOpacity="0.6" strokeWidth="1.4" />
          <circle cx="80" cy="80" r="64" stroke={light ? '#25423B' : '#FAF8F5'} strokeOpacity="0.14" strokeWidth="0.9" />
          <path d="M80 22 C86 28 86 35 80 41 C74 35 74 28 80 22 Z" fill={`url(#gold_${size})`} fillOpacity="0.92" />
          <path d="M68 28 C73 29 76 34 75 39 C70 37 67 33 68 28 Z" fill={`url(#gold_${size})`} fillOpacity="0.55" />
          <path d="M92 28 C87 29 84 34 85 39 C90 37 93 33 92 28 Z" fill={`url(#gold_${size})`} fillOpacity="0.55" />
          <text
            x="80"
            y="102"
            textAnchor="middle"
            fontFamily="Cormorant Garamond, Georgia, serif"
            fontSize="58"
            fontWeight="600"
            letterSpacing="3"
            fill={light ? '#1C352E' : '#FAF8F5'}
          >
            HK
          </text>
          <line x1="48" y1="115" x2="112" y2="115" stroke={`url(#gold_${size})`} strokeWidth="1.3" strokeOpacity="0.8" />
          <text
            x="80"
            y="131"
            textAnchor="middle"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="11"
            fontWeight="700"
            letterSpacing="4.5"
            fill={light ? '#3B665B' : '#E7D3B0'}
          >
            FZT
          </text>
        </svg>
      </div>
      {showText && (
        <div className="leading-tight">
          <div
            className={`font-editorial font-bold tracking-tight ${titleSize} ${
              light ? 'text-[#FAF8F5]' : 'text-[#1E2422]'
            }`}
          >
            Fzt. Hilal Kaleli
          </div>
          {subtitle && (
            <div
              className={`text-[11px] font-medium tracking-wide ${
                light ? 'text-[#E7D3B0]' : 'text-[#5C6763]'
              }`}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
