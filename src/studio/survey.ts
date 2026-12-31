import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG, type Config } from '../core/config';
import { Heightmap } from '../core/heightmap';
import { planRoute, flagsAlong, type RouteContext } from '../core/routePlanner';
import { shapeGround } from '../core/earthworks';
import { GrassField } from '../view/grass';
import { CanalEndRing } from '../view/canalEnd';
import { SurveyGuide, type GuideState } from '../view/surveyGuide';
import { TerrainMesh } from '../view/terrainMesh';
import type { View } from '../view/view';
import { WaxSeal } from '../view/waxSeal';
import { SealImprint } from '../view/sealImprint';
import { view } from './earth';
import { flatSite } from './flatSite';
import { MEADOW } from './land';
import type { StudioScene } from './subjects';

/** 24 units of flat country at the water's level, its grid half a unit. */
function patch(cfg: Config, rise = 0) {
  const flat = new Float32Array(ACROSS * ACROSS).fill(MEADOW + rise);
  const site = flatSite({}, cfg, new Heightmap(ACROSS, 0.5, flat));
  const terrain = new TerrainMesh(site.hm);
  const grass = new GrassField(site, cfg);
  const group = new THREE.Group();
  group.add(terrain.mesh, grass.group);
  return { site, group, views: [terrain, grass] as View[] };
}

const ACROSS = 49;

/** The seal blank, held, stamped, fading, and ending a survey line. */
export function sealScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const flat = patch(cfg);
  const y = MEADOW + 0.04;
  const T = cfg.survey.sealFade;
  const states = [
    { x: -9, squash: 0, age: null },
    { x: -4.5, squash: 1, age: null },
    { x: 0, squash: 0, age: T * 0.3 },
    { x: 4.5, squash: 0, age: T * 0.8 },
  ];
  // What is left once the wax has gone into the ground.
  const print = new SealImprint({ hm: flat.site.hm, path: { samples: [] } }, () => ({
    x: 9,
    z: 4,
  }));
  flat.group.add(print.mesh);
  flat.views.push(print);
  for (const { x, squash, age } of states) {
    const seal = new WaxSeal(() => ({
      at: { x, z: 4 },
      y,
      state: age !== null ? 'approved' : squash > 0 ? 'held' : 'blank',
    }));
    seal.squash = squash;
    seal.age = age;
    seal.bite = squash > 0 || age !== null ? 1 : 0;
    flat.group.add(seal.group);
    flat.views.push(seal);
  }
  // A placed line, ink and stakes as the game draws them, with the seal at its end.
  const prev = { x: -12, z: -6 };
  const from = { x: -11, z: -6 };
  const to = { x: 1, z: -6 };
  const map = { ...flatSite({}, cfg).map, hm: flat.site.hm };
  const ctx: RouteContext = { samples: [prev, from], map, cfg };
  const plan = planRoute(ctx, to, 500, true);
  const flags = flagsAlong(plan.points, 0, cfg.survey.flagSpacing).slice(0, -1);
  const guide = new SurveyGuide(flat.site.hm);
  const state: GuideState = {
    phase: 'surveying',
    end: from,
    heading: { x: 1, z: 0 },
    endHot: false,
    holdLine: false,
    plan: { ...plan, circles: null },
    flags,
    dockHot: false,
    dock: { x: 7, z: -6 },
    connected: true,
    editable: true,
    pathSketch: null,
  };
  const last = new WaxSeal(() => ({ at: plan.points.at(-1) ?? to, y, state: 'blank' }));
  flat.group.add(guide.group, last.group);
  flat.views.push(
    {
      update: (f) => {
        guide.update(state, f.cfg, f.time);
        guide.targetRing.visible = false;
      },
    },
    last,
  );
  const one = (id: string, title: string, x: number) =>
    view(id, title, [x, 0.2, 4], [x + 1.2, 2.8, 6.6]);
  return {
    group: flat.group,
    views: flat.views,
    focus: { center: new THREE.Vector3(0, MEADOW, 4), radius: 8 },
    outdoors: 'own-land',
    cameras: [
      one('blank', 'Blank', -9),
      one('held', 'Held down', -4.5),
      view('stamped', 'Released: stamped', [0, 0.2, 4], [0.01, 4.6, 6.2]),
      one('fading', 'Sinking into the dirt', 4.5),
      view('print', 'The print left behind', [9, 0, 4], [9.01, 4.6, 7]),
      view('line', 'Ending a line; the dock’s own seal beyond', [2.5, 0, -6], [3, 9, 1]),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [46, 38, 37]),
      view('game-closest', 'In game: closest zoom (8 units)', [0, 0, 4], [5.3, 4.3, 8.2]),
    ],
  };
}

