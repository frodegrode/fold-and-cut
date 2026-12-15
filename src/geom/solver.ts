// Strålsökning efter en följd av enkla vikningar som lägger figurens hela rand på en linje.
import { type Line, type Poly, type V2, apply, area, canonLine, clipSegment, cross, dot, flipLine, lineThrough, norm, sameLine, sideOf, sub, add, mul } from './math';
import { type Cut, type Face, type FoldSpec, applyFold, foldedPoly, findCut, cutAll, onPaperEdge } from './fold';
import { lineThroughPoly, lerp, len, pointInPoly } from './math';
import { square } from './fold';

interface State {
  faces: Face[];
  folds: FoldSpec[];
  lines: Line[];
  score: number;
}

const imageLines = (faces: Face[], rings: Poly[]): Line[] => {
  const k = faces[0].hist.length - 1;
  const lines: Line[] = [];
  for (const f of faces)
    for (const r of rings)
      for (let i = 0; i < r.length; i++) {
        if (onPaperEdge(r[i], r[(i + 1) % r.length])) continue;
        const s = clipSegment(r[i], r[(i + 1) % r.length], f.poly);
        if (!s) continue;
        const a = apply(f.hist[k].M, s[0]),
          b = apply(f.hist[k].M, s[1]);
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue;
        const l = canonLine(lineThrough(a, b));
        if (!lines.some((m) => sameLine(m, l))) lines.push(l);
      }
  return lines;
};

/** Hur mycket av linjerna som går genom figurens inre i vikt läge (det som annars blir felsnitt). */
const contamination = (faces: Face[], lines: Line[], rings: Poly[]) => {
  const k = faces[0].hist.length - 1;
  const pcs = cutAll(faces, rings).filter((p) => p.inside);
  let tot = 0;
  for (const p of pcs) {
    const fp = p.poly.map((v) => apply(p.hist[k].M, v));
    for (const l of lines) {
      const s = lineThroughPoly(l, fp);
      if (!s) continue;
      const m = lerp(s[0], s[1], 0.5);
      if (!pointInPoly(m, fp)) continue;
      let onEdge = false;
      for (let i = 0; i < fp.length; i++) {
        const a = fp[i], b = fp[(i + 1) % fp.length];
        if (Math.abs(sideOf(l, a)) < 1e-6 && Math.abs(sideOf(l, b)) < 1e-6) onEdge = true;
      }
      if (!onEdge) tot += len(sub(s[1], s[0]));
    }
  }
  return tot;
};

const bisectors = (a: Line, b: Line): Line[] => {
  const c = cross(a.n, b.n);
  if (Math.abs(c) < 1e-9) {
    // Parallella: mittlinjen
    const s = dot(a.n, b.n) > 0 ? 1 : -1;
    return [{ n: a.n, c: (a.c + s * b.c) / 2 }];
  }
  const out: Line[] = [];
  for (const s of [1, -1]) {
    const n0: V2 = [a.n[0] - s * b.n[0], a.n[1] - s * b.n[1]];
    const l = Math.hypot(n0[0], n0[1]);
    if (l < 1e-9) continue;
    out.push({ n: [n0[0] / l, n0[1] / l], c: (a.c - s * b.c) / l });
  }
  return out;
};

const signature = (lines: Line[], faces: Face[]) =>
  faces.length + ':' + lines.map((l) => `${l.n[0].toFixed(4)},${l.n[1].toFixed(4)},${l.c.toFixed(4)}`).sort().join('|');

export interface SolveOptions {
  prefix?: FoldSpec[];
  maxDepth?: number;
  beam?: number;
  paper?: Poly;
  timeBudgetMs?: number;
  contaminationWeight?: number;
  /** Extra vecklinjer att pröva i varje steg (t.ex. rutnätslinjer för bokstäver). */
  extraLines?: Line[];
}

export interface Solution {
  folds: FoldSpec[];
  cut: Cut;
}

/** Orienterar en vecklinje så att den mindre delen av bunten viks över. */
const orient = (faces: Face[], l: Line): Line | null => {
  const k = faces[0].hist.length - 1;
  let pos = 0,
    neg = 0;
  for (const f of faces) {
    const p = foldedPoly(f, k);
    for (const v of p) {
      const s = sideOf(l, v);
      if (s > 1e-6) pos += 1;
      if (s < -1e-6) neg += 1;
    }
  }
  if (pos === 0 || neg === 0) return null;
  // Vikta areor för att avgöra den mindre sidan
  let ap = 0,
    an = 0;
  for (const f of faces) {
    const p = foldedPoly(f, k);
    const a = Math.abs(area(p));
    const c = p.reduce((s, v) => add(s, v), [0, 0] as V2);
    const side = sideOf(l, mul(c, 1 / p.length));
    if (side > 0) ap += a;
    else an += a;
  }
  return ap <= an ? l : flipLine(l);
};

export const solve = (rings: Poly[], opt: SolveOptions = {}): Solution | null => {
  const paper = opt.paper ?? square();
  const maxDepth = opt.maxDepth ?? 8;
  const beam = opt.beam ?? 60;
  const t0 = Date.now();
  let faces: Face[] = [{ poly: paper, hist: [{ M: [1, 0, 0, 0, 1, 0], layer: 0, level: 0 }] }];
  const prefix = opt.prefix ?? [];
  prefix.forEach((f, k) => (faces = applyFold(faces, f.line, k, [])));
  const lines0 = imageLines(faces, rings);
  let frontier: State[] = [{ faces, folds: [...prefix], lines: lines0, score: lines0.length }];
  const seen = new Set<string>();
  for (let depth = prefix.length; depth <= maxDepth; depth++) {
    for (const s of frontier) {
      if (s.lines.length === 1) {
        const c = findCut(s.faces, s.lines[0], rings);
        if (c) return { folds: s.folds, cut: c };
      }
    }
    if (depth === maxDepth) break;
    const next: State[] = [];
    for (const s of frontier) {
      if (opt.timeBudgetMs && Date.now() - t0 > opt.timeBudgetMs) break;
      const cands: Line[] = [];
      for (let i = 0; i < s.lines.length; i++)
        for (let j = i + 1; j < s.lines.length; j++)
          for (const b of bisectors(s.lines[i], s.lines[j])) if (!cands.some((c) => sameLine(c, b))) cands.push(b);
      for (const b of opt.extraLines ?? []) if (!cands.some((c) => sameLine(c, b))) cands.push(b);
      for (const c of cands) {
        const l = orient(s.faces, c);
        if (!l) continue;
        const k = s.faces[0].hist.length - 1;
        const nf = applyFold(s.faces, l, k, []);
        const lines = imageLines(nf, rings);
        const sig = signature(lines, nf);
        if (seen.has(sig)) continue;
        seen.add(sig);
        next.push({ faces: nf, folds: [...s.folds, { line: l }], lines, score: lines.length * 1000 + contamination(nf, lines, rings) * (opt.contaminationWeight ?? 300) + nf.length });
      }
    }
    next.sort((a, b) => a.score - b.score);
    frontier = next.slice(0, beam);
    if (!frontier.length) break;
  }
  return null;
};

