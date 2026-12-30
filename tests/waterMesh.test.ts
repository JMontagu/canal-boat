import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { STUB_START } from '../src/core/mapgen';
import { wallOffset } from '../src/core/retaining';
import {
  applyWater,
  CanalWater,
  createWaterMaterial,
  WATER_RIPPLE,
  WATER_SKY,
} from '../src/view/waterMesh';
import { waterRipple } from '../src/view/waterRipple';
import { dig, frame, makeGame, settle, surveyDig } from './helpers';
import { coloursApart } from './colours';

describe('CanalWater ribbon', () => {
  it('draws nothing while the lock is closed', () => {
    const { game, cfg } = makeGame();
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 0 }));
    const geo = (w.group.children[0] as THREE.Mesh).geometry;
    expect(geo.drawRange.count).toBe(0);
  });

  it('draws triangles that face up, so the water is visible from above', () => {
    const { game, cfg, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    for (let i = 0; i < 400; i++) game.update(1 / 30);
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 1 }));
    const geo = (w.group.children[0] as THREE.Mesh).geometry;
    expect(geo.drawRange.count).toBeGreaterThan(300);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const idx = geo.getIndex() as THREE.BufferAttribute;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    let up = 0;
    let down = 0;
    for (let i = 0; i < geo.drawRange.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i));
      b.fromBufferAttribute(pos, idx.getX(i + 1));
      c.fromBufferAttribute(pos, idx.getX(i + 2));
      const n = b.sub(a).cross(c.sub(a));
      if (n.y > 1e-6) up++;
      else if (n.y < -1e-6) down++;
    }
    expect(up).toBeGreaterThan(0);
    expect(down).toBe(0);
  });

  it('keeps the water surface at or above the canal bed along the whole canal', () => {
    const { game, cfg, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    for (let i = 0; i < 400; i++) game.update(1 / 30);
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 1 }));
    const prof = game.lockRun.profile();
    expect(w.surfaceY.length).toBeGreaterThan(100);
    w.surfaceY.forEach((y, i) => expect(y).toBeGreaterThanOrEqual((prof?.bed[i] as number) - 1e-6));
  });
});

describe('CanalWater end cap', () => {
  it('draws a round cap past the last drawn sample once water is in the canal', () => {
    const { game, cfg, map } = makeGame(7);
    dig(game, map.route.slice(0, 60));
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 0 }));
    expect(w.cap.geometry.drawRange.count).toBe(0);
    game.toggleLock();
    settle(game);
    w.update(frame({ cfg, time: 1 }));
    const geo = w.cap.geometry;
    expect(geo.drawRange.count).toBe(12 * 3);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const idx = geo.getIndex() as THREE.BufferAttribute;
    const end = game.site.path.end as { x: number; z: number };
    const before = game.site.path.samples[game.site.path.length - 2] as { x: number; z: number };
    expect(pos.getX(0)).toBeCloseTo(end.x);
    expect(pos.getZ(0)).toBeCloseTo(end.z);
    // Some of the cap lies beyond the last sample, in the direction the canal was heading.
    const tx = end.x - before.x;
    const tz = end.z - before.z;
    let ahead = 0;
    for (let i = 1; i < pos.count; i++) {
      if ((pos.getX(i) - end.x) * tx + (pos.getZ(i) - end.z) * tz > 0.5) ahead++;
    }
    expect(ahead).toBeGreaterThan(3);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < geo.drawRange.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i));
      b.fromBufferAttribute(pos, idx.getX(i + 1));
      c.fromBufferAttribute(pos, idx.getX(i + 2));
      expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);
    }
  });

  it('hides the cap again when the canal drains', () => {
    const { game, cfg, map } = makeGame(7);
    dig(game, map.route.slice(0, 10));
    game.toggleLock();
    for (let i = 0; i < 200; i++) game.update(1 / 30);
    const w = new CanalWater(game, cfg);
    game.toggleLock();
    for (let i = 0; i < 400; i++) game.update(1 / 30);
    w.update(frame({ cfg, time: 1 }));
    expect(w.cap.geometry.drawRange.count).toBe(0);
  });
});

