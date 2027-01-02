import * as THREE from 'three';
import { benchRequest } from './bench/request';
import { runBench } from './bench/page';
import { digRoute, surveyAndDig } from './core/autoDig';
import { ConfigStore, type Config } from './core/config';
import { ContourFade } from './core/contourFade';
import { Game } from './core/game';
import { Opening } from './core/opening';
import { GRID_N, type Pt } from './core/heightmap';
import { generateMap } from './core/mapgen';
import { AudioEngine } from './ui/audio';
import { keyAction } from './ui/keys';
import type { LoadingScreen } from './ui/loadingScreen';
import { wheelAction, type Device } from './ui/wheel';
import { TuningPanel } from './ui/panel';
import { TouchInput, type Screen } from './ui/touchInput';
import { UndoButton, undoLook } from './ui/undoButton';
import { CameraRig } from './view/cameraRig';
import { ComeDown, gameplayView } from './view/comeDown';
import { GlintFlight } from './view/glintFlight';
import { OpeningCamera } from './view/openingCamera';
import { Dust } from './view/dust';
import { Daylight } from './view/lighting';
import { ShadowPace } from './view/shadowPace';
import { createSky } from './view/sky';
import { endHeading, guideStateFor, reachHoldFor } from './view/guideState';
import { CanalEndRing, ringRest, type CanalEndLook } from './view/canalEnd';
import { endUsable, Press, pressedStill, ringPress, sealPress, type Pressable } from './ui/press';
import { WaxSeal, type SealLook } from './view/waxSeal';
import { SealImprint } from './view/sealImprint';
import { INK, SurveyGuide } from './view/surveyGuide';
import { TouchCamera } from './view/touchCamera';
import { warmUp } from './view/warmUp';
import { World } from './view/world';
import { frameSteps, MAX_FRAME, MAX_STEP } from './core/clock';

/** Set when the page is opened to measure frame times (`?bench`) instead of to play. */
const bench = benchRequest(window.location.search);
// The bench measures the device's own defaults, whatever settings this browser has saved.
const store = new ConfigStore(bench || typeof localStorage === 'undefined' ? null : localStorage);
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
scene.fog = new THREE.FogExp2(cfg.look.skyHorizon, cfg.look.fogDensity);
const sky = createSky();
scene.add(sky);
const daylight = new Daylight();
scene.add(...daylight.objects);
const shadowPace = new ShadowPace();
// The shadows are drawn only when `shadowPace` says so, and the scene's places are worked out
// once, before it looks.
renderer.shadowMap.autoUpdate = false;
scene.matrixWorldAutoUpdate = false;
canvas.addEventListener('webglcontextrestored', () => shadowPace.reset());
const sight = new THREE.Frustum();
const dust = new Dust();
scene.add(dust.points);

function applyLook(): void {
  daylight.apply(cfg.look);
  const haze = scene.fog as THREE.FogExp2;
  haze.color.set(cfg.look.skyHorizon);
  haze.density = cfg.look.fogDensity;
}
applyLook();
store.onChange(applyLook);

// Game, world and camera. These are rebuilt when the map is regenerated.
let game!: Game;
let world!: World;
let guide!: SurveyGuide;
let ring!: CanalEndRing;
let seal!: WaxSeal;
let imprint!: SealImprint;
/** Where the seal last lay, so that it can take its stamp there once approved. */
let sealed: SealLook | null = null;
let cursor: Pt | null = null;
let rig!: CameraRig;
let touchCamera!: TouchCamera;
let digAccum = 0;
/** The camera's one move down to the gameplay view after the opening, or null with none played. */
let comeDown: ComeDown | null = null;
/** The opening while it plays, or waits for the press that starts it; else null. */
let opening: {
  clock: Opening;
  film: OpeningCamera;
  glint: GlintFlight;
  started: boolean;
  ended: () => void;
} | null = null;

