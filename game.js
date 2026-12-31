/* SURVIVOR SPARK v11 — Master Engine:
   Animated Loading -> Login/Guest -> Clean Main Menu, 360° Live Turntable Character Customizer,
   AAA Dual-Currency Store (Gold+Spark), Daily Gift, Elite Pass, Skill Tree, 3D Base Building,
   10 Genuinely Distinct 3200m Biome Maps, 360° Vertical Aiming, Full-Auto AK-47 Fire, Grenades,
   Combo xN, Hitmarker, Climbing, Photo Mode, Achievements, Branching Missions & 3-Slot Saves! */
import * as THREE from './lib/three.module.js';
import { clamp, lerp, lerpAngle, wrapAngle, fmtDist } from './js/util.js';
import {
  OVERLOOK_POS, CITADEL_CENTER, CITY_Y, WATER_Y, WORLD_LIMIT, BASE_ORIGIN,
  PLAYER_SPAWN, VEHICLE_SPAWNS, MISSION_ANCHORS, POIS, ACTIVE_LAYOUT, CITY_BUILDINGS,
  terrainHeight, getSurfaceY, isInWater, isRoadSurface, riverDist, pondDist, setActiveWorldBiome,
} from './js/worldData.js';
import { WORLDS, getWorldById } from './js/worlds.js';
import {
  STORE_CATEGORIES, WEAPONS, OUTFITS, GEAR_ITEMS, POWERS, VEH_UPGRADES,
  CONSUMABLES, SKILL_TREE, BASE_MODULES, ACHIEVEMENTS, ELITE_PASS_TIERS,
  upgradeCost, getWeaponStats,
} from './js/store.js';
import { createTextureBank } from './js/textures.js';
import { buildWorld, WEATHER_MODES } from './js/world.js';
import { HERO_PRESETS, makeHeroRig, makeDrLin, makeOM8, makeSentinel, makeEnemyHumanoid } from './js/characters.js';
import { createVehicleInstance, stepVehiclePhysics } from './js/vehicles.js';
import { buildCityAI } from './js/ai.js';
import { MISSIONS, DR_LIN_POS } from './js/missions.js';
import { createMapSystem } from './js/map.js';
import { Sfx } from './js/audio.js';
import { api } from './js/net.js';
import { loadSettings, saveSettings, listSlots, saveSlot, loadSlot, latestSlotIndex, formatSlotTime } from './js/save.js';
import { createHDRComposer, createSkyEnvironment } from './js/hdr.js';

const $ = (id) => document.getElementById(id);

/* ==================== 1. Renderer, Main Scene & Live 360° Studio Turntable ==================== */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.26;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.14, 4800);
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

/* Platform detection (PC vs Mobile User) — user can override anytime on Main Menu or Settings! */
const detectedMobile = (() => {
  try {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
      || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints || 0) > 0);
  } catch (e) { return false; }
})();
let platformMode = (settings.platform === 'mobile' || settings.platform === 'pc') ? settings.platform : (detectedMobile ? 'mobile' : 'pc');
document.body.dataset.platform = platformMode;
const isMobileMode = () => platformMode === 'mobile';

function safeGroundY(x, z) {
  const mathH = terrainHeight(x, z);
  const meshH = world.getGroundY ? world.getGroundY(x, z) : -1e9;
  const baseH = Number.isFinite(meshH) ? Math.max(mathH, meshH) : mathH;
  return getSurfaceY(x, z, baseH);
}

/* Lobby MP3 Background Music (plays ONLY during Loading / Login / Main Menu — stops on Play!) */
const lobbyBgmEl = $('lobbyBgm');
let lobbyBgmWanted = true;
function syncLobbyBgm() {
  if (!lobbyBgmEl) return;
  lobbyBgmEl.volume = settings.sound ? clamp(settings.vol * 0.65, 0, 1) : 0;
  if (lobbyBgmWanted && settings.sound && !inGame) {
    if (lobbyBgmEl.paused) lobbyBgmEl.play().catch(() => {});
  } else {
    lobbyBgmEl.pause();
  }
}
function stopLobbyBgm() {
  lobbyBgmWanted = false;
  if (!lobbyBgmEl) return;
  try { lobbyBgmEl.pause(); lobbyBgmEl.currentTime = 0; } catch (e) {}
}
function startLobbyBgm() {
  lobbyBgmWanted = true;
  syncLobbyBgm();
}
['pointerdown', 'touchstart', 'keydown'].forEach((ev) => {
  addEventListener(ev, () => { if (lobbyBgmWanted && !inGame) syncLobbyBgm(); }, { passive: true });
});

/* HDR environment (image-based lighting) + PC/Mobile-safe NaN-proof HDR bloom/ACES composer */
scene.environment = createSkyEnvironment(renderer);
const hdr = createHDRComposer(renderer, scene, camera, isSoftwareGL, isMobileMode());

// Dedicated glowing 3D hangar turntable stage for Live 360° Character Customizer!
const charStage = new THREE.Group();
charStage.position.set(0, -140, 0);
{
  const bgTex = new THREE.TextureLoader().load('./assets/customizer_bg.jpg');
  bgTex.colorSpace = THREE.SRGBColorSpace;
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(18, 10.2), new THREE.MeshBasicMaterial({ map: bgTex, fog: false }));
  backdrop.position.set(0, 1.35, -5.2); charStage.add(backdrop);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.28, 0.09, 48), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x26446b, roughness: 0.22, metalness: 0.45, transparent: true, opacity: 0.46 }));
  pad.position.y = -0.05; charStage.add(pad);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.028, 8, 48), new THREE.MeshBasicMaterial({ color: 0x38d8ff }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.008; charStage.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.015, 8, 48), new THREE.MeshBasicMaterial({ color: 0x8cf0ff }));
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.012; charStage.add(ring2);
  const kLight = new THREE.DirectionalLight(0xfff4e8, 2.8); kLight.position.set(2.8, 3.2, 4.6); charStage.add(kLight);
  const fLight = new THREE.DirectionalLight(0x7acaff, 1.9); fLight.position.set(-3.0, 2.2, 4.0); charStage.add(fLight);
  const rLight = new THREE.DirectionalLight(0x3ec8ff, 2.6); rLight.position.set(-1.6, 3.0, -3.5); charStage.add(rLight);
  const hLight = new THREE.HemisphereLight(0xd2e8ff, 0x3c4c64, 1.35); charStage.add(hLight);
}
scene.add(charStage);
let charTurntableHero = null;
let charSpinYaw = 0.28;

function applyQuality(tier) {
  settings.quality = tier; saveSettings(settings);
  const maxDpr = tier === 'extreme' ? (isMobileMode() ? 2.0 : 2.5) : isMobileMode() ? 1.35 : (tier === 'ultra' ? 2.0 : tier === 'high' ? 1.5 : 1.0);
  const pr = isSoftwareGL ? 1.0 : Math.min(devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = tier !== 'low';
  world.applyQuality(isSoftwareGL && (tier === 'extreme' || tier === 'ultra' || tier === 'high') ? 'medium' : tier);
  hdr.setMobile(isMobileMode());
  hdr.resize(innerWidth, innerHeight);
  hdr.setQuality(tier);
}
function setPlatform(mode, notify = false) {
  platformMode = mode === 'mobile' ? 'mobile' : 'pc';
  settings.platform = platformMode; saveSettings(settings);
  document.body.dataset.platform = platformMode;
  const pcB = $('platPc'), mbB = $('platMob'), sp = $('sPlatform');
  if (pcB) pcB.classList.toggle('active', platformMode === 'pc');
  if (mbB) mbB.classList.toggle('active', platformMode === 'mobile');
  if (sp) sp.value = platformMode;
  if (platformMode === 'mobile' && document.pointerLockElement === canvas) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  applyQuality(settings.quality);
  if (notify) toast(platformMode === 'mobile' ? 'Mobile Touch Controls ON' : 'PC Keyboard + Mouse ON');
}
function enterMobileFullscreenLandscape() {
  if (!isMobileMode()) return;
  try {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
      const p = req.call(el, { navigationUI: 'hide' });
      if (p && typeof p.then === 'function') {
        p.then(() => { try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch (e) {} }).catch(() => {});
      }
    } else {
      try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch (e) {}
    }
  } catch (e) {}
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); applyQuality(settings.quality); });
applyQuality(settings.quality);

/* ==================== 2. Entities, Weapons & VFX ==================== */
let heroLook = { ...HERO_PRESETS.kael, preset: 'kael' };
let savedLookSnapshot = { ...heroLook };
const hero = makeHeroRig(texBank, heroLook);
scene.add(hero.group);

charTurntableHero = makeHeroRig(texBank, heroLook);
charTurntableHero.group.position.set(0, 0.01, 0);
charStage.add(charTurntableHero.group);

const om8 = makeOM8(texBank);
om8.group.visible = !!settings.showDrone;
scene.add(om8.group);
const drLin = makeDrLin(texBank); drLin.group.position.set(DR_LIN_POS.x, DR_LIN_POS.y, DR_LIN_POS.z); scene.add(drLin.group);

const vehicles = [
  createVehicleInstance(texBank, 'atlas'),
  createVehicleInstance(texBank, 'apex'),
  createVehicleInstance(texBank, 'strider'),
];
vehicles.forEach((v) => scene.add(v.root));

const muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({
  map: texBank.glowTex('rgba(255,220,120,1)', 64), transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false,
}));
muzzleFlash.scale.set(0.95, 0.95, 1); muzzleFlash.visible = false; scene.add(muzzleFlash);

const beaconMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshBasicMaterial({ color: 0xffce44 }));
const beaconHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(255,208,72,1)', 64), transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }));
beaconHalo.scale.set(6, 6, 1); beaconMesh.add(beaconHalo); scene.add(beaconMesh);

let enemies = [], cpMeshes = [], crateMeshes = [], grenades = [], shockwaves = [], tracers = [], sparks = [], enemyBolts = [], bloodPools = [];
let cpIdx = 0, cratesGot = 0;
let activeWorld = WORLDS[0];

function spawnShockwave(origin, color, maxRadius, dur = 0.65) {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.3, 40), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(origin.x, origin.y + 0.8, origin.z); scene.add(mesh);
  shockwaves.push({ mesh, t: 0, dur, maxRadius });
}
function spawnSparkBurst(pos, color = 0xffcf70, count = 8) {
  for (let i = 0; i < count; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(255,220,160,1)', 32), color, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.setScalar(0.32 + Math.random() * 0.25); sp.position.copy(pos);
    sp.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 11, 2 + Math.random() * 5.5, (Math.random() - 0.5) * 11), life: 0.35 + Math.random() * 0.22 };
    scene.add(sp); sparks.push(sp);
  }
}
function spawnBloodBurst(pos, count = 14) {
  for (let i = 0; i < count; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(195,12,18,1)', 32), color: i % 2 ? 0xaa0b10 : 0xd91820, transparent: true, opacity: 0.95, depthWrite: false }));
    sp.scale.setScalar(0.24 + Math.random() * 0.26); sp.position.copy(pos);
    sp.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 9, 1.8 + Math.random() * 4.8, (Math.random() - 0.5) * 9), life: 0.45 + Math.random() * 0.3 };
    scene.add(sp); sparks.push(sp);
  }
}
function spawnBloodPool(pos, scale = 1.25) {
  const gy = safeGroundY(pos.x, pos.z) + 0.04;
  const mat = new THREE.MeshBasicMaterial({ color: 0x7d080c, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(scale * (0.8 + Math.random() * 0.45), 16), mat);
  pool.rotation.x = -Math.PI / 2; pool.position.set(pos.x, gy, pos.z);
  scene.add(pool); bloodPools.push({ mesh: pool, life: 16.0 });
  if (bloodPools.length > 24) { const old = bloodPools.shift(); scene.remove(old.mesh); old.mesh.geometry.dispose(); old.mesh.material.dispose(); }
}

/* ==================== 3. Player Progression, Dual Currency, Skills, Base & Stats ==================== */
const player = {
  pos: new THREE.Vector3(OVERLOOK_POS.x, terrainHeight(OVERLOOK_POS.x, OVERLOOK_POS.z), OVERLOOK_POS.z),
  yaw: Math.PI, vy: 0, onGround: true, climbing: false, airPeakY: OVERLOOK_POS.y, wasInWater: false,
  hp: 110, maxHp: 110, stamina: 100,
  level: 1, xp: 0, xpNext: 220, skillPoints: 1,
  spark: 500, gold: 1200,
  ownedWeapons: ['carbine'], weaponLevels: { carbine: 1, ak47: 1, smg: 1, plasma: 1, shotgun: 1, sniper: 1, blade: 1 }, curWeapon: 'carbine',
  ownedOutfits: ['recon'], curOutfit: 'recon',
  ownedGear: [], powers: [], vehMods: [], skills: [],
  baseLevels: { core: 0, armory: 0, medbay: 0, turret: 0, garage: 0, solar: 0 },
  inv: { medkit: 2, energy: 1, grenade: 3 }, energyBuffT: 0,
  achievements: [], epClaimed: [], dailyGiftAt: 0,
  visitedWorlds: ['vanguard'], alignment: 'Neutral',
  missionIdx: 0, completedMissions: [],
  stats: { kills: 0, headshots: 0, bestCombo: 0, sparkEarned: 500, photos: 0, distDriven: 0 },
  ammo: 30, reserve: 210, reloadT: 0, shootCd: 0, recoil: 0, muzzleT: 0,
  dodgeT: 0, dodgeCd: 0, dodgeDir: new THREE.Vector3(),
  hitShake: 0, invulnT: 0, crouch: false, speed: 0, combo: 0, comboT: 0,
};

let inGame = false, paused = false, openModalId = null, inVehicle = null, photoMode = false;
let camYaw = 0, camPitch = -0.10, camMode = settings.cam || 'tpp', aiming = false;
let photoYaw = 0.4, photoPitch = 0.15, photoDist = 5.2;
let timeT = 0.72, weatherAutoT = 48, curWeatherIdx = 0;
let alertPos = null, alertTimer = 0, activeGarageVeh = 0, footstepT = 0, lastHeroYaw = player.yaw;
let storeCat = 'featured', selectedStoreItem = null, charCat = 'hero';
let passiveTimer = 0, turretCd = 0, firingHold = false;
const abMax = [6, 13, 11, 8]; const abCd = [0, 0, 0, 0];

function hasPower(id) { return player.powers.includes(id); }
function hasSkill(id) { return player.skills.includes(id); }
function curWeaponSpec() {
  const base = WEAPONS.find((w) => w.id === player.curWeapon) || WEAPONS[0];
  return getWeaponStats(base, player.weaponLevels[base.id] || 1, {
    quickReload: hasPower('quick_reload'), explosive: hasPower('explosive'),
    skillDmg: hasSkill('c_dmg1'), skillRof: hasSkill('c_rof1'), armoryLvl: player.baseLevels.armory || 0,
  });
}
function recomputeMaxHp() {
  const outfit = OUTFITS.find((o) => o.id === player.curOutfit);
  let gearHp = 0;
  for (const gid of player.ownedGear) { const g = GEAR_ITEMS.find((x) => x.id === gid); if (g?.bonusHp) gearHp += g.bonusHp; }
  player.maxHp = (heroLook.perk?.maxHp || 110) + (player.level - 1) * 7
    + (hasPower('armor_plate') ? 45 : 0) + (hasSkill('t_hp1') ? 30 : 0)
    + (outfit?.bonusHp || 0) + gearHp + (player.baseLevels.medbay || 0) * 15;
  if (player.hp > player.maxHp) player.hp = player.maxHp;
}

function unlockAch(id) {
  if (player.achievements.includes(id)) return;
  const a = ACHIEVEMENTS.find((x) => x.id === id); if (!a) return;
  player.achievements.push(id);
  player.spark += a.rewardSpark; player.gold += a.rewardGold; player.stats.sparkEarned += a.rewardSpark;
  toast(`Achievement: ${a.name} (+${a.rewardSpark} ⚡, +${a.rewardGold} 🪙)`);
  Sfx.quest();
}

function gainXp(amt) {
  player.xp += amt;
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext;
    player.level++; player.skillPoints++;
    player.xpNext = Math.round(player.xpNext * 1.32);
    player.spark += 120; player.gold += 300; player.stats.sparkEarned += 120;
    recomputeMaxHp(); player.hp = player.maxHp;
    Sfx.quest(); banner(`LEVEL UP! LV. ${player.level}  (+120 ⚡ · +1 SP)`);
  }
  $('lvlBadge').textContent = 'Lv. ' + player.level;
}
function gainRewards(sparkAmt, goldAmt = 0, worldPos = null) {
  const mult = hasSkill('t_sp1') ? 1.25 : 1;
  const s = Math.round(sparkAmt * mult), g = Math.round(goldAmt * mult);
  player.spark += s; player.gold += g; player.stats.sparkEarned += s;
  if (worldPos) showDmgNum(worldPos, `+${s} ⚡`, 'spark');
}

function showDmgNum(worldPos, text, cls = '') {
  const p = worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 2.0, (Math.random() - 0.5) * 0.6));
  p.project(camera); if (p.z > 1) return;
  const el = document.createElement('div');
  el.className = 'dmgPop ' + cls; el.textContent = text;
  el.style.left = ((p.x * 0.5 + 0.5) * innerWidth) + 'px';
  el.style.top = ((-p.y * 0.5 + 0.5) * innerHeight) + 'px';
  $('dmgNums').appendChild(el); setTimeout(() => el.remove(), 800);
}
function toast(msg, warn = false) {
  const el = document.createElement('div'); el.className = 'toast' + (warn ? ' warn' : ''); el.textContent = msg;
  $('toasts').appendChild(el); setTimeout(() => { el.style.opacity = '0'; }, 2400); setTimeout(() => el.remove(), 2900);
}
function banner(msg) { const b = $('banner'); b.textContent = msg; b.style.opacity = '1'; setTimeout(() => { b.style.opacity = '0'; }, 2800); }

let dlgQueue = [], dlgAfter = null, dlgTimer = 0;
function say(lines, after = null) {
  if (!lines || !lines.length) { if (after) after(); return; }
  dlgQueue = lines.slice(); dlgAfter = after;
  $('dialogue').style.display = 'block'; $('lbTop').style.height = '6vh'; $('lbBot').style.height = '6vh'; nextDialogueLine();
}
function nextDialogueLine() {
  if (!dlgQueue.length) { $('dialogue').style.display = 'none'; $('lbTop').style.height = '0'; $('lbBot').style.height = '0'; const cb = dlgAfter; dlgAfter = null; if (cb) cb(); return; }
  const ln = dlgQueue.shift(); $('dlgWho').textContent = ln.who; $('dlgText').textContent = ln.text;
  dlgTimer = Math.max(3.6, ln.text.length * 0.055); Sfx.radio();
}
$('dialogue').addEventListener('click', () => nextDialogueLine());

/* ==================== 4. Solid Zero-Glitch Collision (Rocks, Trees, Buildings, Vehicles OBB, Traffic OBB!) ==================== */
function pushOutOBB(x, z, radius, cx, cz, yaw, hw, hd) {
  const sin = Math.sin(-yaw), cos = Math.cos(-yaw);
  const dx = x - cx, dz = z - cz;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const hx = hw + radius, hz = hd + radius;
  if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
    let nlx = lx, nlz = lz;
    if (hx - Math.abs(lx) < hz - Math.abs(lz)) nlx = Math.sign(lx || 1) * hx;
    else nlz = Math.sign(lz || 1) * hz;
    const sw = Math.sin(yaw), cw = Math.cos(yaw);
    return [cx + nlx * cw - nlz * sw, cz + nlx * sw + nlz * cw, true];
  }
  return [x, z, false];
}

