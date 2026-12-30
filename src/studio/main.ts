import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import type { Frame, View } from '../view/view';
import { waterRipple } from '../view/waterRipple';
import { CAMERAS, Stage } from './stage';
import { paintedLight } from '../view/sunlit';
import { subject, SUBJECTS, type StudioScene, type StudioSubject } from './subjects';

/**
 * The look-dev studio (studio.html, dev server only): one entity at a time on checkered ground,
 * drawn by the game's own view code under the game's light.
 *
 *   studio.html                         a list of subjects
 *   studio.html?subject=trees           one subject, to orbit round (drag, wheel)
 *   studio.html?subject=trees&sheet     a contact sheet: every studio camera at once, for review
 *   studio.html?subject=water&video=<camera id>   one camera, moved on only by `__studioStep`
 *
 * Any of the `TUNABLE` look settings can be given in the address, such as `&waterRipple=0`.
 *
 * `npm run studio:sheet` saves the contact sheets as images.
 */

declare global {
  interface Window {
    /** Set once the subject has been drawn, so a script can take its picture. */
    __studioReady?: boolean;
    /** Every subject's id, for the script that saves the sheets. */
    __studioSubjects?: string[];
    /** Move the video on by `dt` seconds and draw it, so a recording steps evenly. */
    __studioStep?: (dt: number) => void;
  }
}

/** Look settings that can be tried out from the address. */
const TUNABLE = ['waterRipple', 'waterRippleSize', 'waterRippleSpeed'] as const;
const params = new URLSearchParams(location.search);
const ui = document.getElementById('ui') as HTMLElement;
const chosen = subject(params.get('subject') ?? '');
window.__studioSubjects = SUBJECTS.map((s) => s.id);

const el = (tag: string, cls: string, html = ''): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  e.innerHTML = html;
  return e;
};

if (!chosen) {
  const list = SUBJECTS.map(
    (s) =>
      `<li><b>${s.title}</b>: <a href="?subject=${s.id}">orbit</a> · <a href="?subject=${s.id}&sheet">contact sheet</a><br><span class="muted">${s.notes}</span></li>`,
  ).join('');
  const card = el(
    'div',
    'card',
    `<h1>Look-dev studio</h1><p class="muted">Each entity on checkered ground (one square is one unit), under the game's light.</p><ul>${list}</ul>`,
  );
  card.style.cssText = 'left:24px;top:24px;right:24px;pointer-events:auto';
  ui.append(card);
} else {
  run(chosen, params.has('sheet'));
}

function run(s: StudioSubject, sheet: boolean): void {
  const still = sheet || params.has('video');
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: still });
  renderer.setPixelRatio(still ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.body.prepend(renderer.domElement);
  const stage = new Stage();
  const scene: StudioScene = s.build();
  stage.show(scene);
  // Cloud shade falls only on subjects shown outdoors.
  const cfg = cloneConfig(DEFAULT_CONFIG);
  if (!scene.outdoors) cfg.look.cloudShade = 0;
  for (const key of TUNABLE) if (params.has(key)) cfg.look[key] = Number(params.get(key));
  // Moved on once a frame, however many stretches of water the scene has.
  const ripples: View = { update: ({ dt, cfg }) => waterRipple.update(dt, cfg.look) };
  scene.views.unshift(paintedLight, ripples);
  const frame = (dt: number, time: number): Frame => ({
    dt,
    time,
    gameTime: time,
    cfg,
    contourAlpha: 0,
  });
  for (const v of scene.views) v.update(frame(0, 0));
  const video = params.get('video');
  if (video !== null) runVideo(renderer, stage, scene, frame, video);
  else if (sheet) runSheet(renderer, stage, s, scene);
  else runOrbit(renderer, stage, s, scene, frame);
}

