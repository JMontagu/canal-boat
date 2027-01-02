import * as THREE from 'three';
import { byKind } from '../core/clearables';
import type { Felled } from '../core/clearingPreview';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import { Heightmap, type Pt } from '../core/heightmap';
import { FLOWER_COLORS, type Flower, type TreeSpec } from '../core/nature';
import { stretchesOf, takesOf, wornLines, type WornLine } from '../core/pathStretches';
import { planRoute, type DigPlan, type RouteContext } from '../core/routePlanner';
import { turnCircles } from '../core/steering';
import { flowerPaper } from '../view/flowerDrawings';
import { FlowerField } from '../view/flowers';
import { GrassField } from '../view/grass';
import { PaperCutouts } from '../view/paperCutouts';
import { TerrainMesh } from '../view/terrainMesh';
import { treePaper } from '../view/treeDrawings';
import { TreeField } from '../view/trees';
import type { View } from '../view/view';
import { ReachWash } from '../view/reachWash';
import { INK, SurveyGuide, type GuideState } from '../view/surveyGuide';
import { UndoButton, type UndoLook } from '../ui/undoButton';
import {
  cuttingScene,
  cuttingSurveyScene,
  embankmentScene,
  hachuresScene,
  towpathScene,
} from './earth';
import { boatScene, rudderScene } from './boat';
import { wakeScene } from './wake';
import { bridgeBeatsScene, bridgePaperScene, bridgeScene } from './bridges';
import { flatSite } from './flatSite';
import { sheetScene } from './sheet';
import { glintOverlay, glintScene, menuOverlay, menuScene } from './opening';
import { canalEndScene, sealScene } from './survey';
import { flowersScene, groundScene, skyScene, treesScene, waterScene } from './land';
import type { StudioCamera } from './stage';

/** One entity set out on the studio's ground: what to add to the scene, and what to frame. */
export interface StudioScene {
  group: THREE.Object3D;
  /** Views to update each frame, as `World` would. */
  views: View[];
  /** The middle of what is shown, and a radius that takes it all in, for the cameras. */
  focus: { center: THREE.Vector3; radius: number };
  /**
   * Shown under the game's own sky, haze and cloud shade: on the checks (`true`), or on land of
   * its own. Left out, it stands on the checks before a plain backdrop, with no clouds.
   */
  outdoors?: true | 'own-land';
  /** Cameras to use instead of the studio's own, such as for the sky. */
  cameras?: readonly StudioCamera[];
}

/**
 * Something to look at in the studio: an entity, or a few variants of it side by side, drawn by
 * the game's own view code on flat checkered ground. Add one here for each new entity, before it
 * goes into the world.
 */
export interface StudioSubject {
  id: string;
  title: string;
  /** What the sheet shows, for whoever reviews it. */
  notes: string;
  build(): StudioScene;
  /**
   * Something drawn on the screen rather than in the world, such as a button: called once for
   * each contact-sheet tile (`tile` is its index) with a layer covering that tile, or once with
   * `tile` -1 and a layer over the whole page when orbiting.
   */
  overlay?(layer: HTMLElement, tile: number): void;
}

/** `n` items in a row along x, `gap` apart, centred on the origin, at depth `z`. */
function row(n: number, gap: number, z = 0): Array<{ x: number; z: number }> {
  return Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * gap, z }));
}

function group(...objects: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.add(...objects);
  return g;
}

/** Grass over flat ground among three trees and a patch of wildflowers, at the defaults. */
function grassScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const site = flatSite(
    {
      trees: [3, 24, 57].map((seed, i) => ({ x: -4 + i * 4, z: -3 + (i % 2) * 1.5, seed })),
      flowers: flowers(2).map((f, i) => ({ ...f, x: f.x + 2, z: f.z + (i % 3) * 0.4 })),
    },
    cfg,
  );
  const terrain = new TerrainMesh(site.hm);
  const field = new TreeField(site);
  const blooms = new FlowerField(site);
  const grass = new GrassField(site, cfg);
  // Lifted just off the checks, so the terrain does not fight them.
  const all = group(terrain.mesh, field.group, blooms.group, grass.group);
  all.position.y = 0.05;
  return {
    group: all,
    views: [terrain, field, blooms, grass],
    focus: { center: new THREE.Vector3(0, 0.3, 0), radius: 5 },
    outdoors: 'own-land',
  };
}

/** The survey's ink and parchment, as CSS colours. */
const PAPER_COLOURS = {
  ink: `#${INK.valid.getHexString()}`,
  paper: `#${INK.parchment.getHexString()}`,
};