function build(): void {
  world?.dispose();
  guide?.dispose();
  ring?.dispose();
  seal?.dispose();
  imprint?.dispose();
  sealed = null;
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
      comeDown?.cancel();
      world.lock.setOpen(open);
      audio.weirGate(open);
      fade.poke();
      banner.classList.toggle('shown', false);
    },
    onBlocked: () => {
      world.lock.nudge();
      audio.blocked();
    },
    onSurveyStart: () => {
      audio.tap(620);
      fade.poke();
      comeDown?.start();
    },
    onSurveyCancel: () => audio.tap(330),
    onInvalid: () => audio.blocked(),
    onDigStart: () => {
      audio.tap(440);
      digAccum = 0;
      fade.poke();
    },
    onClearStart: ({ trees, flowers }) => {
      // Trees and flowers are cleared at the same moment, each with its own sound.
      if (trees > 0) audio.chop();
      if (flowers > 0) audio.rustle();
      fade.poke();
    },
    onBuildStart: () => audio.chisel(),
    onDigDone: () => audio.tap(760),
    onComplete: () => {
      audio.chime();
      banner.classList.add('shown');
      window.setTimeout(() => banner.classList.remove('shown'), 7000);
    },
  });
  world = new World(scene, game, cfg);
  guide = new SurveyGuide(game.site.hm, game.site.map.seed);
  scene.add(guide.group);
  ring = new CanalEndRing(game.site.hm, game.site.pound.level, ringLook);
  scene.add(ring.group);
  seal = new WaxSeal(sealLook);
  scene.add(seal.group);
  imprint = new SealImprint(game.site.hm, () => (sealed?.state === 'approved' ? sealed.at : null));
  scene.add(imprint.mesh);
  rig = new CameraRig(game.site.hm, cfg, window.innerWidth / window.innerHeight);
  rig.pose = gameplayView(map);
  comeDown = null;
  touchCamera = new TouchCamera(rig, () => canvas.getBoundingClientRect());
  warmUp(renderer, scene, rig.camera, game, cfg);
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
/** How far the mouse may move, in pixels, in a click that is not a drag. */
const CLICK_MOVE = 6;
/** The mouse was last seen over the canvas, at `lastX`, `lastY`. */
let pointing = false;

function setNdc(e: { clientX: number; clientY: number }): void {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}

function groundAt(e: { clientX: number; clientY: number }): Pt | null {
  setNdc(e);
  return rig.groundAt(ndc.x, ndc.y);
}

