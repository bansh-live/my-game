// Static game configuration: characters, upgrades, missions, environment themes, constants.

export const LANE_W = 2.4;
export const LANE_X = [-LANE_W, 0, LANE_W];

export type Variant = "ninja" | "hunter" | "shadow" | "volt" | "phantom";

export interface CharacterDef {
  id: string;
  name: string;
  tagline: string;
  price: number;
  variant: Variant;
  suit: number;
  armor: number;
  glow: number;
  glow2: number;
  visor: number;
  css: [string, string]; // UI gradient colours
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: "cyber_ninja",
    name: "CYBER NINJA",
    tagline: "Silent. Swift. Electric cyan.",
    price: 0,
    variant: "ninja",
    suit: 0x0a0c14,
    armor: 0x1a2240,
    glow: 0x00f0ff,
    glow2: 0xa24bff,
    visor: 0x00f0ff,
    css: ["#00f0ff", "#a24bff"],
  },
  {
    id: "neon_hunter",
    name: "NEON HUNTER",
    tagline: "Tracks the grid. Never loses the scent.",
    price: 500,
    variant: "hunter",
    suit: 0x15101a,
    armor: 0x2e1c12,
    glow: 0xff7a1a,
    glow2: 0x00e5ff,
    visor: 0xff8a2a,
    css: ["#ff7a1a", "#00e5ff"],
  },
  {
    id: "shadow_runner",
    name: "SHADOW RUNNER",
    tagline: "Born in the blackout between towers.",
    price: 1200,
    variant: "shadow",
    suit: 0x060608,
    armor: 0x150c26,
    glow: 0xb84dff,
    glow2: 0xff2bd6,
    visor: 0xd96bff,
    css: ["#b84dff", "#ff2bd6"],
  },
  {
    id: "volt_warrior",
    name: "VOLT WARRIOR",
    tagline: "Pure voltage in a living suit.",
    price: 2500,
    variant: "volt",
    suit: 0x10131c,
    armor: 0x23263a,
    glow: 0xffe83a,
    glow2: 0x2e7bff,
    visor: 0xfff25a,
    css: ["#ffe83a", "#2e7bff"],
  },
  {
    id: "phantom_x",
    name: "PHANTOM X",
    tagline: "Prototype. Ghost-grade chassis.",
    price: 5000,
    variant: "phantom",
    suit: 0xdde4f4,
    armor: 0x8892ae,
    glow: 0xff2bd6,
    glow2: 0x7cf3ff,
    visor: 0xff4be0,
    css: ["#ff2bd6", "#7cf3ff"],
  },
];

export const charById = (id: string): CharacterDef => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

export type UpgradeId = "magnet" | "shield" | "double" | "boost";

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  unit: string;
  base: number;
  step: number;
  costs: number[];
  color: string;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: "magnet",
    name: "COIN MAGNET",
    desc: "Magnet power-up stays active longer.",
    unit: "s",
    base: 7,
    step: 2,
    costs: [150, 300, 600, 1100, 2000],
    color: "#ff3b6b",
  },
  {
    id: "shield",
    name: "SHIELD",
    desc: "Shield power-up lasts longer before it fades.",
    unit: "s",
    base: 9,
    step: 2.5,
    costs: [150, 300, 600, 1100, 2000],
    color: "#00f0ff",
  },
  {
    id: "double",
    name: "DOUBLE COINS",
    desc: "2x coin multiplier lasts longer.",
    unit: "s",
    base: 9,
    step: 2.5,
    costs: [200, 400, 800, 1400, 2400],
    color: "#ff2bd6",
  },
  {
    id: "boost",
    name: "STARTING BOOST",
    desc: "Begin every run with a protective dash.",
    unit: "s",
    base: 0,
    step: 1.5,
    costs: [250, 500, 900, 1500, 2600],
    color: "#ff8a1e",
  },
];

export const upgradeValue = (def: UpgradeDef, level: number) => def.base + def.step * level;

export type MissionKind =
  | "coinsTotal"
  | "distTotal"
  | "obstTotal"
  | "powerTotal"
  | "coinsRun"
  | "scoreRun"
  | "cleanRun";

export interface MissionDef {
  id: string;
  title: string;
  desc: string;
  kind: MissionKind;
  target: number;
  reward: number;
}

