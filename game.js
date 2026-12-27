import * as THREE from './lib/three.module.js';

/* ============================================================
   AFTER EARTH — THE LOST SIGNAL
   A cinematic open-planet survival exploration demo.
   Built for the CarryMinati game contest by pearl Spark.
   ============================================================ */

const $ = (id) => document.getElementById(id);
const canvas = $('scene');

const G = {
  state: 'intro',   // intro | cine | play | log | paused | dead | end
  o2: 100, energy: 100, vitals: 100,
  logsFound: 0, startTime: 0,
};

/* ---------------- renderer / scene ---------------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x4a2653, 0.0072);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 3000);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------------- procedural noise ---------------- */
function hash2(x, y) { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123; return n - Math.floor(n); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { let s = 0, amp = 0.5, f = 1; for (let i = 0; i < 4; i++) { s += amp * vnoise(x * f, y * f); f *= 2.13; amp *= 0.5; } return s; }
function terrainH(x, z) {
  return fbm(x * 0.012 + 31.7, z * 0.012 + 11.3) * 26 - 9 + fbm(x * 0.06 + 7.1, z * 0.06 + 3.7) * 2.2;
}

/* ---------------- sky ---------------- */
const skyGroup = new THREE.Group();
scene.add(skyGroup);

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1400, 32, 15),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(0x070a24) },
      cMid: { value: new THREE.Color(0x35205e) },
      cBot: { value: new THREE.Color(0x8a2f5f) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 cTop,cMid,cBot; void main(){ float h=normalize(vP).y; vec3 c = h>0.0 ? mix(cMid,cTop,smoothstep(0.0,0.6,h)) : mix(cMid,cBot,smoothstep(0.0,-0.35,h)); gl_FragColor=vec4(c,1.0); }',
  })
);
skyGroup.add(sky);

function glowTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0, inner); grad.addColorStop(0.4, inner); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// twin moons
const moonA = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,238,214,1)', 'rgba(255,150,110,0)'), transparent: true, depthWrite: false, fog: false }));
moonA.scale.set(150, 150, 1); moonA.position.set(-500, 320, -1100);
const moonB = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(150,255,240,0.9)', 'rgba(60,180,200,0)'), transparent: true, depthWrite: false, fog: false }));
moonB.scale.set(70, 70, 1); moonB.position.set(430, 430, -950);
skyGroup.add(moonA, moonB);

// stars
{
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = Math.random() * Math.PI * 2;
    const p = Math.acos(Math.random() * 0.92 + 0.04);
    const r = 1300;
    pos[i * 3] = r * Math.sin(p) * Math.cos(t);
    pos[i * 3 + 1] = Math.abs(r * Math.cos(p));
    pos[i * 3 + 2] = r * Math.sin(p) * Math.sin(t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  skyGroup.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfd4ff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false })));
}

/* ---------------- lights ---------------- */
scene.add(new THREE.HemisphereLight(0x6a5acd, 0x1a1030, 0.85));
const sun = new THREE.DirectionalLight(0xff9a76, 0.95);
sun.position.set(-120, 55, -160);
scene.add(sun);

/* ---------------- terrain ---------------- */
{
  const geo = new THREE.PlaneGeometry(560, 560, 140, 140);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cLow = new THREE.Color(0x141c33), cA = new THREE.Color(0x1d5c57), cB = new THREE.Color(0x413269), cHigh = new THREE.Color(0x9281b8);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainH(x, z);
    pos.setY(i, h);
    if (h < -5) tmp.copy(cLow);
    else if (h < 2) tmp.copy(cLow).lerp(cA, (h + 5) / 7);
    else if (h < 9) tmp.copy(cA).lerp(cB, (h - 2) / 7);
    else tmp.copy(cB).lerp(cHigh, Math.min(1, (h - 9) / 5));
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })));
}

/* ---------------- props ---------------- */
const rocks = [];
{
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x3a3452, roughness: 1, flatShading: true });
  for (let i = 0; i < 80; i++) {
    const m = new THREE.Mesh(rockGeo, rockMat);
    const x = (Math.random() - 0.5) * 520, z = (Math.random() - 0.5) * 520;
    const s = 1 + Math.random() * 5.5;
    m.position.set(x, terrainH(x, z) + s * 0.35, z);
    m.scale.set(s, s * (0.7 + Math.random() * 0.8), s);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    scene.add(m);
    rocks.push({ m, r: s * 1.05 });
  }
}

