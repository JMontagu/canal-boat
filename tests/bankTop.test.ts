import { describe, expect, it } from 'vitest';
import { bankTop } from '../src/core/bankTop';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { surveyAndDig } from '../src/core/autoDig';
import { Heightmap, type Pt } from '../src/core/heightmap';
import { endHeading } from '../src/view/guideState';
import { makeGame } from './helpers';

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

describe('the banks at every canal end of a played map', () => {
  it('survey AC-34: the ring’s height is that of the higher bank, on seeds 1 to 12', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { game } = makeGame(seed);
      const { hm, pound, path } = game.site;
      const { route } = game.site.map;
      const shape = { level: pound.level, canal: game.cfg.canal, towpath: game.cfg.towpath };
      for (let i = -1; i < route.length; i += 6) {
        if (i >= 0) surveyAndDig(game, route[i] as Pt);
        const end = path.end as Pt;
        const heading = endHeading(game) as Pt;
        const top = bankTop(hm, end, heading, shape);
        // The dug ground beside the end, out to where a cut as deep as this one has met the land.
        const reach = game.cfg.canal.width / 2 + (top - pound.level + 2) * game.cfg.canal.bankRun;
        let highest = -Infinity;
        for (const side of [1, -1])
          for (let d = 0; d <= reach; d += 0.25)
            highest = Math.max(
              highest,
              hm.surfaceAt(end.x + heading.z * side * d, end.z - heading.x * side * d),
            );
        expect(top, `seed ${seed} end ${i}`).toBeGreaterThanOrEqual(
          pound.level + game.cfg.towpath.height - 1e-9,
        );
        expect(Math.abs(top - highest), `seed ${seed} end ${i}`).toBeLessThan(0.5);
      }
    }
  });
});
