import * as THREE from 'three';
import { DEFAULT_CONFIG } from '../core/config';
import { Daylight } from '../view/lighting';
import { createSky } from '../view/sky';
import type { StudioScene } from './subjects';

/** The ground's two greys: one square is one world unit, so sizes can be read off it. */
const CHECK_LIGHT = '#f2f2f2';
const CHECK_DARK = '#cdcdcd';
const BACKDROP = '#dedede';
/** The ground is this many units across. */
const GROUND = 64;
const FOV = 45;

/** Flat grey-and-white checkered ground, one unit to a square, that takes shadows. */
function checkerGround(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(GROUND, GROUND);
  geo.rotateX(-Math.PI / 2);
  let map: THREE.Texture | null = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = CHECK_LIGHT;
      ctx.fillRect(0, 0, 2, 2);
      ctx.fillStyle = CHECK_DARK;
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillRect(1, 1, 1, 1);
      const tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(GROUND / 2, GROUND / 2);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      map = tex;
    }
  }
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : CHECK_LIGHT, roughness: 1 }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** A fixed camera of the studio: where it looks from, given what is being framed. */
export interface StudioCamera {
  id: string;
  title: string;
  /** Places `camera` to look at the scene's focus. */
  place(camera: THREE.PerspectiveCamera, focus: StudioScene['focus']): void;
}

/** Look at `center` from `distance` away, `polar` down from straight above, turned `azimuth`. */
function orbit(
  camera: THREE.PerspectiveCamera,
  center: THREE.Vector3,
  distance: number,
  polar: number,
  azimuth: number,
): void {
  const sp = Math.sin(polar);
  camera.position.set(
    center.x + distance * sp * Math.sin(azimuth),
    center.y + distance * Math.cos(polar),
    center.z + distance * sp * Math.cos(azimuth),
  );
  camera.lookAt(center);
}

/** How far away to stand to fit a sphere of `radius` in the view. */
const fit = (radius: number): number => (radius / Math.sin(((FOV / 2) * Math.PI) / 180)) * 1.05;

/** The game camera's default angle (`CameraRig`): its polar and azimuth. */
const GAME = { polar: 1.0, azimuth: 0.9, distance: 70 };

/**
 * The studio's cameras: three framed on the subject (front, three-quarter, above), and two from
 * where the player's camera actually is, at the game's default distance and at its closest zoom,
 * to show how big the entity really reads in play.
 */
export const CAMERAS: readonly StudioCamera[] = [
  {
    id: 'front',
    title: 'Front, eye level',
    place: (c, f) => orbit(c, f.center, fit(f.radius), Math.PI / 2 - 0.08, 0),
  },
  {
    id: 'three-quarter',
    title: 'Three-quarter',
    place: (c, f) => orbit(c, f.center, fit(f.radius), 1.05, 0.7),
  },
  {
    id: 'above',
    title: 'From above',
    place: (c, f) => orbit(c, f.center, fit(f.radius), 0.02, 0),
  },
  {
    id: 'game-default',
    title: `In game: default view (${GAME.distance} units)`,
    place: (c, f) => orbit(c, f.center, GAME.distance, GAME.polar, GAME.azimuth),
  },
  {
    id: 'game-closest',
    title: `In game: closest zoom (${DEFAULT_CONFIG.camera.minZoom} units)`,
    place: (c, f) => orbit(c, f.center, DEFAULT_CONFIG.camera.minZoom, GAME.polar, GAME.azimuth),
  },
];

/** The studio's scene: checkered ground under the game's daylight, and the subject on it. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 900);
  private readonly daylight = new Daylight(24);
  private readonly checks = checkerGround();
  private readonly sky = createSky();

  constructor() {
    this.scene.background = new THREE.Color(BACKDROP);
    this.daylight.apply(DEFAULT_CONFIG.look);
    this.scene.add(this.checks, ...this.daylight.objects);
  }

  /**
   * Take the subject outdoors, under the game's own sky and haze, or back to the plain backdrop.
   * One that brings its own land hides the checks.
   */
  private setting(outdoors: StudioScene['outdoors']): void {
    const { look } = DEFAULT_CONFIG;
    this.scene.remove(this.sky);
    if (outdoors) this.scene.add(this.sky);
    this.scene.fog = outdoors ? new THREE.FogExp2(look.skyHorizon, look.fogDensity) : null;
    this.checks.visible = outdoors !== 'own-land';
  }

  render(renderer: THREE.WebGLRenderer): void {
    this.sky.position.copy(this.camera.position);
    renderer.render(this.scene, this.camera);
  }

  /** Set out `subject` on the ground, casting shadows, in place of whatever was there. */
  show(subject: StudioScene, previous?: StudioScene): void {
    if (previous) this.scene.remove(previous.group);
    this.setting(subject.outdoors);
    // Views built for the game say for themselves what casts; land that did would shade itself.
    if (!subject.outdoors)
      subject.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = true;
      });
    this.scene.add(subject.group);
  }
}
