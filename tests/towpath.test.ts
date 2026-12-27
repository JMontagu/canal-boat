import { describe, expect, it } from 'vitest';
import { bareGround } from '../src/core/bareGround';
import { DEFAULT_CONFIG } from '../src/core/config';
import { edgeOf, shapeGround, type PoundShape } from '../src/core/earthworks';
import { distToPolyline } from '../src/core/geometry';
import { Heightmap, type Pt } from '../src/core/heightmap';
import { acrossTrack, NO_TOWPATH, trackFar } from '../src/core/towpath';
import { finishDig, makeGame, surveyTo } from './helpers';

describe('towpath AC-18: digging leaves no spoil piles', () => {
  it('leaves the ground and its grass past the works exactly as before', () => {
    const { game, cfg } = makeGame(7);
    const { hm } = game.site;
    const ground = Float32Array.from(hm.surface);
    const bare = bareGround(game.site, cfg, game.time);
    surveyTo(game, 26);
    expect(game.approveSurvey()).toBe(true);
    finishDig(game);
    const after = bareGround(game.site, cfg, game.time);
    // Past the reach of any cut or bank on this land. The heaps used to lie beyond it.
    const past = 5.5;
    const line: Pt[] = game.site.path.samples;
    let checked = 0;
    for (let i = 0; i < hm.n * hm.n; i++) {
      const p = { x: hm.worldOf(i % hm.n), z: hm.worldOf(Math.floor(i / hm.n)) };
      if (distToPolyline(p, line) < past) continue;
      checked++;
      expect(hm.surface[i]).toBe(ground[i]);
      expect(after[i]).toBe(bare[i]);
    }
    expect(checked).toBeGreaterThan(1000);
  });
});

describe('towpath shape: a level shelf on the right bank, only where asked for', () => {
  const { canal, towpath } = DEFAULT_CONFIG;
  const level = 3;
  const edge = edgeOf(canal);
  const far = trackFar(edge, towpath);
  const line: Pt[] = Array.from({ length: 41 }, (_, i) => ({ x: i * 0.5 - 10, z: 0 }));

  /** The ground across the canal's middle, on land \`rise\` over the water. */
  const dug = (rise: number, withTowpath = true) => {
    const flat = new Heightmap(81, 0.5);
    const hm = new Heightmap(
      81,
      0.5,
      flat.original.map(() => level + rise),
    );
    const s: PoundShape = { level, canal, ...(withTowpath ? { towpath } : {}) };
    shapeGround(hm, line, [], s);
    // Heading +x, the canal's right is -z.
    return {
      right: (d: number) => hm.surfaceAt(0, -d),
      left: (d: number) => hm.surfaceAt(0, d),
      across: (d: number) => hm.sample(hm.towpath, 0, -d),
      hm,
    };
  };

  for (const [name, rise] of [
    ['level land', 0],
    ['low ground', -1],
    ['high ground', 1],
  ] as const) {
    it(`is level across, \`towpath.height\` above the water, on ${name}`, () => {
      const g = dug(rise);
      for (let d = 3.5; d <= far - 0.5; d += 0.5)
        expect(g.right(d)).toBeCloseTo(level + towpath.height, 5);
      expect(g.across(4)).toBeCloseTo(acrossTrack(4, edge, towpath), 5);
      // The other bank is as it was.
      const plain = dug(rise, false);
      for (let d = 0.5; d <= 8; d += 0.5) expect(g.left(d)).toBe(plain.left(d));
    });
  }

  it('is nowhere for a canal without one', () => {
    const g = dug(0, false);
    expect(g.hm.towpath.every((t) => t === NO_TOWPATH)).toBe(true);
    for (let d = 3.5; d <= far; d += 0.5) expect(g.right(d)).toBeCloseTo(level, 5);
  });
});
