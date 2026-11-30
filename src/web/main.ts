import {
  cardToSvg,
  defaultConfig,
  findLaser,
  findMachine,
  formatNumberList,
  generate,
  machineFromXcs,
  MACHINES,
  normalizeConfig,
  PANEL_INFO,
  parseNumberList,
  type CardConfig,
  type MachineProfile,
  type PanelConfig,
  type Process,
} from '../core/index.ts';
import { PANEL_FIELDS, type Field } from './fields.ts';
import './style.css';

const STORAGE_KEY = 'xtool-test-card:config:v1';

// ---------------------------------------------------------------------------
// state

function loadConfig(): CardConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeConfig(JSON.parse(raw));
  } catch {
    /* ignore — fall back to defaults */
  }
  return defaultConfig();
}

let config = loadConfig();
const openPanels = new Set<string>();

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    /* storage may be unavailable */
  }
}

const allMachines = (): MachineProfile[] => [...(config.machine.custom ?? []), ...MACHINES];
const currentMachine = () => findMachine(config.machine.id, config.machine.custom) ?? MACHINES[0];

// ---------------------------------------------------------------------------
// tiny DOM helper

type Attrs = Record<string, string | number | boolean | EventListener | undefined>;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null)[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids) if (kid !== null) el.append(kid);
  return el;
}

function field(labelText: string, input: HTMLElement, hint?: string) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, labelText), input, hint ? h('small', {}, hint) : null);
}

function numberInput(value: number | undefined, onChange: (v: number) => void, step: number | string = 'any') {
  return h('input', {
    type: 'number',
    step,
    value: value ?? '',
    onchange: (e: Event) => {
      const v = Number((e.target as HTMLInputElement).value);
      if (Number.isFinite(v)) onChange(v);
    },
  });
}

function textInput(value: string, onChange: (v: string) => void, placeholder = '') {
  return h('input', {
    type: 'text',
    value,
    placeholder,
    onchange: (e: Event) => onChange((e.target as HTMLInputElement).value),
  });
}

function checkbox(checked: boolean, onChange: (v: boolean) => void, text: string) {
  return h(
    'label',
    { class: 'check' },
    h('input', { type: 'checkbox', checked, onchange: (e: Event) => onChange((e.target as HTMLInputElement).checked) }),
    text,
  );
}

function listInput(values: number[], onChange: (v: number[]) => void, hint?: string) {
  const input = h('input', { type: 'text', value: formatNumberList(values), spellcheck: false }) as HTMLInputElement;
  input.addEventListener('change', () => {
    try {
      const parsed = parseNumberList(input.value);
      if (!parsed.length) throw new Error('empty list');
      input.classList.remove('invalid');
      input.value = formatNumberList(parsed);
      onChange(parsed);
    } catch {
      input.classList.add('invalid');
    }
  });
  return { input, hint };
}

/** Power / speed / passes (/ density / air) editor for a Process. */
function processFields(p: Process, onChange: () => void, opts: { density?: boolean; passes?: boolean; air?: boolean } = {}) {
  const row = h('div', { class: 'grid3' });
  row.append(
    field('Power %', numberInput(p.power, (v) => ((p.power = v), onChange()))),
    field('Speed mm/s', numberInput(p.speed, (v) => ((p.speed = v), onChange()))),
  );
  if (opts.passes !== false) row.append(field('Passes', numberInput(p.passes, (v) => ((p.passes = Math.max(1, Math.round(v))), onChange()), 1)));
  if (opts.density) row.append(field('Lines/cm', numberInput(p.density, (v) => ((p.density = v), onChange()), 10)));
  if (opts.air) row.append(field('Air %', numberInput(p.airPump, (v) => ((p.airPump = v), onChange()), 5)));
  return row;
}

// ---------------------------------------------------------------------------
// sidebar

