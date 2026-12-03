export interface TaskVisualInfo {
  key: string;
  emoji: string;
  label: string;
  catAuto: string;
  descAuto: string;
  bg: string;
  color: string;
  border: string;
}

export interface TaskModelo {
  icone: string;
  titulo: string;
  categoria: string;
  inicio: string;
  fim: string;
  cor: string;
  desc: string;
  rotina: boolean;
}

export interface CategoryCardPreset {
  categoria: string;
  key: string;
  label: string;
}

export interface DefaultCategoria {
  nome: string;
  icone: string;
  cor: string;
}

export const PLAN_STEP_PALETTE = [
  { bg: '#FAD6CB', border: '#F3B9A8', iconColor: '#BA5A3C' },
  { bg: '#CBE0F4', border: '#A7C8E8', iconColor: '#3D6C99' },
  { bg: '#CBE2BD', border: '#A7CE91', iconColor: '#4C7D38' },
  { bg: '#FAECA6', border: '#EBD573', iconColor: '#9A7417' },
  { bg: '#E5D3EF', border: '#CEB0E0', iconColor: '#6E4A8C' },
  { bg: '#FADCC1', border: '#F1BE93', iconColor: '#AD6329' },
];

export const ICONES_TAREFAS = [
  '🍳', '🫕', '🧹', '🧑‍🍳', '🌳', '🌿', '💻', '🛕', '⛩️', '🧘',
  '🚽', '🗄️', '🍽️', '🛏️', '👕', '⛪', '🧺', '📚', '🏕️', '🪑',
  '🥫', '🪜', '☕', '🧴', '🪟', '🧻', '🪥', '🧽', '🍲', '🌸',
];

export const CAT_SVG_OPTIONS = [
  { key: 'temple', label: 'Templo', emoji: '🛕' },
  { key: 'mats', label: 'Tapetes', emoji: '🧘' },
  { key: 'shrine', label: 'Capela', emoji: '⛪' },
  { key: 'kitchen', label: 'Cozinha', emoji: '🍳' },
  { key: 'pots', label: 'Panelas', emoji: '🫕' },
  { key: 'dining', label: 'Comedor', emoji: '🍽️' },
  { key: 'bath', label: 'Banheiros', emoji: '🚽' },
  { key: 'rooms', label: 'Quartos', emoji: '🛏️' },
  { key: 'laundry', label: 'Lavanderia', emoji: '🧺' },
  { key: 'garden', label: 'Exteriores', emoji: '🌳' },
  { key: 'office', label: 'Oficina', emoji: '🗄️' },
  { key: 'library', label: 'Biblioteca', emoji: '📚' },
  { key: 'cafe', label: 'Café', emoji: '☕' },
  { key: 'stairs', label: 'Escadas', emoji: '🪜' },
  { key: 'tech', label: 'Técnica', emoji: '💻' },
  { key: 'general', label: 'Geral', emoji: '✅' },
];