/** Tree seeds that between them show light and dark foliage and the range of sizes. */
const TREE_SEEDS = [3, 11, 24, 40, 57, 71];
const TREE_GAP = 5;
const FLOWER_GAP = 0.6;

const trees = (z = 0): TreeSpec[] =>
  row(TREE_SEEDS.length, TREE_GAP, z).map((p, i) => ({ ...p, seed: TREE_SEEDS[i] as number }));
const flowers = (z = 0): Flower[] =>
  row(FLOWER_COLORS.length, FLOWER_GAP, z).map((p, i) => ({
    ...p,
    seed: 101 + i * 7,
    color: i,
    patch: 0,
  }));

export const SUBJECTS: readonly StudioSubject[] = [
  {
    id: 'ground',
    title: 'Painted ground',
    notes:
      'Flat grass running up a hill to a slope steep enough to show soil, with a dug canal, ' +
      'the worn path and the scar of an old line, grass tufts and drifting cloud shade.',
    build: groundScene,
  },
  {
    id: 'trees',
    title: 'Oaks, poplars and willows',
    notes:
      'All three kinds, twice each at the front (oak, poplar, willow), with a mixed stand behind. ' +
      'Heights are the same as before; only the shapes are new.',
    build: treesScene,
  },
  {
    id: 'flowers',
    title: 'Wildflowers and grass tufts',
    notes:
      'Patches of the six wildflowers in muted colours, each keeping the hue of its paper drawing, ' +
      'among tufts in the ground’s own colours.',
    build: flowersScene,
  },
  {
    id: 'water',
    title: 'Still canal water',
    notes:
      'A full canal: still, softly mirroring the painted sky, dark along the banks and brown-green ' +
      'looking down into it.',
    build: waterScene,
  },
  {
    id: 'boat',
    title: 'Horse-drawn cargo boat',
    notes:
      'A canal boat of the 1790s, 9 long and 1.6 wide: tarred hull with bare oak at the top, open ' +
      'hold with barrels, sacks and a canvas cloth on hoops, a small cabin with a stovepipe, a ' +
      'rudder with a curved tiller and the towing mast. Nobody aboard. On water from both sides ' +
      'with a figure for scale, under a bridge, and in the lock with its gates shut and open.',
    build: boatScene,
  },
  {
    id: 'rudder',
    title: 'The rudder swung over',
    notes:
      'The rudder and tiller as one piece, swinging about the stern post: in the middle and hard ' +
      'over (35 degrees) each way. Their shapes are as approved. The blade goes to the inside of ' +
      'the turn and the tiller to the outside.',
    build: rudderScene,
  },
  {
    id: 'wake',
    title: 'Wake, waterline and paint',
    notes:
      'The boat sits in the water: a band of shade round its hull, and under way two broken lines ' +
      'of foam, one from either side of the rudder, a faint ripple off each side of the bow, the water behind gently stirred, and ripples lingering along the banks. Its paint is a red oxide rim ' +
      'on the cabin roof and an ochre band on the tiller; the rudder’s oak is darker where wet. ' +
      'Waiting in the lock, under way on a straight and in the tightest bend.',
    build: wakeScene,
  },
  {
    id: 'sky',
    title: 'Painted sky',
    notes:
      'The sky from the ground: toward the sun, away from it to the slate-grey bank, to either ' +
      'side, and level with the horizon, where the haze over the land meets it. The game’s default ' +
      'camera looks down, so players see the sky only when they orbit low.',
    build: skyScene,
  },
  {
    id: 'tree-paper',
    title: 'Trees on paper',
    notes:
      'The survey’s paper trees (front row) beside the 3D trees they stand for (back row), the same seeds.',
    build: () => {
      const site = flatSite({ trees: [...trees(3), ...trees(-3)] });
      const n = TREE_SEEDS.length;
      // The front row on paper, the back row in 3D.
      const front = new Set([...Array(n).keys()]);
      const marked = (): Felled => ({
        marked: byKind((k) => (k === 'trees' ? front : new Set<number>())),
        revision: 1,
      });
      const field = new TreeField(site, () => front);
      const paper = new PaperCutouts(treePaper(site), marked);
      return {
        group: group(field.group, paper.group),
        views: [field, paper],
        focus: { center: new THREE.Vector3(0, 2, 0), radius: 17 },
      };
    },
  },
  {
    id: 'flower-paper',
    title: 'Wildflowers on paper',
    notes:
      'The survey’s paper flowers at true size (front row) beside the 3D flowers they stand for (back row).',
    build: () => {
      const site = flatSite({ flowers: [...flowers(0.4), ...flowers(-0.4)] });
      const front = new Set([...Array(FLOWER_COLORS.length).keys()]);
      const field = new FlowerField(site, () => front);
      const paper = new PaperCutouts(flowerPaper(site), () => ({
        marked: byKind((k) => (k === 'flowers' ? front : new Set<number>())),
        revision: 1,
      }));
      return {
        group: group(field.group, paper.group),
        views: [field, paper],
        focus: { center: new THREE.Vector3(0, 0.25, 0), radius: 2.2 },
      };
    },
  },
  {
    id: 'undo-button',
    title: 'Undo button',
    notes:
      'The parchment undo button in the screen’s bottom-left corner, at its in-game size, over ' +
      'grass in the game’s daylight. Front: full. Three-quarter: dimmed while undo is blocked ' +
      `(\`ui.undoDim\` ${DEFAULT_CONFIG.ui.undoDim}). From above: hovered, the ink darker and the ` +
      'paper warmer.',
    build: () => grassScene(),
    overlay: (layer, tile) => {
      const states: Array<{ look: UndoLook; hover?: boolean; caption: string }> = [
        { look: 'full', caption: 'full' },
        { look: 'dim', caption: 'dimmed: undo blocked' },
        { look: 'full', hover: true, caption: 'hovered' },
      ];
      const state = states[tile] ?? states[0];
      if (!state) return;
      const button = new UndoButton(layer, PAPER_COLOURS, () => {});
      button.update(60, state.look, DEFAULT_CONFIG);
      if (state.hover) button.hover(true);
      if (tile < 0) return;
      const caption = document.createElement('div');
      caption.textContent = state.caption;
      caption.style.cssText =
        'position:absolute;right:8px;top:8px;font-size:12px;padding:2px 6px;' +
        'background:rgba(255,255,255,0.8);border-radius:4px';
      layer.append(caption);
    },
  },
  {
    id: 'grass',
    title: 'Grass tufts',
    notes:
      'Grass over 64 units of flat ground at the default density and height, on the terrain it ' +
      'grows from, among three trees and a patch of wildflowers. Tufts vary in size, lean and ' +
      'shade. The in-game views show them thinning with distance from the camera (from ' +
      `${DEFAULT_CONFIG.nature.grassNear} to ${DEFAULT_CONFIG.nature.grassFar} units).`,
    build: () => grassScene(),
  },
  {
    id: 'bridge-brick',
    title: 'Humpback bridge, brick',
    notes:
      'The new bridge in brick, its arch ring too, with a stone keystone and coping: on level land, on an ' +
      'embankment and in a cutting, the towpath running under each arch beside a pinched channel.',
    build: () => bridgeScene('brick'),
  },
  {
    id: 'bridge-stone',
    title: 'Humpback bridge, stone',
    notes: 'The same bridge in coursed stone throughout, for maps whose builders had no brick.',
    build: () => bridgeScene('stone'),
  },
  {
    id: 'bridge-beats',
    title: 'Humpback bridge, building',
    notes:
      'The three beats: abutments and timber frame, the arch closing from both sides to its ' +
      'keystone, then the hump and ramps.',
    build: bridgeBeatsScene,
  },
  {
    id: 'bridge-paper',
    title: 'Humpback bridge, in the survey',
    notes:
      'The paper bridge in brick and stone ink, its wings folded toward the inked face, with ' +
      'hachures down the ramps.',
    build: bridgePaperScene,
  },
  {
    id: 'towpath',
    title: 'Towpath',
    notes:
      'The towpath on the far bank of a full canal: trodden earth with field stones, on an ' +
      'embankment over low ground (left), over level land round a bend, and on a ledge in a ' +
      'cutting (right). The village path winds behind it. A narrow strip of bank slopes up from ' +
      `the water to it. It stands ${DEFAULT_CONFIG.towpath.height} above the water and is ` +
      `${DEFAULT_CONFIG.towpath.width} wide.`,
    build: towpathScene,
  },
  {
    id: 'embankment',
    title: 'Embankment',
    notes:
      'A canal full to the brim over ground about 1.1 below its water: alone, held off a house by a ' +
      `stone wall, and with a path bridge. The top is level for ${DEFAULT_CONFIG.canal.embankTop} beside the ` +
      `water, then slopes down 1 in ${DEFAULT_CONFIG.canal.embankRun}. The ramps are 1 in 6, the path’s own ` +
      'gradient.',
    build: embankmentScene,
  },
  {
    id: 'cutting',
    title: 'Cutting',
    notes:
      'The same canal, still level, through ground about 1.2 above its water: alone, and with a ' +
      'path bridge from one top edge to the other. Its crown is as high over the water as on ' +
      'level ground, so its hump is flatter.',
    build: cuttingScene,
  },
  {
    id: 'hachures',
    title: 'Hachures in the survey',
    notes:
      'A survey line over a dip and then a rise. Ink strokes run out down the embankment’s sides ' +
      'and in down the cutting’s, heavy at the top of the slope. Trees the slopes would reach are ' +
      'on paper. The paper bridge stands at the height it will be built, with its ramps.',
    build: hachuresScene,
  },
  {
    id: 'cutting-survey',
    title: 'Paper bridges over a cutting',
    notes:
      'A survey through land that rises from the water’s level to too high to cut. Each paper bridge ' +
      'stands where it will be built: its crown as high over the water as now, its ends on the land. ' +
      'So the higher the land, the longer and flatter the drawing, and the more of it is in ground ' +
      'still to be dug.',
    build: cuttingSurveyScene,
  },
  {
    id: 'path-reroute',
    title: 'Village path re-route',
    notes:
      'A re-route as the masons lay it, on grass. Back: before they begin. Middle: half-way, the ' +
      'new line growing from both ends toward the bridge (at its peak) as the old one fades. ' +
      'Front: done, the old line a scar at the default strength.',
    build: () => {
      // Grass ground 40 units square at the game's grid spacing, lifted just off the checks.
      const terrain = new TerrainMesh(new Heightmap(81, 0.5));
      terrain.mesh.position.y = 0.1;
      terrain.setPath(
        [...rerouteAt(-12, 0), ...rerouteAt(-3, 0.5), ...rerouteAt(6, 1)],
        DEFAULT_CONFIG.path.width,
      );
      return {
        group: terrain.mesh,
        views: [terrain],
        focus: { center: new THREE.Vector3(0, 0, -1), radius: 16 },
      };
    },
  },
  {
    id: 'survey-sheet',
    title: 'Survey sheet',
    notes:
      'The map as a model on the survey: parchment with the country beyond drawn in ink (contours, woods, the canals and path carried on), the cut face of earth, and the faint outline round its top. Shown on seed 7, the game\u2019s own map, not on checks. The canal is not yet joined to the dock, so the outflow has banks but no wash.',
    build: sheetScene,
  },
  {
    id: 'canal-end',
    title: 'The canal end’s ring',
    notes:
      'Waiting, a brass ring floats level with the banks in a golden glow, a glint passing over ' +
      'it. Pressed, it sinks and turns to ink, and lies on a patch of parchment for the survey.',
    build: canalEndScene,
  },
  {
    id: 'seal',
    title: 'The wax seal',
    notes:
      'The seal at the far end of a placed line: a blank dollop of crimson wax. Held, it shows a ' +
      'crossed spade and pick. Released, it keeps the stamp and sinks into the dirt, leaving its ' +
      `print until the diggers reach it. ${DEFAULT_CONFIG.survey.sealSize} units across.`,
    build: sealScene,
  },
  {
    id: 'start-menu',
    title: 'The start menu',
    notes:
      'What the loading page becomes once the game is ready. The button and the wax seal above it ' +
      'are one control. The wax rests already stamped. The button is a hand-cut slip of laid paper, set in Caslon; it lifts under a ' +
      'mouse, and its border is ruled heavier with keyboard focus. Held, it lies flat and the wax gives a little; ' +
      'sliding off undoes both. Released, the wax sinks into the page and leaves the same print ' +
      'as an approved line’s seal leaves in the dirt. The same size on every screen.',
    build: menuScene,
    overlay: menuOverlay,
  },
  {
    id: 'glint',
    title: 'The glint and its ink trail',
    notes:
      'On the game’s own map, from the opening’s closing view. One spark of the light’s gold ' +
      'swings out to the side and over the hill, comes down along the canal’s line trailing ' +
      `${DEFAULT_CONFIG.opening.inkLength} units of survey ink, and becomes the ring as the ink ` +
      'fades. In the two whole-way tiles every spark is the same one, at different moments.',
    build: glintScene,
    overlay: glintOverlay,
  },
  {
    id: 'reach-wash',
    title: 'Holding the canal end on touch',
    notes:
      'The canal end on three patches of grass, the canal heading away from the front camera. ' +
      'Left: not held, as now. Middle: just picked up on touch: the land the line can reach is ' +
      'washed in parchment, bounded by the inked turning circles, with a short straight line ' +
      'ahead. Right: held and aimed into a curve, the wash staying until the survey ends. ' +
      `Wash at the default opacity (${DEFAULT_CONFIG.survey.reachWash}), turning circles of ` +
      `${DEFAULT_CONFIG.canal.minRadius} units.`,
    build: () => {
      const patches = [
        reachPatch(-26, false, null),
        reachPatch(0, true, null),
        reachPatch(26, true, { x: 9, z: -1 }),
      ];
      return {
        group: group(...patches.map((p) => p.group)),
        views: patches.flatMap((p) => p.views),
        focus: { center: new THREE.Vector3(0, 0, 0), radius: 38 },
      };
    },
  },
];

