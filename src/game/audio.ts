import type { WeaponId } from './types';

/**
 * All SFX synthesized with WebAudio — no asset files.
 * Positional cues: volume by distance, stereo pan by direction.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  volume = 0.7;

  private ensure(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      // limiter so a burst of simultaneous bot shots cannot clip the output
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setVolume(v: number) {
    if (!Number.isFinite(v)) return;
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  /** pan -1..1, dist in meters (0 = local player) */
  private out(pan: number, dist: number): AudioNode | null {
    const ctx = this.ensure();
    if (!ctx || !this.master) return null;
    const g = ctx.createGain();
    g.gain.value = Number.isFinite(dist) ? Math.min(1, 12 / Math.max(1, dist)) : 0;
    const p = ctx.createStereoPanner();
    p.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0;
    g.connect(p).connect(this.master);
    return g;
  }

  private noise(dest: AudioNode, dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass') {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf!;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  private thump(dest: AudioNode, freq: number, dur: number, gain: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    const t = ctx.currentTime;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.4), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private tone(dest: AudioNode, freq: number, dur: number, gain: number, type: OscillatorType = 'triangle', delay = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  shot(weapon: WeaponId, pan = 0, dist = 0) {
    const dest = this.out(pan, dist);
    if (!dest) return;
    switch (weapon) {
      case 'pistol':
        this.noise(dest, 0.13, 1100, 1, 0.5);
        this.thump(dest, 180, 0.08, 0.4);
        break;
      case 'smg':
        this.noise(dest, 0.09, 1400, 1.2, 0.4);
        this.thump(dest, 200, 0.06, 0.3);
        break;
      case 'ak':
        this.noise(dest, 0.16, 750, 0.8, 0.6);
        this.thump(dest, 120, 0.12, 0.6);
        break;
      case 'm4':
        this.noise(dest, 0.14, 900, 0.9, 0.55);
        this.thump(dest, 140, 0.1, 0.5);
        break;
      case 'sniper':
        this.noise(dest, 0.5, 350, 0.6, 0.8, 'lowpass');
        this.thump(dest, 80, 0.35, 0.9);
        break;
      case 'knife':
        this.noise(dest, 0.12, 2600, 2, 0.25, 'highpass');
        break;
    }
  }

  reload(pan = 0, dist = 0) {
    const dest = this.out(pan, dist);
    if (!dest) return;
    this.noise(dest, 0.05, 2000, 3, 0.25);
    setTimeout(() => {
      const d2 = this.out(pan, dist);
      if (d2) this.noise(d2, 0.06, 1500, 3, 0.3);
    }, 350);
  }

  footstep(pan = 0, dist = 0) {
    const dest = this.out(pan, dist);
    if (!dest) return;
    this.noise(dest, 0.07, 300 + Math.random() * 150, 1.5, 0.18, 'lowpass');
  }

  hit() {
    const dest = this.out(0, 0);
    if (!dest) return;
    this.tone(dest, 1900, 0.06, 0.25, 'square');
  }

  headshot() {
    const dest = this.out(0, 0);
    if (!dest) return;
    this.tone(dest, 1320, 0.12, 0.3);
    this.tone(dest, 1760, 0.15, 0.25, 'triangle', 0.05);
  }

  hurt() {
    const dest = this.out(0, 0);
    if (!dest) return;
    this.noise(dest, 0.15, 500, 1, 0.4, 'lowpass');
  }

  uiClick() {
    const dest = this.out(0, 0);
    if (!dest) return;
    this.tone(dest, 700, 0.05, 0.15, 'square');
  }

  buy() {
    const dest = this.out(0, 0);
    if (!dest) return;
    this.tone(dest, 880, 0.07, 0.2);
    this.tone(dest, 1174, 0.09, 0.2, 'triangle', 0.06);
  }

  roundStart() {
    const dest = this.out(0, 0);
    if (!dest) return;
    this.tone(dest, 440, 0.12, 0.25, 'triangle');
    this.tone(dest, 660, 0.16, 0.25, 'triangle', 0.12);
  }

  roundWin() {
    const dest = this.out(0, 0);
    if (!dest) return;
    [523, 659, 784].forEach((f, i) => this.tone(dest, f, 0.22, 0.25, 'triangle', i * 0.12));
  }

  roundLose() {
    const dest = this.out(0, 0);
    if (!dest) return;
    [392, 330, 262].forEach((f, i) => this.tone(dest, f, 0.25, 0.22, 'triangle', i * 0.14));
  }

  bombPlanted() {
    const dest = this.out(0, 0);
    if (!dest) return;
    [1400, 1400, 1400].forEach((f, i) => this.tone(dest, f, 0.08, 0.22, 'square', i * 0.22));
  }

  defuseTick() {
    const dest = this.out(0, 0);
    if (!dest) return;
    this.tone(dest, 950, 0.04, 0.14, 'square');
  }

  bombDefused() {
    const dest = this.out(0, 0);
    if (!dest) return;
    [523, 784, 1046].forEach((f, i) => this.tone(dest, f, 0.18, 0.28, 'triangle', i * 0.09));
  }

  bombExploded() {
    const dest = this.out(0, 0);
    if (!dest) return;
    this.thump(dest, 65, 0.9, 1);
    this.noise(dest, 0.9, 180, 0.5, 0.75, 'lowpass');
  }
}

export const audio = new AudioEngine();