function collideXZ(nx, nz, radius = 0.58, opts = null) {
  let x = clamp(nx, -WORLD_LIMIT, WORLD_LIMIT), z = clamp(nz, -WORLD_LIMIT, WORLD_LIMIT), hitWall = false;
  let supportY = -1e9;
  const py = opts?.y ?? player.pos.y;
  const skipVeh = opts?.skipVehicle || null;
  const checkHeight = opts?.y !== undefined || !opts?.isCamera;

  for (let pass = 0; pass < 2; pass++) {
    // 1. Static buildings, cabins, fences, garages, Citadel, EXACT-radius boulders, tree trunks, landmarks & base
    for (const c of world.colliders) {
      if (c.r !== undefined && c.r <= 0.001) continue;
      if (c.r !== undefined) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
        if (d < c.r + radius) {
          if (checkHeight && c.topY !== undefined && py >= c.topY - 0.55) {
            supportY = Math.max(supportY, c.topY);
          } else {
            const push = (c.r + radius) / (d || 0.001); x = c.x + dx * push; z = c.z + dz * push; hitWall = true;
          }
        }
      } else {
        const dx = x - c.x, dz = z - c.z, hx = c.hw + radius, hz = c.hd + radius;
        if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
          if (checkHeight && c.topY !== undefined && py >= c.topY - 0.55) {
            supportY = Math.max(supportY, c.topY);
          } else {
            hitWall = true;
            if (hx - Math.abs(dx) < hz - Math.abs(dz)) x = c.x + Math.sign(dx || 1) * hx;
            else z = c.z + Math.sign(dz || 1) * hz;
          }
        }
      }
    }
    // 2. Solid OBB collision against ALL 3 Hero Vehicles (zero clipping inside cars!)
    if (!opts?.isCamera) {
      for (const v of vehicles) {
        if (v === skipVeh) continue;
        const hw = (v.spec.wid || 2.0) * 0.5 + 0.08, hd = (v.spec.len || 4.6) * 0.5 + 0.08;
        const top = v.pos.y + (v.spec.hgt || 1.4);
        const [ox, oz, hit] = pushOutOBB(x, z, radius, v.pos.x, v.pos.z, v.yaw, hw, hd);
        if (hit) {
          if (checkHeight && py >= top - 0.45 && !skipVeh) supportY = Math.max(supportY, top);
          else { x = ox; z = oz; hitWall = true; }
        }
      }
      // 3. Solid OBB collision against ALL Autonomous Traffic Cars!
      for (const tc of cityAI.traffic) {
        const hw = (tc.spec?.wid || 1.9) * 0.5 + 0.08, hd = (tc.spec?.len || 4.5) * 0.5 + 0.08;
        const [ox, oz, hit] = pushOutOBB(x, z, radius, tc.pos.x, tc.pos.z, tc.yaw, hw, hd);
        if (hit) { x = ox; z = oz; hitWall = true; }
      }
    }
  }
  return [x, z, hitWall, supportY];
}

function resolveSafeSpawn(tx, tz, radius = 0.65) {
  let [x, z] = collideXZ(tx, tz, radius, { y: -999 });
  return [x, safeGroundY(x, z), z];
}

/* ==================== 5. 10 Genuinely Unique 4km Biome Worlds & Missions ==================== */
const BIOME_GRADES = {
  vanguard:  { exposure: 1.18, sat: 1.14, contrast: 0.16, lift: [0.004, 0.006, 0.002], gain: [1.02, 1.01, 0.96] },
  canyon:    { exposure: 1.20, sat: 1.22, contrast: 0.18, lift: [0.015, 0.004, 0.0],   gain: [1.06, 0.98, 0.90] },
  frostpeak: { exposure: 1.16, sat: 1.06, contrast: 0.15, lift: [0.0, 0.008, 0.018],   gain: [0.96, 1.01, 1.06] },
  monsoon:   { exposure: 1.22, sat: 1.04, contrast: 0.18, lift: [0.0, 0.008, 0.016],   gain: [0.94, 0.99, 1.05] },
  verdant:   { exposure: 1.20, sat: 1.22, contrast: 0.16, lift: [0.002, 0.012, 0.004], gain: [0.98, 1.05, 0.94] },
  caldera:   { exposure: 1.24, sat: 1.24, contrast: 0.22, lift: [0.018, 0.002, 0.0],   gain: [1.08, 0.94, 0.88] },
  helios:    { exposure: 1.20, sat: 1.20, contrast: 0.18, lift: [0.016, 0.006, 0.0],   gain: [1.06, 0.96, 0.90] },
  neon:      { exposure: 1.26, sat: 1.28, contrast: 0.22, lift: [0.008, 0.0, 0.022],   gain: [1.02, 0.96, 1.08] },
  astraia:   { exposure: 1.16, sat: 0.92, contrast: 0.24, lift: [0.0, 0.002, 0.006],   gain: [0.98, 1.0, 1.03] },
  voidrift:  { exposure: 1.26, sat: 1.25, contrast: 0.20, lift: [0.0, 0.014, 0.018],   gain: [0.94, 1.06, 1.06] },
};

function clearMissionEntities() {
  enemies.forEach((e) => scene.remove(e.group)); enemies = [];
  cpMeshes.forEach((m) => scene.remove(m.mesh)); cpMeshes = [];
  crateMeshes.forEach((m) => scene.remove(m.mesh)); crateMeshes = [];
  cpIdx = 0; cratesGot = 0; $('bossBarWrap').style.display = 'none';
}

function relocateVehiclesToWorld() {
  VEHICLE_SPAWNS.forEach((sp) => {
    const v = vehicles.find((x) => x.id === sp.id);
    if (!v) return;
    const vy = safeGroundY(sp.x, sp.z);
    v.pos.set(sp.x, vy, sp.z); v.yaw = sp.yaw; v.speed = 0;
    v.root.position.copy(v.pos); v.root.rotation.y = v.yaw;
  });
}

function travelToWorld(worldId, quiet = false) {
  const wCfg = getWorldById(worldId);
  activeWorld = wCfg;
  setActiveWorldBiome(wCfg);
  world.applyWorldTheme(wCfg);
  cityAI.rebuildForWorld(wCfg);
  mapSys.rebakeForWorld(wCfg);
  relocateVehiclesToWorld();
  if (BIOME_GRADES[wCfg.id]) hdr.setColorGrade(BIOME_GRADES[wCfg.id]);
  timeT = wCfg.defaultTime;
  settings.weatherMode = wCfg.defaultWeather;
  if (!player.visitedWorlds.includes(wCfg.id)) {
    player.visitedWorlds.push(wCfg.id);
    if (player.visitedWorlds.length >= 3) unlockAch('world_3');
    if (player.visitedWorlds.length >= 10) unlockAch('world_10');
  }
  inVehicle = null; document.body.dataset.driving = '0'; hero.group.visible = true;
  const [sx, sy, sz] = resolveSafeSpawn(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  player.pos.set(sx, sy, sz); player.vy = 0; player.airPeakY = sy; player.onGround = true; player.wasInWater = false;
  camYaw = PLAYER_SPAWN.yaw || 0; camPitch = -0.08;
  mapSys.centerOn(sx, sz);
  if (ACTIVE_LAYOUT?.citadelCenter) drLin.group.position.set(CITADEL_CENTER.x + 2.5, 11.58, CITADEL_CENTER.z + 1.5);
  drLin.group.visible = !!ACTIVE_LAYOUT?.citadelCenter;
  $('worldPill').textContent = `${wCfg.name} · ${wCfg.realm}`;
  $('mapTitle').textContent = `${wCfg.name} — ${wCfg.realm} Map`;
  const curM = MISSIONS[player.missionIdx];
  if (curM) {
    $('missionObj').textContent = curM.worldId === wCfg.id
      ? curM.objective
      : `Explore ${wCfg.name} · ${POIS[0]?.name || 'Reach Beacon'}`;
  }
  if (!quiet) { banner(`${wCfg.name.toUpperCase()} — ${wCfg.realm.toUpperCase()}`); toast(`4km Biome loaded! Gravity ${(wCfg.gravity / 20 * 100).toFixed(0)}%`); Sfx.scan(); }
}

function startMission(idx, keepPos = false) {
  const m = MISSIONS[idx]; if (!m) return;
  clearMissionEntities();
  player.missionIdx = idx;
  if (!keepPos) {
    travelToWorld(m.worldId, true);
    player.ammo = curWeaponSpec().mag;
  }
  inVehicle = null; hero.group.visible = true;
  $('weaponBox').style.display = 'flex'; $('speedoBox').style.display = 'none';

  // Use ACTIVE world's real spread-out MISSION_ANCHORS so nothing ever spawns underwater or in empty mountains!
  const cps = m.checkpoints ? (MISSION_ANCHORS.checkpoints.length ? MISSION_ANCHORS.checkpoints : m.checkpoints) : null;
  if (cps) cps.forEach((cp, i) => {
    const grp = new THREE.Group(), y = safeGroundY(cp.x, cp.z);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 22, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd24c, transparent: true, opacity: i === 0 ? 0.14 : 0.06, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 13;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.25, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffce44 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; grp.add(beam, ring); grp.position.set(cp.x, y, cp.z); scene.add(grp);
    cpMeshes.push({ x: cp.x, z: cp.z, mesh: grp, beam, done: false });
  });
  const crs = m.crates ? (MISSION_ANCHORS.crates.length ? MISSION_ANCHORS.crates.slice(0, m.crates.length) : m.crates) : null;
  if (crs) crs.forEach((cr) => {
    const y = safeGroundY(cr.x, cr.z) + 0.9, grp = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x22384c, emissive: 0x2fd4ff, emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.7 }));
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBank.glowTex('rgba(56,216,255,1)', 64), transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
    gl.scale.set(3.8, 3.8, 1); grp.add(box, gl); grp.position.set(cr.x, y, cr.z); scene.add(grp);
    crateMeshes.push({ x: cr.x, z: cr.z, y, mesh: grp, done: false });
  });
  if (m.spawns) m.spawns.forEach((sp, si) => {
    const anchor = sp.kind === 'boss' ? MISSION_ANCHORS.boss : (MISSION_ANCHORS.spawns[si % Math.max(1, MISSION_ANCHORS.spawns.length)] || sp);
    const sx = anchor.x + (si > 5 ? (si - 5) * 4 : 0), sz = anchor.z + (si > 5 ? 4 : 0);
    let e;
    if (sp.kind === 'sentinel') {
      e = makeSentinel(texBank); const gy = safeGroundY(sx, sz) + 3.8;
      e.group.position.set(sx, gy, sz); e.home = new THREE.Vector3(sx, gy, sz); e.patrolAng = Math.random() * 6.28;
    } else {
      e = makeEnemyHumanoid(texBank, sp.kind, sp.name, sp.hp); e.group.position.set(sx, safeGroundY(sx, sz), sz);
    }
    scene.add(e.group); enemies.push(e);
  });

  $('missionDiff').textContent = `${m.kind || 'MISSION'} · ${m.diff}`;
  $('missionTitle').textContent = m.title;
  $('missionObj').textContent = m.objective;
  banner(`[${m.kind || m.diff}] ${m.title.toUpperCase()}`);
  say(m.dialogue); Sfx.quest();
}

function showStoryChoice(m) {
  $('choiceTitle').textContent = m.title + ' — Decision';
  $('choiceDesc').textContent = 'Your choice permanently shapes your Operative alignment and payout!';
  const box = $('choiceBtns'); box.innerHTML = '';
  m.choices.forEach((ch) => {
    const b = document.createElement('button'); b.className = 'btn primary full';
    b.textContent = `${ch.label}  (+${ch.spark} ⚡ / +${ch.gold} 🪙)`;
    b.onclick = () => {
      player.alignment = ch.align; gainRewards(ch.spark, ch.gold, player.pos);
      $('modalChoice').style.display = 'none'; openModalId = null; toast(ch.outcome); saveSlot(0, buildSaveData());
    };
    box.appendChild(b);
  });
  openModalId = 'modalChoice'; $('modalChoice').style.display = 'flex';
  if (document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch (e) {}
}

function completeCurrentMission() {
  const m = MISSIONS[player.missionIdx]; if (!m) return;
  if (!player.completedMissions.includes(m.id)) {
    player.completedMissions.push(m.id);
    if (player.completedMissions.length >= 3) unlockAch('mission_3');
  }
  gainRewards(m.spark, m.gold || 500, player.pos); gainXp(m.xp);
  banner(`MISSION COMPLETE! +${m.spark} ⚡`);
  saveSlot(0, buildSaveData());
  if (m.choices) showStoryChoice(m);
}

/* ==================== 6. TRUE 360° Aiming, Continuous Full-Auto Fire, Grenades & Combo ==================== */
function switchWeapon(dir) {
  const owned = player.ownedWeapons;
  if (owned.length < 2) { toast('Buy AK-47M / Plasma / Sniper in Store [B]!'); return; }
  const i = owned.indexOf(player.curWeapon);
  player.curWeapon = owned[(i + dir + owned.length) % owned.length];
  const ws = curWeaponSpec();
  player.ammo = ws.mag; player.reloadT = 0;
  hero.setWeaponStyle(ws.style || 'rifle');
  toast(`${ws.name} (Lv.${player.weaponLevels[ws.id] || 1})`); Sfx.ui();
}

function throwGrenade() {
  if ((player.inv.grenade || 0) <= 0 || inVehicle) { toast('No Frag Grenades! Buy in Store [B]', true); return; }
  player.inv.grenade--;
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir).normalize();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, color: 0x364438, emissive: 0xffaa33, emissiveIntensity: 0.7 }));
  mesh.position.copy(player.pos).add(new THREE.Vector3(0, 1.5, 0));
  scene.add(mesh);
  grenades.push({ mesh, v: dir.multiplyScalar(22).add(new THREE.Vector3(0, 7.5, 0)), t: 1.5 });
  Sfx.jump(); toast('Grenade out!');
}

function fireWeapon() {
  const ws = curWeaponSpec();
  if (player.reloadT > 0 || player.shootCd > 0) return;
  if (ws.style !== 'blade' && player.ammo <= 0) { startReload(); return; }
  player.shootCd = ws.rate;
  if (ws.style !== 'blade') player.ammo--;
  player.recoil = 1.0; player.muzzleT = 0.05;
  const sfxKind = ws.style === 'blade' ? 'blade' : ws.style === 'plasma' ? 'plasma' : ws.style === 'sniper' ? 'sniper' : ws.style === 'shotgun' ? 'shotgun' : ws.style === 'smg' ? 'smg' : (ws.id === 'ak47' || ws.style === 'ak47') ? 'ak47' : 'rifle';
  Sfx.shot(sfxKind);
  alertPos = player.pos.clone(); alertTimer = 1.2;
  hero.setRifleEquipped(true);

  const baseDir = new THREE.Vector3();
  camera.getWorldDirection(baseDir).normalize();
  const origin = camera.position.clone().addScaledVector(baseDir, 1.2);

  // Place muzzle flash cleanly along player aim vector
  muzzleFlash.position.copy(player.pos).add(new THREE.Vector3(0, 1.48, 0)).addScaledVector(baseDir, 1.05);
  muzzleFlash.visible = ws.style !== 'blade';

  for (let pel = 0; pel < ws.pellets; pel++) {
    const dir = baseDir.clone();
    if (ws.pellets > 1 || ws.spread > 0.02) {
      const sp = ws.spread * (aiming ? 0.55 : 0.85);
      dir.x += (Math.random() - 0.5) * sp;
      dir.y += (Math.random() - 0.5) * sp * 0.8;
      dir.z += (Math.random() - 0.5) * sp;
      dir.normalize();
    }
    const end = origin.clone().addScaledVector(dir, Math.min(ws.range, 160));
    if (ws.style !== 'blade') {
      const tLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin.clone().add(new THREE.Vector3(0.06, -0.08, 0)), end]), new THREE.LineBasicMaterial({ color: ws.color, transparent: true, opacity: 0.9 }));
      scene.add(tLine); tracers.push({ line: tLine, life: 0.065 });
    } else spawnShockwave(player.pos.clone().addScaledVector(dir, 2.0), 0x3ef0ff, 3.2, 0.22);

    // True 3D ray-to-sphere intersection (works straight UP at flying drones & 360°!)
    let bestE = null, bestDist = ws.range, bestCrit = false;
    for (const e of enemies) {
      if (e.dead) continue;
      const bodyC = e.group.position.clone().add(new THREE.Vector3(0, e.kind === 'sentinel' ? 0 : (e.isBoss ? 1.8 : 1.05), 0));
      const headC = e.group.position.clone().add(new THREE.Vector3(0, e.kind === 'sentinel' ? 0.1 : (e.isBoss ? 3.0 : 1.68), 0));
      const toB = bodyC.clone().sub(origin);
      const tProj = toB.dot(dir);
      if (tProj < 0 || tProj > ws.range) continue;
      const closestB = origin.clone().addScaledVector(dir, tProj);
      const dB = closestB.distanceTo(bodyC);
      const dH = origin.clone().addScaledVector(dir, headC.clone().sub(origin).dot(dir)).distanceTo(headC);
      const assist = settings.autoAim ? (e.kind === 'sentinel' ? 1.15 : 0.45) : 0;
      const rB = (e.isBoss ? 2.1 : e.kind === 'sentinel' ? 1.35 : 0.92) + assist;
      const rH = (e.isBoss ? 0.95 : 0.48) + assist * 0.45;
      if ((dH < rH || dB < rB) && tProj < bestDist) {
        bestDist = tProj; bestE = e; bestCrit = dH < rH;
      }
    }
    if (bestE) {
      const critMult = hasSkill('c_crit1') ? 2.5 : 2.0;
      const dmg = Math.round(ws.dmg * (1 + (player.level - 1) * 0.04) * (bestCrit ? critMult : 1));
      bestE.hp -= dmg; bestE.hitFlash = 0.15; bestE.stagger = 0.22;
      if (bestE.rig) bestE.rig.flashHit(true);
      if (bestCrit) { player.stats.headshots++; if (player.stats.headshots >= 5) unlockAch('headshot_5'); }
      const hm = $('hitMark'); hm.style.opacity = '1'; setTimeout(() => { hm.style.opacity = '0'; }, 100);
      spawnSparkBurst(bestE.group.position.clone().add(new THREE.Vector3(0, bestE.kind === 'sentinel' ? 0 : 1.2, 0)), bestCrit ? 0xffd23e : 0xff7040, bestCrit ? 10 : 5);
      if (bestE.kind !== 'sentinel') spawnBloodBurst(bestE.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)), bestCrit ? 14 : 8);
      showDmgNum(bestE.group.position, bestCrit ? `CRIT -${dmg}!` : `-${dmg}`, bestCrit ? 'crit' : '');
      Sfx.hit();
      if (bestE.hp <= 0) killEnemy(bestE);
    }
  }
  if (ws.style !== 'blade' && player.ammo === 0) startReload();
}

