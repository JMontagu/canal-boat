import { LOCK_BOW } from '../core/boat';
import type { Config } from '../core/config';
import type { Game } from '../core/game';
import type { Pt } from '../core/heightmap';
import type { StagedBoat } from '../core/opening';
import type { WaterProfile } from '../core/lockRun';
import { sternPath, type BankPoint } from '../core/wake';
import { WakeTrail } from '../core/wakeTrail';
import { bridgeHalf, keepOnWater, lockStretches, waterHalf, type Stretch } from '../core/waterArea';
import { BoatWater } from './boatWater';
import { rippleMap } from './ripples';
import type { Frame, View } from './view';

/** The water is drawn this far above its level. */
const WATER_LIFT = 0.02;

/** What the game's boat does to the water it is on, wherever the lock run or the opening has it. */
export class BoatWaterView implements View {
  private readonly marks = new BoatWater();

  /** The opening's own, as the lock run's starts only from the lock. */
  private readonly trail = new WakeTrail();

  constructor(
    private readonly game: Game,
    private readonly staged: () => StagedBoat | null = () => null,
  ) {}

  /** How strongly the opening's wake shows. */
  get wake(): number {
    return this.trail.strength;
  }

  get group() {
    return this.marks.group;
  }

  update({ cfg, time, dt }: Frame): void {
    const staged = this.staged() ?? this.left();
    if (staged) {
      this.stage(staged, cfg, time, dt);
      return;
    }
    const { lockRun, site } = this.game;
    const { boat } = lockRun;
    const prof = lockRun.profile();
    const pose = lockRun.boatPose();
    const stern = boat.s - cfg.boat.length / 2;
    const level = prof && pose.sample >= 0 ? prof.level : site.map.H;
    const water = this.water(prof, cfg, stern);
    const wake = lockRun.trail.strength > 0 && boat.alpha > 0 && cfg.boat.wake > 0;
    rippleMap.clear(pose.pt.x, pose.pt.z);
    this.marks.stir(time);
    this.marks.set(
      {
        pose,
        rudder: lockRun.rudder,
        path: wake ? lockRun.sternPath(cfg.boat.wakeLength) : [],
        strength: lockRun.trail.strength,
        alpha: boat.alpha,
        water: level + WATER_LIFT,
        banks: prof ? this.banks(prof, cfg) : [],
        swell: boat.fading ? boat.alpha : 1,
        keep: (p) => keepOnWater(p, water),
      },
      cfg,
    );
  }

  /** The boat at rest where the opening left it, while the last of its wake there dies away. */
  private left(): StagedBoat | null {
    if (this.trail.strength <= 0 || this.game.lockRun.profile()) return null;
    return { bow: LOCK_BOW, rock: 0, moving: false };
  }

  /** Before the weir is ever opened: on the supply canal, whose stone banks show no swells. */
  private stage({ bow, moving }: StagedBoat, cfg: Config, time: number, dt: number): void {
    const { lockRun, site } = this.game;
    const { length, wakeLength, wake } = cfg.boat;
    const pose = lockRun.poseAt(bow);
    const at = (s: number): typeof pose => lockRun.poseAt(s);
    const water = this.water(null, cfg, bow - length / 2);
    this.trail.update(dt, moving, 0, []);
    const { strength } = this.trail;
    const shows = strength > 0 && wake > 0;
    rippleMap.clear(pose.pt.x, pose.pt.z);
    this.marks.stir(time);
    this.marks.set(
      {
        pose,
        rudder: 0,
        path: shows ? sternPath(at, bow, bow - wakeLength - 1, length, wakeLength) : [],
        strength,
        alpha: 1,
        water: site.map.H + WATER_LIFT,
        banks: [],
        swell: 1,
        keep: (p) => keepOnWater(p, water),
      },
      cfg,
    );
  }

  dispose(): void {
    this.marks.dispose();
  }

  /** The water near a boat whose middle is `middle` along its track. */
  private water(prof: WaterProfile | null, cfg: Config, middle: number): Stretch[] {
    const { map } = this.game.site;
    if (!prof) return lockStretches(map, cfg.canal, null);
    const half = (i: number): number => this.half(prof, cfg, i);
    const out = lockStretches(map, prof.canal, half(0));
    const reach = cfg.boat.length + cfg.boat.wakeLength;
    const pts: Pt[] = [];
    const halves: number[] = [];
    for (let i = 0; i < Math.min(prof.samples.length, prof.wetCount); i++) {
      const d = prof.dist[i] as number;
      if (d < middle - reach || d > middle + reach) continue;
      pts.push(prof.samples[i] as Pt);
      halves.push(half(i));
    }
    out.push({ pts, half: halves });
    return out;
  }

  private half(prof: WaterProfile, cfg: Config, i: number): number {
    const stoneFrom = prof.connected
      ? prof.samples.length - this.game.site.map.outflow.length
      : Infinity;
    const full = waterHalf(prof.canal, prof.depth[i] as number, i >= stoneFrom);
    const p = prof.samples[i] as Pt;
    return Math.min(full, bridgeHalf(p, this.game.site.footpath.bridges, cfg));
  }

  /** The water's middle wherever the stern has lately been. */
  private banks(prof: WaterProfile, cfg: Config): BankPoint[] {
    return this.game.lockRun.trail.passed(cfg.boat.wakeLinger).map(({ sample, age }) => {
      const at = (i: number): Pt =>
        prof.samples[Math.min(prof.samples.length - 1, Math.max(0, i))] as Pt;
      const [a, b] = [at(sample - 1), at(sample + 1)];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return {
        pt: at(sample),
        side: { x: (b.z - a.z) / len, z: -(b.x - a.x) / len },
        half: this.half(prof, cfg, sample),
        age,
      };
    });
  }
}
