/* SURVIVOR SPARK v13 — 10 GENUINELY UNIQUE 4096×4096m Open-World Maps!
   Every single world has its OWN:
   - Terrain heightmap & river/ocean/lake/lava geometry
   - Road network, bridges, intersections & traffic loops
   - Architecture & compounds (log cabins, city skyscrapers, harbor piers, desert kasbahs,
     arctic stations, jungle temples, volcanic fortress, Mars domes, cyber grid, lunar pads, void islands)
   - Spawn point, vehicle parking spots, POIs, waterfalls, foliage style & mission anchors! */

import { clamp, smoothstep, lerp, fbm2, distToSegmentSq } from './util.js';

export const WATER_Y = 1.6;
export const CITY_Y = 6.0;
export const CITADEL_Y = 11.5;
export const WORLD_LIMIT = 1920; // Massive 4096×4096m PUBG / Free Fire scale terrain!

/* Mutable live world state (ES module live bindings stay synced across all imports!) */
export let CITADEL_CENTER = { x: 0, z: -560 };
export let OVERLOOK_POS = { x: -24, z: 245 };
export let BASE_ORIGIN = { x: -58, z: 258 };
export let PLAYER_SPAWN = { x: -24, z: 245, yaw: 0 };

export const ROAD_NODES = {};
export const ROAD_EDGES = [];
export const ROAD_ADJ = {};
export const TRAFFIC_LOOPS = [];
export const INTERSECTIONS = [];
export const WATERFALLS = [];
export const POIS = [];
export const CITY_BUILDINGS = [];
export const MAIN_RIVERS = []; // Array of polylines [[x,z], ...]
export const PONDS = [];       // Array of { x, z, r, depth }
export const VEHICLE_SPAWNS = []; // 3 hero vehicle spawns for active world
export const MISSION_ANCHORS = { checkpoints: [], crates: [], spawns: [], boss: { x: 0, z: -120 }, target: { x: 0, z: -120, r: 10 } };
export let ACTIVE_LAYOUT = null;

let activeBiome = { id: 'vanguard', biomeType: 'valley', seed: 11 };

/* ---- Reusable procedural road / graph helpers ---- */
function makeEdge(a, b, w = 11, bridge = false, curb = false, label = '') {
  return { a, b, w, bridge, curb, label };
}
function addRing(nodes, edges, ids, w = 11, bridgeSet = new Set(), curb = false) {
  for (let i = 0; i < ids.length; i++) {
    const a = ids[i], b = ids[(i + 1) % ids.length];
    edges.push(makeEdge(a, b, w, bridgeSet.has(a + '>' + b) || bridgeSet.has(b + '>' + a), curb));
  }
}

