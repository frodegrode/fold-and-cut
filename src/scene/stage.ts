import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Theme } from '../themes';
import { linenTexture, softDot, woodTexture } from './textures';

/** Renderare, kamera, ljus, bord och stämning. Vet inget om vikningar. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly key = new THREE.SpotLight();
  readonly fill = new THREE.HemisphereLight();
  private table: THREE.Mesh;
  private tableMat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  private snow?: THREE.Points;
  private snowVel?: Float32Array;
  private bokeh?: THREE.Group;
  private envTex: THREE.Texture;
  private target = new THREE.Vector3(0, 0, 0);
  private desiredTarget = new THREE.Vector3(0, 0, 0);
  private desiredDist = 3.4;
  private userMovedAt = -1e9;
  /** Kamerans önskade riktning (från mål mot kamera). */
  private dir = new THREE.Vector3(0.0, 1.0, 0.62).normalize();
  private desiredDir = this.dir.clone();
  private clock = new THREE.Timer();
  private lastT = 0;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.05, 80);
    this.camera.position.copy(this.dir).multiplyScalar(this.desiredDist);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 9;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.addEventListener('start', () => (this.userMovedAt = this.clock.getElapsed()));
    this.controls.addEventListener('end', () => (this.userMovedAt = this.clock.getElapsed()));

    const pm = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.angle = 0.62;
    this.key.penumbra = 0.85;
    this.key.decay = 0;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 16;
    this.key.shadow.bias = -0.00025;
    this.key.shadow.normalBias = 0.012;
    this.key.shadow.radius = 5;
    this.scene.add(this.key, this.key.target, this.fill);

    this.table = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), this.tableMat);
    this.table.rotation.x = -Math.PI / 2;
    this.table.position.y = -0.0015;
    this.table.receiveShadow = true;
    this.scene.add(this.table);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  applyTheme(th: Theme) {
    this.scene.background = new THREE.Color(th.background);
    this.scene.fog = new THREE.Fog(th.fog, 6, 16);
    this.renderer.toneMappingExposure = th.exposure;
    this.scene.environmentIntensity = th.env;
    this.key.color.set(th.key.color);
    this.key.intensity = th.key.intensity;
    this.key.position.set(th.key.pos[0] * 1.4, th.key.pos[1] * 1.4, th.key.pos[2] * 1.4);
    this.fill.color.set(th.fill.color);
    this.fill.groundColor.set(th.background);
    this.fill.intensity = th.fill.intensity;
    const old = this.tableMat.map;
    if (th.table.kind === 'wood') {
      this.tableMat.map = woodTexture(th.table);
      this.tableMat.roughness = 0.55;
    } else {
      this.tableMat.map = linenTexture(th.table.color);
      this.tableMat.roughness = 0.92;
    }
    this.tableMat.map.repeat.set(th.table.repeat * 3, th.table.repeat * 3);
    this.tableMat.map.rotation = 0.0;
    this.tableMat.needsUpdate = true;
    old?.dispose();

    if (this.snow) {
      this.scene.remove(this.snow);
      this.snow.geometry.dispose();
      this.snow = undefined;
    }
    if (th.snow) this.makeSnow();
    if (this.bokeh) {
      this.scene.remove(this.bokeh);
      this.bokeh = undefined;
    }
    if (th.bokeh) this.makeBokeh(th.bokeh.colors, th.bokeh.count);
  }

  private makeSnow() {
    const N = 900;
    const pos = new Float32Array(N * 3);
    this.snowVel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 10;
      pos[i * 3 + 1] = Math.random() * 5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 10;
      this.snowVel[i] = 0.12 + Math.random() * 0.18;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ size: 0.035, map: softDot(64, 0.2), transparent: true, opacity: 0.85, depthWrite: false, color: '#fffaf0' });
    this.snow = new THREE.Points(g, m);
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  /** Suddiga ljusprickar långt bort, som en ljusslinga ur fokus. */
  private makeBokeh(colors: string[], count: number) {
    const g = new THREE.Group();
    const tex = softDot(128, 0.55);
    for (let i = 0; i < count; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, color: colors[i % colors.length], transparent: true, opacity: 0.25 + Math.random() * 0.35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
      const s = new THREE.Sprite(m);
      const a = Math.random() * Math.PI * 2;
      const r = 9 + Math.random() * 5;
      s.position.set(Math.cos(a) * r, 0.8 + Math.random() * 4.5, Math.sin(a) * r);
      const sz = 0.3 + Math.random() * 0.6;
      s.scale.set(sz, sz, 1);
      (s.userData as { phase: number }).phase = Math.random() * 10;
      g.add(s);
    }
    this.bokeh = g;
    this.scene.add(g);
  }

  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Smal skärm: lite större synfält
    this.camera.fov = w < h ? 48 : 34;
    this.camera.updateProjectionMatrix();
  }

  /** Be kameran rama in en region (världskoordinater). */
  frame(center: THREE.Vector3, radius: number, topDown = false) {
    this.desiredTarget.copy(center);
    const fov = (this.camera.fov * Math.PI) / 180;
    const aspect = Math.min(1, this.camera.aspect);
    this.desiredDist = Math.max(1.4, (radius / Math.tan(fov / 2) / aspect) * 1.25);
    this.desiredDir.set(0, 1, topDown ? 0.02 : 0.62).normalize();
  }

  /** Låt kameran återgå till automatisk inramning direkt. */
  resetUserCamera() {
    this.userMovedAt = -1e9;
  }

  tick(onFrame: (dt: number, time: number) => void) {
    const loop = () => {
      requestAnimationFrame(loop);
      this.clock.update();
      const time = this.clock.getElapsed();
      const dt = Math.min(0.05, time - this.lastT);
      this.lastT = time;
      onFrame(dt, time);
      this.animateAmbience(dt, time);
      // Automatisk kamera, om användaren inte nyss har rört den
      if (time - this.userMovedAt > 6) {
        const k = 1 - Math.exp(-dt * 2.2);
        this.target.lerp(this.desiredTarget, k);
        this.dir.lerp(this.desiredDir, k).normalize();
        const cur = this.camera.position.clone().sub(this.controls.target).length();
        const d = cur + (this.desiredDist - cur) * k;
        this.controls.target.copy(this.target);
        this.camera.position.copy(this.target).addScaledVector(this.dir, d);
      } else {
        this.target.copy(this.controls.target);
        this.dir.copy(this.camera.position).sub(this.controls.target).normalize();
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  private animateAmbience(dt: number, time: number) {
    if (this.snow && this.snowVel) {
      const p = this.snow.geometry.attributes.position as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      for (let i = 0; i < this.snowVel.length; i++) {
        a[i * 3 + 1] -= this.snowVel[i] * dt;
        a[i * 3] += Math.sin(time * 0.6 + i) * 0.04 * dt;
        if (a[i * 3 + 1] < 0) a[i * 3 + 1] = 5;
      }
      p.needsUpdate = true;
    }
    if (this.bokeh)
      for (const s of this.bokeh.children as THREE.Sprite[]) {
        const ph = (s.userData as { phase: number }).phase;
        s.material.opacity = 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(time * 0.7 + ph));
      }
  }

  /** Rendera en stillbild med en egen kamera (för Gör själv-bladet). */
  snapshot(cam: THREE.Camera, w: number, h: number, hide: THREE.Object3D[] = []) {
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const pr = this.renderer.getPixelRatio();
    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const snowVis = this.snow?.visible;
    const bokehVis = this.bokeh?.visible;
    if (this.snow) this.snow.visible = false;
    if (this.bokeh) this.bokeh.visible = false;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, cam);
    const url = this.renderer.domElement.toDataURL('image/jpeg', 0.9);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(size.x, size.y);
    hide.forEach((o, i) => (o.visible = vis[i]));
    if (this.snow) this.snow.visible = snowVis!;
    if (this.bokeh) this.bokeh.visible = bokehVis!;
    return url;
  }
}
