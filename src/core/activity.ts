import type { Change } from './changes';
import type { Pt } from './heightmap';

/**
 * Something in the game that runs over time, such as an approved line being worked or the water
 * and the boat. `Game` steps every running activity, blocks editing while any of them asks it to,
 * and points the camera at the first one with a focus.
 */
export interface Activity {
  /** Run for `dt` seconds, up to game time `time`. True once it is done and can be dropped. */
  update(dt: number, time: number): boolean;
  /** Where the work is at `time`, for the camera to follow, or null for nothing to follow. */
  focus(time: number): Pt | null;
  /** While true, the player cannot survey, undo or redo. */
  readonly blocksEditing: boolean;
  /** Once done: what it changed on the map, recorded as one undo step. Null if nothing. */
  changes?(): Change[] | null;
}
