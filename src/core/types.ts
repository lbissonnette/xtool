import type { Subpath } from './geometry.ts';

/**
 * What the laser does with an object.
 *  - cut:   vector cutting (VECTOR_CUTTING)
 *  - score: vector line engraving (VECTOR_ENGRAVING)
 *  - fill:  filled vector engraving (FILL_VECTOR_ENGRAVING)
 *  - image: bitmap engraving (BITMAP_ENGRAVING)
 */
export type Op = 'cut' | 'score' | 'fill' | 'image';

export interface Process {
  op: Op;
  /** Power in percent (0–100). */
  power: number;
  /** Speed in mm/s. */
  speed: number;
  /** Number of passes ("repeat" in Studio). */
  passes: number;
  /** fill/image: line density in lines per cm (10 / line interval in mm). */
  density?: number;
  /** image: minimum power for the lightest pixels (percent). */
  minPower?: number;
  /** image: engrave resolution. */
  dpi?: number;
  /** image: Studio bitmap mode, e.g. "Grayscale", "Jarvis", "Stucki". */
  bitmapMode?: string;
  /** Air assist strength 0–100 on machines with controllable air. */
  airPump?: number;
  /** false = the object is in the file but its Output switch is off. */
  output?: boolean;
}

/** Layers group objects in Studio's layer list (and set their colour). */
export type LayerKey = 'text' | 'frame' | 'engrave' | 'image' | 'score' | 'cut' | 'outline';

export interface Layer {
  key: LayerKey;
  name: string;
  color: string;
}

export const LAYERS: Layer[] = [
  { key: 'text', name: 'Labels', color: '#000000' },
  { key: 'frame', name: 'Frames & ruler', color: '#2366ff' },
  { key: 'engrave', name: 'Engrave tests', color: '#a958ff' },
  { key: 'image', name: 'Image test', color: '#00befe' },
  { key: 'score', name: 'Line tests', color: '#c29900' },
  { key: 'cut', name: 'Cut tests', color: '#fe0002' },
  { key: 'outline', name: 'Card outline', color: '#ff7f56' },
];

export interface PathElement {
  kind: 'path';
  name: string;
  layer: LayerKey;
  subpaths: Subpath[];
  /** Filled shape (fill engraving) vs. outline. */
  fill: boolean;
  process: Process;
  /** Optional preview shade 0–1 (how dark the result is expected to be). */
  shade?: number;
}

export interface BitmapElement {
  kind: 'bitmap';
  name: string;
  layer: LayerKey;
  x: number;
  y: number;
  width: number;
  height: number;
  pxWidth: number;
  pxHeight: number;
  /** PNG file bytes. */
  png: Uint8Array;
  /** Gray levels used for the SVG preview, row-major pxWidth × pxHeight. */
  gray: Uint8Array;
  process: Process;
}

export type CardElement = PathElement | BitmapElement;

export interface Card {
  title: string;
  /** 1-based page number when a card is split to fit the work area. */
  page: number;
  pages: number;
  width: number;
  height: number;
  /** Position of the card's top-left corner on the Studio canvas. */
  originX: number;
  originY: number;
  elements: CardElement[];
  warnings: string[];
}
