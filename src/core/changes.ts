import { applyCells, type CanalPath, type Pile } from './canal';
import type { Cleared, NatureState } from './clearing';
import type { FootPath, PathBridge } from './footpath';
import type { PathStretch } from './pathStretches';
import type { Heightmap, Pt } from './heightmap';
import type { WallSeg } from './retaining';
import type { RevisedList } from './revised';

/** The parts of the game that an undoable change can touch. */
export interface ChangeTarget {
  readonly hm: Heightmap;
  readonly path: CanalPath;
  readonly piles: RevisedList<Pile>;
  readonly walls: RevisedList<WallSeg>;
  readonly nature: NatureState;
  readonly footpath: FootPath;
}

/**
 * One undoable change to the game. A history entry is a list of these: undo reverts them last
 * first, redo applies them in order. Each change already stands when it is recorded.
 */
export interface Change {
  apply(target: ChangeTarget): void;
  revert(target: ChangeTarget): void;
}

/** Ground cut away by the crew: each touched cell's height before and after. */
export function cutCells(cells: Int32Array, before: Float32Array, after: Float32Array): Change {
  return {
    apply: (t) => applyCells(t.hm, cells, after),
    revert: (t) => applyCells(t.hm, cells, before),
  };
}

/** Samples added to the end of the canal. */
export function dugSamples(samples: Pt[]): Change {
  return {
    apply: (t) => {
      for (const s of samples) t.path.push(s);
    },
    revert: (t) => t.path.popMany(samples.length),
  };
}

/** Spoil piles thrown up beside the canal. */
export function spoilPiles(piles: Pile[]): Change {
  return {
    apply: (t) => t.piles.push(...piles),
    revert: (t) => t.piles.dropLast(piles.length),
  };
}

/** Trees and flowers cleared to make way, by index. Undone, they grow back. */
export function clearedNature(cleared: Cleared): Change {
  return {
    apply: (t) => t.nature.remove(cleared),
    revert: (t) => t.nature.regrow(cleared),
  };
}

/** Retaining walls raised by the masons. Redone, they stand at once at full height. */
export function builtWalls(walls: WallSeg[]): Change {
  return {
    apply: (t) => t.walls.push(...walls.map((w) => ({ ...w, t0: -Infinity }))),
    revert: (t) => t.walls.dropLast(walls.length),
  };
}

/** The village path re-routed from one line to another. */
export function reroutedPath(
  before: readonly Pt[],
  after: readonly Pt[],
  stretches: readonly PathStretch[] = [],
): Change {
  // Redone, the new stretches are laid and the old ones are scars at once.
  const done = stretches.map((s) => ({ ...s, start: -Infinity, t0: -Infinity }));
  return {
    apply: (t) => t.footpath.reroute(after, done),
    revert: (t) => t.footpath.unroute(before, stretches.length),
  };
}

/** Bridges built to carry the village path. Redone, they stand at once. */
export function builtBridges(bridges: PathBridge[]): Change {
  return {
    apply: (t) => t.footpath.addBridges(bridges.map((b) => ({ ...b, t0: -Infinity }))),
    revert: (t) => t.footpath.removeBridges(bridges.length),
  };
}

/** Several changes as one: applied in order, reverted last first. */
export function allOf(changes: Change[]): Change {
  return {
    apply: (t) => changes.forEach((c) => c.apply(t)),
    revert: (t) => [...changes].reverse().forEach((c) => c.revert(t)),
  };
}
