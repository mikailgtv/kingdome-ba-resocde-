import { GOLD, Icon, PixelButton, Type } from "./pixels";
import type { HudProps } from "./Hud";

const ACTIONS = [
  { id: "guard", label: "Guard", key: "Q" },
  { id: "attack", label: "Sword attack", key: "E" },
  { id: "heavy", label: "Heavy attack", key: "X" },
  { id: "dodge", label: "Dodge roll", key: "C" },
  { id: "royal", label: "Royal Strike", key: "R" },
] as const;

export function CombatBar({ game, state }: HudProps) {
  const release = () => game()?.guard(false);
  const guard = {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      game()?.guard(true);
    },
    onPointerCancel: release,
    onPointerUp: release,
    onLostPointerCapture: release,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === " " || e.key === "Enter") game()?.guard(true); },
    onKeyUp: (e: React.KeyboardEvent) => { if (e.key === " " || e.key === "Enter") release(); },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onBlur: release,
  };
  const hpPct = Math.max(0, Math.min(100, (state.hp / Math.max(1, state.maxHp)) * 100));
  const stPct = Math.max(0, Math.min(100, (state.stamina / Math.max(1, state.maxStamina)) * 100));

  return <div className="combat-cluster">
    <div className="plaque health-bar" role="status" aria-label={`Knight health ${state.hp} of ${state.maxHp}`}>
      <Icon name="heart" scale={2} />
      <span className="hp-track">
        <span className={`hp-fill ${hpPct < 30 ? "low" : ""}`} style={{ width: `${hpPct}%` }} />
      </span>
      <Type colour={state.dead ? "#ff8b78" : GOLD}>{state.dead ? "Fallen" : `${state.hp}/${state.maxHp}`}</Type>
    </div>
    <div className="plaque stamina-bar" role="status" aria-label={`Stamina ${state.stamina} of ${state.maxStamina}`}>
      <Icon name="bolt" scale={2} />
      <span className="hp-track">
        <span className={`hp-fill stamina ${state.exhausted ? "low" : ""}`} style={{ width: `${stPct}%` }} />
      </span>
      <span className="combo-pips" aria-label={`Combo ${state.combo} of 3`}>
        {[1, 2, 3].map(step => <i key={step} className={state.combo >= step ? `lit p${step}` : ""} />)}
      </span>
    </div>
    <nav className="combat-bar" aria-label="Combat">
      {ACTIONS.map(({ id, label, key }) => {
        const cooldown = id === "royal" ? state.cooldown : 0;
        return <PixelButton key={id} label={`${label} (${key})${cooldown ? ` ${Math.ceil(cooldown)}s` : ""}`}
          className={`plaque action ${id}`} pressed={state.action === id}
          disabled={!!cooldown || state.dead || (state.exhausted && (id === "heavy" || id === "dodge" || id === "royal"))}
          {...(id === "guard" ? guard : { onClick: () => (id === "dodge" ? game()?.dodge() : game()?.strike(id)) })}>
          <Icon name={id} />
          {cooldown > 0 && <span className="cooldown">
            <Type>{`${Math.ceil(cooldown)}s`}</Type>
            <span className="cooldown-bar" style={{ width: `${100 * (1 - cooldown / Math.max(0.1, state.maxCooldown))}%` }} />
          </span>}
          <span className="shortcut"><Type>{key}</Type></span>
        </PixelButton>;
      })}
    </nav>
  </div>;
}
