import * as THREE from 'three';
import type { Crease } from '../geom/fold';

// Enkel deterministisk slump så att texturerna ser likadana ut varje gång.
export const rng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/** Värdebrus (smooth value noise) för fibrer och ådring. */
const makeNoise = (seed: number, size = 256) => {
  const r = rng(seed);
  const g = new Float32Array(size * size).map(() => r());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    const xf = s(x - xi),
      yf = s(y - yi);
    const at = (i: number, j: number) => g[((j & (size - 1)) * size + (i & (size - 1))) | 0];
    const a = at(xi, yi),
      b = at(xi + 1, yi),
      c = at(xi, yi + 1),
      d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
};

const fbm = (n: (x: number, y: number) => number, x: number, y: number, oct = 4) => {
  let v = 0,
    a = 0.5,
    f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * n(x * f, y * f);
    a *= 0.5;
    f *= 2;
  }
  return v;
};

/** Papperets fiberstruktur som gråskala (används som höjd för normalkarta och för färgvariation). */
let fiberCache: ImageData | null = null;
const fiberField = (size: number) => {
  if (fiberCache && fiberCache.width === size) return fiberCache;
  const c = canvas(size);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const n = makeNoise(7);
  const r = rng(11);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = 0.5 + 0.35 * (fbm(n, x / 18, y / 18, 3) - 0.5) + 0.12 * (r() - 0.5);
      const i = (y * size + x) * 4;
      const b = Math.max(0, Math.min(255, v * 255));
      img.data[i] = img.data[i + 1] = img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  // Korta fibrer
  const fc = canvas(size);
  const fx = fc.getContext('2d')!;
  fx.putImageData(img, 0, 0);
  fx.globalAlpha = 0.07;
  for (let k = 0; k < size * 3; k++) {
    const x = r() * size,
      y = r() * size,
      a = r() * Math.PI,
      l = 4 + r() * 14;
    fx.strokeStyle = r() > 0.5 ? '#fff' : '#000';
    fx.lineWidth = 0.6;
    fx.beginPath();
    fx.moveTo(x, y);
    fx.quadraticCurveTo(x + Math.cos(a + 0.4) * l * 0.5, y + Math.sin(a + 0.4) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    fx.stroke();
  }
  fiberCache = fx.getImageData(0, 0, size, size);
  return fiberCache;
};

/** Normalkarta ur fiberfältet. */
export const paperNormalMap = (size = 512) => {
  const f = fiberField(size);
  const c = canvas(size);
  const ctx = c.getContext('2d')!;
  const out = ctx.createImageData(size, size);
  const h = (x: number, y: number) => f.data[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  const k = 2.2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * k;
      const dy = (h(x, y + 1) - h(x, y - 1)) * k;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      out.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
};

export interface PaperSideStyle {
  color: string;
  /** 0..1, hur mycket fiberstrukturen syns i färgen. */
  grain: number;
  /** Valfri dekor, t.ex. guldglitter. */
  sparkle?: number;
}

/**
 * Ritar en sida av pappret: färg, fibrer och de veck som redan gjorts.
 * Texturens koordinater är papperets ursprungliga koordinater (-1..1).
 */
export class PaperSideTexture {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private base: HTMLCanvasElement;
  constructor(
    private style: PaperSideStyle,
    private front: boolean,
    private size = 1024,
  ) {
    this.canvas = canvas(size);
    this.base = canvas(size);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.drawBase();
    this.draw([]);
  }

  setStyle(s: PaperSideStyle) {
    this.style = s;
    this.drawBase();
  }

  private drawBase() {
    const S = this.size;
    const ctx = this.base.getContext('2d')!;
    ctx.fillStyle = this.style.color;
    ctx.fillRect(0, 0, S, S);
    const f = fiberField(256);
    const tile = canvas(256);
    tile.getContext('2d')!.putImageData(f, 0, 0);
    ctx.globalAlpha = this.style.grain;
    ctx.globalCompositeOperation = 'overlay';
    for (let y = 0; y < S; y += 256) for (let x = 0; x < S; x += 256) ctx.drawImage(tile, x, y);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (this.style.sparkle) {
      const r = rng(5);
      for (let i = 0; i < S * 6 * this.style.sparkle; i++) {
        ctx.fillStyle = `rgba(255,${230 + r() * 25},${170 + r() * 60},${0.25 + r() * 0.5})`;
        const s = 0.6 + r() * 1.4;
        ctx.fillRect(r() * S, r() * S, s, s);
      }
    }
  }

  /** Rita om med vecken som hittills är gjorda. */
  draw(creases: Crease[]) {
    const S = this.size;
    const ctx = this.canvas.getContext('2d')!;
    ctx.globalAlpha = 1;
    ctx.drawImage(this.base, 0, 0);
    const P = (p: [number, number]) => [((p[0] + 1) / 2) * S, ((1 - p[1]) / 2) * S] as const;
    for (const c of creases) {
      const valley = this.front ? c.valley : !c.valley;
      const [ax, ay] = P(c.a),
        [bx, by] = P(c.b);
      const dx = bx - ax,
        dy = by - ay;
      const L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L,
        ny = dx / L;
      // Ett veck är en smal ås eller dal: en mörk och en ljus kant.
      const line = (ox: number, oy: number, col: string, w: number) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(ax + ox, ay + oy);
        ctx.lineTo(bx + ox, by + oy);
        ctx.stroke();
      };
      const o = 1.1;
      const s = valley ? 1 : -1;
      line(nx * o * s, ny * o * s, 'rgba(0,0,0,0.20)', 1.6);
      line(-nx * o * s, -ny * o * s, 'rgba(255,255,255,0.28)', 1.4);
      line(0, 0, 'rgba(0,0,0,0.10)', 0.8);
    }
    this.texture.needsUpdate = true;
  }
}

/** Träbordsskiva. */
export const woodTexture = (tone: { a: string; b: string; c: string }, seed = 3, size = 1024) => {
  const c = canvas(size);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const n = makeNoise(seed);
  const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const A = hex(tone.a),
    B = hex(tone.b),
    C = hex(tone.c);
  const plank = size / 4;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const p = Math.floor(y / plank);
      const yy = y + p * 97;
      const warp = fbm(n, x / 260 + p * 7, yy / 70, 3) * 6;
      const ring = Math.sin((yy / 16 + warp) * 0.9 + Math.sin(x / 210 + p) * 1.2);
      const t = 0.5 + 0.5 * ring * (0.55 + 0.45 * fbm(n, x / 120 + p * 3, yy / 30, 2));
      const grain = fbm(n, x / 2 + p * 13, yy / 60, 2);
      let r = A[0] + (B[0] - A[0]) * t,
        g = A[1] + (B[1] - A[1]) * t,
        b = A[2] + (B[2] - A[2]) * t;
      const m = 0.5 * (grain - 0.5);
      r += (C[0] - r) * m;
      g += (C[1] - g) * m;
      b += (C[2] - b) * m;
      // Fog mellan plankor
      const fy = y % plank;
      const seam = fy < 2 || fy > plank - 2 ? 0.55 : 1;
      const i = (y * size + x) * 4;
      img.data[i] = r * seam;
      img.data[i + 1] = g * seam;
      img.data[i + 2] = b * seam;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};

/** Linneduk. */
export const linenTexture = (color: string, size = 512) => {
  const c = canvas(size);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  const r = rng(9);
  for (let i = 0; i < size; i += 2) {
    ctx.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.05})`;
    ctx.fillRect(0, i, size, 1);
    ctx.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.05})`;
    ctx.fillRect(i, 0, 1, size);
  }
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = `rgba(0,0,0,${r() * 0.05})`;
    ctx.fillRect(r() * size, r() * size, 1 + r() * 8, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

/** Mjuk rund sprite för snö och ljusprickar. */
export const softDot = (size = 64, hard = 0.0) => {
  const c = canvas(size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(Math.max(0.01, hard), 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Streckad linje som textur. */
export const dashTexture = () => {
  const c = canvas(64, 8);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 38, 8);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
};
