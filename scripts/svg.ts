import type { Poly, V2 } from '../src/geom/math';
import type { Crease } from '../src/geom/fold';
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
export interface Panel { title: string; rings: Poly[]; creases?: Crease[]; extra?: [V2,V2][] }
export const render = (panels: Panel[], file: string) => {
  const W = 300, cols = 4, rows = Math.ceil(panels.length / cols);
  const tx = (p: V2) => `${(p[0] * 120 + 150).toFixed(2)},${(150 - p[1] * 120).toFixed(2)}`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols*W}" height="${rows*W}" style="background:#fff">`;
  panels.forEach((pn, i) => {
    s += `<g transform="translate(${(i%cols)*W},${Math.floor(i/cols)*W})"><rect x="30" y="30" width="240" height="240" fill="#f4efe6" stroke="#999"/>`;
    for (const c of pn.creases ?? []) s += `<line x1="${tx(c.a).split(',')[0]}" y1="${tx(c.a).split(',')[1]}" x2="${tx(c.b).split(',')[0]}" y2="${tx(c.b).split(',')[1]}" stroke="${c.valley?'#36c':'#c63'}" stroke-width="0.7" stroke-dasharray="${c.valley?'3,2':'6,2,1,2'}"/>`;
    const d = pn.rings.map(r => 'M' + r.map(tx).join('L') + 'Z').join('');
    s += `<path d="${d}" fill="#c0392b" fill-opacity="0.75" fill-rule="evenodd" stroke="#600" stroke-width="1"/>`;
    for (const [a,b] of pn.extra ?? []) s += `<line x1="${tx(a).split(',')[0]}" y1="${tx(a).split(',')[1]}" x2="${tx(b).split(',')[0]}" y2="${tx(b).split(',')[1]}" stroke="#0a0" stroke-width="2"/>`;
    s += `<text x="150" y="20" text-anchor="middle" font-family="sans-serif" font-size="14">${pn.title}</text></g>`;
  });
  s += '</svg>';
  writeFileSync(file + '.svg', s);
  execSync(`google-chrome --headless=new --no-sandbox --disable-gpu --screenshot=${file}.png --window-size=1200,${rows*W} file://${file}.svg 2>/dev/null`);
};
