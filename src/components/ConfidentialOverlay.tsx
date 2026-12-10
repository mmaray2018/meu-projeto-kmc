import React from 'react';
import type { LangCode } from '../types';

interface ConfidentialOverlayProps {
  lang?: LangCode;
}

const OVERLAY_TEXT = {
  badge: 'CONFIDENCIAL · PENDIENTE DE AUTORIZACIÓN DEL DIRECTOR',
  title: 'CONFIDENCIAL',
  subtitle: 'PENDIENTE DE AUTORIZACIÓN DEL DIRECTOR',
};

export const ConfidentialOverlay: React.FC<ConfidentialOverlayProps> = ({ lang: _lang }) => {
  const txt = OVERLAY_TEXT;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] select-none overflow-hidden"
    >
      {/* Top crisp red notice strip just under header */}
      <div className="flex justify-center px-3 pt-[60px]">
        <div className="rounded-md border border-red-600/70 bg-white/90 px-3 py-1 text-center text-[10px] font-extrabold tracking-[0.12em] text-red-600 uppercase shadow-xs backdrop-blur-[2px] sm:text-xs">
          {txt.badge}
        </div>
      </div>

      {/* Translucent diagonal red watermark across the whole page */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-24 sm:gap-28">
        <div className="-rotate-18 whitespace-nowrap text-base font-black tracking-[0.2em] text-red-600/14 uppercase sm:text-2xl">
          {txt.title} — {txt.subtitle}
        </div>

        <div className="-rotate-18 rounded-2xl border-4 border-red-600/25 px-5 py-3 text-center sm:px-8 sm:py-4">
          <div className="text-2xl font-black tracking-[0.22em] text-red-600/24 uppercase sm:text-4xl md:text-5xl">
            {txt.title}
          </div>
          <div className="mt-1 text-xs font-extrabold tracking-[0.14em] text-red-600/24 uppercase sm:text-lg md:text-xl">
            {txt.subtitle}
          </div>
        </div>

        <div className="-rotate-18 whitespace-nowrap text-base font-black tracking-[0.2em] text-red-600/14 uppercase sm:text-2xl">
          {txt.title} — {txt.subtitle}
        </div>
      </div>
    </div>
  );
};
