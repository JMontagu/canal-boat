import type { Pile } from './canal';
import type { Cleared, NatureState } from './clearing';
import type { FootPath, PathBridge } from './footpath';
import type { PathStretch } from './pathStretches';
import type { Pt } from './heightmap';
import type { Pound } from './pound';
import type { HoldingWalls } from './retaining';
import type { RevisedList } from './revised';

/** The parts of the game that an undoable change can touch. */
export interface ChangeTarget {
  readonly pound: Pound;
  readonly piles: RevisedList<Pile>;
  readonly walls: HoldingWalls;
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

/** Samples added to the end of the canal, and the ground shaped for them. */
export function dugSamples(samples: Pt[]): Change {
  return {
    apply: (t) => {
      for (const s of samples) t.pound.dig(s);
    },
    revert: (t) => t.pound.undig(samples.length),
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

/** The ground worked out afresh, once what shapes it has changed, on the way named. */
export function reshapedGround(on: 'apply' | 'revert'): Change {
  const reshape = (t: ChangeTarget): void => t.pound.reshape();
  return { apply: () => {}, revert: () => {}, [on]: reshape };
}

/** Stretches of the village path that stay put, with the canal's slopes held off them. */
export function heldPath(stretches: ReadonlyArray<readonly Pt[]>): Change {
  return {
    apply: (t) => {
      t.footpath.hold(stretches);
      t.pound.reshape();
    },
    revert: (t) => {
      t.footpath.release(stretches.length);
      t.pound.reshape();
    },
  };
}

/** Several changes as one: applied in order, reverted last first. */
export function allOf(changes: Change[]): Change {
  return {
    apply: (t) => changes.forEach((c) => c.apply(t)),
    revert: (t) => [...changes].reverse().forEach((c) => c.revert(t)),
  };
}
