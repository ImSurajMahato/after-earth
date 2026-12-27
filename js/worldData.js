/* AFTER EARTH — Single source of truth for terrain, river, roads, bridges, POIs, and building plots.
   Shared by world.js, vehicles.js, ai.js, missions.js, map.js, and game.js so every system aligns 100%. */

import { clamp, smoothstep, lerp, fbm2, distToSegmentSq } from './util.js';

export const WATER_Y = 1.6;
export const CITY_Y = 6.0;
export const CITADEL_Y = 11.5;
export const CITADEL_CENTER = { x: 0, z: -158 };
export const OVERLOOK_POS = { x: -10, z: 204 };
export const WORLD_LIMIT = 960;

/* Curved turquoise river centerline running west -> south canyon -> east -> north chasm */
export const RIVER_PTS = [
  [-560, 12],
  [-420, 44],
  [-280, 68],
  [-180, 82],
  [-120, 76],
  [-65, 92],
  [0, 96],
  [65, 86],
  [125, 52],
  [158, -10],
  [152, -92],
  [112, -162],
  [48, -225],
  [-48, -238],
  [-128, -206],
  [-185, -148],
  [-235, -75],
  [-340, -18],
  [-560, -30],
];

/* Faster lookup of river distance + width along piecewise segments */
const MAIN_RIVER = [
  [-560, 18],
  [-400, 42],
  [-250, 72],
  [-152, 86],
  [-88, 92],
  [-30, 96],
  [25, 92],
  [84, 72],
  [132, 26],
  [148, -36],
  [132, -110],
  [92, -172],
  [22, -214],
  [-58, -216],
  [-130, -180],
  [-168, -112],
  [-162, -28],
  [-130, 48],
];

const WEST_BRANCH = [
  [-162, -28],
  [-220, -40],
  [-320, -64],
  [-460, -90],
  [-580, -110],
];

/* Road network graph nodes (x, z, y) */
export const ROAD_NODES = {
  // Scenic Overlook Mountain Road starts east of spawn so hero stands cleanly on natural cliff rock!
  ov0: { x: 18,  z: 224, y: 31.0, kind: 'mountain' },
  ov1: { x: 48,  z: 206, y: 23.5, kind: 'mountain' },
  ov2: { x: 64,  z: 182, y: 15.5, kind: 'mountain' },
  ov3: { x: 44,  z: 158, y: 9.8,  kind: 'mountain' },
  ov4: { x: 0,   z: 140, y: 6.0,  kind: 'city' },

  // South Arch Bridge crossing river canyon
  sbN: { x: 0,   z: 32,  y: 6.0,  kind: 'city' },

  // City Grid (3x3 avenues at x = -64, 0, +64; z = 32, -24, -80)
  wS:  { x: -64, z: 32,  y: 6.0,  kind: 'city' },
  eS:  { x: 64,  z: 32,  y: 6.0,  kind: 'city' },

  wM:  { x: -64, z: -24, y: 6.0,  kind: 'city' },
  cM:  { x: 0,   z: -24, y: 6.0,  kind: 'city' },
  eM:  { x: 64,  z: -24, y: 6.0,  kind: 'city' },

  wN:  { x: -64, z: -80, y: 6.0,  kind: 'city' },
  cN:  { x: 0,   z: -80, y: 6.0,  kind: 'city' },
  eN:  { x: 64,  z: -80, y: 6.0,  kind: 'city' },

  // Research Citadel North Causeway & Outer Ring
  citS: { x: 0,   z: -116, y: CITADEL_Y - 1.8, kind: 'bridge' },
  citL: { x: -46, z: -136, y: CITADEL_Y - 0.5, kind: 'citadel' },
  citR: { x: 46,  z: -136, y: CITADEL_Y - 0.5, kind: 'citadel' },
  citN: { x: 0,   z: -196, y: CITADEL_Y - 0.5, kind: 'citadel' },

  // West Arch Bridge to Waterfall Overlook Park
  wbE: { x: -94,  z: -24, y: 6.0, kind: 'bridge' },
  wbW: { x: -196, z: -24, y: 7.5, kind: 'park' },
  wpN: { x: -214, z: 18,  y: 9.2, kind: 'park' },

  // Expanded Outer Highway Loop (massive open world!)
  hwE1: { x: 180,  z: 32,   y: 9.0,  kind: 'highway' },
  hwE2: { x: 250,  z: -80,  y: 11.5, kind: 'highway' },
  hwN1: { x: 180,  z: -290, y: 12.0, kind: 'highway' },
  hwN2: { x: -180, z: -290, y: 12.5, kind: 'highway' },
  hwW1: { x: -280, z: -120, y: 13.0, kind: 'highway' },
  hwS1: { x: -220, z: 185,  y: 22.0, kind: 'highway' },
  hwS2: { x: -90,  z: 245,  y: 27.5, kind: 'highway' },
};

