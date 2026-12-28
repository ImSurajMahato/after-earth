/* SURVIVOR SPARK — 12 Rich Missions covering ALL 8 Mission Types:
   MAIN STORY, SIDE, RESCUE, EXPLORATION, INVESTIGATION, SURVIVAL, SECRET, BOSS
   across ALL 10 distinct biome worlds — with Branching Story Dialogue Choices! */
import { CITADEL_CENTER, CITADEL_Y, CITY_Y } from './worldData.js';

export const MISSIONS = [
  {
    id: 0, worldId: 'vanguard', diff: 'EASY', kind: 'MAIN STORY', spark: 250, gold: 500, xp: 220,
    title: 'The Drop',
    type: 'race_kill',
    objective: 'Cross South Arch Bridge (0/3) & clear 4 Shamblers',
    checkpoints: [{ x: 0, z: 128 }, { x: 0, z: 72 }, { x: 0, z: 14 }],
    spawns: [
      { kind: 'shambler', x: -12, z: 2 }, { kind: 'shambler', x: 10, z: 4 },
      { kind: 'shambler', x: -6, z: -14 }, { kind: 'shambler', x: 6, z: -20 },
    ],
    dialogue: [
      { who: 'OM-8', text: 'Welcome to Vanguard Valley! Grab ATLAS X4 [F] or sprint down South Arch Bridge. Hold LMB for continuous auto-fire!' },
    ],
  },
  {
    id: 1, worldId: 'monsoon', diff: 'EASY', kind: 'SIDE', spark: 320, gold: 700, xp: 260,
    title: 'Coastal Storm Run',
    type: 'checkpoints',
    objective: 'Race the stormy ocean coast highway checkpoints (0/4)',
    checkpoints: [{ x: 64, z: 28 }, { x: 210, z: 32 }, { x: 290, z: -90 }, { x: 64, z: -80 }],
    spawns: [{ kind: 'shambler', x: 204, z: 24 }, { kind: 'shambler', x: 282, z: -82 }],
    dialogue: [
      { who: 'DISPATCH', text: 'Monsoon Harbor island is surrounded by rough ocean! Hit all 4 coastal drop beacons in the rain.' },
    ],
  },
  {
    id: 2, worldId: 'verdant', diff: 'EASY', kind: 'SURVIVAL', spark: 400, gold: 850, xp: 310,
    title: 'Jungle Outbreak',
    type: 'eliminate',
    objective: 'Survive & purge 8 infected in the overgrown ruins',
    spawns: [
      { kind: 'shambler', x: -12, z: -18 }, { kind: 'shambler', x: -18, z: -26 },
      { kind: 'shambler', x: -46, z: -32 }, { kind: 'shambler', x: -14, z: -40 },
      { kind: 'shambler', x: 14, z: -24 },  { kind: 'shambler', x: 38, z: -26 },
      { kind: 'runner', x: 0, z: -42 },     { kind: 'runner', x: -10, z: -30 },
    ],
    dialogue: [
      { who: 'OM-8', text: 'Bio-scan surging across Verdant Overgrowth! Hold LMB with AK-47M or MR-4 and aim for 2× CRIT headshots.' },
    ],
  },
  {
    id: 3, worldId: 'vanguard', diff: 'MEDIUM', kind: 'MAIN STORY', spark: 550, gold: 1100, xp: 420,
    title: 'Signal Hijack',
    type: 'citadel_assault',
    objective: 'Clear aerial Sentinels & Runners at Citadel, then talk to Dr. Lin [E]',
    spawns: [
      { kind: 'sentinel', x: -14, z: -122 }, { kind: 'sentinel', x: 14, z: -122 },
      { kind: 'sentinel', x: 0, z: -112 },   { kind: 'runner', x: -8, z: -118 },
      { kind: 'runner', x: 8, z: -118 },
    ],
    target: { x: CITADEL_CENTER.x + 2.5, z: CITADEL_CENTER.z + 1.5, r: 9 },
    dialogue: [
      { who: 'DR. ELENA LIN', text: 'Aim UP to shoot down those aerial Sentinels! Once clear, meet me inside the Citadel lobby [E].' },
    ],
    choices: [
      { label: 'Share Signal Core with Dr. Lin (+Honor)', spark: 200, gold: 600, align: 'Guardian', outcome: 'Dr. Lin upgraded your outpost telemetry! (+200 ⚡, +600 🪙)' },
      { label: 'Copy Core for Shadow Syndicate (+Gold)', spark: 450, gold: 1200, align: 'Renegade', outcome: 'Syndicate wired a massive bounty into your account! (+450 ⚡, +1200 🪙)' },
    ],
  },
  {
    id: 4, worldId: 'canyon', diff: 'MEDIUM', kind: 'RESCUE', spark: 620, gold: 1200, xp: 460,
    title: 'Red Mesa Rescue',
    type: 'collect_and_kill',
    objective: 'Recover 3 stranded medic pods & clear the mesa ambush',
    crates: [{ x: -196, z: -20 }, { x: -246, z: 205 }, { x: -90, z: 264 }],
    spawns: [
      { kind: 'runner', x: -190, z: -12 }, { kind: 'runner', x: -240, z: 198 },
      { kind: 'brute', x: -252, z: 214 },  { kind: 'shambler', x: -95, z: 256 },
      { kind: 'shambler', x: -82, z: 268 },
    ],
    dialogue: [
      { who: 'MEDIC VOSS', text: 'Our convoy crashed beneath the Red Canyon Mesas! Retrieve our 3 pods before the Armored Brute finds us.' },
    ],
    choices: [
      { label: 'Evacuate Medic Team (+HP Bonus)', spark: 180, gold: 500, align: 'Guardian', outcome: 'Survivors boosted Med Bay morale! (+180 ⚡, +500 🪙)' },
      { label: 'Loot Raider Fuel Cache (+Spark)', spark: 400, gold: 900, align: 'Renegade', outcome: 'High-grade Spark fuel secured! (+400 ⚡, +900 🪙)' },
    ],
  },
  {
    id: 5, worldId: 'frostpeak', diff: 'MEDIUM', kind: 'EXPLORATION', spark: 700, gold: 1400, xp: 520,
    title: 'Frozen Glacier Pass',
    type: 'race_kill',
    objective: 'Scout Alpine Pass beacons (0/3) & defeat 2 Armored Brutes',
    checkpoints: [{ x: 0, z: -110 }, { x: 160, z: -240 }, { x: 0, z: -340 }],
    spawns: [{ kind: 'brute', x: -8, z: -332 }, { kind: 'brute', x: 10, z: -332 }, { kind: 'runner', x: 0, z: -324 }],
    dialogue: [
      { who: 'OM-8', text: 'Glacier peaks ahead in Frostpeak Tundra! Reach the North Alpine Pass beacon and clear the heavy brutes.' },
    ],
  },
  {
    id: 6, worldId: 'neon', diff: 'HARD', kind: 'INVESTIGATION', spark: 920, gold: 1800, xp: 660,
    title: 'Neon Blackout',
    type: 'collect_and_kill',
    objective: 'Hack 4 encrypted cyber cores & neutralize defense squad',
    crates: [{ x: -16, z: 22 }, { x: 32, z: 18 }, { x: -12, z: -32 }, { x: 32, z: -38 }],
    spawns: [
      { kind: 'sentinel', x: -14, z: 8 }, { kind: 'sentinel', x: 22, z: -36 },
      { kind: 'brute', x: 0, z: -24 },    { kind: 'runner', x: -18, z: -24 },
      { kind: 'runner', x: 18, z: -24 },
    ],
    dialogue: [
      { who: 'DR. ELENA LIN', text: 'Someone sabotaged the Neon Nexus canals. Recover all 4 data cores to trace the mole!' },
    ],
  },
  {
    id: 7, worldId: 'caldera', diff: 'HARD', kind: 'SURVIVAL', spark: 1020, gold: 2000, xp: 720,
    title: 'Ring of Magma',
    type: 'eliminate',
    objective: 'Defeat the obsidian lava breach pack (8 hostiles)',
    spawns: [
      { kind: 'shambler', x: -16, z: 18 }, { kind: 'shambler', x: 16, z: 18 },
      { kind: 'runner', x: -14, z: -24 },  { kind: 'runner', x: 14, z: -24 },
      { kind: 'brute', x: -6, z: -46 },    { kind: 'brute', x: 8, z: -46 },
      { kind: 'sentinel', x: -16, z: -32 },{ kind: 'sentinel', x: 16, z: -32 },
    ],
    dialogue: [
      { who: 'OM-8', text: 'Warning: Ember Caldera molten moat ahead — stay on stone or asphalt and throw grenades [5]!' },
    ],
  },
  {
    id: 8, worldId: 'helios', diff: 'HARD', kind: 'SECRET', spark: 1180, gold: 2300, xp: 800,
    title: 'Hidden Martian Lab',
    type: 'collect_and_kill',
    objective: 'Uncover 3 sealed Ares crates in low gravity & clear guards',
    crates: [{ x: 0, z: -26 }, { x: 34, z: -26 }, { x: -14, z: -40 }],
    spawns: [
      { kind: 'shambler', x: -20, z: -24 }, { kind: 'runner', x: 34, z: -26 },
      { kind: 'sentinel', x: -16, z: -32 }, { kind: 'sentinel', x: 16, z: -32 },
      { kind: 'brute', x: -6, z: -74 },     { kind: 'brute', x: 8, z: -74 },
    ],
    dialogue: [
      { who: 'UNKNOWN SIGNAL', text: 'Secret transmission decoded from Helios Prime craters. Low gravity online — jump higher and aim up!' },
    ],
  },
  {
    id: 9, worldId: 'astraia', diff: 'HARD', kind: 'BOSS', spark: 1450, gold: 2900, xp: 980,
    title: 'Lunar Containment',
    type: 'boss',
    objective: 'Defeat the LUNAR TITAN & escort drones',
    spawns: [
      { kind: 'boss', name: 'LUNAR TITAN', hp: 560, x: 0, z: -124 },
      { kind: 'runner', x: -14, z: -116 }, { kind: 'runner', x: 14, z: -116 },
      { kind: 'sentinel', x: 0, z: -138 },
    ],
    dialogue: [
      { who: 'DISPATCH', text: 'Low-gravity Lunar Crater alert! Use your Plasma Rifle or Rail Sniper to bring down the Lunar Titan.' },
    ],
  },
  {
    id: 10, worldId: 'voidrift', diff: 'EXTREME', kind: 'BOSS', spark: 2600, gold: 5000, xp: 1500,
    title: 'Spark of the Rift',
    type: 'boss',
    objective: 'FINAL RAID: Defeat VEXUS — THE APEX TITAN',
    spawns: [
      { kind: 'boss', name: 'VEXUS — APEX TITAN', hp: 860, x: 0, z: -130 },
      { kind: 'brute', x: -16, z: -118 }, { kind: 'brute', x: 16, z: -118 },
      { kind: 'sentinel', x: -12, z: -142 }, { kind: 'sentinel', x: 12, z: -142 },
      { kind: 'runner', x: 0, z: -108 },
    ],
    dialogue: [
      { who: 'DR. ELENA LIN', text: 'This is the Void Rift source! Defeat Vexus and decide the fate of every world.' },
    ],
    choices: [
      { label: 'Seal the Rift Forever (Peace Ending)', spark: 1000, gold: 3000, align: 'Savior', outcome: 'Every biome stabilizes in golden peace! (+1000 ⚡, +3000 🪙)' },
      { label: 'Harvest the Rift Spark (Legend Ending)', spark: 2000, gold: 4500, align: 'Conqueror', outcome: 'Infinite Spark surges through your armor! (+2000 ⚡, +4500 🪙)' },
    ],
  },
];

export const DR_LIN_POS = { x: CITADEL_CENTER.x + 2.5, y: CITADEL_Y + 0.08, z: CITADEL_CENTER.z + 1.5 };
export { CITY_Y };