/** Where a pointer is on the canvas, in CSS pixels from its top left. */
function local(e: { clientX: number; clientY: number }): Screen {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

/** Where the canal end's ring rests, or null with no end. */
function ringAt(): THREE.Vector3 | null {
  const end = game.site.path.end;
  const heading = endHeading(game);
  if (!end || !heading) return null;
  const { hm, pound } = game.site;
  const y = ringRest(hm, pound.level, end, heading, cfg, game.phase === 'surveying');
  return new THREE.Vector3(end.x, y, end.z);
}

/** A map point at height `y` on screen, or null when it is not in view. */
function screenAt(x: number, y: number, z: number): Screen | null {
  const v = new THREE.Vector3(x, y, z).project(rig.camera);
  const r = canvas.getBoundingClientRect();
  if (v.z >= 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
  return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
}

/** Is the pointer on the ring, as far from the end as a click may be, at the ring's height? */
function mouseOnRing(s: Screen): boolean {
  const at = ringAt();
  if (!at) return false;
  const r = canvas.getBoundingClientRect();
  ndc.set((s.x / r.width) * 2 - 1, -(s.y / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, rig.camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -at.y);
  const hit = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  // While a survey is on, only the ring itself, so that short lines can still be placed.
  const reach =
    game.phase === 'surveying'
      ? (cfg.canal.width / 2 + 0.9) * cfg.survey.markerSize
      : cfg.survey.endSnap;
  return hit !== null && Math.hypot(hit.x - at.x, hit.z - at.z) <= reach;
}

/** How far the seal's middle is lifted from the ground it lies on. */
const SEAL_LIFT = 0.1;

/** Where the seal is on screen, or null when there is none in view. */
function sealOnScreen(): Screen | null {
  const at = game.sealPoint;
  return at && screenAt(at.x, game.site.hm.surfaceAt(at.x, at.z) + SEAL_LIFT, at.z);
}

/** Half the seal's width as it looks on screen now, in CSS pixels. */
function sealRadius(): number {
  const at = game.sealPoint;
  const middle = sealOnScreen();
  if (!at || !middle) return 0;
  const half = cfg.survey.sealSize / 2;
  const y = game.site.hm.surfaceAt(at.x, at.z) + SEAL_LIFT;
  const right = new THREE.Vector3().setFromMatrixColumn(rig.camera.matrixWorld, 0);
  const edge = screenAt(at.x + right.x * half, y + right.y * half, at.z + right.z * half);
  return edge ? Math.hypot(edge.x - middle.x, edge.y - middle.y) : 0;
}

const away = (a: Screen | null, b: Screen): number =>
  a ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity;

// The mouse's press on the ring or the seal. It takes no other action until the button is released.
const press = new Press();
let mousePress = false;
let overRing = false;
const ringTarget = ringPress(
  () => game,
  (s) => mouseOnRing(s),
);
const onSeal = (s: Screen): boolean => away(sealOnScreen(), s) <= sealRadius();
const sealTarget = sealPress(() => game, onSeal);
const abandonPress = (): void => {
  press.abandon();
  touch.abandonPress();
};

/** A click in the same spot as the placed line presses the seal, until the pointer slides off. */
function sameSpotPress(down: Screen): Pressable {
  const reach = sealRadius();
  return sealPress(
    () => game,
    (s) => away(down, s) <= reach,
  );
}

/** Where the mouse placed the line as the camera moved, and its seal, which has moved on since. */
let placedMoving: { seal: Pt; down: Screen } | null = null;
/** Is this click where the mouse last was as it placed the line, before the land moved under it? */
const stillThere = (s: Screen): boolean =>
  placedMoving !== null &&
  placedMoving.seal === game.sealPoint &&
  away(placedMoving.down, s) <= cfg.survey.tapMove;

/** Of the ring and the seal under the pointer, press the one whose middle is nearer. */
function pressAt(s: Screen): boolean {
  const ringAway = (() => {
    const at = ringAt();
    return away(at && screenAt(at.x, at.y, at.z), s);
  })();
  const first = onSeal(s) && away(sealOnScreen(), s) < ringAway ? sealTarget : ringTarget;
  const second = first === sealTarget ? ringTarget : sealTarget;
  return [first, second].some((target) =>
    press.start(
      comeDown?.moving && target.on(s) ? pressedStill(target, s, cfg.survey.tapMove) : target,
      s,
    ),
  );
}

function sealLook(): SealLook | null {
  const at = game.sealPoint;
  if (at) {
    const y = game.site.hm.surfaceAt(at.x, at.z) + SEAL_LIFT;
    const held = press.held === 'seal' || touch.pressing === 'seal';
    sealed = { at, y, state: held ? 'held' : 'blank' };
  } else if (sealed && game.phase !== 'idle' && game.phase !== 'surveying') {
    // Approved: it stays where it lay, takes its stamp and fades.
    sealed = { ...sealed, state: 'approved' };
  } else sealed = null;
  return sealed;
}

function ringLook(): CanalEndLook | null {
  const end = game.site.path.end;
  const heading = endHeading(game);
  if (!end || !heading) return null;
  return {
    at: end,
    heading,
    shown: endUsable(game) && (opening?.clock.ring ?? true),
    fadeIn: opening ? cfg.opening.ringFade : undefined,
    held: press.held === 'ring' || touch.pressing === 'ring',
    surveying: game.phase === 'surveying',
    hot: overRing,
    fading: seal.lingering,
    revision: game.site.revision,
  };
}

/** The player moves the camera themselves, so it no longer comes down by itself. */
function takeCamera(): void {
  // What is under way is already being followed, so a pan breaks that off as usual.
  if (comeDown?.cancel()) rig.track(game.focus);
}

// Touch: one finger plans while the canal end is held and otherwise pans; two move the camera.
const touch = new TouchInput(() => game, cfg, {
  ground: (s) => touchCamera.ground(s),
  screen: (p) => screenAt(p.x, game.site.hm.surfaceAt(p.x, p.z), p.z),
  ring: () => {
    const at = ringAt();
    return at && screenAt(at.x, at.y, at.z);
  },
  seal: sealOnScreen,
  hitsLockOrBoat: (s) => {
    const r = canvas.getBoundingClientRect();
    ndc.set((s.x / r.width) * 2 - 1, -(s.y / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, rig.camera);
    return world.hitsLockOrBoat(raycaster);
  },
  drag: (from, to) => {
    takeCamera();
    touchCamera.drag(from, to);
  },
  twoFinger: (pa, pb, na, nb, panning) => {
    takeCamera();
    touchCamera.twoFinger(pa, pb, na, nb, panning);
  },
  cameraMoving: () => comeDown?.moving ?? false,
  poke: () => fade.poke(),
});
const seconds = (e: Event): number => e.timeStamp / 1000;

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  audio.start();
  canvas.setPointerCapture(e.pointerId);
  if (e.pointerType === 'touch') {
    touch.down(e.pointerId, local(e), seconds(e));
    return;
  }
  if (e.button === 2) touch.abandonPress();
  lastX = lastPokeX = e.clientX;
  lastY = lastPokeY = e.clientY;
  pointing = true;
  downButton = e.button;
  dragged = 0;
  if (e.button === 2 || e.button === 1 || (e.button === 0 && (e.altKey || e.ctrlKey))) {
    mode = e.button === 1 || e.shiftKey ? 'pan' : 'orbit';
    fade.poke();
    return;
  }
  if (e.button !== 0) return;
  // A press on the ring or the seal: nothing happens until it is let go there.
  if (pressAt(local(e))) {
    mousePress = true;
    return;
  }
  setNdc(e);
  raycaster.setFromCamera(ndc, rig.camera);
  if (world.hitsLockOrBoat(raycaster)) {
    game.toggleLock();
    return;
  }
  const g = groundAt(e);
  if (!g) return;
  if (game.phase === 'surveying') {
    // A click places the line; in the same spot again, it presses the seal.
    const down = local(e);
    if (stillThere(down) || game.sameSpot(g, cfg.survey.sealSize / 2))
      mousePress = press.start(sameSpotPress(down), down);
    else {
      game.placeSurveyAt(g);
      const seal = game.sealPoint;
      placedMoving = comeDown?.moving && seal ? { seal, down } : null;
    }
  } else if (game.blocked) {
    game.events.onBlocked?.();
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') {
    touch.move(e.pointerId, local(e), seconds(e));
    return;
  }
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  dragged += Math.abs(dx) + Math.abs(dy);
  if (mousePress) {
    // A right button pressed during the press gives it up.
    if (e.buttons & 2) press.abandon();
    else press.move(local(e));
  } else if (mode) {
    // A right click that only cancels the survey may shake a little.
    if (dragged >= CLICK_MOVE) takeCamera();
    if (mode === 'orbit') rig.orbit(dx, dy);
    else rig.pan(dx, dy);
    fade.poke();
  } else {
    if (Math.hypot(e.clientX - lastPokeX, e.clientY - lastPokeY) > 24) {
      lastPokeX = e.clientX;
      lastPokeY = e.clientY;
      fade.poke();
    }
    pointAt(e);
  }
});
/** The mouse is over the canvas at `e`: aim the line there, and light up what is under it. */
function pointAt(e: { clientX: number; clientY: number }): void {
  pointing = true;
  setNdc(e);
  raycaster.setFromCamera(ndc, rig.camera);
  cursor = groundAt(e);
  // A placed line stays where it was put.
  if (cursor && game.phase === 'surveying' && !game.sealPoint) game.updateSurvey(cursor);
  overRing = endUsable(game) && mouseOnRing(local(e));
  const over = world.pick(raycaster);
  world.setHover(over);
  canvas.style.cursor = over === 'lock' || overRing ? 'pointer' : 'crosshair';
}
/** The camera moved by itself: what is under a still cursor or finger has changed (opening AC-22). */
function aimAgain(): void {
  if (touch.held) touch.reaim();
  else if (pointing && !mousePress && !mode) pointAt({ clientX: lastX, clientY: lastY });
}
const endDrag = (): void => {
  // A right click that did not drag cancels the survey.
  if (downButton === 2 && dragged < CLICK_MOVE) game.cancelSurvey();
  mode = null;
  downButton = -1;
};
canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'touch') return;
  if (mode === null) cursor = null;
  pointing = false;
  overRing = false;
  world.setHover(null);
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') {
    touch.up(e.pointerId, local(e), seconds(e));
    return;
  }
  if (mousePress && e.button === 0) {
    mousePress = false;
    // A survey just started aims at the cursor straight away.
    if (press.release(local(e)) && game.phase === 'surveying') {
      const g = groundAt(e);
      if (g) game.updateSurvey(g);
    }
  }
  endDrag();
});
canvas.addEventListener('pointercancel', (e) => {
  if (e.pointerType === 'touch') touch.cancel(e.pointerId);
  else {
    press.abandon();
    mousePress = false;
    endDrag();
  }
});
canvas.addEventListener('lostpointercapture', (e) => {
  // After an ordinary release there is nothing left to give up.
  if (e.pointerType === 'touch') touch.cancel(e.pointerId);
  else {
    press.abandon();
    mousePress = false;
  }
});
window.addEventListener('blur', abandonPress);
document.addEventListener('visibilitychange', abandonPress);
let lastDevice: Device = 'mouse';
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const { action, device } = wheelAction(e, cfg.camera.inputMode, lastDevice);
    lastDevice = device;
    takeCamera();
    if (e.ctrlKey) rig.zoom(e.deltaY * 0.012);
    else if (action === 'zoom') rig.zoom(e.deltaY * 0.0012);
    else if (action === 'orbit') rig.orbit(-(e.deltaX || 0) * 0.7, -e.deltaY * 0.7);
    else rig.pan(-e.deltaX, -e.deltaY);
    fade.poke();
  },
  { passive: false },
);

