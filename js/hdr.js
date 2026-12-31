/* SURVIVOR SPARK v13 — HDR Post-Processing Pipeline (PC + Mobile Safe):
   - Linear half-float scene target (auto-falls back to UnsignedByteType when unsupported)
   - Full GLSL ES 1.00-safe NaN / Inf / negative sanitization in EVERY pass
   - HDR Bright-Pass Bloom (3-pass PC / 2-pass quarter-res Mobile)
   - Real Screen-Space Volumetric Light / Sun God-Rays pass (occluded shafts through forest!)
   - Camera-Velocity Directional Motion Blur (subtle, toggleable, zero idle smear)
   - Cinematic ACES Filmic Color Grading (per-biome lift/gamma/gain, contrast, saturation, vignette, dither)
   - Procedural Day & Night HDRI PMREM Sky Environments (Milky Way + moon + stars at night!) */
import * as THREE from '../lib/three.module.js';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/* GLSL ES 1.00-safe NaN/Inf/negative sanitizer */
const SANITIZE_FN = `
vec3 safeHDR(vec3 c) {
  float r = (c.r >= 0.0 && c.r < 32.0) ? c.r : 0.0;
  float g = (c.g >= 0.0 && c.g < 32.0) ? c.g : 0.0;
  float b = (c.b >= 0.0 && c.b < 32.0) ? c.b : 0.0;
  return vec3(r, g, b);
}`;

const BRIGHT_FRAG = `
uniform sampler2D tDiffuse; uniform float uThreshold; uniform float uKnee; varying vec2 vUv;
${SANITIZE_FN}
void main(){
  vec3 c = min(safeHDR(texture2D(tDiffuse, vUv).rgb), vec3(6.0));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float w = smoothstep(uThreshold, uThreshold + uKnee, l);
  gl_FragColor = vec4(c * w, 1.0);
}`;

const BLUR_FRAG = `
uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
${SANITIZE_FN}
void main(){
  vec3 c = safeHDR(texture2D(tDiffuse, vUv).rgb) * 0.2270270270;
  vec2 o1 = uTexel * 1.3846153846, o2 = uTexel * 3.2307692308;
  c += (safeHDR(texture2D(tDiffuse, vUv + o1).rgb) + safeHDR(texture2D(tDiffuse, vUv - o1).rgb)) * 0.3162162162;
  c += (safeHDR(texture2D(tDiffuse, vUv + o2).rgb) + safeHDR(texture2D(tDiffuse, vUv - o2).rgb)) * 0.0702702703;
  gl_FragColor = vec4(min(safeHDR(c), vec3(8.0)), 1.0);
}`;

/* Volumetric Light / Sun God-Rays pass (radial scattering from screen-space sun position) */
const GODRAYS_FRAG = `
uniform sampler2D tScene;
uniform vec2 uSunUv;
uniform float uWeight;
uniform vec3 uRayColor;
varying vec2 vUv;
${SANITIZE_FN}
void main(){
  if (uWeight <= 0.001) { gl_FragColor = vec4(0.0); return; }
  vec2 delta = (vUv - uSunUv) * (0.72 / 14.0);
  vec2 uv = vUv;
  float decay = 1.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 14; i++) {
    uv -= delta;
    vec2 suv = clamp(uv, vec2(0.0), vec2(1.0));
    vec3 s = safeHDR(texture2D(tScene, suv).rgb);
    float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
    // Only bright sky/sun openings emit volumetric light shafts (blocked by trees/rocks!)
    float mask = smoothstep(0.68, 1.45, lum);
    acc += s * mask * decay;
    decay *= 0.90;
  }
  acc /= 14.0;
  float falloff = 1.0 - smoothstep(0.12, 1.15, length(vUv - uSunUv));
  gl_FragColor = vec4(min(acc * uRayColor * uWeight * (0.35 + falloff * 0.95), vec3(1.4)), 1.0);
}`;