const stalkGlow = new THREE.SpriteMaterial({ map: glowTexture('rgba(60,240,220,0.9)', 'rgba(40,180,200,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 });
{
  const stalkGeo = new THREE.ConeGeometry(0.16, 3.0, 6);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x0e3d3a, emissive: 0x18e0c8, emissiveIntensity: 1.3, roughness: 0.6 });
  for (let i = 0; i < 110; i++) {
    const x = (Math.random() - 0.5) * 500, z = (Math.random() - 0.5) * 500;
    const s = 0.6 + Math.random() * 1.4;
    const m = new THREE.Mesh(stalkGeo, stalkMat);
    m.position.set(x, terrainH(x, z) + 1.4 * s, z);
    m.scale.setScalar(s);
    m.rotation.z = (Math.random() - 0.5) * 0.25;
    scene.add(m);
    const gl = new THREE.Sprite(stalkGlow);
    gl.scale.set(3 * s, 3 * s, 1);
    gl.position.set(x, terrainH(x, z) + 3 * s, z);
    scene.add(gl);
  }
}

// drifting spores
const spores = (() => {
  const n = 450, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 480;
    pos[i * 3 + 1] = 2 + Math.random() * 45;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 480;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fd8ff, size: 0.55, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(p);
  return p;
})();

/* ---------------- entities ---------------- */
function glowMat(color, intensity) {
  return new THREE.MeshStandardMaterial({ color: 0x0b0b14, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
}

const o2Items = [];
{
  const geo = new THREE.CylinderGeometry(0.35, 0.35, 1.15, 10);
  const mat = glowMat(0x38e8ff, 2.4);
  const spots = [[5, 150], [25, 95], [10, 60], [-20, 10], [-60, -15], [-35, -90], [-10, -140], [55, 130]];
  for (const [x, z] of spots) {
    const m = new THREE.Mesh(geo, mat);
    const y = terrainH(x, z) + 1.1;
    m.position.set(x, y, z);
    scene.add(m);
    o2Items.push({ mesh: m, baseY: y, phase: Math.random() * 6, done: false });
  }
}

const LOGS = [
  { title: 'Log 044 — Dr. Elara Voss', text: 'The terraforming engines stopped on day 212. Nothing broke. Every diagnostic reads green. They simply... refused. As if the planet asked them a question and they had no answer.' },
  { title: 'Log 051 — Dr. Elara Voss', text: 'We triangulated the signal today. It is not coming from orbit. It is not coming from Earth. By every measurement we own, it is older than Earth.' },
  { title: 'Log 058 — Tech Okafor', text: 'We dug under the eastern ridge. Forty meters down the rock stopped being rock. It is a shell. Smooth. Warm. And something inside it ticks once every nine seconds.' },
  { title: 'Log 063 — Cmdr. R. Ashwood', text: 'Evacuation approved. The last shuttle left with forty souls for orbit. Telemetry tracked it for ninety seconds. Then it was gone. Not destroyed. Gone. I am ordering everyone below ground.' },
  { title: 'Log 070 — Dr. Elara Voss', text: 'Every night the ground hums the same seven notes. Yuki hummed them back on a dare. In the morning her bunk was empty and her boots were full of grey dust.' },
  { title: 'Log 077 — Final Entry', text: 'If anyone finds this: the signal is not a distress call. It is a countdown. And yesterday, somewhere beneath the final beacon, it reached zero.' },
];
const logItems = [];
{
  const geo = new THREE.OctahedronGeometry(0.55, 0);
  const mat = glowMat(0xE11D48, 2.2);
  const spots = [[20, 120], [-25, 55], [45, 15], [-70, -60], [-20, -115], [60, -30]];
  LOGS.forEach((lg, i) => {
    const [x, z] = spots[i];
    const m = new THREE.Mesh(geo, mat);
    const y = terrainH(x, z) + 1.3;
    m.position.set(x, y, z);
    scene.add(m);
    logItems.push({ mesh: m, baseY: y, phase: Math.random() * 6, done: false, ...lg });
  });
}

const beacons = [];
function makeBeacon(x, z, kind) {
  const g = new THREE.Group();
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.95, 6.5, 8), glowMat(0xbfefff, 1.1));
  pillar.position.y = 3.2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.13, 8, 26), glowMat(0x38e8ff, 2.6));
  ring.position.y = 6.8; ring.rotation.x = Math.PI / 2;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.5, 90, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x66e6ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  );
  beam.position.y = 45;
  const light = new THREE.PointLight(0x66e6ff, 2.5, 70);
  light.position.y = 8;
  g.add(pillar, ring, beam, light);
  g.position.set(x, terrainH(x, z), z);
  scene.add(g);
  return { x, z, kind, group: g, ring, beam, light };
}
beacons.push(makeBeacon(30, 80, 'relay'));
beacons.push(makeBeacon(-50, -40, 'relay'));
beacons.push(makeBeacon(0, -180, 'final'));
let activeBeacon = 0;
const OBJECTIVES = ['Reach Relay Beacon 1', 'Reach Relay Beacon 2', 'Reach the Final Signal'];

