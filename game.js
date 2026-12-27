/* SURVIVOR SPARK — Core Engine, 10 Worlds, Spark Currency & Store, Zombies/Brutes/Bosses,
   4 Upgradeable Weapons, Level Powers, Dodge Roll, Camera/Rock Collision Fix, 10 GTA-Style Missions */
import * as THREE from './lib/three.module.js';
import { clamp, lerp, lerpAngle, wrapAngle, fmtDist } from './js/util.js';
import {
  OVERLOOK_POS, CITADEL_CENTER, CITADEL_Y, CITY_Y, WATER_Y, WORLD_LIMIT,
  terrainHeight, isInWater, isRoadSurface, riverDist,
} from './js/worldData.js';
import { WORLDS, getWorldById } from './js/worlds.js';
import { WEAPONS, OUTFITS, POWERS, VEH_UPGRADES, upgradeCost, getWeaponStats } from './js/store.js';
import { createTextureBank } from './js/textures.js';
import { buildWorld, WEATHER_MODES } from './js/world.js';
import { HERO_PRESETS, makeHeroRig, makeDrLin, makeOM8, makeSentinel, makeEnemyHumanoid } from './js/characters.js';
import { createVehicleInstance, stepVehiclePhysics } from './js/vehicles.js';
import { buildCityAI } from './js/ai.js';
import { MISSIONS, DR_LIN_POS } from './js/missions.js';
import { createMapSystem } from './js/map.js';
import { Sfx } from './js/audio.js';
import { loadSettings, saveSettings, listSlots, saveSlot, loadSlot, latestSlotIndex, formatSlotTime } from './js/save.js';

const $ = (id) => document.getElementById(id);

/* ==================== 1. Renderer & Scene ==================== */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.12, 2200);
scene.add(camera);

const settings = loadSettings();
const isSoftwareGL = (() => {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? /swiftshader|llvmpipe|software/i.test(String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')) : false;
  } catch (e) { return false; }
})();

const texBank = createTextureBank(renderer);
const world = buildWorld(scene, texBank, renderer);
const cityAI = buildCityAI(scene, texBank);
const mapSys = createMapSystem($('minimap'), $('fullMap'));

function applyQuality(tier) {
  settings.quality = tier; saveSettings(settings);
  const pr = isSoftwareGL ? 1.0 : (tier === 'ultra' ? Math.min(devicePixelRatio || 1, 2) : tier === 'high' ? Math.min(devicePixelRatio || 1, 1.5) : 1.0);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = tier !== 'low';
  world.applyQuality(isSoftwareGL && (tier === 'ultra' || tier === 'high') ? 'medium' : tier);
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  applyQuality(settings.quality);
});
applyQuality(settings.quality);

/* ==================== 2. Entities & Mission Pools ==================== */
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

// Muzzle flash sprite on rifle barrel
const muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({
  map: texBank.glowTex('rgba(255,230,150,1)', 64), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
}));
muzzleFlash.scale.set(0.85, 0.85, 1); muzzleFlash.visible = false;
scene.add(muzzleFlash);

// Dynamic world enemies, mission checkpoints & crates
let enemies = [];
let cpMeshes = [];
let crateMeshes = [];
let cpIdx = 0;
let cratesGot = 0;
let activeWorld = WORLDS[0];

// Golden world-space objective diamond beacon
const beaconMesh = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.75, 0),
  new THREE.MeshBasicMaterial({ color: 0xffce44 })
);
const beaconHalo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: texBank.glowTex('rgba(255,208,72,1)', 64), transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false,
}));
beaconHalo.scale.set(6, 6, 1);
beaconMesh.add(beaconHalo);
scene.add(beaconMesh);

const shockwaves = [];
function spawnShockwave(origin, color, maxRadius, dur = 0.75) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 1.3, 40),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(origin.x, origin.y + 0.9, origin.z);
  scene.add(mesh);
  shockwaves.push({ mesh, t: 0, dur, maxRadius });
}

/* ==================== 3. Player Progression, Spark Currency & State ==================== */
const player = {
  pos: new THREE.Vector3(OVERLOOK_POS.x, terrainHeight(OVERLOOK_POS.x, OVERLOOK_POS.z), OVERLOOK_POS.z),
  yaw: Math.PI, vy: 0, onGround: true,
  hp: 100, maxHp: 100, stamina: 100,
  level: 1, xp: 0, xpNext: 220,
  spark: 300,
  ownedWeapons: ['carbine'],
  weaponLevels: { carbine: 1, smg: 1, shotgun: 1, sniper: 1 },
  curWeapon: 'carbine',
  ownedOutfits: ['recon'],
  curOutfit: 'recon',
  powers: [],
  vehMods: [],
  ammo: 30, reserve: 180,
  reloadT: 0, shootCd: 0, recoil: 0, muzzleT: 0,
  dodgeT: 0, dodgeCd: 0, dodgeDir: new THREE.Vector3(),
  hitShake: 0, invulnT: 0,
  missionIdx: 0,
  completedMissions: [],
  kills: 0,
  shardsFound: 0,
  crouch: false, speed: 0,
};

let inGame = false, paused = false, openModalId = null, inVehicle = null;
let camYaw = 0, camPitch = -0.14, camMode = settings.cam || 'tpp', aiming = false;
let timeT = 0.72, weatherAutoT = 48, curWeatherIdx = 0;
let alertPos = null, alertTimer = 0, activeGarageVeh = 0, footstepT = 0, lastHeroYaw = player.yaw;
let storeTab = 'weapons';
const abMax = [6, 13, 11, 8];
const abCd = [0, 0, 0, 0];
const tracers = [], sparks = [], enemyBolts = [];

function hasPower(id) { return player.powers.includes(id); }
function curWeaponSpec() {
  const base = WEAPONS.find((w) => w.id === player.curWeapon) || WEAPONS[0];
  return getWeaponStats(base, player.weaponLevels[base.id] || 1, hasPower('quick_reload'), hasPower('explosive'));
}
function recomputeMaxHp() {
  const base = heroLook.perk?.maxHp || 100;
  player.maxHp = base + (player.level - 1) * 6 + (hasPower('armor_plate') ? 45 : 0);
  if (player.hp > player.maxHp) player.hp = player.maxHp;
}

function gainXp(amt) {
  player.xp += amt;
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext;
    player.level++;
    player.xpNext = Math.round(player.xpNext * 1.32);
    player.spark += 100;
    recomputeMaxHp();
    player.hp = player.maxHp;
    Sfx.quest();
    banner(`LEVEL UP! LV. ${player.level}  (+100 ⚡)`);
    toast(`New powers unlocked check Store [B]!`);
  }
  $('lvlBadge').textContent = 'Lv. ' + player.level;
}

function gainSpark(amt, worldPos = null) {
  player.spark += amt;
  $('sparkVal').textContent = player.spark;
  if (worldPos) showDmgNum(worldPos, `+${amt} ⚡`, 'spark');
}

function showDmgNum(worldPos, text, cls = '') {
  const p = worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 2.0, (Math.random() - 0.5) * 0.5));
  p.project(camera);
  if (p.z > 1) return;
  const el = document.createElement('div');
  el.className = 'dmgPop ' + cls;
  el.textContent = text;
  el.style.left = ((p.x * 0.5 + 0.5) * innerWidth) + 'px';
  el.style.top = ((-p.y * 0.5 + 0.5) * innerHeight) + 'px';
  $('dmgNums').appendChild(el);
  setTimeout(() => el.remove(), 800);
}

function spawnSparkBurst(pos, color = 0xffcf70, count = 8) {
  for (let i = 0; i < count; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texBank.glowTex('rgba(255,220,160,1)', 32), color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.scale.setScalar(0.32 + Math.random() * 0.25);
    sp.position.copy(pos);
    sp.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 10, 2 + Math.random() * 5, (Math.random() - 0.5) * 10), life: 0.35 + Math.random() * 0.25 };
    scene.add(sp); sparks.push(sp);
  }
}

/* ==================== 4. HUD / Toast / Dialogue ==================== */
function toast(msg, warn = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (warn ? ' warn' : ''); el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; }, 2600);
  setTimeout(() => el.remove(), 3100);
}
function banner(msg) {
  const b = $('banner'); b.textContent = msg; b.style.opacity = '1';
  setTimeout(() => { b.style.opacity = '0'; }, 3100);
}
let dlgQueue = [], dlgAfter = null, dlgTimer = 0;
function say(lines, after = null) {
  if (!lines || !lines.length) { if (after) after(); return; }
  dlgQueue = lines.slice(); dlgAfter = after;
  $('dialogue').style.display = 'block';
  $('lbTop').style.height = '7vh'; $('lbBot').style.height = '7vh';
  nextDialogueLine();
}
function nextDialogueLine() {
  if (!dlgQueue.length) {
    $('dialogue').style.display = 'none';
    $('lbTop').style.height = '0'; $('lbBot').style.height = '0';
    const cb = dlgAfter; dlgAfter = null; if (cb) cb(); return;
  }
  const ln = dlgQueue.shift();
  $('dlgWho').textContent = ln.who; $('dlgText').textContent = ln.text;
  dlgTimer = Math.max(3.6, ln.text.length * 0.055);
  Sfx.radio();
}
$('dialogue').addEventListener('click', () => nextDialogueLine());

/* ==================== 5. Solid Collision (Fixes clipping inside rocks!) ==================== */
function collideXZ(nx, nz, radius = 0.58) {
  let x = clamp(nx, -WORLD_LIMIT, WORLD_LIMIT);
  let z = clamp(nz, -WORLD_LIMIT, WORLD_LIMIT);
  for (let pass = 0; pass < 2; pass++) {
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
  }
  return [x, z];
}

/* ==================== 6. World Switcher (10 Playable Maps!) & Mission Spawner ==================== */
function clearMissionEntities() {
  enemies.forEach((e) => scene.remove(e.group)); enemies = [];
  cpMeshes.forEach((m) => scene.remove(m.mesh)); cpMeshes = [];
  crateMeshes.forEach((m) => scene.remove(m.mesh)); crateMeshes = [];
  cpIdx = 0; cratesGot = 0;
  $('bossBarWrap').style.display = 'none';
}

