import { store } from './store';
export type Lang = 'sv' | 'en';

const S = {
  title: { sv: 'Vik och klipp', en: 'Fold and cut' },
  tagline: {
    sv: 'Vik ett papper, klipp en enda rak linje och veckla ut.',
    en: 'Fold a sheet, make one straight cut, unfold.',
  },
  shapes: { sv: 'Former', en: 'Shapes' },
  christmas: { sv: 'Julformer', en: 'Christmas shapes' },
  prev: { sv: 'Föregående', en: 'Back' },
  next: { sv: 'Nästa', en: 'Next' },
  playAll: { sv: 'Spela allt', en: 'Play all' },
  pause: { sv: 'Paus', en: 'Pause' },
  restart: { sv: 'Börja om', en: 'Start over' },
  stepStart: { sv: 'Ett platt ark', en: 'A flat sheet' },
  stepFold: { sv: 'Veck {k} av {n}', en: 'Fold {k} of {n}' },
  stepCut: { sv: 'Ett rakt klipp', en: 'One straight cut' },
  stepDone: { sv: 'Utvecklad', en: 'Unfolded' },
  hintStart: {
    sv: 'Lägg arket med färgsidan upp. Den streckade linjen visar första vecket.',
    en: 'Place the sheet colour side up. The dashed line shows the first fold.',
  },
  hintFold: {
    sv: 'Vik längs den streckade linjen, i pilens riktning.',
    en: 'Fold along the dashed line, the way the arrow points.',
  },
  hintBeforeCut: {
    sv: 'Alla kanter på figuren ligger nu på en och samma linje. Dags att klippa.',
    en: 'Every edge of the shape now lies on one single line. Time to cut.',
  },
  hintCut: {
    sv: 'Ett enda rakt klipp genom alla lager.',
    en: 'One straight cut through every layer.',
  },
  hintDone: {
    sv: '{name} – av {n} veck och ett enda rakt klipp.',
    en: '{name} – from {n} folds and one straight cut.',
  },
  unfold: { sv: 'Veckla ut', en: 'Unfold' },
  letters: { sv: 'Bokstäver', en: 'Letters' },
  foldUp: { sv: 'Vik ihop', en: 'Fold up' },
  complexShapes: { sv: 'Svårare (schematiskt)', en: 'Harder (schematic)' },
  schematicBadge: { sv: 'Schematisk hopvikning', en: 'Schematic folding' },
  schematicNote: {
    sv: 'De här formerna behöver det allmänna veckmönstret. Vecken är riktiga, men hopvikningen visas förenklad.',
    en: 'These shapes need the general crease pattern. The creases are real, but the folding is shown simplified.',
  },
  stepPattern: { sv: 'Veckmönstret', en: 'The crease pattern' },
  stepCollapsed: { sv: 'Hopvikt', en: 'Folded up' },
  hintPattern: {
    sv: 'Linjerna är veckmönstret enligt fold-and-cut-satsen. Hopvikningen visas schematiskt: varje del glider till sin plats, inte som riktigt papper.',
    en: 'The lines are the crease pattern from the fold-and-cut theorem. The folding is shown schematically: each part glides into place, unlike real paper.',
  },
  hintDoneSchematic: {
    sv: '{name} – ur ett enda rakt klipp. Att vika det här för hand kräver mycket tålamod.',
    en: '{name} – from one straight cut. Folding this by hand takes a lot of patience.',
  },
  cut: { sv: 'Klipp', en: 'Cut' },
  theme: { sv: 'Tema', en: 'Theme' },
  paper: { sv: 'Papper', en: 'Paper' },
  sound: { sv: 'Ljud', en: 'Sound' },
  soundOn: { sv: 'Ljud på', en: 'Sound on' },
  soundOff: { sv: 'Ljud av', en: 'Sound off' },
  language: { sv: 'Språk', en: 'Language' },
  diy: { sv: 'Gör själv', en: 'Make it yourself' },
  diyTitle: { sv: 'Gör själv: {name}', en: 'Make it yourself: {name}' },
  diyIntro: {
    sv: 'Du behöver ett kvadratiskt papper (gärna tunt, t.ex. origamipapper 15×15 cm) och en sax. Följ stegen, klipp en gång och veckla ut.',
    en: 'You need a square sheet of thin paper (origami paper, 15×15 cm, works well) and scissors. Follow the steps, cut once and unfold.',
  },
  diyTemplate: { sv: 'Mall', en: 'Template' },
  diyTemplateText: {
    sv: 'Skriv ut och klipp ut kvadraten, eller rita av vecken på ditt eget papper. Blått streck = dalveck, rött streck-prick = bergveck, tjock linje = klipp.',
    en: 'Print and cut out the square, or copy the creases onto your own sheet. Blue dashes = valley fold, red dash-dot = mountain fold, thick line = cut.',
  },
  diyStep: { sv: 'Steg {k}', en: 'Step {k}' },
  diyFoldText: {
    sv: 'Vik längs den streckade linjen, i pilens riktning. Pressa vecket ordentligt.',
    en: 'Fold along the dashed line, the way the arrow points. Crease firmly.',
  },
  diyFirstText: {
    sv: 'Lägg pappret med färgsidan upp, vänt som på bilden. Vik längs den streckade linjen, i pilens riktning.',
    en: 'Place the paper colour side up, turned as in the picture. Fold along the dashed line, the way the arrow points.',
  },
  diyCutText: {
    sv: 'Håll ihop bunten och klipp rakt längs den röda linjen genom alla lager.',
    en: 'Hold the stack together and cut straight along the red line through all layers.',
  },
  diyUnfoldText: { sv: 'Veckla försiktigt ut. Klart!', en: 'Unfold carefully. Done!' },
  print: { sv: 'Skriv ut eller spara som PDF', en: 'Print or save as PDF' },
  close: { sv: 'Stäng', en: 'Close' },
  preparing: { sv: 'Förbereder bladet …', en: 'Preparing the sheet …' },
  about: { sv: 'Om', en: 'About' },
  aboutText: {
    sv: 'Fold-and-cut-satsen (Demaine, Demaine och Lubiw 1998) säger att varje figur med raka kanter kan klippas ut med ett enda rakt klipp, om pappret först viks rätt. Julformerna här viks med enkla vikningar, där hela bunten viks längs en linje, så att du kan göra dem själv. De svårare formerna använder det allmänna veckmönstret (rakt skelett och vinkelräta veck); där visas hopvikningen schematiskt.',
    en: 'The fold-and-cut theorem (Demaine, Demaine and Lubiw 1998) says every straight-edged shape can be cut out with one straight cut, if the paper is folded right first. The Christmas shapes here use simple folds, where the whole stack folds along one line, so you can make them yourself. The harder shapes use the general crease pattern (straight skeleton and perpendicular folds); their folding is shown schematically.',
  },
  folds: { sv: 'veck', en: 'folds' },
  themes: {
    sv: { jul: 'Jul', klassisk: 'Klassisk', nordisk: 'Nordisk', kvall: 'Kväll' },
    en: { jul: 'Christmas', klassisk: 'Classic', nordisk: 'Nordic', kvall: 'Evening' },
  },
} as const;

type Key = Exclude<keyof typeof S, 'themes'>;

let lang: Lang = (() => {
  const saved = store.get('fc.lang');
  if (saved === 'sv' || saved === 'en') return saved;
  return navigator.language?.toLowerCase().startsWith('sv') || navigator.language?.toLowerCase().startsWith('nb') ? 'sv' : 'en';
})();

export const getLang = () => lang;
export const setLang = (l: Lang) => {
  lang = l;
  store.set('fc.lang', l);
  document.documentElement.lang = l;
};

export const t = (k: Key, vars: Record<string, string | number> = {}) => {
  let s: string = S[k][lang];
  for (const [a, b] of Object.entries(vars)) s = s.replace(`{${a}}`, String(b));
  return s;
};

export const themeName = (id: string) => (S.themes[lang] as Record<string, string>)[id] ?? id;
