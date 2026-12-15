import { store } from './store';
import './style.css';
import { Stage } from './scene/stage';
import { Player } from './scene/player';
import { SHAPES, COMPLEX_SHAPES, ALL_SHAPES, SHOW_COMPLEX, LETTERS, buildModel, type ShapeDef, type ShapeModel } from './shapes';
import { THEMES, defaultThemeId, type Theme } from './themes';
import { Sound } from './audio';
import { getLang, setLang, t, themeName, type Lang } from './i18n';
import { openDiy } from './diy';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

const hasWebGL = (() => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
})();
if (!hasWebGL) {
  document.body.innerHTML = `<div class="nogl"><h1>Vik och klipp</h1><p>${getLang() === 'sv' ? 'Den här sidan behöver WebGL för 3D-grafiken. Prova en annan webbläsare eller slå på hårdvaruacceleration.' : 'This page needs WebGL for its 3D graphics. Try another browser or turn on hardware acceleration.'}</p></div>`;
  throw new Error('WebGL saknas');
}
const stage = new Stage($('#scene'));
const sound = new Sound();
let theme: Theme = THEMES.find((th) => th.id === defaultThemeId())!;
let paperIdx = Math.max(0, theme.papers.findIndex((p) => p.id === store.get(`fc.paper.${theme.id}`)));
stage.applyTheme(theme);
const player = new Player(stage, theme.papers[paperIdx], theme.scissors, sound);

const params = new URLSearchParams(location.search);
let shape: ShapeDef = ALL_SHAPES.find((s) => s.id === params.get('form')) ?? SHAPES[0];
let model: ShapeModel = buildModel(shape);
player.load(model);

// ---------- Gränssnitt ----------

const shapeIcon = (s: ShapeDef) => {
  const d = s.rings.map((r) => 'M' + r.map((p) => `${(p[0] * 46 + 50).toFixed(1)},${(50 - p[1] * 46).toFixed(1)}`).join('L') + 'Z').join('');
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${d}" fill-rule="evenodd"/></svg>`;
};

const applyThemeVars = () => {
  const r = document.documentElement.style;
  r.setProperty('--accent', theme.ui.accent);
  r.setProperty('--panel', theme.ui.panel);
  r.setProperty('--text', theme.ui.text);
  r.setProperty('--muted', theme.ui.muted);
  document.body.dataset.theme = theme.id;
};

let lettersOpen = shape.id.startsWith('letter-');
const renderShapes = () => {
  const lang = getLang();
  const btn = (s: ShapeDef) =>
    `<button class="shape${s.id === shape.id ? ' on' : ''}" data-id="${s.id}" title="${s.name[lang]}">${shapeIcon(s)}<span>${s.name[lang]}</span></button>`;
  const letterBtn = (s: (typeof LETTERS)[number]) =>
    `<button class="shape letter${s.id === shape.id ? ' on' : ''}" data-id="${s.id}" title="${s.name[lang]}" aria-label="${s.name[lang]}">${shapeIcon(s)}</button>`;
  $('#shapes').innerHTML =
    SHAPES.map(btn).join('') +
    `<button class="shapes-sub toggle" id="letters-toggle" aria-expanded="${lettersOpen}">${t('letters')} ${lettersOpen ? '▾' : '▸'}</button>` +
    (lettersOpen ? `<div class="letters">${LETTERS.map(letterBtn).join('')}</div>` : '') + (SHOW_COMPLEX ? `<h3 class="shapes-sub" title="${t('schematicNote')}">${t('complexShapes')}</h3>` + COMPLEX_SHAPES.map(btn).join('') : '');
};

const renderSettings = () => {
  $('#theme').innerHTML = THEMES.map((th) => `<option value="${th.id}"${th.id === theme.id ? ' selected' : ''}>${themeName(th.id)}</option>`).join('');
  $('#papers').innerHTML = theme.papers
    .map((p, i) => `<button class="swatch${i === paperIdx ? ' on' : ''}" data-i="${i}" style="--c:${p.front};--b:${p.back}" aria-label="${p.id}"></button>`)
    .join('');
  $('#sound').textContent = sound.enabled ? t('soundOn') : t('soundOff');
  $('#sound').classList.toggle('on', sound.enabled);
  $('#lang').textContent = getLang() === 'sv' ? 'English' : 'Svenska';
};

const renderStatic = () => {
  document.title = `${t('title')} – fold and cut`;
  $('#title').textContent = t('title');
  $('#tagline').textContent = t('tagline');
  $('#shapes-h').textContent = t('christmas');
  $('#prev').textContent = t('prev');
  $('#diy-btn').textContent = t('diy');
  $('#about-btn').textContent = t('about');
  $('#about-text').textContent = t('aboutText');
  $('#theme-l').textContent = t('theme');
  $('#paper-l').textContent = t('paper');
  renderShapes();
  renderSettings();
  renderStep();
};

