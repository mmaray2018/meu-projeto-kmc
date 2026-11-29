import React from 'react';
import type { LangCode } from '../types';

interface FlagIconProps {
  code: LangCode;
  className?: string;
}

export const FlagIcon: React.FC<FlagIconProps> = ({ code, className = 'h-5 w-7' }) => {
  switch (code) {
    case 'pt':
      return (
        <svg
          viewBox="0 0 28 20"
          className={`${className} rounded-[4px] ring-1 ring-black/15`}
          aria-hidden="true"
        >
          <rect width="28" height="20" fill="#D8242A" />
          <rect width="11.2" height="20" fill="#176B3A" />
          <circle cx="11.2" cy="10" r="3.8" fill="#F6C81C" />
          <rect x="9.6" y="8" width="3.2" height="4" rx="1" fill="#FFFFFF" stroke="#D8242A" strokeWidth="0.6" />
        </svg>
      );
    case 'es':
      return (
        <svg
          viewBox="0 0 28 20"
          className={`${className} rounded-[4px] ring-1 ring-black/15`}
          aria-hidden="true"
        >
          <rect width="28" height="20" fill="#C60B1E" />
          <rect y="5" width="28" height="10" fill="#FFC400" />
          <rect x="6.5" y="7.5" width="3.2" height="5" rx="0.8" fill="#B5121B" />
          <rect x="7.3" y="8.5" width="1.6" height="3" fill="#FFC400" />
        </svg>
      );
    case 'en':
      return (
        <svg
          viewBox="0 0 28 20"
          className={`${className} rounded-[4px] ring-1 ring-black/15`}
          aria-hidden="true"
        >
          <rect width="28" height="20" fill="#012169" />
          <path d="M0 0 L28 20 M28 0 L0 20" stroke="#FFFFFF" strokeWidth="3.6" />
          <path d="M0 0 L28 20 M28 0 L0 20" stroke="#C8102E" strokeWidth="1.8" />
          <path d="M14 0 V20 M0 10 H28" stroke="#FFFFFF" strokeWidth="5.4" />
          <path d="M14 0 V20 M0 10 H28" stroke="#C8102E" strokeWidth="3.2" />
        </svg>
      );
    case 'ca':
      return (
        <svg
          viewBox="0 0 28 20"
          className={`${className} rounded-[4px] ring-1 ring-black/15`}
          aria-hidden="true"
        >
          <rect width="28" height="20" fill="#FCDD09" />
          <rect y="2.22" width="28" height="2.22" fill="#DA121A" />
          <rect y="6.66" width="28" height="2.22" fill="#DA121A" />
          <rect y="11.1" width="28" height="2.22" fill="#DA121A" />
          <rect y="15.54" width="28" height="2.22" fill="#DA121A" />
        </svg>
      );
  }
};
