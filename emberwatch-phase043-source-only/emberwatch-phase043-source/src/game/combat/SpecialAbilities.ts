import { COMBAT } from "./CombatConfig";

export type SpecialAbilityId = "royal";

export interface SpecialAbilitySpec {
  id: SpecialAbilityId;
  name: string;
  key: string;
  description: string;
  baseCooldown: number;
  range: number;
  piercing: boolean;
}

/**
 * Extensible special-ability registry. Phase 04 keeps Royal Strike as the active
 * ability while establishing a clean data-driven hook for future kingdom skills.
 */
export const SPECIAL_ABILITIES: Record<SpecialAbilityId, SpecialAbilitySpec> = {
  royal: {
    id: "royal",
    name: "Royal Strike",
    key: "R",
    description: "Unleashes an armor-piercing forward wave of light.",
    baseCooldown: COMBAT.royal.cooldown,
    range: COMBAT.royal.reach,
    piercing: true,
  },
};
