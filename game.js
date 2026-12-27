/* AFTER EARTH — Citadel Protocol | Core Engine, Physics, Camera, Combat, Abilities, UI & Game Loop */
import * as THREE from './lib/three.module.js';
import { clamp, lerp, lerpAngle, wrapAngle, fmtDist } from './js/util.js';
import {
  OVERLOOK_POS, CITADEL_CENTER, CITADEL_Y, CITY_Y, WATER_Y, WORLD_LIMIT, POIS,
  terrainHeight, isInWater, isRoadSurface, riverDist,
} from './js/worldData.js';
import { createTextureBank } from './js/textures.js';
import { buildWorld, WEATHER_MODES } from './js/world.js';
import { HERO_PRESETS, makeHeroRig, makeDrLin, makeOM8, makeSentinel } from './js/characters.js';
import { VEHICLE_SPECS, createVehicleInstance, stepVehiclePhysics } from './js/vehicles.js';
import { buildCityAI } from './js/ai.js';
import { MAIN_MISSION, DR_LIN_POS, SENTINEL_SPAWNS } from './js/missions.js';
import { createMapSystem } from './js/map.js';
import { Sfx } from './js/audio.js';
import { loadSettings, saveSettings, listSlots, saveSlot, loadSlot, latestSlotIndex, formatSlotTime } from './js/save.js';

const $ = (id) => document.getElementById(id);

/* ==================== 1. Renderer & Scene ==================== */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.12, 1600);
scene.add(camera);

const settings = loadSettings();
const isSoftwareGL = (() => {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const r = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software/i.test(r);
  } catch (e) { return false; }
})();
const texBank = createTextureBank(renderer);
const world = buildWorld(scene, texBank, renderer);
const cityAI = buildCityAI(scene, texBank);
const mapSys = createMapSystem($('minimap'), $('fullMap'));

function applyQuality(tier) {
  settings.quality = tier;
  saveSettings(settings);
  const pr = isSoftwareGL ? 1.0 : (tier === 'ultra' ? Math.min(devicePixelRatio || 1, 2) : tier === 'high' ? Math.min(devicePixelRatio || 1, 1.5) : 1.0);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = tier !== 'low';
  world.applyQuality(isSoftwareGL && (tier === 'ultra' || tier === 'high') ? 'medium' : tier);
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  applyQuality(settings.quality);
});
applyQuality(settings.quality);

/* ==================== 2. Entities (Hero, Partner Drone, Dr. Lin, Vehicles, Sentinels) ==================== */
let heroLook = { ...HERO_PRESETS.kael, preset: 'kael' };
const hero = makeHeroRig(texBank, heroLook);
scene.add(hero.group);

const om8 = makeOM8(texBank);
scene.add(om8.group);

const drLin = makeDrLin(texBank);
drLin.group.position.set(DR_LIN_POS.x, DR_LIN_POS.y, DR_LIN_POS.z);
scene.add(drLin.group);

const vehicles = [
  createVehicleInstance(texBank, 'atlas'),
  createVehicleInstance(texBank, 'apex'),
  createVehicleInstance(texBank, 'strider'),
];
vehicles.forEach((v) => scene.add(v.root));

const sentinels = SENTINEL_SPAWNS.map((sp) => {
  const s = makeSentinel(texBank);
  s.group.position.set(sp.x, sp.y, sp.z);
  s.home = new THREE.Vector3(sp.x, sp.y, sp.z);
  s.patrolAng = Math.random() * Math.PI * 2;
  scene.add(s.group);
  return s;
});

/* World-space golden mission diamond beacon */
const beaconMesh = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.65, 0),
  new THREE.MeshBasicMaterial({ color: 0xffce44 })
);
const beaconHalo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: texBank.glowTex('rgba(255,208,72,1)', 64), transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false,
}));
beaconHalo.scale.set(5, 5, 1);
beaconMesh.add(beaconHalo);
scene.add(beaconMesh);

/* Expanding shockwave rings for EMP [3] & Recon Scan [4] */
const shockwaves = [];
function spawnShockwave(origin, color, maxRadius, dur = 0.75) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.3, 40),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(origin.x, origin.y + 0.9, origin.z);
  scene.add(mesh);
  shockwaves.push({ mesh, t: 0, dur, maxRadius });
}

/* ==================== 3. Player & Game State ==================== */
const player = {
  pos: new THREE.Vector3(OVERLOOK_POS.x, terrainHeight(OVERLOOK_POS.x, OVERLOOK_POS.z), OVERLOOK_POS.z),
  yaw: Math.PI, // facing -Z toward Research Citadel!
  vy: 0,
  onGround: true,
  hp: 100, maxHp: 100,
  stamina: 100,
  level: 15, xp: 0,
  ammo: 30, magSize: 30, reserve: 120,
  reloadT: 0, shootCd: 0,
  missionIdx: 0,
  sentinelsDown: 0,
  shardsFound: 0,
  crouch: false,
  speed: 0,
};

let inGame = false;
let paused = false;
let openModalId = null;
let inVehicle = null;
let camYaw = 0;       // 0 looks straight down -Z toward the Citadel & Moon!
let camPitch = -0.10;
let camMode = settings.cam || 'tpp';
let aiming = false;
let timeT = 0.76;     // golden sunset matching Screenshot 1!
let weatherAutoT = 48;
let curWeatherIdx = 0;
let alertPos = null, alertTimer = 0;
let activeGarageVeh = 0;
let footstepT = 0;
let lastHeroYaw = player.yaw;

// Ability cooldowns [Dash, Medkit, EMP, Scan]
const abMax = [6, 14, 12, 9];
const abCd = [0, 0, 0, 0];

// VFX pools
const tracers = [];
const sparks = [];
const enemyBolts = [];
function spawnSparkBurst(pos, color = 0xffcf70, count = 8) {
  for (let i = 0; i < count; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texBank.glowTex('rgba(255,220,160,1)', 32), color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.scale.setScalar(0.32 + Math.random() * 0.25);
    sp.position.copy(pos);
    sp.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 9, 2 + Math.random() * 5, (Math.random() - 0.5) * 9), life: 0.35 + Math.random() * 0.25 };
    scene.add(sp); sparks.push(sp);
  }
}

/* ==================== 4. HUD / Toast / Dialogue Helpers ==================== */
function toast(msg, warn = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (warn ? ' warn' : '');
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; }, 2800);
  setTimeout(() => el.remove(), 3300);
}
function banner(msg) {
  const b = $('banner');
  b.textContent = msg; b.style.opacity = '1';
  setTimeout(() => { b.style.opacity = '0'; }, 3100);
}

let dlgQueue = [], dlgAfter = null, dlgTimer = 0;
function say(lines, after = null) {
  if (!lines || !lines.length) { if (after) after(); return; }
  dlgQueue = lines.slice(); dlgAfter = after;
  $('dialogue').style.display = 'block';
  $('lbTop').style.height = '7vh';
  $('lbBot').style.height = '7vh';
  nextDialogueLine();
}
function nextDialogueLine() {
  if (!dlgQueue.length) {
    $('dialogue').style.display = 'none';
    $('lbTop').style.height = '0'; $('lbBot').style.height = '0';
    const cb = dlgAfter; dlgAfter = null;
    if (cb) cb();
    return;
  }
  const ln = dlgQueue.shift();
  $('dlgWho').textContent = ln.who;
  $('dlgText').textContent = ln.text;
  dlgTimer = Math.max(3.6, ln.text.length * 0.055);
  Sfx.radio();
}
$('dialogue').addEventListener('click', () => nextDialogueLine());