function killEnemy(e) {
  e.dead = true; e.deathT = 1.6;
  player.stats.kills++; player.combo++; player.comboT = 4.2;
  if (player.combo > player.stats.bestCombo) player.stats.bestCombo = player.combo;
  if (player.stats.kills >= 1) unlockAch('first_blood');
  if (player.stats.kills >= 10) unlockAch('hunter_10');
  if (player.combo >= 5) unlockAch('combo_5');
  gainRewards(e.spark, e.gold || 80, e.group.position); gainXp(e.xp);
  spawnSparkBurst(e.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)), e.isBoss ? 0xff2f6d : 0xff7a3c, e.isBoss ? 28 : 12);
  if (e.kind !== 'sentinel') { spawnBloodBurst(e.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)), e.isBoss ? 28 : 16); spawnBloodPool(e.group.position, e.isBoss ? 1.85 : 1.2); }
  if (hasPower('explosive')) spawnShockwave(e.group.position, 0xffaa33, 6.5, 0.42);
  Sfx.kill(); if (e.kind === 'sentinel') e.group.visible = false;
  toast(`${e.name} down  +${e.spark} ⚡ · +${e.gold || 80} 🪙`);
}
function startReload() { const ws = curWeaponSpec(); if (player.reloadT > 0 || ws.style === 'blade' || player.ammo >= ws.mag || player.reserve <= 0) return; player.reloadT = ws.reload; toast('Reloading...'); Sfx.reload(); }
function doDodgeRoll() {
  const cost = hasSkill('m_dod1') ? 9 : 18;
  if (inVehicle || player.dodgeCd > 0 || player.dodgeT > 0 || player.stamina < cost) return;
  player.stamina -= cost; player.dodgeT = 0.46; player.invulnT = 0.52; player.dodgeCd = hasPower('hyper_dash') ? 1.0 : 1.7;
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const vx = f || r ? (-s * f + c * r) : -s, vz = f || r ? (-c * f - s * r) : -c, l = Math.hypot(vx, vz) || 1;
  player.dodgeDir.set(vx / l, 0, vz / l); spawnSparkBurst(player.pos, 0xc8d8e6, 6); Sfx.jump();
}
function useAbility(idx) {
  if (!inGame || paused || openModalId || photoMode || abCd[idx] > 0) return;
  if (idx === 0) {
    abCd[0] = abMax[0] * (hasPower('hyper_dash') ? 0.6 : 1);
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const [nx, nz] = collideXZ(player.pos.x + fx * 13, player.pos.z + fz * 13, 0.6);
    player.pos.set(nx, terrainHeight(nx, nz), nz); player.airPeakY = player.pos.y; spawnShockwave(player.pos, 0x38d2ff, 5, 0.45); Sfx.jump(); toast('Kinetic Dash!');
  } else if (idx === 1) {
    if (player.hp >= player.maxHp) { toast('HP already full'); return; }
    abCd[1] = abMax[1]; player.hp = Math.min(player.maxHp, player.hp + 60);
    if (player.inv.medkit > 0) player.inv.medkit--;
    spawnShockwave(player.pos, 0x4eff9c, 4.5, 0.6); Sfx.heal(); toast('Medkit Stim +60 HP');
  } else if (idx === 2) {
    abCd[2] = abMax[2];
    const rad = (hasPower('overcharge') ? 38 : 26) * (hasSkill('t_emp1') ? 1.35 : 1);
    const dmg = hasPower('overcharge') ? 95 : 48;
    spawnShockwave(player.pos, 0x42e2ff, rad, 0.85); Sfx.shot('emp');
    enemies.forEach((e) => { if (!e.dead && e.group.position.distanceTo(player.pos) < rad) { e.empTimer = 5.5; e.hp -= dmg; e.hitFlash = 0.25; showDmgNum(e.group.position, `EMP -${dmg}`, 'spark'); if (e.hp <= 0) killEnemy(e); } });
    toast('EMP Pulse!');
  } else if (idx === 3) {
    abCd[3] = abMax[3]; spawnShockwave(player.pos, 0xffd24c, 52, 1.15); Sfx.scan();
    toast(`${enemies.filter((e) => !e.dead).length} hostiles active`);
  }
}

/* ==================== 7. Vehicles, Interactions & Enemy AI ==================== */
function toggleVehicle() {
  if (inVehicle) {
    const v = inVehicle; inVehicle = null; document.body.dataset.driving = '0'; v.speed = 0;
    const hw = (v.spec.wid || 2.0) * 0.5 + 0.95, hl = (v.spec.len || 4.6) * 0.5 + 0.95;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    const cands = [
      [v.pos.x - c * hw, v.pos.z + s * hw], // left door
      [v.pos.x + c * hw, v.pos.z - s * hw], // right door
      [v.pos.x - s * hl, v.pos.z - c * hl], // rear
      [v.pos.x + s * hl, v.pos.z + c * hl], // front
    ];
    let ex = cands[0][0], ez = cands[0][1];
    for (const [tx, tz] of cands) {
      const [cx, cz, hit] = collideXZ(tx, tz, 0.62, { skipVehicle: null, y: v.pos.y });
      if (!hit && !isInWater(cx, cz)) { ex = cx; ez = cz; break; }
      ex = cx; ez = cz;
    }
    const ey = safeGroundY(ex, ez);
    player.pos.set(ex, ey, ez); player.vy = 0; player.airPeakY = ey; player.onGround = true; hero.group.visible = true;
    $('weaponBox').style.display = 'flex'; $('speedoBox').style.display = 'none'; toast('Exited ' + v.spec.name); Sfx.door(); return;
  }
  let best = null, bd = 7.8;
  for (const v of vehicles) { const d = v.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = v; } }
  for (const tc of cityAI.traffic) { const d = tc.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = tc; } }
  if (best) {
    if (best.isTraffic) {
      best.hijacked = true;
      best.speed = 0; best.curSpeed = 0; best.brake = false;
      toast(`Hijacked ${best.spec.name}!`);
    } else {
      toast(`Driving ${best.spec.name}`);
    }
    inVehicle = best; document.body.dataset.driving = '1'; aiming = false; firingHold = false; sprintLock = false;
    if ($('mSprint')) $('mSprint').classList.remove('on');
    hero.group.visible = false; $('weaponBox').style.display = 'none'; $('speedoBox').style.display = 'flex';
    $('vehNameLbl').textContent = best.spec.name; camYaw = best.yaw + Math.PI; Sfx.door();
  } else toast('No vehicle nearby', true);
}
function getNearestInteract() {
  if (ACTIVE_LAYOUT?.citadelCenter && Math.hypot(player.pos.x - (CITADEL_CENTER.x + 2.5), player.pos.z - (CITADEL_CENTER.z + 1.5)) < 10 && player.missionIdx === 3 && enemies.every((e) => e.dead)) return { kind: 'citadel_core', label: '[E] Sync Signal Core with Dr. Elena Lin' };
  for (const p of POIS) {
    if (p.type === 'garage' && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 16) return { kind: 'garage', label: `[E] ${p.name}` };
    if (p.type === 'clinic' && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 14) return { kind: 'clinic', label: `[E] ${p.name} — Full Heal` };
  }
  if (Math.hypot(player.pos.x - BASE_ORIGIN.x, player.pos.z - BASE_ORIGIN.z) < 14) return { kind: 'base', label: '[E] Manage Outpost Base' };
  if (!inVehicle) {
    let bestV = null, bd = 7.5;
    for (const v of vehicles) { const d = v.pos.distanceTo(player.pos); if (d < bd) { bd = d; bestV = v; } }
    for (const tc of cityAI.traffic) { const d = tc.pos.distanceTo(player.pos); if (d < bd) { bd = d; bestV = tc; } }
    if (bestV) return { kind: 'veh', label: `[F] Drive ${bestV.spec.name}` };
  }
  return null;
}
function doInteract() {
  const n = getNearestInteract(); if (!n) return;
  if (n.kind === 'garage') openModal('modalGarage');
  else if (n.kind === 'base') openModal('modalBase');
  else if (n.kind === 'clinic') { player.hp = player.maxHp; player.stamina = 100; Sfx.heal(); toast('Vitals restored 100%!'); }
  else if (n.kind === 'citadel_core') completeCurrentMission();
}

function updateEnemiesAndMissions(dt) {
  const m = MISSIONS[player.missionIdx];
  const alive = enemies.filter((e) => !e.dead);
  const boss = alive.find((e) => e.isBoss);
  if (boss) { $('bossBarWrap').style.display = 'block'; $('bossName').textContent = boss.name; $('bossFill').style.width = clamp((boss.hp / boss.maxHp) * 100, 0, 100) + '%'; }
  else $('bossBarWrap').style.display = 'none';

  world.citadelDoorsOpen = !!ACTIVE_LAYOUT?.citadelCenter && Math.hypot(player.pos.x - CITADEL_CENTER.x, player.pos.z - (CITADEL_CENTER.z + 29)) < 16 && (alive.length === 0 || player.missionIdx !== 3);
  if (inVehicle && POIS.some((p) => p.type === 'fuel' && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 18)) inVehicle.fuel = Math.min(100, inVehicle.fuel + dt * 35);

  // Passive Base Building Income & Med Bay Healing & Turret Defense!
  passiveTimer += dt;
  if (passiveTimer >= 12) {
    passiveTimer = 0;
    if (player.baseLevels.core > 0) player.gold += player.baseLevels.core * 20;
    if (player.baseLevels.solar > 0) { player.spark += player.baseLevels.solar * 10; player.stats.sparkEarned += player.baseLevels.solar * 10; }
  }
  if (player.baseLevels.medbay > 0 && Math.hypot(player.pos.x - BASE_ORIGIN.x, player.pos.z - BASE_ORIGIN.z) < 28) player.hp = Math.min(player.maxHp, player.hp + dt * 3 * player.baseLevels.medbay);
  if (player.baseLevels.turret > 0 && alive.length) {
    turretCd -= dt;
    if (turretCd <= 0) {
      const tE = alive.find((e) => e.group.position.distanceTo(new THREE.Vector3(BASE_ORIGIN.x, player.pos.y, BASE_ORIGIN.z)) < 85);
      if (tE) { turretCd = 1.4; tE.hp -= 20 * player.baseLevels.turret; showDmgNum(tE.group.position, `TURRET -${20 * player.baseLevels.turret}`, 'spark'); if (tE.hp <= 0) killEnemy(tE); }
    }
  }

  for (const sh of world.shards) {
    if (!sh.taken && Math.hypot(player.pos.x - sh.x, player.pos.z - sh.z) < 3.6) { sh.taken = true; sh.mesh.visible = false; gainRewards(120, 250, sh.mesh.position); gainXp(100); Sfx.pickup(); toast(`${sh.name} +120 ⚡`); }
  }
  cpMeshes.forEach((cp, i) => {
    if (cp.done) return;
    cp.beam.material.opacity = i === cpIdx ? 0.36 + Math.sin(performance.now() * 0.006) * 0.1 : 0.1;
    if (i === cpIdx && Math.hypot(player.pos.x - cp.x, player.pos.z - cp.z) < 10) { cp.done = true; cp.mesh.visible = false; cpIdx++; gainRewards(50, 120, cp.mesh.position); Sfx.pickup(); toast(`Checkpoint ${cpIdx}/${cpMeshes.length}`); }
  });
  for (const cr of crateMeshes) {
    if (cr.done) continue;
    cr.mesh.rotation.y += dt * 2.0; cr.mesh.position.y = cr.y + Math.sin(performance.now() * 0.004 + cr.x) * 0.25;
    if (Math.hypot(player.pos.x - cr.x, player.pos.z - cr.z) < 4.0) { cr.done = true; cr.mesh.visible = false; cratesGot++; gainRewards(75, 180, cr.mesh.position); Sfx.pickup(); toast(`Pod recovered (${cratesGot}/${crateMeshes.length})`); }
  }
  if (m && !player.completedMissions.includes(m.id)) {
    const cpDone = cpIdx >= cpMeshes.length, crDone = cratesGot >= crateMeshes.length, enDone = alive.length === 0;
    if (m.type === 'checkpoints' && cpDone) completeCurrentMission();
    else if ((m.type === 'eliminate' || m.type === 'boss') && enDone) completeCurrentMission();
    else if (m.type === 'race_kill' && cpDone && enDone) completeCurrentMission();
    else if (m.type === 'collect_and_kill' && crDone && enDone) completeCurrentMission();
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) { e.deathT -= dt; if (e.rig) e.rig.animate(dt, { dead: true }); if (e.deathT <= 0) { scene.remove(e.group); enemies.splice(i, 1); } continue; }
    if (e.hitFlash > 0) { e.hitFlash -= dt; if (e.hitFlash <= 0 && e.rig) e.rig.flashHit(false); }
    if (e.stagger > 0) e.stagger -= dt;
    if (e.empTimer > 0) { e.empTimer -= dt; if (e.kind === 'sentinel') e.eyeMat.color.setHex(0x38d2ff); if (e.rig) e.rig.animate(dt, { speed: 0, stagger: 1 }); continue; }
    if (e.kind === 'sentinel') e.eyeMat.color.setHex(0xff2f4a);

    const dx = player.pos.x - e.group.position.x, dz = player.pos.z - e.group.position.z, d = Math.hypot(dx, dz) || 1;
    if (e.kind === 'sentinel') {
      e.patrolAng += dt * 0.7;
      if (d < 52) {
        if (d > 14) { e.group.position.x += (dx / d) * e.speed * dt; e.group.position.z += (dz / d) * e.speed * dt; }
        e.group.lookAt(player.pos.x, player.pos.y + 1.3, player.pos.z);
        e.shootCd -= dt;
        if (e.shootCd <= 0 && d < 42) {
          e.shootCd = 2.1 + Math.random();
          const dir = player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(e.group.position).normalize();
          const bm = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b52 }));
          bm.position.copy(e.group.position); scene.add(bm); enemyBolts.push({ mesh: bm, dir, dmg: e.dmg, life: 2.2 });
        }
      }
      e.group.position.y = terrainHeight(e.group.position.x, e.group.position.z) + 3.6 + Math.sin(performance.now() * 0.003 + e.patrolAng) * 0.6;
    } else {
      const aggro = e.isBoss ? 95 : 54;
      if (d < aggro && e.stagger <= 0) {
        const stopR = e.isBoss ? 3.2 : 1.7;
        if (d > stopR) { const [cx, cz] = collideXZ(e.group.position.x + (dx / d) * e.speed * dt, e.group.position.z + (dz / d) * e.speed * dt, e.isBoss ? 1.0 : 0.48); e.group.position.set(cx, terrainHeight(cx, cz), cz); }
        e.group.rotation.y = Math.atan2(dx, dz);
        e.rig.animate(dt, { speed: d > stopR ? e.speed : 0, zombie: e.kind === 'shambler' || e.kind === 'runner', sprint: e.kind === 'runner', stagger: e.stagger });
        e.attackCd -= dt;
        if (d < stopR + 1.2 && e.attackCd <= 0) { e.attackCd = e.isBoss ? 1.3 : 1.1; damagePlayer(e.dmg); }
        else if (e.isBoss && d < 36 && e.shootCd <= 0) {
          e.shootCd = 3.2;
          const dir = player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(e.group.position.clone().add(new THREE.Vector3(0, 2.2, 0))).normalize();
          const bm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2f6d }));
          bm.position.copy(e.group.position).add(new THREE.Vector3(0, 2.2, 0)); scene.add(bm);
          enemyBolts.push({ mesh: bm, dir, dmg: 16, life: 3.0 }); spawnShockwave(e.group.position, 0xff2f6d, 9, 0.5);
        }
      } else e.rig.animate(dt, { speed: 0, zombie: e.kind === 'shambler' || e.kind === 'runner', stagger: e.stagger });
    }
    if (e.hpFg) e.hpFg.scale.x = Math.max(0.02, e.hp / e.maxHp);
  }
}
function damagePlayer(amt, force = false, reason = '') {
  if (!force && (player.invulnT > 0 || inVehicle || photoMode)) return;
  if (photoMode) return;
  player.hp = Math.max(0, player.hp - amt); player.hitShake = Math.min(0.65, 0.28 + amt / 90);
  if (!force) Sfx.hurt();
  if (player.hp <= 0 && reason && $('deadReason')) $('deadReason').textContent = reason;
  $('dmgVignette').style.opacity = '0.88'; setTimeout(() => { $('dmgVignette').style.opacity = '0'; }, 240);
}