/* ==================== 10 COMPLETELY UNIQUE WORLD LAYOUTS ==================== */
function buildLayout(id) {
  const nodes = {}, edges = [], loops = [], inter = [], wfs = [], pois = [], bldgs = [], rivers = [], ponds = [];
  let spawn = { x: 0, z: 260, yaw: 0 };
  let baseOrigin = { x: -45, z: 270 };
  let citadelCenter = null; // Only worlds that actually have a Research Citadel!
  let hasCityDeck = null;   // { x, z, w, d, y } optional concrete plaza slab
  let foliageStyle = 'pine_forest'; // 'pine_forest' | 'autumn_alpine' | 'marsh_jungle' | 'desert' | 'coastal' | 'ash' | 'mars' | 'cyber' | 'lunar' | 'void'
  let mapSpan = 1350;
  let vehSpawns = [];
  let mAnchors = { checkpoints: [], crates: [], spawns: [], boss: { x: 0, z: 0 }, target: { x: 0, z: 0, r: 10 } };
  let flatPads = []; // [{ x, z, r, y }] flattened compounds so buildings NEVER float or bury!

  if (id === 'canyon') {
    /* RED CANYON BADLANDS: Figure-8 desert canyon highway, dry oasis river, 3 towering mesas, frontier compounds */
    foliageStyle = 'desert';
    mapSpan = 1400;
    rivers.push([[-950, 260], [-520, 210], [-210, 120], [80, 160], [340, 280], [640, 390], [1050, 320]]);
    ponds.push({ x: 350, z: 290, r: 78, depth: 6.5 });
    Object.assign(nodes, {
      sw: { x: -580, z: 460, y: 16, kind: 'highway' },
      sc: { x: -160, z: 540, y: 18, kind: 'highway' },
      se: { x: 340,  z: 490, y: 12, kind: 'highway' },
      oo: { x: 360,  z: 180, y: 8,  kind: 'city' },
      ce: { x: 640,  z: -60, y: 15, kind: 'highway' },
      ne: { x: 420,  z: -480, y: 20, kind: 'highway' },
      nc: { x: -40,  z: -320, y: 14, kind: 'city' },
      nw: { x: -520, z: -440, y: 22, kind: 'highway' },
      cw: { x: -640, z: -20, y: 18, kind: 'highway' },
      mid:{ x: -110, z: 40,  y: 12, kind: 'city' },
      br: { x: -240, z: 240, y: 12, kind: 'bridge' },
    });
    edges.push(
      makeEdge('sw', 'sc', 12), makeEdge('sc', 'se', 12), makeEdge('se', 'oo', 11, true, false, 'Oasis Crossing'),
      makeEdge('oo', 'ce', 12), makeEdge('ce', 'ne', 12), makeEdge('ne', 'nc', 12),
      makeEdge('nc', 'nw', 12), makeEdge('nw', 'cw', 12), makeEdge('cw', 'sw', 12),
      makeEdge('cw', 'mid', 11), makeEdge('mid', 'oo', 11), makeEdge('mid', 'nc', 11),
      makeEdge('mid', 'br', 12, true, false, 'Red Gorge Bridge'), makeEdge('br', 'sc', 12)
    );
    loops.push(['sw', 'sc', 'se', 'oo', 'mid', 'cw'], ['mid', 'nc', 'ne', 'ce', 'oo'], ['nc', 'nw', 'cw', 'mid']);
    inter.push('mid', 'oo', 'nc');
    flatPads.push(
      { x: -110, z: 40, r: 95, y: 12 }, { x: 360, z: 180, r: 90, y: 8 },
      { x: -40, z: -320, r: 95, y: 14 }, { x: -580, z: 460, r: 75, y: 16 },
      { x: 420, z: -480, r: 80, y: 20 }, { x: -520, z: -440, r: 78, y: 22 }
    );
    bldgs.push(
      { id: 'c_gar', x: -145, z: 15,  w: 22, d: 16, h: 9,  kind: 'garage', label: 'SCORPION GARAGE' },
      { id: 'c_pet', x: -75,  z: 70,  w: 24, d: 16, h: 6.2, kind: 'petrol', label: 'DUSTBOWL FUEL' },
      { id: 'c_out', x: -145, z: 72,  w: 16, d: 14, h: 11, kind: 'residential' },
      { id: 'c_cli', x: 325,  z: 145, w: 22, d: 16, h: 10, kind: 'clinic', label: 'OASIS CLINIC' },
      { id: 'c_caf', x: 400,  z: 150, w: 14, d: 12, h: 8,  kind: 'cafe', label: 'MIRAGE DINER' },
      { id: 'c_n1',  x: -85,  z: -340,w: 24, d: 18, h: 14, kind: 'warehouse' },
      { id: 'c_n2',  x: 10,   z: -355,w: 16, d: 14, h: 20, kind: 'watchtower' },
      { id: 'c_sw1', x: -560, z: 425, w: 18, d: 14, h: 7.5, kind: 'cabin', label: 'MESA SHACK' },
      { id: 'c_ne1', x: 455,  z: -510,w: 22, d: 14, h: 10, kind: 'warehouse' },
      { id: 'c_nw1', x: -555, z: -475,w: 18, d: 16, h: 14, kind: 'mall' }
    );
    pois.push(
      { id: 'c_start', name: 'Mesa Junction',   type: 'vista',    x: -580, z: 460, desc: 'South-west canyon overlook & bandit shack.' },
      { id: 'c_mid',   name: 'Dustbowl Hub',    type: 'garage',   x: -110, z: 40,  desc: 'Scorpion Garage & fuel depot crossroads.' },
      { id: 'c_oasis', name: 'Red Oasis',       type: 'clinic',   x: 360,  z: 180, desc: 'Desert spring, Mirage Diner & med clinic.' },
      { id: 'c_north', name: 'Sunstone Fort',   type: 'mission',  x: -40,  z: -320,desc: 'Fortified mesa compound & watchtower.' },
      { id: 'c_east',  name: 'Rattlesnake Pass',type: 'landmark', x: 640,  z: -60, desc: 'High canyon ridge highway.' },
      { id: 'c_ne',    name: 'Raider Depot',    type: 'shop',     x: 420,  z: -480,desc: 'Fuel supply warehouse beneath sandstone arches.' },
      { id: 'c_nw',    name: 'Canyon Outpost',  type: 'vista',    x: -520, z: -440,desc: 'Western mesa trading post.' },
      { id: 'c_br',    name: 'Red Gorge Bridge',type: 'landmark', x: -240, z: 240, desc: 'Steel truss bridge above dry river canyon.' }
    );
    spawn = { x: -555, z: 472, yaw: -2.2 };
    baseOrigin = { x: -610, z: 495 };
    vehSpawns = [
      { id: 'atlas', x: -545, z: 452, yaw: 1.4 },
      { id: 'apex', x: -120, z: 48, yaw: 1.57 },
      { id: 'strider', x: 350, z: 186, yaw: 0.4 },
    ];
    mAnchors = {
      checkpoints: [{ x: -240, z: 240 }, { x: -110, z: 40 }, { x: 360, z: 180 }, { x: -40, z: -320 }],
      crates: [{ x: -130, z: 50 }, { x: 372, z: 162 }, { x: -30, z: -310 }, { x: 430, z: -468 }],
      spawns: [{ x: -95, z: 22 }, { x: -128, z: 55 }, { x: 345, z: 196 }, { x: 378, z: 168 }, { x: -52, z: -305 }, { x: -28, z: -334 }],
      boss: { x: -40, z: -310 }, target: { x: -40, z: -310, r: 14 },
    };
  } else if (id === 'frostpeak') {
    /* FROSTPEAK TUNDRA: Glacial alpine creek (autumn timberline!), horseshoe snow pass, Nordic log lodges & ice lab */
    foliageStyle = 'autumn_alpine';
    mapSpan = 1400;
    rivers.push([[-980, -320], [-560, -140], [-220, 40], [10, 80], [260, -20], [580, -190], [980, -360]]);
    ponds.push({ x: -180, z: -260, r: 135, depth: 8.5 });
    Object.assign(nodes, {
      sw: { x: -560, z: 420, y: 18, kind: 'mountain' },
      s1: { x: -180, z: 360, y: 15, kind: 'mountain' },
      se: { x: 280,  z: 320, y: 14, kind: 'mountain' },
      ec: { x: 540,  z: 40,  y: 16, kind: 'highway' },
      ne: { x: 340,  z: -420, y: 20, kind: 'mountain' },
      nl: { x: -40,  z: -460, y: 14, kind: 'city' },
      nw: { x: -540, z: -380, y: 20, kind: 'mountain' },
      wc: { x: -480, z: 60,  y: 12, kind: 'city' },
      bc: { x: 30,   z: 50,  y: 10, kind: 'bridge' },
      lc: { x: -180, z: -120, y: 10, kind: 'bridge' },
    });
    edges.push(
      makeEdge('sw', 's1', 11), makeEdge('s1', 'se', 11), makeEdge('se', 'ec', 11),
      makeEdge('ec', 'ne', 11), makeEdge('ne', 'nl', 11), makeEdge('nl', 'nw', 11),
      makeEdge('nw', 'wc', 11), makeEdge('wc', 'sw', 11),
      makeEdge('s1', 'bc', 11, true, false, 'Glacier Creek Bridge'),
      makeEdge('bc', 'lc', 10, true, false, 'Ice Lake Span'), makeEdge('lc', 'nl', 10),
      makeEdge('wc', 'bc', 10), makeEdge('bc', 'ec', 10)
    );
    loops.push(['sw', 's1', 'bc', 'wc'], ['bc', 'ec', 'ne', 'nl', 'lc']);
    inter.push('bc', 'nl', 'wc');
    flatPads.push(
      { x: 280, z: 320, r: 80, y: 14 }, { x: -480, z: 60, r: 85, y: 12 },
      { x: -40, z: -460, r: 100, y: 14 }, { x: 340, z: -420, r: 78, y: 20 },
      { x: -560, z: 420, r: 75, y: 18 }, { x: 540, z: 40, r: 75, y: 16 }
    );
    bldgs.push(
      { id: 'f_log1', x: 245, z: 295, w: 16, d: 12, h: 7.5, kind: 'cabin', label: 'TIMBER LODGE' },
      { id: 'f_gar',  x: -515, z: 40, w: 22, d: 16, h: 9,  kind: 'garage', label: 'ALPINE GARAGE' },
      { id: 'f_pet',  x: -445, z: 92, w: 20, d: 14, h: 6.2, kind: 'petrol', label: 'FROST FUEL' },
      { id: 'f_lab',  x: -40, z: -505,w: 28, d: 18, h: 14, kind: 'clinic', label: 'ICE CORE LAB' },
      { id: 'f_twr',  x: -90, z: -475,w: 14, d: 14, h: 28, kind: 'watchtower' },
      { id: 'f_log2', x: 18,  z: -485,w: 16, d: 12, h: 7.5, kind: 'cabin', label: 'NORTH CABIN' },
      { id: 'f_wh',   x: 375, z: -445,w: 24, d: 16, h: 11, kind: 'warehouse' },
      { id: 'f_log3', x: -585, z: 445,w: 16, d: 12, h: 7.5, kind: 'cabin' },
      { id: 'f_caf',  x: 565, z: 10,  w: 15, d: 12, h: 8,  kind: 'cafe', label: 'SUMMIT CAFÉ' }
    );
    wfs.push({ x: -240, z: -420, topY: 56, botY: WATER_Y, width: 26, rotY: 0.35 });
    pois.push(
      { id: 'f_lodge', name: 'Timber Lodge',     type: 'vista',    x: 280,  z: 320, desc: 'Warm log cabin overlooking the autumn glacier creek.' },
      { id: 'f_br',    name: 'Glacier Creek',    type: 'landmark', x: 30,   z: 50,  desc: 'Scenic snow-fed stream & boulder bridge.' },
      { id: 'f_lake',  name: 'Frozen Lake',      type: 'vista',    x: -180, z: -260,desc: 'Mirror-still alpine lake framed by peaks.' },
      { id: 'f_west',  name: 'Alpine Garage',    type: 'garage',   x: -480, z: 60,  desc: 'Snow-ready vehicle bay & heating fuel.' },
      { id: 'f_lab',   name: 'Ice Core Lab',     type: 'clinic',   x: -40,  z: -460,desc: 'Arctic research center & North watchtower.' },
      { id: 'f_east',  name: 'Summit Café',      type: 'shop',     x: 540,  z: 40,  desc: 'Eastern pass lodge & supply point.' },
      { id: 'f_ne',    name: 'Frost Depot',      type: 'landmark', x: 340,  z: -420,desc: 'Northern cargo hangar & snow ridge.' },
      { id: 'f_sw',    name: 'Pinewatch Cabin',  type: 'mission',  x: -560, z: 420, desc: 'Remote southwestern hunter outpost.' }
    );
    spawn = { x: 265, z: 332, yaw: 0.55 };
    baseOrigin = { x: 315, z: 342 };
    vehSpawns = [
      { id: 'atlas', x: 284, z: 310, yaw: -1.1 },
      { id: 'strider', x: -468, z: 68, yaw: 0.8 },
      { id: 'apex', x: -24, z: -450, yaw: 0.0 },
    ];
    mAnchors = {
      checkpoints: [{ x: 30, z: 50 }, { x: -180, z: -120 }, { x: -40, z: -460 }, { x: 340, z: -420 }],
      crates: [{ x: 25, z: 65 }, { x: -472, z: 44 }, { x: -20, z: -445 }, { x: 360, z: -410 }],
      spawns: [{ x: 18, z: 40 }, { x: 45, z: 60 }, { x: -60, z: -440 }, { x: -20, z: -435 }, { x: -455, z: 50 }, { x: 325, z: -405 }],
      boss: { x: -40, z: -430 }, target: { x: -40, z: -430, r: 14 },
    };
  } else if (id === 'monsoon') {
    /* MONSOON HARBOR: 3-Island Coastal Archipelago connected by long ocean suspension bridges + Lighthouse! */
    foliageStyle = 'coastal';
    mapSpan = 1450;
    Object.assign(nodes, {
      wP: { x: -580, z: 220, y: 8, kind: 'city' },
      wN: { x: -560, z: -180, y: 9, kind: 'city' },
      bW: { x: -240, z: 40,  y: 12, kind: 'bridge' },
      cS: { x: 0,    z: 220, y: 7, kind: 'city' },
      cM: { x: 0,    z: 0,   y: 7, kind: 'city' },
      cN: { x: 0,    z: -240, y: 7, kind: 'city' },
      cE: { x: 180,  z: 0,   y: 7, kind: 'city' },
      eB: { x: 420,  z: -20, y: 12, kind: 'bridge' },
      eL: { x: 640,  z: -60, y: 12, kind: 'city' },
      nB: { x: 320,  z: -360, y: 12, kind: 'bridge' },
      nI: { x: 60,   z: -560, y: 10, kind: 'city' },
    });
    edges.push(
      makeEdge('wP', 'wN', 12, false, true), makeEdge('wP', 'bW', 11, true, true, 'West Sound Causeway'),
      makeEdge('bW', 'cM', 12, true, true, 'Harbor Arch Span'),
      makeEdge('cS', 'cM', 12, false, true), makeEdge('cM', 'cN', 12, false, true),
      makeEdge('cM', 'cE', 12, false, true), makeEdge('cE', 'eB', 11, true, true, 'Lighthouse Bridge'),
      makeEdge('eB', 'eL', 11, true, true), makeEdge('cN', 'nI', 11, true, true, 'North Breakwater'),
      makeEdge('nI', 'nB', 10, true, false), makeEdge('nB', 'eL', 10, true, false),
      makeEdge('wN', 'cN', 11, true, true, 'Container Span')
    );
    loops.push(['wP', 'bW', 'cM', 'cN', 'wN'], ['cM', 'cE', 'eB', 'eL', 'nB', 'nI', 'cN']);
    inter.push('cM', 'cN');
    flatPads.push(
      { x: -570, z: 20, r: 190, y: 8 }, { x: 60, z: 0, r: 220, y: 7 },
      { x: 640, z: -60, r: 150, y: 12 }, { x: 60, z: -560, r: 145, y: 10 }
    );
    bldgs.push(
      { id: 'm_wh1', x: -615, z: 180, w: 28, d: 18, h: 12, kind: 'warehouse' },
      { id: 'm_wh2', x: -615, z: -160,w: 28, d: 18, h: 14, kind: 'warehouse' },
      { id: 'm_twr', x: -42,  z: 48,  w: 16, d: 14, h: 36, kind: 'glass' },
      { id: 'm_gar', x: 56,   z: 180, w: 22, d: 16, h: 9,  kind: 'garage', label: 'DOCKSIDE GARAGE' },
      { id: 'm_cli', x: -52,  z: -62, w: 22, d: 16, h: 11, kind: 'clinic', label: 'PORT CLINIC' },
      { id: 'm_pet', x: 138,  z: 46,  w: 22, d: 15, h: 6.2, kind: 'petrol', label: 'HARBOR FUEL' },
      { id: 'm_caf', x: 54,   z: -48, w: 16, d: 12, h: 8,  kind: 'cafe', label: 'PIER CAFÉ' },
      { id: 'm_mal', x: 132,  z: -64, w: 22, d: 12, h: 13, kind: 'mall' },
      { id: 'm_cab', x: 675,  z: -95, w: 16, d: 12, h: 7.5, kind: 'cabin', label: 'KEEPER HOUSE' },
      { id: 'm_np',  x: 92,   z: -595,w: 22, d: 16, h: 18, kind: 'watchtower' }
    );
    pois.push(
      { id: 'm_west',  name: 'Container Port',   type: 'shop',     x: -580, z: 220, desc: 'Cargo island breakwater & shipping bays.' },
      { id: 'm_brw',   name: 'West Causeway',    type: 'landmark', x: -240, z: 40,  desc: 'Ocean bridge battered by coastal rain.' },
      { id: 'm_hub',   name: 'Harbor Plaza',     type: 'clinic',   x: 0,    z: 0,   desc: 'Main town island, Pier Café & Port Clinic.' },
      { id: 'm_gar',   name: 'Dockside Garage',  type: 'garage',   x: 0,    z: 220, desc: 'Southern seawall vehicle bay.' },
      { id: 'm_east',  name: 'Lighthouse Isle',  type: 'vista',    x: 640,  z: -60, desc: 'Storm beacon & keeper cottage across the east span.' },
      { id: 'm_north', name: 'North Breakwater', type: 'mission',  x: 60,   z: -560,desc: 'Fortified watch island across the open sound.' }
    );
    spawn = { x: -560, z: 205, yaw: -1.35 };
    baseOrigin = { x: -612, z: 245 };
    vehSpawns = [
      { id: 'strider', x: -555, z: 185, yaw: -1.4 },
      { id: 'apex', x: 18, z: 210, yaw: 0.0 },
      { id: 'atlas', x: 632, z: -48, yaw: -1.5 },
    ];
    mAnchors = {
      checkpoints: [{ x: -240, z: 40 }, { x: 0, z: 0 }, { x: 420, z: -20 }, { x: 640, z: -60 }],
      crates: [{ x: -575, z: 195 }, { x: 12, z: 15 }, { x: 625, z: -72 }, { x: 52, z: -545 }],
      spawns: [{ x: -18, z: 18 }, { x: 22, z: -16 }, { x: 625, z: -44 }, { x: 40, z: -540 }, { x: -540, z: -155 }],
      boss: { x: 60, z: -540 }, target: { x: 60, z: -540, r: 16 },
    };
  } else if (id === 'verdant') {
    /* VERDANT OVERGROWTH: Sunlit duckweed marshland pond (wew1au.jpg!), jungle river delta, ancient ruins & boardwalks */
    foliageStyle = 'marsh_jungle';
    mapSpan = 1400;
    rivers.push([[-960, -80], [-540, -40], [-180, 60], [160, 120], [520, -20], [920, -180]]);
    ponds.push({ x: -120, z: 220, r: 125, depth: 4.5 }, { x: 280, z: -220, r: 140, depth: 5.5 }, { x: -340, z: -280, r: 110, depth: 5.0 });
    Object.assign(nodes, {
      sc: { x: -260, z: 420, y: 8.5, kind: 'park' },
      sb: { x: 120,  z: 360, y: 9.0, kind: 'park' },
      ea: { x: 480,  z: 180, y: 11,  kind: 'city' },
      ne: { x: 460,  z: -340, y: 12, kind: 'park' },
      nc: { x: -40,  z: -420, y: 10, kind: 'city' },
      nw: { x: -540, z: -320, y: 12, kind: 'park' },
      wa: { x: -460, z: 120, y: 9.5, kind: 'city' },
      md: { x: 40,   z: 40,  y: 8.0, kind: 'bridge' },
      tm: { x: 140,  z: -160, y: 8.5, kind: 'city' },
    });
    edges.push(
      makeEdge('sc', 'sb', 9.5, true, false, 'Marsh Boardwalk'),
      makeEdge('sb', 'ea', 9.5), makeEdge('ea', 'ne', 9.5), makeEdge('ne', 'nc', 9.5),
      makeEdge('nc', 'nw', 9.5), makeEdge('nw', 'wa', 9.5), makeEdge('wa', 'sc', 9.5),
      makeEdge('wa', 'md', 9.5, true, false, 'Delta Bridge'),
      makeEdge('md', 'ea', 9.5), makeEdge('md', 'tm', 9.5, true, false, 'Temple Causeway'),
      makeEdge('tm', 'nc', 9.5)
    );
    loops.push(['sc', 'sb', 'ea', 'md', 'wa'], ['md', 'tm', 'nc', 'nw', 'wa']);
    inter.push('md', 'tm');
    flatPads.push(
      { x: -260, z: 420, r: 80, y: 8.5 }, { x: 480, z: 180, r: 85, y: 11 },
      { x: -40, z: -420, r: 95, y: 10 }, { x: -460, z: 120, r: 85, y: 9.5 },
      { x: 140, z: -160, r: 78, y: 8.5 }
    );
    bldgs.push(
      { id: 'v_c1', x: -295, z: 400, w: 15, d: 12, h: 7.2, kind: 'cabin', label: 'MARSH HUT' },
      { id: 'v_c2', x: 515,  z: 165, w: 18, d: 14, h: 8,   kind: 'cabin', label: 'VINE CAMP' },
      { id: 'v_gar',x: -495, z: 100, w: 22, d: 16, h: 9,   kind: 'garage', label: 'RELIC GARAGE' },
      { id: 'v_cli',x: -85,  z: -450,w: 22, d: 16, h: 10,  kind: 'clinic', label: 'BIO CLINIC' },
      { id: 'v_wh', x: 12,   z: -460,w: 20, d: 15, h: 14,  kind: 'watchtower' },
      { id: 'v_tmp',x: 158,  z: -195,w: 24, d: 22, h: 16,  kind: 'ruin' },
      { id: 'v_pet',x: 455,  z: 220, w: 18, d: 14, h: 6.2, kind: 'petrol', label: 'DELTA FUEL' }
    );
    wfs.push({ x: -320, z: -140, topY: 42, botY: WATER_Y, width: 28, rotY: 0.9 });
    pois.push(
      { id: 'v_pond',  name: 'Sunlit Marsh',    type: 'vista',    x: -120, z: 220, desc: 'Mirror marsh pond carpeted with lily pads & ferns.' },
      { id: 'v_camp',  name: 'Marsh Hut',       type: 'vista',    x: -260, z: 420, desc: 'Ranger cabin beside the raised boardwalk.' },
      { id: 'v_west',  name: 'Relic Garage',    type: 'garage',   x: -460, z: 120, desc: 'Overgrown jungle vehicle bay.' },
      { id: 'v_tmp',   name: 'Sunken Temple',   type: 'mission',  x: 140,  z: -160,desc: 'Ancient stone temple rising out of the delta.' },
      { id: 'v_bio',   name: 'Bio Research Lab',type: 'clinic',   x: -40,  z: -420,desc: 'Hidden canopy med bay & lookout tower.' },
      { id: 'v_east',  name: 'Vine Camp',       type: 'fuel',     x: 480,  z: 180, desc: 'East river bank fuel outpost.' }
    );
    spawn = { x: -240, z: 405, yaw: -0.58 };
    baseOrigin = { x: -288, z: 446 };
    vehSpawns = [
      { id: 'atlas', x: -252, z: 392, yaw: 0.9 },
      { id: 'strider', x: -452, z: 132, yaw: 0.4 },
      { id: 'apex', x: 472, z: 188, yaw: 2.2 },
    ];
    mAnchors = {
      checkpoints: [{ x: 120, z: 360 }, { x: 40, z: 40 }, { x: 140, z: -160 }, { x: -40, z: -420 }],
      crates: [{ x: -230, z: 388 }, { x: 150, z: -145 }, { x: -440, z: 112 }, { x: -25, z: -410 }],
      spawns: [{ x: 125, z: -142 }, { x: 158, z: -142 }, { x: 25, z: 25 }, { x: -42, z: -395 }, { x: -20, z: -398 }],
      boss: { x: 140, z: -140 }, target: { x: 140, z: -140, r: 14 },
    };
  } else if (id === 'caldera') {
    /* EMBER CALDERA: Huge outer caldera rim highway, glowing lava moat, central Obsidian Bastion fortress! */
    foliageStyle = 'ash';
    mapSpan = 1450;
    const R = 480;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
      nodes['r' + i] = { x: Math.round(Math.cos(a) * R), z: Math.round(Math.sin(a) * R), y: 18, kind: 'highway' };
    }
    nodes.core = { x: 0, z: 0, y: 14, kind: 'city' };
    addRing(nodes, edges, ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'], 12, new Set(), false);
    edges.push(
      makeEdge('r0', 'core', 13, true, true, 'South Obsidian Span'),
      makeEdge('r2', 'core', 13, true, true, 'West Magma Span'),
      makeEdge('r4', 'core', 13, true, true, 'North Magma Span'),
      makeEdge('r6', 'core', 13, true, true, 'East Magma Span')
    );
    loops.push(['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'], ['r0', 'core', 'r6', 'r7']);
    inter.push('core', 'r0', 'r2', 'r4', 'r6');
    flatPads.push({ x: 0, z: 0, r: 155, y: 14 }, { x: 0, z: 480, r: 85, y: 18 }, { x: 480, z: 0, r: 85, y: 18 }, { x: -480, z: 0, r: 85, y: 18 });
    bldgs.push(
      { id: 'e_core1', x: -42, z: -42, w: 28, d: 24, h: 32, kind: 'warehouse' },
      { id: 'e_core2', x: 42,  z: -42, w: 24, d: 22, h: 24, kind: 'watchtower' },
      { id: 'e_gar',   x: -54, z: 48,  w: 22, d: 16, h: 9,  kind: 'garage', label: 'ASH GARAGE' },
      { id: 'e_cli',   x: 52,  z: 48,  w: 22, d: 16, h: 10, kind: 'clinic', label: 'THERMAL MED' },
      { id: 'e_pet',   x: 42,  z: 495, w: 22, d: 14, h: 6.2, kind: 'petrol', label: 'MAGMA FUEL' },
      { id: 'e_wh',    x: 515, z: -28, w: 24, d: 16, h: 13, kind: 'warehouse' },
      { id: 'e_wt',    x: -515,z: -24, w: 16, d: 16, h: 26, kind: 'watchtower' }
    );
    pois.push(
      { id: 'e_s', name: 'South Rim Gate',  type: 'vista',    x: 0,    z: 480, desc: 'Starting gate overlooking the fiery lava moat.' },
      { id: 'e_c', name: 'Obsidian Bastion',type: 'mission',  x: 0,    z: 0,   desc: 'Central fortress surrounded by molten magma.' },
      { id: 'e_e', name: 'Cinder Foundry',  type: 'shop',     x: 480,  z: 0,   desc: 'Industrial east caldera rim outpost.' },
      { id: 'e_w', name: 'Basalt Watch',    type: 'landmark', x: -480, z: 0,   desc: 'Western watchtower over the ash field.' },
      { id: 'e_n', name: 'Crater Spire',    type: 'vista',    x: 0,    z: -480,desc: 'Direct view of the erupting volcano cone.' }
    );
    spawn = { x: 0, z: 505, yaw: 0 };
    baseOrigin = { x: -42, z: 518 };
    vehSpawns = [
      { id: 'apex', x: 18, z: 480, yaw: 3.14 },
      { id: 'atlas', x: -16, z: 22, yaw: 0 },
      { id: 'strider', x: 468, z: 22, yaw: 1.57 },
    ];
    mAnchors = {
      checkpoints: [{ x: 0, z: 250 }, { x: 0, z: 0 }, { x: 480, z: 0 }, { x: 0, z: -480 }],
      crates: [{ x: -24, z: 18 }, { x: 24, z: 18 }, { x: 0, z: -60 }, { x: 495, z: 0 }],
      spawns: [{ x: -18, z: 32 }, { x: 18, z: 32 }, { x: -26, z: -18 }, { x: 26, z: -18 }, { x: 0, z: -55 }, { x: 12, z: 85 }],
      boss: { x: 0, z: -28 }, target: { x: 0, z: -28, r: 16 },
    };
  } else if (id === 'helios') {
    /* HELIOS PRIME (MARS): Hexagonal crater rover basin, 3 bio-dome colonies, Launchpad Gamma! */
    foliageStyle = 'mars';
    mapSpan = 1450;
    Object.assign(nodes, {
      s: { x: 420, z: 340, y: 14, kind: 'highway' },
      pad: { x: 0, z: 0, y: 11, kind: 'city' },
      nw: { x: -460, z: -340, y: 14, kind: 'city' },
      ne: { x: 440, z: -380, y: 15, kind: 'city' },
      sw: { x: -480, z: 300, y: 15, kind: 'city' },
      n: { x: 0, z: -560, y: 16, kind: 'highway' },
      sc: { x: -20, z: 480, y: 16, kind: 'highway' },
    });
    edges.push(
      makeEdge('s', 'ne', 12), makeEdge('ne', 'n', 12), makeEdge('n', 'nw', 12),
      makeEdge('nw', 'sw', 12), makeEdge('sw', 'sc', 12), makeEdge('sc', 's', 12),
      makeEdge('s', 'pad', 12), makeEdge('nw', 'pad', 12), makeEdge('ne', 'pad', 12),
      makeEdge('sw', 'pad', 12)
    );
    loops.push(['s', 'ne', 'n', 'nw', 'sw', 'sc'], ['pad', 'nw', 'sw'], ['pad', 'ne', 's']);
    inter.push('pad');
    flatPads.push(
      { x: 0, z: 0, r: 120, y: 11 }, { x: -460, z: -340, r: 100, y: 14 },
      { x: 440, z: -380, r: 100, y: 15 }, { x: -480, z: 300, r: 95, y: 15 }, { x: 420, z: 340, r: 85, y: 14 }
    );
    bldgs.push(
      { id: 'h_pad', x: 0,    z: -48,  w: 30, d: 24, h: 12, kind: 'mall' },
      { id: 'h_gar', x: 46,   z: 22,   w: 22, d: 16, h: 9,  kind: 'garage', label: 'ROVER BAY' },
      { id: 'h_cli', x: -46,  z: 22,   w: 22, d: 16, h: 11, kind: 'clinic', label: 'ARES MED' },
      { id: 'h_nw1', x: -495, z: -375, w: 22, d: 16, h: 16, kind: 'warehouse' },
      { id: 'h_ne1', x: 475,  z: -415, w: 20, d: 16, h: 24, kind: 'watchtower' },
      { id: 'h_sw1', x: -515, z: 325,  w: 24, d: 14, h: 6.2, kind: 'petrol', label: 'SOLAR FUEL' },
      { id: 'h_s1',  x: 455,  z: 365,  w: 18, d: 14, h: 10, kind: 'residential' }
    );
    pois.push(
      { id: 'h_start', name: 'Ares Rover Gate', type: 'vista',    x: 420,  z: 340, desc: 'Dusty eastern colony rim.' },
      { id: 'h_pad',   name: 'Launchpad Gamma', type: 'garage',   x: 0,    z: 0,   desc: 'Main Martian habitat hub & Rover Bay.' },
      { id: 'h_nw',    name: 'Bio Dome West',   type: 'mission',  x: -460, z: -340,desc: 'Pressurized greenhouse domes & labs.' },
      { id: 'h_ne',    name: 'Comms Ridge',     type: 'landmark', x: 440,  z: -380,desc: 'Orbital relay tower.' },
      { id: 'h_sw',    name: 'Solar Refinery',  type: 'fuel',     x: -480, z: 300, desc: 'Red-dust charging outpost.' },
      { id: 'h_n',     name: 'North Crater',    type: 'vista',    x: 0,    z: -560,desc: 'Massive impact rim vista.' }
    );
    spawn = { x: 400, z: 325, yaw: 0.92 };
    baseOrigin = { x: 458, z: 348 };
    vehSpawns = [
      { id: 'atlas', x: 422, z: 320, yaw: 2.35 },
      { id: 'apex', x: 24, z: 10, yaw: 0 },
      { id: 'strider', x: -440, z: -325, yaw: -0.7 },
    ];
    mAnchors = {
      checkpoints: [{ x: 200, z: 160 }, { x: 0, z: 0 }, { x: -460, z: -340 }, { x: 440, z: -380 }],
      crates: [{ x: 18, z: -20 }, { x: -24, z: -22 }, { x: -445, z: -325 }, { x: 425, z: -365 }],
      spawns: [{ x: -20, z: -18 }, { x: 28, z: -16 }, { x: -430, z: -315 }, { x: 420, z: -350 }, { x: -465, z: 280 }],
      boss: { x: -460, z: -310 }, target: { x: -460, z: -310, r: 16 },
    };
  } else if (id === 'neon') {
    /* NEON NEXUS: Massive 4×4 rectilinear cyber freeway grid split by twin glowing canals! */
    foliageStyle = 'cyber';
    mapSpan = 1400;
    const coords = [-360, -120, 120, 360];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        nodes[`g${r}${c}`] = { x: coords[c], z: coords[r], y: 7, kind: 'city' };
      }
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (c < 3) edges.push(makeEdge(`g${r}${c}`, `g${r}${c + 1}`, 13, c === 1, true));
        if (r < 3) edges.push(makeEdge(`g${r}${c}`, `g${r + 1}${c}`, 13, r === 1, true));
      }
    }
    loops.push(['g00', 'g03', 'g33', 'g30'], ['g11', 'g12', 'g22', 'g21'], ['g01', 'g02', 'g32', 'g31']);
    inter.push('g11', 'g12', 'g21', 'g22');
    hasCityDeck = { x: 0, z: 0, w: 860, d: 860, y: 6.8 };
    rivers.push([[-960, 0], [960, 0]], [[0, -960], [0, 960]]);
    for (const bx of [-240, 240]) for (const bz of [-240, 240]) {
      bldgs.push({ id: `n_t_${bx}_${bz}`, x: bx, z: bz, w: 32, d: 28, h: 48 + Math.abs(bx + bz) * 0.06, kind: 'tower' });
    }
    bldgs.push(
      { id: 'n_gar', x: -240, z: 48,   w: 24, d: 18, h: 10, kind: 'garage', label: 'ARC GARAGE' },
      { id: 'n_cli', x: 240,  z: 48,   w: 24, d: 18, h: 12, kind: 'clinic', label: 'VOLT CLINIC' },
      { id: 'n_pet', x: 240,  z: -48,  w: 24, d: 16, h: 6.5, kind: 'petrol', label: 'NEON CHARGE' },
      { id: 'n_caf', x: -240, z: -48,  w: 20, d: 14, h: 9,  kind: 'cafe', label: 'SYNTH BAR' },
      { id: 'n_tw1', x: -60,  z: -240, w: 26, d: 22, h: 64, kind: 'glass' },
      { id: 'n_tw2', x: 60,   z: -240, w: 24, d: 22, h: 54, kind: 'glass' },
      { id: 'n_ml1', x: -60,  z: 240,  w: 28, d: 18, h: 18, kind: 'mall' },
      { id: 'n_tw3', x: 420,  z: -240, w: 22, d: 22, h: 46, kind: 'tower' },
      { id: 'n_tw4', x: -420, z: 240,  w: 22, d: 22, h: 42, kind: 'tower' }
    );
    pois.push(
      { id: 'n_sw', name: 'Byte Boulevard',  type: 'vista',    x: -360, z: 360, desc: 'South-west synthwave overpass.' },
      { id: 'n_gar',name: 'Arc Garage',      type: 'garage',   x: -240, z: 48,  desc: 'Neon tuning bay.' },
      { id: 'n_cli',name: 'Volt Clinic',     type: 'clinic',   x: 240,  z: 48,  desc: 'Cyber trauma facility.' },
      { id: 'n_pet',name: 'Neon Charge',     type: 'fuel',     x: 240,  z: -48, desc: 'EV supercharger canopy.' },
      { id: 'n_plz',name: 'Nexus Spire Grid',type: 'mission',  x: 0,    z: -240,desc: 'Twin megatowers overlooking the glowing canal.' },
      { id: 'n_ne', name: 'Synth Dock',      type: 'shop',     x: 360,  z: -360,desc: 'NE corporate skyscraper block.' }
    );
    spawn = { x: -340, z: 360, yaw: -0.78 };
    baseOrigin = { x: -405, z: 395 };
    vehSpawns = [
      { id: 'apex', x: -332, z: 344, yaw: -0.78 },
      { id: 'strider', x: -240, z: 80, yaw: 1.57 },
      { id: 'atlas', x: 120, z: -120, yaw: 0 },
    ];
    mAnchors = {
      checkpoints: [{ x: -120, z: 120 }, { x: 120, z: 120 }, { x: 120, z: -120 }, { x: -120, z: -120 }],
      crates: [{ x: -120, z: 120 }, { x: 120, z: 120 }, { x: 120, z: -120 }, { x: -120, z: -120 }],
      spawns: [{ x: -100, z: 110 }, { x: 140, z: 110 }, { x: 100, z: -140 }, { x: -140, z: -110 }, { x: -62, z: -135 }],
      boss: { x: 120, z: -120 }, target: { x: 120, z: -120, r: 16 },
    };
  } else if (id === 'astraia') {
    /* ASTRAIA MOON: Star-shaped lunar crater convoy pads, massive dish array, low-gravity! */
    foliageStyle = 'lunar';
    mapSpan = 1450;
    Object.assign(nodes, {
      hub: { x: 0, z: 0, y: 12, kind: 'city' },
      w: { x: -560, z: -80, y: 14, kind: 'city' },
      e: { x: 560, z: -120, y: 18, kind: 'city' },
      n: { x: 40, z: -560, y: 16, kind: 'city' },
      sw: { x: -340, z: 480, y: 16, kind: 'highway' },
      se: { x: 380, z: 440, y: 15, kind: 'highway' },
    });
    edges.push(
      makeEdge('hub', 'w', 10), makeEdge('hub', 'e', 10), makeEdge('hub', 'n', 10),
      makeEdge('hub', 'sw', 10), makeEdge('hub', 'se', 10),
      makeEdge('w', 'n', 9), makeEdge('n', 'e', 9), makeEdge('sw', 'se', 9)
    );
    loops.push(['hub', 'w', 'n', 'e'], ['hub', 'sw', 'se']);
    inter.push('hub');
    flatPads.push(
      { x: 0, z: 0, r: 110, y: 12 }, { x: -560, z: -80, r: 85, y: 14 },
      { x: 560, z: -120, r: 100, y: 18 }, { x: 40, z: -560, r: 95, y: 16 }
    );
    bldgs.push(
      { id: 'a_gar', x: 40,   z: 36,   w: 22, d: 16, h: 9,  kind: 'garage', label: 'ROVER BAY' },
      { id: 'a_cli', x: -40,  z: 36,   w: 22, d: 16, h: 10, kind: 'clinic', label: 'MED MODULE' },
      { id: 'a_hq',  x: 0,    z: -42,  w: 28, d: 20, h: 14, kind: 'warehouse' },
      { id: 'a_w1',  x: -595, z: -90,  w: 20, d: 16, h: 12, kind: 'mall' },
      { id: 'a_e1',  x: 595,  z: -140, w: 18, d: 18, h: 24, kind: 'watchtower' },
      { id: 'a_n1',  x: 40,   z: -600, w: 26, d: 18, h: 12, kind: 'warehouse' }
    );
    pois.push(
      { id: 'a_west', name: 'Tycho Pad',        type: 'vista',    x: -560, z: -80, desc: 'Western crater landing pad.' },
      { id: 'a_hub',  name: 'Selene Base',      type: 'garage',   x: 0,    z: 0,   desc: 'Pressurized lunar hub & Med Module.' },
      { id: 'a_east', name: 'Comms Dish Alpha', type: 'landmark', x: 560,  z: -120,desc: 'Giant deep-space dish array.' },
      { id: 'a_n',    name: 'Crater Rim Lab',   type: 'mission',  x: 40,   z: -560,desc: 'Remote lunar containment sector.' }
    );
    spawn = { x: -535, z: -72, yaw: -1.65 };
    baseOrigin = { x: -598, z: -50 };
    vehSpawns = [
      { id: 'atlas', x: -528, z: -96, yaw: -1.5 },
      { id: 'apex', x: 18, z: 12, yaw: 0 },
      { id: 'strider', x: 540, z: -102, yaw: 1.57 },
    ];
    mAnchors = {
      checkpoints: [{ x: 0, z: 0 }, { x: 40, z: -560 }, { x: 560, z: -120 }],
      crates: [{ x: -20, z: 10 }, { x: 25, z: -20 }, { x: 55, z: -540 }],
      spawns: [{ x: 22, z: -535 }, { x: 58, z: -535 }, { x: 40, z: -518 }, { x: 12, z: -550 }],
      boss: { x: 40, z: -520 }, target: { x: 40, z: -520, r: 16 },
    };
  } else if (id === 'voidrift') {
    /* VOID RIFT: 7 stepped alien monolith islands linked by glowing energy causeways over bioluminescent sea! */
    foliageStyle = 'void';
    mapSpan = 1500;
    Object.assign(nodes, {
      s: { x: 0, z: 580, y: 12, kind: 'city' },
      sw: { x: -420, z: 260, y: 15, kind: 'city' },
      se: { x: 420, z: 260, y: 15, kind: 'city' },
      mid: { x: 0, z: 40, y: 14, kind: 'city' },
      nw: { x: -420, z: -280, y: 18, kind: 'city' },
      ne: { x: 420, z: -280, y: 18, kind: 'city' },
      nx: { x: 0, z: -580, y: 20, kind: 'city' },
    });
    edges.push(
      makeEdge('s', 'mid', 12, true, true, 'South Energy Causeway'),
      makeEdge('s', 'sw', 10, true, false), makeEdge('s', 'se', 10, true, false),
      makeEdge('sw', 'mid', 10, true, false), makeEdge('se', 'mid', 10, true, false),
      makeEdge('sw', 'nw', 10, true, false), makeEdge('se', 'ne', 10, true, false),
      makeEdge('mid', 'nx', 12, true, true, 'Nexus Bridge'),
      makeEdge('nw', 'nx', 10, true, false), makeEdge('ne', 'nx', 10, true, false)
    );
    loops.push(['s', 'se', 'ne', 'nx', 'nw', 'sw'], ['mid', 'se', 's', 'sw']);
    inter.push('mid', 'nx');
    flatPads.push(
      { x: 0, z: 580, r: 95, y: 12 }, { x: 0, z: 40, r: 120, y: 14 },
      { x: -420, z: 260, r: 90, y: 15 }, { x: 420, z: 260, r: 90, y: 15 },
      { x: -420, z: -280, r: 90, y: 18 }, { x: 420, z: -280, r: 90, y: 18 },
      { x: 0, z: -580, r: 125, y: 20 }
    );
    bldgs.push(
      { id: 'x_gar', x: -34, z: 560, w: 22, d: 16, h: 9,  kind: 'garage', label: 'RIFT GARAGE' },
      { id: 'x_cli', x: 34,  z: 560, w: 22, d: 16, h: 10, kind: 'clinic', label: 'AETHER MED' },
      { id: 'x_m1',  x: -44, z: 16,  w: 18, d: 18, h: 36, kind: 'watchtower' },
      { id: 'x_m2',  x: 44,  z: 16,  w: 18, d: 18, h: 36, kind: 'watchtower' },
      { id: 'x_n1',  x: -55, z: -610,w: 24, d: 22, h: 46, kind: 'tower' },
      { id: 'x_n2',  x: 55,  z: -610,w: 24, d: 22, h: 46, kind: 'tower' }
    );
    pois.push(
      { id: 'x_s',  name: 'Arrival Isle',  type: 'vista',    x: 0,    z: 580, desc: 'South portal island & Rift Garage.' },
      { id: 'x_m',  name: 'Shard Sanctum', type: 'landmark', x: 0,    z: 40,  desc: 'Twin energy obelisks above glowing sea.' },
      { id: 'x_nw', name: 'Cobalt Spires', type: 'shop',     x: -420, z: -280,desc: 'Northwest alien monolith.' },
      { id: 'x_ne', name: 'Emerald Spires',type: 'fuel',     x: 420,  z: -280,desc: 'Northeast crystalline pad.' },
      { id: 'x_nx', name: 'Vexus Nexus',   type: 'mission',  x: 0,    z: -580,desc: 'Final raid arena over the Rift.' }
    );
    spawn = { x: 0, z: 598, yaw: 0 };
    baseOrigin = { x: -46, z: 615 };
    vehSpawns = [
      { id: 'apex', x: 16, z: 576, yaw: 3.14 },
      { id: 'atlas', x: -16, z: 52, yaw: 0 },
      { id: 'strider', x: 410, z: 255, yaw: 0.7 },
    ];
    mAnchors = {
      checkpoints: [{ x: 0, z: 320 }, { x: 0, z: 40 }, { x: 0, z: -580 }],
      crates: [{ x: -25, z: 45 }, { x: 25, z: 45 }, { x: 0, z: -555 }],
      spawns: [{ x: -28, z: -545 }, { x: 28, z: -545 }, { x: -18, z: -520 }, { x: 18, z: -520 }, { x: 0, z: -510 }],
      boss: { x: 0, z: -555 }, target: { x: 0, z: -555, r: 16 },
    };
  } else {
    /* VANGUARD VALLEY (EARTH — Default Hero Map!):
       Inspired by user's 5 photoreal forest screenshots:
       - Winding S-curve turquoise pine river valley right ahead of the Timber Bluff Cabin!
       - Log cabin w/ stone chimney smoke & wooden fence overlooking the river creek!
       - Giant 4km open world with distant northern Vanguard City District + Research Citadel,
         East Pine Village, West Ranger Watch, South Timber Bridge & Outer Alpine Loop! */
    foliageStyle = 'pine_forest';
    mapSpan = 1400;
    citadelCenter = { x: 0, z: -620 };
    rivers.push(
      [[-1050, 120], [-680, 150], [-360, 110], [-140, 160], [60, 145], [220, 60], [260, -80], [180, -240], [190, -450], [150, -640], [0, -730], [-170, -660], [-210, -480], [-200, -280], [-340, -140], [-620, -120], [-1020, -210]]
    );
    ponds.push({ x: -340, z: 240, r: 92, depth: 5.5 }, { x: 360, z: 220, r: 85, depth: 5.0 });
    Object.assign(nodes, {
      ov:   { x: -18,  z: 278, y: 24.5, kind: 'mountain' },
      ov1:  { x: 52,   z: 232, y: 14.5, kind: 'mountain' },
      brS:  { x: 24,   z: 148, y: 10.6, kind: 'bridge' },
      mRoad:{ x: 18,   z: 10,  y: 9.2,  kind: 'city' },
      // East Pine Village
      eV:   { x: 380,  z: 40,  y: 13.0, kind: 'city' },
      eB:   { x: 255,  z: 10,  y: 12.2, kind: 'bridge' },
      // West Ranger Camp & Marsh Creek
      wV:   { x: -390, z: 40,  y: 11.5, kind: 'city' },
      // Distant Northern Vanguard City District (proper open-world travel!)
      cSW:  { x: -82,  z: -310, y: 6.0, kind: 'city' },
      cSM:  { x: 0,    z: -310, y: 6.0, kind: 'city' },
      cSE:  { x: 82,   z: -310, y: 6.0, kind: 'city' },
      cMW:  { x: -82,  z: -390, y: 6.0, kind: 'city' },
      cMM:  { x: 0,    z: -390, y: 6.0, kind: 'city' },
      cME:  { x: 82,   z: -390, y: 6.0, kind: 'city' },
      cNW:  { x: -82,  z: -470, y: 6.0, kind: 'city' },
      cNM:  { x: 0,    z: -470, y: 6.0, kind: 'city' },
      cNE:  { x: 82,   z: -470, y: 6.0, kind: 'city' },
      citS: { x: 0,    z: -568, y: CITADEL_Y - 1.8, kind: 'bridge' },
      // Outer Alpine Highway Ring
      hwE:  { x: 580,  z: -280, y: 18.0, kind: 'highway' },
      hwN:  { x: 0,    z: -860, y: 20.0, kind: 'highway' },
      hwW:  { x: -580, z: -280, y: 19.0, kind: 'highway' },
      hwSW: { x: -490, z: 360,  y: 22.0, kind: 'highway' },
      hwSE: { x: 480,  z: 360,  y: 20.0, kind: 'highway' },
    });
    edges.push(
      makeEdge('ov', 'ov1', 9.5), makeEdge('ov1', 'brS', 9.5),
      makeEdge('brS', 'mRoad', 11.5, true, true, 'Pine River Bridge'),
      makeEdge('mRoad', 'cSM', 12.5, false, true),
      makeEdge('mRoad', 'eB', 10.5), makeEdge('eB', 'eV', 10.5, true, false, 'Timber East Span'),
      makeEdge('mRoad', 'wV', 10.5),
      makeEdge('cSW', 'cSM', 12, false, true), makeEdge('cSM', 'cSE', 12, false, true),
      makeEdge('cMW', 'cMM', 12, false, true), makeEdge('cMM', 'cME', 12, false, true),
      makeEdge('cNW', 'cNM', 12, false, true), makeEdge('cNM', 'cNE', 12, false, true),
      makeEdge('cSW', 'cMW', 12, false, true), makeEdge('cMW', 'cNW', 12, false, true),
      makeEdge('cSM', 'cMM', 13, false, true), makeEdge('cMM', 'cNM', 13, false, true),
      makeEdge('cSE', 'cME', 12, false, true), makeEdge('cME', 'cNE', 12, false, true),
      makeEdge('cNM', 'citS', 12, true, true, 'Citadel Causeway'),
      makeEdge('eV', 'hwE', 11), makeEdge('hwE', 'hwN', 11), makeEdge('hwN', 'hwW', 11),
      makeEdge('hwW', 'wV', 11), makeEdge('wV', 'hwSW', 10.5), makeEdge('hwSW', 'ov', 10.5),
      makeEdge('ov', 'hwSE', 10.5), makeEdge('hwSE', 'eV', 10.5)
    );
    loops.push(
      ['cSW', 'cSE', 'cNE', 'cNW'], ['cSM', 'cSE', 'cME', 'cMM'],
      ['mRoad', 'eB', 'eV', 'hwSE', 'ov', 'ov1', 'brS']
    );
    inter.push('cSM', 'cMM', 'cNM', 'cMW', 'cME', 'mRoad');
    hasCityDeck = { x: 0, z: -390, w: 236, d: 210, y: CITY_Y };
    flatPads.push(
      { x: -18, z: 278, r: 58, y: 24.5 }, { x: 380, z: 40, r: 85, y: 12 },
      { x: -390, z: 40, r: 85, y: 11.5 }, { x: 18, z: 10, r: 72, y: 7.5 },
      { x: 0, z: -390, r: 155, y: CITY_Y }, { x: 0, z: -620, r: 62, y: CITADEL_Y - 0.5 }
    );
    bldgs.push(
      // Hero foreground log cabin with chimney smoke overlooking the winding forest river (nbx0m3.jpg!)
      { id: 'v_lodge', x: -32, z: 224, w: 14, d: 11, h: 7.0, kind: 'cabin', label: 'TIMBER BLUFF CABIN' },
      { id: 'v_cross', x: -18, z: -2,  w: 18, d: 14, h: 6.2, kind: 'petrol', label: 'VALLEY FUEL' },
      { id: 'v_ecab',  x: 410, z: 20,  w: 15, d: 11, h: 7.0, kind: 'cabin', label: 'PINE LODGE' },
      { id: 'v_ewh',   x: 412, z: 68,  w: 22, d: 14, h: 10,  kind: 'warehouse' },
      { id: 'v_wcamp', x: -424,z: 24,  w: 16, d: 12, h: 7.0, kind: 'cabin', label: 'RANGER CABIN' },
      { id: 'v_wtow',  x: -426,z: 66,  w: 10, d: 10, h: 20,  kind: 'watchtower' },
      // Full northern modern Vanguard City District
      { id: 'clinic',  x: -42, z: -430, w: 22, d: 18, h: 12, kind: 'clinic', label: 'AEGIS CLINIC' },
      { id: 'nw_twr',  x: -50, z: -492, w: 14, d: 14, h: 40, kind: 'tower' },
      { id: 'nw_apt',  x: -22, z: -494, w: 14, d: 12, h: 24, kind: 'residential' },
      { id: 'petrol',  x: 42,  z: -430, w: 24, d: 16, h: 6.2, kind: 'petrol', label: 'HELIOS FUEL' },
      { id: 'ne_twr',  x: 50,  z: -494, w: 16, d: 14, h: 48, kind: 'tower' },
      { id: 'ne_off',  x: 24,  z: -494, w: 13, d: 12, h: 28, kind: 'glass' },
      { id: 'sw_sky1', x: -48, z: -348, w: 18, d: 16, h: 52, kind: 'tower' },
      { id: 'sw_cafe', x: -24, z: -350, w: 14, d: 12, h: 8.5, kind: 'cafe', label: 'SOLARIS CAFÉ' },
      { id: 'sw_mall', x: -44, z: -326, w: 22, d: 11, h: 13, kind: 'mall' },
      { id: 'garage',  x: 42,  z: -332, w: 20, d: 16, h: 9.0, kind: 'garage', label: 'MERIDIAN GARAGE' },
      { id: 'se_twr',  x: 52,  z: -362, w: 14, d: 12, h: 42, kind: 'glass' },
      { id: 'se_park', x: 24,  z: -362, w: 16, d: 11, h: 11, kind: 'parking' }
    );
    wfs.push(
      { x: -185, z: -60,  topY: 46, botY: WATER_Y, width: 26, rotY: 0.72 },
      { x: 240,  z: -210, topY: 48, botY: WATER_Y, width: 24, rotY: -1.35 },
      { x: 165,  z: -620, topY: 54, botY: WATER_Y, width: 28, rotY: -2.25 },
      { x: -230, z: -560, topY: 52, botY: WATER_Y, width: 26, rotY: 1.5 }
    );
    pois.push(
      { id: 'overlook', name: 'Timber Bluff Cabin', type: 'vista',    x: -18,  z: 278, desc: 'Log cabin overlook, spruce ridge & outpost base.' },
      { id: 'bridge',   name: 'Pine River Bridge',  type: 'landmark', x: 24,   z: 148, desc: 'Arch span crossing the winding turquoise forest river.' },
      { id: 'cross',    name: 'River Valley Stop',  type: 'fuel',     x: 18,   z: 10,  desc: 'Forest crossroads fuel station.' },
      { id: 'evill',    name: 'East Pine Village',  type: 'shop',     x: 380,  z: 40,  desc: 'Log lodge & timber warehouse across the east river.' },
      { id: 'wcamp',    name: 'West Ranger Watch',  type: 'vista',    x: -390, z: 40,  desc: 'Forest watchtower & hidden marsh cove.' },
      { id: 'plaza',    name: 'Vanguard Plaza',     type: 'shop',     x: -42,  z: -350,desc: 'Downtown skyscrapers, café terrace & APEX GT-R.' },
      { id: 'garage',   name: 'Meridian Garage',    type: 'garage',   x: 42,   z: -348,desc: 'Repair, repaint & swap your vehicles [E/G].' },
      { id: 'clinic',   name: 'Aegis Clinic',       type: 'clinic',   x: -42,  z: -430,desc: 'Full trauma bay healing [E].' },
      { id: 'citadel',  name: 'Research Citadel',   type: 'mission',  x: 0,    z: -620,desc: 'Command spire & Dr. Elena Lin sector.' },
      { id: 'hwN',      name: 'North Alpine Pass',  type: 'vista',    x: 0,    z: -860,desc: 'High mountain perimeter highway.' }
    );
    spawn = { x: -12, z: 266, yaw: 0.08 };
    baseOrigin = { x: -58, z: 278 };
    vehSpawns = [
      { id: 'atlas', x: 4, z: 272, yaw: -2.4 },
      { id: 'apex', x: 24, z: -310, yaw: 1.57 },
      { id: 'strider', x: 68, z: -332, yaw: 0.0 },
    ];
    mAnchors = {
      checkpoints: [{ x: 24, z: 148 }, { x: 18, z: 10 }, { x: 0, z: -310 }],
      crates: [{ x: -20, z: 224 }, { x: 32, z: 16 }, { x: 392, z: 40 }, { x: -32, z: -368 }],
      spawns: [{ x: 26, z: 98 }, { x: 8, z: 14 }, { x: 28, z: -28 }, { x: -10, z: -325 }, { x: 14, z: -375 }, { x: 0, z: -575 }],
      boss: { x: 0, z: -565 }, target: { x: 0, z: -612, r: 12 },
    };
  }

  return {
    id, nodes, edges, loops, inter, wfs, pois, bldgs, rivers, ponds,
    spawn, baseOrigin, citadelCenter, hasCityDeck, foliageStyle, mapSpan, vehSpawns, mAnchors, flatPads,
  };
}