function travelToWorld(worldId, quiet = false) {
  const wCfg = getWorldById(worldId);
  activeWorld = wCfg;
  world.applyWorldTheme(wCfg);
  timeT = wCfg.defaultTime;
  settings.weatherMode = wCfg.defaultWeather;
  $('worldPill').textContent = `${wCfg.name} · ${wCfg.realm}`;
  $('mapTitle').textContent = `${wCfg.name} — World Map`;
  if (!quiet) {
    banner(`${wCfg.name.toUpperCase()} — ${wCfg.realm.toUpperCase()}`);
    toast(`Gravity: ${(wCfg.gravity / 20 * 100).toFixed(0)}% · Weather: ${wCfg.defaultWeather}`);
    Sfx.scan();
  }
}

function startMission(idx, keepPos = false) {
  const m = MISSIONS[idx]; if (!m) return;
  clearMissionEntities();
  player.missionIdx = idx;
  if (!keepPos) travelToWorld(m.worldId, true);

  // Move player cleanly to mission start zone unless restoring a saved position!
  if (!keepPos) {
    if (idx === 0) {
      player.pos.set(OVERLOOK_POS.x, terrainHeight(OVERLOOK_POS.x, OVERLOOK_POS.z), OVERLOOK_POS.z);
      camYaw = 0;
    } else if (m.type === 'boss' || m.type === 'citadel_assault') {
      player.pos.set(0, CITY_Y, -78); camYaw = 0;
    } else if (m.type === 'checkpoints') {
      player.pos.set(6, CITY_Y, 28); camYaw = -Math.PI / 2;
    } else {
      player.pos.set(0, CITY_Y, 20); camYaw = 0;
    }
    player.ammo = curWeaponSpec().mag;
  }
  inVehicle = null; hero.group.visible = true;
  $('weaponBox').style.display = 'flex'; $('speedoBox').style.display = 'none';

  // Spawn checkpoints
  if (m.checkpoints) {
    m.checkpoints.forEach((cp, i) => {
      const grp = new THREE.Group();
      const y = terrainHeight(cp.x, cp.z);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 4.2, 26, 20, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffd24c, transparent: true, opacity: i === 0 ? 0.34 : 0.14, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.y = 13;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.25, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffce44 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.25;
      grp.add(beam, ring);
      grp.position.set(cp.x, y, cp.z);
      scene.add(grp);
      cpMeshes.push({ x: cp.x, z: cp.z, mesh: grp, beam, done: false });
    });
  }

  // Spawn collectible mission crates / data cores
  if (m.crates) {
    m.crates.forEach((cr) => {
      const y = terrainHeight(cr.x, cr.z) + 0.9;
      const grp = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), new THREE.MeshStandardMaterial({ color: 0x22384c, emissive: 0x2fd4ff, emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.7 }));
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(56,216,255,1)', 64), transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
      gl.scale.set(3.8, 3.8, 1);
      grp.add(box, gl);
      grp.position.set(cr.x, y, cr.z);
      scene.add(grp);
      crateMeshes.push({ x: cr.x, z: cr.z, y, mesh: grp, done: false });
    });
  }

  // Spawn diverse enemies (Shamblers, Runners, Armored Brutes, Sentinels, Titan Boss!)
  if (m.spawns) {
    m.spawns.forEach((sp) => {
      let e;
      if (sp.kind === 'sentinel') {
        e = makeSentinel(texBank);
        const gy = terrainHeight(sp.x, sp.z) + 3.2;
        e.group.position.set(sp.x, gy, sp.z);
        e.home = new THREE.Vector3(sp.x, gy, sp.z);
        e.patrolAng = Math.random() * 6.28;
      } else {
        e = makeEnemyHumanoid(texBank, sp.kind, sp.name, sp.hp);
        const gy = terrainHeight(sp.x, sp.z);
        e.group.position.set(sp.x, gy, sp.z);
      }
      scene.add(e.group);
      enemies.push(e);
    });
  }

  $('missionDiff').textContent = m.diff;
  $('missionTitle').textContent = m.title;
  $('missionObj').textContent = m.objective;
  banner(`[${m.diff}] ${m.title.toUpperCase()}`);
  say(m.dialogue);
  Sfx.quest();
}

function completeCurrentMission() {
  const m = MISSIONS[player.missionIdx]; if (!m) return;
  if (!player.completedMissions.includes(m.id)) player.completedMissions.push(m.id);
  gainSpark(m.spark, player.pos);
  gainXp(m.xp);
  banner(`MISSION COMPLETE!  +${m.spark} ⚡`);
  toast(`Completed ${m.title}! Open Missions [J] for next mission.`);
  saveSlot(0, buildSaveData());
}

/* ==================== 7. Shooting, Crit Headshots, Weapon Switch, Dodge Roll & Abilities ==================== */
function switchWeapon(dir) {
  const owned = player.ownedWeapons;
  if (owned.length < 2) { toast('Buy more weapons in Spark Store [B]!'); return; }
  const i = owned.indexOf(player.curWeapon);
  player.curWeapon = owned[(i + dir + owned.length) % owned.length];
  const ws = curWeaponSpec();
  player.ammo = ws.mag; player.reloadT = 0;
  toast(`${ws.name} (Lv.${player.weaponLevels[ws.id]})`);
  Sfx.ui();
}

function fireRifle() {
  const ws = curWeaponSpec();
  if (player.reloadT > 0 || player.shootCd > 0) return;
  if (player.ammo <= 0) { startReload(); return; }
  player.shootCd = ws.rate;
  player.ammo--;
  player.recoil = 1.0;
  player.muzzleT = 0.055;
  Sfx.shot('rifle');
  alertPos = player.pos.clone(); alertTimer = 1.2;
  hero.setRifleEquipped(true);

  const baseDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const origin = camera.position.clone().addScaledVector(baseDir, 1.4);

  // Place brief muzzle flash right near player's rifle
  muzzleFlash.position.copy(player.pos).add(new THREE.Vector3(-Math.sin(camYaw) * 0.85, 1.42, -Math.cos(camYaw) * 0.85));
  muzzleFlash.visible = true;

  for (let pel = 0; pel < ws.pellets; pel++) {
    const dir = baseDir.clone();
    if (ws.pellets > 1) {
      dir.x += (Math.random() - 0.5) * ws.spread;
      dir.y += (Math.random() - 0.5) * ws.spread * 0.7;
      dir.z += (Math.random() - 0.5) * ws.spread;
      dir.normalize();
    }
    const end = origin.clone().addScaledVector(dir, ws.range);
    const tLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([origin.clone().add(new THREE.Vector3(0.08, -0.1, 0)), end]),
      new THREE.LineBasicMaterial({ color: ws.color, transparent: true, opacity: 0.85 })
    );
    scene.add(tLine); tracers.push({ line: tLine, life: 0.065 });

    // Hit test against all enemies (headshot 2x CRIT bonus!)
    for (const e of enemies) {
      if (e.dead) continue;
      const bodyY = e.kind === 'sentinel' ? 0 : (e.isBoss ? 1.8 : 1.05);
      const headY = e.kind === 'sentinel' ? 0.1 : (e.isBoss ? 2.9 : 1.65);
      const toBody = e.group.position.clone().add(new THREE.Vector3(0, bodyY, 0)).sub(origin);
      const toHead = e.group.position.clone().add(new THREE.Vector3(0, headY, 0)).sub(origin);
      const dist = toBody.length();
      if (dist > ws.range) continue;

      const angH = dir.angleTo(toHead.clone().normalize());
      const angB = dir.angleTo(toBody.clone().normalize());
      const hitRad = (e.isBoss ? 1.8 : 0.85) / dist;
      if (angH < 0.032 + hitRad * 0.65 || angB < 0.055 + hitRad) {
        const isCrit = angH < 0.034 + hitRad * 0.65;
        const dmg = Math.round(ws.dmg * (1 + (player.level - 1) * 0.04) * (isCrit ? 2 : 1));
        e.hp -= dmg;
        e.hitFlash = 0.16;
        e.stagger = 0.22;
        if (e.rig) e.rig.flashHit(true);
        // Knockback away from player
        if (e.kind !== 'sentinel' && !e.isBoss) {
          e.group.position.x += dir.x * 0.45;
          e.group.position.z += dir.z * 0.45;
        }
        spawnSparkBurst(e.group.position.clone().add(new THREE.Vector3(0, bodyY, 0)), isCrit ? 0xffd24c : 0xff7040, isCrit ? 12 : 6);
        showDmgNum(e.group.position, isCrit ? `CRIT -${dmg}!` : `-${dmg}`, isCrit ? 'crit' : '');
        Sfx.hit();
        if (e.hp <= 0) killEnemy(e);
        break;
      }
    }
  }
  if (player.ammo === 0) startReload();
}

function killEnemy(e) {
  e.dead = true;
  e.deathT = 1.6;
  player.kills++;
  gainSpark(e.spark, e.group.position);
  gainXp(e.xp);
  spawnSparkBurst(e.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)), e.isBoss ? 0xff2f6d : 0xff7a3c, e.isBoss ? 34 : 16);
  if (hasPower('explosive')) spawnShockwave(e.group.position, 0xffaa33, 6.5, 0.42);
  Sfx.kill();
  if (e.kind === 'sentinel') e.group.visible = false;
  toast(`${e.name} defeated  +${e.spark} ⚡`);
}

function startReload() {
  const ws = curWeaponSpec();
  if (player.reloadT > 0 || player.ammo >= ws.mag || player.reserve <= 0) return;
  player.reloadT = ws.reload;
  toast('Reloading...'); Sfx.ui();
}

