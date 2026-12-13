import { lineAtAngle, polar, sideOf, flipLine, type Poly, type V2 } from '../src/geom/math';
import { solve } from '../src/geom/solver';
import { simulate } from '../src/geom/fold';
import { render } from './svg';
import { writeFileSync } from 'node:fs';
const fold = (deg: number, toward: number) => { let l = lineAtAngle(deg); if (sideOf(l, polar(1, toward)) < 0) l = flipLine(l); return { line: l }; };
const mirror = (half: V2[]): Poly => [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as V2)];
const kind = process.argv[2]; const N = +process.argv[3] || 40; let seed = +process.argv[4] || 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const U = (a: number, b: number) => +(a + (b - a) * rnd()).toFixed(3);
const snowPrefix = [fold(0,270), fold(90,180), fold(60,90), fold(30,45)];
const reflectAng = (p: V2, deg: number): V2 => { const a = 2*deg*Math.PI/180; return [p[0]*Math.cos(a)+p[1]*Math.sin(a), p[0]*Math.sin(a)-p[1]*Math.cos(a)]; };
const dihedral = (wedge: V2[], n: number): Poly => { // wedge path from ray 0 to ray 180/n
  const out: V2[] = []; const rot = (p: V2, deg: number): V2 => { const a = deg*Math.PI/180; return [p[0]*Math.cos(a)-p[1]*Math.sin(a), p[0]*Math.sin(a)+p[1]*Math.cos(a)]; };
  for (let k = 0; k < n; k++) { const base = 360/n*k; for (const p of wedge.slice(0,-1)) out.push(rot(p, base)); const m = wedge.slice(1).reverse().map(p => reflectAng(p, 180/n)); for (const p of m.slice(0,-1)) out.push(rot(p, base)); }
  return out; };
