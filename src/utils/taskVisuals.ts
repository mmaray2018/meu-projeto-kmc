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
  pots: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18"/><path d="M5 10v7a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4v-7"/><path d="M8 6c0-1 .5-2 1.5-2S11 5 11 6"/><path d="M13 6c0-1 .5-2 1.5-2S16 5 16 6"/><path d="M2 10h2"/><path d="M20 10h2"/></svg>`,
  kitchen: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z"/><path d="M6 17h12"/></svg>`,
  dining: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`,
  temple: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10l10-6 10 6"/><path d="M4 10h16"/><path d="M6 10v9"/><path d="M10 10v9"/><path d="M14 10v9"/><path d="M18 10v9"/><path d="M3 19h18"/><circle cx="12" cy="7" r="1"/></svg>`,
  mats: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c2.5 3 4 5.5 4 8a4 4 0 1 1-8 0c0-2.5 1.5-5 4-8Z"/><path d="M5 12c2 0 3.5 1 4.5 2.5"/><path d="M19 12c-2 0-3.5 1-4.5 2.5"/><path d="M4 19h16"/></svg>`,
  shrine: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c1.8 2.2 3 4 3 6a3 3 0 1 1-6 0c0-2 1.2-3.8 3-6Z"/><path d="M9 14h6v7H9z"/><path d="M5 21h14"/></svg>`,
  bath: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/><path d="M9.5 14.5a3 3 0 0 0 4 2.8"/></svg>`,
  rooms: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>`,
  laundry: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.38 3.46L16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>`,
  garden: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-7"/><path d="M7 15h10l-3-6h2l-4-6-4 6h2l-3 6Z"/><path d="M5 22h14"/></svg>`,
  office: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
  library: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
  cafe: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" x2="6" y1="2" y2="4"/><line x1="10" x2="10" y1="2" y2="4"/><line x1="14" x2="14" y1="2" y2="4"/></svg>`,
  stairs: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h4v-4h4v-4h4V8h6"/><path d="M3 20v-4h4v-4h4V8h4V4h6"/></svg>`,
  tech: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"/></svg>`,
  general: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/></svg>`,
  lotus: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4c2.4 3 3.4 5.8 3.4 8.5A3.4 3.4 0 0 1 12 16a3.4 3.4 0 0 1-3.4-3.5C8.6 9.8 9.6 7 12 4Z"/><path d="M8.7 13.8C6 12.6 4.2 10.6 3.5 8c2.7.2 5 1.5 6.3 3.7"/><path d="M15.3 13.8C18 12.6 19.8 10.6 20.5 8c-2.7.2-5 1.5-6.3 3.7"/><path d="M6.8 17c-2.3-.5-4-1.8-4.8-3.5 2-.5 4-.1 5.6 1"/><path d="M17.2 17c2.3-.5 4-1.8 4.8-3.5-2-.5-4-.1-5.6 1"/><path d="M5 19.5c2.2-1 4.5-1.5 7-1.5s4.8.5 7 1.5"/></svg>`,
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
