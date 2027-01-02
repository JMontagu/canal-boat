import type { Game } from '../src/core/game';
import type { Pt } from '../src/core/heightmap';
import type { MapData } from '../src/core/mapgen';
import { finishDig } from './helpers';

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

/** Dig along the map's route, line by line, and tell everything that came of each. */
export function playRoute(game: Game, map: MapData, seed: number): string[] {
  const lines: string[] = [];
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
        site.walls.runs.flat().length,
        site.footpath.bridges.length,
        site.footpath.held.length,
        site.footpath.bridges.map((b) => [b.halfSpan, b.steep?.left, b.steep?.right]).join(';'),
        hash(new Float64Array(site.footpath.points.flatMap((p) => [p.x, p.z]))),
        Array.from(site.nature.treeState).join(''),
        Array.from(site.nature.flowerState).join(''),
      ].join(' '),
    );
  }
  return lines;
}