// The undo button: a click is a press of Z, with the low cancel tap (undo-redo AC-11). Cancelling
// a survey makes that tap already, and a blocked undo nudges the lock under it.
const undoButton = new UndoButton(
  document.body,
  { ink: `#${INK.valid.getHexString()}`, paper: `#${INK.parchment.getHexString()}` },
  () => {
    audio.start();
    if (game.phase !== 'surveying') audio.tap(330);
    game.undo();
    fade.poke();
  },
);

const held = new Set<string>();
/** The keys that move the camera while they are held. */
const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyQ', 'KeyE'];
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
    // Esc during a press gives up the press only.
    if (press.held || touch.pressing) abandonPress();
    else if (!game.cancelSurvey()) panel.toggle(false);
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
      /** Where the canal end's ring rests on screen, in CSS pixels. Read-only. */
      ringOnScreen: () => { x: number; y: number } | null;
      /** Where the wax seal is on screen, or null when there is none. Read-only. */
      sealOnScreen: () => { x: number; y: number } | null;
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
        footpath: readonly Pt[];
        /** The old lines re-routes left behind, which show as scars. */
        scars: (readonly Pt[])[];
      };
    };
  }
}
/** How many times faster than real time the game runs. Only the QA playthrough changes it. */
let timeScale = 1;

