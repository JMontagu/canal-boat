import * as THREE from 'three';
import { LOCK_BOW } from '../core/boat';
import { poseOn, type BoatPose } from '../core/boatPose';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import { shapeGround } from '../core/earthworks';
import { Heightmap, type Pt } from '../core/heightmap';
import { rudderAngle } from '../core/helm';
import { HINGE } from '../core/hull';
import { sternPath, type BankPoint } from '../core/wake';
import { CargoBoat } from '../view/cargoBoat';
import { BoatWater } from '../view/boatWater';
import { rippleMap } from '../view/ripples';
import { GrassField } from '../view/grass';
import { LockStructure } from '../view/structures';
import { TerrainMesh } from '../view/terrainMesh';
import { view } from './earth';
import { flatSite } from './flatSite';
import { fullWater, MEADOW, N, SPACING } from './land';
import type { StudioScene } from './subjects';

const WATER = MEADOW + 0.02;
/** The canal: a straight run east, the tightest bend the crew can dig, then away north. */
const BEND = 6;
const Z = 6;

function line(): Pt[] {
  const r = DEFAULT_CONFIG.canal.minRadius;
  const pts: Pt[] = [];
  for (let x = -31; x < BEND; x += 0.5) pts.push({ x, z: Z });
  for (let a = 0; a < Math.PI / 2; a += 0.5 / r)
    pts.push({ x: BEND + r * Math.sin(a), z: Z - r * (1 - Math.cos(a)) });
  for (let z = Z - r; z > -31; z -= 0.5) pts.push({ x: BEND + r, z });
  return pts;
}

/**
 * The boat on the water, with its wake and the shade round its hull: waiting in the lock, under way
 * on a straight, and in the tightest bend. Its bow is at `bow` along the canal from its start.
 */
