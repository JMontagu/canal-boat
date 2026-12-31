import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bridgeShape } from '../src/core/bridgeShape';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { FootPath, type PathBridge } from '../src/core/footpath';
import { createBridgeModel, type BridgeModel } from '../src/view/bridgeModel';
import { flatNormals } from '../src/view/bridgeParts';
import { PathBridges } from '../src/view/pathBridges';
import { frame } from './helpers';

const cfg = cloneConfig(DEFAULT_CONFIG);
const shape = bridgeShape(cfg.bridge, cfg.towpath);

/** Every mesh that shows, as its place and its corners. */
function shown(model: BridgeModel): string[] {
  model.group.updateMatrixWorld(true);
  const out: string[] = [];
  model.group.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const p = (o.geometry as THREE.BufferGeometry).getAttribute('position');
    const at = [0, Math.floor(p.count / 2), p.count - 1].flatMap((i) =>
      new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(),
    );
    out.push([p.count, ...at.map((v) => v.toFixed(4))].join());
  });
  return out.sort();
}

const meshes = (model: BridgeModel): number => {
  let n = 0;
  model.group.traverse((o) => void (n += o instanceof THREE.Mesh ? 1 : 0));
  return n;
};

const bridge = (x: number, t0: number): PathBridge => ({
  i: 4,
  at: { x, z: 2 },
  dir: { x: 1, z: 0 },
  halfSpan: 5.4,
  width: 3.2,
  level: 1.5,
  t0,
});

describe('A bridge made a piece at a time', () => {
  it.each(['brick', 'stone'] as const)(
    'look-and-feel AC-26: shows the same in %s as one made whole, at every stage',
    (material) => {
      const whole = createBridgeModel(shape, cfg, material);
      const going = createBridgeModel(shape, cfg, material, 0);
      expect(meshes(going)).toBeLessThan(meshes(whole) / 4);
      for (let f = 0; f <= 90; f++) {
        whole.pose(f / 90);
        going.pose(f / 90);
        expect(shown(going)).toEqual(shown(whole));
      }
    },
  );

  it('look-and-feel AC-25: has little left to make by the time it is finished', () => {
    const model = createBridgeModel(shape, cfg, 'brick', 0);
    let most = 0;
    let before = meshes(model);
    const frames = cfg.bridge.buildTime * 60;
    for (let f = 1; f < frames; f++) {
      model.pose(f / frames);
      const now = meshes(model);
      // The centering and the coping are each many small pieces, made in one go.
      if (f > 3) most = Math.max(most, now - before);
      before = now;
    }
    expect(most).toBeLessThan(60);
    model.pose(1);
    expect(meshes(model)).toBe(before);
  });

  it('look-and-feel AC-25: leaves the bridges that stand alone when another is added', () => {
    const path = new FootPath([]);
    const view = new PathBridges(path, 1);
    path.addBridges([bridge(3, -Infinity)]);
    view.update(frame({ cfg, gameTime: 10 }));
    const [first] = view.group.children;
    path.addBridges([bridge(40, 10)]);
    view.update(frame({ cfg, gameTime: 10 }));
    // Made when it starts to rise, not in the frame that plans it.
    expect(view.group.children).toHaveLength(1);
    view.update(frame({ cfg, gameTime: 10.1 }));
    expect(view.group.children).toHaveLength(2);
    expect(view.group.children[0]).toBe(first);
    // A setting that shapes them all makes them all again.
    const wider = cloneConfig(cfg);
    wider.look.brickColor = '#123456';
    view.update(frame({ cfg: wider, gameTime: 10.1 }));
    expect(view.group.children).toHaveLength(2);
    expect(view.group.children).not.toContain(first);
  });

  it('look-and-feel AC-26: works out the normals to the same numbers as Three.js', () => {
    const geo = new THREE.TorusKnotGeometry(3.3, 0.7, 40, 7).toNonIndexed();
    geo.computeVertexNormals();
    const theirs = Float32Array.from(geo.getAttribute('normal').array);
    flatNormals(geo);
    expect(geo.getAttribute('normal').array).toEqual(theirs);
  });
});