/* Undirected segments for rendering + GPS pathfinding */
export const ROAD_EDGES = [
  { a: 'ov0', b: 'ov1', w: 9.5, bridge: false, curb: false },
  { a: 'ov1', b: 'ov2', w: 9.5, bridge: false, curb: false },
  { a: 'ov2', b: 'ov3', w: 9.5, bridge: false, curb: false },
  { a: 'ov3', b: 'ov4', w: 9.5, bridge: false, curb: false },
  { a: 'ov4', b: 'sbN', w: 12.0, bridge: true,  curb: true, label: 'South Arch Bridge' },

  // South Ave
  { a: 'wS',  b: 'sbN', w: 12.0, bridge: false, curb: true },
  { a: 'sbN', b: 'eS',  w: 12.0, bridge: false, curb: true },

  // Mid Ave
  { a: 'wM',  b: 'cM',  w: 12.0, bridge: false, curb: true },
  { a: 'cM',  b: 'eM',  w: 12.0, bridge: false, curb: true },

  // North Ave
  { a: 'wN',  b: 'cN',  w: 12.0, bridge: false, curb: true },
  { a: 'cN',  b: 'eN',  w: 12.0, bridge: false, curb: true },

  // West St
  { a: 'wS',  b: 'wM',  w: 12.0, bridge: false, curb: true },
  { a: 'wM',  b: 'wN',  w: 12.0, bridge: false, curb: true },

  // Main Blvd
  { a: 'sbN', b: 'cM',  w: 13.5, bridge: false, curb: true },
  { a: 'cM',  b: 'cN',  w: 13.5, bridge: false, curb: true },

  // East St
  { a: 'eS',  b: 'eM',  w: 12.0, bridge: false, curb: true },
  { a: 'eM',  b: 'eN',  w: 12.0, bridge: false, curb: true },

  // Citadel Causeway
  { a: 'cN',   b: 'citS', w: 12.0, bridge: true, curb: true, label: 'Citadel Causeway' },

  // West Waterfall Bridge
  { a: 'wM',  b: 'wbE', w: 11.0, bridge: false, curb: true },
  { a: 'wbE', b: 'wbW', w: 11.0, bridge: true,  curb: true, label: 'West Cascade Bridge' },
  { a: 'wbW', b: 'wpN', w: 8.5,  bridge: false, curb: false },

  // Expanded Highway Loop connecting outer sectors
  { a: 'eS',   b: 'hwE1', w: 11.0, bridge: true,  curb: false },
  { a: 'hwE1', b: 'hwE2', w: 11.0, bridge: false, curb: false },
  { a: 'hwE2', b: 'hwN1', w: 11.0, bridge: false, curb: false },
  { a: 'hwN1', b: 'hwN2', w: 11.0, bridge: false, curb: false },
  { a: 'hwN2', b: 'hwW1', w: 11.0, bridge: false, curb: false },
  { a: 'hwW1', b: 'wbW',  w: 10.5, bridge: true,  curb: false },
  { a: 'wpN',  b: 'hwS1', w: 10.0, bridge: true,  curb: false },
  { a: 'hwS1', b: 'hwS2', w: 10.0, bridge: false, curb: false },
  { a: 'hwS2', b: 'ov0',  w: 10.0, bridge: false, curb: false },
];

/* Build adjacency map for A* GPS */
export const ROAD_ADJ = {};
for (const k of Object.keys(ROAD_NODES)) ROAD_ADJ[k] = [];
for (const e of ROAD_EDGES) {
  ROAD_ADJ[e.a].push(e.b);
  ROAD_ADJ[e.b].push(e.a);
}
ROAD_ADJ.citS.push('citL', 'citR');
ROAD_ADJ.citL = ['citS', 'citN'];
ROAD_ADJ.citR = ['citS', 'citN'];
ROAD_ADJ.citN = ['citL', 'citR'];