/* ==================== 8. Input Handling (360° Aim + Full-Auto Fire + Photo Mode!) ==================== */
const keys = {};
let lookDragging = false, lastMX = 0, lastMY = 0;

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Escape') {
    if (photoMode) { togglePhotoMode(false); return; }
    if (openModalId) { closeModal(openModalId); return; }
    if (inGame) togglePause(); return;
  }
  if (!inGame) return;
  if (e.code === 'KeyP' && !paused && !openModalId) { togglePhotoMode(!photoMode); return; }
  if (photoMode) return;
  const hotModals = { KeyM: 'modalMap', KeyB: 'modalStore', KeyJ: 'modalMissions', KeyK: 'modalChar', KeyG: 'modalGarage', KeyI: 'modalInv', KeyU: 'modalSkills', KeyY: 'modalBase', KeyO: 'modalSettings' };
  if (hotModals[e.code] && !paused) { const id = hotModals[e.code]; openModalId === id ? closeModal(id) : openModal(id); return; }
  if (paused || openModalId) return;
  if (e.code === 'KeyF') toggleVehicle();
  if (e.code === 'KeyQ') doDodgeRoll();
  if (e.code === 'KeyE') doInteract();
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyV') cycleCam();
  if (e.code === 'KeyZ') switchWeapon(-1);
  if (e.code === 'KeyX') switchWeapon(1);
  if (e.code === 'Digit5') throwGrenade();
  if (e.code === 'KeyN') {
    const tList = [['auto', 'Auto Day/Night'], ['sunrise', 'Sunrise'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['sunset', 'Sunset'], ['night', 'Night']];
    const i = (tList.findIndex((p) => p[0] === settings.timeMode) + 1) % tList.length; settings.timeMode = tList[i][0];
    const mp = { sunrise: 0.21, morning: 0.36, afternoon: 0.56, sunset: 0.74, night: 0.02 }; if (mp[settings.timeMode] !== undefined) timeT = mp[settings.timeMode]; toast('Time: ' + tList[i][1]);
  }
  if (e.code === 'KeyT') { const i = (WEATHER_MODES.indexOf(settings.weatherMode) + 1) % WEATHER_MODES.length; settings.weatherMode = WEATHER_MODES[i]; toast('Weather: ' + settings.weatherMode.toUpperCase()); }
  if (e.code === 'Digit1') useAbility(0); if (e.code === 'Digit2') useAbility(1); if (e.code === 'Digit3') useAbility(2); if (e.code === 'Digit4') useAbility(3);
  if (e.code === 'KeyL' && inVehicle) { inVehicle.headlightsOn = !inVehicle.headlightsOn; toast('Headlights ' + (inVehicle.headlightsOn ? 'ON' : 'AUTO')); }
  if (e.code === 'KeyH' && inVehicle) Sfx.horn();
  if (e.code === 'Space' && $('dialogue').style.display === 'block') { e.preventDefault(); nextDialogueLine(); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('wheel', (e) => { if (inGame && !paused && !openModalId && !inVehicle && !photoMode) switchWeapon(e.deltaY > 0 ? 1 : -1); });

canvas.addEventListener('mousedown', (e) => {
  if (!inGame || paused || openModalId) return;
  Sfx.init(); Sfx.resume();
  lastMX = e.clientX; lastMY = e.clientY;
  if (photoMode) { lookDragging = true; return; }
  if (e.button === 2) { aiming = true; lookDragging = true; return; }
  if (e.button === 0) {
    firingHold = true;
    // Enter pointer lock cleanly on single click for crisp 360° aiming + continuous full-auto!
    if (document.pointerLockElement !== canvas) try { canvas.requestPointerLock(); } catch (err) {}
    if (!inVehicle) fireWeapon();
  }
});
addEventListener('mouseup', (e) => {
  if (e.button === 2) { aiming = false; lookDragging = false; }
  if (e.button === 0) { firingHold = false; if (photoMode) lookDragging = false; }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!inGame || paused || openModalId) return;
  let dx = 0, dy = 0;
  if (document.pointerLockElement === canvas) { dx = e.movementX; dy = e.movementY; }
  else if (lookDragging) { dx = e.clientX - lastMX; dy = e.clientY - lastMY; lastMX = e.clientX; lastMY = e.clientY; }
  else return;
  const sens = (aiming ? 0.0014 : 0.0024) * settings.sens;
  if (photoMode) { photoYaw -= dx * sens; photoPitch = clamp(photoPitch + dy * sens, -1.2, 1.2); return; }
  camYaw -= dx * sens;
  // FULL 360° VERTICAL AIMING: look straight UP at flying drones (-1.38..+1.38 rad)!
  camPitch = clamp(camPitch - dy * sens * (settings.invertY ? -1 : 1), -1.38, 1.38);
});
function cycleCam() {
  const order = ['tpp', 'tppfar', 'fpp']; camMode = order[(order.indexOf(camMode) + 1) % order.length];
  settings.cam = camMode; saveSettings(settings); hero.group.visible = !inVehicle && camMode !== 'fpp'; toast('Camera: ' + camMode.toUpperCase());
}

/* Mobile Touch Virtual Joystick & Vehicle Pedal state */
let touchMoveX = 0, touchMoveY = 0, touchSprint = false, sprintLock = false;
let vehGas = false, vehBrake = false, vehSteerL = false, vehSteerR = false, vehHandbrake = false;

function isOnWoodPorch(x, z) {
  for (const b of CITY_BUILDINGS) {
    if (b.kind !== 'cabin') continue;
    if (Math.abs(x - b.x) < b.w * 0.38 && z > b.z + b.d * 0.45 && z < b.z + b.d * 0.5 + 3.6) return true;
  }
  return false;
}

/* ==================== 9. Movement, Climbing, Fall Damage & TRUE 360° Spherical Camera ==================== */
function updatePlayer(dt) {
  if (player.invulnT > 0) player.invulnT -= dt;
  if (player.dodgeCd > 0) player.dodgeCd -= dt;
  if (player.energyBuffT > 0) player.energyBuffT -= dt;
  if (player.comboT > 0) { player.comboT -= dt; if (player.comboT <= 0) player.combo = 0; }
  if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 9);
  if (player.muzzleT > 0) { player.muzzleT -= dt; if (player.muzzleT <= 0) muzzleFlash.visible = false; }
  if (player.hitShake > 0) player.hitShake = Math.max(0, player.hitShake - dt * 2.2);

  if (inVehicle) {
    const v = inVehicle;
    const nitroBoost = (keys.ShiftLeft && player.vehMods.includes('nitro') && v.fuel > 2) ? 1.45 : 1.0;
    const prevDmg = v.damage, prevPos = v.pos.clone();
    const thrIn = clamp((keys.KeyW || keys.ArrowUp || vehGas ? 1 : 0) + (touchMoveY > 0.15 ? touchMoveY : 0), 0, 1);
    const brkIn = clamp((keys.KeyS || keys.ArrowDown || vehBrake ? 1 : 0) + (touchMoveY < -0.15 ? -touchMoveY : 0), 0, 1);
    const strTouch = (vehSteerL ? 1 : 0) - (vehSteerR ? 1 : 0);
    const strV = clamp(((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0)) + strTouch - touchMoveX, -1, 1);
    stepVehiclePhysics(v, dt, {
      throttle: thrIn * nitroBoost, brake: brkIn,
      steerIn: strV, handbrake: !!(keys.Space || vehHandbrake),
    }, collideXZ, world.nightFactor, world.rainIntensity, safeGroundY);
    if (player.vehMods.includes('armor_car') && v.damage > prevDmg) v.damage = prevDmg + (v.damage - prevDmg) * 0.5;
    player.stats.distDriven += v.pos.distanceTo(prevPos);
    player.pos.copy(v.pos); player.yaw = v.yaw; player.speed = Math.abs(v.speed);
    player.airPeakY = v.pos.y;
    // Real GTA-style vehicle roadkill collisions against pedestrians & enemies!
    const vSpd = Math.abs(v.speed);
    if (vSpd > 3.0) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      for (const p of cityAI.pedestrians) {
        if (p.dead || !p.rig.group.visible) continue;
        if (Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) < 2.35) {
          const hitDmg = vSpd >= 7.5 ? 999 : Math.round(vSpd * 10);
          p.hp -= hitDmg;
          const bPos = p.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
          spawnBloodBurst(bPos, vSpd >= 7.5 ? 24 : 12);
          spawnBloodPool(p.pos, vSpd >= 7.5 ? 1.5 : 0.9);
          Sfx.carImpact(vSpd >= 7.5);
          player.hitShake = Math.max(player.hitShake, vSpd >= 7.5 ? 0.45 : 0.25);
          if (p.hp <= 0) {
            p.dead = true; p.deadT = 0;
            p.vel.set(fx * (vSpd * 0.9 + 4) + (Math.random() - 0.5) * 3, 4.5 + Math.min(4, vSpd * 0.18), fz * (vSpd * 0.9 + 4) + (Math.random() - 0.5) * 3);
            toast('Pedestrian struck!', true);
          } else {
            p.panicT = 6.0;
          }
        }
      }
      for (const e of enemies) {
        if (e.dead || e.kind === 'sentinel') continue;
        if (Math.hypot(e.group.position.x - v.pos.x, e.group.position.z - v.pos.z) < 2.65) {
          const hitDmg = Math.max(30, Math.round(vSpd * 18));
          e.hp -= hitDmg; e.hitFlash = 0.25; e.stagger = 0.4;
          const ePos = e.group.position.clone().add(new THREE.Vector3(0, 1.1, 0));
          spawnBloodBurst(ePos, 18);
          spawnBloodPool(e.group.position, 1.25);
          Sfx.carImpact(true);
          showDmgNum(e.group.position, `RAM -${hitDmg}!`, 'crit');
          player.hitShake = Math.max(player.hitShake, 0.38);
          e.group.position.x += fx * 2.2; e.group.position.z += fz * 2.2;
          if (e.hp <= 0) killEnemy(e);
        }
      }
    }
    if (Math.abs(v.speed) > 1.2 && !lookDragging) camYaw = lerpAngle(camYaw, v.yaw + Math.PI, Math.min(1, dt * 2.2));
    return;
  }

  const outfit = OUTFITS.find((o) => o.id === player.curOutfit);
  let vx = 0, vz = 0, sprint = false;
  if (player.dodgeT > 0) { player.dodgeT = Math.max(0, player.dodgeT - dt); vx = player.dodgeDir.x * 14; vz = player.dodgeDir.z * 14; }
  else {
    // Cancel Auto-Run cleanly if pulling joystick back or pressing S/Down
    if (sprintLock && (touchMoveY < -0.35 || keys.KeyS || keys.ArrowDown)) {
      sprintLock = false;
      if ($('mSprint')) $('mSprint').classList.remove('on');
    }
    const rawFwd = ((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0)) + touchMoveY;
    const fwdIn = clamp(sprintLock ? Math.max(1, rawFwd) : rawFwd, -1, 1);
    const strIn = clamp(((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)) + touchMoveX, -1, 1);
    const moving = Math.hypot(fwdIn, strIn) > 0.08;
    sprint = moving && (!!keys.ShiftLeft || touchSprint || sprintLock) && player.stamina > 2 && !keys.KeyC;
    player.crouch = !!keys.KeyC;
    const spdBonus = (1 + (outfit?.bonusSpd || 0)) * (hasSkill('m_spd1') ? 1.1 : 1) * (player.energyBuffT > 0 ? 1.2 : 1);
    const baseSpd = (sprint ? 10.6 : player.crouch ? 3.2 : 6.0) * (heroLook.perk?.speed || 1) * spdBonus;
    if (moving) {
      const s = Math.sin(camYaw), c = Math.cos(camYaw);
      vx = -s * fwdIn + c * strIn; vz = -c * fwdIn - s * strIn;
      const mag = Math.min(1, Math.hypot(fwdIn, strIn));
      const l = Math.hypot(vx, vz) || 1; vx = (vx / l) * baseSpd * mag; vz = (vz / l) * baseSpd * mag;
      if (sprint) player.stamina = Math.max(0, player.stamina - 13 * dt);
    }
    if (!sprint) player.stamina = Math.min(100, player.stamina + (hasPower('stamina_pro') ? 22 : 14) * (player.energyBuffT > 0 ? 1.5 : 1) * dt);
  }

  // Steep-cliff gravity slide so player never stands floating/glued to a near-vertical cliff edge!
  const cX0 = player.pos.x, cZ0 = player.pos.z;
  const h0 = safeGroundY(cX0, cZ0);
  const hxP = safeGroundY(cX0 + 1.5, cZ0), hxN = safeGroundY(cX0 - 1.5, cZ0);
  const hzP = safeGroundY(cX0, cZ0 + 1.5), hzN = safeGroundY(cX0, cZ0 - 1.5);
  const gx = (hxP - hxN) / 3.0, gz = (hzP - hzN) / 3.0;
  const slopeMag = Math.hypot(gx, gz);
  if (player.onGround && slopeMag > 0.92 && !player.climbing && !isInWater(cX0, cZ0)) {
    const sl = Math.min(12, (slopeMag - 0.80) * 14);
    vx -= (gx / slopeMag) * sl;
    vz -= (gz / slopeMag) * sl;
  }

  player.speed = Math.hypot(vx, vz);
  const [nx, nz, hitWall, supportY] = collideXZ(player.pos.x + vx * dt, player.pos.z + vz * dt, 0.58, { y: player.pos.y });
  player.pos.x = nx; player.pos.z = nz;

  const exactBedY = Math.max(safeGroundY(nx, nz), supportY > -1e8 ? supportY : -1e9);
  const swim = isInWater(nx, nz) && !activeWorld.lava && exactBedY < WATER_Y - 0.15;
  if (swim !== player.wasInWater) {
    player.wasInWater = swim;
    if (!player.onGround || Math.abs(player.vy) > 1.2 || swim) Sfx.splash();
  }
  const swimDepth = player.crouch ? WATER_Y - 1.5 : (keys.Space ? WATER_Y - 0.06 : WATER_Y - 0.65);
  const groundY = swim ? Math.max(swimDepth + Math.sin(performance.now() * 0.0016) * 0.05, exactBedY) : exactBedY;
  if (isInWater(nx, nz) && activeWorld.lava && player.pos.y <= WATER_Y + 0.3) damagePlayer(18 * dt, false, 'Melted in volcanic magma! Respawn at Overlook Base.');

  // Smooth Climbing / Mantling only when actively pushing a wall/rock with Space (never mid-air hover!)
  player.climbing = hitWall && !!keys.Space && !swim;
  const grav = (activeWorld.gravity || 20) * (heroLook.wings === 'jetpack' && player.vy < 0 ? 0.55 : 1);
  const jumpPow = 8.6 * (hasSkill('m_jmp1') ? 1.22 : 1) * (heroLook.wings === 'energy' ? 1.18 : 1);
  const wasGround = player.onGround;
  const prevVy = player.vy;

  if (player.climbing) { player.vy = 5.2; player.onGround = false; player.airPeakY = player.pos.y; }
  else if (keys.Space && player.onGround && !swim) { player.vy = jumpPow; player.onGround = false; player.airPeakY = player.pos.y; Sfx.jump(); }

  if (swim) {
    player.vy += (groundY - player.pos.y) * 13.0 * dt - player.vy * 3.2 * dt;
    player.vy = Math.max(-3.5, Math.min(3.5, player.vy));
    player.pos.y += player.vy * dt;
    player.airPeakY = player.pos.y;
    if (player.pos.y <= exactBedY) { player.pos.y = exactBedY; player.vy = 0; player.onGround = true; }
    else player.onGround = false;
  } else {
    // Drop naturally whenever terrain falls away underneath (no mid-air sticking!)
    if (player.pos.y > groundY + 0.35) player.onGround = false;
    player.vy = player.vy - grav * dt;
    player.pos.y += player.vy * dt;
    if (!player.onGround) player.airPeakY = Math.max(player.airPeakY, player.pos.y);
    if (player.pos.y <= groundY) {
      player.pos.y = groundY; player.vy = 0; player.onGround = true;
    }
  }
  // Hard anti-sink safeguard
  if (player.pos.y < exactBedY) { player.pos.y = exactBedY; player.vy = 0; player.onGround = true; }

  // Realistic Fall Damage & Deadly Cliff Death!
  if (!wasGround && player.onGround && !swim && !player.climbing) {
    const fallH = player.airPeakY - player.pos.y;
    const impactVy = Math.abs(prevVy);
    if (fallH > 5.5 || impactVy > 15.0) {
      const fatal = fallH > 16.5 || impactVy > 23.0;
      const dmg = fatal ? (player.maxHp + 50) : Math.round(Math.max(10, (fallH - 4.5) * 8.2));
      Sfx.fallImpact(dmg, fatal);
      spawnSparkBurst(player.pos, 0xcabca4, fatal ? 18 : 8);
      damagePlayer(dmg, true, fatal ? 'Fell from a deadly cliff! Respawn at Overlook Base.' : '');
      if (!fatal) toast(`Fall damage -${dmg} HP`, true);
    }
    player.airPeakY = player.pos.y;
  } else if (player.onGround) {
    player.airPeakY = player.pos.y;
  }

  const tgtYaw = (aiming || firingHold || camMode === 'fpp') ? camYaw + Math.PI : (player.speed > 0.2 ? Math.atan2(vx, vz) : player.yaw);
  player.yaw = lerpAngle(player.yaw, tgtYaw, Math.min(1, dt * 12));
  const turnDelta = wrapAngle(player.yaw - lastHeroYaw); lastHeroYaw = player.yaw;

  hero.group.position.copy(player.pos); hero.group.rotation.y = player.yaw;
  hero.animate(dt, {
    speed: player.speed, sprint, crouch: player.crouch, airborne: !player.onGround, climbing: player.climbing,
    swim, aiming: aiming || firingHold, aimPitch: camPitch, turnDelta, dodge: player.dodgeT / 0.46,
    falling: !player.onGround && player.vy < -5,
    recoil: player.recoil, stagger: player.hitShake > 0.15 ? 1 : 0,
  });

  if (player.speed > (swim ? 0.65 : 0.45) && (player.onGround || swim)) {
    footstepT += dt;
    const stepInt = swim ? 0.56 : sprint ? 0.24 : player.crouch ? 0.58 : 0.44;
    if (footstepT >= stepInt) {
      footstepT = 0;
      const surf = swim ? 'water' : isOnWoodPorch(nx, nz) ? 'wood' : isRoadSurface(nx, nz) ? 'road' : activeWorld.id === 'frostpeak' ? 'snow' : 'dirt';
      Sfx.step(surf, sprint);
    }
  }
  if (player.reloadT > 0) { player.reloadT -= dt; if (player.reloadT <= 0) { const ws = curWeaponSpec(); const take = Math.min(ws.mag - player.ammo, player.reserve); player.ammo += take; player.reserve -= take; } }
  if (player.shootCd > 0) player.shootCd -= dt;

  // TRUE CONTINUOUS FULL-AUTO FIRE while holding LMB or Mobile Fire button!
  if (firingHold && !inVehicle && (curWeaponSpec().auto || player.shootCd <= 0)) fireWeapon();
}

function updateCamera(dt) {
  if (openModalId === 'modalChar') {
    charTurntableHero.group.rotation.y = charSpinYaw;
    charTurntableHero.animate(dt, { speed: 0 });
    camera.fov = 38; camera.updateProjectionMatrix();
    camera.position.set(0, -138.80, 4.75);
    camera.lookAt(0, -139.08, 0);
    return;
  }
  if (photoMode) {
    camera.fov = Number($('pmFov').value) || 55; camera.updateProjectionMatrix();
    const px = player.pos.x + Math.sin(photoYaw) * Math.cos(photoPitch) * photoDist;
    const pz = player.pos.z + Math.cos(photoYaw) * Math.cos(photoPitch) * photoDist;
    const py = Math.max(safeGroundY(px, pz) + 0.65, player.pos.y + 1.4 + Math.sin(photoPitch) * photoDist);
    camera.position.set(px, py, pz); camera.lookAt(player.pos.x, player.pos.y + 1.25, player.pos.z);
    return;
  }
  const shakeX = player.hitShake > 0 ? (Math.random() - 0.5) * player.hitShake * 0.4 : 0;
  const shakeY = player.hitShake > 0 ? (Math.random() - 0.5) * player.hitShake * 0.3 + player.recoil * 0.03 : player.recoil * 0.03;

  if (camMode === 'fpp' && !inVehicle) {
    camera.position.set(player.pos.x + shakeX, player.pos.y + (player.crouch ? 1.15 : 1.65) + shakeY, player.pos.z);
    camera.rotation.order = 'YXZ'; camera.rotation.y = camYaw; camera.rotation.x = camPitch + player.recoil * 0.02;
    hero.group.visible = false;
  } else if (camMode === 'fpp' && inVehicle) {
    const v = inVehicle;
    camera.position.set(v.pos.x + Math.sin(v.yaw) * 0.35, v.pos.y + v.spec.hgt - 0.16, v.pos.z + Math.cos(v.yaw) * 0.35);
    camera.rotation.order = 'YXZ'; camera.rotation.y = v.yaw + Math.PI; camera.rotation.x = camPitch * 0.5;
  } else {
    // True 3D Spherical Orbit so aiming straight UP at flying robots & straight DOWN works 100%!
    const back = inVehicle ? (camMode === 'tppfar' ? 11.5 : 8.2) : (aiming ? 2.4 : camMode === 'tppfar' ? 6.6 : 4.2);
    const side = inVehicle ? 0 : (aiming ? 0.78 : 0.48);
    const shoulderY = inVehicle ? 1.8 : (aiming ? 1.62 : 1.72);
    const backH = Math.cos(camPitch) * back;
    const backY = -Math.sin(camPitch) * back;
    const tgtX = player.pos.x + Math.sin(camYaw) * backH + Math.cos(camYaw) * side;
    const tgtZ = player.pos.z + Math.cos(camYaw) * backH - Math.sin(camYaw) * side;
    let cx = tgtX, cz = tgtZ;
    for (let s = 1; s <= 10; s++) {
      const f = s / 10, sx = lerp(player.pos.x, tgtX, f), sz = lerp(player.pos.z, tgtZ, f);
      const [px, pz] = collideXZ(sx, sz, 0.5, { isCamera: true, y: player.pos.y + shoulderY });
      if (Math.hypot(px - sx, pz - sz) > 0.08) { const safe = Math.max(0.18, f - 0.1); cx = lerp(player.pos.x, tgtX, safe); cz = lerp(player.pos.z, tgtZ, safe); break; }
    }
    const cy = Math.max(player.pos.y + shoulderY + backY, safeGroundY(cx, cz) + 0.72);
    camera.position.lerp(new THREE.Vector3(cx + shakeX, cy + shakeY, cz), Math.min(1, dt * 16));
    const lookDir = new THREE.Vector3(-Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), -Math.cos(camYaw) * Math.cos(camPitch));
    const lookPt = new THREE.Vector3(player.pos.x, player.pos.y + shoulderY, player.pos.z).addScaledVector(lookDir, 18);
    camera.lookAt(lookPt);
    hero.group.visible = !inVehicle;
  }
  camera.fov = lerp(camera.fov, aiming ? 48 : inVehicle ? 64 + Math.min(14, player.speed * 0.35) : 62, Math.min(1, dt * 8));
  camera.updateProjectionMatrix();
  $('crosshair').style.display = !inVehicle && !photoMode ? 'block' : 'none';
  $('windshieldRain').style.opacity = (inVehicle && camMode === 'fpp' && world.rainIntensity > 0.25) ? String(world.rainIntensity * 0.9) : '0';
}

