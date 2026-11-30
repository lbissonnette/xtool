import type { CardConfig } from '../config.ts';
import { measureText, textOutline, type Align } from '../font.ts';
import type { Subpath } from '../geometry.ts';
import type { LaserSource, MachineProfile } from '../machines.ts';
import type { CardElement, LayerKey, PathElement, Process } from '../types.ts';

export interface BuildContext {
  cfg: CardConfig;
  machine: MachineProfile;
  laser: LaserSource;
  /** Label cap height (mm). */
  size: number;
  warnings: string[];
}

/** A panel knows its minimum content size and how to draw into a box. */
export interface PanelBuilder {
  title: string;
  /** Footnote lines printed at the bottom of the frame. */
  notes: string[];
  width: number;
  height: number;
  build(x: number, y: number, w: number, h: number): CardElement[];
}

export const fmtNum = (v: number): string => {
  const r = Math.round(v * 1000) / 1000;
  return String(r);
};

/** Fixed decimals for value lists so a column of labels lines up. */
export function fmtList(values: number[]): string[] {
  const decimals = Math.min(3, Math.max(0, ...values.map((v) => (fmtNum(v).split('.')[1] ?? '').length)));
  return values.map((v) => v.toFixed(decimals));
}

export function label(
  ctx: BuildContext,
  text: string,
  x: number,
  y: number,
  opts: { size?: number; align?: Align; name?: string } = {},
): PathElement {
  const size = opts.size ?? ctx.size;
  return {
    kind: 'path',
    name: opts.name ?? `Label: ${text}`,
    layer: 'text',
    subpaths: textOutline(text, x, y, { size, align: opts.align }),
    fill: true,
    process: { ...ctx.cfg.text.process, op: 'fill' },
    shade: 0.85,
  };
}

export const textWidth = (ctx: BuildContext, text: string, size = ctx.size): number => measureText(text, { size });

export function shape(
  name: string,
  layer: LayerKey,
  subpaths: Subpath[],
  process: Process,
  fill = false,
  shade?: number,
): PathElement {
  return { kind: 'path', name, layer, subpaths, fill, process, shade };
}

export function frameLine(ctx: BuildContext, name: string, subpaths: Subpath[]): PathElement {
  return shape(name, 'frame', subpaths, { ...ctx.cfg.frames.process, op: 'score' });
}

/** Cut process derived from the card's base cut setting. */
export function cutProcess(ctx: BuildContext, overrides: Partial<Process> = {}): Process {
  const p: Process = { ...ctx.cfg.cut, op: 'cut', ...overrides };
  if (!ctx.machine.airPump) delete p.airPump;
  return p;
}

/** Relative "darkness" for previews: energy per mm normalised to a range. */
export function shadeFor(power: number, speed: number, minE: number, maxE: number): number {
  const e = power / Math.max(speed, 0.001);
  if (maxE <= minE) return 0.6;
  const t = (Math.log(e) - Math.log(minE)) / (Math.log(maxE) - Math.log(minE));
  return 0.12 + 0.83 * Math.min(1, Math.max(0, t));
}