/* ==================== 5. Collision Helper ==================== */
function collideXZ(nx, nz, radius = 0.55) {
  let x = clamp(nx, -WORLD_LIMIT, WORLD_LIMIT);
  let z = clamp(nz, -WORLD_LIMIT, WORLD_LIMIT);
  for (const c of world.colliders) {
    if (c.r !== undefined) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d < c.r + radius) {
        const push = (c.r + radius) / (d || 0.001);
        x = c.x + dx * push; z = c.z + dz * push;
      }
    } else {
      const dx = x - c.x, dz = z - c.z;
      const hx = c.hw + radius, hz = c.hd + radius;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        if (hx - Math.abs(dx) < hz - Math.abs(dz)) x = c.x + Math.sign(dx || 1) * hx;
        else z = c.z + Math.sign(dz || 1) * hz;
      }
    }
  }
  return [x, z];
}

/* ==================== 6. Combat, Reload & Abilities ==================== */
function fireRifle() {
  if (player.reloadT > 0 || player.shootCd > 0) return;
  if (player.ammo <= 0) { startReload(); return; }
  player.shootCd = 0.115;
  player.ammo--;
  Sfx.shot('rifle');
  alertPos = player.pos.clone(); alertTimer = 1.0;

  hero.setRifleEquipped(true);
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const origin = camera.position.clone().addScaledVector(dir, 1.4);

  // Tracer visual bolt
  const end = origin.clone().addScaledVector(dir, 90);
  const tGeo = new THREE.BufferGeometry().setFromPoints([origin.clone().add(new THREE.Vector3(0.08, -0.1, 0)), end]);
  const tMat = new THREE.LineBasicMaterial({ color: 0xffdf99, transparent: true, opacity: 0.85 });
  const tLine = new THREE.Line(tGeo, tMat);
  scene.add(tLine); tracers.push({ line: tLine, life: 0.06 });

  // Hit detection against Sentinel drones
  for (const s of sentinels) {
    if (s.dead) continue;
    const to = s.group.position.clone().sub(origin);
    const dist = to.length();
    if (dist > 120) continue;
    if (dir.angleTo(to.normalize()) < 0.055 + 1.1 / dist) {
      s.hp -= 28 * (heroLook.perk?.dmg || 1);
      Sfx.hit();
      spawnSparkBurst(s.group.position, 0xffaa44, 10);
      if (s.hp <= 0) destroySentinel(s);
      break;
    }
  }
  if (player.ammo === 0) startReload();
}

function startReload() {
  if (player.reloadT > 0 || player.ammo >= player.magSize || player.reserve <= 0) return;
  player.reloadT = 1.35;
  toast('Reloading...');
  Sfx.ui();
}

function destroySentinel(s) {
  s.dead = true;
  s.group.visible = false;
  spawnSparkBurst(s.group.position, 0xff5a32, 22);
  spawnShockwave(s.group.position, 0xff7040, 8, 0.55);
  Sfx.kill();
  player.sentinelsDown++;
  player.xp += 120;
  toast('Sentinel disabled +120 XP');
}

function useAbility(idx) {
  if (!inGame || paused || openModalId || abCd[idx] > 0) return;
  if (idx === 0) {
    // Kinetic Dash
    abCd[0] = abMax[0];
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const [nx, nz] = collideXZ(player.pos.x + fx * 11, player.pos.z + fz * 11, 0.6);
    player.pos.x = nx; player.pos.z = nz; player.pos.y = terrainHeight(nx, nz);
    spawnShockwave(player.pos, 0x38d2ff, 4.5, 0.45);
    Sfx.jump();
    toast('Kinetic Dash');
  } else if (idx === 1) {
    // Medkit Stim
    if (player.hp >= player.maxHp) { toast('Health already full'); return; }
    abCd[1] = abMax[1];
    player.hp = Math.min(player.maxHp, player.hp + 48);
    spawnShockwave(player.pos, 0x4eff9c, 4.0, 0.6);
    Sfx.heal();
    toast('Medkit Stim +48 HP');
  } else if (idx === 2) {
    // EMP Pulse — stuns Sentinel drones & bursts cyan ring!
    abCd[2] = abMax[2];
    spawnShockwave(player.pos, 0x42e2ff, 26, 0.85);
    Sfx.shot('emp');
    let hit = 0;
    for (const s of sentinels) {
      if (!s.dead && s.group.position.distanceTo(player.pos) < 28) {
        s.empTimer = 6.0;
        s.hp -= 38;
        hit++;
        spawnSparkBurst(s.group.position, 0x38e2ff, 14);
        if (s.hp <= 0) destroySentinel(s);
      }
    }
    toast(hit ? `EMP stunned ${hit} Sentinel(s)!` : 'EMP Pulse deployed');
  } else if (idx === 3) {
    // Recon Scan
    abCd[3] = abMax[3];
    spawnShockwave(player.pos, 0xffd24c, 42, 1.15);
    Sfx.scan();
    const tgt = getMissionTarget();
    if (tgt) toast(`Scan: Objective ${fmtDist(Math.hypot(player.pos.x - tgt.x, player.pos.z - tgt.z))} away`);
    else toast('Scan complete: Free roam district active');
  }
}

/* ==================== 7. Vehicles & Contextual Interactions ==================== */
function toggleVehicle() {
  if (inVehicle) {
    const v = inVehicle;
    inVehicle = null;
    v.speed = 0;
    const exitX = v.pos.x - Math.cos(v.yaw) * 2.5;
    const exitZ = v.pos.z + Math.sin(v.yaw) * 2.5;
    const [cx, cz] = collideXZ(exitX, exitZ, 0.6);
    player.pos.set(cx, terrainHeight(cx, cz), cz);
    hero.group.visible = true;
    $('weaponBox').style.display = 'flex';
    $('speedoBox').style.display = 'none';
    toast('Exited ' + v.spec.name);
    Sfx.door();
    return;
  }
  let best = null, bd = 6.5;
  for (const v of vehicles) {
    const d = v.pos.distanceTo(player.pos);
    if (d < bd) { bd = d; best = v; }
  }
  if (best) {
    inVehicle = best;
    hero.group.visible = false;
    $('weaponBox').style.display = 'none';
    $('speedoBox').style.display = 'flex';
    $('vehNameLbl').textContent = best.spec.name;
    camYaw = best.yaw + Math.PI;
    toast(`${best.spec.name} — W/S Drive, A/D Steer, Space Drift, L Lights, F Exit`);
    Sfx.door();
  } else {
    toast('No vehicle nearby (check green icons on map)', true);
  }
}

