import { BUILDINGS, type BuildingKind } from "../game/buildings/BuildingConfig";
import { ROLES } from "../game/villagers/VillagerConfig";
import type { IconName } from "./art";
import type { HudProps } from "./Hud";
import { CostPills } from "./KingdomPanel";
import { GOLD, Icon, PixelButton, Type } from "./pixels";

const KIND_ICON: Record<BuildingKind, IconName> = {
  farm: "food",
  lumber: "wood",
  quarry: "stone",
  archerTower: "bow",
  guardPost: "guard",
  storage: "tower",
  workshop: "hammer",
  wall: "wall",
};

/** Contextual plot & building panel opened when clicking a plot, building, wall, or pressing B. */
export function SitePanel({ game, state }: HudProps) {
  const g = game();
  if (state.panel !== "site" || !state.selectedSiteId || !g) return null;
  const site = g.buildings.siteById(state.selectedSiteId);
  if (!site) return null;
  const existing = g.buildings.atSite(site.id);

  if (!existing) {
    // Sort recommended building first so the most natural structure for this plot is right at the top.
    const options = [...site.allowed].sort((a, b) => (a === site.recommended ? -1 : b === site.recommended ? 1 : 0));
    return <section className="plaque popover site-menu" role="dialog" aria-label="Build structure">
      <header className="menu-title">
        <Type colour={GOLD}>{site.side === "west" ? "West Plot" : "East Plot"}</Type>
        <PixelButton label="Close build panel" icon="close" onClick={() => g.closePanel()} />
      </header>
      <div className="site-list flex flex-col gap-2">
        {options.map(kind => {
          const spec = BUILDINGS[kind];
          const lv1 = spec.levels[0];
          const canAfford = g.resources.canAfford(lv1.cost);
          return <div key={kind} className="list-row">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                <Icon name={KIND_ICON[kind]} scale={1} />
                <Type colour={kind === site.recommended ? GOLD : undefined}>{spec.label}</Type>
              </div>
              <Type scale={1}>{lv1.summary}</Type>
              <CostPills cost={lv1.cost} />
            </div>
            <PixelButton className="inset-control primary px-2.5" label={`Build ${spec.label}`}
              disabled={!canAfford} onClick={() => g.buildAt(site.id, kind)}>
              <Type scale={1}>Build</Type>
            </PixelButton>
          </div>;
        })}
      </div>
    </section>;
  }

  const spec = BUILDINGS[existing.kind];
  const cur = spec.levels[existing.level - 1];
  const next = spec.levels[existing.level];
  const repairCost = g.buildings.repairCost(existing);
  const needsRepair = existing.ruined || existing.hp < existing.maxHp;
  const canRepair = needsRepair && g.resources.canAfford(repairCost);
  const canUpgrade = !existing.ruined && existing.progress >= 1 && !!next && g.resources.canAfford(next.cost);
  const assigned = g.villagers.assignedCount(existing.siteId);
  const role = spec.role;
  const canHire = role && !existing.ruined && existing.progress >= 1 && state.pop < state.maxPop && g.resources.canAfford(ROLES[role].cost);

  return <section className="plaque popover site-menu" role="dialog" aria-label={`${spec.label} info`}>
    <header className="menu-title">
      <div className="flex items-center gap-2">
        <Icon name={KIND_ICON[existing.kind]} scale={1} />
        <Type colour={GOLD}>{`Lv.${existing.level} ${cur.name}`}</Type>
      </div>
      <PixelButton label="Close building info" icon="close" onClick={() => g.closePanel()} />
    </header>
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <Type scale={1}>{existing.ruined ? "Destroyed" : existing.progress < 1 ? `Building ${Math.round(existing.progress * 100)}%` : cur.summary}</Type>
        <Type scale={1} colour={existing.hp < existing.maxHp * 0.4 ? "#ff8b78" : GOLD}>
          {`HP ${Math.round(existing.hp)}/${existing.maxHp}`}
        </Type>
      </div>

      {cur.slots > 0 && role && <div className="list-row">
        <div className="flex flex-col gap-1">
          <Type scale={1}>{`${ROLES[role].label}s: ${assigned}/${cur.slots}`}</Type>
          <CostPills cost={ROLES[role].cost} />
        </div>
        <PixelButton className="inset-control px-2.5" label={`Hire ${ROLES[role].label}`}
          disabled={!canHire} onClick={() => g.recruit(role)}>
          <Type scale={1}>Hire</Type>
        </PixelButton>
      </div>}

      {needsRepair && <div className="list-row">
        <div className="flex flex-col gap-1">
          <Type scale={1} colour="#ffb891">{existing.ruined ? "Rebuild ruins" : "Repair structure"}</Type>
          <CostPills cost={repairCost} />
        </div>
        <PixelButton className="inset-control primary px-2.5" label={`Repair ${spec.label}`}
          disabled={!canRepair} onClick={() => g.repairBuilding(existing.siteId)}>
          <Type scale={1}>{existing.ruined ? "Rebuild" : "Repair"}</Type>
        </PixelButton>
      </div>}

      {next && !existing.ruined && <div className="list-row">
        <div className="flex flex-col gap-1">
          <Type scale={1} colour={GOLD}>{`Next: ${next.name}`}</Type>
          <Type scale={1}>{next.summary}</Type>
          <CostPills cost={next.cost} />
        </div>
        <PixelButton className="inset-control primary px-2.5" label={`Upgrade ${spec.label} to ${next.name}`}
          disabled={!canUpgrade} onClick={() => g.upgradeBuilding(existing.siteId)}>
          <Type scale={1}>Upgrade</Type>
        </PixelButton>
      </div>}
    </div>
  </section>;
}
