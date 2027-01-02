import type { Config } from '../core/config';
import type { Game } from '../core/game';
import type { StagedBoat } from '../core/opening';
import { BOAT_SINK, CargoBoat } from './cargoBoat';
import type { Frame, View } from './view';

/** The game's boat, floating where the lock run has it, or the opening while that plays. */
export class BoatView implements View {
  private readonly model: CargoBoat;

  constructor(
    private readonly game: Game,
    cfg: Config,
    private readonly staged: () => StagedBoat | null = () => null,
  ) {
    this.model = new CargoBoat(cfg);
    this.place(0);
  }

  get group() {
    return this.model.group;
  }

  update({ time, cfg }: Frame): void {
    this.model.configure(cfg);
    this.place(time);
  }

  dispose(): void {
    this.model.dispose();
  }

  private place(time: number): void {
    const { lockRun, site } = this.game;
    const staged = this.staged();
    if (staged) {
      const { pt, dir } = lockRun.poseAt(staged.bow);
      this.model.place(pt, site.map.H, dir, time, staged.rock);
      this.model.setRudder(0);
      this.model.setAlpha(1);
      return;
    }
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
    this.model.place(pose.pt, surface, pose.dir, time);
    this.model.setRudder(lockRun.rudder);
    this.model.setAlpha(lockRun.boat.alpha);
  }
}
