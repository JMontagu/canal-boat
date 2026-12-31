import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG, type Config } from '../core/config';
import { Heightmap } from '../core/heightmap';
import { planRoute, flagsAlong, type RouteContext } from '../core/routePlanner';
import { shapeGround } from '../core/earthworks';
import { GrassField } from '../view/grass';
import { compassRingTexture } from '../view/inkTextures';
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

/** Today's ring and cross-hairs struck in brass, edged dark so it reads on grass and on mud. */
function brassRing(): THREE.CanvasTexture | null {
  // Tests build every scene with no DOM to paint on.
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const c = size / 2;
  const brass = ctx.createLinearGradient(0, 0, size, size);
  for (const [at, colour] of [
    [0, '#c8922a'],
    [0.3, '#ffe9a6'],
    [0.5, '#d9a63c'],
    [0.72, '#ffdf8a'],
    [1, '#b98320'],
  ] as const)
    brass.addColorStop(at, colour);
  ctx.lineCap = 'round';
  const strokes = (style: string | CanvasGradient, extra: number): void => {
    ctx.strokeStyle = ctx.fillStyle = style;
    for (const [r, w] of [
      [0.36, 26],
      [0.27, 12],
    ] as const) {
      ctx.lineWidth = w + extra;
      ctx.beginPath();
      ctx.arc(c, c, size * r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 20 + extra;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * size * 0.3, c + Math.sin(a) * size * 0.3);
      ctx.lineTo(c + Math.cos(a) * size * 0.46, c + Math.sin(a) * size * 0.46);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(c, c, size * 0.04 + extra / 2, 0, Math.PI * 2);
    ctx.fill();
  };
  strokes('#4a300a', 10);
  strokes(brass, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** The brass ring, a bright glint sweeping round and across it. */
function shimmering(map: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { uMap: { value: map }, uTime: { value: 0 }, uAlpha: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        vec4 t = texture2D(uMap, vUv);
        float sweep = fract((vUv.x + vUv.y) * 0.5 - uTime * 0.22);
        float glint = pow(max(0.0, 1.0 - abs(sweep - 0.5) * 7.0), 2.0);
        gl_FragColor = vec4(t.rgb + vec3(1.0, 0.92, 0.65) * glint * 0.7, t.a * uAlpha);
        #include <colorspace_fragment>
      }`,
  });
}

/** A round blot, strong in the middle and fading to nothing. */
function softSpot(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0.62, 'rgba(255,255,255,1)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/**
 * The chosen ring (G) turning to ink. `drop` is how far it has gone from floating level with the
 * land (0) to lying on the ground (1), `ink` how far from brass to ink, and `wash` whether it
 * lies on the survey's parchment wash.
 */
const STATES = [
  { id: 'idle', name: 'Waiting: brass', drop: 0, ink: 0, wash: false, surveying: false },
  {
    id: 'turning',
    name: 'Turning, as it sinks',
    drop: 0.55,
    ink: 0.5,
    wash: false,
    surveying: false,
  },
  {
    id: 'bare',
    name: 'Survey, K: ink on the earth',
    drop: 1,
    ink: 1,
    wash: false,
    surveying: true,
  },
  {
    id: 'washed',
    name: 'Survey, L: ink on parchment',
    drop: 1,
    ink: 1,
    wash: true,
    surveying: true,
  },
];

export function canalEndScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const stub = Array.from({ length: 25 }, (_, i) => ({ x: 0, z: 12 - i * 0.5 }));
  const radius = cfg.canal.width / 2 + 0.9;
  const set = STATES.map((state, i) => {
    const x = (i - 1.5) * 26;
    const p = patch(cfg);
    for (const q of stub) p.site.path.push(q);
    shapeGround(p.site.hm, stub, [], { level: MEADOW, canal: cfg.canal, towpath: cfg.towpath });
    const terrain = new TerrainMesh(p.site.hm);
    const grass = new GrassField(p.site, cfg);
    const group = new THREE.Group();
    // Level with the land round it, clear of the towpath.
    const land = MEADOW + cfg.towpath.height + 0.1;
    const draped = (size: number, lift: number): THREE.BufferGeometry => {
      const geo = new THREE.PlaneGeometry(size, size, 40, 40).rotateX(-Math.PI / 2);
      const at = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < at.count; k++) {
        const ground = p.site.hm.surfaceAt(at.getX(k), at.getZ(k)) + 0.16;
        at.setY(k, land + (ground - land) * state.drop + lift);
      }
      return geo;
    };
    const flat = (geo: THREE.BufferGeometry, order: number, params: object): THREE.Mesh => {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...params }),
      );
      mesh.renderOrder = order;
      return mesh;
    };
    const ring = shimmering(brassRing());
    ring.uniforms.uAlpha!.value = 1 - state.ink;
    const brass = new THREE.Mesh(draped(radius * 2, 0), ring);
    brass.renderOrder = 8;
    brass.visible = state.ink < 1;
    const glow = flat(draped(radius * 2.6, -0.02), 7, {
      map: softSpot(),
      color: '#ffd27a',
      opacity: 0.6 * (1 - state.ink),
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    group.add(terrain.mesh, grass.group, glow, brass);
    // The game's own inked ring, as the survey draws it.
    if (state.ink > 0)
      group.add(
        flat(draped(radius * 2, 0.02), 9, {
          map: compassRingTexture(),
          color: INK.validHot,
          opacity: state.ink,
        }),
      );
    if (state.wash)
      group.add(
        flat(draped(radius * 2.1, -0.01), 6, {
          map: softSpot(),
          color: INK.washValid,
          opacity: 0.85,
        }),
      );
    const views: View[] = [
      terrain,
      grass,
      {
        update: (f) => {
          ring.uniforms.uTime!.value = f.time;
        },
      },
    ];
    if (state.surveying) {
      // The line the game shows running ahead of the end.
      const guide = new SurveyGuide(p.site.hm);
      const shown: GuideState = {
        phase: 'surveying',
        end: { x: 0, z: 0 },
        heading: { x: 0, z: -1 },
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
          guide.endRing.visible = false;
          guide.dockRing.visible = false;
          guide.beacon.visible = false;
          guide.goal.group.visible = false;
        },
      });
    }
    group.position.x = x;
    return { group, views, ...state, x, y: land - MEADOW };
  });
  const group = new THREE.Group();
  group.add(...set.map((p) => p.group));
  return {
    group,
    views: set.flatMap((p) => p.views),
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 8 },
    outdoors: 'own-land',
    cameras: [
      ...set.map((p) => view(p.id, p.name, [p.x, -0.2, -0.6], [p.x + 4.6, 4.6, 6])),
      // The game's default angle, as far off as makes it the size it is on a phone.
      ...set.map((p) =>
        view(`${p.id}-phone`, `${p.name}, on a phone`, [p.x, 0, -0.6], [p.x + 17, 14.5, 13]),
      ),
    ],
  };
}
