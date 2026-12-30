import * as THREE from 'three';
import { byKind } from '../core/clearables';
import { cloneConfig, DEFAULT_CONFIG, type Config } from '../core/config';
import {
  canalSlopes,
  edgeOf,
  rampAlong,
  rampSlopes,
  shapeGround,
  uncovered,
  type Heap,
  type PoundShape,
} from '../core/earthworks';
import { bridgeSpan } from '../core/bridgeSpan';
import { onDeck, type PathBridge } from '../core/footpath';
import { distToPolyline } from '../core/geometry';
import { Heightmap, type Pt } from '../core/heightmap';
import { KeepOut } from '../core/keepOut';
import type { House } from '../core/mapgen';
import type { TreeSpec } from '../core/nature';
import type { PathSketch } from '../core/pathPreview';
import { planHoldingWalls } from '../core/retaining';
import type { Site } from '../core/site';
import { flagsAlong } from '../core/routePlanner';
import { GrassField } from '../view/grass';
import { Hachures } from '../view/hachures';
import { bridgeShape } from '../core/bridgeShape';
import { createHoldingWall } from '../view/masonry';
import { placedBridge } from '../view/pathBridges';
import { PaperCutouts } from '../view/paperCutouts';
import { INK, SurveyGuide, type GuideState } from '../view/surveyGuide';
import { TerrainMesh } from '../view/terrainMesh';
import { treePaper } from '../view/treeDrawings';
import { TreeField } from '../view/trees';
import type { View } from '../view/view';
import { buildHouse } from '../view/village';
import { flatSite } from './flatSite';
import { ease, fullWater, MEADOW, N, SPACING } from './land';
import type { StudioCamera } from './stage';
import type { StudioScene } from './subjects';

/** The canal of every earthworks scene: right across the country, with a slow bend. */
const LINE: Pt[] = Array.from({ length: 129 }, (_, i) => {
  const x = -32 + i * 0.5;
  return { x, z: 1.2 * Math.sin(x * 0.1) };
});

const lineZ = (x: number): number => 1.2 * Math.sin(x * 0.1);

/** Half the width of a ramp's level top: the path, and a verge either side. */
const RAMP_HALF = DEFAULT_CONFIG.path.width / 2 + 0.4;

const shapeOf = (cfg: Config): PoundShape => ({
  level: MEADOW,
  canal: cfg.canal,
});

/** Country whose height over the water is `rise` at each point, with a little roll to it. */
export function land(rise: (x: number, z: number) => number): Heightmap {
  const hm = new Heightmap(N, SPACING);
  const h = new Float32Array(N * N);
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const x = hm.worldOf(ix);
      const z = hm.worldOf(iz);
      h[hm.index(ix, iz)] = MEADOW + rise(x, z);
    }
  }
  return new Heightmap(N, SPACING, h);
}

/** A swell of 1 between x `a` and `b`, easing in and out over `soft`. */
export const swell = (x: number, a: number, b: number, soft: number): number =>
  ease(a - soft, a, x) * (1 - ease(b, b + soft, x));

/** Low ground under the whole canal but its ends, lower to the front, as on a valley's side. */
const lowGround = (x: number, z: number): number =>
  -swell(x, -22, 22, 7) * (1.05 + 0.012 * z + 0.12 * Math.sin(x * 0.35 + z * 0.2));

/** A broad rise across the canal, higher to the back. */
const highGround = (x: number, z: number): number =>
  swell(x, -20, 20, 9) * (1.2 - 0.02 * z + 0.1 * Math.sin(x * 0.3 + z * 0.25));

/** A bridge over the canal at `x`, reaching `halfSpan` either way. */
function bridgeAt(x: number, halfSpan: number = DEFAULT_CONFIG.bridge.length / 2): PathBridge {
  const len = Math.hypot(1, 0.12 * Math.cos(x * 0.1));
  const dir = { x: 1 / len, z: (0.12 * Math.cos(x * 0.1)) / len };
  const { crown } = bridgeShape(DEFAULT_CONFIG.bridge, DEFAULT_CONFIG.towpath);
  return {
    i: LINE.findIndex((p) => p.x >= x),
    at: { x: x + dir.z * crown, z: lineZ(x) - dir.x * crown },
    dir,
    halfSpan,
    width: DEFAULT_CONFIG.bridge.width,
    level: MEADOW,
    t0: -Infinity,
  };
}

