import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { FootPath, type PathBridge } from '../src/core/footpath';
import { PathBridges } from '../src/view/pathBridges';
import { frame } from './helpers';

const bridge = (t0: number): PathBridge => ({
  i: 4,
  at: { x: 3, z: 2 },
  dir: { x: 1, z: 0 },
  halfSpan: 5.4,
  width: 3.2,
  level: 1.5,
  t0,
});

describe('PathBridges view (village-path AC-8)', () => {
  it('draws one arch per bridge, rising from the ground over the wall rise time', () => {
    const fp = new FootPath([]);
    fp.bridges.push(bridge(10));
    fp.version++;
    const view = new PathBridges(fp);
    const cfg = DEFAULT_CONFIG;
    view.update(frame({ gameTime: 9, cfg: cfg }));
    expect(view.group.children).toHaveLength(1);
    expect(view.visible).toBe(0);
    view.update(frame({ gameTime: 10 + cfg.canal.wallRise / 2, cfg: cfg }));
    const mesh = view.group.children[0]!;
    expect(view.visible).toBe(1);
    expect(mesh.position.y).toBeLessThan(1.5);
    view.update(frame({ gameTime: 10 + cfg.canal.wallRise, cfg: cfg }));
    expect(mesh.position.y).toBeCloseTo(1.5);
    expect(mesh.position.x).toBe(3);
  });

  it('redraws when the bridges change, and a redone bridge stands at once', () => {
    const fp = new FootPath([]);
    const view = new PathBridges(fp);
    view.update(frame({ gameTime: 0, cfg: DEFAULT_CONFIG }));
    expect(view.group.children).toHaveLength(0);
    fp.bridges.push(bridge(-Infinity));
    fp.version++;
    view.update(frame({ gameTime: 0, cfg: DEFAULT_CONFIG }));
    expect(view.visible).toBe(1);
    fp.bridges.length = 0;
    fp.version++;
    view.update(frame({ gameTime: 0, cfg: DEFAULT_CONFIG }));
    expect(view.group.children).toHaveLength(0);
  });
});