function doDodgeRoll() {
  if (inVehicle || player.dodgeCd > 0 || player.dodgeT > 0 || player.stamina < 18) return;
  player.stamina -= 18;
  player.dodgeT = 0.48;
  player.invulnT = 0.52;
  player.dodgeCd = hasPower('hyper_dash') ? 1.1 : 1.9;
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const vx = f || r ? (-s * f + c * r) : -s;
  const vz = f || r ? (-c * f - s * r) : -c;
  const l = Math.hypot(vx, vz) || 1;
  player.dodgeDir.set(vx / l, 0, vz / l);
  spawnSparkBurst(player.pos, 0xc8d8e6, 6);
  Sfx.jump();
}

function useAbility(idx) {
  if (!inGame || paused || openModalId || abCd[idx] > 0) return;
  if (idx === 0) {
    abCd[0] = abMax[0] * (hasPower('hyper_dash') ? 0.6 : 1);
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const [nx, nz] = collideXZ(player.pos.x + fx * 13, player.pos.z + fz * 13, 0.6);
    player.pos.set(nx, terrainHeight(nx, nz), nz);
    spawnShockwave(player.pos, 0x38d2ff, 5, 0.45); Sfx.jump(); toast('Kinetic Dash!');
  } else if (idx === 1) {
    if (player.hp >= player.maxHp) { toast('HP already full'); return; }
    abCd[1] = abMax[1]; player.hp = Math.min(player.maxHp, player.hp + 55);
    spawnShockwave(player.pos, 0x4eff9c, 4.5, 0.6); Sfx.heal(); toast('Medkit Stim +55 HP');
  } else if (idx === 2) {
    abCd[2] = abMax[2];
    const rad = hasPower('overcharge') ? 38 : 26;
    const dmg = hasPower('overcharge') ? 90 : 45;
    spawnShockwave(player.pos, 0x42e2ff, rad, 0.85); Sfx.shot('emp');
    let hit = 0;
    for (const e of enemies) {
      if (!e.dead && e.group.position.distanceTo(player.pos) < rad) {
        e.empTimer = 5.5; e.hp -= dmg; e.hitFlash = 0.25; hit++;
        showDmgNum(e.group.position, `EMP -${dmg}`, 'spark');
        if (e.hp <= 0) killEnemy(e);
      }
    }
    toast(hit ? `EMP shocked ${hit} target(s)!` : 'EMP Pulse deployed');
  } else if (idx === 3) {
    abCd[3] = abMax[3];
    spawnShockwave(player.pos, 0xffd24c, 48, 1.15); Sfx.scan();
    toast(`${enemies.filter((e) => !e.dead).length} hostiles active on map`);
  }
}

/* ==================== 8. Vehicles, Interactions & Enemy AI ==================== */
function toggleVehicle() {
  if (inVehicle) {
    const v = inVehicle; inVehicle = null; v.speed = 0;
    const [cx, cz] = collideXZ(v.pos.x - Math.cos(v.yaw) * 2.5, v.pos.z + Math.sin(v.yaw) * 2.5, 0.6);
    player.pos.set(cx, terrainHeight(cx, cz), cz);
    hero.group.visible = true;
    $('weaponBox').style.display = 'flex'; $('speedoBox').style.display = 'none';
    toast('Exited ' + v.spec.name); Sfx.door(); return;
  }
  let best = null, bd = 6.5;
  for (const v of vehicles) { const d = v.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = v; } }
  if (best) {
    inVehicle = best; hero.group.visible = false;
    $('weaponBox').style.display = 'none'; $('speedoBox').style.display = 'flex';
    $('vehNameLbl').textContent = best.spec.name;
    camYaw = best.yaw + Math.PI;
    toast(`${best.spec.name} — W/S Drive, A/D Steer, Shift Nitro, Space Drift, F Exit`);
    Sfx.door();
  } else toast('No vehicle nearby (green dots on map)', true);
}

function getNearestInteract() {
  if (Math.hypot(player.pos.x - DR_LIN_POS.x, player.pos.z - DR_LIN_POS.z) < 8 && player.missionIdx === 3 && enemies.every((e) => e.dead)) {
    return { kind: 'citadel_core', label: '[E] Sync Signal Core with Dr. Elena Lin' };
  }
  if (Math.hypot(player.pos.x - 32, player.pos.z - 12) < 11) return { kind: 'garage', label: '[E] Meridian Auto Garage' };
  if (Math.hypot(player.pos.x - (-32), player.pos.z - (-41)) < 9) return { kind: 'clinic', label: '[E] Aegis Clinic — Full Heal' };
  if (!inVehicle) for (const v of vehicles) if (v.pos.distanceTo(player.pos) < 5.5) return { kind: 'veh', label: `[F] Drive ${v.spec.name}` };
  return null;
}

function doInteract() {
  const n = getNearestInteract(); if (!n) return;
  if (n.kind === 'garage') openModal('modalGarage');
  else if (n.kind === 'clinic') { player.hp = player.maxHp; player.stamina = 100; Sfx.heal(); toast('Vitals restored 100%!'); }
  else if (n.kind === 'citadel_core') completeCurrentMission();
}

function updateEnemiesAndMissions(dt) {
  const m = MISSIONS[player.missionIdx];
  const alive = enemies.filter((e) => !e.dead);

  // Boss health bar update
  const boss = alive.find((e) => e.isBoss);
  if (boss) {
    $('bossBarWrap').style.display = 'block';
    $('bossName').textContent = boss.name;
    $('bossFill').style.width = clamp((boss.hp / boss.maxHp) * 100, 0, 100) + '%';
  } else $('bossBarWrap').style.display = 'none';

  // Citadel sliding glass door auto-open
  const nearDoor = Math.hypot(player.pos.x - CITADEL_CENTER.x, player.pos.z - (CITADEL_CENTER.z + 29)) < 15;
  world.citadelDoorsOpen = nearDoor && (alive.length === 0 || player.missionIdx !== 3);

  // Helios fuel auto-refill
  if (inVehicle && Math.hypot(player.pos.x - 32, player.pos.z - (-50)) < 14) inVehicle.fuel = Math.min(100, inVehicle.fuel + dt * 35);

  // Side shards
  for (const sh of world.shards) {
    if (!sh.taken && Math.hypot(player.pos.x - sh.x, player.pos.z - sh.z) < 3.6) {
      sh.taken = true; sh.mesh.visible = false; player.shardsFound++;
      gainSpark(120, sh.mesh.position); gainXp(100); Sfx.pickup();
      toast(`${sh.name} +120 ⚡`);
    }
  }

  // Mission Checkpoints
  cpMeshes.forEach((cp, i) => {
    if (cp.done) return;
    cp.beam.material.opacity = i === cpIdx ? 0.36 + Math.sin(performance.now() * 0.006) * 0.1 : 0.1;
    if (i === cpIdx && Math.hypot(player.pos.x - cp.x, player.pos.z - cp.z) < 9.5) {
      cp.done = true; cp.mesh.visible = false; cpIdx++;
      gainSpark(50, cp.mesh.position); Sfx.pickup();
      toast(`Checkpoint ${cpIdx}/${cpMeshes.length}  +50 ⚡`);
    }
  });

  // Mission Crates
  for (const cr of crateMeshes) {
    if (cr.done) continue;
    cr.mesh.rotation.y += dt * 2.0;
    cr.mesh.position.y = cr.y + Math.sin(performance.now() * 0.004 + cr.x) * 0.25;
    if (Math.hypot(player.pos.x - cr.x, player.pos.z - cr.z) < 3.8) {
      cr.done = true; cr.mesh.visible = false; cratesGot++;
      gainSpark(75, cr.mesh.position); Sfx.pickup();
      toast(`Core recovered (${cratesGot}/${crateMeshes.length})  +75 ⚡`);
    }
  }

  // Check mission completion conditions
  if (m && !player.completedMissions.includes(m.id)) {
    const cpDone = cpIdx >= cpMeshes.length;
    const crDone = cratesGot >= crateMeshes.length;
    const enDone = alive.length === 0;
    if (m.type === 'checkpoints' && cpDone) completeCurrentMission();
    else if ((m.type === 'eliminate' || m.type === 'boss') && enDone) completeCurrentMission();
    else if (m.type === 'race_kill' && cpDone && enDone) completeCurrentMission();
    else if (m.type === 'collect_and_kill' && crDone && enDone) completeCurrentMission();
  }

  // Update Enemy AI (Shamblers, Runners, Armored Brutes, Sentinels, Boss!)
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) {
      e.deathT -= dt;
      if (e.rig) e.rig.animate(dt, { dead: true });
      if (e.deathT <= 0) { scene.remove(e.group); enemies.splice(i, 1); }
      continue;
    }
    if (e.hitFlash > 0) { e.hitFlash -= dt; if (e.hitFlash <= 0 && e.rig) e.rig.flashHit(false); }
    if (e.stagger > 0) e.stagger -= dt;
    if (e.empTimer > 0) {
      e.empTimer -= dt;
      if (e.kind === 'sentinel') e.eyeMat.color.setHex(0x38d2ff);
      if (e.rig) e.rig.animate(dt, { speed: 0, stagger: 1 });
      continue;
    }
    if (e.kind === 'sentinel') e.eyeMat.color.setHex(0xff2f4a);

    const dx = player.pos.x - e.group.position.x, dz = player.pos.z - e.group.position.z;
    const d = Math.hypot(dx, dz) || 1;
    if (e.kind === 'sentinel') {
      e.patrolAng += dt * 0.7;
      if (d < 46) {
        if (d > 14) { e.group.position.x += (dx / d) * e.speed * dt; e.group.position.z += (dz / d) * e.speed * dt; }
        e.group.lookAt(player.pos.x, player.pos.y + 1.3, player.pos.z);
        e.shootCd -= dt;
        if (e.shootCd <= 0 && d < 36) {
          e.shootCd = 2.0 + Math.random();
          const dir = player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(e.group.position).normalize();
          const bm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b52 }));
          bm.position.copy(e.group.position); scene.add(bm);
          enemyBolts.push({ mesh: bm, dir, dmg: e.dmg, life: 2.2 });
        }
      }
      e.group.position.y = terrainHeight(e.group.position.x, e.group.position.z) + 3.2 + Math.sin(performance.now() * 0.003 + e.patrolAng) * 0.45;
    } else {
      // Ground zombie / runner / brute / Titan Boss chase + attack!
      const aggro = e.isBoss ? 90 : 52;
      if (d < aggro && e.stagger <= 0) {
        const stopR = e.isBoss ? 3.2 : 1.7;
        if (d > stopR) {
          const nx = e.group.position.x + (dx / d) * e.speed * dt;
          const nz = e.group.position.z + (dz / d) * e.speed * dt;
          const [cx, cz] = collideXZ(nx, nz, e.isBoss ? 1.0 : 0.48);
          e.group.position.set(cx, terrainHeight(cx, cz), cz);
        }
        e.group.rotation.y = Math.atan2(dx, dz);
        e.rig.animate(dt, { speed: d > stopR ? e.speed : 0, zombie: e.kind === 'shambler' || e.kind === 'runner', sprint: e.kind === 'runner', stagger: e.stagger });
        e.attackCd -= dt;
        if (d < stopR + 1.2 && e.attackCd <= 0) {
          e.attackCd = e.isBoss ? 1.3 : 1.1;
          damagePlayer(e.dmg);
        } else if (e.isBoss && d < 32 && e.shootCd <= 0) {
          e.shootCd = 3.2;
          const dir = player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(e.group.position.clone().add(new THREE.Vector3(0, 2.2, 0))).normalize();
          const bm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2f6d }));
          bm.position.copy(e.group.position).add(new THREE.Vector3(0, 2.2, 0)); scene.add(bm);
          enemyBolts.push({ mesh: bm, dir, dmg: 16, life: 3.0 });
          spawnShockwave(e.group.position, 0xff2f6d, 9, 0.5);
        }
      } else {
        e.rig.animate(dt, { speed: 0, zombie: e.kind === 'shambler' || e.kind === 'runner', stagger: e.stagger });
      }
    }
    if (e.hpFg) e.hpFg.scale.x = Math.max(0.02, e.hp / e.maxHp);
  }
}

