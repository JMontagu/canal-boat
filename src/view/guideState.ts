import type { Game } from '../core/game';
import type { Pt } from '../core/heightmap';
import type { GuideState } from './surveyGuide';

/** What the survey guide should show right now, given the game and where the cursor is. */
export function guideStateFor(game: Game, cursor: Pt | null): GuideState {
  const end = game.path.end;
  const n = game.path.length;
  const prev = n >= 2 ? (game.path.samples[n - 2] as Pt) : null;
  const hl = end && prev ? Math.hypot(end.x - prev.x, end.z - prev.z) || 1 : 1;
  const survey = game.survey;
  const dock = game.dockPoint;
  return {
    phase: game.phase,
    end,
    heading: end && prev ? { x: (end.x - prev.x) / hl, z: (end.z - prev.z) / hl } : null,
    endHot: cursor !== null && game.phase === 'idle' && game.nearEnd(cursor),
    plan: survey,
    flags: game.flags(),
    dockHot:
      survey !== null && Math.hypot(survey.target.x - dock.x, survey.target.z - dock.z) < 1e-6,
    dock,
    connected: game.connectedToDock,
    editable: !game.water.blocksEditing,
  };
}
