import type { Game } from './game';
import type { Pt } from './heightmap';

const STEP = 0.1;
const MAX_STEPS = 4000;

/** Run the game until the line being worked is finished. */
export function finishWork(game: Game): void {
  for (let i = 0; i < MAX_STEPS && game.working; i++) game.update(STEP);
}

/** Run a full survey, approve and dig cycle toward `target`, with the digging done at once. */
export function surveyAndDig(game: Game, target: Pt): boolean {
  if (!game.beginSurvey(game.site.path.end as Pt)) return false;
  const plan = game.updateSurvey(target);
  if (!plan || !game.approveSurvey()) {
    game.cancelSurvey();
    return false;
  }
  finishWork(game);
  return true;
}

/** Dig the first `fraction` of the map's known route at once; all of it also joins the dock. */
export function digRoute(game: Game, fraction = 1): void {
  const route = game.site.map.route;
  const upTo = route.slice(0, Math.ceil(route.length * fraction));
  for (let i = 5; i < upTo.length; i += 6) surveyAndDig(game, upTo[i] as Pt);
  surveyAndDig(game, fraction >= 1 ? game.site.dockPoint : (upTo[upTo.length - 1] as Pt));
}
