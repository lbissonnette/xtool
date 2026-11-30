// Text → vector outlines. Labels are emitted as filled PATH objects rather
// than Studio TEXT objects: Studio's TEXT objects embed font caches that only
// Studio itself can produce, while paths import exactly as drawn.
import { FONT_META, GLYPHS } from './font-data.ts';
import { flattenCubic, flattenQuad, type Pt, type Subpath } from './geometry.ts';

type Cmd =
  | { t: 'M' | 'L'; x: number; y: number }
  | { t: 'Q'; x1: number; y1: number; x: number; y: number }
  | { t: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { t: 'Z' };

const parsed = new Map<string, Cmd[]>();

function parseGlyph(d: string): Cmd[] {
  const out: Cmd[] = [];
  const re = /([MLQCZ])([^MLQCZ]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const t = m[1];
    const v = m[2].trim() ? m[2].trim().split(/\s+/).map(Number) : [];
    if (t === 'M' || t === 'L') out.push({ t, x: v[0], y: v[1] });
    else if (t === 'Q') out.push({ t, x1: v[0], y1: v[1], x: v[2], y: v[3] });
    else if (t === 'C') out.push({ t, x1: v[0], y1: v[1], x2: v[2], y2: v[3], x: v[4], y: v[5] });
    else out.push({ t: 'Z' });
  }
  return out;
}

function glyph(ch: string): { adv: number; cmds: Cmd[] } {
  const g = GLYPHS[ch] ?? GLYPHS['?'];
  let cmds = parsed.get(ch);
  if (!cmds) {
    cmds = parseGlyph(g[1]);
    parsed.set(ch, cmds);
  }
  return { adv: g[0], cmds };
}

export type Align = 'left' | 'center' | 'right';

export interface TextOptions {
  /** Height of capital letters in mm. */
  size: number;
  align?: Align;
  /** Extra space between letters, as a fraction of the font size. */
  tracking?: number;
}

/** Font size (em, in mm) for a given cap height in mm. */
export const emForCap = (cap: number): number => cap / FONT_META.capHeight;

export function measureText(text: string, opts: TextOptions): number {
  const em = emForCap(opts.size);
  const tracking = opts.tracking ?? 0;
  let w = 0;
  const chars = [...text];
  chars.forEach((ch, i) => {
    w += glyph(ch).adv * em;
    if (i < chars.length - 1) w += tracking * em;
  });
  return w;
}

/**
 * Outline a single line of text. (x, y) is the anchor at the TOP of the
 * capital letters; descenders hang below y + size.
 */
export function textOutline(text: string, x: number, y: number, opts: TextOptions): Subpath[] {
  const em = emForCap(opts.size);
  const width = measureText(text, opts);
  const align = opts.align ?? 'left';
  let penX = align === 'left' ? x : align === 'center' ? x - width / 2 : x - width;
  const baseline = y + opts.size;
  const tol = Math.max(0.005, opts.size * 0.01);
  const out: Subpath[] = [];
  const tracking = (opts.tracking ?? 0) * em;

  for (const ch of text) {
    const g = glyph(ch);
    const map = (gx: number, gy: number): Pt => ({ x: penX + gx * em, y: baseline - gy * em });
    let cur: Pt[] | null = null;
    let last: Pt = { x: 0, y: 0 };
    let start: Pt = { x: 0, y: 0 };
    const close = () => {
      if (cur && cur.length > 2) {
        const a = cur[0];
        const b = cur[cur.length - 1];
        if (Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9) cur.pop();
        out.push({ closed: true, pts: cur });
      }
      cur = null;
    };
    for (const c of g.cmds) {
      if (c.t === 'M') {
        close();
        last = start = map(c.x, c.y);
        cur = [last];
      } else if (c.t === 'L') {
        last = map(c.x, c.y);
        cur?.push(last);
      } else if (c.t === 'Q') {
        const p2 = map(c.x, c.y);
        if (cur) flattenQuad(last, map(c.x1, c.y1), p2, tol, cur);
        last = p2;
      } else if (c.t === 'C') {
        const p3 = map(c.x, c.y);
        if (cur) flattenCubic(last, map(c.x1, c.y1), map(c.x2, c.y2), p3, tol, cur);
        last = p3;
      } else {
        close();
        last = start;
      }
    }
    close();
    penX += g.adv * em + tracking;
  }
  return out;
}

export const FONT_INFO = FONT_META;
