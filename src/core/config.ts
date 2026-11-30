// The card configuration: which panels to include, their parameter ranges,
// and the settings used for labels, frames and helper cuts. Everything is
// plain JSON so configs can be saved, shared and fed to the CLI.
import { findLaser, findMachine, MACHINES, type LaserKind, type MachineProfile } from './machines.ts';
import { geometricRange, linearRange, stepRange } from './ranges.ts';
import type { Process } from './types.ts';

export interface CutGridPanel {
  type: 'cutGrid';
  enabled: boolean;
  powers: number[];
  speeds: number[];
  passes: number;
  cell: number;
  gap: number;
}

export interface EngraveGridPanel {
  type: 'engraveGrid';
  enabled: boolean;
  powers: number[];
  speeds: number[];
  /** Lines per cm. */
  density: number;
  cell: number;
  gap: number;
}

export interface ImageWedgePanel {
  type: 'imageWedge';
  enabled: boolean;
  steps: number;
  power: number;
  minPower: number;
  speed: number;
  dpi: number;
  bitmapMode: string;
  width: number;
  height: number;
}

export interface KerfPanel {
  type: 'kerf';
  enabled: boolean;
  /** Slot widths relative to the material thickness (mm). */
  offsets: number[];
  slotLength: number;
  /** Side of the square gauge that is cut out for measuring kerf. */
  gauge: number;
}

export interface FocusPanel {
  type: 'focus';
  enabled: boolean;
  lines: number;
  length: number;
  spacing: number;
}

export interface ScanOffsetPanel {
  type: 'scanOffset';
  enabled: boolean;
  speeds: number[];
  power: number;
  density: number;
  barWidth: number;
  barHeight: number;
}

export interface ThresholdPanel {
  type: 'threshold';
  enabled: boolean;
  powers: number[];
  speed: number;
  density: number;
  bandHeight: number;
  width: number;
}

export interface IntervalPanel {
  type: 'interval';
  enabled: boolean;
  /** Line intervals in mm (density = 10 / interval lines per cm). */
  intervals: number[];
  power: number;
  speed: number;
  size: number;
}

export interface FlexPanel {
  type: 'flex';
  enabled: boolean;
  /** Distance between slit columns (mm), one hinge sample per value. */
  spacings: number[];
  slitGap: number;
  width: number;
  height: number;
}

export interface AirPanel {
  type: 'air';
  enabled: boolean;
  size: number;
}

export interface TextSizePanel {
  type: 'textSize';
  enabled: boolean;
  /** Cap heights in mm. */
  sizes: number[];
  sample: string;
}

export interface PassesPanel {
  type: 'passes';
  enabled: boolean;
  passes: number[];
  power: number;
  speed: number;
  size: number;
}

export type PanelConfig =
  | CutGridPanel
  | EngraveGridPanel
  | ImageWedgePanel
  | KerfPanel
  | FocusPanel
  | ScanOffsetPanel
  | ThresholdPanel
  | IntervalPanel
  | FlexPanel
  | AirPanel
  | TextSizePanel
  | PassesPanel;

export type PanelType = PanelConfig['type'];

export interface CardConfig {
  title: string;
  machine: {
    id: string;
    laser: string;
    /** Machine profiles imported from Studio projects. */
    custom?: MachineProfile[];
  };
  material: {
    name: string;
    /** mm */
    thickness: number;
  };
  layout: {
    /** Card width in mm; the height follows from the panels. */
    width: number;
    margin: number;
    gap: number;
    padding: number;
    radius: number;
    /** Where the card's top-left corner sits on the Studio canvas. */
    originX: number;
    originY: number;
    /** Show mm/min under mm/s speed labels. */
    showMmPerMin: boolean;
    /** Split into several cards taller than this (mm). 0 = never split. */
    maxHeight: number;
  };
  /** Labels: cap height and the fill-engrave settings used for all text. */
  text: { size: number; process: Process };
  /** Panel frames, header rules and the ruler. */
  frames: { enabled: boolean; process: Process };
  ruler: { enabled: boolean };
  /** Your best known cut setting — used by the kerf, flex, air tests. */
  cut: Process;
  /** Cut around the whole card (Output is off unless `output` is true). */
  outline: { enabled: boolean; output: boolean; hole: boolean; process: Process };
  panels: PanelConfig[];
}

