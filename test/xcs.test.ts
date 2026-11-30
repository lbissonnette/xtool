import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { defaultConfig, generate, machineFromXcs, MACHINES, normalizeConfig } from '../src/core/index.ts';

// Keys that every object of that type carried in the projects saved by
// xTool Creative Space / xTool Studio that the writer was modelled on
// (intersection across files from Studio 1.6.6–2.6.38 and xTool Studio 1.7).
const STUDIO_PATH_KEYS = [
  'angle', 'dPath', 'fillColor', 'fillRule', 'graphicX', 'graphicY', 'groupTag', 'height', 'id',
  'isClosePath', 'isFill', 'layerColor', 'layerTag', 'lineColor', 'localSkew', 'lockRatio', 'offsetX',
  'offsetY', 'originColor', 'pivot', 'points', 'scale', 'skew', 'type', 'visible', 'width', 'x', 'y', 'zOrder',
];
const STUDIO_BITMAP_KEYS = [
  'alpha', 'angle', 'autoStrength', 'base64', 'brightness', 'colorInverted', 'contrast', 'currentUrl',
  'customData', 'dpi', 'effects', 'enableTransform', 'fill', 'filterAttrsMap', 'filterList', 'filterList_V2',
  'grayValue', 'groupTag', 'groupTags', 'height', 'id', 'isClosePath', 'isFill', 'isGray', 'layerColor',
  'layerTag', 'localSkew', 'lockRatio', 'lockState', 'mask', 'minCanvasVersion', 'modifyData', 'name',
  'offsetX', 'offsetY', 'opacity', 'originAutoAdjust', 'originColor', 'originHeight', 'originWidth', 'pivot',
  'resourceOrigin', 'rootComponentId', 'saturation', 'scale', 'sharpness', 'skew', 'stroke', 'temperature',
  'tone', 'type', 'visible', 'visibleState', 'width', 'x', 'y', 'zOrder',
];
// Parameter keys Studio wrote for a diode (F1) object, per processing type.
const STUDIO_PARAM_KEYS: Record<string, string[]> = {
  VECTOR_CUTTING: ['breakPointCount', 'breakPointDistance', 'breakPointMode', 'breakPointPower', 'breakPointSize', 'enableBreakPoint', 'enableKerf', 'kerfDistance', 'power', 'processingLightSource', 'repeat', 'speed'],
  VECTOR_ENGRAVING: ['enableKerf', 'kerfDistance', 'power', 'processingLightSource', 'repeat', 'speed'],
  FILL_VECTOR_ENGRAVING: ['bitmapEngraveMode', 'bitmapScanMode', 'density', 'dotDuration', 'power', 'processingLightSource', 'repeat', 'speed'],
  BITMAP_ENGRAVING: ['bitmapEngraveMode', 'bitmapMode', 'bitmapScanMode', 'dotDuration', 'dpi', 'power', 'powerMinMaxRange', 'processingLightSource', 'repeat', 'speed'],
};
const STUDIO_TOP_KEYS = [
  'appMinRequiredVersion', 'canvas', 'canvasId', 'cover', 'created', 'device', 'extId', 'extName', 'meta',
  'minRequiredVersion', 'modify', 'projectTraceID', 'ua', 'version', 'webMinRequiredVersion',
];

type Json = Record<string, any>;

function seqIds() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
}

function build(machine = 'F1Ultra', laser?: string) {
  const g = generate(
    { ...defaultConfig(machine, laser), material: { name: '3mm basswood', thickness: 3 } },
    { newId: seqIds(), now: 1_760_000_000_000 },
  );
  const doc = JSON.parse(g.pages[0].xcsText) as Json;
  return { g, doc };
}

function pathNumbers(d: string): { xs: number[]; ys: number[] } {
  const nums = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g)!.map(Number);
  return { xs: nums.filter((_, i) => i % 2 === 0), ys: nums.filter((_, i) => i % 2 === 1) };
}

