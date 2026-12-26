import type { PointerEvent } from "react";
import type { Game, GameState } from "../game/Game";
import { STAGES } from "../game/time/TimeConfig";
import { clockText, GOLD, Icon, PixelButton, SkyDial, Type } from "./pixels";
export { CombatBar } from "./CombatBar";
export { KingdomPanel } from "./KingdomPanel";
export { SitePanel } from "./SitePanel";

export interface HudProps {
  game: () => Game | null;
  state: GameState;
}

/** Clock with sky dial; time controls and the stage picker unfold beneath it on request. */
export function TimePanel({ game, state }: HudProps) {
  const open = state.panel === "time";
  const label = STAGES.find((s) => s.id === state.stage)!.label;
  const time = clockText(state.hour);
  return (
    <section aria-label="Time of day">
      <PixelButton className="plaque time-toggle" label={`${label} ${time}. ${open ? "Hide" : "Show"} time controls`}
        aria-expanded={open} onClick={() => game()?.togglePanel("time")}>
        <SkyDial hour={state.hour} />
        <span className="compact-stage"><Icon name={state.stage} /></span>
        <span className="clock-info">
          <span className="clock-time"><Type>{`${time}`}</Type></span>
          <span className="clock-stage"><Type colour={GOLD}>{state.paused ? "Paused" : state.speed > 1 ? `D${state.day} ${state.speed}x` : `D${state.day} ${label}`}</Type></span>
        </span>
        <span className={`disclosure ${open ? "flipped" : ""}`}><Icon name="down" scale={1} colour={GOLD} /></span>
      </PixelButton>
      {open && <div className="plaque popover time-menu" aria-label="Time controls">
        <div className="flex justify-between gap-2 pb-2">
          <PixelButton className="inset-control grow" label={state.paused ? "Resume time (P)" : "Pause time (P)"}
            pressed={state.paused} onClick={() => game()?.togglePause()}>
            <Icon name={state.paused ? "play" : "pause"} colour={GOLD} />
            <Type>{state.paused ? "Resume" : "Pause"}</Type>
          </PixelButton>
          <PixelButton label={`Time speed ${state.speed}x. Change speed`} className="inset-control grow" onClick={() => game()?.cycleSpeed()}>
            <Type>Speed</Type><Type colour={GOLD}>{`${state.speed}x`}</Type>
          </PixelButton>
        </div>
        <div className="grid grid-cols-2" role="group" aria-label="Preview a time of day">
          {STAGES.map(s => (
            <PixelButton key={s.id} className="stage-pick" label={`Preview ${s.label.toLowerCase()}`}
              pressed={state.stage === s.id} onClick={() => game()?.preview(s.id)}>
              <Icon name={s.id} /><Type colour={state.stage === s.id ? GOLD : undefined}>{s.label}</Type>
            </PixelButton>
          ))}
        </div>
      </div>}
    </section>
  );
}

function Volume({ game, state }: HudProps) {
  const amount = state.muted ? 0 : state.volume;
  return <div className="volume">
    <span className="volume-track" aria-hidden><span style={{ width: `${amount * 100}%` }} /></span>
    <input type="range" min={0} max={100} step={5} value={Math.round(amount * 100)}
      aria-label="Volume" title="Volume" className="pixel-range"
      onChange={e => game()?.setVolume(Number(e.target.value) / 100)} />
  </div>;
}

const GUIDE = [
  ["Walk / Run", "Tap / Twice"], ["Camera", "Drag / A D"], ["Zoom", "Wheel / Pinch"],
  ["Guard", "Hold Q"], ["Sword / Royal", "E / R"], ["Kingdom / Build", "U / B"],
  ["Knight / Follow", "K / F"], ["Time / Sound", "P / M"],
];

export function SoundPanel({ game, state }: HudProps) {
  const silent = state.muted || state.volume === 0;
  const open = state.panel === "help";
  return <section className="settings flex items-center" aria-label="Sound and controls">
    <div className="plaque sound-panel flex items-center">
      <PixelButton label={silent ? "Unmute (M)" : "Mute (M)"} pressed={silent} icon={silent ? "muted" : "sound"}
        onClick={() => game()?.setMuted(!silent)} />
      <Volume game={game} state={state} />
    </div>
    <PixelButton className="plaque guide-toggle" label="Controls (H)" icon="help" aria-expanded={open} onClick={() => game()?.togglePanel("help")} />
    {open && <aside className="plaque popover guide-menu" aria-label="Controls guide">
      <header className="menu-title">
        <Type colour={GOLD}>Controls</Type>
        <PixelButton label="Close controls" icon="close" onClick={() => game()?.closePanel()} />
      </header>
      <div className="guide-volume"><Type>Volume</Type><Volume game={game} state={state} /></div>
      {GUIDE.map(([name, control]) => <div key={name} className="flex items-center justify-between py-1.5 gap-3">
        <Type>{name}</Type><Type colour={GOLD}>{control}</Type>
      </div>)}
      <div className="guide-note"><Type>Tap plots to build & repair.</Type><Type>Defend walls at night.</Type></div>
    </aside>}
  </section>;
}

export function CameraBar({ game, state }: HudProps) {
  const hold = (dir: number) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      game()?.steer(dir);
    },
    onPointerUp: () => game()?.steer(0),
    onPointerCancel: () => game()?.steer(0),
    onLostPointerCapture: () => game()?.steer(0),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === " " || e.key === "Enter") game()?.steer(dir); },
    onKeyUp: (e: React.KeyboardEvent) => { if (e.key === " " || e.key === "Enter") game()?.steer(0); },
    onBlur: () => game()?.steer(0),
  });
  const open = state.panel === "camera";
  return (
    <nav className="plaque camera-bar" aria-label="Camera">
      <PixelButton label="Move view left (A)" icon="left" {...hold(-1)} />
      <PixelButton label="Camera tools" className="camera-toggle" icon="camera" aria-expanded={open} onClick={() => game()?.togglePanel("camera")} />
      <div className={`camera-tools ${open ? "expanded" : ""}`}>
        <PixelButton label="Zoom out (S)" icon="minus" disabled={!state.canZoomOut} onClick={() => game()?.zoom(-1)} />
        <i className="rule" />
        <PixelButton label="View castle (Home)" icon="castle" onClick={() => game()?.home()} />
        <PixelButton label="Return to knight (K)" icon="knight" onClick={() => game()?.returnToKnight()} />
        <PixelButton label={state.follow ? "Stop following knight (F)" : "Follow knight (F)"} icon="follow"
          pressed={state.follow} onClick={() => game()?.toggleFollow()} />
        <i className="rule" />
        <PixelButton label="Zoom in (W)" icon="plus" disabled={!state.canZoomIn} onClick={() => game()?.zoom(1)} />
      </div>
      <PixelButton label="Move view right (D)" icon="right" {...hold(1)} />
    </nav>
  );
}
