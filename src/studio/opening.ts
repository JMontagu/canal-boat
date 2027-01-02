import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import { Game } from '../core/game';
import { generateMap } from '../core/mapgen';
import { openingBeats } from '../core/opening';
import { StartMenu } from '../ui/startMenu';
import { CanalEndRing } from '../view/canalEnd';
import { Glint, GlintPath, type GlintLook } from '../view/glint';
import { GoalMarker } from '../view/goal';
import { InkTrail } from '../view/inkTrail';
import { OpeningCamera } from '../view/openingCamera';
import type { Frame } from '../view/view';
import { World } from '../view/world';
import type { StudioCamera } from './stage';
import type { StudioScene } from './subjects';

const nowhere = (id: string, title: string): StudioCamera => ({ id, title, place: () => {} });

/** How the menu is shown: whether it is pressed, and how far the wax has gone into the page. */
interface MenuState {
  pressed: boolean;
  hovered?: boolean;
  focused?: boolean;
  sunk: number;
}
const REST: MenuState = { pressed: false, sunk: 0 };
const HOVERED: MenuState = { ...REST, hovered: true };
const FOCUSED: MenuState = { ...REST, focused: true };
const HELD: MenuState = { pressed: true, sunk: 0 };
const GOING: MenuState = { pressed: true, sunk: 0.55 };
const LEFT: MenuState = { pressed: true, sunk: 1 };
const laptop = (at: MenuState) => ({ w: 1280, h: 800, ...at });
const phone = (at: MenuState) => ({ w: 390, h: 844, ...at });
const close = (at: MenuState) => ({ w: 370, h: 270, ...at });

/** Each picture of the menu: the screens in it, as wide and high as they are, and how it is. */
const MENUS: ReadonlyArray<{
  title: string;
  screens: ReadonlyArray<MenuState & { w: number; h: number }>;
}> = [
  { title: 'Laptop, at rest', screens: [laptop(REST)] },
  { title: 'Laptop, released: the print left', screens: [laptop(LEFT)] },
  { title: 'Phone: at rest, and released', screens: [phone(REST), phone(LEFT)] },
  { title: 'Close to, at rest', screens: [close(REST)] },
  { title: 'Under a mouse, and with keyboard focus', screens: [close(HOVERED), close(FOCUSED)] },
  { title: 'Held down', screens: [close(HELD)] },
  { title: 'Released: the wax going', screens: [close(GOING)] },
  { title: 'The print left in the page', screens: [close(LEFT)] },
];

/** The start menu is drawn on the page, over nothing but a sheet of parchment. */
export function menuScene(): StudioScene {
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10),
    new THREE.MeshBasicMaterial({ color: '#f1e4c2' }),
  );
  return {
    group: sheet,
    views: [],
    focus: { center: new THREE.Vector3(), radius: 4 },
    cameras: MENUS.map((m, i) => nowhere(`menu-${i}`, m.title)),
  };
}

/** The pages themselves, shrunk to fit the tile. Off the sheet, one that can be pressed. */
export function menuOverlay(layer: HTMLElement, tile: number): void {
  const page = (w: string, h: string, scale: number): HTMLElement => {
    const frame = document.createElement('div');
    frame.style.cssText =
      `position:relative;width:${w};height:${h};flex:none;display:grid;place-items:center;` +
      `zoom:${scale};background:#f1e4c2;color:#2b2015;font-family:Georgia,'Times New Roman',serif;` +
      'outline:1px solid #9a927f;touch-action:none';
    layer.append(frame);
    return frame;
  };
  layer.style.display = 'flex';
  layer.style.justifyContent = 'center';
  layer.style.alignItems = 'center';
  layer.style.gap = '24px';
  layer.style.background = '#cfcabb';
  if (tile < 0) {
    layer.style.pointerEvents = 'auto';
    const whole = page('100%', '100%', 1);
    let menu = new StartMenu(whole);
    let down = false;
    window.addEventListener('pointerdown', (e) => {
      down = menu.over(e.clientX, e.clientY);
      menu.pressed = down;
    });
    window.addEventListener('pointermove', (e) => {
      const over = menu.over(e.clientX, e.clientY);
      menu.hovered = over && e.pointerType === 'mouse';
      if (down) menu.pressed = over;
    });
    window.addEventListener('pointerup', (e) => {
      if (down && menu.over(e.clientX, e.clientY)) {
        menu.release();
        // Put it back, to be tried again.
        window.setTimeout(() => {
          menu.el.remove();
          menu = new StartMenu(whole);
        }, 1800);
      } else menu.pressed = false;
      down = false;
    });
    return;
  }
  const { screens } = MENUS[tile]!;
  const wide = screens.reduce((sum, s) => sum + s.w, 24 * (screens.length + 1));
  const high = Math.max(...screens.map((s) => s.h)) + 70;
  const scale = Math.min(layer.clientWidth / wide, layer.clientHeight / high, 1.15);
  for (const s of screens) {
    const menu = new StartMenu(page(`${s.w}px`, `${s.h}px`, scale));
    menu.pressed = s.pressed;
    menu.hovered = s.hovered ?? false;
    menu.focused = s.focused ?? false;
    menu.sunk = s.sunk;
  }
}

const LAPTOP = 16 / 10;
const PHONE = 390 / 844;

