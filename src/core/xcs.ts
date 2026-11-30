// Card → xTool Studio project (.xcs).
//
// .xcs is plain JSON. Geometry lives in canvas[0].displays; laser settings
// live separately in device.data, a serialised JS Map of
//   canvasId → { mode, data: { <mode>: canvas settings }, displays: Map(displayId → settings) }
// See docs/xcs-format.md for the full write-up and the evidence behind it.
import { bboxOf, toPathData } from './geometry.ts';
import type { LaserSource, MachineProfile } from './machines.ts';
import { pngDataUrl } from './png.ts';
import type { BitmapElement, Card, CardElement, PathElement, Process } from './types.ts';
import { LAYERS } from './types.ts';

/** Version strings written by xTool Studio itself (see docs/xcs-format.md). */
export const XCS_VERSION = '1.5.8';
export const XCS_CANVAS_VERSION = '2.15.93';
export const XCS_MIN_REQUIRED_VERSION = '2.6.0';
const UA = 'xtool-test-card/0.1';

const LINE_COLOR = 16421416;
const STROKE_WIDTH = 0.2834645669291339;

export interface XcsOptions {
  machine: MachineProfile;
  laser: LaserSource;
  /** Material thickness in mm, used by Studio for focus. */
  thickness?: number;
  /** Deterministic id generator (tests); defaults to crypto.randomUUID. */
  newId?: () => string;
  now?: number;
}

type Json = Record<string, unknown>;

const OP_TO_TYPE = {
  cut: 'VECTOR_CUTTING',
  score: 'VECTOR_ENGRAVING',
  fill: 'FILL_VECTOR_ENGRAVING',
  image: 'BITMAP_ENGRAVING',
} as const;

export const processingType = (p: Process): string => OP_TO_TYPE[p.op];

function lightKeys(laser: LaserSource): Json {
  return laser.lightSource ? { processingLightSource: laser.lightSource } : {};
}

function extras(machine: MachineProfile, laser: LaserSource): Json {
  return { ...machine.extraParams, ...laser.extraParams };
}

/** Parameter block for one processing type, as Studio writes it. */
export function parameterBlock(op: Process['op'], p: Process | null, machine: MachineProfile, laser: LaserSource): Json {
  // Studio's own defaults for a freshly created object, used for the
  // inactive blocks so switching the mode in Studio behaves normally.
  const base = {
    cut: { power: 1, speed: 16 },
    score: { power: 1, speed: 20 },
    fill: { power: 1, speed: 80 },
    image: { power: 1, speed: 80 },
  }[op];
  const power = p?.power ?? base.power;
  const speed = p?.speed ?? base.speed;
  const repeat = Math.max(1, Math.round(p?.passes ?? 1));
  const common: Json = { power, speed, repeat, ...lightKeys(laser) };
  let params: Json;
  switch (op) {
    case 'cut':
      params = {
        ...common,
        enableBreakPoint: false,
        breakPointSize: 0.5,
        breakPointCount: 2,
        breakPointMode: 'count',
        breakPointDistance: 100,
        breakPointPower: 0,
        enableKerf: false,
        kerfDistance: 0,
      };
      break;
    case 'score':
      params = { ...common, enableKerf: false, kerfDistance: 0 };
      break;
    case 'fill':
      params = {
        ...common,
        density: Math.round(p?.density ?? 100),
        bitmapScanMode: 'zMode',
        bitmapEngraveMode: 'normal',
        dotDuration: 10,
        scanAngle: 0,
        angleType: 2,
        crossAngle: false,
        enableKerf: false,
        kerfDistance: 0,
      };
      break;
    case 'image':
      params = {
        ...common,
        powerMinMaxRange: [p?.minPower ?? 0, power],
        bitmapMode: p?.bitmapMode ?? 'Grayscale',
        dpi: Math.round(p?.dpi ?? 254),
        bitmapScanMode: 'zMode',
        bitmapEngraveMode: 'normal',
        dotDuration: 50,
      };
      break;
  }
  Object.assign(params, extras(machine, laser));
  if (machine.airPump && p?.airPump !== undefined) params.airPump = p.airPump;
  const block: Json = { materialType: 'customize' };
  if (laser.lightSource) block.planType = laser.lightSource;
  block.parameter = { customize: params };
  return block;
}

