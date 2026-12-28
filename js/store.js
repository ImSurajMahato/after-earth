/* SURVIVOR SPARK — Dual-Currency Store (Gold + Spark), AK-47M, Armor, Outfits, Backpacks,
   Masks, Glider Wings, Consumables, Daily Gift, Elite Pass, Skill Tree, Base Building & Achievements */

export const STORE_CATEGORIES = [
  { id: 'featured',    label: 'Featured' },
  { id: 'weapons',     label: 'Weapons' },
  { id: 'outfits',     label: 'Outfits' },
  { id: 'armor',       label: 'Armor' },
  { id: 'accessories', label: 'Masks & Gear' },
  { id: 'backpacks',   label: 'Backpacks & Wings' },
  { id: 'vehicles',    label: 'Vehicle Mods' },
  { id: 'boosters',    label: 'Consumables' },
];

export const WEAPONS = [
  {
    id: 'carbine', name: 'MR-4 Recon Carbine', cost: 0, origCost: 0, curr: 'spark', cat: 'weapons', isNew: false,
    baseDmg: 26, rate: 0.11, mag: 30, reload: 1.25, spread: 0.04, range: 165, pellets: 1, auto: true,
    color: 0xffdf99, role: 'Full-auto balanced tactical rifle', style: 'rifle',
    stats: ['Full-Auto 545 RPM', 'DMG 26', 'Range 165m'],
  },
  {
    id: 'ak47', name: 'AK-47M Vanguard', cost: 280, origCost: 450, curr: 'spark', cat: 'weapons', isNew: true,
    baseDmg: 32, rate: 0.092, mag: 36, reload: 1.45, spread: 0.055, range: 155, pellets: 1, auto: true,
    color: 0xffb84d, role: 'Blistering continuous full-auto AK-47', style: 'ak47',
    stats: ['Full-Auto 650 RPM', 'DMG 32', 'Mag 36'],
  },
  {
    id: 'smg', name: 'VX-9 Storm SMG', cost: 380, origCost: 600, curr: 'spark', cat: 'weapons', isNew: false,
    baseDmg: 18, rate: 0.068, mag: 46, reload: 1.0, spread: 0.065, range: 105, pellets: 1, auto: true,
    color: 0x48e8ff, role: 'Ultra-fast close-quarters shredder', style: 'smg',
    stats: ['Full-Auto 880 RPM', 'DMG 18', 'Mag 46'],
  },
  {
    id: 'plasma', name: 'PX-7 Plasma Rifle', cost: 520, origCost: 799, curr: 'spark', cat: 'weapons', isNew: true,
    baseDmg: 38, rate: 0.105, mag: 32, reload: 1.35, spread: 0.025, range: 210, pellets: 1, auto: true,
    color: 0x2ec8ff, role: 'High-energy cobalt beam auto rifle', style: 'plasma',
    stats: ['Full-Auto Energy', 'DMG 38', 'Range 210m'],
  },
  {
    id: 'shotgun', name: 'M-12 Breacher Shotgun', cost: 620, origCost: 890, curr: 'spark', cat: 'weapons', isNew: false,
    baseDmg: 24, rate: 0.56, mag: 8, reload: 1.55, spread: 0.105, range: 60, pellets: 5, auto: false,
    color: 0xff9a44, role: '5-pellet zombie & brute stopper', style: 'shotgun',
    stats: ['5×24 Pellets', 'High Knockback', 'Mag 8'],
  },
  {
    id: 'sniper', name: 'SR-8 Rail Sniper', cost: 980, origCost: 1350, curr: 'spark', cat: 'weapons', isNew: false,
    baseDmg: 112, rate: 0.82, mag: 6, reload: 1.75, spread: 0.008, range: 320, pellets: 1, auto: false,
    color: 0xc26eff, role: 'Extreme-range anti-boss railgun', style: 'sniper',
    stats: ['DMG 112', '2× CRIT Headshot', 'Range 320m'],
  },
  {
    id: 'blade', name: 'Energy Blade', cost: 499, origCost: 799, curr: 'spark', cat: 'weapons', isNew: true,
    baseDmg: 85, rate: 0.36, mag: 99, reload: 0.1, spread: 0.18, range: 6.5, pellets: 1, auto: true,
    color: 0x3ef0ff, role: 'Close-range neon plasma slash', style: 'blade',
    stats: ['Melee Slash', 'No Ammo Needed', 'DMG 85'],
  },
];

