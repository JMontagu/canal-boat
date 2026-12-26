import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import type { Pt } from '../src/core/heightmap';
import { finishDig, makeGame } from './helpers';

/**
 * A dump of the game's state through a scripted play of seeds 1-12, to show that a refactor
 * changes no behaviour: run it before and after, and compare the two files byte for byte.
 *
 *   FINGERPRINT_OUT=/tmp/before.txt npm run fingerprint
 *   (change the code)
 *   FINGERPRINT_OUT=/tmp/after.txt npm run fingerprint
 *   cmp /tmp/before.txt /tmp/after.txt
 *
 * Skipped unless FINGERPRINT_OUT is set. It records, for each survey line along the route, what
 * the survey would clear while aimed, and after each line is dug: the canal, the ground (as a
 * hash), spoil, walls, the village path and its bridges, and the state of every tree and flower.
 * A change meant to alter behaviour changes the dump; then the dump says only that something did.
 */
const out = process.env.FINGERPRINT_OUT;

/** The sets in a value, by the name of the field that holds them, sorted; nesting ignored. */
function sets(v: unknown, into: Record<string, number[]> = {}): Record<string, number[]> {
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (x instanceof Set) into[k] = [...(x as Set<number>)].sort((a, b) => a - b);
      else sets(x, into);
    }
  }
  return into;
}

/** FNV-1a over the bytes of an array. */
function hash(a: ArrayBufferView): string {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let h = 0x811c9dc5;
  for (const x of b) h = Math.imul(h ^ x, 0x01000193) >>> 0;
  return h.toString(16);
}

it.skipIf(!out)(
  'fingerprint of seeds 1-12',
  () => {
    const lines: string[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const { game, map } = makeGame(seed, (c) => {
        c.nature.treeDensity = 1;
        c.nature.flowerDensity = 1;
        c.path.enabled = true;
      });
      for (let i = 5; i < map.route.length; i += 7) {
        if (!game.beginSurvey(game.site.path.end as Pt)) break;
        game.updateSurvey(map.route[Math.min(i + 3, map.route.length - 1)] as Pt);
        lines.push(`${seed} aim ${JSON.stringify(sets(game.surveyClearing))}`);
        game.updateSurvey(map.route[i] as Pt);
        lines.push(`${seed} aim ${JSON.stringify(sets(game.surveyClearing))}`);
        if (!game.approveSurvey()) {
          game.cancelSurvey();
          continue;
        }
        finishDig(game);
        const { site } = game;
        lines.push(
          [
            seed,
            'dug',
            site.path.length,
            hash(site.hm.surface),
            site.piles.items.length,
            site.walls.runs.flat().length,
            site.footpath.bridges.length,
            site.footpath.held.length,
            site.footpath.bridges
              .map((b) => [b.halfSpan, b.grades?.left, b.grades?.right])
              .join(';'),
            hash(new Float64Array(site.footpath.points.flatMap((p) => [p.x, p.z]))),
            Array.from(site.nature.treeState).join(''),
            Array.from(site.nature.flowerState).join(''),
          ].join(' '),
        );
      }
    }
    writeFileSync(out as string, `${lines.join('\n')}\n`);
  },
  600_000,
);
