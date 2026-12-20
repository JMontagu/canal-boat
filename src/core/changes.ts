import { applyCells, type CanalPath, type Pile } from './canal';
import type { Cleared, NatureState } from './clearing';
import type { Heightmap, Pt } from './heightmap';
import type { WallSeg } from './retaining';

/** The parts of the game that an undoable change can touch. */
export interface ChangeTarget {
  readonly hm: Heightmap;
  readonly path: CanalPath;
  readonly piles: Pile[];
  readonly walls: WallSeg[];
  readonly nature: NatureState;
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
    apply: (t) => {
      for (const p of piles) t.piles.push(p);
    },
    revert: (t) => {
      t.piles.length -= piles.length;
    },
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
    apply: (t) => {
      for (const w of walls) t.walls.push({ ...w, t0: -Infinity });
    },
    revert: (t) => {
      t.walls.length -= walls.length;
    },
  };
}
