import type { Settings } from "./store";

// Fully procedural audio (Web Audio API): music sequencer + sound effects. No audio files needed.

type SfxName =
  | "click"
  | "hover"
  | "jump"
  | "slide"
  | "land"
  | "step"
  | "coin"
  | "hit"
  | "power"
  | "shieldBreak"
  | "unlock"
  | "mission"
  | "error"
  | "milestone"
  | "whoosh"
  | "count";

const BPM = 126;
const STEP = 60 / BPM / 4;
const ROOTS = [33, 29, 36, 31]; // A1 F1 C2 G1
const CHORDS = [
  [57, 60, 64, 69],
  [53, 57, 60, 65],
  [55, 60, 64, 67],
  [55, 59, 62, 67],
];
const ARP = [0, 2, 1, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface ToneOpts {
  type: OscillatorType;
  f0: number;
  f1?: number;
  t: number;
  dur: number;
  vol: number;
  dest: AudioNode;
  lp?: number;
  attack?: number;
  release?: number;
  detune?: number;
}

class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicGain!: GainNode;
  private sfxGain!: GainNode;
  private noiseBuf: AudioBuffer | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private mode: "menu" | "game" | "off" = "off";
  private intensity = 0;
  private duck = false;
  private settings: Settings | null = null;
  private lastSfx: Record<string, number> = {};
  private coinCombo = 0;
  private lastCoinT = 0;

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        this.ctx = ctx;
        this.master = ctx.createGain();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        this.master.connect(comp);
        comp.connect(ctx.destination);
        this.musicGain = ctx.createGain();
        this.sfxGain = ctx.createGain();
        this.musicGain.connect(this.master);
        this.sfxGain.connect(this.master);
        const len = ctx.sampleRate;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        if (this.settings) this.apply(this.settings);
        this.startScheduler();
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      /* audio unsupported - game continues silently */
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
  }
  resume() {
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  apply(s: Settings) {
    this.settings = s;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, t, 0.03);
    this.musicGain.gain.setTargetAtTime(s.music * 0.8 * (this.duck ? 0.35 : 1), t, 0.05);
    this.sfxGain.gain.setTargetAtTime(s.sfx, t, 0.03);
  }

  setDuck(d: boolean) {
    this.duck = d;
    if (this.settings) this.apply(this.settings);
  }

  setMode(m: "menu" | "game" | "off") {
    this.mode = m;
  }
  setIntensity(i: number) {
    this.intensity = Math.max(0, Math.min(1, i));
  }

  // ---------- primitives ----------
  private tone(o: ToneOpts) {
    const c = this.ctx!;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type;
    osc.frequency.setValueAtTime(o.f0, o.t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), o.t + o.dur);
    if (o.detune) osc.detune.value = o.detune;
    const a = o.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, o.t);
    g.gain.linearRampToValueAtTime(o.vol, o.t + a);
    if (o.release) {
      g.gain.setValueAtTime(o.vol, Math.max(o.t + a, o.t + o.dur - o.release));
    }
    g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.dur);
    if (o.lp) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.lp;
      osc.connect(f);
      f.connect(g);
    } else osc.connect(g);
    g.connect(o.dest);
    osc.start(o.t);
    osc.stop(o.t + o.dur + 0.05);
  }

  private noise(t: number, dur: number, vol: number, ftype: BiquadFilterType, f0: number, f1: number, dest: AudioNode, q = 1) {
    const c = this.ctx!;
    if (!this.noiseBuf) return;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = ftype;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  // ---------- sound effects ----------
  sfx(name: SfxName, param = 0) {
    const c = this.ctx;
    if (!c || !this.settings || this.settings.muted || c.state !== "running") return;
    const now = c.currentTime;
    const last = this.lastSfx[name] ?? -1;
    const minGap = name === "step" ? 0.05 : name === "hover" ? 0.04 : 0.015;
    if (now - last < minGap) return;
    this.lastSfx[name] = now;
    const d = this.sfxGain;
    const t = now + 0.001;
    switch (name) {
      case "click":
        this.tone({ type: "square", f0: 900, f1: 1500, t, dur: 0.07, vol: 0.12, dest: d, lp: 5000 });
        this.tone({ type: "sine", f0: 450, t: t + 0.02, dur: 0.08, vol: 0.12, dest: d });
        break;
      case "hover":
        this.tone({ type: "sine", f0: 1400, t, dur: 0.03, vol: 0.04, dest: d });
        break;
      case "count":
        this.tone({ type: "square", f0: param ? 880 : 520, t, dur: 0.18, vol: 0.14, dest: d, lp: 3000 });
        break;
      case "jump":
        this.tone({ type: "triangle", f0: 280, f1: 760, t, dur: 0.2, vol: 0.2, dest: d });
        this.tone({ type: "square", f0: 560, f1: 1200, t, dur: 0.14, vol: 0.05, dest: d, lp: 3000 });
        break;
      case "slide":
        this.noise(t, 0.4, 0.28, "bandpass", 3200, 500, d, 1.2);
        this.tone({ type: "sawtooth", f0: 200, f1: 70, t, dur: 0.3, vol: 0.07, dest: d, lp: 500 });
        break;
      case "land":
        this.tone({ type: "sine", f0: 130, f1: 45, t, dur: 0.16, vol: 0.32, dest: d });
        this.noise(t, 0.07, 0.1, "lowpass", 1500, 300, d);
        break;
      case "step":
        this.noise(t, 0.05, 0.1 + (param % 2) * 0.03, "bandpass", 900 + (param % 2) * 300, 350, d, 0.8);
        break;
      case "coin": {
        if (now - this.lastCoinT > 0.7) this.coinCombo = 0;
        this.lastCoinT = now;
        const k = Math.min(this.coinCombo++, 14);
        const f = 880 * Math.pow(2, (k % 8) / 12 * 1.2);
        this.tone({ type: "square", f0: f, t, dur: 0.1, vol: 0.09, dest: d, lp: 6000 });
        this.tone({ type: "square", f0: f * 1.5, t: t + 0.06, dur: 0.16, vol: 0.09, dest: d, lp: 6000 });
        this.tone({ type: "sine", f0: f * 3, t: t + 0.06, dur: 0.2, vol: 0.04, dest: d });
        break;
      }
      case "hit":
        this.noise(t, 0.55, 0.6, "lowpass", 5000, 120, d);
        this.tone({ type: "sawtooth", f0: 220, f1: 38, t, dur: 0.7, vol: 0.4, dest: d, lp: 900 });
        this.tone({ type: "sine", f0: 90, f1: 30, t, dur: 0.5, vol: 0.5, dest: d });
        break;
      case "shieldBreak":
        this.noise(t, 0.3, 0.3, "highpass", 2000, 6000, d);
        this.tone({ type: "triangle", f0: 1200, f1: 200, t, dur: 0.35, vol: 0.2, dest: d });
        break;
      case "power": {
        const notes = [0, 4, 7, 12, 16];
        notes.forEach((n, i) => {
          this.tone({ type: "square", f0: mtof(64 + n), t: t + i * 0.055, dur: 0.18, vol: 0.09, dest: d, lp: 4000 });
          this.tone({ type: "sine", f0: mtof(76 + n), t: t + i * 0.055, dur: 0.22, vol: 0.06, dest: d });
        });
        break;
      }
      case "unlock": {
        [0, 4, 7, 11, 14, 19].forEach((n, i) => {
          this.tone({ type: "triangle", f0: mtof(67 + n), t: t + i * 0.07, dur: 0.4, vol: 0.14, dest: d });
          this.tone({ type: "square", f0: mtof(79 + n), t: t + i * 0.07, dur: 0.15, vol: 0.04, dest: d, lp: 5000 });
        });
        break;
      }
      case "mission": {
        [0, 7, 12, 16, 19, 24].forEach((n, i) => {
          this.tone({ type: "square", f0: mtof(60 + n), t: t + i * 0.08, dur: 0.25, vol: 0.09, dest: d, lp: 4500 });
        });
        break;
      }
      case "milestone":
        [0, 5, 9].forEach((n, i) => this.tone({ type: "triangle", f0: mtof(72 + n), t: t + i * 0.06, dur: 0.25, vol: 0.12, dest: d }));
        break;
      case "error":
        this.tone({ type: "square", f0: 200, f1: 120, t, dur: 0.2, vol: 0.12, dest: d, lp: 1200 });
        break;
      case "whoosh":
        this.noise(t, 0.5, 0.2, "bandpass", 400, 4000, d, 0.7);
        break;
    }
  }

  // ---------- music sequencer ----------
  private startScheduler() {
    if (this.timer !== null || !this.ctx) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 30);
  }

  private schedule() {
    const c = this.ctx;
    if (!c || c.state !== "running") {
      if (c) this.nextTime = Math.max(this.nextTime, c.currentTime);
      return;
    }
    while (this.nextTime < c.currentTime + 0.14) {
      this.playStep(this.step, this.nextTime);
      this.step = (this.step + 1) % 64;
      this.nextTime += STEP;
    }
  }

  private playStep(step: number, t: number) {
    if (this.mode === "off" || !this.settings || this.settings.muted || this.settings.music <= 0.001) return;
    const d = this.musicGain;
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const chord = CHORDS[bar];
    const game = this.mode === "game";
    const inten = this.intensity;

    // pad
    if (s === 0) {
      for (let i = 0; i < 3; i++) {
        this.tone({ type: "sawtooth", f0: mtof(chord[i]), t, dur: STEP * 16, vol: game ? 0.028 : 0.04, dest: d, lp: 900, attack: 0.5, release: 1.2, detune: i * 5 - 5 });
      }
    }
    // bass
    if (game) {
      if (s % 2 === 0) {
        const note = ROOTS[bar] + (s % 8 === 6 ? 12 : 0);
        this.tone({ type: "sawtooth", f0: mtof(note), t, dur: STEP * 1.7, vol: 0.2, dest: d, lp: 420 + inten * 500 });
      }
    } else if (s % 8 === 0) {
      this.tone({ type: "sine", f0: mtof(ROOTS[bar] + 12), t, dur: STEP * 6, vol: 0.2, dest: d });
    }
    // arpeggio
    if (game || s % 2 === 0) {
      const idx = ARP[s];
      const oct = game && inten > 0.5 && s % 4 === 3 ? 12 : 0;
      this.tone({ type: "square", f0: mtof(chord[idx] + 12 + oct), t, dur: STEP * 0.9, vol: game ? 0.04 : 0.028, dest: d, lp: 1800 + inten * 2200 });
    }
    if (game) {
      // kick
      if (s % 4 === 0) {
        this.tone({ type: "sine", f0: 160, f1: 42, t, dur: 0.14, vol: 0.5, dest: d });
      }
      // clap
      if (s === 4 || s === 12) {
        this.noise(t, 0.12, 0.16, "bandpass", 1800, 1500, d, 0.9);
      }
      // hats
      if (s % 2 === 1 || inten > 0.6) {
        this.noise(t, 0.03, 0.045 + inten * 0.03, "highpass", 7000, 7000, d);
      }
      if (s === 6 || s === 14) {
        this.noise(t, 0.09, 0.04, "highpass", 6500, 9000, d);
      }
    }
  }
}

export const audio = new AudioManager();
