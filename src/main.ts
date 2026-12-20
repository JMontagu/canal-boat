import * as THREE from 'three';
import { ConfigStore, type Config } from './core/config';
import { ContourFade } from './core/contourFade';
import { Game } from './core/game';
import { GRID_N, type Pt } from './core/heightmap';
import { generateMap } from './core/mapgen';
import { AudioEngine } from './ui/audio';
import { keyAction } from './ui/keys';
import { wheelAction, type Device } from './ui/wheel';
import { TuningPanel } from './ui/panel';
import { CameraRig } from './view/cameraRig';
import { Dust } from './view/dust';
import { createSky, HORIZON } from './view/sky';
import { guideStateFor } from './view/guideState';
import { SurveyGuide } from './view/surveyGuide';
import { World } from './view/world';
import { frameSteps, MAX_FRAME, MAX_STEP } from './core/clock';

const store = new ConfigStore(typeof localStorage === 'undefined' ? null : localStorage);
const cfg: Config = store.value;
const audio = new AudioEngine();
const fade = new ContourFade();

// Renderer and scene
const host = document.getElementById('app') as HTMLElement;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
host.append(renderer.domElement);
const canvas = renderer.domElement;
const banner = document.getElementById('banner') as HTMLElement;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HORIZON, cfg.look.fogDensity);
const sky = createSky();
scene.add(sky);
const hemi = new THREE.HemisphereLight('#c3dcec', '#8a7a58', 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d2', 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -80;
sun.shadow.camera.right = 80;
sun.shadow.camera.top = 80;
sun.shadow.camera.bottom = -80;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.25;
scene.add(sun, sun.target);
const dust = new Dust();
scene.add(dust.points);

function applyLook(): void {
  const az = (cfg.look.sunAzimuth * Math.PI) / 180;
  const el = (cfg.look.sunElevation * Math.PI) / 180;
  sun.position.set(
    Math.sin(az) * Math.cos(el) * 160,
    Math.sin(el) * 160,
    Math.cos(az) * Math.cos(el) * 160,
  );
  sun.target.position.set(0, 5, 0);
  sun.shadow.radius = cfg.look.shadowSoftness;
  (scene.fog as THREE.FogExp2).density = cfg.look.fogDensity;
}
applyLook();
store.onChange(applyLook);

// Game, world and camera. These are rebuilt when the map is regenerated.
let game!: Game;
let world!: World;
let guide!: SurveyGuide;
let cursor: Pt | null = null;
let rig!: CameraRig;
let digAccum = 0;

function build(): void {
  world?.dispose();
  guide?.dispose();
  const map = generateMap(cfg.map.seed, GRID_N, {
    treeDensity: cfg.nature.treeDensity,
    flowerDensity: cfg.nature.flowerDensity,
    path: cfg.path,
  });
  game = new Game(map, cfg, {
    onDig: (p) => {
      digAccum += 0.5;
      if (digAccum >= 0.9) {
        digAccum = 0;
        audio.dig();
      }
      dust.spawn(p.x, game.site.hm.surfaceAt(p.x, p.z), p.z, 2);
      fade.poke();
    },
    onLock: (open) => {
      world.lock.setOpen(open);
      audio.weirGate(open);
      fade.poke();
      banner.classList.toggle('shown', false);
      if (open) rig.startFollowing();
      else rig.following = false;
    },
    onBlocked: () => {
      world.lock.nudge();
      audio.blocked();
    },
    onSurveyStart: () => {
      audio.tap(620);
      fade.poke();
    },
    onSurveyCancel: () => audio.tap(330),
    onInvalid: () => audio.blocked(),
    onDigStart: () => {
      audio.tap(440);
      digAccum = 0;
      rig.startFollowing();
      fade.poke();
    },
    onClearStart: ({ trees, flowers }) => {
      // Trees and flowers are cleared at the same moment, each with its own sound.
      if (trees > 0) audio.chop();
      if (flowers > 0) audio.rustle();
      rig.startFollowing();
      fade.poke();
    },
    onBuildStart: () => audio.chisel(),
    onDigDone: () => {
      if (!game.lockRun.water.isOpen) rig.following = false;
      audio.tap(760);
    },
    onComplete: () => {
      audio.chime();
      banner.classList.add('shown');
      window.setTimeout(() => banner.classList.remove('shown'), 7000);
    },
  });
  world = new World(scene, game, cfg);
  guide = new SurveyGuide(game.site.hm);
  scene.add(guide.group);
  rig = new CameraRig(game.site.hm, cfg, window.innerWidth / window.innerHeight);
  const { pos, dir } = map.lock;
  rig.target.set(pos.x + dir.x * 12, map.H, pos.z + dir.z * 12);
  rig.azimuth = Math.atan2(-dir.x, -dir.z);
  rig.polar = 1.0;
  rig.setDistance(46);
}
build();

// Tuning panel
const panel = new TuningPanel(document.body, store, {
  regenerate: () => build(),
  randomSeed: () => {
    store.set('map', 'seed', 1 + Math.floor(Math.random() * 99));
    panel.refresh();
    build();
  },
  copyConfig: () => {
    const text = store.toJSON();
    const done = (): void => panel.flash('Config copied');
    if (navigator.clipboard)
      void navigator.clipboard.writeText(text).then(done, () => panel.flash('Copy failed'));
    else panel.flash('Clipboard unavailable');
  },
  reset: () => {
    store.reset();
    panel.refresh();
    build();
  },
});

// Input
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let mode: 'orbit' | 'pan' | null = null;
let lastX = 0;
let lastY = 0;
let lastPokeX = 0;
let lastPokeY = 0;
let downButton = -1;
let dragged = 0;

function setNdc(e: { clientX: number; clientY: number }): void {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}

function groundAt(e: { clientX: number; clientY: number }): Pt | null {
  setNdc(e);
  const origin = rig.camera.position;
  const d = new THREE.Vector3(ndc.x, ndc.y, 0.5).unproject(rig.camera).sub(origin).normalize();
  return game.site.hm.raycast(
    { x: origin.x, y: origin.y, z: origin.z },
    { x: d.x, y: d.y, z: d.z },
  );
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  audio.start();
  canvas.setPointerCapture(e.pointerId);
  lastX = lastPokeX = e.clientX;
  lastY = lastPokeY = e.clientY;
  downButton = e.button;
  dragged = 0;
  if (e.button === 2 || e.button === 1 || (e.button === 0 && (e.altKey || e.ctrlKey))) {
    mode = e.button === 1 || e.shiftKey ? 'pan' : 'orbit';
    fade.poke();
    return;
  }
  if (e.button !== 0) return;
  setNdc(e);
  raycaster.setFromCamera(ndc, rig.camera);
  if (world.hitsLockOrBoat(raycaster)) {
    game.toggleLock();
    return;
  }
  const g = groundAt(e);
  if (!g) return;
  if (game.phase === 'surveying') {
    // Second click: approve the survey line and watch the canal being dug along it.
    game.updateSurvey(g);
    game.approveSurvey();
  } else if (game.phase === 'idle' && game.nearEnd(g)) {
    // First click: pick up the canal end and start laying the survey line.
    if (game.beginSurvey(g)) game.updateSurvey(g);
  } else if (game.blocked) {
    game.events.onBlocked?.();
  }
});
canvas.addEventListener('pointermove', (e) => {
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  dragged += Math.abs(dx) + Math.abs(dy);
  if (mode === 'orbit') {
    rig.orbit(dx, dy);
    fade.poke();
  } else if (mode === 'pan') {
    rig.pan(dx, dy);
    fade.poke();
  } else {
    if (Math.hypot(e.clientX - lastPokeX, e.clientY - lastPokeY) > 24) {
      lastPokeX = e.clientX;
      lastPokeY = e.clientY;
      fade.poke();
    }
    setNdc(e);
    raycaster.setFromCamera(ndc, rig.camera);
    cursor = groundAt(e);
    if (cursor && game.phase === 'surveying') game.updateSurvey(cursor);
    const overEnd =
      cursor !== null && game.phase === 'idle' && !game.blocked && game.nearEnd(cursor);
    const over = world.pick(raycaster);
    world.setHover(over);
    canvas.style.cursor = over === 'lock' || overEnd ? 'pointer' : 'crosshair';
  }
});
const endDrag = (): void => {
  // A right click that did not drag cancels the survey.
  if (downButton === 2 && dragged < 6) game.cancelSurvey();
  mode = null;
  downButton = -1;
};
canvas.addEventListener('pointerleave', () => {
  if (mode === null) cursor = null;
  world.setHover(null);
});
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
let lastDevice: Device = 'mouse';
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const { action, device } = wheelAction(e, cfg.camera.inputMode, lastDevice);
    lastDevice = device;
    if (e.ctrlKey) rig.zoom(e.deltaY * 0.012);
    else if (action === 'zoom') rig.zoom(e.deltaY * 0.0012);
    else if (action === 'orbit') rig.orbit(-(e.deltaX || 0) * 0.7, -e.deltaY * 0.7);
    else rig.pan(-e.deltaX, -e.deltaY);
    fade.poke();
  },
  { passive: false },
);

