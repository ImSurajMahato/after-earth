/* SURVIVOR SPARK v13 — Photoreal Open-World Engine (10 Truly Unique 4km Biome Worlds!)
   - Planar water reflection render target (mirrors sky, clouds, trees, mountains & cabins!)
   - Dynamic per-world rebuilding of roads, bridges, buildings (incl. log cabins w/ chimney smoke!),
     Citadel, waterfalls, biome landmarks, dense GPU-instanced pine/broadleaf forests, swaying ferns,
     marsh reeds, floating duckweed, riverbank stones & solid outer-bound colliders!
   - HDR Rayleigh/Mie Sky Dome + Milky Way + Volumetric Clouds + Multi-Layer Ambient Particles! */
import * as THREE from '../lib/three.module.js';
import { mulberry32, clamp, lerp, smoothstep } from './util.js';
import {
  WATER_Y, CITY_Y, CITADEL_Y, CITADEL_CENTER, BASE_ORIGIN,
  ROAD_NODES, ROAD_EDGES, INTERSECTIONS, WATERFALLS, CITY_BUILDINGS, PONDS, MAIN_RIVERS, ACTIVE_LAYOUT,
  naturalTerrainHeight, isRoadSurface, riverDist, pondDist, getRoadY, setActiveWorldBiome,
} from './worldData.js';
import { makeCreature } from './characters.js';
import { WORLD_HIFI } from './worldhifi.js';

export const WEATHER_MODES = ['sunny', 'cloudy', 'fog', 'rain', 'heavyrain', 'storm'];

