import type { Pt } from '../core/heightmap';
import type { CameraRig } from './cameraRig';
import type { Screen } from '../ui/touchInput';

export type { Screen };

/** A turn as the smallest angle, between -pi and pi. */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

const mid = (a: Screen, b: Screen): Screen => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * The camera moved by fingers on a touch screen (camera-and-controls AC-7, AC-8, AC-10). Each
 * gesture follows the fingers directly, so it needs no speed setting: the land under a dragging
 * finger stays under it, a pinch zooms by the change in the fingers' spread about the point
 * between them, and a twist turns the view by the angle the fingers turn. The tilt stays where it
 * is, and the rig keeps its limits.
 */
export class TouchCamera {
  constructor(
    private readonly rig: CameraRig,
    /** The canvas's size in CSS pixels. */
    private readonly size: () => { width: number; height: number },
  ) {}

  /** The ground under a point on screen, or null for sky. */
  ground(s: Screen): Pt | null {
    const { width, height } = this.size();
    return this.rig.groundAt((s.x / width) * 2 - 1, -(s.y / height) * 2 + 1);
  }

  /** One finger moved from `from` to `to`: the land under it follows it. Stops following. */
  drag(from: Screen, to: Screen): void {
    const a = this.ground(from);
    const b = this.ground(to);
    if (a && b) this.rig.shift(a.x - b.x, a.z - b.z);
  }

  /**
   * Two fingers moved from `pa`, `pb` to `na`, `nb`. They zoom and turn the view; and once
   * `panning`, or when the camera is not following anything, the land between them stays between
   * them as they move. Pinching and twisting alone keep following.
   */
  twoFinger(pa: Screen, pb: Screen, na: Screen, nb: Screen, panning: boolean): void {
    const anchor = this.ground(mid(pa, pb));
    const before = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    const after = Math.hypot(nb.x - na.x, nb.y - na.y);
    if (before > 1 && after > 1) this.rig.zoomBy(before / after);
    const turn = wrap(Math.atan2(nb.y - na.y, nb.x - na.x) - Math.atan2(pb.y - pa.y, pb.x - pa.x));
    if (before > 1 && after > 1) this.rig.rotate(turn);
    if (!anchor || (this.rig.following && !panning)) return;
    const now = this.ground(mid(na, nb));
    if (now) this.rig.shift(anchor.x - now.x, anchor.z - now.z);
  }
}
