export interface ContourTimings {
  fadeIn: number;
  hold: number;
  fadeOut: number;
  alwaysOn: boolean;
}

/** Ink fades in quickly on activity, holds while the player is active, then fades out. */
export class ContourFade {
  alpha = 0;
  private idle = Infinity;

  poke(): void {
    this.idle = 0;
  }

  update(dt: number, t: ContourTimings): number {
    this.idle += dt;
    if (t.alwaysOn || this.idle < t.hold) {
      this.alpha = Math.min(1, this.alpha + dt / Math.max(0.01, t.fadeIn));
    } else {
      this.alpha = Math.max(0, this.alpha - dt / Math.max(0.01, t.fadeOut));
    }
    return this.alpha;
  }
}