export function wakeScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const canal = line();
  const flat = new Heightmap(N, SPACING, new Float32Array(N * N).fill(MEADOW));
  const site = flatSite({}, cfg, flat);
  shapeGround(site.hm, canal, [], { level: MEADOW, canal: cfg.canal, towpath: cfg.towpath });
  const terrain = new TerrainMesh(site.hm);
  const grass = new GrassField(site, cfg);
  const water = fullWater(canal, WATER);
  const group = new THREE.Group();
  group.add(terrain.mesh, grass.group, water.mesh);

  const along: number[] = [0];
  for (let i = 1; i < canal.length; i++) {
    const [a, b] = [canal[i - 1] as Pt, canal[i] as Pt];
    along.push((along[i - 1] as number) + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const pointAt = (s: number): Pt => {
    let i = 0;
    while (i < canal.length - 2 && (along[i + 1] as number) < s) i++;
    const [a, b] = [canal[i] as Pt, canal[i + 1] as Pt];
    const t = (s - (along[i] as number)) / ((along[i + 1] as number) - (along[i] as number));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  };
  const { length, pivot } = cfg.boat;
  const poseAt = (bow: number): BoatPose => poseOn(pointAt, bow, length, pivot);

  const { width, depth, bankRun } = cfg.canal;
  const half = width / 2 + depth * bankRun * 0.95;
  /** The canal from where the boat set off to where its stern is now, `age` seconds after each. */
  const passed = (bow: number, from: number, age: (x: number) => number): BankPoint[] => {
    const points: BankPoint[] = [];
    for (let x = from - HINGE * length; x <= bow - HINGE * length; x += 0.4) {
      const [a, b] = [pointAt(x - 0.3), pointAt(x + 0.3)];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const side = { x: (b.z - a.z) / len, z: -(b.x - a.x) / len };
      points.push({ pt: pointAt(x), side, half, age: age(x) });
    }
    return points;
  };

  rippleMap.clear(0, 0);
  const boats: BoatWater[] = [];
  const float = (bow: number, moving: boolean, from: number): BoatPose => {
    const pose = poseAt(bow);
    const at = bow - pivot * length;
    const rudder = rudderAngle(
      (x) => {
        const { dir } = poseAt(x + pivot * length);
        return Math.atan2(dir.x, dir.z);
      },
      at,
      (along[along.length - 1] as number) - length / 3,
      cfg.boat,
      pivot,
    );
    const boat = new CargoBoat();
    boat.setRudder(rudder);
    boat.place(pose.pt, WATER, pose.dir, 0);
    const marks = new BoatWater();
    const path = sternPath(poseAt, bow, from, length, cfg.boat.wakeLength);
    // What the stern has passed, as if the boat had sailed here at its own speed.
    const banks = moving
      ? passed(bow, from, (x) => (bow - HINGE * length - x) / cfg.boat.speed)
      : [];
    marks.set({ pose, rudder, path, strength: moving ? 1 : 0, alpha: 1, water: WATER, banks }, cfg);
    group.add(boat.group, marks.group);
    boats.push(marks);
    return pose;
  };

  // Waiting in the lock, its gates shut.
  const lockX = -23;
  const gates = new LockStructure({ x: lockX, z: Z }, { x: 1, z: 0 }, MEADOW);
  gates.update({ dt: 60, time: 0, gameTime: 0, cfg, contourAlpha: 0 });
  group.add(gates.group);
  const lockBow = lockX + LOCK_BOW + 31;
  const waiting = float(lockBow, false, lockBow).pt;
  const straight = float(30, true, lockBow).pt;
  const bend = float(BEND + 31 + 7, true, lockBow).pt;

  const off = (p: Pt, x: number, y: number, z: number): [number, number, number] => [
    p.x + x,
    y,
    p.z + z,
  ];
  const at = (p: Pt, y = 0): [number, number, number] => off(p, 0, y, 0);
  /** The game's camera: its polar angle and azimuth, `d` away. */
  const game = (p: Pt, d: number): [number, number, number] => off(p, d * 0.52, d * 0.55, d * 0.65);
  const mid = (p: Pt): Pt => ({ x: p.x - 3, z: p.z });
  return {
    group,
    views: [
      terrain,
      water.view,
      grass,
      { update: ({ time }) => boats.forEach((b) => b.stir(time)) },
    ],
    focus: { center: new THREE.Vector3(straight.x, MEADOW, straight.z), radius: 8 },
    outdoors: 'own-land',
    cameras: [
      view('wait', 'Waiting in the lock', at(waiting), off(waiting, -4, 6, 7)),
      view('side', 'Under way, from one side', at(mid(straight)), off(straight, -3, 4.5, 11)),
      view('above', 'Under way, from above', at(mid(straight)), off(straight, -3, 17, 0.01)),
      view('astern', 'Under way, from astern', at(mid(straight)), off(straight, -14, 5.5, 2)),
      view('bend-above', 'In the tightest bend, from above', at(bend), off(bend, 0, 20, 0.01)),
      view('bend', 'In the tightest bend', at(bend), off(bend, -8, 8, 9)),
      view('game-default', 'In game: default view (70 units)', at(straight), game(straight, 70)),
      view(
        'game-follow',
        'In game: following the boat (34 units)',
        at(straight),
        game(straight, 34),
      ),
      view(
        'game-closest',
        'In game: closest zoom (8 units)',
        at(mid(straight), 0.4),
        game(mid(straight), 8),
      ),
      view('ripple', 'The bow ripple', off(straight, 3.6, 0, 0), off(straight, 6, 3.6, 3)),
      view(
        'paint',
        'The cabin roof and tiller',
        off(straight, -3, 0.7, 0),
        off(straight, -4.2, 3.4, 2.6),
      ),
      view('rudder', 'The wet rudder', off(straight, -4.3, 0.4, 0), off(straight, -6.8, 1.5, 1.8)),
      view('stern', 'Where the wake starts', off(straight, -5.5, 0, 0), off(straight, -5.5, 6, 3)),
    ],
  };
}