window.__canalBoat = {
  state: () => ({
    time: game.time,
    pathLength: game.site.path.length,
    phase: game.phase,
    /** Seconds into the opening, or null when it is over or never played. */
    opening: opening?.clock.time ?? null,
    lock: game.lockRun.water.state,
    wetCount: game.lockRun.water.wetCount,
    boatS: game.lockRun.boat.s,
    rudder: game.lockRun.rudder,
    dockS: game.lockRun.dockDist,
    docked: game.lockRun.docked,
    connected: game.site.connectedToDock,
    flags: game.flags().length,
    bridges: game.site.footpath.bridges.length,
    previewBridges: game.surveyPathSketch?.bridges.length ?? 0,
    previewStretches: game.surveyPathSketch?.stretches.length ?? 0,
    markedTrees: game.surveyClearing.marked.trees.size,
    markedFlowers: game.surveyClearing.marked.flowers.size,
    undoButton: undoButton.state,
    undoOpacity: undoButton.opacity,
    touchHeld: touch.held,
    ringDown: ring.down,
    seal: game.sealPoint !== null,
    /** Where the line being laid out ends, or null with none. */
    surveyEnd: game.survey?.points.at(-1) ?? null,
    touchAimed: touch.aimed,
    camera: { distance: rig.distance, azimuth: rig.azimuth, x: rig.target.x, z: rig.target.z },
    /** The camera is coming down to the gameplay view by itself. */
    comingDown: comeDown?.moving ?? false,
  }),
  digRoute: (fraction = 1) => digRoute(game, fraction),
  digStraight: () => {
    surveyAndDig(game, game.site.dockPoint);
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
  ringOnScreen: () => {
    const at = ringAt();
    const s = at && screenAt(at.x, at.y, at.z);
    const r = canvas.getBoundingClientRect();
    return s && { x: s.x + r.left, y: s.y + r.top };
  },
  sealOnScreen: () => {
    const s = sealOnScreen();
    const r = canvas.getBoundingClientRect();
    return s && { x: s.x + r.left, y: s.y + r.top };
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
    scars: game.site.footpath.stretches.filter((s) => s.kind === 'old').map((s) => s.points),
  }),
};

