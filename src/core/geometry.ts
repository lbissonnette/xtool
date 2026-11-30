// Minimal 2D geometry used by the card builder. All units are millimetres,
// origin top-left, y pointing down (the same convention xTool Studio uses).

export interface Pt {
  x: number;
  y: number;
}

/** One polyline. Curves are flattened before they get here. */
export interface Subpath {
  pts: Pt[];
  closed: boolean;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const emptyBBox = (): BBox => ({
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
});

export function bboxOf(subpaths: Subpath[]): BBox {
  const b = emptyBBox();
  for (const s of subpaths) {
    for (const p of s.pts) {
      if (p.x < b.minX) b.minX = p.x;
      if (p.y < b.minY) b.minY = p.y;
      if (p.x > b.maxX) b.maxX = p.x;
      if (p.y > b.maxY) b.maxY = p.y;
    }
  }
  return b;
}

export function unionBBox(a: BBox, b: BBox): BBox {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export function rect(x: number, y: number, w: number, h: number): Subpath {
  return {
    closed: true,
    pts: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
  };
}

/** Rectangle with quarter-circle corners (clockwise, starting top-left). */
export function roundedRect(x: number, y: number, w: number, h: number, r: number, segs = 6): Subpath {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (r === 0) return rect(x, y, w, h);
  const pts: Pt[] = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (i / segs) * (Math.PI / 2);
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  corner(x + w - r, y + h - r, 0);
  corner(x + r, y + h - r, Math.PI / 2);
  corner(x + r, y + r, Math.PI);
  return { closed: true, pts };
}

export function circle(cx: number, cy: number, r: number, segs = 48): Subpath {
  const pts: Pt[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return { closed: true, pts };
}

export function line(x1: number, y1: number, x2: number, y2: number): Subpath {
  return { closed: false, pts: [{ x: x1, y: y1 }, { x: x2, y: y2 }] };
}

export function translate(subpaths: Subpath[], dx: number, dy: number): Subpath[] {
  return subpaths.map((s) => ({ closed: s.closed, pts: s.pts.map((p) => ({ x: p.x + dx, y: p.y + dy })) }));
}

/** Round to 3 decimals (1 µm) and print without trailing zeros. */
export function fmt(v: number): string {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
}

/**
 * SVG path data for the subpaths, shifted by (-ox, -oy). Uses absolute
 * M/L/Z commands only, which every SVG consumer (and Studio) understands.
 */
export function toPathData(subpaths: Subpath[], ox = 0, oy = 0): string {
  const parts: string[] = [];
  for (const s of subpaths) {
    if (s.pts.length === 0) continue;
    s.pts.forEach((p, i) => {
      parts.push(`${i === 0 ? 'M' : 'L'}${fmt(p.x - ox)} ${fmt(p.y - oy)}`);
    });
    if (s.closed) parts.push('Z');
  }
  return parts.join(' ');
}

// ---------------------------------------------------------------------------
// Curve flattening (used for font outlines)

export function flattenQuad(p0: Pt, p1: Pt, p2: Pt, tol: number, out: Pt[]): void {
  const dd = Math.hypot(p0.x - 2 * p1.x + p2.x, p0.y - 2 * p1.y + p2.y);
  const n = Math.max(1, Math.min(32, Math.ceil(Math.sqrt(dd / (4 * tol)))));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const mt = 1 - t;
    out.push({
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
    });
  }
}

export function flattenCubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, tol: number, out: Pt[]): void {
  const d1 = Math.hypot(p0.x - 2 * p1.x + p2.x, p0.y - 2 * p1.y + p2.y);
  const d2 = Math.hypot(p1.x - 2 * p2.x + p3.x, p1.y - 2 * p2.y + p3.y);
  const dd = Math.max(d1, d2);
  const n = Math.max(1, Math.min(48, Math.ceil(Math.sqrt((3 * dd) / (4 * tol)))));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const mt = 1 - t;
    const a = mt * mt * mt;
    const b = 3 * mt * mt * t;
    const c = 3 * mt * t * t;
    const d = t * t * t;
    out.push({
      x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
      y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
    });
  }
}
