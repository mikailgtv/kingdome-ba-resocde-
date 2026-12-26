import type { Camera } from "../camera/Camera";

export interface InputEvents {
  /** Zoom or other camera setting changed. */
  onChange(): void;
  /** A clean click or tap (never a drag), in device pixels relative to the canvas. */
  onTap(deviceX: number, deviceY: number, double: boolean): void;
  /** The player took hold of the camera. */
  onManualCamera(): void;
  onCommand(command: "follow" | "knight" | "mute" | "pause" | "castle" | "upgrade" | "build" | "confirm" | "help" | "close" | "attack" | "royal" | "heavy" | "dodge"): void;
  onGuard(held: boolean): void;
}

/** Travel, in CSS px, before a press becomes a camera drag. Fingers wobble more than mice. */
const SLOP = { mouse: 5, touch: 11 };
const DOUBLE_MS = 330;
const DOUBLE_RADIUS = 34;
const LONG_PRESS_MS = 600;

/** Maps mouse, touch, wheel and keyboard to camera and character intents. */
export class InputController {
  private keys = new Set<string>();
  private pointers = new Map<number, { x: number; y: number }>();
  private press: { x: number; y: number; at: number; slop: number } | null = null;
  private lastTap = { x: 0, y: 0, at: -1e9 };
  private lastMove = 0;
  private dragVelocity = 0;
  private pinchStart = 0;
  private pinchZoom = 0;
  private wheelAccum = 0;
  private dispose: (() => void)[] = [];
  /** Held on-screen arrow: -1, 0, 1. */
  buttonDirection = 0;

  constructor(
    el: HTMLElement,
    private camera: Camera,
    private events: InputEvents,
  ) {
    const on = <K extends keyof WindowEventMap>(
      target: Window | HTMLElement,
      type: K,
      fn: (e: WindowEventMap[K]) => void,
      opts?: AddEventListenerOptions,
    ) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.dispose.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    const dpr = () => window.devicePixelRatio || 1;
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      // Keep shortcuts on the same physical keys with non-Latin layouts.
      return e.code.startsWith("Key") && !/^[a-z]$/.test(k) ? e.code.slice(3).toLowerCase() : k;
    };

    on(window, "keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = key(e);
      // the focused volume slider needs these keys; every other shortcut still works
      if (e.target instanceof HTMLInputElement && (k.startsWith("arrow") || k === "home")) return;
      if (["arrowleft", "arrowright", "a", "d"].includes(k)) {
        this.keys.add(k);
        if (!e.repeat) this.events.onManualCamera();
        e.preventDefault();
      } else if (k === "+" || k === "=" || k === "w" || k === "arrowup") this.zoomBy(1);
      else if (k === "-" || k === "s" || k === "arrowdown") this.zoomBy(-1);
      else if (e.repeat) return;
      else if (k === "q") this.events.onGuard(true);
      else if (k === "e" || (k === " " && !(e.target instanceof HTMLButtonElement))) {
        e.preventDefault();
        this.events.onCommand("attack");
      } else if (k === "r") this.events.onCommand("royal");
      else if (k === "x") this.events.onCommand("heavy");
      else if (k === "c") this.events.onCommand("dodge");
      else if (k === "u") this.events.onCommand("upgrade");
      else if (k === "b") this.events.onCommand("build");
      else if (k === "enter" && !(e.target instanceof HTMLButtonElement)) this.events.onCommand("confirm");
      else if (k === "?" || k === "h") this.events.onCommand("help");
      else if (k === "escape") this.events.onCommand("close");
      else if (k === "home" || k === "0") this.events.onCommand("castle");
      else if (k === "f") this.events.onCommand("follow");
      else if (k === "k") this.events.onCommand("knight");
      else if (k === "m") this.events.onCommand("mute");
      else if (k === "p") this.events.onCommand("pause");
    });
    on(window, "keyup", (e) => {
      const k = key(e);
      this.keys.delete(k);
      if (k === "q") this.events.onGuard(false);
    });
    on(window, "blur", () => {
      this.keys.clear();
      this.pointers.clear();
      this.camera.dragging = false;
      this.press = null;
      this.events.onGuard(false);
      this.buttonDirection = 0;
    });

    on(el, "pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.dragVelocity = 0;
      this.lastMove = e.timeStamp;
      if (this.pointers.size === 1) {
        this.press = { x: e.clientX, y: e.clientY, at: e.timeStamp, slop: e.pointerType === "mouse" ? SLOP.mouse : SLOP.touch };
      } else {
        this.press = null; // a second finger means pinch, never a tap
        this.lastTap.at = -1e9;
        this.pinchStart = this.pinchDistance();
        this.pinchZoom = this.camera.zoom;
      }
    });
    on(el, "pointermove", (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      if (this.press) {
        if (Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) < this.press.slop) return;
        this.press = null;
        this.lastTap.at = -1e9;
      }
      const dx = (e.clientX - p.x) * dpr();
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size >= 2) {
        const ratio = this.pinchDistance() / Math.max(1, this.pinchStart);
        this.camera.setZoom(this.pinchZoom + Math.round(Math.log2(ratio) * 2.5));
        this.events.onChange();
        return;
      }
      if (!this.camera.dragging) {
        this.camera.dragging = true;
        this.events.onManualCamera();
        this.camera.stop();
      }
      this.camera.pan(-dx);
      const dt = Math.max(8, e.timeStamp - this.lastMove) / 1000;
      this.dragVelocity = this.dragVelocity * 0.4 + (-dx / dt) * 0.6;
      this.lastMove = e.timeStamp;
    });
    const release = (e: PointerEvent, cancelled: boolean) => {
      if (!this.pointers.delete(e.pointerId) || this.pointers.size) return;
      const press = this.press;
      this.press = null;
      if (this.camera.dragging) {
        this.camera.dragging = false;
        if (!cancelled && e.timeStamp - this.lastMove < 90) this.camera.fling(this.dragVelocity);
        return;
      }
      if (cancelled || !press || e.timeStamp - press.at > LONG_PRESS_MS ||
          Math.hypot(e.clientX - press.x, e.clientY - press.y) >= press.slop) return;
      const last = this.lastTap;
      const double = e.timeStamp - last.at < DOUBLE_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < DOUBLE_RADIUS;
      this.lastTap = { x: e.clientX, y: e.clientY, at: e.timeStamp };
      const box = el.getBoundingClientRect();
      this.events.onTap((e.clientX - box.left) * dpr(), (e.clientY - box.top) * dpr(), double);
    };
    on(el, "pointerup", (e) => release(e, false));
    on(el, "pointercancel", (e) => release(e, true));
    on(el, "lostpointercapture", (e) => release(e, true));

    on(
      el,
      "wheel",
      (e) => {
        e.preventDefault();
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
          this.events.onManualCamera();
          this.camera.pan((e.deltaX || e.deltaY) * dpr());
          return;
        }
        this.wheelAccum += e.deltaY * (e.deltaMode === 1 ? 33 : 1);
        if (Math.abs(this.wheelAccum) >= 60) {
          this.zoomBy(this.wheelAccum < 0 ? 1 : -1);
          this.wheelAccum = 0;
        }
      },
      { passive: false },
    );
  }

  get direction() {
    const left = this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0;
    const right = this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0;
    return right - left || this.buttonDirection;
  }

  zoomBy(step: number) {
    this.camera.setZoom(this.camera.zoom + step);
    this.events.onChange();
  }

  private pinchDistance() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  destroy() {
    this.dispose.forEach((d) => d());
  }
}
