import type { Heightmap } from './heightmap';
import type { TreeSpec } from './nature';
import { createNoise2D, mulberry32, smoothstep } from './noise';

/** What a tree looks like. Nothing else about a tree depends on its kind. */
export type TreeKind = 'oak' | 'poplar' | 'willow';

/** The share of willows and poplars on the lowest ground and on the highest. */
const VALLEY = { low: 0.6, high: 0.05 };
/** How wide a stand of one kind is, in units. */
const STAND = 14;

/**
 * The kind of each tree, from the ground it stands on and the map seed. Oaks grow everywhere;
 * willows and poplars mostly on the lower ground, each kind gathering in loose stands. `ground` is
 * the original ground, so digging never changes a tree's kind.
 */
export function treeKinds(hm: Heightmap, trees: readonly TreeSpec[], mapSeed: number): TreeKind[] {
  const heights = trees.map((t) => hm.groundAt(t.x, t.z));
  const sorted = [...heights].sort((a, b) => a - b);
  const at = (share: number): number => sorted[Math.floor(share * (sorted.length - 1))] ?? 0;
  const low = at(0.1);
  const high = Math.max(at(0.6), low + 1e-6);
  const stands = createNoise2D(mapSeed * 53 + 11);
  return trees.map((t, i) => {
    const rand = mulberry32(t.seed * 31 + 17);
    const up = smoothstep(low, high, heights[i] as number);
    const valley = VALLEY.low + (VALLEY.high - VALLEY.low) * up;
    if (rand() >= valley) return 'oak';
    return stands(t.x / STAND, t.z / STAND) + (rand() - 0.5) * 0.5 > 0 ? 'willow' : 'poplar';
  });
}