const d4Prefix = [fold(0,270), fold(90,180), fold(45,90)];
const gen: Record<string, () => Poly> = {
  beth: () => { const R = U(0.85, 0.95), R2 = U(0.4, 0.6), r = U(0.18, 0.3); return dihedral([polar(R,0), polar(r,22.5), polar(R2,45)], 4); },
  house: () => { const w = U(0.45, 0.65), e = U(-0.05, 0.2), b = U(-0.75, -0.55), cx = U(0.2, w-0.1), cw = U(0.08,0.15), top = U(0.55, 0.85); const slope = (top - e) / w; const yAt = (x: number) => top - slope * x; return mirror([[0, top], [cx, yAt(cx)], [cx, yAt(cx) + U(0.12, 0.25)], [cx + cw, yAt(cx) + U(0.12,0.25)], [cx + cw, yAt(cx + cw)], [w, e], [w, b], [0, b]]); },
  house0: () => { const w = U(0.45, 0.65), e = U(-0.05, 0.25), b = U(-0.75, -0.55); return mirror([[0, U(0.55, 0.85)], [w + U(0.05,0.15), e], [w, e], [w, b], [0, b]]); },
  ornament2: () => { const r = U(0.4,0.55); return mirror([[0, r + U(0.15,0.25)], [U(0.06,0.12), r + U(0.15,0.25)], [U(0.06,0.12), r], [r*0.7, r*0.7], [r, 0], [r*0.7, -r*0.7], [0, -r]]); },
  snow: () => { const R = U(0.75, 0.92); return dihedral([polar(U(0.2,0.4),0), polar(U(0.35,0.6),U(5,25)), polar(U(0.4,0.7),U(10,28)), polar(R,30)], 6); },
  snow2: () => { const R = U(0.75, 0.92); return dihedral([polar(U(0.2,0.4),0), polar(U(0.4,0.65),U(8,25)), polar(R,30)], 6); },
  gift2: () => { const t = U(0.1, 0.35), w = U(0.45, 0.7), b = U(-0.85, -0.5); return mirror([[0, t], [U(0.2, 0.5), U(t + 0.2, t + 0.5)], [U(0.1, 0.4), t], [w, t], [w, b], [0, b]]); },
  gift3: () => { const t = U(0.1, 0.35), w = U(0.45, 0.7), b = U(-0.85, -0.5); return mirror([[0, t + U(0, 0.1)], [U(0.2, 0.5), U(t + 0.2, t + 0.5)], [w, t], [w, b], [0, b]]); },
  tree2t: () => { const a = U(0.3, 0.45), y1 = U(0.05, 0.35), y2 = U(-0.6, -0.3), tw = U(0.08,0.16); return mirror([[0, U(0.75, 0.9)], [a, y1], [U(0.1, a - 0.1), y1], [U(a + 0.1, 0.75), y2], [tw, y2], [tw, y2 - 0.25], [0, y2 - 0.25]]); },
  heart: () => mirror([[0, U(0.25, 0.5)], [U(0.2, 0.4), U(0.6, 0.8)], [U(0.6, 0.85), U(0.2, 0.5)], [0, U(-0.85, -0.6)]]),
  heart5: () => { const top = U(0.6, 0.8); return mirror([[0, U(0.3, 0.5)], [U(0.15, 0.3), top], [U(0.45, 0.6), top], [U(0.7, 0.85), U(0.25, 0.45)], [0, U(-0.85, -0.6)]]); },
  tree: () => { const a = U(0.3, 0.45), y1 = U(0.2, 0.45), y2 = U(-0.4, -0.1), y3 = U(-0.8, -0.6); return mirror([[0, U(0.75, 0.9)], [a, y1], [U(0.12, a - 0.08), y1], [U(a + 0.05, 0.6), y2], [U(0.15, 0.4), y2], [U(0.6, 0.85), y3], [0, y3]]); },
  tree3: () => { const a = U(0.3, 0.5), y1 = U(0.0, 0.3), y2 = U(-0.8, -0.5); return mirror([[0, U(0.75, 0.9)], [a, y1], [U(0.12, a - 0.08), y1], [U(a + 0.1, 0.85), y2], [0, y2]]); },
  gift: () => { const t = U(0.2, 0.45), w = U(0.5, 0.7); return mirror([[0, t], [U(0.15, 0.45), U(t + 0.15, t + 0.45)], [U(0.05, 0.3), t], [w, t], [w, U(-0.8, -0.5)], [0, -0.7]]); },
  bell: () => mirror([[0, U(0.7, 0.9)], [U(0.15, 0.3), U(0.5, 0.75)], [U(0.25, 0.45), U(-0.2, 0.2)], [U(0.55, 0.8), U(-0.6, -0.4)], [0, U(-0.7, -0.5)]]),
  candle: () => mirror([[0, U(0.7, 0.95)], [U(0.08, 0.2), U(0.45, 0.6)], [0.0001, U(0.3, 0.42)]].slice(0, 2).concat([[U(0.15, 0.3), U(0.3, 0.4)], [U(0.15, 0.3), U(-0.8, -0.5)], [0, -0.7]] as V2[])),
};
const found: any[] = []; const panels: any[] = [];
for (let i = 0; i < N; i++) {
  const sh = gen[kind]();
  const t = Date.now();
  let sol = null; try { sol = solve([sh], { prefix: kind.startsWith('snow') ? snowPrefix : kind === 'beth' ? d4Prefix : [fold(90, 0)], maxDepth: 7, beam: 25, timeBudgetMs: 4000 }); } catch (e) {}
  if (sol) { console.log(i, 'OK', sol.folds.length, Date.now() - t); found.push({ shape: sh, folds: sol.folds, cut: sol.cut }); panels.push({ title: `${kind} ${i} (${sol.folds.length})`, rings: [sh], creases: simulate(sol.folds).creases }); }
}
console.log(kind, 'found', found.length, '/', N);
writeFileSync(`/tmp/found-${kind}.json`, JSON.stringify(found));
if (panels.length) render(panels.slice(0, 16), `/tmp/s-${kind}`);