/** The path over a bridge: square across it, then away in a slow bend each side. */
function pathOver(b: PathBridge): { line: Pt[]; sides: [Pt[], Pt[]] } {
  const n = { x: -b.dir.z, z: b.dir.x };
  const side = (k: 1 | -1): Pt[] => {
    const out: Pt[] = [];
    for (let d = 0; d < 34; d += 0.5) {
      const bend = 0.012 * Math.max(0, d - b.halfSpan - 2) ** 2;
      out.push({
        x: b.at.x + n.x * k * d + b.dir.x * k * bend,
        z: b.at.z + n.z * k * d + b.dir.z * k * bend,
      });
    }
    return out;
  };
  const sides: [Pt[], Pt[]] = [side(1), side(-1)];
  return { line: [...sides[1].slice(1).reverse(), ...sides[0]], sides };
}

/** The earth that carries a path up to each end of its bridge, level under the bridge itself. */
function rampsTo(b: PathBridge, sides: [Pt[], Pt[]], hm: Heightmap, s: PoundShape): Heap[] {
  return sides.flatMap((side) => {
    const off = side.filter((p) => !onDeck(p, b, -0.01));
    const under = side.filter((p) => onDeck(p, b, -0.01));
    return [
      ...under.map((p) => ({ ...p, top: s.level, half: b.width / 2 })),
      ...rampAlong(hm, off, s.level, DEFAULT_CONFIG.path.maxGrade, RAMP_HALF),
    ];
  });
}

/** Look from `from` at `at`, both given from the water's level. */
export const view = (
  id: string,
  title: string,
  at: [number, number, number],
  from: [number, number, number],
): StudioCamera => ({
  id,
  title,
  place: (camera) => {
    camera.position.set(from[0], MEADOW + from[1], from[2]);
    camera.lookAt(at[0], MEADOW + at[1], at[2]);
  },
});

/** The dug ground of a scene: its terrain, water, grass and painted path. */
function dugScene(
  site: Site,
  cfg: Config,
  path: Pt[],
): { group: THREE.Group; views: View[]; terrain: TerrainMesh } {
  const terrain = new TerrainMesh(site.hm);
  terrain.setPath([{ points: path, strength: 1 }], cfg.path.width);
  const water = fullWater(LINE, MEADOW + 0.02);
  const grass = new GrassField(site, cfg);
  const group = new THREE.Group();
  group.add(terrain.mesh, water.mesh, grass.group);
  return { group, terrain, views: [terrain, water.view, grass] };
}

/** An embankment over low ground: alone, held off a house by a wall, and with a bridge. */
export function embankmentScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const s = shapeOf(cfg);
  const site = flatSite({}, cfg, land(lowGround));
  const { hm } = site;
  const house: House = {
    x: 0,
    z: -7,
    yaw: Math.PI,
    w: 4.6,
    d: 3.6,
    kind: 'house',
    radius: 3.2,
    seed: 5,
  };
  const bridge = bridgeAt(15);
  const { line, sides } = pathOver(bridge);
  const keepOut = new KeepOut(hm, { houses: [house], canals: [], discs: [] }, s);
  const holds = (p: Pt, i: number, from: Pt): boolean => keepOut.holds(p, i, from);
  const walls = planHoldingWalls(hm, LINE, s, keepOut.rims([], s), holds);
  shapeGround(hm, LINE, rampsTo(bridge, sides, hm, s), s, holds);
  site.footpath.reroute(line);
  site.footpath.addBridges([bridge]);
  const { group, views } = dugScene(site, cfg, line);
  group.add(
    ...walls.map((w) => createHoldingWall(w)),
    buildHouse(house, hm.groundAt(house.x, house.z)),
    placedBridge(bridge, cfg, 'stone').group,
  );
  return {
    group,
    views,
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 15 },
    outdoors: 'own-land',
    cameras: [
      view('alone', 'Alone', [-14, -0.4, 0], [-22, 5, 14]),
      view('wall', 'With a holding wall', [0.6, -0.5, -4.6], [9.5, 5, -5.5]),
      view('bridge', 'With a bridge and its ramps', [15, 0, 1], [28, 6, 15]),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [36, 40, 45]),
      view('game-closest', 'In game: closest zoom (8 units)', [-12, 0, 3], [-7.5, 4.6, 7.8]),
    ],
  };
}

