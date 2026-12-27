/* AFTER EARTH — Spatial Procedural Web Audio Engine
   Dynamic RPM engine, tire screech, wind, river ambience, rain, thunder, surface footsteps, rifle, EMP, scan, evolving music */

export const Sfx = {
  ctx: null,
  master: null,
  musicGain: null,
  ambGain: null,
  engineOsc: null,
  engineOsc2: null,
  engineGain: null,
  engineFilter: null,
  tireGain: null,
  tireFilter: null,
  rainGain: null,
  windGain: null,
  riverGain: null,
  noiseBuf: null,
  musicTimer: null,
  musicOn: false,
  started: false,
  volume: 0.55,
  enabled: true,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    this.master.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.14;
    this.musicGain.connect(this.master);

    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = 0.55;
    this.ambGain.connect(this.master);

    // Reusable 2-second white noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this._initLoops();
  },

  _makeLoopNoise(filterType, freq, q = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.value = freq;
    flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(flt); flt.connect(g); g.connect(this.ambGain);
    src.start();
    return { g, flt };
  },

  _initLoops() {
    const ctx = this.ctx;
    // Rain ambience
    const rn = this._makeLoopNoise('bandpass', 1450, 0.7);
    this.rainGain = rn.g;
    // Mountain wind ambience
    const wd = this._makeLoopNoise('lowpass', 360, 0.9);
    this.windGain = wd.g;
    // River & waterfall spatial ambience
    const rv = this._makeLoopNoise('bandpass', 620, 0.45);
    this.riverGain = rv.g;
    // Tire screech loop
    const tr = this._makeLoopNoise('bandpass', 1100, 3.2);
    this.tireGain = tr.g;
    this.tireFilter = tr.flt;

    // Dual-oscillator vehicle engine loop
    this.engineOsc = ctx.createOscillator();
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineOsc.frequency.value = 55;
    this.engineOsc2.frequency.value = 110;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
  },

  setVolume(vol, enabled = true) {
    this.volume = vol;
    this.enabled = enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? vol : 0, this.ctx.currentTime, 0.05);
    }
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },

  updateAmbience({ rainIntensity = 0, altitude = 6, riverNear = 0, driving = false, rpm = 0, speed = 0, drifting = false }) {
    if (!this.ctx || !this.rainGain) return;
    const t = this.ctx.currentTime;
    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.22, t, 0.2);
    const windAmt = Math.min(0.14, 0.025 + Math.max(0, altitude - 10) * 0.004 + rainIntensity * 0.06);
    this.windGain.gain.setTargetAtTime(windAmt, t, 0.25);
    this.riverGain.gain.setTargetAtTime(riverNear * 0.16, t, 0.25);

    if (driving) {
      const f = 46 + rpm * 125;
      this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(f * 1.98, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime(190 + rpm * 650, t, 0.06);
      this.engineGain.gain.setTargetAtTime(0.08 + Math.min(0.10, Math.abs(speed) * 0.003), t, 0.06);
      this.tireGain.gain.setTargetAtTime(drifting ? 0.16 : 0, t, 0.05);
      if (drifting) this.tireFilter.frequency.setTargetAtTime(950 + Math.abs(speed) * 14, t, 0.05);
    } else {
      this.engineGain.gain.setTargetAtTime(0, t, 0.1);
      this.tireGain.gain.setTargetAtTime(0, t, 0.08);
    }
  },

  tone(f, dur = 0.15, type = 'sine', vol = 0.18, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(25, f + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },

  noise(dur = 0.2, vol = 0.22, filterFreq = 600, type = 'highpass') {
    if (!this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.master);
    n.start(t, Math.random() * 0.8, dur);
  },

  shot(kind = 'rifle') {
    if (kind === 'emp') {
      this.tone(420, 0.45, 'sine', 0.22, -370);
      this.tone(180, 0.55, 'triangle', 0.18, -140);
      this.noise(0.28, 0.18, 1200, 'bandpass');
      return;
    }
    this.noise(0.09, 0.28, 1100, 'bandpass');
    this.tone(190, 0.09, 'sawtooth', 0.2, -135);
    this.tone(95, 0.14, 'triangle', 0.18, -55);
  },

  hit() { this.tone(120, 0.08, 'square', 0.16, -60); this.noise(0.05, 0.14, 2200, 'highpass'); },
  kill() { this.noise(0.45, 0.3, 180, 'lowpass'); this.tone(150, 0.42, 'sawtooth', 0.2, -110); },
  pickup() { this.tone(587, 0.09, 'sine', 0.16); setTimeout(() => this.tone(880, 0.14, 'sine', 0.16), 80); },
  heal() { this.tone(440, 0.18, 'sine', 0.15, 220); setTimeout(() => this.tone(660, 0.28, 'triangle', 0.13, 120), 120); },
  scan() { this.tone(680, 0.45, 'sine', 0.14, 520); setTimeout(() => this.tone(1200, 0.25, 'sine', 0.06, -400), 180); },
  thunder() {
    this.noise(2.6, 0.38, 140, 'lowpass');
    this.tone(48, 1.9, 'sawtooth', 0.14, -22);
  },
  horn() { this.tone(330, 0.32, 'sawtooth', 0.08); this.tone(415, 0.32, 'triangle', 0.08); },
  step(surface = 'rock') {
    if (surface === 'water') this.noise(0.11, 0.11, 900, 'bandpass');
    else if (surface === 'road') this.noise(0.045, 0.07, 420, 'bandpass');
    else this.noise(0.06, 0.08, 720, 'bandpass');
  },
  jump() { this.tone(180, 0.12, 'triangle', 0.10, 120); },
  hurt() { this.tone(100, 0.24, 'sawtooth', 0.25, -55); },
  door() { this.tone(160, 0.28, 'sine', 0.08, 60); this.noise(0.22, 0.06, 340, 'bandpass'); },
  radio() { this.tone(920, 0.04, 'sine', 0.06); setTimeout(() => this.tone(680, 0.05, 'sine', 0.05), 60); },
  ui() { this.tone(540, 0.045, 'sine', 0.09); },
  quest() {
    this.tone(392, 0.14, 'triangle', 0.16);
    setTimeout(() => this.tone(494, 0.14, 'triangle', 0.16), 120);
    setTimeout(() => this.tone(587, 0.26, 'triangle', 0.16), 240);
  },

  /* Cinematic ambient score — warm minor-ninth sunset synth chords */
  startMusic() {
    if (!this.ctx || this.started) return;
    this.started = true;
    this.musicOn = true;
    const chords = [
      [146.8, 220.0, 261.6, 329.6], // Dm9 feel
      [116.5, 174.6, 220.0, 293.7], // Bbmaj7
      [130.8, 196.0, 246.9, 293.7], // Cadd9
      [110.0, 164.8, 196.0, 261.6], // Am7
    ];
    let idx = 0;
    const loop = () => {
      if (!this.musicOn || !this.ctx) return;
      const t = this.ctx.currentTime;
      const ch = chords[idx++ % chords.length];
      ch.forEach((freq, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const f = this.ctx.createBiquadFilter();
        o.type = i === 0 ? 'sawtooth' : 'triangle';
        o.frequency.value = freq * (i === 0 ? 0.5 : 1);
        f.type = 'lowpass';
        f.frequency.setValueAtTime(280, t);
        f.frequency.linearRampToValueAtTime(720, t + 3.0);
        f.frequency.linearRampToValueAtTime(260, t + 6.2);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.08 : 0.045, t + 1.8);
        g.gain.linearRampToValueAtTime(0.0001, t + 6.4);
        o.connect(f); f.connect(g); g.connect(this.musicGain);
        o.start(t); o.stop(t + 6.5);
      });
      this.musicTimer = setTimeout(loop, 6100);
    };
    loop();
  },

  stopMusic() {
    this.musicOn = false;
    if (this.musicTimer) clearTimeout(this.musicTimer);
    this.started = false;
  },
};