/* Closed autonomous traffic loops (city grid right-hand lane driving) */
export const TRAFFIC_LOOPS = [
  ['sbN', 'eS', 'eM', 'eN', 'cN', 'wN', 'wM', 'wS'],
  ['cM', 'eM', 'eS', 'sbN'],
  ['wM', 'cM', 'cN', 'wN'],
  ['sbN', 'cM', 'cN', 'eN', 'eM', 'eS'],
];

/* Signalized intersections (city grid intersections) */
export const INTERSECTIONS = ['sbN', 'cM', 'cN', 'wM', 'eM'];

/* Waterfalls pouring from cliffs into canyon river */
export const WATERFALLS = [
  { x: -138, z: 36,  topY: 46, botY: WATER_Y, width: 24, rotY: 0.72 },
  { x: -190, z: -84, topY: 54, botY: WATER_Y, width: 28, rotY: 1.48 },
  { x: 162,  z: -24, topY: 48, botY: WATER_Y, width: 22, rotY: -1.55 },
  { x: 112,  z: -192,topY: 52, botY: WATER_Y, width: 26, rotY: -2.45 },
  { x: -248, z: 96,  topY: 58, botY: WATER_Y, width: 32, rotY: 0.45 },
  { x: 206,  z: 102, topY: 44, botY: WATER_Y, width: 22, rotY: -0.95 },
];

/* Points of Interest — every single one is real, navigable, and marked on Map + Compass */
export const POIS = [
  { id: 'overlook', name: 'Overlook Ridge',      type: 'vista',    x: -10,  z: 204, desc: 'Cliffside recon vantage & ATLAS X4 pullout.' },
  { id: 'bridge',   name: 'South Arch Bridge',   type: 'landmark', x: 0,    z: 86,  desc: 'Steel span crossing the turquoise canyon.' },
  { id: 'plaza',    name: 'Vanguard Plaza',      type: 'shop',     x: -32,  z: 4,   desc: 'Downtown towers, café terrace & APEX GT-R.' },
  { id: 'garage',   name: 'Meridian Auto Garage',type: 'garage',   x: 32,   z: 4,   desc: 'Repair, repaint & swap your vehicles [E/G].' },
  { id: 'petrol',   name: 'Helios Fuel Station', type: 'fuel',     x: 32,   z: -52, desc: 'Refuel & boost recharge canopy.' },
  { id: 'clinic',   name: 'Aegis Medical Clinic',type: 'clinic',   x: -32,  z: -52, desc: 'Emergency trauma bay — full heal [E].' },
  { id: 'citadel',  name: 'Research Facility',   type: 'mission',  x: 0,    z: -148,desc: 'Citadel lobby & lost signal core [E].' },
  { id: 'westpark', name: 'West Cascade Park',   type: 'vista',    x: -196, z: -24, desc: 'Scenic overlook beside the giant waterfalls.' },
  { id: 'eastloop', name: 'East Highway Depot',  type: 'landmark', x: 250,  z: -80, desc: 'Expanded outer highway cargo outpost.' },
  { id: 'northhw',  name: 'North Alpine Pass',   type: 'vista',    x: 0,    z: -290,desc: 'High mountain pass behind the Citadel.' },
  { id: 'westcamp', name: 'Canyon Outpost',      type: 'shop',     x: -220, z: 185, desc: 'South-west highway ridge & ambush zone.' },
];

/* Distance from point to river centerline */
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

