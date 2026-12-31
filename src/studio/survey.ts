import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG, type Config } from '../core/config';
import { Heightmap } from '../core/heightmap';
import { planRoute, flagsAlong, type RouteContext } from '../core/routePlanner';
import { GrassField } from '../view/grass';
import { SurveyGuide, type GuideState } from '../view/surveyGuide';
import { TerrainMesh } from '../view/terrainMesh';
import type { View } from '../view/view';
import { WaxSeal } from '../view/waxSeal';
import { view } from './earth';
import { flatSite } from './flatSite';
import { MEADOW } from './land';
import type { StudioScene } from './subjects';

/** 24 units of flat country at the water's level, its grid half a unit. */
function patch(cfg: Config) {
  const flat = new Float32Array(ACROSS * ACROSS).fill(MEADOW);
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
    { x: -6, squash: 0, age: null },
    { x: -3, squash: 1, age: null },
    { x: 0, squash: 0, age: T * 0.3 },
    { x: 3, squash: 0, age: T * 0.72 },
    { x: 6, squash: 0, age: T * 0.88 },
  ];
  for (const { x, squash, age } of states) {
    const seal = new WaxSeal(() => ({
      at: { x, z: 4 },
      y,
      state: age !== null ? 'approved' : squash > 0 ? 'held' : 'blank',
    }));
    seal.squash = squash;
    seal.age = age;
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
        guide.endRing.visible = false;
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
      one('blank', 'Blank', -6),
      one('held', 'Held down', -3),
      view('stamped', 'Released: stamped', [0, 0.2, 4], [0.01, 3.4, 5.4]),
      one('fading', 'Fading', 3),
      one('faint', 'Nearly gone', 6),
      view('line', 'Ending a line; the dock’s own seal beyond', [2.5, 0, -6], [3, 9, 1]),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [46, 38, 37]),
      view('game-closest', 'In game: closest zoom (8 units)', [0, 0, 4], [5.3, 4.3, 8.2]),
    ],
  };
}