/**
 * The worn path, and one re-route of it, at depth `z`: a straight path along x that bows out by 5
 * for |x| < 7, as a bridge re-route does, drawn as it shows at `share` of the way through the
 * masons' work (0 before they begin, 1 when the bridge has risen).
 */
function rerouteAt(z: number, share: number): WornLine[] {
  const before: Pt[] = Array.from({ length: 49 }, (_, i) => ({ x: (i - 24) * 0.75, z }));
  const after = before.map((p) =>
    Math.abs(p.x) < 7 ? { x: p.x, z: z + 5 * Math.cos((p.x / 7) * (Math.PI / 2)) ** 2 } : p,
  );
  const takes = takesOf(DEFAULT_CONFIG);
  const site = { at: { x: 0, z: z + 5 }, t0: 10, bridge: true };
  const stretches = stretchesOf(before, after, [site], 0);
  const time = share * (10 + takes.bridge);
  return wornLines(after, stretches, time, takes, DEFAULT_CONFIG.path.scarStrength);
}

/** The canal end the reach-wash subject holds: near the front of each patch, heading away. */
const REACH_END: Pt = { x: 0, z: 8 };
const REACH_HEADING: Pt = { x: 0, z: -1 };

/**
 * One patch of the reach-wash subject, `x` along: 24 units of flat grass with the canal end on
 * it, drawn by the game's survey guide and reach wash. `held` holds the end on touch; `aim`, if
 * given, is where the finger has aimed the line since.
 */
