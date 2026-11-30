// Helpers for parameter ranges: building them and parsing the short list
// syntax used in the UI and CLI.
//
//   "10, 20, 30"        explicit values
//   "10..100/10"        start..end in steps of 10
//   "2..30 x8"          8 values from 2 to 30, evenly spaced
//   "2..30 x8 geo"      8 values from 2 to 30, geometric (each step × same factor)

export function niceRound(v: number): number {
  if (v === 0) return 0;
  const a = Math.abs(v);
  // Keep ~2–3 significant figures, which is what people type into Studio.
  const digits = a >= 100 ? 0 : a >= 10 ? 0 : a >= 1 ? 1 : 2;
  const f = 10 ** digits;
  let r = Math.round(v * f) / f;
  if (a >= 100) r = Math.round(v / 5) * 5;
  return r;
}

export function linearRange(min: number, max: number, count: number, round = true): number[] {
  if (count <= 1) return [min];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = min + ((max - min) * i) / (count - 1);
    out.push(round ? niceRound(v) : v);
  }
  return out;
}

export function geometricRange(min: number, max: number, count: number, round = true): number[] {
  if (count <= 1) return [min];
  if (min <= 0) return linearRange(min, max, count, round);
  const k = Math.pow(max / min, 1 / (count - 1));
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = min * Math.pow(k, i);
    out.push(round ? niceRound(v) : v);
  }
  return dedupe(out);
}

export function stepRange(start: number, end: number, step: number): number[] {
  if (step <= 0) throw new Error('step must be positive');
  const out: number[] = [];
  const dir = end >= start ? 1 : -1;
  const n = Math.floor(Math.abs(end - start) / step + 1e-9);
  for (let i = 0; i <= n && i < 1000; i++) out.push(Math.round((start + dir * i * step) * 1e6) / 1e6);
  return out;
}

function dedupe(values: number[]): number[] {
  return values.filter((v, i) => i === 0 || v !== values[i - 1]);
}

/** Parse the list syntax described at the top of this file. */
export function parseNumberList(text: string): number[] {
  const t = text.trim();
  if (!t) return [];
  const m = t.match(/^(-?[\d.]+)\s*\.\.\s*(-?[\d.]+)\s*(?:\/\s*([\d.]+)|x\s*(\d+)\s*(geo|log|lin)?)?$/i);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (m[3]) return stepRange(a, b, Number(m[3]));
    const n = m[4] ? Number(m[4]) : 10;
    return m[5] && m[5].toLowerCase() !== 'lin' ? geometricRange(a, b, n) : linearRange(a, b, n);
  }
  const values = t.split(/[\s,;]+/).filter(Boolean).map(Number);
  const bad = values.findIndex((v) => !Number.isFinite(v));
  if (bad >= 0) throw new Error(`"${t}" is not a list of numbers`);
  return values;
}

export const formatNumberList = (values: number[]): string => values.join(', ');
