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

  _burstNoise(buf, dur, vol, filterType, freqStart, freqEnd = null, q = 0.8, delay = 0, attack = 0.002) {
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
    src.connect(flt); flt.connect(g); g.connect(this.sfxBus);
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

  /* AUTHENTIC PUNCHY GUNSHOTS — zero cartoon whining/cry sweeps! */
  shot(kind = 'rifle') {
    if (!this.ctx) return;
    const v = 0.92 + Math.random() * 0.16;
    if (kind === 'blade') {
      this._burstNoise(this.noiseBuf, 0.16, 0.24, 'bandpass', 2400 * v, 650, 2.2);
      return;
    }
    if (kind === 'emp' || kind === 'plasma') {
      this._burstNoise(this.pinkBuf, 0.18, 0.28, 'bandpass', 1400 * v, 240, 1.5);
      this._thump(150 * v, 42, 0.22, 0.34, 'sine');
      this._burstNoise(this.noiseBuf, 0.05, 0.18, 'highpass', 2800, 1400, 1.0);
      return;
    }
    if (kind === 'shotgun') {
      // Heavy booming 12-gauge blast + pump clack
      this._burstNoise(this.noiseBuf, 0.055, 0.62, 'highpass', 1900, 900, 0.7);
      this._burstNoise(this.pinkBuf, 0.28, 0.64, 'lowpass', 2200 * v, 180, 0.6);
      this._thump(128 * v, 32, 0.22, 0.56, 'sine');
      this._burstNoise(this.pinkBuf, 0.36, 0.18, 'lowpass', 620, 160, 0.5, 0.05);
      this._burstNoise(this.noiseBuf, 0.04, 0.16, 'bandpass', 1800, 1200, 2.2, 0.32);
      return;
    }
    if (kind === 'sniper') {
      // Sharp supersonic crack + deep chest boom + long valley echo
      this._burstNoise(this.noiseBuf, 0.04, 0.70, 'highpass', 2400, 1100, 0.6);
      this._burstNoise(this.pinkBuf, 0.36, 0.62, 'lowpass', 2800 * v, 190, 0.5);
      this._thump(140 * v, 30, 0.26, 0.60, 'sine');
      this._burstNoise(this.pinkBuf, 0.58, 0.22, 'lowpass', 720, 140, 0.5, 0.11);
      return;
    }
    if (kind === 'smg') {
      // Crisp rapid-fire compact crack
      this._burstNoise(this.noiseBuf, 0.025, 0.44, 'bandpass', 2600 * v, 1100, 0.9);
      this._burstNoise(this.pinkBuf, 0.095, 0.36, 'lowpass', 1650 * v, 240, 0.7);
      this._thump(115 * v, 42, 0.07, 0.34, 'sine');
      return;
    }
    if (kind === 'ak47') {
      // Heavy 7.62×39 AK bark: sharp crack + punchy low-mid bark + metallic bolt clack
      this._burstNoise(this.noiseBuf, 0.032, 0.58, 'highpass', 2100 * v, 850, 0.7);
      this._burstNoise(this.pinkBuf, 0.155, 0.52, 'lowpass', 1900 * v, 210, 0.65);
      this._thump(122 * v, 36, 0.105, 0.48, 'sine');
      this._burstNoise(this.noiseBuf, 0.022, 0.14, 'bandpass', 3600, 2200, 2.5, 0.048);
      return;
    }
    // Default tactical Carbine / 5.56 Rifle
    this._burstNoise(this.noiseBuf, 0.026, 0.52, 'highpass', 2400 * v, 950, 0.75);
    this._burstNoise(this.pinkBuf, 0.125, 0.44, 'lowpass', 1800 * v, 240, 0.65);
    this._thump(118 * v, 38, 0.085, 0.42, 'sine');
    this._burstNoise(this.noiseBuf, 0.018, 0.10, 'bandpass', 3900, 2400, 2.8, 0.042);
  },

  reload() {
    if (!this.ctx) return;
    // Mag out click -> Mag in clunk -> Bolt rack snap
    this._burstNoise(this.noiseBuf, 0.035, 0.18, 'bandpass', 1800, 900, 2.4, 0.02);
    this._burstNoise(this.noiseBuf, 0.055, 0.22, 'bandpass', 950, 420, 1.8, 0.42);
    this._burstNoise(this.noiseBuf, 0.045, 0.24, 'bandpass', 2400, 1400, 2.0, 0.78);
    this._thump(130, 75, 0.05, 0.16, 'triangle', 0.78);
  },

  hit() {
    this._burstNoise(this.noiseBuf, 0.038, 0.22, 'bandpass', 2800, 1400, 1.4);
    this._thump(145, 65, 0.055, 0.18, 'triangle');
  },
  kill() {
    this._burstNoise(this.pinkBuf, 0.34, 0.36, 'lowpass', 480, 90, 0.8);
    this._thump(110, 32, 0.26, 0.32, 'sine');
  },
  zombieGroan(vol = 0.5) {
    if (!this.ctx) return;
    const v = Math.min(0.18, vol * 0.14);
    this._burstNoise(this.pinkBuf, 0.58, v, 'bandpass', 210, 130, 3.2, 0, 0.12);
    this._thump(96, 62, 0.52, v * 0.65, 'sawtooth');
  },
  explosion() {
    this._burstNoise(this.pinkBuf, 1.4, 0.72, 'lowpass', 720, 75, 0.55);
    this._burstNoise(this.noiseBuf, 0.35, 0.42, 'bandpass', 1100, 220, 0.7);
    this._thump(92, 24, 0.68, 0.64, 'sine');
  },
  pickup() { this.tone(620, 0.08, 'sine', 0.11); setTimeout(() => this.tone(880, 0.12, 'sine', 0.11), 70); },
  heal() { this.tone(440, 0.16, 'sine', 0.11, 200); setTimeout(() => this.tone(660, 0.24, 'triangle', 0.10, 100), 110); },
  scan() { this.tone(680, 0.36, 'sine', 0.09, 440); },
  thunder() {
    this._burstNoise(this.pinkBuf, 2.8, 0.52, 'lowpass', 220, 58, 0.6, 0, 0.08);
    this._thump(54, 24, 1.6, 0.24, 'sine');
  },
  horn() {
    this.tone(310, 0.28, 'sawtooth', 0.065);
    this.tone(392, 0.28, 'triangle', 0.065);
  },

  /* Surface-aware footsteps (walk vs louder/faster sprint!) */
  step(surface = 'dirt', sprint = false) {
    if (!this.ctx) return;
    const p = 0.88 + Math.random() * 0.24;
    const gain = sprint ? 1.42 : 0.92;
    if (surface === 'water') {
      this._burstNoise(this.noiseBuf, sprint ? 0.18 : 0.14, 0.22 * gain, 'bandpass', 1450 * p, 620, 1.1);
      this._burstNoise(this.pinkBuf, 0.16, 0.18 * gain, 'lowpass', 900, 320, 0.7);
    } else if (surface === 'road') {
      // Crisp hard boot tap on asphalt/concrete
      this._burstNoise(this.noiseBuf, 0.036, 0.13 * gain, 'bandpass', 620 * p, 240, 1.6);
      this._thump(95 * p, 48, 0.035, 0.12 * gain, 'sine');
    } else if (surface === 'snow') {
      // Soft powdery snow crunch
      this._burstNoise(this.noiseBuf, 0.095, 0.16 * gain, 'bandpass', 1800 * p, 700, 0.9);
    } else if (surface === 'wood') {
      this._thump(150 * p, 78, 0.06, 0.20 * gain, 'triangle');
      this._burstNoise(this.pinkBuf, 0.045, 0.12 * gain, 'bandpass', 480 * p, 220, 2.0);
    } else {
      // Grass / dirt / canyon gravel crunch
      this._burstNoise(this.pinkBuf, sprint ? 0.075 : 0.06, 0.18 * gain, 'bandpass', 880 * p, 340, 1.1);
      this._thump(86 * p, 44, 0.042, 0.11 * gain, 'sine');
    }
  },
  splash() {
    if (!this.ctx) return;
    this._burstNoise(this.noiseBuf, 0.36, 0.34, 'bandpass', 1800, 480, 0.9);
    this._burstNoise(this.pinkBuf, 0.42, 0.30, 'lowpass', 1100, 240, 0.6);
    this._thump(120, 42, 0.14, 0.18, 'sine');
  },
  jump() {
    this._burstNoise(this.pinkBuf, 0.075, 0.15, 'bandpass', 540, 240, 1.1);
    this._thump(92, 54, 0.08, 0.12, 'sine');
  },
  fallImpact(dmg = 20, fatal = false) {
    const s = fatal ? 1.5 : Math.min(1.2, 0.55 + dmg / 65);
    this._thump(95, 28, fatal ? 0.36 : 0.18, 0.48 * s, 'sine');
    this._burstNoise(this.pinkBuf, fatal ? 0.38 : 0.16, 0.38 * s, 'lowpass', 640, 140, 0.8);
    if (fatal) this._burstNoise(this.noiseBuf, 0.14, 0.28, 'bandpass', 1600, 480, 1.4, 0.02);
  },
  hurt() {
    // Low muted impact thud + short breathy grunt (NO harsh buzz!)
    this._thump(122, 64, 0.14, 0.26, 'sine');
    this._burstNoise(this.pinkBuf, 0.16, 0.22, 'bandpass', 360, 180, 2.2);
  },
  door() {
    this._thump(110, 48, 0.11, 0.22, 'triangle');
    this._burstNoise(this.pinkBuf, 0.12, 0.14, 'bandpass', 420, 200, 1.4, 0.03);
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
