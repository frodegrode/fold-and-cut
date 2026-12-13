// Framåtdesign: givet vikningar och ett rakt klipp genom hela bunten, vilken figur blir det?
import { type Line, type Poly, type V2, apply, area, cross, dot, invert, len, lerp, mapLine, pointInPoly, sideOf, splitConvex, sub } from './math';
import type { Face } from './fold';

interface P2 {
  poly: Poly;
  face: number;
}

const segOverlap = (a: V2, b: V2, c: V2, d: V2): [V2, V2] | null => {
  const ab = sub(b, a);
  const L = len(ab);
  if (L < 1e-12) return null;
  const u: V2 = [ab[0] / L, ab[1] / L];
  if (Math.abs(cross(u, sub(c, a))) > 1e-7 || Math.abs(cross(u, sub(d, a))) > 1e-7) return null;
  let t0 = dot(sub(c, a), u),
    t1 = dot(sub(d, a), u);
  if (t0 > t1) [t0, t1] = [t1, t0];
  const s0 = Math.max(0, t0),
    s1 = Math.min(L, t1);
  if (s1 - s0 < 1e-7) return null;
  return [lerp(a, b, s0 / L), lerp(a, b, s1 / L)];
};

/** Figuren (som ringar) som innehåller punkten seed efter ett klipp längs cut genom hela bunten. */
export const shapeFromCut = (faces: Face[], cut: Line, seed: V2): Poly[] => {
  const n = faces[0].hist.length - 1;
  const pcs: P2[] = [];
  faces.forEach((f, fi) => {
    const pre = mapLine(invert(f.hist[n].M), cut);
    for (const h of splitConvex(f.poly, pre)) if (h) pcs.push({ poly: h, face: fi });
  });
  const onCut = (m: V2, fi: number) => Math.abs(sideOf(cut, apply(faces[fi].hist[n].M, m))) < 1e-6;
  // Grannskap
  const adj: number[][] = pcs.map(() => []);
  for (let i = 0; i < pcs.length; i++)
    for (let j = i + 1; j < pcs.length; j++) {
      const P = pcs[i].poly,
        Q = pcs[j].poly;
      let linked = false;
      for (let a = 0; a < P.length && !linked; a++)
        for (let b = 0; b < Q.length && !linked; b++) {
          const o = segOverlap(P[a], P[(a + 1) % P.length], Q[b], Q[(b + 1) % Q.length]);
          if (!o) continue;
          const m = lerp(o[0], o[1], 0.5);
          if (onCut(m, pcs[i].face) || onCut(m, pcs[j].face)) continue;
          linked = true;
        }
      if (linked) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  const start = pcs.findIndex((p) => {
    const q = area(p.poly) < 0 ? p.poly.slice().reverse() : p.poly;
    return pointInPoly(seed, q);
  });
  if (start < 0) return [];
  const comp = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const i = stack.pop()!;
    for (const j of adj[i])
      if (!comp.has(j)) {
        comp.add(j);
        stack.push(j);
      }
  }
  // Randsegment: kanter i komponenten som inte delas med en annan bit i komponenten
  const segs: [V2, V2][] = [];
  const ids = [...comp];
  for (const i of ids) {
    const P = area(pcs[i].poly) < 0 ? pcs[i].poly.slice().reverse() : pcs[i].poly;
    for (let a = 0; a < P.length; a++) {
      const A = P[a],
        B = P[(a + 1) % P.length];
      const L = len(sub(B, A));
      const cov: [number, number][] = [];
      for (const j of ids) {
        if (j === i) continue;
        const Q = pcs[j].poly;
        for (let b = 0; b < Q.length; b++) {
          const o = segOverlap(A, B, Q[b], Q[(b + 1) % Q.length]);
          if (!o) continue;
          const t0 = len(sub(o[0], A)) / L,
            t1 = len(sub(o[1], A)) / L;
          cov.push([Math.min(t0, t1), Math.max(t0, t1)]);
        }
      }
      cov.sort((x, y) => x[0] - y[0]);
      let t = 0;
      for (const [c0, c1] of cov) {
        if (c0 > t + 1e-7) segs.push([lerp(A, B, t), lerp(A, B, c0)]);
        t = Math.max(t, c1);
      }
      if (t < 1 - 1e-7) segs.push([lerp(A, B, t), B]);
    }
  }
  // Kedja ihop till ringar
  const key = (p: V2) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;
  const from = new Map<string, number[]>();
  segs.forEach((s, i) => {
    const k = key(s[0]);
    if (!from.has(k)) from.set(k, []);
    from.get(k)!.push(i);
  });
  const used = new Set<number>();
  const rings: Poly[] = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    const ring: V2[] = [];
    let cur = i;
    while (!used.has(cur)) {
      used.add(cur);
      ring.push(segs[cur][0]);
      const nxt = (from.get(key(segs[cur][1])) ?? []).find((j) => !used.has(j));
      if (nxt === undefined) break;
      cur = nxt;
    }
    // Slå ihop kolinjära hörn
    const out: V2[] = [];
    for (let k = 0; k < ring.length; k++) {
      const p = ring[(k + ring.length - 1) % ring.length],
        q = ring[k],
        r = ring[(k + 1) % ring.length];
      if (Math.abs(cross(sub(q, p), sub(r, q))) > 1e-9) out.push(q);
    }
    if (out.length >= 3) rings.push(out);
  }
  return rings;
};
