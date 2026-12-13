import data from './shapes/data.json';
import type { Line, Poly } from './geom/math';
import { lineThrough } from './geom/math';
import { type Crease, type Cut, type Face, type FoldSpec, type Piece, cutAll, simulate } from './geom/fold';
import type { Lang } from './i18n';

export interface ShapeDef {
  id: string;
  name: Record<Lang, string>;
  rings: Poly[];
  folds: FoldSpec[];
  cut: Cut;
}

const NAMES: Record<string, Record<Lang, string>> = {
  star5: { sv: 'Femuddig stjärna', en: 'Five-pointed star' },
  tree: { sv: 'Julgran', en: 'Christmas tree' },
  heart: { sv: 'Hjärta', en: 'Heart' },
  star6: { sv: 'Sexuddig stjärna', en: 'Six-pointed star' },
  snowflake: { sv: 'Snöflinga', en: 'Snowflake' },
  gift: { sv: 'Julklapp', en: 'Gift' },
  bell: { sv: 'Julklocka', en: 'Bell' },
};

const ORDER = ['star5', 'tree', 'heart', 'star6', 'snowflake', 'gift', 'bell'];

export const SHAPES: ShapeDef[] = (data as unknown as Omit<ShapeDef, 'name'>[])
  .map((d) => ({ ...d, name: NAMES[d.id] ?? { sv: d.id, en: d.id } }))
  .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

export interface ShapeModel {
  def: ShapeDef;
  folds: FoldSpec[];
  faces: Face[];
  pieces: Piece[];
  creases: Crease[];
  cut: Cut;
  cutLine: Line;
}

export const buildModel = (def: ShapeDef): ShapeModel => {
  const r = simulate(def.folds);
  return {
    def,
    folds: def.folds,
    faces: r.faces,
    pieces: cutAll(r.faces, def.rings),
    creases: r.creases,
    cut: def.cut,
    cutLine: lineThrough(def.cut.a, def.cut.b),
  };
};