function reachPatch(
  x: number,
  held: boolean,
  aim: Pt | null,
): { group: THREE.Group; views: View[] } {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const hm = new Heightmap(49, 0.5);
  const terrain = new TerrainMesh(hm);
  const guide = new SurveyGuide(hm);
  const wash = new ReachWash(terrain.mesh.geometry);
  wash.hold = held ? { end: REACH_END, heading: REACH_HEADING } : null;
  // Shown as it settles once faded in: the sheet draws a single frame.
  wash.amount = held ? 1 : 0;
  const prev = { x: REACH_END.x - REACH_HEADING.x, z: REACH_END.z - REACH_HEADING.z };
  const far = { x: 1e4, z: 1e4 };
  let plan: DigPlan | null = null;
  if (held) {
    const map = flatSite({}, cfg).map;
    const ctx: RouteContext = { samples: [prev, REACH_END], map: { ...map, hm }, cfg };
    plan = planRoute(ctx, aim ?? REACH_END, 500, true);
    if (!plan.circles) plan.circles = turnCircles(REACH_END, prev, cfg.canal.minRadius);
  }
  const state: GuideState = {
    phase: held ? 'surveying' : 'idle',
    end: REACH_END,
    heading: REACH_HEADING,
    endHot: false,
    holdLine: held && aim === null,
    plan,
    flags: [],
    dockHot: false,
    dock: far,
    connected: false,
    editable: true,
    pathSketch: null,
  };
  const g = group(terrain.mesh, wash.mesh, guide.group);
  g.position.set(x, 0.05, 0);
  // The dock's staff and goal column stand far off the patch: hide them.
  guide.beacon.visible = false;
  const views: View[] = [
    terrain,
    {
      update: (f) => {
        guide.update(state, f.cfg, f.time);
        guide.beacon.visible = false;
        guide.goal.group.visible = false;
        guide.dockRing.visible = false;
      },
    },
    wash,
  ];
  return { group: g, views };
}

/** The subject with this id, or undefined. */
export function subject(id: string): StudioSubject | undefined {
  return SUBJECTS.find((s) => s.id === id);
}
