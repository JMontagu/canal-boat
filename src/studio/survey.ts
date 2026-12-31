import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG, type Config } from '../core/config';
import { drumStand } from '../core/drumStand';
import { shapeGround, type PoundShape } from '../core/earthworks';
import { Heightmap, type Pt } from '../core/heightmap';
import { planRoute, flagsAlong, type RouteContext } from '../core/routePlanner';
import { CompassButton } from '../view/compassButton';
import { GrassField } from '../view/grass';
import { SurveyGuide, type GuideState } from '../view/surveyGuide';
import { TerrainMesh } from '../view/terrainMesh';
import type { View } from '../view/view';
import { WaxSeal } from '../view/waxSeal';
import { view } from './earth';
import { flatSite } from './flatSite';
import { MEADOW } from './land';
import type { StudioScene } from './subjects';

/** The canal end of every patch, the canal coming to it from the front. */
const END: Pt = { x: 0, z: 0 };
const HEADING: Pt = { x: 0, z: -1 };
const STUB: Pt[] = Array.from({ length: 25 }, (_, i) => ({ x: 0, z: 12 - i * 0.5 }));
/** Grid points across a patch, half a unit apart: 24 units square. */
const ACROSS = 49;
const GAP = 26;

/** 24 units of country, `rise` above the water's level everywhere, `x` along the row. */
function patch(x: number, rise: number, cfg: Config, dug: boolean) {
  const flat = new Float32Array(ACROSS * ACROSS).fill(MEADOW + rise);
  const site = flatSite({}, cfg, new Heightmap(ACROSS, 0.5, flat));
  const shape: PoundShape = { level: MEADOW, canal: cfg.canal, towpath: cfg.towpath };
  if (dug) {
    for (const p of STUB) site.path.push(p);
    shapeGround(site.hm, STUB, [], shape);
  }
  const terrain = new TerrainMesh(site.hm);
  const grass = new GrassField(site, cfg);
  const group = new THREE.Group();
  group.add(terrain.mesh, grass.group);
  group.position.x = x;
  return { site, shape, group, views: [terrain, grass] as View[] };
}

/** The compass as a button in the dirt: up, down with the survey on, and in a cutting. */
export function compassScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const names = { solid: 'A: solid brass', plunger: 'B: cap on a plunger' };
  const set = (['solid', 'plunger'] as const).flatMap((style, row) =>
    [
      { rise: 0, pressed: false, title: 'off' },
      { rise: 0, pressed: true, title: 'surveying' },
      { rise: 1.6, pressed: false, title: 'off, in a deep cutting' },
    ].map(({ rise, pressed, title }, i) => {
      const x = (row * 3 + i - 2.5) * GAP;
      const p = patch(x, rise, cfg, true);
      const stand = drumStand(p.site.hm, END, HEADING, p.shape, cfg.survey.drumRise);
      const compass = new CompassButton(() => ({ at: END, stand, shown: true, pressed }), style);
      compass.amount = 1;
      compass.press = Number(pressed);
      p.group.add(compass.group);
      p.views.push(compass);
      if (pressed) {
        // The survey is on: the line the game shows running ahead of the end.
        const guide = new SurveyGuide(p.site.hm);
        const state: GuideState = {
          phase: 'surveying',
          end: END,
          heading: HEADING,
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
        p.group.add(guide.group);
        p.views.push({
          update: (f) => {
            guide.update(state, f.cfg, f.time);
            guide.endRing.visible = false;
            guide.dockRing.visible = false;
            guide.beacon.visible = false;
            guide.goal.group.visible = false;
          },
        });
      }
      return { ...p, x, style, title, top: stand.top - MEADOW, ground: stand.top - MEADOW - 0.6 };
    }),
  );
  const group = new THREE.Group();
  group.add(...set.map((p) => p.group));
  return {
    group,
    views: set.flatMap((p) => p.views),
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 8 },
    outdoors: 'own-land',
    cameras: [
      ...set.map((p) =>
        view(
          `${p.style}-${p.title}`,
          `${names[p.style]}, ${p.title}`,
          [p.x, p.ground, -0.4],
          [p.x + 2.6, p.ground + 3.6, 4.8],
        ),
      ),
      // The game's default angle, as far off as makes it the size it is on a phone.
      ...set
        .filter((_, i) => i % 3 === 0)
        .map((p) =>
          view(
            `${p.style}-phone`,
            `${names[p.style]}, about its size on a phone`,
            [p.x, p.top, 0],
            [p.x + 17, p.top + 14, 13.5],
          ),
        ),
    ],
  };
}

/** The seal blank, held, stamped, fading, and ending a survey line. */
export function sealScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const flat = patch(0, 0, cfg, false);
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
