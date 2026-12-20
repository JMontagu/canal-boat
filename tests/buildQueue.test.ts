import { describe, expect, it } from 'vitest';
import { BuildQueue, type BuildItem, type DugLine, type Planner } from '../src/core/buildQueue';
import type { Change } from '../src/core/changes';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { SAMPLE_SPACING } from '../src/core/mapgen';
import { makeGame } from './helpers';

const noChange: Change = { apply: () => undefined, revert: () => undefined };

function lineFor(): DugLine {
  const { game, map } = makeGame(7);
  const cfg = cloneConfig(DEFAULT_CONFIG);
  return { hm: map.hm, samples: [], from: 0, to: 0, cfg, H: map.H, target: game.site };
}

/** A planner that builds at the given samples, and records that it placed them. */
function plannerAt(samples: number[], placed: BuildItem[][]): Planner {
  return () => {
    if (samples.length === 0) return null;
    const items = samples.map((i) => ({ i, t0: 0 }));
    return {
      items,
      place: () => {
        placed.push(items);
        return noChange;
      },
    };
  };
}

describe('BuildQueue', () => {
  it('builds every planner’s items in one pass along the line, at the wall speed', () => {
    const line = lineFor();
    const placed: BuildItem[][] = [];
    const q = new BuildQueue();
    const changes = q.start([plannerAt([10, 30], placed), plannerAt([20], placed)], line, 5);
    expect(changes).toHaveLength(2);
    expect(placed).toHaveLength(2);
    const step = SAMPLE_SPACING / line.cfg.canal.wallSpeed;
    const [walls, other] = placed as [BuildItem[], BuildItem[]];
    expect(walls[0]?.t0).toBeCloseTo(5, 9);
    expect(other[0]?.t0).toBeCloseTo(5 + 10 * step, 9);
    expect(walls[1]?.t0).toBeCloseTo(5 + 20 * step, 9);
    // Done once the last item has had the rise time to go up.
    const end = 5 + 20 * step + line.cfg.canal.wallRise;
    expect(q.active).toBe(true);
    expect(q.done(end - 0.01)).toBe(false);
    expect(q.done(end)).toBe(true);
  });

  it('says where the masons are: the last item started, in order along the line', () => {
    const line = lineFor();
    const q = new BuildQueue();
    q.start([plannerAt([30, 10], []), plannerAt([20], [])], line, 0);
    const step = SAMPLE_SPACING / line.cfg.canal.wallSpeed;
    expect(q.current(-1)?.i).toBe(10);
    expect(q.current(10 * step + 1e-9)?.i).toBe(20);
    expect(q.current(100)?.i).toBe(30);
    q.clear();
    expect(q.active).toBe(false);
  });

  it('has nothing to do when no planner plans anything', () => {
    const q = new BuildQueue();
    expect(q.start([plannerAt([], [])], lineFor(), 0)).toBeNull();
    expect(q.active).toBe(false);
    expect(q.done(1e9)).toBe(false);
  });
});
