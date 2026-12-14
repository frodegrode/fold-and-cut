// Bygger src/shapes/data.json: vikningar, klipp och figur för varje form, verifierat.
import { readFileSync, writeFileSync } from 'node:fs';
import { lineAtAngle, lineThrough, polar, sideOf, flipLine, type Poly, type V2 } from '../src/geom/math';
import { simulate, verifyCut, findCut, type FoldSpec, type Cut } from '../src/geom/fold';
import { solve } from '../src/geom/solver';
const F = (deg: number, through: V2, toward: V2): FoldSpec => { let l = lineAtAngle(deg, through); if (sideOf(l, toward) < 0) l = flipLine(l); return { line: l }; };
const fold = (deg: number, toward: number) => F(deg, [0, 0], polar(1, toward));
const mirror = (half: V2[]): Poly => [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as V2)];
const star = (n: number, R: number, r: number, rot: number): Poly => Array.from({ length: 2 * n }, (_, i) => polar(i % 2 ? r : R, rot + (i * 180) / n));
const load = (f: string) => JSON.parse(readFileSync(`scripts/designs/${f}.json`, 'utf8')) as { shape: Poly; folds: FoldSpec[]; cut: Cut };

interface Out { id: string; rings: Poly[]; folds: FoldSpec[]; cut: Cut }
const out: Out[] = [];
const add = (id: string, rings: Poly[], folds: FoldSpec[], cut: Cut | null) => {
  const r = simulate(folds);
  const v = verifyCut(r.faces, cut!, rings);
  if (!v.ok) throw new Error(`${id} fungerar inte: ${JSON.stringify(v)}`);
  out.push({ id, rings, folds, cut: cut! });
  console.log(id, 'ok', folds.length, 'veck');
};

// Femuddig stjärna: halvering och tre vikningar längs symmetrilinjerna, uddarna pekar uppåt.
{
  const R = 0.9, r = R * 0.382;
  const shape = star(5, R, r, 90);
  const folds = [fold(18, 18 - 90), fold(90, 135), fold(54, 90), fold(18, 0)];
  let res = simulate(folds);
  let cut = findCut(res.faces, lineThrough(polar(R, 18), polar(r, 54)), [shape]);
  if (!cut) {
    const acc = [fold(18, -72), fold(162, 180), fold(126, 144), fold(90, 108), fold(54, 72)];
    res = simulate(acc);
    cut = findCut(res.faces, lineThrough(polar(R, 18), polar(r, 54)), [shape]);
    add('star5', [shape], acc, cut);
  } else add('star5', [shape], folds, cut);
}
// Sexuddig stjärna
{
  const R = 0.9, r = R / Math.sqrt(3);
  const shape = star(6, R, r, 90);
  const folds = [fold(0, 270), fold(90, 180), fold(60, 90), fold(30, 45)];
  const res = simulate(folds);
  add('star6', [shape], folds, findCut(res.faces, lineThrough(polar(r, 0), polar(R, 30)), [shape]));
}
// Julgran, hjärta, klocka, julklapp, snöflinga
for (const id of ['tree', 'bell', 'gift', 'snowflake', 'snowflake2', 'ornament', 'star8', 'crystal', 'bethlehem']) {
  const d = load(id);
  add(id, [d.shape], d.folds, d.cut);
}
{
  const heart = mirror([[0, 0.2], [0.3, 0.5], [0.7, 0.1], [0, -0.6]]);
  const sol = solve([heart], { prefix: [fold(90, 0)], maxDepth: 6, beam: 60 });
  add('heart', [heart], sol!.folds, sol!.cut);
}
// Pixelmotiv och bokstäver: hittade av scripts/letter-solve.ts (rutnät gör att många kanter delar linje)
for (const d of JSON.parse(readFileSync('scripts/designs/pixel-motifs.json', 'utf8')) as Out[]) add(d.id, d.rings, d.folds, d.cut);
writeFileSync('src/shapes/data.json', JSON.stringify(out));
const letters = (JSON.parse(readFileSync('scripts/designs/letters.json', 'utf8')) as (Out & { char: string })[]).map((d) => {
  const v = verifyCut(simulate(d.folds).faces, d.cut, d.rings);
  if (!v.ok) throw new Error(`${d.id} fungerar inte`);
  console.log(d.id, 'ok', d.folds.length, 'veck');
  return d;
});
writeFileSync('src/shapes/letters.json', JSON.stringify(letters));
