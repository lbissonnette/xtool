// Assembles a full test card from a config: header, panels in flowing rows,
// ruler and optional outline.
import { normalizeConfig, type CardConfig, type PanelConfig } from './config.ts';
import { circle, line, roundedRect } from './geometry.ts';
import { findLaser, findMachine, MACHINES } from './machines.ts';
import { frameLine, label, shape, textWidth, type BuildContext, type PanelBuilder } from './panels/common.ts';
import { cutGrid, engraveGrid } from './panels/grid.ts';
import * as T from './panels/tests.ts';
import type { Card, CardElement } from './types.ts';
import { LAYERS } from './types.ts';

export function panelBuilder(ctx: BuildContext, p: PanelConfig): PanelBuilder {
  switch (p.type) {
    case 'cutGrid': return cutGrid(ctx, p);
    case 'engraveGrid': return engraveGrid(ctx, p);
    case 'imageWedge': return T.imageWedge(ctx, p);
    case 'kerf': return T.kerf(ctx, p);
    case 'focus': return T.focus(ctx, p);
    case 'scanOffset': return T.scanOffset(ctx, p);
    case 'threshold': return T.threshold(ctx, p);
    case 'interval': return T.interval(ctx, p);
    case 'flex': return T.flex(ctx, p);
    case 'air': return T.air(ctx, p);
    case 'textSize': return T.textSize(ctx, p);
    case 'passes': return T.passes(ctx, p);
  }
}

interface Framed {
  b: PanelBuilder;
  w: number;
  h: number;
}

/**
 * Build the card. If it is taller than `layout.maxHeight` (by default the
 * machine's work area), rows of panels are split across several cards
 * ("pages"), each with its own header, ruler and outline.
 */
export function buildCards(input: Partial<CardConfig>): Card[] {
  const cfg = normalizeConfig(input);
  const machine = findMachine(cfg.machine.id, cfg.machine.custom) ?? MACHINES[0];
  const laser = findLaser(machine, cfg.machine.laser);
  const warnings: string[] = [];
  const ctx: BuildContext = { cfg, machine, laser, size: cfg.text.size, warnings };
  const { margin, gap, padding: pad } = cfg.layout;
  const L = cfg.text.size;
  const titleSize = L * 1.15;
  const noteSize = L * 0.8;
  const innerW = cfg.layout.width - 2 * margin;
  const width = cfg.layout.width;

  // ---- panels, measured with their frames ----------------------------------
  const framed: Framed[] = cfg.panels
    .filter((p) => p.enabled)
    .map((p) => {
      const b = panelBuilder(ctx, p);
      const noteW = Math.max(0, ...b.notes.map((n) => textWidth(ctx, n, noteSize)));
      const titleW = textWidth(ctx, b.title, titleSize);
      const w = Math.max(b.width, noteW, titleW) + 2 * pad;
      const h = pad + titleSize + 1.8 + b.height + (b.notes.length ? 1.6 + b.notes.length * (noteSize + 0.7) : 0) + pad;
      return { b, w, h };
    });
  for (const f of framed) {
    if (f.w > innerW + 1e-6) {
      warnings.push(`Panel "${f.b.title}" is ${f.w.toFixed(1)}mm wide but the card only has ${innerW.toFixed(1)}mm; widen the card or shrink the panel.`);
    }
  }

  // ---- pack panels into rows, then rows into pages ---------------------------
  const rows = packPanels(framed, innerW, gap);
  const rowHeights = rows.map((r) => Math.max(...r.map(colHeight(gap))));
  const holeD = 5;
  const holeInset = cfg.outline.enabled && cfg.outline.hole ? holeD + 3 : 0;
  const headerH = buildHeader(ctx, 0, 0, innerW - holeInset, '').height;
  const rulerH = cfg.ruler.enabled ? rulerHeight(ctx) + gap : 0;
  const fixedH = 2 * margin + headerH + gap + rulerH;
  const maxH = cfg.layout.maxHeight > 0 ? cfg.layout.maxHeight : Infinity;

  const pages: number[][] = [[]];
  let used = fixedH;
  rowHeights.forEach((rh, i) => {
    const page = pages[pages.length - 1];
    if (page.length && used + rh + gap > maxH + 1e-6) {
      pages.push([i]);
      used = fixedH + rh + gap;
    } else {
      page.push(i);
      used += rh + gap;
    }
    if (fixedH + rh + gap > maxH + 1e-6) {
      warnings.push(`A row of panels is ${rh.toFixed(0)}mm tall and cannot fit within the ${maxH.toFixed(0)}mm page height.`);
    }
  });

  const cards = pages.map((rowIdx, pageIndex) => {
    const els: CardElement[] = [];
    const pageLabel = pages.length > 1 ? `${pageIndex + 1}/${pages.length}` : '';
    const header = buildHeader(ctx, margin + holeInset, margin, innerW - holeInset, pageLabel);
    els.push(...header.els);
    let y = margin + header.height + gap;
    for (const ri of rowIdx) {
      layoutRow(ctx, rows[ri], margin, y, innerW, rowHeights[ri], els);
      y += rowHeights[ri] + gap;
    }
    if (cfg.ruler.enabled) {
      els.push(...buildRuler(ctx, margin, y, innerW));
      y += rulerHeight(ctx) + gap;
    }
    const height = y - gap + margin;
    if (cfg.outline.enabled) {
      const proc = { ...cfg.outline.process, op: 'cut' as const, output: cfg.outline.output };
      if (cfg.outline.hole) {
        els.push(shape('Hanging hole', 'outline', [circle(margin + holeD / 2, margin + holeD / 2, holeD / 2)], proc));
      }
      els.push(shape('Card outline', 'outline', [roundedRect(0, 0, width, height, cfg.layout.radius)], proc));
    }
    return { els, height, pageLabel };
  });

  const tallest = Math.max(...cards.map((c) => c.height));
  if (width > machine.workArea.width || tallest > machine.workArea.height) {
    warnings.push(
      `The card is ${width.toFixed(0)}×${tallest.toFixed(0)}mm but the ${machine.name} work area is ${machine.workArea.width}×${machine.workArea.height}mm.`,
    );
  }

  // Order by layer (engrave → lines → cuts → outline), keeping build order inside a layer.
  const rank = new Map(LAYERS.map((l, i) => [l.key, i]));
  return cards.map((c, i) => ({
    title: c.pageLabel ? `${cfg.title} ${c.pageLabel}` : cfg.title,
    page: i + 1,
    pages: cards.length,
    width,
    height: c.height,
    originX: cfg.layout.originX,
    originY: cfg.layout.originY,
    elements: c.els
      .map((e, j) => ({ e, j }))
      .sort((a, b) => rank.get(a.e.layer)! - rank.get(b.e.layer)! || a.j - b.j)
      .map((x) => x.e),
    warnings,
  }));
}