const held = new Set<string>();
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  const action = keyAction(e);
  if (action === 'weir') {
    // Space opens the weir, and again closes it and resets the canal.
    e.preventDefault();
    audio.start();
    game.toggleLock();
    return;
  }
  if (action === 'panel') {
    panel.toggle();
    return;
  }
  if (action === 'cancel') {
    if (!game.cancelSurvey()) panel.toggle(false);
    return;
  }
  if (action === 'undo' || action === 'redo') {
    if (action === 'redo') game.redo();
    else game.undo();
    fade.poke();
    return;
  }
  held.add(e.code);
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  rig.resize(window.innerWidth / window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

// Test hook for the end-to-end script. Drives the same Game the pointer does.
declare global {
  interface Window {
    __canalBoat?: {
      state: () => Record<string, unknown>;
      digRoute: (fraction?: number) => void;
      digStraight: () => void;
      survey: (x: number, z: number) => string;
      approve: () => boolean;
      toggleLock: () => string;
      undoAll: () => void;
      /** Run the game `n` times faster than real time, for the QA playthrough's waits. */
      setTimeScale: (n: number) => void;
      /** Where a map point, `lift` above the ground, is on screen in CSS pixels. Read-only. */
      toScreen: (
        x: number,
        z: number,
        lift?: number,
      ) => { x: number; y: number; onScreen: boolean };
      /** Map points a player would aim at: the canal end, dock, lock, village and route. */
      points: () => {
        end: Pt | null;
        dock: Pt;
        lock: Pt;
        village: Pt;
        route: Pt[];
        /** The village path's bridges, and how far along the canal from the lock each stands. */
        bridges: { at: Pt; s: number }[];
        /** The village path's centre line as it is now. */
        footpath: Pt[];
      };
    };
  }
}
/** Run a full survey, approve and dig cycle toward `target`, with the digging done at once. */
function surveyAndDig(target: Pt): boolean {
  const end = game.site.path.end as Pt;
  if (!game.beginSurvey(end)) return false;
  const plan = game.updateSurvey(target);
  if (!plan || !game.approveSurvey()) {
    game.cancelSurvey();
    return false;
  }
  for (
    let i = 0;
    i < 4000 &&
    (game.phase === 'clearing' || game.phase === 'digging' || game.phase === 'building');
    i++
  ) {
    game.update(0.1);
  }
  return true;
}

/** How many times faster than real time the game runs. Only the QA playthrough changes it. */
let timeScale = 1;

window.__canalBoat = {
  state: () => ({
    time: game.time,
    pathLength: game.site.path.length,
    phase: game.phase,
    lock: game.lockRun.water.state,
    wetCount: game.lockRun.water.wetCount,
    boatS: game.lockRun.boat.s,
    docked: game.lockRun.docked,
    connected: game.site.connectedToDock,
    flags: game.flags().length,
    piles: game.site.piles.length,
    bridges: game.site.footpath.bridges.length,
    previewBridges: game.surveyPathSketch?.bridges.length ?? 0,
    previewStretches: game.surveyPathSketch?.stretches.length ?? 0,
  }),
  digRoute: (fraction = 1) => {
    const route = game.site.map.route;
    const upTo = route.slice(0, Math.ceil(route.length * fraction));
    for (let i = 5; i < upTo.length; i += 6) surveyAndDig(upTo[i] as Pt);
    const last = upTo[upTo.length - 1] as Pt;
    if (fraction >= 1) surveyAndDig(game.site.dockPoint);
    else surveyAndDig(last);
  },
  digStraight: () => {
    surveyAndDig(game.site.dockPoint);
  },
  survey: (x, z) => {
    if (game.phase === 'idle') game.beginSurvey(game.site.path.end as Pt);
    return game.updateSurvey({ x, z })?.status ?? 'none';
  },
  approve: () => game.approveSurvey(),
  toggleLock: () => game.toggleLock(),
  undoAll: () => {
    while (game.undo());
  },
  setTimeScale: (n) => {
    timeScale = Math.min(16, Math.max(0.1, n));
  },
  toScreen: (x, z, lift = 0) => {
    const v = new THREE.Vector3(x, game.site.hm.surfaceAt(x, z) + lift, z).project(rig.camera);
    const r = canvas.getBoundingClientRect();
    const sx = r.left + ((v.x + 1) / 2) * r.width;
    const sy = r.top + ((1 - v.y) / 2) * r.height;
    const onScreen = v.z < 1 && sx >= r.left && sx <= r.right && sy >= r.top && sy <= r.bottom;
    return { x: sx, y: sy, onScreen };
  },
  points: () => ({
    end: game.site.path.end ?? null,
    dock: game.site.dockPoint,
    lock: game.site.map.lock.pos,
    village: game.site.map.village.center,
    route: game.site.map.route,
    bridges: game.site.footpath.bridges.map((b) => {
      const samples = game.site.path.samples;
      let s = 0;
      let prev = game.site.map.lock.pos;
      for (let i = 0; i <= b.i; i++) {
        const p = samples[i] as Pt;
        s += Math.hypot(p.x - prev.x, p.z - prev.z);
        prev = p;
      }
      return { at: b.at, s };
    }),
    footpath: game.site.footpath.points,
  }),
};

// Frame loop
const fpsEl = document.getElementById('fps') as HTMLElement;
const hint = document.getElementById('hint') as HTMLElement;
let last = performance.now();
let time = 0;
let frames = 0;
let fpsT = 0;
window.setTimeout(() => hint.classList.add('gone'), 9000);

function frame(now: number): void {
  const elapsed = (now - last) / 1000;
  last = now;
  // The game keeps real time at any frame rate: a slow frame runs several shorter game steps.
  const steps = frameSteps(elapsed * timeScale, MAX_STEP, MAX_FRAME * timeScale);
  // Camera and animations move by the same real time, in one go.
  const dt = steps.count * steps.dt;
  time += dt;

  const speed = 40 * dt * cfg.camera.panSpeed;
  if (held.has('ArrowLeft')) rig.move(-speed, 0);
  if (held.has('ArrowRight')) rig.move(speed, 0);
  if (held.has('ArrowUp')) rig.move(0, speed);
  if (held.has('ArrowDown')) rig.move(0, -speed);
  if (held.has('KeyQ')) rig.rotate(-1.4 * dt);
  if (held.has('KeyE')) rig.rotate(1.4 * dt);
  if (held.size > 0) fade.poke();

  for (let i = 0; i < steps.count; i++) game.update(steps.dt);
  if (
    (game.phase === 'clearing' || game.phase === 'digging' || game.phase === 'building') &&
    game.head
  ) {
    rig.follow(game.head);
  } else if (game.lockRun.water.state !== 'closed') {
    const s = game.lockRun.boat.s > 0.5 ? game.lockRun.boat.s : game.lockRun.frontDist;
    rig.follow(world.pointAt(s).pt);
  }
  rig.update(dt);
  const alpha = fade.update(dt, cfg.contours);
  world.update(dt, time, alpha);
  dust.update(dt);
  guide.update(guideStateFor(game, cursor), cfg, time);
  audio.setCanal(
    game.lockRun.water.state === 'filling',
    game.lockRun.water.state === 'full',
    game.lockRun.water.isOpen && game.lockRun.boat.s > 0 && game.lockRun.boat.alpha > 0.5,
  );
  sky.position.copy(rig.camera.position);
  renderer.render(scene, rig.camera);

  // Counts real frames over real time, even when frames are slower than the game step.
  frames++;
  fpsT += Math.max(0, elapsed);
  if (fpsT >= 0.5) {
    fpsEl.textContent = cfg.map.showFps ? `${Math.round(frames / fpsT)} fps` : '';
    frames = 0;
    fpsT = 0;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
