import { useSyncExternalStore } from "react";
import { CHARACTERS, MISSIONS, UPGRADES, charById } from "./config";
import type { MissionDef, UpgradeId } from "./config";

// ---------- tiny external store ----------
type Listener = () => void;
export class Store<T> {
  private state: T;
  private listeners = new Set<Listener>();
  constructor(initial: T) {
    this.state = initial;
  }
  get = () => this.state;
  set = (next: T) => {
    this.state = next;
    this.listeners.forEach((l) => l());
  };
  patch = (p: Partial<T>) => this.set({ ...this.state, ...p });
  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };
}

export function useStore<T, S>(store: Store<T>, selector: (s: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}

// ---------- persistent save data ----------
export type Quality = "low" | "medium" | "high";

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
  quality: Quality;
  touch: boolean;
  shake: boolean;
}

export interface Lifetime {
  coins: number;
  distance: number;
  obstacles: number;
  powerups: number;
  runs: number;
}

export interface SaveData {
  version: number;
  highScore: number;
  bestDistance: number;
  totalCoins: number;
  unlocked: string[];
  selected: string;
  upgrades: Record<UpgradeId, number>;
  completed: Record<string, boolean>;
  life: Lifetime;
  settings: Settings;
}

const KEY = "neon-runner-2099-save-v1";

const isMobile = () =>
  typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

export const defaultSave = (): SaveData => ({
  version: 1,
  highScore: 0,
  bestDistance: 0,
  totalCoins: 0,
  unlocked: [CHARACTERS[0].id],
  selected: CHARACTERS[0].id,
  upgrades: { magnet: 0, shield: 0, double: 0, boost: 0 },
  completed: {},
  life: { coins: 0, distance: 0, obstacles: 0, powerups: 0, runs: 0 },
  settings: {
    master: 0.8,
    music: 0.6,
    sfx: 0.9,
    muted: false,
    quality: isMobile() ? "low" : "high",
    touch: isMobile(),
    shake: true,
  },
});

const num = (v: unknown, d: number) => (typeof v === "number" && isFinite(v) ? v : d);

function load(): SaveData {
  const d = defaultSave();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const p = JSON.parse(raw) as Partial<SaveData>;
    const s: SaveData = {
      ...d,
      highScore: num(p.highScore, 0),
      bestDistance: num(p.bestDistance, 0),
      totalCoins: num(p.totalCoins, 0),
      unlocked: Array.isArray(p.unlocked) ? p.unlocked.filter((x) => CHARACTERS.some((c) => c.id === x)) : d.unlocked,
      selected: typeof p.selected === "string" ? p.selected : d.selected,
      upgrades: { ...d.upgrades, ...(p.upgrades ?? {}) },
      completed: { ...(p.completed ?? {}) },
      life: { ...d.life, ...(p.life ?? {}) },
      settings: { ...d.settings, ...(p.settings ?? {}) },
    };
    if (!s.unlocked.includes(CHARACTERS[0].id)) s.unlocked.unshift(CHARACTERS[0].id);
    if (!s.unlocked.includes(s.selected)) s.selected = CHARACTERS[0].id;
    return s;
  } catch {
    return d;
  }
}

export const saveStore = new Store<SaveData>(load());

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saveStore.get()));
  } catch {
    /* storage unavailable (private mode / quota) - ignore */
  }
}

export function updateSave(mut: (s: SaveData) => void) {
  const next = JSON.parse(JSON.stringify(saveStore.get())) as SaveData;
  mut(next);
  saveStore.set(next);
  persist();
}

export function resetSave() {
  saveStore.set(defaultSave());
  persist();
}

// ---------- progression actions ----------
export function buyCharacter(id: string): boolean {
  const s = saveStore.get();
  const c = charById(id);
  if (s.unlocked.includes(id)) return false;
  if (s.totalCoins < c.price) return false;
  updateSave((d) => {
    d.totalCoins -= c.price;
    d.unlocked.push(id);
    d.selected = id;
  });
  return true;
}

export function selectCharacter(id: string): boolean {
  if (!saveStore.get().unlocked.includes(id)) return false;
  updateSave((d) => {
    d.selected = id;
  });
  return true;
}

