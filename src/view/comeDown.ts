import type { Config } from '../core/config';
import type { MapData } from '../core/mapgen';
import { ease } from '../core/opening';
import type { CameraRig, RigPose } from './cameraRig';

/** The view the game is played from as it begins: behind the lock, along the canal's own line. */
export function gameplayView(map: Pick<MapData, 'lock' | 'hm'>): RigPose {
  const { pos, dir } = map.lock;
  const [x, z] = [pos.x + dir.x * 12, pos.z + dir.z * 12];
  return {
    target: { x, y: map.hm.surfaceAt(x, z), z },
    azimuth: Math.atan2(-dir.x, -dir.z),
    polar: 1,
    distance: 46,
  };
}

/** `to`, as the nearest turn to `from` that faces the same way. */
function nearTurn(from: number, to: number): number {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * The camera coming down from the opening's closing view to the gameplay view, once, when the
 * player first turns the survey on (opening AC-10, AC-22). It waits for that; while it moves it has
 * the camera to itself; and the player moving the camera, or the weir opening, ends it for good.
 */
export class ComeDown {
  private state: 'waiting' | 'moving' | 'over' = 'waiting';
  private from: RigPose | null = null;
  /** How much of its time has gone, from 0 to 1. */
  private gone = 0;

  constructor(
    private readonly rig: CameraRig,
    private readonly to: RigPose,
    private readonly cfg: Config,
  ) {}

  get moving(): boolean {
    return this.state === 'moving';
  }

  start(): void {
    if (this.state !== 'waiting') return;
    this.state = 'moving';
    this.from = this.rig.pose;
  }

  /** Leave the camera where it is, for good. True if that stopped it moving. */
  cancel(): boolean {
    const was = this.moving;
    this.state = 'over';
    return was;
  }

  /** Move the camera on. False when it is not moving it, and the rig goes its own way. */
  update(dt: number): boolean {
    const { from, to, rig } = this;
    if (!this.moving || !from) return false;
    const { comeDown } = this.cfg.opening;
    this.gone = comeDown > 0 ? Math.min(1, this.gone + dt / comeDown) : 1;
    if (this.gone === 1) {
      rig.pose = to;
      this.state = 'over';
      return true;
    }
    const u = ease(this.gone);
    const mix = (a: number, b: number): number => a + (b - a) * u;
    rig.pose = {
      target: {
        x: mix(from.target.x, to.target.x),
        y: mix(from.target.y, to.target.y),
        z: mix(from.target.z, to.target.z),
      },
      azimuth: mix(from.azimuth, nearTurn(from.azimuth, to.azimuth)),
      polar: mix(from.polar, to.polar),
      distance: mix(from.distance, to.distance),
    };
    return true;
  }
}
