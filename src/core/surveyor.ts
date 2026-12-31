import type { Config } from './config';
import { dist } from './geometry';
import type { Pt } from './heightmap';
import { snapToDock, type DigPlan } from './routePlanner';

/** Plans a dig from the canal end toward `target`, as `Game.plan` does. */
export type PlanFn = (target: Pt, maxSteps: number, useGravity: boolean) => DigPlan;

const endOf = (plan: DigPlan | null): Pt | null => plan?.points[plan.points.length - 1] ?? null;

/**
 * The survey line the player lays out from the canal end: picked up near the end, aimed at the
 * cursor (snapping onto the dock), placed, and handed to the crew once it can be dug. `Game` decides when
 * a survey may start and tells the player; this keeps the line itself.
 */
export class Surveyor {
  private current: DigPlan | null = null;
  private down = false;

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

  /** The end of the placed line, where its seal lies, or null when nothing placed can be dug. */
  get sealPoint(): Pt | null {
    return this.down ? endOf(this.current) : null;
  }

  /** Leave the line where it is aimed. False, and nothing placed, unless it can be dug there. */
  place(): boolean {
    this.down = this.fits(this.current);
    return this.down;
  }

  /**
   * Place the line aimed at `cursor`. A line that cannot be dug is refused: a line already placed
   * then stays as it was, and otherwise the line follows the cursor there.
   */
  placeAt(cursor: Pt): boolean {
    const plan = this.preview(cursor);
    if (!this.fits(plan)) {
      if (!this.down) this.current = plan;
      return false;
    }
    this.current = plan;
    this.down = true;
    return true;
  }

  /** Would placing at `cursor` move the placed line's end by less than `within`? */
  sameSpot(cursor: Pt, within: number): boolean {
    const at = this.sealPoint;
    const next = endOf(this.preview(cursor));
    return at !== null && next !== null && dist(at, next) < within;
  }

  /** A line can be placed if it can be dug and ends clear of the canal end's ring. */
  private fits(plan: DigPlan | null): boolean {
    const end = endOf(plan);
    const ring = (this.cfg.canal.width / 2 + 0.9) * this.cfg.survey.markerSize;
    return plan?.status === 'ok' && end !== null && dist(end, plan.origin) > ring;
  }

  private preview(cursor: Pt): DigPlan {
    const target = this.snapTarget(cursor);
    // Gravity must not pull a line away from the dock it is snapped onto.
    return this.planFn(target, 500, target === cursor);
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
    this.down = false;
  }

  /** Aim the line at the cursor, snapping to the dock when close. Returns the plan. */
  aim(cursor: Pt): DigPlan {
    this.current = this.preview(cursor);
    this.down = false;
    return this.current;
  }

  /** Drop the line. */
  clear(): void {
    this.current = null;
    this.down = false;
  }

  /**
   * Hand over the line for digging: its points, if it reaches its target and has something to
   * dig, and the survey is then over. Otherwise null, and the line stays as it is.
   */
  approve(): Pt[] | null {
    const plan = this.current;
    if (!plan || plan.status !== 'ok' || plan.points.length === 0) return null;
    this.clear();
    return plan.points;
  }
}