function damagePlayer(amt) {
  if (player.invulnT > 0 || inVehicle) return;
  player.hp = Math.max(0, player.hp - amt);
  player.hitShake = 0.35;
  Sfx.hurt();
  $('dmgVignette').style.opacity = '0.88';
  setTimeout(() => { $('dmgVignette').style.opacity = '0'; }, 200);
}

/* ==================== 9. Input Handling ==================== */
const keys = {};
let dragging = false, dragDist = 0, lastMX = 0, lastMY = 0;

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Escape') {
    if (openModalId) { closeModal(openModalId); return; }
    if (inGame) togglePause(); return;
  }
  if (!inGame) return;
  if (e.code === 'KeyM' && !paused) { openModalId === 'modalMap' ? closeModal('modalMap') : openModal('modalMap'); return; }
  if (e.code === 'KeyB' && !paused) { openModalId === 'modalStore' ? closeModal('modalStore') : openModal('modalStore'); return; }
  if (e.code === 'KeyJ' && !paused) { openModalId === 'modalMissions' ? closeModal('modalMissions') : openModal('modalMissions'); return; }
  if (e.code === 'KeyK' && !paused) { openModalId === 'modalChar' ? closeModal('modalChar') : openModal('modalChar'); return; }
  if (e.code === 'KeyG' && !paused) { openModalId === 'modalGarage' ? closeModal('modalGarage') : openModal('modalGarage'); return; }
  if (paused || openModalId) return;

  if (e.code === 'KeyF') toggleVehicle();
  if (e.code === 'KeyQ') doDodgeRoll();
  if (e.code === 'KeyE') doInteract();
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyV') cycleCam();
  if (e.code === 'KeyZ') switchWeapon(-1);
  if (e.code === 'KeyX') switchWeapon(1);
  if (e.code === 'KeyN') {
    const tList = [['auto', 'Auto Day/Night'], ['sunrise', 'Sunrise'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['sunset', 'Sunset'], ['night', 'Night']];
    const i = (tList.findIndex((p) => p[0] === settings.timeMode) + 1) % tList.length;
    settings.timeMode = tList[i][0];
    const map = { sunrise: 0.21, morning: 0.36, afternoon: 0.56, sunset: 0.74, night: 0.02 };
    if (map[settings.timeMode] !== undefined) timeT = map[settings.timeMode];
    toast('Time: ' + tList[i][1]);
  }
  if (e.code === 'KeyT') {
    const i = (WEATHER_MODES.indexOf(settings.weatherMode) + 1) % WEATHER_MODES.length;
    settings.weatherMode = WEATHER_MODES[i]; toast('Weather: ' + settings.weatherMode.toUpperCase());
  }
  if (e.code === 'Digit1') useAbility(0);
  if (e.code === 'Digit2') useAbility(1);
  if (e.code === 'Digit3') useAbility(2);
  if (e.code === 'Digit4') useAbility(3);
  if (e.code === 'KeyL' && inVehicle) { inVehicle.headlightsOn = !inVehicle.headlightsOn; toast('Headlights ' + (inVehicle.headlightsOn ? 'ON' : 'AUTO')); }
  if (e.code === 'KeyH' && inVehicle) Sfx.horn();
  if (e.code === 'Space' && $('dialogue').style.display === 'block') { e.preventDefault(); nextDialogueLine(); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('wheel', (e) => { if (inGame && !paused && !openModalId && !inVehicle) switchWeapon(e.deltaY > 0 ? 1 : -1); });

canvas.addEventListener('mousedown', (e) => {
  if (!inGame || paused || openModalId) return;
  Sfx.init(); Sfx.resume();
  if (e.button === 2) { aiming = true; return; }
  if (e.button === 0) {
    dragging = true; dragDist = 0; lastMX = e.clientX; lastMY = e.clientY;
    if (!inVehicle && (document.pointerLockElement === canvas || aiming)) fireRifle();
  }
});
addEventListener('mouseup', (e) => {
  if (e.button === 2) aiming = false;
  if (e.button === 0) {
    if (dragging && dragDist < 6 && inGame && !paused && !openModalId && !inVehicle && document.pointerLockElement !== canvas) fireRifle();
    dragging = false;
  }
});
canvas.addEventListener('dblclick', () => { if (inGame && !paused && !openModalId && document.pointerLockElement !== canvas) try { canvas.requestPointerLock(); } catch (err) {} });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!inGame || paused || openModalId) return;
  let dx = 0, dy = 0;
  if (document.pointerLockElement === canvas) { dx = e.movementX; dy = e.movementY; }
  else if (dragging) { dx = e.clientX - lastMX; dy = e.clientY - lastMY; dragDist += Math.hypot(dx, dy); lastMX = e.clientX; lastMY = e.clientY; }
  else return;
  const sens = (aiming ? 0.0014 : 0.0024) * settings.sens;
  camYaw -= dx * sens; camPitch = clamp(camPitch - dy * sens * (settings.invertY ? -1 : 1), -0.92, 0.72);
});

function cycleCam() {
  const order = ['tpp', 'tppfar', 'fpp'];
  camMode = order[(order.indexOf(camMode) + 1) % order.length];
  settings.cam = camMode; saveSettings(settings);
  hero.group.visible = !inVehicle && camMode !== 'fpp';
  toast('Camera: ' + camMode.toUpperCase());
}

/* ==================== 10. Player Movement, Gravity & Camera-vs-Rock Collision ==================== */
function updatePlayer(dt) {
  if (player.invulnT > 0) player.invulnT -= dt;
  if (player.dodgeCd > 0) player.dodgeCd -= dt;
  if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 9);
  if (player.muzzleT > 0) { player.muzzleT -= dt; if (player.muzzleT <= 0) muzzleFlash.visible = false; }
  if (player.hitShake > 0) player.hitShake = Math.max(0, player.hitShake - dt * 2.2);

  if (inVehicle) {
    const v = inVehicle;
    const nitroBoost = (keys.ShiftLeft && player.vehMods.includes('nitro') && v.fuel > 2) ? 1.42 : 1.0;
    const prevDmg = v.damage;
    stepVehiclePhysics(v, dt, {
      throttle: (keys.KeyW || keys.ArrowUp ? 1 : 0) * nitroBoost,
      brake: keys.KeyS || keys.ArrowDown ? 1 : 0,
      steerIn: (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0),
      handbrake: !!keys.Space,
    }, collideXZ, world.nightFactor, world.rainIntensity);
    if (player.vehMods.includes('armor_car') && v.damage > prevDmg) v.damage = prevDmg + (v.damage - prevDmg) * 0.5;
    player.pos.copy(v.pos); player.yaw = v.yaw; player.speed = Math.abs(v.speed);
    if (Math.abs(v.speed) > 1.2 && !dragging) camYaw = lerpAngle(camYaw, v.yaw + Math.PI, Math.min(1, dt * 2.2));
    return;
  }

  let vx = 0, vz = 0;
  let sprint = false;
  if (player.dodgeT > 0) {
    player.dodgeT = Math.max(0, player.dodgeT - dt);
    vx = player.dodgeDir.x * 13.5; vz = player.dodgeDir.z * 13.5;
  } else {
    const fwdIn = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const strIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const moving = !!(fwdIn || strIn);
    sprint = moving && !!keys.ShiftLeft && player.stamina > 2 && !keys.KeyC;
    player.crouch = !!keys.KeyC;
    const baseSpd = (sprint ? 10.2 : player.crouch ? 3.2 : 5.8) * (heroLook.perk?.speed || 1);
    if (moving) {
      const s = Math.sin(camYaw), c = Math.cos(camYaw);
      vx = -s * fwdIn + c * strIn; vz = -c * fwdIn - s * strIn;
      const l = Math.hypot(vx, vz) || 1;
      vx = (vx / l) * baseSpd; vz = (vz / l) * baseSpd;
      if (sprint) player.stamina = Math.max(0, player.stamina - 14 * dt);
    }
    if (!sprint) player.stamina = Math.min(100, player.stamina + (hasPower('stamina_pro') ? 21 : 14) * dt);
  }

  player.speed = Math.hypot(vx, vz);
  const [nx, nz] = collideXZ(player.pos.x + vx * dt, player.pos.z + vz * dt, 0.58);
  player.pos.x = nx; player.pos.z = nz;

  const swim = isInWater(nx, nz) && !activeWorld.lava;
  const groundY = swim ? WATER_Y - 0.85 : terrainHeight(nx, nz);
  if (isInWater(nx, nz) && activeWorld.lava && player.pos.y <= WATER_Y + 0.3) damagePlayer(18 * dt);

  const grav = activeWorld.gravity || 20;
  if (keys.Space && player.onGround && !swim) { player.vy = 8.4; player.onGround = false; Sfx.jump(); }
  player.vy = swim ? 0 : player.vy - grav * dt;
  player.pos.y += player.vy * dt;
  if (player.pos.y <= groundY) { player.pos.y = groundY; player.vy = 0; player.onGround = true; }

  const tgtYaw = (aiming || camMode === 'fpp') ? camYaw + Math.PI : (player.speed > 0.2 ? Math.atan2(vx, vz) : player.yaw);
  player.yaw = lerpAngle(player.yaw, tgtYaw, Math.min(1, dt * 11));
  const turnDelta = wrapAngle(player.yaw - lastHeroYaw); lastHeroYaw = player.yaw;

  hero.group.position.copy(player.pos);
  hero.group.rotation.y = player.yaw;
  hero.animate(dt, {
    speed: player.speed, sprint, crouch: player.crouch, airborne: !player.onGround,
    swim, aiming, turnDelta, dodge: player.dodgeT / 0.48, recoil: player.recoil,
    stagger: player.hitShake > 0.15 ? 1 : 0,
  });

  if (player.speed > 0.5 && (player.onGround || swim)) {
    footstepT += dt;
    if (footstepT >= (sprint ? 0.26 : 0.42)) {
      footstepT = 0;
      Sfx.step(swim ? 'water' : isRoadSurface(nx, nz) ? 'road' : 'rock');
    }
  }

  if (player.reloadT > 0) {
    player.reloadT -= dt;
    if (player.reloadT <= 0) {
      const ws = curWeaponSpec();
      const take = Math.min(ws.mag - player.ammo, player.reserve);
      player.ammo += take; player.reserve -= take;
    }
  }
  if (player.shootCd > 0) player.shootCd -= dt;
  if (dragging && document.pointerLockElement === canvas && !inVehicle) fireRifle();
}

