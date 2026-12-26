import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Game, INITIAL_STATE, type GameState, type PinAnchor } from "./game/Game";
import { CameraBar, CombatBar, KingdomPanel, SitePanel, SoundPanel, TimePanel } from "./ui/Hud";
import { installBezel } from "./ui/art";
import { GOLD, Icon, Type } from "./ui/pixels";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pinRef = useRef<HTMLButtonElement>(null);
  const pinDataRef = useRef<PinAnchor | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [state, setState] = useState<GameState>(INITIAL_STATE);
  const [pinLabel, setPinLabel] = useState("Upgrade");
  const [pinReady, setPinReady] = useState(false);
  const [pinVisible, setPinVisible] = useState(false);
  const [hint, setHint] = useState(true);
  const game = useCallback(() => gameRef.current, []);

  useLayoutEffect(installBezel, []);

  useEffect(() => {
    const g = new Game(canvasRef.current!, setState, (pin) => {
      pinDataRef.current = pin;
      const el = pinRef.current;
      if (!el || !pin) {
        setPinVisible(false);
        return;
      }
      el.style.left = `${pin.x}px`;
      el.style.top = `${pin.y}px`;
      const minY = pin.x > 575 && pin.x < innerWidth - 350 ? 80 : 150;
      const inside = pin.x >= 72 && pin.x <= innerWidth - 72 && pin.y >= minY;
      el.style.visibility = inside ? "visible" : "hidden";
      setPinLabel(pin.label);
      setPinReady(pin.ready);
      setPinVisible(inside);
    });
    gameRef.current = g;
    // automated tests open the page with #test to inspect the running game
    if (location.hash === "#test") Object.assign(window, { emberwatch: g });
    const timer = window.setTimeout(() => setHint(false), 7500);
    return () => {
      window.clearTimeout(timer);
      g.destroy();
    };
  }, []);

  const activatePin = () => {
    const pin = pinDataRef.current;
    if (!pin) return;
    if (pin.kind === "site" && pin.siteId) game()?.inspectSite(pin.siteId);
    else game()?.togglePanel("upgrade", "castle");
  };

  const raid = state.raid;
  const invasionLive = raid.phase !== "calm";
  const INVASION_TEXT: Record<string, string> = {
    trembling: "THE GROUND IS TREMBLING",
    opening: "INFERNAL RIFTS ARE OPENING",
    emerging: "THE DEMONS ARE EMERGING",
    defend: "DEFEND THE KINGDOM",
    victory: "DAWN HAS ARRIVED",
  };
  const STAGE_TEXT: Record<string, string> = {
    awakening: "STAGE I · AWAKENING",
    assault: "STAGE II · ASSAULT",
    siege: "STAGE III · SIEGE",
  };

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#3f74b8]" onPointerDownCapture={() => setHint(false)}>
      <canvas
        ref={canvasRef}
        className="pixelated block h-full w-full cursor-pointer touch-none active:cursor-grabbing"
        aria-label="Emberwatch. Click ground to walk, double-click to run, drag to look around. Click plots to build, enemies to engage, or castle to manage the kingdom."
      />

      <button
        type="button"
        className={`plaque pixel-button gate-pin ${pinReady ? "ready" : ""}`}
        ref={pinRef}
        title={pinLabel === "Upgrade" ? "Castle upgrades (U)" : `${pinLabel} (B)`}
        aria-label={pinLabel === "Upgrade" ? "Upgrade castle (U)" : `Inspect ${pinLabel}`}
        hidden={!pinVisible || !!state.panel}
        onClick={activatePin}
      >
        <Icon name="hammer" /><Type colour={GOLD}>{pinLabel}</Type>
        <span className="pin-point"><Icon name="down" colour={GOLD} /></span>
      </button>

      <div className="hud hud-top">
        <div className="status flex items-center">
          <TimePanel game={game} state={state} />
          <KingdomPanel game={game} state={state} />
          <SitePanel game={game} state={state} />
        </div>
        <SoundPanel game={game} state={state} />
      </div>

      {(invasionLive || state.notice) && (
        <div className="banner-stack" role="status" aria-live="polite">
          {invasionLive && (
            <div className={`plaque wave-banner ${raid.phase === "defend" || raid.phase === "emerging" ? "danger" : ""}`}>
              <Icon name="skull" scale={1} />
              <span className="wave-text">
                <Type colour={raid.phase === "victory" ? GOLD : "#ff9884"}>{INVASION_TEXT[raid.phase]}</Type>
                <Type scale={1}>
                  {`Night ${raid.night}${raid.stage ? ` · ${STAGE_TEXT[raid.stage]}` : ""} · Rifts ${raid.riftsOpen} · Foes ${raid.remaining}/${raid.total}`}
                </Type>
                {raid.warnings.length > 0 && (
                  <Type scale={1} colour="#ffd85a">
                    {`⚠ ${raid.warnings.map(w => (w.side === "west" ? "West" : "East")).join(" + ")} rift${raid.warnings.length > 1 ? "s" : ""} — ${raid.warnings[0].label.toLowerCase()}`}
                  </Type>
                )}
              </span>
            </div>
          )}
          {state.notice && (
            <div className="plaque notice-banner">
              <Type colour={GOLD}>{state.notice}</Type>
            </div>
          )}
        </div>
      )}

      <div className="hud hud-bottom">
        <CameraBar game={game} state={state} />
        {hint && <div className="hint"><Type>Click ground to move / Tap plots to build / Hold Q to guard</Type></div>}
        <CombatBar game={game} state={state} />
      </div>
    </main>
  );
}