/** Every studio camera at once, in a grid, with a card saying what is shown. */
function runSheet(
  renderer: THREE.WebGLRenderer,
  stage: Stage,
  s: StudioSubject,
  scene: StudioScene,
): void {
  const cameras = scene.cameras ?? CAMERAS;
  const cols = 3;
  const rows = Math.ceil((cameras.length + 1) / cols);
  const W = window.innerWidth;
  const H = window.innerHeight;
  renderer.setSize(W, H);
  renderer.setScissorTest(true);
  const tw = Math.floor(W / cols);
  const th = Math.floor(H / rows);
  const tile = (i: number): { x: number; y: number } => ({
    x: (i % cols) * tw,
    y: Math.floor(i / cols) * th,
  });
  cameras.forEach((c, i) => {
    const { x, y } = tile(i);
    if (s.overlay) {
      const layer = el('div', 'layer');
      layer.style.cssText = `left:${x}px;top:${y}px;width:${tw}px;height:${th}px`;
      ui.append(layer);
      s.overlay(layer, i);
    }
    const label = el('div', 'label', c.title);
    label.style.cssText = `left:${x}px;top:${y}px`;
    ui.append(label);
  });
  const info = tile(cameras.length);
  const card = el(
    'div',
    'card',
    `<h1>${s.title}</h1><p>${s.notes}</p><p class="muted">Studio subject <code>${s.id}</code>. One ground square is one world unit. The game's daylight, shadows and tone mapping.</p>`,
  );
  card.style.cssText = `left:${info.x}px;top:${info.y}px;width:${tw}px;height:${th}px`;
  ui.append(card);
  stage.camera.aspect = tw / th;
  stage.camera.updateProjectionMatrix();
  // Draw a few frames, so shadows and textures have settled, then say it is ready.
  let frames = 0;
  const draw = (): void => {
    cameras.forEach((c, i) => {
      const { x, y } = tile(i);
      const gy = H - y - th;
      renderer.setViewport(x, gy, tw, th);
      renderer.setScissor(x, gy, tw, th);
      c.place(stage.camera, scene.focus);
      stage.render(renderer);
    });
    if (++frames < 3) requestAnimationFrame(draw);
    else window.__studioReady = true;
  };
  draw();
}

/** One camera filling the window, standing still until it is stepped. */
function runVideo(
  renderer: THREE.WebGLRenderer,
  stage: Stage,
  scene: StudioScene,
  frame: (dt: number, time: number) => Frame,
  id: string,
): void {
  const cameras = scene.cameras ?? CAMERAS;
  const camera = cameras.find((c) => c.id === id) ?? cameras[0];
  renderer.setSize(window.innerWidth, window.innerHeight);
  stage.camera.aspect = window.innerWidth / window.innerHeight;
  stage.camera.updateProjectionMatrix();
  camera?.place(stage.camera, scene.focus);
  let time = 0;
  window.__studioStep = (dt) => {
    time += dt;
    for (const v of scene.views) v.update(frame(dt, time));
    stage.render(renderer);
  };
  window.__studioStep(0);
  window.__studioReady = true;
}

/** One subject, to orbit round, with buttons for the studio cameras. */
function runOrbit(
  renderer: THREE.WebGLRenderer,
  stage: Stage,
  s: StudioSubject,
  scene: StudioScene,
  frame: (dt: number, time: number) => Frame,
): void {
  const controls = new OrbitControls(stage.camera, renderer.domElement);
  const resize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    stage.camera.aspect = window.innerWidth / window.innerHeight;
    stage.camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);
  const cameras = scene.cameras ?? CAMERAS;
  const look = (i: number): void => {
    (cameras[i] ?? cameras[0])?.place(stage.camera, scene.focus);
    controls.target.copy(scene.focus.center);
    controls.update();
  };
  look(1);
  const options = SUBJECTS.map(
    (x) => `<option value="${x.id}"${x.id === s.id ? ' selected' : ''}>${x.title}</option>`,
  ).join('');
  const panel = el(
    'div',
    'card panel',
    `<b>${s.title}</b><br><span class="muted">${s.notes}</span><br><select>${options}</select><a href="?subject=${s.id}&sheet">contact sheet</a><br>`,
  );
  cameras.forEach((c, i) => {
    const b = el('button', '', c.title);
    b.addEventListener('click', () => look(i));
    panel.append(b);
  });
  panel.querySelector('select')?.addEventListener('change', (e) => {
    location.search = `?subject=${(e.target as HTMLSelectElement).value}`;
  });
  ui.append(panel);
  if (s.overlay) {
    const layer = el('div', 'layer');
    layer.style.cssText = 'inset:0';
    ui.prepend(layer);
    s.overlay(layer, -1);
  }
  const clock = new THREE.Clock();
  let time = 0;
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    time += dt;
    for (const v of scene.views) v.update(frame(dt, time));
    controls.update();
    stage.render(renderer);
    window.__studioReady = true;
  });
}
