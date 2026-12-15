// Simulering av enkla vikningar: hela bunten viks 180° längs en rät linje.
import {
  type Line,
  type Mat,
  type Poly,
  type V2,
  I,
  apply,
  area,
  centroid,
  clipConvex,
  compose,
  det,
  invert,
  lineThroughPoly,
  mapLine,
  pointInPoly,
  reflectMat,
  sideOf,
  splitConvex,
  onBoundary,
  lerp,
  lineThrough,
  clipSegment,
  dot,
  add,
  mul,
  len,
  sub,
  distPointSeg,
} from './math';

export interface StepState {
  /** Avbildning från papperets ursprungliga koordinater till vikt läge. */
  M: Mat;
  /** Lagerordning i bunten (större = högre upp). */
  layer: number;
  /** Höjd i antal papperstjocklekar, räknad från överlapp. */
  level: number;
}

export interface Face {
  /** Konvex polygon i papperets ursprungliga koordinater. */
  poly: Poly;
  /** Tillstånd efter 0, 1, ..., n vikningar. */
  hist: StepState[];
  /** Finns för former med schematisk hopvikning. */
  collapse?: Collapse;
}

export interface FoldSpec {
  /** Vecklinje i vikta koordinater före vikningen; normalen pekar mot sidan som viks över. */
  line: Line;
}

export interface Crease {
  a: V2;
  b: V2;
  step: number;
  /** Dalveck sett från framsidan. */
  valley: boolean;
}

export interface Piece extends Face {
  inside: boolean;
}

/** Schematisk hopvikning: hela ytgruppen flyttas stelt till hist[1]. */
export interface Collapse {
  /** Ytgrupp (en per kant av figuren); styr fördröjningen. */
  group: number;
  groups: number;
  /** Vilket håll ytan vänds åt (+1/-1) och hur högt den lyfts för att gå fri från bordet. */
  sign: number;
  lift: number;
}

export const square = (s = 1): Poly => [
  [-s, -s],
  [s, -s],
  [s, s],
  [-s, s],
];

export interface FoldResult {
  faces: Face[];
  folds: FoldSpec[];
  creases: Crease[];
}

export const foldedPoly = (f: Face, k: number): Poly => f.poly.map((p) => apply(f.hist[k].M, p));

/** Räkna höjdnivåer: en yta ligger en tjocklek ovanför den högsta ytan under den som den överlappar. */
export const computeLevels = (faces: Face[], k: number) => {
  const order = faces.map((_, i) => i).sort((a, b) => faces[a].hist[k].layer - faces[b].hist[k].layer);
  const polys = faces.map((f) => {
    const p = foldedPoly(f, k);
    return area(p) < 0 ? p.slice().reverse() : p;
  });
  const boxes = polys.map((p) => {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const [x, y] of p) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    return [x0, y0, x1, y1];
  });
  const placed: number[] = [];
  for (const i of order) {
    let lvl = 0;
    for (const j of placed) {
      const a = boxes[i],
        b = boxes[j];
      if (a[2] < b[0] + 1e-7 || b[2] < a[0] + 1e-7 || a[3] < b[1] + 1e-7 || b[3] < a[1] + 1e-7) continue;
      if (faces[j].hist[k].level + 1 <= lvl) continue;
      const c = clipConvex(polys[i], polys[j]);
      if (c && Math.abs(area(c)) > 1e-7) lvl = faces[j].hist[k].level + 1;
    }
    faces[i].hist[k].level = lvl;
    placed.push(i);
  }
};

