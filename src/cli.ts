#!/usr/bin/env node
// Command-line generator.
//
//   node src/cli.ts --machine F1Ultra --laser blue --material "3mm ply" --out card.xcs
//   node src/cli.ts --config my-card.json --out card.xcs --svg card.svg
//   node src/cli.ts --print-config > my-card.json     (start from the defaults)
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  cardToSvg,
  defaultConfig,
  generate,
  machineFromXcs,
  MACHINES,
  normalizeConfig,
  type CardConfig,
} from './core/index.ts';

const HELP = `xtool-test-card — laser settings test cards for xTool Studio

Options
  -c, --config <file>      card config JSON (see --print-config)
  -m, --machine <id>       machine profile id (see --list-machines)
  -l, --laser <id>         laser module on that machine (e.g. blue, red)
      --machine-from <xcs> use the machine from a project saved in xTool Studio
      --material <name>    material name printed on the card
      --thickness <mm>     material thickness
      --width <mm>         card width
  -o, --out <file>         write the .xcs project (default: test-card.xcs)
      --svg <file>         also write an SVG preview
      --print-config       print the full config (with defaults) and exit
      --list-machines      list built-in machine profiles and exit
  -h, --help               show this help
`;

const { values } = parseArgs({
  options: {
    config: { type: 'string', short: 'c' },
    machine: { type: 'string', short: 'm' },
    laser: { type: 'string', short: 'l' },
    'machine-from': { type: 'string' },
    material: { type: 'string' },
    thickness: { type: 'string' },
    width: { type: 'string' },
    out: { type: 'string', short: 'o' },
    svg: { type: 'string' },
    'print-config': { type: 'boolean' },
    'list-machines': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
});

if (values.help) {
  process.stdout.write(HELP);
  process.exit(0);
}

if (values['list-machines']) {
  for (const m of MACHINES) {
    const lasers = m.lasers.map((l) => `${l.id} (${l.label})`).join(', ');
    console.log(`${m.id.padEnd(15)} ${m.name.padEnd(30)} lasers: ${lasers}${m.verified ? '' : '   [id not verified]'}`);
  }
  process.exit(0);
}

let input: Partial<CardConfig> = values.config
  ? JSON.parse(readFileSync(values.config, 'utf8'))
  : defaultConfig(values.machine, values.laser);

if (values['machine-from']) {
  const custom = machineFromXcs(readFileSync(values['machine-from'], 'utf8'));
  input = { ...input, machine: { id: custom.id, laser: values.laser ?? custom.lasers[0].id, custom: [custom] } };
  if (!values.config) input = { ...defaultConfig(), ...input };
} else if (values.machine || values.laser) {
  input = { ...input, machine: { ...input.machine, id: values.machine ?? input.machine?.id ?? 'F1Ultra', laser: values.laser ?? '' } };
}
if (values.material !== undefined || values.thickness !== undefined) {
  input = {
    ...input,
    material: {
      name: values.material ?? input.material?.name ?? '',
      thickness: values.thickness !== undefined ? Number(values.thickness) : (input.material?.thickness ?? 3),
    },
  };
}
if (values.width) {
  const layout = normalizeConfig(input).layout;
  input = { ...input, layout: { ...layout, width: Number(values.width) } };
}

if (values['print-config']) {
  process.stdout.write(JSON.stringify(normalizeConfig(input), null, 2) + '\n');
  process.exit(0);
}

const result = generate(input);
const out = values.out ?? 'test-card.xcs';
const many = result.pages.length > 1;
/** card.xcs → card-2.xcs for page 2 of a split card. */
const pageName = (file: string, page: number) => (many ? file.replace(/(\.[^./]+)?$/, `-${page}$1`) : file);

for (const { card, xcsText } of result.pages) {
  const file = pageName(out, card.page);
  writeFileSync(file, xcsText);
  if (values.svg) writeFileSync(pageName(values.svg, card.page), cardToSvg(card));
  console.log(`Wrote ${file}: ${card.width.toFixed(0)}×${card.height.toFixed(0)} mm, ${card.elements.length} objects.`);
}
if (many) console.log(`The card was split into ${result.pages.length} parts to fit the work area (layout.maxHeight).`);
for (const w of result.warnings) console.warn(`warning: ${w}`);
