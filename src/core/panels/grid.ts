// Power × speed grids for cutting and fill engraving.
import type { CutGridPanel, EngraveGridPanel } from '../config.ts';
import { rect } from '../geometry.ts';
import type { CardElement } from '../types.ts';
import { cutProcess, fmtList, label, shadeFor, shape, textWidth, type BuildContext, type PanelBuilder } from './common.ts';

function gridPanel(ctx: BuildContext, p: CutGridPanel | EngraveGridPanel, title: string): PanelBuilder {
  const L = ctx.size;
  const small = L * 0.8;
  const powers = p.powers;
  const speeds = p.speeds;
  const speedText = fmtList(speeds);
  const showMin = ctx.cfg.layout.showMmPerMin;
  const minText = speeds.map((s) => `(${Math.round(s * 60)})`);
  const rowPitch = p.cell + p.gap;
  const leftW =
    Math.max(
      ...speedText.map((t) => textWidth(ctx, t)),
      ...(showMin ? minText.map((t) => textWidth(ctx, t, small)) : [0]),
    ) + 1.5;
  const gridW = powers.length * p.cell + (powers.length - 1) * p.gap;
  const axisH = small + 0.9;
  const topH = axisH + L + 1.2;
  const gridH = speeds.length * p.cell + (speeds.length - 1) * p.gap;
  // A label column narrower than the cell pitch would collide; warn early.
  const powerText = powers.map((v) => String(v));
  const widest = Math.max(...powerText.map((t) => textWidth(ctx, t)));
  if (widest > p.cell + p.gap) {
    ctx.warnings.push(`${title}: power labels are wider than the cell pitch; increase the cell size or gap.`);
  }
  if (showMin && rowPitch < L + small + 0.3) {
    ctx.warnings.push(`${title}: rows are too tight for two-line speed labels; turn off mm/min or enlarge cells.`);
  }

  const energies = powers.flatMap((pw) => speeds.map((s) => pw / s));
  const minE = Math.min(...energies);
  const maxE = Math.max(...energies);

  return {
    title,
    notes: [
      `speed mm/s${showMin ? ' (mm/min)' : ''} · ` +
        (p.type === 'cutGrid'
          ? `${p.passes} pass${p.passes === 1 ? '' : 'es'} · ring the fastest clean cut`
          : `${p.density} lines/cm · ring the best cell`),
    ],
    width: leftW + gridW,
    height: topH + gridH,
    build(x, y) {
      const els: CardElement[] = [];
      const gx = x + leftW;
      const gy = y + topH;
      els.push(label(ctx, 'POWER %', gx + gridW / 2, y, { size: small, align: 'center' }));
      powers.forEach((pw, i) => {
        const cx = gx + i * (p.cell + p.gap) + p.cell / 2;
        els.push(label(ctx, powerText[i], cx, y + axisH, { align: 'center' }));
      });
      speeds.forEach((s, j) => {
        const cy = gy + j * rowPitch;
        if (showMin) {
          const block = L + 0.3 + small;
          const ty = cy + (p.cell - block) / 2;
          els.push(label(ctx, speedText[j], gx - 1.5, ty, { align: 'right' }));
          els.push(label(ctx, minText[j], gx - 1.5, ty + L + 0.3, { size: small, align: 'right' }));
        } else {
          els.push(label(ctx, speedText[j], gx - 1.5, cy + (p.cell - L) / 2, { align: 'right' }));
        }
      });
      speeds.forEach((s, j) => {
        powers.forEach((pw, i) => {
          const cx = gx + i * (p.cell + p.gap);
          const cy = gy + j * rowPitch;
          const sq = [rect(cx, cy, p.cell, p.cell)];
          if (p.type === 'cutGrid') {
            els.push(
              shape(`Cut ${pw}% ${s}mm/s`, 'cut', sq, cutProcess(ctx, { power: pw, speed: s, passes: p.passes })),
            );
          } else {
            els.push(
              shape(
                `Engrave ${pw}% ${s}mm/s`,
                'engrave',
                sq,
                { op: 'fill', power: pw, speed: s, passes: 1, density: p.density },
                true,
                shadeFor(pw, s, minE, maxE),
              ),
            );
          }
        });
      });
      return els;
    },
  };
}

export const cutGrid = (ctx: BuildContext, p: CutGridPanel) => gridPanel(ctx, p, 'CUT');
export const engraveGrid = (ctx: BuildContext, p: EngraveGridPanel) => gridPanel(ctx, p, 'ENGRAVE');
