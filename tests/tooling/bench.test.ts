import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { saveResult } from '../../qa/benchInbox';
import { inside } from '../../qa/callTree';
import { compareFigures, type ViewFigures } from '../../qa/figures';

describe('Comparing two results', () => {
  const view = (over: Partial<ViewFigures>): ViewFigures => ({
    view: 'woods',
    onTime: 0.9899,
    typical: 10,
    slowest: 20,
    cpu: 0.4,
    calls: 300,
    triangles: 612_345,
    ...over,
  });

  it('says what got slower by more than two runs differ', () => {
    const { rows, slower } = compareFigures(
      [view({})],
      [view({ typical: 10.9, slowest: 25, cpu: 0.8 })],
    );
    // The CPU doubled, but by less than a phone's clock can tell.
    expect(slower).toEqual(['woods, slowest']);
    expect(rows.woods).toMatchObject({
      'on time': '98.9% > 98.9%',
      typical: '10.0 > 10.9 (+9%)',
      slowest: '20.0 > 25.0 (+25%)',
    });
  });

  it('finds nothing slower in a faster result, and refuses one with a view missing', () => {
    expect(compareFigures([view({})], [view({ typical: 5 })]).slower).toEqual([]);
    expect(() => compareFigures([view({})], [])).toThrow('woods was only measured before');
  });
});

describe('Looking inside a function in a CPU profile', () => {
  it('counts only time under it, and a function that calls itself once', () => {
    const node = (id: number, functionName: string, children: number[] = []) => ({
      id,
      callFrame: { functionName },
      children,
    });
    const profile = {
      // main calls plan, which calls itself and then search; and draw, outside it.
      nodes: [
        node(1, 'main', [2, 5]),
        node(2, 'plan', [3]),
        node(3, 'plan', [4]),
        node(4, 'search'),
        node(5, 'draw'),
      ],
      samples: [2, 3, 4, 4, 5],
      timeDeltas: [1000, 1000, 3000, 3000, 9000],
    };
    const found = inside(profile, 'plan');
    expect(found.ms).toBe(8);
    expect(found.total).toEqual([['search', 0.75]]);
    expect(found.self).toEqual([
      ['search', 0.75],
      ['plan', 0.25],
    ]);
    expect(inside(profile, 'nowhere').ms).toBe(0);
  });
});

describe('Taking in a phone’s results', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-inbox-'));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('saves each under its own name, and refuses anything else', () => {
    const report = JSON.stringify({ when: 'Cool', views: [] });
    expect(saveResult(report, dir, 'abc')).toBe(path.join(dir, 'abc-phone-1.json'));
    expect(saveResult(report, dir, 'abc')).toBe(path.join(dir, 'abc-phone-2.json'));
    const text = saveResult(JSON.stringify({ parts: 'digging: 5 ms' }), dir, 'abc');
    expect(fs.readFileSync(text as string, 'utf8')).toBe('digging: 5 ms\n');
    for (const bad of ['not json', 'null', '{}', '{"parts":3}'])
      expect(saveResult(bad, dir, 'abc')).toBeNull();
    expect(fs.readdirSync(dir)).toHaveLength(3);
  });
});
