/* HDR graphics pipeline: linear half-float scene target, bright-pass + gaussian bloom,
   ACES tone-map composite with vignette, and a PMREM sky environment for PBR reflections. */
import * as THREE from '../lib/three.module.js';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT_FRAG = `
uniform sampler2D tDiffuse; uniform float uThreshold; uniform float uKnee; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float w = smoothstep(uThreshold, uThreshold + uKnee, l);
  gl_FragColor = vec4(c * w, 1.0);
}`;

const BLUR_FRAG = `
uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
  vec2 o1 = uTexel * 1.3846153846, o2 = uTexel * 3.2307692308;
  c += (texture2D(tDiffuse, vUv + o1).rgb + texture2D(tDiffuse, vUv - o1).rgb) * 0.3162162162;
  c += (texture2D(tDiffuse, vUv + o2).rgb + texture2D(tDiffuse, vUv - o2).rgb) * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const COMP_FRAG = `
uniform sampler2D tScene; uniform sampler2D tBloom;
uniform float uBloom; uniform float uExposure; uniform float uVignette; uniform float uSat;
varying vec2 vUv;
vec3 aces(vec3 x){
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
void main(){
  vec3 c = texture2D(tScene, vUv).rgb;
  c += texture2D(tBloom, vUv).rgb * uBloom;
  float d = length(vUv - 0.5);
  c *= 1.0 - uVignette * smoothstep(0.42, 0.95, d);
  c *= uExposure;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = clamp(c, 0.0, 4.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.18); /* filmic contrast S-curve */
  c = aces(c);
  c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  gl_FragColor = vec4(c, 1.0);
}`;

/* Procedural HDR sky environment -> PMREM texture (gives every PBR material
   image-based lighting: metal reflections, softer ambient occlusion feel). */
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
        vec3 ground  = vec3(0.16, 0.13, 0.10);
        vec3 horizon = vec3(1.0, 0.75, 0.5);
        vec3 zenith  = vec3(0.25, 0.44, 0.82);
        vec3 col = mix(ground, horizon, smoothstep(0.44, 0.505, h));
        col = mix(col, zenith, smoothstep(0.505, 0.94, h));
        vec3 sunDir = normalize(vec3(0.45, 0.55, 0.35));
        float mu = max(dot(vDir, sunDir), 0.0);
        col += vec3(1.0, 0.82, 0.6) * pow(mu, 8.0) * 2.2;
        col += vec3(1.0, 0.9, 0.75) * pow(mu, 200.0) * 26.0;
        col += vec3(1.0, 0.86, 0.7) * pow(mu, 900.0) * 40.0; /* blazing HDR sun core */
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(geo, mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  geo.dispose(); mat.dispose();
  return rt.texture;
}

export function createHDRComposer(renderer, scene, camera, softwareGL) {
  const rtScene = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: true, samples: softwareGL ? 0 : 4 });
  const rtBloomA = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const rtBloomB = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });

  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quadScene.add(quad);

  const brightMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uThreshold: { value: 0.85 }, uKnee: { value: 0.5 } },
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() } },
  });
  const compMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: COMP_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tBloom: { value: null },
      uBloom: { value: 0.82 }, uExposure: { value: 1.26 }, uVignette: { value: 0.24 }, uSat: { value: 1.12 },
    },
  });

  function fsPass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  function resize(w, h) {
    const pr = renderer.getPixelRatio();
    const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
    rtScene.setSize(W, H);
    const bw = Math.max(2, W >> 1), bh = Math.max(2, H >> 1);
    rtBloomA.setSize(bw, bh); rtBloomB.setSize(bw, bh);
  }

  let enabled = true;
  function setQuality(tier) {
    enabled = tier !== 'low';
    rtScene.samples = (!softwareGL && (tier === 'ultra' || tier === 'high')) ? 4 : 0;
    renderer.toneMapping = enabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  }

  function render() {
    if (!enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera);
    brightMat.uniforms.tDiffuse.value = rtScene.texture;
    fsPass(brightMat, rtBloomA);
    for (let i = 0; i < 3; i++) {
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

  return { render, resize, setQuality, dispose, setBloom: (v) => { compMat.uniforms.uBloom.value = v; } };
}
