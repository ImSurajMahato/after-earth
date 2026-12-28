/* SURVIVOR SPARK — Single Source of Truth for EXPANDED 3200x3200m World + 10 Distinct Biome Heightmaps!
   Switching worlds calls setActiveWorldBiome(wCfg), physically transforming mountains, mesas, ocean coasts,
   volcano caldera cones, Mars/Lunar impact craters, jungle lakes, cyber canals, and void monolith islands! */

import { clamp, smoothstep, lerp, fbm2, distToSegmentSq } from './util.js';

export const WATER_Y = 1.6;
export const CITY_Y = 6.0;
export const CITADEL_Y = 11.5;
export const CITADEL_CENTER = { x: 0, z: -158 };
export const OVERLOOK_POS = { x: -10, z: 204 };
export const BASE_ORIGIN = { x: -24, z: 222 }; // Visible 3D Player Base Outpost ridge!
export const WORLD_LIMIT = 1480; // Vastly expanded 3200x3200m terrain!

let activeBiome = { biomeType: 'valley', seed: 11 };
export function setActiveWorldBiome(wCfg) {
  if (wCfg) activeBiome = { biomeType: wCfg.biomeType || 'valley', seed: wCfg.seed || 11 };
}
export function getActiveBiome() { return activeBiome; }

/* Curved river centerline for Valley / Canyon / Jungle worlds */
const MAIN_RIVER = [
  [-680, 22], [-460, 46], [-250, 72], [-152, 86], [-88, 92], [-30, 96], [25, 92],
  [84, 72], [132, 26], [148, -36], [132, -110], [92, -172], [22, -214], [-58, -216],
  [-130, -180], [-168, -112], [-162, -28], [-130, 48],
];
const WEST_BRANCH = [[-162, -28], [-220, -40], [-340, -68], [-520, -100], [-740, -135]];

/* Expanded Road Network Graph (City 3x3 + Inner Bridges + Outer Highway Loop + Far Scenic Spurs!) */
export const ROAD_NODES = {
  ov0: { x: 18,  z: 224, y: 31.0, kind: 'mountain' },
  ov1: { x: 48,  z: 206, y: 23.5, kind: 'mountain' },
  ov2: { x: 64,  z: 182, y: 15.5, kind: 'mountain' },
  ov3: { x: 44,  z: 158, y: 9.8,  kind: 'mountain' },
  ov4: { x: 0,   z: 140, y: 6.0,  kind: 'city' },
  sbN: { x: 0,   z: 32,  y: 6.0,  kind: 'city' },
  wS:  { x: -64, z: 32,  y: 6.0,  kind: 'city' },
  eS:  { x: 64,  z: 32,  y: 6.0,  kind: 'city' },
  wM:  { x: -64, z: -24, y: 6.0,  kind: 'city' },
  cM:  { x: 0,   z: -24, y: 6.0,  kind: 'city' },
  eM:  { x: 64,  z: -24, y: 6.0,  kind: 'city' },
  wN:  { x: -64, z: -80, y: 6.0,  kind: 'city' },
  cN:  { x: 0,   z: -80, y: 6.0,  kind: 'city' },
  eN:  { x: 64,  z: -80, y: 6.0,  kind: 'city' },
  citS: { x: 0,   z: -116, y: CITADEL_Y - 1.8, kind: 'bridge' },
  citL: { x: -46, z: -136, y: CITADEL_Y - 0.5, kind: 'citadel' },
  citR: { x: 46,  z: -136, y: CITADEL_Y - 0.5, kind: 'citadel' },
  citN: { x: 0,   z: -196, y: CITADEL_Y - 0.5, kind: 'citadel' },
  wbE: { x: -94,  z: -24, y: 6.0, kind: 'bridge' },
  wbW: { x: -196, z: -24, y: 7.5, kind: 'park' },
  wpN: { x: -214, z: 18,  y: 9.2, kind: 'park' },

  // Expanded Highway Loop (much wider!)
  hwE1: { x: 210,  z: 32,   y: 9.0,  kind: 'highway' },
  hwE2: { x: 290,  z: -90,  y: 11.5, kind: 'highway' },
  hwN1: { x: 210,  z: -340, y: 12.0, kind: 'highway' },
  hwN2: { x: -210, z: -340, y: 12.5, kind: 'highway' },
  hwW1: { x: -330, z: -130, y: 13.0, kind: 'highway' },
  hwS1: { x: -250, z: 210,  y: 22.0, kind: 'highway' },
  hwS2: { x: -95,  z: 270,  y: 28.5, kind: 'highway' },
};