function processEntry(el: CardElement, machine: MachineProfile, laser: LaserSource): Json {
  const p = el.process;
  const data: Json = {};
  if (el.kind === 'path') {
    // Studio keeps a block for every vector mode; processingType picks the live one.
    for (const op of ['cut', 'score', 'fill'] as const) {
      data[OP_TO_TYPE[op]] = parameterBlock(op, op === p.op ? p : null, machine, laser);
    }
  } else {
    data[OP_TO_TYPE.image] = parameterBlock('image', p, machine, laser);
  }
  return {
    isFill: el.kind === 'bitmap' ? true : el.fill,
    type: el.kind === 'bitmap' ? 'BITMAP' : 'PATH',
    processingType: processingType(p),
    data,
    processIgnore: p.output === false,
    isWhiteModel: true,
  };
}

function commonDisplay(id: string, el: CardElement, zOrder: number, newId: () => string): Json {
  const color = LAYERS.find((l) => l.key === el.layer)!.color;
  return {
    id,
    name: el.name,
    type: el.kind === 'bitmap' ? 'BITMAP' : 'PATH',
    angle: 0,
    scale: { x: 1, y: 1 },
    skew: { x: 0, y: 0 },
    pivot: { x: 0, y: 0 },
    localSkew: { x: 0, y: 0 },
    lockRatio: el.kind === 'bitmap',
    zOrder,
    sourceId: '',
    groupTag: newId(),
    groupTags: [],
    layerTag: color,
    layerColor: color,
    visible: true,
    originColor: color,
    enableTransform: true,
    visibleState: true,
    lockState: false,
    resourceOrigin: '',
    customData: {},
    rootComponentId: '',
    minCanvasVersion: '0.0.0',
  };
}

function pathDisplay(el: PathElement, ox: number, oy: number, zOrder: number, newId: () => string): Json {
  const id = newId();
  const b = bboxOf(el.subpaths);
  const x = b.minX + ox;
  const y = b.minY + oy;
  const color = parseInt(LAYERS.find((l) => l.key === el.layer)!.color.slice(1), 16);
  const closed = el.subpaths.every((s) => s.closed);
  const d = commonDisplay(id, el, zOrder, newId);
  return {
    ...d,
    x,
    y,
    offsetX: x,
    offsetY: y,
    isClosePath: closed,
    fill: { paintType: 'color', visible: el.fill, color, alpha: 1 },
    stroke: {
      paintType: 'color',
      visible: true,
      color,
      alpha: 1,
      width: STROKE_WIDTH,
      cap: 'butt',
      join: 'miter',
      miterLimit: 4,
      alignment: 0.5,
    },
    width: b.maxX - b.minX,
    height: b.maxY - b.minY,
    isFill: el.fill,
    lineColor: LINE_COLOR,
    fillColor: d.layerColor,
    points: [],
    // Path data is local to the object's top-left corner; Studio places it
    // at graphicX/graphicY (canvas = graphic + scale × local).
    dPath: toPathData(el.subpaths, b.minX, b.minY),
    fillRule: 'nonzero',
    graphicX: x,
    graphicY: y,
    isCompoundPath: el.subpaths.length > 1,
  };
}

function bitmapDisplay(el: BitmapElement, ox: number, oy: number, zOrder: number, newId: () => string): Json {
  const id = newId();
  const x = el.x + ox;
  const y = el.y + oy;
  const scale = el.width / el.pxWidth;
  return {
    base64: pngDataUrl(el.png),
    ...commonDisplay(id, el, zOrder, newId),
    x,
    y,
    scale: { x: scale, y: el.height / el.pxHeight },
    offsetX: x,
    offsetY: y,
    isClosePath: false,
    alpha: 1,
    fill: { paintType: 'color', visible: false, color: 0, alpha: 1 },
    stroke: { paintType: 'color', visible: false, color: 0, alpha: 1, width: 1, cap: 'butt', join: 'miter', miterLimit: 4, alignment: 0.5 },
    effects: [],
    width: el.width,
    height: el.height,
    isFill: true,
    filterList: [],
    grayValue: [0, 255],
    sharpness: 50,
    brightness: 0,
    contrast: 0,
    saturation: 0,
    temperature: 0,
    tone: 0,
    colorInverted: false,
    filterAttrsMap: {
      emboss: { strength: 5 },
      halftone: { radius: 4, angle: 45 },
      binary: { threshold: 128 },
      sketch: { strength: 2 },
      dot: { angle: 45, scale: 14 },
    },
    mask: null,
    originWidth: el.pxWidth,
    originHeight: el.pxHeight,
    modifyData: {},
    currentUrl: '',
    dpi: { dpiX: (el.pxWidth * 25.4) / el.width, dpiY: (el.pxHeight * 25.4) / el.height },
    isGray: false,
    originAutoAdjust: null,
    autoStrength: 0,
    opacity: 1,
    filterList_V2: [],
  };
}