/** A cutting through a rise: alone, and with a bridge from edge to edge. */
export function cuttingScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const s = shapeOf(cfg);
  const site = flatSite({}, cfg, land(highGround));
  const { hm } = site;
  // Where the bridge stands, how far up the land the cutting's banks reach on the higher side.
  const at = bridgeAt(12);
  const slopes = canalSlopes(hm, LINE, s).filter(
    (q) => Math.hypot(q.foot.x - at.at.x, q.foot.z - at.at.z) < 5,
  );
  const reach = Math.max(...slopes.map((q) => distToPolyline(q.top, LINE)));
  const bridge = bridgeAt(12, Math.max(cfg.bridge.length / 2, reach + 0.4));
  const { line } = pathOver(bridge);
  shapeGround(hm, LINE, [], s);
  site.footpath.reroute(line);
  site.footpath.addBridges([bridge]);
  const { group, views } = dugScene(site, cfg, line);
  const n = { x: -bridge.dir.z, z: bridge.dir.x };
  const end = (k: number): number =>
    hm.groundAt(bridge.at.x + n.x * k * bridge.halfSpan, bridge.at.z + n.z * k * bridge.halfSpan) -
    s.level;
  bridge.ends = { left: end(1), right: end(-1) };
  group.add(placedBridge(bridge, cfg, 'brick').group);
  return {
    group,
    views,
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 15 },
    outdoors: 'own-land',
    cameras: [
      view('alone', 'Alone', [-9, 0.3, 0], [-24, 7, 9]),
      view('along', 'Alone, from over the water', [-6, 0.2, -1], [-26, 3.4, -0.6]),
      view('bridge', 'With a bridge', [12, 0.6, 0.5], [3, 5, 12]),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [36, 40, 45]),
      view('game-closest', 'In game: closest zoom (8 units)', [-6, 0.5, 1], [-1.5, 5.1, 5.8]),
    ],
  };
}

/** The towpath scene's canal: level across the middle, round a bend as tight as the canal turns. */
const TOW_LINE: Pt[] = Array.from({ length: 129 }, (_, i) => {
  const x = -32 + i * 0.5;
  return { x, z: -3 + 6 * ease(-7, 7, x) };
});

/** The village path beside it, on the towpath's side (to the back), wandering as it goes. */
const TOW_PATH: Pt[] = TOW_LINE.map((p) => ({
  x: p.x,
  z: p.z - 7.4 - 0.8 * Math.sin(p.x * 0.45) - 3 * ease(9, 14, Math.abs(p.x)),
}));

/** The towpath on an embankment, level land round a bend and a cutting, by the village path. */
export function towpathScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const s: PoundShape = { ...shapeOf(cfg), towpath: cfg.towpath };
  const rise = (x: number, z: number): number =>
    swell(x, -26, -15, 5) * lowGround(-14, z) + swell(x, 15, 26, 5) * highGround(4, z);
  const site = flatSite({}, cfg, land(rise));
  const { hm } = site;
  shapeGround(hm, TOW_LINE, [], s);
  site.footpath.reroute(TOW_PATH);
  const terrain = new TerrainMesh(hm, 7);
  terrain.setPath([{ points: TOW_PATH, strength: 1 }], cfg.path.width);
  const water = fullWater(TOW_LINE, MEADOW + 0.02);
  const grass = new GrassField(site, cfg);
  const group = new THREE.Group();
  group.add(terrain.mesh, water.mesh, grass.group);
  return {
    group,
    views: [terrain, water.view, grass],
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 15 },
    outdoors: 'own-land',
    cameras: [
      view('level', 'On level land', [-9, 0, -5], [-13, 8, 5]),
      view('embankment', 'On an embankment', [-20, -0.3, -4], [-29, 5, 6]),
      view('cutting', 'In a cutting', [20, 0.5, 1], [12, 8, 12]),
      view('bend', 'On a bend, from above', [0, 0, -2], [0, 22, 7]),
      view('path', 'Beside the village path', [4, 0, -6], [-2, 6, 2]),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [36, 40, 45]),
      view('game-closest', 'In game: closest zoom (8 units)', [-8, 0, -6], [-3.5, 4.6, 0.8]),
    ],
  };
}