export function setActiveWorldBiome(wCfg) {
  const id = wCfg?.id || 'vanguard';
  activeBiome = { id, biomeType: wCfg?.biomeType || 'valley', seed: wCfg?.seed || 11 };
  const L = buildLayout(id);
  ACTIVE_LAYOUT = L;

  // Mutate live exports in place so every module sees the brand-new world layout!
  for (const k of Object.keys(ROAD_NODES)) delete ROAD_NODES[k];
  Object.assign(ROAD_NODES, L.nodes);

  ROAD_EDGES.length = 0; ROAD_EDGES.push(...L.edges);
  for (const k of Object.keys(ROAD_ADJ)) delete ROAD_ADJ[k];
  for (const k of Object.keys(ROAD_NODES)) ROAD_ADJ[k] = [];
  for (const e of ROAD_EDGES) { ROAD_ADJ[e.a].push(e.b); ROAD_ADJ[e.b].push(e.a); }

  TRAFFIC_LOOPS.length = 0; TRAFFIC_LOOPS.push(...L.loops);
  INTERSECTIONS.length = 0; INTERSECTIONS.push(...L.inter);
  WATERFALLS.length = 0; WATERFALLS.push(...L.wfs);
  POIS.length = 0; POIS.push(...L.pois);
  CITY_BUILDINGS.length = 0; CITY_BUILDINGS.push(...L.bldgs);
  MAIN_RIVERS.length = 0; MAIN_RIVERS.push(...L.rivers);
  PONDS.length = 0; PONDS.push(...L.ponds);
  VEHICLE_SPAWNS.length = 0; VEHICLE_SPAWNS.push(...L.vehSpawns);

  MISSION_ANCHORS.checkpoints = L.mAnchors.checkpoints;
  MISSION_ANCHORS.crates = L.mAnchors.crates;
  MISSION_ANCHORS.spawns = L.mAnchors.spawns;
  MISSION_ANCHORS.boss = L.mAnchors.boss;
  MISSION_ANCHORS.target = L.mAnchors.target;

  OVERLOOK_POS.x = L.spawn.x; OVERLOOK_POS.z = L.spawn.z;
  PLAYER_SPAWN.x = L.spawn.x; PLAYER_SPAWN.z = L.spawn.z; PLAYER_SPAWN.yaw = L.spawn.yaw;
  BASE_ORIGIN.x = L.baseOrigin.x; BASE_ORIGIN.z = L.baseOrigin.z;
  CITADEL_CENTER = L.citadelCenter ? { ...L.citadelCenter } : { x: 99999, z: 99999 };
  return L;
}
export function getActiveBiome() { return activeBiome; }

