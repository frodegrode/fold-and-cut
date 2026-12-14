import * as THREE from 'three';
import { type V2, apply, dot, len, lineThroughPoly, sub, area, centroid, sideOf } from '../geom/math';
import { type Face, type Piece, foldedPoly, movesAt } from '../geom/fold';
import type { ShapeModel } from '../shapes';
import { PaperGroup, THICK, type Phase, foldEase } from './paper';
import { PaperSideTexture, dashTexture, paperNormalMap } from './textures';
import { Scissors } from './scissors';
import type { Stage } from './stage';
import type { PaperChoice } from '../themes';
import type { Sound } from '../audio';

interface Segment {
  kind: 'fold' | 'cut' | 'drop' | 'unfold';
  k: number;
  t0: number;
  dur: number;
}

const DUR = { fold: 1.55, cut: 2.8, drop: 1.3, unfold: 0.95 };

/** Spelar upp vikningar, klipp och uppveckling för en form. */
export class Player {
  readonly root = new THREE.Group();
  private inside!: PaperGroup;
  private scrap!: PaperGroup;
  private frontTex: PaperSideTexture;
  private backTex: PaperSideTexture;
  private normal = paperNormalMap();
  private matFront: THREE.MeshPhysicalMaterial;
  private matBack: THREE.MeshPhysicalMaterial;
  private scrapFront: THREE.MeshPhysicalMaterial;
  private scrapBack: THREE.MeshPhysicalMaterial;
  private segs: Segment[] = [];
  readonly stops: number[] = [];
  private t = 0;
  private target = 0;
  private playing = false;
  private model!: ShapeModel;
  private creaseCount = -1;
  readonly scissors: Scissors;
  private foldLine: THREE.Mesh;
  private arrow: THREE.Group;
  private cutLine: THREE.Mesh;
  private cutPreview: THREE.Mesh;
  private lineShadow: THREE.Mesh;
  private lift = 0;
  private dash = dashTexture();
  private scrapDir = new Map<Piece, THREE.Vector3>();
  onStop?: (stop: number) => void;
  private lastSnip = 0;