export const OUTFITS = [
  { id: 'recon',    name: 'Tactical Recon',   cost: 0,    origCost: 0,    isNew: false, jacket: 0x262d38, pants: 0x1e242e, armor: 0x4f5a6b, cape: 0x252c38, accent: 0x29b8ff, capeOn: true,  bonusHp: 0,  bonusSpd: 0,    stats: ['Starter Suit', 'Cobalt Core'] },
  { id: 'cyberwar', name: 'Cyber Warrior Set',cost: 599,  origCost: 999,  isNew: true,  jacket: 0x141a26, pants: 0x101520, armor: 0x2b3c58, cape: 0x151e2e, accent: 0x2e8bff, capeOn: true,  bonusHp: 25, bonusSpd: 0.08, stats: ['+25 Health', '+8% Speed', 'Armor Trim'] },
  { id: 'street',   name: 'Street Runner',    cost: 250,  origCost: 399,  isNew: false, jacket: 0x3c5268, pants: 0x1d232b, armor: 0x8d99a8, cape: 0x2d3e4f, accent: 0x48ffaa, capeOn: false, bonusHp: 0,  bonusSpd: 0.12, stats: ['+12% Speed', 'Light Agile'] },
  { id: 'desert',   name: 'Desert Nomad',     cost: 420,  origCost: 599,  isNew: false, jacket: 0x9c7b52, pants: 0x5c4730, armor: 0x463d34, cape: 0x7c5c3a, accent: 0xffc044, capeOn: true,  bonusHp: 15, bonusSpd: 0.04, stats: ['+15 Health', 'Desert Camo'] },
  { id: 'crimson',  name: 'Crimson Ronin',    cost: 680,  origCost: 950,  isNew: false, jacket: 0x6c1822, pants: 0x18151c, armor: 0x323842, cape: 0x841a28, accent: 0xff4c62, capeOn: true,  bonusHp: 20, bonusSpd: 0.08, stats: ['+20 Health', '+8% Speed'] },
  { id: 'arctic',   name: 'Arctic Vanguard',  cost: 520,  origCost: 780,  isNew: true,  jacket: 0xd0dae6, pants: 0x2e3948, armor: 0x6c7f96, cape: 0xaab8ca, accent: 0x5cd8ff, capeOn: true,  bonusHp: 20, bonusSpd: 0.05, stats: ['+20 Health', 'Frost Plating'] },
  { id: 'sovereign',name: 'Golden Sovereign', cost: 1199, origCost: 1699, isNew: true,  jacket: 0x22252e, pants: 0x181a20, armor: 0xd4a438, cape: 0x3b2c12, accent: 0xffe066, capeOn: true,  bonusHp: 40, bonusSpd: 0.10, stats: ['+40 Health', '+10% Speed'] },
];

export const GEAR_ITEMS = [
  // Armor Sets (stackable stat bonuses + visual accents)
  { id: 'arm_kevlar',   cat: 'armor', name: 'Reinforced Kevlar', cost: 220, origCost: 350, isNew: false, bonusHp: 20, armor: 0x4b5563, stats: ['+20 Armor HP', 'Light Plate'] },
  { id: 'arm_cyber',    cat: 'armor', name: 'Cyber Exo-Plate',   cost: 540, origCost: 899, isNew: true,  bonusHp: 50, armor: 0x2b3e5c, stats: ['+50 Armor HP', '+10% Crit DEF'] },
  // Accessories (Masks / Helmets)
  { id: 'mask_half',    cat: 'accessories', name: 'Tactical Respirator', cost: 180, origCost: 299, isNew: true, mask: 'halfmask', stats: ['Cyber Half-Mask', 'Visual 360°'] },
  { id: 'mask_elite',   cat: 'accessories', name: 'Elite Visor Helmet',  cost: 299, origCost: 499, isNew: true, mask: 'elite',    stats: ['Full Visor Helm', '+15 Armor HP'], bonusHp: 15 },
  // Backpacks & Glider Wings
  { id: 'pack_tech',    cat: 'backpacks', name: 'Tech Backpack',  cost: 340, origCost: 599, isNew: true, backpack: 'tactical', stats: ['+40% Ammo Reserve', 'Glowing Pack'] },
  { id: 'pack_heavy',   cat: 'backpacks', name: 'Expedition Rig', cost: 480, origCost: 750, isNew: false, backpack: 'heavy',   stats: ['+60% Ammo Reserve', 'Comms Antenna'] },
  { id: 'wing_jet',     cat: 'backpacks', name: 'Aero Glider',    cost: 599, origCost: 999, isNew: true, wings: 'jetpack',     stats: ['Reduced Fall Speed', 'Twin Thrusters'] },
  { id: 'wing_energy',  cat: 'backpacks', name: 'Energy Wings',   cost: 399, origCost: 699, isNew: true, wings: 'energy',      stats: ['Glowing Plasma Wings', 'Jump Boost +18%'] },
];