function updateCamera(dt) {
  const shakeX = player.hitShake > 0 ? (Math.random() - 0.5) * player.hitShake * 0.45 : 0;
  const shakeY = player.hitShake > 0 ? (Math.random() - 0.5) * player.hitShake * 0.35 + player.recoil * 0.04 : player.recoil * 0.04;

  if (camMode === 'fpp' && !inVehicle) {
    camera.position.set(player.pos.x + shakeX, player.pos.y + (player.crouch ? 1.15 : 1.65) + shakeY, player.pos.z);
    camera.rotation.order = 'YXZ'; camera.rotation.y = camYaw; camera.rotation.x = camPitch + player.recoil * 0.02;
    hero.group.visible = false;
  } else if (camMode === 'fpp' && inVehicle) {
    const v = inVehicle;
    camera.position.set(v.pos.x + Math.sin(v.yaw) * 0.35, v.pos.y + v.spec.hgt - 0.16, v.pos.z + Math.cos(v.yaw) * 0.35);
    camera.rotation.order = 'YXZ'; camera.rotation.y = v.yaw + Math.PI; camera.rotation.x = camPitch * 0.5;
  } else {
    const back = inVehicle ? (camMode === 'tppfar' ? 11.5 : 8.2) : (aiming ? 2.5 : camMode === 'tppfar' ? 6.6 : 4.2);
    const side = inVehicle ? 0 : (aiming ? 0.72 : 0.42);
    const up = inVehicle ? 3.2 : (aiming ? 1.72 : 2.18);
    // Spring-arm sweep from player toward desired camera point so camera pulls forward instead of pushing behind rocks!
    const tgtX = player.pos.x + Math.sin(camYaw) * back + Math.cos(camYaw) * side;
    const tgtZ = player.pos.z + Math.cos(camYaw) * back - Math.sin(camYaw) * side;
    let cx = tgtX, cz = tgtZ;
    for (let s = 1; s <= 10; s++) {
      const f = s / 10;
      const sx = lerp(player.pos.x, tgtX, f), sz = lerp(player.pos.z, tgtZ, f);
      const [px, pz] = collideXZ(sx, sz, 0.52);
      if (Math.hypot(px - sx, pz - sz) > 0.08) {
        const safe = Math.max(0.18, f - 0.1);
        cx = lerp(player.pos.x, tgtX, safe);
        cz = lerp(player.pos.z, tgtZ, safe);
        break;
      }
    }
    let cy = Math.max(player.pos.y + up - Math.sin(camPitch) * (back * 0.65), terrainHeight(cx, cz) + 0.85);
    camera.position.lerp(new THREE.Vector3(cx + shakeX, cy + shakeY, cz), Math.min(1, dt * 12));
    camera.lookAt(player.pos.x - Math.sin(camYaw) * 8, player.pos.y + (inVehicle ? 1.35 : 1.55) + Math.sin(camPitch) * 6, player.pos.z - Math.cos(camYaw) * 8);
    hero.group.visible = !inVehicle;
  }
  camera.fov = lerp(camera.fov, aiming ? 48 : inVehicle ? 64 + Math.min(14, player.speed * 0.35) : 62, Math.min(1, dt * 8));
  camera.updateProjectionMatrix();
  $('crosshair').style.display = (camMode === 'fpp' || aiming) && !inVehicle ? 'block' : 'none';
  $('windshieldRain').style.opacity = (inVehicle && camMode === 'fpp' && world.rainIntensity > 0.25) ? String(world.rainIntensity * 0.9) : '0';
}

/* ==================== 11. Compass, HUD & Minimap ==================== */
const CARDINALS = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
function getActiveTarget() {
  const wp = mapSys.getWaypoint(); if (wp) return wp;
  if (cpIdx < cpMeshes.length) return cpMeshes[cpIdx];
  const cr = crateMeshes.find((c) => !c.done); if (cr) return cr;
  const e = enemies.find((x) => !x.dead); if (e) return e.group.position;
  return MISSIONS[player.missionIdx]?.target || null;
}
function updateCompass() {
  const headingDeg = (((-camYaw * 180 / Math.PI) % 360) + 360) % 360;
  let html = '';
  for (const [lbl, deg] of CARDINALS) {
    let diff = deg - headingDeg;
    while (diff > 180) diff -= 360; while (diff < -180) diff += 360;
    if (Math.abs(diff) <= 68) html += `<span class="cTick" style="left:${50 + (diff / 68) * 48}%">${lbl}</span>`;
  }
  $('compassTrack').innerHTML = html;
  const tgt = getActiveTarget();
  const mk = $('compassMarker');
  if (tgt) {
    const ang = Math.atan2(tgt.x - player.pos.x, -(tgt.z - player.pos.z)) * 180 / Math.PI;
    let diff = ang - headingDeg; while (diff > 180) diff -= 360; while (diff < -180) diff += 360;
    mk.style.left = clamp(50 + (diff / 68) * 48, 4, 96) + '%'; mk.style.display = 'block';
  } else mk.style.display = 'none';
}

let fpsAcc = 0, fpsCnt = 0, fpsShown = 60, uiT = 0;
function updateHUD(dt) {
  const ws = curWeaponSpec();
  $('hpBar').firstElementChild.style.width = clamp((player.hp / player.maxHp) * 100, 0, 100) + '%';
  $('stamBar').firstElementChild.style.width = clamp(player.stamina, 0, 100) + '%';
  $('sparkVal').textContent = player.spark;
  $('ammoNow').textContent = player.ammo;
  $('ammoRes').textContent = player.reserve;
  $('ammoBar').firstElementChild.style.width = ((player.ammo / ws.mag) * 100) + '%';
  $('wpnName').textContent = `${ws.name.toUpperCase()} Lv.${player.weaponLevels[ws.id]} · [Z/X] SWITCH · [R] RELOAD`;

  for (let i = 0; i < 4; i++) {
    if (abCd[i] > 0) abCd[i] = Math.max(0, abCd[i] - dt);
    const slot = $('ab' + i);
    slot.querySelector('.cd').style.height = (abCd[i] / abMax[i] * 100) + '%';
    slot.classList.toggle('ready', abCd[i] <= 0);
  }
  if (inVehicle) {
    $('spdVal').textContent = Math.round(Math.abs(inVehicle.speed) * 3.6);
    $('gearBadge').textContent = inVehicle.gear === -1 ? 'R' : inVehicle.gear === 0 ? 'N' : inVehicle.gear;
    $('rpmFill').style.width = (inVehicle.rpm * 100) + '%';
    $('fuelLbl').textContent = `FUEL ${Math.round(inVehicle.fuel)}%`;
    $('dmgLbl').textContent = inVehicle.damage > 40 ? `DMG ${Math.round(inVehicle.damage)}%` : 'OK';
  }
  const tgt = getActiveTarget();
  if (tgt) {
    $('missionDist').textContent = fmtDist(Math.hypot(player.pos.x - tgt.x, player.pos.z - tgt.z));
    beaconMesh.visible = true;
    beaconMesh.position.set(tgt.x, terrainHeight(tgt.x, tgt.z) + 5.2 + Math.sin(performance.now() * 0.004) * 0.8, tgt.z);
    beaconMesh.rotation.y += dt * 1.8;
  } else { $('missionDist').textContent = 'Complete'; beaconMesh.visible = false; }

  const inter = getNearestInteract();
  $('interactPrompt').textContent = inter ? inter.label : '';
  $('interactPrompt').style.display = inter ? 'block' : 'none';

  const hrs = Math.floor((timeT * 24) % 24), mins = Math.floor(((timeT * 24) % 1) * 60);
  $('envPill').textContent = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')} · ${world.weather}`;

  uiT += dt; fpsAcc += dt; fpsCnt++;
  if (fpsAcc >= 0.5) { fpsShown = Math.round(fpsCnt / fpsAcc); fpsAcc = 0; fpsCnt = 0; }
  $('fpsPill').style.display = settings.showFps ? 'block' : 'none';
  if (settings.showFps) $('fpsPill').textContent = `${fpsShown} FPS · ${renderer.info.render.calls} draws`;
  if (uiT >= 0.08) {
    uiT = 0; updateCompass();
    mapSys.renderMinimap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, missionTarget: tgt });
  }
}