/* Raw natural valley terrain height (before engineered roads/bridges) */
export function naturalTerrainHeight(x, z) {
  const n1 = fbm2(x * 0.0045 + 11.3, z * 0.0045 + 7.1, 4);
  const n2 = fbm2(x * 0.014 + 3.7, z * 0.014 + 19.2, 3);
  const n3 = fbm2(x * 0.04, z * 0.04, 2);

  // Gently rolling valley hills
  let h = 11.0 + (n1 - 0.5) * 16 + (n2 - 0.5) * 6 + (n3 - 0.5) * 1.8;

  // City district central island plateau at y = CITY_Y
  const cityMaskX = 1 - smoothstep(74, 108, Math.abs(x));
  const cityMaskZ = (1 - smoothstep(38, 60, z - 0)) * (1 - smoothstep(92, 114, -z));
  const cityMask = cityMaskX * Math.max(0, Math.min(1, cityMaskZ));
  h = lerp(h, CITY_Y - 0.08, cityMask);

  // Research Citadel terrace island at z = -158
  const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
  const citMask = 1 - smoothstep(36, 56, citD);
  h = lerp(h, CITADEL_Y - 0.6, citMask);

  // Dramatic South Cliff Overlook ledge plunging steeply right past z = 196 into the canyon!
  const southRidge = smoothstep(154, 198, z);
  let ledgeH = 34.0 + (n2 - 0.5) * 3.0;
  // Flat overlook vantage deck right where player spawns (-10, 204)
  const ovFlat = 1 - smoothstep(14, 30, Math.hypot(x + 10, z - 208));
  ledgeH = lerp(ledgeH, 34.0, ovFlat);
  // Higher craggy flanking ridges on far left/right of overlook
  const sideFrame = smoothstep(34, 125, Math.abs(x + 10));
  ledgeH += sideFrame * 18 * smoothstep(170, 230, z);
  h = lerp(h, Math.max(h, ledgeH), southRidge);

  // West Waterfall Park ledge
  const wpD = Math.hypot(x + 200, z + 18);
  h = lerp(h, 7.6, 1 - smoothstep(22, 42, wpD));

  // Flanking forested cliff walls east & west (pushed out wider for highway!)
  const westWall = smoothstep(320, 420, -x) * (1 - smoothstep(260, 400, Math.abs(z)));
  h += westWall * (32 + n1 * 18);
  const eastWall = smoothstep(300, 410, x) * (1 - smoothstep(280, 420, Math.abs(z)));
  h += eastWall * (28 + n1 * 18);

  // Sharp ridged alpine snow-capped mountain ring far out (expanded to 420..820!)
  const d = Math.hypot(x, z * 0.92);
  const mtnRing = smoothstep(420, 820, d);
  const ridgeBase = 1.0 - Math.abs(fbm2(x * 0.008 + 2.4, z * 0.008 - 3.1, 4) * 2.0 - 1.0);
  const crag = 1.0 - Math.abs(fbm2(x * 0.022 + 6.1, z * 0.022 + 1.9, 3) * 2.0 - 1.0);
  h += mtnRing * (28 + Math.pow(ridgeBase, 1.8) * 165 + crag * 30);

  // Iconic sharp jagged peaks in NW and NE framing Citadel & Moon
  const nwPeak = Math.exp(-((x + 360) ** 2 + (z + 520) ** 2) / (175 * 175)) * (155 + crag * 55);
  const nePeak = Math.exp(-((x - 410) ** 2 + (z + 560) ** 2) / (185 * 185)) * (135 + crag * 45);
  const farPeak = Math.exp(-((x + 20) ** 2 + (z + 650) ** 2) / (180 * 180)) * (115 + crag * 40);
  h += nwPeak + nePeak + farPeak;

  // Carve winding river gorge smoothly down below WATER_Y (1.6 m)
  const rd = riverDist(x, z);
  const riverHalfW = 28 + (x < -100 ? 6 : 0);
  const gorge = 1 - smoothstep(riverHalfW * 0.65, riverHalfW * 1.45, rd);
  if (gorge > 0 && cityMask < 0.75 && citMask < 0.75) {
    h = lerp(h, -3.2, gorge * (1 - Math.max(cityMask, citMask) * 0.95));
  }

  // Smooth non-bridge road beds into the terrain!
  for (const e of ROAD_EDGES) {
    if (e.bridge) continue;
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const dist = Math.sqrt(r.d2);
    if (dist < 18) {
      const roadY = lerp(na.y, nb.y, r.t);
      const blend = 1 - smoothstep(5.5, 17.5, dist);
      h = lerp(h, roadY - 0.08, blend);
    }
  }
  // West park access spur
  {
    const na = ROAD_NODES.wbW, nb = ROAD_NODES.wpN;
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const dist = Math.sqrt(r.d2);
    if (dist < 14) {
      h = lerp(h, lerp(na.y, nb.y, r.t) - 0.06, 1 - smoothstep(5, 14, dist));
    }
  }

  return h;
}

/* Walkable/drivable surface height including bridges & Citadel deck! */
export function terrainHeight(x, z) {
  let h = naturalTerrainHeight(x, z);

  // Research Citadel circular elevated deck + outer ring platform
  const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
  if (citD < 49.5) {
    h = Math.max(h, CITADEL_Y);
  } else if (citD < 56) {
    // subtle step ledge avoided by colliders except causeway
  }

  // Bridge decks (flat/arched drivable spans over river canyon!)
  for (const e of ROAD_EDGES) {
    if (!e.bridge) continue;
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const hw = e.w * 0.5 + 1.8;
    if (r.d2 <= hw * hw) {
      const arch = Math.sin(r.t * Math.PI) * 1.4;
      const deckY = lerp(na.y, nb.y, r.t) + arch;
      h = Math.max(h, deckY);
    }
  }
  return h;
}

