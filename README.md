# Laser Test Card

Generate laser settings test cards (power × speed grids, a grayscale wedge,
kerf, flex, and other calibration panels) and export them as **xTool Studio
projects (`.xcs`)**. Each test cell keeps its own power, speed and passes, so
the card is ready to run as soon as it opens in Studio.

![Example card for an F1 Ultra on 3 mm basswood](docs/example-card.png)

## Tests on the card

| Panel | What it tells you | Studio mode |
|---|---|---|
| **Cut** | power × speed grid of cut squares. The fastest one that drops out is your cut setting | Cut |
| **Engrave** | power × speed grid of filled squares, for picking a shade | Fill engrave |
| **Image** | grayscale wedge (0–100%) engraved as a bitmap, to check tonal range | Bitmap |
| **Kerf & fit** | slots from thickness −0.12 to +0.12 mm, plus a gauge square for measuring kerf | Cut |
| **Scan offset** | narrow bars at rising speeds; ragged edges mean scan offset needs adjusting | Fill engrave |
| **Threshold** | bands at very low power; the last visible one is your minimum power | Fill engrave |
| **Line interval** | squares at 0.06–0.18 mm line spacing; use the widest that still looks solid | Fill engrave |
| **Flex** | living-hinge samples, cut free so you can bend them | Cut |
| **Air A/B** | the same cut with and without air assist | Cut |
| **Text size** | text from 1 to 4 mm cap height, to find the smallest readable size | Fill engrave |
| **Passes** | 1–4 passes of the same cut | Cut |
| **Focus ramp** | numbered lines for a tilted-board focus test (off by default, with Output off) | Line engrave |

There is also a header with write-in fields (material, thickness, lens, air,
date), a machine badge, a millimetre ruler, and an optional card outline with a
hanging hole. The outline goes into the file with Output off so nothing gets cut
by accident.

Every panel can be switched off, reordered and given its own ranges. Defaults
depend on the laser type (diode, CO2, fiber, UV, IR) and wattage. Cards taller
than the work area are split into several projects, so small machines like the
F1 get a few cards instead of one that doesn't fit.

## Web app

```sh
npm install
npm run dev        # http://localhost:5173
```

Pick the machine and laser module, enter the material, adjust the tests, and
click **Download .xcs**. Configs can be saved and loaded as JSON. `npm run build`
produces a static site in `dist/`. The included workflow
(`.github/workflows/pages.yml`) publishes it to GitHub Pages once Pages is set
to "GitHub Actions" in the repository settings.

Ranges accept a short syntax anywhere a list is expected:

| you type | you get |
|---|---|
| `10, 20, 30` | those values |
| `10..100/10` | 10 to 100 in steps of 10 |
| `2..30 x8` | 8 evenly spaced values |
| `2..30 x8 geo` | 8 values, each a fixed multiple of the last (good for speeds) |

## Command line

Needs Node 22.18 or newer (it runs the TypeScript sources directly).

```sh
node src/cli.ts --list-machines
node src/cli.ts -m F1Ultra -l blue --material "3mm basswood" -o basswood.xcs --svg basswood.svg
node src/cli.ts -m P3 --print-config > my-card.json    # edit, then:
node src/cli.ts -c my-card.json -o my-card.xcs
```

See [`examples/`](examples) for full configs.

## Machines

Built-in profiles: F1, F1 Ultra, F1 Lite, F2 Ultra (dual and single), F2 Ultra
UV, D1 and P3. For any other machine, save an empty project in xTool Studio and
import it (the **import it** link in the app, or `--machine-from file.xcs`). The
generator copies the machine's model code, power layout and processing mode
from it.

## How the export works

`.xcs` is JSON. Geometry and laser settings are stored separately and linked by
object id. Labels are written as vector outlines rather than Studio text
objects, so they import exactly as drawn. The format notes, sources and the
things still to confirm in Studio are in [docs/xcs-format.md](docs/xcs-format.md).

## Development

```sh
npm test            # vitest
npm run typecheck
npm run build:font  # regenerate src/core/font-data.ts from fonts/
```

Layout of `src/core`: `config.ts` (config schema and defaults), `panels/`
(one builder per test), `card.ts` (layout and pagination), `xcs.ts` (Studio
export), `svg.ts` (preview), `machines.ts` (machine profiles).

The label font is IBM Plex Sans Condensed Medium, under the SIL Open Font
License (`fonts/OFL.txt`).
