import data from './shapes/data.json';
import schematic from './shapes/schematic.json';
import letters from './shapes/letters.json';
import type { Line, Mat, Poly, V2 } from './geom/math';
import { I, invert, apply, lineThrough, glideAxis } from './geom/math';
import { type Crease, type Cut, type Face, type FoldSpec, type Piece, cutAll, simulate } from './geom/fold';
import type { Lang } from './i18n';

export interface ShapeDef {
  id: string;
  name: Record<Lang, string>;
  rings: Poly[];
  folds: FoldSpec[];
  cut: Cut;
  /** Komplexa former: allmänt veckmönster, hopvikningen visas schematiskt. */
  schematic?: SchematicData;
}

export interface SchematicData {
  pieces: { poly: Poly; e: number; inside: boolean }[];
  mats: Mat[];
  levels: number[];
  creases: { a: V2; b: V2; valley: boolean }[];
}

const NAMES: Record<string, Record<Lang, string>> = {
  star5: { sv: 'Femuddig stjärna', en: 'Five-pointed star' },
  tree: { sv: 'Julgran', en: 'Christmas tree' },
  heart: { sv: 'Hjärta', en: 'Heart' },
  star6: { sv: 'Sexuddig stjärna', en: 'Six-pointed star' },
  snowflake: { sv: 'Snöflinga', en: 'Snowflake' },
  gift: { sv: 'Julklapp', en: 'Gift' },
  bell: { sv: 'Julklocka', en: 'Bell' },
  ornament: { sv: 'Julgranskula', en: 'Bauble' },
  star8: { sv: 'Åttauddig stjärna', en: 'Eight-pointed star' },
  bethlehem: { sv: 'Betlehems\u00adstjärna', en: 'Star of Bethlehem' },
  crystal: { sv: 'Iskristall', en: 'Ice crystal' },
  snowflake2: { sv: 'Snöstjärna', en: 'Snow star' },
  pxheart: { sv: 'Pixel\u00adhjärta', en: 'Pixel heart' },
  window: { sv: 'Jul\u00adfönster', en: 'Christmas window' },
  window9: { sv: 'Spröjsat fönster', en: 'Lattice window' },
  cottage: { sv: 'Stuga', en: 'Cottage' },
  pxflake: { sv: 'Pixel\u00adsnöflinga', en: 'Pixel snowflake' },
  godjul: { sv: 'God Jul', en: 'God Jul (Merry Christmas)' },
  gingerbread: { sv: 'Pepparkaks\u00adgubbe', en: 'Gingerbread man' },
  house: { sv: 'Pepparkaks\u00adhus', en: 'Gingerbread house' },
  tiers: { sv: 'Gran i våningar', en: 'Tiered tree' },
  candles: { sv: 'Advents\u00adljusstake', en: 'Advent candlestick' },
};

const ORDER = ['star5', 'tree', 'heart', 'star6', 'snowflake', 'ornament', 'gift', 'bell', 'star8', 'bethlehem', 'crystal', 'snowflake2', 'window', 'window9', 'cottage', 'pxheart', 'pxflake'];
const COMPLEX_ORDER = ['godjul', 'gingerbread', 'house', 'tiers', 'candles'];

type RawSchematic = SchematicData & { id: string; rings: Poly[]; cut: Cut };

export const SHAPES: ShapeDef[] = (data as unknown as Omit<ShapeDef, 'name'>[])
  .map((d) => ({ ...d, name: NAMES[d.id] ?? { sv: d.id, en: d.id } }))
  .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

export const COMPLEX_SHAPES: ShapeDef[] = (schematic as unknown as RawSchematic[])
  .map((d) => ({
    id: d.id,
    name: NAMES[d.id] ?? { sv: d.id, en: d.id },
    rings: d.rings,
    folds: [{ line: { n: [0, 1] as V2, c: 0 } }],
    cut: d.cut,
    schematic: { pieces: d.pieces, mats: d.mats, levels: d.levels, creases: d.creases },
  }))
  .sort((a, b) => COMPLEX_ORDER.indexOf(a.id) - COMPLEX_ORDER.indexOf(b.id));

/** De svårare formerna visas inte förrän hopvikningen håller ihop som ett ark (Frode 2026-12-14). */
export const SHOW_COMPLEX = false;
/** Bokstäver som går att vika med enkla vikningar. */
export const LETTERS: (ShapeDef & { char: string })[] = (letters as unknown as (Omit<ShapeDef, 'name'> & { char: string })[]).map((d) => ({
  ...d,
  name: { sv: `Bokstaven ${d.char}`, en: `Letter ${d.char}` },
}));
export const ALL_SHAPES: ShapeDef[] = [...SHAPES, ...LETTERS, ...(SHOW_COMPLEX ? COMPLEX_SHAPES : [])];

/** Avstånd mellan lagren i den schematiska bunten, i papperstjocklekar. */
const LEVEL_STEP = 0.35;

const buildSchematic = (def: ShapeDef, sc: SchematicData): ShapeModel => {
  const groups = sc.mats.length;
  // Per grupp: åt vilket håll ytan vänds upp, och hur mycket den måste lyftas för att inte gå genom bordet.
  const sign: number[] = [];
  const lift: number[] = new Array(groups).fill(0.12);
  sc.mats.forEach((M, e) => {
    const m = apply(invert(M), [0, 0]);
    const { n, c } = glideAxis(M);
    const s = n[0] * m[0] + n[1] * m[1] - c;
    sign[e] = s < 0 ? -1 : 1;
  });
  for (const p of sc.pieces) {
    const M = sc.mats[p.e];
    if (M[0] * M[4] - M[1] * M[3] > 0) continue;
    const { n, c } = glideAxis(M);
    for (const q of p.poly) lift[p.e] = Math.max(lift[p.e], -sign[p.e] * (n[0] * q[0] + n[1] * q[1] - c) + 0.06);
  }
  const pieces: Piece[] = sc.pieces.map((p) => ({
    poly: p.poly,
    inside: p.inside,
    hist: [
      { M: I, layer: 0, level: 0 },
      { M: sc.mats[p.e], layer: sc.levels[p.e], level: sc.levels[p.e] * LEVEL_STEP },
    ],
    collapse: { group: p.e, groups, sign: sign[p.e], lift: lift[p.e] },
  }));
  return {
    def,
    folds: def.folds,
    faces: pieces,
    pieces,
    creases: sc.creases.map((c) => ({ ...c, step: 0 })),
    cut: def.cut,
    cutLine: lineThrough(def.cut.a, def.cut.b),
  };
};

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
  if (def.schematic) return buildSchematic(def, def.schematic);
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
