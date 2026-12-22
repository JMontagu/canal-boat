import type { Game } from '../core/game';
import { onDeck } from '../core/footpath';
import type { Pt } from '../core/heightmap';
import type { GuideState } from './surveyGuide';

/** How far a bridge's standing paper cut-out reaches along the canal beyond the bridge's width. */
const CUTOUT_MARGIN = 0.5;

/** What the survey guide should show right now, given the game and where the cursor is. */
export function guideStateFor(game: Game, cursor: Pt | null): GuideState {
  const end = game.site.path.end;
  const n = game.site.path.length;
  const prev = n >= 2 ? (game.site.path.samples[n - 2] as Pt) : null;
  const hl = end && prev ? Math.hypot(end.x - prev.x, end.z - prev.z) || 1 : 1;
  const survey = game.survey;
  const dock = game.site.dockPoint;
  const pathSketch = game.surveyPathSketch;
  // No stake stands inside a bridge's paper cut-out: the outer panels reach this far along the
  // canal beyond the bridge's width.
  const bridges = pathSketch?.bridges ?? [];
  const flags = game.flags().filter((f) => !bridges.some((b) => onDeck(f, b, CUTOUT_MARGIN)));
  return {
    phase: game.phase,
    end,
    heading: end && prev ? { x: (end.x - prev.x) / hl, z: (end.z - prev.z) / hl } : null,
    endHot: cursor !== null && game.phase === 'idle' && game.nearEnd(cursor),
    holdLine: false,
    plan: survey,
    flags,
    dockHot:
      survey !== null && Math.hypot(survey.target.x - dock.x, survey.target.z - dock.z) < 1e-6,
    dock,
    connected: game.site.connectedToDock,
    editable: !game.lockRun.water.blocksEditing,
    pathSketch,
  };
}
