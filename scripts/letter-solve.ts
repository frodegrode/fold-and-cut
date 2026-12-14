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
  const u = Math.min(1.5 / rows[0].length, rows.length > 5 ? 1.54 / rows.length : 0.3, 1.5 / rows.length);
  const R = rings(rows, u);
  const vsym = rows.every((r) => r === [...r].reverse().join(''));
  const hsym = rows.every((r, i) => r === rows[rows.length - 1 - i]);
  const pre = [...(vsym && hsym ? [[VERT, HOR]] : []), ...(vsym ? [[VERT]] : []), ...(hsym ? [[HOR], [HOR2]] : []), []];
  let done = false;
  const t = Date.now();
  for (const prefix of pre) {
    const sol = solve(R, { prefix, maxDepth: 9, beam: 100, timeBudgetMs: budget });
    if (sol && verifyCut(simulate(sol.folds).faces, sol.cut, R).ok) {
      appendFileSync('/tmp/pixhits.jsonl', JSON.stringify({ id: k, rings: R, folds: sol.folds, cut: sol.cut }) + '\n');
      console.log(k, 'OK', sol.folds.length, ((Date.now() - t) / 1000).toFixed(0) + 's');
      done = true;
      break;
    }
  }
  if (!done) console.log(k, 'nej', ((Date.now() - t) / 1000).toFixed(0) + 's');
}