  constructor(
    private stage: Stage,
    paper: PaperChoice,
    scissorsColor: string,
    private sound: Sound,
  ) {
    this.frontTex = new PaperSideTexture({ color: paper.front, grain: 0.18, sparkle: paper.sparkle }, true);
    this.backTex = new PaperSideTexture({ color: paper.back, grain: 0.22 }, false);
    const mk = (tex: THREE.Texture, side: THREE.Side, p: PaperChoice, front: boolean) =>
      new THREE.MeshPhysicalMaterial({
        map: tex,
        normalMap: this.normal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: front ? p.roughness : 0.8,
        metalness: front ? (p.metal ?? 0) : 0,
        sheen: front ? (p.sheen ?? 0) : 0.2,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color('#ffffff'),
        side,
      });
    this.matFront = mk(this.frontTex.texture, THREE.FrontSide, paper, true);
    this.matBack = mk(this.backTex.texture, THREE.BackSide, paper, false);
    this.scrapFront = this.matFront.clone();
    this.scrapBack = this.matBack.clone();
    this.scissors = new Scissors(scissorsColor);
    this.stage.scene.add(this.root, this.scissors.root);

    const lineMat = (color: string, opacity: number, dashed: boolean) =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, map: dashed ? this.dash : null, polygonOffset: true, polygonOffsetFactor: -4 });
    this.foldLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), lineMat('#ffffff', 0.95, true));
    this.cutLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), lineMat('#ff2d2d', 0.95, false));
    this.cutPreview = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), lineMat('#ff3b30', 0.95, true));
    // Mörk skugglinje under strecken så att de syns även på vitt papper
    this.lineShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), lineMat('#140c07', 0.55, false));
    this.lineShadow.renderOrder = 1;
    this.foldLine.renderOrder = this.cutPreview.renderOrder = this.cutLine.renderOrder = 2;
    this.arrow = new THREE.Group();
    this.root.add(this.lineShadow, this.foldLine, this.cutLine, this.cutPreview, this.arrow);
  }

  setPaper(p: PaperChoice) {
    this.frontTex.setStyle({ color: p.front, grain: 0.18, sparkle: p.sparkle });
    this.backTex.setStyle({ color: p.back, grain: 0.22 });
    for (const m of [this.matFront, this.scrapFront]) {
      m.roughness = p.roughness;
      m.metalness = p.metal ?? 0;
      m.sheen = p.sheen ?? 0;
    }
    this.creaseCount = -1;
    this.refreshCreases();
  }

  setScissorsColor(c: string) {
    this.stage.scene.remove(this.scissors.root);
    (this as { scissors: Scissors }).scissors = new Scissors(c);
    this.stage.scene.add(this.scissors.root);
  }

  load(model: ShapeModel) {
    this.model = model;
    for (const g of [this.inside, this.scrap]) {
      if (!g) continue;
      this.root.remove(g.front, g.back);
      g.dispose();
    }
    this.inside = new PaperGroup(
      model.pieces.filter((p) => p.inside),
      this.matFront,
      this.matBack,
    );
    this.scrap = new PaperGroup(
      model.pieces.filter((p) => !p.inside),
      this.scrapFront,
      this.scrapBack,
    );
    this.root.add(this.inside.front, this.inside.back, this.scrap.front, this.scrap.back);
    // Tidslinje
    const n = model.folds.length;
    this.segs = [];
    let t = 0;
    const schematic = !!model.def.schematic;
    const push = (kind: Segment['kind'], k: number) => {
      const dur = schematic && kind === 'fold' ? 6 : schematic && kind === 'unfold' ? 4.2 : DUR[kind];
      this.segs.push({ kind, k, t0: t, dur });
      t += dur;
    };
    this.stops.length = 0;
    this.stops.push(0);
    for (let k = 0; k < n; k++) {
      push('fold', k);
      this.stops.push(t);
    }
    push('cut', 0);
    push('drop', 0);
    this.stops.push(t);
    for (let k = n - 1; k >= 0; k--) push('unfold', k);
    this.stops.push(t);
    // Spillbitarna glider bort från bunten
    const c = this.stackCenter(n);
    this.scrapDir.clear();
    for (const p of model.pieces)
      if (!p.inside) {
        const q = apply(p.hist[n].M, centroid(p.poly));
        const side = sideOf(model.cutLine, q) > 0 ? 1 : -1;
        const v = new THREE.Vector3(model.cutLine.n[0] * side, 0, -model.cutLine.n[1] * side);
        const away = new THREE.Vector3(q[0] - c[0], 0, -(q[1] - c[1]));
        v.addScaledVector(away, 0.6).normalize();
        this.scrapDir.set(p, v);
      }
    this.t = this.target = 0;
    this.playing = false;
    this.creaseCount = -1;
    this.render(true);
  }

  get stopIndex() {
    let i = 0;
    for (let s = 0; s < this.stops.length; s++) if (this.t >= this.stops[s] - 1e-6) i = s;
    return i;
  }

  /** Stoppet som animeringen är på väg till (eller står vid). */
  get targetStop() {
    let i = 0;
    for (let s = 0; s < this.stops.length; s++) if (this.target >= this.stops[s] - 1e-6) i = s;
    return i;
  }

  get atStop() {
    return this.stops.some((s) => Math.abs(s - this.t) < 1e-6);
  }

  get total() {
    return this.stops[this.stops.length - 1];
  }

  get foldCount() {
    return this.model.folds.length;
  }

  isPlaying() {
    return this.playing || Math.abs(this.target - this.t) > 1e-6;
  }

  next() {
    const i = this.stops.findIndex((s) => s > this.target + 1e-6);
    if (i >= 0) {
      this.target = this.stops[i];
      this.playing = false;
    }
  }

  prev() {
    let i = -1;
    for (let s = 0; s < this.stops.length; s++) if (this.stops[s] < this.target - 1e-6) i = s;
    if (i >= 0) {
      // Bakåt hoppar direkt till föregående stopp (snabbt), som att bläddra.
      this.target = this.stops[i];
      this.t = Math.max(this.target, this.t);
      this.backwards = true;
      this.playing = false;
    }
  }
  private backwards = false;

  playAll() {
    if (this.t >= this.total - 1e-6) this.t = this.target = 0;
    this.target = this.total;
    this.playing = true;
  }

  pause() {
    const i = this.stops.findIndex((s) => s > this.t + 1e-6);
    this.target = i >= 0 ? this.stops[i] : this.total;
    this.playing = false;
  }

  restart() {
    this.t = this.target = 0;
    this.playing = false;
    this.backwards = false;
    this.render(true);
  }

  goToStop(i: number) {
    this.t = this.target = this.stops[i];
    this.render(true);
  }

  update(dt: number) {
    if (Math.abs(this.target - this.t) < 1e-9) return;
    const prevT = this.t;
    if (this.target > this.t) {
      this.t = Math.min(this.target, this.t + dt);
    } else {
      // Snabbare bakåt
      this.t = Math.max(this.target, this.t - dt * 3);
    }
    this.sounds(prevT, this.t);
    this.render(false);
    if (Math.abs(this.target - this.t) < 1e-9) {
      this.backwards = false;
      this.playing = false;
      this.onStop?.(this.stopIndex);
    }
  }

  private sounds(a: number, b: number) {
    if (b < a) return;
    for (const s of this.segs) {
      if (a <= s.t0 && b > s.t0) {
        if (s.kind === 'fold') this.sound.rustle(0.9, s.dur);
        if (s.kind === 'unfold') this.sound.rustle(0.5, s.dur);
      }
      if (s.kind === 'fold' && a < s.t0 + s.dur * 0.93 && b >= s.t0 + s.dur * 0.93) this.sound.crease();
    }
  }

  phaseAt(t: number): Phase {
    const ph = (s: Segment, p: number): Phase => {
      if (s.kind === 'fold') return { kind: 'fold', k: s.k, p };
      if (s.kind === 'unfold') return { kind: 'unfold', k: s.k, p };
      if (s.kind === 'cut') return { kind: 'cut', p };
      return { kind: 'drop', p };
    };
    for (const s of this.segs) if (t <= s.t0 + s.dur + 1e-9) return ph(s, Math.max(0, Math.min(1, (t - s.t0) / s.dur)));
    const last = this.segs[this.segs.length - 1];
    return last ? ph(last, 1) : { kind: 'flat' };
  }

  /** Centrum av bunten i vikta koordinater efter k vikningar. */
  private stackCenter(k: number): V2 {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const f of this.model.faces)
      for (const q of foldedPoly(f, k)) {
        x0 = Math.min(x0, q[0]);
        x1 = Math.max(x1, q[0]);
        y0 = Math.min(y0, q[1]);
        y1 = Math.max(y1, q[1]);
      }
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  }

  private stackTop(k: number) {
    let m = 0;
    for (const f of this.model.faces) m = Math.max(m, f.hist[k].level);
    return (m + 1) * THICK;
  }

  private refreshCreases() {
    const n = this.model.folds.length;
    const ph = this.phaseAt(this.t);
    let count = 0;
    if (ph.kind === 'fold') count = ph.k + (ph.p >= 0.98 ? 1 : 0);
    else if (ph.kind === 'flat') count = 0;
    else count = n;
    if (this.t >= this.total - 1e-6) count = n;
    // Schematiska former visar hela veckmönstret redan på det platta arket
    if (this.model.def.schematic) count = n;
    if (count === this.creaseCount) return;
    this.creaseCount = count;
    const cs = this.model.creases.filter((c) => c.step < count);
    this.frontTex.draw(cs);
    this.backTex.draw(cs);
  }

  /** Lägg en platt remsa längs ett segment i vikta koordinater. */
  private placeStrip(mesh: THREE.Mesh, a: V2, b: V2, h: number, width: number) {
    const L = len(sub(b, a));
    mesh.scale.set(L, width, 1);
    mesh.position.set((a[0] + b[0]) / 2, h, -(a[1] + b[1]) / 2);
    mesh.rotation.set(-Math.PI / 2, 0, Math.atan2(b[1] - a[1], b[0] - a[0]));
    const mat = mesh.material as THREE.MeshBasicMaterial;
    if (mat.map) {
      mat.map.repeat.set(L / 0.05, 1);
    }
  }

  /** Vecklinjens utsträckning över bunten i tillstånd k. */
  private lineOverStack(k: number, line: { n: V2; c: number }, faces: Face[]): [V2, V2] | null {
    const d: V2 = [-line.n[1], line.n[0]];
    let t0 = Infinity,
      t1 = -Infinity;
    let A: V2 | null = null;
    for (const f of faces) {
      let fp = foldedPoly(f, k);
      if (area(fp) < 0) fp = fp.slice().reverse();
      const s = lineThroughPoly(line, fp);
      if (!s) continue;
      for (const p of s) {
        const tt = dot(p, d);
        if (tt < t0) t0 = tt;
        if (tt > t1) t1 = tt;
      }
      A = s[0];
    }
    if (!A) return null;
    const base: V2 = [line.n[0] * line.c, line.n[1] * line.c];
    const P = (t: number): V2 => [base[0] + d[0] * t, base[1] + d[1] * t];
    return [P(t0 - 0.06), P(t1 + 0.06)];
  }

  private buildArrow(k: number) {
    this.arrow.clear();
    const m = this.model;
    const line = m.folds[k].line;
    const seg = this.lineOverStack(k, line, m.faces);
    if (!seg) return;
    // Var ligger tyngdpunkten av den del som ska vikas?
    let sx = 0,
      sy = 0,
      w = 0;
    for (const f of m.faces) {
      if (!movesAt(f, k)) continue;
      const fp = foldedPoly(f, k);
      const a = Math.abs(area(fp));
      const c = centroid(fp);
      sx += c[0] * a;
      sy += c[1] * a;
      w += a;
    }
    if (!w) return;
    const g: V2 = [sx / w, sy / w];
    const d = Math.max(0.12, Math.min(0.45, sideOf(line, g)));
    const foot: V2 = [g[0] - sideOf(line, g) * line.n[0], g[1] - sideOf(line, g) * line.n[1]];
    const h = this.stackTop(k);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 0.86;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d * 0.75;
      pts.push(new THREE.Vector3(foot[0] + line.n[0] * x, h + 0.02 + y, -(foot[1] + line.n[1] * x)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const edge = new THREE.MeshBasicMaterial({ color: '#140c07', side: THREE.BackSide, transparent: true, opacity: 0.7 });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.011, 8), mat);
    const tubeEdge = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.017, 8), edge);
    const tip = pts[pts.length - 1];
    const tan = curve.getTangent(1);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 16), mat);
    cone.position.copy(tip).addScaledVector(tan, 0.02);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    const coneEdge = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.11, 16), edge);
    coneEdge.position.copy(cone.position);
    coneEdge.quaternion.copy(cone.quaternion);
    this.arrow.add(tubeEdge, coneEdge, tube, cone);
  }

  private overlays(ph: Phase, atStop: boolean) {
    const m = this.model;
    const n = m.folds.length;
    this.foldLine.visible = false;
    this.lineShadow.visible = false;
    this.arrow.visible = false;
    this.cutLine.visible = false;
    this.cutPreview.visible = false;
    this.scissors.root.visible = false;
    const stop = this.stopIndex;
    if (atStop && stop < n && !m.def.schematic) {
      const seg = this.lineOverStack(stop, m.folds[stop].line, m.faces);
      if (seg) {
        this.placeStrip(this.foldLine, seg[0], seg[1], this.stackTop(stop) + 0.002, 0.014);
        this.placeStrip(this.lineShadow, seg[0], seg[1], this.stackTop(stop) + 0.0015, 0.03);
        this.foldLine.visible = this.lineShadow.visible = true;
        this.buildArrow(stop);
        this.arrow.visible = true;
      }
    }
    if (atStop && stop === n) {
      this.placeStrip(this.cutPreview, m.cut.a, m.cut.b, this.stackTop(n) + 0.003, 0.014);
      this.placeStrip(this.lineShadow, m.cut.a, m.cut.b, this.stackTop(n) + 0.0025, 0.03);
      this.cutPreview.visible = this.lineShadow.visible = true;
    }
    if (ph.kind === 'cut') {
      const p = Math.max(0, Math.min(1, (ph.p - 0.12) / 0.8));
      const e = p * p * (3 - 2 * p);
      const a = m.cut.a,
        b = m.cut.b;
      const cur: V2 = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      if (e > 0.001) {
        this.placeStrip(this.cutLine, a, cur, this.stackTop(n) + 0.003 + this.lift, 0.008);
        this.cutLine.visible = true;
      }
      // Saxen
      const s = this.scissors.root;
      s.visible = ph.p > 0.02 && ph.p < 0.98;
      const enter = Math.min(1, ph.p / 0.12);
      const leave = Math.max(0, (ph.p - 0.92) / 0.08);
      const dir = new THREE.Vector3(b[0] - a[0], 0, -(b[1] - a[1])).normalize();
      const h = this.stackTop(n) / 2 + this.lift;
      s.position.set(cur[0], h + (1 - enter) * 0.35 + leave * 0.35, -cur[1]);
      // Spetsen ligger i klippriktningen; skärpunkten en bit in på bladen
      s.position.addScaledVector(dir, -0.3);
      s.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      s.rotateX(-0.5);
      const snips = 7;
      const phase = (e * snips) % 1;
      this.scissors.setOpen(e >= 1 ? 0.1 : 0.5 + 0.5 * Math.cos(phase * Math.PI * 2));
      const snipIndex = Math.floor(e * snips);
      if (snipIndex !== this.lastSnip && e < 1) {
        this.lastSnip = snipIndex;
        this.sound.snip();
      }
    }
  }

  render(force: boolean) {
    if (!this.model) return;
    const ph = this.phaseAt(this.t);
    this.refreshCreases();
    const n = this.model.folds.length;
    const dropping = ph.kind === 'drop';
    const afterDrop = ph.kind === 'unfold' || this.t >= this.stops[n + 1] - 1e-6;
    // Den utklippta figuren lyfts lite medan spillet faller undan
    // Bunten lyfts från bordet medan den klipps, som när man håller den i handen
    const sm = (x: number) => {
      const c = Math.max(0, Math.min(1, x));
      return c * c * (3 - 2 * c);
    };
    const LIFT = 0.2;
    this.lift = ph.kind === 'cut' ? LIFT * sm(ph.p / 0.14) : dropping ? LIFT * (1 - sm(ph.p / 0.9)) : 0;
    let insideLift = this.lift;
    if (dropping) insideLift += Math.sin(Math.min(1, ph.p * 1.3) * Math.PI) * 0.03;
    this.inside.update(this.model.folds, ph.kind === 'drop' ? { kind: 'cut', p: 1 } : ph, (_, o) => o.set(0, insideLift, 0));
    const showScrap = !afterDrop || (dropping && ph.p < 1);
    this.scrap.front.visible = this.scrap.back.visible = showScrap && !afterDrop;
    if (showScrap && !afterDrop) {
      const p = dropping ? foldEase(ph.p) : 0;
      this.scrap.update(this.model.folds, dropping ? { kind: 'cut', p: 1 } : ph, (pc, o) => {
        const v = this.scrapDir.get(pc);
        o.set(0, this.lift, 0);
        if (!v || !dropping) return;
        o.copy(v).multiplyScalar(p * 0.9);
        o.y = Math.max(0, LIFT * (1 - p * 1.6)) + Math.sin(p * Math.PI) * 0.04;
      });
      const transparent = dropping;
      for (const mm of [this.scrapFront, this.scrapBack]) {
        if (mm.transparent !== transparent) {
          mm.transparent = transparent;
          mm.needsUpdate = true;
        }
        mm.opacity = dropping ? 1 - Math.max(0, (ph.p - 0.35) / 0.65) : 1;
      }
    }
    this.overlays(ph, this.atStop && !this.isPlayingForward());
    // Kamera
    const g = this.inside.geometry;
    g.computeBoundingBox();
    const box = g.boundingBox!.clone();
    if (showScrap && !afterDrop && !dropping) {
      this.scrap.geometry.computeBoundingBox();
      box.union(this.scrap.geometry.boundingBox!);
    }
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(0.45, Math.hypot(size.x, size.z) / 2);
    const final = this.t >= this.total - 1e-6 || (ph.kind === 'unfold' && ph.k === 0 && ph.p > 0.6);
    if (final) c.z += r * 0.04;
    this.stage.frame(c, final ? r * 1.3 : r * 1.2, final);
    void force;
  }

  private isPlayingForward() {
    return this.playing && this.target > this.t + 1e-6;
  }

  /** Ställ in ett stopp och returnera dess fas (används när Gör själv-bladet renderas). */
  setTime(t: number) {
    this.t = this.target = t;
    this.render(true);
  }

  get time() {
    return this.t;
  }
}