/* ---------------- player ---------------- */
const player = {
  pos: new THREE.Vector3(0, terrainH(0, 205) + 1.7, 205),
  vel: new THREE.Vector3(),
  yaw: 0, pitch: 0, onGround: true,
};
let bobT = 0;
camera.position.copy(player.pos);
camera.rotation.set(0, 0, 0, 'YXZ');

const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || G.state !== 'play') return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch - e.movementY * 0.0022));
});

canvas.addEventListener('click', () => {
  if (G.state === 'play' && document.pointerLockElement !== canvas) canvas.requestPointerLock();
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && G.state === 'play') {
    G.state = 'paused';
    $('pause').classList.remove('hide');
  }
});
$('pause').addEventListener('click', () => {
  $('pause').classList.add('hide');
  G.state = 'play';
  canvas.requestPointerLock();
});

/* ---------------- audio ---------------- */
let AC = null, humGain = null, windGain = null;
function initAudio() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    // wind: filtered noise
    const len = AC.sampleRate * 2;
    const buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    windGain = AC.createGain(); windGain.gain.value = 0.14;
    src.connect(lp); lp.connect(windGain); windGain.connect(AC.destination);
    src.start();
    // alien drone
    const o1 = AC.createOscillator(); o1.frequency.value = 55; o1.type = 'sawtooth';
    const o2 = AC.createOscillator(); o2.frequency.value = 55.7; o2.type = 'sawtooth';
    const dg = AC.createGain(); dg.gain.value = 0.028;
    const dlp = AC.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 240;
    o1.connect(dlp); o2.connect(dlp); dlp.connect(dg); dg.connect(AC.destination);
    o1.start(); o2.start();
    // beacon hum (gain driven by distance)
    const h = AC.createOscillator(); h.frequency.value = 320; h.type = 'sine';
    humGain = AC.createGain(); humGain.gain.value = 0;
    h.connect(humGain); humGain.connect(AC.destination);
    h.start();
  } catch (e) { AC = null; }
}
function blip(f1, f2) {
  if (!AC) return;
  const t = AC.currentTime;
  const o = AC.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + 0.16);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.16, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g); g.connect(AC.destination);
  o.start(t); o.stop(t + 0.32);
}

/* ---------------- UI helpers ---------------- */
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function openLog(item) {
  item.done = true; item.mesh.visible = false;
  G.logsFound++;
  blip(660, 990);
  G.state = 'log';
  document.exitPointerLock();
  $('logTitle').textContent = item.title;
  $('logText').textContent = item.text;
  $('logModal').classList.add('on');
}
$('logClose').addEventListener('click', () => {
  $('logModal').classList.remove('on');
  G.state = 'play';
  canvas.requestPointerLock();
});

