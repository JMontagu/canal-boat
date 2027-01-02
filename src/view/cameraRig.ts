import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Heightmap, Pt } from '../core/heightmap';

/** From the top of the picture to its bottom, in degrees. */
export const FIELD_OF_VIEW = 45;
const MIN_POLAR = 0.15;
const MAX_POLAR = 1.42;

/** Where the rig has the camera: what it looks at, and from which way and how far. */
export interface RigPose {
  target: { x: number; y: number; z: number };
  azimuth: number;
  polar: number;
  distance: number;
}

/**
 * Orbit camera around a ground target. Left mouse is reserved for the world, so orbit, pan and
 * zoom live on the right and middle buttons, the wheel and the keyboard.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  azimuth = 0.9;
  polar = 1.0;
  distance = 70;
  readonly target = new THREE.Vector3(-20, 6, 0);
  /** While true the camera drifts after what it tracks: the work, the water front or the boat. */
  following = false;
  private followTarget: Pt | null = null;
  private followDistance = 34;

  constructor(
    private readonly hm: Heightmap,
    private readonly cfg: Config,
    aspect: number,
  ) {
    this.camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, aspect, 0.5, 900);
    this.apply();
  }

  orbit(dx: number, dy: number): void {
    const s = this.cfg.camera.orbitSpeed;
    this.azimuth -= dx * s;
    this.polar = clamp(this.polar - dy * s, MIN_POLAR, MAX_POLAR);
    this.apply();
  }

  /** Drag the ground with the cursor. */
  pan(dx: number, dy: number): void {
    const k = this.distance * 0.0016 * this.cfg.camera.panSpeed;
    this.move(-dx * k, dy * k);
  }

  /** Move along the screen axes, in world units. */
  move(right: number, forward: number): void {
    this.following = false;
    const sa = Math.sin(this.azimuth);
    const ca = Math.cos(this.azimuth);
    this.target.x += ca * right - sa * forward;
    this.target.z += -sa * right - ca * forward;
    this.clampTarget();
    this.apply();
  }

  /** Slide the view over the ground by a world offset, as a pan does: it stops following. */
  shift(dx: number, dz: number): void {
    this.following = false;
    this.target.x += dx;
    this.target.z += dz;
    this.clampTarget();
    this.apply();
  }

  /** The ground under a point on screen, in normalised device coordinates, or null for sky. */
  groundAt(nx: number, ny: number): Pt | null {
    this.camera.updateMatrixWorld();
    const origin = this.camera.position;
    const d = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera).sub(origin).normalize();
    return this.hm.raycast({ x: origin.x, y: origin.y, z: origin.z }, { x: d.x, y: d.y, z: d.z });
  }

  rotate(delta: number): void {
    this.azimuth += delta;
    this.apply();
  }

  /** Positive delta zooms out. */
  zoom(delta: number): void {
    this.zoomBy(Math.exp(delta * this.cfg.camera.zoomSpeed));
  }

  /** Multiply the distance by `f`, within the zoom limits: above 1 zooms out. */
  zoomBy(f: number): void {
    // Zooming never cancels following (trackpads send wheel events constantly). It sets the
    // distance the camera keeps while it follows.
    if (this.following)
      this.followDistance = clamp(
        this.followDistance * f,
        this.cfg.camera.minZoom,
        this.cfg.camera.maxZoom,
      );
    this.setDistance(this.distance * f);
  }

  setDistance(d: number): void {
    this.distance = clamp(d, this.cfg.camera.minZoom, this.cfg.camera.maxZoom);
    this.apply();
  }

  /**
   * Track `p`, where something is happening, or null for nothing. Following starts when something
   * appears to track and stops when it goes. Panning breaks it off until the next thing appears.
   */
  track(p: Pt | null): void {
    if (!p) this.following = false;
    else if (!this.followTarget) this.following = true;
    this.followTarget = p;
  }

  update(dt: number): void {
    if (this.following && this.followTarget) {
      const k = 1 - Math.exp(-dt * 2.2);
      this.target.x += (this.followTarget.x - this.target.x) * k;
      this.target.z += (this.followTarget.z - this.target.z) * k;
      this.distance +=
        (clamp(this.followDistance, this.cfg.camera.minZoom, this.cfg.camera.maxZoom) -
          this.distance) *
        k *
        0.6;
      this.clampTarget();
    }
    this.apply();
  }

  /**
   * Put the camera at `eye`, looking along `look`, whatever its limits: the opening moves it
   * itself. It stays there until it is moved again or updated.
   */
  standAt(eye: THREE.Vector3, look: THREE.Vector3): void {
    this.camera.position.copy(eye);
    this.camera.lookAt(eye.clone().add(look));
  }

  get pose(): RigPose {
    const { x, y, z } = this.target;
    return {
      target: { x, y, z },
      azimuth: this.azimuth,
      polar: this.polar,
      distance: this.distance,
    };
  }

  /** Put it exactly there, its target at the height given and not eased to the ground. */
  set pose({ target, azimuth, polar, distance }: RigPose) {
    this.target.set(target.x, target.y, target.z);
    this.azimuth = azimuth;
    this.polar = polar;
    this.distance = distance;
    this.place();
  }

  /** Carry on from `eye`, looking along `look`, under the player's hand: orbiting what is there. */
  takeOver(eye: THREE.Vector3, look: THREE.Vector3): void {
    const at = this.hm.raycast(eye, look);
    // With no land ahead, it turns about a point as far off as it may be.
    const away = at
      ? Math.hypot(at.x - eye.x, at.z - eye.z) / Math.hypot(look.x, look.z)
      : Infinity;
    const { minZoom, maxZoom } = this.cfg.camera;
    this.distance = clamp(away, minZoom, maxZoom);
    this.target.copy(eye).addScaledVector(look, this.distance);
    this.azimuth = Math.atan2(-look.x, -look.z);
    this.polar = Math.acos(clamp(-look.y, -1, 1));
    this.following = false;
    this.apply();
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private clampTarget(): void {
    const e = this.hm.halfExtent - 4;
    this.target.x = clamp(this.target.x, -e, e);
    this.target.z = clamp(this.target.z, -e, e);
  }

  private apply(): void {
    this.polar = clamp(this.polar, MIN_POLAR, MAX_POLAR);
    this.target.y += (this.hm.surfaceAt(this.target.x, this.target.z) - this.target.y) * 0.2;
    this.place();
  }

  private place(): void {
    const sp = Math.sin(this.polar);
    this.camera.position.set(
      this.target.x + this.distance * sp * Math.sin(this.azimuth),
      this.target.y + this.distance * Math.cos(this.polar),
      this.target.z + this.distance * sp * Math.cos(this.azimuth),
    );
    this.camera.lookAt(this.target);
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
