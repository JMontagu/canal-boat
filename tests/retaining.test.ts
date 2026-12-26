import { expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { wallOffset } from '../src/core/retaining';

it('puts a wall just outside the water, at the same offset the stone banks use', () => {
  const { canal } = DEFAULT_CONFIG;
  expect(wallOffset(canal)).toBeCloseTo(canal.width / 2 + 0.2);
});