export function buildWorld(scene, texBank, renderer) {
  const rng = mulberry32(20261230);
  const colliders = [];          // LIVE combined solid colliders (rebuilt cleanly per world!)
  const staticColliders = [];    // Roads, buildings, cabins, bridges, Citadel
  const treeColliders = [];      // Solid visible tree trunks
  const boulderColliders = [];   // Solid outer-bound boulders
  const landmarkColliders = [];  // Biome arches, spires, domes, lighthouse, dish
  const baseColliders = [];      // Visible 3D outpost structures

  const buildingsInfo = [];
  const lamps = [];
  const emissiveWindows = [];
  const neonStrips = [];
  const wettableMats = [];
  const birds = [];
  const mistSprites = [];
  const smokePuffs = [];
  const trafficLights = {};
  const shards = [];
  const lightCones = [];

  const world = {
    colliders,
    buildingsInfo,
    shards,
    trafficLights,
    nightFactor: 0.25,
    rainIntensity: 0,
    weather: 'sunny',
    signalPhase: 0,
    signalGreenNS: true,
    signalGreenEW: false,
    citadelDoorsOpen: false,
    citadelDoorAmt: 0,
    wetAsphaltMat: null,
    activeTheme: null,
    sunDir: new THREE.Vector3(-0.62, 0.22, -0.75).normalize(),
    sunColor: [1, 0.85, 0.6],
    planarEnabled: true,
  };

  function syncColliders() {
    colliders.length = 0;
    colliders.push(...staticColliders, ...boulderColliders, ...treeColliders, ...landmarkColliders, ...baseColliders);
  }

  /* ---------------- 1. HDR Atmospheric Sky Dome + Milky Way + Volumetric Clouds ---------------- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop:       { value: new THREE.Color(0x28477a) },
      uMid:       { value: new THREE.Color(0x7c7a98) },
      uHor:       { value: new THREE.Color(0xf0a668) },
      uSunDir:    { value: new THREE.Vector3(-0.62, 0.22, -0.75).normalize() },
      uSunColor:  { value: new THREE.Color(0xffdba0) },
      uTime:      { value: 0 },
      uCloudAmt:  { value: 0.52 },
      uCloudDark: { value: 0.0 },
      uNight:     { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop, uMid, uHor, uSunDir, uSunColor;
      uniform float uTime, uCloudAmt, uCloudDark, uNight;
      varying vec3 vDir;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        float a = hash(i), b = hash(i+vec2(1,0)), c = hash(i+vec2(0,1)), d = hash(i+vec2(1,1));
        return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
      }
      float fbm(vec2 p){
        float s = 0.0, a = 0.5;
        mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
        for(int i=0;i<4;i++){ s += a * noise(p); p = m*p; a *= 0.5; }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.1, 1.0);
        // Rayleigh zenith gradient + warm horizon scattering band
        vec3 sky = mix(uHor, uMid, smoothstep(-0.02, 0.22, h));
        sky = mix(sky, uTop, smoothstep(0.20, 0.78, h));

        // Mie forward solar scattering + crisp sun disc
        float mu = max(dot(d, normalize(uSunDir)), 0.0001);
        float clearF = 1.0 - uCloudDark * 0.75;
        sky += uSunColor * pow(mu, 7.0) * 0.42 * clearF;
        sky += uSunColor * pow(mu, 180.0) * 2.6 * (1.0 - uCloudDark * 0.9);
        sky += uSunColor * smoothstep(0.9990, 0.9997, mu) * 5.8 * (1.0 - uCloudDark);

        // Night Milky Way galactic dust band
        if (uNight > 0.02 && d.y > 0.0) {
          float band = exp(-pow((d.x * 0.65 - d.z * 0.48 + d.y * 0.42) * 3.8, 2.0));
          float dust = fbm(d.xz / (d.y + 0.35) * 3.2);
          sky += vec3(0.11, 0.14, 0.26) * band * (0.45 + dust * 0.8) * uNight * smoothstep(0.0, 0.28, d.y) * (1.0 - uCloudDark);
        }

        // Layered procedural volumetric FBM clouds with silver sun linings!
        if (d.y > 0.015) {
          vec2 uv = d.xz / (d.y + 0.20) * 1.4;
          float n1 = fbm(uv + vec2(uTime * 0.010, uTime * 0.003));
          float n2 = fbm(uv * 2.2 - vec2(uTime * 0.015, 0.0));
          float dens = smoothstep(0.74 - uCloudAmt * 0.44, 0.96 - uCloudAmt * 0.24, n1 * 0.70 + n2 * 0.36);
          dens *= smoothstep(0.015, 0.14, d.y) * (1.0 - smoothstep(0.86, 1.0, d.y) * 0.22);
          vec3 silver = uSunColor * (pow(mu, 4.0) * 0.95 + 0.18);
          vec3 cLit = mix(mix(uMid * 1.25 + vec3(0.20), silver + vec3(0.32), 0.55), vec3(0.22, 0.26, 0.32), uCloudDark * 0.82);
          vec3 cShd = mix(mix(uTop * 0.65, uHor * 0.55, 0.38), vec3(0.11, 0.14, 0.18), uCloudDark * 0.86);
          vec3 cCol = mix(cShd, cLit, smoothstep(0.18, 0.78, n2 + mu * 0.32));
          sky = mix(sky, cCol, dens * (0.72 + uCloudDark * 0.24));
        }

        gl_FragColor = vec4(clamp(sky, vec3(0.0), vec3(12.0)), 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(2650, 48, 28), skyMat);
  scene.add(skyDome);

  /* Twinkling night stars */
  const starGeo = new THREE.BufferGeometry();
  const starN = 2200, starPos = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) {
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(rng() * 0.88 + 0.06);
    const r = 2400;
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.cos(ph);
    starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starsMat = new THREE.PointsMaterial({ color: 0xeaf2ff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.0, fog: false });
  const starPoints = new THREE.Points(starGeo, starsMat);
  starPoints.visible = false;
  scene.add(starPoints);

  /* Realistic cratered 3D Moon sphere (never blown out like a daytime sun!) */
  const moonGroup = new THREE.Group();
  const moonMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.25,
    map: texBank.moon.map,
    normalMap: texBank.moon.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.96, metalness: 0.0,
    emissive: new THREE.Color(0x9fb8d8),
    emissiveMap: texBank.moon.map,
    emissiveIntensity: 0.16, fog: false,
  });
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(52, 32, 24), moonMat);
  moonMesh.rotation.y = 1.9;
  moonGroup.add(moonMesh);
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texBank.glowTex('rgba(195,220,255,1)', 128),
    transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  moonHalo.scale.set(160, 160, 1);
  moonGroup.add(moonHalo);
  moonGroup.position.set(380, 520, -1180);
  scene.add(moonGroup);

  /* ---------------- 2. Lighting + Atmospheric Fog ---------------- */
  const hemi = new THREE.HemisphereLight(0xb8d4f4, 0x4f4c36, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe0aa, 2.55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  {
    const sc = sun.shadow.camera;
    sc.left = -180; sc.right = 180; sc.top = 180; sc.bottom = -180;
    sc.near = 15; sc.far = 680;
  }
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.045;
  scene.add(sun);
  scene.add(sun.target);

  const moonFill = new THREE.DirectionalLight(0x7aa4e6, 0.55);
  moonFill.position.set(220, 160, -240);
  scene.add(moonFill);

  const fog = new THREE.FogExp2(0xd8b89a, 0.00062);
  scene.fog = fog;
  world.sun = sun; world.hemi = hemi; world.fog = fog;

  /* ---------------- 3. High-Poly 4096×4096m Terrain with Exact Triangle Sampler ---------------- */
  const TERRAIN_SIZE = 4096, TERRAIN_SEG = 192;
  const terrainGridY = new Float32Array((TERRAIN_SEG + 1) * (TERRAIN_SEG + 1));
  let terrainGeoRef = null;

  function syncTerrainGrid(pos) {
    for (let i = 0; i < pos.count; i++) terrainGridY[i] = pos.getY(i);
  }
  world.getGroundY = (x, z) => {
    const stride = TERRAIN_SEG + 1;
    const fx = clamp((x / TERRAIN_SIZE + 0.5) * TERRAIN_SEG, 0, TERRAIN_SEG - 1e-4);
    const fz = clamp((z / TERRAIN_SIZE + 0.5) * TERRAIN_SEG, 0, TERRAIN_SEG - 1e-4);
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const u = fx - ix, v = fz - iz;
    const h00 = terrainGridY[iz * stride + ix];
    const h10 = terrainGridY[iz * stride + ix + 1];
    const h01 = terrainGridY[(iz + 1) * stride + ix];
    const h11 = terrainGridY[(iz + 1) * stride + ix + 1];
    if (u + v <= 1) return h00 + u * (h10 - h00) + v * (h01 - h00);
    return h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  };

  function paintTerrainColors(pal) {
    if (!terrainGeoRef) return;
    const pos = terrainGeoRef.attributes.position;
    const nrm = terrainGeoRef.attributes.normal;
    const cols = terrainGeoRef.attributes.color.array;
    const cLow = new THREE.Color(pal.low);
    const cMid = new THREE.Color(pal.mid);
    const cRock = new THREE.Color(pal.rock);
    const cSand = new THREE.Color(pal.sand);
    const cSnow = new THREE.Color(pal.snow);
    const cMud = new THREE.Color(0x4a3d2d);
    const cTmp = new THREE.Color();
    const isSnowAll = world.activeTheme?.id === 'frostpeak';
    const isForest = world.activeTheme?.id === 'vanguard' || world.activeTheme?.id === 'verdant' || !world.activeTheme;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const slope = 1.0 - clamp(nrm.getY(i), 0, 1);
      // Organic macro tonal variation kills any repetitive tiling!
      const macro = 0.88 + 0.12 * Math.sin(x * 0.017) * Math.cos(z * 0.021) + 0.08 * Math.sin((x + z) * 0.043);
      cTmp.copy(cLow).lerp(cMid, smoothstep(10, 42, y) * 0.78);
      // Sandy/wet muddy riverbanks & pond shorelines (like 7zhgc3.jpg & e1biav.jpg!)
      if (y < WATER_Y + 4.4) {
        const bank = 1.0 - smoothstep(WATER_Y - 0.6, WATER_Y + 4.4, y);
        cTmp.lerp(isForest ? cSand.clone().lerp(cMud, 0.45) : cSand, bank * 0.92);
      }
      // Steep cliffs turn into stratified rock!
      cTmp.lerp(cRock, smoothstep(0.11, 0.30, slope));
      // Alpine snow peaks
      const snowAlt = smoothstep(56, 86, y) * (1.0 - smoothstep(0.45, 0.78, slope));
      cTmp.lerp(cSnow, isSnowAll ? Math.max(0.45, snowAlt * 0.98) : snowAlt * 0.98);
      if (y < WATER_Y - 0.2) cTmp.multiplyScalar(0.52);
      cTmp.multiplyScalar(macro);
      cols[i * 3] = clamp(cTmp.r, 0, 1);
      cols[i * 3 + 1] = clamp(cTmp.g, 0, 1);
      cols[i * 3 + 2] = clamp(cTmp.b, 0, 1);
    }
    terrainGeoRef.attributes.color.needsUpdate = true;
  }

  function rebuildTerrainGeometry(pal) {
    if (!terrainGeoRef) return;
    const pos = terrainGeoRef.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, naturalTerrainHeight(pos.getX(i), pos.getZ(i)));
    syncTerrainGrid(pos);
    pos.needsUpdate = true;
    terrainGeoRef.computeVertexNormals();
    terrainGeoRef.computeBoundingSphere();
    paintTerrainColors(pal);
  }

  const terrainGrassMaps = {
    map: texBank.cloneTiled(texBank.grass.map, 136, 136),
    nrm: texBank.cloneTiled(texBank.grass.normalMap, 136, 136),
    rgh: texBank.cloneTiled(texBank.grass.roughnessMap, 136, 136),
  };
  const terrainNeutralMaps = {
    map: texBank.cloneTiled(texBank.rock.map, 136, 136),
    nrm: texBank.cloneTiled(texBank.rock.normalMap, 136, 136),
    rgh: texBank.cloneTiled(texBank.rock.roughnessMap, 136, 136),
  };
  {
    const g = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_SEG);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, naturalTerrainHeight(pos.getX(i), pos.getZ(i)));
    syncTerrainGrid(pos);
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
    terrainGeoRef = g;
    paintTerrainColors({ low: 0xc2d09e, mid: 0x7b9868, rock: 0x787470, sand: 0xba9c7a, snow: 0xf4f8fc });

    const terrainMat = new THREE.MeshStandardMaterial({
      envMapIntensity: 0.16,
      vertexColors: true,
      map: terrainGrassMaps.map,
      normalMap: terrainGrassMaps.nrm,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: terrainGrassMaps.rgh,
      roughness: 0.98, metalness: 0.0,
    });
    const terrain = new THREE.Mesh(g, terrainMat);
    terrain.receiveShadow = true; terrain.castShadow = false;
    scene.add(terrain);
    world.terrain = terrain; world.terrainMat = terrainMat;
  }

  /* ---------------- 4. Planar-Reflective Water Shader (Real Mirror Reflection of Trees/Sky/Mountains!) ---------------- */
  const reflectRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.UnsignedByteType, depthBuffer: true });
  const reflectCam = new THREE.PerspectiveCamera();
  const reflectClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y + 0.08);
  const reflectTmpPos = new THREE.Vector3();
  const reflectTmpDir = new THREE.Vector3();
  const reflectTmpUp = new THREE.Vector3();
  const reflectTexRes = new THREE.Vector2(1280, 720);

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime:       { value: 0 },
      uSunDir:     { value: new THREE.Vector3(-0.62, 0.22, -0.75).normalize() },
      uSunColor:   { value: new THREE.Color(0xffdba0) },
      uSkyColor:   { value: new THREE.Color(0x9fb8cf) },
      uDeepCol:    { value: new THREE.Color(0.03, 0.22, 0.28) },
      uShalCol:    { value: new THREE.Color(0.12, 0.46, 0.44) },
      uEmissive:   { value: 0.0 },
      uFogColor:   { value: fog.color },
      uFogDensity: { value: fog.density },
      uReflectTex: { value: reflectRT.texture },
      uUseReflect: { value: 0.0 },
      uResolution: { value: reflectTexRes },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += sin(wp.x * 0.11 + uTime * 1.4) * 0.05 + cos(wp.z * 0.09 - uTime * 1.1) * 0.04;
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime, uFogDensity, uEmissive, uUseReflect;
      uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor, uDeepCol, uShalCol;
      uniform sampler2D uReflectTex;
      uniform vec2 uResolution;
      varying vec3 vWPos;

      float wave(vec2 p, float t){
        return sin(p.x*0.32 + t*1.5)*0.26 + sin(p.y*0.38 - t*1.2)*0.22 + sin((p.x+p.y)*0.26 + t*1.9)*0.18 + cos((p.x-p.y*1.3)*0.62 - t*1.4)*0.14;
      }
      float wave2(vec2 p, float t){
        return sin(p.x*1.6 + t*2.4)*0.09 + cos(p.y*1.8 - t*2.1)*0.08 + sin((p.x*0.8 + p.y*1.2)*1.5 + t*2.8)*0.06;
      }
      void main() {
        vec2 uv = vWPos.xz;
        float e = 0.35;
        float h0 = wave(uv, uTime) + wave2(uv, uTime);
        float hx = wave(uv + vec2(e, 0.0), uTime) + wave2(uv + vec2(e, 0.0), uTime);
        float hz = wave(uv + vec2(0.0, e), uTime) + wave2(uv + vec2(0.0, e), uTime);
        vec3 N = normalize(vec3((h0 - hx)*0.55, 1.0, (h0 - hz)*0.55));
        vec3 V = normalize(cameraPosition - vWPos + vec3(0.0, 0.0001, 0.0));
        float NdV = clamp(dot(N, V), 0.0, 1.0);
        float fres = 0.05 + 0.95 * pow(max(1.0 - NdV, 0.0001), 3.6);

        // Real planar reflection sample distorted by ripples!
        vec3 refl = uSkyColor * 0.92;
        if (uUseReflect > 0.5) {
          vec2 scr = gl_FragCoord.xy / max(uResolution, vec2(2.0));
          vec2 rUv = clamp(vec2(scr.x, 1.0 - scr.y) + N.xz * 0.055, vec2(0.004), vec2(0.996));
          vec3 rtCol = texture2D(uReflectTex, rUv).rgb;
          refl = mix(uSkyColor * 0.85, rtCol, 0.86);
        }

        vec3 col = mix(uDeepCol, uShalCol, clamp(0.45 + h0 * 0.36, 0.0, 1.0));
        col = mix(col, refl, fres * (0.90 - uEmissive * 0.62));
        col += uShalCol * uEmissive * (0.58 + h0 * 0.36);

        vec3 H = normalize(normalize(uSunDir) + V);
        float NdH = max(dot(N, H), 0.0001);
        float spec = pow(NdH, 200.0);
        float spec2 = pow(NdH, 52.0) * 0.32;
        col += uSunColor * (spec * 2.2 + spec2) * (1.35 - uEmissive);

        float foam = smoothstep(0.58, 0.86, h0 + sin(uv.x*0.18 + uv.y*0.12 - uTime*0.8)*0.22);
        col = mix(col, mix(vec3(0.86, 0.94, 0.96), vec3(1.0, 0.85, 0.35), uEmissive), foam * 0.34);

        float dist = length(cameraPosition - vWPos);
        float fAmt = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = clamp(mix(col, uFogColor, clamp(fAmt, 0.0, 1.0)), vec3(0.0), vec3(8.0));

        gl_FragColor = vec4(col, uEmissive > 0.3 ? 0.98 : 0.88);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(4060, 4060, 1, 1), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = WATER_Y;
  scene.add(waterMesh);

  let reflFrame = 0;
  world.updateWaterReflection = (r, scn, cam, quality = 'high', isMobile = false) => {
    const canRefl = world.planarEnabled && !isMobile && quality !== 'low' && cam.position.y > WATER_Y + 0.3 && !world.activeTheme?.lava && world.activeTheme?.id !== 'astraia';
    if (!canRefl) { waterMat.uniforms.uUseReflect.value = 0.0; return; }
    // Render planar reflection every frame on Ultra, alternate on Medium/High for silky performance
    reflFrame++;
    if (quality !== 'ultra' && reflFrame % 2 === 1 && waterMat.uniforms.uUseReflect.value > 0.5) return;

    const pr = r.getPixelRatio();
    reflectTexRes.set(Math.max(2, Math.floor(r.domElement.clientWidth * pr)), Math.max(2, Math.floor(r.domElement.clientHeight * pr)));

    // Mirror camera across horizontal water plane y = WATER_Y
    cam.getWorldPosition(reflectTmpPos);
    cam.getWorldDirection(reflectTmpDir);
    reflectTmpUp.set(0, 1, 0).applyQuaternion(cam.quaternion);

    reflectCam.fov = cam.fov; reflectCam.aspect = cam.aspect; reflectCam.near = cam.near; reflectCam.far = cam.far;
    reflectCam.position.set(reflectTmpPos.x, 2 * WATER_Y - reflectTmpPos.y, reflectTmpPos.z);
    reflectCam.up.set(reflectTmpUp.x, -reflectTmpUp.y, reflectTmpUp.z);
    reflectCam.lookAt(
      reflectTmpPos.x + reflectTmpDir.x * 100,
      2 * WATER_Y - (reflectTmpPos.y + reflectTmpDir.y * 100),
      reflectTmpPos.z + reflectTmpDir.z * 100
    );
    reflectCam.updateProjectionMatrix();

    const prevVis = waterMesh.visible;
    const prevTarget = r.getRenderTarget();
    const prevClip = r.clippingPlanes;
    const prevLocalClip = r.localClippingEnabled;
    waterMesh.visible = false;
    r.clippingPlanes = [reflectClipPlane];
    r.setRenderTarget(reflectRT);
    r.clear();
    r.render(scn, reflectCam);
    r.setRenderTarget(prevTarget);
    r.clippingPlanes = prevClip;
    r.localClippingEnabled = prevLocalClip;
    waterMesh.visible = prevVis;
    waterMat.uniforms.uUseReflect.value = 1.0;
  };

  /* ---------------- 5. Shared PBR Materials & HiFi Helpers ---------------- */
  const asphaltMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.5,
    map: texBank.cloneTiled(texBank.asphalt.map, 4, 24),
    normalMap: texBank.cloneTiled(texBank.asphalt.normalMap, 4, 24),
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: texBank.cloneTiled(texBank.asphalt.roughnessMap, 4, 24),
    roughness: 0.88, metalness: 0.08,
  });
  world.wetAsphaltMat = asphaltMat;
  wettableMats.push({ mat: asphaltMat, dryR: 0.88, wetR: 0.14, dryM: 0.08, wetM: 0.38 });

  const concreteMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.45,
    map: texBank.cloneTiled(texBank.concrete.map, 6, 6),
    normalMap: texBank.cloneTiled(texBank.concrete.normalMap, 6, 6),
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: texBank.cloneTiled(texBank.concrete.roughnessMap, 6, 6),
    roughness: 0.78, metalness: 0.06,
  });
  wettableMats.push({ mat: concreteMat, dryR: 0.78, wetR: 0.32, dryM: 0.06, wetM: 0.18 });

  const rockMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.15,
    color: 0xd0c8be,
    map: texBank.cloneTiled(texBank.rock.map, 2, 2),
    normalMap: texBank.cloneTiled(texBank.rock.normalMap, 2, 2),
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: texBank.cloneTiled(texBank.rock.roughnessMap, 2, 2),
    roughness: 0.96, metalness: 0.02,
  });
  const logMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.38,
    map: texBank.cloneTiled(texBank.woodLog.map, 2, 1),
    normalMap: texBank.cloneTiled(texBank.woodLog.normalMap, 2, 1),
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.86, metalness: 0.02,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.55, color: 0x3f4854, roughness: 0.34, metalness: 0.80, normalMap: texBank.brushedMetalNrm,
  });
  const laneMarkMat = new THREE.MeshBasicMaterial({ color: 0xe6e8e0, transparent: true, opacity: 0.76 });
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xe6b84c, transparent: true, opacity: 0.80 });
  const woodFenceMat = new THREE.MeshStandardMaterial({ color: 0x6b5239, roughness: 0.92, normalMap: texBank.bark.normalMap });
  const mossStoneMat = new THREE.MeshStandardMaterial({
    color: 0x5c6656, map: texBank.cloneTiled(texBank.rock.map, 3, 2),
    normalMap: texBank.cloneTiled(texBank.rock.normalMap, 3, 2), roughness: 0.94,
  });

  function makeGlassMat(rx, ry, tint = 0xaec8e6) {
    const m = new THREE.MeshStandardMaterial({
      envMapIntensity: 0.65, color: tint,
      map: texBank.cloneTiled(texBank.glass.map, rx, ry),
      normalMap: texBank.cloneTiled(texBank.glass.normalMap, rx, ry),
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: texBank.cloneTiled(texBank.glass.roughnessMap, rx, ry),
      roughness: 0.55, metalness: 0.84,
      emissive: new THREE.Color(0xcbe8ff),
      emissiveMap: texBank.cloneTiled(texBank.glass.emissiveMap, rx, ry),
      emissiveIntensity: 0.12,
    });
    emissiveWindows.push(m);
    return m;
  }

  function addSignBoard(parent, text, sub, accent, w, h, x, y, z, ry = 0) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: texBank.makeSign(text, sub, accent), side: THREE.DoubleSide })
    );
    m.position.set(x, y, z); m.rotation.y = ry; parent.add(m);
  }

  const __hifiWCache = {};
  function hifiW(name) {
    if (!WORLD_HIFI || !WORLD_HIFI[name]) return null;
    if (__hifiWCache[name]) return __hifiWCache[name];
    const d = WORLD_HIFI[name];
    if (!d.p || !d.i) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
    if (d.uv && d.uv.length === (d.p.length / 3) * 2) g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
    g.setIndex(d.i);
    if (d.n && d.n.length === d.p.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
    else g.computeVertexNormals();
    const na = g.attributes.normal.array;
    for (let k = 0; k < na.length; k += 3) {
      const l = Math.hypot(na[k], na[k + 1], na[k + 2]);
      if (!Number.isFinite(l) || l < 1e-4) { na[k] = 0; na[k + 1] = 1; na[k + 2] = 0; }
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    __hifiWCache[name] = g;
    return g;
  }

  /* High-detail organic boulder geometry + EXACT measured horizontal outer radius! */
  const rockGeo = (() => {
    const d = WORLD_HIFI?.rock1;
    let g;
    if (d && d.p && d.i) {
      g = hifiW('rock1').clone();
    } else {
      g = new THREE.DodecahedronGeometry(1, 3);
    }
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 0.86 + 0.24 * Math.sin(x * 3.7 + y * 5.2) * Math.cos(z * 4.1);
      p.setXYZ(i, x * n, y * n * 0.68, z * n);
    }
    g.computeVertexNormals();
    g.computeBoundingBox();
    let maxR = 0, maxY = 0, minY = 0;
    for (let i = 0; i < p.count; i++) {
      maxR = Math.max(maxR, Math.hypot(p.getX(i), p.getZ(i)));
      maxY = Math.max(maxY, p.getY(i));
      minY = Math.min(minY, p.getY(i));
    }
    g.userData = { maxR, maxY, minY };
    return g;
  })();

  /* ---------------- 6. Dynamic World Geometry Container (Rebuilt per World!) ---------------- */
  const structureGroup = new THREE.Group();
  const foliageGroup = new THREE.Group();
  const wfGroup = new THREE.Group();
  const biomeLandmarkGroup = new THREE.Group();
  const creatureGroup = new THREE.Group();
  scene.add(structureGroup, foliageGroup, wfGroup, biomeLandmarkGroup, creatureGroup);

  const wfMats = [], wfMeshes = [], wfMistObjs = [];
  let doorL = null, doorR = null, holoCore = null;
  let trunkInst = null, canopyInst = null, fernInst = null, reedInst = null, duckInst = null, boulderInst = null;
  let treeRecords = [], boulderRecords = [];
  let curFoliageMaxTrees = 900;

  function clearGroup(grp) {
    while (grp.children.length) grp.remove(grp.children[0]);
  }

  /* Shared lush Pine / Spruce canopy geometry (layered drooping alpha-cutout needles!) */
  function buildPineCanopyGeometry() {
    const pos = [], nrm = [], uv = [], idx = [];
    let vOff = 0;
    const tiers = [
      { y: 1.5, r: 3.7, cnt: 9, tilt: 0.56 },
      { y: 2.5, r: 3.5, cnt: 8, tilt: 0.52 },
      { y: 3.6, r: 3.2, cnt: 8, tilt: 0.47 },
      { y: 4.7, r: 2.9, cnt: 7, tilt: 0.43 },
      { y: 5.8, r: 2.6, cnt: 7, tilt: 0.39 },
      { y: 6.9, r: 2.3, cnt: 6, tilt: 0.34 },
      { y: 7.9, r: 1.9, cnt: 6, tilt: 0.30 },
      { y: 8.9, r: 1.55, cnt: 5, tilt: 0.24 },
      { y: 9.8, r: 1.2, cnt: 5, tilt: 0.19 },
      { y: 10.6, r: 0.85, cnt: 4, tilt: 0.14 },
      { y: 11.3, r: 0.48, cnt: 3, tilt: 0.09 },
    ];
    for (const tr of tiers) {
      for (let i = 0; i < tr.cnt; i++) {
        const j = Math.sin(tr.y * 7.3 + i * 3.1);
        const ang = (i / tr.cnt) * Math.PI * 2 + tr.y * 0.9 + j * 0.16;
        const w = tr.r * (1.76 + j * 0.14), h = tr.r * (1.92 + j * 0.12);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tr.tilt + j * 0.06, ang, 0, 'YXZ'));
        const corners = [
          new THREE.Vector3(-w * 0.5, 0, 0), new THREE.Vector3(w * 0.5, 0, 0),
          new THREE.Vector3(w * 0.5, 0, -h), new THREE.Vector3(-w * 0.5, 0, -h),
        ];
        corners.forEach((c) => {
          c.applyQuaternion(q);
          pos.push(c.x, c.y + tr.y + j * 0.12, c.z);
          nrm.push(Math.sin(ang) * 0.38, 0.86, Math.cos(ang) * 0.38);
        });
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        idx.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
        vOff += 4;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }

  /* Broadleaf Marsh / Jungle tree canopy (layered crossed alpha clusters like wew1au.jpg!) */
  function buildBroadleafCanopyGeometry() {
    const pos = [], nrm = [], uv = [], idx = [];
    let vOff = 0;
    const puffs = [
      [0, 7.6, 0, 6.2], [-2.2, 6.5, 1.4, 4.8], [2.2, 6.4, -1.2, 4.8], [0.8, 8.8, 0.9, 4.4], [-1.2, 6.8, -1.9, 4.5],
    ];
    for (const [px, py, pz, s] of puffs) {
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI + px * 0.5;
        const c = Math.cos(ang), sn = Math.sin(ang);
        const hs = s * 0.5;
        pos.push(
          px - c * hs, py - hs * 0.72, pz - sn * hs,
          px + c * hs, py - hs * 0.72, pz + sn * hs,
          px + c * hs, py + hs * 0.72, pz + sn * hs,
          px - c * hs, py + hs * 0.72, pz - sn * hs
        );
        nrm.push(-sn, 0.45, c, -sn, 0.45, c, -sn, 0.45, c, -sn, 0.45, c);
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        idx.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
        vOff += 4;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }

  /* Crossed Fern / Grass / Reed tuft geometry with gentle GPU wind sway! */
  function buildCrossTuftGeo(w = 1.6, h = 1.35) {
    const pos = [], nrm = [], uv = [], idx = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI;
      const c = Math.cos(a) * w * 0.5, s = Math.sin(a) * w * 0.5;
      const v0 = k * 4;
      pos.push(-c, 0, -s, c, 0, s, c, h, s, -c, h, -s);
      nrm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  const windTime = { value: 0 };
  function attachWindSway(mat, amp = 0.22) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTime;
      shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float wMask = smoothstep(0.1, 1.3, transformed.y);
         #ifdef USE_INSTANCING
           vec3 iPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
         #else
           vec3 iPos = vec3(0.0);
         #endif
         transformed.x += sin(uWindTime * 1.8 + iPos.x * 0.19 + iPos.z * 0.13) * ${amp.toFixed(2)} * wMask;
         transformed.z += cos(uWindTime * 1.4 + iPos.z * 0.21) * ${(amp * 0.7).toFixed(2)} * wMask;`
      );
    };
  }

  const pineCanopyGeo = buildPineCanopyGeometry();
  const broadleafCanopyGeo = buildBroadleafCanopyGeometry();
  const trunkGeo = new THREE.CylinderGeometry(0.10, 0.38, 11.2, 12);
  trunkGeo.translate(0, 5.6, 0);
  const fernGeo = buildCrossTuftGeo(2.2, 1.65);
  const reedGeo = buildCrossTuftGeo(1.5, 2.35);

  const barkMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.4, map: texBank.bark.map, normalMap: texBank.bark.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.94,
  });
  const pineMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.45, color: 0xffffff, map: texBank.pineCard,
    alphaTest: 0.30, side: THREE.DoubleSide, roughness: 0.86,
  });
  attachWindSway(pineMat, 0.14);
  const broadleafMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.45, color: 0xffffff, map: texBank.broadleafCard,
    alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.86,
  });
  attachWindSway(broadleafMat, 0.18);
  const fernMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.4, color: 0xffffff, map: texBank.fernCard,
    alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.9,
  });
  attachWindSway(fernMat, 0.24);
  const reedMat = new THREE.MeshStandardMaterial({
    envMapIntensity: 0.4, color: 0xd4dc98, map: texBank.reedCard,
    alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.88,
  });
  attachWindSway(reedMat, 0.28);
  const duckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: texBank.duckweedTex, transparent: true, alphaTest: 0.2,
    roughness: 0.74, side: THREE.DoubleSide, depthWrite: false,
  });

  /* Build Log Cabin with Grounded Foundation Skirt, Solid Porch, Posts, Steps & Smoke */
  function addLogCabin(parent, b, yBase) {
    // Deep stone foundation plinth extending -4.0m so cabins NEVER float on steep slopes
    const fnd = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.8, 5.6, b.d + 0.8), mossStoneMat);
    fnd.position.y = -1.2; fnd.receiveShadow = true; fnd.castShadow = true; parent.add(fnd);
    // Log walls
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, 4.4, b.d), logMat);
    body.position.y = 3.8; body.castShadow = true; body.receiveShadow = true; parent.add(body);
    // Pitched dark shingle gable roof
    const roofH = 3.4;
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b3026, roughness: 0.92, normalMap: texBank.bark.normalMap });
    const shape = new THREE.Shape();
    shape.moveTo(-b.d * 0.64, 0); shape.lineTo(0, roofH); shape.lineTo(b.d * 0.64, 0); shape.closePath();
    const rGeo = new THREE.ExtrudeGeometry(shape, { depth: b.w + 1.8, bevelEnabled: false });
    rGeo.translate(0, 0, -(b.w + 1.8) * 0.5);
    rGeo.rotateY(Math.PI / 2);
    const roof = new THREE.Mesh(rGeo, roofMat);
    roof.position.y = 5.9; roof.castShadow = true; parent.add(roof);
    // Glowing warm amber cabin windows
    const winMat = new THREE.MeshStandardMaterial({ color: 0x241d14, emissive: 0xffb34e, emissiveIntensity: 0.95, roughness: 0.12, metalness: 0.4 });
    emissiveWindows.push(winMat);
    for (const sx of [-b.w * 0.28, b.w * 0.28]) {
      const wF = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 0.22), winMat);
      wF.position.set(sx, 3.8, b.d * 0.5 + 0.05); parent.add(wF);
      const wB = wF.clone(); wB.position.z = -b.d * 0.5 - 0.05; parent.add(wB);
    }
    // Front wooden door
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.0, 0.25), new THREE.MeshStandardMaterial({ color: 0x3c2614, roughness: 0.85 }));
    door.position.set(0, 3.1, b.d * 0.5 + 0.06); parent.add(door);
    // Solid timber front porch deck + grounded base skirt + corner posts + stairs (zero walk-under clipping!)
    const pw = b.w * 0.72, pd = 3.2, pz = b.d * 0.5 + pd * 0.5;
    const porchSkirt = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.1, 4.9, pd + 0.1), mossStoneMat);
    porchSkirt.position.set(0, -1.0, pz); porchSkirt.receiveShadow = true; parent.add(porchSkirt);
    const porch = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.36, pd), logMat);
    porch.position.set(0, 1.56, pz); porch.receiveShadow = true; parent.add(porch);
    for (const px of [-pw * 0.46, pw * 0.46]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.4, 0.28), woodFenceMat);
      post.position.set(px, 3.7, b.d * 0.5 + pd - 0.2); post.castShadow = true; parent.add(post);
    }
    // Front steps down from porch
    for (let st = 0; st < 3; st++) {
      const stepM = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 0.65), logMat);
      stepM.position.set(0, 1.2 - st * 0.42, b.d * 0.5 + pd + 0.32 + st * 0.56);
      stepM.receiveShadow = true; parent.add(stepM);
    }
    // Tall stone chimney clearing the pitched roof + rising smoke puffs
    const ch = new THREE.Mesh(new THREE.BoxGeometry(1.9, 15.8, 1.9), mossStoneMat);
    ch.position.set(b.w * 0.5 - 0.3, 3.9, 0); ch.castShadow = true; parent.add(ch);
    for (let s = 0; s < 9; s++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.mistTex, color: 0xe6eaf0, transparent: true, opacity: 0.34, depthWrite: false }));
      sp.scale.set(2.2 + s * 0.65, 2.2 + s * 0.65, 1);
      sp.position.set(b.w * 0.5 - 0.3, 12.1 + s * 1.4, 0);
      parent.add(sp);
      smokePuffs.push({ sp, baseX: b.w * 0.5 - 0.3, baseY: 12.1, phase: s / 9 + rng() });
    }
    // Rustic wooden picket fence around sides
    for (let fx = -b.w * 0.72; fx <= b.w * 0.72; fx += 1.6) {
      for (const sz of [-1, 1]) {
        if (sz === 1 && Math.abs(fx) < 3.4) continue;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.14), woodFenceMat);
        post.position.set(fx, 0.3, sz * (b.d * 0.78)); parent.add(post);
      }
    }
    if (b.label) addSignBoard(parent, b.label, 'SAFEHOUSE & OUTPOST', '#ffb84d', 6.4, 1.45, 0, 4.9, b.d * 0.5 + 0.58);
    // Solid airtight colliders for main cabin body, chimney, and walkable porch deck
    staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.85, hd: b.d * 0.5 + 0.85, topY: yBase + 9.2 });
    staticColliders.push({ x: b.x, z: b.z + pz, hw: pw * 0.5 + 0.18, hd: pd * 0.5 + 0.18, topY: yBase + 1.76 });
    staticColliders.push({ x: b.x + b.w * 0.5 - 0.3, z: b.z, hw: 1.25, hd: 1.25, topY: yBase + 12 });
  }

  /* Rebuild ALL world roads, bridges, lamps, traffic lights, buildings & Citadel! */
  function rebuildStructures(wCfg) {
    clearGroup(structureGroup);
    staticColliders.length = 0;
    buildingsInfo.length = 0;
    lamps.length = 0;
    emissiveWindows.length = 0;
    neonStrips.length = 0;
    smokePuffs.length = 0;
    lightCones.length = 0;
    for (const k of Object.keys(trafficLights)) delete trafficLights[k];
    doorL = doorR = holoCore = null;

    const L = ACTIVE_LAYOUT;
    if (L?.hasCityDeck) {
      const dk = L.hasCityDeck;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(dk.w, 8.2, dk.d), concreteMat);
      deck.position.set(dk.x, dk.y - 4.12, dk.z);
      deck.receiveShadow = true;
      if (wCfg.id === 'neon') {
        // Keep glowing canals carved open around Neon Nexus
        deck.visible = false;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const blk = new THREE.Mesh(new THREE.BoxGeometry(dk.w * 0.44, 8.2, dk.d * 0.44), concreteMat);
          blk.position.set(sx * dk.w * 0.27, dk.y - 4.12, sz * dk.d * 0.27);
          blk.receiveShadow = true;
          structureGroup.add(blk);
        }
      } else {
        structureGroup.add(deck);
      }
    }

    // Roads & Arch Bridges (exact YXZ Euler rotation order so bridges stay razor-smooth!)
    for (const edge of ROAD_EDGES) {
      const na = ROAD_NODES[edge.a], nb = ROAD_NODES[edge.b];
      if (!na || !nb) continue;
      const dx = nb.x - na.x, dz = nb.z - na.z;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const segs = edge.bridge ? 16 : Math.max(4, Math.round(len / 55));
      const step = len / segs;

      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs, tm = (t0 + t1) * 0.5;
        const x = lerp(na.x, nb.x, tm), z = lerp(na.z, nb.z, tm);
        const y0 = getRoadY(edge, t0), y1 = getRoadY(edge, t1), ym = (y0 + y1) * 0.5;
        const pitch = Math.atan2(y1 - y0, step);

        const segG = new THREE.Group();
        segG.rotation.order = 'YXZ';
        segG.position.set(x, ym + 0.05, z);
        segG.rotation.y = yaw;
        segG.rotation.x = -pitch;

        const rd = new THREE.Mesh(new THREE.BoxGeometry(edge.w, 0.30, step + 0.35), asphaltMat);
        rd.receiveShadow = true; segG.add(rd);
        if (edge.bridge) {
          // Solid concrete structural box girder underside (eliminates floating thin sheet look!)
          const girder = new THREE.Mesh(new THREE.BoxGeometry(edge.w + 0.8, 1.35, step + 0.38), concreteMat);
          girder.position.y = -0.82; girder.castShadow = true; girder.receiveShadow = true; segG.add(girder);
        }
        if (i % 2 === 0 || edge.bridge) {
          segG.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, edge.bridge ? step * 0.9 : step * 0.52), yellowLineMat));
        }
        for (const sx of [-1, 1]) {
          const ln = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, step + 0.2), laneMarkMat);
          ln.position.x = sx * (edge.w * 0.5 - 0.55); segG.add(ln);
        }
        if (edge.curb) {
          for (const sx of [-1, 1]) {
            // Top of curb = ym + 0.05 + 0.13 + 0.18 = ym + 0.36 (exact match to getSurfaceY!)
            const sw = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.36, step + 0.35), concreteMat);
            sw.position.set(sx * (edge.w * 0.5 + 1.2), 0.13, 0); sw.receiveShadow = true; segG.add(sw);
          }
        }
        if (edge.bridge) {
          for (const sx of [-1, 1]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, step + 0.3), steelMat);
            rail.position.set(sx * (edge.w * 0.5 + (edge.curb ? 2.28 : 0.18)), 0.82, 0); rail.castShadow = true; segG.add(rail);
          }
        }
        structureGroup.add(segG);
      }

      if (edge.bridge && len < 420) {
        const mx = (na.x + nb.x) * 0.5, mz = (na.z + nb.z) * 0.5;
        const bg = new THREE.Group();
        bg.position.set(mx, (na.y + nb.y) * 0.5, mz); bg.rotation.y = yaw;
        for (const sx of [-1, 1]) {
          const pts = [];
          for (let k = 0; k <= 14; k++) {
            const u = k / 14 - 0.5;
            pts.push(new THREE.Vector3(sx * (edge.w * 0.5 + (edge.curb ? 1.8 : 0.4)), Math.cos(u * Math.PI) * 12.5 - 5.2, u * len * 0.94));
          }
          const arch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.58, 8, false), concreteMat);
          arch.castShadow = true; arch.receiveShadow = true; bg.add(arch);
        }
        for (const f of [-0.47, -0.24, 0.24, 0.47]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(edge.w + (edge.curb ? 4.8 : 1.4), 52, f === -0.47 || f === 0.47 ? 5.6 : 2.8), concreteMat);
          pier.position.set(0, -26.2, f * len); pier.castShadow = true; pier.receiveShadow = true; bg.add(pier);
        }
        structureGroup.add(bg);
      }
    }

    // Intersections + Traffic Lights + Volumetric Streetlamps
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4b0 });
    const glowSpTex = texBank.glowTex('rgba(255,215,150,1)', 64);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffd896, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    for (const id of INTERSECTIONS) {
      const n = ROAD_NODES[id];
      if (!n) continue;
      const sq = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.30, 15.2), asphaltMat);
      sq.position.set(n.x, n.y + 0.06, n.z); sq.receiveShadow = true; structureGroup.add(sq);
      const entry = { nsMats: [], ewMats: [] };
      for (const [ox, oz, ry, isNS] of [[-8.6, 8.6, 0, true], [8.6, -8.6, Math.PI, true]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.4, 8), steelMat);
        pole.position.set(n.x + ox, n.y + 3.2, n.z + oz); pole.rotation.y = ry;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.18), steelMat);
        arm.position.set(1.5, 2.8, 0); pole.add(arm);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.12, 0.36), new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.45 }));
        box.position.set(2.4, 2.45, 0); pole.add(box);
        const matR = new THREE.MeshBasicMaterial({ color: 0xff2f45 });
        const matY = new THREE.MeshBasicMaterial({ color: 0x3a3210 });
        const matG = new THREE.MeshBasicMaterial({ color: 0x104422 });
        const lR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matR); lR.position.set(2.4, 2.75, 0.18); pole.add(lR);
        const lY = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matY); lY.position.set(2.4, 2.45, 0.18); pole.add(lY);
        const lG = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matG); lG.position.set(2.4, 2.15, 0.18); pole.add(lG);
        (isNS ? entry.nsMats : entry.ewMats).push({ r: matR, y: matY, g: matG });
        // Volumetric lamp halo + soft light cone at dusk/night
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.25), lampBulbMat);
        bulb.position.set(-1.0, 3.05, 0); pole.add(bulb);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSpTex, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.scale.set(6.8, 6.8, 1); halo.position.set(-1.0, 2.9, 0); pole.add(halo);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 6.2, 12, 1, true), coneMat);
        cone.position.set(-1.0, -0.1, 0); pole.add(cone);
        lamps.push({ halo }); lightCones.push(coneMat);
        structureGroup.add(pole);
      }
      trafficLights[id] = entry;
    }

    // All Buildings & Compounds Unique to This World!
    for (const b of CITY_BUILDINGS) {
      const yBase = naturalTerrainHeight(b.x, b.z);
      const g = new THREE.Group();
      g.position.set(b.x, yBase, b.z);
      buildingsInfo.push(b);

      if (b.kind === 'cabin') {
        addLogCabin(g, b, yBase);
      } else if (b.kind === 'warehouse') {
        const wMat = new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.62, metalness: 0.48, normalMap: texBank.concrete.normalMap });
        const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), wMat);
        body.position.y = b.h * 0.5; body.castShadow = true; body.receiveShadow = true; g.add(body);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.0, 0.9, b.d + 1.0), steelMat);
        roof.position.y = b.h + 0.3; roof.castShadow = true; g.add(roof);
        const bay = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.48, Math.min(6, b.h * 0.6), 0.3), makeGlassMat(2, 1, 0xffd896));
        bay.position.set(0, Math.min(3, b.h * 0.3), b.d * 0.5 + 0.12); g.add(bay);
        staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.45, hd: b.d * 0.5 + 0.45, topY: yBase + b.h + 0.7 });
      } else if (b.kind === 'watchtower') {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, b.h, 8), woodFenceMat);
          leg.position.set(sx * (b.w * 0.34), b.h * 0.5, sz * (b.d * 0.34)); leg.castShadow = true; g.add(leg);
        }
        const deck = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.95, 0.8, b.d * 0.95), logMat);
        deck.position.y = b.h; deck.castShadow = true; g.add(deck);
        const hut = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, 3.6, b.d * 0.72), makeGlassMat(2, 1, 0xffdda0));
        hut.position.y = b.h + 2.2; g.add(hut);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.78, 2.8, 4), steelMat);
        cap.rotation.y = Math.PI / 4; cap.position.y = b.h + 5.2; g.add(cap);
        staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.42, hd: b.d * 0.42, topY: yBase + b.h + 5.4 });
      } else if (b.kind === 'ruin') {
        const tier1 = new THREE.Mesh(new THREE.BoxGeometry(b.w, 4.2, b.d), mossStoneMat);
        tier1.position.y = 2.1; tier1.castShadow = true; tier1.receiveShadow = true; g.add(tier1);
        const tier2 = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.68, 5.2, b.d * 0.68), mossStoneMat);
        tier2.position.y = 6.8; tier2.castShadow = true; g.add(tier2);
        const tier3 = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.38, 4.6, b.d * 0.38), mossStoneMat);
        tier3.position.y = 11.7; tier3.castShadow = true; g.add(tier3);
        const glyph = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), new THREE.MeshBasicMaterial({ color: 0x52ffaa }));
        glyph.position.y = 16.5; g.add(glyph);
        staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.4, hd: b.d * 0.5 + 0.4, topY: yBase + 14 });
      } else if (b.kind === 'tower' || b.kind === 'glass') {
        const gm = makeGlassMat(Math.max(1, Math.round(b.w / 8)), Math.max(2, Math.round(b.h / 10)), b.kind === 'glass' ? 0xcad8ea : 0xe4eaf2);
        const bodyH = b.kind === 'tower' ? b.h * 0.76 : b.h;
        const m1 = new THREE.Mesh(new THREE.BoxGeometry(b.w, bodyH, b.d), gm);
        m1.position.y = bodyH * 0.5; m1.castShadow = true; m1.receiveShadow = true; g.add(m1);
        const shellGeo = hifiW('bldg_' + b.id);
        if (shellGeo) {
          const shell = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.88, metalness: 0.05, envMapIntensity: 0.35, side: THREE.DoubleSide }));
          shell.castShadow = true; shell.receiveShadow = true; g.add(shell);
        } else {
          for (const fy of [0.28, 0.58, 0.96]) {
            const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.5, 0.75, b.d + 0.5), concreteMat);
            band.position.y = bodyH * fy; g.add(band);
          }
        }
        let topY = bodyH;
        if (b.kind === 'tower') {
          const h2 = b.h * 0.24;
          const m2 = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, h2, b.d * 0.72), makeGlassMat(2, 2, 0xd6e4f2));
          m2.position.y = bodyH + h2 * 0.5; m2.castShadow = true; g.add(m2);
          topY = bodyH + h2;
          const strip = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.74, 0.48, b.d * 0.74), new THREE.MeshBasicMaterial({ color: wCfg.id === 'neon' ? 0xf04dff : 0x3ec8ff }));
          strip.position.y = topY + 0.1; g.add(strip); neonStrips.push(strip.material);
        }
        staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.45, hd: b.d * 0.5 + 0.45, topY: yBase + topY });
      } else if (b.kind === 'residential' || b.kind === 'mall') {
        const gm = makeGlassMat(Math.round(b.w / 6), Math.round(b.h / 7), 0xded9cf);
        const base = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), [gm, gm, concreteMat, concreteMat, gm, gm]);
        base.position.y = b.h * 0.5; base.castShadow = true; base.receiveShadow = true; g.add(base);
        const corn = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.8, 0.9, b.d + 0.8), concreteMat);
        corn.position.y = b.h + 0.3; g.add(corn);
        staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.45, hd: b.d * 0.5 + 0.45, topY: yBase + b.h + 0.7 });
      } else if (b.kind === 'parking') {
        for (let lv = 0; lv < 3; lv++) {
          const fl = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.6, b.d), concreteMat);
          fl.position.y = 0.3 + lv * 3.6; fl.receiveShadow = true; g.add(fl);
          for (const sz of [-1, 1]) {
            const w1 = new THREE.Mesh(new THREE.BoxGeometry(b.w, 1.0, 0.35), concreteMat);
            w1.position.set(0, 1.1 + lv * 3.6, sz * (b.d * 0.5 - 0.18)); g.add(w1);
          }
        }
        addSignBoard(g, 'P  PARKING', 'LEVELS 1-3', '#49b8ff', 6.5, 1.6, 0, b.h - 1.2, b.d * 0.5 + 0.25);
        staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.4, hd: b.d * 0.5 + 0.4, topY: yBase + b.h });
      } else if (b.kind === 'garage') {
        const backW = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, 0.8), concreteMat);
        backW.position.set(0, b.h * 0.5, -b.d * 0.5 + 0.4); backW.castShadow = true; g.add(backW);
        for (const sx of [-1, 1]) {
          const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.8, b.h, b.d), concreteMat);
          sideW.position.set(sx * (b.w * 0.5 - 0.4), b.h * 0.5, 0); sideW.castShadow = true; g.add(sideW);
        }
        const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.2, 0.8, b.d + 2.2), steelMat);
        roof.position.set(0, b.h + 0.2, 0.8); roof.castShadow = true; g.add(roof);
        const bayLight = new THREE.PointLight(0xffcf88, 2.2, 26);
        bayLight.position.set(0, b.h - 1.2, 1.5); g.add(bayLight);
        addSignBoard(g, b.label || 'GARAGE', 'REPAIR • CUSTOM • SWAP [E]', '#ffae3c', 12, 2.8, 0, b.h - 0.6, b.d * 0.5 + 2.0);
        staticColliders.push({ x: b.x, z: b.z - b.d * 0.5 + 0.4, hw: b.w * 0.5, hd: 0.85, topY: yBase + b.h });
        staticColliders.push({ x: b.x - b.w * 0.5 + 0.4, z: b.z, hw: 0.85, hd: b.d * 0.5, topY: yBase + b.h });
        staticColliders.push({ x: b.x + b.w * 0.5 - 0.4, z: b.z, hw: 0.85, hd: b.d * 0.5, topY: yBase + b.h });
      } else if (b.kind === 'petrol') {
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.9, b.d * 0.72), steelMat);
        canopy.position.set(0, 6.0, 2.0); canopy.castShadow = true; g.add(canopy);
        const glowBand = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.2, 0.35, b.d * 0.72 + 0.2), new THREE.MeshBasicMaterial({ color: 0x38d0ff }));
        glowBand.position.set(0, 5.55, 2.0); g.add(glowBand); neonStrips.push(glowBand.material);
        for (const px of [-7, 7]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 6.0, 12), concreteMat);
          col.position.set(px, 3.0, 2.0); col.castShadow = true; g.add(col);
          staticColliders.push({ x: b.x + px, z: b.z + 2.0, r: 0.65, topY: yBase + 6.4 });
        }
        for (const px of [-3.5, 3.5]) {
          const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.75), new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.35, metalness: 0.55 }));
          pump.position.set(px, 1.1, 2.0); g.add(pump);
          staticColliders.push({ x: b.x + px, z: b.z + 2.0, hw: 0.85, hd: 0.65, topY: yBase + 2.3 });
        }
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(11, 4.0, 5.2), makeGlassMat(2, 1, 0xeef5fc));
        kiosk.position.set(0, 2.0, -5.2); kiosk.castShadow = true; g.add(kiosk);
        addSignBoard(g, b.label || 'FUEL STATION', 'AUTO-CHARGE & BOOST', '#38d0ff', 9.5, 2.2, 0, 6.6, b.d * 0.36 + 2.15);
        staticColliders.push({ x: b.x, z: b.z - 5.2, hw: 5.8, hd: 2.8, topY: yBase + 4.2 });
      } else if (b.kind === 'clinic') {
        const clinicMat = new THREE.MeshStandardMaterial({ map: texBank.cloneTiled(texBank.concrete.map, 4, 2), normalMap: texBank.cloneTiled(texBank.concrete.normalMap, 4, 2), color: 0xeef3f8, roughness: 0.52, metalness: 0.08 });
        const main = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), clinicMat);
        main.position.y = b.h * 0.5; main.castShadow = true; main.receiveShadow = true; g.add(main);
        const atrium = new THREE.Mesh(new THREE.BoxGeometry(9, 5.5, 1.4), makeGlassMat(2, 1, 0xa8d8ff));
        atrium.position.set(0, 2.75, b.d * 0.5 + 0.6); g.add(atrium);
        const crossM = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 0.25), crossM); c1.position.set(0, b.h - 2.4, b.d * 0.5 + 0.22); g.add(c1);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 0.25), crossM); c2.position.set(0, b.h - 2.4, b.d * 0.5 + 0.22); g.add(c2);
        addSignBoard(g, b.label || 'MED CLINIC', 'TRAUMA & MED-STIM [E]', '#ff5468', 9.0, 2.1, 0, 6.2, b.d * 0.5 + 0.9);
        staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.45, hd: b.d * 0.5 + 0.45, topY: yBase + b.h });
      } else if (b.kind === 'cafe') {
        const gm = makeGlassMat(3, 1, 0xffe4bc);
        const base = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), gm);
        base.position.y = b.h * 0.5; base.castShadow = true; g.add(base);
        const awn = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.6, 0.35, 3.6), new THREE.MeshStandardMaterial({ color: 0x3b2c24, roughness: 0.78 }));
        awn.position.set(0, 3.3, b.d * 0.5 + 1.6); awn.rotation.x = 0.14; g.add(awn);
        addSignBoard(g, b.label || 'CAFÉ', 'OPEN WORLD STOP', '#ffd27a', 7.5, 1.8, 0, b.h - 1.1, b.d * 0.5 + 0.3);
        staticColliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.4, hd: b.d * 0.5 + 0.4, topY: yBase + b.h });
      }
      structureGroup.add(g);
    }

    // Research Citadel ONLY on worlds that include it (Vanguard Valley!)
    if (L?.citadelCenter) {
      const citGroup = new THREE.Group();
      citGroup.position.set(CITADEL_CENTER.x, CITADEL_Y, CITADEL_CENTER.z);
      const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x2cd8ff });
      neonStrips.push(cyanGlow);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.2, 26, 12), concreteMat);
        pier.position.set(Math.cos(a) * 38, -13, Math.sin(a) * 38); pier.castShadow = true; citGroup.add(pier);
      }
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(50, 44, 4.0, 48), concreteMat);
      deck.position.y = -2.0; deck.receiveShadow = true; citGroup.add(deck);
      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(50.1, 0.55, 8, 64), cyanGlow);
      outerRing.rotation.x = Math.PI / 2; outerRing.position.y = -0.3; citGroup.add(outerRing);
      const citGlass = makeGlassMat(12, 2, 0xc0dcfa); citGlass.side = THREE.DoubleSide;
      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 14, 40, 1, false, 0.24, Math.PI * 2 - 0.48), citGlass);
      tier1.position.y = 7.0; tier1.castShadow = true; citGroup.add(tier1);
      const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(33, 30, 3.0, 40), concreteMat);
      cap1.position.y = 15.2; citGroup.add(cap1);
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x66c4ff, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.7 });
      doorL = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.2, 0.35), doorMat); doorL.position.set(-3.4, 3.6, 28.6);
      doorR = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.2, 0.35), doorMat); doorR.position.set(3.4, 3.6, 28.6);
      citGroup.add(doorL, doorR);
      addSignBoard(citGroup, 'RESEARCH CITADEL', 'SECTOR 01 — AUTHORIZED ACCESS', '#3ad8ff', 14, 3.0, 0, 10.6, 30.8);
      holoCore = new THREE.Group(); holoCore.position.set(0, 4.2, -3);
      holoCore.add(new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 1), new THREE.MeshBasicMaterial({ color: 0x52e5ff, wireframe: true })));
      holoCore.add(new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), cyanGlow));
      citGroup.add(holoCore);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 7.6, 104, 16), steelMat);
      spire.position.y = 66; spire.castShadow = true; citGroup.add(spire);
      for (const [ry, rr] of [[24, 24], [42, 11.5], [64, 7.5], [84, 4.8]]) {
        const rMesh = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.36, 8, 40), cyanGlow);
        rMesh.rotation.x = Math.PI / 2; rMesh.position.y = ry; citGroup.add(rMesh);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 82, 3.0), cyanGlow);
        fin.position.set(Math.cos(a) * 5.0, 56, Math.sin(a) * 5.0); fin.rotation.y = -a + Math.PI / 2; citGroup.add(fin);
        const rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(a) * 29, 14, Math.sin(a) * 29),
          new THREE.Vector3(Math.cos(a) * 19, 28, Math.sin(a) * 19),
          new THREE.Vector3(Math.cos(a) * 10, 44, Math.sin(a) * 10),
          new THREE.Vector3(Math.cos(a) * 5.5, 62, Math.sin(a) * 5.5),
        ]), 18, 1.15, 8, false), steelMat);
        citGroup.add(rib);
      }
      const beaconSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(80,225,255,1)', 128), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      beaconSp.scale.set(28, 28, 1); beaconSp.position.y = 118; citGroup.add(beaconSp);
      structureGroup.add(citGroup);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        if (Math.cos(ang - Math.PI / 2) > 0.88) continue;
        staticColliders.push({ x: CITADEL_CENTER.x + Math.cos(ang) * 28.5, z: CITADEL_CENTER.z + Math.sin(ang) * 28.5, r: 4.5, topY: CITADEL_Y + 16 });
      }
    }
  }

  /* ---------------- 7. Waterfalls + Volumetric Valley Mist ---------------- */
  const wfTexBase = texBank.waterfallTex;
  function rebuildWaterfalls(wCfg) {
    clearGroup(wfGroup);
    wfMats.length = 0; wfMeshes.length = 0; wfMistObjs.length = 0; mistSprites.length = 0;
    for (const wf of WATERFALLS) {
      const h = wf.topY - wf.botY;
      const t = wfTexBase.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, wf.width / 16), 2);
      const mat = new THREE.MeshStandardMaterial({
        envMapIntensity: 0.5, map: t, transparent: true, opacity: 0.82, roughness: 0.25,
        emissive: new THREE.Color(wCfg.lava ? 0xff4806 : wCfg.id === 'voidrift' ? 0x2ce8f2 : 0x5ea8bd),
        emissiveIntensity: wCfg.lava ? 1.45 : 0.28, side: THREE.DoubleSide, depthWrite: false,
      });
      wfMats.push(t);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wf.width, h, 4, 10), mat);
      const p = mesh.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const py = p.getY(i) / h;
        p.setZ(i, (0.5 - py) * 3.8 + Math.sin(py * Math.PI) * 1.4);
      }
      mesh.geometry.computeVertexNormals();
      mesh.position.set(wf.x, wf.botY + h * 0.5, wf.z); mesh.rotation.y = wf.rotY;
      wfGroup.add(mesh); wfMeshes.push({ mesh, mat });
      for (let m = 0; m < 3; m++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.mistTex, color: 0xe6f2fa, transparent: true, opacity: 0.36, depthWrite: false }));
        const sc = wf.width * (1.2 + m * 0.35);
        sp.scale.set(sc, sc * 0.55, 1);
        sp.position.set(wf.x + (rng() - 0.5) * wf.width * 0.6, wf.botY + 3 + m * 3, wf.z + (rng() - 0.5) * 10);
        wfGroup.add(sp); mistSprites.push({ sp, baseY: sp.position.y, phase: rng() * 6.28, amp: 2.0, baseOp: 0.36 });
      }
    }
    // Soft valley mist ribbons along rivers
    const r0 = MAIN_RIVERS[0];
    if (r0) {
      for (let i = 1; i < r0.length - 1; i += 2) {
        const [mx, mz] = r0[i];
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.mistTex, color: 0xeef3f8, transparent: true, opacity: 0.22, depthWrite: false }));
        sp.scale.set(145, 36, 1); sp.position.set(mx, 12, mz);
        wfGroup.add(sp); mistSprites.push({ sp, baseY: 12, baseX: mx, phase: rng() * 6.28, amp: 1.4, drift: 8, baseOp: 0.22 });
      }
    }
  }

  /* ---------------- 8. Massive GPU-Instanced Forests, Ferns, Reeds, Duckweed & Solid Boulders! ---------------- */
  function isNearBuilding(x, z, pad = 9) {
    for (const b of CITY_BUILDINGS) {
      if (Math.abs(x - b.x) < b.w * 0.5 + pad && Math.abs(z - b.z) < b.d * 0.5 + pad) return true;
    }
    if (ACTIVE_LAYOUT?.citadelCenter && Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z) < 62) return true;
    if (ACTIVE_LAYOUT?.hasCityDeck) {
      const dk = ACTIVE_LAYOUT.hasCityDeck;
      if (Math.abs(x - dk.x) < dk.w * 0.5 && Math.abs(z - dk.z) < dk.d * 0.5) return true;
    }
    return false;
  }

  function rebuildFoliageAndBoulders(wCfg) {
    clearGroup(foliageGroup);
    treeColliders.length = 0; boulderColliders.length = 0;
    treeRecords = []; boulderRecords = [];
    trunkInst = canopyInst = fernInst = reedInst = duckInst = boulderInst = null;

    const L = ACTIVE_LAYOUT;
    const style = L?.foliageStyle || 'pine_forest';
    const r = mulberry32((wCfg.seed || 11) * 997 + 13);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), tint = new THREE.Color();
    const spawn = L?.spawn || { x: 0, z: 0 };

    // ---- A. Sculpted Organic Boulders (with EXACT outer radius + climbable topY!) ----
    const MAX_BOULDERS = 380;
    boulderInst = new THREE.InstancedMesh(rockGeo, rockMat, MAX_BOULDERS);
    const maxGeoR = rockGeo.userData.maxR || 1.1;
    const maxGeoY = rockGeo.userData.maxY || 0.72;
    let bi = 0;
    for (let i = 0; i < 2400 && bi < MAX_BOULDERS; i++) {
      let x, z;
      // Bias 40% of rocks right along riverbanks & pond edges (just like 7zhgc3.jpg & e1biav.jpg!)
      if (i % 5 < 2 && MAIN_RIVERS.length) {
        const line = MAIN_RIVERS[i % MAIN_RIVERS.length];
        const pt = line[Math.floor(r() * line.length)];
        const ang = r() * Math.PI * 2, dist = 16 + r() * 28;
        x = pt[0] + Math.cos(ang) * dist; z = pt[1] + Math.sin(ang) * dist;
      } else {
        x = (r() - 0.5) * 1650; z = (r() - 0.5) * 1650;
      }
      if (Math.hypot(x - spawn.x, z - spawn.z) < 16) continue;
      if (isRoadSurface(x, z, 9.5) || isNearBuilding(x, z, 8)) continue;
      const y = naturalTerrainHeight(x, z);
      if (y < WATER_Y - 1.2 || y > 130) continue;
      const isPebble = i % 3 === 0;
      const s = isPebble ? (0.7 + r() * 1.1) : (1.5 + r() * 4.2);
      const sx = s * (0.85 + r() * 0.4), sy = s * (0.52 + r() * 0.48), sz = s * (0.85 + r() * 0.4);
      const rx = (r() - 0.5) * 0.25, ry = r() * 6.28, rz = (r() - 0.5) * 0.25;
      const yL = naturalTerrainHeight(x - sx * 1.45, z), yR = naturalTerrainHeight(x + sx * 1.45, z);
      const yB = naturalTerrainHeight(x, z - sz * 1.45), yF = naturalTerrainHeight(x, z + sz * 1.45);
      const yMin = Math.min(y, yL, yR, yB, yF);
      const yMax = Math.max(y, yL, yR, yB, yF);
      if (yMax - yMin > Math.max(1.2, sy * 0.9)) continue; // Never hover on steep cliffs!
      const by = yMin - Math.max(0.28, sy * 0.28);
      v.set(x, by, z); q.setFromEuler(new THREE.Euler(rx, ry, rz)); sc.set(sx, sy, sz);
      m4.compose(v, q, sc); boulderInst.setMatrixAt(bi, m4);
      if (!isPebble && s > 1.35) {
        // Use exact measured bounding extent so player NEVER clips inside rock!
        const exactR = Math.max(sx, sz) * maxGeoR * 0.94;
        boulderColliders.push({ x, z, r: exactR, topY: by + sy * maxGeoY * 0.92 });
      }
      boulderRecords.push({ x, z, sx, sy, sz }); bi++;
    }
    boulderInst.count = bi; boulderInst.instanceMatrix.needsUpdate = true;
    boulderInst.castShadow = false; boulderInst.receiveShadow = true;
    foliageGroup.add(boulderInst);

    // ---- B. Dense GPU-Instanced Forests (Pine / Spruce / Autumn Alpine / Broadleaf Marsh!) ----
    const hasTrees = wCfg.treesVisible !== false;
    if (hasTrees) {
      const MAX_TREES = 1050;
      const isBroad = style === 'marsh_jungle';
      trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, MAX_TREES);
      canopyInst = new THREE.InstancedMesh(isBroad ? broadleafCanopyGeo : pineCanopyGeo, isBroad ? broadleafMat : pineMat, MAX_TREES);
      let ti = 0;

      // Hand-framed foreground pines around spawn bluff for instant cinematic depth!
      const frameRings = 16;
      for (let i = 0; i < frameRings && ti < MAX_TREES; i++) {
        const ang = (i / frameRings) * Math.PI * 2;
        if (Math.cos(ang - (spawn.yaw || 0)) > 0.45) continue; // keep forward vista clear!
        const dist = 20 + (i % 3) * 14;
        const x = spawn.x + Math.sin(ang) * dist, z = spawn.z + Math.cos(ang) * dist;
        if (isRoadSurface(x, z, 8) || isNearBuilding(x, z, 6)) continue;
        const y = naturalTerrainHeight(x, z);
        if (y < WATER_Y + 1.2) continue;
        const s = 1.05 + r() * 0.55, sy = s * (0.95 + r() * 0.35), ry = r() * 6.28;
        v.set(x, y - 0.6, z); q.setFromEuler(new THREE.Euler(0, ry, 0)); sc.set(s, sy, s);
        m4.compose(v, q, sc); trunkInst.setMatrixAt(ti, m4); canopyInst.setMatrixAt(ti, m4);
        tint.setRGB(0.68 + r() * 0.32, 0.78 + r() * 0.25, 0.65 + r() * 0.22);
        canopyInst.setColorAt(ti, tint);
        treeColliders.push({ x, z, r: 0.44 * s, topY: y + 10 * sy });
        treeRecords.push({ x, z, s, sy }); ti++;
      }

      for (let i = 0; i < 6500 && ti < MAX_TREES; i++) {
        const x = (r() - 0.5) * 1550;
        const z = (r() - 0.5) * 1550;
        if (Math.hypot(x - spawn.x, z - spawn.z) < 16) continue;
        // Keep a narrow visual corridor clear directly ahead of spawn
        const fwdX = -Math.sin(spawn.yaw || 0), fwdZ = -Math.cos(spawn.yaw || 0);
        const dx = x - spawn.x, dz = z - spawn.z;
        const proj = dx * fwdX + dz * fwdZ;
        if (proj > 0 && proj < 75 && Math.abs(dx * fwdZ - dz * fwdX) < 14) continue;
        if (isRoadSurface(x, z, 8.5) || isNearBuilding(x, z, 9)) continue;
        if (MAIN_RIVERS.length && riverDist(x, z) < 28) continue;
        if (PONDS.length && pondDist(x, z) < 4) continue;
        const yC = naturalTerrainHeight(x, z);
        if (yC < WATER_Y + 1.4 || yC > 82) continue;
        const yMin = Math.min(yC, naturalTerrainHeight(x - 2.5, z), naturalTerrainHeight(x + 2.5, z), naturalTerrainHeight(x, z - 2.5), naturalTerrainHeight(x, z + 2.5));
        if (yC - yMin > 5.8) continue;

        const s = 0.85 + r() * 1.35;
        const sy = s * (0.9 + r() * 0.52);
        const rx = (r() - 0.5) * 0.05, ry = r() * 6.28, rz = (r() - 0.5) * 0.05;
        v.set(x, yMin - 0.75, z); q.setFromEuler(new THREE.Euler(rx, ry, rz)); sc.set(s, sy, s);
        m4.compose(v, q, sc); trunkInst.setMatrixAt(ti, m4); canopyInst.setMatrixAt(ti, m4);

        if (style === 'autumn_alpine' && r() < 0.42) {
          tint.setRGB(0.88 + r() * 0.14, 0.46 + r() * 0.24, 0.16 + r() * 0.14);
        } else if (style === 'marsh_jungle') {
          tint.setRGB(0.56 + r() * 0.28, 0.68 + r() * 0.22, 0.40 + r() * 0.18);
        } else {
          tint.setRGB(0.38 + r() * 0.26, 0.52 + r() * 0.24, 0.36 + r() * 0.18);
        }
        canopyInst.setColorAt(ti, tint);
        treeColliders.push({ x, z, r: 0.42 * s, topY: yMin + 10 * sy });
        treeRecords.push({ x, z, s, sy }); ti++;
      }
      trunkInst.count = canopyInst.count = curFoliageMaxTrees = ti;
      trunkInst.instanceMatrix.needsUpdate = canopyInst.instanceMatrix.needsUpdate = true;
      if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
      trunkInst.castShadow = true; canopyInst.castShadow = false; canopyInst.receiveShadow = true;
      foliageGroup.add(trunkInst, canopyInst);

      // ---- C. Swaying Undergrowth Ferns & Grass Tufts (earthy moss tones, kept clear of spawn cape!) ----
      const MAX_FERNS = 1350;
      fernInst = new THREE.InstancedMesh(fernGeo, fernMat, MAX_FERNS);
      let fi = 0;
      for (let i = 0; i < 4800 && fi < MAX_FERNS; i++) {
        const local = i < 2600;
        const x = local ? spawn.x + (r() - 0.5) * 240 : (r() - 0.5) * 900;
        const z = local ? spawn.z + (r() - 0.5) * 240 : (r() - 0.5) * 900;
        if (Math.hypot(x - spawn.x, z - spawn.z) < 7.5) continue;
        if (isRoadSurface(x, z, 6.8) || isNearBuilding(x, z, 4.0)) continue;
        const y = naturalTerrainHeight(x, z);
        if (y < WATER_Y + 0.6 || y > 58) continue;
        const s = 0.52 + r() * 0.62;
        v.set(x, y - 0.14, z); q.setFromEuler(new THREE.Euler(0, r() * 6.28, 0)); sc.set(s, s * (0.68 + r() * 0.42), s);
        m4.compose(v, q, sc); fernInst.setMatrixAt(fi, m4);
        if (style === 'autumn_alpine') tint.setRGB(0.76, 0.62, 0.30);
        else tint.setRGB(0.56 + r() * 0.28, 0.64 + r() * 0.24, 0.42 + r() * 0.18);
        fernInst.setColorAt(fi, tint); fi++;
      }
      fernInst.count = fi; fernInst.instanceMatrix.needsUpdate = true;
      if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
      foliageGroup.add(fernInst);

      // ---- D. Riverbank & Pond Reeds / Cattails (wew1au.jpg!) ----
      if (MAIN_RIVERS.length || PONDS.length) {
        const MAX_REEDS = 340;
        reedInst = new THREE.InstancedMesh(reedGeo, reedMat, MAX_REEDS);
        let ri = 0;
        for (let i = 0; i < 2400 && ri < MAX_REEDS; i++) {
          let x, z;
          if (PONDS.length && (i % 2 === 0 || !MAIN_RIVERS.length)) {
            const pd = PONDS[i % PONDS.length];
            const ang = r() * Math.PI * 2, rad = pd.r * (0.82 + r() * 0.34);
            x = pd.x + Math.cos(ang) * rad; z = pd.z + Math.sin(ang) * rad;
          } else {
            const line = MAIN_RIVERS[i % MAIN_RIVERS.length];
            const pt = line[Math.floor(r() * line.length)];
            const ang = r() * Math.PI * 2, dist = 22 + r() * 22;
            x = pt[0] + Math.cos(ang) * dist; z = pt[1] + Math.sin(ang) * dist;
          }
          if (isRoadSurface(x, z, 7)) continue;
          const y = naturalTerrainHeight(x, z);
          if (y < WATER_Y - 0.8 || y > WATER_Y + 2.4) continue;
          const s = 0.85 + r() * 0.9;
          v.set(x, Math.max(WATER_Y - 0.25, y - 0.1), z); q.setFromEuler(new THREE.Euler(0, r() * 6.28, 0)); sc.set(s, s, s);
          m4.compose(v, q, sc); reedInst.setMatrixAt(ri++, m4);
        }
        reedInst.count = ri; reedInst.instanceMatrix.needsUpdate = true;
        foliageGroup.add(reedInst);
      }

      // ---- E. Floating Natural Duckweed / Lily-pad Clusters (wew1au.jpg!) ----
      if (style === 'marsh_jungle' && PONDS.length) {
        const MAX_DUCK = 180;
        const dGeo = new THREE.PlaneGeometry(4.6, 4.6); dGeo.rotateX(-Math.PI / 2);
        duckInst = new THREE.InstancedMesh(dGeo, duckMat, MAX_DUCK);
        let di = 0;
        for (let i = 0; i < MAX_DUCK; i++) {
          const pd = PONDS[i % PONDS.length];
          const ang = r() * Math.PI * 2, rad = Math.sqrt(r()) * pd.r * 0.82;
          const x = pd.x + Math.cos(ang) * rad, z = pd.z + Math.sin(ang) * rad;
          if (naturalTerrainHeight(x, z) > WATER_Y - 0.3) continue;
          const s = 0.55 + r() * 1.15;
          v.set(x, WATER_Y + 0.08, z); q.setFromEuler(new THREE.Euler(0, r() * 6.28, 0)); sc.set(s, 1, s);
          m4.compose(v, q, sc); duckInst.setMatrixAt(di++, m4);
        }
        duckInst.count = di; duckInst.instanceMatrix.needsUpdate = true;
        foliageGroup.add(duckInst);
      }
    }
  }

  /* ---------------- 9. Biome Landmarks (WITH Solid Colliders!) ---------------- */
  function rebuildBiomeLandmarks(wCfg) {
    clearGroup(biomeLandmarkGroup);
    landmarkColliders.length = 0;
    const lm = wCfg.landmark;
    if (lm === 'mesa_arch') {
      const m = new THREE.MeshStandardMaterial({ color: 0x9c4e32, roughness: 0.94, map: texBank.rock.map, normalMap: texBank.rock.normalMap });
      for (const [ax, az, sc, ry] of [[-260, -180, 1.4, 0.5], [220, -240, 1.7, -0.4], [-380, 260, 1.2, 1.2]]) {
        const y = naturalTerrainHeight(ax, az);
        const arch = new THREE.Mesh(new THREE.TorusGeometry(32, 7.5, 10, 24, Math.PI), m);
        arch.position.set(ax, y - 4, az); arch.rotation.y = ry; arch.scale.setScalar(sc);
        biomeLandmarkGroup.add(arch);
        for (const sgn of [-1, 1]) {
          landmarkColliders.push({ x: ax + Math.cos(ry) * sgn * 32 * sc, z: az - Math.sin(ry) * sgn * 32 * sc, r: 8 * sc, topY: y + 12 * sc });
        }
      }
    } else if (lm === 'ice_spire') {
      const m = new THREE.MeshStandardMaterial({ color: 0x9ee0ff, emissive: 0x1a78aa, emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.3 });
      for (const [ix, iz, h] of [[-280, -340, 145], [290, -260, 125], [-360, 210, 105]]) {
        const y = naturalTerrainHeight(ix, iz);
        const sp = new THREE.Mesh(new THREE.ConeGeometry(20, h, 6), m);
        sp.position.set(ix, y + h * 0.42, iz); biomeLandmarkGroup.add(sp);
        landmarkColliders.push({ x: ix, z: iz, r: 17, topY: y + h });
      }
    } else if (lm === 'lighthouse') {
      const lmG = new THREE.Group();
      const lx = 610, lz = -40, ly = Math.max(WATER_Y + 4, naturalTerrainHeight(lx, lz));
      const t = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 6.6, 48, 16), new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.55 }));
      t.position.y = 24; lmG.add(t);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe490 }));
      bulb.position.y = 49.5; lmG.add(bulb);
      const hlo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(255,220,120,1)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      hlo.scale.set(34, 34, 1); hlo.position.y = 49.5; lmG.add(hlo);
      lmG.position.set(lx, ly, lz); biomeLandmarkGroup.add(lmG);
      landmarkColliders.push({ x: lx, z: lz, r: 6.8, topY: ly + 50 });
    } else if (lm === 'ruin_arch') {
      for (const [rx, rz] of [[-210, 160], [280, -140], [-360, -140]]) {
        const y = naturalTerrainHeight(rx, rz);
        const colL = new THREE.Mesh(new THREE.BoxGeometry(8, 38, 8), mossStoneMat); colL.position.set(rx - 14, y + 19, rz);
        const colR = colL.clone(); colR.position.x = rx + 14;
        const lint = new THREE.Mesh(new THREE.BoxGeometry(40, 8, 10), mossStoneMat); lint.position.set(rx, y + 40, rz);
        biomeLandmarkGroup.add(colL, colR, lint);
        landmarkColliders.push({ x: rx - 14, z: rz, hw: 4.5, hd: 4.5, topY: y + 42 }, { x: rx + 14, z: rz, hw: 4.5, hd: 4.5, topY: y + 42 });
      }
    } else if (lm === 'volcano') {
      const glow = new THREE.Mesh(new THREE.CircleGeometry(140, 28), new THREE.MeshBasicMaterial({ color: 0xff5a18 }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(0, WATER_Y + 0.8, -880);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(110, 320, 290, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x261d1c, roughness: 0.96, side: THREE.DoubleSide }));
      cone.position.set(0, 130, -880);
      biomeLandmarkGroup.add(cone, glow);
      landmarkColliders.push({ x: 0, z: -880, r: 220, topY: 300 });
    } else if (lm === 'mars_dome') {
      const dm = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.36, roughness: 0.1, metalness: 0.45 });
      for (const [dx, dz, r] of [[-460, -340, 56], [440, -380, 50], [-480, 300, 48]]) {
        const y = naturalTerrainHeight(dx, dz);
        const d = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), dm);
        d.position.set(dx, y - 1, dz); biomeLandmarkGroup.add(d);
      }
    } else if (lm === 'cyber_spires') {
      const hm = new THREE.MeshBasicMaterial({ color: 0xf04dff, transparent: true, opacity: 0.62 });
      for (const [cx, cz, h] of [[-240, -240, 175], [240, -240, 195], [-240, 240, 150], [240, 240, 165]]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(10, h, 10), hm);
        p.position.set(cx, h * 0.5 + 48, cz); biomeLandmarkGroup.add(p);
      }
    } else if (lm === 'lunar_dish') {
      const lx = 560, lz = -120, ly = naturalTerrainHeight(lx, lz);
      const dm = new THREE.MeshStandardMaterial({ color: 0xc2cad6, roughness: 0.35, metalness: 0.78 });
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(36, 7, 14, 24, 1, true), dm);
      dish.position.set(lx, ly + 36, lz); dish.rotation.x = 0.65;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(7, 11, 32, 14), dm);
      base.position.set(lx, ly + 16, lz);
      biomeLandmarkGroup.add(dish, base);
      landmarkColliders.push({ x: lx, z: lz, r: 10.5, topY: ly + 32 });
    } else if (lm === 'void_crystals') {
      const cm = new THREE.MeshStandardMaterial({ color: 0x38ffd8, emissive: 0x20d8c8, emissiveIntensity: 0.75, roughness: 0.12 });
      for (const [vx, vz, h] of [[-420, -280, 110], [420, -280, 118], [-420, 260, 92], [420, 260, 96]]) {
        const y = naturalTerrainHeight(vx, vz);
        const cr = new THREE.Mesh(new THREE.OctahedronGeometry(14, 0), cm);
        cr.scale.set(1, h / 28, 1); cr.position.set(vx, y + h * 0.5, vz);
        biomeLandmarkGroup.add(cr);
        landmarkColliders.push({ x: vx, z: vz, r: 13.5, topY: y + h });
      }
    }
  }

  /* ---------------- 10. Ambient Multi-Layer Particle Systems (Pollen, Fireflies, Rain, Leaves, Snow, Embers!) ---------------- */
  const AMB_N = 450;
  const ambPos = new Float32Array(AMB_N * 3);
  const ambVel = new Float32Array(AMB_N * 3);
  const ambGeo = new THREE.BufferGeometry();
  for (let i = 0; i < AMB_N; i++) {
    ambPos[i * 3] = (rng() - 0.5) * 90;
    ambPos[i * 3 + 1] = rng() * 28;
    ambPos[i * 3 + 2] = (rng() - 0.5) * 90;
    ambVel[i * 3] = (rng() - 0.5) * 1.4;
    ambVel[i * 3 + 1] = -0.3 + rng() * 0.6;
    ambVel[i * 3 + 2] = (rng() - 0.5) * 1.4;
  }
  ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
  const ambMat = new THREE.PointsMaterial({
    map: texBank.sparkDot, color: 0xffe8a8, size: 0.48, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const ambPoints = new THREE.Points(ambGeo, ambMat);
  ambPoints.frustumCulled = false;
  scene.add(ambPoints);

  const RAIN_N = 1800;
  const rainPos = new Float32Array(RAIN_N * 6);
  const rainVel = new Float32Array(RAIN_N);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xc2dcf2, transparent: true, opacity: 0, depthWrite: false });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false; rainLines.visible = false;
  scene.add(rainLines);
  for (let i = 0; i < RAIN_N; i++) rainVel[i] = 36 + rng() * 20;

  /* ---------------- 11. Collectibles, Dropships, Player Base & Wildlife ---------------- */
  const shardGroup = new THREE.Group();
  scene.add(shardGroup);
  function rebuildShards() {
    clearGroup(shardGroup); shards.length = 0;
    const pts = ACTIVE_LAYOUT?.mAnchors?.crates || [];
    for (let i = 0; i < Math.min(3, pts.length); i++) {
      const sc = pts[i];
      const sy = Math.max(WATER_Y + 1.5, naturalTerrainHeight(sc.x, sc.z)) + 1.4;
      const grp = new THREE.Group(); grp.position.set(sc.x + 6, sy, sc.z + 6);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), new THREE.MeshStandardMaterial({ color: 0x52f2ff, emissive: 0x1aa8ff, emissiveIntensity: 1.5, roughness: 0.1, metalness: 0.6 }));
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(80,240,255,1)', 64), transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
      gl.scale.set(4.5, 4.5, 1); grp.add(gem, gl);
      shardGroup.add(grp);
      shards.push({ x: sc.x + 6, y: sy, z: sc.z + 6, name: 'Signal Shard ' + (i + 1), mesh: grp, taken: false });
    }
  }

  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.4, -1.8, 0.25, -0.3, 0, 0, -0.25, 0, 0, 0.4, 0, 0, -0.25, 1.8, 0.25, -0.3], 3));
  wingGeo.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x171c22, side: THREE.DoubleSide });
  for (let i = 0; i < 14; i++) {
    const mesh = new THREE.Mesh(wingGeo, birdMat); mesh.scale.setScalar(0.9 + rng() * 0.9); scene.add(mesh);
    birds.push({ mesh, cx: (rng() - 0.5) * 320, cz: (rng() - 0.5) * 320, cy: 48 + rng() * 58, rad: 48 + rng() * 90, spd: 0.14 + rng() * 0.16, ang: rng() * 6.28, flap: rng() * 6.28 });
  }

  const dropships = [];
  {
    const shipMat = new THREE.MeshStandardMaterial({ color: 0x2c3648, roughness: 0.34, metalness: 0.85, normalMap: texBank.brushedMetalNrm });
    const glowEng = new THREE.MeshBasicMaterial({ color: 0x38b8ff });
    for (let i = 0; i < 3; i++) {
      const sg = new THREE.Group();
      sg.add(new THREE.Mesh(new THREE.BoxGeometry(10, 3.2, 24), shipMat));
      const wing = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 7), shipMat); wing.position.set(0, -0.4, -2); sg.add(wing);
      for (const sx of [-4.2, 4.2]) {
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 3.6, 8), shipMat); eng.rotation.x = Math.PI / 2; eng.position.set(sx, 0, -11.5); sg.add(eng);
        const jet = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(56,190,255,1)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        jet.scale.set(6, 6, 1); jet.position.set(sx, 0, -14.2); sg.add(jet);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(5, 1.2, 4), glowEng); bridge.position.set(0, 1.6, 7.5); sg.add(bridge);
      sg.scale.setScalar(i === 0 ? 1.55 : 0.95); scene.add(sg);
      dropships.push({ grp: sg, rad: 280 + i * 160, alt: 115 + i * 32, ang: i * 2.1, spd: 0.06 + i * 0.025 });
    }
  }

  // Visible 3D Player Base Outpost (upgrades physically appear with solid colliders!)
  const baseGroup = new THREE.Group();
  const baseParts = {};
  {
    const bm = new THREE.MeshStandardMaterial({ color: 0x2b3648, roughness: 0.35, metalness: 0.8 });
    const ac = new THREE.MeshBasicMaterial({ color: 0x2ec8ff });
    const core = new THREE.Group(); const cB = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 6), bm); cB.position.y = 2.5;
    const cA = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 8, 8), ac); cA.position.y = 8; core.add(cB, cA); baseGroup.add(core); baseParts.core = core;
    const arm = new THREE.Group(); const aB = new THREE.Mesh(new THREE.BoxGeometry(5, 3.2, 4), bm); aB.position.set(9, 1.6, 0); arm.add(aB); baseGroup.add(arm); baseParts.armory = arm;
    const med = new THREE.Group(); const mD = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: 0x52ffb8, transparent: true, opacity: 0.45 })); mD.position.set(-8, 0, 0); med.add(mD); baseGroup.add(med); baseParts.medbay = med;
    const tur = new THREE.Group(); const tP = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 3.5, 8), bm); tP.position.set(0, 1.75, -8); const tH = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 2.2), ac); tH.position.set(0, 3.8, -8); tur.add(tP, tH); baseGroup.add(tur); baseParts.turret = tur;
    const gar = new THREE.Group(); const gP = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 0.35, 24), bm); gP.position.set(14, 0.18, -8); const gR = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.2, 6, 28), ac); gR.rotation.x = Math.PI / 2; gR.position.set(14, 0.36, -8); gar.add(gP, gR); baseGroup.add(gar); baseParts.garage = gar;
    const sol = new THREE.Group(); for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.15, 4.2), new THREE.MeshStandardMaterial({ color: 0x164488, emissive: 0x0e3878, emissiveIntensity: 0.45 })); sp.position.set(-9 + k * 3.2, 1.4, 8); sp.rotation.x = 0.4; sol.add(sp); } baseGroup.add(sol); baseParts.solar = sol;
  }
  scene.add(baseGroup);
  let lastBaseLevels = {};
  world.updateBaseMeshes = (levels = {}) => {
    lastBaseLevels = levels;
    baseColliders.length = 0;
    const bx = BASE_ORIGIN.x, bz = BASE_ORIGIN.z, by = naturalTerrainHeight(bx, bz);
    baseGroup.position.set(bx, by, bz);
    Object.entries(baseParts).forEach(([k, grp]) => {
      const lv = levels[k] || 0;
      grp.visible = lv > 0;
      if (lv > 0) {
        grp.scale.setScalar(0.88 + lv * 0.14);
        if (k === 'core') baseColliders.push({ x: bx, z: bz, hw: 3.4, hd: 3.4, topY: by + 6 });
        else if (k === 'armory') baseColliders.push({ x: bx + 9, z: bz, hw: 2.9, hd: 2.3, topY: by + 4 });
        else if (k === 'medbay') baseColliders.push({ x: bx - 8, z: bz, r: 3.4, topY: by + 3.4 });
        else if (k === 'turret') baseColliders.push({ x: bx, z: bz - 8, r: 1.5, topY: by + 4.5 });
      }
    });
    syncColliders();
  };

  const creatures = [];
  function rebuildCreatures(species = 'stag') {
    clearGroup(creatureGroup); creatures.length = 0;
    const sp = ACTIVE_LAYOUT?.spawn || { x: 0, z: 0 };
    const r = mulberry32((world.activeTheme?.seed || 11) * 313 + 7);
    for (let i = 0; i < 10; i++) {
      const c = makeCreature(texBank, species);
      let cx = sp.x + 80, cz = sp.z + 80, cy = naturalTerrainHeight(cx, cz), found = false;
      for (let t = 0; t < 40; t++) {
        const ang = r() * Math.PI * 2, rad = 55 + r() * 240;
        const tx = sp.x + Math.cos(ang) * rad, tz = sp.z + Math.sin(ang) * rad;
        if (isRoadSurface(tx, tz, 10) || isNearBuilding(tx, tz, 12)) continue;
        const ty = naturalTerrainHeight(tx, tz);
        if (ty < WATER_Y + 0.9 || ty > 72) continue;
        const slope = Math.max(Math.abs(naturalTerrainHeight(tx + 8, tz) - ty), Math.abs(naturalTerrainHeight(tx, tz + 8) - ty));
        if (slope > 3.6 && !c.fly) continue;
        cx = tx; cz = tz; cy = ty; found = true; break;
      }
      if (!found && !c.fly) continue;
      c.group.position.set(cx, c.fly ? Math.max(WATER_Y + 14, cy + 16) : cy + 0.05, cz);
      creatureGroup.add(c.group);
      creatures.push({ ...c, x: cx, z: cz, cx, cz, ang: r() * Math.PI * 2, phase: i * 0.9, turnT: 0 });
    }
  }

  /* ---------------- 12. Time-of-Day, Dynamic Weather & Particle Tick ---------------- */
  const TIME_PALS = {
    sunrise:   { top: [0.18, 0.30, 0.56], mid: [0.76, 0.56, 0.52], hor: [0.98, 0.74, 0.46], sun: [1.0, 0.80, 0.54], sunI: 2.05, hSky: [0.88, 0.78, 0.80], hGnd: [0.42, 0.34, 0.26], hI: 0.92, fog: [0.82, 0.68, 0.60], fogD: 0.00070, elev: 0.19, az: -1.1 },
    morning:   { top: [0.15, 0.40, 0.80], mid: [0.46, 0.68, 0.90], hor: [0.82, 0.89, 0.94], sun: [1.0, 0.97, 0.89], sunI: 2.60, hSky: [0.80, 0.91, 1.0], hGnd: [0.42, 0.44, 0.34], hI: 1.12, fog: [0.76, 0.84, 0.88], fogD: 0.00050, elev: 0.58, az: -0.45 },
    afternoon: { top: [0.14, 0.38, 0.78], mid: [0.44, 0.66, 0.88], hor: [0.86, 0.89, 0.86], sun: [1.0, 0.95, 0.85], sunI: 2.70, hSky: [0.84, 0.90, 0.98], hGnd: [0.46, 0.44, 0.32], hI: 1.08, fog: [0.78, 0.84, 0.84], fogD: 0.00052, elev: 0.66, az: 0.38 },
    sunset:    { top: [0.14, 0.28, 0.60], mid: [0.62, 0.50, 0.56], hor: [1.0, 0.64, 0.34], sun: [1.0, 0.80, 0.50], sunI: 2.62, hSky: [0.85, 0.88, 0.96], hGnd: [0.42, 0.38, 0.32], hI: 1.06, fog: [0.78, 0.66, 0.60], fogD: 0.00058, elev: 0.18, az: -2.45 },
    night:     { top: [0.02, 0.04, 0.10], mid: [0.06, 0.11, 0.24], hor: [0.12, 0.17, 0.30], sun: [0.52, 0.68, 0.98], sunI: 0.76, hSky: [0.28, 0.36, 0.58], hGnd: [0.10, 0.12, 0.18], hI: 0.58, fog: [0.08, 0.11, 0.18], fogD: 0.00084, elev: 0.46, az: 0.9 },
  };
  const tmpSunDir = new THREE.Vector3();
  let lightningTimer = 7, flashAmt = 0;

  world.applyEnvironment = (dt, t, playerPos, timeNorm, weatherMode, onThunder) => {
    world.weather = weatherMode || 'sunny';
    windTime.value = t;
    const anchors = [[0.00, TIME_PALS.night], [0.20, TIME_PALS.sunrise], [0.36, TIME_PALS.morning], [0.58, TIME_PALS.afternoon], [0.76, TIME_PALS.sunset], [0.92, TIME_PALS.night], [1.00, TIME_PALS.night]];
    const u = ((timeNorm % 1) + 1) % 1;
    let A = anchors[0][1], B = anchors[1][1], f = 0;
    for (let i = 0; i < anchors.length - 1; i++) {
      if (u >= anchors[i][0] && u <= anchors[i + 1][0]) { A = anchors[i][1]; B = anchors[i + 1][1]; f = (u - anchors[i][0]) / (anchors[i + 1][0] - anchors[i][0]); break; }
    }
    const m3 = (x, y) => [lerp(x[0], y[0], f), lerp(x[1], y[1], f), lerp(x[2], y[2], f)];
    let top = m3(A.top, B.top), mid = m3(A.mid, B.mid), hor = m3(A.hor, B.hor);
    let sc = m3(A.sun, B.sun), hS = m3(A.hSky, B.hSky), hG = m3(A.hGnd, B.hGnd), fg = m3(A.fog, B.fog);
    let baseFogD = lerp(A.fogD, B.fogD, f);
    if (world.activeTheme && world.activeTheme.id !== 'vanguard') {
      const th = world.activeTheme;
      const tb = th.id === 'astraia' || th.id === 'neon' || th.id === 'voidrift' ? 0.88 : 0.58;
      const blend3 = (a, b) => [lerp(a[0], b[0], tb), lerp(a[1], b[1], tb), lerp(a[2], b[2], tb)];
      top = blend3(top, th.sky.top); mid = blend3(mid, th.sky.mid); hor = blend3(hor, th.sky.hor);
      sc = blend3(sc, th.sky.sun); fg = blend3(fg, th.fog);
      baseFogD = Math.min(0.00088, th.fogD || baseFogD);
    }
    const elev = lerp(A.elev, B.elev, f), az = lerp(A.az, B.az, f);
    const isRain = weatherMode === 'rain' || weatherMode === 'heavyrain' || weatherMode === 'storm';
    const rainTarget = weatherMode === 'storm' ? 1.0 : weatherMode === 'heavyrain' ? 0.85 : weatherMode === 'rain' ? 0.55 : 0;
    world.rainIntensity = lerp(world.rainIntensity, rainTarget, Math.min(1, dt * 1.4));
    const cloudAmt = weatherMode === 'storm' ? 0.96 : weatherMode === 'heavyrain' ? 0.92 : weatherMode === 'rain' ? 0.84 : weatherMode === 'cloudy' ? 0.78 : weatherMode === 'fog' ? 0.70 : 0.52;
    const cloudDark = weatherMode === 'storm' ? 0.92 : weatherMode === 'heavyrain' ? 0.75 : weatherMode === 'rain' ? 0.62 : weatherMode === 'cloudy' ? 0.35 : 0;

    const nightF = clamp(1.0 - (u < 0.5 ? smoothstep(0.14, 0.32, u) : 1.0 - smoothstep(0.70, 0.88, u)), 0, 1);
    const fogDark = 1.0 - cloudDark * 0.40;
    skyMat.uniforms.uTop.value.setRGB(top[0] * fogDark, top[1] * fogDark, top[2] * (1 - cloudDark * 0.25));
    skyMat.uniforms.uMid.value.setRGB(mid[0] * fogDark, mid[1] * fogDark, mid[2] * fogDark);
    skyMat.uniforms.uHor.value.setRGB(hor[0] * fogDark, hor[1] * fogDark, hor[2] * fogDark);
    skyMat.uniforms.uSunColor.value.setRGB(sc[0], sc[1], sc[2]);
    skyMat.uniforms.uCloudAmt.value = lerp(skyMat.uniforms.uCloudAmt.value, cloudAmt, Math.min(1, dt * 1.2));
    skyMat.uniforms.uCloudDark.value = lerp(skyMat.uniforms.uCloudDark.value, cloudDark, Math.min(1, dt * 1.2));
    skyMat.uniforms.uTime.value = t;
    skyMat.uniforms.uNight.value = nightF;

    tmpSunDir.set(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev)).normalize();
    skyMat.uniforms.uSunDir.value.copy(tmpSunDir);
    world.sunDir.copy(tmpSunDir);
    world.sunColor = sc;

    skyDome.position.set(playerPos.x, 0, playerPos.z);
    starPoints.position.set(playerPos.x, 0, playerPos.z);
    moonGroup.position.set(playerPos.x + 560, 680, playerPos.z - 1650);
    sun.position.set(playerPos.x + tmpSunDir.x * 260, playerPos.y + Math.max(45, tmpSunDir.y * 260), playerPos.z + tmpSunDir.z * 260);
    sun.target.position.copy(playerPos);
    sun.color.setRGB(sc[0], sc[1], sc[2]);
    const stormFlash = flashAmt > 0 ? flashAmt * 3.8 : 0;
    sun.intensity = lerp(A.sunI, B.sunI, f) * (1.0 - cloudDark * 0.56) + stormFlash;
    hemi.color.setRGB(hS[0] * fogDark, hS[1] * fogDark, hS[2] * fogDark);
    hemi.groundColor.setRGB(hG[0], hG[1], hG[2]);
    hemi.intensity = lerp(A.hI, B.hI, f) * (1.0 + cloudDark * 0.14);

    fog.color.setRGB(fg[0] * fogDark, fg[1] * fogDark, fg[2] * fogDark);
    const fogMult = weatherMode === 'fog' ? 1.85 : isRain ? 1.35 : weatherMode === 'cloudy' ? 1.12 : 1.0;
    fog.density = lerp(fog.density, baseFogD * fogMult, Math.min(1, dt * 1.2));

    // Dynamic Day & Night HDRI IBL!
    scene.environment = texBank.updateEnvironment(top, mid, hor, hG, tmpSunDir, nightF);

    world.nightFactor = Math.max(nightF, cloudDark * 0.45);
    starPoints.visible = nightF > 0.28 && cloudDark < 0.85;
    starsMat.opacity = Math.max(0, (nightF - 0.28) / 0.72) * (1.0 - cloudDark) * 0.88;
    moonMat.emissiveIntensity = 0.14 + nightF * 0.34;
    moonHalo.material.opacity = (0.06 + nightF * 0.18) * (1.0 - cloudDark * 0.72);
    for (const w of emissiveWindows) w.emissiveIntensity = 0.08 + Math.pow(world.nightFactor, 1.5) * 0.85;
    for (const l of lamps) l.halo.material.opacity = 0.10 + world.nightFactor * 0.72;
    for (const cm of lightCones) cm.opacity = world.nightFactor * 0.11;

    for (const wm of wettableMats) {
      wm.mat.roughness = lerp(wm.dryR, wm.wetR, world.rainIntensity);
      wm.mat.metalness = lerp(wm.dryM, wm.wetM, world.rainIntensity);
    }

    waterMat.uniforms.uTime.value = t;
    waterMat.uniforms.uSunDir.value.copy(tmpSunDir);
    waterMat.uniforms.uSunColor.value.setRGB(sc[0], sc[1], sc[2]);
    waterMat.uniforms.uSkyColor.value.setRGB(mid[0] * fogDark, mid[1] * fogDark, mid[2] * fogDark);
    waterMat.uniforms.uFogDensity.value = fog.density;

    // Animated waterfalls, mist, chimney smoke!
    for (const wt of wfMats) wt.offset.y = -(t * 0.42) % 1;
    for (const m of mistSprites) {
      m.sp.position.y = m.baseY + Math.sin(t * 0.45 + m.phase) * m.amp;
      if (m.drift) m.sp.position.x = m.baseX + Math.sin(t * 0.08 + m.phase) * m.drift;
      m.sp.material.opacity = m.baseOp * (weatherMode === 'fog' ? 1.65 : 1.0) * (1.0 - nightF * 0.35);
    }
    for (const sm of smokePuffs) {
      const cyc = (t * 0.22 + sm.phase) % 1;
      sm.sp.position.y = sm.baseY + cyc * 14;
      sm.sp.position.x = sm.baseX + Math.sin(t * 0.7 + sm.phase * 6) * cyc * 3.5;
      sm.sp.scale.setScalar(1.8 + cyc * 5.2);
      sm.sp.material.opacity = Math.sin(cyc * Math.PI) * 0.36;
    }

    // Ambient floating pollen / fireflies / snow / embers / sand!
    const bid = world.activeTheme?.id || 'vanguard';
    if (bid === 'frostpeak') { ambMat.color.setHex(0xf2f8ff); ambMat.size = 0.44; ambMat.opacity = 0.62; }
    else if (bid === 'caldera') { ambMat.color.setHex(0xff7e30); ambMat.size = 0.48; ambMat.opacity = 0.78; }
    else if (bid === 'voidrift') { ambMat.color.setHex(0x4affd8); ambMat.size = 0.52; ambMat.opacity = 0.70; }
    else if (nightF > 0.45) { ambMat.color.setHex(0xc8ff68); ambMat.size = 0.44; ambMat.opacity = 0.76; }
    else { ambMat.color.setHex(0xfff0c2); ambMat.size = 0.22; ambMat.opacity = 0.14; }
    const aa = ambGeo.attributes.position.array;
    const vyBase = bid === 'frostpeak' ? -3.4 : bid === 'caldera' ? 2.8 : 0.25;
    for (let i = 0; i < AMB_N; i++) {
      const k = i * 3;
      aa[k] += (ambVel[k] + Math.sin(t * 0.6 + i) * 0.8) * dt;
      aa[k + 1] += (vyBase + Math.cos(t * 0.9 + i * 0.5) * 0.5) * dt;
      aa[k + 2] += (ambVel[k + 2] + Math.cos(t * 0.5 + i) * 0.8) * dt;
      if (Math.abs(aa[k] - playerPos.x) > 48 || Math.abs(aa[k + 2] - playerPos.z) > 48 || aa[k + 1] < playerPos.y - 4 || aa[k + 1] > playerPos.y + 30) {
        aa[k] = playerPos.x + (Math.random() - 0.5) * 90;
        aa[k + 2] = playerPos.z + (Math.random() - 0.5) * 90;
        aa[k + 1] = playerPos.y + Math.random() * 24;
      }
    }
    ambGeo.attributes.position.needsUpdate = true;

    if (holoCore) { holoCore.rotation.y += dt * 0.9; holoCore.position.y = 4.2 + Math.sin(t * 1.8) * 0.45; }
    world.citadelDoorAmt = lerp(world.citadelDoorAmt, world.citadelDoorsOpen ? 1 : 0, Math.min(1, dt * 4.0));
    if (doorL && doorR) { doorL.position.x = -3.4 - world.citadelDoorAmt * 5.2; doorR.position.x = 3.4 + world.citadelDoorAmt * 5.2; }

    for (const b of birds) {
      b.ang += b.spd * dt; b.flap += dt * (4.8 + b.spd * 6);
      const bx = b.cx + Math.cos(b.ang) * b.rad, bz = b.cz + Math.sin(b.ang) * b.rad;
      const by = Math.max(b.cy + Math.sin(b.ang * 2) * 3.5, naturalTerrainHeight(bx, bz) + 22);
      b.mesh.position.set(bx, by, bz);
      b.mesh.rotation.y = -b.ang; b.mesh.scale.y = 0.35 + Math.sin(b.flap) * 0.85;
    }
    for (const s of shards) {
      if (!s.taken) { s.mesh.rotation.y += dt * 1.8; s.mesh.position.y = s.y + Math.sin(t * 2.2 + s.x) * 0.35; }
    }
    for (const ds of dropships) {
      ds.ang += ds.spd * dt;
      const dx = Math.cos(ds.ang) * ds.rad, dz = Math.sin(ds.ang) * ds.rad - 120;
      const dy = Math.max(ds.alt + Math.sin(t * 0.5 + ds.ang) * 5, naturalTerrainHeight(dx, dz) + 60);
      ds.grp.position.set(dx, dy, dz);
      ds.grp.rotation.y = -ds.ang;
    }
    for (const cr of creatures) {
      cr.phase += dt * 4.5;
      cr.turnT = (cr.turnT || 0) - dt;
      if (cr.turnT <= 0) { cr.turnT = 3 + Math.random() * 4; cr.ang += (Math.random() - 0.5) * 1.2; }
      const spd = cr.fly ? 4.8 : 1.7;
      const nx = cr.x + Math.sin(cr.ang) * spd * dt;
      const nz = cr.z + Math.cos(cr.ang) * spd * dt;
      const gy = naturalTerrainHeight(nx, nz);
      const curY = cr.group.position.y;
      if (!cr.fly) {
        const homeDist = Math.hypot(nx - cr.cx, nz - cr.cz);
        const badSlope = Math.abs(gy - curY) > 1.0 || gy < WATER_Y + 0.55;
        const badPlace = homeDist > 42 || isNearBuilding(nx, nz, 8) || isRoadSurface(nx, nz, 6);
        if (badSlope || badPlace) {
          cr.ang += Math.PI * (0.55 + Math.random() * 0.5);
          if (cr.legs) cr.legs.forEach((lg) => { lg.rotation.x *= 0.85; });
          continue;
        }
        cr.x = nx; cr.z = nz;
        cr.group.position.set(nx, gy + 0.04, nz);
      } else {
        cr.x = nx; cr.z = nz;
        cr.group.position.set(nx, Math.max(WATER_Y + 12, gy + 14 + Math.sin(cr.phase * 0.4) * 2), nz);
      }
      cr.group.rotation.y = cr.ang;
      if (cr.legs) cr.legs.forEach((lg, li) => { lg.rotation.x = Math.sin(cr.phase + (li % 2 ? Math.PI : 0)) * 0.42; });
    }

    world.signalPhase = (world.signalPhase + dt) % 24;
    const ph = world.signalPhase;
    world.signalGreenNS = ph < 9.5; world.signalGreenEW = ph >= 12 && ph < 21.5;
    const nsCol = ph < 9.5 ? 'g' : ph < 12 ? 'y' : 'r';
    const ewCol = ph >= 12 && ph < 21.5 ? 'g' : ph >= 21.5 ? 'y' : 'r';
    for (const id of Object.keys(trafficLights)) {
      const e = trafficLights[id];
      for (const m of e.nsMats) { m.r.color.setHex(nsCol === 'r' ? 0xff3044 : 0x360c10); m.y.color.setHex(nsCol === 'y' ? 0xffcf40 : 0x362b0c); m.g.color.setHex(nsCol === 'g' ? 0x28ff7c : 0x0c341a); }
      for (const m of e.ewMats) { m.r.color.setHex(ewCol === 'r' ? 0xff3044 : 0x360c10); m.y.color.setHex(ewCol === 'y' ? 0xffcf40 : 0x362b0c); m.g.color.setHex(ewCol === 'g' ? 0x28ff7c : 0x0c341a); }
    }

    rainLines.visible = world.rainIntensity > 0.04;
    if (rainLines.visible) {
      rainMat.opacity = world.rainIntensity * 0.44;
      const arr = rainGeo.attributes.position.array;
      for (let i = 0; i < RAIN_N; i++) {
        const k = i * 6;
        if (arr[k + 1] < playerPos.y - 8 || Math.abs(arr[k] - playerPos.x) > 65 || Math.abs(arr[k + 2] - playerPos.z) > 65) {
          arr[k] = playerPos.x + (Math.random() - 0.5) * 120; arr[k + 2] = playerPos.z + (Math.random() - 0.5) * 120; arr[k + 1] = playerPos.y + 12 + Math.random() * 44;
        } else { arr[k + 1] -= rainVel[i] * dt; arr[k] += 4.2 * dt; }
        arr[k + 3] = arr[k] + 0.18; arr[k + 4] = arr[k + 1] - 1.55; arr[k + 5] = arr[k + 2] + 0.08;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    if (weatherMode === 'storm') {
      lightningTimer -= dt;
      if (lightningTimer <= 0) { lightningTimer = 4.5 + Math.random() * 9.0; flashAmt = 1.0; if (onThunder) onThunder(); }
    }
    if (flashAmt > 0) flashAmt = Math.max(0, flashAmt - dt * 4.5);
    return flashAmt;
  };

  /* ---------------- 13. Full World Theme Switcher (REBUILDS EVERYTHING!) ---------------- */
  world.applyWorldTheme = (wCfg) => {
    if (!wCfg) return;
    world.activeTheme = wCfg;
    setActiveWorldBiome(wCfg);
    if (world.terrainMat) {
      const grassBiome = wCfg.id === 'vanguard' || wCfg.id === 'verdant' || wCfg.id === 'monsoon';
      const set = grassBiome ? terrainGrassMaps : terrainNeutralMaps;
      if (world.terrainMat.map !== set.map) {
        world.terrainMat.map = set.map; world.terrainMat.normalMap = set.nrm; world.terrainMat.roughnessMap = set.rgh;
        world.terrainMat.needsUpdate = true;
      }
    }
    if (wCfg.terrain?.rock) {
      rockMat.color.setHex(wCfg.terrain.rock).lerp(new THREE.Color(0xffffff), 0.35);
    }
    rebuildTerrainGeometry(wCfg.terrain);
    rebuildStructures(wCfg);
    rebuildWaterfalls(wCfg);
    rebuildFoliageAndBoulders(wCfg);
    rebuildBiomeLandmarks(wCfg);
    rebuildShards();
    rebuildCreatures(wCfg.creature || 'stag');
    world.updateBaseMeshes(lastBaseLevels);
    syncColliders();

    waterMat.uniforms.uDeepCol.value.setRGB(...wCfg.water.deep);
    waterMat.uniforms.uShalCol.value.setRGB(...wCfg.water.shallow);
    waterMat.uniforms.uEmissive.value = wCfg.water.emissive || 0;
    waterMesh.visible = wCfg.id !== 'astraia'; // Dry lunar world!
    moonMat.emissive.setHex(wCfg.moonColor || 0x9fb8d8);
    moonGroup.scale.setScalar(wCfg.moonScale || 1.0);
  };

  world.applyQuality = (tier) => {
    const mapSz = (tier === 'extreme' || tier === 'ultra') ? 4096 : tier === 'high' ? 2048 : tier === 'medium' ? 1024 : 512;
    if (tier === 'low') {
      sun.castShadow = false;
      reflectRT.setSize(128, 128);
      if (trunkInst && canopyInst) trunkInst.count = canopyInst.count = Math.min(curFoliageMaxTrees, 220);
      if (fernInst) fernInst.visible = false;
    } else {
      sun.castShadow = true;
      const rs = tier === 'extreme' ? 1024 : tier === 'ultra' ? 768 : tier === 'high' ? 512 : 256;
      if (reflectRT.width !== rs) reflectRT.setSize(rs, rs);
      if (sun.shadow.mapSize.x !== mapSz) { sun.shadow.mapSize.set(mapSz, mapSz); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      if (trunkInst && canopyInst) trunkInst.count = canopyInst.count = tier === 'medium' ? Math.min(curFoliageMaxTrees, 520) : curFoliageMaxTrees;
      if (fernInst) fernInst.visible = true;
    }
  };

  // Initial synchronous build of Vanguard Valley!
  world.applyWorldTheme({
    id: 'vanguard', biomeType: 'valley', seed: 11, creature: 'stag', landmark: 'citadel',
    terrain: { low: 0xc2d09e, mid: 0x7b9868, rock: 0x787470, sand: 0xba9c7a, snow: 0xf4f8fc },
    water: { deep: [0.03, 0.22, 0.28], shallow: [0.12, 0.46, 0.44], emissive: 0 },
    moonColor: 0x9fb8d8, moonScale: 1.0, treesVisible: true, lava: false,
  });

  return world;
}
