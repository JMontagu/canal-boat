import { digRoute, finishWork } from '../core/autoDig';
import type { Config } from '../core/config';
import type { ContourFade } from '../core/contourFade';
import type { Game } from '../core/game';
import type { Pt } from '../core/heightmap';
import type { CameraRig } from '../view/cameraRig';

/** The game as the bench drives it. */
export interface Stage {
  readonly game: Game;
  readonly rig: CameraRig;
  readonly cfg: Config;
  readonly fade: ContourFade;
  /** Move everything on by `dt` seconds, and draw it unless `draw` is false. */
  frame(dt: number, draw?: boolean): void;
}

/** The six views the frame time is always measured in (look-and-feel, "Smooth on a phone"). */
export const VIEW_NAMES = ['opening', 'woods', 'out', 'survey', 'digging', 'canal'] as const;
export type ViewName = (typeof VIEW_NAMES)[number];

export const VIEW_TITLES: Record<ViewName, string> = {
  opening: 'Opening view',
  woods: 'In the woods',
  out: 'Zoomed right out',
  survey: 'Surveying',
  digging: 'Crew digging',
  canal: 'Full canal',
};

/** Every bench frame moves the game on by the same time, so each run draws the same frames. */
export const FRAME_DT = 1 / 60;
/** How much of the route is dug before the crew is watched digging the next line. */
const DUG_BEFORE = 0.1;
/** How far ahead along the route that line, and the surveyed one, aims, in route points. */
const AIM_AHEAD = 50;
/** How long the crew has been digging it, in seconds, so the masons start while it is watched. */
const DIGGING_FOR = 3.5;
/** The camera's distance over the survey and the digging. */
const WORK_DISTANCE = 46;
/** Where the boat is when the full canal is watched, as a share of the way to the dock. */
const BOAT_AT = 0.5;
/** Long enough, in seconds, for contours nobody is using to have faded right out. */
const FADE_SETTLE = 60;
const GAME_STEP = 0.05;
const MAX_STEPS = 20_000;

interface Pose {
  x: number;
  z: number;
  azimuth: number;
  polar: number;
  distance: number;
}

interface BenchView {
  /** The contours stay up, as they do while the player is busy. */
  contours: boolean;
  /** Bring the game to the view's moment. It is called before each pass, so it must repeat. */
  rewind(stage: Stage): void;
  pose(stage: Stage): Pose;
}

/** Move the game on until `done`, or throw, so a view never measures the wrong thing. */
function until(game: Game, what: string, done: () => boolean): void {
  for (let i = 0; i < MAX_STEPS && !done(); i++) game.update(GAME_STEP);
  if (!done()) throw new Error(`bench: never reached ${what}`);
}

function need(ok: boolean, what: string): void {
  if (!ok) throw new Error(`bench: could not ${what}`);
}

/** The tree with the most others close by. */
function thickestWood(game: Game): Pt {
  const trees = game.site.map.trees;
  let best: Pt = { x: 0, z: 0 };
  let most = -1;
  for (const t of trees) {
    const near = trees.filter((o) => Math.hypot(o.x - t.x, o.z - t.z) < 10).length;
    if (near > most) {
      most = near;
      best = t;
    }
  }
  return { x: best.x, z: best.z };
}

/** The route point `dug` of the way along, and the one the next line from there aims at. */
function lineAt(game: Game, dug: number): { from: Pt; to: Pt } {
  const { route } = game.site.map;
  const i = Math.floor(route.length * dug);
  return { from: route[i] as Pt, to: route[Math.min(i + AIM_AHEAD, route.length - 1)] as Pt };
}

/** Take back everything dug, so a view starts from the untouched map whatever ran before it. */
function clear(game: Game): void {
  finishWork(game);
  if (game.lockRun.water.state !== 'closed') {
    until(game, 'open water', () => game.lockRun.water.isOpen);
    game.toggleLock();
    until(game, 'a closed lock', () => game.lockRun.water.state === 'closed');
  }
  while (game.undo());
}

function opening({ game }: Stage): Pose {
  const { pos, dir } = game.site.map.lock;
  return {
    x: pos.x + dir.x * 12,
    z: pos.z + dir.z * 12,
    azimuth: Math.atan2(-dir.x, -dir.z),
    polar: 1,
    distance: 46,
  };
}

