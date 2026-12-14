// Ren 2D-geometri för vik-och-klipp. Inga beroenden till 3D.

export type V2 = [number, number];
export type Poly = V2[]; // konvex eller enkel polygon, moturs

export const EPS = 1e-9;
export const TOL = 1e-6;

export const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
export const add = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
export const mul = (a: V2, s: number): V2 => [a[0] * s, a[1] * s];
export const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: V2, b: V2) => a[0] * b[1] - a[1] * b[0];
export const len = (a: V2) => Math.hypot(a[0], a[1]);
export const norm = (a: V2): V2 => {
  const l = len(a);
  return [a[0] / l, a[1] / l];
};
export const lerp = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Linje: alla punkter x med dot(n, x) = c. n är enhetsvektor. */
export interface Line {
  n: V2;
  c: number;
}

export const lineThrough = (a: V2, b: V2): Line => {
  const d = norm(sub(b, a));
  const n: V2 = [-d[1], d[0]];
  return { n, c: dot(n, a) };
};

export const sideOf = (l: Line, p: V2) => dot(l.n, p) - l.c;

export const flipLine = (l: Line): Line => ({ n: [-l.n[0], -l.n[1]], c: -l.c });

/** Kanonisk form så att samma linje alltid får samma representation. */
export const canonLine = (l: Line): Line => {
  const [x, y] = l.n;
  if (x < -EPS || (Math.abs(x) <= EPS && y < 0)) return flipLine(l);
  return l;
};

export const sameLine = (a: Line, b: Line, tol = 1e-5) => {
  const A = canonLine(a);
  const B = canonLine(b);
  return Math.abs(A.n[0] - B.n[0]) < tol && Math.abs(A.n[1] - B.n[1]) < tol && Math.abs(A.c - B.c) < tol * 10;
};

/** Spegling i linje. */
export const reflectPoint = (l: Line, p: V2): V2 => {
  const s = sideOf(l, p);
  return [p[0] - 2 * s * l.n[0], p[1] - 2 * s * l.n[1]];
};

/** Affin avbildning [a b tx; c d ty]. */
export type Mat = [number, number, number, number, number, number];
export const I: Mat = [1, 0, 0, 0, 1, 0];

export const apply = (m: Mat, p: V2): V2 => [m[0] * p[0] + m[1] * p[1] + m[2], m[3] * p[0] + m[4] * p[1] + m[5]];

export const compose = (a: Mat, b: Mat): Mat => [
  // a ∘ b
  a[0] * b[0] + a[1] * b[3],
  a[0] * b[1] + a[1] * b[4],
  a[0] * b[2] + a[1] * b[5] + a[2],
  a[3] * b[0] + a[4] * b[3],
  a[3] * b[1] + a[4] * b[4],
  a[3] * b[2] + a[4] * b[5] + a[5],
];

export const invert = (m: Mat): Mat => {
  const det = m[0] * m[4] - m[1] * m[3];
  const a = m[4] / det,
    b = -m[1] / det,
    c = -m[3] / det,
    d = m[0] / det;
  return [a, b, -(a * m[2] + b * m[5]), c, d, -(c * m[2] + d * m[5])];
};

export const det = (m: Mat) => m[0] * m[4] - m[1] * m[3];

export const reflectMat = (l: Line): Mat => {
  const [nx, ny] = l.n;
  return [1 - 2 * nx * nx, -2 * nx * ny, 2 * l.c * nx, -2 * nx * ny, 1 - 2 * ny * ny, 2 * l.c * ny];
};

/** Bild av en linje under en affin isometri. */
export const mapLine = (m: Mat, l: Line): Line => {
  const p = apply(m, mul(l.n, l.c));
  const n0: V2 = [m[0] * l.n[0] + m[1] * l.n[1], m[3] * l.n[0] + m[4] * l.n[1]];
  const n = norm(n0);
  return { n, c: dot(n, p) };
};

export const area = (p: Poly) => {
  let s = 0;
  for (let i = 0; i < p.length; i++) s += cross(p[i], p[(i + 1) % p.length]);
  return s / 2;
};

export const centroid = (p: Poly): V2 => {
  let cx = 0,
    cy = 0,
    a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[i],
      r = p[(i + 1) % p.length];
    const k = cross(q, r);
    cx += (q[0] + r[0]) * k;
    cy += (q[1] + r[1]) * k;
    a += k;
  }
  if (Math.abs(a) < 1e-14) {
    const s = p.reduce((acc, v) => add(acc, v), [0, 0] as V2);
    return mul(s, 1 / p.length);
  }
  return [cx / (3 * a), cy / (3 * a)];
};