function getNearestInteract() {
  // Research Citadel Lobby / Dr. Elena Lin
  if (Math.hypot(player.pos.x - DR_LIN_POS.x, player.pos.z - DR_LIN_POS.z) < 7.5 && player.missionIdx === 3) {
    return { kind: 'citadel_core', label: '[E] Sync Signal Core with Dr. Elena Lin' };
  }
  // Meridian Auto Garage
  if (Math.hypot(player.pos.x - 32, player.pos.z - 12) < 11) {
    return { kind: 'garage', label: '[E] Open Meridian Auto Garage' };
  }
  // Aegis Medical Clinic
  if (Math.hypot(player.pos.x - (-32), player.pos.z - (-41)) < 9) {
    return { kind: 'clinic', label: '[E] Aegis Clinic — Full Restore' };
  }
  // Nearby vehicle prompt
  if (!inVehicle) {
    for (const v of vehicles) {
      if (v.pos.distanceTo(player.pos) < 5.5) return { kind: 'veh', label: `[F] Drive ${v.spec.name}` };
    }
  }
  return null;
}

function doInteract() {
  const n = getNearestInteract();
  if (!n) return;
  if (n.kind === 'garage') openModal('modalGarage');
  else if (n.kind === 'clinic') {
    player.hp = player.maxHp; player.stamina = 100;
    Sfx.heal(); toast('Aegis Clinic: Vitals restored to 100%');
  } else if (n.kind === 'citadel_core' && player.missionIdx === 3) {
    advanceMission(4);
  }
}

/* ==================== 8. Mission Progression ==================== */
function getMissionTarget() {
  const m = MAIN_MISSION[player.missionIdx];
  return m && m.target ? m.target : null;
}

function advanceMission(idx) {
  player.missionIdx = idx;
  const m = MAIN_MISSION[idx];
  if (!m) return;
  banner(idx === 4 ? 'MISSION COMPLETE — SIGNAL RESTORED' : 'OBJECTIVE UPDATED');
  $('missionObj').textContent = m.objective;
  Sfx.quest();
  say(m.dialogue);
  if (idx === 4) {
    player.level = 16;
    player.xp += 500;
    $('lvlBadge').textContent = 'Lv. ' + player.level;
    world.citadelDoorsOpen = true;
    saveSlot(0, buildSaveData());
  }
}

function updateMissionAndWorldTriggers(dt) {
  const px = player.pos.x, pz = player.pos.z;
  // Auto-open Citadel lobby glass doors when player approaches & drones cleared (or free roam)
  const nearDoor = Math.hypot(px - CITADEL_CENTER.x, pz - (CITADEL_CENTER.z + 29)) < 14;
  world.citadelDoorsOpen = nearDoor && (player.missionIdx >= 3);

  // Helios Petrol Station auto-refuel!
  if (inVehicle && Math.hypot(px - 32, pz - (-50)) < 14) {
    if (inVehicle.fuel < 100) {
      inVehicle.fuel = Math.min(100, inVehicle.fuel + dt * 32);
    }
  }

  // Collectible Signal Shards
  for (const sh of world.shards) {
    if (!sh.taken && Math.hypot(px - sh.x, pz - sh.z) < 3.4) {
      sh.taken = true; sh.mesh.visible = false;
      player.shardsFound++;
      player.xp += 150;
      Sfx.pickup();
      toast(`${sh.name} recovered! (${player.shardsFound}/3) +150 XP`);
    }
  }

  // Mission stage triggers
  if (player.missionIdx === 0 && Math.hypot(px - 0, pz - 86) < 18) {
    advanceMission(1);
  } else if (player.missionIdx === 1 && Math.hypot(px - 0, pz - (-116)) < 22) {
    advanceMission(2);
  } else if (player.missionIdx === 2) {
    $('missionObj').textContent = `Disable rogue Sentinel Drones (${player.sentinelsDown}/3)`;
    if (player.sentinelsDown >= 3) advanceMission(3);
  }

  // Sentinel Drone AI (active in Act 2 or when provoked nearby!)
  for (const s of sentinels) {
    if (s.dead) continue;
    s.patrolAng += dt * 0.7;
    if (s.empTimer > 0) {
      s.empTimer -= dt;
      s.eyeMat.color.setHex(0x38d2ff);
      s.group.position.y = lerp(s.group.position.y, s.home.y - 1.2, dt * 4);
      continue;
    }
    s.eyeMat.color.setHex(0xff2f4a);
    const dToP = s.group.position.distanceTo(player.pos);
    if (player.missionIdx >= 1 && dToP < 44) {
      const to = new THREE.Vector3(player.pos.x - s.group.position.x, 0, player.pos.z - s.group.position.z);
      const len = to.length() || 1;
      if (len > 14) {
        s.group.position.x += (to.x / len) * 4.2 * dt;
        s.group.position.z += (to.z / len) * 4.2 * dt;
      }
      s.group.position.y = s.home.y + Math.sin(performance.now() * 0.003 + s.patrolAng) * 0.5;
      s.group.lookAt(player.pos.x, player.pos.y + 1.3, player.pos.z);

      s.shootCd -= dt;
      if (s.shootCd <= 0 && dToP < 36) {
        s.shootCd = 2.0 + Math.random() * 1.1;
        const dir = player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(s.group.position).normalize();
        const bm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b52 }));
        bm.position.copy(s.group.position); scene.add(bm);
        enemyBolts.push({ mesh: bm, dir, life: 2.2 });
        Sfx.tone(260, 0.09, 'sawtooth', 0.08, -90);
      }
    } else {
      s.group.position.x = s.home.x + Math.cos(s.patrolAng) * 5;
      s.group.position.z = s.home.z + Math.sin(s.patrolAng) * 3;
      s.group.position.y = s.home.y + Math.sin(s.patrolAng * 2) * 0.35;
    }
    if (s.hpFg) s.hpFg.scale.x = Math.max(0.02, (s.hp / s.maxHp));
  }
}

