import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG, type Config } from '../core/config';
import { Heightmap } from '../core/heightmap';
import { planRoute, flagsAlong, type RouteContext } from '../core/routePlanner';
import { shapeGround } from '../core/earthworks';
import { compassRingTexture } from '../view/inkTextures';
import { GrassField } from '../view/grass';
import { INK, SurveyGuide, type GuideState } from '../view/surveyGuide';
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

type RingStyle = 'today' | 'draped' | 'paper' | 'arrow';

/** A mock of each ring: inked on a canvas, in the survey's own ink and parchment. */
function ringMock(style: RingStyle): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const c = size / 2;
  const ink = `#${INK.valid.getHexString()}`;
  const paper = `#${INK.parchment.getHexString()}`;
  const circle = (r: number): void => {
    ctx.beginPath();
    ctx.arc(c, c, r * size, 0, Math.PI * 2);
  };
  ctx.fillStyle = paper;
  circle(0.48);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 22;
  circle(0.455);
  ctx.stroke();
  ctx.lineWidth = 9;
  circle(0.34);
  ctx.stroke();
  if (style === 'arrow') {
    // A broad inked arrow, pointing the way the canal will go.
    ctx.beginPath();
    ctx.moveTo(c, size * 0.23);
    for (const [x, y] of [
      [0.67, 0.47],
      [0.57, 0.47],
      [0.57, 0.74],
      [0.43, 0.74],
      [0.43, 0.47],
      [0.33, 0.47],
    ] as const)
      ctx.lineTo(x * size, y * size);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.lineWidth = 16;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * size * 0.2, c + Math.sin(a) * size * 0.2);
      ctx.lineTo(c + Math.cos(a) * size * 0.42, c + Math.sin(a) * size * 0.42);
      ctx.stroke();
    }
    circle(0.07);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** The ring at a dug canal end, as today and three ways of making it plainer. */
export function canalEndScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const end = { x: 0, z: 0 };
  const stub = Array.from({ length: 25 }, (_, i) => ({ x: 0, z: 12 - i * 0.5 }));
  const names: Record<RingStyle, string> = {
    today: 'Today',
    draped: 'A: same ring, laid over the banks',
    paper: 'B: on a parchment disc',
    arrow: 'C: parchment disc with an arrow',
  };
  const radius = cfg.canal.width / 2 + 0.9;
  const set = (Object.keys(names) as RingStyle[]).map((style, i) => {
    const x = (i - 1.5) * 26;
    const p = patch(cfg);
    for (const q of stub) p.site.path.push(q);
    shapeGround(p.site.hm, stub, [], { level: MEADOW, canal: cfg.canal, towpath: cfg.towpath });
    const terrain = new TerrainMesh(p.site.hm);
    const grass = new GrassField(p.site, cfg);
    const group = new THREE.Group();
    const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, 40, 40).rotateX(-Math.PI / 2);
    const at = geo.getAttribute('position') as THREE.BufferAttribute;
    const flat = p.site.hm.surfaceAt(end.x, end.z);
    for (let k = 0; k < at.count; k++) {
      const under = style === 'today' ? flat : p.site.hm.surfaceAt(at.getX(k), at.getZ(k));
      at.setY(k, under + 0.14);
    }
    const today = style === 'today' || style === 'draped';
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        map: today ? compassRingTexture() : ringMock(style),
        color: today ? INK.valid : 0xffffff,
        transparent: true,
        depthWrite: false,
      }),
    );
    mesh.renderOrder = 7;
    group.add(terrain.mesh, grass.group, mesh);
    group.position.x = x;
    const y = flat - MEADOW;
    return { group, views: [terrain, grass] as View[], style, x, y };
  });
  const group = new THREE.Group();
  group.add(...set.map((p) => p.group));
  return {
    group,
    views: set.flatMap((p) => p.views),
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 8 },
    outdoors: 'own-land',
    cameras: [
      ...set.map((p) => view(p.style, names[p.style], [p.x, p.y, 0], [p.x + 3.4, p.y + 6, 7])),
      // The game's default angle, as far off as makes it the size it is on a phone.
      ...set.map((p) =>
        view(
          `${p.style}-phone`,
          `${names[p.style]}, about its size on a phone`,
          [p.x, p.y, 0],
          [p.x + 17, p.y + 14, 13.5],
        ),
      ),
    ],
  };
}