describe('xcs document', () => {
  const { g, doc } = build();
  const canvas = doc.canvas[0];
  const deviceCanvas = doc.device.data.value[0];
  const entries = new Map<string, Json>(deviceCanvas[1].displays.value);

  it('is compact JSON with the top-level keys Studio writes', () => {
    expect(g.pages[0].xcsText).not.toContain('\n');
    for (const k of STUDIO_TOP_KEYS) expect(doc).toHaveProperty(k);
    expect(doc.extId).toBe('F1Ultra');
    expect(doc.device.id).toBe('F1Ultra');
    expect(doc.device.power).toEqual([20, 20]);
  });

  it('ties canvas, device map and display ids together', () => {
    expect(canvas.id).toBe(doc.canvasId);
    expect(doc.device.data.dataType).toBe('Map');
    expect(deviceCanvas[0]).toBe(doc.canvasId);
    expect(deviceCanvas[1].mode).toBe('LASER_PLANE');
    expect(deviceCanvas[1].data.LASER_PLANE.thickness).toBe(3);
    expect(deviceCanvas[1].displays.dataType).toBe('Map');
    expect(entries.size).toBe(canvas.displays.length);
    const ids = new Set(canvas.displays.map((d: Json) => d.id));
    expect(ids.size).toBe(canvas.displays.length);
    for (const id of ids) expect(entries.has(id as string)).toBe(true);
  });

  it('gives PATH objects every key Studio writes, positioned consistently', () => {
    const paths = canvas.displays.filter((d: Json) => d.type === 'PATH');
    expect(paths.length).toBeGreaterThan(100);
    for (const d of paths) {
      for (const k of STUDIO_PATH_KEYS) expect(d, `${d.name} missing ${k}`).toHaveProperty(k);
      expect(d.offsetX).toBe(d.x);
      expect(d.graphicX).toBe(d.x);
      expect(d.offsetY).toBe(d.y);
      expect(d.graphicY).toBe(d.y);
      // dPath is local to the object's top-left corner.
      const { xs, ys } = pathNumbers(d.dPath);
      expect(Math.min(...xs)).toBeCloseTo(0, 3);
      expect(Math.min(...ys)).toBeCloseTo(0, 3);
      expect(Math.max(...xs)).toBeCloseTo(d.width, 3);
      expect(Math.max(...ys)).toBeCloseTo(d.height, 3);
      expect(d.layerTag).toMatch(/^#[0-9a-f]{6}$/);
      expect(canvas.layerData[d.layerTag]).toBeDefined();
    }
  });

  it('writes the laser settings of each test cell into its device entry', () => {
    const cell = canvas.displays.find((d: Json) => d.name === 'Cut 50% 3.2mm/s') ?? canvas.displays.find((d: Json) => d.name.startsWith('Cut 50%'));
    expect(cell).toBeDefined();
    const e = entries.get(cell.id)!;
    expect(e.processingType).toBe('VECTOR_CUTTING');
    expect(e.type).toBe('PATH');
    expect(e.isFill).toBe(false);
    expect(e.processIgnore).toBe(false);
    const p = e.data.VECTOR_CUTTING.parameter.customize;
    expect(e.data.VECTOR_CUTTING.materialType).toBe('customize');
    expect(p.power).toBe(50);
    expect(p.speed).toBe(Number(cell.name.match(/([\d.]+)mm\/s/)[1]));
    expect(p.processingLightSource).toBe('blue');

    const eng = canvas.displays.find((d: Json) => d.name.startsWith('Engrave 70%'));
    const ee = entries.get(eng.id)!;
    expect(ee.processingType).toBe('FILL_VECTOR_ENGRAVING');
    expect(ee.isFill).toBe(true);
    expect(eng.isFill).toBe(true);
    expect(ee.data.FILL_VECTOR_ENGRAVING.parameter.customize.power).toBe(70);
    expect(ee.data.FILL_VECTOR_ENGRAVING.parameter.customize.density).toBe(100);
  });

  it('includes every parameter key Studio writes for each processing type', () => {
    for (const e of entries.values()) {
      for (const [type, block] of Object.entries<Json>(e.data)) {
        const keys = STUDIO_PARAM_KEYS[type];
        expect(keys, type).toBeDefined();
        for (const k of keys) expect(block.parameter.customize, `${type}.${k}`).toHaveProperty(k);
      }
      expect(e.data[e.processingType]).toBeDefined();
    }
  });

  it('turns the output off for helper objects', () => {
    const outline = canvas.displays.find((d: Json) => d.name === 'Card outline');
    expect(entries.get(outline.id)!.processIgnore).toBe(true);
    const airB = canvas.displays.find((d: Json) => d.name === 'Air B (off)');
    expect(entries.get(airB.id)!.processIgnore).toBe(true); // F1 Ultra has no per-object air control
  });

  it('embeds the grayscale wedge as a valid PNG bitmap', () => {
    const bmp = canvas.displays.find((d: Json) => d.type === 'BITMAP');
    for (const k of STUDIO_BITMAP_KEYS) expect(bmp).toHaveProperty(k);
    expect(bmp.base64).toMatch(/^data:image\/png;base64,/);
    expect(bmp.scale.x * bmp.originWidth).toBeCloseTo(bmp.width, 6);
    const e = entries.get(bmp.id)!;
    expect(e.processingType).toBe('BITMAP_ENGRAVING');
    expect(e.data.BITMAP_ENGRAVING.parameter.customize.powerMinMaxRange).toEqual([0, e.data.BITMAP_ENGRAVING.parameter.customize.power]);

    const png = Buffer.from(bmp.base64.split(',')[1], 'base64');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    const w = png.readUInt32BE(16);
    const h = png.readUInt32BE(20);
    expect([w, h]).toEqual([bmp.originWidth, bmp.originHeight]);
    // Pull the IDAT chunk and check the first row ramps from black to white.
    let o = 8;
    let idat: Buffer | null = null;
    while (o < png.length) {
      const len = png.readUInt32BE(o);
      if (png.toString('latin1', o + 4, o + 8) === 'IDAT') idat = png.subarray(o + 8, o + 8 + len);
      o += 12 + len;
    }
    const raw = inflateSync(idat!);
    expect(raw.length).toBe((w + 1) * h);
    expect(raw[1]).toBe(0);
    expect(raw[w]).toBe(255);
  });

  it('keeps objects inside the card and orders cuts after engraving', () => {
    const card = g.pages[0].card;
    for (const d of canvas.displays) {
      expect(d.x).toBeGreaterThanOrEqual(card.originX - 1e-6);
      expect(d.y).toBeGreaterThanOrEqual(card.originY - 1e-6);
      expect(d.x + d.width).toBeLessThanOrEqual(card.originX + card.width + 1e-6);
      expect(d.y + d.height).toBeLessThanOrEqual(card.originY + card.height + 1e-6);
    }
    const types = canvas.displays.map((d: Json) => entries.get(d.id)!.processingType);
    const lastEngrave = types.lastIndexOf('FILL_VECTOR_ENGRAVING');
    const firstCut = types.indexOf('VECTOR_CUTTING');
    expect(firstCut).toBeGreaterThan(lastEngrave);
    const zs = canvas.displays.map((d: Json) => d.zOrder);
    expect(zs).toEqual([...zs].sort((a, b) => a - b));
  });
});

describe('machines', () => {
  it('writes MOPA parameters for the F2 Ultra fiber module', () => {
    const { doc } = build('F2Ultra', 'red');
    const e = doc.device.data.value[0][1].displays.value[0][1];
    const p = e.data[e.processingType].parameter.customize;
    expect(p.processingLightSource).toBe('red');
    expect(p.pulseWidth).toBe(200);
    expect(p.mopaFrequency).toBe(65);
    expect(doc.extId).toBe('GS004-CLASS-4');
  });

  it('uses the lifting-platform mode and air pump on the P3', () => {
    const { doc } = build('P3');
    const dev = doc.device.data.value[0][1];
    expect(dev.mode).toBe('LIFTING_PLATFORM_PROCESS');
    expect(dev.data.LIFTING_PLATFORM_PROCESS).toBeDefined();
    const displays = new Map<string, Json>(dev.displays.value);
    const airA = doc.canvas[0].displays.find((d: Json) => d.name === 'Air A (on)');
    const airB = doc.canvas[0].displays.find((d: Json) => d.name === 'Air B (off)');
    expect(displays.get(airA.id)!.data.VECTOR_CUTTING.parameter.customize.airPump).toBe(100);
    expect(displays.get(airB.id)!.data.VECTOR_CUTTING.parameter.customize.airPump).toBe(0);
    expect(displays.get(airB.id)!.processIgnore).toBe(false);
  });

  it('writes a valid document for every built-in machine and laser', () => {
    for (const m of MACHINES) {
      for (const l of m.lasers) {
        const { doc } = build(m.id, l.id);
        expect(doc.extId).toBe(m.extId);
        expect(doc.canvas[0].displays.length).toBeGreaterThan(20);
      }
    }
  });

  it('imports a machine from a project saved by Studio', () => {
    const saved = JSON.stringify({
      canvasId: 'c1',
      canvas: [{ id: 'c1', title: '{panel}1', layerData: {}, groupData: {}, displays: [] }],
      extId: 'MXYZ',
      extName: 'Mystery Laser',
      device: {
        id: 'MXYZ',
        power: [40],
        data: {
          dataType: 'Map',
          value: [['c1', { mode: 'LASER_PLANE', data: { LASER_PLANE: { material: 0, lightSourceMode: 'blue' } }, displays: { dataType: 'Map', value: [] } }]],
        },
        materialList: [],
      },
      version: '2.6.38',
    });
    const m = machineFromXcs(saved);
    expect(m.extId).toBe('MXYZ');
    expect(m.lasers[0].lightSource).toBe('blue');
    const g = generate(normalizeConfig({ machine: { id: m.id, laser: m.lasers[0].id, custom: [m] } }), { newId: seqIds() });
    const doc = JSON.parse(g.pages[0].xcsText);
    expect(doc.extId).toBe('MXYZ');
    expect(doc.extName).toBe('Mystery Laser');
    expect(doc.device.power).toEqual([40]);
  });
});

describe('pagination', () => {
  it('splits a card into parts that fit a small work area', () => {
    const g = generate(defaultConfig('F1'));
    expect(g.pages.length).toBeGreaterThan(1);
    for (const p of g.pages) expect(p.card.height).toBeLessThanOrEqual(105 + 1e-6);
    const objects = g.pages.reduce((s, p) => s + p.card.elements.length, 0);
    expect(objects).toBeGreaterThan(300);
  });

  it('keeps everything on one card when maxHeight is 0', () => {
    const cfg = defaultConfig('F1');
    cfg.layout.maxHeight = 0;
    expect(generate(cfg).pages.length).toBe(1);
  });
});