export const SVG_ICONS: Record<string, string> = {
  pots: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-pots-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#1E293B" stop-opacity="0.28"/><stop offset="100%" stop-color="#1E293B" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-pots-body" x1="12" y1="26" x2="52" y2="26" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#64748B"/><stop offset="22%" stop-color="#E2E8F0"/><stop offset="42%" stop-color="#FFFFFF"/><stop offset="72%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#475569"/></linearGradient>
      <linearGradient id="tv-pots-copper" x1="13" y1="45" x2="51" y2="45" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#9A3412"/><stop offset="30%" stop-color="#FDBA74"/><stop offset="55%" stop-color="#EA580C"/><stop offset="100%" stop-color="#7C2D12"/></linearGradient>
      <linearGradient id="tv-pots-lid" x1="15" y1="20" x2="49" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#94A3B8"/><stop offset="38%" stop-color="#F8FAFC"/><stop offset="75%" stop-color="#CBD5E1"/><stop offset="100%" stop-color="#64748B"/></linearGradient>
      <linearGradient id="tv-pots-wood" x1="40" y1="8" x2="54" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#D97706"/><stop offset="50%" stop-color="#B45309"/><stop offset="100%" stop-color="#78350F"/></linearGradient>
      <radialGradient id="tv-pots-soup" cx="45%" cy="40%" r="55%"><stop offset="0%" stop-color="#FDE047"/><stop offset="65%" stop-color="#F97316"/><stop offset="100%" stop-color="#C2410C"/></radialGradient>
    </defs>
    <ellipse cx="32" cy="55" rx="22" ry="4.5" fill="url(#tv-pots-sh)"/>
    <!-- Steam wisps -->
    <path d="M21 17C19 13 23 10 21 6" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round" opacity="0.75"/>
    <path d="M31 15C29 11 33 8 31 4" stroke="#E2E8F0" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>
    <path d="M40 17C38 13 42 10 40 6" stroke="#CBD5E1" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>
    <!-- Wooden spoon resting behind right side -->
    <path d="M44 26L53 9C54 7.5 56 8.2 55.2 10L47 28Z" fill="url(#tv-pots-wood)" stroke="#78350F" stroke-width="0.8"/>
    <ellipse cx="53.5" cy="9.5" rx="3.4" ry="4.8" transform="rotate(24 53.5 9.5)" fill="#D97706" stroke="#78350F" stroke-width="0.9"/>
    <!-- Side handles -->
    <path d="M13 30H8.5C7 30 6 31 6 32.5C6 34 7 35 8.5 35H13" stroke="#475569" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M51 30H55.5C57 30 58 31 58 32.5C58 34 57 35 55.5 35H51" stroke="#475569" stroke-width="2.6" stroke-linecap="round"/>
    <!-- Stainless steel pot body -->
    <path d="M13 27H51V45C51 49.4 47.4 53 43 53H21C16.6 53 13 49.4 13 45V27Z" fill="url(#tv-pots-body)" stroke="#475569" stroke-width="1.1"/>
    <!-- Copper base accent -->
    <path d="M13.5 44.5H50.5V45.5C50.5 49.2 47.2 52.3 43 52.3H21C16.8 52.3 13.5 49.2 13.5 45.5V44.5Z" fill="url(#tv-pots-copper)"/>
    <!-- Vertical specular shine -->
    <rect x="20" y="29" width="4.5" height="20" rx="2" fill="#FFFFFF" opacity="0.55"/>
    <!-- Simmering interior rim -->
    <ellipse cx="32" cy="27" rx="19" ry="5" fill="#334155" stroke="#475569" stroke-width="1"/>
    <ellipse cx="32" cy="27.3" rx="16.5" ry="3.7" fill="url(#tv-pots-soup)"/>
    <circle cx="26" cy="27" r="1.3" fill="#FEF08A"/>
    <circle cx="35" cy="28" r="1.1" fill="#16A34A"/>
    <circle cx="38" cy="26.5" r="1" fill="#FEF08A"/>
    <!-- Tilted stainless lid on top-left -->
    <g transform="rotate(-11 30 22)">
      <path d="M13 24C14 18 22 15 31 15C40 15 48 18 49 24Z" fill="url(#tv-pots-lid)" stroke="#475569" stroke-width="1"/>
      <ellipse cx="31" cy="24" rx="18" ry="3.2" fill="#CBD5E1" stroke="#64748B" stroke-width="0.9"/>
      <rect x="28.5" y="11.5" width="5" height="3.5" rx="1.2" fill="#D97706" stroke="#78350F" stroke-width="0.8"/>
      <path d="M21 19C24 17 28 16.5 32 16.5" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>
    </g>
  </svg>`,

  kitchen: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-kit-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#1E293B" stop-opacity="0.26"/><stop offset="100%" stop-color="#1E293B" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-kit-board" x1="8" y1="22" x2="54" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F5D0A9"/><stop offset="50%" stop-color="#DDA15E"/><stop offset="100%" stop-color="#BC6C25"/></linearGradient>
      <linearGradient id="tv-kit-blade" x1="16" y1="14" x2="48" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="55%" stop-color="#CBD5E1"/><stop offset="100%" stop-color="#64748B"/></linearGradient>
      <radialGradient id="tv-kit-tom" cx="35%" cy="32%" r="65%"><stop offset="0%" stop-color="#FCA5A5"/><stop offset="35%" stop-color="#EF4444"/><stop offset="100%" stop-color="#991B1B"/></radialGradient>
      <linearGradient id="tv-kit-car" x1="34" y1="36" x2="53" y2="50" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FB923C"/><stop offset="100%" stop-color="#C2410C"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="24" ry="4.5" fill="url(#tv-kit-sh)"/>
    <!-- Wooden cutting board with bevel -->
    <rect x="8" y="21" width="46" height="33" rx="6" fill="#9A5418"/>
    <rect x="8" y="19" width="46" height="32" rx="6" fill="url(#tv-kit-board)" stroke="#8B4513" stroke-width="1"/>
    <!-- Wood grain & hanging hole -->
    <path d="M14 25H44M12 31H38M16 44H48" stroke="#BC6C25" stroke-width="0.9" stroke-linecap="round" opacity="0.45"/>
    <circle cx="14" cy="24" r="2.1" fill="#F8FAFC" stroke="#8B4513" stroke-width="0.9"/>
    <!-- Chef knife across board -->
    <g transform="rotate(-14 33 27)">
      <path d="M22 22H47C47 28 42 32 34 32H22V22Z" fill="url(#tv-kit-blade)" stroke="#475569" stroke-width="0.9"/>
      <path d="M24 23.5H44" stroke="#FFFFFF" stroke-width="1.1" opacity="0.8"/>
      <rect x="10" y="21.2" width="13" height="4.8" rx="2" fill="#1E293B" stroke="#0F172A" stroke-width="0.8"/>
      <circle cx="13.5" cy="23.6" r="0.9" fill="#CBD5E1"/>
      <circle cx="18.5" cy="23.6" r="0.9" fill="#CBD5E1"/>
    </g>
    <!-- Fresh glossy red tomato -->
    <circle cx="22" cy="41" r="8.2" fill="url(#tv-kit-tom)" stroke="#7F1D1D" stroke-width="0.9"/>
    <ellipse cx="19" cy="37.5" rx="2.5" ry="1.4" transform="rotate(-25 19 37.5)" fill="#FFFFFF" opacity="0.65"/>
    <path d="M22 33.5C20 32 18.5 33 19.5 34.5C20.5 33.8 22 34.5 22 35.5C22.5 34.5 24 33.8 24.8 34.5C25.5 33 24 32 22 33.5Z" fill="#15803D" stroke="#14532D" stroke-width="0.6"/>
    <!-- Carrot + green herb -->
    <path d="M32 45C36 41 44 37 49 36C50.5 36.8 50.8 39 49.5 40.5C44.5 43.5 37 47 32.5 47.2C31.5 47.2 31.3 45.7 32 45Z" fill="url(#tv-kit-car)" stroke="#9A3412" stroke-width="0.9"/>
    <path d="M38 42L39.5 44.5M42 40L43.5 42.8M46 38.2L47 40.5" stroke="#9A3412" stroke-width="0.8" stroke-linecap="round" opacity="0.6"/>
    <path d="M49 37C51 34 54 33 55 34.5C53 35.5 51.5 37 50 37.5M50 38C53 37.5 56 38.5 56 40C53.5 40 51.5 39.5 49.5 39" stroke="#16A34A" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Cucumber/herbs slice -->
    <circle cx="43" cy="48" r="3.4" fill="#86EFAC" stroke="#15803D" stroke-width="0.9"/>
    <circle cx="43" cy="48" r="1.7" fill="#DCFCE7"/>
  </svg>`,

  dining: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-din-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#1E293B" stop-opacity="0.25"/><stop offset="100%" stop-color="#1E293B" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-din-mat" x1="6" y1="16" x2="58" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FDE68A"/><stop offset="100%" stop-color="#D97706"/></linearGradient>
      <radialGradient id="tv-din-plate" cx="42%" cy="38%" r="60%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="70%" stop-color="#F1F5F9"/><stop offset="100%" stop-color="#CBD5E1"/></radialGradient>
      <linearGradient id="tv-din-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="50%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#475569"/></linearGradient>
      <linearGradient id="tv-din-nap" x1="12" y1="14" x2="22" y2="48" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FB7185"/><stop offset="100%" stop-color="#BE123C"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="26" ry="4" fill="url(#tv-din-sh)"/>
    <!-- Woven warm placemat -->
    <rect x="6" y="14" width="52" height="39" rx="6" fill="url(#tv-din-mat)" stroke="#92400E" stroke-width="1"/>
    <rect x="8.5" y="16.5" width="47" height="34" rx="4" fill="#FEF3C7" opacity="0.45"/>
    <!-- Folded crimson cloth napkin on left -->
    <rect x="10" y="19" width="10" height="29" rx="2" fill="url(#tv-din-nap)" stroke="#881337" stroke-width="0.9"/>
    <path d="M12.5 22V45" stroke="#FDA4AF" stroke-width="0.9" opacity="0.6"/>
    <!-- Glossy porcelain dinner plate -->
    <circle cx="34" cy="34" r="15.5" fill="url(#tv-din-plate)" stroke="#94A3B8" stroke-width="1"/>
    <circle cx="34" cy="34" r="10.8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.9"/>
    <path d="M24 27C26.5 23.5 31 22 36 22.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" opacity="0.9"/>
    <!-- Fork over napkin -->
    <path d="M13 21V28.5C13 30 17 30 17 28.5V21M15 21V46" stroke="#E2E8F0" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M13 21V26M15 21V26M17 21V26M15 30V46" stroke="#475569" stroke-width="1" stroke-linecap="round"/>
    <!-- Butter knife on right -->
    <path d="M53.5 20C55.2 21 55.5 28 54 32V46.5C54 47.4 52.2 47.4 52.2 46.5V32C51.5 28 51.8 21 53.5 20Z" fill="url(#tv-din-steel)" stroke="#475569" stroke-width="0.9"/>
    <!-- Sparkling glass of water top-right -->
    <circle cx="51.5" cy="14" r="6.2" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1"/>
    <circle cx="51.5" cy="14" r="4.5" fill="#7DD3FC" opacity="0.55"/>
    <path d="M48.5 11.5C49.5 10.3 51.2 10 52.5 10.5" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round"/>
  </svg>`,

  temple: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-tmp-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.28"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-tmp-roof" x1="32" y1="12" x2="32" y2="31" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F59E0B"/><stop offset="45%" stop-color="#D97706"/><stop offset="100%" stop-color="#9A3412"/></linearGradient>
      <linearGradient id="tv-tmp-wall" x1="16" y1="30" x2="48" y2="51" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFBEB"/><stop offset="100%" stop-color="#FDE68A"/></linearGradient>
      <linearGradient id="tv-tmp-gold" x1="28" y1="5" x2="36" y2="15" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FEF08A"/><stop offset="50%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#B45309"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="25" ry="4.2" fill="url(#tv-tmp-sh)"/>
    <!-- Golden roof ornament (Dharma crown) -->
    <path d="M32 5V11" stroke="#B45309" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="32" cy="11.5" r="3.4" fill="url(#tv-tmp-gold)" stroke="#92400E" stroke-width="0.9"/>
    <circle cx="32" cy="6.2" r="1.5" fill="#FEF08A" stroke="#B45309" stroke-width="0.7"/>
    <!-- Curved upper pagoda roof -->
    <path d="M13 22C20 18 26 14 32 13C38 14 44 18 51 22L47 25H17L13 22Z" fill="url(#tv-tmp-roof)" stroke="#78350F" stroke-width="0.9"/>
    <!-- Crimson frieze -->
    <rect x="17" y="24" width="30" height="4.5" fill="#991B1B" stroke="#7F1D1D" stroke-width="0.7"/>
    <!-- Curved main wide eaves roof -->
    <path d="M6 31C14 29 19 27 32 27C45 27 50 29 58 31L53 34.5H11L6 31Z" fill="url(#tv-tmp-roof)" stroke="#78350F" stroke-width="1"/>
    <!-- Roof tile rib lines -->
    <path d="M18 28L15 33M25 27.5L23 33.5M32 27.5V33.5M39 27.5L41 33.5M46 28L49 33" stroke="#FEF3C7" stroke-width="0.8" opacity="0.55"/>
    <!-- Temple facade & crimson columns -->
    <rect x="14" y="34" width="36" height="17" fill="url(#tv-tmp-wall)" stroke="#B45309" stroke-width="0.8"/>
    <rect x="16" y="34" width="3.5" height="17" fill="#B91C1C"/>
    <rect x="23" y="34" width="3" height="17" fill="#B91C1C"/>
    <rect x="38" y="34" width="3" height="17" fill="#B91C1C"/>
    <rect x="44.5" y="34" width="3.5" height="17" fill="#B91C1C"/>
    <!-- Grand wooden double doors & golden portal -->
    <path d="M27.5 51V39.5C27.5 37.5 29.5 36.2 32 36.2C34.5 36.2 36.5 37.5 36.5 39.5V51H27.5Z" fill="#7C2D12" stroke="#F59E0B" stroke-width="1"/>
    <line x1="32" y1="36.5" x2="32" y2="51" stroke="#FDE68A" stroke-width="0.8"/>
    <circle cx="30.4" cy="44" r="0.8" fill="#FBBF24"/>
    <circle cx="33.6" cy="44" r="0.8" fill="#FBBF24"/>
    <!-- Stone temple terrace steps -->
    <rect x="10" y="51" width="44" height="2.6" rx="1" fill="#E2E8F0" stroke="#64748B" stroke-width="0.8"/>
    <rect x="7" y="53.6" width="50" height="2.6" rx="1" fill="#CBD5E1" stroke="#64748B" stroke-width="0.8"/>
  </svg>`,

  mats: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-mat-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.26"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-mat-zab" x1="8" y1="32" x2="56" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#5EEAD4"/><stop offset="45%" stop-color="#0D9488"/><stop offset="100%" stop-color="#115E59"/></linearGradient>
      <radialGradient id="tv-mat-zafu" cx="42%" cy="32%" r="65%"><stop offset="0%" stop-color="#FDE047"/><stop offset="45%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#B45309"/></radialGradient>
      <linearGradient id="tv-mat-roll" x1="12" y1="14" x2="28" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#99F6E4"/><stop offset="100%" stop-color="#0F766E"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="54" rx="25" ry="4.5" fill="url(#tv-mat-sh)"/>
    <!-- Quilted turquoise zabuton floor mat -->
    <path d="M12 34L50 31L57 45L8 49L12 34Z" fill="#0F524C" stroke="#134E4A" stroke-width="0.9"/>
    <path d="M12 32L50 29L57 42L8 46L12 32Z" fill="url(#tv-mat-zab)" stroke="#115E59" stroke-width="1"/>
    <!-- Stitched quilted seams -->
    <path d="M14 35L49 32.5L53 40L12 43.5Z" stroke="#CCFBF1" stroke-width="0.8" stroke-dasharray="2.5 2" opacity="0.7"/>
    <!-- Rolled meditation blanket / mat behind left -->
    <ellipse cx="22" cy="24" rx="11" ry="4.5" transform="rotate(-12 22 24)" fill="url(#tv-mat-roll)" stroke="#0F766E" stroke-width="0.9"/>
    <ellipse cx="13" cy="26" rx="2.8" ry="4.2" transform="rotate(-12 13 26)" fill="#CCFBF1" stroke="#0F766E" stroke-width="0.9"/>
    <circle cx="13" cy="26" r="1.1" fill="#0F766E"/>
    <!-- Plump saffron-gold zafu cushion on mat -->
    <ellipse cx="35" cy="36.5" rx="13.5" ry="6.8" fill="#92400E"/>
    <ellipse cx="35" cy="34" rx="13.5" ry="6.8" fill="url(#tv-mat-zafu)" stroke="#92400E" stroke-width="1"/>
    <!-- Zafu pleated side folds & center dimple -->
    <path d="M24 36C24 38.5 27 40 27 40M30 39.5V41.5M35 40V42.2M40 39.5V41.5M46 36C46 38.5 43 40 43 40" stroke="#78350F" stroke-width="0.8" opacity="0.65"/>
    <ellipse cx="35" cy="33.5" rx="3.5" ry="1.6" fill="#D97706" opacity="0.7"/>
    <ellipse cx="30" cy="31.5" rx="4" ry="1.3" fill="#FEF9C3" opacity="0.65"/>
  </svg>`,

  shrine: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-shr-halo" cx="50%" cy="40%" r="50%"><stop offset="0%" stop-color="#FDE047" stop-opacity="0.75"/><stop offset="55%" stop-color="#FB923C" stop-opacity="0.22"/><stop offset="100%" stop-color="#FB923C" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-shr-wood" x1="8" y1="40" x2="56" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#9A3412"/><stop offset="50%" stop-color="#7C2D12"/><stop offset="100%" stop-color="#451A03"/></linearGradient>
      <linearGradient id="tv-shr-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF08A"/><stop offset="45%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#92400E"/></linearGradient>
      <linearGradient id="tv-shr-wax" x1="28" y1="22" x2="36" y2="42" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFBEB"/><stop offset="100%" stop-color="#FDE68A"/></linearGradient>
    </defs>
    <!-- Warm candle glow -->
    <circle cx="32" cy="21" r="19" fill="url(#tv-shr-halo)"/>
    <!-- Wooden altar table -->
    <rect x="8" y="42" width="48" height="5" rx="1.5" fill="url(#tv-shr-wood)" stroke="#451A03" stroke-width="0.9"/>
    <rect x="12" y="47" width="40" height="8" fill="#7C2D12" stroke="#451A03" stroke-width="0.9"/>
    <rect x="16" y="48.5" width="32" height="5" rx="1" fill="#991B1B" stroke="#F59E0B" stroke-width="0.8"/>
    <!-- Left & right brass offering bowls with crystal water -->
    <path d="M12 37H23C22.5 40.5 20 42 17.5 42C15 42 12.5 40.5 12 37Z" fill="url(#tv-shr-brass)" stroke="#78350F" stroke-width="0.8"/>
    <ellipse cx="17.5" cy="37" rx="5.5" ry="1.4" fill="#BAE6FD" stroke="#78350F" stroke-width="0.6"/>
    <path d="M41 37H52C51.5 40.5 49 42 46.5 42C44 42 41.5 40.5 41 37Z" fill="url(#tv-shr-brass)" stroke="#78350F" stroke-width="0.8"/>
    <ellipse cx="46.5" cy="37" rx="5.5" ry="1.4" fill="#BAE6FD" stroke="#78350F" stroke-width="0.6"/>
    <!-- Central brass candlestick -->
    <path d="M27 42H37L34.5 39H29.5L27 42Z" fill="url(#tv-shr-brass)" stroke="#78350F" stroke-width="0.8"/>
    <rect x="28.5" y="23" width="7" height="16.5" rx="1.5" fill="url(#tv-shr-wax)" stroke="#D97706" stroke-width="0.7"/>
    <path d="M30 23C30.8 25 32 24.5 32.5 26" stroke="#FDE68A" stroke-width="1.2" stroke-linecap="round"/>
    <!-- Realistic layered flame -->
    <line x1="32" y1="20.5" x2="32" y2="23" stroke="#1E293B" stroke-width="1"/>
    <path d="M32 10C35.5 14 36.5 17.5 35.5 20C34.5 21.8 29.5 21.8 28.5 20C27.5 17.5 28.5 14 32 10Z" fill="#F97316"/>
    <path d="M32 12.5C34 15 34.5 17.8 33.8 19.6C33 20.8 31 20.8 30.2 19.6C29.5 17.8 30 15 32 12.5Z" fill="#FEF08A"/>
    <!-- Incense smoke curl on right -->
    <path d="M48 31C46 27 50 24 47.5 19.5C46 17 48.5 15 47 13" stroke="#94A3B8" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>
  </svg>`,

  bath: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-bat-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.22"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-bat-ceramic" x1="12" y1="28" x2="52" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="65%" stop-color="#E0F2FE"/><stop offset="100%" stop-color="#94A3B8"/></linearGradient>
      <linearGradient id="tv-bat-chrome" x1="25" y1="8" x2="38" y2="26" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="45%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#475569"/></linearGradient>
      <linearGradient id="tv-bat-water" x1="32" y1="21" x2="32" y2="36" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#7DD3FC"/><stop offset="100%" stop-color="#0284C7"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="22" ry="4" fill="url(#tv-bat-sh)"/>
    <!-- Ceramic basin bowl + pedestal -->
    <rect x="26" y="42" width="12" height="12" rx="3" fill="url(#tv-bat-ceramic)" stroke="#64748B" stroke-width="0.9"/>
    <path d="M11 31H53C53 40 45 45 32 45C19 45 11 40 11 31Z" fill="url(#tv-bat-ceramic)" stroke="#64748B" stroke-width="1"/>
    <ellipse cx="32" cy="31" rx="21" ry="4.5" fill="#F8FAFC" stroke="#94A3B8" stroke-width="0.9"/>
    <ellipse cx="32" cy="31.5" rx="16.5" ry="3" fill="#BAE6FD" opacity="0.8"/>
    <!-- Chrome faucet neck & tap -->
    <path d="M29 28V16C29 12.5 31.5 10 34.5 10C37.5 10 39 12 39 14.5V16.5" stroke="url(#tv-bat-chrome)" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M29 28V16C29 12.5 31.5 10 34.5 10C37.5 10 39 12 39 14.5V16.5" stroke="#475569" stroke-width="0.8" stroke-linecap="round"/>
    <rect x="24" y="25" width="10" height="4" rx="1.5" fill="url(#tv-bat-chrome)" stroke="#475569" stroke-width="0.8"/>
    <path d="M22 22.5H27" stroke="#38BDF8" stroke-width="2.2" stroke-linecap="round"/>
    <!-- Flowing blue water stream + ripples -->
    <path d="M39 17.5C38 22 39 27 38.5 31.5" stroke="url(#tv-bat-water)" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="38.5" cy="32" rx="4.5" ry="1.3" stroke="#0284C7" stroke-width="0.9" opacity="0.75"/>
    <!-- Iridescent soap bubbles -->
    <circle cx="17" cy="20" r="4.2" fill="#E0F2FE" fill-opacity="0.75" stroke="#38BDF8" stroke-width="0.9"/>
    <circle cx="15.7" cy="18.6" r="1.1" fill="#FFFFFF"/>
    <circle cx="48" cy="22" r="3.4" fill="#E0F2FE" fill-opacity="0.75" stroke="#38BDF8" stroke-width="0.9"/>
    <circle cx="47" cy="21" r="0.9" fill="#FFFFFF"/>
    <circle cx="22" cy="12" r="2.3" fill="#E0F2FE" fill-opacity="0.75" stroke="#38BDF8" stroke-width="0.8"/>
    <!-- Yellow cleaning sponge resting on left rim -->
    <rect x="13" y="26.5" width="9" height="4.2" rx="1.5" fill="#FDE047" stroke="#CA8A04" stroke-width="0.8"/>
  </svg>`,

  rooms: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-rm-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#1E293B" stop-opacity="0.25"/><stop offset="100%" stop-color="#1E293B" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-rm-wood" x1="8" y1="18" x2="54" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#B45309"/><stop offset="55%" stop-color="#78350F"/><stop offset="100%" stop-color="#451A03"/></linearGradient>
      <linearGradient id="tv-rm-duvet" x1="12" y1="30" x2="56" y2="48" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#818CF8"/><stop offset="50%" stop-color="#4F46E5"/><stop offset="100%" stop-color="#3730A3"/></linearGradient>
      <radialGradient id="tv-rm-lamp" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FEF08A" stop-opacity="0.85"/><stop offset="100%" stop-color="#FEF08A" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="32" cy="54" rx="25" ry="4" fill="url(#tv-rm-sh)"/>
    <!-- Warm sunlit window top-right -->
    <rect x="38" y="8" width="16" height="16" rx="2" fill="#BAE6FD" stroke="#78350F" stroke-width="1.3"/>
    <line x1="46" y1="8" x2="46" y2="24" stroke="#78350F" stroke-width="1"/>
    <line x1="38" y1="16" x2="54" y2="16" stroke="#78350F" stroke-width="1"/>
    <path d="M40 10L44 14M48 18L52 22" stroke="#FFFFFF" stroke-width="1.2" opacity="0.75"/>
    <!-- Nightstand + glowing lamp top-left -->
    <circle cx="14" cy="19" r="8" fill="url(#tv-rm-lamp)"/>
    <path d="M10 19L12 13H16L18 19H10Z" fill="#FEF3C7" stroke="#D97706" stroke-width="0.8"/>
    <line x1="14" y1="19" x2="14" y2="23" stroke="#78350F" stroke-width="1.5"/>
    <!-- Carved wooden headboard -->
    <rect x="8" y="21" width="22" height="22" rx="3" fill="url(#tv-rm-wood)" stroke="#451A03" stroke-width="1"/>
    <rect x="11" y="24" width="16" height="8" rx="1.5" fill="#92400E" stroke="#B45309" stroke-width="0.7"/>
    <!-- Plump crisp white pillows -->
    <rect x="13" y="26.5" width="11" height="6.5" rx="3" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.9"/>
    <rect x="23" y="27.5" width="10.5" height="6" rx="2.8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="0.9"/>
    <!-- Mattress + folded white sheet + indigo duvet -->
    <path d="M10 34H53C55 34 56 35.5 56 37.5V47H10V34Z" fill="#F1F5F9" stroke="#94A3B8" stroke-width="0.9"/>
    <path d="M22 33.5H53C55 33.5 56.5 35 56.5 37.5V46.5H22V33.5Z" fill="url(#tv-rm-duvet)" stroke="#312E81" stroke-width="0.9"/>
    <path d="M22 33.5H27V46.5H22V33.5Z" fill="#E0E7FF"/>
    <path d="M31 38H52M33 42H49" stroke="#C7D2FE" stroke-width="1" stroke-linecap="round" opacity="0.45"/>
    <!-- Bed wooden frame & legs -->
    <rect x="8" y="46" width="49" height="4" rx="1.2" fill="url(#tv-rm-wood)" stroke="#451A03" stroke-width="0.9"/>
    <rect x="10" y="50" width="3.5" height="4.5" rx="1" fill="#451A03"/>
    <rect x="51.5" y="50" width="3.5" height="4.5" rx="1" fill="#451A03"/>
  </svg>`,

  laundry: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-lnd-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.24"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-lnd-wicker" x1="12" y1="30" x2="52" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F59E0B"/><stop offset="50%" stop-color="#D97706"/><stop offset="100%" stop-color="#92400E"/></linearGradient>
      <linearGradient id="tv-lnd-shirt" x1="20" y1="8" x2="44" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#CBD5E1"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="55" rx="22" ry="4.2" fill="url(#tv-lnd-sh)"/>
    <!-- Wooden hanger + crisp hanging white shirt behind basket -->
    <path d="M32 6C33.5 6 34.5 7 34 8.2C33.5 9.2 32 9.5 32 11" stroke="#64748B" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M21 15L32 10.5L43 15" stroke="#B45309" stroke-width="2" stroke-linecap="round"/>
    <path d="M20 15L15 21L19 24L22 21V31H42V21L45 24L49 21L44 15L36 13C34.5 15 29.5 15 28 13L20 15Z" fill="url(#tv-lnd-shirt)" stroke="#64748B" stroke-width="0.9"/>
    <!-- Fluffy folded pastel towels overflowing basket -->
    <rect x="15" y="25" width="20" height="7" rx="3" fill="#5EEAD4" stroke="#0F766E" stroke-width="0.9"/>
    <rect x="28" y="23" width="21" height="7" rx="3" fill="#FDE68A" stroke="#B45309" stroke-width="0.9"/>
    <rect x="19" y="28" width="26" height="6" rx="2.5" fill="#FDA4AF" stroke="#BE123C" stroke-width="0.9"/>
    <!-- Woven rattan laundry basket -->
    <path d="M12 33H52L47 52C46.6 53.3 45.4 54 44 54H20C18.6 54 17.4 53.3 17 52L12 33Z" fill="url(#tv-lnd-wicker)" stroke="#78350F" stroke-width="1"/>
    <!-- Braided top rim -->
    <rect x="10" y="30" width="44" height="4.5" rx="2.2" fill="#FBBF24" stroke="#78350F" stroke-width="1"/>
    <!-- Wicker weave pattern -->
    <path d="M16 37H48M17.5 42H46.5M19 47H45" stroke="#78350F" stroke-width="1" opacity="0.55"/>
    <path d="M21 35L23 53M28 35L29 53M36 35L35 53M43 35L41 53" stroke="#92400E" stroke-width="1" opacity="0.55"/>
    <!-- Soap bubbles -->
    <circle cx="11" cy="24" r="2.8" fill="#E0F2FE" fill-opacity="0.8" stroke="#38BDF8" stroke-width="0.8"/>
    <circle cx="53" cy="24" r="2.3" fill="#E0F2FE" fill-opacity="0.8" stroke="#38BDF8" stroke-width="0.8"/>
  </svg>`,

  garden: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-grd-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.24"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <radialGradient id="tv-grd-tree" cx="38%" cy="30%" r="65%"><stop offset="0%" stop-color="#86EFAC"/><stop offset="50%" stop-color="#16A34A"/><stop offset="100%" stop-color="#14532D"/></radialGradient>
      <linearGradient id="tv-grd-pot" x1="36" y1="36" x2="52" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FB923C"/><stop offset="100%" stop-color="#9A3412"/></linearGradient>
      <linearGradient id="tv-grd-can" x1="8" y1="28" x2="28" y2="46" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#7DD3FC"/><stop offset="55%" stop-color="#0284C7"/><stop offset="100%" stop-color="#0369A1"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="24" ry="4.2" fill="url(#tv-grd-sh)"/>
    <!-- Lush sunlit garden tree behind -->
    <path d="M29 52V31" stroke="#78350F" stroke-width="4" stroke-linecap="round"/>
    <circle cx="32" cy="18" r="11" fill="url(#tv-grd-tree)" stroke="#14532D" stroke-width="0.9"/>
    <circle cx="22" cy="23" r="8" fill="url(#tv-grd-tree)" stroke="#14532D" stroke-width="0.9"/>
    <circle cx="42" cy="23" r="8" fill="url(#tv-grd-tree)" stroke="#14532D" stroke-width="0.9"/>
    <circle cx="29" cy="14" r="3" fill="#BBF7D0" opacity="0.45"/>
    <!-- Terracotta flower pot with blooming blossoms -->
    <path d="M39 40H52L50 53H41L39 40Z" fill="url(#tv-grd-pot)" stroke="#7C2D12" stroke-width="0.9"/>
    <rect x="37.5" y="37" width="16" height="3.5" rx="1.2" fill="#F97316" stroke="#7C2D12" stroke-width="0.9"/>
    <path d="M45.5 37V30M42.5 37L40 31M48.5 37L51 31.5" stroke="#15803D" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="45.5" cy="28.5" r="2.6" fill="#F43F5E"/>
    <circle cx="45.5" cy="28.5" r="1" fill="#FEF08A"/>
    <circle cx="40" cy="30.5" r="2.2" fill="#FBBF24"/>
    <circle cx="51" cy="31" r="2.2" fill="#FB7185"/>
    <!-- Tilted glossy blue watering can pouring droplets -->
    <g transform="rotate(14 19 41)">
      <path d="M12 35C8.5 35 7.5 41 11 43" stroke="#0369A1" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="11" y="34" width="13" height="11" rx="2.5" fill="url(#tv-grd-can)" stroke="#075985" stroke-width="0.9"/>
      <path d="M24 41L32 34L33.5 36L24 44Z" fill="url(#tv-grd-can)" stroke="#075985" stroke-width="0.8"/>
      <ellipse cx="33.5" cy="34.5" rx="1.8" ry="3" transform="rotate(-30 33.5 34.5)" fill="#E0F2FE" stroke="#075985" stroke-width="0.8"/>
    </g>
    <!-- Water droplets -->
    <circle cx="35" cy="40" r="1" fill="#38BDF8"/>
    <circle cx="37" cy="43" r="1" fill="#38BDF8"/>
    <circle cx="34.5" cy="45" r="1" fill="#38BDF8"/>
  </svg>`,

  office: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-off-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.25"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-off-desk" x1="8" y1="36" x2="56" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#D97706"/><stop offset="100%" stop-color="#78350F"/></linearGradient>
      <radialGradient id="tv-off-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FEF08A" stop-opacity="0.75"/><stop offset="100%" stop-color="#FEF08A" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="25" ry="4" fill="url(#tv-off-sh)"/>
    <!-- Architect/banker lamp glow & shade top-left -->
    <circle cx="19" cy="24" r="11" fill="url(#tv-off-glow)"/>
    <path d="M12 37L14 24L20 18" stroke="#475569" stroke-width="2.2" stroke-linecap="round"/>
    <rect x="9" y="36" width="8" height="2.5" rx="1" fill="#334155"/>
    <path d="M17 17L25 19L23 24L15 21.5Z" fill="#0F766E" stroke="#134E4A" stroke-width="0.9"/>
    <!-- Standing office binders top-right -->
    <rect x="37" y="16" width="6" height="22" rx="1" fill="#2563EB" stroke="#1E3A8A" stroke-width="0.8"/>
    <rect x="43.5" y="18" width="5.5" height="20" rx="1" fill="#16A34A" stroke="#14532D" stroke-width="0.8"/>
    <rect x="49.5" y="15" width="6" height="23" rx="1" fill="#DC2626" stroke="#7F1D1D" stroke-width="0.8"/>
    <circle cx="40" cy="34" r="1" fill="#FFFFFF"/>
    <circle cx="46.2" cy="34" r="1" fill="#FFFFFF"/>
    <circle cx="52.5" cy="34" r="1" fill="#FFFFFF"/>
    <!-- Warm wooden desk top -->
    <rect x="6" y="37" width="52" height="4.5" rx="1.5" fill="url(#tv-off-desk)" stroke="#451A03" stroke-width="0.9"/>
    <!-- Desk drawers & cabinet -->
    <rect x="9" y="41.5" width="46" height="12.5" rx="1.5" fill="#92400E" stroke="#451A03" stroke-width="0.9"/>
    <rect x="12" y="43.5" width="18" height="4" rx="1" fill="#B45309" stroke="#78350F" stroke-width="0.7"/>
    <rect x="12" y="48.5" width="18" height="4" rx="1" fill="#B45309" stroke="#78350F" stroke-width="0.7"/>
    <rect x="34" y="43.5" width="18" height="9" rx="1" fill="#B45309" stroke="#78350F" stroke-width="0.7"/>
    <line x1="19" y1="45.5" x2="23" y2="45.5" stroke="#FEF08A" stroke-width="1.4" stroke-linecap="round"/>
    <line x1="19" y1="50.5" x2="23" y2="50.5" stroke="#FEF08A" stroke-width="1.4" stroke-linecap="round"/>
    <line x1="41" y1="47.5" x2="45" y2="47.5" stroke="#FEF08A" stroke-width="1.4" stroke-linecap="round"/>
    <!-- Open notepad + pen on desk -->
    <rect x="22" y="31" width="13" height="6" rx="1" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.8"/>
    <line x1="24" y1="33" x2="32" y2="33" stroke="#94A3B8" stroke-width="0.8"/>
    <line x1="24" y1="35" x2="30" y2="35" stroke="#94A3B8" stroke-width="0.8"/>
  </svg>`,

  library: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-lib-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.25"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-lib-pages" x1="12" y1="32" x2="52" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#FEF3C7"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="24" ry="4" fill="url(#tv-lib-sh)"/>
    <!-- Background shelf hardcover Dharma books -->
    <rect x="11" y="10" width="8" height="28" rx="1.2" fill="#991B1B" stroke="#450A0A" stroke-width="0.9"/>
    <path d="M12.5 14H17.5M12.5 34H17.5" stroke="#FBBF24" stroke-width="1.2"/>
    <rect x="20" y="13" width="7.5" height="25" rx="1.2" fill="#1E40AF" stroke="#1E3A8A" stroke-width="0.9"/>
    <path d="M21.5 17H26M21.5 34H26" stroke="#FDE047" stroke-width="1.2"/>
    <rect x="28.5" y="8" width="8.5" height="30" rx="1.2" fill="#0F766E" stroke="#134E4A" stroke-width="0.9"/>
    <path d="M30 12.5H35.5M30 33.5H35.5" stroke="#FBBF24" stroke-width="1.2"/>
    <g transform="rotate(11 45 25)">
      <rect x="41" y="11" width="8" height="26" rx="1.2" fill="#B45309" stroke="#78350F" stroke-width="0.9"/>
      <path d="M42.5 15H47.5M42.5 33H47.5" stroke="#FEF08A" stroke-width="1.1"/>
    </g>
    <!-- Wooden bookshelf plank -->
    <rect x="7" y="37" width="50" height="4" rx="1" fill="#78350F" stroke="#451A03" stroke-width="0.9"/>
    <!-- Open sunlit illuminated book in foreground -->
    <path d="M10 38C18 35.5 26 36.5 32 40C38 36.5 46 35.5 54 38V53C46 50.5 38 51.5 32 54.5C26 51.5 18 50.5 10 53V38Z" fill="#7C2D12" stroke="#451A03" stroke-width="1"/>
    <path d="M12 37C19 34.5 26.5 35.5 32 39C37.5 35.5 45 34.5 52 37V50.5C45 48 37.5 49 32 52C26.5 49 19 48 12 50.5V37Z" fill="url(#tv-lib-pages)" stroke="#D97706" stroke-width="0.8"/>
    <line x1="32" y1="39" x2="32" y2="52" stroke="#D97706" stroke-width="1"/>
    <!-- Crisp page text lines + crimson ribbon bookmark -->
    <path d="M15.5 40.5H28M15.5 43.5H27M15.5 46.5H26M36 40.5H48.5M36 43.5H47.5M36 46.5H45.5" stroke="#94A3B8" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M37 37V48L39 46.2L41 48V36" fill="#E11D48"/>
  </svg>`,

  cafe: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-caf-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.26"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-caf-cup" x1="12" y1="24" x2="44" y2="48" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="65%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#CBD5E1"/></linearGradient>
      <radialGradient id="tv-caf-latte" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#D97706"/><stop offset="70%" stop-color="#92400E"/><stop offset="100%" stop-color="#451A03"/></radialGradient>
      <linearGradient id="tv-caf-crois" x1="38" y1="36" x2="57" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FBBF24"/><stop offset="60%" stop-color="#D97706"/><stop offset="100%" stop-color="#92400E"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="54" rx="25" ry="4.5" fill="url(#tv-caf-sh)"/>
    <!-- Rising warm coffee steam -->
    <path d="M21 18C19 14 23 11 21 7" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round" opacity="0.8"/>
    <path d="M29 16C27 12 31 9 29 5" stroke="#E2E8F0" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/>
    <path d="M36 18C34 14 38 11 36 7" stroke="#CBD5E1" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/>
    <!-- Porcelain saucer -->
    <ellipse cx="28" cy="48.5" rx="20" ry="5.5" fill="#E2E8F0" stroke="#94A3B8" stroke-width="1"/>
    <ellipse cx="28" cy="47.5" rx="15" ry="3.5" fill="#F8FAFC"/>
    <!-- Cup handle -->
    <path d="M41 29H44.5C47.8 29 49.5 31.5 49.5 34.5C49.5 37.5 47.5 40 44 40H40" stroke="#94A3B8" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M41 29H44.5C47.5 29 49 31.5 49 34.5C49 37.5 47 39.5 44 39.5H40" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round"/>
    <!-- Cup ceramic body -->
    <path d="M13 26H43V36C43 43.2 36.5 47.5 28 47.5C19.5 47.5 13 43.2 13 36V26Z" fill="url(#tv-caf-cup)" stroke="#94A3B8" stroke-width="1"/>
    <rect x="17" y="29" width="3.5" height="12" rx="1.7" fill="#FFFFFF" opacity="0.75"/>
    <!-- Espresso + rosetta latte foam art -->
    <ellipse cx="28" cy="26" rx="15" ry="4.5" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
    <ellipse cx="28" cy="26.3" rx="12.5" ry="3.2" fill="url(#tv-caf-latte)"/>
    <path d="M25 26.3C26.2 24.8 28 24.8 28 26.3C28 24.8 29.8 24.8 31 26.3C31 27.6 28 29 28 29C28 29 25 27.6 25 26.3Z" fill="#FEF3C7"/>
    <!-- Flaky golden croissant beside saucer -->
    <path d="M41 47C42 42 48 39 54 41C57 42.5 58 46.5 56 49.5C53 51.5 46 51.5 41 47Z" fill="url(#tv-caf-crois)" stroke="#78350F" stroke-width="0.9"/>
    <path d="M46 41.5L47 49M51 41.5L51.5 49.5" stroke="#78350F" stroke-width="0.9" opacity="0.65"/>
    <!-- Roasted coffee beans -->
    <ellipse cx="14" cy="52" rx="2.5" ry="1.7" transform="rotate(-20 14 52)" fill="#451A03"/>
    <ellipse cx="20" cy="53.5" rx="2.3" ry="1.6" transform="rotate(15 20 53.5)" fill="#78350F"/>
  </svg>`,

  stairs: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-str-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.25"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-str-wood" x1="10" y1="18" x2="54" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F59E0B"/><stop offset="50%" stop-color="#B45309"/><stop offset="100%" stop-color="#78350F"/></linearGradient>
      <linearGradient id="tv-str-riser" x1="12" y1="22" x2="54" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FEF3C7"/><stop offset="100%" stop-color="#E2E8F0"/></linearGradient>
      <linearGradient id="tv-str-bucket" x1="42" y1="40" x2="56" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#0369A1"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="25" ry="4" fill="url(#tv-str-sh)"/>
    <!-- Warm wooden handrail & vertical balusters -->
    <line x1="14" y1="26" x2="14" y2="44" stroke="#78350F" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="25" y1="20" x2="25" y2="38" stroke="#78350F" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="36" y1="14" x2="36" y2="30" stroke="#78350F" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="47" y1="8" x2="47" y2="23" stroke="#78350F" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M9 28L51 6" stroke="#92400E" stroke-width="4" stroke-linecap="round"/>
    <path d="M9 27.2L51 5.2" stroke="#FBBF24" stroke-width="1" stroke-linecap="round" opacity="0.65"/>
    <!-- 4 ascending sunlit oak staircase steps -->
    <polygon points="37,22 56,22 56,25 37,25" fill="url(#tv-str-wood)" stroke="#78350F" stroke-width="0.8"/>
    <rect x="37" y="25" width="19" height="6" fill="url(#tv-str-riser)" stroke="#94A3B8" stroke-width="0.7"/>
    <polygon points="27,31 54,31 54,34 27,34" fill="url(#tv-str-wood)" stroke="#78350F" stroke-width="0.8"/>
    <rect x="27" y="34" width="27" height="6" fill="url(#tv-str-riser)" stroke="#94A3B8" stroke-width="0.7"/>
    <polygon points="17,40 52,40 52,43 17,43" fill="url(#tv-str-wood)" stroke="#78350F" stroke-width="0.8"/>
    <rect x="17" y="43" width="35" height="6" fill="url(#tv-str-riser)" stroke="#94A3B8" stroke-width="0.7"/>
    <polygon points="8,49 54,49 54,53.5 8,53.5" fill="url(#tv-str-wood)" stroke="#78350F" stroke-width="0.9"/>
    <!-- Cleaning bucket on lower landing -->
    <path d="M43 43H55L53 54H45L43 43Z" fill="url(#tv-str-bucket)" stroke="#075985" stroke-width="0.9"/>
    <path d="M43.5 43C45 38 53 38 54.5 43" stroke="#94A3B8" stroke-width="1.3" fill="none"/>
    <ellipse cx="49" cy="43" rx="6" ry="1.4" fill="#BAE6FD"/>
  </svg>`,

  tech: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-tec-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.28"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-tec-scr" x1="12" y1="14" x2="48" y2="38" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#1E3A8A"/><stop offset="50%" stop-color="#0F172A"/><stop offset="100%" stop-color="#1E1B4B"/></linearGradient>
      <linearGradient id="tv-tec-alu" x1="6" y1="42" x2="54" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#E2E8F0"/><stop offset="50%" stop-color="#CBD5E1"/><stop offset="100%" stop-color="#64748B"/></linearGradient>
      <linearGradient id="tv-tec-mic" x1="48" y1="18" x2="57" y2="34" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="55%" stop-color="#64748B"/><stop offset="100%" stop-color="#1E293B"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="54" rx="25" ry="4" fill="url(#tv-tec-sh)"/>
    <!-- Aluminum laptop screen lid -->
    <rect x="10" y="13" width="38" height="27" rx="3" fill="#334155" stroke="#0F172A" stroke-width="1"/>
    <rect x="12.5" y="15.5" width="33" height="22" rx="1.5" fill="url(#tv-tec-scr)"/>
    <!-- Glowing code / audio mixer UI on screen -->
    <rect x="15" y="18" width="12" height="2" rx="1" fill="#38BDF8"/>
    <rect x="15" y="22" width="18" height="2" rx="1" fill="#A78BFA"/>
    <rect x="15" y="26" width="9" height="2" rx="1" fill="#34D399"/>
    <rect x="26" y="26" width="11" height="2" rx="1" fill="#FBBF24"/>
    <path d="M15 33L18 30L21 34L25 29L29 33L33 30L37 33L42 29" stroke="#38BDF8" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Aluminum keyboard deck -->
    <path d="M6 40H52L56 49.5C56.3 50.8 55.2 52 53.8 52H4.2C2.8 52 1.7 50.8 2 49.5L6 40Z" fill="url(#tv-tec-alu)" stroke="#475569" stroke-width="1"/>
    <rect x="10" y="42" width="38" height="4.5" rx="1" fill="#334155"/>
    <rect x="23" y="47.5" width="12" height="3" rx="0.8" fill="#94A3B8"/>
    <!-- Studio condenser microphone on stand (right side) -->
    <rect x="49" y="34" width="6" height="12" rx="1.5" fill="#1E293B"/>
    <rect x="47" y="49" width="10" height="3" rx="1.5" fill="#334155" stroke="#0F172A" stroke-width="0.8"/>
    <line x1="52" y1="35" x2="52" y2="49" stroke="#475569" stroke-width="2.2"/>
    <rect x="47.5" y="18" width="9" height="14" rx="4.5" fill="url(#tv-tec-mic)" stroke="#334155" stroke-width="0.9"/>
    <path d="M48.5 22H55.5M48.5 25H55.5M48.5 28H55.5" stroke="#1E293B" stroke-width="0.8" opacity="0.6"/>
  </svg>`,

  general: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-gen-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0F172A" stop-opacity="0.25"/><stop offset="100%" stop-color="#0F172A" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-gen-wood" x1="12" y1="12" x2="50" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#B45309"/><stop offset="100%" stop-color="#78350F"/></linearGradient>
      <linearGradient id="tv-gen-clip" x1="23" y1="6" x2="39" y2="15" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FEF08A"/><stop offset="50%" stop-color="#CBD5E1"/><stop offset="100%" stop-color="#64748B"/></linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="22" ry="4" fill="url(#tv-gen-sh)"/>
    <!-- Warm wooden clipboard -->
    <rect x="13" y="10" width="36" height="45" rx="4" fill="url(#tv-gen-wood)" stroke="#451A03" stroke-width="1"/>
    <!-- Crisp off-white checklist sheet -->
    <rect x="16.5" y="14" width="29" height="37" rx="2" fill="#FFFDF9" stroke="#CBD5E1" stroke-width="0.8"/>
    <!-- Metallic clipboard clasp -->
    <rect x="23" y="7" width="16" height="7" rx="2.5" fill="url(#tv-gen-clip)" stroke="#475569" stroke-width="0.9"/>
    <circle cx="31" cy="9.5" r="1.4" fill="#475569"/>
    <!-- Checklist checkmarks + lines -->
    <path d="M20 22L22 24L25.5 20" stroke="#16A34A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="28" y="21.5" width="13.5" height="2" rx="1" fill="#64748B"/>
    <path d="M20 30L22 32L25.5 28" stroke="#16A34A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="28" y="29.5" width="12" height="2" rx="1" fill="#64748B"/>
    <rect x="20" y="37" width="4.5" height="4.5" rx="1" stroke="#94A3B8" stroke-width="1.3"/>
    <rect x="28" y="38.2" width="11" height="2" rx="1" fill="#94A3B8"/>
    <!-- Emerald verified seal badge -->
    <circle cx="44" cy="46" r="8" fill="#16A34A" stroke="#FFFFFF" stroke-width="1.5"/>
    <path d="M40.5 46L43 48.5L47.8 43.2" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Angled metallic pen -->
    <g transform="rotate(32 52 24)">
      <rect x="49" y="13" width="4" height="20" rx="1.2" fill="#2563EB" stroke="#1E3A8A" stroke-width="0.8"/>
      <polygon points="49,33 53,33 51,37" fill="#FDE68A" stroke="#78350F" stroke-width="0.7"/>
    </g>
  </svg>`,

  lotus: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="tv-lot-glow" cx="50%" cy="42%" r="48%"><stop offset="0%" stop-color="#FEF9C3" stop-opacity="0.85"/><stop offset="65%" stop-color="#BAE6FD" stop-opacity="0.2"/><stop offset="100%" stop-color="#BAE6FD" stop-opacity="0"/></radialGradient>
      <linearGradient id="tv-lot-pad" x1="12" y1="44" x2="52" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#34D399"/><stop offset="50%" stop-color="#059669"/><stop offset="100%" stop-color="#065F46"/></linearGradient>
      <linearGradient id="tv-lot-p1" x1="32" y1="10" x2="32" y2="42" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="45%" stop-color="#FBCFE8"/><stop offset="100%" stop-color="#DB2777"/></linearGradient>
      <linearGradient id="tv-lot-p2" x1="14" y1="20" x2="50" y2="44" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFF1F2"/><stop offset="55%" stop-color="#F472B6"/><stop offset="100%" stop-color="#9D174D"/></linearGradient>
      <radialGradient id="tv-lot-gold" cx="50%" cy="40%" r="60%"><stop offset="0%" stop-color="#FEF08A"/><stop offset="100%" stop-color="#D97706"/></radialGradient>
    </defs>
    <!-- Soft spiritual aura behind lotus -->
    <circle cx="32" cy="30" r="24" fill="url(#tv-lot-glow)"/>
    <!-- Rippled pond water & emerald lily pad -->
    <ellipse cx="32" cy="51" rx="24" ry="5" stroke="#0E7490" stroke-width="1" opacity="0.45"/>
    <path d="M11 47C11 43 20 40 32 40C44 40 53 43 53 47C53 50.5 44 53.5 32 53.5C21 53.5 13 51 11 47ZM32 47L45 43" fill="url(#tv-lot-pad)" stroke="#064E3B" stroke-width="0.9"/>
    <!-- Back outer lotus petals -->
    <path d="M21 40C11 36 8 27 11 21C18 22 24 28 27 38Z" fill="url(#tv-lot-p2)" stroke="#9D174D" stroke-width="0.8"/>
    <path d="M43 40C53 36 56 27 53 21C46 22 40 28 37 38Z" fill="url(#tv-lot-p2)" stroke="#9D174D" stroke-width="0.8"/>
    <!-- Lower wide foreground petals -->
    <path d="M23 44C12 45 7 40 7 35C14 33 22 36 27 42Z" fill="url(#tv-lot-p1)" stroke="#BE185D" stroke-width="0.8"/>
    <path d="M41 44C52 45 57 40 57 35C50 33 42 36 37 42Z" fill="url(#tv-lot-p1)" stroke="#BE185D" stroke-width="0.8"/>
    <!-- Mid inner petals -->
    <path d="M26 42C19 34 19 22 24 16C29 22 31 31 31 41Z" fill="url(#tv-lot-p1)" stroke="#BE185D" stroke-width="0.8"/>
    <path d="M38 42C45 34 45 22 40 16C35 22 33 31 33 41Z" fill="url(#tv-lot-p1)" stroke="#BE185D" stroke-width="0.8"/>
    <!-- Golden stamen halo peeking in center -->
    <ellipse cx="32" cy="28" rx="4.5" ry="2.5" fill="url(#tv-lot-gold)"/>
    <!-- Center upright sacred petal -->
    <path d="M32 10C37.5 18 39 29 36 42C34 43 30 43 28 42C25 29 26.5 18 32 10Z" fill="url(#tv-lot-p1)" stroke="#BE185D" stroke-width="0.9"/>
    <path d="M32 14C34 21 34 30 32 40" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
    <!-- Dewdrop sparkles -->
    <circle cx="15" cy="36" r="1.1" fill="#FFFFFF" opacity="0.85"/>
    <circle cx="49" cy="36" r="1.1" fill="#FFFFFF" opacity="0.85"/>
  </svg>`,
};

export const MODELOS_TAREFAS: TaskModelo[] = [
  { icone: '🧑‍🍳', titulo: 'Ayudante Cocina', categoria: 'Cozinha', inicio: '10:00', fim: '14:00', cor: '#FAB80E', desc: 'Ajudar na cozinha, preparar e apoiar o cozinheiro.', rotina: true },
  { icone: '🫕', titulo: 'Lavar y secar ollas', categoria: 'Cozinha', inicio: '15:00', fim: '15:45', cor: '#F97316', desc: 'Lavar, secar e guardar as panelas.', rotina: true },
  { icone: '🧹', titulo: 'Limpiar cocina', categoria: 'Cozinha', inicio: '19:15', fim: '20:00', cor: '#FAB80E', desc: 'Limpar bancadas, fogão e chão da cozinha.', rotina: false },
  { icone: '🌳', titulo: 'Exteriores', categoria: 'Exteriores', inicio: '10:00', fim: '13:00', cor: '#16A34A', desc: 'Cuidar dos exteriores, varrer e ordenar.', rotina: false },
  { icone: '🌿', titulo: 'Limpiar y ordenar Patio exterior', categoria: 'Exteriores', inicio: '12:00', fim: '14:00', cor: '#16A34A', desc: 'Limpar e ordenar o pátio exterior.', rotina: false },
  { icone: '💻', titulo: 'Programar', categoria: 'Técnica', inicio: '15:00', fim: '17:00', cor: '#2563EB', desc: 'Trabalho de programação / sistema.', rotina: false },
  { icone: '🛕', titulo: 'Limpiar Templo A FONDO', categoria: 'Templo', inicio: '10:00', fim: '12:00', cor: '#3E7480', desc: 'Limpeza profunda do templo e sala de meditação.', rotina: true },
  { icone: '⛩️', titulo: 'Entrada Templo + escaleras', categoria: 'Templo', inicio: '10:00', fim: '11:00', cor: '#3E7480', desc: 'Limpar entrada do templo e escadas.', rotina: false },
  { icone: '🧘', titulo: 'Limpiar esterillas', categoria: 'Templo', inicio: '11:00', fim: '12:00', cor: '#31B9B0', desc: 'Limpar e arrumar as esterillas (ex: hab 5 e 6).', rotina: false },
  { icone: '🚽', titulo: 'Baños Templo', categoria: 'Banheiros', inicio: '12:00', fim: '13:00', cor: '#0284C7', desc: 'Limpar os banheiros do templo.', rotina: true },
  { icone: '🗄️', titulo: 'Limpiar oficina', categoria: 'Oficina', inicio: '13:00', fim: '14:00', cor: '#475569', desc: 'Limpar e ordenar a oficina.', rotina: false },
  { icone: '🍽️', titulo: 'Limpieza comedor A FONDO', categoria: 'Comedor', inicio: '15:00', fim: '17:00', cor: '#E11D48', desc: 'Limpeza profunda do comedor.', rotina: false },
  { icone: '🛏️', titulo: 'Limpiar Habitación', categoria: 'Quartos', inicio: '10:00', fim: '11:00', cor: '#4F46E5', desc: 'Limpar quarto — indica o número no título (ex: Hab 23).', rotina: false },
  { icone: '👕', titulo: 'Colgar ropa en Tushita', categoria: 'Lavandería', inicio: '11:00', fim: '12:00', cor: '#0D9488', desc: 'Estender roupa em Tushita.', rotina: false },
  { icone: '⛪', titulo: 'Capilla', categoria: 'Capela', inicio: '12:00', fim: '13:00', cor: '#7C3AED', desc: 'Limpar e arrumar a capela.', rotina: false },
  { icone: '🚽', titulo: 'Baños', categoria: 'Banheiros', inicio: '13:00', fim: '14:00', cor: '#0284C7', desc: 'Limpar banheiros — indica o número (ex: Baños 9, 15).', rotina: false },
  { icone: '🧺', titulo: 'Recoger ropa en Tushita y guardar', categoria: 'Lavandería', inicio: '16:00', fim: '17:00', cor: '#0D9488', desc: 'Recolher roupa em Tushita e guardar.', rotina: false },
  { icone: '🍽️', titulo: 'Recoger comedor y limpieza A FONDO', categoria: 'Comedor', inicio: '15:00', fim: '17:00', cor: '#E11D48', desc: 'Recolher comedor e limpeza profunda.', rotina: false },
  { icone: '📚', titulo: 'Terraza, pasillo, biblioteca', categoria: 'Limpeza Geral', inicio: '11:00', fim: '12:00', cor: '#CA8A04', desc: 'Limpar terraço, corredor e biblioteca.', rotina: false },
  { icone: '🏕️', titulo: 'Baños camping', categoria: 'Banheiros', inicio: '12:00', fim: '13:00', cor: '#0EA5E9', desc: 'Limpar banheiros do camping.', rotina: false },
  { icone: '🪑', titulo: 'Montar comedor', categoria: 'Comedor', inicio: '13:30', fim: '14:00', cor: '#FB7185', desc: 'Montar mesas e cadeiras do comedor.', rotina: true },
  { icone: '🪑', titulo: 'Montar comedor (tarde)', categoria: 'Comedor', inicio: '18:00', fim: '18:30', cor: '#FB7185', desc: 'Montar comedor para o jantar.', rotina: false },
  { icone: '🧺', titulo: 'Limpiar lavandería y guardar trapos', categoria: 'Lavandería', inicio: '15:00', fim: '16:00', cor: '#0D9488', desc: 'Limpar lavanderia e guardar panos.', rotina: false },
  { icone: '🥫', titulo: 'Recoger comedor y despensa', categoria: 'Comedor', inicio: '19:15', fim: '20:00', cor: '#F43F5E', desc: 'Recolher comedor e ordenar despensa.', rotina: false },
  { icone: '🪜', titulo: 'Pasillo, escaleras, Potala', categoria: 'Limpeza Geral', inicio: '15:00', fim: '16:00', cor: '#CA8A04', desc: 'Limpar corredor 15, escadas e Potala.', rotina: false },
  { icone: '☕', titulo: 'Limpiar Café de la Paz', categoria: 'Café de la Paz', inicio: '16:00', fim: '17:00', cor: '#B45309', desc: 'Limpar o Café de la Paz.', rotina: false },
  { icone: '🛕', titulo: 'Limpiar Templo', categoria: 'Templo', inicio: '10:00', fim: '11:00', cor: '#3E7480', desc: 'Limpeza leve / manutenção do templo.', rotina: false },
  { icone: '🛏️', titulo: 'Limpiar Habitación A FONDO', categoria: 'Quartos', inicio: '10:00', fim: '12:00', cor: '#4F46E5', desc: 'Limpeza profunda de quarto.', rotina: false },
];

export const TASK_CATEGORY_CARDS: CategoryCardPreset[] = [
  { categoria: 'Cozinha', key: 'kitchen', label: 'Cozinha' },
  { categoria: 'Panelas', key: 'pots', label: 'Panelas' },
  { categoria: 'Templo', key: 'temple', label: 'Templo' },
  { categoria: 'Tapetes', key: 'mats', label: 'Tapetes' },
  { categoria: 'Banheiros', key: 'bath', label: 'Banheiros' },
  { categoria: 'Quartos', key: 'rooms', label: 'Quartos' },
  { categoria: 'Lavandería', key: 'laundry', label: 'Lavanderia' },
  { categoria: 'Comedor', key: 'dining', label: 'Comedor' },
  { categoria: 'Exteriores', key: 'garden', label: 'Exteriores' },
  { categoria: 'Capela', key: 'shrine', label: 'Capela' },
  { categoria: 'Oficina', key: 'office', label: 'Oficina' },
  { categoria: 'Limpeza Geral', key: 'library', label: 'Limpeza Geral' },
  { categoria: 'Café de la Paz', key: 'cafe', label: 'Café de la Paz' },
  { categoria: 'Técnica', key: 'tech', label: 'Técnica' },
];

export const CATEGORIAS_PADRAO: DefaultCategoria[] = [
  { nome: 'Cozinha', icone: 'kitchen', cor: '#B37E00' },
  { nome: 'Templo', icone: 'temple', cor: '#3E7480' },
  { nome: 'Quartos', icone: 'rooms', cor: '#4338CA' },
  { nome: 'Banheiros', icone: 'bath', cor: '#0369A1' },
  { nome: 'Comedor', icone: 'dining', cor: '#BE123C' },
  { nome: 'Lavandería', icone: 'laundry', cor: '#0F766E' },
  { nome: 'Exteriores', icone: 'garden', cor: '#15803D' },
  { nome: 'Limpeza Geral', icone: 'library', cor: '#A16207' },
  { nome: 'Oficina', icone: 'office', cor: '#334155' },
  { nome: 'Café de la Paz', icone: 'cafe', cor: '#92400E' },
  { nome: 'Capela', icone: 'shrine', cor: '#6D28D9' },
  { nome: 'Técnica', icone: 'tech', cor: '#1D4ED8' },
];

function normLocal(s?: string | null): string {
  return String(s || '')
    .trim()
    .toLowerCase();
}

export function getTaskVisual(titulo?: string | null, categoria?: string | null, forcedIconKey?: string | null): TaskVisualInfo {
  const base = detectTaskVisual(titulo, categoria);
  if (forcedIconKey && SVG_ICONS[forcedIconKey]) {
    return { ...base, key: forcedIconKey };
  }
  return base;
}

export function getScopedTaskSvg(iconKey?: string | null, scope?: string | number): string {
  const raw = (iconKey && SVG_ICONS[iconKey]) || SVG_ICONS.general;
  if (scope == null || scope === '') return raw;
  const cleanScope = String(scope).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanScope) return raw;
  return raw
    .replace(/id="tv-/g, `id="tv-${cleanScope}-`)
    .replace(/url\(#tv-/g, `url(#tv-${cleanScope}-`);
}

function detectTaskVisual(titulo?: string | null, categoria?: string | null): TaskVisualInfo {
  const s = `${normLocal(titulo)} ${normLocal(categoria)}`;
  if (s.includes('olla') || s.includes('panela')) {
    return {
      key: 'pots',
      emoji: '🫕',
      label: 'Cozinha · Panelas',
      catAuto: 'Cozinha',
      descAuto: 'Lavar, secar e guardar as panelas grandes.',
      bg: '#FFF7ED',
      color: '#C2410C',
      border: '#FED7AA',
    };
  }
  if (s.includes('cocina') || s.includes('cozinha') || s.includes('cuina') || s.includes('despensa') || s.includes('ayudante')) {
    return {
      key: 'kitchen',
      emoji: '🧑‍🍳',
      label: 'Cozinha · Preparo & Limpeza',
      catAuto: 'Cozinha',
      descAuto: 'Apoio na cozinha, bancadas e organização dos alimentos.',
      bg: '#FFF8E1',
      color: '#B37E00',
      border: '#F3D17A',
    };
  }
  if (s.includes('comedor') || s.includes('refeit') || s.includes('montar')) {
    return {
      key: 'dining',
      emoji: '🍽️',
      label: 'Refeitório / Comedor',
      catAuto: 'Comedor',
      descAuto: 'Preparar, limpar e recolher mesas do refeitório.',
      bg: '#FFF1F2',
      color: '#BE123C',
      border: '#FECDD3',
    };
  }
  if (s.includes('esterilla') || s.includes('tapete')) {
    return {
      key: 'mats',
      emoji: '🧘',
      label: 'Templo · Tapetes & Almofadas',
      catAuto: 'Templo',
      descAuto: 'Alinhar, limpar e organizar esterillas e almofadas.',
      bg: '#EAF2F4',
      color: '#3E7480',
      border: '#BBD6DC',
    };
  }
  if (s.includes('templo') || s.includes('medit') || s.includes('entrada templo')) {
    return {
      key: 'temple',
      emoji: '🛕',
      label: 'Templo · Sala de Meditação',
      catAuto: 'Templo',
      descAuto: 'Limpeza cuidadosa do templo, entrada e sala de meditação.',
      bg: '#EAF2F4',
      color: '#3E7480',
      border: '#BBD6DC',
    };
  }
  if (s.includes('escalera') || s.includes('escada') || s.includes('potala')) {
    return {
      key: 'stairs',
      emoji: '🪜',
      label: 'Escadas & Corredores',
      catAuto: 'Limpeza Geral',
      descAuto: 'Varrer e limpar escadas, degraus e corredores.',
      bg: '#ECFDF5',
      color: '#15803D',
      border: '#BBF7D0',
    };
  }
  if (s.includes('capilla') || s.includes('capela') || s.includes('altar')) {
    return {
      key: 'shrine',
      emoji: '⛪',
      label: 'Capela · Altar & Oferendas',
      catAuto: 'Capela',
      descAuto: 'Limpar e organizar a capela e o altar.',
      bg: '#F5F3FF',
      color: '#6D28D9',
      border: '#DDD6FE',
    };
  }
  if (s.includes('baño') || s.includes('bano') || s.includes('banheiro') || s.includes('banho') || s.includes('camping')) {
    return {
      key: 'bath',
      emoji: '🚽',
      label: 'Banheiros · Higienização',
      catAuto: 'Banheiros',
      descAuto: 'Higienizar pias, sanitas, espelhos e repor papel.',
      bg: '#F0F9FF',
      color: '#0369A1',
      border: '#BAE6FD',
    };
  }
  if (s.includes('habitaci') || s.includes('quarto') || s.includes('cama') || s.includes('hab ')) {
    return {
      key: 'rooms',
      emoji: '🛏️',
      label: 'Quartos · Troca & Arrumação',
      catAuto: 'Quartos',
      descAuto: 'Limpar quarto, ventilar e preparar camas.',
      bg: '#EEF2FF',
      color: '#4338CA',
      border: '#C7D2FE',
    };
  }
  if (s.includes('lavander') || s.includes('ropa') || s.includes('roupa') || s.includes('tushita') || s.includes('trapo')) {
    return {
      key: 'laundry',
      emoji: '🧺',
      label: 'Lavanderia · Roupas',
      catAuto: 'Lavandería',
      descAuto: 'Lavar, estender, recolher e dobrar roupas.',
      bg: '#F0FDFA',
      color: '#0F766E',
      border: '#99F6E4',
    };
  }
  if (s.includes('exterior') || s.includes('patio') || s.includes('jardim') || s.includes('jardin') || s.includes('terraza')) {
    return {
      key: 'garden',
      emoji: '🌿',
      label: 'Exteriores · Jardim & Pátio',
      catAuto: 'Exteriores',
      descAuto: 'Varrer folhas, regar plantas e ordenar áreas externas.',
      bg: '#ECFDF5',
      color: '#15803D',
      border: '#BBF7D0',
    };
  }
  if (s.includes('oficina') || s.includes('recep')) {
    return {
      key: 'office',
      emoji: '🗄️',
      label: 'Oficina · Organização',
      catAuto: 'Oficina',
      descAuto: 'Limpar e organizar a oficina e materiais.',
      bg: '#F8FAFC',
      color: '#334155',
      border: '#CBD5E1',
    };
  }
  if (s.includes('biblioteca') || s.includes('pasillo') || s.includes('livraria')) {
    return {
      key: 'library',
      emoji: '📚',
      label: 'Biblioteca & Corredores',
      catAuto: 'Limpeza Geral',
      descAuto: 'Limpar terraço, corredores e organizar biblioteca.',
      bg: '#FEFCE8',
      color: '#A16207',
      border: '#FEF08A',
    };
  }
  if (s.includes('café') || s.includes('cafe')) {
    return {
      key: 'cafe',
      emoji: '☕',
      label: 'Café de la Paz',
      catAuto: 'Café de la Paz',
      descAuto: 'Limpar balcão, mesas e organizar o Café de la Paz.',
      bg: '#FFFBEB',
      color: '#92400E',
      border: '#FDE68A',
    };
  }
  if (s.includes('programar') || s.includes('tecnic') || s.includes('técnic') || s.includes('som')) {
    return {
      key: 'tech',
      emoji: '💻',
      label: 'Suporte Técnico',
      catAuto: 'Técnica',
      descAuto: 'Apoio técnico, sistema ou som.',
      bg: '#EFF6FF',
      color: '#1D4ED8',
      border: '#BFDBFE',
    };
  }
  return {
    key: 'general',
    emoji: '✅',
    label: categoria || 'Atividade Geral',
    catAuto: categoria || '',
    descAuto: 'Realizar a atividade atribuída e marcar como feita ao terminar.',
    bg: '#EAF2F4',
    color: '#3E7480',
    border: '#CBE0E5',
  };
}
