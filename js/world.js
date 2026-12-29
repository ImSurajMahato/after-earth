/* AFTER EARTH — Next-Gen Valley, Cliff Overlook, Turquoise River, Waterfalls, Research Citadel,
   Modern City District, Arch Bridges, Realistic Alpha-Card Trees, Sky/Moon/Clouds & Dynamic Weather */
import * as THREE from '../lib/three.module.js';
import { mulberry32, clamp, lerp, smoothstep, distToSegmentSq } from './util.js';
import {
  WATER_Y, CITY_Y, CITADEL_Y, CITADEL_CENTER, BASE_ORIGIN,
  ROAD_NODES, ROAD_EDGES, INTERSECTIONS, WATERFALLS, CITY_BUILDINGS,
  naturalTerrainHeight, isRoadSurface, riverDist, getRoadY, setActiveWorldBiome,
} from './worldData.js';
import { makeCreature } from './characters.js';
import { WORLD_HIFI } from './worldhifi.js';

export const WEATHER_MODES = ['sunny', 'cloudy', 'fog', 'rain', 'heavyrain', 'storm'];

export function buildWorld(scene, texBank, renderer) {
  const rng = mulberry32(20261227);
  const colliders = [];
  const buildingsInfo = [];
  const lamps = [];
  const emissiveWindows = [];
  const neonStrips = [];
  const wettableMats = [];
  const birds = [];
  const mistSprites = [];
  const trafficLights = {};
  const shards = [];

  const world = {
    colliders,
    buildingsInfo,
    shards,
    trafficLights,
    nightFactor: 0.35,
    rainIntensity: 0,
    weather: 'sunny',
    signalPhase: 0,
    signalGreenNS: true,
    citadelDoorsOpen: false,
    citadelDoorAmt: 0,
    wetAsphaltMat: null,
  };

  /* ---------------- 1. Physical Atmospheric Sky Dome + Volumetric Clouds ---------------- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop:       { value: new THREE.Color(0x28477a) },
      uMid:       { value: new THREE.Color(0x7c7a98) },
      uHor:       { value: new THREE.Color(0xf0a668) },
      uSunDir:    { value: new THREE.Vector3(-0.62, 0.16, -0.77).normalize() },
      uSunColor:  { value: new THREE.Color(0xffdba0) },
      uTime:      { value: 0 },
      uCloudAmt:  { value: 0.52 },
      uCloudDark: { value: 0.0 },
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
      uniform float uTime, uCloudAmt, uCloudDark;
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
        for(int i=0;i<3;i++){ s += a * noise(p); p = m*p; a *= 0.5; }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.1, 1.0);
        vec3 sky = mix(uHor, uMid, smoothstep(-0.02, 0.24, h));
        sky = mix(sky, uTop, smoothstep(0.22, 0.78, h));

        // Mie solar glow + crisp sun disk
        float mu = max(0.0, dot(d, normalize(uSunDir)));
        sky += uSunColor * pow(mu, 10.0) * 0.34 * (1.0 - uCloudDark * 0.75);
        sky += uSunColor * pow(mu, 240.0) * 2.2 * (1.0 - uCloudDark * 0.9);
        sky += uSunColor * smoothstep(0.9991, 0.9997, mu) * 5.0 * (1.0 - uCloudDark);

        // Layered procedural FBM volumetric clouds above horizon
        if (d.y > 0.015) {
          vec2 uv = d.xz / (d.y + 0.22) * 1.45;
          float n1 = fbm(uv + vec2(uTime * 0.012, uTime * 0.004));
          float n2 = fbm(uv * 2.1 - vec2(uTime * 0.018, 0.0));
          float dens = smoothstep(0.76 - uCloudAmt * 0.45, 0.98 - uCloudAmt * 0.25, n1 * 0.72 + n2 * 0.34);
          dens *= smoothstep(0.015, 0.16, d.y) * (1.0 - smoothstep(0.85, 1.0, d.y) * 0.25);
          vec3 cLit = mix(mix(uMid * 1.12, uSunColor * 1.18, pow(mu, 3.0) * 0.75 + 0.15), vec3(0.26, 0.30, 0.36), uCloudDark * 0.78);
          vec3 cShd = mix(mix(uTop * 0.72, uHor * 0.52, 0.35), vec3(0.14, 0.17, 0.22), uCloudDark * 0.85);
          vec3 cCol = mix(cShd, cLit, smoothstep(0.2, 0.78, n2 + mu * 0.3));
          sky = mix(sky, cCol, dens * (0.68 + uCloudDark * 0.28));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1980, 24, 16), skyMat));

  /* Twinkling night stars */
  const starGeo = new THREE.BufferGeometry();
  const starN = 1400, starPos = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) {
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(rng() * 0.88 + 0.08);
    const r = 1760;
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.cos(ph);
    starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starsMat = new THREE.PointsMaterial({ color: 0xe6f0ff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.2, fog: false });
  scene.add(new THREE.Points(starGeo, starsMat));

  /* Massive realistic cratered 3D Moon sphere (Screenshot 1 iconic landmark!) */
  const moonGroup = new THREE.Group();
  const moonMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    map: texBank.moon.map,
    normalMap: texBank.moon.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.96,
    metalness: 0.0,
    emissive: new THREE.Color(0x9fb8d8),
    emissiveMap: texBank.moon.map,
    emissiveIntensity: 0.38,
    fog: false,
  });
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(112, 32, 24), moonMat);
  moonMesh.rotation.y = 1.9;
  moonGroup.add(moonMesh);
  // Subtle lunar atmospheric halo
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texBank.glowTex('rgba(195,220,255,1)', 128),
    transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  moonHalo.scale.set(340, 340, 1);
  moonGroup.add(moonHalo);
  moonGroup.position.set(245, 360, -680);
  scene.add(moonGroup);

  /* ---------------- 2. Lighting + Atmospheric Fog ---------------- */
  const hemi = new THREE.HemisphereLight(0xb2c9ea, 0x5c5340, 0.78);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffcf94, 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  {
    const sc = sun.shadow.camera;
    sc.left = -165; sc.right = 165; sc.top = 165; sc.bottom = -165;
    sc.near = 20; sc.far = 580;
  }
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  const moonFill = new THREE.DirectionalLight(0x7ca7e6, 0.55);
  moonFill.position.set(220, 160, -240);
  scene.add(moonFill);

  const fog = new THREE.FogExp2(0xd8a88a, 0.00145);
  scene.fog = fog;
  world.sun = sun;
  world.hemi = hemi;
  world.fog = fog;

  /* ---------------- 3. Continuous High-Res Valley & Alpine Mountain Terrain (Expanded 2000x2000m!) ---------------- */
  let terrainGeoRef = null;
  function paintTerrainColors(pal) {
    if (!terrainGeoRef) return;
    const pos = terrainGeoRef.attributes.position;
    const nrm = terrainGeoRef.attributes.normal;
    const cols = terrainGeoRef.attributes.color.array;
    const cGrass = new THREE.Color(pal.low);
    const cForest = new THREE.Color(pal.mid);
    const cRock = new THREE.Color(pal.rock);
    const cSand = new THREE.Color(pal.sand);
    const cSnow = new THREE.Color(pal.snow);
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const slope = 1.0 - clamp(nrm.getY(i), 0, 1);
      cTmp.copy(cGrass).lerp(cForest, smoothstep(10, 34, y) * 0.72);
      if (y < WATER_Y + 3.8) cTmp.lerp(cSand, 1.0 - smoothstep(WATER_Y - 0.5, WATER_Y + 3.8, y));
      cTmp.lerp(cRock, smoothstep(0.14, 0.34, slope));
      const snowAlt = smoothstep(42, 66, y) * (1.0 - smoothstep(0.50, 0.82, slope));
      cTmp.lerp(cSnow, world.activeTheme?.id === 'frostpeak' ? Math.max(0.55, snowAlt * 0.98) : snowAlt * 0.98);
      if (y < WATER_Y) cTmp.multiplyScalar(0.55);
      if (Math.abs(x) < 92 && z > -100 && z < 44) cTmp.lerp(cRock, 0.35);
      cols[i * 3] = cTmp.r; cols[i * 3 + 1] = cTmp.g; cols[i * 3 + 2] = cTmp.b;
    }
    terrainGeoRef.attributes.color.needsUpdate = true;
  }
  const TERRAIN_SIZE = 3200, TERRAIN_SEG = 160;
  const terrainGridY = new Float32Array((TERRAIN_SEG + 1) * (TERRAIN_SEG + 1));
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
    // PlaneGeometry rotated -PI/2 splits each quad along the (h10, h01) diagonal
    if (u + v <= 1) return h00 + u * (h10 - h00) + v * (h01 - h00);
    return h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  };
  function rebuildTerrainGeometry(pal) {
    if (!terrainGeoRef) return;
    const pos = terrainGeoRef.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, naturalTerrainHeight(pos.getX(i), pos.getZ(i)));
    }
    syncTerrainGrid(pos);
    pos.needsUpdate = true;
    terrainGeoRef.computeVertexNormals();
    terrainGeoRef.computeBoundingSphere();
    paintTerrainColors(pal);
  }
  const terrainGrassMaps = {
    map: texBank.cloneTiled(texBank.grass.map, 96, 96),
    nrm: texBank.cloneTiled(texBank.grass.normalMap, 96, 96),
    rgh: texBank.cloneTiled(texBank.grass.roughnessMap, 96, 96),
  };
  const terrainNeutralMaps = {
    map: texBank.cloneTiled(texBank.concrete.map, 96, 96),
    nrm: texBank.cloneTiled(texBank.rock.normalMap, 96, 96),
    rgh: texBank.cloneTiled(texBank.rock.roughnessMap, 96, 96),
  };
  {
    const g = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_SEG);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, naturalTerrainHeight(x, z));
    }
    syncTerrainGrid(pos);
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
    terrainGeoRef = g;
    paintTerrainColors({ low: 0xc5d2a8, mid: 0x8fa87e, rock: 0x8f8c88, sand: 0xbdb199, snow: 0xf6f9fc });

    const terrainMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
      vertexColors: true,
      map: terrainGrassMaps.map,
      normalMap: terrainGrassMaps.nrm,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: terrainGrassMaps.rgh,
      roughness: 0.98,
      metalness: 0.0,
    });
    const terrain = new THREE.Mesh(g, terrainMat);
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    scene.add(terrain);
    world.terrain = terrain;
    world.terrainMat = terrainMat;
  }

  /* ---------------- 4. Turquoise Animated River Water Shader ---------------- */
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime:      { value: 0 },
      uSunDir:    { value: new THREE.Vector3(-0.62, 0.16, -0.77).normalize() },
      uSunColor:  { value: new THREE.Color(0xffdba0) },
      uSkyColor:  { value: new THREE.Color(0x9fb8cf) },
      uDeepCol:   { value: new THREE.Color(0.03, 0.24, 0.30) },
      uShalCol:   { value: new THREE.Color(0.11, 0.48, 0.49) },
      uEmissive:  { value: 0.0 },
      uFogColor:  { value: fog.color },
      uFogDensity:{ value: fog.density },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += sin(wp.x * 0.11 + uTime * 1.4) * 0.07 + cos(wp.z * 0.09 - uTime * 1.1) * 0.06;
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime, uFogDensity, uEmissive;
      uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor, uDeepCol, uShalCol;
      varying vec3 vWPos;

      float wave(vec2 p, float t){
        return sin(p.x*0.35 + t*1.7)*0.3 + sin(p.y*0.42 - t*1.3)*0.25 + sin((p.x+p.y)*0.28 + t*2.1)*0.2 + cos((p.x-p.y*1.4)*0.65 - t*1.5)*0.15;
      }
      float wave2(vec2 p, float t){
        return sin(p.x*1.7 + t*2.6)*0.10 + cos(p.y*1.9 - t*2.2)*0.09 + sin((p.x*0.8 + p.y*1.3)*1.4 + t*3.1)*0.07 + cos((p.x*1.2 - p.y*0.9)*2.1 - t*2.8)*0.06;
      }
      void main() {
        vec2 uv = vWPos.xz;
        float e = 0.35;
        float h0 = wave(uv, uTime) + wave2(uv, uTime);
        float hx = wave(uv + vec2(e, 0.0), uTime) + wave2(uv + vec2(e, 0.0), uTime);
        float hz = wave(uv + vec2(0.0, e), uTime) + wave2(uv + vec2(0.0, e), uTime);
        vec3 N = normalize(vec3((h0 - hx)*0.65, 1.0, (h0 - hz)*0.65));
        vec3 V = normalize(cameraPosition - vWPos + vec3(0.0, 0.0001, 0.0));
        float NdV = clamp(dot(N, V), 0.0, 1.0);
        float fres = 0.03 + 0.97 * pow(max(1.0 - NdV, 0.0001), 4.0);

        vec3 col = mix(uDeepCol, uShalCol, clamp(0.45 + h0 * 0.38, 0.0, 1.0));
        col = mix(col, uSkyColor * 0.9, fres * (0.78 - uEmissive * 0.55));
        col += uShalCol * uEmissive * (0.55 + h0 * 0.35);

        vec3 H = normalize(normalize(uSunDir) + V);
        float NdH = max(dot(N, H), 0.0001);
        float spec = pow(NdH, 160.0);
        float spec2 = pow(NdH, 48.0) * 0.28;
        col += uSunColor * (spec * 1.9 + spec2) * (1.4 - uEmissive);

        float foam = smoothstep(0.62, 0.88, h0 + sin(uv.x*0.18 + uv.y*0.12 - uTime*0.8)*0.22);
        col = mix(col, mix(vec3(0.84, 0.94, 0.96), vec3(1.0, 0.85, 0.35), uEmissive), foam * 0.38);

        float dist = length(cameraPosition - vWPos);
        float fAmt = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = clamp(mix(col, uFogColor, clamp(fAmt, 0.0, 1.0)), vec3(0.0), vec3(8.0));

        gl_FragColor = vec4(col, uEmissive > 0.3 ? 0.98 : 0.91);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(3160, 3160, 1, 1), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = WATER_Y;
  scene.add(waterMesh);

  /* ---------------- 5. Cascading Animated Waterfalls + Splash Mist ---------------- */
  const wfTexBase = texBank.waterfallTex;
  const wfMats = [];
  const wfMeshes = [];
  const wfMistObjs = [];
  for (const wf of WATERFALLS) {
    const h = wf.topY - wf.botY;
    const t = wfTexBase.clone(); t.needsUpdate = true;
    t.repeat.set(Math.max(1, wf.width / 16), 2);
    const mat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
      map: t,
      transparent: true,
      opacity: 0.82,
      roughness: 0.25,
      emissive: new THREE.Color(0x5ea8bd),
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    wfMats.push(t);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wf.width, h, 4, 12), mat);
    // Curve slightly forward at top for natural lip fall
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const py = p.getY(i) / h; // -0.5..0.5
      p.setZ(i, (0.5 - py) * 3.8 + Math.sin(py * Math.PI) * 1.4);
    }
    mesh.geometry.computeVertexNormals();
    mesh.position.set(wf.x, wf.botY + h * 0.5, wf.z);
    mesh.rotation.y = wf.rotY;
    scene.add(mesh);
    wfMeshes.push({ mesh, mat });

    // Rising splash mist clouds at waterfall basin
    for (let m = 0; m < 4; m++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texBank.mistTex, color: 0xe6f2fa, transparent: true, opacity: 0.42, depthWrite: false,
      }));
      const sc = wf.width * (1.2 + m * 0.35);
      sp.scale.set(sc, sc * 0.58, 1);
      sp.position.set(wf.x + (rng() - 0.5) * wf.width * 0.8, wf.botY + 3 + m * 3.2, wf.z + (rng() - 0.5) * 12);
      scene.add(sp);
      mistSprites.push({ sp, baseY: sp.position.y, phase: rng() * 6.28, amp: 2.2, baseOp: 0.42 });
      wfMistObjs.push(sp);
    }
  }

  /* Drifting volumetric canyon mist ribbons (Screenshot 1 valley atmosphere!) */
  {
    const mistZones = [
      [-90, 14, 96, 130], [72, 13, 88, 115], [-152, 16, -24, 145],
      [148, 15, -40, 135], [-125, 18, -165, 140], [110, 17, -165, 130],
      [-210, 26, -110, 165], [220, 24, 50, 150], [0, 15, -230, 180],
    ];
    for (const [mx, my, mz, sz] of mistZones) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texBank.mistTex, color: 0xeef3f8, transparent: true, opacity: 0.28, depthWrite: false,
      }));
      sp.scale.set(sz, sz * 0.28, 1);
      sp.position.set(mx, my, mz);
      scene.add(sp);
      mistSprites.push({ sp, baseY: my, baseX: mx, phase: rng() * 6.28, amp: 1.5, drift: 9 + rng() * 8, baseOp: 0.28 });
    }
  }

  /* ---------------- 6. City District Deck & Cliff Overlook Rock Ledges ---------------- */
  const asphaltMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    map: texBank.cloneTiled(texBank.asphalt.map, 4, 24),
    normalMap: texBank.cloneTiled(texBank.asphalt.normalMap, 4, 24),
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: texBank.cloneTiled(texBank.asphalt.roughnessMap, 4, 24),
    roughness: 0.88,
    metalness: 0.08,
  });
  world.wetAsphaltMat = asphaltMat;
  wettableMats.push({ mat: asphaltMat, dryR: 0.88, wetR: 0.14, dryM: 0.08, wetM: 0.38 });

  const concreteMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    map: texBank.cloneTiled(texBank.concrete.map, 6, 6),
    normalMap: texBank.cloneTiled(texBank.concrete.normalMap, 6, 6),
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: texBank.cloneTiled(texBank.concrete.roughnessMap, 6, 6),
    roughness: 0.78,
    metalness: 0.06,
  });
  wettableMats.push({ mat: concreteMat, dryR: 0.78, wetR: 0.32, dryM: 0.06, wetM: 0.18 });

  const rockMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    map: texBank.cloneTiled(texBank.rock.map, 2, 2),
    normalMap: texBank.cloneTiled(texBank.rock.normalMap, 2, 2),
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: texBank.cloneTiled(texBank.rock.roughnessMap, 2, 2),
    roughness: 0.95,
    metalness: 0.02,
  });

  // Flat engineered city district retaining deck & apron
  {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(196, 8.2, 148), concreteMat);
    deck.position.set(0, CITY_Y - 4.12, -32);
    deck.receiveShadow = true;
    scene.add(deck);
  }

  // Detailed cliffside stratified rock overhang & boulders around Overlook (-10, 204) matching Screenshot 1!
  {
    const __rockData = WORLD_HIFI || {};
    const loadRockGeo = (d) => {
      if (!d) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
      if (d.n && d.n.length === d.p.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
  else g.computeVertexNormals();
      if (d.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
      g.setIndex(d.i);
      g.computeBoundingSphere();
      return g;
    };
    const rockGeo = loadRockGeo(__rockData.rock1) || new THREE.DodecahedronGeometry(1, 2);
    // Perturb vertices organically for sharp realistic stratified boulders (no smooth spheres)
    const p = rockGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 0.82 + 0.32 * Math.sin(x * 3.7 + y * 5.2) * Math.cos(z * 4.1);
      p.setXYZ(i, x * n, y * n * 0.65, z * n);
    }
    rockGeo.computeVertexNormals();

    // Foreground cliff framing rocks & overhanging left outcrop perched cleanly clear of player spawn (-10, 204)
    const cliffSpecs = [
      { x: -24, y: 33.4, z: 199, sx: 5.5, sy: 2.8, sz: 4.4, collide: true },
      { x: -28, y: 39.2, z: 206, sx: 6.4, sy: 7.5, sz: 6.0, collide: true },
      { x: -25, y: 45.2, z: 199, sx: 8.0, sy: 2.4, sz: 5.4, collide: false }, // high overhang above head
      { x: 1.5, y: 30.8, z: 192, sx: 4.2, sy: 2.0, sz: 3.2, collide: true },
      { x: -16, y: 30.2, z: 189, sx: 4.8, sy: 2.0, sz: 3.6, collide: true },
      { x: 13,  y: 32.0, z: 198, sx: 4.2, sy: 2.0, sz: 3.4, collide: true },
    ];
    for (const r of cliffSpecs) {
      const m = new THREE.Mesh(rockGeo, rockMat);
      m.position.set(r.x, r.y, r.z);
      m.scale.set(r.sx, r.sy, r.sz);
      m.rotation.set(rng() * 0.35, rng() * 6.28, rng() * 0.2);
      m.castShadow = true; m.receiveShadow = true;
      scene.add(m);
      if (r.collide) {
        // Exact elliptical rock collider so player NEVER clips inside stone!
        colliders.push({ x: r.x, z: r.z, hw: r.sx * 0.78, hd: r.sz * 0.78 });
      }
    }

    // Scattered cliff & canyon boulders via InstancedMesh — ALL WITH SOLID COLLIDERS!
    const bCount = 260;
    const bInst = new THREE.InstancedMesh(rockGeo, rockMat, bCount);
    const boulderRecords = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    let bi = 0;
    for (let i = 0; i < bCount * 4 && bi < bCount; i++) {
      const x = (rng() - 0.5) * 900, z = (rng() - 0.5) * 900;
      if (Math.abs(x) < 108 && z > -114 && z < 48) continue;
      if (Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z) < 62) continue;
      if (Math.hypot(x + 10, z - 204) < 22) continue; // keep spawn cliff edge totally clear!
      if (isRoadSurface(x, z, 11)) continue;
      const y = naturalTerrainHeight(x, z);
      if (y < WATER_Y - 0.6 || y > 95) continue;
      const s = 1.6 + rng() * 4.8;
      const sx = s * (0.85 + rng() * 0.45);
      const sy = s * (0.55 + rng() * 0.45);
      const sz = s * (0.85 + rng() * 0.45);
      const rx = rng() * 0.5, ry = rng() * 6.28, rz = rng() * 0.5;
      v.set(x, y + sy * 0.22, z);
      q.setFromEuler(new THREE.Euler(rx, ry, rz));
      sc.set(sx, sy, sz);
      m4.compose(v, q, sc);
      bInst.setMatrixAt(bi++, m4);
      const col = { x, z, r: Math.max(sx, sz) * 0.72, baseR: Math.max(sx, sz) * 0.72 };
      colliders.push(col);
      boulderRecords.push({ x, z, sx, sy, sz, rx, ry, rz, col });
    }
    bInst.count = bi;
    bInst.instanceMatrix.needsUpdate = true;
    bInst.castShadow = false; bInst.receiveShadow = true;
    scene.add(bInst);
    world.boulderData = { inst: bInst, records: boulderRecords };
  }

  /* ---------------- 7. Roads, Sidewalks, Arch Bridges & Traffic Signals ---------------- */
  const laneMarkMat = new THREE.MeshBasicMaterial({ color: 0xe6e8e0, transparent: true, opacity: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    color: 0x3f4854, roughness: 0.36, metalness: 0.78, normalMap: texBank.brushedMetalNrm,
  });
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xe6b84c, transparent: true, opacity: 0.76 });

  function buildRoadSegment(edge) {
    const na = ROAD_NODES[edge.a], nb = ROAD_NODES[edge.b];
    const dx = nb.x - na.x, dz = nb.z - na.z;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const segs = edge.bridge ? 16 : 6;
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

      const rd = new THREE.Mesh(new THREE.BoxGeometry(edge.w, 0.28, step + 0.35), asphaltMat);
      rd.receiveShadow = true;
      segG.add(rd);

      // Center double-yellow or dashed white stripes
      if (i % 2 === 0 || edge.bridge) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, edge.bridge ? step * 0.9 : step * 0.52), yellowLineMat);
        segG.add(dash);
      }
      // Edge white shoulder lines
      for (const sx of [-1, 1]) {
        const ln = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.30, step + 0.2), laneMarkMat);
        ln.position.x = sx * (edge.w * 0.5 - 0.55);
        segG.add(ln);
      }

      // Curbs + Raised Concrete Sidewalks
      if (edge.curb) {
        for (const sx of [-1, 1]) {
          const sw = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.52, step + 0.35), concreteMat);
          sw.position.set(sx * (edge.w * 0.5 + 1.3), 0.14, 0);
          sw.receiveShadow = true;
          segG.add(sw);
        }
      }
      // Steel bridge guardrails
      if (edge.bridge) {
        for (const sx of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, step + 0.3), steelMat);
          rail.position.set(sx * (edge.w * 0.5 + 2.45), 0.85, 0);
          rail.castShadow = true;
          segG.add(rail);
          // Arch underside girder + suspender posts every 2 segs
          if (i % 2 === 0) {
            const pX = sx * (edge.w * 0.5 + 2.4);
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 8), steelMat);
            post.position.set(pX, 1.4, 0);
            segG.add(post);
          }
        }
        // Subtle glowing deck rail light every 3 segments
        if (i % 3 === 1) {
          const lm = new THREE.MeshBasicMaterial({ color: 0xffd288 });
          for (const sx of [-1, 1]) {
            const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.5), lm);
            bulb.position.set(sx * (edge.w * 0.5 + 2.25), 1.45, 0);
            segG.add(bulb);
          }
        }
      }
      scene.add(segG);
    }

    // Grand sweeping steel arch ribs & concrete piers under bridges!
    if (edge.bridge) {
      const mx = (na.x + nb.x) * 0.5, mz = (na.z + nb.z) * 0.5;
      const bg = new THREE.Group();
      bg.position.set(mx, (na.y + nb.y) * 0.5, mz);
      bg.rotation.y = yaw;
      for (const sx of [-1, 1]) {
        const curvePts = [];
        for (let k = 0; k <= 16; k++) {
          const u = k / 16 - 0.5;
          const pz = u * len * 0.94;
          const py = Math.cos(u * Math.PI) * 14.5 - 7.8;
          curvePts.push(new THREE.Vector3(sx * (edge.w * 0.5 + 1.5), py, pz));
        }
        const archGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts), 24, 0.65, 8, false);
        const arch = new THREE.Mesh(archGeo, concreteMat);
        arch.castShadow = true; arch.receiveShadow = true;
        bg.add(arch);
      }
      // Concrete bridge piers down to riverbed
      for (const f of [-0.28, 0.28]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(edge.w + 2.4, 24, 2.8), concreteMat);
        pier.position.set(0, -12, f * len);
        pier.castShadow = true; pier.receiveShadow = true;
        bg.add(pier);
      }
      scene.add(bg);
    }
  }
  ROAD_EDGES.forEach(buildRoadSegment);

  // Intersection paving squares + 3D Animated Traffic Light Gantries!
  for (const id of INTERSECTIONS) {
    const n = ROAD_NODES[id];
    const sq = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.30, 15.2), asphaltMat);
    sq.position.set(n.x, n.y + 0.06, n.z);
    sq.receiveShadow = true;
    scene.add(sq);

    // Crosswalk stripes
    for (const dir of [[0, -8.2, 0], [0, 8.2, 0], [-8.2, 0, Math.PI / 2], [8.2, 0, Math.PI / 2]]) {
      const cw = new THREE.Group();
      cw.position.set(n.x + dir[0], n.y + 0.22, n.z + dir[1]);
      cw.rotation.y = dir[2];
      for (let s = -4.2; s <= 4.2; s += 1.4) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 2.4), laneMarkMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.x = s;
        cw.add(bar);
      }
      scene.add(cw);
    }

    // Traffic light poles (NS pair vs EW pair)
    const entry = { nsMats: [], ewMats: [] };
    for (const [ox, oz, ry, isNS] of [[-8.6, 8.6, 0, true], [8.6, -8.6, Math.PI, true], [8.6, 8.6, -Math.PI / 2, false]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 6.2, 8), steelMat);
      pole.position.set(n.x + ox, n.y + 3.1, n.z + oz);
      pole.rotation.y = ry;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.18), steelMat);
      arm.position.set(1.5, 2.8, 0);
      pole.add(arm);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.12, 0.36), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x161b22, roughness: 0.45 }));
      box.position.set(2.4, 2.45, 0);
      pole.add(box);
      const matR = new THREE.MeshBasicMaterial({ color: 0xff2f45 });
      const matY = new THREE.MeshBasicMaterial({ color: 0x3a3210 });
      const matG = new THREE.MeshBasicMaterial({ color: 0x104422 });
      const lR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matR); lR.position.set(2.4, 2.75, 0.18); pole.add(lR);
      const lY = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matY); lY.position.set(2.4, 2.45, 0.18); pole.add(lY);
      const lG = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matG); lG.position.set(2.4, 2.15, 0.18); pole.add(lG);
      const arr = isNS ? entry.nsMats : entry.ewMats;
      arr.push({ r: matR, y: matY, g: matG });
      scene.add(pole);
    }
    trafficLights[id] = entry;
  }

  // City Streetlamps (auto brighten at dusk/night)
  {
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4b0 });
    const glowSpTex = texBank.glowTex('rgba(255,215,150,1)', 64);
    for (const sx of [-72, -8, 8, 72]) {
      for (const sz of [24, -14, -40, -72]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, 6.8, 7), steelMat);
        pole.position.set(sx, CITY_Y + 3.4, sz);
        pole.castShadow = true;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.14), steelMat);
        arm.position.set(sx > 0 ? -0.75 : 0.75, 3.3, 0);
        pole.add(arm);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.25), lampBulbMat);
        bulb.position.set(sx > 0 ? -1.45 : 1.45, 3.22, 0);
        pole.add(bulb);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowSpTex, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        halo.scale.set(7.5, 7.5, 1);
        halo.position.set(sx > 0 ? -1.45 : 1.45, 3.0, 0);
        pole.add(halo);
        scene.add(pole);
        lamps.push({ halo, light: null });
      }
    }
  }

  /* ---------------- 8. Modern Realistic City Architecture ---------------- */
  function makeGlassMat(rx, ry, tint = 0xaec8e6) {
    const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
      color: tint,
      map: texBank.cloneTiled(texBank.glass.map, rx, ry),
      normalMap: texBank.cloneTiled(texBank.glass.normalMap, rx, ry),
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: texBank.cloneTiled(texBank.glass.roughnessMap, rx, ry),
      roughness: 0.65,
      metalness: 0.82,
      emissive: new THREE.Color(0xcbe8ff),
      emissiveMap: texBank.cloneTiled(texBank.glass.emissiveMap, rx, ry),
      emissiveIntensity: 0.10,
    });
    emissiveWindows.push(m);
    return m;
  }

  function addSignBoard(parent, text, sub, accent, w, h, x, y, z, ry = 0) {
    const t = texBank.makeSign(text, sub, accent);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.rotation.y = ry;
    parent.add(m);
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
    if (d.n && d.n.length === d.p.length) {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
    } else {
      g.computeVertexNormals();
    }
    const na = g.attributes.normal.array;
    for (let k = 0; k < na.length; k += 3) {
      const l = Math.hypot(na[k], na[k + 1], na[k + 2]);
      if (!Number.isFinite(l) || l < 1e-4) { na[k] = 0; na[k + 1] = 1; na[k + 2] = 0; }
    }
    g.computeBoundingSphere();
    __hifiWCache[name] = g;
    return g;
  }

  for (const b of CITY_BUILDINGS) {
    const g = new THREE.Group();
    g.position.set(b.x, CITY_Y, b.z);
    buildingsInfo.push(b);

    if (b.kind === 'tower' || b.kind === 'glass') {
      const gm = makeGlassMat(Math.max(1, Math.round(b.w / 8)), Math.max(2, Math.round(b.h / 10)), b.kind === 'glass' ? 0xcad8ea : 0xe4eaf2);
      const bodyH = b.kind === 'tower' ? b.h * 0.76 : b.h;
      const m1 = new THREE.Mesh(new THREE.BoxGeometry(b.w, bodyH, b.d), gm);
      m1.position.y = bodyH * 0.5; m1.castShadow = true; m1.receiveShadow = true;
      g.add(m1);

      // Architectural concrete frame bands & corner pilasters (Blender shell when available)
      const shellGeo = hifiW('bldg_' + b.id);
      if (shellGeo) {
        const shell = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.88, metalness: 0.05, envMapIntensity: 0.35, side: THREE.DoubleSide }));
        shell.castShadow = true; shell.receiveShadow = true;
        g.add(shell);
      } else {
        for (const fy of [0.28, 0.58, 0.96]) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.5, 0.75, b.d + 0.5), concreteMat);
          band.position.y = bodyH * fy;
          g.add(band);
        }
      }

      let topY = bodyH;
      if (b.kind === 'tower') {
        const h2 = b.h * 0.24;
        const gm2 = makeGlassMat(Math.max(1, Math.round(b.w / 10)), Math.max(1, Math.round(h2 / 9)), 0xd6e4f2);
        const m2 = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, h2, b.d * 0.72), gm2);
        m2.position.y = bodyH + h2 * 0.5; m2.castShadow = true;
        g.add(m2);
        topY = bodyH + h2;
        // Subtle glowing cyan crown strip
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * 0.74, 0.42, b.d * 0.74),
          new THREE.MeshBasicMaterial({ color: 0x3ec8ff })
        );
        strip.position.y = topY + 0.1;
        g.add(strip);
        neonStrips.push(strip.material);
      }
      // Rooftop mechanical unit & antenna
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.3, 2.1, b.d * 0.3), steelMat);
      hvac.position.set(b.w * 0.12, topY + 1.05, -b.d * 0.1);
      g.add(hvac);
      if (b.h > 36) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 9, 6), steelMat);
        mast.position.set(0, topY + 4.5, 0);
        g.add(mast);
        const blink = new THREE.Sprite(new THREE.SpriteMaterial({
          map: texBank.glowTex('rgba(255,48,68,1)', 32), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        blink.scale.set(2.4, 2.4, 1);
        blink.position.set(0, topY + 9.2, 0);
        g.add(blink);
      }
      // Illuminated street lobby awning
      const awn = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.65, 0.35, 3.4), steelMat);
      awn.position.set(0, 4.1, b.d * 0.5 + 1.5);
      g.add(awn);
      colliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.4, hd: b.d * 0.5 + 0.4 });
    } else if (b.kind === 'residential' || b.kind === 'mall') {
      const gm = makeGlassMat(Math.round(b.w / 6), Math.round(b.h / 7), 0xded9cf);
      const base = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), [gm, gm, concreteMat, concreteMat, gm, gm]);
      base.position.y = b.h * 0.5; base.castShadow = true; base.receiveShadow = true;
      g.add(base);
      const corn = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.8, 0.9, b.d + 0.8), concreteMat);
      corn.position.y = b.h + 0.3; g.add(corn);
      colliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.4, hd: b.d * 0.5 + 0.4 });
    } else if (b.kind === 'parking') {
      for (let lv = 0; lv < 3; lv++) {
        const fl = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.6, b.d), concreteMat);
        fl.position.y = 0.3 + lv * 3.6; fl.receiveShadow = true; g.add(fl);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(b.w, 1.0, b.d), steelMat);
        rail.position.y = 1.1 + lv * 3.6;
        // Hollow perimeter look via 4 thin walls
        g.remove(rail);
        for (const sz of [-1, 1]) {
          const w1 = new THREE.Mesh(new THREE.BoxGeometry(b.w, 1.0, 0.35), concreteMat);
          w1.position.set(0, 1.1 + lv * 3.6, sz * (b.d * 0.5 - 0.18));
          g.add(w1);
        }
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.8, b.h, 0.8), concreteMat);
        col.position.set(sx * (b.w * 0.5 - 0.6), b.h * 0.5, sz * (b.d * 0.5 - 0.6));
        col.castShadow = true; g.add(col);
      }
      addSignBoard(g, 'P  PARKING', 'LEVELS 1-3', '#49b8ff', 6.5, 1.6, 0, b.h - 1.2, b.d * 0.5 + 0.25);
      colliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.3, hd: b.d * 0.5 + 0.3 });
    } else if (b.kind === 'garage') {
      // Meridian Auto Garage: OPEN drive-in bay on the +Z side!
      const backW = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, 0.8), concreteMat);
      backW.position.set(0, b.h * 0.5, -b.d * 0.5 + 0.4); backW.castShadow = true; g.add(backW);
      for (const sx of [-1, 1]) {
        const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.8, b.h, b.d), concreteMat);
        sideW.position.set(sx * (b.w * 0.5 - 0.4), b.h * 0.5, 0); sideW.castShadow = true; g.add(sideW);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.2, 0.8, b.d + 2.2), steelMat);
      roof.position.set(0, b.h + 0.2, 0.8); roof.castShadow = true; g.add(roof);
      // Warm interior garage bay lighting
      const bayLight = new THREE.PointLight(0xffcf88, 2.2, 26);
      bayLight.position.set(0, b.h - 1.2, 1.5); g.add(bayLight);
      // Yellow safety bollards
      const bolMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0xe8b93a, roughness: 0.4, metalness: 0.3 });
      for (const bx of [-b.w * 0.5 + 1.2, b.w * 0.5 - 1.2]) {
        const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.1, 8), bolMat);
        bol.position.set(bx, 0.55, b.d * 0.5 + 0.6); g.add(bol);
      }
      addSignBoard(g, 'MERIDIAN GARAGE', 'REPAIR • CUSTOM • SWAP [E]', '#ffae3c', 12, 2.8, 0, b.h - 0.6, b.d * 0.5 + 2.0);
      // Collide only with back & side walls so player can walk/drive inside!
      colliders.push({ x: b.x, z: b.z - b.d * 0.5 + 0.4, hw: b.w * 0.5, hd: 0.8 });
      colliders.push({ x: b.x - b.w * 0.5 + 0.4, z: b.z, hw: 0.8, hd: b.d * 0.5 });
      colliders.push({ x: b.x + b.w * 0.5 - 0.4, z: b.z, hw: 0.8, hd: b.d * 0.5 });
    } else if (b.kind === 'petrol') {
      // Helios Petrol Station with cantilevered roof + 4 pumps + kiosk
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.9, b.d * 0.72), steelMat);
      canopy.position.set(0, 6.0, 2.0); canopy.castShadow = true; g.add(canopy);
      const glowBand = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.2, 0.35, b.d * 0.72 + 0.2), new THREE.MeshBasicMaterial({ color: 0x38d0ff }));
      glowBand.position.set(0, 5.55, 2.0); g.add(glowBand);
      neonStrips.push(glowBand.material);
      for (const px of [-7, 7]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 6.0, 12), concreteMat);
        col.position.set(px, 3.0, 2.0); col.castShadow = true; g.add(col);
      }
      for (const px of [-3.5, 3.5]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.75), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x262e38, roughness: 0.35, metalness: 0.55 }));
        pump.position.set(px, 1.1, 2.0); g.add(pump);
        colliders.push({ x: b.x + px, z: b.z + 2.0, hw: 0.9, hd: 0.7 });
      }
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(11, 4.0, 5.2), makeGlassMat(2, 1, 0xeef5fc));
      kiosk.position.set(0, 2.0, -5.2); kiosk.castShadow = true; g.add(kiosk);
      addSignBoard(g, 'HELIOS FUEL', 'AUTO-CHARGE & BOOST', '#38d0ff', 9.5, 2.2, 0, 6.6, b.d * 0.36 + 2.15);
      colliders.push({ x: b.x, z: b.z - 5.2, hw: 5.8, hd: 2.8 });
    } else if (b.kind === 'clinic') {
      const clinicMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
        map: texBank.cloneTiled(texBank.concrete.map, 4, 2),
        normalMap: texBank.cloneTiled(texBank.concrete.normalMap, 4, 2),
        color: 0xeef3f8, roughness: 0.52, metalness: 0.08,
      });
      const main = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), clinicMat);
      main.position.y = b.h * 0.5; main.castShadow = true; main.receiveShadow = true; g.add(main);
      const atrium = new THREE.Mesh(new THREE.BoxGeometry(9, 5.5, 1.4), makeGlassMat(2, 1, 0xa8d8ff));
      atrium.position.set(0, 2.75, b.d * 0.5 + 0.6); g.add(atrium);
      // Glowing medical cross
      const crossM = new THREE.MeshBasicMaterial({ color: 0xff3b52 });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 0.25), crossM); c1.position.set(0, b.h - 2.4, b.d * 0.5 + 0.22); g.add(c1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 0.25), crossM); c2.position.set(0, b.h - 2.4, b.d * 0.5 + 0.22); g.add(c2);
      addSignBoard(g, 'AEGIS CLINIC', 'TRAUMA & MED-STIM [E]', '#ff5468', 9.0, 2.1, 0, 6.2, b.d * 0.5 + 0.9);
      colliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.4, hd: b.d * 0.5 + 0.4 });
    } else if (b.kind === 'cafe') {
      const gm = makeGlassMat(3, 1, 0xffe4bc);
      const base = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), gm);
      base.position.y = b.h * 0.5; base.castShadow = true; g.add(base);
      const awn = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.6, 0.35, 3.6), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x3b2c24, roughness: 0.78 }));
      awn.position.set(0, 3.3, b.d * 0.5 + 1.6); awn.rotation.x = 0.14; g.add(awn);
      // Outdoor patio tables + umbrellas
      const umbMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0xc8b99e, roughness: 0.85, side: THREE.DoubleSide });
      for (const tx of [-4.5, 0, 4.5]) {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 12), concreteMat);
        tbl.position.set(tx, 0.85, b.d * 0.5 + 3.8); g.add(tbl);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6), steelMat);
        pole.position.set(tx, 1.4, b.d * 0.5 + 3.8); g.add(pole);
        const umb = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.65, 8, 1, true), umbMat);
        umb.position.set(tx, 2.8, b.d * 0.5 + 3.8); g.add(umb);
      }
      addSignBoard(g, 'SOLARIS CAFÉ', 'VANGUARD PLAZA', '#ffd27a', 7.5, 1.8, 0, b.h - 1.1, b.d * 0.5 + 0.3);
      colliders.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 0.3, hd: b.d * 0.5 + 0.3 });
    }
    scene.add(g);
  }

  /* ---------------- 9. HERO LANDMARK: Research Citadel Facility (Screenshot 1!) ---------------- */
  const citGroup = new THREE.Group();
  citGroup.position.set(CITADEL_CENTER.x, CITADEL_Y, CITADEL_CENTER.z);
  let doorL, doorR, holoCore;
  {
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x2cd8ff });
    neonStrips.push(cyanGlow);

    // Massive concrete foundation piers anchoring Citadel over waterfalls
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.2, 26, 12), concreteMat);
      pier.position.set(Math.cos(a) * 38, -13, Math.sin(a) * 38);
      pier.castShadow = true; pier.receiveShadow = true;
      citGroup.add(pier);
    }

    // Outer circular terrace deck + glowing blue architectural edge ring
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(50, 44, 4.0, 48), concreteMat);
    deck.position.y = -2.0; deck.receiveShadow = true; deck.castShadow = true;
    citGroup.add(deck);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(50.1, 0.55, 8, 64), cyanGlow);
    outerRing.rotation.x = Math.PI / 2; outerRing.position.y = -0.3;
    citGroup.add(outerRing);

    // Tiered ring superstructure with glass curtain wall (leaving South Lobby entrance open!)
    const ringWallGeo = new THREE.CylinderGeometry(28, 30, 14, 40, 1, false, 0.24, Math.PI * 2 - 0.48);
    const citGlass = makeGlassMat(12, 2, 0xc0dcfa);
    citGlass.side = THREE.DoubleSide;
    const tier1 = new THREE.Mesh(ringWallGeo, citGlass);
    tier1.position.y = 7.0; tier1.castShadow = true; tier1.receiveShadow = true;
    citGroup.add(tier1);

    // Interior lobby floor & walls so you can ACTUALLY walk inside!
    const lobbyFloor = new THREE.Mesh(new THREE.CircleGeometry(28, 36), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x1a2634, roughness: 0.2, metalness: 0.45 }));
    lobbyFloor.rotation.x = -Math.PI / 2; lobbyFloor.position.y = 0.08; lobbyFloor.receiveShadow = true;
    citGroup.add(lobbyFloor);

    // Roof cap & second glowing terrace tier
    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(33, 30, 3.0, 40), concreteMat);
    cap1.position.y = 15.2; cap1.castShadow = true; citGroup.add(cap1);
    const midRing = new THREE.Mesh(new THREE.TorusGeometry(32.5, 0.48, 8, 48), cyanGlow);
    midRing.rotation.x = Math.PI / 2; midRing.position.y = 14.5; citGroup.add(midRing);

    // Animated sliding glass lobby doors (South side facing z=+29 local)
    const doorMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x66c4ff, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.7 });
    doorL = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.2, 0.35), doorMat);
    doorL.position.set(-3.4, 3.6, 28.6);
    doorR = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.2, 0.35), doorMat);
    doorR.position.set(3.4, 3.6, 28.6);
    citGroup.add(doorL, doorR);
    addSignBoard(citGroup, 'RESEARCH CITADEL', 'SECTOR 01 — AUTHORIZED ACCESS', '#3ad8ff', 14, 3.0, 0, 10.6, 30.8);

    // Holographic rotating Signal Core inside lobby
    holoCore = new THREE.Group();
    holoCore.position.set(0, 4.2, -3);
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 1), new THREE.MeshBasicMaterial({ color: 0x52e5ff, wireframe: true, transparent: true, opacity: 0.85 }));
    const coreIn = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), cyanGlow);
    const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texBank.glowTex('rgba(60,220,255,1)', 128), transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    coreHalo.scale.set(12, 12, 1);
    const coreLight = new THREE.PointLight(0x3ad8ff, 3.5, 36);
    holoCore.add(coreGem, coreIn, coreHalo, coreLight);
    citGroup.add(holoCore);

    // Soaring Central Spire with sleek curved flying buttresses (matches Screenshot 1 skyline!)
    const spireMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x3b495c, roughness: 0.28, metalness: 0.82, normalMap: texBank.brushedMetalNrm });
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 7.6, 104, 16), spireMat);
    spire.position.y = 66; spire.castShadow = true; citGroup.add(spire);
    // Glowing horizontal orbital accent rings along spire & deck
    for (const [ry, rr] of [[24, 24], [42, 11.5], [64, 7.5], [84, 4.8]]) {
      const rMesh = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.36, 8, 40), cyanGlow);
      rMesh.rotation.x = Math.PI / 2; rMesh.position.y = ry; citGroup.add(rMesh);
    }
    // Vertical glowing cyan fins + graceful curved flying buttresses
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 82, 3.0), cyanGlow);
      fin.position.set(Math.cos(a) * 5.0, 56, Math.sin(a) * 5.0);
      fin.rotation.y = -a + Math.PI / 2;
      citGroup.add(fin);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 29, 14, Math.sin(a) * 29),
        new THREE.Vector3(Math.cos(a) * 19, 28, Math.sin(a) * 19),
        new THREE.Vector3(Math.cos(a) * 10, 44, Math.sin(a) * 10),
        new THREE.Vector3(Math.cos(a) * 5.5, 62, Math.sin(a) * 5.5),
      ]);
      const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 1.15, 8, false), steelMat);
      rib.castShadow = true;
      citGroup.add(rib);
    }
    const beaconSp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texBank.glowTex('rgba(80,225,255,1)', 128), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    beaconSp.scale.set(28, 28, 1); beaconSp.position.y = 118; citGroup.add(beaconSp);

    // Circular collar colliders leaving a wide south doorway (gap at +Z)
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      if (Math.cos(ang - Math.PI / 2) > 0.88) continue; // open south lobby door at +Z!
      colliders.push({ x: CITADEL_CENTER.x + Math.cos(ang) * 28.5, z: CITADEL_CENTER.z + Math.sin(ang) * 28.5, r: 4.5 });
    }
  }
  scene.add(citGroup);

  /* Side Activity: 3 Collectibles / Signal Shards around valley & West Cascade Park */
  const shardCoords = [
    { x: -198, z: -20, name: 'Cascade Shard' },
    { x: -34,  z: 10,  name: 'Plaza Shard' },
    { x: 46,   z: -48, name: 'Helios Shard' },
  ];
  for (const sc of shardCoords) {
    const sy = Math.max(WATER_Y + 2, (sc.x < -100 ? 7.6 : CITY_Y)) + 1.5;
    const grp = new THREE.Group();
    grp.position.set(sc.x, sy, sc.z);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x52f2ff, emissive: 0x1aa8ff, emissiveIntensity: 1.5, roughness: 0.1, metalness: 0.6 }));
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(80,240,255,1)', 64), transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
    gl.scale.set(4.5, 4.5, 1);
    grp.add(gem, gl);
    scene.add(grp);
    shards.push({ x: sc.x, y: sy, z: sc.z, name: sc.name, mesh: grp, taken: false });
  }

  /* ---------------- 10. Realistic Alpha-Card Pine Forests & Crimson Cliff Flora ---------------- */
  const pineMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    color: 0x90be86,
    map: texBank.pineCard,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.0,
  });
  const barkMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    map: texBank.bark.map,
    normalMap: texBank.bark.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.94,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5,
    color: 0xc22838,
    map: texBank.crimsonCard,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.96,
    metalness: 0.0,
  });

  // Full lush drooping conifer pine canopy (7 tight overlapping tiers from bottom to tip!)
  function buildPineCanopyGeometry() {
    const pos = [], nrm = [], uv = [], idx = [];
    let vOff = 0;
    const tiers = [
      { y: 2.0, r: 3.1, cnt: 6, tilt: 0.48 },
      { y: 3.3, r: 2.8, cnt: 6, tilt: 0.44 },
      { y: 4.6, r: 2.5, cnt: 5, tilt: 0.40 },
      { y: 5.9, r: 2.2, cnt: 5, tilt: 0.36 },
      { y: 7.2, r: 1.8, cnt: 5, tilt: 0.30 },
      { y: 8.4, r: 1.35, cnt: 4, tilt: 0.24 },
      { y: 9.5, r: 0.9, cnt: 4, tilt: 0.16 },
    ];
    for (const tr of tiers) {
      for (let i = 0; i < tr.cnt; i++) {
        const ang = (i / tr.cnt) * Math.PI * 2 + tr.y * 0.9;
        const w = tr.r * 1.65, h = tr.r * 1.75;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tr.tilt, ang, 0, 'YXZ'));
        const corners = [
          new THREE.Vector3(-w * 0.5, 0, 0),
          new THREE.Vector3(w * 0.5, 0, 0),
          new THREE.Vector3(w * 0.5, 0, -h),
          new THREE.Vector3(-w * 0.5, 0, -h),
        ];
        corners.forEach((c) => {
          c.applyQuaternion(q);
          pos.push(c.x, c.y + tr.y, c.z);
          nrm.push(Math.sin(ang) * 0.3, 0.9, Math.cos(ang) * 0.3);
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

  const MAX_TREES = 440;
  const hTree = WORLD_HIFI || {};
  function hGeoW(d) {
    if (!d || !d.p || !d.i) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
    if (d.uv && d.uv.length === (d.p.length / 3) * 2) geo.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
    if (d.c && d.c.length === d.p.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3));
    geo.setIndex(d.i);
    if (d.n && d.n.length === d.p.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
    else geo.computeVertexNormals();
    const na = geo.attributes.normal.array;
    for (let k = 0; k < na.length; k += 3) {
      const l = Math.hypot(na[k], na[k + 1], na[k + 2]);
      if (!Number.isFinite(l) || l < 1e-4) { na[k] = 0; na[k + 1] = 1; na[k + 2] = 0; }
    }
    return geo;
  }
  const trunkGeo = new THREE.CylinderGeometry(0.10, 0.28, 9.2, 6);
  trunkGeo.translate(0, 4.6, 0);
  // Use crisp layered alpha-cutout pine_branch.png conifer needles (NOT smooth stacked cones!)
  const canopyGeo = buildPineCanopyGeometry();
  const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, MAX_TREES);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, pineMat, MAX_TREES);
  const treeRecords = [];
  {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    let ti = 0;

    // Hand-placed hero framing pines along the South Cliff Overlook lip!
    const heroPines = [
      [-24, 197, 1.35], [-19, 189, 1.15], [14, 194, 1.25], [22, 186, 1.15],
      [-34, 178, 1.4], [38, 174, 1.25], [-46, 166, 1.35], [-186, -42, 1.3], [-212, -32, 1.4],
    ];
    for (const [x, z, s] of heroPines) {
      const sy = s * (0.95 + rng() * 0.25), ry = rng() * 6.28;
      v.set(x, naturalTerrainHeight(x, z) - 0.3, z);
      q.setFromEuler(new THREE.Euler(0, ry, 0));
      sc.set(s, sy, s);
      m4.compose(v, q, sc);
      trunkInst.setMatrixAt(ti, m4);
      canopyInst.setMatrixAt(ti, m4);
      treeRecords.push({ x, z, s, sy, rx: 0, ry, rz: 0 });
      ti++;
    }

    for (let i = 0; i < 3500 && ti < MAX_TREES; i++) {
      const x = (rng() - 0.5) * 660;
      const z = (rng() - 0.5) * 660;
      if (Math.abs(x) < 104 && z > -106 && z < 44) continue;
      if (Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z) < 58) continue;
      if (x > -20 && x < 20 && z > 158 && z < 222) continue; // keep cliff overlook camera sightline open!
      if (isRoadSurface(x, z, 9.5)) continue;
      if (riverDist(x, z) < 29) continue;
      const y = naturalTerrainHeight(x, z);
      if (y < WATER_Y + 2.2 || y > 58) continue;
      const s = 0.78 + rng() * 1.15;
      const sy = s * (0.85 + rng() * 0.45);
      const rx = (rng() - 0.5) * 0.06, ry = rng() * 6.28, rz = (rng() - 0.5) * 0.06;
      v.set(x, y - 0.35, z);
      q.setFromEuler(new THREE.Euler(rx, ry, rz));
      sc.set(s, sy, s);
      m4.compose(v, q, sc);
      trunkInst.setMatrixAt(ti, m4);
      canopyInst.setMatrixAt(ti, m4);
      treeRecords.push({ x, z, s, sy, rx, ry, rz });
      ti++;
    }
    trunkInst.count = canopyInst.count = ti;
    trunkInst.instanceMatrix.needsUpdate = canopyInst.instanceMatrix.needsUpdate = true;
    trunkInst.castShadow = true; canopyInst.castShadow = false; canopyInst.receiveShadow = true;
    scene.add(trunkInst, canopyInst);
    world.treeInstances = [trunkInst, canopyInst];
    world.maxTrees = ti;
    world.treeRecords = treeRecords;
  }

  // Iconic Foreground Crimson Exotic Plants on Overlook Ridge (Screenshot 1!)
  {
    const plantGeo = new THREE.PlaneGeometry(2.8, 2.8);
    plantGeo.rotateX(-Math.PI / 2);
    const spots = [
      [-15.5, 200, 1.3], [-17.5, 203, 1.5], [-13.8, 202, 0.95], [-19.0, 198, 1.2],
      [-5.5, 199, 1.05], [0.5, 201, 0.95], [-192, -16, 1.2],
    ];
    for (const [x, z, s] of spots) {
      const grp = new THREE.Group();
      grp.position.set(x, naturalTerrainHeight(x, z) + 0.45 * s, z);
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(plantGeo, crimsonMat);
        m.scale.setScalar(s);
        m.rotation.y = k * 0.8 + rng();
        m.rotation.z = (rng() - 0.5) * 0.32;
        m.position.y = k * 0.28;
        grp.add(m);
      }
      scene.add(grp);
    }
  }

  /* ---------------- 11. Soaring Valley Birds (Screenshot 1!) ---------------- */
  {
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0.4,  -1.8, 0.25, -0.3,  0, 0, -0.25,
      0, 0, 0.4,   0, 0, -0.25,      1.8, 0.25, -0.3,
    ], 3));
    wingGeo.computeVertexNormals();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x171c22, side: THREE.DoubleSide });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(wingGeo, birdMat);
      mesh.scale.setScalar(0.9 + rng() * 0.9);
      scene.add(mesh);
      birds.push({
        mesh,
        cx: (rng() - 0.5) * 140,
        cz: -30 + (rng() - 0.5) * 200,
        cy: 42 + rng() * 52,
        rad: 36 + rng() * 68,
        spd: 0.14 + rng() * 0.16,
        ang: rng() * Math.PI * 2,
        flap: rng() * 6.28,
      });
    }
  }

  /* ---------------- 12. Rain Streaks Particle System ---------------- */
  const RAIN_N = 1800;
  const rainPos = new Float32Array(RAIN_N * 6); // line segments!
  const rainVel = new Float32Array(RAIN_N);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xc2dcf2, transparent: true, opacity: 0, depthWrite: false });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  scene.add(rainLines);
  for (let i = 0; i < RAIN_N; i++) rainVel[i] = 36 + rng() * 20;

  /* ---------------- 13. Time-of-Day & Dynamic Weather Presets ---------------- */
  const TIME_PALS = {
    sunrise:   { top: [0.18, 0.28, 0.54], mid: [0.76, 0.54, 0.50], hor: [0.98, 0.72, 0.44], sun: [1.0, 0.78, 0.54], sunI: 1.85, hSky: [0.85, 0.75, 0.78], hGnd: [0.35, 0.28, 0.22], hI: 0.70, fog: [0.82, 0.66, 0.58], fogD: 0.0014, elev: 0.18, az: -1.1 },
    morning:   { top: [0.16, 0.42, 0.80], mid: [0.46, 0.68, 0.90], hor: [0.84, 0.90, 0.94], sun: [1.0, 0.96, 0.88], sunI: 2.35, hSky: [0.75, 0.88, 1.0], hGnd: [0.38, 0.36, 0.28], hI: 0.92, fog: [0.74, 0.82, 0.88], fogD: 0.0010, elev: 0.56, az: -0.5 },
    afternoon: { top: [0.15, 0.38, 0.78], mid: [0.42, 0.65, 0.88], hor: [0.86, 0.88, 0.86], sun: [1.0, 0.95, 0.84], sunI: 2.50, hSky: [0.78, 0.86, 0.98], hGnd: [0.42, 0.38, 0.28], hI: 0.88, fog: [0.76, 0.82, 0.84], fogD: 0.0010, elev: 0.68, az: 0.4 },
    sunset:    { top: [0.14, 0.30, 0.62], mid: [0.64, 0.50, 0.58], hor: [1.0, 0.62, 0.32], sun: [1.0, 0.80, 0.50], sunI: 2.50, hSky: [0.80, 0.84, 0.96], hGnd: [0.38, 0.36, 0.32], hI: 0.94, fog: [0.76, 0.64, 0.62], fogD: 0.00088, elev: 0.17, az: -2.55 },
    night:     { top: [0.02, 0.04, 0.10], mid: [0.06, 0.10, 0.22], hor: [0.12, 0.16, 0.28], sun: [0.46, 0.64, 0.96], sunI: 0.62, hSky: [0.22, 0.30, 0.50], hGnd: [0.08, 0.09, 0.14], hI: 0.46, fog: [0.08, 0.11, 0.18], fogD: 0.0016, elev: 0.45, az: 0.9 },
  };
  const tmpSunDir = new THREE.Vector3();
  let lightningTimer = 7, flashAmt = 0;

  world.applyEnvironment = (dt, t, playerPos, timeNorm, weatherMode, onThunder) => {
    world.weather = weatherMode || 'sunny';
    // Resolve target sky palette cleanly around normalized day [0..1]:
    // 0.0=night, 0.22=sunrise, 0.38=morning, 0.58=afternoon, 0.76=sunset (default!), 0.92=night
    const anchors = [
      [0.00, TIME_PALS.night],
      [0.20, TIME_PALS.sunrise],
      [0.36, TIME_PALS.morning],
      [0.58, TIME_PALS.afternoon],
      [0.76, TIME_PALS.sunset],
      [0.92, TIME_PALS.night],
      [1.00, TIME_PALS.night],
    ];
    const u = ((timeNorm % 1) + 1) % 1;
    let A = anchors[0][1], B = anchors[1][1], f = 0;
    for (let i = 0; i < anchors.length - 1; i++) {
      if (u >= anchors[i][0] && u <= anchors[i + 1][0]) {
        A = anchors[i][1]; B = anchors[i + 1][1];
        f = (u - anchors[i][0]) / (anchors[i + 1][0] - anchors[i][0]);
        break;
      }
    }
    const m3 = (x, y) => [lerp(x[0], y[0], f), lerp(x[1], y[1], f), lerp(x[2], y[2], f)];
    let top = m3(A.top, B.top), mid = m3(A.mid, B.mid), hor = m3(A.hor, B.hor);
    let sc = m3(A.sun, B.sun), hS = m3(A.hSky, B.hSky), hG = m3(A.hGnd, B.hGnd), fg = m3(A.fog, B.fog);
    let baseFogD = lerp(A.fogD, B.fogD, f);
    if (world.activeTheme && world.activeTheme.id !== 'vanguard') {
      const th = world.activeTheme;
      const tb = th.id === 'astraia' || th.id === 'neon' || th.id === 'voidrift' ? 0.88 : 0.65;
      const blend3 = (a, b) => [lerp(a[0], b[0], tb), lerp(a[1], b[1], tb), lerp(a[2], b[2], tb)];
      top = blend3(top, th.sky.top);
      mid = blend3(mid, th.sky.mid);
      hor = blend3(hor, th.sky.hor);
      sc  = blend3(sc,  th.sky.sun);
      fg  = blend3(fg,  th.fog);
      baseFogD = th.fogD || baseFogD;
    }
    const elev = lerp(A.elev, B.elev, f);
    const az = lerp(A.az, B.az, f);

    // Weather modulation
    const isRain = weatherMode === 'rain' || weatherMode === 'heavyrain' || weatherMode === 'storm';
    const rainTarget = weatherMode === 'storm' ? 1.0 : weatherMode === 'heavyrain' ? 0.85 : weatherMode === 'rain' ? 0.55 : 0;
    world.rainIntensity = lerp(world.rainIntensity, rainTarget, Math.min(1, dt * 1.4));
    const cloudAmt = weatherMode === 'storm' ? 0.96 : weatherMode === 'heavyrain' ? 0.92 : weatherMode === 'rain' ? 0.84 : weatherMode === 'cloudy' ? 0.78 : weatherMode === 'fog' ? 0.70 : 0.48;
    const cloudDark = weatherMode === 'storm' ? 0.92 : weatherMode === 'heavyrain' ? 0.75 : weatherMode === 'rain' ? 0.62 : weatherMode === 'cloudy' ? 0.35 : 0;

    // Overcast desaturation
    const fogDark = 1.0 - cloudDark * 0.42;
    skyMat.uniforms.uTop.value.setRGB(top[0] * fogDark, top[1] * fogDark, top[2] * (1 - cloudDark * 0.25));
    skyMat.uniforms.uMid.value.setRGB(mid[0] * fogDark, mid[1] * fogDark, mid[2] * fogDark);
    skyMat.uniforms.uHor.value.setRGB(hor[0] * fogDark, hor[1] * fogDark, hor[2] * fogDark);
    skyMat.uniforms.uSunColor.value.setRGB(sc[0], sc[1], sc[2]);
    skyMat.uniforms.uCloudAmt.value = lerp(skyMat.uniforms.uCloudAmt.value, cloudAmt, Math.min(1, dt * 1.2));
    skyMat.uniforms.uCloudDark.value = lerp(skyMat.uniforms.uCloudDark.value, cloudDark, Math.min(1, dt * 1.2));
    skyMat.uniforms.uTime.value = t;

    tmpSunDir.set(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev)).normalize();
    skyMat.uniforms.uSunDir.value.copy(tmpSunDir);

    // Follow player cleanly for crisp PCF shadows WITHOUT breaking the sun arc!
    sun.position.set(playerPos.x + tmpSunDir.x * 230, playerPos.y + Math.max(40, tmpSunDir.y * 230), playerPos.z + tmpSunDir.z * 230);
    sun.target.position.copy(playerPos);
    sun.color.setRGB(sc[0], sc[1], sc[2]);
    const stormFlash = flashAmt > 0 ? flashAmt * 3.8 : 0;
    sun.intensity = lerp(A.sunI, B.sunI, f) * (1.0 - cloudDark * 0.58) + stormFlash;

    hemi.color.setRGB(hS[0] * fogDark, hS[1] * fogDark, hS[2] * fogDark);
    hemi.groundColor.setRGB(hG[0], hG[1], hG[2]);
    hemi.intensity = lerp(A.hI, B.hI, f) * (1.0 + cloudDark * 0.15);

    fog.color.setRGB(fg[0] * fogDark, fg[1] * fogDark, fg[2] * fogDark);
    const fogMult = weatherMode === 'fog' ? 2.2 : isRain ? 1.45 : weatherMode === 'cloudy' ? 1.15 : 1.0;
    fog.density = lerp(fog.density, baseFogD * fogMult, Math.min(1, dt * 1.2));

    // Update sky PBR reflection environment map (cheap cached update!)
    scene.environment = texBank.updateEnvironment(top, mid, hor, hG, tmpSunDir);

    // Night intensity drives stars, moon glow, lamps, windows, neon trims
    const nightF = clamp(1.0 - (u < 0.5 ? smoothstep(0.14, 0.32, u) : 1.0 - smoothstep(0.70, 0.88, u)), 0, 1);
    world.nightFactor = Math.max(nightF, cloudDark * 0.45);
    starsMat.opacity = nightF * (1.0 - cloudDark) * 0.92;
    moonMesh.visible = true;
    moonMat.emissiveIntensity = 0.25 + nightF * 0.55;
    moonHalo.material.opacity = (0.14 + nightF * 0.26) * (1.0 - cloudDark * 0.75);

    for (const w of emissiveWindows) w.emissiveIntensity = 0.05 + Math.pow(world.nightFactor, 1.8) * 0.72;
    for (const l of lamps) l.halo.material.opacity = 0.12 + world.nightFactor * 0.68;

    // Wet road & concrete reflections during rain!
    for (const wm of wettableMats) {
      wm.mat.roughness = lerp(wm.dryR, wm.wetR, world.rainIntensity);
      wm.mat.metalness = lerp(wm.dryM, wm.wetM, world.rainIntensity);
    }

    // Water shader uniforms match sky & fog
    waterMat.uniforms.uTime.value = t;
    waterMat.uniforms.uSunDir.value.copy(tmpSunDir);
    waterMat.uniforms.uSunColor.value.setRGB(sc[0], sc[1], sc[2]);
    waterMat.uniforms.uSkyColor.value.setRGB(mid[0] * fogDark, mid[1] * fogDark, mid[2] * fogDark);
    waterMat.uniforms.uFogDensity.value = fog.density;

    // Scroll waterfalls & animate mist
    for (const wt of wfMats) wt.offset.y = -(t * 0.42) % 1;
    for (const m of mistSprites) {
      m.sp.position.y = m.baseY + Math.sin(t * 0.45 + m.phase) * m.amp;
      if (m.drift) m.sp.position.x = m.baseX + Math.sin(t * 0.08 + m.phase) * m.drift;
      m.sp.material.opacity = m.baseOp * (weatherMode === 'fog' ? 1.8 : 1.0) * (1.0 - nightF * 0.35);
    }

    // Rotate Research Citadel holographic Signal Core & sliding doors
    if (holoCore) {
      holoCore.rotation.y += dt * 0.9;
      holoCore.position.y = 4.2 + Math.sin(t * 1.8) * 0.45;
    }
    world.citadelDoorAmt = lerp(world.citadelDoorAmt, world.citadelDoorsOpen ? 1 : 0, Math.min(1, dt * 4.0));
    if (doorL && doorR) {
      doorL.position.x = -3.4 - world.citadelDoorAmt * 5.2;
      doorR.position.x = 3.4 + world.citadelDoorAmt * 5.2;
    }

    // Soaring birds animation
    for (const b of birds) {
      b.ang += b.spd * dt;
      b.flap += dt * (4.8 + b.spd * 6);
      const bx = b.cx + Math.cos(b.ang) * b.rad;
      const bz = b.cz + Math.sin(b.ang) * b.rad;
      b.mesh.position.set(bx, b.cy + Math.sin(b.ang * 2) * 3.5, bz);
      b.mesh.rotation.y = -b.ang;
      b.mesh.scale.y = 0.35 + Math.sin(b.flap) * 0.85;
    }

    // Spin collectible Signal Shards
    for (const s of shards) {
      if (!s.taken) {
        s.mesh.rotation.y += dt * 1.8;
        s.mesh.position.y = s.y + Math.sin(t * 2.2 + s.x) * 0.35;
      }
    }

    // Cycle city traffic lights (12s green / 2.5s yellow / red)
    world.signalPhase = (world.signalPhase + dt) % 24;
    const ph = world.signalPhase;
    world.signalGreenNS = ph < 9.5;
    world.signalGreenEW = ph >= 12 && ph < 21.5;
    const nsCol = ph < 9.5 ? 'g' : ph < 12 ? 'y' : 'r';
    const ewCol = ph >= 12 && ph < 21.5 ? 'g' : ph >= 21.5 ? 'y' : 'r';
    for (const id of Object.keys(trafficLights)) {
      const e = trafficLights[id];
      for (const m of e.nsMats) {
        m.r.color.setHex(nsCol === 'r' ? 0xff3044 : 0x360c10);
        m.y.color.setHex(nsCol === 'y' ? 0xffcf40 : 0x362b0c);
        m.g.color.setHex(nsCol === 'g' ? 0x28ff7c : 0x0c341a);
      }
      for (const m of e.ewMats) {
        m.r.color.setHex(ewCol === 'r' ? 0xff3044 : 0x360c10);
        m.y.color.setHex(ewCol === 'y' ? 0xffcf40 : 0x362b0c);
        m.g.color.setHex(ewCol === 'g' ? 0x28ff7c : 0x0c341a);
      }
    }

    // Slanted 3D rain line-streaks
    rainLines.visible = world.rainIntensity > 0.04;
    if (rainLines.visible) {
      rainMat.opacity = world.rainIntensity * 0.42;
      const arr = rainGeo.attributes.position.array;
      for (let i = 0; i < RAIN_N; i++) {
        const k = i * 6;
        if (arr[k + 1] < playerPos.y - 8 || Math.abs(arr[k] - playerPos.x) > 65 || Math.abs(arr[k + 2] - playerPos.z) > 65) {
          arr[k] = playerPos.x + (Math.random() - 0.5) * 120;
          arr[k + 2] = playerPos.z + (Math.random() - 0.5) * 120;
          arr[k + 1] = playerPos.y + 12 + Math.random() * 44;
        } else {
          arr[k + 1] -= rainVel[i] * dt;
          arr[k] += 4.2 * dt;
        }
        arr[k + 3] = arr[k] + 0.18;
        arr[k + 4] = arr[k + 1] - 1.55;
        arr[k + 5] = arr[k + 2] + 0.08;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // Thunderstorm lightning flashes
    if (weatherMode === 'storm') {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = 4.5 + Math.random() * 9.0;
        flashAmt = 1.0;
        if (onThunder) onThunder();
      }
    }
    if (flashAmt > 0) flashAmt = Math.max(0, flashAmt - dt * 4.5);
    return flashAmt;
  };

  /* ---------------- 14. Flying Dropships, Abandoned Camp, Biome Landmarks, Creatures & 3D Player Base ---------------- */
  // Overhead sleek sci-fi dropships (matching battleground concept!)
  const dropships = [];
  {
    const shipMat = new THREE.MeshStandardMaterial({ color: 0x2c3648, roughness: 0.34, metalness: 0.85, normalMap: texBank.brushedMetalNrm });
    const glowEng = new THREE.MeshBasicMaterial({ color: 0x38b8ff });
    for (let i = 0; i < 3; i++) {
      const sg = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(10, 3.2, 24), shipMat); sg.add(hull);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 7), shipMat); wing.position.set(0, -0.4, -2); sg.add(wing);
      for (const sx of [-4.2, 4.2]) {
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 3.6, 8), shipMat);
        eng.rotation.x = Math.PI / 2; eng.position.set(sx, 0, -11.5); sg.add(eng);
        const jet = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(56,190,255,1)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        jet.scale.set(6, 6, 1); jet.position.set(sx, 0, -14.2); sg.add(jet);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(5, 1.2, 4), glowEng); bridge.position.set(0, 1.6, 7.5); sg.add(bridge);
      const sc = i === 0 ? 1.55 : 0.95; sg.scale.setScalar(sc);
      scene.add(sg);
      dropships.push({ grp: sg, rad: 180 + i * 110, alt: 95 + i * 28, ang: i * 2.1, spd: 0.08 + i * 0.03 });
    }
  }

  // Abandoned Camp & Hidden Cave Arch (Living Forest feature at West Park)
  {
    const cg = new THREE.Group();
    const cy = naturalTerrainHeight(-202, -6);
    const tent = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.8, 4), new THREE.MeshStandardMaterial({ color: 0x5c5340, roughness: 0.9 }));
    tent.position.set(0, 1.4, 0); tent.rotation.y = 0.4; cg.add(tent);
    const fireGlow = new THREE.PointLight(0xff8c2c, 2.4, 18); fireGlow.position.set(4.5, 1.2, 2.5); cg.add(fireGlow);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: 0xffaa33 }));
    flame.position.set(4.5, 0.45, 2.5); cg.add(flame);
    const caveArch = new THREE.Mesh(new THREE.TorusGeometry(6.5, 2.4, 8, 16, Math.PI), rockMat);
    caveArch.position.set(-14, 0, -12); caveArch.rotation.y = 0.7; cg.add(caveArch);
    const portal = new THREE.Mesh(new THREE.CircleGeometry(4.8, 16), new THREE.MeshBasicMaterial({ color: 0x0a1c28, side: THREE.DoubleSide }));
    portal.position.set(-14, 3.0, -12); portal.rotation.y = 0.7; cg.add(portal);
    cg.position.set(-202, cy, -6); scene.add(cg);
  }

  // Dynamic Biome Landmark Group (unique skyline silhouettes per world!)
  const biomeLandmarkGroup = new THREE.Group();
  scene.add(biomeLandmarkGroup);
  function rebuildBiomeLandmarks(wCfg) {
    while (biomeLandmarkGroup.children.length) biomeLandmarkGroup.remove(biomeLandmarkGroup.children[0]);
    const lm = wCfg.landmark;
    if (lm === 'mesa_arch') {
      const m = new THREE.MeshStandardMaterial({ color: 0x9c4e32, roughness: 0.95 });
      for (const [ax, az, sc, ry] of [[-190, -110, 1.3, 0.5], [180, -140, 1.6, -0.4], [-260, 160, 1.1, 1.2]]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(32, 7.5, 8, 22, Math.PI), m);
        arch.position.set(ax, naturalTerrainHeight(ax, az) - 4, az); arch.rotation.y = ry; arch.scale.setScalar(sc);
        biomeLandmarkGroup.add(arch);
      }
    } else if (lm === 'ice_spire') {
      const m = new THREE.MeshStandardMaterial({ color: 0x9ee0ff, emissive: 0x1a78aa, emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.3 });
      for (const [ix, iz, h] of [[-210, -240, 125], [220, -220, 110], [-280, 140, 95]]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(18, h, 6), m);
        sp.position.set(ix, naturalTerrainHeight(ix, iz) + h * 0.42, iz); biomeLandmarkGroup.add(sp);
      }
    } else if (lm === 'lighthouse') {
      const lmG = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 6.2, 42, 12), new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.6 }));
      t.position.y = 21; lmG.add(t);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe490 }));
      bulb.position.y = 43.5; lmG.add(bulb);
      const hlo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(255,220,120,1)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      hlo.scale.set(28, 28, 1); hlo.position.y = 43.5; lmG.add(hlo);
      lmG.position.set(205, Math.max(WATER_Y, naturalTerrainHeight(205, 45)), 45); biomeLandmarkGroup.add(lmG);
    } else if (lm === 'ruin_arch') {
      const m = new THREE.MeshStandardMaterial({ color: 0x52644e, roughness: 0.92 });
      for (const [rx, rz] of [[-140, 120], [160, -160], [-220, -80]]) {
        const y = naturalTerrainHeight(rx, rz);
        const colL = new THREE.Mesh(new THREE.BoxGeometry(8, 38, 8), m); colL.position.set(rx - 14, y + 19, rz);
        const colR = colL.clone(); colR.position.x = rx + 14;
        const lint = new THREE.Mesh(new THREE.BoxGeometry(40, 8, 10), m); lint.position.set(rx, y + 40, rz);
        biomeLandmarkGroup.add(colL, colR, lint);
      }
    } else if (lm === 'volcano') {
      const glow = new THREE.Mesh(new THREE.CircleGeometry(72, 24), new THREE.MeshBasicMaterial({ color: 0xff5a18 }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(0, WATER_Y + 0.6, -490);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(75, 195, 195, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x261d1c, roughness: 0.96, side: THREE.DoubleSide }));
      cone.position.set(0, 90, -490);
      biomeLandmarkGroup.add(cone, glow);
    } else if (lm === 'mars_dome') {
      const dm = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.36, roughness: 0.1, metalness: 0.4 });
      for (const [dx, dz, r] of [[-190, -120, 28], [210, -160, 34], [-220, 160, 24]]) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), dm);
        d.position.set(dx, naturalTerrainHeight(dx, dz) - 1, dz); biomeLandmarkGroup.add(d);
      }
    } else if (lm === 'cyber_spires') {
      const hm = new THREE.MeshBasicMaterial({ color: 0xf04dff, transparent: true, opacity: 0.55 });
      for (const [cx, cz, h] of [[-180, -180, 140], [180, -180, 160], [-190, 140, 120], [190, 140, 130]]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(10, h, 10), hm);
        p.position.set(cx, h * 0.5, cz); biomeLandmarkGroup.add(p);
      }
    } else if (lm === 'lunar_dish') {
      const dm = new THREE.MeshStandardMaterial({ color: 0xc2cad6, roughness: 0.35, metalness: 0.78 });
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(28, 6, 12, 20, 1, true), dm);
      dish.position.set(220, naturalTerrainHeight(220, -190) + 28, -190); dish.rotation.x = 0.65;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(6, 10, 26, 12), dm);
      base.position.set(220, naturalTerrainHeight(220, -190) + 12, -190);
      biomeLandmarkGroup.add(dish, base);
    } else if (lm === 'void_crystals') {
      const cm = new THREE.MeshStandardMaterial({ color: 0x38ffd8, emissive: 0x20d8c8, emissiveIntensity: 0.75, roughness: 0.12 });
      for (const [vx, vz, h] of [[-170, -120, 88], [175, -140, 96], [-210, 150, 74], [220, 130, 82]]) {
        const cr = new THREE.Mesh(new THREE.OctahedronGeometry(14, 0), cm);
        cr.scale.set(1, h / 28, 1); cr.position.set(vx, naturalTerrainHeight(vx, vz) + h * 0.45, vz);
        biomeLandmarkGroup.add(cr);
      }
    }
  }

  // Visible 3D Player Base Outpost (upgrades physically appear at Overlook Base!)
  const baseGroup = new THREE.Group();
  const baseY = naturalTerrainHeight(BASE_ORIGIN.x, BASE_ORIGIN.z);
  baseGroup.position.set(BASE_ORIGIN.x, baseY, BASE_ORIGIN.z);
  const baseParts = {};
  {
    const bm = new THREE.MeshStandardMaterial({ color: 0x2b3648, roughness: 0.35, metalness: 0.8 });
    const ac = new THREE.MeshBasicMaterial({ color: 0x2ec8ff });
    // Core HQ
    const core = new THREE.Group();
    const cB = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 6), bm); cB.position.y = 2.5;
    const cA = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 8, 8), ac); cA.position.y = 8;
    core.add(cB, cA); baseGroup.add(core); baseParts.core = core;
    // Armory
    const arm = new THREE.Group();
    const aB = new THREE.Mesh(new THREE.BoxGeometry(5, 3.2, 4), bm); aB.position.set(9, 1.6, 0);
    arm.add(aB); baseGroup.add(arm); baseParts.armory = arm;
    // Med Bay Dome
    const med = new THREE.Group();
    const mD = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: 0x52ffb8, transparent: true, opacity: 0.45 }));
    mD.position.set(-8, 0, 0); med.add(mD); baseGroup.add(med); baseParts.medbay = med;
    // Defense Turret
    const tur = new THREE.Group();
    const tP = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 3.5, 8), bm); tP.position.set(0, 1.75, -8);
    const tH = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 2.2), ac); tH.position.set(0, 3.8, -8);
    tur.add(tP, tH); baseGroup.add(tur); baseParts.turret = tur;
    // Garage Pad
    const gar = new THREE.Group();
    const gP = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 0.35, 24), bm); gP.position.set(14, 0.18, -8);
    const gR = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.2, 6, 28), ac); gR.rotation.x = Math.PI / 2; gR.position.set(14, 0.36, -8);
    gar.add(gP, gR); baseGroup.add(gar); baseParts.garage = gar;
    // Solar Array
    const sol = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.15, 4.2), new THREE.MeshStandardMaterial({ color: 0x164488, emissive: 0x0e3878, emissiveIntensity: 0.45 }));
      sp.position.set(-9 + k * 3.2, 1.4, 8); sp.rotation.x = 0.4; sol.add(sp);
    }
    baseGroup.add(sol); baseParts.solar = sol;
  }
  scene.add(baseGroup);
  world.updateBaseMeshes = (levels = {}) => {
    Object.entries(baseParts).forEach(([k, grp]) => {
      const lv = levels[k] || 0;
      grp.visible = lv > 0;
      if (lv > 0) grp.scale.setScalar(0.88 + lv * 0.14);
    });
  };
  world.updateBaseMeshes({});

  // Ambient Creature Ecosystem per Biome Habitat
  const creatureGroup = new THREE.Group();
  scene.add(creatureGroup);
  const creatures = [];
  function rebuildCreatures(species = 'stag') {
    while (creatureGroup.children.length) creatureGroup.remove(creatureGroup.children[0]);
    creatures.length = 0;
    for (let i = 0; i < 8; i++) {
      const c = makeCreature(texBank, species);
      const ang = (i / 8) * Math.PI * 2;
      const rad = 115 + (i % 3) * 45;
      const cx = Math.cos(ang) * rad, cz = Math.sin(ang) * rad;
      c.group.position.set(cx, naturalTerrainHeight(cx, cz) + (c.fly ? 12 : 0), cz);
      creatureGroup.add(c.group);
      creatures.push({ ...c, cx, cz, ang, phase: i * 0.9, spd: 2.2 + (i % 3) * 0.6 });
    }
  }
  rebuildCreatures('stag');

  // Hook dropships & creature movement smoothly onto applyEnvironment!
  const _origApplyEnv = world.applyEnvironment;
  world.applyEnvironment = (dt, t, playerPos, timeNorm, weatherMode, onThunder) => {
    for (const ds of dropships) {
      ds.ang += ds.spd * dt;
      ds.grp.position.set(Math.cos(ds.ang) * ds.rad, ds.alt + Math.sin(t * 0.5 + ds.ang) * 5, Math.sin(ds.ang) * ds.rad - 60);
      ds.grp.rotation.y = -ds.ang;
    }
    for (const cr of creatures) {
      cr.ang += dt * 0.25;
      cr.phase += dt * 5.0;
      const px = cr.cx + Math.cos(cr.ang) * 14, pz = cr.cz + Math.sin(cr.ang) * 14;
      const gy = naturalTerrainHeight(px, pz);
      cr.group.position.set(px, cr.fly ? Math.max(WATER_Y + 8, gy + 11 + Math.sin(cr.phase * 0.4) * 2) : Math.max(WATER_Y + 0.1, gy), pz);
      cr.group.rotation.y = -cr.ang;
      if (cr.legs) cr.legs.forEach((lg, li) => { lg.rotation.x = Math.sin(cr.phase + (li % 2 ? Math.PI : 0)) * 0.45; });
    }
    return _origApplyEnv(dt, t, playerPos, timeNorm, weatherMode, onThunder);
  };

  /* Live World / Universe Biome Rebuilder (10 GENUINELY DIFFERENT MAPS!) */
  world.activeTheme = null;
  world.applyWorldTheme = (wCfg) => {
    if (!wCfg) return;
    world.activeTheme = wCfg;
    setActiveWorldBiome(wCfg);
    if (world.terrainMat) {
      const grassBiome = wCfg.id === 'vanguard' || wCfg.id === 'verdant' || wCfg.id === 'monsoon';
      const set = grassBiome ? terrainGrassMaps : terrainNeutralMaps;
      if (world.terrainMat.map !== set.map) {
        world.terrainMat.map = set.map;
        world.terrainMat.normalMap = set.nrm;
        world.terrainMat.roughnessMap = set.rgh;
        world.terrainMat.needsUpdate = true;
      }
    }
    rebuildTerrainGeometry(wCfg.terrain);
    rebuildBiomeLandmarks(wCfg);
    rebuildCreatures(wCfg.creature || 'stag');
    {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
      if (world.treeRecords) {
        for (let i = 0; i < world.treeRecords.length; i++) {
          const tr = world.treeRecords[i];
          const yC = naturalTerrainHeight(tr.x, tr.z);
          const yMin = Math.min(
            yC,
            naturalTerrainHeight(tr.x - 3, tr.z),
            naturalTerrainHeight(tr.x + 3, tr.z),
            naturalTerrainHeight(tr.x, tr.z - 3),
            naturalTerrainHeight(tr.x, tr.z + 3),
          );
          const slopeDrop = yC - yMin;
          const inSight = tr.x > -24 && tr.x < 24 && tr.z > 150 && tr.z < 210;
          if (yMin < WATER_Y + 1.4 || yC > 135 || slopeDrop > 6.5 || inSight) {
            m4.compose(v.set(tr.x, -80, tr.z), q.identity(), sc.set(0.001, 0.001, 0.001));
          } else {
            v.set(tr.x, yMin - 0.85, tr.z);
            q.setFromEuler(new THREE.Euler(tr.rx, tr.ry, tr.rz));
            sc.set(tr.s, tr.sy, tr.s);
            m4.compose(v, q, sc);
          }
          trunkInst.setMatrixAt(i, m4);
          canopyInst.setMatrixAt(i, m4);
        }
        trunkInst.instanceMatrix.needsUpdate = canopyInst.instanceMatrix.needsUpdate = true;
      }
      if (world.boulderData) {
        const { inst, records } = world.boulderData;
        for (let i = 0; i < records.length; i++) {
          const br = records[i];
          const y = naturalTerrainHeight(br.x, br.z);
          if (y < WATER_Y - 0.8) {
            m4.compose(v.set(br.x, -80, br.z), q.identity(), sc.set(0.001, 0.001, 0.001));
            br.col.r = 0;
          } else {
            v.set(br.x, y + br.sy * 0.22, br.z);
            q.setFromEuler(new THREE.Euler(br.rx, br.ry, br.rz));
            sc.set(br.sx, br.sy, br.sz);
            m4.compose(v, q, sc);
            br.col.r = br.col.baseR;
          }
          inst.setMatrixAt(i, m4);
        }
        inst.instanceMatrix.needsUpdate = true;
      }
    }
    waterMat.uniforms.uDeepCol.value.setRGB(...wCfg.water.deep);
    waterMat.uniforms.uShalCol.value.setRGB(...wCfg.water.shallow);
    waterMat.uniforms.uEmissive.value = wCfg.water.emissive || 0;
    moonMat.emissive.setHex(wCfg.moonColor || 0x9fb8d8);
    moonGroup.scale.setScalar(wCfg.moonScale || 1.0);
    if (world.treeInstances) {
      world.treeInstances.forEach((im) => { im.visible = wCfg.treesVisible !== false; });
    }
    const wfHide = wCfg.id === 'canyon' || wCfg.id === 'helios' || wCfg.id === 'astraia' || wCfg.id === 'monsoon';
    for (const w of wfMeshes) {
      w.mesh.visible = !wfHide;
      if (wCfg.lava) { w.mat.color.setRGB(1.0, 0.36, 0.04); w.mat.emissive.setRGB(1.0, 0.28, 0.02); w.mat.emissiveIntensity = 1.45; w.mat.opacity = 0.96; }
      else if (wCfg.id === 'voidrift') { w.mat.color.setRGB(0.45, 0.95, 1.0); w.mat.emissive.setRGB(0.18, 0.92, 0.95); w.mat.emissiveIntensity = 0.85; w.mat.opacity = 0.88; }
      else if (wCfg.id === 'neon') { w.mat.color.setRGB(0.75, 0.55, 1.0); w.mat.emissive.setRGB(0.45, 0.25, 0.95); w.mat.emissiveIntensity = 0.55; w.mat.opacity = 0.85; }
      else { w.mat.color.setRGB(1, 1, 1); w.mat.emissive.setHex(0x5ea8bd); w.mat.emissiveIntensity = 0.28; w.mat.opacity = 0.82; }
    }
    for (const sp of wfMistObjs) sp.visible = !wfHide;
    baseGroup.position.y = naturalTerrainHeight(BASE_ORIGIN.x, BASE_ORIGIN.z);
  };

  /* Graphics quality scaling hook (Low / Medium / High / Ultra) */
  world.applyQuality = (tier) => {
    const mapSz = tier === 'ultra' ? 4096 : tier === 'high' ? 2048 : tier === 'medium' ? 1024 : 512;
    if (tier === 'low') {
      sun.castShadow = false;
      trunkInst.count = canopyInst.count = Math.min(world.maxTrees, 150);
    } else {
      sun.castShadow = true;
      if (sun.shadow.mapSize.x !== mapSz) {
        sun.shadow.mapSize.set(mapSz, mapSz);
        if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      }
      trunkInst.count = canopyInst.count = tier === 'medium' ? Math.min(world.maxTrees, 260) : world.maxTrees;
    }
  };

  return world;
}
