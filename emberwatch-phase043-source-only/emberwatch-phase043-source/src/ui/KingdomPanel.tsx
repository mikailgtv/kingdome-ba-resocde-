import { useLayoutEffect, useRef } from "react";
import { GEAR_TIERS, type GearKey } from "../game/progression/PlayerProgression";
import { TIERS } from "../game/progression/CastleProgression";
import type { ResourceCost } from "../game/economy/EconomyConfig";
import { ROLE_LIST, ROLES } from "../game/villagers/VillagerConfig";
import { GOLD, Icon, PixelButton, Type } from "./pixels";
import type { HudProps } from "./Hud";
import type { IconName } from "./art";

function CastlePreview({ level, game }: Pick<HudProps, "game"> & { level: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { game()?.previewCastle(ref.current!, level); }, [game, level]);
  return <canvas ref={ref} className="pixelated castle-preview" width={160} height={108}
    aria-label={`${TIERS[level - 1].name} preview`} />;
}

export function CostPills({ cost }: { cost: ResourceCost }) {
  const items: [IconName, number][] = [];
  if (cost.coins) items.push(["money", cost.coins]);
  if (cost.wood) items.push(["wood", cost.wood]);
  if (cost.stone) items.push(["stone", cost.stone]);
  if (cost.food) items.push(["food", cost.food]);
  return <span className="cost-pills">
    {items.map(([icon, n]) => <span key={icon} className="cost-chip">
      <Icon name={icon} scale={1} /><Type scale={1} colour={GOLD}>{String(n)}</Type>
    </span>)}
  </span>;
}

function CastleTab({ game, state }: HudProps) {
  const { level, near, coins, building } = state;
  const current = TIERS[level - 1];
  const next = TIERS[level];
  const needed = Math.max(0, (current.cost ?? 0) - coins);
  const canBuild = !building && !!next && !needed && near;
  return <div className="upgrade-content flex flex-col items-center gap-2.5">
    <CastlePreview game={game} level={next ? level + 1 : level} />
    <Type>{next ? `Lv. ${level + 1} ${next.name}` : "Maximum level"}</Type>
    {next && <>
      <div className="price-row">
        <Type>Cost</Type><Icon name="money" scale={1} /><Type colour={GOLD}>{String(current.cost)}</Type>
        <i /><Type>Held</Type><Type colour={GOLD}>{String(coins)}</Type>
      </div>
      {needed > 0 && <Type colour="#ffb891">{`Need ${needed} more coins`}</Type>}
    </>}
    {!near ? <PixelButton label="Run to gate" className="inset-control primary w-full" onClick={() => game()?.runToGate()}>
      <Icon name="knight" /><Type>Run to gate</Type>
    </PixelButton> : next && <PixelButton className="inset-control primary w-full" label={`Upgrade to ${next.name} for ${current.cost} coins`}
      disabled={!canBuild} onClick={() => game()?.upgrade()}>
      <Icon name="hammer" /><Type>{building ? "Building" : "Upgrade"}</Type>
    </PixelButton>}
  </div>;
}

function PeopleTab({ game, state }: HudProps) {
  const g = game();
  const full = state.pop >= state.maxPop;
  return <div className="flex flex-col gap-2">
    <div className="flex items-center justify-between pb-1">
      <Type>{`Pop ${state.pop}/${state.maxPop}`}</Type>
      {full && <Type scale={1} colour="#ffb891">Build Farms/Castle</Type>}
    </div>
    {ROLE_LIST.map(role => {
      const spec = ROLES[role];
      const afford = g ? g.resources.canAfford(spec.cost) : false;
      const canRecruit = !full && afford;
      return <div key={role} className="list-row">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Type colour={GOLD}>{`${spec.label} (${state.roles[role]})`}</Type>
          </div>
          <Type scale={1}>{spec.desc}</Type>
          <CostPills cost={spec.cost} />
        </div>
        <PixelButton className="inset-control primary px-3" label={`Recruit ${spec.label}`}
          disabled={!canRecruit} onClick={() => g?.recruit(role)}>
          <Type scale={1}>Hire</Type>
        </PixelButton>
      </div>;
    })}
  </div>;
}

const GEAR_KEYS: { key: GearKey; label: string; icon: IconName }[] = [
  { key: "sword", label: "Sword", icon: "attack" },
  { key: "shield", label: "Shield", icon: "guard" },
  { key: "armor", label: "Armor", icon: "knight" },
  { key: "mastery", label: "Royal", icon: "royal" },
];