/** A survey along `line`, with what it needs of the path, and stakes where `staked` allows them. */
function surveyState(
  line: Pt[],
  cfg: Config,
  staked: (p: Pt) => boolean,
  pathSketch: PathSketch,
): GuideState {
  const origin = line[0] as Pt;
  return {
    phase: 'surveying',
    end: origin,
    heading: { x: 1, z: 0 },
    endHot: false,
    holdLine: false,
    plan: {
      status: 'ok',
      points: line.slice(1),
      origin,
      target: line[line.length - 1] as Pt,
      circles: null,
      blockedAt: null,
      pull: 0,
    },
    flags: flagsAlong(line, 0, cfg.survey.flagSpacing).filter(staked),
    dockHot: false,
    dock: { x: 1e4, z: 1e4 },
    connected: false,
    editable: true,
    pathSketch,
  };
}

/** The survey's drawings of `state`, without the dock, which stands far off the scene. */
const guideView = (guide: SurveyGuide, state: GuideState): View => ({
  update: (f) => {
    guide.update(state, f.cfg, f.time);
    guide.beacon.visible = false;
    guide.goal.group.visible = false;
    guide.dockRing.visible = false;
  },
});

/** A survey line over a dip and then a rise, with hachures, paper trees and a paper bridge. */
export function hachuresScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const s = shapeOf(cfg);
  const rise = (x: number, z: number): number =>
    swell(x, -26, -8, 6) * lowGround(-14, z) + swell(x, 9, 24, 6) * highGround(4, z);
  const trees: TreeSpec[] = (
    [
      [-25, 5.2],
      [-21.5, -5.4],
      [-6.5, 5],
      [-9, -9.5],
      [-24, 11],
      [7.5, -4.6],
      [11.5, 5],
      [18.5, -4.4],
      [15, 9.5],
      [22.5, 8],
      [13, -10],
    ] as Array<[number, number]>
  ).map(([x, z], i) => ({ x, z, seed: 24 + i * 16 }));
  const site = flatSite({ trees }, cfg, land(rise));
  const { hm } = site;
  const bridge = bridgeAt(-15);
  const { line, sides } = pathOver(bridge);
  const ramps = rampsTo(bridge, sides, hm, s);
  const survey = LINE.slice(8, 121);
  const canal = canalSlopes(hm, survey, s);
  const onThisDeck = (p: Pt): boolean => onDeck(p, bridge, 0.3);
  const slopes = [
    ...uncovered(canal, hm, ramps, [onThisDeck], s.canal),
    ...rampSlopes(hm, ramps, survey, s),
  ];
  // Every tree within the works' reach is on paper; the rest stand as they are.
  const crest = edgeOf(cfg.canal);
  const taken = new Set(
    trees.flatMap((t, i) => {
      const reach = Math.max(
        crest,
        ...canal
          .filter((q) => Math.hypot(q.top.x - t.x, q.top.z - t.z) < 8)
          .map((q) => distToPolyline(q.kind === 'cutting' ? q.top : q.foot, survey)),
      );
      return distToPolyline(t, survey) < reach + cfg.nature.treeClear ? [i] : [];
    }),
  );
  const terrain = new TerrainMesh(hm);
  terrain.setPath([{ points: line, strength: 1 }], cfg.path.width);
  const field = new TreeField(site, () => taken);
  const paper = new PaperCutouts(treePaper(site), () => ({
    marked: byKind((k) => (k === 'trees' ? taken : new Set<number>())),
    revision: 1,
  }));
  const hachures = new Hachures(hm, INK.valid);
  hachures.update(slopes);
  const guide = new SurveyGuide(hm);
  const last = ramps.map((h) => h.z);
  const state = surveyState(survey, cfg, (p) => !onThisDeck(p), {
    bridges: [bridge],
    stretches: [line.filter((p) => p.z > Math.min(...last) - 1 && p.z < Math.max(...last) + 1)],
    ramps,
  });
  const group = new THREE.Group();
  group.add(terrain.mesh, field.group, paper.group, hachures.mesh, guide.group);
  return {
    group,
    views: [terrain, field, paper, guideView(guide, state)],
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 15 },
    outdoors: 'own-land',
    cameras: [
      view('embankment', 'An embankment to come', [-18, -0.5, 1], [-27, 8, 15]),
      view('cutting', 'A cutting to come', [15, 1, 0], [7, 9, 14]),
      view('bridge', 'A bridge and its ramps to come', [-15, 0, 1], [-3, 7.5, 13]),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [36, 40, 45]),
      view('game-closest', 'In game: closest zoom (8 units)', [-22, -0.5, 4], [-17.5, 4.1, 8.8]),
    ],
  };
}

