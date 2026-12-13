import { store } from './store';
// Syntetiserade ljud: pappersprassel, veckpress och saxklipp. Inga ljudfiler behövs.

export class Sound {
  private ctx?: AudioContext;
  private noise?: AudioBuffer;
  enabled = store.get('fc.sound') === 'on';

  setEnabled(on: boolean) {
    this.enabled = on;
    store.set('fc.sound', on ? 'on' : 'off');
    if (on) this.ensure();
  }

  private ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const len = this.ctx.sampleRate * 1.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      // Knastrigt brus: vitt brus med glesa små knäppar, som papper
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.02 ? 1 : 0.35);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private burst(dur: number, gain: number, f: number, q: number, attack = 0.02, when = 0) {
    const ctx = this.ensure();
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  /** Prassel när pappret viks. */
  rustle(strength = 1) {
    if (!this.enabled) return;
    for (let i = 0; i < 5; i++) this.burst(0.18 + Math.random() * 0.25, 0.07 * strength, 2500 + Math.random() * 3500, 0.8, 0.04, i * 0.17 + Math.random() * 0.08);
  }

  /** Kort tryck när vecket pressas till. */
  crease() {
    if (!this.enabled) return;
    this.burst(0.12, 0.16, 900, 0.7, 0.005);
    this.burst(0.08, 0.08, 4200, 1.5, 0.003, 0.03);
  }

  /** Saxklipp: ett metalliskt knäpp och ett skär. */
  snip() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    const t = ctx.currentTime;
    this.burst(0.09, 0.22, 5200, 2.5, 0.002);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(3100, t);
    o.frequency.exponentialRampToValueAtTime(1800, t + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.07);
  }
}