// Initialize Vanguard Valley synchronously at module import time!
setActiveWorldBiome({ id: 'vanguard', biomeType: 'valley', seed: 11 });

export function riverDist(x, z) {
  let best = 1e9;
  for (let rIdx = 0; rIdx < MAIN_RIVERS.length; rIdx++) {
    const line = MAIN_RIVERS[rIdx];
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      const r = distToSegmentSq(x, z, a[0], a[1], b[0], b[1]);
      if (r.d2 < best) best = r.d2;
    }
  }
  return Math.sqrt(best);
}

export function pondDist(x, z) {
  let best = 1e9;
  for (const p of PONDS) {
    const d = Math.hypot(x - p.x, z - p.z) - p.r;
    if (d < best) best = d;
  }
  return best;
}

/* Helper for distinct multi-scale impact craters (Mars & Moon maps!) */
function craterField(x, z, seed) {
  const spots = [
    [-340, -300, 145, 28], [460, 220, 170, 34], [-560, 240, 160, 30],
    [280, -640, 195, 38], [-220, 560, 175, 28], [720, -240, 220, 42],
    [-780, -440, 240, 40], [110, 740, 190, 30], [560, 580, 195, 34],
  ];
  let dh = 0;
  for (let i = 0; i < spots.length; i++) {
    const [cx, cz, rad, dep] = spots[i];
    const ox = Math.sin(seed * (i + 1)) * 90, oz = Math.cos(seed * (i + 2)) * 90;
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
  const L = ACTIVE_LAYOUT;
  const n1 = fbm2(x * 0.0028 + sd, z * 0.0028 + sd * 0.7, 4);
  const n2 = fbm2(x * 0.0095 + sd * 0.3, z * 0.0095 + 19.2, 3);
  const n3 = fbm2(x * 0.032, z * 0.032, 2);
  const dCenter = Math.hypot(x, z * 0.94);
  let h = 11.0;

  if (bt === 'canyon_mesa') {
    const raw = (n1 - 0.36) * 135;
    const terrace = Math.floor(raw / 24) * 24 + smoothstep(0.32, 0.68, ((raw % 24) + 24) % 24 / 24) * 24;
    h = 9 + terrace + (n2 - 0.5) * 10 + smoothstep(780, 1650, dCenter) * 95;
  } else if (bt === 'alpine_peaks') {
    const ridge = 1 - Math.abs(fbm2(x * 0.005 + sd, z * 0.005 - 3, 4) * 2 - 1);
    const crag = 1 - Math.abs(fbm2(x * 0.017 + 2, z * 0.017 + 5, 3) * 2 - 1);
    h = 8 + Math.pow(ridge, 1.55) * 145 + crag * 32 + smoothstep(560, 1550, dCenter) * 180;
  } else if (bt === 'ocean_coast') {
    // 3 real distinct islands surrounded by stormy ocean!
    const iMain = Math.exp(-((x - 40) ** 2 + (z - 0) ** 2) / (250 * 250)) * 22;
    const iWest = Math.exp(-((x + 580) ** 2 + (z - 20) ** 2) / (210 * 210)) * 24;
    const iEast = Math.exp(-((x - 640) ** 2 + (z + 60) ** 2) / (155 * 155)) * 28;
    const iNorth = Math.exp(-((x - 60) ** 2 + (z + 560) ** 2) / (155 * 155)) * 26;
    const iPeak = Math.exp(-((x + 760) ** 2 + (z + 580) ** 2) / (200 * 200)) * 78;
    h = -9.5 + Math.max(iMain, iWest, iEast, iNorth, iPeak) + (n1 - 0.4) * 16 + (n2 - 0.5) * 6;
  } else if (bt === 'jungle_ruins') {
    h = 10.5 + (n1 - 0.45) * 44 + (n2 - 0.5) * 12 + smoothstep(680, 1550, dCenter) * 135;
  } else if (bt === 'volcanic_caldera') {
    const ringDist = Math.abs(dCenter - 520);
    const rim = Math.exp(-(ringDist * ringDist) / (160 * 160)) * (42 + n2 * 22);
    const moat = Math.exp(-((dCenter - 285) ** 2) / (105 * 105)) * 26;
    const core = Math.exp(-(dCenter * dCenter) / (175 * 175)) * 15;
    const outerCone = smoothstep(820, 1680, dCenter) * 210;
    h = 6 + rim - moat + core + outerCone + (n1 - 0.5) * 18 + (n3 - 0.5) * 3;
  } else if (bt === 'mars_craters') {
    h = 13 + (n1 - 0.5) * 28 + (n2 - 0.5) * 11 + craterField(x, z, sd) + smoothstep(820, 1680, dCenter) * 110;
  } else if (bt === 'cyber_grid') {
    const gx = Math.abs(((x + 2400) % 240) - 120);
    const gz = Math.abs(((z + 2400) % 240) - 120);
    const canal = Math.abs(x) < 28 || Math.abs(z) < 28 || (dCenter > 460 && (gx < 16 || gz < 16));
    const blk = 7 + Math.floor(n1 * 3.5) * 11;
    h = canal ? -4.2 : (dCenter > 450 ? blk : 6.8);
    h += smoothstep(900, 1750, dCenter) * 120;
  } else if (bt === 'lunar_craters') {
    h = 12 + (n1 - 0.5) * 16 + craterField(x, z, sd) * 1.3 + smoothstep(840, 1700, dCenter) * 125;
  } else if (bt === 'void_islands') {
    // 7 distinct flat-topped monolith islands above glowing bioluminescent sea!
    const pads = L.flatPads;
    let best = -8.5 + n1 * 3.5;
    for (const p of pads) {
      const m = 1 - smoothstep(p.r * 0.85, p.r * 1.48, Math.hypot(x - p.x, z - p.z));
      if (m > 0) best = Math.max(best, lerp(-8.5, p.y, m));
    }
    const outer = smoothstep(950, 1750, dCenter) * 180;
    h = best + outer + (n2 - 0.5) * 2.5;
  } else {
    // Vanguard Valley: dramatic rolling Pacific-Northwest forest hills & distant snow-capped mountain ring!
    h = 12.0 + (n1 - 0.5) * 28 + (n2 - 0.5) * 9 + (n3 - 0.5) * 2.4;
    const mtnRing = smoothstep(660, 1520, dCenter);
    const ridgeBase = 1.0 - Math.abs(fbm2(x * 0.0055 + 2.4, z * 0.0055 - 3.1, 4) * 2.0 - 1.0);
    const crag = 1.0 - Math.abs(fbm2(x * 0.017 + 6.1, z * 0.017 + 1.9, 3) * 2.0 - 1.0);
    h += mtnRing * (42 + Math.pow(ridgeBase, 1.7) * 235 + crag * 42);
    // Elevate South Timber Bluff ridge slightly for the epic river-overlook hero view!
    const bluff = Math.exp(-((x + 18) ** 2 / (115 * 115) + (z - 285) ** 2 / (85 * 85))) * 15;
    h += bluff;
  }

  // Smooth river channels & ponds BEFORE flattening compounds/roads so bridges stay above water
  if (MAIN_RIVERS.length && bt !== 'cyber_grid') {
    const rd = riverDist(x, z);
    const halfW = bt === 'valley' ? 32 : bt === 'alpine_peaks' ? 30 : 28;
    const gorge = 1 - smoothstep(halfW * 0.62, halfW * 1.48, rd);
    if (gorge > 0) h = lerp(h, -3.6, gorge);
  }
  for (const p of PONDS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r * 1.38) {
      const m = 1 - smoothstep(p.r * 0.65, p.r * 1.32, d);
      h = lerp(h, WATER_Y - p.depth, m);
    }
  }

  // Flatten each compound pad for this world (so buildings & cabins NEVER float or sink!)
  if (L) {
    for (const pad of L.flatPads) {
      const d = Math.hypot(x - pad.x, z - pad.z);
      if (d < pad.r * 1.45) {
        const m = 1 - smoothstep(pad.r * 0.72, pad.r * 1.42, d);
        h = lerp(h, pad.y - 0.08, m);
      }
    }
    if (L.hasCityDeck) {
      const dk = L.hasCityDeck;
      const mx = 1 - smoothstep(dk.w * 0.44, dk.w * 0.56, Math.abs(x - dk.x));
      const mz = 1 - smoothstep(dk.d * 0.44, dk.d * 0.56, Math.abs(z - dk.z));
      const m = mx * mz;
      // Keep Neon Nexus glowing canals carved straight through the city deck!
      const isCanal = bt === 'cyber_grid' && (Math.abs(x) < 28 || Math.abs(z) < 28);
      if (m > 0 && !isCanal) h = lerp(h, dk.y - 0.08, m);
    }
    // Gently clear the Vanguard cabin sightline toward Pine River Bridge
    if (bt === 'valley' && z > 155 && z < 268 && Math.abs(x + 2) < 58) {
      const sight = (1 - smoothstep(28, 56, Math.abs(x + 2))) * smoothstep(158, 185, z) * (1 - smoothstep(252, 268, z));
      const ramp = 10.5 + smoothstep(160, 265, z) * 13.5;
      h = lerp(h, Math.min(h, ramp), sight * 0.65);
    }
  }

  // Smooth non-bridge road beds cleanly into terrain; keep bridge channels depressed below decks!
  for (const e of ROAD_EDGES) {
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    if (!na || !nb) continue;
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const dist = Math.sqrt(r.d2);
    if (e.bridge) {
      // Only depress interior of bridge span so river/bank terrain never pokes through the asphalt!
      if (r.t > 0.08 && r.t < 0.92 && dist < e.w * 0.95) {
        const deckY = lerp(na.y, nb.y, r.t) + Math.sin(r.t * Math.PI) * 2.2;
        const m = (1 - smoothstep(e.w * 0.52, e.w * 0.94, dist)) * Math.sin(r.t * Math.PI);
        h = lerp(h, Math.min(h, deckY - 1.9), clamp(m * 1.15, 0, 1));
      }
      continue;
    }
    if (dist < 18) h = lerp(h, lerp(na.y, nb.y, r.t) - 0.08, 1 - smoothstep(6.0, 17.5, dist));
  }
  return h;
}