export const PANEL_INFO: Record<PanelType, { title: string; description: string }> = {
  cutGrid: { title: 'Cut', description: 'Power × speed grid of cut squares. Pick the fastest cell that falls out cleanly.' },
  engraveGrid: { title: 'Engrave', description: 'Power × speed grid of fill-engraved squares to find the shade you want.' },
  imageWedge: { title: 'Image', description: 'Grayscale wedge engraved as a bitmap to check tonal range and min/max power.' },
  kerf: { title: 'Kerf & fit', description: 'Slots around the material thickness plus a gauge square to measure kerf.' },
  focus: { title: 'Focus ramp', description: 'Numbered lines for a tilted-board focus test. Output off by default — run on its own.' },
  scanOffset: { title: 'Scan offset', description: 'Narrow bars engraved bidirectionally at rising speeds. Ragged edges show scan offset.' },
  threshold: { title: 'Threshold', description: 'Bands at very low power. The last visible band is the minimum firing power.' },
  interval: { title: 'Line interval', description: 'Fill squares at different line intervals. Use the widest that still looks solid.' },
  flex: { title: 'Flex', description: 'Living-hinge samples cut free so you can test how far they bend.' },
  air: { title: 'Air A/B', description: 'Two identical cuts, one with air assist and one without.' },
  textSize: { title: 'Text size', description: 'Engraved text at several heights. The smallest you can read is your minimum.' },
  passes: { title: 'Passes', description: 'Cut squares with 1, 2, 3 … passes to see how many it takes to go through.' },
};

export const PANEL_ORDER: PanelType[] = [
  'cutGrid', 'engraveGrid', 'imageWedge', 'kerf', 'scanOffset', 'focus',
  'threshold', 'interval', 'flex', 'air', 'textSize', 'passes',
];

interface KindDefaults {
  cutSpeeds: number[];
  cutUsable: boolean;
  engraveSpeeds: number[];
  engraveDensity: number;
  textPower: number;
  textSpeed: number;
  framePower: number;
  frameSpeed: number;
  cutPower: number;
  cutSpeed: number;
  imageSpeed: number;
  imagePower: number;
  dpi: number;
  thresholdPowers: number[];
  scanSpeeds: number[];
}

/** Starting ranges per laser type. They are deliberately broad: a test card
 * is for discovering settings, so the grid should bracket the answer. */
export function kindDefaults(kind: LaserKind, watts: number): KindDefaults {
  switch (kind) {
    case 'co2': {
      const maxCut = Math.min(60, Math.max(15, watts * 0.5));
      return {
        cutSpeeds: geometricRange(maxCut / 10, maxCut, 8),
        cutUsable: true,
        engraveSpeeds: geometricRange(100, 500, 6),
        engraveDensity: 100,
        textPower: 15, textSpeed: 300,
        framePower: 10, frameSpeed: 150,
        cutPower: 70, cutSpeed: 15,
        imageSpeed: 300, imagePower: 30,
        dpi: 254,
        thresholdPowers: stepRange(1, 12, 1),
        scanSpeeds: [100, 200, 300, 400, 500],
      };
    }
    case 'fiber':
    case 'uv':
      return {
        cutSpeeds: geometricRange(20, 400, 8),
        cutUsable: false,
        engraveSpeeds: geometricRange(200, 3000, 6),
        engraveDensity: 300,
        textPower: 70, textSpeed: 1000,
        framePower: 60, frameSpeed: 800,
        cutPower: 100, cutSpeed: 50,
        imageSpeed: 1000, imagePower: 70,
        dpi: 500,
        thresholdPowers: stepRange(5, 50, 5),
        scanSpeeds: [500, 1000, 1500, 2000, 3000],
      };
    case 'ir':
      return {
        cutSpeeds: geometricRange(2, 20, 8),
        cutUsable: false,
        engraveSpeeds: geometricRange(20, 200, 6),
        engraveDensity: 200,
        textPower: 80, textSpeed: 60,
        framePower: 70, frameSpeed: 40,
        cutPower: 100, cutSpeed: 5,
        imageSpeed: 60, imagePower: 80,
        dpi: 318,
        thresholdPowers: stepRange(10, 100, 10),
        scanSpeeds: [20, 50, 100, 150, 200],
      };
    case 'diode':
    default: {
      const maxCut = Math.min(40, Math.max(8, watts * 0.8));
      const maxEngrave = Math.min(600, Math.max(200, watts * 15));
      return {
        cutSpeeds: geometricRange(maxCut / 10, maxCut, 8),
        cutUsable: true,
        engraveSpeeds: geometricRange(maxEngrave / 6, maxEngrave, 6),
        engraveDensity: 100,
        textPower: Math.round(Math.min(60, Math.max(15, 350 / watts))),
        textSpeed: 200,
        framePower: Math.round(Math.min(40, Math.max(10, 200 / watts))),
        frameSpeed: 120,
        cutPower: 100,
        cutSpeed: Math.max(2, Math.round(maxCut / 5)),
        imageSpeed: Math.round(maxEngrave / 2),
        imagePower: Math.round(Math.min(80, Math.max(25, 500 / watts))),
        dpi: 254,
        thresholdPowers: stepRange(1, 10, 1),
        scanSpeeds: linearRange(maxEngrave / 5, maxEngrave, 5),
      };
    }
  }
}