export const MISSIONS: MissionDef[] = [
  { id: "m_coins100", title: "First Haul", desc: "Collect 100 coins", kind: "coinsTotal", target: 100, reward: 50 },
  { id: "m_dist1k", title: "Warm-Up Lap", desc: "Run 1,000 meters", kind: "distTotal", target: 1000, reward: 100 },
  { id: "m_obst20", title: "Dodger", desc: "Avoid 20 obstacles", kind: "obstTotal", target: 20, reward: 75 },
  { id: "m_clean500", title: "Clean Sprint", desc: "Run 500 m in one run with no collisions", kind: "cleanRun", target: 500, reward: 150 },
  { id: "m_coinsrun50", title: "Coin Rush", desc: "Collect 50 coins in a single run", kind: "coinsRun", target: 50, reward: 100 },
  { id: "m_power5", title: "Charged Up", desc: "Collect 5 power-ups", kind: "powerTotal", target: 5, reward: 100 },
  { id: "m_score15k", title: "High Roller", desc: "Score 15,000 in one run", kind: "scoreRun", target: 15000, reward: 200 },
  { id: "m_coins1000", title: "Credit Hoarder", desc: "Collect 1,000 coins", kind: "coinsTotal", target: 1000, reward: 300 },
  { id: "m_obst250", title: "Glitch In The Matrix", desc: "Avoid 250 obstacles", kind: "obstTotal", target: 250, reward: 300 },
  { id: "m_dist10k", title: "Megacity Marathon", desc: "Run 10,000 meters", kind: "distTotal", target: 10000, reward: 500 },
  { id: "m_clean1500", title: "Flawless Run", desc: "Run 1,500 m in one run with no collisions", kind: "cleanRun", target: 1500, reward: 500 },
  { id: "m_power30", title: "Power Surge", desc: "Collect 30 power-ups", kind: "powerTotal", target: 30, reward: 400 },
];

export type ThemeId = "city" | "tunnel" | "rooftop" | "industrial";

export interface ThemeDef {
  id: ThemeId;
  name: string;
  skyTop: number;
  skyHorizon: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
  accent: number;
  accent2: number;
  stars: number;
  ceiling: number; // camera ceiling (0 = none)
  wall: number; // camera half width limit (0 = none)
}

export const THEMES: ThemeDef[] = [
  {
    id: "city",
    name: "NEON CITY",
    skyTop: 0x02030f,
    skyHorizon: 0x1a0a40,
    fog: 0x120838,
    hemiSky: 0x6a7cff,
    hemiGround: 0x2a1050,
    accent: 0x00f0ff,
    accent2: 0xff2bd6,
    stars: 1,
    ceiling: 0,
    wall: 0,
  },
  {
    id: "tunnel",
    name: "CYBER TUNNEL",
    skyTop: 0x020208,
    skyHorizon: 0x0a0418,
    fog: 0x0a0420,
    hemiSky: 0x8a5cff,
    hemiGround: 0x180a30,
    accent: 0xff2bd6,
    accent2: 0x00f0ff,
    stars: 0,
    ceiling: 7.2,
    wall: 5.0,
  },
  {
    id: "rooftop",
    name: "ROOFTOP HIGHWAY",
    skyTop: 0x0b0530,
    skyHorizon: 0x7a1d6e,
    fog: 0x4a1458,
    hemiSky: 0xff9ad0,
    hemiGround: 0x2a1048,
    accent: 0xff8a1e,
    accent2: 0xb84dff,
    stars: 0.7,
    ceiling: 0,
    wall: 0,
  },
  {
    id: "industrial",
    name: "INDUSTRIAL DISTRICT",
    skyTop: 0x0a0504,
    skyHorizon: 0x3a1608,
    fog: 0x24100a,
    hemiSky: 0xffa060,
    hemiGround: 0x2a1408,
    accent: 0xff8a1e,
    accent2: 0x00f0ff,
    stars: 0.25,
    ceiling: 0,
    wall: 0,
  },
];

export const THEME_LENGTH = 700; // meters per environment

export type PowerId = "magnet" | "shield" | "boost" | "double";

export const POWER_INFO: Record<PowerId, { name: string; color: string; hex: number; icon: string }> = {
  magnet: { name: "MAGNET", color: "#ff3b6b", hex: 0xff3b6b, icon: "U" },
  shield: { name: "SHIELD", color: "#00f0ff", hex: 0x00f0ff, icon: "O" },
  boost: { name: "BOOST", color: "#ff8a1e", hex: 0xff8a1e, icon: ">" },
  double: { name: "2X COINS", color: "#ff2bd6", hex: 0xff2bd6, icon: "2" },
};

export const BOOST_DURATION = 6;
