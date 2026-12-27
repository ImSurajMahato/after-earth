/* AFTER EARTH — Original Story Mission Vertical Slice & Side Activities
   Main Mission: "Reach the Research Facility" (matches Screenshot 1 objective!) */
import { CITADEL_CENTER, CITADEL_Y } from './worldData.js';

export const MAIN_MISSION = [
  {
    id: 0,
    title: 'Reach the Research Facility',
    objective: 'Descend Overlook Ridge to the South Arch Bridge',
    target: { x: 0, z: 86, r: 16 },
    dialogue: [
      { who: 'OM-8', text: 'Signal telemetry confirmed across the canyon. That glowing spire ahead is the Research Citadel.' },
      { who: 'KAEL VANCE', text: 'Forty-seven days of silence... and the lights are still on. Let us take the ridge road down.' },
      { who: 'OM-8', text: 'Tip: an ATLAS X4 SUV is parked on your right pullout [F to drive], or descend on foot.' },
    ],
  },
  {
    id: 1,
    title: 'Reach the Research Facility',
    objective: 'Cross Vanguard City to the Citadel Causeway',
    target: { x: 0, z: -116, r: 18 },
    dialogue: [
      { who: 'DR. ELENA LIN', text: '[Static] ...Kael? If you can hear this, do not trust the Citadel defense grid.' },
      { who: 'OM-8', text: 'Traffic lights and city systems remain online. Meridian Garage [east] can repaint or repair vehicles.' },
    ],
  },
  {
    id: 2,
    title: 'Reach the Research Facility',
    objective: 'Disable rogue Sentinel Drones guarding the plaza (0/3)',
    target: { x: 0, z: -124, r: 12 },
    dialogue: [
      { who: 'OM-8', text: 'Warning! Three armored Sentinel drones are locking onto us near the lobby doors!' },
      { who: 'KAEL VANCE', text: 'Use [LMB] rifle fire or press [3] for an EMP Pulse to stun them.' },
    ],
  },
  {
    id: 3,
    title: 'Reach the Research Facility',
    objective: 'Enter the Citadel lobby & sync with Dr. Elena Lin [E]',
    target: { x: CITADEL_CENTER.x, z: CITADEL_CENTER.z + 2, r: 9 },
    dialogue: [
      { who: 'OM-8', text: 'Perimeter clear. Lobby glass doors unlocked—head inside to the Signal Core.' },
    ],
  },
  {
    id: 4,
    title: 'Signal Restored — Free Roam',
    objective: 'Explore Vanguard City, recover 3 Signal Shards or race the bridge!',
    target: null,
    dialogue: [
      { who: 'DR. ELENA LIN', text: 'You made it! The Citadel core was shielding the valley from the orbital blackout pulse.' },
      { who: 'KAEL VANCE', text: 'Then we just brought the whole sector back online. What now?' },
      { who: 'DR. ELENA LIN', text: 'Three encrypted Signal Shards remain across the district. Drive, explore, and recover them anytime.' },
    ],
  },
];

export const DR_LIN_POS = { x: CITADEL_CENTER.x + 2.5, y: CITADEL_Y + 0.08, z: CITADEL_CENTER.z + 1.5 };

export const SENTINEL_SPAWNS = [
  { x: -12, y: CITADEL_Y + 3.4, z: -122 },
  { x: 12,  y: CITADEL_Y + 3.4, z: -122 },
  { x: 0,   y: CITADEL_Y + 4.0, z: -112 },
];