/** Viker alla lager på linjens positiva sida över till den negativa. */
export const applyFold = (faces: Face[], line: Line, k: number, creases: Crease[]): Face[] => {
  const out: Face[] = [];
  const moving: Face[] = [];
  let maxLayer = -Infinity;
  for (const f of faces) maxLayer = Math.max(maxLayer, f.hist[k].layer);

  for (const f of faces) {
    const st = f.hist[k];
    const pre = mapLine(invert(st.M), line);
    const seg = lineThroughPoly(pre, f.poly);
    if (seg) creases.push({ a: seg[0], b: seg[1], step: k, valley: det(st.M) > 0 });
    const [p, q] = splitConvex(f.poly, pre);
    for (const half of [p, q]) {
      if (!half) continue;
      const c = apply(st.M, centroid(half));
      const child: Face = { poly: half, hist: f.hist.map((h) => ({ ...h })) };
      if (sideOf(line, c) > 0) moving.push(child);
      else out.push(child);
    }
  }
  let maxMoving = -Infinity;
  for (const f of moving) maxMoving = Math.max(maxMoving, f.hist[k].layer);
  const R = reflectMat(line);
  for (const f of out) f.hist.push({ M: f.hist[k].M, layer: f.hist[k].layer, level: 0 });
  for (const f of moving) {
    f.hist.push({ M: compose(R, f.hist[k].M), layer: maxLayer + 1 + (maxMoving - f.hist[k].layer), level: 0 });
    out.push(f);
  }
  // Komprimera lagernumren
  const layers = [...new Set(out.map((f) => f.hist[k + 1].layer))].sort((a, b) => a - b);
  const rank = new Map(layers.map((l, i) => [l, i]));
  for (const f of out) f.hist[k + 1].layer = rank.get(f.hist[k + 1].layer)!;
  computeLevels(out, k + 1);
  return out;
};

export const simulate = (folds: FoldSpec[], paper: Poly = square()): FoldResult => {
  let faces: Face[] = [{ poly: paper, hist: [{ M: I, layer: 0, level: 0 }] }];
  const creases: Crease[] = [];
  folds.forEach((f, k) => {
    faces = applyFold(faces, f.line, k, creases);
  });
  return { faces, folds, creases };
};

/** Rör sig ytan i vikning k? */
export const movesAt = (f: Face, k: number) => {
  const a = f.hist[k].M,
    b = f.hist[k + 1].M;
  return a.some((v, i) => Math.abs(v - b[i]) > 1e-9);
};

/** Ligger kanten på arkets kant? Sådana kanter behöver inget klipp (figuren får nå ut till kanten). */
export const onPaperEdge = (a: V2, b: V2, tol = 1e-7) =>
  (Math.abs(a[0] - b[0]) < tol && Math.abs(Math.abs(a[0]) - 1) < tol) || (Math.abs(a[1] - b[1]) < tol && Math.abs(Math.abs(a[1]) - 1) < tol);

/** Jämn–udda-test mot alla ringar (yttre ränder och hål). */
export const insideShape = (p: V2, rings: Poly[]) => {
  let n = 0;
  for (const r of rings) if (pointInPoly(p, r)) n++;
  return n % 2 === 1;
};

export const onShapeBoundary = (p: V2, rings: Poly[], tol = 2e-5) => rings.some((r) => onBoundary(p, r, tol));

/** Ett klipp: ett segment i vikta koordinater (a till b). Saxen går in från a. */
export interface Cut {
  a: V2;
  b: V2;
}

/** Klippets förbild: segment i ursprungliga koordinater. */
export const cutPreimage = (faces: Face[], cut: Cut): [V2, V2][] => {
  const n = faces[0].hist.length - 1;
  const segs: [V2, V2][] = [];
  for (const f of faces) {
    const fp = foldedPoly(f, n);
    const s = clipSegment(cut.a, cut.b, area(fp) < 0 ? fp.slice().reverse() : fp);
    if (!s || len(sub(s[0], s[1])) < 1e-7) continue;
    const inv = invert(f.hist[n].M);
    segs.push([apply(inv, s[0]), apply(inv, s[1])]);
  }
  return segs;
};