export const ROAD_EDGES = [
  { a: 'ov0', b: 'ov1', w: 9.5, bridge: false, curb: false },
  { a: 'ov1', b: 'ov2', w: 9.5, bridge: false, curb: false },
  { a: 'ov2', b: 'ov3', w: 9.5, bridge: false, curb: false },
  { a: 'ov3', b: 'ov4', w: 9.5, bridge: false, curb: false },
  { a: 'ov4', b: 'sbN', w: 12.0, bridge: true,  curb: true, label: 'South Arch Bridge' },
  { a: 'wS',  b: 'sbN', w: 12.0, bridge: false, curb: true },
  { a: 'sbN', b: 'eS',  w: 12.0, bridge: false, curb: true },
  { a: 'wM',  b: 'cM',  w: 12.0, bridge: false, curb: true },
  { a: 'cM',  b: 'eM',  w: 12.0, bridge: false, curb: true },
  { a: 'wN',  b: 'cN',  w: 12.0, bridge: false, curb: true },
  { a: 'cN',  b: 'eN',  w: 12.0, bridge: false, curb: true },
  { a: 'wS',  b: 'wM',  w: 12.0, bridge: false, curb: true },
  { a: 'wM',  b: 'wN',  w: 12.0, bridge: false, curb: true },
  { a: 'sbN', b: 'cM',  w: 13.5, bridge: false, curb: true },
  { a: 'cM',  b: 'cN',  w: 13.5, bridge: false, curb: true },
  { a: 'eS',  b: 'eM',  w: 12.0, bridge: false, curb: true },
  { a: 'eM',  b: 'eN',  w: 12.0, bridge: false, curb: true },
  { a: 'cN',  b: 'citS',w: 12.0, bridge: true,  curb: true, label: 'Citadel Causeway' },
  { a: 'wM',  b: 'wbE', w: 11.0, bridge: false, curb: true },
  { a: 'wbE', b: 'wbW', w: 11.0, bridge: true,  curb: true, label: 'West Cascade Bridge' },
  { a: 'wbW', b: 'wpN', w: 8.5,  bridge: false, curb: false },
  { a: 'eS',  b: 'hwE1',w: 11.0, bridge: true,  curb: false },
  { a: 'hwE1',b: 'hwE2',w: 11.0, bridge: false, curb: false },
  { a: 'hwE2',b: 'hwN1',w: 11.0, bridge: false, curb: false },
  { a: 'hwN1',b: 'hwN2',w: 11.0, bridge: false, curb: false },
  { a: 'hwN2',b: 'hwW1',w: 11.0, bridge: false, curb: false },
  { a: 'hwW1',b: 'wbW', w: 10.5, bridge: true,  curb: false },
  { a: 'wpN', b: 'hwS1',w: 10.0, bridge: true,  curb: false },
  { a: 'hwS1',b: 'hwS2',w: 10.0, bridge: false, curb: false },
  { a: 'hwS2',b: 'ov0', w: 10.0, bridge: false, curb: false },
];

export const ROAD_ADJ = {};
for (const k of Object.keys(ROAD_NODES)) ROAD_ADJ[k] = [];
for (const e of ROAD_EDGES) { ROAD_ADJ[e.a].push(e.b); ROAD_ADJ[e.b].push(e.a); }
ROAD_ADJ.citS.push('citL', 'citR');
ROAD_ADJ.citL = ['citS', 'citN'];
ROAD_ADJ.citR = ['citS', 'citN'];
ROAD_ADJ.citN = ['citL', 'citR'];

