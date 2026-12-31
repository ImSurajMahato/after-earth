/* SURVIVOR SPARK v14 — Realistic Layered Spatial Web Audio Engine
   Authentic filtered-noise gunfire (AK-47, Carbine, SMG, Shotgun, Sniper, Plasma, Blade),
   surface-aware walk/sprint footsteps (grass, dirt, road, wood, snow, water splash),
   proximity river/pond/ocean water ambience, water entry splash, passing traffic engine hum,
   player vehicle RPM growl, reload foley, fall impact/death, zombie growls & human hurt grunts! */

export const Sfx = {
  ctx: null,
  master: null,
  musicGain: null,
  ambGain: null,
  sfxBus: null,
  engineOsc: null,
  engineOsc2: null,
  engineSub: null,
  engineGain: null,
  engineFilter: null,
  trafficOsc: null,
  trafficGain: null,
  trafficFilter: null,
  tireGain: null,
  tireFilter: null,
  rainGain: null,
  windGain: null,
  riverGain: null,
  riverGain2: null,
  cityGain: null,
  noiseBuf: null,
  pinkBuf: null,
  musicTimer: null,
  ambientTickT: 0,
  musicOn: false,
  started: false,
  volume: 0.62,
  enabled: true,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;

    // Gentle soft-clip compressor so stacked gunfire/explosions punch cleanly without distortion
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.09;
    this.musicGain.connect(this.master);

    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = 0.72;
    this.ambGain.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1.0;
    this.sfxBus.connect(this.master);

    // Soft-clip saturation bus specifically for realistic crackling firearm reports (zero clean drum/tabla tone!)
    this.gunBus = ctx.createGain();
    this.gunBus.gain.value = 1.25;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 127.5) - 1;
      curve[i] = Math.tanh(x * 2.4);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    const gunOut = ctx.createGain();
    gunOut.gain.value = 0.72;
    this.gunBus.connect(shaper);
    shaper.connect(gunOut);
    gunOut.connect(this.master);

    // 2.5s white noise buffer
    const len = Math.floor(ctx.sampleRate * 2.5);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const wd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;

    // 2.5s warm pink-ish noise buffer (far more natural for gunfire tails, wind, water, footsteps!)
    this.pinkBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const pd = this.pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = wd[i];
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pd[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.16));
      b6 = w * 0.115926;
    }

    this._initLoops();
  },

  _makeLoopNoise(buf, filterType, freq, q = 0.7) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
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
    // Rain ambience (pink + crisp high patter)
    this.rainGain = this._makeLoopNoise(this.pinkBuf, 'bandpass', 1550, 0.55).g;
    // Mountain/open breeze
    this.windGain = this._makeLoopNoise(this.pinkBuf, 'lowpass', 320, 0.7).g;
    // Flowing river / pond water (dual band so it sounds like splashing water, NOT wind!)
    this.riverGain = this._makeLoopNoise(this.pinkBuf, 'bandpass', 780, 0.65).g;
    this.riverGain2 = this._makeLoopNoise(this.noiseBuf, 'bandpass', 2200, 0.9).g;
    // Soft distant city traffic hum
    this.cityGain = this._makeLoopNoise(this.pinkBuf, 'lowpass', 190, 0.8).g;

    // Tire screech loop
    const tr = this._makeLoopNoise(this.noiseBuf, 'bandpass', 1200, 3.8);
    this.tireGain = tr.g;
    this.tireFilter = tr.flt;

    // Player vehicle engine (rumbling exhaust growl + sub)
    this.engineOsc = ctx.createOscillator();
    this.engineOsc2 = ctx.createOscillator();
    this.engineSub = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2.type = 'square';
    this.engineSub.type = 'triangle';
    this.engineOsc.frequency.value = 42;
    this.engineOsc2.frequency.value = 84;
    this.engineSub.frequency.value = 28;
    const eMix = ctx.createGain(); eMix.gain.value = 0.45;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;
    this.engineFilter.Q.value = 1.6;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(eMix); eMix.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start(); this.engineSub.start();

    // Spatial passing-traffic vehicle hum
    this.trafficOsc = ctx.createOscillator();
    this.trafficOsc.type = 'sawtooth';
    this.trafficOsc.frequency.value = 58;
    this.trafficFilter = ctx.createBiquadFilter();
    this.trafficFilter.type = 'lowpass';
    this.trafficFilter.frequency.value = 210;
    this.trafficGain = ctx.createGain();
    this.trafficGain.gain.value = 0;
    this.trafficOsc.connect(this.trafficFilter);
    this.trafficFilter.connect(this.trafficGain);
    this.trafficGain.connect(this.ambGain);
    this.trafficOsc.start();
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

  _burstNoise(buf, dur, vol, filterType, freqStart, freqEnd = null, q = 0.8, delay = 0, attack = 0.002, bus = null) {
    if (!this.ctx || !buf) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(40, freqStart), t);
    if (freqEnd !== null) flt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(bus || this.sfxBus);
    src.start(t, Math.random() * 1.1, dur + 0.03);
  },

  _thump(fStart, fEnd, dur, vol, type = 'sine', delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(24, fStart), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(22, fEnd), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.03);
  },

  updateAmbience({ rainIntensity = 0, altitude = 6, riverNear = 0, driving = false, rpm = 0, speed = 0, drifting = false, nearestCarNear = 0, nearestCarSpeed = 0, biomeId = 'vanguard', isNight = false, zombieNear = 0 }) {
    if (!this.ctx || !this.rainGain) return;
    const t = this.ctx.currentTime;
    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.28, t, 0.18);
    const windAmt = Math.min(0.18, 0.03 + Math.max(0, altitude - 12) * 0.0045 + rainIntensity * 0.07);
    this.windGain.gain.setTargetAtTime(windAmt, t, 0.25);

    // Water rushing + sparkling splash texture (strong & unmistakable near rivers/ponds/ocean!)
    const waterMod = 0.85 + Math.sin(t * 2.1) * 0.15;
    this.riverGain.gain.setTargetAtTime(riverNear * 0.26 * waterMod, t, 0.18);
    this.riverGain2.gain.setTargetAtTime(riverNear * 0.095 * (0.7 + Math.sin(t * 3.7) * 0.3), t, 0.18);

    // Nearby city / traffic ambient drone
    const cityAmt = (biomeId === 'vanguard' || biomeId === 'neon') ? 0.035 : 0.01;
    this.cityGain.gain.setTargetAtTime(cityAmt, t, 0.4);

    // Player car engine rumble
    if (driving) {
      const f = 36 + rpm * 92 + Math.min(28, Math.abs(speed) * 0.9);
      this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(f * 1.5, t, 0.05);
      this.engineSub.frequency.setTargetAtTime(Math.max(24, f * 0.52), t, 0.06);
      this.engineFilter.frequency.setTargetAtTime(140 + rpm * 480 + Math.abs(speed) * 8, t, 0.06);
      this.engineGain.gain.setTargetAtTime(0.12 + Math.min(0.14, Math.abs(speed) * 0.004), t, 0.06);
      this.tireGain.gain.setTargetAtTime(drifting ? 0.15 : 0, t, 0.05);
      if (drifting) this.tireFilter.frequency.setTargetAtTime(980 + Math.abs(speed) * 14, t, 0.05);
    } else {
      this.engineGain.gain.setTargetAtTime(0, t, 0.1);
      this.tireGain.gain.setTargetAtTime(0, t, 0.08);
    }

    // Passing AI traffic car spatial hum
    if (nearestCarNear > 0.04) {
      const tf = 46 + nearestCarSpeed * 2.4;
      this.trafficOsc.frequency.setTargetAtTime(tf, t, 0.08);
      this.trafficFilter.frequency.setTargetAtTime(160 + nearestCarNear * 220, t, 0.08);
      this.trafficGain.gain.setTargetAtTime(nearestCarNear * 0.14, t, 0.1);
    } else {
      this.trafficGain.gain.setTargetAtTime(0, t, 0.15);
    }

    // Periodic organic birds / night crickets / zombie groans
    this.ambientTickT -= 0.016;
    if (this.ambientTickT <= 0) {
      this.ambientTickT = 2.4 + Math.random() * 3.8;
      if (zombieNear > 0.2 && Math.random() < 0.72) {
        this.zombieGroan(zombieNear);
      } else if (!driving && (biomeId === 'vanguard' || biomeId === 'verdant' || biomeId === 'monsoon')) {
        if (isNight) {
          // soft cricket pulse
          this._burstNoise(this.noiseBuf, 0.08, 0.02, 'bandpass', 4200, 4000, 10);
          this._burstNoise(this.noiseBuf, 0.08, 0.018, 'bandpass', 4300, 4100, 10, 0.11);
        } else if (Math.random() < 0.45) {
          // subtle distant nature breeze rustle
          this._burstNoise(this.pinkBuf, 0.75, 0.032, 'bandpass', 950, 620, 1.4, 0, 0.18);
        }
      }
    }
  },

  tone(f, dur = 0.15, type = 'sine', vol = 0.14, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(25, f + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.02);
  },

  /* AUTHENTIC SOFT-CLIPPED FIREARM CRACKS — zero tabla/drum sine sweeps! */
  shot(kind = 'rifle') {
    if (!this.ctx) return;
    const v = 0.90 + Math.random() * 0.20;
    const gb = this.gunBus || this.sfxBus;
    if (kind === 'blade') {
      this._burstNoise(this.noiseBuf, 0.14, 0.28, 'bandpass', 2600 * v, 620, 2.2);
      return;
    }
    if (kind === 'emp' || kind === 'plasma') {
      this._burstNoise(this.noiseBuf, 0.032, 0.50, 'bandpass', 3200 * v, 600, 1.2, 0, 0.001, gb);
      this._burstNoise(this.pinkBuf, 0.18, 0.38, 'bandpass', 950 * v, 180, 1.8, 0, 0.002, gb);
      this._burstNoise(this.pinkBuf, 0.26, 0.18, 'lowpass', 420, 90, 0.8, 0.02);
      return;
    }
    if (kind === 'shotgun') {
      // Heavy 12-gauge blast: broadband crack + wide roar + outdoor valley echoes + pump clack
      this._burstNoise(this.noiseBuf, 0.018, 0.95, 'highpass', 1400 * v, 520, 0.6, 0, 0.0008, gb);
      this._burstNoise(this.noiseBuf, 0.085, 0.85, 'bandpass', 880 * v, 210, 0.55, 0, 0.001, gb);
      this._burstNoise(this.pinkBuf, 0.28, 0.78, 'lowpass', 1450 * v, 140, 0.55, 0.004, 0.002, gb);
      this._burstNoise(this.pinkBuf, 0.32, 0.28, 'lowpass', 620, 160, 0.5, 0.07);
      this._burstNoise(this.pinkBuf, 0.44, 0.14, 'lowpass', 440, 120, 0.5, 0.18);
      this._burstNoise(this.noiseBuf, 0.032, 0.18, 'bandpass', 2200, 1100, 2.5, 0.30);
      this._burstNoise(this.noiseBuf, 0.030, 0.16, 'bandpass', 2900, 1600, 2.6, 0.39);
      return;
    }
    if (kind === 'sniper') {
      // Violent supersonic whip crack + heavy powder report + canyon echo reflections
      this._burstNoise(this.noiseBuf, 0.016, 1.0, 'highpass', 1800 * v, 700, 0.55, 0, 0.0006, gb);
      this._burstNoise(this.noiseBuf, 0.068, 0.90, 'bandpass', 1100 * v, 260, 0.55, 0, 0.001, gb);
      this._burstNoise(this.pinkBuf, 0.30, 0.74, 'lowpass', 1800 * v, 130, 0.5, 0.005, 0.002, gb);
      this._burstNoise(this.pinkBuf, 0.38, 0.26, 'lowpass', 680, 150, 0.5, 0.09);
      this._burstNoise(this.pinkBuf, 0.54, 0.16, 'lowpass', 460, 110, 0.5, 0.24);
      this._burstNoise(this.pinkBuf, 0.62, 0.08, 'lowpass', 320, 90, 0.5, 0.42);
      return;
    }
    if (kind === 'smg') {
      // Tight rapid-fire crisp supersonic pop (zero hollow boom)
      this._burstNoise(this.noiseBuf, 0.012, 0.72, 'highpass', 2200 * v, 950, 0.7, 0, 0.0006, gb);
      this._burstNoise(this.noiseBuf, 0.042, 0.56, 'bandpass', 1250 * v, 380, 0.75, 0, 0.001, gb);
      this._burstNoise(this.pinkBuf, 0.095, 0.22, 'lowpass', 720, 180, 0.6, 0.018);
      return;
    }
    if (kind === 'ak47') {
      // Authentic 7.62x39 bark: razor crack + harsh mid-range powder punch + metallic carrier slap + tail
      this._burstNoise(this.noiseBuf, 0.015, 0.96, 'highpass', 1750 * v, 640, 0.6, 0, 0.0006, gb);
      this._burstNoise(this.noiseBuf, 0.058, 0.86, 'bandpass', 960 * v, 280, 0.6, 0, 0.001, gb);
      this._burstNoise(this.pinkBuf, 0.145, 0.58, 'lowpass', 1550 * v, 175, 0.55, 0.004, 0.002, gb);
      this._burstNoise(this.pinkBuf, 0.22, 0.20, 'lowpass', 580, 150, 0.5, 0.055);
      this._burstNoise(this.noiseBuf, 0.018, 0.15, 'bandpass', 3800 * v, 2100, 2.8, 0.036);
      return;
    }
    // Tactical 5.56 Carbine / Rifle crack + crisp dry outdoor snap
    this._burstNoise(this.noiseBuf, 0.013, 0.88, 'highpass', 2000 * v, 780, 0.65, 0, 0.0006, gb);
    this._burstNoise(this.noiseBuf, 0.048, 0.74, 'bandpass', 1150 * v, 320, 0.65, 0, 0.001, gb);
    this._burstNoise(this.pinkBuf, 0.12, 0.42, 'lowpass', 1450 * v, 190, 0.6, 0.003, 0.0015, gb);
    this._burstNoise(this.pinkBuf, 0.19, 0.16, 'lowpass', 620, 160, 0.5, 0.048);
    this._burstNoise(this.noiseBuf, 0.015, 0.12, 'bandpass', 4200 * v, 2500, 3.0, 0.032);
  },

  reload() {
    if (!this.ctx) return;
    // Mag release click -> Mag seat clunk -> Charging handle metallic rack
    this._burstNoise(this.noiseBuf, 0.028, 0.18, 'bandpass', 2400, 1200, 2.8, 0.02);
    this._burstNoise(this.noiseBuf, 0.048, 0.24, 'bandpass', 920, 380, 1.9, 0.42);
    this._burstNoise(this.noiseBuf, 0.032, 0.26, 'bandpass', 3100, 1800, 2.6, 0.78);
    this._burstNoise(this.noiseBuf, 0.028, 0.22, 'bandpass', 2600, 1400, 2.2, 0.86);
  },

  hit() {
    // Crisp flesh/armor hit tick (no musical ping)
    this._burstNoise(this.noiseBuf, 0.028, 0.26, 'bandpass', 2400, 920, 1.2);
    this._burstNoise(this.pinkBuf, 0.045, 0.18, 'lowpass', 420, 140, 0.9);
  },
  kill() {
    this._burstNoise(this.pinkBuf, 0.28, 0.34, 'lowpass', 460, 95, 0.8);
    this._burstNoise(this.noiseBuf, 0.06, 0.22, 'bandpass', 1800, 520, 1.2);
  },
  carImpact(heavy = true) {
    if (!this.ctx) return;
    const g = heavy ? 1.0 : 0.65;
    // Metallic bumper crunch + heavy body thump + brief tire chirp
    this._burstNoise(this.noiseBuf, 0.14, 0.58 * g, 'bandpass', 1400, 320, 1.2, 0, 0.001, this.gunBus || this.sfxBus);
    this._burstNoise(this.pinkBuf, 0.28, 0.62 * g, 'lowpass', 520, 85, 0.6);
    this._thump(92, 32, 0.16, 0.45 * g, 'triangle');
  },
  zombieGroan(vol = 0.5) {
    if (!this.ctx) return;
    const v = Math.min(0.18, vol * 0.14);
    this._burstNoise(this.pinkBuf, 0.58, v, 'bandpass', 210, 130, 3.2, 0, 0.12);
    this._thump(96, 62, 0.52, v * 0.65, 'sawtooth');
  },
  explosion() {
    const gb = this.gunBus || this.sfxBus;
    this._burstNoise(this.noiseBuf, 0.06, 0.85, 'highpass', 900, 260, 0.6, 0, 0.001, gb);
    this._burstNoise(this.pinkBuf, 1.5, 0.82, 'lowpass', 680, 62, 0.55, 0.008);
    this._burstNoise(this.noiseBuf, 0.42, 0.45, 'bandpass', 950, 180, 0.7, 0.03);
    this._thump(84, 22, 0.68, 0.56, 'sine');
  },
  pickup() { this.tone(620, 0.08, 'sine', 0.10); setTimeout(() => this.tone(880, 0.11, 'sine', 0.10), 70); },
  heal() { this.tone(440, 0.15, 'sine', 0.10, 180); setTimeout(() => this.tone(660, 0.22, 'triangle', 0.09, 100), 110); },
  scan() { this.tone(680, 0.34, 'sine', 0.08, 420); },
  thunder() {
    this._burstNoise(this.pinkBuf, 2.8, 0.52, 'lowpass', 220, 58, 0.6, 0, 0.08);
    this._thump(54, 24, 1.6, 0.24, 'sine');
  },
  horn() {
    this.tone(310, 0.28, 'sawtooth', 0.065);
    this.tone(392, 0.28, 'triangle', 0.065);
  },

  /* Distinct Surface-Aware Walk vs Sprint Footsteps + Swimming Stroke (never plays idle!) */
  step(surface = 'dirt', sprint = false) {
    if (!this.ctx) return;
    const p = 0.88 + Math.random() * 0.24;
    if (surface === 'water') {
      // Rhythmic hand-scoop stroke + gentle water spray droplets
      this._burstNoise(this.noiseBuf, sprint ? 0.22 : 0.18, sprint ? 0.28 : 0.16, 'bandpass', (sprint ? 1650 : 1200) * p, 480, 1.15, 0, 0.015);
      this._burstNoise(this.pinkBuf, 0.24, sprint ? 0.22 : 0.13, 'lowpass', 780, 260, 0.7, 0.02, 0.02);
    } else if (surface === 'road') {
      if (sprint) {
        // Hard energetic boot strike + sharp heel scuff
        this._burstNoise(this.noiseBuf, 0.042, 0.28, 'bandpass', 1480 * p, 420, 1.2);
        this._burstNoise(this.pinkBuf, 0.055, 0.24, 'lowpass', 420 * p, 140, 0.8);
      } else {
        // Soft natural walking heel-toe tap
        this._burstNoise(this.pinkBuf, 0.048, 0.10, 'bandpass', 520 * p, 190, 1.4, 0, 0.008);
      }
    } else if (surface === 'snow') {
      this._burstNoise(this.noiseBuf, sprint ? 0.11 : 0.09, sprint ? 0.24 : 0.11, 'bandpass', (sprint ? 2100 : 1450) * p, 620, 0.9, 0, sprint ? 0.006 : 0.018);
    } else if (surface === 'wood') {
      this._burstNoise(this.pinkBuf, sprint ? 0.068 : 0.055, sprint ? 0.28 : 0.14, 'bandpass', (sprint ? 620 : 380) * p, 180, 2.2);
      if (sprint) this._burstNoise(this.noiseBuf, 0.032, 0.16, 'bandpass', 1500 * p, 640, 1.4);
    } else {
      // Grass / dirt / gravel — clearly heavier/brighter crunch on sprint vs soft shuffle on walk
      if (sprint) {
        this._burstNoise(this.noiseBuf, 0.072, 0.26, 'bandpass', 1550 * p, 480, 0.95);
        this._burstNoise(this.pinkBuf, 0.088, 0.28, 'lowpass', 620 * p, 160, 0.75);
      } else {
        this._burstNoise(this.pinkBuf, 0.075, 0.11, 'bandpass', 680 * p, 260, 1.2, 0, 0.012);
      }
    }
  },
  splash() {
    if (!this.ctx) return;
    // Layered plunge splash: low water displacement + frothy bubbles + high spray
    this._burstNoise(this.pinkBuf, 0.48, 0.36, 'lowpass', 980, 220, 0.65, 0, 0.005);
    this._burstNoise(this.noiseBuf, 0.38, 0.32, 'bandpass', 1950, 520, 0.9, 0.015, 0.008);
    this._burstNoise(this.noiseBuf, 0.22, 0.18, 'highpass', 2600, 1100, 0.8, 0.06, 0.01);
  },
  jump() {
    this._burstNoise(this.pinkBuf, 0.085, 0.16, 'bandpass', 580, 220, 1.1);
  },
  fallImpact(dmg = 20, fatal = false) {
    const s = fatal ? 1.5 : Math.min(1.2, 0.55 + dmg / 65);
    this._burstNoise(this.pinkBuf, fatal ? 0.42 : 0.20, 0.52 * s, 'lowpass', 540, 95, 0.75);
    this._burstNoise(this.noiseBuf, fatal ? 0.16 : 0.08, 0.32 * s, 'bandpass', 1400, 380, 1.1);
    this._thump(86, 26, fatal ? 0.32 : 0.14, 0.38 * s, 'sine');
  },
  hurt() {
    // Realistic sharp breathy human grunt / exhale + dull body impact (no synth beep!)
    this._burstNoise(this.pinkBuf, 0.18, 0.30, 'bandpass', 420, 190, 2.4, 0, 0.005);
    this._burstNoise(this.pinkBuf, 0.12, 0.22, 'lowpass', 260, 90, 0.9);
  },
  door() {
    this._burstNoise(this.pinkBuf, 0.11, 0.20, 'bandpass', 480, 180, 1.4);
    this._burstNoise(this.noiseBuf, 0.032, 0.18, 'bandpass', 1800, 900, 2.2, 0.04);
  },
  radio() { this.tone(900, 0.035, 'sine', 0.045); setTimeout(() => this.tone(680, 0.04, 'sine', 0.04), 55); },
  ui() { this.tone(520, 0.038, 'sine', 0.065); },
  quest() {
    this.tone(392, 0.14, 'triangle', 0.12);
    setTimeout(() => this.tone(494, 0.14, 'triangle', 0.12), 115);
    setTimeout(() => this.tone(587, 0.26, 'triangle', 0.13), 230);
  },

  /* Subtle cinematic ambient score */
  startMusic() {
    if (!this.ctx || this.started) return;
    this.started = true;
    this.musicOn = true;
    const chords = [
      [146.8, 220.0, 261.6, 329.6],
      [116.5, 174.6, 220.0, 293.7],
      [130.8, 196.0, 246.9, 293.7],
      [110.0, 164.8, 196.0, 261.6],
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
        f.frequency.setValueAtTime(240, t);
        f.frequency.linearRampToValueAtTime(560, t + 3.0);
        f.frequency.linearRampToValueAtTime(220, t + 6.2);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.06 : 0.032, t + 1.8);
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