const renderStep = () => {
  const n = player.foldCount;
  const moving = player.isPlaying();
  const s = moving ? player.targetStop : player.stopIndex;
  let label = '';
  let hint = '';
  const sch = !!shape.schematic;
  document.body.classList.toggle('schematic', sch);
  $('#badge').textContent = t('schematicBadge');
  $('#badge').hidden = !sch;
  if (sch) {
    if (s === 0) {
      label = t('stepPattern');
      hint = t('hintPattern');
    } else if (s === 1) {
      label = t('stepCollapsed');
      hint = t('hintBeforeCut');
    } else if (s === 2) {
      label = t('stepCut');
      hint = t('hintCut');
    } else {
      label = t('stepDone');
      hint = t('hintDoneSchematic', { name: shape.name[getLang()] });
    }
  } else if (s === 0) {
    label = t('stepStart');
    hint = t('hintStart');
  } else if (s <= n) {
    label = t('stepFold', { k: s, n });
    hint = s === n ? t('hintBeforeCut') : t('hintFold');
  } else if (s === n + 1) {
    label = t('stepCut');
    hint = t('hintCut');
  } else {
    label = t('stepDone');
    hint = t('hintDone', { name: shape.name[getLang()], n });
  }
  $('#step').textContent = label;
  $('#hint').textContent = hint;
  const next = $('#next');
  next.textContent = sch && s === 0 ? t('foldUp') : s === n ? t('cut') : s === n + 1 ? t('unfold') : t('next');
  next.toggleAttribute('disabled', s >= n + 2 && !moving);
  $('#prev').toggleAttribute('disabled', s === 0 && !moving);
  $('#play').textContent = moving ? t('pause') : s >= n + 2 ? t('restart') : t('playAll');
  // Stegprickar
  $('#dots').innerHTML = player.stops.map((_, i) => `<i class="${i < s ? 'done' : i === s ? 'cur' : ''}${i > n ? ' x' : ''}"></i>`).join('');
};

const selectShape = (id: string) => {
  const s = ALL_SHAPES.find((x) => x.id === id);
  if (!s) return;
  shape = s;
  model = buildModel(shape);
  player.load(model);
  stage.resetUserCamera();
  const u = new URL(location.href);
  u.searchParams.set('form', id);
  history.replaceState(null, '', u);
  renderShapes();
  renderStep();
};

$('#shapes').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#letters-toggle')) {
    lettersOpen = !lettersOpen;
    renderShapes();
    // Visa bokstäverna direkt: på mobil ligger de till höger om knappen, på datorn under den
    if (lettersOpen) {
      const box = $('#shapes');
      const tg = $('#letters-toggle');
      const r = tg.getBoundingClientRect(), b = box.getBoundingClientRect();
      box.scrollTo({ left: box.scrollLeft + r.left - b.left - 8, top: box.scrollTop + r.top - b.top - 8, behavior: 'smooth' });
    }
    return;
  }
  const b = (e.target as HTMLElement).closest('.shape') as HTMLElement | null;
  if (b) selectShape(b.dataset.id!);
});
$('#next').addEventListener('click', () => {
  player.next();
  stage.resetUserCamera();
  renderStep();
});
$('#prev').addEventListener('click', () => {
  player.prev();
  renderStep();
});
$('#play').addEventListener('click', () => {
  if (player.isPlaying()) player.pause();
  else if (player.stopIndex >= player.stops.length - 1) player.restart();
  else player.playAll();
  stage.resetUserCamera();
  renderStep();
});
$('#theme').addEventListener('change', (e) => {
  theme = THEMES.find((th) => th.id === (e.target as HTMLSelectElement).value)!;
  store.set('fc.theme', theme.id);
  paperIdx = Math.max(0, theme.papers.findIndex((p) => p.id === store.get(`fc.paper.${theme.id}`)));
  stage.applyTheme(theme);
  player.setPaper(theme.papers[paperIdx]);
  player.setScissorsColor(theme.scissors);
  applyThemeVars();
  renderSettings();
});
$('#papers').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('.swatch') as HTMLElement | null;
  if (!b) return;
  paperIdx = +b.dataset.i!;
  store.set(`fc.paper.${theme.id}`, theme.papers[paperIdx].id);
  player.setPaper(theme.papers[paperIdx]);
  renderSettings();
});
$('#sound').addEventListener('click', () => {
  sound.setEnabled(!sound.enabled);
  renderSettings();
});
$('#lang').addEventListener('click', () => {
  setLang((getLang() === 'sv' ? 'en' : 'sv') as Lang);
  renderStatic();
});
$('#diy-btn').addEventListener('click', () => openDiy(stage, player, model));
$('#about-btn').addEventListener('click', () => {
  const a = $('#about');
  a.hidden = !a.hidden;
});
$('#settings-btn').addEventListener('click', () => document.body.classList.toggle('show-settings'));
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'SELECT') return;
  if (e.key === 'ArrowRight' || e.key === ' ') {
    e.preventDefault();
    $('#next').click();
  } else if (e.key === 'ArrowLeft') $('#prev').click();
});

player.onStop = () => renderStep();
let wasPlaying = false;
stage.tick((dt) => {
  player.update(dt);
  const p = player.isPlaying();
  if (p !== wasPlaying) {
    wasPlaying = p;
    renderStep();
  }
});

setLang(getLang());
applyThemeVars();
renderStatic();

// För tester och skärmbilder
(window as unknown as { fc: unknown }).fc = { player, stage, selectShape };
