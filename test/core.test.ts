import { describe, expect, it } from 'vitest';
import { defaultConfig, normalizeConfig, parseNumberList, geometricRange } from '../src/core/index.ts';
import { buildCards } from '../src/core/card.ts';
import { measureText, textOutline } from '../src/core/font.ts';
import { bboxOf } from '../src/core/geometry.ts';
import { hingeSlits } from '../src/core/panels/tests.ts';

describe('number lists', () => {
  it('parses explicit lists, steps and counts', () => {
    expect(parseNumberList('10, 20 30;40')).toEqual([10, 20, 30, 40]);
    expect(parseNumberList('10..50/10')).toEqual([10, 20, 30, 40, 50]);
    expect(parseNumberList('0..1 x3')).toEqual([0, 0.5, 1]);
    expect(parseNumberList('2..32 x5 geo')).toEqual([2, 4, 8, 16, 32]);
    expect(() => parseNumberList('ten, 20')).toThrow();
  });

  it('builds geometric ranges with rounded values', () => {
    const r = geometricRange(1.6, 16, 8);
    expect(r[0]).toBe(1.6);
    expect(r[r.length - 1]).toBe(16);
    expect(r).toEqual([...r].sort((a, b) => a - b));
  });
});

describe('text', () => {
  it('outlines text with the requested cap height', () => {
    const paths = textOutline('H', 10, 20, { size: 2 });
    const b = bboxOf(paths);
    expect(b.minY).toBeCloseTo(20, 2);
    expect(b.maxY).toBeCloseTo(22, 2);
    expect(b.minX).toBeGreaterThanOrEqual(10);
  });

  it('centres text on the anchor', () => {
    const w = measureText('100', { size: 1.6 });
    const b = bboxOf(textOutline('100', 50, 0, { size: 1.6, align: 'center' }));
    expect((b.minX + b.maxX) / 2).toBeCloseTo(50, 0);
    expect(b.maxX - b.minX).toBeLessThanOrEqual(w);
  });

  it('keeps holes in letters as separate contours', () => {
    expect(textOutline('0', 0, 0, { size: 2 }).length).toBe(2);
  });
});

describe('layout', () => {
  it('never overlaps panel frames', () => {
    for (const machine of ['F1Ultra', 'P3', 'F2Ultra', 'F1']) {
      for (const card of buildCards(defaultConfig(machine))) {
        const frames = card.elements
          .filter((e) => e.kind === 'path' && e.name.startsWith('Frame: '))
          .map((e) => bboxOf((e as { subpaths: any }).subpaths));
        for (let i = 0; i < frames.length; i++) {
          for (let j = i + 1; j < frames.length; j++) {
            const a = frames[i];
            const b = frames[j];
            const overlap = a.minX < b.maxX - 0.01 && b.minX < a.maxX - 0.01 && a.minY < b.maxY - 0.01 && b.minY < a.maxY - 0.01;
            expect(overlap, `${machine}: frames ${i} and ${j} overlap`).toBe(false);
          }
        }
      }
    }
  });

  it('respects enabled flags and panel order', () => {
    const cfg = defaultConfig('F1Ultra');
    cfg.panels = cfg.panels.map((p) => ({ ...p, enabled: p.type === 'textSize' || p.type === 'passes' }));
    const [card] = buildCards(cfg);
    const titles = card.elements.filter((e) => e.name.startsWith('Title: ')).map((e) => e.name);
    expect(titles).toEqual(['Title: TEXT SIZE', 'Title: PASSES']);
  });

  it('fills defaults into partial configs', () => {
    const cfg = normalizeConfig({ material: { name: 'Acrylic', thickness: 2 }, panels: [{ type: 'kerf', enabled: true } as any] });
    expect(cfg.panels).toHaveLength(1);
    expect(cfg.panels[0]).toMatchObject({ type: 'kerf', offsets: [-0.12, -0.06, 0, 0.06, 0.12] });
    expect(cfg.text.process.power).toBeGreaterThan(0);
  });
});

describe('living hinge', () => {
  it('keeps slits inside the sample and leaves solid ends', () => {
    const slits = hingeSlits(28, 12, 1.2, 2);
    const b = bboxOf(slits);
    expect(b.minX).toBeGreaterThan(3);
    expect(b.maxX).toBeLessThan(25);
    expect(b.minY).toBe(0);
    expect(b.maxY).toBe(12);
  });
});