const sidebar = document.getElementById('sidebar')!;
const preview = document.getElementById('preview')!;
const status = document.getElementById('status')!;
const warningsBox = document.getElementById('warnings')!;

function section(title: string, ...kids: (Node | null)[]) {
  return h('section', { class: 'card-section' }, h('h2', {}, title), ...kids);
}

function changed(rebuildForm = false) {
  save();
  if (rebuildForm) renderForm();
  renderPreview();
}

function switchMachine(id: string, laserId?: string) {
  const keep = config;
  const fresh = defaultConfig(id, laserId, keep.machine.custom);
  const machine = findMachine(id, keep.machine.custom) ?? MACHINES[0];
  const laser = findLaser(machine, laserId);
  config = normalizeConfig({
    ...fresh,
    title: keep.title,
    material: keep.material,
    machine: { id: machine.id, laser: laser.id, custom: keep.machine.custom },
    layout: { ...fresh.layout, showMmPerMin: keep.layout.showMmPerMin },
    text: { ...fresh.text, size: keep.text.size },
  });
  changed(true);
}

function renderForm() {
  sidebar.replaceChildren();
  const machine = currentMachine();
  const laser = findLaser(machine, config.machine.laser);

  // Machine
  const machineSelect = h(
    'select',
    { onchange: (e: Event) => switchMachine((e.target as HTMLSelectElement).value) },
    ...allMachines().map((m) => h('option', { value: m.id, selected: m.id === machine.id }, m.name + (m.verified ? '' : ' *'))),
  );
  const laserSelect = h(
    'select',
    { onchange: (e: Event) => switchMachine(machine.id, (e.target as HTMLSelectElement).value) },
    ...machine.lasers.map((l) => h('option', { value: l.id, selected: l.id === laser.id }, l.label)),
  );
  const importInput = h('input', { type: 'file', accept: '.xcs,application/json', hidden: true }) as HTMLInputElement;
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const m = machineFromXcs(await file.text(), file.name.replace(/\.xcs$/i, ''));
      config.machine.custom = [m, ...(config.machine.custom ?? []).filter((c) => c.id !== m.id)];
      switchMachine(m.id);
    } catch (err) {
      alert(`Could not read that project: ${(err as Error).message}`);
    }
  });
  sidebar.append(
    section(
      'Machine',
      field('Machine', machineSelect),
      field('Laser module', laserSelect),
      h(
        'p',
        { class: 'muted' },
        machine.verified ? '' : '* Model id not yet confirmed from a Studio file. ',
        'Not listed? Save an empty project in xTool Studio and ',
        h('button', { class: 'link', type: 'button', onclick: () => importInput.click() }, 'import it'),
        '.',
      ),
      importInput,
      h('p', { class: 'muted' }, 'Changing machine or laser resets the test ranges to suit that laser.'),
    ),
  );

  // Material & card
  sidebar.append(
    section(
      'Material & card',
      h(
        'div',
        { class: 'grid2' },
        field('Material', textInput(config.material.name, (v) => ((config.material.name = v), changed()), 'e.g. 3mm basswood ply')),
        field('Thickness mm', numberInput(config.material.thickness, (v) => ((config.material.thickness = v), changed()))),
      ),
      field('Card title', textInput(config.title, (v) => ((config.title = v), changed()))),
      h(
        'div',
        { class: 'grid3' },
        field('Width mm', numberInput(config.layout.width, (v) => ((config.layout.width = v), changed()), 5)),
        field('Label size mm', numberInput(config.text.size, (v) => ((config.text.size = v), changed()), 0.1), 'cap height'),
        field('Gap mm', numberInput(config.layout.gap, (v) => ((config.layout.gap = v), changed()), 0.5)),
      ),
      h(
        'div',
        { class: 'grid2' },
        field('Canvas X mm', numberInput(config.layout.originX, (v) => ((config.layout.originX = v), changed()))),
        field('Canvas Y mm', numberInput(config.layout.originY, (v) => ((config.layout.originY = v), changed()))),
      ),
      field(
        'Max card height mm',
        numberInput(config.layout.maxHeight, (v) => ((config.layout.maxHeight = Math.max(0, v)), changed()), 5),
        'Taller cards are split into several projects. 0 = never split.',
      ),
      h(
        'div',
        { class: 'checks' },
        checkbox(config.layout.showMmPerMin, (v) => ((config.layout.showMmPerMin = v), changed()), 'Show mm/min'),
        checkbox(config.ruler.enabled, (v) => ((config.ruler.enabled = v), changed()), 'Ruler'),
        checkbox(config.frames.enabled, (v) => ((config.frames.enabled = v), changed()), 'Panel frames'),
      ),
    ),
  );

  // Shared settings
  sidebar.append(
    section(
      'Shared settings',
      h('h3', {}, 'Labels (fill engrave)'),
      processFields(config.text.process, () => changed(), { density: true, passes: false }),
      h('h3', {}, 'Frames, ruler & lines (line engrave)'),
      processFields(config.frames.process, () => changed(), { passes: false }),
      h('h3', {}, 'Base cut (kerf, flex, air, passes)'),
      processFields(config.cut, () => changed(), { air: !!machine.airPump }),
      h('h3', {}, 'Card outline'),
      h(
        'div',
        { class: 'checks' },
        checkbox(config.outline.enabled, (v) => ((config.outline.enabled = v), changed()), 'Include'),
        checkbox(config.outline.output, (v) => ((config.outline.output = v), changed()), 'Output on'),
        checkbox(config.outline.hole, (v) => ((config.outline.hole = v), changed()), 'Hanging hole'),
      ),
      processFields(config.outline.process, () => changed()),
    ),
  );

  // Panels
  const list = h('div', { class: 'panels' });
  config.panels.forEach((p, i) => list.append(panelEditor(p, i)));
  sidebar.append(section('Tests', h('p', { class: 'muted' }, 'Tick to include. Arrows change the order on the card.'), list));
}

