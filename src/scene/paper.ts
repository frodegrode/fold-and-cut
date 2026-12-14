import * as THREE from 'three';
import { type V2, apply, sideOf, area, glideAxis } from '../geom/math';
import { type Piece, type FoldSpec, movesAt } from '../geom/fold';

/** Papperstjocklek i scenens enheter (arket är 2 enheter brett). */
export const THICK = 0.0032;

export type Phase =
  | { kind: 'fold'; k: number; p: number }
  | { kind: 'cut'; p: number }
  | { kind: 'drop'; p: number }
  | { kind: 'unfold'; k: number; p: number }
  | { kind: 'flat' };

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Vikning med lätt översväng när lagret landar. */
export const foldEase = (t: number) => easeInOut(Math.max(0, Math.min(1, t)));

interface Vtx {
  x: V2;
}

interface PieceMesh {
  piece: Piece;
  start: number;
  count: number;
  verts: V2[];
}

const triangulate = (poly: V2[], h: number) => {
  const P = area(poly) < 0 ? poly.slice().reverse() : poly;
  let maxEdge = 0;
  for (let i = 1; i + 1 < P.length; i++)
    for (const [a, b] of [
      [P[0], P[i]],
      [P[i], P[i + 1]],
      [P[0], P[i + 1]],
    ] as [V2, V2][])
      maxEdge = Math.max(maxEdge, Math.hypot(a[0] - b[0], a[1] - b[1]));
  const m = Math.max(1, Math.min(40, Math.ceil(maxEdge / h)));
  const verts: V2[] = [];
  const idx: number[] = [];
  const key = new Map<string, number>();
  const vid = (p: V2) => {
    const k = `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`;
    let i = key.get(k);
    if (i === undefined) {
      i = verts.length;
      verts.push(p);
      key.set(k, i);
    }
    return i;
  };
  for (let t = 1; t + 1 < P.length; t++) {
    const A = P[0],
      B = P[t],
      C = P[t + 1];
    const grid: number[][] = [];
    for (let i = 0; i <= m; i++) {
      grid[i] = [];
      for (let j = 0; j <= m - i; j++) {
        const u = i / m,
          v = j / m;
        grid[i][j] = vid([A[0] + (B[0] - A[0]) * u + (C[0] - A[0]) * v, A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * v]);
      }
    }
    for (let i = 0; i < m; i++)
      for (let j = 0; j < m - i; j++) {
        idx.push(grid[i][j], grid[i + 1][j], grid[i][j + 1]);
        if (j + 1 <= m - i - 1) idx.push(grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
      }
  }
  return { verts, idx };
};

/** En grupp papperbitar som ritas med framsida och baksida. */
export class PaperGroup {
  readonly geometry = new THREE.BufferGeometry();
  readonly front: THREE.Mesh;
  readonly back: THREE.Mesh;
  readonly pieces: PieceMesh[] = [];
  private pos: Float32Array;

  constructor(pieces: Piece[], frontMat: THREE.Material, backMat: THREE.Material, h = 0.045) {
    const allV: V2[] = [];
    const allI: number[] = [];
    for (const pc of pieces) {
      const { verts, idx } = triangulate(pc.poly, h);
      const start = allV.length;
      for (const v of verts) allV.push(v);
      for (const i of idx) allI.push(i + start);
      this.pieces.push({ piece: pc, start, count: verts.length, verts });
    }
    this.pos = new Float32Array(allV.length * 3);
    const uv = new Float32Array(allV.length * 2);
    allV.forEach((v, i) => {
      uv[i * 2] = (v[0] + 1) / 2;
      uv[i * 2 + 1] = (v[1] + 1) / 2;
    });
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geometry.setIndex(allI);
    this.front = new THREE.Mesh(this.geometry, frontMat);
    this.back = new THREE.Mesh(this.geometry, backMat);
    for (const m of [this.front, this.back]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    }
  }

  get count() {
    return this.pieces.length;
  }

  /** Placera alla hörn för en given fas. offset(piece) ger en extra förflyttning (t.ex. för spill som faller undan). */
  update(folds: FoldSpec[], phase: Phase, offset?: (pc: Piece, out: THREE.Vector3) => void) {
    const n = folds.length;
    const pos = this.pos;
    const tmp = new THREE.Vector3();
    const o = new THREE.Vector3();
    for (const pm of this.pieces) {
      const pc = pm.piece;
      o.set(0, 0, 0);
      if (offset) offset(pc, o);
      let mode: 'flat' | 'bend' | 'collapse' = 'flat';
      let k = 0;
      let p = 0;
      if (pc.collapse && (phase.kind === 'fold' || phase.kind === 'unfold')) {
        mode = 'collapse';
        p = phase.kind === 'fold' ? phase.p : 1 - phase.p;
      } else switch (phase.kind) {
        case 'fold':
          k = phase.k;
          if (movesAt(pc, k)) {
            mode = 'bend';
            p = phase.p;
          } else k = phase.k + 1;
          break;
        case 'unfold':
          k = phase.k;
          if (movesAt(pc, k)) {
            mode = 'bend';
            p = 1 - phase.p;
          } else k = phase.k;
          break;
        case 'cut':
        case 'drop':
          k = n;
          break;
        case 'flat':
          k = 0;
          break;
      }
      for (let i = 0; i < pm.count; i++) {
        const x = pm.verts[i];
        if (mode === 'flat') {
          const q = apply(pc.hist[k].M, x);
          tmp.set(q[0], q[1], pc.hist[k].level * THICK);
        } else if (mode === 'collapse') collapsePoint(x, pc, p, tmp);
        else bendPoint(x, pc, folds[k].line, k, p, tmp);
        const j = (pm.start + i) * 3;
        // Papperets plan (x, y, höjd) till världen (x, höjd, -y)
        pos[j] = tmp.x + o.x;
        pos[j + 1] = tmp.z + o.y;
        pos[j + 2] = -tmp.y + o.z;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }

  dispose() {
    this.geometry.dispose();
  }
}

/**
 * Schematisk hopvikning: ytgruppen rör sig stelt från arket till sin plats i bunten.
 * En spegling blir en halv rotation i rummet runt spegelaxeln, en vridning sker i planet.
 * Grupperna startar en i taget runt figuren.
 */
export const collapsePoint = (x: V2, pc: Piece, p: number, out: THREE.Vector3) => {
  const cz = pc.collapse!;
  const spread = 0.55;
  const d = cz.groups > 1 ? (cz.group / (cz.groups - 1)) * spread : 0;
  const e = foldEase((p - d) / (1 - spread));
  const M = pc.hist[1].M;
  const zf = pc.hist[1].level * THICK;
  const arc = Math.sin(Math.PI * e);
  if (M[0] * M[4] - M[1] * M[3] < 0) {
    const { u, n, c, tPar } = glideAxis(M);
    const along = u[0] * x[0] + u[1] * x[1] + tPar * e;
    const s = n[0] * x[0] + n[1] * x[1] - c;
    const r = c + s * Math.cos(Math.PI * e);
    out.set(u[0] * along + n[0] * r, u[1] * along + n[1] * r, zf * e + cz.sign * s * arc + cz.lift * arc);
  } else {
    const th = Math.atan2(M[3], M[0]);
    let q: V2;
    if (Math.abs(th) < 1e-6) q = [x[0] + M[2] * e, x[1] + M[5] * e];
    else {
      // Vridningens centrum: (I - R)c = t
      const a = 1 - Math.cos(th), b = Math.sin(th);
      const D = a * a + b * b;
      const cx = (a * M[2] - b * M[5]) / D, cy = (b * M[2] + a * M[5]) / D;
      const ct = Math.cos(th * e), st = Math.sin(th * e);
      const dx = x[0] - cx, dy = x[1] - cy;
      q = [cx + ct * dx - st * dy, cy + st * dx + ct * dy];
    }
    out.set(q[0], q[1], zf * e + cz.lift * arc);
  }
};

/**
 * Böjd vikning. Pappret rullar runt vecklinjen med en radie som är störst mitt i rörelsen
 * och går mot noll när lagret landar, så att slutläget blir exakt platt.
 */
export const bendPoint = (x: V2, pc: Piece, line: { n: V2; c: number }, k: number, p: number, out: THREE.Vector3) => {
  const q = apply(pc.hist[k].M, x);
  const d = Math.max(0, sideOf(line, q));
  const foot: V2 = [q[0] - d * line.n[0], q[1] - d * line.n[1]];
  const zi = pc.hist[k].level * THICK;
  const zf = pc.hist[k + 1].level * THICK;
  const e = foldEase(p);
  const phi = Math.PI * e;
  const A = (zi + zf) / 2 + 0.002 * Math.sin(phi);
  const delta = (zf - zi) / 2;
  const w = 0.16 * Math.sin(Math.min(Math.PI, phi));
  let X: number, Z: number, nx: number, nz: number;
  if (phi < 1e-4 || w < 1e-5) {
    const c = Math.cos(phi),
      s = Math.sin(phi);
    X = d * c;
    Z = d * s;
    nx = -s;
    nz = c;
  } else {
    const R = w / phi;
    if (d <= w) {
      const a = d / R;
      X = R * Math.sin(a);
      Z = R * (1 - Math.cos(a));
      nx = -Math.sin(a);
      nz = Math.cos(a);
    } else {
      X = R * Math.sin(phi) + (d - w) * Math.cos(phi);
      Z = R * (1 - Math.cos(phi)) + (d - w) * Math.sin(phi);
      nx = -Math.sin(phi);
      nz = Math.cos(phi);
    }
  }
  X += -delta * nx;
  Z += -delta * nz;
  out.set(foot[0] + X * line.n[0], foot[1] + X * line.n[1], A + Z);
};

export type { Vtx };
