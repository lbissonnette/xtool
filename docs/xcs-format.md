# The xTool Studio `.xcs` format, as used by this generator

xTool doesn't publish the `.xcs` format. This write-up is what the writer in
[`src/core/xcs.ts`](../src/core/xcs.ts) is based on, and where each part comes
from, so it can be checked and corrected later.

## Sources

- **Projects saved by xTool itself.** Public `.xcs` files written by xTool
  Creative Space 1.6.6, 1.7.8, 2.5.20 and 2.6.38, and xTool Studio 1.7.0, for the
  F1, F1 Ultra, F2 Ultra and F2 Ultra UV. These are the strongest evidence: field
  names, nesting and per-machine differences were read straight from them.
- **Open-source writers and readers** that report files opening in Studio:
  `Sand-Point-Studios-LLC/lbrn2xcs` (round-tripped through Studio, P3),
  `jonzkys/xtool-color-testing` (F-series test grids), `whodafloater/xtool_xcs`
  (D1), `Pixelplanet/picture-engraver` (F2 Ultra UV), and the `.xcs` importer in
  MeerK40t.
- **An independent reader.** Generated cards were loaded into MeerK40t's `.xcs`
  importer. It read every object (340 paths and 1 image on the default card) and
  made one operation per test cell with the right speed and power.

What has **not** been done yet is opening a generated card in xTool Studio
itself. That is the first thing to check (see the end of this page).

## Overview

A `.xcs` file is a single, uncompressed JSON object (Studio writes it on one
line). It is not the newer `.xs` ZIP workspace format.

```
{
  canvasId, canvas: [ { id, title, layerData, groupData, displays: [...], extendInfo } ],
  extId, extName,                   // machine model code and display name
  device: {
    id, power,                      // power exactly as Studio writes it, e.g. [20, 20]
    data: { dataType: "Map", value: [ [canvasId, {
      mode: "LASER_PLANE",          // or LIFTING_PLATFORM_PROCESS (P2/P3 class)
      data: { LASER_PLANE: { material, lightSourceMode, thickness, ... } },
      displays: { dataType: "Map", value: [ [displayId, processing], ... ] }
    }] ] },
    materialList: [], materialTypeList: [], customProjectData: {}
  },
  version, created, modify, ua, meta, cover, minRequiredVersion, projectTraceID, ...
}
```

The two `{ dataType: "Map", value: [[key, value], ...] }` objects are JavaScript
`Map`s serialised as arrays of pairs.

**Geometry and laser settings are stored apart.** An object in
`canvas[0].displays` only describes the shape. Its power, speed and so on live
in `device.data → displays`, under the same id. That is what lets every cell of
a test grid have its own settings.

## Shapes (`displays`)

Units are millimetres, origin top-left, y down.

This generator writes every vector as a `PATH`:

| field | value written |
|---|---|
| `x`, `y` | top-left of the shape's bounding box on the canvas |
| `offsetX/Y`, `graphicX/Y` | same as `x`, `y` |
| `dPath` | SVG path data (M/L/Z) **relative to that top-left corner** |
| `width`, `height` | bounding-box size |
| `scale` | `{x: 1, y: 1}` |
| `isFill` | `true` for fill-engraved shapes |
| `layerTag`, `layerColor` | layer colour (keys of `canvas.layerData`) |

Studio places path data as `canvas = graphicX/Y + scale × local`, which shows up
in every saved file (imported SVGs keep their original numbers with an offset
and scale). Writing local coordinates with `graphic = x` keeps all three
position fields equal, which is the simplest case Studio itself produces.

The grayscale wedge is a `BITMAP`: a PNG data URL in `base64`, `originWidth` /
`originHeight` in pixels, `scale = mm ÷ pixels`, `x`, `y` at the top-left,
plus the image-adjustment fields Studio writes, left at their neutral values.

Text is not written as Studio `TEXT` objects. Those carry `fontData` and
`charJSONs` glyph caches only Studio can produce, so labels are converted to
filled outline paths using a bundled font (IBM Plex Sans Condensed, OFL).