/** The moments shown: how far through the opening, in whose picture, and with how many sparks. */
const MOMENTS: ReadonlyArray<{
  id: string;
  title: string;
  aspect: number;
  /** Parts of the glint's flight to show at once. */
  flown: readonly number[];
  /** How far the ring has faded in. */
  ring?: number;
  /** Look closer, at the canal's end. */
  close?: boolean;
}> = [
  { id: 'leaves', title: 'It leaves the light (0.3 s)', aspect: LAPTOP, flown: [0.15] },
  { id: 'over', title: 'Over the hill (0.9 s)', aspect: LAPTOP, flown: [0.45] },
  { id: 'inking', title: 'Inking the ground (1.7 s)', aspect: LAPTOP, flown: [0.86] },
  {
    id: 'way',
    title: 'Its whole way, every 0.1 s',
    aspect: LAPTOP,
    flown: Array.from({ length: 21 }, (_, i) => i / 20),
  },
  {
    id: 'way-phone',
    title: 'Its whole way, on an upright phone',
    aspect: PHONE,
    flown: Array.from({ length: 21 }, (_, i) => i / 20),
  },
  { id: 'near', title: 'The ink, closer', aspect: LAPTOP, flown: [0.9], close: true },
  { id: 'lands', title: 'Landed: the ring fades in', aspect: LAPTOP, flown: [1], ring: 0.3 },
  { id: 'lit', title: 'The ring lit, the ink gone', aspect: LAPTOP, flown: [1], ring: 1 },
];

/** The glint's flight on the game's own map, from the opening's closing view. */
export function glintScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const map = generateMap(cfg.map.seed);
  const game = new Game(map, cfg);
  const scene = new THREE.Scene();
  const world = new World(scene, game, cfg);
  const light = new GoalMarker();
  const path = new GlintPath(map, cfg);
  const film = new OpeningCamera(map, cfg);
  const { up } = openingBeats(cfg.opening);
  const end = map.stub[map.stub.length - 1]!;
  const { glintTime, ringFade } = cfg.opening;

  // Off the sheet it plays over and over; on it, each camera sets its own moment.
  let sparks: GlintLook[] = [];
  let lit = 0;
  const glints = Array.from({ length: 21 }, (_, i) => new Glint(() => sparks[i] ?? null));
  const ink = new InkTrail(game.site.hm, () => ({
    end,
    heading: map.lock.dir,
    drawn: Math.max(0, ...sparks.map((s) => path.inked(s.flown))),
    shown: 1 - lit,
  }));
  const ring = new CanalEndRing(game.site.hm, game.site.pound.level, () => ({
    at: end,
    heading: map.lock.dir,
    shown: lit > 0,
    held: false,
    surveying: false,
    hot: false,
    revision: game.site.revision,
  }));
  scene.add(light.group, ink.mesh, ring.group, ...glints.map((g) => g.mesh));
  const { dock } = map;
  const draw = (f: Frame): void => {
    ring.amount = lit;
    for (const v of [...glints, ink, ring]) v.update(f);
    light.update(
      { ...dock.pos, y: game.site.hm.surfaceAt(dock.pos.x, dock.pos.z) },
      false,
      false,
      f.time,
    );
  };
  const still = (time: number): Frame => ({ dt: 0, time, gameTime: 0, cfg, contourAlpha: 0 });
  const everywhere = new THREE.Frustum(
    ...Array.from({ length: 6 }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6)),
  );
  const closing = film.shotAt(up, LAPTOP);
  const look = (camera: THREE.PerspectiveCamera, aspect: number): void => {
    const shot = film.shotAt(up, aspect);
    camera.position.copy(shot.eye);
    camera.lookAt(shot.eye.clone().add(shot.look));
  };
  return {
    group: scene,
    views: [
      {
        update: (f) => {
          const t = f.time % (glintTime + ringFade + 1.5);
          const flown = Math.min(1, t / glintTime);
          const gone = Math.min(1, Math.max(0, (t - glintTime) / (ringFade * 0.4)));
          lit = Math.min(1, Math.max(0, (t - glintTime) / ringFade));
          sparks = [{ path, flown, gone }];
          world.update(f.dt, f.time, 0, closing.eye, everywhere);
          draw(f);
        },
      },
    ],
    focus: { center: new THREE.Vector3(end.x, map.H, end.z), radius: 30 },
    outdoors: 'own-land',
    cameras: MOMENTS.map(({ id, title, aspect, flown, ring: faded = 0, close }) => ({
      id,
      title,
      place: (camera) => {
        lit = faded;
        sparks = flown.map((u) => ({ path, flown: u, gone: Math.min(1, faded / 0.4) }));
        draw(still(0.05));
        look(camera, aspect);
        if (close) camera.position.lerp(new THREE.Vector3(end.x, map.H, end.z), 0.62);
      },
    })),
  };
}

/** Mark off what an upright phone shows, in the tile that stands for one. */
export function glintOverlay(layer: HTMLElement, tile: number): void {
  if (MOMENTS[tile]?.aspect !== PHONE) return;
  const shown = (layer.clientHeight * PHONE) / 2;
  for (const side of ['left', 'right']) {
    const bar = document.createElement('div');
    bar.style.cssText = `position:absolute;top:0;bottom:0;${side}:0;width:calc(50% - ${shown}px);background:#cfcabb`;
    layer.append(bar);
  }
}
