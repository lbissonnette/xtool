// Form schema for each panel type.
import type { PanelType } from '../core/config.ts';

export type FieldKind = 'list' | 'number' | 'text' | 'select';

export interface Field {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  step?: number;
  options?: string[];
}

const LIST_HINT = 'e.g. 10, 20, 30 · 10..100/10 · 2..30 x8 geo';

export const PANEL_FIELDS: Record<PanelType, Field[]> = {
  cutGrid: [
    { key: 'powers', label: 'Powers %', kind: 'list', hint: LIST_HINT },
    { key: 'speeds', label: 'Speeds mm/s', kind: 'list', hint: LIST_HINT },
    { key: 'passes', label: 'Passes', kind: 'number', step: 1 },
    { key: 'cell', label: 'Cell mm', kind: 'number', step: 0.5 },
    { key: 'gap', label: 'Gap mm', kind: 'number', step: 0.1 },
  ],
  engraveGrid: [
    { key: 'powers', label: 'Powers %', kind: 'list', hint: LIST_HINT },
    { key: 'speeds', label: 'Speeds mm/s', kind: 'list', hint: LIST_HINT },
    { key: 'density', label: 'Lines/cm', kind: 'number', step: 10 },
    { key: 'cell', label: 'Cell mm', kind: 'number', step: 0.5 },
    { key: 'gap', label: 'Gap mm', kind: 'number', step: 0.1 },
  ],
  imageWedge: [
    { key: 'steps', label: 'Steps', kind: 'number', step: 1 },
    { key: 'power', label: 'Max power %', kind: 'number' },
    { key: 'minPower', label: 'Min power %', kind: 'number' },
    { key: 'speed', label: 'Speed mm/s', kind: 'number' },
    { key: 'dpi', label: 'DPI', kind: 'number', step: 1 },
    {
      key: 'bitmapMode',
      label: 'Bitmap mode',
      kind: 'select',
      // Only modes seen in projects saved by Studio itself.
      options: ['Grayscale', 'Jarvis'],
    },
    { key: 'width', label: 'Width mm', kind: 'number' },
    { key: 'height', label: 'Height mm', kind: 'number' },
  ],
  kerf: [
    { key: 'offsets', label: 'Slot offsets mm', kind: 'list', hint: 'added to the material thickness' },
    { key: 'slotLength', label: 'Slot length mm', kind: 'number' },
    { key: 'gauge', label: 'Gauge square mm', kind: 'number' },
  ],
  focus: [
    { key: 'lines', label: 'Lines', kind: 'number', step: 1 },
    { key: 'length', label: 'Length mm', kind: 'number' },
    { key: 'spacing', label: 'Spacing mm', kind: 'number', step: 0.5 },
  ],
  scanOffset: [
    { key: 'speeds', label: 'Speeds mm/s', kind: 'list', hint: LIST_HINT },
    { key: 'power', label: 'Power %', kind: 'number' },
    { key: 'density', label: 'Lines/cm', kind: 'number', step: 10 },
    { key: 'barWidth', label: 'Bar width mm', kind: 'number', step: 0.5 },
    { key: 'barHeight', label: 'Bar height mm', kind: 'number' },
  ],
  threshold: [
    { key: 'powers', label: 'Powers %', kind: 'list', hint: LIST_HINT },
    { key: 'speed', label: 'Speed mm/s', kind: 'number' },
    { key: 'density', label: 'Lines/cm', kind: 'number', step: 10 },
    { key: 'bandHeight', label: 'Band mm', kind: 'number', step: 0.1 },
    { key: 'width', label: 'Width mm', kind: 'number' },
  ],
  interval: [
    { key: 'intervals', label: 'Intervals mm', kind: 'list', hint: 'line spacing; lines/cm = 10 ÷ interval' },
    { key: 'power', label: 'Power %', kind: 'number' },
    { key: 'speed', label: 'Speed mm/s', kind: 'number' },
    { key: 'size', label: 'Square mm', kind: 'number' },
  ],
  flex: [
    { key: 'spacings', label: 'Slit spacings mm', kind: 'list' },
    { key: 'slitGap', label: 'Bridge mm', kind: 'number', step: 0.5 },
    { key: 'width', label: 'Sample length mm', kind: 'number' },
    { key: 'height', label: 'Sample width mm', kind: 'number' },
  ],
  air: [{ key: 'size', label: 'Square mm', kind: 'number' }],
  textSize: [
    { key: 'sizes', label: 'Cap heights mm', kind: 'list' },
    { key: 'sample', label: 'Sample text', kind: 'text' },
  ],
  passes: [
    { key: 'passes', label: 'Passes', kind: 'list' },
    { key: 'power', label: 'Power %', kind: 'number' },
    { key: 'speed', label: 'Speed mm/s', kind: 'number' },
    { key: 'size', label: 'Square mm', kind: 'number' },
  ],
};