## Laser settings (`device.data → displays`)

```
[displayId, {
  type: "PATH" | "BITMAP",
  isFill: bool,
  processingType: "VECTOR_CUTTING" | "VECTOR_ENGRAVING" | "FILL_VECTOR_ENGRAVING" | "BITMAP_ENGRAVING",
  processIgnore: bool,              // true = the object's Output switch is off
  isWhiteModel: true,
  data: {
    VECTOR_CUTTING:        { materialType: "customize", planType, parameter: { customize: {...} } },
    VECTOR_ENGRAVING:      { ... },
    FILL_VECTOR_ENGRAVING: { ... }
  }
}]
```

Like Studio, every vector object gets a block for each vector mode, and
`processingType` picks the one that runs. The inactive blocks hold Studio's
defaults for a new object.

Parameter keys (`parameter.customize`):

| mode | keys |
|---|---|
| all | `power` (%), `speed` (mm/s), `repeat` (passes), `processingLightSource` (`"blue"` diode, `"red"` fiber/IR; left out for UV and CO2) |
| `VECTOR_CUTTING` | `enableBreakPoint`, `breakPointSize`, `breakPointCount`, `breakPointMode`, `breakPointDistance`, `breakPointPower`, `enableKerf`, `kerfDistance` |
| `VECTOR_ENGRAVING` | `enableKerf`, `kerfDistance` |
| `FILL_VECTOR_ENGRAVING` | `density` (lines/cm, = 10 ÷ line interval in mm), `bitmapScanMode: "zMode"` (bidirectional), `bitmapEngraveMode: "normal"`, `dotDuration`, `scanAngle`, `angleType`, `crossAngle` |
| `BITMAP_ENGRAVING` | `powerMinMaxRange: [min, max]`, `bitmapMode` (`"Grayscale"`, `"Jarvis"`), `dpi`, `bitmapScanMode`, `bitmapEngraveMode`, `dotDuration` |

Machine-specific keys are added per machine profile:

- F2 Ultra (MOPA fiber): `pulseWidth`, `mopaFrequency`
- F2 Ultra UV: `frequency`
- P3 (CO2): `laser`, `processHead`, and `airPump` (air-assist strength, 0–100),
  which the Air A/B test uses

## Machines

| profile | `extId` | `device.power` | mode | source |
|---|---|---|---|---|
| F1 | `F1` | `[10, 2]` | LASER_PLANE | Studio-saved file |
| F1 Ultra | `F1Ultra` | `[20, 20]` | LASER_PLANE | Studio-saved file |
| F1 Lite | `GS005` | `[10]` (assumed) | LASER_PLANE | open-source generator |
| F2 Ultra (dual) | `GS004-CLASS-4` | `[60, 40]` | LASER_PLANE | Studio-saved file |
| F2 Ultra (single) | `GS007-CLASS-4` | `[60]` (assumed) | LASER_PLANE | open-source generator |
| F2 Ultra UV | `GS009-CLASS-4` | `[5]` | LASER_PLANE | Studio-saved file |
| D1 | `D1` | `10` | LASER_PLANE | open-source generator |
| P3 | `P3` | `[80, 5, 0]` | LIFTING_PLATFORM_PROCESS | round-tripped through Studio |

For any other machine (S1, D1 Pro, M1, P2, F2 …) the app and CLI can copy the
model code, power and mode from **any project saved in Studio on that machine**,
even an empty one (`--machine-from my-empty-project.xcs` on the command line).

## Things to confirm in Studio

1. The card opens, with every cell's power and speed shown in its own settings.
2. Objects marked "output off" (card outline, focus ramp, Air B on machines without
   per-object air) show Output disabled.
3. Processing order runs engraving before cuts, with each flex sample's slits cut
   before its outline. The file lists objects in that order, but Studio's path
   planning may reorder them.
4. The grayscale wedge engraves as a ramp in Grayscale mode.
5. On machines whose ids came from open-source code rather than Studio-saved
   files, Studio accepts the model code without asking to switch device.