export const POWERS = [
  { id: 'quick_reload', name: 'Sleight Reload',   reqLvl: 2,  cost: 180, desc: '-28% reload time on every weapon' },
  { id: 'stamina_pro',  name: 'Bio Stamina Core', reqLvl: 4,  cost: 260, desc: '+50% sprint stamina regeneration' },
  { id: 'armor_plate',  name: 'Titanium Plating', reqLvl: 6,  cost: 400, desc: '+45 Max HP shield bonus' },
  { id: 'explosive',    name: 'Spark Rounds',     reqLvl: 8,  cost: 650, desc: '+25% damage & blast VFX on kills' },
  { id: 'hyper_dash',   name: 'Hyper Dash',       reqLvl: 10, cost: 850, desc: '-40% Dash [1] & Dodge [Q] cooldown' },
  { id: 'overcharge',   name: 'Overcharge EMP',   reqLvl: 12, cost: 1100, desc: 'EMP [3] deals 2× dmg & huge radius' },
];

export const VEH_UPGRADES = [
  { id: 'nitro',     cat: 'vehicles', name: 'Plasma Nitro Boost', cost: 450, origCost: 699, isNew: true,  desc: 'Hold [Shift] inside any vehicle for +45% top speed!', stats: ['+45% Top Speed', 'Blue Exhaust'] },
  { id: 'armor_car', cat: 'vehicles', name: 'Reinforced Chassis', cost: 350, origCost: 550, isNew: false, desc: '50% less collision damage on all vehicles',          stats: ['-50% Crash DMG', 'Heavy Bumper'] },
  { id: 'gold_rims', cat: 'vehicles', name: 'Sovereign Aero Kit', cost: 280, origCost: 420, isNew: true,  desc: 'Unlock wider grip & faster cornering across all cars',stats: ['+25% Tire Grip', 'Track Tuning'] },
];

export const CONSUMABLES = [
  { id: 'medkit',  cat: 'boosters', name: 'Med Kit (x3)',      cost: 99,  origCost: 149, isNew: false, desc: 'Instant +65 HP recovery packs ([2] or Inventory)', stats: ['+3 Medkits', '+65 HP each'] },
  { id: 'energy',  cat: 'boosters', name: 'Energy Drink (x3)', cost: 99,  origCost: 149, isNew: false, desc: 'Boosts stamina regen & +20% speed for 20s',       stats: ['+3 Drinks', '20s Sprint Surge'] },
  { id: 'grenade', cat: 'boosters', name: 'Frag Grenade (x3)', cost: 149, origCost: 249, isNew: true,  desc: 'Press [5] to throw high-damage AoE grenades!',     stats: ['+3 Grenades', '220 Blast DMG'] },
];

export const SKILL_TREE = [
  // Combat Branch
  { id: 'c_dmg1',  branch: 'Combat',   name: 'Hollow Point I',   costSp: 1, req: null,    desc: '+12% weapon damage' },
  { id: 'c_crit1', branch: 'Combat',   name: 'Deadeye Optics',   costSp: 1, req: 'c_dmg1',desc: 'Headshot CRIT multiplier 2.5×' },
  { id: 'c_rof1',  branch: 'Combat',   name: 'Hair Trigger',     costSp: 2, req: 'c_crit1',desc: '+18% faster fire rate' },
  // Mobility Branch
  { id: 'm_spd1',  branch: 'Mobility', name: 'Tactical Stride',  costSp: 1, req: null,    desc: '+10% run & sprint speed' },
  { id: 'm_jmp1',  branch: 'Mobility', name: 'Exosuit Springs',  costSp: 1, req: 'm_spd1',desc: '+22% jump height & climbing' },
  { id: 'm_dod1',  branch: 'Mobility', name: 'Ghost Roll',       costSp: 2, req: 'm_jmp1',desc: 'Dodge [Q] costs 50% less stamina' },
  // Tech / Survival Branch
  { id: 't_hp1',   branch: 'Survival', name: 'Nano Weave I',     costSp: 1, req: null,    desc: '+30 Max HP' },
  { id: 't_sp1',   branch: 'Survival', name: 'Spark Scavenger',  costSp: 1, req: 't_hp1', desc: '+25% Spark & Gold from kills' },
  { id: 't_emp1',  branch: 'Survival', name: 'Arc Capacitor',    costSp: 2, req: 't_sp1', desc: 'EMP [3] & Grenade [5] +35% radius' },
];