/** The first (or only) page of the card. */
export const buildCard = (input: Partial<CardConfig>): Card => buildCards(input)[0];

function layoutRow(ctx: BuildContext, r: Column[], x0: number, y: number, innerW: number, rowH: number, els: CardElement[]) {
  const { gap, padding: pad, radius } = ctx.cfg.layout;
  const titleSize = ctx.size * 1.15;
  const noteSize = ctx.size * 0.8;
  const natural = r.reduce((s, c) => s + colWidth(c), 0) + gap * (r.length - 1);
  const extra = Math.max(0, innerW - natural) / r.length;
  let x = x0;
  for (const col of r) {
    const w = colWidth(col) + extra;
    let py = y;
    col.forEach((f, i) => {
      // The last panel in a column absorbs the leftover height.
      const h = i === col.length - 1 ? y + rowH - py : f.h;
      if (ctx.cfg.frames.enabled) {
        els.push(frameLine(ctx, `Frame: ${f.b.title}`, [roundedRect(x, py, w, h, Math.min(radius, 2))]));
      }
      els.push(label(ctx, f.b.title, x + pad, py + pad, { size: titleSize, name: `Title: ${f.b.title}` }));
      const cy = py + pad + titleSize + 1.8;
      els.push(...f.b.build(x + pad, cy, w - 2 * pad, f.b.height));
      let ny = py + h - pad - f.b.notes.length * (noteSize + 0.7) + 0.7;
      for (const n of f.b.notes) {
        els.push(label(ctx, n, x + pad, ny, { size: noteSize, name: `Note: ${n}` }));
        ny += noteSize + 0.7;
      }
      py += h + gap;
    });
    x += w + gap;
  }
}

type Column = Framed[];
const colWidth = (c: Column): number => Math.max(...c.map((f) => f.w));
const colHeight = (gap: number) => (c: Column): number => c.reduce((s, f) => s + f.h, 0) + gap * (c.length - 1);

/**
 * Greedy packing in reading order. Each panel either stacks under an existing
 * column of the current row (if that keeps the row height and width), starts
 * a new column, or starts a new row.
 */
