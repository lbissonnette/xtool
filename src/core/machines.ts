// Machine profiles: everything the .xcs writer needs to target a specific
// xTool machine. Identifiers marked `verified` were read out of project files
// saved by xTool Creative Space / xTool Studio itself; the others come from
// open-source generators that report working imports. For any machine not
// listed, save an empty project in Studio and use "Import machine from .xcs".

export type LaserKind = 'diode' | 'fiber' | 'uv' | 'co2' | 'ir';

export interface LaserSource {
  /** Stable id used in configs. */
  id: string;
  label: string;
  kind: LaserKind;
  watts: number;
  /**
   * Value of `processingLightSource` / `lightSourceMode` in the file
   * ("blue" = diode module, "red" = IR/fiber module, "uv"). null = omit.
   */
  lightSource: string | null;
  /** Extra keys written into every parameter block for this laser. */
  extraParams?: Record<string, unknown>;
}

export interface MachineProfile {
  id: string;
  name: string;
  /** Top-level `extId` (Studio's model code). */
  extId: string;
  extName: string;
  /** `device.id`; defaults to extId. */
  deviceId?: string;
  /** `device.power` exactly as Studio writes it. */
  devicePower: number | number[];
  /** Canvas processing mode. */
  mode: 'LASER_PLANE' | 'LIFTING_PLATFORM_PROCESS' | string;
  lasers: LaserSource[];
  /** Usable work area in mm, used to warn when the card won't fit. */
  workArea: { width: number; height: number };
  /** Whether the air-assist strength can be set per object (`airPump`). */
  airPump?: boolean;
  /** Extra keys for the canvas-level mode data block. */
  planeExtras?: Record<string, unknown>;
  /** Extra keys written into every parameter block (all lasers). */
  extraParams?: Record<string, unknown>;
  verified: boolean;
  note?: string;
}

const MOPA = { pulseWidth: 200, mopaFrequency: 65 };

export const MACHINES: MachineProfile[] = [
  {
    id: 'F1',
    name: 'xTool F1',
    extId: 'F1',
    extName: 'F1',
    devicePower: [10, 2],
    mode: 'LASER_PLANE',
    lasers: [
      { id: 'blue', label: '10W diode (blue)', kind: 'diode', watts: 10, lightSource: 'blue' },
      { id: 'red', label: '2W infrared', kind: 'ir', watts: 2, lightSource: 'red' },
    ],
    workArea: { width: 115, height: 115 },
    verified: true,
  },
  {
    id: 'F1Ultra',
    name: 'xTool F1 Ultra',
    extId: 'F1Ultra',
    extName: 'F1 Ultra',
    devicePower: [20, 20],
    mode: 'LASER_PLANE',
    lasers: [
      { id: 'blue', label: '20W diode (blue)', kind: 'diode', watts: 20, lightSource: 'blue' },
      { id: 'red', label: '20W fiber', kind: 'fiber', watts: 20, lightSource: 'red' },
    ],
    workArea: { width: 220, height: 220 },
    verified: true,
  },
  {
    id: 'F1Lite',
    name: 'xTool F1 Lite',
    extId: 'GS005',
    extName: 'F1 Lite',
    devicePower: [10],
    mode: 'LASER_PLANE',
    lasers: [{ id: 'blue', label: '10W diode (blue)', kind: 'diode', watts: 10, lightSource: 'blue' }],
    workArea: { width: 100, height: 100 },
    verified: false,
  },
  {
    id: 'F2Ultra',
    name: 'xTool F2 Ultra (dual)',
    extId: 'GS004-CLASS-4',
    extName: 'F2 Ultra',
    devicePower: [60, 40],
    mode: 'LASER_PLANE',
    lasers: [
      { id: 'blue', label: '40W diode (blue)', kind: 'diode', watts: 40, lightSource: 'blue', extraParams: MOPA },
      { id: 'red', label: '60W MOPA fiber', kind: 'fiber', watts: 60, lightSource: 'red', extraParams: MOPA },
    ],
    workArea: { width: 220, height: 220 },
    verified: true,
  },
  {
    id: 'F2UltraSingle',
    name: 'xTool F2 Ultra (single fiber)',
    extId: 'GS007-CLASS-4',
    extName: 'F2 Ultra',
    devicePower: [60],
    mode: 'LASER_PLANE',
    lasers: [{ id: 'red', label: '60W MOPA fiber', kind: 'fiber', watts: 60, lightSource: 'red', extraParams: MOPA }],
    workArea: { width: 220, height: 220 },
    verified: false,
  },
  {
    id: 'F2UltraUV',
    name: 'xTool F2 Ultra UV',
    extId: 'GS009-CLASS-4',
    extName: 'F2 Ultra UV',
    devicePower: [5],
    mode: 'LASER_PLANE',
    lasers: [{ id: 'uv', label: '5W UV', kind: 'uv', watts: 5, lightSource: null, extraParams: { frequency: 40 } }],
    planeExtras: { lightSourceMode: 'uv' },
    workArea: { width: 200, height: 200 },
    verified: true,
  },
  {
    id: 'D1',
    name: 'xTool D1 (10W)',
    extId: 'D1',
    extName: 'D1',
    devicePower: 10,
    mode: 'LASER_PLANE',
    lasers: [{ id: 'blue', label: '10W diode', kind: 'diode', watts: 10, lightSource: 'blue' }],
    workArea: { width: 432, height: 406 },
    verified: false,
  },
  {
    id: 'P3',
    name: 'xTool P3 (80W CO2)',
    extId: 'P3',
    extName: 'P3',
    devicePower: [80, 5, 0],
    mode: 'LIFTING_PLATFORM_PROCESS',
    lasers: [
      {
        id: 'co2',
        label: '80W CO2',
        kind: 'co2',
        watts: 80,
        lightSource: null,
        extraParams: { laser: 'LASER', processHead: 'LASER' },
      },
    ],
    airPump: true,
    workArea: { width: 915, height: 458 },
    verified: true,
    note: 'Air assist strength is set per object (airPump).',
  },
];