export const TRAFFIC_LOOPS = [
  ['sbN', 'eS', 'eM', 'eN', 'cN', 'wN', 'wM', 'wS'],
  ['cM', 'eM', 'eS', 'sbN'],
  ['wM', 'cM', 'cN', 'wN'],
  ['sbN', 'cM', 'cN', 'eN', 'eM', 'eS'],
];
export const INTERSECTIONS = ['sbN', 'cM', 'cN', 'wM', 'eM'];

export const WATERFALLS = [
  { x: -138, z: 36,  topY: 46, botY: WATER_Y, width: 24, rotY: 0.72 },
  { x: -190, z: -84, topY: 54, botY: WATER_Y, width: 28, rotY: 1.48 },
  { x: 162,  z: -24, topY: 48, botY: WATER_Y, width: 22, rotY: -1.55 },
  { x: 112,  z: -192,topY: 52, botY: WATER_Y, width: 26, rotY: -2.45 },
  { x: -248, z: 96,  topY: 58, botY: WATER_Y, width: 32, rotY: 0.45 },
  { x: 206,  z: 102, topY: 44, botY: WATER_Y, width: 22, rotY: -0.95 },
];

export const POIS = [
  { id: 'overlook', name: 'Overlook Base',       type: 'vista',    x: -10,  z: 204, desc: 'Your upgradable outpost base & ATLAS X4 pullout.' },
  { id: 'bridge',   name: 'South Arch Bridge',   type: 'landmark', x: 0,    z: 86,  desc: 'Steel span crossing the canyon channel.' },
  { id: 'plaza',    name: 'Vanguard Plaza',      type: 'shop',     x: -32,  z: 4,   desc: 'Downtown towers, café terrace & APEX GT-R.' },
  { id: 'garage',   name: 'Meridian Auto Garage',type: 'garage',   x: 32,   z: 4,   desc: 'Repair, repaint & swap your vehicles [E/G].' },
  { id: 'petrol',   name: 'Helios Fuel Station', type: 'fuel',     x: 32,   z: -52, desc: 'Refuel & boost recharge canopy.' },
  { id: 'clinic',   name: 'Aegis Medical Clinic',type: 'clinic',   x: -32,  z: -52, desc: 'Emergency trauma bay — full heal [E].' },
  { id: 'citadel',  name: 'Research Citadel',    type: 'mission',  x: 0,    z: -148,desc: 'Command spire & underground tunnel portal [E].' },
  { id: 'westpark', name: 'West Cascade Park',   type: 'vista',    x: -196, z: -24, desc: 'Living forest camp & hidden cave overlook.' },
  { id: 'eastloop', name: 'East Highway Depot',  type: 'landmark', x: 290,  z: -90, desc: 'Outer highway cargo & rescue sector.' },
  { id: 'northhw',  name: 'North Alpine Pass',   type: 'vista',    x: 0,    z: -340,desc: 'High perimeter pass & secret lab ridge.' },
  { id: 'westcamp', name: 'Canyon Outpost',      type: 'shop',     x: -250, z: 210, desc: 'South-west highway ridge & ambush zone.' },
];

export function riverDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < MAIN_RIVER.length - 1; i++) {
    const a = MAIN_RIVER[i], b = MAIN_RIVER[i + 1];
    const r = distToSegmentSq(x, z, a[0], a[1], b[0], b[1]);
    if (r.d2 < best) best = r.d2;
  }
  for (let i = 0; i < WEST_BRANCH.length - 1; i++) {
    const a = WEST_BRANCH[i], b = WEST_BRANCH[i + 1];
    const r = distToSegmentSq(x, z, a[0], a[1], b[0], b[1]);
    if (r.d2 < best) best = r.d2;
  }
  return Math.sqrt(best);
}

/* Helper for distinct multi-scale impact craters (Mars & Moon maps!) */
function craterField(x, z, seed) {
  const spots = [
    [-260, -240, 120, 26], [340, 180, 150, 32], [-420, 140, 130, 28],
    [220, -480, 165, 34], [-180, 440, 140, 24], [520, -180, 180, 38],
    [-580, -340, 195, 36], [90, 560, 160, 26], [420, 440, 155, 29],
  ];
  let dh = 0;
  for (let i = 0; i < spots.length; i++) {
    const [cx, cz, rad, dep] = spots[i];
    const ox = Math.sin(seed * (i + 1)) * 75, oz = Math.cos(seed * (i + 2)) * 75;
    const d = Math.hypot(x - (cx + ox), z - (cz + oz));
    if (d < rad * 1.45) {
      const u = d / rad;
      if (u < 0.85) dh -= dep * Math.cos((u / 0.85) * Math.PI * 0.5) ** 2;
      const rim = Math.exp(-((u - 1.0) ** 2) / 0.045);
      dh += rim * dep * 0.65;
    }
  }
  return dh;
}