export function packPanels(items: Framed[], width: number, gap: number): Column[][] {
  const rows: Column[][] = [];
  let row: Column[] = [];
  const rowWidth = (r: Column[]) => r.reduce((s, c) => s + colWidth(c), 0) + gap * Math.max(0, r.length - 1);
  for (const f of items) {
    if (row.length) {
      const rowH = Math.max(...row.map(colHeight(gap)));
      // Prefer the column that leaves the least spare height.
      let best: Column | null = null;
      let bestSpare = Infinity;
      for (const c of row) {
        const spare = rowH - (colHeight(gap)(c) + gap + f.h);
        if (spare < -1e-6) continue;
        const grown = rowWidth(row) - colWidth(c) + Math.max(colWidth(c), f.w);
        if (grown > width + 1e-6) continue;
        if (spare < bestSpare) {
          best = c;
          bestSpare = spare;
        }
      }
      if (best) {
        best.push(f);
        continue;
      }
      if (rowWidth(row) + gap + f.w <= width + 1e-6) {
        row.push([f]);
        continue;
      }
      rows.push(row);
    }
    row = [[f]];
  }
  if (row.length) rows.push(row);
  return rows;
}

function buildHeader(ctx: BuildContext, x: number, y: number, w: number, pageLabel: string) {
  const thickness = ctx.cfg.material.thickness;
  const { cfg, machine, laser } = ctx;
  const L = ctx.size;
  const big = Math.max(3, L * 2.2);
  const small = L * 0.8;
  const els: CardElement[] = [];
  const enabled = cfg.panels.filter((p) => p.enabled).length;
  els.push(label(ctx, cfg.title, x, y, { size: big, name: 'Card title' }));
  const titleW = textWidth(ctx, cfg.title, big);
  const sub = pageLabel ? `${enabled} TESTS · CARD ${pageLabel}` : `${enabled} TESTS`;
  els.push(label(ctx, sub, x + titleW + 2, y + big - small, { size: small }));

  // Machine badge, top right.
  const badge = `${machine.extName} · ${laser.watts}W ${laser.kind}`;
  const bw = textWidth(ctx, badge) + 4;
  const bh = L + 3;
  if (cfg.frames.enabled) els.push(frameLine(ctx, 'Machine badge', [roundedRect(x + w - bw, y, bw, bh, 1.2)]));
  els.push(label(ctx, badge, x + w - bw / 2, y + 1.5, { align: 'center', name: 'Machine badge text' }));

  // Write-in fields with pre-filled values.
  const fields: [string, string, number][] = [
    ['MATERIAL', cfg.material.name, 34],
    ['THICK', thickness ? `${thickness} mm` : '', 14],
    ['LENS / FOCUS', '', 18],
    ['AIR', '', 10],
    ['DATE', '', 18],
  ];
  let fx = x;
  let fy = y + Math.max(big, bh) + 2.2;
  const lineH = L + 1.6 + small + 1.2;
  let rows = 1;
  for (const [name, value, len] of fields) {
    const nameW = textWidth(ctx, name, small) + 1;
    const total = nameW + len;
    if (fx > x && fx + total > x + w) {
      fx = x;
      fy += lineH;
      rows++;
    }
    const baseY = fy + L + 0.8;
    els.push(label(ctx, name, fx, baseY - small, { size: small }));
    if (cfg.frames.enabled) els.push(frameLine(ctx, `Field: ${name}`, [line(fx + nameW, baseY + 0.4, fx + total, baseY + 0.4)]));
    if (value) els.push(label(ctx, value, fx + nameW + 0.6, baseY - L, { name: `Field value: ${value}` }));
    fx += total + 3;
  }
  const height = Math.max(big, bh) + 2.2 + rows * lineH - 1.2;
  return { els, height };
}

const rulerHeight = (ctx: BuildContext): number => 3.1 + ctx.size * 0.75;

function buildRuler(ctx: BuildContext, x: number, y: number, w: number): CardElement[] {
  const els: CardElement[] = [];
  const small = ctx.size * 0.75;
  const len = Math.floor(w);
  const ticks = [];
  for (let mm = 0; mm <= len; mm++) {
    const h = mm % 10 === 0 ? 2.6 : mm % 5 === 0 ? 1.8 : 1;
    ticks.push(line(x + mm, y, x + mm, y + h));
  }
  ticks.push(line(x, y, x + len, y));
  els.push(shape('Ruler', 'frame', ticks, { ...ctx.cfg.frames.process, op: 'score' }));
  const step = textWidth(ctx, '000', small) + 1 > 10 ? 20 : 10;
  for (let mm = step; mm < len - 5; mm += step) {
    els.push(label(ctx, String(mm), x + mm, y + 3.1, { size: small, align: 'center' }));
  }
  els.push(label(ctx, 'mm', x + len, y + 3.1, { size: small, align: 'right' }));
  return els;
}