/** Over the middle of the line laid once `dug` of the route has been dug. */
function overWork(stage: Stage, dug: number): Pose {
  const { from, to } = lineAt(stage.game, dug);
  return {
    ...opening(stage),
    x: (from.x + to.x) / 2,
    z: (from.z + to.z) / 2,
    distance: WORK_DISTANCE,
  };
}

const VIEWS: Record<ViewName, BenchView> = {
  opening: { contours: false, rewind: ({ game }) => clear(game), pose: opening },
  woods: {
    contours: false,
    rewind: ({ game }) => clear(game),
    pose: (stage) => ({
      ...opening(stage),
      ...thickestWood(stage.game),
      distance: stage.cfg.camera.minZoom,
    }),
  },
  out: {
    contours: false,
    rewind: ({ game }) => clear(game),
    pose: (stage) => ({ ...opening(stage), x: 0, z: 0, distance: stage.cfg.camera.maxZoom }),
  },
  survey: {
    contours: true,
    rewind: ({ game }) => {
      clear(game);
      const { to } = lineAt(game, 0);
      need(game.beginSurvey(game.site.path.end as Pt), 'start a survey');
      need((game.updateSurvey(to)?.points.length ?? 0) > 1, 'plan a line');
    },
    pose: (stage) => overWork(stage, 0),
  },
  digging: {
    contours: true,
    rewind: ({ game }) => {
      clear(game);
      digRoute(game, DUG_BEFORE);
      const { to } = lineAt(game, DUG_BEFORE);
      need(game.beginSurvey(game.site.path.end as Pt), 'start a survey');
      game.updateSurvey(to);
      need(game.approveSurvey(), 'approve the line');
      until(game, 'digging', () => game.phase === 'digging');
      for (let t = 0; t < DIGGING_FOR; t += GAME_STEP) game.update(GAME_STEP);
      need(game.phase === 'digging', 'watch the crew dig');
    },
    pose: (stage) => overWork(stage, DUG_BEFORE),
  },
  canal: {
    contours: false,
    rewind: ({ game }) => {
      // The dug canal is kept between passes: only the water and the boat start again.
      if (game.site.connectedToDock && game.lockRun.water.isOpen) {
        game.toggleLock();
        until(game, 'a closed lock', () => game.lockRun.water.state === 'closed');
      } else {
        clear(game);
        digRoute(game);
        need(game.site.connectedToDock, 'dig to the dock');
      }
      need(game.toggleLock() === 'opened', 'open the lock');
      const { lockRun } = game;
      until(
        game,
        'a full canal',
        () =>
          lockRun.water.state === 'full' &&
          lockRun.boat.s >= (lockRun.dockDist ?? Infinity) * BOAT_AT,
      );
    },
    pose: (stage) => {
      const at = stage.game.lockRun.focus(0) as Pt;
      return { ...opening(stage), x: at.x, z: at.z, distance: WORK_DISTANCE };
    },
  },
};

/** One view, brought to its moment with the camera held still over it. */
export class HeldView {
  constructor(
    private readonly stage: Stage,
    readonly name: ViewName,
  ) {}

  /**
   * Back to the view's moment, then `settle` frames on, so fades and buffers are done. They are
   * drawn unless `draw` is false.
   */
  rewind(settle: number, draw = true): void {
    const { stage } = this;
    const view = VIEWS[this.name];
    view.rewind(stage);
    if (view.contours) stage.fade.poke();
    stage.fade.update(FADE_SETTLE, stage.cfg.contours);
    // What the camera follows changes on the next frame; after that it is held where it is put.
    stage.frame(0, false);
    const pose = view.pose(stage);
    const { rig } = stage;
    rig.following = false;
    rig.azimuth = pose.azimuth;
    rig.polar = pose.polar;
    rig.distance = pose.distance;
    rig.target.x = pose.x;
    rig.target.z = pose.z;
    for (let i = 0; i < 80; i++) rig.update(0);
    for (let i = 0; i < settle; i++) this.frame(draw);
  }

  /** The next frame of the view, moved on by the same time as every other. */
  frame(draw = true): void {
    if (VIEWS[this.name].contours) this.stage.fade.poke();
    this.stage.frame(FRAME_DT, draw);
  }
}
