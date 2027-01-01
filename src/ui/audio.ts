import type { OpeningSound } from '../core/opening';

/** All sound is synthesized with Web Audio. It starts after the first user gesture. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private fillGain!: GainNode;
  private lapGain!: GainNode;
  private boatGain!: GainNode;
  private windGate!: GainNode;
  private windy = true;
  private creakAt = 0;

  get started(): boolean {
    return this.ctx !== null;
  }

  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Breeze with slow gusts.
    const wind = this.loop(380, 0.6, 'bandpass');
    const windGain = ctx.createGain();
    windGain.gain.value = 0.11;
    // Shut while the opening holds the wind back, its gusts with it.
    this.windGate = ctx.createGain();
    this.windGate.gain.value = this.windy ? 1 : 0;
    wind.connect(windGain).connect(this.windGate).connect(this.master);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.07;
    lfo.connect(lfoGain).connect(windGain.gain);
    lfo.start();

    // Water filling, lapping and the boat's hush.
    this.fillGain = ctx.createGain();
    this.fillGain.gain.value = 0;
    this.loop(1100, 0.8, 'bandpass').connect(this.fillGain).connect(this.master);
    this.lapGain = ctx.createGain();
    this.lapGain.gain.value = 0;
    const lap = this.loop(420, 0.7, 'lowpass');
    lap.connect(this.lapGain).connect(this.master);
    const lapLfo = ctx.createOscillator();
    lapLfo.frequency.value = 0.55;
    const lapDepth = ctx.createGain();
    lapDepth.gain.value = 0.02;
    lapLfo.connect(lapDepth).connect(this.lapGain.gain);
    lapLfo.start();
    this.boatGain = ctx.createGain();
    this.boatGain.gain.value = 0;
    this.loop(260, 0.5, 'lowpass').connect(this.boatGain).connect(this.master);
  }

  /** Called every frame with what the canal is doing. */
  setCanal(filling: boolean, full: boolean, boatMoving: boolean): void {
    this.setWind(true);
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.fillGain.gain.setTargetAtTime(filling ? 0.2 : 0, t, 0.25);
    this.lapGain.gain.setTargetAtTime(full ? 0.05 : 0, t, 0.5);
    this.setBoat(boatMoving);
  }

  /**
   * Called every frame of the opening in place of `setCanal`. Its water is the lapping of a full
   * canal, brought nearer: louder, with some of the brighter sound of running water, as a phone's
   * speaker plays almost nothing of the low lapping.
   */
  setOpening({ water, creaking, wind }: OpeningSound): void {
    this.setWind(wind);
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.lapGain.gain.setTargetAtTime(water ? 0.4 : 0, t, 0.25);
    this.fillGain.gain.setTargetAtTime(water ? 0.09 : 0, t, 0.25);
    this.setBoat(creaking, 26);
  }

  /** Let the wind blow or hold it back. It comes and goes over a second or two. */
  private setWind(blowing: boolean): void {
    if (this.windy === blowing) return;
    this.windy = blowing;
    const { ctx } = this;
    if (ctx) this.windGate.gain.setTargetAtTime(blowing ? 1 : 0, ctx.currentTime, 0.8);
  }

  /** The boat's hush and its creaks, the first as soon as it moves, `near` times as loud. */
  private setBoat(boatMoving: boolean, near = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.boatGain.gain.setTargetAtTime(boatMoving ? 0.07 : 0, t, 0.4);
    if (boatMoving && t > this.creakAt) {
      this.creak(150 + Math.random() * 60, 0.22, 0.05 * near);
      this.creakAt = t + 1.2 + Math.random() * 2.4;
    }
  }

  /** A laden boat nudging the shut gates: one soft, low, wooden thud. */
  bump(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    // The hull's low body, and the wood in it, which is all that a phone's speaker can play.
    for (const [from, to, vol, dur] of [
      [150, 52, 0.45, 0.36],
      [520, 380, 0.28, 0.14],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = from > 300 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.04);
    }
    this.clack(t, 340, 1.2);
  }

  dig(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 450 + Math.random() * 450;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t, Math.random(), 0.2);
    const thump = ctx.createOscillator();
    thump.frequency.value = 85 + Math.random() * 40;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    thump.connect(tg).connect(this.master);
    thump.start(t);
    thump.stop(t + 0.14);
  }

  /** A small wooden tap, for planting the first flag or approving a line. */
  tap(freq = 520): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.14);
  }

  /**
   * The weir gate. It has a sound of its own, apart from the water, the boat and the weather: the
   * clack of a windlass ratchet that quickens as the paddles lift, a groan of old timber under
   * load, a rattle of chain, and a dull knock as the gate seats. Closing runs the ratchet slowing
   * down and ends in a heavier thud.
   */
  weirGate(open: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const clicks = 12;
    // Windlass ratchet: short dry clacks.
    let at = t0;
    for (let k = 0; k < clicks; k++) {
      const frac = k / (clicks - 1);
      const gap = open ? 0.17 - 0.1 * frac : 0.07 + 0.1 * frac;
      this.clack(at, 1500 + Math.random() * 700, 0.22);
      at += gap;
    }
    const total = at - t0;
    // Timber groan under load.
    const groan = ctx.createOscillator();
    groan.type = 'sawtooth';
    groan.frequency.setValueAtTime(open ? 52 : 70, t0);
    groan.frequency.linearRampToValueAtTime(open ? 78 : 48, t0 + total);
    const vib = ctx.createOscillator();
    vib.frequency.value = 7;
    const vibDepth = ctx.createGain();
    vibDepth.gain.value = 3;
    vib.connect(vibDepth).connect(groan.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.2, t0 + total * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + total + 0.2);
    groan.connect(lp).connect(g).connect(this.master);
    groan.start(t0);
    vib.start(t0);
    groan.stop(t0 + total + 0.25);
    vib.stop(t0 + total + 0.25);
    // Chain rattle: noise cut into a fast stutter.
    const chain = ctx.createBufferSource();
    chain.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const stutter = ctx.createGain();
    stutter.gain.value = 0;
    const rattle = ctx.createOscillator();
    rattle.type = 'square';
    rattle.frequency.value = 26;
    const rattleDepth = ctx.createGain();
    rattleDepth.gain.value = 0.045;
    rattle.connect(rattleDepth).connect(stutter.gain);
    const chainEnv = ctx.createGain();
    chainEnv.gain.setValueAtTime(0.0001, t0 + 0.1);
    chainEnv.gain.exponentialRampToValueAtTime(1, t0 + 0.35);
    chainEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + total);
    chain.connect(hp).connect(stutter).connect(chainEnv).connect(this.master);
    chain.start(t0 + 0.1, Math.random(), total);
    rattle.start(t0 + 0.1);
    rattle.stop(t0 + total + 0.05);
    // The gate seats with a heavy knock.
    const end = t0 + total + 0.12;
    const thud = ctx.createOscillator();
    thud.frequency.setValueAtTime(open ? 78 : 62, end);
    thud.frequency.exponentialRampToValueAtTime(34, end + 0.28);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, end);
    tg.gain.exponentialRampToValueAtTime(open ? 0.32 : 0.45, end + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0001, end + 0.34);
    thud.connect(tg).connect(this.master);
    thud.start(end);
    thud.stop(end + 0.4);
    this.clack(end, 420, 0.3);
  }

  /**
   * Trees being felled: three axe blows with a crack of wood, then the rushing crash of a falling
   * crown and a dull thud as it lands.
   */
  chop(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime;
    [0.0, 0.34, 0.7].forEach((delay, k) => {
      const at = t0 + delay + k * 0.02;
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(190 - k * 15, at);
      o.frequency.exponentialRampToValueAtTime(80, at + 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.26, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
      o.connect(g).connect(this.master);
      o.start(at);
      o.stop(at + 0.15);
      this.clack(at, 900 + k * 150, 0.3);
    });
    const fall = t0 + 1.05;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3800, fall);
    lp.frequency.exponentialRampToValueAtTime(400, fall + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, fall);
    g.gain.exponentialRampToValueAtTime(0.3, fall + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, fall + 1.0);
    src.connect(lp).connect(g).connect(this.master);
    src.start(fall, Math.random(), 1.1);
    const thud = ctx.createOscillator();
    thud.frequency.setValueAtTime(70, fall + 0.8);
    thud.frequency.exponentialRampToValueAtTime(32, fall + 1.1);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, fall + 0.8);
    tg.gain.exponentialRampToValueAtTime(0.34, fall + 0.815);
    tg.gain.exponentialRampToValueAtTime(0.0001, fall + 1.2);
    thud.connect(tg).connect(this.master);
    thud.start(fall + 0.8);
    thud.stop(fall + 1.25);
  }

  /** Flowers wilting: a dry, soft rustle that swells and fades. */
  rustle(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    src.connect(hp).connect(g).connect(this.master);
    src.start(t, Math.random(), 1.9);
  }

  /** A soft bell to mark the canal being complete. */
  chime(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    [0, 0.2, 0.4, 0.65].forEach((delay, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = [523.25, 659.25, 783.99, 1046.5][i] as number;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.exponentialRampToValueAtTime(0.13, t + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.4);
      o.connect(g).connect(this.master);
      o.start(t + delay);
      o.stop(t + delay + 1.5);
    });
  }

  /** A few chisel taps, for the masons raising a wall. */
  chisel(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let k = 0; k < 4; k++)
      this.clack(t + k * 0.09 + Math.random() * 0.02, 2400 + Math.random() * 900, 0.1);
  }

  /** One dry knock: a very short burst of band-passed noise. */
  private clack(at: number, freq: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    src.connect(bp).connect(g).connect(this.master);
    src.start(at, Math.random(), 0.08);
  }

  blocked(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.22);
  }

  private creak(freq: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.linearRampToValueAtTime(freq * 1.25, t + dur * 0.5);
    o.frequency.linearRampToValueAtTime(freq * 0.9, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq * 3;
    f.Q.value = 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private loop(freq: number, q: number, type: BiquadFilterType): AudioNode {
    const ctx = this.ctx as AudioContext;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f);
    src.start();
    return f;
  }
}