/* ==================== 12. Modals: Spark Store, 10 Worlds, 10 Missions, Map, Character, Garage, Saves ==================== */
function openModal(id) {
  if (openModalId) closeModal(openModalId);
  openModalId = id; $(id).style.display = 'flex';
  if (document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch (e) {}
  if (id === 'modalMap') { mapSys.centerOn(player.pos.x, player.pos.z); mapSys.renderFullMap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, missionTarget: getActiveTarget() }); }
  else if (id === 'modalStore') renderStore();
  else if (id === 'modalMissions') renderMissionsAndWorlds();
  else if (id === 'modalSaves') renderSaveSlots();
  else if (id === 'modalGarage') renderGarageUI();
  else if (id === 'modalChar') renderCharacterUI();
  else if (id === 'modalSettings') syncSettingsUI();
}
function closeModal(id) { $(id).style.display = 'none'; if (openModalId === id) openModalId = null; }
function togglePause() { paused = !paused; $('modalPause').style.display = paused ? 'flex' : 'none'; if (paused && document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch (e) {} }

document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.close)));
$('pResume').onclick = () => togglePause();
$('pStore').onclick = () => { togglePause(); openModal('modalStore'); };
$('pMissions').onclick = () => { togglePause(); openModal('modalMissions'); };
$('pMap').onclick = () => { togglePause(); openModal('modalMap'); };
$('pChar').onclick = () => { togglePause(); openModal('modalChar'); };
$('pGarage').onclick = () => { togglePause(); openModal('modalGarage'); };
$('pSaves').onclick = () => { togglePause(); openModal('modalSaves'); };
$('pSettings').onclick = () => { togglePause(); openModal('modalSettings'); };
$('pMenu').onclick = () => { paused = false; $('modalPause').style.display = 'none'; inGame = false; $('hud').style.display = 'none'; $('menu').style.display = 'flex'; };

// Spark Store UI
document.querySelectorAll('#modalStore .tabBtn').forEach((b) => b.onclick = () => {
  document.querySelectorAll('#modalStore .tabBtn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active'); storeTab = b.dataset.tab; renderStore();
});
function renderStore() {
  $('storeSpark').textContent = player.spark;
  const el = $('storeContent'); el.innerHTML = '';
  if (storeTab === 'weapons') {
    WEAPONS.forEach((w) => {
      const owned = player.ownedWeapons.includes(w.id);
      const lvl = player.weaponLevels[w.id] || 1;
      const uCost = upgradeCost(lvl);
      const card = document.createElement('div'); card.className = 'card' + (player.curWeapon === w.id ? ' active' : '');
      card.innerHTML = `<h4>${w.name} ${owned ? `(Lv.${lvl}/5)` : ''}</h4><small>${w.role} · Base DMG ${w.baseDmg} · Mag ${w.mag}</small>
        <div style="display:flex;gap:8px;margin-top:6px;align-items:center;flex-wrap:wrap">
          ${!owned ? `<button class="btn sm primary" data-buyw="${w.id}">Buy ${w.cost} ⚡</button>`
            : `${player.curWeapon !== w.id ? `<button class="btn sm" data-eqw="${w.id}">Equip</button>` : '<span class="badge easy" style="margin:0;padding:4px 8px">Equipped</span>'}
               ${lvl < 5 ? `<button class="btn sm primary" data-upw="${w.id}" style="white-space:nowrap">Up Lv.${lvl + 1} (${uCost} ⚡)</button>` : '<span class="badge medium" style="margin:0">MAX</span>'}`}
        </div>`;
      el.appendChild(card);
    });
    el.querySelectorAll('[data-buyw]').forEach((b) => b.onclick = () => {
      const w = WEAPONS.find((x) => x.id === b.dataset.buyw);
      if (player.spark < w.cost) return toast(`Need ${w.cost} ⚡ Spark!`, true);
      player.spark -= w.cost; player.ownedWeapons.push(w.id); player.curWeapon = w.id; player.ammo = curWeaponSpec().mag;
      Sfx.quest(); toast(`Unlocked ${w.name}!`); renderStore();
    });
    el.querySelectorAll('[data-eqw]').forEach((b) => b.onclick = () => { player.curWeapon = b.dataset.eqw; player.ammo = curWeaponSpec().mag; renderStore(); Sfx.ui(); });
    el.querySelectorAll('[data-upw]').forEach((b) => b.onclick = () => {
      const id = b.dataset.upw, c = upgradeCost(player.weaponLevels[id]);
      if (player.spark < c) return toast(`Need ${c} ⚡ Spark!`, true);
      player.spark -= c; player.weaponLevels[id]++; player.ammo = curWeaponSpec().mag;
      Sfx.quest(); toast(`Upgraded to Lv.${player.weaponLevels[id]}!`); renderStore();
    });
  } else if (storeTab === 'outfits') {
    OUTFITS.forEach((o) => {
      const owned = player.ownedOutfits.includes(o.id);
      const card = document.createElement('div'); card.className = 'card' + (player.curOutfit === o.id ? ' active' : '');
      card.innerHTML = `<h4>${o.name}</h4><small>Full jacket, armor plates, cape &amp; core trim</small>
        <div style="margin-top:6px">${!owned ? `<button class="btn sm primary" data-buyo="${o.id}">Buy ${o.cost} ⚡</button>`
          : (player.curOutfit === o.id ? '<span class="badge easy">Wearing</span>' : `<button class="btn sm" data-eqo="${o.id}">Wear</button>`)}</div>`;
      el.appendChild(card);
    });
    el.querySelectorAll('[data-buyo]').forEach((b) => b.onclick = () => {
      const o = OUTFITS.find((x) => x.id === b.dataset.buyo);
      if (player.spark < o.cost) return toast(`Need ${o.cost} ⚡ Spark!`, true);
      player.spark -= o.cost; player.ownedOutfits.push(o.id); equipOutfit(o); Sfx.quest(); renderStore();
    });
    el.querySelectorAll('[data-eqo]').forEach((b) => b.onclick = () => { equipOutfit(OUTFITS.find((x) => x.id === b.dataset.eqo)); Sfx.ui(); renderStore(); });
  } else if (storeTab === 'powers') {
    POWERS.forEach((p) => {
      const owned = hasPower(p.id), okLvl = player.level >= p.reqLvl;
      const card = document.createElement('div'); card.className = 'card' + (owned ? ' active' : '');
      card.innerHTML = `<h4>${p.name} <span class="badge ${okLvl ? 'easy' : 'hard'}">Lv.${p.reqLvl}+</span></h4><small>${p.desc}</small>
        <div style="margin-top:6px">${owned ? '<span class="badge easy">Unlocked</span>' : `<button class="btn sm ${okLvl ? 'primary' : ''}" data-buyp="${p.id}">Unlock ${p.cost} ⚡</button>`}</div>`;
      el.appendChild(card);
    });
    el.querySelectorAll('[data-buyp]').forEach((b) => b.onclick = () => {
      const p = POWERS.find((x) => x.id === b.dataset.buyp);
      if (player.level < p.reqLvl) return toast(`Reach Lv.${p.reqLvl} first! (Or keep defeating zombies)`, true);
      if (player.spark < p.cost) return toast(`Need ${p.cost} ⚡ Spark!`, true);
      player.spark -= p.cost; player.powers.push(p.id); recomputeMaxHp(); Sfx.quest(); toast(`Power unlocked: ${p.name}!`); renderStore();
    });
  } else {
    VEH_UPGRADES.forEach((u) => {
      const owned = player.vehMods.includes(u.id);
      const card = document.createElement('div'); card.className = 'card' + (owned ? ' active' : '');
      card.innerHTML = `<h4>${u.name}</h4><small>${u.desc}</small>
        <div style="margin-top:6px">${owned ? '<span class="badge easy">Installed</span>' : `<button class="btn sm primary" data-buyv="${u.id}">Install ${u.cost} ⚡</button>`}</div>`;
      el.appendChild(card);
    });
    el.querySelectorAll('[data-buyv]').forEach((b) => b.onclick = () => {
      const u = VEH_UPGRADES.find((x) => x.id === b.dataset.buyv);
      if (player.spark < u.cost) return toast(`Need ${u.cost} ⚡ Spark!`, true);
      player.spark -= u.cost; player.vehMods.push(u.id); Sfx.quest(); toast(`Installed ${u.name}!`); renderStore();
    });
  }
}
function equipOutfit(o) {
  player.curOutfit = o.id;
  heroLook = { ...heroLook, jacket: o.jacket, pants: o.pants, armor: o.armor, cape: o.cape, accent: o.accent, capeOn: o.capeOn };
  hero.applyLook(heroLook);
  toast(`Equipped outfit: ${o.name}`);
}