function updateHUD() {
  $('o2bar').style.width = G.o2 + '%';
  $('enbar').style.width = G.energy + '%';
  $('hpbar').style.width = G.vitals + '%';
  $('o2num').textContent = Math.round(G.o2);
  $('ennum').textContent = Math.round(G.energy);
  $('hpnum').textContent = Math.round(G.vitals);
  $('o2wrap').classList.toggle('danger', G.o2 < 25);
  $('vignette').style.opacity = G.o2 < 30 ? ((30 - G.o2) / 30 * 0.85).toFixed(2) : 0;
  const b = beacons[Math.min(activeBeacon, beacons.length - 1)];
  const dx = b.x - player.pos.x, dz = b.z - player.pos.z;
  const dist = Math.hypot(dx, dz);
  $('beaconDist').textContent = Math.round(dist) + ' m';
  const thetaT = Math.atan2(dx, dz);
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const thetaF = Math.atan2(fx, fz);
  const rel = thetaF - thetaT;
  $('arrow').style.transform = 'rotate(' + rel.toFixed(2) + 'rad)';
  $('objectiveText').textContent = OBJECTIVES[Math.min(activeBeacon, OBJECTIVES.length - 1)];
}

/* ---------------- gameplay updates ---------------- */
function updatePlayer(dt) {
  const moving = keys['KeyW'] || keys['KeyA'] || keys['KeyS'] || keys['KeyD'];
  const sprint = (keys['ShiftLeft'] || keys['ShiftRight']) && moving && G.energy > 1;
  const speed = sprint ? 15 : 8;
  const f = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const r = new THREE.Vector3(-f.z, 0, f.x);
  let mx = 0, mz = 0;
  if (keys['KeyW']) { mx += f.x; mz += f.z; }
  if (keys['KeyS']) { mx -= f.x; mz -= f.z; }
  if (keys['KeyD']) { mx += r.x; mz += r.z; }
  if (keys['KeyA']) { mx -= r.x; mz -= r.z; }
  const len = Math.hypot(mx, mz);
  if (len > 0) { mx /= len; mz /= len; }
  const targetVx = mx * speed, targetVz = mz * speed;
  const k = Math.min(1, (player.onGround ? 12 : 4) * dt);
  player.vel.x += (targetVx - player.vel.x) * k;
  player.vel.z += (targetVz - player.vel.z) * k;
  player.vel.y -= 30 * dt;
  if (player.onGround && keys['Space']) { player.vel.y = 9.5; player.onGround = false; }
  player.pos.x += player.vel.x * dt;
  player.pos.z += player.vel.z * dt;
  player.pos.y += player.vel.y * dt;

  // rock collision (xz pushout)
  for (const rk of rocks) {
    const dx = player.pos.x - rk.m.position.x, dz = player.pos.z - rk.m.position.z;
    const d = Math.hypot(dx, dz), rr = rk.r + 0.6;
    if (d < rr && d > 0.001) {
      player.pos.x += dx / d * (rr - d);
      player.pos.z += dz / d * (rr - d);
    }
  }

  const groundY = terrainH(player.pos.x, player.pos.z) + 1.7;
  if (player.pos.y <= groundY) { player.pos.y = groundY; player.vel.y = 0; player.onGround = true; }
  else player.onGround = false;

  player.pos.x = Math.max(-270, Math.min(270, player.pos.x));
  player.pos.z = Math.max(-270, Math.min(270, player.pos.z));

  camera.position.copy(player.pos);
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  if (player.onGround && len > 0) {
    bobT += dt * (sprint ? 11 : 7);
    camera.position.y += Math.sin(bobT) * 0.06;
  }

  if (sprint) G.energy = Math.max(0, G.energy - 20 * dt);
  else G.energy = Math.min(100, G.energy + 9 * dt);
  G.o2 = Math.max(0, G.o2 - (0.55 + (sprint ? 0.6 : 0)) * dt);
  if (G.o2 <= 0) G.vitals = Math.max(0, G.vitals - 7 * dt);
  if (G.vitals <= 0) die();

  if (windGain) windGain.gain.value = 0.08 + (sprint ? 0.08 : 0);
}

