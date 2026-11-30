import type { LangCode } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { PLAN_STEP_PALETTE, SVG_ICONS, getTaskVisual } from './taskVisuals';

export interface ExportablePlanStep {
  horario?: string;
  titulo: string;
  categoria?: string;
  iconKey?: string;
}

export interface ExportablePlan {
  volunteer: string;
  dayLabel?: string;
  steps?: ExportablePlanStep[];
  tasks?: ExportablePlanStep[];
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapTextLines(str: string, maxChars: number): string[] {
  const words = String(str || '').trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

function extractSvgInner(svgHtml: string): string {
  const m = String(svgHtml || '').match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  return m ? m[1] : '';
}

const DEFAULT_DAYS: Record<LangCode, string[]> = {
  pt: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
  es: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  ca: ['Diumenge', 'Dilluns', 'Dimarts', 'Dimecres', 'Dijous', 'Divendres', 'Dissabte'],
};

export function getDefaultAiDayLabel(lang: LangCode = 'pt'): string {
  const days = DEFAULT_DAYS[lang] || DEFAULT_DAYS.pt;
  const d = new Date();
  return `${days[d.getDay()]} ${d.getDate()}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

export async function renderAiPlanPngBlob(
  plan: ExportablePlan,
  customDay?: string,
  lang: LangCode = 'pt'
): Promise<{ blob: Blob; filename: string }> {
  const steps = plan.tasks || plan.steps || [];
  const dayText = customDay || plan.dayLabel || getDefaultAiDayLabel(lang);
  const W = 720;
  const padX = 56;
  const boxW = W - padX * 2;
  const headerH = 128;
  const stepH = 112;
  const arrowH = 38;
  const thanksH = 124;
  const footerPad = 40;
  const totalH = headerH + steps.length * (stepH + arrowH) + thanksH + footerPad;

  let y = headerH;
  const stepsSvg = steps
    .map((task, idx) => {
      const pal = PLAN_STEP_PALETTE[idx % PLAN_STEP_PALETTE.length];
      const vis = getTaskVisual(task.titulo, task.categoria, task.iconKey);
      const innerIcon = extractSvgInner(SVG_ICONS[vis.key] || SVG_ICONS.general);
      const horarioTxt = String(task.horario || '').trim();
      const lines = wrapTextLines(task.titulo, 26);

      let textSvg = '';
      if (horarioTxt) {
        const horY = lines.length > 1 ? y + 40 : y + 48;
        textSvg += `<text x="${padX + 128}" y="${horY}" font-family="Inter, Arial, sans-serif" font-size="29" font-weight="900" fill="#1E2E2E">${escapeXml(horarioTxt)}</text>`;
        textSvg += lines
          .map(
            (ln, li) =>
              `<text x="${padX + 128}" y="${horY + 28 + li * 23}" font-family="Inter, Arial, sans-serif" font-size="21" font-weight="700" fill="#1E2E2E">${escapeXml(ln)}</text>`
          )
          .join('');
      } else {
        const lineStartY =
          lines.length === 1 ? y + 63 : lines.length === 2 ? y + 50 : y + 38;
        textSvg = lines
          .map(
            (ln, li) =>
              `<text x="${padX + 128}" y="${lineStartY + li * 26}" font-family="Inter, Arial, sans-serif" font-size="23" font-weight="800" fill="#1E2E2E">${escapeXml(ln)}</text>`
          )
          .join('');
      }

      const arrowY = y + stepH;
      const stepBlock = `
        <rect x="${padX}" y="${y}" width="${boxW}" height="${stepH}" rx="22" fill="${pal.bg}" stroke="${pal.border}" stroke-width="2"/>
        <g transform="translate(${padX + 34}, ${y + 28}) scale(2.3)" color="${pal.iconColor}" stroke="${pal.iconColor}" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${innerIcon}</g>
        ${textSvg}
        <line x1="${W / 2}" y1="${arrowY + 6}" x2="${W / 2}" y2="${arrowY + 30}" stroke="#94A3B8" stroke-width="2.5" stroke-linecap="round"/>
        <polyline points="${W / 2 - 8},${arrowY + 23} ${W / 2},${arrowY + 31} ${W / 2 + 8},${arrowY + 23}" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      `;
      y += stepH + arrowH;
      return stepBlock;
    })
    .join('');

  const lotusInner = extractSvgInner(SVG_ICONS.lotus);
  const trSet = TRANSLATIONS[lang] || TRANSLATIONS.pt;
  const thanksTitle = trSet.thanksTitle || 'OBRIGADO(A)!';
  const thanksLines = wrapTextLines(trSet.thanksDedication || '', 46);
  const svgDoc = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${totalH}" viewBox="0 0 ${W} ${totalH}">
    <rect width="${W}" height="${totalH}" fill="#FFFFFF"/>
    <text x="${padX}" y="76" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="42" font-weight="700" fill="#2B6CB0">${escapeXml(dayText)}</text>
    <text x="${W - padX}" y="78" text-anchor="end" font-family="Inter, Arial, sans-serif" font-size="44" font-weight="900" letter-spacing="1.5" fill="#D81B60">${escapeXml(String(plan.volunteer || '').toUpperCase())}</text>
    ${stepsSvg}
    <rect x="${padX}" y="${y}" width="${boxW}" height="${thanksH}" rx="22" fill="#74C2C2" stroke="#5DAFAF" stroke-width="2"/>
    <g transform="translate(${padX + 28}, ${y + 24}) scale(3.1)" color="#1F6F6F" stroke="#1F6F6F" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${lotusInner}</g>
    <text x="${padX + 132}" y="${y + 46}" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="900" fill="#FFFFFF">${escapeXml(thanksTitle)}</text>
    ${thanksLines
      .map(
        (ln, i) =>
          `<text x="${padX + 132}" y="${y + 72 + i * 18}" font-family="Inter, Arial, sans-serif" font-size="14.5" font-weight="600" fill="#0F3535">${escapeXml(ln)}</text>`
      )
      .join('')}
  </svg>`;

  const safeName = String(plan.volunteer || 'voluntario').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeDay = String(dayText).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Planning_${safeDay}_${safeName}.png`;

  const svgBlob = new Blob([svgDoc], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (e) => reject(e);
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível inicializar o canvas para gerar a imagem.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, totalH);
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((out) => {
        if (out) resolve(out);
        else reject(new Error('Falha ao converter a figura para PNG.'));
      }, 'image/png');
    });

    return { blob, filename };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadAiPlanPng(
  plan: ExportablePlan,
  customDay?: string,
  lang: LangCode = 'pt'
): Promise<void> {
  const { blob, filename } = await renderAiPlanPngBlob(plan, customDay, lang);
  triggerBlobDownload(blob, filename);
}
