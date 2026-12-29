/* HDR graphics pipeline (PC + Mobile Safe):
   - Linear half-float scene target (auto-falls back to UnsignedByte / direct ACES when unsupported)
   - Full NaN / Inf / negative sanitization in EVERY pass so a bad fragment can NEVER smear black blocks
   - Safe pow() exponents in procedural PMREM sky IBL (prevents mobile HalfFloat overflow)
   - Disables MSAA HalfFloat samples on mobile & software GL for zero driver corruption */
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

const COMP_FRAG = `
uniform sampler2D tScene; uniform sampler2D tBloom;
uniform float uBloom; uniform float uExposure; uniform float uVignette; uniform float uSat;
varying vec2 vUv;
${SANITIZE_FN}
vec3 aces(vec3 x){
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
void main(){
  vec3 c = safeHDR(texture2D(tScene, vUv).rgb);
  c += safeHDR(texture2D(tBloom, vUv).rgb) * uBloom;
  float d = length(vUv - 0.5);
  c *= 1.0 - uVignette * smoothstep(0.45, 0.96, d);
  c *= uExposure;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(vec3(0.0), mix(vec3(l), c, uSat));
  c = clamp(c, 0.0, 4.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.14); /* crisp HDR filmic contrast */
  c = aces(c);
  c = pow(max(c, vec3(1e-5)), vec3(1.0 / 2.2));
  gl_FragColor = vec4(c, 1.0);
}`;

/* Procedural HDR sky environment -> PMREM texture (safe exponents for mobile GPUs) */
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
        vec3 ground  = vec3(0.18, 0.16, 0.14);
        vec3 horizon = vec3(0.95, 0.76, 0.54);
        vec3 zenith  = vec3(0.26, 0.48, 0.86);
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

  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quadScene.add(quad);

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uThreshold: { value: 0.90 }, uKnee: { value: 0.45 } },
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() } },
  });
  const compMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: COMP_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tBloom: { value: null },
      uBloom: { value: isMobile ? 0.32 : 0.42 },
      uExposure: { value: 1.12 }, uVignette: { value: 0.22 }, uSat: { value: 1.15 },
    },
  });

  function fsPass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  let mobileMode = isMobile;
  function resize(w, h) {
    const pr = renderer.getPixelRatio();
    const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
    rtScene.setSize(W, H);
    const shift = mobileMode ? 2 : 1; // quarter-res bloom on mobile = silky FPS
    const bw = Math.max(2, W >> shift), bh = Math.max(2, H >> shift);
    rtBloomA.setSize(bw, bh); rtBloomB.setSize(bw, bh);
  }

  let enabled = hasFloatRT;
  function setQuality(tier) {
    enabled = hasFloatRT && tier !== 'low';
    rtScene.samples = (canMsaa && !mobileMode && (tier === 'ultra' || tier === 'high')) ? 4 : 0;
    renderer.toneMapping = enabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  }
  function setMobile(m) {
    mobileMode = !!m;
    rtScene.samples = (canMsaa && !mobileMode) ? 4 : 0;
    compMat.uniforms.uBloom.value = mobileMode ? 0.32 : 0.42;
  }

  function render() {
    if (!enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera);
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
    renderer.setRenderTarget(null);
    fsPass(compMat, null);
  }

  function dispose() {
    rtScene.dispose(); rtBloomA.dispose(); rtBloomB.dispose();
    brightMat.dispose(); blurMat.dispose(); compMat.dispose();
    quad.geometry.dispose();
  }

  return { render, resize, setQuality, setMobile, dispose, setBloom: (v) => { compMat.uniforms.uBloom.value = v; } };
}