function updateEntities(dt, t) {
  for (const it of o2Items) {
    if (it.done) continue;
    it.mesh.position.y = it.baseY + Math.sin(t * 2 + it.phase) * 0.25;
    it.mesh.rotation.y += dt * 1.6;
    if (G.state === 'play' && it.mesh.position.distanceTo(player.pos) < 2.4) {
      it.done = true; it.mesh.visible = false;
      G.o2 = Math.min(100, G.o2 + 30);
      blip(520, 880);
      toast('+30 Oxygen');
    }
  }
  for (const lg of logItems) {
    if (lg.done) continue;
    lg.mesh.position.y = lg.baseY + Math.sin(t * 2 + lg.phase) * 0.25;
    lg.mesh.rotation.y += dt * 1.1;
    if (G.state === 'play' && lg.mesh.position.distanceTo(player.pos) < 2.4) openLog(lg);
  }

  const b = beacons[Math.min(activeBeacon, beacons.length - 1)];
  for (let i = 0; i < beacons.length; i++) {
    const bb = beacons[i];
    bb.ring.rotation.z += dt * (i === activeBeacon ? 1.4 : 0.3);
    const pulse = i === activeBeacon ? 0.12 + 0.08 * Math.sin(t * 2.4) : 0.05;
    bb.beam.material.opacity = pulse;
  }
  if (humGain) {
    const d = Math.hypot(player.pos.x - b.x, player.pos.z - b.z);
    humGain.gain.value = Math.max(0, 1 - d / 45) * 0.12;
  }
  if (G.state === 'play') {
    const d = Math.hypot(player.pos.x - b.x, player.pos.z - b.z);
    if (d < 10) {
      if (b.kind === 'final') { finishGame(); return; }
      G.o2 = 100;
      b.light.color.set(0x39ff88);
      blip(880, 1320);
      toast('Relay Beacon Linked — Oxygen Restored');
      activeBeacon++;
    }
  }
}

/* ---------------- flow ---------------- */
function die() {
  if (G.state === 'dead') return;
  G.state = 'dead';
  document.exitPointerLock();
  $('death').classList.remove('hide');
}

function finishGame() {
  if (G.state === 'end') return;
  G.state = 'end';
  blip(440, 1760);
  document.exitPointerLock();
  const secs = Math.round((performance.now() - G.startTime) / 1000);
  const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
  $('endStats').innerHTML = '<span>' + G.logsFound + ' / 6 logs recovered</span><span>mission time ' + mm + ':' + ss + '</span>';
  $('end').classList.remove('hide');
}

/* intro lines */
{
  const lines = ['Year 2189', 'Earth is silent', 'Colony Kepler-9 went dark 47 days ago', 'You are Recon Officer ARIA-7', 'Find the signal. Survive.'];
  const box = $('introLines');
  lines.forEach((ln, i) => {
    const d = document.createElement('div');
    d.textContent = ln;
    d.style.animationDelay = (0.5 + i * 0.75) + 's';
    box.appendChild(d);
  });
}

let cineT = 0;
const cineFrom = new THREE.Vector3(0, 150, 240);
const cineTo = player.pos.clone();
$('beginBtn').addEventListener('click', () => {
  initAudio();
  $('intro').classList.add('hide');
  G.state = 'cine';
  cineT = 0;
  try { canvas.requestPointerLock(); } catch (e) {}
});

/* ---------------- main loop ---------------- */
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (G.state === 'cine') {
    cineT += dt / 4.5;
    const e = 1 - Math.pow(1 - Math.min(1, cineT), 3);
    camera.position.lerpVectors(cineFrom, cineTo, e);
    camera.lookAt(0, terrainH(0, -180) + 8, -180);
    if (cineT >= 1) {
      G.state = 'play';
      G.startTime = performance.now();
      $('hud').classList.add('on');
    }
  } else if (G.state === 'play') {
    updatePlayer(dt);
    updateHUD();
  }

  updateEntities(dt, t);
  {
    const arr = spores.geometry.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] += dt * 0.6;
      if (arr[i + 1] > 50) arr[i + 1] = 2;
    }
    spores.geometry.attributes.position.needsUpdate = true;
  }

  skyGroup.position.copy(camera.position);
  skyGroup.rotation.y += dt * 0.004;

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
