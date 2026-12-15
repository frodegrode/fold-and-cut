import { FONT, rings } from './pixel-letters';
import { solve } from '../src/geom/solver';
import { simulate, verifyCut } from '../src/geom/fold';
import { lineAtAngle, sideOf, flipLine, type V2 } from '../src/geom/math';
import { appendFileSync } from 'node:fs';
const F = (deg: number, through: V2, toward: V2) => { let l = lineAtAngle(deg, through); if (sideOf(l, toward) < 0) l = flipLine(l); return { line: l }; };
const VERT = F(90, [0, 0], [1, 0]), HOR = F(0, [0, 0], [0, 1]), HOR2 = F(0, [0, 0], [0, -1]);
const budget = +(process.argv[3] || 60000);
for (const k of process.argv[2].split(',')) {
  const rows = FONT[k];
  const u = process.env.FILL ? 2 / Math.max(rows.length, rows[0].length) : Math.min(1.5 / rows[0].length, rows.length > 5 ? 1.54 / rows.length : 0.3, 1.5 / rows.length);
  const R = rings(rows, u);
  const vsym = rows.every((r) => r === [...r].reverse().join(''));
  const hsym = rows.every((r, i) => r === rows[rows.length - 1 - i]);
  const custom = process.env.PREFIX ? [JSON.parse(process.env.PREFIX).map(([deg, x, y, tx, ty]: number[]) => F(deg, [x, y], [tx, ty]))] : [];
  const pre = [...custom,...(vsym && hsym ? [[VERT, HOR]] : []), ...(vsym ? [[VERT]] : []), ...(hsym ? [[HOR], [HOR2]] : []), []];
  // Rutnätslinjer (halva rutor) och 45°-diagonaler genom rutnätet, i arkets koordinater
  const W = rows[0].length, H = rows.length;
  const extra = [] as { n: V2; c: number }[];
  if (process.env.GRID) {
    for (let k = -40; k <= 40; k++) {
      const x = (k / 2 - W / 2) * u, y = (k / 2 - H / 2) * u;
      if (Math.abs(x) < 0.99) extra.push({ n: [1, 0], c: x });
      if (Math.abs(y) < 0.99) extra.push({ n: [0, 1], c: y });
      const d = (k / 2) * u;
      const off = ((W - H) / 2) * u; // x - y för hörnpunkter (i, j) är (i - j)u - (W - H)u/2
      for (const c of [d - off, d + off]) {
        if (Math.abs(c) < 1.4) extra.push({ n: [Math.SQRT1_2, -Math.SQRT1_2], c: c * Math.SQRT1_2 });
      }
      const s0 = -((W + H) / 2) * u;
      if (Math.abs(d + s0) < 1.4 || Math.abs(d) < 1.4) for (const c of [d + s0, d]) extra.push({ n: [Math.SQRT1_2, Math.SQRT1_2], c: c * Math.SQRT1_2 });
    }
  }
  let done = false;
  const t = Date.now();
  for (const prefix of pre) {
    const sol = solve(R, { prefix, maxDepth: +(process.env.DEPTH || 9), beam: +(process.env.BEAM || 100), timeBudgetMs: budget, contaminationWeight: +(process.env.CW || 300), extraLines: extra });
    if (sol && verifyCut(simulate(sol.folds).faces, sol.cut, R).ok) {
      appendFileSync('/tmp/pixhits.jsonl', JSON.stringify({ id: k, rings: R, folds: sol.folds, cut: sol.cut }) + '\n');
      console.log(k, 'OK', sol.folds.length, ((Date.now() - t) / 1000).toFixed(0) + 's');
      done = true;
      break;
    }
  }
  if (!done) console.log(k, 'nej', ((Date.now() - t) / 1000).toFixed(0) + 's');
}