function panelEditor(p: PanelConfig, index: number) {
  const info = PANEL_INFO[p.type];
  const isOpen = openPanels.has(p.type);
  const move = (dir: number) => {
    const j = index + dir;
    if (j < 0 || j >= config.panels.length) return;
    const arr = config.panels;
    [arr[index], arr[j]] = [arr[j], arr[index]];
    changed(true);
  };
  const body = h('div', { class: 'panel-body' }, h('p', { class: 'muted' }, info.description));
  const rec = p as unknown as Record<string, unknown>;
  const grid = h('div', { class: 'grid2' });
  for (const f of PANEL_FIELDS[p.type]) grid.append(panelField(rec, f));
  body.append(grid);
  const details = h(
    'details',
    { class: `panel ${p.enabled ? '' : 'off'}`, open: isOpen },
    h(
      'summary',
      {},
      h('input', {
        type: 'checkbox',
        checked: p.enabled,
        title: 'Include on the card',
        onclick: (e: Event) => e.stopPropagation(),
        onchange: (e: Event) => {
          p.enabled = (e.target as HTMLInputElement).checked;
          changed(true);
        },
      }),
      h('span', { class: 'panel-title' }, info.title),
      h(
        'span',
        { class: 'order' },
        h('button', { type: 'button', title: 'Move up', onclick: (e: Event) => (e.preventDefault(), move(-1)) }, '↑'),
        h('button', { type: 'button', title: 'Move down', onclick: (e: Event) => (e.preventDefault(), move(1)) }, '↓'),
      ),
    ),
    body,
  ) as HTMLDetailsElement;
  details.addEventListener('toggle', () => (details.open ? openPanels.add(p.type) : openPanels.delete(p.type)));
  return details;
}

