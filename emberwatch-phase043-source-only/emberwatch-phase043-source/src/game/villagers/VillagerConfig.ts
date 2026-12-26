import type { ResourceCost } from "../economy/EconomyConfig";

export type VillagerRole = "worker" | "lumberjack" | "farmer" | "archer" | "guard";
export type VillagerState = "idle" | "move" | "work" | "carry" | "shelter" | "patrol" | "defend" | "attack" | "flee";

export interface RoleSpec {
  role: VillagerRole;
  label: string;
  desc: string;
  cost: ResourceCost;
  speed: number;
  maxHp: number;
  combat: boolean;
}

export const ROLES: Record<VillagerRole, RoleSpec> = {
  worker: {
    role: "worker", label: "Worker", desc: "Builds, repairs, quarries",
    cost: { coins: 10, food: 4 }, speed: 44, maxHp: 45, combat: false,
  },
  lumberjack: {
    role: "lumberjack", label: "Lumberjack", desc: "Chops trees for wood",
    cost: { coins: 12, food: 5 }, speed: 44, maxHp: 50, combat: false,
  },
  farmer: {
    role: "farmer", label: "Farmer", desc: "Grows food & dawn tax",
    cost: { coins: 12, food: 5 }, speed: 42, maxHp: 45, combat: false,
  },
  archer: {
    role: "archer", label: "Archer", desc: "Shoots foes from towers",
    cost: { coins: 18, food: 6, wood: 4 }, speed: 48, maxHp: 55, combat: true,
  },
  guard: {
    role: "guard", label: "Guard", desc: "Patrols & blocks walls",
    cost: { coins: 20, food: 6, wood: 4 }, speed: 46, maxHp: 95, combat: true,
  },
};

export const ROLE_LIST: VillagerRole[] = ["worker", "lumberjack", "farmer", "archer", "guard"];
