import { describe, expect, it } from 'vitest';
import { COMPLEX_SHAPES, buildModel } from '../src/shapes';
import { apply, area, centroid } from '../src/geom/math';

describe('svårare former (allmänt veckmönster)', () => {
  for (const s of COMPLEX_SHAPES) {
    const m = buildModel(s);
    it(`${s.id}: bitarna täcker arket och insidan är exakt figuren`, () => {
      const all = m.pieces.reduce((t, p) => t + Math.abs(area(p.poly)), 0);
      const inside = m.pieces.filter((p) => p.inside).reduce((t, p) => t + Math.abs(area(p.poly)), 0);
      const want = s.rings.reduce((t, r) => t + area(r), 0);
      expect(all).toBeCloseTo(4, 2);
      expect(inside).toBeCloseTo(want, 3);
    });
    it(`${s.id}: hopvikt ligger figuren på ena sidan om klipplinjen och resten på den andra`, () => {
      for (const p of m.pieces) {
        const y = apply(p.hist[1].M, centroid(p.poly))[1];
        expect(p.inside ? y > 0 : y < 0).toBe(true);
      }
    });
    it(`${s.id}: varje kant av figuren hamnar på klipplinjen, inom klippet`, () => {
      const sc = s.schematic!;
      const edges = s.rings.flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]] as const));
      expect(sc.mats.length).toBe(edges.length);
      edges.forEach(([a, b], e) => {
        for (const q of [a, b]) {
          const [x, y] = apply(sc.mats[e], q);
          expect(Math.abs(y)).toBeLessThan(1e-4);
          expect(x).toBeGreaterThan(s.cut.a[0]);
          expect(x).toBeLessThan(s.cut.b[0]);
        }
      });
    });
  }
});