function canvasModeData(machine: MachineProfile, laser: LaserSource, thickness: number | undefined): Json {
  if (machine.mode === 'LIFTING_PLATFORM_PROCESS') {
    return {
      material: 0,
      focalLength: null,
      perimeter: null,
      diameter: null,
      distence: null,
      isProcessByLayer: false,
      pathPlanning: 'auto',
      fillPlanning: 'separate',
      scanDirection: 'topToBottom',
      enableOddEvenKerf: true,
      xcsUsed: [],
      ...machine.planeExtras,
    };
  }
  return {
    material: 0,
    lightSourceMode: laser.lightSource ?? 'blue',
    thickness: thickness && thickness > 0 ? thickness : null,
    perimeter: null,
    diameter: null,
    isProcessByLayer: false,
    pathPlanning: 'auto',
    fillPlanning: 'separate',
    dreedyTsp: false,
    avoidSmokeModal: false,
    scanDirection: 'topToBottom',
    enableOddEvenKerf: true,
    xcsUsed: [],
    ...machine.planeExtras,
  };
}

export function cardToXcs(card: Card, opts: XcsOptions): Json {
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const { machine, laser } = opts;
  const now = opts.now ?? Date.now();
  const canvasId = newId();

  const displays: Json[] = [];
  const entries: [string, Json][] = [];
  card.elements.forEach((el, i) => {
    const disp =
      el.kind === 'path'
        ? pathDisplay(el, card.originX, card.originY, i + 1, newId)
        : bitmapDisplay(el, card.originX, card.originY, i + 1, newId);
    displays.push(disp);
    entries.push([disp.id as string, processEntry(el, machine, laser)]);
  });

  const used = new Set(card.elements.map((e) => e.layer));
  const layerData: Json = {};
  LAYERS.filter((l) => used.has(l.key)).forEach((l, i) => {
    layerData[l.color] = { name: l.name, order: i + 1, visible: true };
  });

  return {
    canvasId,
    canvas: [
      {
        id: canvasId,
        title: '{panel}1',
        layerData,
        groupData: {},
        displays,
        extendInfo: {
          version: XCS_CANVAS_VERSION,
          minCanvasVersion: '0.0.0',
          displayProcessConfigMap: {},
          rulerPluginData: { rulerGuide: [] },
          type: '2d',
          gridOptions: { color: 'normal', isShow: true },
        },
      },
    ],
    extId: machine.extId,
    extName: machine.extName,
    device: {
      id: machine.deviceId ?? machine.extId,
      power: machine.devicePower,
      data: {
        dataType: 'Map',
        value: [
          [
            canvasId,
            {
              mode: machine.mode,
              data: { [machine.mode]: canvasModeData(machine, laser, opts.thickness) },
              displays: { dataType: 'Map', value: entries },
            },
          ],
        ],
      },
      materialList: [],
      materialTypeList: [],
      customProjectData: {},
    },
    version: XCS_VERSION,
    created: now,
    modify: now,
    ua: UA,
    meta: [{ version: XCS_VERSION, date: now, ua: UA }],
    cover: '',
    minRequiredVersion: XCS_MIN_REQUIRED_VERSION,
    appMinRequiredVersion: '',
    webMinRequiredVersion: '',
    projectTraceID: newId(),
  };
}

/** Serialise like Studio does: compact single-line JSON. */
export const xcsString = (doc: Json): string => JSON.stringify(doc);
