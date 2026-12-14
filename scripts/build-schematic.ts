// Bygger src/shapes/schematic.json: allmänt veckmönster (straight skeleton) för de komplexa formerna.
// Hopvikningen visas schematiskt: varje skelettyta flyttas stelt så att sin kant hamnar på klipplinjen.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ShapeUtils, Vector2 } from 'three';
import { type Mat, type Poly, type V2, area, centroid, clipConvex, clipSegment, pointInPoly, distPointSeg } from '../src/geom/math';
import { square } from '../src/geom/fold';
import { COMPLEX, ccw, cw } from './complex-shapes';

type Sk = { vertices: [number, number, number][]; polygons: number[][] } | null;
const PAPER = square(1);
const BIG = 4;

// Skelettet räknas på en lätt vriden kopia: exakt symmetriska former får CGAL att krascha.
const ROT = 0.0137;
const rot = (p: V2, a: number): V2 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
const close = (r: Poly) => [...r, r[0]].map((p) => rot(p, ROT));
const r5 = (x: number) => Math.round(x * 1e5) / 1e5;
const rp = (p: V2): V2 => [r5(p[0]), r5(p[1])];

interface Job { shape: number; inside: boolean; rings: Poly[] }
const jobs: Job[] = [];
COMPLEX.forEach((c, si) => {
  for (const o of c.outer) jobs.push({ shape: si, inside: true, rings: [o, ...c.holes.filter((h) => pointInPoly(h[0], o))] });
  jobs.push({ shape: si, inside: false, rings: [ccw(square(BIG)), ...c.outer.map(cw)] });
  for (const h of c.holes) jobs.push({ shape: si, inside: false, rings: [ccw(h)] });
});
const dir = mkdtempSync(join(tmpdir(), 'sk-'));
writeFileSync(join(dir, 'in.json'), JSON.stringify(jobs.map((j) => j.rings.map(close))));
execFileSync('node', ['scripts/skeleton-browser.mjs', join(dir, 'in.json'), join(dir, 'out.json')], { stdio: 'inherit' });
const sks = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')) as Sk[];

/** Ta bort dubbletter, raka mellanpunkter och nålar (nästan symmetriska händelser ger sådana i skelettet). */
const clean = (P: Poly): Poly => {
  let Q = P.slice();
  for (let changed = true; changed && Q.length > 3; ) {
    changed = false;
    for (let i = 0; i < Q.length && Q.length > 3; i++) {
      const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length];
      const ab: V2 = [b[0] - a[0], b[1] - a[1]], bc: V2 = [c[0] - b[0], c[1] - b[1]];
      const la = Math.hypot(...ab), lb = Math.hypot(...bc);
      if (la < 1e-7 || lb < 1e-7 || Math.abs(ab[0] * bc[1] - ab[1] * bc[0]) < 1e-6 * la * lb) {
        Q.splice(i, 1);
        changed = true;
        i--;
      }
    }
  }
  return Q;
};