/* Composite + Camera-Velocity Motion Blur + Cinematic ACES Color Grading */
const COMP_FRAG = `
uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tRays;
uniform float uBloom; uniform float uExposure; uniform float uVignette; uniform float uSat;
uniform float uContrast;
uniform vec3 uLift; uniform vec3 uGain;
uniform vec2 uBlurVec;
uniform float uRaysAmt;
varying vec2 vUv;
${SANITIZE_FN}
vec3 aces(vec3 x){
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
float hash12(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
void main(){
  vec3 c;
  float bLen = length(uBlurVec);
  if (bLen > 0.0005) {
    vec2 bv = normalize(uBlurVec) * min(bLen, 0.018);
    c  = safeHDR(texture2D(tScene, clamp(vUv - bv * 1.5, 0.0, 1.0)).rgb) * 0.12;
    c += safeHDR(texture2D(tScene, clamp(vUv - bv * 0.75, 0.0, 1.0)).rgb) * 0.22;
    c += safeHDR(texture2D(tScene, vUv).rgb) * 0.32;
    c += safeHDR(texture2D(tScene, clamp(vUv + bv * 0.75, 0.0, 1.0)).rgb) * 0.22;
    c += safeHDR(texture2D(tScene, clamp(vUv + bv * 1.5, 0.0, 1.0)).rgb) * 0.12;
  } else {
    c = safeHDR(texture2D(tScene, vUv).rgb);
  }
  c += safeHDR(texture2D(tBloom, vUv).rgb) * uBloom;
  c += safeHDR(texture2D(tRays, vUv).rgb) * uRaysAmt;

  // Exposure + cinematic ACES Filmic tone map
  c *= uExposure;
  c = aces(max(c, vec3(0.0)));

  // Per-biome Lift / Gain color grading + contrast + saturation
  c = clamp(c * uGain + uLift * (1.0 - c), 0.0, 1.0);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(vec3(0.0), mix(vec3(l), c, uSat));
  c = clamp(mix(c, c * c * (3.0 - 2.0 * c), uContrast), 0.0, 1.0);

  // Subtle filmic vignette
  float d = length(vUv - 0.5);
  c *= 1.0 - uVignette * smoothstep(0.46, 0.98, d);

  // Linear -> sRGB with gentle anti-banding dither
  c = pow(max(c, vec3(1e-5)), vec3(1.0 / 2.2));
  c += (hash12(gl_FragCoord.xy) - 0.5) * (1.0 / 255.0);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/* Procedural Day HDR sky environment -> PMREM texture (safe exponents for mobile GPUs) */
export function createSkyEnvironment(renderer) {
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(60, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 ground  = vec3(0.16, 0.17, 0.13);
        vec3 horizon = vec3(0.95, 0.78, 0.58);
        vec3 zenith  = vec3(0.22, 0.48, 0.88);
        vec3 col = mix(ground, horizon, smoothstep(0.42, 0.51, h));
        col = mix(col, zenith, smoothstep(0.51, 0.94, h));
        vec3 sunDir = normalize(vec3(0.45, 0.55, 0.35));
        float mu = max(dot(vDir, sunDir), 0.0001);
        col += vec3(1.0, 0.84, 0.62) * pow(mu, 8.0) * 1.6;
        col += vec3(1.0, 0.92, 0.78) * pow(mu, 96.0) * 6.5;
        col = clamp(col, 0.0, 10.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(geo, mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  geo.dispose(); mat.dispose();
  return rt.texture;
}

/* Procedural Night HDRI environment (Milky Way, stars, moon glow, cool indigo atmospheric bounce!) */
export function createNightEnvironment(renderer) {
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(60, 40, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      float h3(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vDir);
        float up = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 ground = vec3(0.02, 0.03, 0.05);
        vec3 hor    = vec3(0.09, 0.14, 0.26);
        vec3 zen    = vec3(0.015, 0.03, 0.08);
        vec3 col = mix(ground, hor, smoothstep(0.42, 0.51, up));
        col = mix(col, zen, smoothstep(0.51, 0.96, up));
        if (d.y > 0.0) {
          // Subtle diagonal Milky Way band
          float band = exp(-pow((d.x * 0.65 - d.z * 0.5 + d.y * 0.45) * 4.5, 2.0));
          col += vec3(0.10, 0.13, 0.24) * band * smoothstep(0.0, 0.35, d.y);
          // Crisp star glints for metallic night reflections
          float st = h3(floor(d * 180.0));
          if (st > 0.996) col += vec3(0.85, 0.92, 1.0) * (st - 0.996) * 1400.0;
        }
        // Bright silver moon lobe for water/car specular highlights at night
        vec3 moonDir = normalize(vec3(0.32, 0.46, -0.82));
        float mu = max(dot(d, moonDir), 0.0001);
        col += vec3(0.48, 0.66, 0.98) * pow(mu, 10.0) * 1.1;
        col += vec3(0.88, 0.94, 1.0) * pow(mu, 96.0) * 5.2;
        gl_FragColor = vec4(clamp(col, 0.0, 8.0), 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(geo, mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  geo.dispose(); mat.dispose();
  return rt.texture;
}

export function createHDRComposer(renderer, scene, camera, softwareGL, isMobile = false) {
  const gl = renderer.getContext();
  const isWebGL2 = !!renderer.capabilities?.isWebGL2;
  const hasFloatRT = isWebGL2
    ? !!gl.getExtension('EXT_color_buffer_float')
    : !!(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('OES_texture_half_float'));
  const rtType = hasFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const canMsaa = isWebGL2 && hasFloatRT && !softwareGL && !isMobile;

  const rtScene = new THREE.WebGLRenderTarget(2, 2, {
    type: rtType,
    depthBuffer: true,
    samples: canMsaa ? 4 : 0,
  });
  const rtBloomA = new THREE.WebGLRenderTarget(2, 2, { type: rtType, depthBuffer: false });
  const rtBloomB = new THREE.WebGLRenderTarget(2, 2, { type: rtType, depthBuffer: false });
  const rtRays   = new THREE.WebGLRenderTarget(2, 2, { type: rtType, depthBuffer: false });

  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quadScene.add(quad);

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uThreshold: { value: 1.12 }, uKnee: { value: 0.38 } },
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() } },
  });
  const raysMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: GODRAYS_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null },
      uSunUv: { value: new THREE.Vector2(0.5, 0.72) },
      uWeight: { value: 0.42 },
      uRayColor: { value: new THREE.Color(1.0, 0.92, 0.76) },
    },
  });
  const compMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: COMP_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tBloom: { value: null }, tRays: { value: null },
      uBloom: { value: isMobile ? 0.22 : 0.28 },
      uRaysAmt: { value: isMobile ? 0.22 : 0.38 },
      uExposure: { value: 1.16 },
      uVignette: { value: 0.22 },
      uSat: { value: 1.18 },
      uContrast: { value: 0.20 },
      uLift: { value: new THREE.Vector3(0.0, 0.004, 0.01) },
      uGain: { value: new THREE.Vector3(1.02, 1.0, 0.97) },
      uBlurVec: { value: new THREE.Vector2(0, 0) },
    },
  });

  function fsPass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  let mobileMode = isMobile;
  let motionBlurOn = !isMobile;
  let raysOn = true;
  let tierCur = 'high';

  function resize(w, h) {
    const pr = renderer.getPixelRatio();
    const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
    rtScene.setSize(W, H);
    const shift = mobileMode ? 2 : 1;
    const bw = Math.max(2, W >> shift), bh = Math.max(2, H >> shift);
    rtBloomA.setSize(bw, bh); rtBloomB.setSize(bw, bh);
    rtRays.setSize(Math.max(2, W >> 2), Math.max(2, H >> 2));
  }

  let enabled = hasFloatRT;
  function setQuality(tier) {
    tierCur = tier;
    enabled = hasFloatRT && tier !== 'low';
    const hi = tier === 'extreme' || tier === 'ultra' || tier === 'high';
    rtScene.samples = (canMsaa && !mobileMode && hi) ? 4 : 0;
    brightMat.uniforms.uThreshold.value = tier === 'extreme' ? 1.18 : 1.06;
    compMat.uniforms.uBloom.value = tier === 'extreme' ? (mobileMode ? 0.24 : 0.30) : (mobileMode ? 0.20 : 0.25);
    compMat.uniforms.uContrast.value = tier === 'extreme' ? 0.24 : 0.18;
    compMat.uniforms.uSat.value = tier === 'extreme' ? 1.22 : 1.15;
    renderer.toneMapping = enabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  }
  function setMobile(m) {
    mobileMode = !!m;
    const hi = tierCur === 'extreme' || tierCur === 'ultra' || tierCur === 'high';
    rtScene.samples = (canMsaa && !mobileMode && hi) ? 4 : 0;
    compMat.uniforms.uBloom.value = mobileMode ? 0.22 : 0.28;
  }

  const _sunWorld = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  function setSunWorld(sunDir, colorRGB, intensity = 1.0) {
    if (!sunDir) return;
    camera.getWorldDirection(_camFwd);
    const facing = _camFwd.dot(sunDir); // >0 means looking toward sun!
    _sunWorld.copy(camera.position).addScaledVector(sunDir, 900).project(camera);
    const sx = _sunWorld.x * 0.5 + 0.5;
    const sy = _sunWorld.y * 0.5 + 0.5;
    raysMat.uniforms.uSunUv.value.set(sx, sy);
    const vis = facing > 0.05 ? Math.min(1, (facing - 0.05) * 1.4) : 0;
    const onScreen = sx > -0.35 && sx < 1.35 && sy > -0.25 && sy < 1.45 ? 1 : 0;
    raysMat.uniforms.uWeight.value = (raysOn && !softwareGL && tierCur !== 'low') ? vis * onScreen * Math.min(1.0, intensity) * (tierCur === 'extreme' ? 0.52 : mobileMode ? 0.24 : 0.42) : 0;
    if (colorRGB) raysMat.uniforms.uRayColor.value.setRGB(colorRGB[0], colorRGB[1], colorRGB[2]);
  }

  function setColorGrade(g = {}) {
    if (g.exposure !== undefined) compMat.uniforms.uExposure.value = g.exposure;
    if (g.sat !== undefined) compMat.uniforms.uSat.value = g.sat;
    if (g.contrast !== undefined) compMat.uniforms.uContrast.value = g.contrast;
    if (g.lift) compMat.uniforms.uLift.value.set(g.lift[0], g.lift[1], g.lift[2]);
    if (g.gain) compMat.uniforms.uGain.value.set(g.gain[0], g.gain[1], g.gain[2]);
  }

  function setMotionBlurVec(vx, vy) {
    if (!motionBlurOn || mobileMode || tierCur === 'low') {
      compMat.uniforms.uBlurVec.value.set(0, 0);
      return;
    }
    compMat.uniforms.uBlurVec.value.set(vx, vy);
  }

  function render() {
    if (!enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera);

    // Volumetric light / sun god-rays (quarter-res)
    const doRays = raysMat.uniforms.uWeight.value > 0.005;
    if (doRays) {
      raysMat.uniforms.tScene.value = rtScene.texture;
      fsPass(raysMat, rtRays);
      compMat.uniforms.uRaysAmt.value = mobileMode ? 0.28 : 0.48;
    } else {
      compMat.uniforms.uRaysAmt.value = 0;
    }

    // Bright-pass bloom
    brightMat.uniforms.tDiffuse.value = rtScene.texture;
    fsPass(brightMat, rtBloomA);
    const passes = mobileMode ? 2 : 3;
    for (let i = 0; i < passes; i++) {
      blurMat.uniforms.tDiffuse.value = rtBloomA.texture;
      blurMat.uniforms.uTexel.value.set(1 / rtBloomA.width, 0);
      fsPass(blurMat, rtBloomB);
      blurMat.uniforms.tDiffuse.value = rtBloomB.texture;
      blurMat.uniforms.uTexel.value.set(0, 1 / rtBloomA.height);
      fsPass(blurMat, rtBloomA);
    }
    compMat.uniforms.tScene.value = rtScene.texture;
    compMat.uniforms.tBloom.value = rtBloomA.texture;
    compMat.uniforms.tRays.value = rtRays.texture;
    renderer.setRenderTarget(null);
    fsPass(compMat, null);
  }

  function dispose() {
    rtScene.dispose(); rtBloomA.dispose(); rtBloomB.dispose(); rtRays.dispose();
    brightMat.dispose(); blurMat.dispose(); raysMat.dispose(); compMat.dispose();
    quad.geometry.dispose();
  }

  return {
    render, resize, setQuality, setMobile, dispose,
    setBloom: (v) => { compMat.uniforms.uBloom.value = v; },
    setSunWorld, setColorGrade, setMotionBlurVec,
    setMotionBlur: (v) => { motionBlurOn = !!v; },
    setVolumetrics: (v) => { raysOn = !!v; },
  };
}
