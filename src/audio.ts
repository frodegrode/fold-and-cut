import { store } from './store';
// Syntetiserade ljud: papper som viks, veck som pressas och saxklipp. Inga ljudfiler behövs.

export class Sound {
  private ctx?: AudioContext;
  private noise?: AudioBuffer;
  private out?: GainNode;
  enabled = store.get('fc.sound') === 'on';

  setEnabled(on: boolean) {
    this.enabled = on;
    store.set('fc.sound', on ? 'on' : 'off');
    if (on) this.ensure();
  }

  private ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // Lite rumsklang så att ljuden inte låter torra och syntetiska
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 3;
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.9;
      const verb = this.ctx.createConvolver();
      const ir = this.ctx.createBuffer(2, Math.floor(this.ctx.sampleRate * 0.4), this.ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const ch = ir.getChannelData(c);
        for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 4) * 0.5;
      }
      verb.buffer = ir;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.12;
      this.out.connect(comp);
      this.out.connect(verb).connect(wet).connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** Ett kort brusskott genom ett filter. */
  private grain(t: number, dur: number, gain: number, freq: number, q: number, type: BiquadFilterType = 'bandpass') {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.002, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out!);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.02);
  }

  /** Papper som viks: ett mjukt svep och glesa knaster som tätnar när pappret böjs som mest. */
  rustle(strength = 1, duration = 1.4) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, t0);
    bp.frequency.linearRampToValueAtTime(2200, t0 + duration * 0.6);
    bp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.035 * strength, t0 + duration * 0.45);
    g.gain.linearRampToValueAtTime(0, t0 + duration * 0.95);
    src.connect(bp).connect(g).connect(this.out!);
    src.start(t0, Math.random());
    src.stop(t0 + duration);
    const n = Math.round(26 * strength);
    for (let i = 0; i < n; i++) {
      const u = Math.pow(Math.random(), 0.7);
      const t = t0 + u * duration * 0.92;
      const amp = (0.04 + Math.random() * 0.1) * strength * (0.4 + Math.sin(u * Math.PI));
      this.grain(t, 0.004 + Math.random() * 0.014, amp, 2500 + Math.random() * 6000, 2 + Math.random() * 4);
    }
  }

  /** Vecket pressas till: en dov duns och ett torrt knäpp. */
  crease() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    const t = ctx.currentTime;
    this.grain(t, 0.09, 0.22, 260, 1.2, 'lowpass');
    for (let i = 0; i < 5; i++) this.grain(t + i * 0.012 + Math.random() * 0.01, 0.006, 0.1 + Math.random() * 0.08, 3500 + Math.random() * 3000, 3);
  }

  /** Saxklipp: bladen skär genom pappret och slår ihop med en metallisk klick. */
  snip() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.setValueAtTime(2600, t);
    bp.frequency.exponentialRampToValueAtTime(7500, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    src.connect(bp).connect(g).connect(this.out!);
    src.start(t, Math.random());
    src.stop(t + 0.12);
    for (let i = 0; i < 6; i++) this.grain(t + Math.random() * 0.08, 0.005, 0.08 + Math.random() * 0.08, 4000 + Math.random() * 4000, 4);
    for (const [f, a] of [
      [3150, 0.09],
      [5230, 0.05],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * (0.98 + Math.random() * 0.04);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, t + 0.095);
      og.gain.linearRampToValueAtTime(a, t + 0.097);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(og).connect(this.out!);
      o.start(t + 0.09);
      o.stop(t + 0.18);
    }
    this.grain(t + 0.095, 0.01, 0.2, 6000, 1.5, 'highpass');
  }
}