/* TRULY DISTINCT Terrain Height Generator per World Biome! */
export function naturalTerrainHeight(x, z) {
  const bt = activeBiome.biomeType;
  const sd = activeBiome.seed;
  const n1 = fbm2(x * 0.0038 + sd, z * 0.0038 + sd * 0.7, 4);
  const n2 = fbm2(x * 0.012 + sd * 0.3, z * 0.012 + 19.2, 3);
  const n3 = fbm2(x * 0.036, z * 0.036, 2);
  const dCenter = Math.hypot(x, z * 0.92);
  let h = 11.0;

  if (bt === 'canyon_mesa') {
    // Stepped flat-topped red rock mesas + deep carved desert badlands!
    const raw = (n1 - 0.38) * 115;
    const terrace = Math.floor(raw / 22) * 22 + smoothstep(0.3, 0.7, ((raw % 22) + 22) % 22 / 22) * 22;
    h = 8 + terrace + (n2 - 0.5) * 9 + smoothstep(520, 1200, dCenter) * 75;
  } else if (bt === 'alpine_peaks') {
    // Dramatic steep jagged glacier mountain massif + central frozen basin!
    const ridge = 1 - Math.abs(fbm2(x * 0.0065 + sd, z * 0.0065 - 3, 4) * 2 - 1);
    const crag = 1 - Math.abs(fbm2(x * 0.02 + 2, z * 0.02 + 5, 3) * 2 - 1);
    h = 6 + Math.pow(ridge, 1.5) * 120 + crag * 28 + smoothstep(380, 1100, dCenter) * 145;
  } else if (bt === 'ocean_coast') {
    // Rugged harbor island dropping steeply into vast open stormy ocean!
    const coastMask = 1 - smoothstep(260, 480, dCenter + (n1 - 0.5) * 160);
    h = lerp(-8.5, 16 + (n1 - 0.4) * 32 + (n2 - 0.5) * 12, coastMask);
    // Remote outer archipelago rock islets!
    const islet = Math.exp(-((x - 560) ** 2 + (z + 240) ** 2) / (130 * 130)) * 46;
    const islet2 = Math.exp(-((x + 540) ** 2 + (z - 220) ** 2) / (150 * 150)) * 52;
    h = Math.max(h, islet + islet2 - 4);
  } else if (bt === 'jungle_ruins') {
    // Lush undulating jungle hills + sunken emerald crater lakes!
    const hills = 14 + (n1 - 0.45) * 48 + (n2 - 0.5) * 14 + smoothstep(480, 1150, dCenter) * 110;
    const lake1 = Math.exp(-((x - 240) ** 2 + (z + 180) ** 2) / (110 * 110)) * 22;
    const lake2 = Math.exp(-((x + 260) ** 2 + (z - 120) ** 2) / (95 * 95)) * 20;
    h = hills - lake1 - lake2;
  } else if (bt === 'volcanic_caldera') {
    // Ringed volcanic crater rim + fiery sunken molten lava moat!
    const ringDist = Math.abs(dCenter - 490);
    const cone = Math.exp(-(ringDist * ringDist) / (175 * 175)) * (138 + n2 * 52);
    const moat = Math.exp(-((dCenter - 260) ** 2) / (90 * 90)) * 18;
    h = 7 + cone - moat + (n1 - 0.5) * 24 + (n3 - 0.5) * 4;
  } else if (bt === 'mars_craters') {
    // Dust-swept Martian plains with deep sharp-rimmed impact craters!
    h = 12 + (n1 - 0.5) * 26 + (n2 - 0.5) * 10 + craterField(x, z, sd) + smoothstep(640, 1300, dCenter) * 90;
  } else if (bt === 'cyber_grid') {
    // Terraced angular megacity plateaus separated by sunken glowing grid canals!
    const gx = Math.abs(((x + 1500) % 180) - 90);
    const gz = Math.abs(((z + 1500) % 180) - 90);
    const canal = gx < 14 || gz < 14 ? 1 : 0;
    const blockH = 6 + (Math.floor(n1 * 4) * 12);
    h = canal && dCenter > 180 ? -3.5 : (dCenter > 220 ? blockH : 6);
    h += smoothstep(680, 1280, dCenter) * 95;
  } else if (bt === 'lunar_craters') {
    // Stark smooth moon maria pocked with dramatic overlapping craters!
    h = 10 + (n1 - 0.5) * 14 + craterField(x, z, sd) * 1.25 + smoothstep(620, 1280, dCenter) * 110;
  } else if (bt === 'void_islands') {
    // Dramatic stepped alien monolith plateaus rising out of deep bioluminescent void seas!
    const isl = Math.sin(x * 0.0085 + sd) * Math.cos(z * 0.0085 - sd);
    h = isl > 0.15 ? 16 + (n2 - 0.3) * 34 : -6.5 + n1 * 4;
    const rim = smoothstep(620, 1260, dCenter) * 140;
    h += rim;
  } else {
    // Classic Vanguard Valley: lush hills, river gorge & snow-capped peaks!
    h = 11.0 + (n1 - 0.5) * 20 + (n2 - 0.5) * 7 + (n3 - 0.5) * 2;
    const westWall = smoothstep(340, 460, -x) * (1 - smoothstep(300, 460, Math.abs(z)));
    const eastWall = smoothstep(320, 450, x) * (1 - smoothstep(320, 460, Math.abs(z)));
    h += westWall * (36 + n1 * 20) + eastWall * (32 + n1 * 20);
    const mtnRing = smoothstep(460, 1180, dCenter);
    const ridgeBase = 1.0 - Math.abs(fbm2(x * 0.007 + 2.4, z * 0.007 - 3.1, 4) * 2.0 - 1.0);
    const crag = 1.0 - Math.abs(fbm2(x * 0.02 + 6.1, z * 0.02 + 1.9, 3) * 2.0 - 1.0);
    h += mtnRing * (32 + Math.pow(ridgeBase, 1.8) * 195 + crag * 35);
  }

  // Keep central City Island plateau, Citadel deck & South Overlook Base solidly flat & aligned across ALL 10 worlds!
  const cityMaskX = 1 - smoothstep(78, 114, Math.abs(x));
  const cityMaskZ = (1 - smoothstep(42, 66, z)) * (1 - smoothstep(96, 120, -z));
  const cityMask = cityMaskX * Math.max(0, Math.min(1, cityMaskZ));
  h = lerp(h, CITY_Y - 0.08, cityMask);

  const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
  const citMask = 1 - smoothstep(38, 58, citD);
  h = lerp(h, CITADEL_Y - 0.6, citMask);

  const southRidge = smoothstep(154, 198, z) * (1 - smoothstep(260, 380, z));
  let ledgeH = 34.0 + (n2 - 0.5) * 2.5;
  const ovFlat = 1 - smoothstep(24, 52, Math.hypot(x + 12, z - 212));
  ledgeH = lerp(ledgeH, 34.0, ovFlat);
  const sideFrame = 1 - smoothstep(130, 250, Math.abs(x + 10));
  h = lerp(h, bt === 'valley' ? Math.max(h, ledgeH) : ledgeH, southRidge * sideFrame);
  // Keep forward sightline from Overlook down to South Arch Bridge unobstructed in every biome!
  const sightCone = (1 - smoothstep(22, 52, Math.abs(x + 4))) * smoothstep(36, 70, z) * (1 - smoothstep(192, 206, z));
  if (sightCone > 0) {
    const rampY = CITY_Y + 0.2 + smoothstep(138, 196, z) * 27.2;
    h = lerp(h, Math.min(h, rampY), sightCone);
  }
  h = lerp(h, 34.0, ovFlat);

  // Carve winding river gorge on river biomes
  if (bt === 'valley' || bt === 'canyon_mesa' || bt === 'jungle_ruins' || bt === 'alpine_peaks') {
    const rd = riverDist(x, z);
    const riverHalfW = bt === 'alpine_peaks' ? 38 : 29 + (x < -100 ? 6 : 0);
    const gorge = 1 - smoothstep(riverHalfW * 0.65, riverHalfW * 1.45, rd);
    if (gorge > 0 && cityMask < 0.75 && citMask < 0.75) {
      h = lerp(h, -3.4, gorge * (1 - Math.max(cityMask, citMask) * 0.95));
    }
  }

  // Smooth non-bridge road beds into the terrain
  for (const e of ROAD_EDGES) {
    if (e.bridge) continue;
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const dist = Math.sqrt(r.d2);
    if (dist < 18) h = lerp(h, lerp(na.y, nb.y, r.t) - 0.08, 1 - smoothstep(5.5, 17.5, dist));
  }
  return h;
}