export const BASE_MODULES = [
  { id: 'core',   name: 'Command Core',    maxLvl: 3, cost: 260, desc: 'Upgrades outpost HQ beacon & unlocks +80 Gold/min passive income' },
  { id: 'armory', name: 'Weapon Armory',   maxLvl: 3, cost: 300, desc: '+8% global weapon damage per level & larger reserve ammo' },
  { id: 'medbay', name: 'Med Bay Dome',    maxLvl: 3, cost: 240, desc: 'Auto-regenerates +2 HP/sec near base & +15 Max HP per level' },
  { id: 'turret', name: 'Defense Turret',  maxLvl: 3, cost: 340, desc: 'Automated rooftop plasma turret guarding Overlook Ridge' },
  { id: 'garage', name: 'Garage Landing Pad', maxLvl: 2, cost: 320, desc: 'Builds an illuminated vehicle helipad & auto-repairs cars' },
  { id: 'solar',  name: 'Solar Spark Array', maxLvl: 3, cost: 220, desc: 'Generates passive ⚡ Spark every minute while exploring' },
];

export const ACHIEVEMENTS = [
  { id: 'first_blood', name: 'First Contact',    desc: 'Defeat your first enemy',          rewardSpark: 100, rewardGold: 200 },
  { id: 'hunter_10',   name: 'Apex Hunter',      desc: 'Defeat 10 enemies',                rewardSpark: 200, rewardGold: 500 },
  { id: 'combo_5',     name: 'Unstoppable',      desc: 'Reach a 5× combat combo streak',   rewardSpark: 150, rewardGold: 300 },
  { id: 'headshot_5',  name: 'Sharpshooter',     desc: 'Land 5 critical headshots',        rewardSpark: 200, rewardGold: 400 },
  { id: 'world_3',     name: 'World Hopper',     desc: 'Visit 3 different biome worlds',   rewardSpark: 250, rewardGold: 500 },
  { id: 'world_10',    name: 'Multiverse Master',desc: 'Visit all 10 playable worlds',     rewardSpark: 1000, rewardGold: 2500 },
  { id: 'mission_3',   name: 'Field Operative',  desc: 'Complete 3 missions',              rewardSpark: 300, rewardGold: 600 },
  { id: 'base_build',  name: 'Architect',        desc: 'Build or upgrade 2 Base modules',  rewardSpark: 220, rewardGold: 500 },
  { id: 'fashion',     name: 'Style Icon',       desc: 'Customize outfit, mask or hair',   rewardSpark: 120, rewardGold: 250 },
  { id: 'photo_1',     name: 'Cinematographer',  desc: 'Capture a screenshot in Photo Mode',rewardSpark: 100, rewardGold: 200 },
];

export const ELITE_PASS_TIERS = [
  { lvl: 2,  rewardSpark: 150, rewardGold: 400,  label: 'Tier 2: +150 ⚡ & 400 🪙' },
  { lvl: 4,  rewardSpark: 250, rewardGold: 700,  label: 'Tier 4: +250 ⚡ & 700 🪙' },
  { lvl: 6,  rewardSpark: 400, rewardGold: 1200, label: 'Tier 6: +400 ⚡ & 1200 🪙' },
  { lvl: 8,  rewardSpark: 600, rewardGold: 1800, label: 'Tier 8: +600 ⚡ & 1800 🪙' },
  { lvl: 10, rewardSpark: 900, rewardGold: 2500, label: 'Tier 10: +900 ⚡ & 2500 🪙' },
];

export function upgradeCost(currentLevel) {
  return 180 + (currentLevel - 1) * 220;
}

export function getWeaponStats(wSpec, upgradeLvl = 1, mods = {}) {
  const mult = 1 + (upgradeLvl - 1) * 0.22;
  const dmgMult = mult * (mods.explosive ? 1.25 : 1) * (mods.skillDmg ? 1.12 : 1) * (1 + (mods.armoryLvl || 0) * 0.08);
  const rateMult = mods.skillRof ? 0.82 : 1.0;
  return {
    ...wSpec,
    dmg: Math.round(wSpec.baseDmg * dmgMult),
    rate: wSpec.rate * rateMult,
    mag: wSpec.mag + (upgradeLvl - 1) * Math.max(2, Math.round(wSpec.mag * 0.16)),
    reload: wSpec.reload * (mods.quickReload ? 0.72 : 1) * Math.max(0.68, 1 - (upgradeLvl - 1) * 0.06),
  };
}