export function terrainHeight(x, z) {
  let h = naturalTerrainHeight(x, z);
  if (ACTIVE_LAYOUT?.citadelCenter) {
    const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
    if (citD < 49.5) h = Math.max(h, CITADEL_Y);
  }
  for (const e of ROAD_EDGES) {
    if (!e.bridge) continue;
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    if (!na || !nb) continue;
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const hw = e.w * 0.5 + (e.curb ? 2.4 : 0.25);
    if (r.d2 <= hw * hw) h = Math.max(h, getRoadY(e, r.t) + (Math.sqrt(r.d2) > e.w * 0.5 && e.curb ? 0.36 : 0.20));
  }
  return h;
}

/* Exact visible walking/driving surface height shared identically by player, vehicles, traffic & NPCs! */
export function getSurfaceY(x, z, baseH = null) {
  let h = baseH !== null && Number.isFinite(baseH) ? baseH : naturalTerrainHeight(x, z);
  if (ACTIVE_LAYOUT?.citadelCenter) {
    const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
    if (citD < 49.5) h = Math.max(h, CITADEL_Y);
  }
  for (const e of ROAD_EDGES) {
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    if (!na || !nb) continue;
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const d = Math.sqrt(r.d2);
    const hw = e.w * 0.5;
    if (d <= hw) {
      const roadTop = getRoadY(e, r.t) + 0.20;
      if (e.bridge || Math.abs(roadTop - h) < 2.5) h = Math.max(h, roadTop);
    } else if (e.curb && d <= hw + 2.4) {
      const swTop = getRoadY(e, r.t) + 0.36;
      if (e.bridge || Math.abs(swTop - h) < 2.5) h = Math.max(h, swTop);
    }
  }
  return h;
}

