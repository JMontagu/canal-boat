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
  it('draws one arch per bridge, built over the wall rise time', () => {
    const fp = new FootPath([]);
    fp.addBridges([bridge(10)]);
    const view = new PathBridges(fp, 1);
    const cfg = DEFAULT_CONFIG;
    view.update(frame({ gameTime: 9, cfg: cfg }));
    // Not made until it starts to rise (look-and-feel AC-25).
    expect(view.visible).toBe(0);
    view.update(frame({ gameTime: 10 + cfg.canal.wallRise / 2, cfg: cfg }));
    expect(view.group.children).toHaveLength(1);
    const mesh = view.group.children[0]!;
    expect(view.visible).toBe(1);
    view.update(frame({ gameTime: 10 + cfg.canal.wallRise, cfg: cfg }));
    // Over the canal's line, which runs a little offside of the deck's centre.
    expect(mesh.position.y).toBeCloseTo(1.5);
    expect(mesh.position.x).toBeCloseTo(3);
    expect(mesh.position.z).toBeCloseTo(2 + cfg.bridge.towpath / 2);
  });

  it('redraws when the bridges change, and a redone bridge stands at once', () => {
    const fp = new FootPath([]);
    const view = new PathBridges(fp, 1);
    view.update(frame({ gameTime: 0, cfg: DEFAULT_CONFIG }));
    expect(view.group.children).toHaveLength(0);
    fp.addBridges([bridge(-Infinity)]);
    view.update(frame({ gameTime: 0, cfg: DEFAULT_CONFIG }));
    expect(view.visible).toBe(1);
    fp.removeBridges(1);
    view.update(frame({ gameTime: 0, cfg: DEFAULT_CONFIG }));
    expect(view.group.children).toHaveLength(0);
  });
});