export function upgradeCost(id: UpgradeId, level: number): number | null {
  const def = UPGRADES.find((u) => u.id === id)!;
  return level >= def.costs.length ? null : def.costs[level];
}

export function buyUpgrade(id: UpgradeId): boolean {
  const s = saveStore.get();
  const lvl = s.upgrades[id];
  const cost = upgradeCost(id, lvl);
  if (cost === null || s.totalCoins < cost) return false;
  updateSave((d) => {
    d.totalCoins -= cost;
    d.upgrades[id] = lvl + 1;
  });
  return true;
}

// ---------- missions ----------
export interface RunStats {
  coins: number;
  distance: number;
  obstacles: number;
  powerups: number;
  score: number;
  cleanDistance: number;
}

export function missionProgress(m: MissionDef, life: Lifetime, run: RunStats | null): number {
  const r = run;
  switch (m.kind) {
    case "coinsTotal":
      return life.coins + (r?.coins ?? 0);
    case "distTotal":
      return life.distance + (r?.distance ?? 0);
    case "obstTotal":
      return life.obstacles + (r?.obstacles ?? 0);
    case "powerTotal":
      return life.powerups + (r?.powerups ?? 0);
    case "coinsRun":
      return r?.coins ?? 0;
    case "scoreRun":
      return r?.score ?? 0;
    case "cleanRun":
      return r?.cleanDistance ?? 0;
  }
}

/** Returns missions completed by this call (already saved and rewarded). */
export function checkMissions(run: RunStats): MissionDef[] {
  const s = saveStore.get();
  const done: MissionDef[] = [];
  for (const m of MISSIONS) {
    if (s.completed[m.id]) continue;
    if (missionProgress(m, s.life, run) >= m.target) done.push(m);
  }
  if (done.length) {
    updateSave((d) => {
      for (const m of done) {
        d.completed[m.id] = true;
        d.totalCoins += m.reward;
      }
    });
  }
  return done;
}

// ---------- transient UI state ----------
export type Screen = "menu" | "characters" | "upgrades" | "missions" | "settings" | "playing" | "paused" | "gameover";

export interface HudEffect {
  id: "magnet" | "shield" | "boost" | "double";
  remaining: number;
  max: number;
}

export interface HudState {
  score: number;
  distance: number;
  coins: number;
  speed: number;
  effects: HudEffect[];
  countdown: number;
  zone: string;
  multiplier: number;
}

export interface GameResult {
  score: number;
  best: number;
  distance: number;
  coins: number;
  newRecord: boolean;
  cause: string;
  missions: string[];
  bonus: number;
}

export interface Toast {
  id: number;
  text: string;
  kind: "info" | "coin" | "mission" | "power" | "warn";
}

export interface UiState {
  screen: Screen;
  hud: HudState;
  result: GameResult | null;
  toasts: Toast[];
  flash: { id: number; color: string };
  error: string | null;
  ready: boolean;
  previewId: string;
  settingsFrom: Screen;
}

export const uiStore = new Store<UiState>({
  screen: "menu",
  hud: { score: 0, distance: 0, coins: 0, speed: 0, effects: [], countdown: 0, zone: "", multiplier: 1 },
  result: null,
  toasts: [],
  flash: { id: 0, color: "#ffffff" },
  error: null,
  ready: false,
  previewId: saveStore.get().selected,
  settingsFrom: "menu",
});

let toastId = 1;
export function pushToast(text: string, kind: Toast["kind"] = "info") {
  const id = toastId++;
  const cur = uiStore.get();
  uiStore.patch({ toasts: [...cur.toasts.slice(-3), { id, text, kind }] });
  setTimeout(() => {
    const c = uiStore.get();
    uiStore.patch({ toasts: c.toasts.filter((t) => t.id !== id) });
  }, 2600);
}

let flashId = 1;
export function flashScreen(color: string) {
  uiStore.patch({ flash: { id: flashId++, color } });
}

export function setScreen(screen: Screen) {
  uiStore.patch({ screen });
}
