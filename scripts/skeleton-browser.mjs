// Kör straight-skeleton (CGAL/wasm) i headless Chrome och skriver ut resultatet som JSON.
// Används bara vid bygget av formerna: node scripts/skeleton-browser.mjs in.json out.json
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
const [,, inp, out] = process.argv;
const polys = JSON.parse(readFileSync(inp, 'utf8'));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
p.on('console', m => console.error(m.text()));
p.on('pageerror', e => console.error('ERR', e.message));
await p.goto('data:text/html,<html></html>');
await p.addScriptTag({ content: readFileSync(new URL('../node_modules/straight-skeleton/dist/index.js', import.meta.url), 'utf8') });
const res = await p.evaluate(async (polys) => {
  const g = globalThis;
  const SB = (g.SkeletonBuilder ?? g.StraightSkeleton?.SkeletonBuilder ?? Object.values(g).find(v => v && v.SkeletonBuilder)?.SkeletonBuilder);
  if (!SB) return { error: 'no SkeletonBuilder', keys: Object.keys(g).filter(k => /skel/i.test(k)) };
  await SB.init();
  return polys.map((rings, i) => { try { return SB.buildFromPolygon(rings); } catch (e) { console.log("fel " + i + ": " + e); return null; } });
}, polys);
writeFileSync(out, JSON.stringify(res));
await b.close();
