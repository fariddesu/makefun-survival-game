// Core balance, world constants, crafting recipes, and creature definitions for Embervale.

export const VIEW = {
  width: 1280,
  height: 800,
};

export const WORLD = {
  width: 2800,
  height: 2200,
  clearingRadius: 210,
  borderPadding: 90,
};

export const TIMING = {
  fixedStep: 1 / 60,
  dayDurationSec: 96,
  dawnEnd: 0.14,
  dayEnd: 0.56,
  duskEnd: 0.70,
};

export const PLAYER_CFG = {
  radius: 17,
  speed: 228,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerDrainPerSec: 0.92,
  starveDamagePerSec: 4.5,
  freezeDamagePerSec: 3.2,
  warmthNightDrainPerSec: 2.8,
  warmthDayRecoverPerSec: 5.5,
  warmthFireRecoverPerSec: 18.0,
  regenHungerThreshold: 65,
  regenHealthPerSec: 1.4,
  baseReach: 74,
  spearReach: 106,
  baseDamage: 18,
  spearDamage: 34,
  swingDuration: 0.24,
  swingCooldown: 0.32,
  invulnDuration: 0.55,
};

export const RESOURCE_TYPES = {
  tree: {
    id: 'tree',
    label: 'Pine Tree',
    radius: 26,
    hp: 3,
    yieldItem: 'wood',
    yieldAmount: 3,
    hitYield: 1,
    regrowSec: 88,
  },
  rock: {
    id: 'rock',
    label: 'Flint Outcrop',
    radius: 25,
    hp: 4,
    yieldItem: 'stone',
    yieldAmount: 3,
    hitYield: 1,
    regrowSec: 115,
  },
  bush: {
    id: 'bush',
    label: 'Cloudberry Bush',
    radius: 20,
    hp: 2,
    yieldItem: 'berries',
    yieldAmount: 3,
    hitYield: 1,
    regrowSec: 52,
  },
};

export const FOOD_EFFECTS = {
  berries: { hunger: 22, health: 4, label: 'Wild Berries' },
  stew: { hunger: 56, health: 22, warmth: 18, label: 'Hearth Stew' },
};

export const RECIPES = [
  {
    id: 'campfire',
    hotkey: '1',
    name: 'Campfire',
    kind: 'structure',
    cost: { wood: 4, stone: 2 },
    radius: 24,
    hp: 110,
    lightRadius: 270,
    fuelMax: 100,
    fuelDrainPerSec: 1.25,
    desc: 'Warmth, safe light radius & cooking',
  },
  {
    id: 'wood_wall',
    hotkey: '2',
    name: 'Timber Wall',
    kind: 'structure',
    cost: { wood: 3 },
    radius: 24,
    hp: 140,
    desc: 'Palisade log barrier blocking beasts',
  },
  {
    id: 'stone_wall',
    hotkey: '3',
    name: 'Stone Bulwark',
    kind: 'structure',
    cost: { wood: 2, stone: 3 },
    radius: 26,
    hp: 280,
    desc: 'Heavy flint bastion against night packs',
  },
  {
    id: 'spike_trap',
    hotkey: '4',
    name: 'Spike Trap',
    kind: 'structure',
    cost: { wood: 2, stone: 2 },
    radius: 21,
    hp: 95,
    damage: 24,
    desc: 'Pierces & slows pursuing creatures',
  },
  {
    id: 'flint_spear',
    hotkey: '5',
    name: 'Flint Spear',
    kind: 'craft',
    cost: { wood: 3, stone: 2 },
    desc: 'Long reach & 34 combat damage',
  },
  {
    id: 'hearth_stew',
    hotkey: '6',
    name: 'Hearth Stew',
    kind: 'craft',
    cost: { berries: 2 },
    requiresFire: true,
    desc: 'Cook near fire: +56 Hunger, +22 HP',
  },
];

export const CREATURE_TYPES = {
  wolf: {
    id: 'wolf',
    name: 'Ash Wolf',
    radius: 17,
    hp: 58,
    speed: 146,
    lungeSpeed: 268,
    damage: 14,
    detectRange: 440,
    fearsFire: true,
    nocturnal: true,
    dropItem: 'meat',
    dropAmount: 1,
  },
  boar: {
    id: 'boar',
    name: 'Bramble Boar',
    radius: 21,
    hp: 86,
    speed: 102,
    lungeSpeed: 242,
    damage: 18,
    detectRange: 240,
    fearsFire: false,
    nocturnal: false,
    dropItem: 'meat',
    dropAmount: 2,
  },
  stalker: {
    id: 'stalker',
    name: 'Pale Stalker',
    radius: 22,
    hp: 112,
    speed: 128,
    lungeSpeed: 225,
    damage: 24,
    detectRange: 540,
    fearsFire: false,
    nocturnal: true,
    dropItem: 'meat',
    dropAmount: 2,
  },
};

export const WEATHER_STATES = ['CLEAR', 'MIST', 'SNOW', 'RAIN'];

export const PALETTE = {
  meadowBase: '#5d7351',
  meadowLight: '#738b5e',
  meadowDark: '#475b3f',
  gladeLoam: '#7d7457',
  creekWater: '#4a727a',
  creekFoam: '#86acb0',
  pineDark: '#233b2d',
  pineMid: '#31523c',
  pineLight: '#497351',
  bark: '#5b3f2c',
  stoneDark: '#575c61',
  stoneMid: '#798186',
  stoneLight: '#a9b0b2',
  berryLeaf: '#2d5738',
  berryGlow: '#e85d3f',
  emberCore: '#fff1b8',
  emberMid: '#ff9636',
  emberOuter: '#d94d1e',
};
