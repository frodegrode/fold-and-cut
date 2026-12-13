import { lineAtAngle, lineThrough, polar, sideOf, flipLine, area, type V2 } from '../src/geom/math';
import { simulate, verifyCut, findCut } from '../src/geom/fold';
import { shapeFromCut } from '../src/geom/design';
import { render } from './svg';
import { writeFileSync } from 'node:fs';
const F = (deg: number, through: V2, toward: V2) => { let l = lineAtAngle(deg, through); if (sideOf(l, toward) < 0) l = flipLine(l); return { line: l }; };
const fold = (deg: number, toward: number) => F(deg, [0,0], polar(1, toward));
const sym = process.argv[3] || 'd6';
const prefixes: Record<string, any[]> = { d6: [fold(0,270), fold(90,180), fold(60,90), fold(30,45)], d4: [fold(0,270), fold(90,180), fold(45,90)], d8: [fold(0,270), fold(90,180), fold(45,90), fold(22.5,45)] };
const W = { d6: 30, d4: 45, d8: 22.5 }[sym]!;
const prefix = prefixes[sym];
let seed = +process.argv[2] || 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const U = (a: number, b: number) => a + (b - a) * rnd();
const out: any[] = []; const panels: any[] = [];
for (let i = 0; i < 400 && out.length < 16; i++) {
  const extra = [];
  const ne = sym === 'd6' ? 1 + Math.floor(rnd() * 2) : Math.floor(rnd() * 2) + (sym === 'd4' ? 1 : 0);
  for (let j = 0; j < ne; j++) { const p = polar(U(0.3, 0.8), U(W*0.1, W*0.9)); const ang = U(0, 180); extra.push(F(ang, p, polar(2, W/2 + (rnd() < 0.5 ? 0 : 180)))); }
  const folds = [...prefix, ...extra];
  const r = simulate(folds);
  const cut = lineThrough(polar(U(0.15, 0.5), U(0, W)), polar(U(0.5, 0.95), U(0, W)));
  const rings = shapeFromCut(r.faces, cut, [0.004, 0.001]);
  if (rings.length !== 1) continue;
  const R = rings[0]; const v = R.length; const a = Math.abs(area(R));
  if (v < (sym==='d6'?24:12) || v > 72 || a < 0.5 || a > 2.6) continue;
  // all vertices inside paper margin
  if (R.some(p => Math.abs(p[0]) > 0.95 || Math.abs(p[1]) > 0.95)) continue;
  const c = findCut(r.faces, cut, rings);
  if (!c) continue;
  out.push({ shape: R, folds, cut: c });
  panels.push({ title: `${sym} ${out.length-1} (${folds.length}) v${v}`, rings, creases: r.creases });
}
writeFileSync(`/tmp/found-${sym}.json`, JSON.stringify(out));
render(panels, `/tmp/s-${sym}`);
console.log(out.length);