export function defaultPanel(type: PanelType, d: KindDefaults, compact = false): PanelConfig {
  const cell = compact ? 4 : 5;
  const powers = stepRange(10, 100, 10);
  switch (type) {
    case 'cutGrid':
      return { type, enabled: d.cutUsable, powers, speeds: d.cutSpeeds, passes: 1, cell, gap: compact ? 1.3 : 1.6 };
    case 'engraveGrid':
      return { type, enabled: true, powers, speeds: d.engraveSpeeds, density: d.engraveDensity, cell, gap: compact ? 1 : 1.2 };
    case 'imageWedge':
      return {
        type, enabled: true, steps: 11, power: d.imagePower, minPower: 0, speed: d.imageSpeed,
        dpi: d.dpi, bitmapMode: 'Grayscale', width: 56, height: 14,
      };
    case 'kerf':
      return { type, enabled: d.cutUsable, offsets: [-0.12, -0.06, 0, 0.06, 0.12], slotLength: 8, gauge: 10 };
    case 'focus':
      return { type, enabled: false, lines: 7, length: 16, spacing: 3 };
    case 'scanOffset':
      return { type, enabled: true, speeds: d.scanSpeeds, power: d.textPower, density: d.engraveDensity, barWidth: 2, barHeight: 16 };
    case 'threshold':
      return { type, enabled: true, powers: d.thresholdPowers, speed: d.engraveSpeeds[2] ?? d.textSpeed, density: d.engraveDensity, bandHeight: 1.2, width: 26 };
    case 'interval':
      return { type, enabled: true, intervals: [0.06, 0.1, 0.14, 0.18], power: d.textPower, speed: d.textSpeed, size: 9 };
    case 'flex':
      return { type, enabled: d.cutUsable, spacings: [1.2, 2], slitGap: 2, width: 28, height: 12 };
    case 'air':
      return { type, enabled: d.cutUsable, size: 10 };
    case 'textSize':
      return { type, enabled: true, sizes: [1, 1.5, 2, 2.5, 3, 4], sample: 'Ag8' };
    case 'passes':
      return { type, enabled: d.cutUsable, passes: [1, 2, 3, 4], power: d.cutPower, speed: d.cutSpeed * 2, size: 6 };
  }
}

export function defaultConfig(machineId = 'F1Ultra', laserId?: string, custom?: MachineProfile[]): CardConfig {
  const machine = findMachine(machineId, custom) ?? MACHINES[0];
  const laser = findLaser(machine, laserId);
  const d = kindDefaults(laser.kind, laser.watts);
  const width = Math.min(200, machine.workArea.width - 10);
  // Small beds (F1 class): tighter cells and labels so a card needs fewer parts.
  const compact = machine.workArea.width < 150;
  return {
    title: 'LASER TEST CARD',
    machine: { id: machine.id, laser: laser.id, ...(custom?.length ? { custom } : {}) },
    material: { name: '', thickness: 3 },
    layout: { width, margin: compact ? 3 : 4, gap: compact ? 2 : 3, padding: compact ? 2 : 2.5, radius: 3, originX: 5, originY: 5, showMmPerMin: false, maxHeight: machine.workArea.height - 10 },
    text: { size: compact ? 1.3 : 1.6, process: { op: 'fill', power: d.textPower, speed: d.textSpeed, passes: 1, density: d.engraveDensity } },
    frames: { enabled: true, process: { op: 'score', power: d.framePower, speed: d.frameSpeed, passes: 1 } },
    ruler: { enabled: !compact },
    cut: { op: 'cut', power: d.cutPower, speed: d.cutSpeed, passes: 1, airPump: machine.airPump ? 100 : undefined },
    outline: { enabled: true, output: false, hole: true, process: { op: 'cut', power: d.cutPower, speed: d.cutSpeed, passes: 1 } },
    panels: PANEL_ORDER.map((t) => defaultPanel(t, d, compact)),
  };
}

/** Fill in anything missing from a (possibly older or partial) config. */
export function normalizeConfig(input: Partial<CardConfig>): CardConfig {
  const base = defaultConfig(input.machine?.id, input.machine?.laser, input.machine?.custom);
  const cfg: CardConfig = {
    ...base,
    ...input,
    machine: { ...base.machine, ...input.machine },
    material: { ...base.material, ...input.material },
    layout: { ...base.layout, ...input.layout },
    text: { ...base.text, ...input.text, process: { ...base.text.process, ...input.text?.process } },
    frames: { ...base.frames, ...input.frames, process: { ...base.frames.process, ...input.frames?.process } },
    ruler: { ...base.ruler, ...input.ruler },
    cut: { ...base.cut, ...input.cut },
    outline: { ...base.outline, ...input.outline, process: { ...base.outline.process, ...input.outline?.process } },
    panels: [],
  };
  if (input.panels) {
    const defaults = new Map(base.panels.map((p) => [p.type, p]));
    cfg.panels = input.panels
      .filter((p) => defaults.has(p.type))
      .map((p) => ({ ...defaults.get(p.type)!, ...p }) as PanelConfig);
  } else {
    cfg.panels = base.panels;
  }
  return cfg;
}