/* ==================== 10. HUD, Compass & Photo Mode ==================== */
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
  for (const [lbl, deg] of CARDINALS) { let diff = deg - headingDeg; while (diff > 180) diff -= 360; while (diff < -180) diff += 360; if (Math.abs(diff) <= 68) html += `<span class="cTick" style="left:${50 + (diff / 68) * 48}%">${lbl}</span>`; }
  $('compassTrack').innerHTML = html;
  const tgt = getActiveTarget(), mk = $('compassMarker');
  if (tgt) { const ang = Math.atan2(tgt.x - player.pos.x, -(tgt.z - player.pos.z)) * 180 / Math.PI; let diff = ang - headingDeg; while (diff > 180) diff -= 360; while (diff < -180) diff += 360; mk.style.left = clamp(50 + (diff / 68) * 48, 4, 96) + '%'; mk.style.display = 'block'; }
  else mk.style.display = 'none';
}

let fpsAcc = 0, fpsCnt = 0, fpsShown = 60, uiT = 0;
function updateHUD(dt) {
  const ws = curWeaponSpec();
  $('hpBar').firstElementChild.style.width = clamp((player.hp / player.maxHp) * 100, 0, 100) + '%';
  $('stamBar').firstElementChild.style.width = clamp(player.stamina, 0, 100) + '%';
  $('goldVal').textContent = player.gold; $('sparkVal').textContent = player.spark;
  $('nadeCnt').textContent = player.inv.grenade || 0;
  $('ammoNow').textContent = ws.style === 'blade' ? '∞' : player.ammo;
  $('ammoRes').textContent = ws.style === 'blade' ? '∞' : player.reserve;
  $('ammoBar').firstElementChild.style.width = ws.style === 'blade' ? '100%' : ((player.ammo / ws.mag) * 100) + '%';
  $('wpnName').textContent = isMobileMode()
    ? `${ws.name.toUpperCase()} Lv.${player.weaponLevels[ws.id] || 1}`
    : `${ws.name.toUpperCase()} Lv.${player.weaponLevels[ws.id] || 1} · ${ws.auto ? 'HOLD LMB AUTO' : 'TAP LMB'} · [Z/X]`;
  const cb = $('comboBadge'); cb.style.display = player.combo >= 2 ? 'block' : 'none'; $('comboNum').textContent = player.combo;
  for (let i = 0; i < 4; i++) { if (abCd[i] > 0) abCd[i] = Math.max(0, abCd[i] - dt); const slot = $('ab' + i); slot.querySelector('.cd').style.height = (abCd[i] / abMax[i] * 100) + '%'; }
  if (inVehicle) {
    $('spdVal').textContent = Math.round(Math.abs(inVehicle.speed) * 3.6); $('gearBadge').textContent = inVehicle.gear === -1 ? 'R' : inVehicle.gear === 0 ? 'N' : inVehicle.gear;
    $('rpmFill').style.width = (inVehicle.rpm * 100) + '%'; $('fuelLbl').textContent = `FUEL ${Math.round(inVehicle.fuel)}%`; $('dmgLbl').textContent = inVehicle.damage > 40 ? `DMG ${Math.round(inVehicle.damage)}%` : 'OK';
  }
  const tgt = getActiveTarget();
  if (tgt) { $('missionDist').textContent = fmtDist(Math.hypot(player.pos.x - tgt.x, player.pos.z - tgt.z)); beaconMesh.visible = true; beaconMesh.position.set(tgt.x, terrainHeight(tgt.x, tgt.z) + 5.2 + Math.sin(performance.now() * 0.004) * 0.8, tgt.z); beaconMesh.rotation.y += dt * 1.8; }
  else { $('missionDist').textContent = 'Complete'; beaconMesh.visible = false; }
  const inter = getNearestInteract();
  $('interactPrompt').textContent = (inter && !isMobileMode()) ? inter.label : '';
  $('interactPrompt').style.display = (inter && !isMobileMode()) ? 'block' : 'none';
  const mi = $('mInteract');
  const miTxt = $('mInteractTxt');
  if (mi) {
    if (inVehicle || !inter) { mi.style.display = 'none'; mi.dataset.kind = ''; }
    else {
      const lbl = inter.kind === 'veh' ? 'DRIVE' : inter.kind === 'garage' ? 'GARAGE' : inter.kind === 'clinic' ? 'HEAL' : inter.kind === 'base' ? 'BASE' : 'USE';
      if (miTxt) miTxt.textContent = lbl;
      else mi.textContent = lbl;
      mi.style.display = 'flex';
      mi.dataset.kind = inter.kind;
    }
  }
  const hrs = Math.floor((timeT * 24) % 24), mins = Math.floor(((timeT * 24) % 1) * 60);
  $('envPill').textContent = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')} · ${world.weather}`;
  uiT += dt; fpsAcc += dt; fpsCnt++; if (fpsAcc >= 0.5) { fpsShown = Math.round(fpsCnt / fpsAcc); fpsAcc = 0; fpsCnt = 0; }
  $('fpsPill').style.display = settings.showFps ? 'block' : 'none'; if (settings.showFps) $('fpsPill').textContent = `${fpsShown} FPS`;
  if (uiT >= 0.08) { uiT = 0; updateCompass(); mapSys.renderMinimap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, enemies, missionTarget: tgt }); }
}

function togglePhotoMode(on) {
  photoMode = on;
  $('photoModeBar').style.display = on ? 'flex' : 'none';
  $('hud').style.display = on ? 'none' : 'block';
  if (on) {
    photoYaw = camYaw; photoPitch = 0.14; photoDist = 5.2;
    if (document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch (e) {}
    toast('Photo Mode active — drag to orbit, click Capture PNG!');
  } else $('photoFilterLayer').style.backdropFilter = '';
}
$('pmFilter').onchange = () => { const v = $('pmFilter').value; $('photoFilterLayer').style.backdropFilter = v === 'none' ? '' : v; };
$('pmDof').oninput = () => { const v = Number($('pmDof').value); $('vignette').style.backdropFilter = v > 0 ? `blur(${v * 0.4}px)` : ''; };
$('pmSnap').onclick = () => {
  hdr.render();
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a'); a.href = url; a.download = `survivor-spark-${activeWorld.id}.png`; a.click();
  player.stats.photos++; unlockAch('photo_1'); toast('Screenshot downloaded!');
};
$('pmExit').onclick = () => togglePhotoMode(false);

/* ==================== 11. Shared AAA Nav Bar & All Dashboards ==================== */
const navTemplate = $('dashNav').firstElementChild;
function syncNav(activeId) {
  const modalEl = $(activeId);
  const slot = modalEl?.querySelector('.dashSlot');
  if (slot) {
    slot.innerHTML = '';
    const bar = navTemplate.cloneNode(true);
    bar.querySelector('#navGold').textContent = player.gold;
    bar.querySelector('#navSpark').textContent = player.spark;
    bar.querySelectorAll('.navTab').forEach((tb) => {
      tb.classList.toggle('active', tb.dataset.nav === activeId);
      tb.onclick = () => openModal(tb.dataset.nav);
    });
    bar.querySelector('#navCloseBtn').onclick = () => closeModal(activeId);
    slot.appendChild(bar);
  }
}

function openModal(id) {
  if (openModalId) closeModal(openModalId);
  openModalId = id; $(id).style.display = 'flex';
  if (document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch (e) {}
  syncNav(id);
  if (id === 'modalChar') {
    savedLookSnapshot = { ...heroLook };
    scene.fog = null;
    $('hud').style.display = 'none';
    charTurntableHero.applyLook(heroLook);
    renderCharCat();
    updateCamera(0);
    hdr.render();
  }
  else if (id === 'modalStore') renderStore();
  else if (id === 'modalInv') renderInventory();
  else if (id === 'modalSkills') renderSkills();
  else if (id === 'modalBase') renderBase();
  else if (id === 'modalAchieve') renderAchievements();
  else if (id === 'modalMissions') renderMissionsAndWorlds();
  else if (id === 'modalMap') { mapSys.centerOn(player.pos.x, player.pos.z); mapSys.renderFullMap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, enemies, missionTarget: getActiveTarget() }); }
  else if (id === 'modalGarage') renderGarageUI();
  else if (id === 'modalSaves') renderSaveSlots();
  else if (id === 'modalSettings') syncSettingsUI();
}
function closeModal(id) {
  $(id).style.display = 'none';
  if (openModalId === id) openModalId = null;
  if (id === 'modalChar') {
    scene.fog = world.fog;
    if (inGame) $('hud').style.display = 'block';
  }
}
function togglePause() { paused = !paused; $('modalPause').style.display = paused ? 'flex' : 'none'; if (paused && document.pointerLockElement === canvas) try { document.exitPointerLock(); } catch (e) {} }
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.close)));

// Live 360° Character Customizer (Image 2!)
{
  let spinDrag = false, spinLX = 0;
  const spinEl = $('charSpinArea');
  spinEl.onmousedown = (e) => { spinDrag = true; spinLX = e.clientX; };
  addEventListener('mouseup', () => { spinDrag = false; });
  addEventListener('mousemove', (e) => { if (spinDrag && openModalId === 'modalChar') { charSpinYaw += (e.clientX - spinLX) * 0.015; spinLX = e.clientX; } });
  spinEl.querySelectorAll('[data-ang]').forEach((b) => b.onclick = () => { charSpinYaw = Number(b.dataset.ang); });
}
$('charCatRail').querySelectorAll('.railBtn').forEach((b) => b.onclick = () => {
  $('charCatRail').querySelectorAll('.railBtn').forEach((x) => x.classList.remove('active')); b.classList.add('active'); charCat = b.dataset.ccat; renderCharCat();
});
$('charResetBtn').onclick = () => { heroLook = { ...savedLookSnapshot }; charTurntableHero.applyLook(heroLook); renderCharCat(); toast('Reverted changes'); };
$('charApplyBtn').onclick = () => {
  hero.applyLook(heroLook); recomputeMaxHp(); $('opName').textContent = heroLook.name || 'KAEL VANCE';
  unlockAch('fashion'); saveSlot(0, buildSaveData()); toast('Appearance saved!'); Sfx.quest(); closeModal('modalChar');
};
function renderCharCat() {
  const body = $('charCatBody'); body.innerHTML = '';
  const titles = { hero: 'Playable Hero', face: 'Face & Beard', hair: 'Hair Style', outfit: 'Outfits', armor: 'Armor Finish', mask: 'Masks & Helmets', backpack: 'Backpacks', wings: 'Glider Wings', cape: 'Cape Emblem' };
  $('charCatTitle').textContent = titles[charCat] || 'Customize';
  const addOptCard = (title, sub, active, onClick) => {
    const c = document.createElement('div'); c.className = 'card' + (active ? ' active' : '');
    c.innerHTML = `<h4>${title}</h4><small>${sub}</small>`; c.onclick = () => { onClick(); charTurntableHero.applyLook(heroLook); renderCharCat(); }; body.appendChild(c);
  };
  const addSwatches = (lbl, colors, active, onPick) => {
    const h = document.createElement('div'); h.style.fontSize = '11px'; h.style.color = '#9fc2e6'; h.textContent = lbl; body.appendChild(h);
    const row = document.createElement('div'); row.className = 'swatchRow';
    colors.forEach((col) => {
      const s = document.createElement('div'); s.className = 'swatch' + (col === active ? ' on' : '');
      s.style.background = typeof col === 'string' ? col : '#' + col.toString(16).padStart(6, '0');
      s.onclick = () => { onPick(col); charTurntableHero.applyLook(heroLook); renderCharCat(); }; row.appendChild(s);
    });
    body.appendChild(row);
  };
  if (charCat === 'hero') Object.entries(HERO_PRESETS).forEach(([k, p]) => addOptCard(p.name, p.role, heroLook.preset === k, () => { heroLook = { ...p, preset: k }; }));
  else if (charCat === 'face') {
    [['stubble', 'Tactical Stubble', true], ['clean', 'Clean Shaven', false], ['scar', 'Combat Scar', true], ['full', 'Full Rugged Beard', true]].forEach(([id, nm, bd]) => addOptCard(nm, '360° anatomical face texture', heroLook.faceStyle === id, () => { heroLook.faceStyle = id; heroLook.beard = bd; }));
    addSwatches('Skin Tone', ['#f0c8a8', '#e4be9e', '#d9a88a', '#c89270', '#a67252', '#7d5036'], heroLook.skin, (c) => { heroLook.skin = c; });
  } else if (charCat === 'hair') {
    [['spiky', 'Recon Spikes'], ['swept', 'Swept Tactical'], ['wolf', 'Long Wolf-Cut'], ['fade', 'Fade Undercut']].forEach(([id, nm]) => addOptCard(nm, '3D layered hair mesh', heroLook.hairStyle === id, () => { heroLook.hairStyle = id; }));
    addSwatches('Hair Color', ['#141416', '#3a281c', '#b88c38', '#9ea6b2', '#8c1f24', '#1f58b8', '#6028a8'], heroLook.hair, (c) => { heroLook.hair = c; });
  } else if (charCat === 'outfit') {
    OUTFITS.forEach((o) => {
      const owned = player.ownedOutfits.includes(o.id);
      addOptCard(o.name + (owned ? '' : ` (${o.cost} ⚡)`), o.stats.join(' · '), player.curOutfit === o.id, () => {
        if (!owned) { toast('Unlock in Store [B]!', true); return; }
        player.curOutfit = o.id; heroLook = { ...heroLook, jacket: o.jacket, pants: o.pants, armor: o.armor, cape: o.cape, accent: o.accent, capeOn: o.capeOn };
      });
    });
  } else if (charCat === 'armor') {
    addSwatches('Armor Finish', [0x2b3c58, 0x3b495e, 0x1e222a, 0xd4a438, 0x7c1c2c, 0x627894, 0xd0dae6], heroLook.armor, (c) => { heroLook.armor = c; });
    addSwatches('Glow Core Accent', [0x2ea8ff, 0x3ef0d8, 0xff4c62, 0xffce3b, 0xe65aff, 0x52ff96], heroLook.accent, (c) => { heroLook.accent = c; });
  } else if (charCat === 'mask') {
    [['none', 'No Mask'], ['halfmask', 'Cyber Respirator Half-Mask'], ['elite', 'Elite Visor Helmet']].forEach(([id, nm]) => {
      const locked = (id === 'halfmask' && !player.ownedGear.includes('mask_half')) || (id === 'elite' && !player.ownedGear.includes('mask_elite'));
      addOptCard(nm + (locked ? ' (Store)' : ''), locked ? 'Unlock in Store [B] Masks' : 'Equippable 360° headgear', heroLook.mask === id, () => { if (locked) toast('Buy in Store [B]!', true); else heroLook.mask = id; });
    });
  } else if (charCat === 'backpack') {
    [['none', 'No Pack'], ['tactical', 'Tech Backpack'], ['heavy', 'Expedition Heavy Rig']].forEach(([id, nm]) => {
      const locked = (id === 'tactical' && !player.ownedGear.includes('pack_tech')) || (id === 'heavy' && !player.ownedGear.includes('pack_heavy'));
      addOptCard(nm + (locked ? ' (Store)' : ''), locked ? 'Unlock in Store [B]' : '+Ammo capacity', heroLook.backpack === id, () => { if (locked) toast('Buy in Store [B]!', true); else heroLook.backpack = id; });
    });
  } else if (charCat === 'wings') {
    [['none', 'No Wings'], ['jetpack', 'Aero Glider Thrusters'], ['energy', 'Plasma Energy Wings']].forEach(([id, nm]) => {
      const locked = (id === 'jetpack' && !player.ownedGear.includes('wing_jet')) || (id === 'energy' && !player.ownedGear.includes('wing_energy'));
      addOptCard(nm + (locked ? ' (Store)' : ''), locked ? 'Unlock in Store [B]' : 'Boosts glide/jump', heroLook.wings === id, () => { if (locked) toast('Buy in Store [B]!', true); else heroLook.wings = id; });
    });
  } else if (charCat === 'cape') {
    addOptCard(heroLook.capeOn ? 'Cape ON (Click to Hide)' : 'Cape OFF (Click to Wear)', 'Emblem woven dynamic cloak', heroLook.capeOn, () => { heroLook.capeOn = !heroLook.capeOn; });
    addSwatches('Cape Color', [0x1d2330, 0x151e2e, 0x841a28, 0x3b2c12, 0x7c5c3a, 0x241830], heroLook.cape, (c) => { heroLook.cape = c; });
  }
}