const out: unknown[] = [];
COMPLEX.forEach((c, si) => {
  // Figurens kanter, orienterade med figuren till vänster
  const edges: [V2, V2][] = [];
  for (const r of [...c.outer, ...c.holes]) r.forEach((a, i) => edges.push([a, r[(i + 1) % r.length]]));
  const inputPts = edges.map((e) => e[0]);
  const snap = (p: V2): V2 => {
    for (const q of inputPts) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2e-4) return q;
    for (const q of ccw(square(BIG))) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2e-4) return q;
    return p;
  };
  const edgeOf = (a: V2, b: V2) => {
    for (let i = 0; i < edges.length; i++) {
      const [p, q] = edges[i];
      const m = (u: V2, v: V2) => Math.hypot(u[0] - v[0], u[1] - v[1]) < 1e-9;
      if ((m(a, p) && m(b, q)) || (m(a, q) && m(b, p))) return i;
    }
    return -1;
  };
  const pieces: { poly: Poly; e: number; inside: boolean }[] = [];
  const creases = new Map<string, { a: V2; b: V2; valley: boolean }>();
  const addCrease = (a: V2, b: V2, valley: boolean) => {
    const s = clipSegment(a, b, PAPER);
    if (!s || Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) < 1e-4) return;
    const [p, q] = [rp(s[0]), rp(s[1])].sort((u, v) => u[0] - v[0] || u[1] - v[1]);
    creases.set(`${p}|${q}`, { a: p, b: q, valley });
  };
  let lost = 0;
  jobs.forEach((j, ji) => {
    if (j.shape !== si) return;
    const sk = sks[ji];
    if (!sk) throw new Error(`${c.id}: inget skelett`);
    const V = sk.vertices.map((v) => snap(rot([v[0], v[1]], -ROT)));
    for (const poly of sk.polygons) {
      const P0 = poly.map((i) => V[i]);
      const e = edgeOf(P0[P0.length - 1], P0[0]);
      const P = clean(P0);
      if (e < 0) {
        // Ytor från den stora yttre kvadraten ska ligga utanför arket
        const inPaper = ShapeUtils.triangulateShape(P.map((p) => new Vector2(p[0], p[1])), []).some((t) => clipConvex(ccw(t.map((i) => P[i])), PAPER));
        if (inPaper) lost++;
        continue;
      }
      const [ea, eb] = edges[e];
      { const tris = ShapeUtils.triangulateShape(P.map((p) => new Vector2(p[0], p[1])), []); const ta = tris.reduce((s, t) => s + Math.abs(area(t.map((i) => P[i]))), 0); if (Math.abs(ta - Math.abs(area(P))) > 1e-6) console.log('tri-fel', c.id, j.inside, e, ta, area(P), JSON.stringify(P.map(rp))); }
      for (const t of ShapeUtils.triangulateShape(P.map((p) => new Vector2(p[0], p[1])), [])) {
        let tri = ccw(t.map((i) => P[i]));
        if (Math.abs(area(tri)) < 1e-10) continue;
        if (!j.inside) {
          const cl = clipConvex(tri, PAPER);
          if (!cl || Math.abs(area(cl)) < 1e-9) continue;
          tri = cl;
        }
        pieces.push({ poly: tri.map(rp), e, inside: j.inside });
      }
      // Veck: skelettets kanter och vinkelräta linjer från skelettets hörn ned till kanten
      for (let i = 0; i + 1 < P.length; i++) addCrease(P[i], P[i + 1], true);
      const d: V2 = [eb[0] - ea[0], eb[1] - ea[1]];
      const L2 = d[0] * d[0] + d[1] * d[1];
      for (const p of P.slice(1, -1)) {
        const u = ((p[0] - ea[0]) * d[0] + (p[1] - ea[1]) * d[1]) / L2;
        if (u < 0.02 || u > 0.98) continue;
        addCrease(p, [ea[0] + d[0] * u, ea[1] + d[1] * u], false);
      }
    }
  });
  if (lost) throw new Error(`${c.id}: ${lost} ytor utan kant inne på arket`);
  // Stel avbildning per kant: kanten centreras på x-axeln med figuren på +y-sidan. Varannan vänds.
  const mats: Mat[] = edges.map(([a, b], i) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u: V2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const n: V2 = [-u[1], u[0]];
    const m: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const s = i % 2 ? -1 : 1;
    return [s * u[0], s * u[1], -s * (u[0] * m[0] + u[1] * m[1]), n[0], n[1], -(n[0] * m[0] + n[1] * m[1])].map(r5) as Mat;
  });
  const halfMax = Math.max(...edges.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
  // Kontroll: insidan har figurens area och hela arket är täckt
  const want = [...c.outer, ...c.holes].reduce((s, r) => s + area(r), 0);
  const gotIn = pieces.filter((p) => p.inside).reduce((s, p) => s + Math.abs(area(p.poly)), 0);
  const gotAll = pieces.reduce((s, p) => s + Math.abs(area(p.poly)), 0);
  if (Math.abs(want - gotIn) > 1e-3 || Math.abs(gotAll - 4) > 2e-3) throw new Error(`${c.id}: area ${want} ${gotIn} ${gotAll}`);
  // Kanter som inte är vinkelräta mot sin kant får inte hamna i klipplinjen: kontrollera att varje bit ligger på rätt sida
  for (const p of pieces) {
    const m = mats[p.e];
    const q = centroid(p.poly);
    const y = m[3] * q[0] + m[4] * q[1] + m[5];
    if (p.inside ? y < -1e-6 : y > 1e-6) throw new Error(`${c.id}: bit på fel sida`);
  }
  const rings = [...c.outer, ...c.holes].map((r) => r.map(rp));
  out.push({
    id: c.id,
    rings,
    pieces,
    mats,
    levels: edges.map((_, i) => i),
    creases: [...creases.values()],
    cut: { a: [-halfMax - 0.05, 0], b: [halfMax + 0.05, 0] },
  });
  console.log(c.id, 'kanter', edges.length, 'bitar', pieces.length, 'veck', creases.size, 'area', want.toFixed(4));
});
writeFileSync('src/shapes/schematic.json', JSON.stringify(out));
