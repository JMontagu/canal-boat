import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Config } from '../src/core/config';
import { Daylight } from '../src/view/lighting';
import { createSky } from '../src/view/sky';
import { World } from '../src/view/world';
import { makeGame } from './helpers';

/** Every colour a material draws with: its own, and those its shader is given. */
function coloursOf(m: THREE.Material): THREE.Color[] {
  const uniforms: Record<string, THREE.IUniform> = {};
  if (m instanceof THREE.ShaderMaterial) Object.assign(uniforms, m.uniforms);
  else if (m.userData.sunlit) {
    const shader = { uniforms, vertexShader: '', fragmentShader: '' };
    m.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null as never);
  }
  const all = Object.values(uniforms).map((u) => u.value as unknown);
  if ('color' in m) all.push(m.color);
  return all.filter((v): v is THREE.Color => v instanceof THREE.Color);
}

/** The world as the game draws it, with everything that takes a natural colour in it. */
function scene() {
  const { game, cfg } = makeGame(7, (c) => {
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
    c.path.enabled = true;
  });
  const root = new THREE.Scene();
  cfg.bridge.brickShare = 1;
  game.site.footpath.addBridges([
    {
      i: 0,
      at: { x: 0, z: 0 },
      dir: { x: 1, z: 0 },
      halfSpan: 4.5,
      width: 3.2,
      level: 0,
      t0: -Infinity,
    },
  ]);
  const world = new World(root, game, cfg);
  const sky = createSky();
  root.add(sky);
  const daylight = new Daylight();
  const parts: Record<string, THREE.Object3D> = {
    ground: world.terrain.mesh,
    tufts: world.grass.group,
    trees: world.trees.group,
    water: world.water.group,
    bridges: world.pathBridges.group,
    'green path': world.villageGroup,
    sky,
    boat: world.boat.group,
  };
  /** The parts of the world that draw with `colour` now. */
  const using = (colour: string): string[] => {
    const want = new THREE.Color(colour);
    const found = Object.entries(parts).filter(([, part]) => {
      let uses = false;
      part.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mats = [o.material].flat() as THREE.Material[];
        uses ||= mats.some((m) => coloursOf(m).some((c) => c.equals(want)));
      });
      return uses;
    });
    return found.map(([name]) => name).concat(daylight.hemi.color.equals(want) ? 'shade' : []);
  };
  const update = (): void => {
    world.update(0, 0, 0);
    daylight.apply(cfg.look);
  };
  return { cfg, using, update, game };
}

type Colour = {
  [K in keyof Config['look']]: Config['look'][K] extends string ? K : never;
}[keyof Config['look']];

const USES: Record<Colour, string[]> = {
  // And the flowers' stems, each in its own shade: see flowers.test.ts.
  grassLow: ['ground', 'tufts'],
  grassHigh: ['ground', 'tufts'],
  soil: ['ground', 'bridges'],
  pathColor: ['ground', 'green path', 'bridges'],
  towpathColor: ['ground', 'bridges'],
  brickColor: ['bridges'],
  waterColor: ['water'],
  leafLight: ['trees'],
  leafDark: ['trees'],
  bark: ['trees'],
  skyBlue: ['water', 'sky'],
  skyCloud: ['water', 'sky'],
  skyHorizon: ['water', 'sky'],
  shadowTint: ['water', 'sky', 'shade'],
  boatHull: ['boat'],
  boatTimber: ['boat'],
  boatCloth: ['boat'],
  boatTrimRed: ['boat'],
  boatTrimOchre: ['boat'],
};

describe('look-and-feel AC-15: changing a natural colour live', () => {
  it('recolours everything that uses it at once, and regenerates nothing', () => {
    const { cfg, using, update, game } = scene();
    update();
    const revision = game.site.revision;
    for (const [key, parts] of Object.entries(USES) as [Colour, string[]][]) {
      const was = cfg.look[key];
      cfg.look[key] = '#ff00fe';
      update();
      expect(using('#ff00fe').sort(), key).toEqual([...parts].sort());
      cfg.look[key] = was;
      update();
      expect(using('#ff00fe'), `${key}, put back`).toEqual([]);
    }
    expect(game.site.revision).toBe(revision);
  });
});