// AAA Store (Image 3!)
$('btnBuyFeatured').onclick = () => {
  const o = OUTFITS.find((x) => x.id === 'cyberwar');
  if (player.ownedOutfits.includes(o.id)) { player.curOutfit = o.id; equipOutfit(o); toast('Equipped Cyber Warrior Set!'); return; }
  if (player.spark < o.cost) return toast(`Need ${o.cost} ⚡ Spark!`, true);
  player.spark -= o.cost; player.ownedOutfits.push(o.id); equipOutfit(o); Sfx.quest(); syncNav('modalStore'); renderStore();
};
$('btnDailyGift').onclick = () => {
  if (Date.now() - player.dailyGiftAt < 86400000) return toast('Daily Gift already claimed! Come back tomorrow.', true);
  player.dailyGiftAt = Date.now(); gainRewards(150, 400); Sfx.quest(); toast('Daily Free Gift claimed! +150 ⚡ & +400 🪙'); saveSlot(0, buildSaveData()); syncNav('modalStore'); renderStore();
};
function equipOutfit(o) {
  player.curOutfit = o.id; heroLook = { ...heroLook, jacket: o.jacket, pants: o.pants, armor: o.armor, cape: o.cape, accent: o.accent, capeOn: o.capeOn };
  hero.applyLook(heroLook); charTurntableHero.applyLook(heroLook); recomputeMaxHp();
}
function storeIconSvg(kind, sz = 36) {
  const s = `width="${sz}" height="${sz}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;
  if (kind === 'rifle' || kind === 'smg') return `<svg ${s} style="color:#6ed8ff"><path d="M4 26h28l4-4h8v4h-6v4h-8l-3 6h-5l1-6H14l-4 5H5l2-9z"/><path d="M22 30l-2 7h5l2-7"/><path d="M12 22h14"/></svg>`;
  if (kind === 'plasma') return `<svg ${s} style="color:#48f0ff"><path d="M4 25h28l6-5h6v8l-6 2h-8l-4 6h-5l2-6H12l-3 5H4v-10z"/><circle cx="24" cy="24" r="3" fill="#48f0ff"/><path d="M36 24h8"/></svg>`;
  if (kind === 'sniper') return `<svg ${s} style="color:#a8ecff"><path d="M2 27h38l6-1v2l-6 1H24l-2 5h-5l1-5H9l-3 4H2z"/><rect x="14" y="18" width="14" height="5" rx="2"/><path d="M20 23v4"/></svg>`;
  if (kind === 'shotgun') return `<svg ${s} style="color:#ffbe55"><path d="M4 24h34l6-1v4l-6 1H22l-3 6h-5l1-6H10l-4 4H3l1-8z"/><path d="M20 28h10"/></svg>`;
  if (kind === 'blade') return `<svg ${s} style="color:#5ef2ff"><path d="M8 40l8-8M14 28l6 6M17 31L39 9l1 6-19 20z" fill="rgba(94,242,255,0.28)"/><path d="M10 38l4 4"/></svg>`;
  if (kind === 'outfit') return `<svg ${s} style="color:#70d4ff"><path d="M16 8l8 5 8-5 8 7-5 7-3-3v21H16V19l-3 3-5-7z" fill="rgba(56,184,255,0.16)"/><path d="M24 13v27M19 21h10"/></svg>`;
  if (kind === 'armor') return `<svg ${s} style="color:#7ce8ff"><path d="M24 5L8 12v12c0 10 7 16 16 19 9-3 16-9 16-19V12z" fill="rgba(56,200,255,0.16)"/><path d="M24 14l-6 8h5l-2 9 7-10h-5z" fill="#38c8ff" stroke="none"/></svg>`;
  if (kind === 'mask') return `<svg ${s} style="color:#5ee8ff"><path d="M10 20c0-8 6-12 14-12s14 4 14 12v8c0 7-6 12-14 12s-14-5-14-12z" fill="rgba(46,180,255,0.14)"/><path d="M14 21h20v5H14z" fill="#38c8ff" stroke="none"/><path d="M17 33h14"/></svg>`;
  if (kind === 'pack') return `<svg ${s} style="color:#72d2ff"><rect x="13" y="12" width="22" height="28" rx="4" fill="rgba(56,184,255,0.14)"/><path d="M18 12V8h12v4M13 22h22M18 28h12"/></svg>`;
  if (kind === 'wings') return `<svg ${s} style="color:#52f2ff"><path d="M24 18L4 12l6 10-4 6 12-2 6 8 6-8 12 2-4-6 6-10z" fill="rgba(56,216,255,0.18)"/></svg>`;
  if (kind === 'veh') return `<svg ${s} style="color:#ffd24a"><path d="M6 29l4-9h28l4 9v7h-5v-3H11v3H6z" fill="rgba(255,210,74,0.16)"/><circle cx="14" cy="29" r="2.2" fill="#ffd24a"/><circle cx="34" cy="29" r="2.2" fill="#ffd24a"/></svg>`;
  if (kind === 'medkit') return `<svg ${s} style="color:#5ef0a8"><rect x="8" y="14" width="32" height="24" rx="4" fill="rgba(94,240,168,0.14)"/><path d="M18 14v-4h12v4M24 20v12M18 26h12"/></svg>`;
  if (kind === 'grenade') return `<svg ${s} style="color:#ffb84d"><circle cx="24" cy="28" r="11" fill="rgba(255,184,77,0.18)"/><path d="M20 17v-5h8v5M24 12h8l3 4"/></svg>`;
  return `<svg ${s} style="color:#38d8ff"><path d="M27 5L11 26h12l-3 17 17-22H25z" fill="rgba(56,216,255,0.28)"/></svg>`;
}
function getStoreItemsForCat(cat) {
  const wIcon = (st) => st === 'blade' ? 'blade' : st === 'sniper' ? 'sniper' : st === 'shotgun' ? 'shotgun' : st === 'plasma' ? 'plasma' : 'rifle';
  const gIcon = (g) => g.cat === 'armor' ? 'armor' : g.cat === 'accessories' ? 'mask' : (g.wings ? 'wings' : 'pack');
  const all = [
    ...WEAPONS.map((w) => ({ ...w, itemType: 'weapon', icon: storeIconSvg(wIcon(w.style), 42), iconSm: storeIconSvg(wIcon(w.style), 58) })),
    ...OUTFITS.filter((o) => o.cost > 0).map((o) => ({ ...o, cat: 'outfits', itemType: 'outfit', icon: storeIconSvg('outfit', 42), iconSm: storeIconSvg('outfit', 58) })),
    ...GEAR_ITEMS.map((g) => ({ ...g, itemType: 'gear', icon: storeIconSvg(gIcon(g), 42), iconSm: storeIconSvg(gIcon(g), 58) })),
    ...VEH_UPGRADES.map((v) => ({ ...v, itemType: 'veh', icon: storeIconSvg('veh', 42), iconSm: storeIconSvg('veh', 58) })),
    ...CONSUMABLES.map((c) => ({ ...c, itemType: 'cons', icon: storeIconSvg(c.id === 'medkit' ? 'medkit' : c.id === 'grenade' ? 'grenade' : 'energy', 42), iconSm: storeIconSvg(c.id === 'medkit' ? 'medkit' : c.id === 'grenade' ? 'grenade' : 'energy', 58) })),
  ];
  return cat === 'featured' ? all.filter((x) => x.isNew).slice(0, 12) : all.filter((x) => x.cat === cat);
}
function renderStore() {
  const rail = $('storeCatRail'); rail.innerHTML = '';
  STORE_CATEGORIES.forEach((c) => {
    const b = document.createElement('button'); b.className = 'railBtn' + (storeCat === c.id ? ' active' : '');
    b.textContent = c.label; b.onclick = () => { storeCat = c.id; selectedStoreItem = null; renderStore(); }; rail.appendChild(b);
  });
  const items = getStoreItemsForCat(storeCat);
  if (!selectedStoreItem && items.length) selectedStoreItem = items[0];
  const grid = $('storeContent'); grid.innerHTML = '';
  items.forEach((it) => {
    const owned = (it.itemType === 'weapon' && player.ownedWeapons.includes(it.id)) || (it.itemType === 'outfit' && player.ownedOutfits.includes(it.id)) || (it.itemType === 'gear' && player.ownedGear.includes(it.id)) || (it.itemType === 'veh' && player.vehMods.includes(it.id));
    const card = document.createElement('div'); card.className = 'stCard' + (selectedStoreItem?.id === it.id ? ' active' : '');
    card.innerHTML = `${it.isNew ? '<span class="newTag">NEW</span>' : ''}<div class="stIcon">${it.icon}</div><div class="stName">${it.name}</div><div class="stPrice">${owned ? '<span style="color:#6ef0a6">OWNED</span>' : `⚡ ${it.cost}${it.origCost ? ` <s>${it.origCost}</s>` : ''}`}</div>`;
    card.onclick = () => { selectedStoreItem = it; renderStore(); }; grid.appendChild(card);
  });
  // Right Item Preview Panel
  const sp = $('spCard'); sp.innerHTML = '';
  if (selectedStoreItem) {
    const it = selectedStoreItem;
    const owned = (it.itemType === 'weapon' && player.ownedWeapons.includes(it.id)) || (it.itemType === 'outfit' && player.ownedOutfits.includes(it.id)) || (it.itemType === 'gear' && player.ownedGear.includes(it.id)) || (it.itemType === 'veh' && player.vehMods.includes(it.id));
    const lvl = it.itemType === 'weapon' ? (player.weaponLevels[it.id] || 1) : 1;
    const upCost = upgradeCost(lvl);
    sp.innerHTML = `<div style="display:flex;justify-content:center;padding:6px 0">${it.iconSm || it.icon}</div><h4 style="text-align:center;font-size:15px">${it.name}</h4>
      <p style="font-size:11.5px;color:var(--muted);text-align:center">${it.role || it.desc || 'Premium tactical gear'}</p>
      <div class="statPillList">${(it.stats || []).map((s) => `<div class="statPill">${s}</div>`).join('')}</div>
      <div id="spActionArea" style="display:flex;flex-direction:column;gap:8px;margin-top:8px"></div>`;
    const act = sp.querySelector('#spActionArea');
    if (it.itemType === 'cons' || !owned) {
      const btn = document.createElement('button'); btn.className = 'btn gold full';
      btn.textContent = `Buy Now ⚡ ${it.cost}`;
      btn.onclick = () => buyStoreItem(it); act.appendChild(btn);
    } else if (it.itemType === 'weapon') {
      if (player.curWeapon !== it.id) { const eq = document.createElement('button'); eq.className = 'btn primary full'; eq.textContent = 'Equip Weapon'; eq.onclick = () => { player.curWeapon = it.id; player.ammo = curWeaponSpec().mag; hero.setWeaponStyle(it.style); toast(`Equipped ${it.name}`); renderStore(); }; act.appendChild(eq); }
      if (lvl < 5) { const up = document.createElement('button'); up.className = 'btn gold full'; up.textContent = `Upgrade Lv.${lvl + 1} (⚡ ${upCost})`; up.onclick = () => { if (player.spark < upCost) return toast(`Need ${upCost} ⚡`, true); player.spark -= upCost; player.weaponLevels[it.id]++; player.ammo = curWeaponSpec().mag; Sfx.quest(); syncNav('modalStore'); renderStore(); }; act.appendChild(up); }
    } else if (it.itemType === 'outfit' || it.itemType === 'gear') {
      const eq = document.createElement('button'); eq.className = 'btn primary full'; eq.textContent = 'Equip Now';
      eq.onclick = () => { if (it.itemType === 'outfit') equipOutfit(it); else { if (it.mask) heroLook.mask = it.mask; if (it.backpack) heroLook.backpack = it.backpack; if (it.wings) heroLook.wings = it.wings; hero.applyLook(heroLook); charTurntableHero.applyLook(heroLook); } toast(`Equipped ${it.name}!`); };
      act.appendChild(eq);
    }
  }
  // Daily gift & Elite pass
  const left = 86400000 - (Date.now() - player.dailyGiftAt);
  $('dailyGiftTimer').textContent = left > 0 ? `${Math.floor(left / 3600000)}h left` : 'CLAIM NOW';
  $('epLvl').textContent = player.level;
  const ep = $('epClaimList'); ep.innerHTML = '';
  ELITE_PASS_TIERS.forEach((tr) => {
    const claimed = player.epClaimed.includes(tr.lvl), ok = player.level >= tr.lvl;
    const b = document.createElement('button'); b.className = 'btn sm ' + (claimed ? '' : ok ? 'gold' : '');
    b.textContent = claimed ? `Lv.${tr.lvl} ✓` : `Lv.${tr.lvl} Reward`;
    b.onclick = () => { if (claimed) return; if (!ok) return toast(`Reach Lv.${tr.lvl} first!`, true); player.epClaimed.push(tr.lvl); gainRewards(tr.rewardSpark, tr.rewardGold); Sfx.quest(); syncNav('modalStore'); renderStore(); };
    ep.appendChild(b);
  });
}
function buyStoreItem(it) {
  if (player.spark < it.cost) return toast(`Need ${it.cost} ⚡ Spark!`, true);
  player.spark -= it.cost;
  if (it.itemType === 'weapon') { player.ownedWeapons.push(it.id); player.curWeapon = it.id; player.ammo = curWeaponSpec().mag; hero.setWeaponStyle(it.style); }
  else if (it.itemType === 'outfit') { player.ownedOutfits.push(it.id); equipOutfit(it); }
  else if (it.itemType === 'gear') { player.ownedGear.push(it.id); if (it.mask) heroLook.mask = it.mask; if (it.backpack) heroLook.backpack = it.backpack; if (it.wings) heroLook.wings = it.wings; hero.applyLook(heroLook); charTurntableHero.applyLook(heroLook); recomputeMaxHp(); }
  else if (it.itemType === 'veh') player.vehMods.push(it.id);
  else if (it.itemType === 'cons') { player.inv[it.id] = (player.inv[it.id] || 0) + 3; }
  Sfx.quest(); toast(`Purchased ${it.name}!`); syncNav('modalStore'); renderStore();
}

// Inventory, Skill Tree, Base Building, Achievements
function renderInventory() {
  $('profName').textContent = heroLook.name || 'KAEL VANCE';
  $('profMeta').textContent = `Level ${player.level} · Alignment: ${player.alignment} · Worlds Visited: ${player.visitedWorlds.length}/10`;
  $('profStatsRow').innerHTML = `<span class="statChip">Max HP: ${player.maxHp}</span><span class="statChip">Kills: ${player.stats.kills}</span><span class="statChip">Best Combo: x${player.stats.bestCombo}</span>`;
  const g = $('invGrid'); g.innerHTML = '';
  player.ownedWeapons.forEach((id) => {
    const w = WEAPONS.find((x) => x.id === id);
    const c = document.createElement('div'); c.className = 'card' + (player.curWeapon === id ? ' active' : '');
    c.innerHTML = `<h4>🔫 ${w.name} (Lv.${player.weaponLevels[id] || 1})</h4><small>${w.role}</small>`;
    c.onclick = () => { player.curWeapon = id; player.ammo = curWeaponSpec().mag; hero.setWeaponStyle(w.style); toast(`Equipped ${w.name}`); renderInventory(); }; g.appendChild(c);
  });
  [['medkit', '🧰 Med Kits', () => { if (player.inv.medkit > 0) { player.inv.medkit--; player.hp = Math.min(player.maxHp, player.hp + 65); Sfx.heal(); toast('+65 HP!'); renderInventory(); } }],
   ['energy', '⚡ Energy Drinks', () => { if (player.inv.energy > 0) { player.inv.energy--; player.energyBuffT = 20; toast('20s Sprint Surge!'); renderInventory(); } }],
   ['grenade', '💣 Frag Grenades', () => { toast('Press [5] in combat to throw!'); }]].forEach(([k, nm, fn]) => {
    const c = document.createElement('div'); c.className = 'card'; c.innerHTML = `<h4>${nm}: ${player.inv[k] || 0}</h4><small>Click to use</small>`; c.onclick = fn; g.appendChild(c);
  });
}
function renderSkills() {
  $('spAvailBadge').textContent = `Skill Points: ${player.skillPoints}`;
  const el = $('skillsGrid'); el.innerHTML = '';
  ['Combat', 'Mobility', 'Survival'].forEach((br) => {
    const col = document.createElement('div'); col.style.display = 'flex'; col.style.flexDirection = 'column'; col.style.gap = '10px';
    col.innerHTML = `<h3 style="color:var(--accent);font-size:13px;letter-spacing:.18em;text-transform:uppercase">${br}</h3>`;
    SKILL_TREE.filter((s) => s.branch === br).forEach((s) => {
      const own = hasSkill(s.id), reqOk = !s.req || hasSkill(s.req);
      const card = document.createElement('div'); card.className = 'card' + (own ? ' active' : '');
      card.innerHTML = `<h4>${own ? '✓ ' : ''}${s.name}</h4><small>${s.desc}</small>
        ${own ? '<span class="badge easy">Unlocked</span>' : `<button class="btn sm ${reqOk && player.skillPoints >= s.costSp ? 'gold' : ''}">Unlock (${s.costSp} SP)</button>`}`;
      card.onclick = () => { if (own) return; if (!reqOk) return toast('Unlock prerequisite skill first!', true); if (player.skillPoints < s.costSp) return toast('Need more Skill Points (Level up!)', true); player.skillPoints -= s.costSp; player.skills.push(s.id); recomputeMaxHp(); Sfx.quest(); renderSkills(); };
      col.appendChild(card);
    });
    el.appendChild(col);
  });
}
function renderBase() {
  const el = $('baseGrid'); el.innerHTML = '';
  BASE_MODULES.forEach((bm) => {
    const lv = player.baseLevels[bm.id] || 0, cost = bm.cost * (lv + 1);
    const c = document.createElement('div'); c.className = 'card' + (lv > 0 ? ' active' : '');
    c.innerHTML = `<h4>${bm.name} (Lv.${lv}/${bm.maxLvl})</h4><small>${bm.desc}</small>
      ${lv < bm.maxLvl ? `<button class="btn sm gold">${lv === 0 ? 'Construct' : 'Upgrade'} (🪙 ${cost})</button>` : '<span class="badge easy">MAX LEVEL</span>'}`;
    c.onclick = () => {
      if (lv >= bm.maxLvl) return; if (player.gold < cost) return toast(`Need ${cost} 🪙 Gold!`, true);
      player.gold -= cost; player.baseLevels[bm.id] = lv + 1;
      world.updateBaseMeshes(player.baseLevels); recomputeMaxHp();
      const totalMods = Object.values(player.baseLevels).reduce((a, b) => a + b, 0); if (totalMods >= 2) unlockAch('base_build');
      Sfx.quest(); toast(`${bm.name} upgraded to Lv.${lv + 1} at Overlook Base!`); syncNav('modalBase'); renderBase();
    };
    el.appendChild(c);
  });
}
function renderAchievements() {
  $('statBox').innerHTML = `<span class="statChip">Kills: ${player.stats.kills}</span><span class="statChip">Headshots: ${player.stats.headshots}</span><span class="statChip">Best Combo: x${player.stats.bestCombo}</span><span class="statChip">Spark Earned: ${player.stats.sparkEarned}</span><span class="statChip">Photos: ${player.stats.photos}</span><span class="statChip">Driven: ${(player.stats.distDriven / 1000).toFixed(2)} km</span>`;
  const el = $('achGrid'); el.innerHTML = '';
  ACHIEVEMENTS.forEach((a) => {
    const done = player.achievements.includes(a.id);
    const c = document.createElement('div'); c.className = 'card' + (done ? ' active' : '');
    c.innerHTML = `<h4>${done ? '🏆 ' : '🔒 '}${a.name}</h4><small>${a.desc}</small><small style="color:#ffe066">Reward: +${a.rewardSpark} ⚡ &amp; +${a.rewardGold} 🪙</small>`;
    el.appendChild(c);
  });
}

// Missions & 10 Distinct Biome Worlds
$('tabMissions').onclick = () => { $('tabMissions').classList.add('active'); $('tabWorlds').classList.remove('active'); $('missionLogList').style.display = 'grid'; $('worldsGrid').style.display = 'none'; };
$('tabWorlds').onclick = () => { $('tabWorlds').classList.add('active'); $('tabMissions').classList.remove('active'); $('worldsGrid').style.display = 'grid'; $('missionLogList').style.display = 'none'; };
function renderMissionsAndWorlds() {
  const mEl = $('missionLogList'); mEl.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const done = player.completedMissions.includes(m.id), w = getWorldById(m.worldId);
    const card = document.createElement('div'); card.className = 'card' + (i === player.missionIdx ? ' active' : '');
    card.innerHTML = `<h4><span class="badge ${m.diff.toLowerCase()}">${m.kind}</span>${done ? '✓ ' : ''}${m.title}</h4>
      <small>${w.name} (${w.realm}) · <b style="color:#68f0ff">${m.spark} ⚡</b> + <b style="color:#ffe066">${m.gold} 🪙</b></small>
      <small>${m.objective}</small><button class="btn sm gold" data-go-m="${i}" style="margin-top:4px">Launch</button>`;
    mEl.appendChild(card);
  });
  mEl.querySelectorAll('[data-go-m]').forEach((b) => b.onclick = () => { closeModal('modalMissions'); if (!inGame) startSession(false); startMission(Number(b.dataset.goM)); });

  const wEl = $('worldsGrid'); wEl.innerHTML = '';
  WORLDS.forEach((w) => {
    const card = document.createElement('div'); card.className = 'card' + (w.id === activeWorld.id ? ' active' : '');
    card.innerHTML = `<h4><span class="badge ${w.diff.toLowerCase()}">${w.diff}</span>${w.num}. ${w.name}</h4>
      <small>${w.realm} · Gravity ${(w.gravity / 20 * 100).toFixed(0)}%</small><small>${w.desc}</small>
      <button class="btn sm primary" data-go-w="${w.id}" style="margin-top:4px">${w.id === activeWorld.id ? 'Current Biome' : 'Travel Here'}</button>`;
    wEl.appendChild(card);
  });
  wEl.querySelectorAll('[data-go-w]').forEach((b) => b.onclick = () => { closeModal('modalMissions'); if (!inGame) startSession(false); travelToWorld(b.dataset.goW); });
}

// Map Events (PC Mouse + Mobile Touch Pan / Pinch-Zoom / Tap-to-GPS!)
{
  const fm = $('fullMap'); let mDrag = false, moved = false, lx = 0, ly = 0, pinchDist = 0;
  const rr = () => mapSys.renderFullMap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, enemies, missionTarget: getActiveTarget() });
  fm.onmousedown = (e) => { mDrag = true; moved = false; lx = e.clientX; ly = e.clientY; };
  addEventListener('mouseup', (e) => { if (mDrag && !moved && openModalId === 'modalMap') { const r = fm.getBoundingClientRect(); mapSys.setWaypoint(mapSys.screenToWorld(((e.clientX - r.left) / r.width) * fm.width, ((e.clientY - r.top) / r.height) * fm.height)); rr(); toast('GPS waypoint set'); } mDrag = false; });
  fm.onmousemove = (e) => { if (!mDrag) return; const dx = e.clientX - lx, dy = e.clientY - ly; if (Math.hypot(dx, dy) > 2) moved = true; lx = e.clientX; ly = e.clientY; mapSys.panBy(dx, dy); rr(); };
  fm.onwheel = (e) => { e.preventDefault(); mapSys.setZoom(mapSys.getZoom() * (e.deltaY < 0 ? 1.18 : 0.85)); rr(); };
  fm.addEventListener('touchstart', (e) => {
    if (openModalId !== 'modalMap') return;
    e.preventDefault();
    if (e.touches.length === 1) { mDrag = true; moved = false; lx = e.touches[0].clientX; ly = e.touches[0].clientY; }
    else if (e.touches.length === 2) {
      mDrag = false; moved = true;
      pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    }
  }, { passive: false });
  fm.addEventListener('touchmove', (e) => {
    if (openModalId !== 'modalMap') return;
    e.preventDefault();
    if (e.touches.length === 1 && mDrag) {
      const dx = e.touches[0].clientX - lx, dy = e.touches[0].clientY - ly;
      if (Math.hypot(dx, dy) > 4) moved = true;
      lx = e.touches[0].clientX; ly = e.touches[0].clientY;
      mapSys.panBy(dx * (fm.width / Math.max(1, fm.clientWidth)), dy * (fm.height / Math.max(1, fm.clientHeight)));
      rr();
    } else if (e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchDist > 10) mapSys.setZoom(mapSys.getZoom() * (d / pinchDist));
      pinchDist = d; rr();
    }
  }, { passive: false });
  fm.addEventListener('touchend', (e) => {
    if (openModalId !== 'modalMap') return;
    if (mDrag && !moved && e.changedTouches.length === 1) {
      const t = e.changedTouches[0], r = fm.getBoundingClientRect();
      mapSys.setWaypoint(mapSys.screenToWorld(((t.clientX - r.left) / r.width) * fm.width, ((t.clientY - r.top) / r.height) * fm.height));
      rr(); toast('GPS waypoint set');
    }
    if (e.touches.length === 0) { mDrag = false; pinchDist = 0; }
  }, { passive: false });
  $('mapZoomIn').onclick = () => { mapSys.setZoom(mapSys.getZoom() * 1.25); rr(); };
  $('mapZoomOut').onclick = () => { mapSys.setZoom(mapSys.getZoom() * 0.8); rr(); };
  $('mapCenter').onclick = () => { mapSys.centerOn(player.pos.x, player.pos.z); rr(); };
  $('mapClearWp').onclick = () => { mapSys.setWaypoint(null); rr(); };
  $('minimap').onclick = () => openModal('modalMap');
}

// Garage, Pause, Saves, Settings
function makeSwatches(id, colors, active, onPick) {
  const el = $(id); el.innerHTML = '';
  colors.forEach((c) => { const sw = document.createElement('div'); sw.className = 'swatch' + (c === active ? ' on' : ''); sw.style.background = '#' + c.toString(16).padStart(6, '0'); sw.onclick = () => { onPick(c); makeSwatches(id, colors, c, onPick); }; el.appendChild(sw); });
}
function renderGarageUI() {
  const g = $('garageVehGrid'); g.innerHTML = '';
  vehicles.forEach((v, i) => { const c = document.createElement('div'); c.className = 'card' + (i === activeGarageVeh ? ' active' : ''); c.innerHTML = `<h4>${v.spec.name}</h4><small>${v.spec.category} · Fuel ${Math.round(v.fuel)}%</small>`; c.onclick = () => { activeGarageVeh = i; renderGarageUI(); }; g.appendChild(c); });
  const sel = vehicles[activeGarageVeh];
  makeSwatches('vehPaintSwatches', [0x9b1b2c, 0x2d3a34, 0x2a486b, 0x1a1e24, 0xcfd6de, 0xc47e28, 0x3b6e5c], sel.custom.color, (c) => { sel.custom.color = c; sel.paintMat.color.setHex(c); });
  makeSwatches('vehLightSwatches', [0xfff5dc, 0x74d8ff, 0xffd268, 0xf052ff], sel.custom.headlightColor, (c) => { sel.custom.headlightColor = c; if (sel.headSpot) sel.headSpot.color.setHex(c); });
}
$('gRepair').onclick = () => { const v = vehicles[activeGarageVeh]; v.fuel = 100; v.damage = 0; toast(`${v.spec.name} repaired 100%`); renderGarageUI(); Sfx.heal(); };
$('gSummon').onclick = () => { const v = vehicles[activeGarageVeh]; const [cx, cz] = collideXZ(player.pos.x + 6, player.pos.z + 4, 2); v.pos.set(cx, safeGroundY(cx, cz), cz); v.speed = 0; v.root.position.copy(v.pos); toast(`${v.spec.name} delivered nearby`); closeModal('modalGarage'); };

$('pResume').onclick = () => togglePause();
$('pStore').onclick = () => { togglePause(); openModal('modalStore'); };
$('pChar').onclick = () => { togglePause(); openModal('modalChar'); };
$('pMissions').onclick = () => { togglePause(); openModal('modalMissions'); };
$('pBase').onclick = () => { togglePause(); openModal('modalBase'); };
$('pSkills').onclick = () => { togglePause(); openModal('modalSkills'); };
$('pMap').onclick = () => { togglePause(); openModal('modalMap'); };
$('pGarage').onclick = () => { togglePause(); openModal('modalGarage'); };
$('pPhoto').onclick = () => { togglePause(); togglePhotoMode(true); };
$('pSaves').onclick = () => { togglePause(); openModal('modalSaves'); };
$('pSettings').onclick = () => { togglePause(); openModal('modalSettings'); };
$('pMenu').onclick = () => { paused = false; $('modalPause').style.display = 'none'; inGame = false; sprintLock = false; $('hud').style.display = 'none'; $('menu').style.display = 'flex'; startLobbyBgm(); };
$('hudMapBtn').onclick = () => openModal('modalMap');
$('hudCharBtn').onclick = () => openModal('modalChar');
$('hudSettingsBtn').onclick = () => openModal('modalSettings');
$('hudPhotoBtn').onclick = () => togglePhotoMode(true);
$('hudFullBtn').onclick = () => {
  try {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  } catch (e) {}
};
$('hudPauseBtn').onclick = () => togglePause();
$('btnMenuGear').onclick = () => openModal('modalSettings');
if ($('platPc')) $('platPc').onclick = () => setPlatform('pc', true);
if ($('platMob')) $('platMob').onclick = () => { setPlatform('mobile', true); enterMobileFullscreenLandscape(); };
setPlatform(platformMode, false);

function buildSaveData() {
  return {
    pos: { x: player.pos.x, z: player.pos.z }, yaw: player.yaw, hp: player.hp, stamina: player.stamina,
    level: player.level, xp: player.xp, xpNext: player.xpNext, skillPoints: player.skillPoints,
    spark: player.spark, gold: player.gold, ownedWeapons: player.ownedWeapons, weaponLevels: player.weaponLevels, curWeapon: player.curWeapon,
    ownedOutfits: player.ownedOutfits, curOutfit: player.curOutfit, ownedGear: player.ownedGear,
    powers: player.powers, vehMods: player.vehMods, skills: player.skills, baseLevels: player.baseLevels,
    inv: player.inv, achievements: player.achievements, epClaimed: player.epClaimed, dailyGiftAt: player.dailyGiftAt,
    visitedWorlds: player.visitedWorlds, alignment: player.alignment, stats: player.stats,
    missionIdx: player.missionIdx, completedMissions: player.completedMissions, worldId: activeWorld.id, timeT, heroLook: { ...heroLook },
    vehicles: vehicles.map((v) => ({ x: v.pos.x, z: v.pos.z, yaw: v.yaw, fuel: v.fuel, damage: v.damage, color: v.custom.color, light: v.custom.headlightColor })),
  };
}
function applySaveData(s) {
  if (!s) return;
  player.level = s.level || 1; player.xp = s.xp || 0; player.xpNext = s.xpNext || 220; player.skillPoints = s.skillPoints ?? 1;
  player.spark = s.spark ?? 500; player.gold = s.gold ?? 1200;
  player.ownedWeapons = s.ownedWeapons || ['carbine']; player.weaponLevels = { carbine: 1, ak47: 1, smg: 1, plasma: 1, shotgun: 1, sniper: 1, blade: 1, ...(s.weaponLevels || {}) };
  player.curWeapon = s.curWeapon || 'carbine';
  player.ownedOutfits = s.ownedOutfits || ['recon']; player.curOutfit = s.curOutfit || 'recon';
  player.ownedGear = s.ownedGear || []; player.powers = s.powers || []; player.vehMods = s.vehMods || []; player.skills = s.skills || [];
  player.baseLevels = { core: 0, armory: 0, medbay: 0, turret: 0, garage: 0, solar: 0, ...(s.baseLevels || {}) };
  player.inv = { medkit: 2, energy: 1, grenade: 3, ...(s.inv || {}) };
  player.achievements = s.achievements || []; player.epClaimed = s.epClaimed || []; player.dailyGiftAt = s.dailyGiftAt || 0;
  player.visitedWorlds = s.visitedWorlds || ['vanguard']; player.alignment = s.alignment || 'Neutral';
  if (s.stats) player.stats = { ...player.stats, ...s.stats };
  player.missionIdx = s.missionIdx || 0; player.completedMissions = s.completedMissions || [];
  if (s.heroLook) { heroLook = { ...heroLook, ...s.heroLook }; hero.applyLook(heroLook); charTurntableHero.applyLook(heroLook); $('opName').textContent = heroLook.name || 'KAEL VANCE'; }
  hero.setWeaponStyle(curWeaponSpec().style || 'rifle');
  world.updateBaseMeshes(player.baseLevels);
  recomputeMaxHp(); player.hp = Math.min(player.maxHp, s.hp || player.maxHp); player.ammo = curWeaponSpec().mag;
  if (s.worldId) travelToWorld(s.worldId, true);
  if (typeof s.timeT === 'number') timeT = s.timeT;
  if (s.pos) player.pos.set(s.pos.x, terrainHeight(s.pos.x, s.pos.z), s.pos.z);
  if (Array.isArray(s.vehicles)) s.vehicles.forEach((sv, i) => {
    const v = vehicles[i]; if (!v || !sv) return;
    v.pos.set(sv.x, terrainHeight(sv.x, sv.z), sv.z); v.yaw = sv.yaw || 0; v.fuel = sv.fuel ?? 100; v.damage = sv.damage || 0; v.speed = 0;
    if (sv.color !== undefined) { v.custom.color = sv.color; v.paintMat.color.setHex(sv.color); }
    if (sv.light !== undefined) { v.custom.headlightColor = sv.light; if (v.headSpot) v.headSpot.color.setHex(sv.light); }
    v.root.position.copy(v.pos); v.root.rotation.y = v.yaw;
  });
  $('lvlBadge').textContent = 'Lv. ' + player.level; $('sparkVal').textContent = player.spark; $('goldVal').textContent = player.gold;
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
  if ($('sPlatform')) $('sPlatform').value = platformMode;
  $('sQuality').value = settings.quality; $('sCam').value = camMode; $('sTime').value = settings.timeMode; $('sWeather').value = settings.weatherMode;
  $('sSens').value = settings.sens; $('sAutoAim').checked = !!settings.autoAim; $('sInvert').checked = settings.invertY;
  $('sSound').checked = settings.sound; $('sVol').value = settings.vol; $('sFps').checked = settings.showFps;
  if ($('sPlanar')) $('sPlanar').checked = settings.planarRefl !== false;
  if ($('sVolumetric')) $('sVolumetric').checked = settings.volumetric !== false;
  if ($('sMotionBlur')) $('sMotionBlur').checked = settings.motionBlur !== false;
  if ($('sDrone')) $('sDrone').checked = !!settings.showDrone;
}
world.planarEnabled = settings.planarRefl !== false;
hdr.setVolumetrics(settings.volumetric !== false);
hdr.setMotionBlur(settings.motionBlur !== false);
if ($('sPlatform')) $('sPlatform').onchange = (e) => setPlatform(e.target.value, true);
$('sQuality').onchange = (e) => applyQuality(e.target.value);
$('sCam').onchange = (e) => { camMode = e.target.value; settings.cam = camMode; saveSettings(settings); };
$('sTime').onchange = (e) => { settings.timeMode = e.target.value; saveSettings(settings); const mp = { sunrise: 0.21, morning: 0.36, afternoon: 0.56, sunset: 0.74, night: 0.02 }; if (mp[settings.timeMode] !== undefined) timeT = mp[settings.timeMode]; };
$('sWeather').onchange = (e) => { settings.weatherMode = e.target.value; saveSettings(settings); };
$('sSens').oninput = (e) => { settings.sens = parseFloat(e.target.value); saveSettings(settings); };
$('sAutoAim').onchange = (e) => { settings.autoAim = e.target.checked; saveSettings(settings); };
$('sInvert').onchange = (e) => { settings.invertY = e.target.checked; saveSettings(settings); };
$('sSound').onchange = (e) => { settings.sound = e.target.checked; saveSettings(settings); Sfx.setVolume(settings.vol, settings.sound); syncLobbyBgm(); };
$('sVol').oninput = (e) => { settings.vol = parseFloat(e.target.value); saveSettings(settings); Sfx.setVolume(settings.vol, settings.sound); syncLobbyBgm(); };
if ($('sPlanar')) $('sPlanar').onchange = (e) => { settings.planarRefl = e.target.checked; world.planarEnabled = e.target.checked; saveSettings(settings); };
if ($('sVolumetric')) $('sVolumetric').onchange = (e) => { settings.volumetric = e.target.checked; hdr.setVolumetrics(e.target.checked); saveSettings(settings); };
if ($('sMotionBlur')) $('sMotionBlur').onchange = (e) => { settings.motionBlur = e.target.checked; hdr.setMotionBlur(e.target.checked); saveSettings(settings); };
if ($('sDrone')) $('sDrone').onchange = (e) => { settings.showDrone = e.target.checked; om8.group.visible = !!e.target.checked; saveSettings(settings); toast(e.target.checked ? 'Companion Drone ON' : 'Companion Drone OFF'); };
$('sFps').onchange = (e) => { settings.showFps = e.target.checked; saveSettings(settings); };

/* Independent Multi-Touch Mobile Controls (move + 360° aim + full-auto fire simultaneously!) */
(() => {
  const joyZone = $('joyZone'), joyBase = $('joyBase'), joyKnob = $('joyKnob'), lookPad = $('lookPad');
  let joyId = null, jOriginX = 0, jOriginY = 0;
  const maxR = 44;
  if (joyZone && joyBase && joyKnob) {
    joyZone.addEventListener('touchstart', (e) => {
      if (!inGame || paused || openModalId || joyId !== null) return;
      e.preventDefault(); Sfx.init(); Sfx.resume();
      const t = e.changedTouches[0]; joyId = t.identifier;
      const rect = joyBase.getBoundingClientRect();
      jOriginX = rect.left + rect.width * 0.5; jOriginY = rect.top + rect.height * 0.5;
      updateJoy(t.clientX, t.clientY);
    }, { passive: false });
    joyZone.addEventListener('touchmove', (e) => {
      if (joyId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) { e.preventDefault(); updateJoy(t.clientX, t.clientY); break; }
      }
    }, { passive: false });
    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          joyId = null; touchMoveX = 0; touchMoveY = 0; touchSprint = false;
          joyKnob.style.transform = 'translate(-50%, -50%)';
          break;
        }
      }
    };
    joyZone.addEventListener('touchend', endJoy, { passive: false });
    joyZone.addEventListener('touchcancel', endJoy, { passive: false });
    function updateJoy(cx, cy) {
      let dx = cx - jOriginX, dy = cy - jOriginY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      touchMoveX = dx / maxR;
      touchMoveY = -dy / maxR;
      touchSprint = dist / maxR > 0.84;
    }
  }
  let lookId = null, lkX = 0, lkY = 0;
  if (lookPad) {
    lookPad.addEventListener('touchstart', (e) => {
      if (!inGame || paused || openModalId || lookId !== null) return;
      e.preventDefault(); Sfx.init(); Sfx.resume();
      const t = e.changedTouches[0]; lookId = t.identifier; lkX = t.clientX; lkY = t.clientY;
    }, { passive: false });
    lookPad.addEventListener('touchmove', (e) => {
      if (lookId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === lookId) {
          e.preventDefault();
          const dx = t.clientX - lkX, dy = t.clientY - lkY; lkX = t.clientX; lkY = t.clientY;
          const sens = (aiming ? 0.0030 : 0.0048) * settings.sens;
          if (photoMode) { photoYaw -= dx * sens; photoPitch = clamp(photoPitch + dy * sens, -1.2, 1.2); }
          else { camYaw -= dx * sens; camPitch = clamp(camPitch - dy * sens * (settings.invertY ? -1 : 1), -1.38, 1.38); }
          break;
        }
      }
    }, { passive: false });
    const endLook = (e) => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; };
    lookPad.addEventListener('touchend', endLook, { passive: false });
    lookPad.addEventListener('touchcancel', endLook, { passive: false });
  }
  const bindHold = (id, downFn, upFn) => {
    const el = $(id); if (!el) return;
    const on = (e) => { e.preventDefault(); e.stopPropagation(); Sfx.init(); Sfx.resume(); el.classList.add('on'); downFn(); };
    const off = (e) => { e.preventDefault(); e.stopPropagation(); el.classList.remove('on'); upFn(); };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
    el.addEventListener('mouseleave', off);
  };
  const bindTap = (id, fn) => {
    const el = $(id); if (!el) return;
    const run = (e) => { e.preventDefault(); e.stopPropagation(); Sfx.init(); Sfx.resume(); fn(); };
    el.addEventListener('touchstart', run, { passive: false });
    el.addEventListener('click', run);
  };
  bindHold('mFire', () => { firingHold = true; if (!inVehicle) fireWeapon(); }, () => { firingHold = false; });
  bindHold('mJump', () => { keys.Space = true; }, () => { keys.Space = false; });
  bindTap('mReload', () => startReload());
  bindTap('mAim', () => { aiming = !aiming; $('mAim').classList.toggle('on', aiming); });
  bindTap('mCrouch', () => { keys.KeyC = !keys.KeyC; $('mCrouch').classList.toggle('on', !!keys.KeyC); });
  bindTap('mDodge', () => doDodgeRoll());
  bindTap('mNade', () => throwGrenade());
  bindTap('mSwitch', () => switchWeapon(1));
  bindTap('mInteract', () => {
    if (inVehicle) toggleVehicle();
    else { const inter = getNearestInteract(); if (inter?.kind === 'veh') toggleVehicle(); else doInteract(); }
  });
  bindTap('mSprint', () => { sprintLock = !sprintLock; $('mSprint').classList.toggle('on', sprintLock); toast(sprintLock ? 'Auto-Run ON' : 'Auto-Run OFF'); });
  bindHold('mGas', () => { vehGas = true; }, () => { vehGas = false; });
  bindHold('mBrake', () => { vehBrake = true; }, () => { vehBrake = false; });
  bindHold('mSteerL', () => { vehSteerL = true; }, () => { vehSteerL = false; });
  bindHold('mSteerR', () => { vehSteerR = true; }, () => { vehSteerR = false; });
  bindHold('mHandbrake', () => { vehHandbrake = true; }, () => { vehHandbrake = false; });
  bindTap('mHorn', () => Sfx.horn());
  bindTap('mExitCar', () => { if (inVehicle) toggleVehicle(); });
  if ($('btnForceLandscape')) $('btnForceLandscape').onclick = () => enterMobileFullscreenLandscape();
})();

/* ==================== 12. Animated Loading -> Login/Guest -> Clean Menu -> Game Loop ==================== */
let lgMode = 'login';
$('lgTabIn').onclick = () => { lgMode = 'login'; $('lgTabIn').classList.add('active'); $('lgTabUp').classList.remove('active'); $('btnLgSubmit').textContent = 'Sign In'; $('lgMsg').textContent = ''; };
$('lgTabUp').onclick = () => { lgMode = 'register'; $('lgTabUp').classList.add('active'); $('lgTabIn').classList.remove('active'); $('btnLgSubmit').textContent = 'Create Account'; $('lgMsg').textContent = ''; };
$('btnLgSubmit').onclick = async () => {
  const u = $('lgUser').value.trim(), p = $('lgPass').value;
  $('lgMsg').textContent = 'Connecting...';
  try {
    if (lgMode === 'login') await api.login(u, p); else await api.register(u, p);
    $('menuUserTag').textContent = `Welcome, ${api.user}`;
    $('loginScreen').style.display = 'none'; $('menu').style.display = 'flex';
  } catch (err) { $('lgMsg').textContent = err.message || 'Offline — use Play as Guest'; }
};
$('btnLgGuest').onclick = () => { $('loginScreen').style.display = 'none'; $('menu').style.display = 'flex'; startLobbyBgm(); };

function startLoadingSequence() {
  startLobbyBgm();
  const tips = [
    'Hold LMB for full-auto AK-47 fire · Aim straight UP at aerial Sentinels!',
    'Visit 10 completely different biome worlds with unique terrain & creatures!',
    'Drag in Character Customizer [K] to inspect your armored hero 360°!',
    'Press [5] to throw Frag Grenades and [P] for cinematic Photo Mode!',
  ];
  let pct = 0;
  const iv = setInterval(() => {
    pct = Math.min(100, pct + 14 + Math.random() * 14);
    $('loadBarFill').style.width = pct + '%';
    $('loadStatus').textContent = pct < 100 ? `Loading 10 biome worlds... ${Math.round(pct)}%` : 'Ready!';
    if (Math.random() < 0.35) $('loadTip').textContent = 'Tip: ' + tips[Math.floor(Math.random() * tips.length)];
    if (pct >= 100) {
      clearInterval(iv);
      setTimeout(() => {
        $('loadingScreen').style.opacity = '0';
        setTimeout(() => {
          $('loadingScreen').style.display = 'none';
          if (api.loggedIn) { $('menuUserTag').textContent = `Operative: ${api.user}`; $('menu').style.display = 'flex'; }
          else $('loginScreen').style.display = 'flex';
        }, 480);
      }, 280);
    }
  }, 190);
}

const latestIdx = latestSlotIndex();
if (latestIdx >= 0) {
  $('btnContinue').style.display = 'block';
  $('btnContinue').onclick = () => { const data = loadSlot(latestIdx); applySaveData(data); startSession(false); if (!player.completedMissions.includes(player.missionIdx)) startMission(player.missionIdx, true); };
}
function startSession(fresh = true) {
  stopLobbyBgm(); // Stop lobby MP3 music cleanly as soon as gameplay begins!
  Sfx.init(); Sfx.resume(); Sfx.setVolume(settings.vol, settings.sound);
  enterMobileFullscreenLandscape();
  $('menu').style.display = 'none'; $('loginScreen').style.display = 'none'; $('loadingScreen').style.display = 'none';
  $('hud').style.display = 'block'; inGame = true; paused = false;
  if (fresh) startMission(0);
}
$('btnStart').onclick = () => startSession(true);
$('btnMenuWorlds').onclick = () => { openModal('modalMissions'); $('tabWorlds').click(); };
$('btnMenuChar').onclick = () => { startSession(false); openModal('modalChar'); };
$('btnMenuStore').onclick = () => { startSession(false); openModal('modalStore'); };
$('btnMenuSaves').onclick = () => openModal('modalSaves');
$('btnMenuSettings').onclick = () => openModal('modalSettings');
$('btnRespawn').onclick = () => {
  closeModal('modalDead'); player.hp = player.maxHp; player.stamina = 100;
  const ry = safeGroundY(OVERLOOK_POS.x, OVERLOOK_POS.z);
  player.pos.set(OVERLOOK_POS.x, ry, OVERLOOK_POS.z); player.vy = 0; player.airPeakY = ry; player.onGround = true; player.wasInWater = false;
  inVehicle = null; document.body.dataset.driving = '0'; hero.group.visible = true;
  if ($('deadReason')) $('deadReason').textContent = 'Respawn at Overlook Base with full vitals.';
};

let prevCamYaw = camYaw, prevCamPitch = camPitch;
const renderFrame = () => {
  hdr.setSunWorld(world.sunDir, world.sunColor, 1.0 - world.nightFactor * 0.72);
  world.updateWaterReflection(renderer, scene, camera, settings.quality, isMobileMode());
  hdr.render();
};

const clock = new THREE.Clock(); let autoSaveT = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05); const t = clock.elapsedTime;
  if (openModalId === 'modalChar') { updateCamera(dt); hdr.setMotionBlurVec(0, 0); hdr.render(); return; }
  if (!inGame || paused || openModalId) return;
  if (settings.timeMode === 'auto') timeT = (timeT + dt / 240) % 1;
  let wMode = settings.weatherMode;
  if (wMode === 'auto') { weatherAutoT -= dt; if (weatherAutoT <= 0) { weatherAutoT = 38 + Math.random() * 32; curWeatherIdx = (curWeatherIdx + 1) % WEATHER_MODES.length; } wMode = WEATHER_MODES[curWeatherIdx]; }
  const flash = world.applyEnvironment(dt, t, player.pos, timeT, wMode, () => Sfx.thunder());
  $('lightningFlash').style.opacity = flash > 0 ? String(flash * 0.42) : '0';

  if (!photoMode) {
    updatePlayer(dt);
    updateEnemiesAndMissions(dt);
    if ($('dialogue').style.display === 'block') { dlgTimer -= dt; if (dlgTimer <= 0) nextDialogueLine(); }
    if (alertTimer > 0) { alertTimer -= dt; if (alertTimer <= 0) alertPos = null; }
    autoSaveT += dt; if (autoSaveT > 25) { autoSaveT = 0; saveSlot(0, buildSaveData()); }
    if (player.hp <= 0) openModal('modalDead');
    updateHUD(dt);
  }
  cityAI.update(dt, player.pos, world, alertPos);
  drLin.animate(dt, { speed: 0 });
  if (om8.group.visible) {
    om8.ring.rotation.z += dt * 1.4;
    const omTgt = new THREE.Vector3(player.pos.x + Math.cos(camYaw) * 1.15, player.pos.y + 2.35 + Math.sin(t * 2.4) * 0.12, player.pos.z - Math.sin(camYaw) * 1.15);
    const [omx, omz] = collideXZ(omTgt.x, omTgt.z, 0.45, { isCamera: true });
    om8.group.position.lerp(new THREE.Vector3(omx, Math.max(omTgt.y, terrainHeight(omx, omz) + 1.2), omz), Math.min(1, dt * 4));
    om8.group.lookAt(player.pos.x - Math.sin(camYaw) * 10, player.pos.y + 1.6, player.pos.z - Math.cos(camYaw) * 10);
  }

  for (let i = grenades.length - 1; i >= 0; i--) {
    const gr = grenades[i]; gr.t -= dt; gr.v.y -= 18 * dt; gr.mesh.position.addScaledVector(gr.v, dt);
    const gy = safeGroundY(gr.mesh.position.x, gr.mesh.position.z) + 0.18;
    if (gr.mesh.position.y < gy) { gr.mesh.position.y = gy; gr.v.y = Math.abs(gr.v.y) * 0.35; gr.v.x *= 0.65; gr.v.z *= 0.65; }
    if (gr.t <= 0) {
      const blastR = 14 * (hasSkill('t_emp1') ? 1.35 : 1);
      spawnShockwave(gr.mesh.position, 0xff922b, blastR, 0.55); spawnSparkBurst(gr.mesh.position, 0xffaa33, 28); Sfx.explosion();
      enemies.forEach((e) => { if (!e.dead && e.group.position.distanceTo(gr.mesh.position) < blastR) { e.hp -= 220; showDmgNum(e.group.position, 'BOOM -220!', 'crit'); if (e.hp <= 0) killEnemy(e); } });
      scene.remove(gr.mesh); grenades.splice(i, 1);
    }
  }
  // Spatial water (river + ponds + coastal ocean), passing traffic engine hum & nearby zombies!
  let wDist = Math.min(riverDist(player.pos.x, player.pos.z), pondDist(player.pos.x, player.pos.z));
  if (activeWorld.id === 'monsoon' || activeWorld.id === 'voidrift') wDist = Math.min(wDist, Math.max(0, (player.pos.y - WATER_Y) * 8));
  const waterNear = activeWorld.id === 'astraia' || activeWorld.lava ? 0 : clamp(1 - wDist / 85, 0, 1);
  let nearestCarNear = 0, nearestCarSpeed = 0;
  for (const tc of cityAI.traffic) {
    const d = Math.hypot(tc.pos.x - player.pos.x, tc.pos.z - player.pos.z);
    if (d < 65) {
      const n = clamp(1 - d / 65, 0, 1);
      if (n > nearestCarNear) { nearestCarNear = n; nearestCarSpeed = Math.abs(tc.curSpeed || 0); }
    }
  }
  let zombieNear = 0;
  for (const e of enemies) {
    if (e.dead || e.kind === 'sentinel') continue;
    const d = e.group.position.distanceTo(player.pos);
    if (d < 40) zombieNear = Math.max(zombieNear, 1 - d / 40);
  }
  Sfx.updateAmbience({
    rainIntensity: world.rainIntensity, altitude: player.pos.y, riverNear: waterNear,
    driving: !!inVehicle, rpm: inVehicle ? inVehicle.rpm : 0, speed: inVehicle ? inVehicle.speed : 0, drifting: inVehicle ? inVehicle.drifting : false,
    nearestCarNear, nearestCarSpeed, biomeId: activeWorld.id, isNight: world.nightFactor > 0.5, zombieNear,
  });
  for (let i = tracers.length - 1; i >= 0; i--) { tracers[i].life -= dt; if (tracers[i].life <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); } }
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.userData.life -= dt; s.position.addScaledVector(s.userData.v, dt); s.userData.v.y -= 14 * dt; s.material.opacity = Math.max(0, s.userData.life * 2); if (s.userData.life <= 0) { scene.remove(s); s.material.dispose(); sparks.splice(i, 1); } }
  for (let i = bloodPools.length - 1; i >= 0; i--) { const bp = bloodPools[i]; bp.life -= dt; if (bp.life < 4) bp.mesh.material.opacity = Math.max(0, (bp.life / 4) * 0.78); if (bp.life <= 0) { scene.remove(bp.mesh); bp.mesh.geometry.dispose(); bp.mesh.material.dispose(); bloodPools.splice(i, 1); } }
  for (let i = shockwaves.length - 1; i >= 0; i--) { const sw = shockwaves[i]; sw.t += dt; const u = sw.t / sw.dur; sw.mesh.scale.setScalar(1 + u * sw.maxRadius); sw.mesh.material.opacity = (1 - u) * 0.85; if (u >= 1) { scene.remove(sw.mesh); sw.mesh.geometry.dispose(); sw.mesh.material.dispose(); shockwaves.splice(i, 1); } }
  for (let i = enemyBolts.length - 1; i >= 0; i--) {
    const eb = enemyBolts[i]; eb.life -= dt; eb.mesh.position.addScaledVector(eb.dir, 26 * dt);
    if (eb.mesh.position.distanceTo(player.pos.clone().add(new THREE.Vector3(0, 1.2, 0))) < 1.35) { damagePlayer(eb.dmg || 9); scene.remove(eb.mesh); enemyBolts.splice(i, 1); continue; }
    if (eb.life <= 0) { scene.remove(eb.mesh); enemyBolts.splice(i, 1); }
  }
  updateCamera(dt);
  // Compute subtle camera-velocity directional motion blur vector (zero smear when standing still!)
  const dyaw = wrapAngle(camYaw - prevCamYaw);
  const dpitch = camPitch - prevCamPitch;
  prevCamYaw = camYaw; prevCamPitch = camPitch;
  const spdBlur = inVehicle ? clamp(Math.abs(inVehicle.speed) / 80, 0, 0.008) : 0;
  hdr.setMotionBlurVec(clamp(dyaw * 0.25, -0.015, 0.015), clamp(-dpitch * 0.22 + spdBlur, -0.015, 0.015));
  renderFrame();
  const wt = document.getElementById('waterTint'); if (wt) wt.style.display = (!inVehicle && !openModalId && camera.position.y < WATER_Y - 0.02) ? 'block' : 'none';
}

// Instant QA inspection hooks bypass loading/login cleanly!
const qa = new URLSearchParams(location.search).get('qa');
relocateVehiclesToWorld();
mapSys.renderMinimap({ playerPos: player.pos, camYaw, vehicles, traffic: cityAI.traffic, shards: world.shards, enemies, missionTarget: getActiveTarget() });
let qaFreeze = false;
const qaPrep = () => { $('dialogue').style.display = 'none'; $('banner').style.opacity = '0'; $('lbTop').style.height = '0'; $('lbBot').style.height = '0'; };
if (qa) {
  $('loadingScreen').style.display = 'none'; $('loginScreen').style.display = 'none';
  if (qa === 'menu') { $('menu').style.display = 'flex'; qaFreeze = true; }
  else if (qa === 'login') { $('loginScreen').style.display = 'flex'; qaFreeze = true; }
  else if (qa === 'loading') { $('loadingScreen').style.display = 'flex'; $('loadBarFill').style.width = '72%'; $('loadStatus').textContent = 'Loading 10 biome worlds... 72%'; qaFreeze = true; }
  else if (qa === 'char') { startSession(true); qaPrep(); openModal('modalChar'); updateCamera(0.1); hdr.render(); }
  else if (qa === 'store') { startSession(true); $('dialogue').style.display = 'none'; qaFreeze = true; openModal('modalStore'); }
  else if (qa === 'map_valley') { startSession(true); qaFreeze = true; openModal('modalMap'); }
  else if (qa === 'map_canyon') { startSession(true); travelToWorld('canyon', true); qaFreeze = true; openModal('modalMap'); }
  else if (qa === 'map_monsoon') { startSession(true); travelToWorld('monsoon', true); qaFreeze = true; openModal('modalMap'); }
  else if (qa === 'map_verdant') { startSession(true); travelToWorld('verdant', true); qaFreeze = true; openModal('modalMap'); }
  else if (qa === 'map_caldera') { startSession(true); travelToWorld('caldera', true); qaFreeze = true; openModal('modalMap'); }
  else if (qa === 'map_neon') { startSession(true); travelToWorld('neon', true); qaFreeze = true; openModal('modalMap'); }
  else if (qa === 'vista') { startSession(true); qaPrep(); settings.timeMode = 'morning'; timeT = 0.42; player.pos.set(-10, safeGroundY(-10, 260), 260); camYaw = 0.08; camPitch = -0.09; world.applyEnvironment(0.1, 1, player.pos, 0.42, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'cabin') { startSession(true); qaPrep(); settings.timeMode = 'morning'; timeT = 0.44; player.pos.set(-28, safeGroundY(-28, 246), 246); camYaw = 0.2; camPitch = 0.02; world.applyEnvironment(0.1, 1, player.pos, 0.44, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'verdant') { startSession(true); qaPrep(); travelToWorld('verdant', true); settings.timeMode = 'morning'; timeT = 0.42; player.pos.set(-235, safeGroundY(-235, 392), 392); camYaw = -0.62; camPitch = -0.10; world.applyEnvironment(0.1, 1, player.pos, 0.42, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'canyon') { startSession(true); qaPrep(); travelToWorld('canyon', true); settings.timeMode = 'afternoon'; timeT = 0.54; world.applyEnvironment(0.1, 1, player.pos, 0.54, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'frostpeak') { startSession(true); qaPrep(); travelToWorld('frostpeak', true); settings.timeMode = 'morning'; timeT = 0.38; world.applyEnvironment(0.1, 1, player.pos, 0.38, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'night') { startSession(true); qaPrep(); settings.timeMode = 'night'; timeT = 0.02; player.pos.set(0, safeGroundY(0, -295), -295); camYaw = 0; camPitch = 0.04; world.applyEnvironment(0.1, 1, player.pos, 0.02, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'mobile') { setPlatform('mobile'); startSession(true); qaPrep(); settings.timeMode = 'morning'; timeT = 0.44; player.pos.set(-10, safeGroundY(-10, 260), 260); camYaw = 0.08; camPitch = -0.08; world.applyEnvironment(0.1, 1, player.pos, 0.44, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'mobile_veh') { setPlatform('mobile'); startSession(true); qaPrep(); settings.timeMode = 'afternoon'; timeT = 0.52; const v0 = vehicles[0]; player.pos.set(v0.pos.x + 3.2, safeGroundY(v0.pos.x + 3.2, v0.pos.z + 1.4), v0.pos.z + 1.4); camYaw = 0.85; camPitch = -0.08; world.applyEnvironment(0.1, 1, player.pos, 0.52, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'mobile_hijack') { setPlatform('mobile'); startSession(true); qaPrep(); settings.timeMode = 'afternoon'; timeT = 0.52; const tc = cityAI.traffic[0]; if (tc) { tc.curSpeed = 0; player.pos.set(tc.pos.x + 3.2, safeGroundY(tc.pos.x + 3.2, tc.pos.z + 1.2), tc.pos.z + 1.2); camYaw = 0.9; camPitch = -0.06; } world.applyEnvironment(0.1, 1, player.pos, 0.52, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'mobile_drive') { setPlatform('mobile'); startSession(true); qaPrep(); settings.timeMode = 'afternoon'; timeT = 0.52; const v0 = vehicles[0]; player.pos.set(v0.pos.x, v0.pos.y, v0.pos.z); toggleVehicle(); world.applyEnvironment(0.1, 1, player.pos, 0.52, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'bridge') { setPlatform('mobile'); startSession(true); qaPrep(); settings.timeMode = 'morning'; timeT = 0.45; player.pos.set(27.8, safeGroundY(27.8, 92), 92); camYaw = 0.04; camPitch = -0.08; world.applyEnvironment(0.1, 1, player.pos, 0.45, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'water') { setPlatform('mobile'); startSession(true); qaPrep(); settings.timeMode = 'morning'; timeT = 0.46; player.pos.set(-340, WATER_Y - 0.65, 240); player.speed = 0; player.onGround = false; camYaw = 0.4; camPitch = -0.10; hero.animate(0.1, { speed: 0, swim: true }); world.applyEnvironment(0.1, 1, player.pos, 0.46, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'extreme') { startSession(true); qaPrep(); applyQuality('extreme'); settings.timeMode = 'morning'; timeT = 0.44; player.pos.set(-10, safeGroundY(-10, 260), 260); camYaw = 0.08; camPitch = -0.08; world.applyEnvironment(0.1, 1, player.pos, 0.44, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
  else if (qa === 'city') { startSession(true); qaPrep(); settings.timeMode = 'sunset'; timeT = 0.72; player.pos.set(0, safeGroundY(0, -295), -295); camYaw = 0; camPitch = 0.02; world.applyEnvironment(0.1, 1, player.pos, 0.72, 'sunny'); updateCamera(1); updateHUD(0.1); renderFrame(); }
} else {
  startLoadingSequence();
}
if (!qaFreeze) loop();
