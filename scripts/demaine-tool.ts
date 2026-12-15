// Framåt: vikningar i rutnätskoordinater (16×16, y nedåt som i en ritning) och klippet som det syns på översta lagret.
import { lineThrough, sideOf, flipLine, apply, pointInPoly, area, type V2, type Poly } from '../src/geom/math';
import { simulate, cutPreimage, verifyCut, type FoldSpec } from '../src/geom/fold';
export const P = (gx: number, gy: number): V2 => [gx / 8 - 1, 1 - gy / 8];
/** Vik längs linjen genom a och b (rutnät); sidan med punkten m flyttas. */
export const fold = (a: [number, number], b: [number, number], m: [number, number]): FoldSpec => {
  let l = lineThrough(P(...a), P(...b));
  if (sideOf(l, P(...m)) < 0) l = flipLine(l);
  return { line: l };
};
const key = (p: V2) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;
export const forward = (folds: FoldSpec[], ca: [number, number], cb: [number, number]) => {
  const r = simulate(folds);
  const n = folds.length;
  const A = P(...ca), B = P(...cb);
  const mid: V2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  // Översta ytan som innehåller klippets mitt
  const fs = r.faces.filter((f) => pointInPoly(mid, area(f.poly) < 0 ? f.poly.slice().reverse() : f.poly));
  const f = fs[0];
  const cut = { a: apply(f.hist[n].M, A), b: apply(f.hist[n].M, B) };
  const segs = cutPreimage(r.faces, cut);
  // Kedja ihop segmenten till ringar
  const adj = new Map<string, V2[]>();
  const pts = new Map<string, V2>();
  for (const [a, b] of segs) {
    for (const [p, q] of [[a, b], [b, a]] as [V2, V2][]) {
      pts.set(key(p), p);
      if (!adj.has(key(p))) adj.set(key(p), []);
      adj.get(key(p))!.push(q);
    }
  }
  const used = new Set<string>();
  const rings: Poly[] = [];
  const open: number[] = [];
  for (const [k0] of adj) {
    if (used.has(k0)) continue;
    const ring: V2[] = [];
    let k = k0, prev = '';
    while (k && !used.has(k)) {
      used.add(k);
      ring.push(pts.get(k)!);
      const nx = adj.get(k)!.map(key).find((q) => q !== prev && !used.has(q));
      prev = k;
      k = nx!;
    }
    // ta bort raka mellanpunkter
    const out = ring.filter((p, i) => {
      const a = ring[(i + ring.length - 1) % ring.length], c = ring[(i + 1) % ring.length];
      return Math.abs((p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0])) > 1e-9;
    });
    if (out.length >= 3) rings.push(area(out) < 0 ? out.slice().reverse() : out);
  }
  for (const [k, l] of adj) if (l.length !== 2) open.push(1);
  return { rings, cut, faces: r.faces, creases: r.creases, open: open.length, ok: rings.length ? verifyCut(r.faces, cut, rings).ok : false };
};
