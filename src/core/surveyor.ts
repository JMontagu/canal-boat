import type { Config } from './config';
import { dist } from './geometry';
import type { Pt } from './heightmap';
import { snapToDock, type DigPlan } from './routePlanner';

/** Plans a dig from the canal end toward `target`, as `Game.plan` does. */
export type PlanFn = (target: Pt, maxSteps: number, useGravity: boolean) => DigPlan;

/**
 * The survey line the player lays out from the canal end: picked up near the end, aimed at the
 * cursor (snapping onto the dock), and handed to the crew once it can be dug. `Game` decides when
 * a survey may start and tells the player; this keeps the line itself.
 */
export class Surveyor {
  private current: DigPlan | null = null;

  constructor(
    private readonly cfg: Config,
    /** Where the dug canal joins the outflow canal. */
    private readonly dockPoint: Pt,
    private readonly planFn: PlanFn,
  ) {}

  /** The line being laid out, or null. */
  get plan(): DigPlan | null {
    return this.current;
  }

  /** Is `p` close enough to the canal end to pick it up? */
  nearEnd(end: Pt | null, p: Pt): boolean {
    return end !== null && dist(p, end) <= this.cfg.survey.endSnap;
  }

  /** The target a survey aims at: the dock's snap point when the cursor is near it. */
  snapTarget(cursor: Pt): Pt {
    return snapToDock(cursor, this.dockPoint, this.cfg.survey.dockSnap);
  }

  /** Start a line at the canal end, aimed at the end itself. */
  start(end: Pt): void {
    this.current = this.planFn(end, 500, true);
  }

  /** Aim the line at the cursor, snapping to the dock when close. Returns the plan. */
  aim(cursor: Pt): DigPlan {
    const target = this.snapTarget(cursor);
    // Gravity must not pull a line away from the dock it is snapped onto.
    this.current = this.planFn(target, 500, target === cursor);
    return this.current;
  }

  /** Drop the line. */
  clear(): void {
    this.current = null;
  }

  /**
   * Hand over the line for digging: its points, if it reaches its target and has something to
   * dig, and the survey is then over. Otherwise null, and the line stays as it is.
   */
  approve(): Pt[] | null {
    const plan = this.current;
    if (!plan || plan.status !== 'ok' || plan.points.length === 0) return null;
    this.current = null;
    return plan.points;
  }
}