/** The canal end in its states: what the ring shows, and how far down it has gone. */
const STATES = [
  { id: 'waiting', name: 'Waiting', rise: 0, down: 0, hot: false },
  { id: 'hot', name: 'Under the cursor', rise: 0, down: 0, hot: true },
  { id: 'turning', name: 'Held, or turning', rise: 0, down: 0.5, hot: false },
  { id: 'survey', name: 'Surveying', rise: 0, down: 1, hot: false },
  { id: 'cutting', name: 'Waiting, in a deep cutting', rise: 1.6, down: 0, hot: false },
];

/** The canal end's ring at dug canal ends, by the game's own view. */
export function canalEndScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const end = { x: 0, z: 0 };
  const heading = { x: 0, z: -1 };
  const stub = Array.from({ length: 25 }, (_, i) => ({ x: 0, z: 12 - i * 0.5 }));
  const set = STATES.map((state, i) => {
    const x = (i - 2) * 26;
    const p = patch(cfg, state.rise);
    for (const q of stub) p.site.path.push(q);
    shapeGround(p.site.hm, stub, [], { level: MEADOW, canal: cfg.canal, towpath: cfg.towpath });
    const terrain = new TerrainMesh(p.site.hm);
    const grass = new GrassField(p.site, cfg);
    const surveying = state.down === 1;
    const ring = new CanalEndRing(p.site.hm, MEADOW, () => ({
      at: end,
      heading,
      shown: true,
      held: state.down === 0.5,
      surveying,
      hot: state.hot,
      revision: 0,
    }));
    ring.down = state.down;
    ring.amount = 1;
    const group = new THREE.Group();
    group.add(terrain.mesh, grass.group, ring.group);
    const views: View[] = [terrain, grass, ring];
    if (surveying) {
      // The line the game shows running ahead of the end.
      const guide = new SurveyGuide(p.site.hm);
      const shown: GuideState = {
        phase: 'surveying',
        end,
        heading,
        endHot: false,
        holdLine: true,
        plan: null,
        flags: [],
        dockHot: false,
        dock: { x: 1e4, z: 1e4 },
        connected: false,
        editable: true,
        pathSketch: null,
      };
      group.add(guide.group);
      views.push({
        update: (f) => {
          guide.update(shown, f.cfg, f.time);
          guide.dockRing.visible = false;
          guide.beacon.visible = false;
          guide.goal.group.visible = false;
        },
      });
    }
    group.position.x = x;
    return { group, views, ...state, x, y: state.rise };
  });
  const group = new THREE.Group();
  group.add(...set.map((p) => p.group));
  const far = set[0]!;
  return {
    group,
    views: set.flatMap((p) => p.views),
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 8 },
    outdoors: 'own-land',
    cameras: [
      ...set.map((p) => view(p.id, p.name, [p.x, p.y - 0.2, -0.6], [p.x + 4.6, p.y + 4.6, 6])),
      // The game's default angle, as far off as makes it the size it is on a phone.
      ...[far, set[3]!].map((p) =>
        view(`${p.id}-phone`, `${p.name}, on a phone`, [p.x, 0, -0.6], [p.x + 17, 14.5, 13]),
      ),
      view('above', 'From above', [far.x, 0, 0], [far.x, 9, 0.01]),
    ],
  };
}
