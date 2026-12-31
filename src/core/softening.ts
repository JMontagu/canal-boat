import { poseOn } from './boatPose';
import type { Pt } from './heightmap';
import { hullOutline } from './hull';
import type { Narrows } from './narrows';

/** How far either side of a tight place the boat eases into turning nearer its middle. */
const EASE = 4.5;
/** How closely along the track the need is worked out. */
const GRID = 0.1;

export interface Boat {
  length: number;
  beam: number;
  pivot: number;
}

/** How far the hull sticks out past the sides of the tight places, when it turns about `pivot`. */
function excess(
  pointAt: (s: number) => Pt,
  bow: number,
  { length, beam }: Boat,
  pivot: number,
  places: readonly Narrows[],
): number {
  const pose = poseOn(pointAt, bow, length, pivot);
  let worst = -Infinity;
  for (const n of places) {
    // Too far off to matter.
    const reach = length / 2 + beam + Math.max(Math.abs(n.from), Math.abs(n.to));
    if (Math.hypot(pose.pt.x - n.at.x, pose.pt.z - n.at.z) > reach) continue;
    for (const p of hullOutline(pose, length, beam)) {
      const along = (p.x - n.at.x) * n.dir.x + (p.z - n.at.z) * n.dir.z;
      if (along < n.from || along > n.to) continue;
      const across = (p.x - n.at.x) * n.dir.z - (p.z - n.at.z) * n.dir.x;
      worst = Math.max(worst, Math.abs(across) - n.half(along));
    }
  }
  return worst;
}

/**
 * The pivot the bow at `bow` needs on its own: the boat's, moved back toward the middle only as
 * far as that helps it through.
 */
function needed(
  pointAt: (s: number) => Pt,
  bow: number,
  boat: Boat,
  places: readonly Narrows[],
): number {
  const at = (p: number): number => excess(pointAt, bow, boat, p, places);
  const full = at(boat.pivot);
  if (full <= 0) return boat.pivot;
  // It may not fit even turning about its middle: then do as well as that does.
  const best = Math.max(0, at(0.5)) + 1e-3;
  if (full <= best) return boat.pivot;
  let lo = boat.pivot;
  let hi = 0.5;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid) <= best) hi = mid;
    else lo = mid;
  }
  return hi;
}

const fade = (t: number): number => 1 - t * t * (3 - 2 * t);

/**
 * Where the boat turns about, along one track and past its tight places. It is the boat's own
 * pivot but near a place where the full swing would not fit, and eases there and back, so the boat
 * never jumps. What each point of the track needs is kept until the boat or the places change.
 */
export class Softening {
  private key = '';
  private readonly memo = new Map<number, number>();

  pivotAt(
    pointAt: (s: number) => Pt,
    bow: number,
    boat: Boat,
    places: readonly Narrows[],
    /** Anything else that changes what is needed. */
    version: string,
  ): number {
    const { length, beam, pivot } = boat;
    const key = `${length} ${beam} ${pivot} ${version}`;
    if (key !== this.key) {
      this.key = key;
      this.memo.clear();
    }
    let out = pivot;
    for (let i = Math.ceil((bow - EASE) / GRID); i * GRID <= bow + EASE; i++) {
      let need = this.memo.get(i);
      if (need === undefined) {
        need = needed(pointAt, i * GRID, boat, places);
        this.memo.set(i, need);
      }
      if (need > pivot)
        out = Math.max(out, pivot + (need - pivot) * fade(Math.abs(bow - i * GRID) / EASE));
    }
    return out;
  }
}
