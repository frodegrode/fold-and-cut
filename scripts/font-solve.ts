import { glyph } from './font';
import { solve } from '../src/geom/solver';
import { simulate, verifyCut } from '../src/geom/fold';
import { lineAtAngle, sideOf, flipLine, type V2 } from '../src/geom/math';
import { appendFileSync } from 'node:fs';
const F = (deg: number, through: V2, toward: V2) => { let l = lineAtAngle(deg, through); if (sideOf(l, toward) < 0) l = flipLine(l); return { line: l }; };
const budget = +(process.argv[3] || 40000);
const extra: { n: V2; c: number }[] = [];
if (process.env.GRID) for (let k = -31; k <= 31; k++) {
  const c = k / 16;
  extra.push({ n: [1, 0], c }, { n: [0, 1], c });
  extra.push({ n: [Math.SQRT1_2, Math.SQRT1_2], c: c * Math.SQRT2 * 0.999999 + 0 }, { n: [Math.SQRT1_2, -Math.SQRT1_2], c: c * Math.SQRT2 });
}
for (const k of process.argv[2].split(',')) {
  const R = glyph(k);
  const t = Date.now();
  let done = false;
  for (const prefix of [[], [F(90, [0, 0], [1, 0])], [F(0, [0, 0], [0, 1])]]) {
    const sol = solve(R, { prefix, maxDepth: +(process.env.DEPTH || 8), beam: +(process.env.BEAM || 80), timeBudgetMs: budget, extraLines: extra });
    if (sol && verifyCut(simulate(sol.folds).faces, sol.cut, R).ok) {
      appendFileSync('/tmp/fonthits.jsonl', JSON.stringify({ id: k, rings: R, folds: sol.folds, cut: sol.cut }) + '\n');
      console.log(k, 'OK', sol.folds.length, ((Date.now() - t) / 1000).toFixed(0) + 's');
      done = true;
      break;
    }
  }
  if (!done) console.log(k, 'nej', ((Date.now() - t) / 1000).toFixed(0) + 's');
}