function panelField(rec: Record<string, unknown>, f: Field) {
  const set = (v: unknown) => {
    rec[f.key] = v;
    changed();
  };
  switch (f.kind) {
    case 'list': {
      const { input } = listInput(rec[f.key] as number[], set);
      return field(f.label, input, f.hint);
    }
    case 'number':
      return field(f.label, numberInput(rec[f.key] as number, set, f.step ?? 'any'), f.hint);
    case 'text':
      return field(f.label, textInput(String(rec[f.key] ?? ''), set), f.hint);
    case 'select':
      return field(
        f.label,
        h(
          'select',
          { onchange: (e: Event) => set((e.target as HTMLSelectElement).value) },
          ...(f.options ?? []).map((o) => h('option', { value: o, selected: rec[f.key] === o }, o)),
        ),
      );
  }
}

// ---------------------------------------------------------------------------
// preview & downloads

let last: ReturnType<typeof generate> | null = null;
let pageIndex = 0;
const pageTabs = document.getElementById('pages')!;

const fmtSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);

function renderPreview() {
  try {
    last = generate(config);
  } catch (err) {
    status.textContent = `Error: ${(err as Error).message}`;
    return;
  }
  const pages = last.pages;
  pageIndex = Math.min(pageIndex, pages.length - 1);
  const { card, xcsText } = pages[pageIndex];
  preview.innerHTML = cardToSvg(card);
  const svg = preview.querySelector('svg');
  svg?.removeAttribute('width');
  svg?.removeAttribute('height');
  const machine = currentMachine();
  status.textContent = `${card.width.toFixed(0)} × ${card.height.toFixed(0)} mm · ${card.elements.length} objects · ${fmtSize(new Blob([xcsText]).size)} · ${machine.name}`;
  pageTabs.replaceChildren(
    ...(pages.length > 1
      ? [
          h('span', { class: 'muted' }, `Split into ${pages.length} cards to fit the work area:`),
          ...pages.map((_, i) =>
            h('button', { type: 'button', class: i === pageIndex ? 'tab active' : 'tab', onclick: () => ((pageIndex = i), renderPreview()) }, `Card ${i + 1}`),
          ),
        ]
      : []),
  );
  warningsBox.replaceChildren(...last.warnings.map((w: string) => h('li', {}, w)));
  warningsBox.hidden = last.warnings.length === 0;
}

function slug(page?: number): string {
  const parts = [config.material.name || 'test-card', currentMachine().extName].join('-');
  const base = parts.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'test-card';
  return last && last.pages.length > 1 && page ? `${base}-${page}of${last.pages.length}` : base;
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.getElementById('dl-xcs')!.addEventListener('click', () => {
  if (!last) return;
  // Every card of a split set, one file each.
  last.pages.forEach((pg, i) => setTimeout(() => download(`${slug(pg.card.page)}.xcs`, pg.xcsText, 'application/json'), i * 250));
});
document.getElementById('dl-svg')!.addEventListener('click', () => {
  if (!last) return;
  const pg = last.pages[pageIndex];
  download(`${slug(pg.card.page)}.svg`, cardToSvg(pg.card, { style: 'layers' }), 'image/svg+xml');
});
document.getElementById('dl-config')!.addEventListener('click', () => {
  download(`${slug()}.card.json`, JSON.stringify(config, null, 2), 'application/json');
});
const loadInput = document.getElementById('load-config') as HTMLInputElement;
document.getElementById('open-config')!.addEventListener('click', () => loadInput.click());
loadInput.addEventListener('change', async () => {
  const file = loadInput.files?.[0];
  if (!file) return;
  try {
    config = normalizeConfig(JSON.parse(await file.text()));
    changed(true);
  } catch (err) {
    alert(`Could not read that config: ${(err as Error).message}`);
  }
  loadInput.value = '';
});
document.getElementById('reset')!.addEventListener('click', () => {
  if (!confirm('Reset every setting to the defaults for this machine?')) return;
  switchMachine(config.machine.id, config.machine.laser);
});

renderForm();
renderPreview();
