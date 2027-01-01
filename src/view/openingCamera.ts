import * as THREE from 'three';
import type { Config } from '../core/config';
import { widthAt } from '../core/hull';
import { GATES } from '../core/lockGates';
import type { MapData } from '../core/mapgen';
import { ease, GATE_FACE, openingBeats, type OpeningStage } from '../core/opening';
import { waterHalf } from '../core/waterArea';
import { FIELD_OF_VIEW } from './cameraRig';
import { BEAM_HEIGHT, BEAM_RADIUS } from './goal';

/** How far down the camera looks as it pauses over the gates, in degrees: on the dry cut. */
const MID_TILT = 30;
/** How near the picture's edge what the closing view must hold may come, of half its width. */
const INSIDE = 0.94;
/** Where a narrow view has the light as it turns to it: this far out to the side, of half its width. */
const LIGHT_AT = 0.6;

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

/**
 * The opening's camera: one unbroken move from a close view of the shut lock, up over its gates to
 * the dry cut, and back to where the hill and the dock's light are seen. It is worked out from the
 * map, the settings and the picture's shape whenever it is asked.
 */
export class OpeningCamera {
  private readonly camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.5, 900);
  private staged: { key: string; stage: OpeningStage } | null = null;

  constructor(
    private readonly map: Pick<MapData, 'lock' | 'dock' | 'H'>,
    private readonly cfg: Config,
  ) {}

  /** Where the boat comes into a picture of this shape, and whether it is a narrow one. */
  stage(aspect: number): OpeningStage {
    const { opening, canal, survey, boat } = this.cfg;
    const key = JSON.stringify([aspect, opening, canal, survey.markerSize, boat]);
    if (this.staged?.key !== key)
      this.staged = { key, stage: { entry: this.entry(aspect), narrow: this.narrow(aspect) } };
    return this.staged.stage;
  }

  /** The camera `t` seconds into the opening. */
  shotAt(t: number, aspect: number): Shot {
    const { narrow } = this.stage(aspect);
    const b = openingBeats(this.cfg.opening, narrow);
    const wide = this.wide();
    const light = this.lightBearing(wide);
    let at = this.first();
    if (t > b.rise) at = mix(at, this.middle(), ease((t - b.rise) / (b.mid - b.rise)));
    if (t > b.mid) {
      const closing = { ...wide, turn: narrow ? 0 : light / 2 };
      at = mix(this.middle(), closing, ease((t - b.mid) / (b.up - b.mid)));
    }
    if (b.turn && t > b.turn.out) {
      const across = Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * aspect;
      const turned = light - Math.sign(light) * Math.atan(LIGHT_AT * across);
      const out = ease((t - b.turn.out) / (b.turn.held - b.turn.out));
      at.turn += turned * out * (1 - ease((t - b.turn.back) / (b.turn.end - b.turn.back)));
    }
    if (t > b.land) at.s += this.cfg.opening.glideIn * ease((t - b.land) / (b.lit - b.land));
    return this.shot(at);
  }

  /** On the bank by the lock, turned in to the middle of its gates. */
  private first(): Framing {
    const { opening: o, canal } = this.cfg;
    const d = waterHalf(canal, canal.depth, true) + o.startAside;
    return {
      s: GATES.along - o.startBack,
      d,
      h: o.startHeight,
      turn: -Math.atan2(d, o.startBack),
      tilt: rad(o.startTilt),
    };
  }

  private middle(): Framing {
    const { midBack, midHeight } = this.cfg.opening;
    return { s: GATES.along - midBack, d: 0, h: midHeight, turn: 0, tilt: rad(MID_TILT) };
  }

  private wide(): Framing {
    const { endBack, endHeight, endTilt } = this.cfg.opening;
    return { s: GATES.along - endBack, d: 0, h: endHeight, turn: 0, tilt: rad(endTilt) };
  }

  /** How far to the right of the lock's heading the dock lies, seen from a framing. */
  private lightBearing(from: Framing): number {
    const { dock, lock } = this.map;
    const eye = this.point(from.s, from.d, from.h);
    const [x, z] = [dock.pos.x - eye.x, dock.pos.z - eye.z];
    return Math.atan2(z * lock.dir.x - x * lock.dir.z, x * lock.dir.x + z * lock.dir.z);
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

  /** Where the bow is when any of the boat first comes into the first view. */
  private entry(aspect: number): number {
    const seen = this.seen(this.first(), aspect);
    const { length, beam } = this.cfg.boat;
    const parts: Array<[number, number, number]> = [];
    for (let u = 0; u <= 1; u += 0.05) {
      const out = (widthAt(u) * beam) / 2;
      for (const d of [-out, out]) parts.push([u, d, 0], [u, d, GUNWALE]);
    }
    for (const [from, to, h, out] of TOPS)
      for (const u of [from, to]) for (const d of [-out, out]) parts.push([u, d, h]);
    for (let bow = this.first().s - length; bow < GATE_FACE; bow += 0.05)
      for (const [u, d, h] of parts) {
        const v = seen(this.point(bow - u * length, d, h));
        if (Math.abs(v.z) < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) return bow;
      }
    return GATE_FACE - 1;
  }

  /** Is the picture too narrow to hold the ring, the boat and the light together? */
  private narrow(aspect: number): boolean {
    const { opening, canal, survey, boat } = this.cfg;
    const wide = this.wide();
    const turn = this.lightBearing(wide) / 2;
    const ring = (canal.width / 2 + 0.9) * survey.markerSize;
    const end = GATES.along - GATES.half + RING_PAST;
    const { pos } = this.map.dock;
    const { dir } = this.map.lock;
    const edges = [-1, 1].flatMap((side) => [
      this.point(end, side * ring, 0),
      this.point(-boat.length, (side * boat.beam) / 2, 0),
      ...[0, BEAM_HEIGHT].map(
        (h) =>
          new THREE.Vector3(
            pos.x - dir.z * side * BEAM_RADIUS,
            this.map.H + h,
            pos.z + dir.x * side * BEAM_RADIUS,
          ),
      ),
    ]);
    return [wide, { ...wide, s: wide.s + opening.glideIn }].some((from) => {
      const seen = this.seen({ ...from, turn }, aspect);
      return edges.some((p) => Math.abs(seen(p.clone()).x) > INSIDE);
    });
  }
}

/** How far past the gates the canal's end, and its ring, lie as the game begins. */
const RING_PAST = 4;

const rad = (degrees: number): number => (degrees * Math.PI) / 180;
