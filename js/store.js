/* SURVIVOR SPARK — Spark Currency Store, Weapons, Upgrades, Outfits & Level Powers */

export const WEAPONS = [
  {
    id: 'carbine', name: 'MR-4 Recon Carbine', cost: 0,
    baseDmg: 26, rate: 0.12, mag: 30, reload: 1.3, spread: 0.05, range: 130, pellets: 1,
    color: 0xffdf99, role: 'Balanced auto rifle',
  },
  {
    id: 'smg', name: 'VX-9 Storm SMG', cost: 400,
    baseDmg: 17, rate: 0.072, mag: 44, reload: 1.05, spread: 0.07, range: 85, pellets: 1,
    color: 0x48e8ff, role: 'Blistering close-range fire rate',
  },
  {
    id: 'shotgun', name: 'M-12 Breacher Shotgun', cost: 650,
    baseDmg: 22, rate: 0.62, mag: 8, reload: 1.65, spread: 0.11, range: 48, pellets: 5,
    color: 0xff9a44, role: 'Devastating 5-pellet zombie stopper',
  },
  {
    id: 'sniper', name: 'SR-8 Rail Sniper', cost: 1100,
    baseDmg: 92, rate: 0.88, mag: 6, reload: 1.8, spread: 0.015, range: 220, pellets: 1,
    color: 0xc26eff, role: 'Extreme precision rail bolt',
  },
];

export const OUTFITS = [
  { id: 'recon',    name: 'Tactical Recon',     cost: 0,    jacket: 0x2c333d, pants: 0x282f38, armor: 0x626c7a, cape: 0x303640, accent: 0x38dcff, capeOn: true },
  { id: 'street',   name: 'Street Runner',      cost: 250,  jacket: 0x3c5268, pants: 0x1d232b, armor: 0x8d99a8, cape: 0x2d3e4f, accent: 0x48ffaa, capeOn: false },
  { id: 'desert',   name: 'Desert Nomad',       cost: 420,  jacket: 0x9c7b52, pants: 0x5c4730, armor: 0x463d34, cape: 0x7c5c3a, accent: 0xffc044, capeOn: true },
  { id: 'crimson',  name: 'Crimson Ronin',      cost: 680,  jacket: 0x781d26, pants: 0x1a181e, armor: 0x343840, cape: 0x8f1d2c, accent: 0xff4c62, capeOn: true },
  { id: 'cyber',    name: 'Cyber Pulse Suit',   cost: 950,  jacket: 0x1e223a, pants: 0x16192c, armor: 0x6272a4, cape: 0x2a1c4e, accent: 0xf052ff, capeOn: true },
  { id: 'sovereign',name: 'Golden Sovereign',   cost: 1500, jacket: 0x24262e, pants: 0x181a20, armor: 0xd4a438, cape: 0x3b2c12, accent: 0xffe066, capeOn: true },
];

export const POWERS = [
  { id: 'quick_reload', name: 'Sleight Reload',    reqLvl: 2,  cost: 180, desc: '-28% reload time on every weapon' },
  { id: 'stamina_pro',  name: 'Bio Stamina Core',  reqLvl: 4,  cost: 260, desc: '+50% sprint stamina regeneration' },
  { id: 'armor_plate',  name: 'Titanium Plating',  reqLvl: 6,  cost: 400, desc: '+45 Max HP shield bonus' },
  { id: 'explosive',    name: 'Spark Rounds',      reqLvl: 8,  cost: 650, desc: '+25% damage & splash blast on kills' },
  { id: 'hyper_dash',   name: 'Hyper Dash',        reqLvl: 10, cost: 850, desc: '-40% Dash [1] & Dodge [Q] cooldown' },
  { id: 'overcharge',   name: 'Overcharge EMP',    reqLvl: 12, cost: 1100, desc: 'EMP [3] deals 2× dmg & huge radius' },
];

export const VEH_UPGRADES = [
  { id: 'nitro', name: 'Plasma Nitro Boost', cost: 450, desc: 'Hold [Shift] inside any vehicle for +45% top speed!' },
  { id: 'armor_car', name: 'Reinforced Chassis', cost: 350, desc: '50% less collision damage on all vehicles' },
];

export function upgradeCost(currentLevel) {
  return 180 + (currentLevel - 1) * 220;
}

export function getWeaponStats(wSpec, upgradeLvl = 1, hasQuickReload = false, hasExplosive = false) {
  const mult = 1 + (upgradeLvl - 1) * 0.22;
  return {
    ...wSpec,
    dmg: Math.round(wSpec.baseDmg * mult * (hasExplosive ? 1.25 : 1)),
    mag: wSpec.mag + (upgradeLvl - 1) * Math.max(2, Math.round(wSpec.mag * 0.16)),
    reload: wSpec.reload * (hasQuickReload ? 0.72 : 1) * Math.max(0.7, 1 - (upgradeLvl - 1) * 0.06),
  };
}
