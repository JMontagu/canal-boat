import { describe, expect, it } from 'vitest';
import { bankTop } from '../src/core/bankTop';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { Heightmap } from '../src/core/heightmap';

const cfg = cloneConfig(DEFAULT_CONFIG);
const LEVEL = 3;
const shape = { level: LEVEL, canal: cfg.canal, towpath: cfg.towpath };
const top = (height: number): number =>
  bankTop(
    new Heightmap(65, 0.5, new Float32Array(65 * 65).fill(height)),
    { x: 0, z: 0 },
    { x: 0, z: -1 },
    shape,
  );

describe('the banks beside the canal end', () => {
  it('survey AC-34: is the towpath’s height on level land', () => {
    expect(top(LEVEL)).toBeCloseTo(LEVEL + cfg.towpath.height);
  });

  it('survey AC-34: is the higher land of a cutting', () => {
    expect(top(LEVEL + 1.2)).toBeCloseTo(LEVEL + 1.2);
    expect(top(LEVEL + 3)).toBeCloseTo(LEVEL + 3);
  });

  it('survey AC-34: on an embankment, is the earth heaped to carry the towpath', () => {
    expect(top(LEVEL - 1.1)).toBeCloseTo(LEVEL + cfg.towpath.height);
  });
});
