import type { Pt } from './heightmap';
import type { Change } from './changes';
import type { Revised } from './revised';

export interface Pile {
  x: number;
  z: number;
  radius: number;
  height: number;
}

/** The canal is one unbranching path of samples, in the order they were dug. */
export class CanalPath implements Revised {
  readonly samples: Pt[] = [];
  /** Goes up every time the canal grows or is cut back. */
  revision = 0;

  get length(): number {
    return this.samples.length;
  }

  get end(): Pt | null {
    return this.samples[this.samples.length - 1] ?? null;
  }

  push(p: Pt): void {
    this.samples.push(p);
    this.revision++;
  }

  popMany(count: number): void {
    this.samples.length = Math.max(0, this.samples.length - count);
    this.revision++;
  }
}

/** One undo step: the changes one surveyed line made, each able to apply and revert itself. */
export interface HistoryEntry {
  changes: Change[];
}

/** Unlimited undo and redo. Each step is a list of changes, so it stores only what changed. */
export class History {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get size(): number {
    return this.undoStack.length;
  }

  push(entry: HistoryEntry): void {
    this.undoStack.push(entry);
    this.redoStack.length = 0;
  }

  popUndo(): HistoryEntry | undefined {
    const e = this.undoStack.pop();
    if (e) this.redoStack.push(e);
    return e;
  }

  popRedo(): HistoryEntry | undefined {
    const e = this.redoStack.pop();
    if (e) this.undoStack.push(e);
    return e;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}
