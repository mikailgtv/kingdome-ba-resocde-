import type { BuildingSave } from "../buildings/BuildingManager";
import type { ResourceSave } from "../economy/Resources";
import type { RiftSave } from "../enemies/RiftSystem";
import type { WorldProgressSave } from "../enemies/EnemyManager";
import type { KingdomSave } from "../progression/CastleProgression";
import type { PlayerSave } from "../progression/PlayerProgression";
import type { VillagerSave } from "../villagers/VillagerManager";

/**
 * Save-file abstraction. The browser build uses localStorage; the desktop shell
 * exposes `window.desktop.saves` (see desktop/preload.cjs) backed by real files.
 * Version 1 (Phase 01/02/03) profiles are migrated cleanly to Version 2 without losing progress.
 */
export interface SaveData {
  version: 1 | 2;
  /** Fields added after Phase 01 are optional so older saves keep loading. */
  settings: { zoom: number; volume?: number; muted?: boolean; follow?: boolean };
  kingdom?: KingdomSave;
  resources?: ResourceSave;
  buildings?: BuildingSave[];
  villagers?: VillagerSave[];
  player?: PlayerSave;
  world?: WorldProgressSave;
  /** Permanent infernal fissure layout, persisted for save stability. */
  rifts?: RiftSave[];
}

export interface SaveBackend {
  read(slot: string): Promise<string | null>;
  write(slot: string, contents: string): Promise<void>;
}

declare global {
  interface Window {
    desktop?: { saves: SaveBackend };
  }
}

const browserBackend: SaveBackend = {
  async read(slot) {
    try {
      return localStorage.getItem(`emberwatch:${slot}`);
    } catch {
      return null;
    }
  },
  async write(slot, contents) {
    try {
      localStorage.setItem(`emberwatch:${slot}`, contents);
    } catch {
      /* storage blocked (sandboxed preview) — play continues without saving */
    }
  },
};

const backend = () => window.desktop?.saves ?? browserBackend;

/** Validates and migrates Phase 01/02/03 (`version: 1`) and Phase 04 (`version: 2`) save objects safely. */
export function parseAndMigrateSave(raw: string | null): SaveData | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<SaveData>;
    if (!data || (data.version !== 1 && data.version !== 2)) return null;
    if (!data.settings || typeof data.settings.zoom !== "number" || !Number.isFinite(data.settings.zoom)) return null;
    const settings: SaveData["settings"] = {
      zoom: Math.round(data.settings.zoom),
      ...(typeof data.settings.volume === "number" && Number.isFinite(data.settings.volume) ? { volume: data.settings.volume } : {}),
      ...(typeof data.settings.muted === "boolean" ? { muted: data.settings.muted } : {}),
      ...(typeof data.settings.follow === "boolean" ? { follow: data.settings.follow } : {}),
    };
    const migrated: SaveData = { version: 2, settings };
    if (data.kingdom && typeof data.kingdom === "object") migrated.kingdom = data.kingdom;
    if (data.version === 2) {
      if (data.resources && typeof data.resources === "object") migrated.resources = data.resources;
      if (Array.isArray(data.buildings)) migrated.buildings = data.buildings;
      if (Array.isArray(data.villagers)) migrated.villagers = data.villagers;
      if (data.player && typeof data.player === "object") migrated.player = data.player;
      if (data.world && typeof data.world === "object") migrated.world = data.world;
      if (Array.isArray(data.rifts)) migrated.rifts = data.rifts;
    }
    return migrated;
  } catch {
    return null;
  }
}

export async function loadSave(slot = "profile"): Promise<SaveData | null> {
  try {
    const raw = await backend().read(slot);
    return parseAndMigrateSave(raw);
  } catch {
    return null;
  }
}

// The desktop backend writes through a temporary file. Never overlap two renames
// when several coins are picked up, or the volume slider is being dragged.
let pending = Promise.resolve();
export function writeSave(data: SaveData, slot = "profile") {
  const contents = JSON.stringify({ ...data, version: 2 });
  const store = backend();
  if (store === browserBackend) return store.write(slot, contents);
  pending = pending.then(() => store.write(slot, contents)).catch((error) => {
    console.warn("Could not write Emberwatch save", error);
  });
  return pending;
}