/* ==================== 9. Input Handling (Pointer Lock + Click-Drag Fallback!) ==================== */
const keys = {};
let dragging = false, lastMX = 0, lastMY = 0;

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyM' && inGame && !paused) {
    if (openModalId === 'modalMap') closeModal('modalMap');
    else openModal('modalMap');
    return;
  }
  if (e.code === 'Escape') {
    if (openModalId) { closeModal(openModalId); return; }
    if (inGame) togglePause();
    return;
  }
  if (!inGame || paused || openModalId) return;
  if (e.code === 'KeyF') toggleVehicle();
  if (e.code === 'KeyE') doInteract();
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyV') cycleCam();
  if (e.code === 'Digit1') useAbility(0);
  if (e.code === 'Digit2') useAbility(1);
  if (e.code === 'Digit3') useAbility(2);
  if (e.code === 'Digit4') useAbility(3);
  if (e.code === 'KeyL' && inVehicle) { inVehicle.headlightsOn = !inVehicle.headlightsOn; toast('Headlights ' + (inVehicle.headlightsOn ? 'ON' : 'AUTO')); }
  if (e.code === 'KeyZ' && inVehicle) inVehicle.indicator = inVehicle.indicator === -1 ? 0 : -1;
  if (e.code === 'KeyX' && inVehicle) inVehicle.indicator = inVehicle.indicator === 1 ? 0 : 1;
  if (e.code === 'KeyH' && inVehicle) Sfx.horn();
  if (e.code === 'Space' && $('dialogue').style.display === 'block') { e.preventDefault(); nextDialogueLine(); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

canvas.addEventListener('mousedown', (e) => {
  if (!inGame || paused || openModalId) return;
  Sfx.init(); Sfx.resume();
  if (e.button === 2) { aiming = true; return; }
  if (e.button === 0) {
    dragging = true; lastMX = e.clientX; lastMY = e.clientY;
    if (document.pointerLockElement === canvas) fireRifle();
  }
});
addEventListener('mouseup', (e) => {
  if (e.button === 2) aiming = false;
  if (e.button === 0) dragging = false;
});
canvas.addEventListener('dblclick', () => {
  if (inGame && !paused && !openModalId && document.pointerLockElement !== canvas) {
    try { canvas.requestPointerLock(); } catch (err) {}
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!inGame || paused || openModalId) return;
  let dx = 0, dy = 0;
  if (document.pointerLockElement === canvas) { dx = e.movementX; dy = e.movementY; }
  else if (dragging) { dx = e.clientX - lastMX; dy = e.clientY - lastMY; lastMX = e.clientX; lastMY = e.clientY; }
  else return;
  const sens = (aiming ? 0.0014 : 0.0024) * settings.sens;
  camYaw -= dx * sens;
  camPitch = clamp(camPitch - dy * sens * (settings.invertY ? -1 : 1), -0.95, 0.72);
});

function cycleCam() {
  const order = ['tpp', 'tppfar', 'fpp'];
  camMode = order[(order.indexOf(camMode) + 1) % order.length];
  settings.cam = camMode; saveSettings(settings);
  hero.group.visible = !inVehicle && camMode !== 'fpp';
  $('crosshair').style.display = (camMode === 'fpp' || aiming) && !inVehicle ? 'block' : 'none';
  toast('Camera: ' + camMode.toUpperCase());
}

/* ==================== 10. Player & Camera Simulation ==================== */
function updatePlayer(dt) {
  if (inVehicle) {
    const v = inVehicle;
    stepVehiclePhysics(v, dt, {
      throttle: keys.KeyW || keys.ArrowUp ? 1 : 0,
      brake: keys.KeyS || keys.ArrowDown ? 1 : 0,
      steerIn: (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0),
      handbrake: !!keys.Space,
    }, collideXZ, world.nightFactor, world.rainIntensity);
    player.pos.copy(v.pos);
    player.yaw = v.yaw;
    player.speed = Math.abs(v.speed);
    // Gentle camera align when driving forward
    if (Math.abs(v.speed) > 1.2 && !dragging) {
      camYaw = lerpAngle(camYaw, v.yaw + Math.PI, Math.min(1, dt * 2.1));
    }
    return;
  }

  const fwdIn = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const strIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const moving = !!(fwdIn || strIn);
  const sprint = moving && !!keys.ShiftLeft && player.stamina > 2 && !keys.KeyC;
  player.crouch = !!keys.KeyC;

  const baseSpd = (sprint ? 9.8 : player.crouch ? 3.1 : 5.6) * (heroLook.perk?.speed || 1);
  let vx = 0, vz = 0;
  if (moving) {
    const s = Math.sin(camYaw), c = Math.cos(camYaw);
    vx = -s * fwdIn + c * strIn;
    vz = -c * fwdIn - s * strIn;
    const l = Math.hypot(vx, vz) || 1;
    vx = (vx / l) * baseSpd;
    vz = (vz / l) * baseSpd;
    if (sprint) player.stamina = Math.max(0, player.stamina - 16 * dt);
  }
  if (!sprint) player.stamina = Math.min(100, player.stamina + 13 * dt);

  player.speed = Math.hypot(vx, vz);
  const [nx, nz] = collideXZ(player.pos.x + vx * dt, player.pos.z + vz * dt, 0.55);
  player.pos.x = nx; player.pos.z = nz;

  const swim = isInWater(nx, nz);
  const groundY = swim ? WATER_Y - 0.85 : terrainHeight(nx, nz);
  if (keys.Space && player.onGround && !swim) {
    player.vy = 7.8; player.onGround = false; Sfx.jump();
  }
  player.vy = swim ? 0 : player.vy - 20 * dt;
  player.pos.y += player.vy * dt;
  if (player.pos.y <= groundY) {
    player.pos.y = groundY; player.vy = 0; player.onGround = true;
  }

  // Smooth facing toward move dir or camera aim
  const tgtYaw = (aiming || camMode === 'fpp') ? camYaw + Math.PI : (moving ? Math.atan2(vx, vz) : player.yaw);
  player.yaw = lerpAngle(player.yaw, tgtYaw, Math.min(1, dt * 11));
  const turnDelta = wrapAngle(player.yaw - lastHeroYaw);
  lastHeroYaw = player.yaw;

  hero.group.position.copy(player.pos);
  hero.group.rotation.y = player.yaw;
  hero.animate(dt, { speed: player.speed, sprint, crouch: player.crouch, airborne: !player.onGround, swim, aiming, turnDelta });

  // Surface-aware footsteps
  if (moving && (player.onGround || swim)) {
    footstepT += dt;
    const rate = sprint ? 0.28 : 0.44;
    if (footstepT >= rate) {
      footstepT = 0;
      Sfx.step(swim ? 'water' : isRoadSurface(nx, nz) ? 'road' : 'rock');
    }
  }

  // Reload & auto-fire when pointer-locked holding LMB
  if (player.reloadT > 0) {
    player.reloadT -= dt;
    if (player.reloadT <= 0) {
      const need = player.magSize - player.ammo;
      const take = Math.min(need, player.reserve);
      player.ammo += take; player.reserve -= take;
    }
  }
  if (player.shootCd > 0) player.shootCd -= dt;
  if (dragging && document.pointerLockElement === canvas && !inVehicle) fireRifle();
}

function updateCamera(dt) {
  if (!inGame) {
    // Scenic slow cliffside camera drift behind protagonist framing Valley + Citadel + Moon!
    const t = performance.now() * 0.0002;
    camera.position.set(OVERLOOK_POS.x + 1.2 + Math.sin(t) * 1.4, hero.group.position.y + 2.55, OVERLOOK_POS.z + 5.8);
    camera.lookAt(0, 19.5, -140);
    return;
  }

  if (camMode === 'fpp' && !inVehicle) {
    camera.position.set(player.pos.x, player.pos.y + (player.crouch ? 1.15 : 1.65), player.pos.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = camYaw; camera.rotation.x = camPitch;
    hero.group.visible = false;
  } else if (camMode === 'fpp' && inVehicle) {
    const v = inVehicle;
    const cx = v.pos.x + Math.sin(v.yaw) * 0.35;
    const cz = v.pos.z + Math.cos(v.yaw) * 0.35;
    camera.position.set(cx, v.pos.y + v.spec.hgt - 0.16, cz);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = v.yaw + Math.PI; camera.rotation.x = camPitch * 0.5;
  } else {
    const back = inVehicle ? (camMode === 'tppfar' ? 11.5 : 8.2) : (aiming ? 2.5 : camMode === 'tppfar' ? 6.6 : 4.2);
    const side = inVehicle ? 0 : (aiming ? 0.72 : 0.42);
    const up = inVehicle ? 3.2 : (aiming ? 1.72 : 2.18);
    const offX = Math.sin(camYaw) * back + Math.cos(camYaw) * side;
    const offZ = Math.cos(camYaw) * back - Math.sin(camYaw) * side;
    const cx = player.pos.x + offX;
    const cz = player.pos.z + offZ;
    let cy = player.pos.y + up - Math.sin(camPitch) * (back * 0.65);
    cy = Math.max(cy, terrainHeight(cx, cz) + 0.75);
    camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 11));
    const lookTgt = new THREE.Vector3(player.pos.x, player.pos.y + (inVehicle ? 1.35 : 1.55), player.pos.z);
    camera.lookAt(lookTgt.x - Math.sin(camYaw) * 8, lookTgt.y + Math.sin(camPitch) * 6, lookTgt.z - Math.cos(camYaw) * 8);
    hero.group.visible = !inVehicle;
  }
  const tgtFov = aiming ? 48 : inVehicle ? 64 + Math.min(14, player.speed * 0.35) : 62;
  camera.fov = lerp(camera.fov, tgtFov, Math.min(1, dt * 8));
  camera.updateProjectionMatrix();
  $('crosshair').style.display = (camMode === 'fpp' || aiming) && !inVehicle ? 'block' : 'none';
  $('windshieldRain').style.opacity = (inVehicle && camMode === 'fpp' && world.rainIntensity > 0.25) ? String(world.rainIntensity * 0.9) : '0';
}