function KnightTab({ game, state }: HudProps) {
  const g = game();
  return <div className="flex flex-col gap-2">
    <div className="flex items-center justify-between pb-1">
      <Type>{`HP ${state.hp}/${state.maxHp}`}</Type>
      <Type scale={1} colour={state.workshopLevel > 0 ? GOLD : "#ffb891"}>
        {state.workshopLevel > 0 ? `Workshop Lv.${state.workshopLevel}` : "Build Workshop"}
      </Type>
    </div>
    {GEAR_KEYS.map(({ key, label, icon }) => {
      const tier = state.gear[key];
      const cur = GEAR_TIERS[key][tier];
      const next = GEAR_TIERS[key][tier + 1];
      const locked = next ? state.workshopLevel < next.workshop : false;
      const afford = next && g ? g.resources.canAfford(next.cost) : false;
      return <div key={key} className="list-row">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <Icon name={icon} scale={1} />
            <Type colour={GOLD}>{`${label}: ${cur.name}`}</Type>
          </div>
          <Type scale={1}>{next ? `Next: ${next.desc}` : `Max (${cur.desc})`}</Type>
          {next && (locked
            ? <Type scale={1} colour="#ffb891">{`Needs Workshop Lv.${next.workshop}`}</Type>
            : <CostPills cost={next.cost} />)}
        </div>
        {next && <PixelButton className="inset-control primary px-2.5" label={`Upgrade ${label} to ${next.name}`}
          disabled={locked || !afford} onClick={() => g?.upgradeGear(key)}>
          <Type scale={1}>Forge</Type>
        </PixelButton>}
      </div>;
    })}
  </div>;
}

function UpgradePanel({ game, state }: HudProps) {
  const current = TIERS[state.level - 1];
  return <section className="plaque popover upgrade-menu" role="dialog" aria-label="Kingdom management">
    <header className="menu-title">
      <Type colour={GOLD}>{state.tab === "castle" ? `Lv. ${state.level} ${current.name}` : state.tab === "people" ? "Villagers" : "Knight Gear"}</Type>
      <PixelButton label="Close castle upgrades" icon="close" onClick={() => game()?.closePanel()} />
    </header>
    <div className="tab-row" role="tablist" aria-label="Kingdom tabs">
      {(["castle", "people", "knight"] as const).map(tab => (
        <PixelButton key={tab} role="tab" aria-selected={state.tab === tab}
          pressed={state.tab === tab} className="inset-control tab-btn"
          label={`${tab} tab`} onClick={() => game()?.setTab(tab)}>
          <Type scale={2} colour={state.tab === tab ? GOLD : undefined}>
            {tab === "castle" ? "Castle" : tab === "people" ? "People" : "Knight"}
          </Type>
        </PixelButton>
      ))}
    </div>
    {state.tab === "castle" && <CastleTab game={game} state={state} />}
    {state.tab === "people" && <PeopleTab game={game} state={state} />}
    {state.tab === "knight" && <KnightTab game={game} state={state} />}
  </section>;
}

export function KingdomPanel({ game, state }: HudProps) {
  const cost = TIERS[state.level - 1].cost;
  const ready = cost !== null && state.coins >= cost;
  return <section aria-label="Kingdom">
    <PixelButton className="plaque kingdom-toggle" aria-expanded={state.panel === "upgrade"}
      label={`Castle level ${state.level}. ${state.coins} coins. ${state.wood} wood. ${state.stone} stone. ${state.food} food. Population ${state.pop}/${state.maxPop}. Castle upgrades (U)`}
      onClick={() => game()?.togglePanel("upgrade")}>
      <span className="wallet" key={state.coins} aria-live="polite">
        <Icon name="money" /><Type colour={GOLD}>{String(state.coins)}</Type>
      </span>
      <i className="rule res-rule" />
      <span className="res-strip" aria-label="Resources">
        <span className="res-item" title={`Wood ${state.wood}/${state.caps.wood}`}><Icon name="wood" scale={2} /><Type>{String(state.wood)}</Type></span>
        <span className="res-item" title={`Stone ${state.stone}/${state.caps.stone}`}><Icon name="stone" scale={2} /><Type>{String(state.stone)}</Type></span>
        <span className="res-item" title={`Food ${state.food}/${state.caps.food}`}><Icon name="food" scale={2} /><Type>{String(state.food)}</Type></span>
        <span className="res-item" title={`Population ${state.pop}/${state.maxPop}`}><Icon name="pop" scale={2} /><Type>{`${state.pop}/${state.maxPop}`}</Type></span>
      </span>
      <i className="rule" />
      <span className="level">
        <Icon name="tower" /><Type>{`Lv. ${state.level}`}</Type>
        {ready && <span className="ready-arrow"><Icon name="up" scale={1} /></span>}
      </span>
    </PixelButton>
    {state.panel === "upgrade" && <UpgradePanel state={state} game={game} />}
  </section>;
}