export function findMachine(id: string, custom?: MachineProfile[]): MachineProfile | undefined {
  return custom?.find((m) => m.id === id) ?? MACHINES.find((m) => m.id === id);
}

export function findLaser(machine: MachineProfile, laserId: string | undefined): LaserSource {
  return machine.lasers.find((l) => l.id === laserId) ?? machine.lasers[0];
}

// ---------------------------------------------------------------------------
// Importing a machine from a project saved by Studio

const OUR_KEYS = new Set([
  'power', 'speed', 'repeat', 'density', 'dpi', 'processingLightSource', 'powerMinMaxRange',
  'bitmapMode', 'airPump', 'enableKerf', 'kerfDistance',
]);

type Json = Record<string, any>;

/**
 * Build a machine profile from any .xcs file saved by xTool Studio on the
 * target machine (an empty project is enough). Machine id, power layout and
 * processing mode are copied; if the project contains objects, their extra
 * per-object parameter keys (e.g. UV frequency, MOPA pulse width) are kept too.
 */
export function machineFromXcs(text: string, fallbackName = 'Imported machine'): MachineProfile {
  const doc = JSON.parse(text) as Json;
  const dev = (doc.device ?? {}) as Json;
  const extId: string = doc.extId ?? dev.extId ?? dev.id;
  if (!extId) throw new Error('This file has no extId — is it an xTool .xcs project?');
  const extName: string = doc.extName ?? dev.extName ?? extId;
  const canvasEntry = dev.data?.value?.[0]?.[1] as Json | undefined;
  const mode: string = canvasEntry?.mode ?? 'LASER_PLANE';
  const plane = (canvasEntry?.data?.[mode] ?? {}) as Json;
  const lightSource: string | null = plane.lightSourceMode ?? null;

  const extraParams: Record<string, unknown> = {};
  let airPump = false;
  for (const [, entry] of (canvasEntry?.displays?.value ?? []) as [string, Json][]) {
    for (const block of Object.values(entry?.data ?? {}) as Json[]) {
      const params = block?.parameter?.customize ?? block?.parameter?.official ?? {};
      for (const [k, v] of Object.entries(params)) {
        if (k === 'airPump') airPump = true;
        if (OUR_KEYS.has(k)) continue;
        if (k in extraParams) continue;
        // Only carry over device-level knobs, not mode-specific ones.
        if (['frequency', 'pulseWidth', 'mopaFrequency', 'laser', 'processHead'].includes(k)) extraParams[k] = v;
      }
    }
  }

  const power = dev.power ?? 10;
  const powers = Array.isArray(power) ? power : [power];
  const kind: LaserKind = lightSource === 'uv' ? 'uv' : mode === 'LIFTING_PLATFORM_PROCESS' ? 'co2' : 'diode';
  const lasers: LaserSource[] =
    lightSource === 'blue' && powers.length > 1
      ? [
          { id: 'blue', label: 'Diode module (blue)', kind: 'diode', watts: Math.max(...powers), lightSource: 'blue' },
          { id: 'red', label: 'Fiber / IR module (red)', kind: 'fiber', watts: Math.min(...powers), lightSource: 'red' },
        ]
      : [
          {
            id: lightSource ?? kind,
            label: `${powers[0]}W ${kind}`,
            kind,
            watts: powers[0],
            lightSource: lightSource === 'uv' ? null : lightSource,
          },
        ];

  return {
    id: `custom-${extId}`,
    name: `${fallbackName} (${extName})`,
    extId,
    extName,
    deviceId: dev.id ?? extId,
    devicePower: power,
    mode,
    lasers,
    workArea: { width: 400, height: 400 },
    airPump,
    planeExtras: lightSource === 'uv' ? { lightSourceMode: 'uv' } : undefined,
    extraParams,
    verified: true,
    note: 'Imported from a project saved by xTool Studio.',
  };
}