describe('Lock water and feeder', () => {
  it('keeps the lock chamber full and visible with the lock closed', () => {
    const { game, cfg, map } = makeGame(7);
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 0 }));
    const quad = w.group.children.find(
      (c) =>
        c !== w.cap &&
        c !== w.exitQuad &&
        (c as THREE.Mesh).geometry.getAttribute('position').count === 4,
    ) as THREE.Mesh;
    expect(quad.visible).toBe(true);
    const pos = quad.geometry.getAttribute('position') as THREE.BufferAttribute;
    const depth = quad.geometry.getAttribute('aDepth') as THREE.BufferAttribute;
    for (let i = 0; i < 4; i++) {
      expect(pos.getY(i)).toBeCloseTo(map.H + 0.02);
      expect(depth.getX(i)).toBe(cfg.canal.depth);
    }
  });

  it('draws a feeder ribbon with up-facing triangles from the edge to the lock', () => {
    const { game, cfg, map } = makeGame(7);
    const w = new CanalWater(game, cfg);
    const feeder = w.group.children.find((c) => {
      const g = (c as THREE.Mesh).geometry;
      return g.getIndex() && g.getIndex()!.count === (map.feeder.length - 1) * 6;
    }) as THREE.Mesh;
    expect(feeder).toBeDefined();
    const geo = feeder.geometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const idx = geo.getIndex() as THREE.BufferAttribute;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i));
      b.fromBufferAttribute(pos, idx.getX(i + 1));
      c.fromBufferAttribute(pos, idx.getX(i + 2));
      expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);
    }
    const depth = geo.getAttribute('aDepth') as THREE.BufferAttribute;
    for (let i = 0; i < depth.count; i++) expect(depth.getX(i)).toBe(cfg.canal.depth);
  });
});

describe('CanalWater on tight turns', () => {
  it('never folds the ribbon, even on the tightest turn the canal allows', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { game, cfg } = makeGame(seed);
      const h = game.site.map.lock.dir;
      const left = { x: -h.z, z: h.x };
      for (const [ahead, side] of [
        [10, 0],
        [11, 16],
        [15, -3],
      ] as Array<[number, number]>) {
        const end = game.site.path.end as { x: number; z: number };
        const prev = game.site.path.samples[game.site.path.length - 2] as { x: number; z: number };
        const hl = Math.hypot(end.x - prev.x, end.z - prev.z);
        const hh = { x: (end.x - prev.x) / hl, z: (end.z - prev.z) / hl };
        const ll = { x: -hh.z, z: hh.x };
        surveyDig(game, {
          x: end.x + hh.x * ahead + ll.x * side,
          z: end.z + hh.z * ahead + ll.z * side,
        });
      }
      void left;
      game.toggleLock();
      settle(game);
      const w = new CanalWater(game, cfg);
      w.update(frame({ cfg, time: 1 }));
      const geo = (w.group.children[0] as THREE.Mesh).geometry;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const idx = geo.getIndex() as THREE.BufferAttribute;
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const c = new THREE.Vector3();
      let down = 0;
      for (let i = 0; i < geo.drawRange.count; i += 3) {
        a.fromBufferAttribute(pos, idx.getX(i));
        b.fromBufferAttribute(pos, idx.getX(i + 1));
        c.fromBufferAttribute(pos, idx.getX(i + 2));
        if (b.sub(a).cross(c.sub(a)).y < -1e-6) down++;
      }
      expect(down).toBe(0);
    }
  });
});

describe('Water running off the map edge', () => {
  it('has no end cap once the water has run through the outflow canal to the edge', () => {
    const { game, cfg, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    settle(game);
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 1 }));
    expect(w.cap.geometry.drawRange.count).toBe(0);
    const geo = (w.group.children[0] as THREE.Mesh).geometry;
    const total = (game.lockRun.profile()?.bed.length as number) - 1;
    expect(geo.drawRange.count).toBe(total * 6);
    expect(w.surfaceY.length).toBe(total + 1);
  });
});