/* ==================== 11. Compass, HUD & Minimap Update ==================== */
const CARDINALS = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
function updateCompass() {
  const track = $('compassTrack');
  // Convert camera heading to compass bearing (0 deg = North/-Z, 90 = East/+X)
  const headingDeg = (((-camYaw * 180 / Math.PI) % 360) + 360) % 360;
  let html = '';
  for (const [lbl, deg] of CARDINALS) {
    let diff = deg - headingDeg;
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    if (Math.abs(diff) <= 68) {
      const pct = 50 + (diff / 68) * 48;
      html += `<span class="cTick" style="left:${pct}%">${lbl}</span>`;
    }
  }
  track.innerHTML = html;

  const tgt = mapSys.getWaypoint() || getMissionTarget();
  const mk = $('compassMarker');
  if (tgt) {
    const ang = Math.atan2(tgt.x - player.pos.x, -(tgt.z - player.pos.z)) * 180 / Math.PI;
    let diff = ang - headingDeg;
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    const pct = clamp(50 + (diff / 68) * 48, 4, 96);
    mk.style.left = pct + '%';
    mk.style.display = 'block';
  } else mk.style.display = 'none';
}

let fpsAcc = 0, fpsCnt = 0, fpsShown = 60, uiT = 0;
function updateHUD(dt) {
  $('hpBar').firstElementChild.style.width = clamp((player.hp / player.maxHp) * 100, 0, 100) + '%';
  $('stamBar').firstElementChild.style.width = clamp(player.stamina, 0, 100) + '%';
  $('ammoNow').textContent = player.ammo;
  $('ammoRes').textContent = player.reserve;
  $('ammoBar').firstElementChild.style.width = ((player.ammo / player.magSize) * 100) + '%';

  for (let i = 0; i < 4; i++) {
    if (abCd[i] > 0) abCd[i] = Math.max(0, abCd[i] - dt);
    const slot = $('ab' + i);
    slot.querySelector('.cd').style.height = (abCd[i] / abMax[i] * 100) + '%';
    slot.classList.toggle('ready', abCd[i] <= 0);
  }

  if (inVehicle) {
    const kmh = Math.round(Math.abs(inVehicle.speed) * 3.6);
    $('spdVal').textContent = kmh;
    $('gearBadge').textContent = inVehicle.gear === -1 ? 'R' : inVehicle.gear === 0 ? 'N' : inVehicle.gear;
    $('rpmFill').style.width = (inVehicle.rpm * 100) + '%';
    $('fuelLbl').textContent = `FUEL ${Math.round(inVehicle.fuel)}%`;
    $('dmgLbl').textContent = inVehicle.damage > 40 ? `DMG ${Math.round(inVehicle.damage)}%` : 'OK';
  }

  const tgt = mapSys.getWaypoint() || getMissionTarget();
  if (tgt) {
    $('missionDist').textContent = fmtDist(Math.hypot(player.pos.x - tgt.x, player.pos.z - tgt.z));
    beaconMesh.visible = true;
    beaconMesh.position.set(tgt.x, terrainHeight(tgt.x, tgt.z) + 5.2 + Math.sin(performance.now() * 0.004) * 0.8, tgt.z);
    beaconMesh.rotation.y += dt * 1.8;
  } else {
    $('missionDist').textContent = 'Free Roam';
    beaconMesh.visible = false;
  }

  const inter = getNearestInteract();
  const pr = $('interactPrompt');
  if (inter) { pr.textContent = inter.label; pr.style.display = 'block'; }
  else pr.style.display = 'none';

  // Time & weather readout
  const hrs = Math.floor((timeT * 24) % 24);
  const mins = Math.floor(((timeT * 24) % 1) * 60);
  const timeStr = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  const wLabel = world.weather.charAt(0).toUpperCase() + world.weather.slice(1);
  $('envPill').textContent = `${timeStr} · ${wLabel}`;

  // Throttled compass + minimap + FPS stats
  uiT += dt;
  fpsAcc += dt; fpsCnt++;
  if (fpsAcc >= 0.5) { fpsShown = Math.round(fpsCnt / fpsAcc); fpsAcc = 0; fpsCnt = 0; }
  if (settings.showFps) {
    $('fpsPill').style.display = 'block';
    $('fpsPill').textContent = `${fpsShown} FPS · ${renderer.info.render.calls} draws`;
  } else $('fpsPill').style.display = 'none';

  if (uiT >= 0.08) {
    uiT = 0;
    updateCompass();
    mapSys.renderMinimap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, missionTarget: getMissionTarget() });
  }
}

/* ==================== 12. Modals, Customization, Garage, Save Slots & Map ==================== */
function openModal(id) {
  if (openModalId) closeModal(openModalId);
  openModalId = id;
  $(id).style.display = 'flex';
  if (document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch (e) {}
  if (id === 'modalMap') {
    mapSys.centerOn(player.pos.x, player.pos.z);
    mapSys.renderFullMap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, missionTarget: getMissionTarget() });
  } else if (id === 'modalSaves') renderSaveSlots();
  else if (id === 'modalMissions') renderMissionLog();
  else if (id === 'modalGarage') renderGarageUI();
  else if (id === 'modalChar') renderCharacterUI();
  else if (id === 'modalSettings') syncSettingsUI();
}
function closeModal(id) {
  $(id).style.display = 'none';
  if (openModalId === id) openModalId = null;
}
function togglePause() {
  paused = !paused;
  $('modalPause').style.display = paused ? 'flex' : 'none';
  if (paused && document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch (e) {}
}

document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.close)));
$('pResume').addEventListener('click', () => togglePause());
$('pMap').addEventListener('click', () => { togglePause(); openModal('modalMap'); });
$('pChar').addEventListener('click', () => { togglePause(); openModal('modalChar'); });
$('pGarage').addEventListener('click', () => { togglePause(); openModal('modalGarage'); });
$('pMissions').addEventListener('click', () => { togglePause(); openModal('modalMissions'); });
$('pSaves').addEventListener('click', () => { togglePause(); openModal('modalSaves'); });
$('pSettings').addEventListener('click', () => { togglePause(); openModal('modalSettings'); });
$('pMenu').addEventListener('click', () => { paused = false; $('modalPause').style.display = 'none'; inGame = false; $('hud').style.display = 'none'; $('menu').style.display = 'flex'; });

