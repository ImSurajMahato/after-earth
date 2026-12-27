/* SURVIVOR SPARK — 10 Unique GTA-Style Multi-Difficulty Missions across 10 Playable Worlds */
import { CITADEL_CENTER, CITADEL_Y, CITY_Y } from './worldData.js';

export const MISSIONS = [
  {
    id: 0, worldId: 'vanguard', diff: 'EASY', spark: 250, xp: 200,
    title: 'The Drop',
    type: 'race_kill',
    objective: 'Cross South Arch Bridge checkpoints (0/3) & clear 4 Shamblers',
    checkpoints: [
      { x: 0, z: 128 },
      { x: 0, z: 72 },
      { x: 0, z: 14 },
    ],
    spawns: [
      { kind: 'shambler', x: -12, z: 2 },
      { kind: 'shambler', x: 10,  z: 4 },
      { kind: 'shambler', x: -6,  z: -14 },
      { kind: 'shambler', x: 6,   z: -20 },
    ],
    dialogue: [
      { who: 'OM-8', text: 'Welcome to Vanguard Valley, survivor. Grab the ATLAS X4 pullout vehicle [F] and hit the bridge checkpoints!' },
      { who: 'KAEL VANCE', text: 'Easy warm-up. Clear those shamblers at the plaza and bank our first Spark.' },
    ],
  },
  {
    id: 1, worldId: 'monsoon', diff: 'EASY', spark: 350, xp: 260,
    title: 'Night Shift Delivery',
    type: 'checkpoints',
    objective: 'Drive the rain-slicked harbor route (0/4)',
    checkpoints: [
      { x: 64, z: 28 },
      { x: 180, z: 32 },
      { x: 250, z: -80 },
      { x: 64, z: -80 },
    ],
    spawns: [
      { kind: 'shambler', x: 180, z: 24 },
      { kind: 'shambler', x: 246, z: -72 },
    ],
    dialogue: [
      { who: 'DISPATCH', text: 'Storm rolling over Monsoon Harbor. Hit all 4 coastal drop markers in any ride — nitro [Shift] helps!' },
    ],
  },
  {
    id: 2, worldId: 'verdant', diff: 'EASY', spark: 400, xp: 300,
    title: 'Dead Streets',
    type: 'eliminate',
    objective: 'Purge 8 infected zombies swarming the overgrown plaza',
    spawns: [
      { kind: 'shambler', x: -12, z: -18 },
      { kind: 'shambler', x: -18, z: -26 },
      { kind: 'shambler', x: -46, z: -32 },
      { kind: 'shambler', x: -14, z: -40 },
      { kind: 'shambler', x: 14,  z: -24 },
      { kind: 'shambler', x: 38,  z: -26 },
      { kind: 'runner',   x: 0,   z: -42 },
      { kind: 'runner',   x: -10, z: -30 },
    ],
    dialogue: [
      { who: 'OM-8', text: 'Bio-scan spiking across Verdant Overgrowth! Clear all 8 infected — headshots deal 2× CRIT damage!' },
    ],
  },
  {
    id: 3, worldId: 'vanguard', diff: 'MEDIUM', spark: 550, xp: 400,
    title: 'Signal Hijack',
    type: 'citadel_assault',
    objective: 'Disable Sentinels & Runners at Citadel Plaza, then meet Dr. Elena Lin [E]',
    spawns: [
      { kind: 'sentinel', x: -14, z: -122 },
      { kind: 'sentinel', x: 14,  z: -122 },
      { kind: 'sentinel', x: 0,   z: -112 },
      { kind: 'runner',   x: -8,  z: -118 },
      { kind: 'runner',   x: 8,   z: -118 },
    ],
    target: { x: CITADEL_CENTER.x + 2.5, z: CITADEL_CENTER.z + 1.5, r: 9 },
    dialogue: [
      { who: 'DR. ELENA LIN', text: 'Kael! Rogue drones and infected runners locked the Research Citadel doors. Use EMP [3] to stun them!' },
    ],
  },
  {
    id: 4, worldId: 'canyon', diff: 'MEDIUM', spark: 650, xp: 450,
    title: 'Red Dust Ambush',
    type: 'collect_and_kill',
    objective: 'Recover 3 black-box crates & defeat the Canyon ambush',
    crates: [
      { x: -196, z: -20 },
      { x: -220, z: 178 },
      { x: -80,  z: 224 },
    ],
    spawns: [
      { kind: 'runner', x: -190, z: -12 },
      { kind: 'runner', x: -214, z: 170 },
      { kind: 'brute',  x: -224, z: 186 },
      { kind: 'shambler', x: -85, z: 218 },
      { kind: 'shambler', x: -75, z: 228 },
    ],
    dialogue: [
      { who: 'DISPATCH', text: 'Convoy went dark in Red Canyon Badlands. Grab all 3 crates and watch out for the Armored Brute!' },
    ],
  },
  {
    id: 5, worldId: 'frostpeak', diff: 'MEDIUM', spark: 750, xp: 520,
    title: 'Frozen Convoy',
    type: 'race_kill',
    objective: 'Cross the Alpine Pass checkpoints (0/3) & defeat 2 Armored Brutes',
    checkpoints: [
      { x: 0, z: -110 },
      { x: 140, z: -220 },
      { x: 0, z: -290 },
    ],
    spawns: [
      { kind: 'brute',  x: -8, z: -286 },
      { kind: 'brute',  x: 10, z: -286 },
      { kind: 'runner', x: 0,  z: -280 },
    ],
    dialogue: [
      { who: 'OM-8', text: 'Blizzard visibility low at Frostpeak Tundra. Two Armored Brutes hold the North Alpine Pass!' },
    ],
  },
  {
    id: 6, worldId: 'neon', diff: 'HARD', spark: 950, xp: 650,
    title: 'Neon Blackout',
    type: 'collect_and_kill',
    objective: 'Heist 4 encrypted data cores in the rain-slicked cyber district',
    crates: [
      { x: -16, z: 22 },
      { x: 32,  z: 18 },
      { x: -12, z: -32 },
      { x: 32,  z: -48 },
    ],
    spawns: [
      { kind: 'sentinel', x: -14, z: 8 },
      { kind: 'sentinel', x: 24,  z: -44 },
      { kind: 'brute',    x: 0,   z: -24 },
      { kind: 'runner',   x: -18, z: -24 },
      { kind: 'runner',   x: 18,  z: -24 },
    ],
    dialogue: [
      { who: 'DR. ELENA LIN', text: 'Full cyber heist in Neon Nexus. Collect all 4 glowing cores and stay moving — use Dodge Roll [Q]!' },
    ],
  },
  {
    id: 7, worldId: 'helios', diff: 'HARD', spark: 1100, xp: 750,
    title: 'Low-G Breakout',
    type: 'eliminate',
    objective: 'Eliminate the Martian breach squad (8 targets)',
    spawns: [
      { kind: 'shambler', x: -20, z: -24 },
      { kind: 'runner',   x: 34,  z: -26 },
      { kind: 'runner',   x: 0,   z: -48 },
      { kind: 'sentinel', x: -16, z: -32 },
      { kind: 'sentinel', x: 16,  z: -32 },
      { kind: 'brute',    x: -6,  z: -74 },
      { kind: 'brute',    x: 8,   z: -74 },
      { kind: 'shambler', x: 0,   z: -26 },
    ],
    dialogue: [
      { who: 'OM-8', text: 'Helios Prime gravity at 55%! Jump higher, flank over obstacles, and clear the breached colony!' },
    ],
  },
  {
    id: 8, worldId: 'astraia', diff: 'HARD', spark: 1400, xp: 950,
    title: 'Lunar Containment',
    type: 'boss',
    objective: 'Defeat the LUNAR TITAN & escort zombies',
    spawns: [
      { kind: 'boss',     name: 'LUNAR TITAN', hp: 520, x: 0, z: -124 },
      { kind: 'runner',   x: -14, z: -116 },
      { kind: 'runner',   x: 14,  z: -116 },
      { kind: 'sentinel', x: 0,   z: -138 },
    ],
    dialogue: [
      { who: 'DISPATCH', text: 'Warning! Low-gravity anomaly detected on Astraia Moon. The Lunar Titan has broken containment!' },
    ],
  },
  {
    id: 9, worldId: 'voidrift', diff: 'EXTREME', spark: 2500, xp: 1500,
    title: 'Spark of the Rift',
    type: 'boss',
    objective: 'FINAL RAID: Defeat VEXUS — THE APEX TITAN',
    spawns: [
      { kind: 'boss',     name: 'VEXUS — APEX TITAN', hp: 820, x: 0, z: -130 },
      { kind: 'brute',    x: -16, z: -118 },
      { kind: 'brute',    x: 16,  z: -118 },
      { kind: 'sentinel', x: -12, z: -142 },
      { kind: 'sentinel', x: 12,  z: -142 },
      { kind: 'runner',   x: 0,   z: -108 },
    ],
    dialogue: [
      { who: 'DR. ELENA LIN', text: 'This is the Void Rift source. Bring down Vexus and claim the Ultimate Spark!' },
      { who: 'KAEL VANCE', text: 'Upgraded weapons locked and loaded. Let us finish this.' },
    ],
  },
];

export const DR_LIN_POS = { x: CITADEL_CENTER.x + 2.5, y: CITADEL_Y + 0.08, z: CITADEL_CENTER.z + 1.5 };
export { CITY_Y };
