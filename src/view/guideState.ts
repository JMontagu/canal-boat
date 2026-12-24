import type { Game } from '../core/game';
import { onDeck } from '../core/footpath';
import type { Pt } from '../core/heightmap';
import type { ReachHold } from './reachWash';
import type { GuideState } from './surveyGuide';

/** How far a bridge's standing paper cut-out reaches along the canal beyond the bridge's width. */
const CUTOUT_MARGIN = 0.5;

/** Whether the canal end is held on touch, and whether the finger has aimed the line since. */
export interface TouchHold {
  held: boolean;
  aimed: boolean;
}

/**
 * What the survey guide should show right now, given the game, where the cursor is, and whether
 * the end is held on touch.
 */
export function guideStateFor(
  game: Game,
  cursor: Pt | null,
  touch: TouchHold = { held: false, aimed: false },
): GuideState {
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
    holdLine: touch.held && !touch.aimed && game.phase === 'surveying',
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

/** The end the reach wash is measured from while it is held on touch, or null when it is not. */
export function reachHoldFor(state: GuideState, touch: TouchHold): ReachHold | null {
  return touch.held && state.phase === 'surveying' && state.end && state.heading
    ? { end: state.end, heading: state.heading }
    : null;
}
