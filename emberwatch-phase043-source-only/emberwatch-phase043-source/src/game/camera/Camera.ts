import { CAMERA, WORLD } from "../config";
import { clamp } from "../core/math";

/**
 * Horizontal camera with inertia and integer pixel zoom.
 * `scale` = device pixels per art pixel; it rests on whole numbers so pixels stay uniform.
 */
export class Camera {
  x = WORLD.castleX;
  private targetX = WORLD.castleX;
  private velocity = 0;
  private base = 3;
  private zoomOffset = 0;
  scale = 3;
  private viewWidth = 0; // device px
  dragging = false;
  /** Set while the camera is gliding on its own (following, or returning somewhere). */
  private glide: { to: () => number; until: "arrival" | "released" } | null = null;
  private glideVelocity = 0;

  get targetScale() {
    return Math.max(1, this.base + this.zoomOffset);
  }
  get zoom() {
    return this.zoomOffset;
  }
  get canZoomIn() {
    return this.zoomOffset < CAMERA.zoomInSteps;
  }
  get canZoomOut() {
    return this.zoomOffset > -CAMERA.zoomOutSteps && this.base + this.zoomOffset > 1;
  }

  resize(deviceW: number, deviceH: number) {
    this.viewWidth = deviceW;
    this.base = Math.max(1, Math.round(Math.min(deviceH / CAMERA.targetHeight, deviceW / CAMERA.targetWidth)));
    this.setZoom(this.zoomOffset);
    this.scale = this.targetScale;
    this.clampX();
  }

  setZoom(offset: number) {
    const min = Math.max(-CAMERA.zoomOutSteps, 1 - this.base);
    this.zoomOffset = clamp(Math.round(offset), min, CAMERA.zoomInSteps);
  }

  get following() {
    return this.glide?.until === "released";
  }
  /** World-space width currently on screen. */
  get worldWidth() {
    return this.viewWidth / this.scale;
  }

  /** Track a moving point until something releases the camera. */
  follow(target: () => number) {
    if (!this.following) this.glideVelocity = 0;
    this.velocity = 0;
    this.glide = { to: target, until: "released" };
  }

  /** Glide to a point once, then stop. */
  glideTo(x: number) {
    this.velocity = 0;
    this.glideVelocity = 0;
    this.glide = { to: () => x, until: "arrival" };
  }

  release() {
    this.glide = null;
    this.targetX = this.x;
  }

  /** Immediately centers the camera at world `x` without spring pull-back. */
  jumpTo(x: number) {
    this.glide = null;
    this.velocity = 0;
    this.targetX = x;
    this.clampX();
    this.x = this.targetX;
  }

  /** Move by device pixels (dragging / trackpad). */
  pan(deviceDx: number) {
    this.targetX += deviceDx / this.scale;
    this.x = this.targetX;
    this.clampX();
    this.x = this.targetX;
  }

  fling(deviceVelocity: number) {
    this.velocity = deviceVelocity / this.scale;
  }

  stop() {
    this.velocity = 0;
    this.targetX = this.x;
  }

  home() {
    this.glideTo(WORLD.castleX);
    this.zoomOffset = 0;
  }

  /** @param direction -1, 0 or 1 from held keys/buttons */
  update(dt: number, direction: number) {
    if (direction) {
      this.velocity = 0;
      this.targetX += direction * CAMERA.keySpeed * dt;
    }
    if (!this.dragging && Math.abs(this.velocity) > 1) {
      this.targetX += this.velocity * dt;
      this.velocity *= Math.exp(-4 * dt);
    }
    if (this.glide) {
      this.targetX = this.glide.to();
      this.clampX();
      this.smoothDamp(dt);
      if (this.glide.until === "arrival" && Math.abs(this.targetX - this.x) < 0.5) this.release();
    } else this.clampX();
    if (!this.glide) this.x += (this.targetX - this.x) * (1 - Math.exp(-10 * dt));
    if (Math.abs(this.targetX - this.x) < 0.3) this.x = this.targetX;

    const target = this.targetScale;
    this.scale += (target - this.scale) * (1 - Math.exp(-12 * dt));
    if (Math.abs(target - this.scale) < 0.015) this.scale = target;
  }

  /** Critically damped spring: eases in as well as out, so taking over never jolts. */
  private smoothDamp(dt: number) {
    if (dt <= 0) return;
    const smoothTime = 0.42;
    const maxSpeed = 1100;
    const omega = 2 / smoothTime;
    const k = omega * dt;
    const decay = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
    const change = clamp(this.x - this.targetX, -maxSpeed * smoothTime, maxSpeed * smoothTime);
    const goal = this.x - change;
    const temp = (this.glideVelocity + omega * change) * dt;
    this.glideVelocity = (this.glideVelocity - omega * temp) * decay;
    this.x = goal + (change + temp) * decay;
  }

  private clampX() {
    const half = this.viewWidth / this.scale / 2;
    if (half * 2 >= WORLD.width) this.targetX = WORLD.width / 2;
    else this.targetX = clamp(this.targetX, half, WORLD.width - half);
  }
}
