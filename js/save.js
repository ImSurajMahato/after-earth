/* AFTER EARTH — 3-Slot Local Save System + Optional Cloud Sync (net.js) */
import { api } from './net.js';

const PREFIX = 'survivor_spark_slot_';
const SETTINGS_KEY = 'survivor_spark_settings_v1';
export const SLOT_COUNT = 3;

export function loadSettings() {
  try {
    return Object.assign({
      sens: 1.0,
      invertY: false,
      sound: true,
      vol: 0.55,
      quality: 'high',
      cam: 'tpp',
      showFps: false,
      weatherMode: 'auto',
      timeMode: 'auto',
      autoAim: true,
      platform: '',
      planarRefl: true,
      volumetric: true,
      motionBlur: true,
      showDrone: false,
    }, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch (e) {
    return { sens: 1, invertY: false, sound: true, vol: 0.55, quality: 'high', cam: 'tpp', showFps: false, weatherMode: 'auto', timeMode: 'auto', autoAim: true, platform: '', planarRefl: true, volumetric: true, motionBlur: true, showDrone: false };
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) {}
}

export function listSlots() {
  const out = [];
  for (let i = 0; i < SLOT_COUNT; i++) {
    try {
      const raw = localStorage.getItem(PREFIX + i);
      out.push(raw ? JSON.parse(raw) : null);
    } catch (e) {
      out.push(null);
    }
  }
  return out;
}

export function saveSlot(index, payload) {
  const record = Object.assign({}, payload, { savedAt: Date.now(), slot: index });
  try {
    localStorage.setItem(PREFIX + index, JSON.stringify(record));
  } catch (e) {
    return false;
  }
  if (api.loggedIn) {
    api.save({ name: api.user, mission: record.missionIdx, score: record.xp, ...record }).catch(() => {});
  }
  return true;
}

export function loadSlot(index) {
  try {
    const raw = localStorage.getItem(PREFIX + index);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export function latestSlotIndex() {
  const slots = listSlots();
  let best = -1, bestT = 0;
  slots.forEach((s, i) => {
    if (s && (s.savedAt || 0) > bestT) { bestT = s.savedAt; best = i; }
  });
  return best;
}

export function formatSlotTime(ts) {
  if (!ts) return 'Empty';
  const d = new Date(ts);
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