/** Land over the water under each of the survey's bridges, from about level to too high to cut. */
const BRIDGED = [
  { x: -21, rise: 0 },
  { x: -7, rise: 0.7 },
  { x: 7, rise: 1.3 },
  { x: 21, rise: 2.4 },
];

/** Paper bridges in the survey over a cutting that deepens, from level land to land too high to cut. */
export function cuttingSurveyScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const s = shapeOf(cfg);
  const rise = (x: number, z: number): number => {
    let h = 0;
    BRIDGED.slice(1).forEach((b, i) => {
      const a = BRIDGED[i] as { x: number; rise: number };
      h += (b.rise - a.rise) * ease(a.x + 4, b.x - 4, x);
    });
    return h * (1 - 0.012 * z);
  };
  const site = flatSite({}, cfg, land(rise));
  const { hm } = site;
  const survey = LINE.slice(6, 123);
  const bridges = BRIDGED.map(({ x }) => {
    const b = bridgeAt(x);
    return { ...b, ...bridgeSpan(hm, LINE, b.i, b.dir, s, cfg.bridge, cfg.towpath) };
  });
  const decks = bridges.map(
    (b) =>
      (p: Pt): boolean =>
        onDeck(p, b, 0.3),
  );
  const terrain = new TerrainMesh(hm);
  terrain.setPath(
    bridges.map((b) => ({ points: pathOver(b).line, strength: 1 })),
    cfg.path.width,
  );
  const hachures = new Hachures(hm, INK.valid);
  hachures.update(uncovered(canalSlopes(hm, survey, s), hm, [], decks, s.canal));
  const guide = new SurveyGuide(hm);
  const state = surveyState(survey, cfg, (p) => !decks.some((on) => on(p)), {
    bridges,
    stretches: [],
    ramps: [],
  });
  const group = new THREE.Group();
  group.add(terrain.mesh, hachures.mesh, guide.group);
  const close = (k: number, title: string): StudioCamera => {
    const { x, rise: r } = BRIDGED[k] as { x: number; rise: number };
    return view(`bridge-${k}`, title, [x, r + 0.5, 0], [x - 9, r + 5.5, 10]);
  };
  return {
    group,
    views: [terrain, guideView(guide, state)],
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 15 },
    outdoors: 'own-land',
    cameras: [
      close(0, 'On level land, as now'),
      close(1, 'Land 0.7 above the water'),
      close(2, 'Land 1.3 above the water'),
      close(3, 'Land 2.4 above: too high to cut'),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [36, 40, 45]),
    ],
  };
}
