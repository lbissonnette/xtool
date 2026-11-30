// Card → SVG, for previews and for people who want the artwork elsewhere.
// Engraves are drawn as a wood-burn shade, cuts as red hairlines.
import { fmt, toPathData } from './geometry.ts';
import { pngDataUrl } from './png.ts';
import type { Card } from './types.ts';
import { LAYERS } from './types.ts';

export interface SvgOptions {
  /** "preview" mimics burnt wood; "layers" uses Studio layer colours. */
  style?: 'preview' | 'layers';
  background?: string;
}

const burn = (shade: number): string => {
  // Light birch (#e9d3ae) → dark burn (#3b2414).
  const t = Math.min(1, Math.max(0, shade));
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  return `rgb(${mix(0xe9, 0x3b)},${mix(0xd3, 0x24)},${mix(0xae, 0x14)})`;
};

export function cardToSvg(card: Card, opts: SvgOptions = {}): string {
  const style = opts.style ?? 'preview';
  const pad = 2;
  const parts: string[] = [];
  const bg = opts.background ?? (style === 'preview' ? '#efdcbc' : '#ffffff');
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(-pad)} ${fmt(-pad)} ${fmt(card.width + 2 * pad)} ${fmt(card.height + 2 * pad)}" width="${fmt(card.width + 2 * pad)}mm" height="${fmt(card.height + 2 * pad)}mm">`,
  );
  parts.push(`<title>${escapeXml(card.title)}</title>`);
  parts.push(`<rect x="0" y="0" width="${fmt(card.width)}" height="${fmt(card.height)}" rx="3" fill="${bg}"/>`);
  for (const el of card.elements) {
    const layerColor = LAYERS.find((l) => l.key === el.layer)!.color;
    const off = el.process.output === false;
    const name = escapeXml(el.name);
    if (el.kind === 'bitmap') {
      // Preview the wedge with the same burn ramp as everything else.
      const cols: string[] = [];
      const step = el.width / el.pxWidth;
      let start = 0;
      for (let px = 1; px <= el.pxWidth; px++) {
        if (px === el.pxWidth || el.gray[px] !== el.gray[start]) {
          const g = el.gray[start];
          const fill = style === 'preview' ? burn(0.9 * (1 - g / 255)) : `rgb(${g},${g},${g})`;
          cols.push(`<rect x="${fmt(el.x + start * step)}" y="${fmt(el.y)}" width="${fmt((px - start) * step + 0.01)}" height="${fmt(el.height)}" fill="${fill}"/>`);
          start = px;
        }
      }
      if (style === 'layers') {
        parts.push(`<image data-name="${name}" x="${fmt(el.x)}" y="${fmt(el.y)}" width="${fmt(el.width)}" height="${fmt(el.height)}" preserveAspectRatio="none" href="${pngDataUrl(el.png)}"/>`);
      } else {
        parts.push(`<g data-name="${name}">${cols.join('')}</g>`);
      }
      continue;
    }
    const d = toPathData(el.subpaths);
    const opacity = off ? ' opacity="0.35"' : '';
    if (el.fill) {
      const fill = style === 'preview' ? burn(el.shade ?? 0.7) : layerColor;
      parts.push(`<path data-name="${name}" d="${d}" fill="${fill}" fill-rule="nonzero"${opacity}/>`);
    } else if (el.process.op === 'cut') {
      const dash = off ? ' stroke-dasharray="1 0.6"' : '';
      const stroke = style === 'preview' ? (el.layer === 'outline' ? '#7a5230' : '#c0392b') : layerColor;
      parts.push(`<path data-name="${name}" d="${d}" fill="none" stroke="${stroke}" stroke-width="0.25"${dash}${opacity}/>`);
    } else {
      const stroke = style === 'preview' ? burn(el.shade ?? 0.55) : layerColor;
      parts.push(`<path data-name="${name}" d="${d}" fill="none" stroke="${stroke}" stroke-width="0.2"${opacity}/>`);
    }
  }
  parts.push('</svg>');
  return parts.join('\n');
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
}