/* Helper to check if point lies on paved road surface (for footsteps / wet reflections / tree exclusion) */
export function isRoadSurface(x, z, margin = 0) {
  for (const e of ROAD_EDGES) {
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const hw = e.w * 0.5 + margin;
    if (r.d2 <= hw * hw) return true;
  }
  const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
  if (citD > 26 - margin && citD < 50 + margin) return true;
  return false;
}

/* Check if player is on a bridge deck (used for concrete footsteps & keeping terrain clear) */
export function isOnBridge(x, z) {
  for (const e of ROAD_EDGES) {
    if (!e.bridge) continue;
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    if (r.d2 <= (e.w * 0.5 + 2.2) ** 2) return true;
  }
  return false;
}

/* Check if world position is inside the turquoise river water (not standing on bridge!) */
export function isInWater(x, z) {
  if (isOnBridge(x, z)) return false;
  const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
  if (citD < 51) return false;
  return naturalTerrainHeight(x, z) < WATER_Y - 0.15;
}

/* Compute exact bridge Y at fractional param t */
export function getRoadY(edge, t) {
  const na = ROAD_NODES[edge.a], nb = ROAD_NODES[edge.b];
  const arch = edge.bridge ? Math.sin(t * Math.PI) * 1.4 : 0;
  return lerp(na.y, nb.y, t) + arch;
}

/* City block architectural definitions — ensures colliders, geometry, minimap, and nav stay 100% synced */
export const CITY_BUILDINGS = [
  // NW Block: Aegis Medical Clinic + Residential High-Rise
  { id: 'clinic', x: -32, z: -52, w: 22, d: 18, h: 12, kind: 'clinic', label: 'AEGIS CLINIC' },
  { id: 'nw_twr', x: -42, z: -64, w: 12, d: 12, h: 38, kind: 'tower' },
  { id: 'nw_apt', x: -19, z: -67, w: 14, d: 12, h: 24, kind: 'residential' },

  // NE Block: Helios Petrol Station + Office Tower
  { id: 'petrol', x: 32,  z: -52, w: 24, d: 16, h: 6.2, kind: 'petrol', label: 'HELIOS FUEL' },
  { id: 'ne_twr', x: 44,  z: -66, w: 15, d: 13, h: 46, kind: 'tower' },
  { id: 'ne_off', x: 20,  z: -68, w: 13, d: 11, h: 28, kind: 'glass' },

  // SW Block: Vanguard Plaza Café + Downtown Glass Skyscrapers
  { id: 'sw_sky1', x: -42, z: -4,  w: 18, d: 16, h: 52, kind: 'tower' },
  { id: 'sw_cafe', x: -21, z: -3,  w: 14, d: 12, h: 8.5, kind: 'cafe', label: 'SOLARIS CAFÉ' },
  { id: 'sw_mall', x: -36, z: 16,  w: 22, d: 10, h: 13, kind: 'mall' },

  // SE Block: Meridian Auto Garage + Tech Tower + Parking Structure
  { id: 'garage',  x: 32,  z: 4,   w: 20, d: 16, h: 9.0, kind: 'garage', label: 'MERIDIAN GARAGE' },
  { id: 'se_twr',  x: 44,  z: -10, w: 14, d: 12, h: 42, kind: 'glass' },
  { id: 'se_park', x: 20,  z: -10, w: 16, d: 11, h: 11, kind: 'parking' },

  // Outer perimeter skyline (framing the valley view without obstructing roads!)
  { id: 'ow_1', x: -86, z: -56, w: 16, d: 18, h: 36, kind: 'glass' },
  { id: 'ow_2', x: -86, z: 6,   w: 16, d: 16, h: 26, kind: 'residential' },
  { id: 'oe_1', x: 88,  z: -56, w: 18, d: 18, h: 50, kind: 'tower' },
  { id: 'oe_2', x: 88,  z: 6,   w: 16, d: 16, h: 34, kind: 'glass' },
  { id: 'oe_3', x: 86,  z: -88, w: 14, d: 14, h: 29, kind: 'residential' },
  { id: 'ow_3', x: -86, z: -88, w: 14, d: 14, h: 32, kind: 'tower' },
];