export function isRoadSurface(x, z, margin = 0) {
  for (const e of ROAD_EDGES) {
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    if (!na || !nb) continue;
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    if (r.d2 <= (e.w * 0.5 + margin) ** 2) return true;
  }
  if (ACTIVE_LAYOUT?.citadelCenter) {
    const citD = Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z);
    if (citD > 26 - margin && citD < 50 + margin) return true;
  }
  return false;
}

export function isOnBridge(x, z, margin = 0) {
  for (const e of ROAD_EDGES) {
    if (!e.bridge) continue;
    const na = ROAD_NODES[e.a], nb = ROAD_NODES[e.b];
    if (!na || !nb) continue;
    const r = distToSegmentSq(x, z, na.x, na.z, nb.x, nb.z);
    const hw = e.w * 0.5 + (e.curb ? 2.4 : 0.3) + margin;
    if (r.d2 <= hw * hw) return true;
  }
  return false;
}

export function isInWater(x, z) {
  if (isOnBridge(x, z, -0.1)) return false;
  if (ACTIVE_LAYOUT?.citadelCenter && Math.hypot(x - CITADEL_CENTER.x, z - CITADEL_CENTER.z) < 51) return false;
  return naturalTerrainHeight(x, z) < WATER_Y - 0.15;
}

export function getRoadY(edge, t) {
  const na = ROAD_NODES[edge.a], nb = ROAD_NODES[edge.b];
  if (!na || !nb) return CITY_Y;
  return lerp(na.y, nb.y, t) + (edge.bridge ? Math.sin(t * Math.PI) * 2.2 : 0);
}
