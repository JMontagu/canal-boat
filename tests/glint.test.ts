import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { treeParams } from '../src/core/nature';
import { openingBeats } from '../src/core/opening';
import { Glint, GlintPath } from '../src/view/glint';
import { InkTrail } from '../src/view/inkTrail';
import { OpeningCamera } from '../src/view/openingCamera';
import { treeHeight } from '../src/view/trees';
import { frame, makeGame, sharedMap } from './helpers';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const VIEWS = [16 / 10, 402 / 664, 390 / 844];
const cfg = cloneConfig(DEFAULT_CONFIG);
const STEPS = 240;

describe.each(SEEDS)('the glint on seed %i', (seed) => {
  const map = sharedMap(seed);
  const path = new GlintPath(map, cfg);
  const flight = Array.from({ length: STEPS + 1 }, (_, i) => path.at(i / STEPS));
  const end = map.stub[map.stub.length - 1]!;

  it('opening AC-8: goes from the light to the canal’s end, through no land or tree', () => {
    const [first, last] = [flight[0]!, flight[STEPS]!];
    expect(Math.hypot(first.x - map.dock.pos.x, first.z - map.dock.pos.z)).toBeLessThan(1e-6);
    expect(Math.hypot(last.x - end.x, last.z - end.z)).toBeLessThan(1e-6);
    for (const p of flight) {
      expect(p.y - map.hm.surfaceAt(p.x, p.z)).toBeGreaterThan(0.4);
      for (const t of map.trees) {
        const high = treeHeight(t.seed);
        const { crown, scale } = treeParams(t.seed);
        if (Math.hypot(t.x - p.x, t.z - p.z) < crown * scale + 0.5)
          expect(p.y).toBeGreaterThan(map.hm.surfaceAt(t.x, t.z) + high + 0.3);
      }
    }
  });

  it('opening AC-8: is in the picture all the way, as a curve and not a straight drop', () => {
    const film = new OpeningCamera(map, cfg);
    for (const aspect of VIEWS) {
      const camera = new THREE.PerspectiveCamera(45, aspect, 0.5, 900);
      const { eye, look } = film.shotAt(openingBeats(cfg.opening).up, aspect);
      camera.position.copy(eye);
      camera.lookAt(eye.clone().add(look));
      camera.updateMatrixWorld();
      const seen = flight.map((p) => p.clone().project(camera));
      for (const v of seen) {
        expect(Math.abs(v.x)).toBeLessThan(0.9);
        expect(Math.abs(v.y)).toBeLessThan(0.92);
      }
      const out = Math.max(...seen.map((v) => Math.abs(v.x - seen[STEPS]!.x))) * aspect;
      expect(out).toBeGreaterThan(0.15);
    }
  });

  it('opening AC-17: comes down along the canal’s line over its ink, with no kink', () => {
    const { dir } = map.lock;
    for (let i = 1; i < STEPS; i++) {
      const [a, b, c] = [flight[i - 1]!, flight[i]!, flight[i + 1]!];
      const turn = b.clone().sub(a).angleTo(c.clone().sub(b));
      if (b.distanceTo(a) > 0.02) expect(turn).toBeLessThan(0.12);
      if (path.inked(i / STEPS) > 0) {
        const [x, z] = [b.x - end.x, b.z - end.z];
        expect(Math.abs(z * dir.x - x * dir.z)).toBeLessThan(0.01);
      }
    }
    expect(path.inked(0.5)).toBe(0);
    expect(path.inked(1)).toBe(1);
  });
});

describe('the glint and its ink, as drawn', () => {
  const { game, map } = makeGame();
  const end = map.stub[map.stub.length - 1]!;

  it('opening AC-8: the spark shows only while it flies, and has gone into the ring', () => {
    const path = new GlintPath(map, cfg);
    let look: { path: GlintPath; flown: number; gone: number } | null = null;
    const glint = new Glint(() => look);
    glint.update(frame({ cfg }));
    expect(glint.mesh.visible).toBe(false);
    look = { path, flown: 0.5, gone: 0 };
    glint.update(frame({ cfg }));
    expect(glint.mesh.visible).toBe(true);
    const at = glint.mesh.geometry.getAttribute('aAt');
    expect(new THREE.Vector3().fromBufferAttribute(at, 0).distanceTo(path.at(0.5))).toBeLessThan(
      1e-3,
    );
    look = { path, flown: 1, gone: 1 };
    glint.update(frame({ cfg }));
    expect(glint.mesh.visible).toBe(false);
  });

  it('opening AC-17: the ink is inkLength long, lies on the ground and ends at the canal’s end', () => {
    for (const inkLength of [8, 5]) {
      const c = cloneConfig(DEFAULT_CONFIG);
      c.opening.inkLength = inkLength;
      let drawn = 1;
      const ink = new InkTrail(game.site.hm, () => ({
        end,
        heading: map.lock.dir,
        drawn,
        shown: 1,
      }));
      ink.update(frame({ cfg: c }));
      const at = ink.mesh.geometry.getAttribute('position');
      const reach: number[] = [];
      for (let i = 0; i < at.count; i++) {
        const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
        expect(y - game.site.hm.surfaceAt(x, z)).toBeCloseTo(0.16, 3);
        reach.push((x - end.x) * map.lock.dir.x + (z - end.z) * map.lock.dir.z);
      }
      expect(Math.min(...reach)).toBeCloseTo(0, 3);
      expect(Math.max(...reach)).toBeCloseTo(inkLength, 3);
      const whole = ink.mesh.geometry.drawRange.count;
      drawn = 0.5;
      ink.update(frame({ cfg: c }));
      expect(ink.mesh.geometry.drawRange.count).toBe(whole / 2);
      drawn = 0;
      ink.update(frame({ cfg: c }));
      expect(ink.mesh.visible).toBe(false);
    }
  });
});