export function terrainHeight(x, z) {
  let h = naturalTerrainHeight(x, z);
  const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
  if (citD < 49.5) h = Math.max(h, CITADEL_Y);
  for (const e of ROAD_EDGES) {
    if (!e.bridge) continue;
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const hw = e.w * 0.5 + 1.8;
    if (r.d2 <= hw * hw) h = Math.max(h, lerp(na.y, nb.y, r.t) + Math.sin(r.t * Math.PI) * 1.4);
  }
  return h;
}

export function isRoadSurface(x, z, margin = 0) {
  for (const e of ROAD_EDGES) {
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    if (r.d2 <= (e.w * 0.5 + margin) ** 2) return true;
  }
  const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
  return citD > 26 - margin && citD < 50 + margin;
}

export function isOnBridge(x, z) {
  for (const e of ROAD_EDGES) {
    if (!e.bridge) continue;
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    if (r.d2 <= (e.w * 0.5 + 2.2) ** 2) return true;
  }
  return false;
}

export function isInWater(x, z) {
  if (isOnBridge(x, z)) return false;
  if (Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z) < 51) return false;
  return naturalTerrainHeight(x, z) < WATER_Y - 0.15;
}

export function getRoadY(edge, t) {
  const na = ROAD_NODES[edge.a], nb = ROAD_NODES[edge.b];
  return lerp(na.y, nb.y, t) + (edge.bridge ? Math.sin(t * Math.PI) * 1.4 : 0);
}