describe('No dry gap at the gates, and no water outside the stone', () => {
  const along = (
    p: { x: number; z: number },
    from: { x: number; z: number },
    dir: { x: number; z: number },
  ): number => (p.x - from.x) * dir.x + (p.z - from.z) * dir.z;

  it('has no water in the strip between the gates and the dug canal while the weir is shut', () => {
    const { game, cfg } = makeGame(7);
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 0 }));
    expect(w.exitQuad.visible).toBe(false);
  });

  it('covers the whole strip from the lock walls to the first dug sample once the weir opens', () => {
    const { game, cfg, map } = makeGame(7);
    game.toggleLock();
    for (let i = 0; i < 90; i++) game.update(1 / 30);
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 1 }));
    expect(w.exitQuad.visible).toBe(true);
    const pos = w.exitQuad.geometry.getAttribute('position') as THREE.BufferAttribute;
    const chamber = w.lockQuad.geometry.getAttribute('position') as THREE.BufferAttribute;
    const d = (b: THREE.BufferAttribute, i: number): number =>
      along({ x: b.getX(i), z: b.getZ(i) }, map.lock.pos, map.lock.dir);
    const chamberEnd = Math.max(d(chamber, 0), d(chamber, 1), d(chamber, 2), d(chamber, 3));
    const exitStart = Math.min(d(pos, 0), d(pos, 1), d(pos, 2), d(pos, 3));
    const exitEnd = Math.max(d(pos, 0), d(pos, 1), d(pos, 2), d(pos, 3));
    // The chamber water meets the exit water, and the exit water reaches the first dug sample.
    expect(chamberEnd).toBeGreaterThanOrEqual(exitStart - 1e-6);
    expect(exitEnd).toBeGreaterThan(STUB_START + 0.2);
    // It is as wide as the canal there, and it fills with the canal.
    const first = game.lockRun.profile();
    expect(first?.depth[0]).toBeGreaterThan(0.9);
    const depth = w.exitQuad.geometry.getAttribute('aDepth') as THREE.BufferAttribute;
    expect(depth.getX(0)).toBeGreaterThan(0.9);
    expect(
      Math.abs(pos.getX(0) - pos.getX(1)) + Math.abs(pos.getZ(0) - pos.getZ(1)),
    ).toBeGreaterThan(cfg.canal.width);
  });

  it('puts the water in the exit strip level with the water in the canal beyond it', () => {
    const { game, cfg } = makeGame(7);
    game.toggleLock();
    for (let i = 0; i < 120; i++) game.update(1 / 30);
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 1 }));
    const pos = w.exitQuad.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(pos.getY(0)).toBeCloseTo(w.surfaceY[0] as number, 3);
  });

  it('keeps the water inside the stone lining of the outflow canal, on both banks', () => {
    const { game, cfg, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    settle(game);
    const w = new CanalWater(game, cfg);
    w.update(frame({ cfg, time: 1 }));
    const prof = game.lockRun.profile();
    const first = game.site.path.length;
    const pos = (w.group.children[0] as THREE.Mesh).geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    const face = wallOffset(cfg.canal) - 0.08;
    expect(prof?.connected).toBe(true);
    for (let i = first; i < (prof?.samples.length ?? 0); i++) {
      const p = prof?.samples[i] as { x: number; z: number };
      for (const k of [i * 2, i * 2 + 1]) {
        expect(Math.hypot(pos.getX(k) - p.x, pos.getZ(k) - p.z)).toBeLessThanOrEqual(face + 1e-4);
      }
    }
  });

  it('keeps the water inside the stone lining of the supply canal too', () => {
    const { game, cfg, map } = makeGame(7);
    const w = new CanalWater(game, cfg);
    const feeder = w.group.children.find((c) => {
      const g = (c as THREE.Mesh).geometry;
      return g.getIndex() && g.getIndex()!.count === (map.feeder.length - 1) * 6;
    }) as THREE.Mesh;
    const pos = feeder.geometry.getAttribute('position') as THREE.BufferAttribute;
    const face = wallOffset(cfg.canal) - 0.08;
    map.feeder.forEach((p, i) => {
      for (const k of [i * 2, i * 2 + 1]) {
        expect(Math.hypot(pos.getX(k) - p.x, pos.getZ(k) - p.z)).toBeLessThanOrEqual(face + 1e-4);
      }
    });
  });
});