// 10 Missions & 10 Worlds Switcher
$('tabMissions').onclick = () => { $('tabMissions').classList.add('active'); $('tabWorlds').classList.remove('active'); $('missionLogList').style.display = 'grid'; $('worldsGrid').style.display = 'none'; };
$('tabWorlds').onclick = () => { $('tabWorlds').classList.add('active'); $('tabMissions').classList.remove('active'); $('worldsGrid').style.display = 'grid'; $('missionLogList').style.display = 'none'; };
function renderMissionsAndWorlds() {
  const mEl = $('missionLogList'); mEl.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const done = player.completedMissions.includes(m.id);
    const w = getWorldById(m.worldId);
    const card = document.createElement('div'); card.className = 'card' + (i === player.missionIdx ? ' active' : '');
    card.innerHTML = `<h4><span class="badge ${m.diff.toLowerCase()}">${m.diff}</span>${done ? '✓ ' : ''}${m.title}</h4>
      <small>${w.name} (${w.realm}) · Reward: <b style="color:#ffe066">${m.spark} ⚡</b> + ${m.xp} XP</small>
      <small>${m.objective}</small>
      <button class="btn sm primary" data-go-m="${i}" style="margin-top:6px">Launch Mission</button>`;
    mEl.appendChild(card);
  });
  mEl.querySelectorAll('[data-go-m]').forEach((b) => b.onclick = () => { closeModal('modalMissions'); if (!inGame) startSession(false); startMission(Number(b.dataset.goM)); });

  const wEl = $('worldsGrid'); wEl.innerHTML = '';
  WORLDS.forEach((w) => {
    const card = document.createElement('div'); card.className = 'card' + (w.id === activeWorld.id ? ' active' : '');
    card.innerHTML = `<h4><span class="badge ${w.diff.toLowerCase()}">${w.diff}</span>${w.num}. ${w.name}</h4>
      <small>${w.realm} · Gravity ${(w.gravity / 20 * 100).toFixed(0)}%</small><small>${w.desc}</small>
      <button class="btn sm primary" data-go-w="${w.id}" style="margin-top:6px">${w.id === activeWorld.id ? 'Current World' : 'Travel Here'}</button>`;
    wEl.appendChild(card);
  });
  wEl.querySelectorAll('[data-go-w]').forEach((b) => b.onclick = () => { closeModal('modalMissions'); if (!inGame) startSession(false); travelToWorld(b.dataset.goW); });
}

// Full Map events
{
  const fm = $('fullMap'); let mDrag = false, moved = false, lx = 0, ly = 0;
  const rr = () => mapSys.renderFullMap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, missionTarget: getActiveTarget() });
  fm.onmousedown = (e) => { mDrag = true; moved = false; lx = e.clientX; ly = e.clientY; };
  addEventListener('mouseup', (e) => {
    if (mDrag && !moved && openModalId === 'modalMap') {
      const r = fm.getBoundingClientRect();
      mapSys.setWaypoint(mapSys.screenToWorld(((e.clientX - r.left) / r.width) * fm.width, ((e.clientY - r.top) / r.height) * fm.height));
      rr(); toast('GPS waypoint set');
    }
    mDrag = false;
  });
  fm.onmousemove = (e) => { if (!mDrag) return; const dx = e.clientX - lx, dy = e.clientY - ly; if (Math.hypot(dx, dy) > 2) moved = true; lx = e.clientX; ly = e.clientY; mapSys.panBy(dx, dy); rr(); };
  fm.onwheel = (e) => { e.preventDefault(); mapSys.setZoom(mapSys.getZoom() * (e.deltaY < 0 ? 1.18 : 0.85)); rr(); };
  $('mapZoomIn').onclick = () => { mapSys.setZoom(mapSys.getZoom() * 1.25); rr(); };
  $('mapZoomOut').onclick = () => { mapSys.setZoom(mapSys.getZoom() * 0.8); rr(); };
  $('mapCenter').onclick = () => { mapSys.centerOn(player.pos.x, player.pos.z); rr(); };
  $('mapClearWp').onclick = () => { mapSys.setWaypoint(null); rr(); };
  $('minimap').onclick = () => openModal('modalMap');
}

// Swatches & Character / Garage / Saves / Settings UI
function makeSwatches(id, colors, active, onPick) {
  const el = $(id); el.innerHTML = '';
  colors.forEach((c) => {
    const sw = document.createElement('div');
    sw.className = 'swatch' + (c === active ? ' on' : '');
    sw.style.background = typeof c === 'string' ? c : '#' + c.toString(16).padStart(6, '0');
    sw.onclick = () => { onPick(c); makeSwatches(id, colors, c, onPick); };
    el.appendChild(sw);
  });
}
function renderCharacterUI() {
  const g = $('charPresetGrid'); g.innerHTML = '';
  Object.entries(HERO_PRESETS).forEach(([k, p]) => {
    const c = document.createElement('div'); c.className = 'card' + (heroLook.preset === k ? ' active' : '');
    c.innerHTML = `<h4>${p.name}</h4><small>${p.role}</small>`;
    c.onclick = () => { heroLook = { ...p, preset: k }; hero.applyLook(heroLook); recomputeMaxHp(); $('opName').textContent = p.name; renderCharacterUI(); };
    g.appendChild(c);
  });
  makeSwatches('jacketSwatches', [0x2c333d, 0x3c5268, 0x9c7b52, 0x781d26, 0x1e223a, 0xd4dae2], heroLook.jacket, (c) => { heroLook.jacket = c; hero.applyLook({ jacket: c }); });
  makeSwatches('armorSwatches',  [0x626c7a, 0x20242a, 0xd4a438, 0x9aa6b5, 0x2d4a5e], heroLook.armor, (c) => { heroLook.armor = c; hero.applyLook({ armor: c }); });
  makeSwatches('hairSwatches',   ['#1d1714', '#3d2a1c', '#0d0e12', '#6a523c', '#9a9ea4'], heroLook.hair, (c) => { heroLook.hair = c; hero.applyLook({ hair: c }); });
  $('optCape').checked = !!heroLook.capeOn; $('optCape').onchange = () => { heroLook.capeOn = $('optCape').checked; hero.applyLook({ capeOn: heroLook.capeOn }); };
}
function renderGarageUI() {
  const g = $('garageVehGrid'); g.innerHTML = '';
  vehicles.forEach((v, i) => {
    const c = document.createElement('div'); c.className = 'card' + (i === activeGarageVeh ? ' active' : '');
    c.innerHTML = `<h4>${v.spec.name}</h4><small>${v.spec.category} · Fuel ${Math.round(v.fuel)}%</small>`;
    c.onclick = () => { activeGarageVeh = i; renderGarageUI(); };
    g.appendChild(c);
  });
  const sel = vehicles[activeGarageVeh];
  makeSwatches('vehPaintSwatches', [0x9b1b2c, 0x2d3a34, 0x2a486b, 0x1a1e24, 0xcfd6de, 0xc47e28, 0x3b6e5c], sel.custom.color, (c) => { sel.custom.color = c; sel.paintMat.color.setHex(c); });
  makeSwatches('vehLightSwatches', [0xfff5dc, 0x74d8ff, 0xffd268, 0xf052ff], sel.custom.headlightColor, (c) => { sel.custom.headlightColor = c; if (sel.headSpot) sel.headSpot.color.setHex(c); });
}
$('gRepair').onclick = () => { const v = vehicles[activeGarageVeh]; v.fuel = 100; v.damage = 0; toast(`${v.spec.name} repaired 100%`); renderGarageUI(); Sfx.heal(); };
$('gSummon').onclick = () => { const v = vehicles[activeGarageVeh]; const [cx, cz] = collideXZ(player.pos.x + 6, player.pos.z + 4, 2); v.pos.set(cx, terrainHeight(cx, cz), cz); v.speed = 0; v.root.position.copy(v.pos); toast(`${v.spec.name} delivered nearby`); closeModal('modalGarage'); };

function buildSaveData() {
  return {
    pos: { x: player.pos.x, z: player.pos.z }, yaw: player.yaw, hp: player.hp, stamina: player.stamina,
    level: player.level, xp: player.xp, xpNext: player.xpNext, spark: player.spark,
    ownedWeapons: player.ownedWeapons, weaponLevels: player.weaponLevels, curWeapon: player.curWeapon,
    ownedOutfits: player.ownedOutfits, curOutfit: player.curOutfit, powers: player.powers, vehMods: player.vehMods,
    missionIdx: player.missionIdx, completedMissions: player.completedMissions, worldId: activeWorld.id, timeT, heroLook: { ...heroLook },
    kills: player.kills, shardsFound: player.shardsFound,
    vehicles: vehicles.map((v) => ({ x: v.pos.x, z: v.pos.z, yaw: v.yaw, fuel: v.fuel, damage: v.damage, color: v.custom.color, light: v.custom.headlightColor })),
  };
}
function applySaveData(s) {
  if (!s) return;
  player.level = s.level || 1; player.xp = s.xp || 0; player.xpNext = s.xpNext || 220;
  player.spark = s.spark ?? 300;
  player.ownedWeapons = s.ownedWeapons || ['carbine'];
  player.weaponLevels = s.weaponLevels || { carbine: 1, smg: 1, shotgun: 1, sniper: 1 };
  player.curWeapon = s.curWeapon || 'carbine';
  player.ownedOutfits = s.ownedOutfits || ['recon']; player.curOutfit = s.curOutfit || 'recon';
  player.powers = s.powers || []; player.vehMods = s.vehMods || [];
  player.missionIdx = s.missionIdx || 0;
  player.completedMissions = s.completedMissions || [];
  player.kills = s.kills || 0; player.shardsFound = s.shardsFound || 0;
  if (s.heroLook) { heroLook = { ...s.heroLook }; hero.applyLook(heroLook); $('opName').textContent = heroLook.name || 'KAEL VANCE'; }
  recomputeMaxHp(); player.hp = Math.min(player.maxHp, s.hp || player.maxHp);
  player.ammo = curWeaponSpec().mag;
  if (s.worldId) travelToWorld(s.worldId, true);
  if (typeof s.timeT === 'number') timeT = s.timeT;
  if (s.pos) player.pos.set(s.pos.x, terrainHeight(s.pos.x, s.pos.z), s.pos.z);
  if (Array.isArray(s.vehicles)) {
    s.vehicles.forEach((sv, i) => {
      const v = vehicles[i]; if (!v || !sv) return;
      v.pos.set(sv.x, terrainHeight(sv.x, sv.z), sv.z);
      v.yaw = sv.yaw || 0; v.fuel = sv.fuel ?? 100; v.damage = sv.damage || 0; v.speed = 0;
      if (sv.color !== undefined) { v.custom.color = sv.color; v.paintMat.color.setHex(sv.color); }
      if (sv.light !== undefined) { v.custom.headlightColor = sv.light; if (v.headSpot) v.headSpot.color.setHex(sv.light); }
      v.root.position.copy(v.pos); v.root.rotation.y = v.yaw;
    });
  }
  const m = MISSIONS[player.missionIdx];
  if (m) {
    $('missionDiff').textContent = m.diff;
    $('missionTitle').textContent = m.title;
    $('missionObj').textContent = player.completedMissions.includes(m.id) ? 'Mission Complete! Pick next [J]' : m.objective;
  }
  $('lvlBadge').textContent = 'Lv. ' + player.level;
  $('sparkVal').textContent = player.spark;
}
function renderSaveSlots() {
  const g = $('saveSlotGrid'); g.innerHTML = '';
  listSlots().forEach((s, i) => {
    const c = document.createElement('div'); c.className = 'card';
    c.innerHTML = `<h4>Slot ${i + 1}</h4><small>${s ? `Lv.${s.level} · ${s.spark ?? 0} ⚡ · ${s.worldId || 'vanguard'}` : 'Empty'}</small><small>${s ? formatSlotTime(s.savedAt) : '—'}</small>
      <div style="display:flex;gap:8px;margin-top:6px">${inGame ? `<button class="btn sm primary" data-sv="${i}">Save</button>` : ''}${s ? `<button class="btn sm" data-ld="${i}">Load</button>` : ''}</div>`;
    g.appendChild(c);
  });
  g.querySelectorAll('[data-sv]').forEach((b) => b.onclick = () => { saveSlot(Number(b.dataset.sv), buildSaveData()); toast('Saved!'); renderSaveSlots(); });
  g.querySelectorAll('[data-ld]').forEach((b) => b.onclick = () => { applySaveData(loadSlot(Number(b.dataset.ld))); closeModal('modalSaves'); startSession(false); });
}

