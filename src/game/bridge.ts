import type { GameEngine } from "./engine";

/** Holds the live engine instance so React UI can drive it. */
export const bridge: { engine: GameEngine | null } = { engine: null };
