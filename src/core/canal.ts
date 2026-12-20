import type { Config } from './config';
import type { Heightmap, Pt } from './heightmap';
import type { Change } from './changes';
import type { Revised } from './revised';

export type CanalCfg = Config['canal'];

export interface Pile {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface CellEdit {
  idx: number;
  before: number;
}

/** Lower the grid around one path sample to the canal profile. Never raises ground. */
export function carveSample(
  hm: Heightmap,
  p: Pt,
  cfg: CanalCfg,
  onChange?: (idx: number, before: number) => void,
): void {
  const hw = cfg.width / 2;
  const reach = hw + cfg.depth * cfg.bankRun;
  const bedZ = hm.groundAt(p.x, p.z) - cfg.depth;
  const ix0 = Math.max(0, Math.floor(hm.gridX(p.x - reach)));
  const ix1 = Math.min(hm.n - 1, Math.ceil(hm.gridX(p.x + reach)));
  const iz0 = Math.max(0, Math.floor(hm.gridX(p.z - reach)));
  const iz1 = Math.min(hm.n - 1, Math.ceil(hm.gridX(p.z + reach)));
  for (let iz = iz0; iz <= iz1; iz++) {
    const dz = hm.worldOf(iz) - p.z;
    for (let ix = ix0; ix <= ix1; ix++) {
      const d = Math.hypot(hm.worldOf(ix) - p.x, dz);
      if (d > reach) continue;
      const target = d <= hw ? bedZ : bedZ + (d - hw) / cfg.bankRun;
      const idx = hm.index(ix, iz);
      const cur = hm.surface[idx] as number;
      if (target < cur) {
        onChange?.(idx, cur);
        hm.surface[idx] = target;
      }
    }
  }
  hm.markDirty(ix0, iz0, ix1, iz1);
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

export function applyCells(hm: Heightmap, cells: Int32Array, values: Float32Array): void {
  for (let i = 0; i < cells.length; i++) {
    const idx = cells[i] as number;
    hm.surface[idx] = values[i] as number;
    hm.markIndexDirty(idx);
  }
}
