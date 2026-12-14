// Komplexa julformer (många inåtgående hörn, hål och flera delar). Arket går från -1 till 1.
import type { Poly, V2 } from '../src/geom/math';

const area = (p: Poly) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0) / 2;
/** Yttre ringar moturs, hål medurs. */
export const ccw = (p: Poly): Poly => (area(p) < 0 ? p.slice().reverse() : p);
export const cw = (p: Poly): Poly => (area(p) > 0 ? p.slice().reverse() : p);
const move = (p: Poly, dx: number, dy: number, s = 1): Poly => p.map(([x, y]) => [x * s + dx, y * s + dy] as V2);
const circle = (cx: number, cy: number, r: number, n: number, rot = 0): Poly =>
  Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as V2; });
/** Högra halvan uppifrån och ned, från x=0 till x=0, speglas till en hel ring. */
const mirrorHalf = (R: V2[]): Poly => [...R.slice().reverse(), ...R.slice(1, -1).map(([x, y]) => [-x, y] as V2)];
const heartPoly = (cx: number, cy: number, s: number, n = 28): Poly =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [cx + s * 16 * Math.sin(t) ** 3, cy + s * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))] as V2;
  });

export interface Complex { id: string; outer: Poly[]; holes: Poly[] }

const letters = (): Complex => {
  const w = 0.48, h = 0.68, t = 0.15, c = 0.1;
  const G: Poly = [[c, 0], [w - c, 0], [w, c], [w, 0.36], [0.24, 0.36], [0.24, 0.24], [w - t, 0.24], [w - t, t], [t, t], [t, h - t], [w, h - t], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c]];
  const O: Poly = [[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c]];
  const Oh: Poly = [[t, t], [w - t, t], [w - t, h - t], [t, h - t]];
  const D: Poly = [[0, 0], [w - 0.17, 0], [w, 0.17], [w, h - 0.17], [w - 0.17, h], [0, h]];
  const Dh: Poly = [[t, t], [w - t - 0.07, t], [w - t, t + 0.07], [w - t, h - t - 0.07], [w - t - 0.07, h - t], [t, h - t]];
  const J: Poly = [[c, 0], [w - c, 0], [w, c], [w, h], [w - t, h], [w - t, t], [t, t], [t, 0.26], [0, 0.26], [0, c]];
  const U: Poly = [[c, 0], [w - c, 0], [w, c], [w, h], [w - t, h], [w - t, t], [t, t], [t, h], [0, h], [0, c]];
  const L: Poly = [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]];
  const gap = 0.1, x0 = -(3 * w + 2 * gap) / 2;
  const top = 0.08, bot = -0.08 - h;
  const X = (i: number) => x0 + i * (w + gap);
  return {
    id: 'godjul',
    outer: [move(G, X(0), top), move(O, X(1), top), move(D, X(2), top), move(J, X(0), bot), move(U, X(1), bot), move(L, X(2), bot)].map(ccw),
    holes: [move(Oh, X(1), top), move(Dh, X(2), top)].map(cw),
  };
};

const gingerbread = (): Complex => {
  const head: V2[] = [90, 66, 42, 18, -6, -30, -58].map((d) => { const a = (d * Math.PI) / 180; return [0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a)] as V2; });
  head[0] = [0, 0.8];
  const R: V2[] = [
    ...head,
    [0.33, 0.19], [0.62, 0.17], [0.73, 0.12], [0.76, 0.02], [0.72, -0.07], [0.62, -0.1], [0.34, -0.08],
    [0.31, -0.3], [0.47, -0.68], [0.49, -0.79], [0.42, -0.86], [0.3, -0.86], [0.21, -0.82], [0.07, -0.44], [0, -0.4],
  ];
  const diamond = (x: number, y: number, r: number): Poly => [[x, y - r], [x + r, y], [x, y + r], [x - r, y]];
  const smile: Poly = [[-0.13, 0.42], [-0.05, 0.37], [0.05, 0.37], [0.13, 0.42], [0.11, 0.45], [0.04, 0.41], [-0.04, 0.41], [-0.11, 0.45]];
  return {
    id: 'gingerbread',
    outer: [ccw(mirrorHalf(R))],
    holes: [diamond(-0.11, 0.57, 0.045), diamond(0.11, 0.57, 0.045), smile, diamond(0, 0.04, 0.045), diamond(0, -0.16, 0.045)].map(cw),
  };
};

const house = (): Complex => {
  const outer: Poly = [[-0.6, -0.78], [-0.15, -0.78], [-0.15, -0.38], [0.15, -0.38], [0.15, -0.78], [0.6, -0.78], [0.6, 0.08], [0.8, 0.08], [0.5, 0.357], [0.5, 0.66], [0.33, 0.66], [0.33, 0.514], [0, 0.82], [-0.8, 0.08], [-0.6, 0.08]];
  const win = (x: number, y: number): Poly => [[x - 0.1, y - 0.1], [x + 0.1, y - 0.1], [x + 0.1, y + 0.1], [x - 0.1, y + 0.1]];
  return { id: 'house', outer: [ccw(outer)], holes: [heartPoly(0, 0.3, 0.0105), win(-0.36, -0.24), win(0.36, -0.24)].map(cw) };
};

const tiers = (): Complex => {
  const R: V2[] = [[0, 0.84], [0.45, 0.3], [0.24, 0.3], [0.62, -0.1], [0.3, -0.1], [0.78, -0.56], [0.12, -0.56], [0.12, -0.86], [0, -0.86]];
  const balls = [circle(-0.3, -0.4, 0.055, 10), circle(0.3, -0.34, 0.055, 10), circle(-0.02, -0.2, 0.05, 10), circle(0.14, 0.1, 0.05, 10), circle(-0.2, 0.06, 0.05, 10), circle(0.04, 0.48, 0.05, 10)];
  return { id: 'tiers', outer: [ccw(mirrorHalf(R))], holes: balls.map(cw) };
};

const candles = (): Complex => {
  const ring: V2[] = [[-0.86, -0.74], [0.86, -0.74], [0.8, -0.56]];
  const flames: Poly[] = [];
  for (let i = 3; i >= -3; i--) {
    const c = i * 0.245, top = 0.46 - 0.17 * Math.abs(i);
    ring.push([c + 0.05, -0.56], [c + 0.05, top], [c - 0.05, top], [c - 0.05, -0.56]);
    const b = top + 0.035;
    flames.push([[c, b], [c + 0.035, b + 0.025], [c + 0.045, b + 0.065], [c + 0.025, b + 0.115], [c, b + 0.16], [c - 0.025, b + 0.115], [c - 0.045, b + 0.065], [c - 0.035, b + 0.025]]);
  }
  ring.push([-0.8, -0.56]);
  return { id: 'candles', outer: [ccw(ring), ...flames.map(ccw)], holes: [] };
};

export const COMPLEX: Complex[] = [letters(), gingerbread(), house(), tiers(), candles()];