function syncSettingsUI() {
  $('sQuality').value = settings.quality; $('sCam').value = camMode; $('sTime').value = settings.timeMode;
  $('sWeather').value = settings.weatherMode; $('sSens').value = settings.sens; $('sInvert').checked = settings.invertY;
  $('sSound').checked = settings.sound; $('sVol').value = settings.vol; $('sFps').checked = settings.showFps;
}
$('sQuality').onchange = (e) => applyQuality(e.target.value);
$('sCam').onchange = (e) => { camMode = e.target.value; settings.cam = camMode; saveSettings(settings); };
$('sTime').onchange = (e) => { settings.timeMode = e.target.value; saveSettings(settings); const mp = { sunrise: 0.21, morning: 0.36, afternoon: 0.56, sunset: 0.74, night: 0.02 }; if (mp[settings.timeMode] !== undefined) timeT = mp[settings.timeMode]; };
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
  $('btnContinue').onclick = () => {
    const data = loadSlot(latestIdx);
    applySaveData(data);
    startSession(false);
    if (!player.completedMissions.includes(player.missionIdx)) startMission(player.missionIdx, true);
  };
}
function startSession(fresh = true) {
  Sfx.init(); Sfx.resume(); Sfx.setVolume(settings.vol, settings.sound); Sfx.startMusic();
  $('menu').style.display = 'none'; $('hud').style.display = 'block';
  inGame = true; paused = false;
  if (fresh) startMission(0);
}
$('btnStart').onclick = () => startSession(true);
$('btnMenuWorlds').onclick = () => { openModal('modalMissions'); $('tabWorlds').click(); };
$('btnMenuSaves').onclick = () => openModal('modalSaves');
$('btnMenuSettings').onclick = () => openModal('modalSettings');
$('btnRespawn').onclick = () => { closeModal('modalDead'); player.hp = player.maxHp; player.stamina = 100; player.pos.set(OVERLOOK_POS.x, terrainHeight(OVERLOOK_POS.x, OVERLOOK_POS.z), OVERLOOK_POS.z); inVehicle = null; hero.group.visible = true; };

const clock = new THREE.Clock(); let autoSaveT = 0;
function loop() {
  requestAnimationFrame(loop);
  if (!inGame || paused || openModalId) return;
  const dt = Math.min(clock.getDelta(), 0.05); const t = clock.elapsedTime;
  if (settings.timeMode === 'auto') timeT = (timeT + dt / 240) % 1; // smooth living day/night cycle!
  let wMode = settings.weatherMode;
  if (wMode === 'auto') { weatherAutoT -= dt; if (weatherAutoT <= 0) { weatherAutoT = 38 + Math.random() * 32; curWeatherIdx = (curWeatherIdx + 1) % WEATHER_MODES.length; } wMode = WEATHER_MODES[curWeatherIdx]; }
  const flash = world.applyEnvironment(dt, t, player.pos, timeT, wMode, () => Sfx.thunder());
  $('lightningFlash').style.opacity = flash > 0 ? String(flash * 0.42) : '0';

  updatePlayer(dt);
  updateEnemiesAndMissions(dt);
  if ($('dialogue').style.display === 'block') { dlgTimer -= dt; if (dlgTimer <= 0) nextDialogueLine(); }
  if (alertTimer > 0) { alertTimer -= dt; if (alertTimer <= 0) alertPos = null; }
  autoSaveT += dt; if (autoSaveT > 25) { autoSaveT = 0; saveSlot(0, buildSaveData()); }
  if (player.hp <= 0) openModal('modalDead');
  updateHUD(dt);
  cityAI.update(dt, player.pos, world, alertPos);

  drLin.animate(dt, { speed: 0 });
  om8.ring.rotation.z += dt * 1.4;
  // Compact OM-8 cleanly orbits high/left behind player (never blocking camera or clipping rocks!)
  const omTgt = new THREE.Vector3(player.pos.x + Math.cos(camYaw) * 1.15, player.pos.y + 2.35 + Math.sin(t * 2.4) * 0.12, player.pos.z - Math.sin(camYaw) * 1.15);
  const [omx, omz] = collideXZ(omTgt.x, omTgt.z, 0.45);
  om8.group.position.lerp(new THREE.Vector3(omx, Math.max(omTgt.y, terrainHeight(omx, omz) + 1.2), omz), Math.min(1, dt * 4));
  om8.group.lookAt(player.pos.x - Math.sin(camYaw) * 10, player.pos.y + 1.6, player.pos.z - Math.cos(camYaw) * 10);

  Sfx.updateAmbience({ rainIntensity: world.rainIntensity, altitude: player.pos.y, riverNear: clamp(1 - riverDist(player.pos.x, player.pos.z) / 85, 0, 1), driving: !!inVehicle, rpm: inVehicle ? inVehicle.rpm : 0, speed: inVehicle ? inVehicle.speed : 0, drifting: inVehicle ? inVehicle.drifting : false });

  for (let i = tracers.length - 1; i >= 0; i--) { tracers[i].life -= dt; if (tracers[i].life <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); } }
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.userData.life -= dt; s.position.addScaledVector(s.userData.v, dt); s.userData.v.y -= 14 * dt; s.material.opacity = Math.max(0, s.userData.life * 2); if (s.userData.life <= 0) { scene.remove(s); s.material.dispose(); sparks.splice(i, 1); } }
  for (let i = shockwaves.length - 1; i >= 0; i--) { const sw = shockwaves[i]; sw.t += dt; const u = sw.t / sw.dur; sw.mesh.scale.setScalar(1 + u * sw.maxRadius); sw.mesh.material.opacity = (1 - u) * 0.85; if (u >= 1) { scene.remove(sw.mesh); sw.mesh.geometry.dispose(); sw.mesh.material.dispose(); shockwaves.splice(i, 1); } }
  for (let i = enemyBolts.length - 1; i >= 0; i--) {
    const eb = enemyBolts[i]; eb.life -= dt; eb.mesh.position.addScaledVector(eb.dir, 26 * dt);
    if (eb.mesh.position.distanceTo(player.pos.clone().add(new THREE.Vector3(0, 1.2, 0))) < 1.35) { damagePlayer(eb.dmg || 9); scene.remove(eb.mesh); enemyBolts.splice(i, 1); continue; }
    if (eb.life <= 0) { scene.remove(eb.mesh); enemyBolts.splice(i, 1); }
  }
  updateCamera(dt); renderer.render(scene, camera);
}

// Optional QA view hook
const qa = new URLSearchParams(location.search).get('qa');
mapSys.renderMinimap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, missionTarget: getActiveTarget() });
let qaFreeze = false;
if (qa === 'vista' || qa === 'store' || qa === 'worlds' || qa === 'boss' || qa === 'map' || qa === 'caldera') {
  startSession(true); $('dialogue').style.display = 'none'; $('lbTop').style.height = '0'; $('lbBot').style.height = '0';
  if (qa === 'store') { qaFreeze = true; openModal('modalStore'); }
  else if (qa === 'worlds') { qaFreeze = true; openModal('modalMissions'); $('tabWorlds').click(); }
  else if (qa === 'map') { qaFreeze = true; mapSys.setZoom(1.15); openModal('modalMap'); }
  else if (qa === 'boss') { startMission(9); $('dialogue').style.display = 'none'; $('lbTop').style.height = '0'; $('lbBot').style.height = '0'; player.pos.set(0, terrainHeight(0, -102), -102); world.applyEnvironment(0.2, 1, player.pos, 0.04, 'storm'); updateEnemiesAndMissions(0.05); updateCamera(1); updateHUD(0.1); renderer.render(scene, camera); }
  else if (qa === 'caldera') { travelToWorld('caldera', true); world.applyEnvironment(0.2, 1, player.pos, 0.78, 'cloudy'); updateCamera(1); updateHUD(0.1); renderer.render(scene, camera); }
  else { world.applyEnvironment(0.1, 1, player.pos, 0.72, 'sunny'); updateCamera(1); updateHUD(0.1); renderer.render(scene, camera); }
}
if (!qaFreeze) loop();
