import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { makeGame } from './helpers';
import { playRoute } from './playRoute';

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
 * hash), walls, the village path and its bridges, and the state of every tree and flower.
 * A change meant to alter behaviour changes the dump; then the dump says only that something did.
 */
const out = process.env.FINGERPRINT_OUT;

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
      lines.push(...playRoute(game, map, seed));
    }
    writeFileSync(out as string, `${lines.join('\n')}\n`);
  },
  600_000,
);
