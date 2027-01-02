import * as THREE from 'three';
import type { Config } from '../core/config';
import { LOCK_BOW } from '../core/boat';
import { widthAt } from '../core/hull';
import { GATES } from '../core/lockGates';
import type { MapData } from '../core/mapgen';
import { ease, GATE_FACE, openingBeats, type OpeningStage } from '../core/opening';
import { waterHalf } from '../core/waterArea';
import { FIELD_OF_VIEW } from './cameraRig';

/** How far down the camera looks as it passes over the gates, in degrees: on the dry cut. */
const MID_TILT = 30;
/**
 * The rise is two moves run together, each a share of its time: to the point over the gates, done by
 * the first of these, and on from there to the closing view, begun at the second. They overlap by
 * enough that the camera never slows between them.
 */
const OVER_GATES_BY = 0.65;
const ONWARD_FROM = 0.25;
/**
 * How near the picture's edge the hull may come in the closing view, of half its width: the rudder
 * hangs out behind it.
 */
const INSIDE = 0.92;
/** The most the closing view turns off the light to keep the boat in a narrow picture, in degrees. */
const MOST_ASIDE = 5;

/**
 * From the bank, the lock's near wall fills the middle of an upright picture. So a picture narrower
 * than the first of these shapes is taken from nearer the water, and by the second from this far
 * back from it, turned this much further in, in degrees.
 */
const UPRIGHT = { from: 1.2, by: 0.7, aside: 0.2, turn: 5 };

/** The boat's upper parts, as [from, to] of its length from the bow, their height and half-width. */
const TOPS: ReadonlyArray<[number, number, number, number]> = [
  [0, 0.02, 0.7, 0],
  [0.19, 0.21, 1.3, 0],
  [0.31, 0.58, 0.85, 0.45],
  [0.66, 0.83, 0.96, 0.6],
];
const GUNWALE = 0.5;

/** Where the camera is and the way it looks. */
export interface Shot {
  eye: THREE.Vector3;
  /** A unit vector. */
  look: THREE.Vector3;
}

/** A shot told from the lock: along its heading, to the right of it, over the water. In radians. */
interface Framing {
  s: number;
  d: number;
  h: number;
  /** Turned this far to the right of the lock's heading. */
  turn: number;
  tilt: number;
}

const mix = (a: Framing, b: Framing, u: number): Framing => ({
  s: a.s + (b.s - a.s) * u,
  d: a.d + (b.d - a.d) * u,
  h: a.h + (b.h - a.h) * u,
  turn: a.turn + (b.turn - a.turn) * u,
  tilt: a.tilt + (b.tilt - a.tilt) * u,
});

/** `at`, carried on by `u` of the way from `a` to `b`. */
const onward = (at: Framing, a: Framing, b: Framing, u: number): Framing => ({
  s: at.s + (b.s - a.s) * u,
  d: at.d + (b.d - a.d) * u,
  h: at.h + (b.h - a.h) * u,
  turn: at.turn + (b.turn - a.turn) * u,
  tilt: at.tilt + (b.tilt - a.tilt) * u,
});

/**
 * The opening's camera: one unbroken move from a close view of the shut lock, up over its gates to
 * the dry cut, and back and round to where the dock's light stands straight beyond the canal's end,
 * with the hill between. It is worked out from the
 * map, the settings and the picture's shape whenever it is asked.
 */