/** Delar en konvex polygon med en linje. Returnerar [positiv sida, negativ sida]. */
export const splitConvex = (p: Poly, l: Line): [Poly | null, Poly | null] => {
  const pos: Poly = [];
  const neg: Poly = [];
  const s = p.map((v) => sideOf(l, v));
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    const sa = s[i],
      sb = s[(i + 1) % p.length];
    if (sa >= -TOL) pos.push(a);
    if (sa <= TOL) neg.push(a);
    if ((sa > TOL && sb < -TOL) || (sa < -TOL && sb > TOL)) {
      const t = sa / (sa - sb);
      const q = lerp(a, b, t);
      pos.push(q);
      neg.push(q);
    }
  }
  const clean = (q: Poly) => {
    const out: Poly = [];
    for (const v of q) {
      const last = out[out.length - 1];
      if (!last || len(sub(v, last)) > 1e-9) out.push(v);
    }
    while (out.length > 1 && len(sub(out[0], out[out.length - 1])) <= 1e-9) out.pop();
    return out.length >= 3 && Math.abs(area(out)) > 1e-10 ? out : null;
  };
  return [clean(pos), clean(neg)];
};

/** Skärning mellan två konvexa polygoner (Sutherland–Hodgman). */
export const clipConvex = (subject: Poly, clip: Poly): Poly | null => {
  let out: Poly | null = subject;
  const ccw = area(clip) > 0;
  for (let i = 0; i < clip.length && out; i++) {
    const a = clip[i],
      b = clip[(i + 1) % clip.length];
    let l = lineThrough(a, b);
    if (!ccw) l = flipLine(l);
    out = splitConvex(out, l)[0];
  }
  return out;
};

/** Klipp ett segment mot en konvex polygon. */
export const clipSegment = (a: V2, b: V2, poly: Poly): [V2, V2] | null => {
  let t0 = 0,
    t1 = 1;
  const ccw = area(poly) > 0;
  const d = sub(b, a);
  for (let i = 0; i < poly.length; i++) {
    let l = lineThrough(poly[i], poly[(i + 1) % poly.length]);
    if (!ccw) l = flipLine(l);
    const fa = sideOf(l, a);
    const fd = dot(l.n, d);
    if (Math.abs(fd) < EPS) {
      if (fa < -TOL) return null;
      continue;
    }
    const t = -fa / fd;
    if (fd > 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1 - 1e-9) return null;
  }
  return [lerp(a, b, t0), lerp(a, b, t1)];
};

/** Skärning mellan en oändlig linje och en konvex polygon. */
export const lineThroughPoly = (l: Line, poly: Poly): [V2, V2] | null => {
  const pts: V2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const sa = sideOf(l, a),
      sb = sideOf(l, b);
    if (Math.abs(sa) <= TOL) pts.push(a);
    if ((sa > TOL && sb < -TOL) || (sa < -TOL && sb > TOL)) pts.push(lerp(a, b, sa / (sa - sb)));
  }
  if (pts.length < 2) return null;
  const d: V2 = [-l.n[1], l.n[0]];
  pts.sort((p, q) => dot(p, d) - dot(q, d));
  const a = pts[0],
    b = pts[pts.length - 1];
  if (len(sub(a, b)) < 1e-7) return null;
  return [a, b];
};

export const pointInPoly = (p: V2, poly: Poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};

export const distPointSeg = (p: V2, a: V2, b: V2) => {
  const d = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d)));
  return len(sub(p, lerp(a, b, t)));
};

export const onBoundary = (p: V2, poly: Poly, tol = 1e-5) => {
  for (let i = 0; i < poly.length; i++) if (distPointSeg(p, poly[i], poly[(i + 1) % poly.length]) < tol) return true;
  return false;
};

export const polar = (r: number, deg: number): V2 => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];

export const lineAtAngle = (deg: number, through: V2 = [0, 0]): Line => {
  const a = (deg * Math.PI) / 180;
  return lineThrough(through, [through[0] + Math.cos(a), through[1] + Math.sin(a)]);
};

/** Spegelaxeln för en spegling med glidning: punkter med n·x = c ligger på axeln, u är axelns riktning. */
export const glideAxis = (M: Mat) => {
  const a = Math.atan2(M[3], M[0]) / 2;
  const u: V2 = [Math.cos(a), Math.sin(a)];
  const n: V2 = [-u[1], u[0]];
  const tPar = u[0] * M[2] + u[1] * M[5];
  const c = (n[0] * M[2] + n[1] * M[5]) / 2;
  return { u, n, c, tPar };
};
