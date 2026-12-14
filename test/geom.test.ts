import { describe, expect, it } from 'vitest';
import data from '../src/shapes/data.json';
import letters from '../src/shapes/letters.json';
import { area, type Poly } from '../src/geom/math';
import { cutAll, simulate, verifyCut, movesAt, type Cut, type FoldSpec } from '../src/geom/fold';
import { solve } from '../src/geom/solver';

const shapes = [...data, ...letters] as unknown as { id: string; rings: Poly[]; folds: FoldSpec[]; cut: Cut }[];

describe('julformerna', () => {
  for (const s of shapes) {
    it(`${s.id}: ett rakt klipp ger exakt figuren`, () => {
      const r = simulate(s.folds);
      expect(verifyCut(r.faces, s.cut, s.rings).ok).toBe(true);
      const inside = cutAll(r.faces, s.rings).filter((p) => p.inside);
      const a = inside.reduce((t, p) => t + Math.abs(area(p.poly)), 0);
      // Hål är medurs och räknas negativt
      const want = Math.abs(s.rings.reduce((t, ring) => t + area(ring), 0));
      expect(a).toBeCloseTo(want, 6);
    });
    it(`${s.id}: varje vikning flyttar något och papperet behåller sin area`, () => {
      const r = simulate(s.folds);
      for (let k = 0; k < s.folds.length; k++) expect(r.faces.some((f) => movesAt(f, k))).toBe(true);
      expect(r.faces.reduce((t, f) => t + Math.abs(area(f.poly)), 0)).toBeCloseTo(4, 9);
    });
  }
});

describe('lösaren', () => {
  it('hittar enkla vikningar för en triangel', () => {
    const tri: Poly = [[-0.6, -0.5], [0.6, -0.5], [0, 0.6]];
    const sol = solve([tri], { maxDepth: 5, beam: 30 });
    expect(sol).not.toBeNull();
    expect(verifyCut(simulate(sol!.folds).faces, sol!.cut, [tri]).ok).toBe(true);
  });
});