export const CITY_BUILDINGS = [
  { id: 'clinic', x: -32, z: -52, w: 22, d: 18, h: 12, kind: 'clinic', label: 'AEGIS CLINIC' },
  { id: 'nw_twr', x: -42, z: -64, w: 12, d: 12, h: 38, kind: 'tower' },
  { id: 'nw_apt', x: -19, z: -67, w: 14, d: 12, h: 24, kind: 'residential' },
  { id: 'petrol', x: 32,  z: -52, w: 24, d: 16, h: 6.2, kind: 'petrol', label: 'HELIOS FUEL' },
  { id: 'ne_twr', x: 44,  z: -66, w: 15, d: 13, h: 46, kind: 'tower' },
  { id: 'ne_off', x: 20,  z: -68, w: 13, d: 11, h: 28, kind: 'glass' },
  { id: 'sw_sky1', x: -42, z: -4,  w: 18, d: 16, h: 52, kind: 'tower' },
  { id: 'sw_cafe', x: -21, z: -3,  w: 14, d: 12, h: 8.5, kind: 'cafe', label: 'SOLARIS CAFÉ' },
  { id: 'sw_mall', x: -36, z: 16,  w: 22, d: 10, h: 13, kind: 'mall' },
  { id: 'garage',  x: 32,  z: 4,   w: 20, d: 16, h: 9.0, kind: 'garage', label: 'MERIDIAN GARAGE' },
  { id: 'se_twr',  x: 44,  z: -10, w: 14, d: 12, h: 42, kind: 'glass' },
  { id: 'se_park', x: 20,  z: -10, w: 16, d: 11, h: 11, kind: 'parking' },
];
