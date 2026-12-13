import * as THREE from 'three';
import type { Player } from './scene/player';
import type { Stage } from './scene/stage';
import type { ShapeModel } from './shapes';
import { foldedPoly, cutPreimage } from './geom/fold';
import { getLang, t } from './i18n';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Mallen: kvadraten med alla veck och klippets förbild. */
export const templateSvg = (m: ShapeModel, size = 520) => {
  const P = (p: [number, number]) => `${(((p[0] + 1) / 2) * size).toFixed(1)},${(((1 - p[1]) / 2) * size).toFixed(1)}`;
  const shape = m.def.rings.map((r) => 'M' + r.map(P).join('L') + 'Z').join('');
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 ${size + 12} ${size + 12}" class="tpl">`;
  s += `<rect x="0" y="0" width="${size}" height="${size}" fill="#fff" stroke="#222" stroke-width="1.5"/>`;
  s += `<path d="${shape}" fill="#c0392b" fill-opacity="0.08" fill-rule="evenodd"/>`;
  for (const c of m.creases) {
    const [x1, y1] = P(c.a).split(','),
      [x2, y2] = P(c.b).split(',');
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c.valley ? '#2563eb' : '#dc2626'}" stroke-width="1.1" stroke-dasharray="${c.valley ? '7 4' : '10 3 2 3'}"/>`;
  }
  for (const [a, b] of cutPreimage(m.faces, m.cut)) {
    const [x1, y1] = P(a).split(','),
      [x2, y2] = P(b).split(',');
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#7f1d1d" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  return s + '</svg>';
};

/** Renderar stegbilder ovanifrån direkt ur 3D-scenen. */
const stepImages = (stage: Stage, player: Player, m: ShapeModel) => {
  const n = m.folds.length;
  const saved = player.time;
  const imgs: string[] = [];
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
  for (let s = 0; s <= n + 2; s++) {
    if (s === n + 1) continue; // efter klippet visas inte separat
    player.goToStop(s);
    const k = Math.min(s, n);
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    const faces = s === n + 2 ? m.pieces.filter((p) => p.inside) : m.faces;
    const kk = s === n + 2 ? 0 : k;
    for (const f of faces)
      for (const q of foldedPoly(f, kk)) {
        x0 = Math.min(x0, q[0]);
        x1 = Math.max(x1, q[0]);
        y0 = Math.min(y0, q[1]);
        y1 = Math.max(y1, q[1]);
      }
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    const r = Math.max(x1 - x0, y1 - y0) / 2 + 0.25;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.position.set(cx, 6, -cy);
    cam.up.set(0, 0, -1);
    cam.lookAt(cx, 0, -cy);
    cam.updateProjectionMatrix();
    imgs.push(stage.snapshot(cam, 420, 420, [player.scissors.root]));
  }
  player.setTime(saved);
  return imgs;
};

export const openDiy = (stage: Stage, player: Player, m: ShapeModel) => {
  const name = m.def.name[getLang()];
  const host = document.getElementById('diy')!;
  host.innerHTML = `<div class="diy-bar"><button class="btn" data-a="print">${esc(t('print'))}</button><button class="btn ghost" data-a="close">${esc(t('close'))}</button></div><div class="sheet"><p class="muted">${esc(t('preparing'))}</p></div>`;
  host.hidden = false;
  document.body.classList.add('diy-open');
  host.querySelector('[data-a=close]')!.addEventListener('click', () => {
    host.hidden = true;
    document.body.classList.remove('diy-open');
  });
  host.querySelector('[data-a=print]')!.addEventListener('click', () => {
    try {
      window.print();
    } catch {
      /* utskrift kan vara blockerad i inbäddade vyer */
    }
  });
  // Låt "förbereder" synas en bildruta innan renderingen
  requestAnimationFrame(() =>
    setTimeout(() => {
      const imgs = stepImages(stage, player, m);
      const n = m.folds.length;
      let steps = '';
      for (let k = 0; k < n; k++)
        steps += `<figure class="step"><img src="${imgs[k]}" alt=""><figcaption><b>${esc(t('diyStep', { k: k + 1 }))}.</b> ${esc(k === 0 ? t('diyFirstText') : t('diyFoldText'))}</figcaption></figure>`;
      steps += `<figure class="step"><img src="${imgs[n]}" alt=""><figcaption><b>${esc(t('diyStep', { k: n + 1 }))}.</b> ${esc(t('diyCutText'))}</figcaption></figure>`;
      steps += `<figure class="step"><img src="${imgs[n + 1]}" alt=""><figcaption><b>${esc(t('diyStep', { k: n + 2 }))}.</b> ${esc(t('diyUnfoldText'))}</figcaption></figure>`;
      host.querySelector('.sheet')!.innerHTML = `
        <header><h1>${esc(t('diyTitle', { name }))}</h1><p>${esc(t('diyIntro'))}</p></header>
        <section class="steps">${steps}</section>
        <section class="template"><h2>${esc(t('diyTemplate'))}</h2><p class="muted">${esc(t('diyTemplateText'))}</p>${templateSvg(m)}</section>
        <footer class="muted">fold-and-cut.promptedwisdom.com</footer>`;
    }, 30),
  );
};