// Frame loop
const fpsEl = document.getElementById('fps') as HTMLElement;
let last = 0;
let time = 0;
let frames = 0;
let fpsT = 0;
/** Move the opening on, with the camera and the boat where it has them. False with none to play. */
function playOpening(dt: number): boolean {
  if (!opening) return false;
  const { clock, film, glint, started, ended } = opening;
  if (started) clock.update(dt);
  const { done } = clock;
  const { eye, look } = film.shotAt(clock.time, rig.camera.aspect, clock.skipped);
  world.staged = done ? null : clock.boat;
  if (done) {
    // The player has the camera from just where it stands.
    rig.takeOver(eye, look);
    glint.dispose();
    opening = null;
    comeDown = new ComeDown(rig, gameplayView(game.site.map), cfg);
    ended();
  } else rig.standAt(eye, look);
  return true;
}

/** Hold the opening at its first moment until the player presses to start. */
function prepareOpening(loading: LoadingScreen): void {
  const film = new OpeningCamera(game.site.map, cfg);
  const clock = new Opening(cfg, () => film.stage(rig.camera.aspect), {
    onBump: () => audio.bump(),
  });
  const glint = new GlintFlight(game.site, cfg, () => clock.glint);
  scene.add(glint.group);
  // Made ready now, so that the film doesn't stop for it.
  renderer.compile(scene, rig.camera);
  opening = { clock, film, glint, started: false, ended: () => loading.open() };
}

