import type { Config } from '../core/config';
import type { Game } from '../core/game';
import { quaySide } from '../core/quayLink';
import { BOAT_SINK, CargoBoat } from './cargoBoat';
import type { Frame, View } from './view';

/** How far the boat moves sideways, toward the quay, when it moors. */
export const MOOR_SHIFT = 0.85;

/** The game's boat, floating where the lock run has it. */
export class BoatView implements View {
  private readonly model: CargoBoat;
  private shift = 0;

  constructor(
    private readonly game: Game,
    cfg: Config,
  ) {
    this.model = new CargoBoat(cfg);
    this.place(0, 0);
  }

  get group() {
    return this.model.group;
  }

  update({ dt, time, cfg }: Frame): void {
    this.model.configure(cfg);
    this.place(time, dt);
  }

  dispose(): void {
    this.model.dispose();
  }

  private place(time: number, dt: number): void {
    const { lockRun, site } = this.game;
    const prof = lockRun.profile();
    const pose = lockRun.boatPose();
    // The lock and supply canal are always full; along the canal the boat floats on the water, or
    // rests on the bed as it drains.
    let surface = site.map.H;
    if (prof && pose.sample >= 0) {
      const bed = (i: number): number => prof.bed[Math.min(i, prof.bed.length - 1)] as number;
      const under = bed(pose.sample) + (bed(pose.sample + 1) - bed(pose.sample)) * pose.t;
      surface = Math.max(prof.level, under + BOAT_SINK);
    }
    // Moored, the boat edges across to the quay, whichever way the line came in.
    const target = lockRun.boat.phase === 'moored' ? MOOR_SHIFT : 0;
    this.shift += (target - this.shift) * Math.min(1, dt * 2.5);
    const quay = quaySide(site.map.dock.dir);
    const at = { x: pose.pt.x + quay.x * this.shift, z: pose.pt.z + quay.z * this.shift };
    this.model.place(at, surface, pose.dir, time);
    this.model.setAlpha(lockRun.boat.alpha);
  }
}
