import * as THREE from 'three';
import { LOCK_BOW } from '../core/boat';
import { DEFAULT_CONFIG } from '../core/config';
import { CargoBoat } from '../view/cargoBoat';
import { Person } from '../view/people';
import { LockStructure } from '../view/structures';
import { addBridges, country, DIR } from './bridges';
import { view } from './earth';
import { MEADOW } from './land';
import type { StudioScene } from './subjects';

/** The water's surface, as `fullWater` lays it in `country`. */
const WATER = MEADOW + 0.02;
/** Where each set-up stands along the canal. */
const AFLOAT = -22;
const BRIDGE = -6;
const SHUT = 11;
const OPEN = 24;

/**
 * The cargo boat on flat country: alone on the water with a figure on the bank, under a brick
 * bridge, and waiting in the lock with its gates shut and open.
 */
export function boatScene(): StudioScene {
  const c = country(() => 0, [{ x: BRIDGE, material: 'brick' }]);
  addBridges(c.group, c.cfg, c.bridges);

  const float = (x: number): void => {
    const boat = new CargoBoat();
    boat.place({ x, z: 0 }, WATER, DIR, 0);
    c.group.add(boat.group);
  };
  float(AFLOAT);
  float(BRIDGE + 0.6);

  // A gentleman on the towpath, for scale.
  const man = new Person({ kind: 'gentleman', coat: '#4a5d7a', accent: '#d8cdb4' }, 3);
  man.group.position.set(AFLOAT + 2.6, MEADOW + DEFAULT_CONFIG.towpath.height, -3.4);
  man.update(0, false);
  c.group.add(man.group);

  for (const [x, open] of [
    [SHUT, false],
    [OPEN, true],
  ] as const) {
    const lock = new LockStructure({ x, z: 0 }, DIR, MEADOW);
    lock.setOpen(open);
    lock.update({ dt: 60, time: 0, gameTime: 0, cfg: c.cfg, contourAlpha: 0 });
    c.group.add(lock.group);
    // Waiting with its bow just behind the gates, which shut 2.2 downstream of the lock's middle.
    float(x + LOCK_BOW - DEFAULT_CONFIG.boat.length / 2);
  }

  return {
    group: c.group,
    views: c.views,
    focus: { center: new THREE.Vector3(AFLOAT, MEADOW, 0), radius: 4 },
    outdoors: 'own-land',
    cameras: [
      view('side', 'One side', [AFLOAT, 0.6, 0], [AFLOAT, 2.6, 8.5]),
      view('other', 'The other side, with a figure', [AFLOAT, 0.7, 0], [AFLOAT, 3, -9]),
      view('bow', 'From off the bow', [AFLOAT + 0.5, 0.5, 0], [AFLOAT + 6, 3, 4]),
      view('stern', 'Cabin, rudder and tiller', [AFLOAT - 2, 0.6, 0], [AFLOAT - 5.5, 2.8, 2.6]),
      view('above', 'From above', [AFLOAT, 0, 0], [AFLOAT, 8, 0.01]),
      view('hold', 'Into the hold', [AFLOAT + 0.6, 0.3, 0], [AFLOAT + 3, 3.4, 2.4]),
      view('bridge', 'Under a bridge', [BRIDGE, 1.1, -0.4], [BRIDGE + 10, 3.4, 4]),
      view('shut', 'In the lock, gates shut', [SHUT - 0.6, 0.3, 0], [SHUT + 4, 7, 7.5]),
      view('open', 'In the lock, gates open', [OPEN - 0.6, 0.3, 0], [OPEN + 4, 7, 7.5]),
      view(
        'game-default',
        'In game: default view (70 units)',
        [AFLOAT, 0, 0],
        [AFLOAT + 36, 40, 45],
      ),
      view(
        'game-closest',
        'In game: closest zoom (8 units)',
        [AFLOAT, 0.5, 0],
        [AFLOAT + 4.8, 5, 5],
      ),
    ],
  };
}

/** The furthest the rudder goes over to either side. */
const HARD_OVER = THREE.MathUtils.degToRad(DEFAULT_CONFIG.boat.rudderMax);
/** Where the three boats of the rudder sheet lie along the canal, and how far each rudder is over. */
const RUDDERS = [
  ['middle', 'In the middle', -24, 0],
  ['port', 'Hard over, turning to port', -8, HARD_OVER],
  ['starboard', 'Hard over, turning to starboard', 8, -HARD_OVER],
] as const;

/** The boat with its rudder in the middle and hard over each way, from above and from astern. */
export function rudderScene(): StudioScene {
  const c = country(() => 0, []);
  for (const [, , x, angle] of RUDDERS) {
    const boat = new CargoBoat();
    boat.setRudder(angle);
    boat.place({ x, z: 0 }, WATER, DIR, 0);
    c.group.add(boat.group);
  }
  // The bow points to +x, so astern is toward -x, and the boat's port side is toward -z.
  const stern = (x: number): number => x - DEFAULT_CONFIG.boat.length / 2;
  return {
    group: c.group,
    views: c.views,
    focus: { center: new THREE.Vector3(-8, MEADOW, 0), radius: 20 },
    outdoors: 'own-land',
    cameras: [
      ...RUDDERS.map(([id, title, x]) =>
        view(
          `above-${id}`,
          `From above: ${title}`,
          [stern(x) + 0.7, 0.5, 0],
          [stern(x) + 0.7, 4.4, 0.01],
        ),
      ),
      ...RUDDERS.map(([id, title, x]) =>
        view(
          `astern-${id}`,
          `From astern: ${title}`,
          [stern(x) + 0.5, 0.6, 0],
          [stern(x) - 2.8, 2.6, 0],
        ),
      ),
      ...RUDDERS.map(([id, title, x]) =>
        view(
          `closest-${id}`,
          `In game, closest zoom: ${title}`,
          [stern(x) + 1.5, 0.5, 0],
          [stern(x) - 3.3, 5.5, 3.2],
        ),
      ),
    ],
  };
}
