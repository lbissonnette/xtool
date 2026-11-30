// The smaller calibration panels.
import type {
  AirPanel,
  FlexPanel,
  FocusPanel,
  ImageWedgePanel,
  IntervalPanel,
  KerfPanel,
  PassesPanel,
  ScanOffsetPanel,
  TextSizePanel,
  ThresholdPanel,
} from '../config.ts';
import { line, rect, type Subpath } from '../geometry.ts';
import { encodeGrayPng } from '../png.ts';
import type { BitmapElement, CardElement } from '../types.ts';
import { cutProcess, fmtList, fmtNum, label, shadeFor, shape, textWidth, type BuildContext, type PanelBuilder } from './common.ts';

/** Lay out labelled items in a row; returns x positions of item centres. */
function rowCenters(widths: number[], gap: number): { centers: number[]; total: number } {
  const centers: number[] = [];
  let x = 0;
  widths.forEach((w, i) => {
    centers.push(x + w / 2);
    x += w + (i < widths.length - 1 ? gap : 0);
  });
  return { centers, total: x };
}

// ---------------------------------------------------------------------------

export function imageWedge(ctx: BuildContext, p: ImageWedgePanel): PanelBuilder {
  const L = ctx.size;
  const steps = Math.max(2, Math.round(p.steps));
  const stepW = p.width / steps;
  const pct = Array.from({ length: steps }, (_, i) => Math.round(100 - (100 * i) / (steps - 1)));
  // Label every step if it fits, otherwise every other one.
  const every = Math.max(...pct.map((v) => textWidth(ctx, String(v), L * 0.85))) + 0.6 > stepW ? 2 : 1;
  return {
    title: 'IMAGE',
    notes: [`${p.bitmapMode} · ${p.dpi} dpi · ${p.minPower}–${p.power}% @ ${fmtNum(p.speed)}mm/s`],
    width: p.width,
    height: p.height + 1 + L * 0.85,
    build(x, y) {
      const pxPerMm = 5;
      const pxW = Math.round(p.width * pxPerMm);
      const pxH = Math.round(p.height * pxPerMm);
      const gray = new Uint8Array(pxW * pxH);
      for (let px = 0; px < pxW; px++) {
        const step = Math.min(steps - 1, Math.floor((px / pxW) * steps));
        const g = Math.round((255 * step) / (steps - 1));
        for (let py = 0; py < pxH; py++) gray[py * pxW + px] = g;
      }
      const bmp: BitmapElement = {
        kind: 'bitmap',
        name: 'Grayscale wedge',
        layer: 'image',
        x,
        y,
        width: p.width,
        height: p.height,
        pxWidth: pxW,
        pxHeight: pxH,
        gray,
        png: encodeGrayPng(pxW, pxH, gray),
        process: {
          op: 'image',
          power: p.power,
          minPower: p.minPower,
          speed: p.speed,
          passes: 1,
          dpi: p.dpi,
          bitmapMode: p.bitmapMode,
        },
      };
      const els: CardElement[] = [bmp];
      pct.forEach((v, i) => {
        if (i % every !== 0 && i !== steps - 1) return;
        els.push(label(ctx, String(v), x + (i + 0.5) * stepW, y + p.height + 1, { size: L * 0.85, align: 'center' }));
      });
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

export function kerf(ctx: BuildContext, p: KerfPanel): PanelBuilder {
  const L = ctx.size;
  const t = ctx.cfg.material.thickness;
  const widths = p.offsets.map((o) => Math.max(0.2, t + o));
  const text = fmtList(widths);
  const itemW = widths.map((w, i) => Math.max(w, textWidth(ctx, text[i], L * 0.85)));
  const { centers, total } = rowCenters(itemW, 1.6);
  const gaugeX = total + 3;
  const h = Math.max(p.slotLength, p.gauge) + 1 + L * 0.85;
  return {
    title: 'KERF & FIT',
    notes: [`snug slot w → kerf ≈ ${fmtNum(t)} − w`, `square: kerf = ${fmtNum(p.gauge)} − measured`],
    width: gaugeX + p.gauge,
    height: h,
    build(x, y) {
      const els: CardElement[] = [];
      widths.forEach((w, i) => {
        const cx = x + centers[i];
        els.push(shape(`Kerf slot ${text[i]}mm`, 'cut', [rect(cx - w / 2, y, w, p.slotLength)], cutProcess(ctx)));
        els.push(label(ctx, text[i], cx, y + p.slotLength + 1, { size: L * 0.85, align: 'center' }));
      });
      els.push(shape(`Kerf gauge ${p.gauge}mm`, 'cut', [rect(x + gaugeX, y, p.gauge, p.gauge)], cutProcess(ctx)));
      els.push(label(ctx, `${fmtNum(p.gauge)}`, x + gaugeX + p.gauge / 2, y + p.gauge + 1, { size: L * 0.85, align: 'center' }));
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

export function focus(ctx: BuildContext, p: FocusPanel): PanelBuilder {
  const L = ctx.size;
  const n = Math.max(2, Math.round(p.lines));
  const pitch = Math.max(p.spacing, textWidth(ctx, String(n)) + 0.8);
  return {
    title: 'FOCUS RAMP',
    notes: ['run alone on a tilted board', 'sharpest line = in focus'],
    width: (n - 1) * pitch + 2,
    height: p.length + 1 + L,
    build(x, y) {
      const els: CardElement[] = [];
      for (let i = 0; i < n; i++) {
        const lx = x + 1 + i * pitch;
        els.push(
          shape(`Focus line ${i + 1}`, 'score', [line(lx, y, lx, y + p.length)], {
            ...ctx.cfg.frames.process,
            op: 'score',
            output: false,
          }),
        );
        els.push(label(ctx, String(i + 1), lx, y + p.length + 1, { align: 'center' }));
      }
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

export function scanOffset(ctx: BuildContext, p: ScanOffsetPanel): PanelBuilder {
  const L = ctx.size;
  const text = p.speeds.map((s) => fmtNum(s));
  const itemW = text.map((t) => Math.max(p.barWidth, textWidth(ctx, t, L * 0.85)));
  const { centers, total } = rowCenters(itemW, 2.2);
  return {
    title: 'SCAN OFFSET',
    notes: [`${p.power}% · mm/s · ragged edges = offset`],
    width: total,
    height: p.barHeight + 1 + L * 0.85,
    build(x, y) {
      const els: CardElement[] = [];
      p.speeds.forEach((s, i) => {
        const cx = x + centers[i];
        els.push(
          shape(
            `Scan offset ${s}mm/s`,
            'engrave',
            [rect(cx - p.barWidth / 2, y, p.barWidth, p.barHeight)],
            { op: 'fill', power: p.power, speed: s, passes: 1, density: p.density },
            true,
            0.8,
          ),
        );
        els.push(label(ctx, text[i], cx, y + p.barHeight + 1, { size: L * 0.85, align: 'center' }));
      });
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

export function threshold(ctx: BuildContext, p: ThresholdPanel): PanelBuilder {
  const L = ctx.size;
  const small = L * 0.75;
  const pitch = Math.max(p.bandHeight + 0.8, small + 0.4);
  const text = p.powers.map((v) => fmtNum(v));
  const labelW = Math.max(...text.map((t) => textWidth(ctx, t, small)));
  const minP = Math.min(...p.powers);
  const maxP = Math.max(...p.powers);
  return {
    title: 'THRESHOLD',
    notes: [`power % @ ${fmtNum(p.speed)}mm/s · last visible = min`],
    width: p.width + 1.2 + labelW,
    height: p.powers.length * pitch - (pitch - Math.max(p.bandHeight, small)),
    build(x, y) {
      const els: CardElement[] = [];
      p.powers.forEach((pw, i) => {
        const by = y + i * pitch;
        els.push(
          shape(
            `Threshold ${pw}%`,
            'engrave',
            [rect(x, by + (Math.max(p.bandHeight, small) - p.bandHeight) / 2, p.width, p.bandHeight)],
            { op: 'fill', power: pw, speed: p.speed, passes: 1, density: p.density },
            true,
            0.08 + (0.5 * (pw - minP)) / Math.max(1, maxP - minP),
          ),
        );
        els.push(label(ctx, text[i], x + p.width + 1.2, by + (Math.max(p.bandHeight, small) - small) / 2, { size: small }));
      });
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

export function interval(ctx: BuildContext, p: IntervalPanel): PanelBuilder {
  const L = ctx.size;
  const text = fmtList(p.intervals);
  const { centers, total } = rowCenters(p.intervals.map(() => p.size), 2);
  return {
    title: 'LINE INTERVAL',
    notes: [`mm · ${p.power}% @ ${fmtNum(p.speed)}mm/s · widest solid`],
    width: total,
    height: p.size + 1 + L * 0.85,
    build(x, y) {
      const els: CardElement[] = [];
      p.intervals.forEach((iv, i) => {
        const cx = x + centers[i];
        const density = Math.round((10 / iv) * 10) / 10;
        els.push(
          shape(
            `Interval ${text[i]}mm`,
            'engrave',
            [rect(cx - p.size / 2, y, p.size, p.size)],
            { op: 'fill', power: p.power, speed: p.speed, passes: 1, density },
            true,
            Math.max(0.25, 0.85 - iv * 2.5),
          ),
        );
        els.push(label(ctx, text[i], cx, y + p.size + 1, { size: L * 0.85, align: 'center' }));
      });
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

/** Straight-slit living hinge inside a w×h sample with solid ends. */
export function hingeSlits(w: number, h: number, spacing: number, gap: number): Subpath[] {
  const end = Math.min(4, w / 5);
  const slits: Subpath[] = [];
  const usable = w - 2 * end;
  const cols = Math.max(1, Math.floor(usable / spacing) + 1);
  const offset = end + (usable - (cols - 1) * spacing) / 2;
  for (let i = 0; i < cols; i++) {
    const sx = offset + i * spacing;
    if (i % 2 === 0) {
      // Full-length slit with bridges at both edges.
      slits.push(line(sx, gap, sx, h - gap));
    } else {
      // Two slits from the edges with a bridge in the middle.
      slits.push(line(sx, 0, sx, h / 2 - gap / 2));
      slits.push(line(sx, h / 2 + gap / 2, sx, h));
    }
  }
  return slits;
}

export function flex(ctx: BuildContext, p: FlexPanel): PanelBuilder {
  const L = ctx.size;
  const small = L * 0.85;
  const text = fmtList(p.spacings);
  const labelW = Math.max(...text.map((t) => textWidth(ctx, t, small)));
  const pitch = p.height + 2;
  return {
    title: 'FLEX',
    notes: ['slit spacing mm · pop out & bend'],
    width: p.width + 1.2 + labelW,
    height: p.spacings.length * pitch - 2,
    build(x, y) {
      const els: CardElement[] = [];
      p.spacings.forEach((s, i) => {
        const sy = y + i * pitch;
        const slits = hingeSlits(p.width, p.height, s, p.slitGap).map((sp) => ({
          closed: false,
          pts: sp.pts.map((q) => ({ x: q.x + x, y: q.y + sy })),
        }));
        els.push(shape(`Flex ${text[i]}mm slits`, 'cut', slits, cutProcess(ctx)));
        els.push(label(ctx, text[i], x + p.width + 1.2, sy + (p.height - small) / 2, { size: small }));
      });
      // Outer cuts last so the samples stay put while the slits are cut.
      p.spacings.forEach((s, i) => {
        const sy = y + i * pitch;
        els.push(shape(`Flex ${text[i]}mm outline`, 'cut', [rect(x, sy, p.width, p.height)], cutProcess(ctx)));
      });
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

export function air(ctx: BuildContext, p: AirPanel): PanelBuilder {
  const L = ctx.size;
  const controllable = !!ctx.machine.airPump;
  const gap = 4;
  return {
    title: 'AIR A/B',
    notes: controllable ? ['A air 100% · B air off'] : ['A: air on · B: Output off,', 'run it after turning air off'],
    width: Math.max(2 * p.size + gap, textWidth(ctx, 'A on  B off')),
    height: p.size + 1 + L,
    build(x, y) {
      const els: CardElement[] = [];
      const a = cutProcess(ctx, controllable ? { airPump: 100 } : {});
      const b = cutProcess(ctx, controllable ? { airPump: 0 } : { output: false });
      els.push(shape('Air A (on)', 'cut', [rect(x, y, p.size, p.size)], a));
      els.push(shape('Air B (off)', 'cut', [rect(x + p.size + gap, y, p.size, p.size)], b));
      els.push(label(ctx, 'A', x + p.size / 2, y + p.size + 1, { align: 'center' }));
      els.push(label(ctx, 'B', x + p.size * 1.5 + gap, y + p.size + 1, { align: 'center' }));
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

export function textSize(ctx: BuildContext, p: TextSizePanel): PanelBuilder {
  const L = ctx.size;
  const small = L * 0.75;
  const maxSize = Math.max(...p.sizes);
  const text = fmtList(p.sizes);
  const itemW = p.sizes.map((s, i) => Math.max(textWidth(ctx, p.sample, s), textWidth(ctx, text[i], small)));
  const { centers, total } = rowCenters(itemW, 2.4);
  return {
    title: 'TEXT SIZE',
    notes: ['cap height mm · smallest readable'],
    width: total,
    height: maxSize + maxSize * 0.3 + 1 + small,
    build(x, y) {
      const els: CardElement[] = [];
      p.sizes.forEach((s, i) => {
        const cx = x + centers[i];
        els.push(label(ctx, p.sample, cx, y + maxSize - s, { size: s, align: 'center', name: `Text ${text[i]}mm` }));
        els.push(label(ctx, text[i], cx, y + maxSize * 1.3 + 1, { size: small, align: 'center' }));
      });
      return els;
    },
  };
}

// ---------------------------------------------------------------------------

export function passes(ctx: BuildContext, p: PassesPanel): PanelBuilder {
  const L = ctx.size;
  const text = p.passes.map((n) => `×${n}`);
  const itemW = text.map((t) => Math.max(p.size, textWidth(ctx, t)));
  const { centers, total } = rowCenters(itemW, 2.5);
  const minE = p.power / p.speed;
  return {
    title: 'PASSES',
    notes: [`${p.power}% @ ${fmtNum(p.speed)}mm/s · fewest that drop out`],
    width: total,
    height: p.size + 1 + L,
    build(x, y) {
      const els: CardElement[] = [];
      p.passes.forEach((n, i) => {
        const cx = x + centers[i];
        els.push(
          shape(
            `Passes ×${n}`,
            'cut',
            [rect(cx - p.size / 2, y, p.size, p.size)],
            cutProcess(ctx, { power: p.power, speed: p.speed, passes: n }),
            false,
            shadeFor(p.power * n, p.speed, minE, minE * Math.max(...p.passes)),
          ),
        );
        els.push(label(ctx, text[i], cx, y + p.size + 1, { align: 'center' }));
      });
      return els;
    },
  };
}