/** Dela ytorna i bitar som ligger helt i eller helt utanför figuren. */
export const cutAll = (faces: Face[], rings: Poly[]): Piece[] => {
  const pieces: Piece[] = [];
  for (const f of faces) {
    let parts: Poly[] = [f.poly];
    for (const r of rings)
      for (let i = 0; i < r.length; i++) {
        const a = r[i],
          b = r[(i + 1) % r.length];
        if (!clipSegment(a, b, f.poly)) continue;
        const l = lineThrough(a, b);
        parts = parts.flatMap((p) => splitConvex(p, l).filter((x): x is Poly => !!x));
      }
    for (const p of parts) pieces.push({ poly: p, hist: f.hist, inside: insideShape(centroid(p), rings) });
  }
  return pieces;
};

export interface Verdict {
  ok: boolean;
  interiorCuts: number;
  uncovered: number;
}

/** Kontrollera att klippet ger exakt figuren: inga snitt inne i figuren och hela randen täckt. */
export const verifyCut = (faces: Face[], cut: Cut, rings: Poly[]): Verdict => {
  const segs = cutPreimage(faces, cut);
  let interiorCuts = 0;
  for (const [a, b] of segs) {
    for (let i = 0; i <= 8; i++) {
      const p = lerp(a, b, i / 8);
      if (onShapeBoundary(p, rings)) continue;
      if (insideShape(p, rings)) {
        interiorCuts++;
        break;
      }
    }
  }
  let uncovered = 0;
  for (const r of rings)
    for (let i = 0; i < r.length; i++) {
      const a = r[i],
        b = r[(i + 1) % r.length];
      if (onPaperEdge(a, b)) continue;
      const m = Math.max(4, Math.ceil(len(sub(b, a)) * 40));
      for (let j = 0; j <= m; j++) {
        const p = lerp(a, b, j / m);
        if (!segs.some(([s, t]) => distPointSeg(p, s, t) < 2e-5)) {
          uncovered++;
          break;
        }
      }
    }
  return { ok: interiorCuts === 0 && uncovered === 0, interiorCuts, uncovered };
};

/** Bildsegmenten av figurens rand i slutläget. */
export const boundaryImages = (faces: Face[], rings: Poly[]): [V2, V2][] => {
  const k = faces[0].hist.length - 1;
  const out: [V2, V2][] = [];
  for (const f of faces)
    for (const r of rings)
      for (let i = 0; i < r.length; i++) {
        if (onPaperEdge(r[i], r[(i + 1) % r.length])) continue;
        const s = clipSegment(r[i], r[(i + 1) % r.length], f.poly);
        if (!s) continue;
        const a = apply(f.hist[k].M, s[0]),
          b = apply(f.hist[k].M, s[1]);
        if (len(sub(a, b)) > 1e-6) out.push([a, b]);
      }
  return out;
};

/**
 * Givet en linje där hela randen ligger, hitta ett klipp som fungerar:
 * helst rakt genom hela bunten, annars in från ena sidan och stopp vid sista randbiten.
 */
export const findCut = (faces: Face[], line: Line, rings: Poly[]): Cut | null => {
  const k = faces[0].hist.length - 1;
  const d: V2 = [-line.n[1], line.n[0]];
  const base = mul(line.n, line.c);
  let s0 = Infinity,
    s1 = -Infinity,
    t0 = Infinity,
    t1 = -Infinity;
  for (const f of faces) {
    const fp = foldedPoly(f, k);
    const seg = lineThroughPoly(line, fp);
    if (!seg) continue;
    for (const p of seg) {
      const t = dot(sub(p, base), d);
      s0 = Math.min(s0, t);
      s1 = Math.max(s1, t);
    }
  }
  for (const [a, b] of boundaryImages(faces, rings))
    for (const p of [a, b]) {
      const t = dot(sub(p, base), d);
      t0 = Math.min(t0, t);
      t1 = Math.max(t1, t);
    }
  if (!isFinite(s0) || !isFinite(t0)) return null;
  const P = (t: number) => add(base, mul(d, t));
  const m = 0.05;
  const options: Cut[] = [
    { a: P(s0 - m), b: P(s1 + m) },
    { a: P(s0 - m), b: P(t1) },
    { a: P(s1 + m), b: P(t0) },
  ];
  for (const c of options) if (verifyCut(faces, c, rings).ok) return c;
  return null;
};