/** Move everything on by `elapsed` real seconds, and draw it unless `draw` is false. */
function advance(elapsed: number, draw = true): void {
  // The game keeps real time at any frame rate: a slow frame runs several shorter game steps.
  const steps = frameSteps(elapsed * timeScale, MAX_STEP, MAX_FRAME * timeScale);
  // Camera and animations move by the same real time, in one go.
  const dt = steps.count * steps.dt;
  time += dt;

  const speed = 40 * dt * cfg.camera.panSpeed;
  if (MOVE_KEYS.some((key) => held.has(key))) takeCamera();
  if (held.has('ArrowLeft')) rig.move(-speed, 0);
  if (held.has('ArrowRight')) rig.move(speed, 0);
  if (held.has('ArrowUp')) rig.move(0, speed);
  if (held.has('ArrowDown')) rig.move(0, -speed);
  if (held.has('KeyQ')) rig.rotate(-1.4 * dt);
  if (held.has('KeyE')) rig.rotate(1.4 * dt);
  if (held.size > 0) fade.poke();

  for (let i = 0; i < steps.count; i++) game.update(steps.dt);
  // The camera follows whatever is under way, the work on a line or the boat and the water, from
  // when it starts until it is over.
  if (comeDown?.update(dt)) aimAgain();
  else if (!playOpening(dt)) {
    rig.track(game.focus);
    rig.update(dt);
  }
  const guideState = guideStateFor(game, cursor, touch);
  // The end floats above the ground, so the ring, not the ground under the cursor, is hovered.
  guideState.endHot = overRing && game.phase === 'idle' && endUsable(game);
  // While the end is held on touch, the land the line can reach is washed in parchment.
  world.reach.hold = reachHoldFor(guideState, touch);
  const alpha = fade.update(dt, cfg.contours);
  // The seal first: the survey's overlay fades as its wax goes.
  seal.update({ dt, time, gameTime: game.time, cfg, contourAlpha: alpha });
  guideState.linger = seal.lingering;
  world.reach.linger = seal.lingering;
  const { camera } = rig;
  camera.updateMatrixWorld();
  sight.setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  world.update(dt, time, alpha, camera.position, sight);
  dust.update(dt);
  // No stake stands on the seal's print.
  if (sealed?.state === 'approved') {
    const { at } = sealed;
    const r = cfg.survey.sealSize / 2;
    guideState.flags = guideState.flags.filter((f) => Math.hypot(f.x - at.x, f.z - at.z) >= r);
  }
  guide.update(guideState, cfg, time);
  ring.update({ dt, time, gameTime: game.time, cfg, contourAlpha: alpha });
  opening?.glint.update({ dt, time, gameTime: game.time, cfg, contourAlpha: alpha });
  imprint.update({ dt, time, gameTime: game.time, cfg, contourAlpha: alpha });
  undoButton.update(Math.min(Math.max(0, elapsed), MAX_FRAME), undoLook(game), cfg);
  // The opening has no sound but the thud until play begins.
  audio.setAmbience(!opening);
  audio.setCanal(
    game.lockRun.water.state === 'filling',
    game.lockRun.water.state === 'full',
    game.lockRun.water.isOpen && game.lockRun.boat.moving && game.lockRun.boat.alpha > 0.5,
  );
  sky.position.copy(rig.camera.position);
  if (!draw) return;
  scene.updateMatrixWorld();
  if (shadowPace.due(scene, daylight.sun, sight)) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
}

function frame(now: number): void {
  const elapsed = (now - last) / 1000;
  last = now;
  advance(elapsed);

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

/** Start playing, under the loading screen until the world has been drawn. */
export function run(loading: LoadingScreen): void {
  if (bench) {
    loading.open();
    loading.fade(0);
    void runBench(bench, { game, rig, cfg, fade, frame: advance }, renderer, () => [
      { name: 'game', on: game, key: 'update' },
      ...world.parts,
      { name: 'shadow check', on: shadowPace, key: 'due' },
      { name: 'Three.js render', on: renderer, key: 'render' },
    ]);
    return;
  }
  if (cfg.opening.play) prepareOpening(loading);
  requestAnimationFrame((now) => {
    last = now;
    frame(now);
    // By the next frame the browser has shown the world just drawn.
    requestAnimationFrame(() => {
      const playing = opening;
      if (!playing) {
        loading.open();
        loading.fade(cfg.look.loadingFade);
        return;
      }
      loading.waitForStart({
        begin: () => audio.start(),
        play: () => {
          playing.started = true;
          loading.fade(cfg.look.loadingFade);
        },
        wake: () => audio.start(),
        skip: () => playing.clock.skip(),
      });
    });
  });
}