export class OpeningCamera {
  private readonly camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.5, 900);
  private worked: { key: string; stage: OpeningStage; closing: Framing } | null = null;

  constructor(
    private readonly map: Pick<MapData, 'lock' | 'dock' | 'stub' | 'H'>,
    private readonly cfg: Config,
  ) {}

  /** Where the boat comes into a picture of this shape. */
  stage(aspect: number): OpeningStage {
    return this.forShape(aspect).stage;
  }

  /** The camera `t` seconds into the opening, brought this share of the way to its end by a skip. */
  shotAt(t: number, aspect: number, skipped = 0): Shot {
    return this.shot(mix(this.framingAt(t, aspect), this.forShape(aspect).closing, skipped));
  }

  private framingAt(t: number, aspect: number): Framing {
    const b = openingBeats(this.cfg.opening);
    if (t <= b.rise) return this.first(aspect);
    const { closing } = this.forShape(aspect);
    if (t >= b.up) return closing;
    const u = (t - b.rise) / (b.up - b.rise);
    const middle = this.middle();
    const rising = mix(this.first(aspect), middle, ease(u / OVER_GATES_BY));
    return onward(rising, middle, closing, ease((u - ONWARD_FROM) / (1 - ONWARD_FROM)));
  }

  /** What depends on the picture's shape, worked out again only when something it uses changes. */
  private forShape(aspect: number): { stage: OpeningStage; closing: Framing } {
    const { opening, canal, boat } = this.cfg;
    const key = JSON.stringify([aspect, opening, canal, boat]);
    if (this.worked?.key !== key)
      this.worked = { key, stage: { entry: this.entry(aspect) }, closing: this.closing(aspect) };
    return this.worked;
  }

  /**
   * On the bank by the lock, turned in to the middle of its gates. A wide picture is turned a little
   * further, for more of the canal and less of the bank; an upright one by its own amount.
   */
  private first(aspect: number): Framing {
    const { opening: o, canal } = this.cfg;
    const upright = ease((UPRIGHT.from - aspect) / (UPRIGHT.from - UPRIGHT.by));
    const aside = o.startAside + (Math.min(o.startAside, UPRIGHT.aside) - o.startAside) * upright;
    const d = waterHalf(canal, canal.depth, true) + aside;
    const further = o.startTurn + (UPRIGHT.turn - o.startTurn) * upright;
    return {
      s: GATES.along - o.startBack,
      d,
      h: o.startHeight,
      turn: -Math.atan2(d, o.startBack) - rad(further),
      tilt: rad(o.startTilt),
    };
  }

  private middle(): Framing {
    const { midBack, midHeight } = this.cfg.opening;
    return { s: GATES.along - midBack, d: 0, h: midHeight, turn: 0, tilt: rad(MID_TILT) };
  }

  /**
   * High behind the canal's end on the line from the dock's light, so that the light stands straight
   * above the end. In a narrow picture it turns aside just enough to keep the whole boat in.
   */
  private closing(aspect: number): Framing {
    const { endBack, endHeight, endTilt } = this.cfg.opening;
    const { lock, dock, stub } = this.map;
    const end = stub[stub.length - 1]!;
    const off = Math.hypot(end.x - dock.pos.x, end.z - dock.pos.z);
    const x = end.x + ((end.x - dock.pos.x) / off) * endBack - lock.pos.x;
    const z = end.z + ((end.z - dock.pos.z) / off) * endBack - lock.pos.z;
    const s = x * lock.dir.x + z * lock.dir.z;
    const d = z * lock.dir.x - x * lock.dir.z;
    const light = this.bearing(s, d, dock.pos);
    const aside = Math.sign(this.bearing(s, d, lock.pos) - light);
    const at = (turned: number): Framing => ({
      s,
      d,
      h: endHeight,
      turn: light + aside * turned,
      tilt: rad(endTilt),
    });
    const holds = (turned: number): boolean => {
      const seen = this.seen(at(turned), aspect);
      return this.boatParts().every(
        ([u, d, h]) => Math.abs(seen(this.point(LOCK_BOW - u, d, h)).x) < INSIDE,
      );
    };
    if (holds(0)) return at(0);
    let [less, enough] = [0, rad(MOST_ASIDE)];
    for (let i = 0; i < 12; i++) {
      const half = (less + enough) / 2;
      if (holds(half)) enough = half;
      else less = half;
    }
    return at(enough);
  }

  /** How far to the right of the lock's heading `to` lies, seen from `s` along and `d` across. */
  private bearing(s: number, d: number, to: { x: number; z: number }): number {
    const { dir } = this.map.lock;
    const eye = this.point(s, d, 0);
    const [x, z] = [to.x - eye.x, to.z - eye.z];
    return Math.atan2(z * dir.x - x * dir.z, x * dir.x + z * dir.z);
  }

  private point(s: number, d: number, h: number): THREE.Vector3 {
    const { pos, dir } = this.map.lock;
    return new THREE.Vector3(
      pos.x + dir.x * s - dir.z * d,
      this.map.H + h,
      pos.z + dir.z * s + dir.x * d,
    );
  }

  private shot({ s, d, h, turn, tilt }: Framing): Shot {
    const fore = Math.cos(turn) * Math.cos(tilt);
    const right = Math.sin(turn) * Math.cos(tilt);
    const { dir } = this.map.lock;
    return {
      eye: this.point(s, d, h),
      look: new THREE.Vector3(
        dir.x * fore - dir.z * right,
        -Math.sin(tilt),
        dir.z * fore + dir.x * right,
      ),
    };
  }

  /** Where points fall in the picture a framing makes: across and up, each from -1 to 1. */
  private seen(from: Framing, aspect: number): (p: THREE.Vector3) => THREE.Vector3 {
    const { camera } = this;
    const { eye, look } = this.shot(from);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.position.copy(eye);
    camera.lookAt(eye.clone().add(look));
    camera.updateMatrixWorld();
    return (p) => p.project(camera);
  }

  /** The boat's outermost parts: how far back from the bow, across, and over the water. */
  private boatParts(): Array<[number, number, number]> {
    const { length, beam } = this.cfg.boat;
    const parts: Array<[number, number, number]> = [];
    for (let u = 0; u <= 1; u += 0.05) {
      const out = (widthAt(u) * beam) / 2;
      for (const d of [-out, out]) parts.push([u * length, d, 0], [u * length, d, GUNWALE]);
    }
    for (const [from, to, h, out] of TOPS)
      for (const u of [from, to]) for (const d of [-out, out]) parts.push([u * length, d, h]);
    return parts;
  }

  /** Where the bow is when any of the boat first comes into the first view. */
  private entry(aspect: number): number {
    const seen = this.seen(this.first(aspect), aspect);
    const parts = this.boatParts();
    for (let bow = this.first(aspect).s - this.cfg.boat.length; bow < GATE_FACE; bow += 0.05)
      for (const [back, d, h] of parts) {
        const v = seen(this.point(bow - back, d, h));
        if (Math.abs(v.z) < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) return bow;
      }
    return GATE_FACE - 1;
  }
}

const rad = (degrees: number): number => (degrees * Math.PI) / 180;