// Full World Map interactions (zoom/pan/waypoint)
{
  const fm = $('fullMap');
  let mDrag = false, moved = false, lx = 0, ly = 0;
  const rerender = () => mapSys.renderFullMap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, missionTarget: getMissionTarget() });
  fm.addEventListener('mousedown', (e) => { mDrag = true; moved = false; lx = e.clientX; ly = e.clientY; });
  addEventListener('mouseup', (e) => {
    if (mDrag && !moved && openModalId === 'modalMap') {
      const r = fm.getBoundingClientRect();
      const sx = ((e.clientX - r.left) / r.width) * fm.width;
      const sy = ((e.clientY - r.top) / r.height) * fm.height;
      mapSys.setWaypoint(mapSys.screenToWorld(sx, sy));
      rerender();
      toast('GPS waypoint set');
    }
    mDrag = false;
  });
  fm.addEventListener('mousemove', (e) => {
    if (!mDrag) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    if (Math.hypot(dx, dy) > 2) moved = true;
    lx = e.clientX; ly = e.clientY;
    mapSys.panBy(dx, dy);
    rerender();
  });
  fm.addEventListener('wheel', (e) => { e.preventDefault(); mapSys.setZoom(mapSys.getZoom() * (e.deltaY < 0 ? 1.18 : 0.85)); rerender(); });
  $('mapZoomIn').addEventListener('click', () => { mapSys.setZoom(mapSys.getZoom() * 1.25); rerender(); });
  $('mapZoomOut').addEventListener('click', () => { mapSys.setZoom(mapSys.getZoom() * 0.8); rerender(); });
  $('mapCenter').addEventListener('click', () => { mapSys.centerOn(player.pos.x, player.pos.z); rerender(); });
  $('mapClearWp').addEventListener('click', () => { mapSys.setWaypoint(null); rerender(); toast('GPS cleared'); });
  $('minimap').addEventListener('click', () => openModal('modalMap'));
}

// Character Customization UI
function makeSwatches(containerId, colors, activeVal, onPick) {
  const el = $(containerId); el.innerHTML = '';
  colors.forEach((c) => {
    const sw = document.createElement('div');
    sw.className = 'swatch' + (c === activeVal ? ' on' : '');
    sw.style.background = typeof c === 'string' ? c : '#' + c.toString(16).padStart(6, '0');
    sw.addEventListener('click', () => { onPick(c); makeSwatches(containerId, colors, c, onPick); });
    el.appendChild(sw);
  });
}
function renderCharacterUI() {
  const grid = $('charPresetGrid'); grid.innerHTML = '';
  Object.entries(HERO_PRESETS).forEach(([k, p]) => {
    const card = document.createElement('div');
    card.className = 'card' + (heroLook.preset === k ? ' active' : '');
    card.innerHTML = `<h4>${p.name}</h4><small>${p.role}</small><small>HP ${p.perk.maxHp} · SPD ${(p.perk.speed * 100).toFixed(0)}%</small>`;
    card.addEventListener('click', () => {
      heroLook = { ...p, preset: k };
      hero.applyLook(heroLook);
      player.maxHp = p.perk.maxHp; player.hp = Math.min(player.hp, player.maxHp);
      $('opName').textContent = p.name;
      renderCharacterUI(); Sfx.ui();
    });
    grid.appendChild(card);
  });
  makeSwatches('jacketSwatches', [0x1a1e24, 0x2b3642, 0x3f3228, 0x263830, 0x4f1f26, 0xd4dae2], heroLook.jacket, (c) => { heroLook.jacket = c; hero.applyLook({ jacket: c }); });
  makeSwatches('armorSwatches',  [0x4b535e, 0x20242a, 0x766754, 0x9aa6b5, 0x2d4a5e], heroLook.armor, (c) => { heroLook.armor = c; hero.applyLook({ armor: c }); });
  makeSwatches('hairSwatches',   ['#1d1714', '#3d2a1c', '#0d0e12', '#6a523c', '#9a9ea4'], heroLook.hair, (c) => { heroLook.hair = c; hero.applyLook({ hair: c }); });
  $('optCape').checked = !!heroLook.capeOn;
  $('optCape').onchange = () => { heroLook.capeOn = $('optCape').checked; hero.applyLook({ capeOn: heroLook.capeOn }); };
}

// Garage UI
function renderGarageUI() {
  const grid = $('garageVehGrid'); grid.innerHTML = '';
  vehicles.forEach((v, i) => {
    const card = document.createElement('div');
    card.className = 'card' + (i === activeGarageVeh ? ' active' : '');
    card.innerHTML = `<h4>${v.spec.name}</h4><small>${v.spec.category}</small><small>Fuel ${Math.round(v.fuel)}% · Damage ${Math.round(v.damage)}%</small>`;
    card.addEventListener('click', () => { activeGarageVeh = i; renderGarageUI(); Sfx.ui(); });
    grid.appendChild(card);
  });
  const sel = vehicles[activeGarageVeh];
  makeSwatches('vehPaintSwatches', [0x9b1b2c, 0x2d3a34, 0x2a486b, 0x1a1e24, 0xcfd6de, 0xc47e28, 0x3b6e5c], sel.custom.color, (c) => { sel.custom.color = c; sel.paintMat.color.setHex(c); });
  makeSwatches('vehLightSwatches', [0xfff5dc, 0x74d8ff, 0xffd268, 0xffffff], sel.custom.headlightColor, (c) => { sel.custom.headlightColor = c; if (sel.headSpot) sel.headSpot.color.setHex(c); });
}
$('gRepair').addEventListener('click', () => {
  const v = vehicles[activeGarageVeh]; v.fuel = 100; v.damage = 0;
  toast(`${v.spec.name} repaired & refueled`); renderGarageUI(); Sfx.heal();
});
$('gSummon').addEventListener('click', () => {
  const v = vehicles[activeGarageVeh];
  const tx = player.pos.x + 6, tz = player.pos.z + 4;
  v.pos.set(tx, terrainHeight(tx, tz), tz); v.speed = 0;
  v.root.position.copy(v.pos);
  toast(`${v.spec.name} delivered nearby`); closeModal('modalGarage');
});

// Missions Log
function renderMissionLog() {
  const el = $('missionLogList'); el.innerHTML = '';
  MAIN_MISSION.forEach((m, i) => {
    const done = i < player.missionIdx;
    const cur = i === player.missionIdx;
    const d = document.createElement('div');
    d.className = 'card' + (cur ? ' active' : '');
    d.innerHTML = `<h4>${done ? '✓ ' : cur ? '◆ ' : ''}${m.title}</h4><small>${m.objective}</small>`;
    el.appendChild(d);
  });
}