describe('water colour', () => {
  const { look } = DEFAULT_CONFIG;
  /** The water mid-canal as its shader mixes it, `polar` from straight down, under this sky. */
  function waterUnder(sky: string, polar: number, waterSky: number, ripple = 0): THREE.Color {
    const low = (1 - Math.cos(polar)) ** WATER_SKY.power;
    const share = Math.min(WATER_SKY.most, waterSky * (WATER_SKY.least + WATER_SKY.low * low));
    const own = new THREE.Color(look.waterColor);
    const shown = new THREE.Color(sky).lerp(new THREE.Color(look.skyBlue), WATER_SKY.clear);
    const tint = (i: 0 | 1 | 2): number =>
      WATER_SKY.cool[i] * (WATER_SKY.deep[i] + (1 - WATER_SKY.deep[i]) * Math.min(1, 2 * low));
    shown.setRGB(shown.r * tint(0), shown.g * tint(1), shown.b * tint(2));
    return own.lerp(shown, share).multiplyScalar(1 + WATER_RIPPLE.light * ripple);
  }
  /** The default camera's angle from straight down. */
  const DEFAULT_POLAR = 1;

  it.each([
    ['clear sky', look.skyBlue],
    ['cloud', look.skyCloud],
  ])('look-and-feel AC-23: is greener than blue from the default camera, under %s', (_n, sky) => {
    // At the setting's strongest too.
    for (const waterSky of [look.waterSky, 1]) {
      const c = waterUnder(sky, DEFAULT_POLAR, waterSky);
      expect(c.g).toBeGreaterThan(c.b * 1.2);
    }
  });

  it.each(['grassLow', 'grassHigh', 'soil', 'pathColor'] as const)(
    'look-and-feel AC-23: is easy to tell from %s from the default camera',
    (ground) => {
      for (const sky of [look.skyBlue, look.skyCloud]) {
        const c = `#${waterUnder(sky, DEFAULT_POLAR, look.waterSky).getHexString()}`;
        expect(coloursApart(c, look[ground])).toBeGreaterThan(15);
      }
    },
  );

  it('look-and-feel AC-23: takes a change of `look.waterSky` at once', () => {
    const m = createWaterMaterial();
    const changed = cloneConfig(DEFAULT_CONFIG).look;
    for (const v of [0, 0.35, 1]) {
      changed.waterSky = v;
      applyWater(m, changed);
      expect(m.uniforms.uSky?.value).toBe(v);
    }
  });

  it('look-and-feel AC-27: stays greener than blue and apart from the ground, rippling', () => {
    // The lightest and darkest the ripples make the water at their default strength. Their brightest
    // patches, under white cloud, may come a little nearer the soil than still water does: the owner
    // chose the look over AC-23's bar of 15 (2026-12-30).
    for (const ripple of [-look.waterRipple, look.waterRipple]) {
      for (const sky of [look.skyBlue, look.skyCloud]) {
        const c = waterUnder(sky, DEFAULT_POLAR, look.waterSky, ripple);
        expect(c.g).toBeGreaterThan(c.b * 1.2);
        for (const ground of ['grassLow', 'grassHigh', 'soil', 'pathColor'] as const)
          expect
            .soft(coloursApart(`#${c.getHexString()}`, look[ground]), `${ground} ${ripple} ${sky}`)
            .toBeGreaterThan(13);
      }
    }
  });
});

describe('moving water', () => {
  it('look-and-feel AC-24: moves with the frames, with the weir closed, at the live settings', () => {
    const { game, cfg } = makeGame(7);
    const w = new CanalWater(game, cfg);
    const travel = (): number => waterRipple.uniforms.uRippleTravel.value;
    w.update(frame({ cfg }));
    const start = travel();
    cfg.look.waterRippleSpeed = 0.5;
    w.update(frame({ cfg, dt: 2 }));
    expect(travel() - start).toBeCloseTo(1);
    cfg.look.waterRipple = 0;
    w.update(frame({ cfg, dt: 1 }));
    expect(waterRipple.uniforms.uRipple.value).toBe(0);
  });

  it('look-and-feel AC-26: every stretch of water shares one pattern, placed on the map', () => {
    const { game, cfg } = makeGame(7);
    const w = new CanalWater(game, cfg);
    // The dug ribbon, its end cap, the exit strip, the feeder and the lock.
    expect(w.group.children).toHaveLength(5);
    for (const c of w.group.children) expect((c as THREE.Mesh).material).toBe(w.material);
    expect(w.material.uniforms.uRipple).toBe(waterRipple.uniforms.uRipple);
    expect(w.material.fragmentShader).toContain('rippleAt(vWorld.xz)');
  });
});
