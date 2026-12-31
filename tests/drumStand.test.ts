import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { drumStand } from '../src/core/drumStand';
import { bedAt } from '../src/core/earthworks';
import { Heightmap } from '../src/core/heightmap';

const cfg = cloneConfig(DEFAULT_CONFIG);
const LEVEL = 3;
const shape = { level: LEVEL, canal: cfg.canal, towpath: cfg.towpath };
const flat = (height: number): Heightmap =>
  new Heightmap(65, 0.5, new Float32Array(65 * 65).fill(height));
const stand = (height: number) =>
  drumStand(flat(height), { x: 0, z: 0 }, { x: 0, z: -1 }, shape, 0.15);

describe('the compass drum stand', () => {
  it('survey AC-34: stands on the trench bed, its top level just above the towpath', () => {
    const { bed, top } = stand(LEVEL);
    expect(bed).toBeCloseTo(LEVEL - cfg.canal.depth);
    expect(top).toBeCloseTo(LEVEL + cfg.towpath.height + 0.15);
  });

  it('survey AC-34: rises above the higher land of a cutting', () => {
    expect(stand(LEVEL + 1.2).top).toBeCloseTo(LEVEL + 1.2 + 0.15);
    const deep = stand(LEVEL + 3);
    expect(deep.bed).toBeCloseTo(bedAt(LEVEL + 3, shape));
    expect(deep.top).toBeCloseTo(LEVEL + 3 + 0.15);
  });

  it('survey AC-34: on an embankment, stands above the earth heaped to carry the towpath', () => {
    expect(stand(LEVEL - 1.1).top).toBeCloseTo(LEVEL + cfg.towpath.height + 0.15);
  });
});