// Save / Load (3 Slots)
function buildSaveData() {
  return {
    pos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
    yaw: player.yaw, hp: player.hp, stamina: player.stamina, level: player.level, xp: player.xp,
    missionIdx: player.missionIdx, sentinelsDown: player.sentinelsDown, shardsFound: player.shardsFound,
    heroLook: { ...heroLook }, timeT, weather: settings.weatherMode,
    vehicles: vehicles.map((v) => ({ id: v.id, x: v.pos.x, z: v.pos.z, yaw: v.yaw, fuel: v.fuel, damage: v.damage, color: v.custom.color, headlightColor: v.custom.headlightColor })),
  };
}
function applySaveData(s) {
  if (!s) return;
  player.pos.set(s.pos.x, terrainHeight(s.pos.x, s.pos.z), s.pos.z);
  player.yaw = s.yaw || 0; player.hp = s.hp || 100; player.stamina = s.stamina || 100;
  player.level = s.level || 15; player.xp = s.xp || 0;
  player.missionIdx = s.missionIdx || 0; player.sentinelsDown = s.sentinelsDown || 0; player.shardsFound = s.shardsFound || 0;
  if (s.heroLook) { heroLook = { ...s.heroLook }; hero.applyLook(heroLook); $('opName').textContent = heroLook.name || 'KAEL VANCE'; }
  if (typeof s.timeT === 'number') timeT = s.timeT;
  if (Array.isArray(s.vehicles)) {
    s.vehicles.forEach((sv, i) => {
      const v = vehicles[i]; if (!v) return;
      v.pos.set(sv.x, terrainHeight(sv.x, sv.z), sv.z); v.yaw = sv.yaw || 0;
      v.root.position.copy(v.pos); v.root.rotation.y = v.yaw;
      v.fuel = sv.fuel ?? 100; v.damage = sv.damage ?? 0;
      if (sv.color !== undefined) { v.custom.color = sv.color; v.paintMat.color.setHex(sv.color); }
      if (sv.headlightColor !== undefined) { v.custom.headlightColor = sv.headlightColor; if (v.headSpot) v.headSpot.color.setHex(sv.headlightColor); }
    });
  }
  $('lvlBadge').textContent = 'Lv. ' + player.level;
  $('missionObj').textContent = MAIN_MISSION[player.missionIdx]?.objective || '';
}
function renderSaveSlots() {
  const slots = listSlots();
  const grid = $('saveSlotGrid'); grid.innerHTML = '';
  slots.forEach((s, i) => {
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<h4>Slot ${i + 1}</h4><small>${s ? `Lv. ${s.level} · Stage ${s.missionIdx + 1}` : 'Empty'}</small><small>${s ? formatSlotTime(s.savedAt) : '—'}</small>
      <div style="display:flex;gap:8px;margin-top:6px">
        ${inGame ? `<button class="btn sm primary" data-save="${i}">Save</button>` : ''}
        ${s ? `<button class="btn sm" data-load="${i}">Load</button>` : ''}
      </div>`;
    grid.appendChild(card);
  });
  grid.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', () => {
    saveSlot(Number(b.dataset.save), buildSaveData()); toast(`Saved to Slot ${Number(b.dataset.save) + 1}`); renderSaveSlots();
  }));
  grid.querySelectorAll('[data-load]').forEach((b) => b.addEventListener('click', () => {
    const d = loadSlot(Number(b.dataset.load));
    if (d) { applySaveData(d); closeModal('modalSaves'); startSession(false); toast(`Loaded Slot ${Number(b.dataset.load) + 1}`); }
  }));
}

// Settings UI wiring
function syncSettingsUI() {
  $('sQuality').value = settings.quality;
  $('sCam').value = camMode;
  $('sTime').value = settings.timeMode;
  $('sWeather').value = settings.weatherMode;
  $('sSens').value = settings.sens;
  $('sInvert').checked = settings.invertY;
  $('sSound').checked = settings.sound;
  $('sVol').value = settings.vol;
  $('sFps').checked = settings.showFps;
}
$('sQuality').onchange = (e) => applyQuality(e.target.value);
$('sCam').onchange = (e) => { camMode = e.target.value; settings.cam = camMode; saveSettings(settings); };
$('sTime').onchange = (e) => {
  settings.timeMode = e.target.value; saveSettings(settings);
  const map = { sunrise: 0.21, morning: 0.36, afternoon: 0.56, sunset: 0.76, night: 0.02 };
  if (map[settings.timeMode] !== undefined) timeT = map[settings.timeMode];
};
$('sWeather').onchange = (e) => { settings.weatherMode = e.target.value; saveSettings(settings); };
$('sSens').oninput = (e) => { settings.sens = parseFloat(e.target.value); saveSettings(settings); };
$('sInvert').onchange = (e) => { settings.invertY = e.target.checked; saveSettings(settings); };
$('sSound').onchange = (e) => { settings.sound = e.target.checked; saveSettings(settings); Sfx.setVolume(settings.vol, settings.sound); };
$('sVol').oninput = (e) => { settings.vol = parseFloat(e.target.value); saveSettings(settings); Sfx.setVolume(settings.vol, settings.sound); };
$('sFps').onchange = (e) => { settings.showFps = e.target.checked; saveSettings(settings); };

/* ==================== 13. Boot & Main Loop ==================== */
const latestIdx = latestSlotIndex();
if (latestIdx >= 0) {
  $('btnContinue').style.display = 'block';
  $('btnContinue').addEventListener('click', () => { applySaveData(loadSlot(latestIdx)); startSession(false); });
}
function startSession(fresh = true) {
  Sfx.init(); Sfx.resume(); Sfx.setVolume(settings.vol, settings.sound); Sfx.startMusic();
  $('menu').style.display = 'none';
  $('hud').style.display = 'block';
  inGame = true; paused = false;
  if (fresh) {
    player.pos.set(OVERLOOK_POS.x, terrainHeight(OVERLOOK_POS.x, OVERLOOK_POS.z), OVERLOOK_POS.z);
    player.yaw = Math.PI; camYaw = 0; camPitch = -0.18;
    say(MAIN_MISSION[0].dialogue);
  }
}
$('btnStart').addEventListener('click', () => startSession(true));
$('btnMenuSaves').addEventListener('click', () => openModal('modalSaves'));
$('btnMenuSettings').addEventListener('click', () => openModal('modalSettings'));
$('btnRespawn').addEventListener('click', () => {
  closeModal('modalDead');
  player.hp = player.maxHp; player.stamina = 100;
  player.pos.set(OVERLOOK_POS.x, terrainHeight(OVERLOOK_POS.x, OVERLOOK_POS.z), OVERLOOK_POS.z);
  inVehicle = null; hero.group.visible = true;
});

const clock = new THREE.Clock();
let autoSaveT = 0;
function loop() {
  requestAnimationFrame(loop);
  if (!inGame || paused || openModalId) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (settings.timeMode === 'auto') timeT = (timeT + dt / 360) % 1;
  let wMode = settings.weatherMode;
  if (wMode === 'auto') {
    weatherAutoT -= dt;
    if (weatherAutoT <= 0) {
      weatherAutoT = 40 + Math.random() * 35;
      curWeatherIdx = (curWeatherIdx + 1) % WEATHER_MODES.length;
    }
    wMode = WEATHER_MODES[curWeatherIdx];
  }

  const flash = world.applyEnvironment(dt, t, player.pos, timeT, wMode, () => Sfx.thunder());
  $('lightningFlash').style.opacity = flash > 0 ? String(flash * 0.42) : '0';

  updatePlayer(dt);
  updateMissionAndWorldTriggers(dt);
  if ($('dialogue').style.display === 'block') {
    dlgTimer -= dt;
    if (dlgTimer <= 0) nextDialogueLine();
  }
  if (alertTimer > 0) { alertTimer -= dt; if (alertTimer <= 0) alertPos = null; }
  autoSaveT += dt;
  if (autoSaveT > 25) { autoSaveT = 0; saveSlot(0, buildSaveData()); }
  if (player.hp <= 0) openModal('modalDead');
  updateHUD(dt);

  // City traffic & pedestrians
  cityAI.update(dt, player.pos, world, alertPos);

  // Dr. Elena Lin idle + OM-8 companion bob
  drLin.animate(dt, { speed: 0 });
  om8.ring.rotation.z += dt * 1.4;
  om8.group.position.lerp(
    new THREE.Vector3(player.pos.x + 1.35, player.pos.y + 2.25 + Math.sin(t * 2.4) * 0.14, player.pos.z + 0.5),
    Math.min(1, dt * 4)
  );
  om8.group.lookAt(player.pos.x - Math.sin(camYaw) * 10, player.pos.y + 1.6, player.pos.z - Math.cos(camYaw) * 10);

  // Ambient audio loop modulation
  if (inGame) {
    const rDist = riverDist(player.pos.x, player.pos.z);
    Sfx.updateAmbience({
      rainIntensity: world.rainIntensity,
      altitude: player.pos.y,
      riverNear: clamp(1 - rDist / 85, 0, 1),
      driving: !!inVehicle,
      rpm: inVehicle ? inVehicle.rpm : 0,
      speed: inVehicle ? inVehicle.speed : 0,
      drifting: inVehicle ? inVehicle.drifting : false,
    });
  }

  // Update tracers, sparks, shockwaves & enemy bolts
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); }
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]; s.userData.life -= dt;
    s.position.addScaledVector(s.userData.v, dt); s.userData.v.y -= 14 * dt;
    s.material.opacity = Math.max(0, s.userData.life * 2);
    if (s.userData.life <= 0) { scene.remove(s); s.material.dispose(); sparks.splice(i, 1); }
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i]; sw.t += dt;
    const u = sw.t / sw.dur;
    sw.mesh.scale.setScalar(1 + u * sw.maxRadius);
    sw.mesh.material.opacity = (1 - u) * 0.85;
    if (u >= 1) { scene.remove(sw.mesh); sw.mesh.geometry.dispose(); sw.mesh.material.dispose(); shockwaves.splice(i, 1); }
  }
  for (let i = enemyBolts.length - 1; i >= 0; i--) {
    const eb = enemyBolts[i]; eb.life -= dt;
    eb.mesh.position.addScaledVector(eb.dir, 26 * dt);
    if (eb.mesh.position.distanceTo(player.pos.clone().add(new THREE.Vector3(0, 1.2, 0))) < 1.3) {
      player.hp = Math.max(0, player.hp - 9);
      Sfx.hurt();
      $('dmgVignette').style.opacity = '0.85';
      setTimeout(() => { $('dmgVignette').style.opacity = '0'; }, 180);
      scene.remove(eb.mesh); enemyBolts.splice(i, 1); continue;
    }
    if (eb.life <= 0) { scene.remove(eb.mesh); enemyBolts.splice(i, 1); }
  }

  if (inGame && !paused && !openModalId) {
    updateCamera(dt);
    renderer.render(scene, camera);
  }
}

/* Optional lightweight QA inspection hook */
let qaFrozen = false;
window.__AE = {
  start: (fresh = true) => startSession(fresh),
  hideDlg: () => { $('dialogue').style.display = 'none'; $('lbTop').style.height = '0'; $('lbBot').style.height = '0'; dlgQueue = []; },
  setView: (x, y, z, yaw, pitch = -0.1) => {
    player.pos.set(x, y ?? terrainHeight(x, z), z);
    player.yaw = yaw + Math.PI; camYaw = yaw; camPitch = pitch;
    hero.group.position.copy(player.pos); hero.group.rotation.y = player.yaw;
    camera.position.set(x + Math.sin(yaw) * 4.2, player.pos.y + 2.2 - Math.sin(pitch) * 2.7, z + Math.cos(yaw) * 4.2);
    camera.lookAt(x - Math.sin(yaw) * 8, player.pos.y + 1.55 + Math.sin(pitch) * 6, z - Math.cos(yaw) * 8);
    world.applyEnvironment(0.016, 1.0, player.pos, timeT, settings.weatherMode);
    renderer.render(scene, camera);
  },
  setCamLook: (cx, cy, cz, lx, ly, lz) => {
    camera.position.set(cx, cy, cz); camera.lookAt(lx, ly, lz);
    world.applyEnvironment(0.016, 1.0, player.pos, timeT, settings.weatherMode);
    renderer.render(scene, camera);
  },
  setEnv: (tNorm, wMode) => { timeT = tNorm; settings.weatherMode = wMode; world.applyEnvironment(0.5, 2.0, player.pos, timeT, wMode); renderer.render(scene, camera); },
  openMap: () => openModal('modalMap'),
  renderOnce: () => { updateHUD(0.1); renderer.render(scene, camera); },
};

// Initial URL ?qa= preset support so visual QA can render specific 3D angles directly
const qaParam = new URLSearchParams(location.search).get('qa');
mapSys.renderMinimap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, missionTarget: getMissionTarget() });
if (qaParam) {
  startSession(true);
  window.__AE.hideDlg();
  if (qaParam === 'vista') {
    world.applyEnvironment(0.1, 1.0, player.pos, 0.76, 'sunny');
    updateCamera(1);
    updateHUD(0.1);
    renderer.render(scene, camera);
  } else if (qaParam === 'city') {
    window.__AE.setView(0, CITY_Y, 18, 0, -0.06);
    updateHUD(0.1);
  } else if (qaParam === 'citadel') {
    window.__AE.setView(0, CITY_Y, -90, 0, 0.14);
    updateHUD(0.1);
  } else if (qaParam === 'garage') {
    window.__AE.setView(28, CITY_Y, 26, -0.45, -0.08);
    updateHUD(0.1);
  } else if (qaParam === 'hero') {
    qaFrozen = true;
    hero.group.position.copy(player.pos);
    hero.group.rotation.y = Math.PI;
    hero.animate(0.2, { speed: 0 });
    window.__AE.setCamLook(player.pos.x + 0.9, player.pos.y + 1.48, player.pos.z - 2.25, player.pos.x, player.pos.y + 1.32, player.pos.z);
    $('hud').style.display = 'none';
  } else if (qaParam === 'map') {
    openModal('modalMap');
  } else if (qaParam === 'rain') {
    qaFrozen = true;
    window.__AE.setView(0, CITY_Y, 14, 0.15, -0.05);
    window.__AE.setEnv(0.88, 'storm');
    updateHUD(0.1);
  }
}
if (!qaFrozen) loop();
