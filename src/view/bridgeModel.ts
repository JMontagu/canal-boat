import * as THREE from 'three';
import {
  ABUTMENT,
  KEYSTONE,
  laneAt,
  PINCH_EASE,
  pinchAt,
  RING,
  type BridgeShape,
} from '../core/bridgeShape';
import type { Config } from '../core/config';
import { edgeOf } from '../core/earthworks';
import {
  beam,
  block,
  courseStones,
  mesh,
  ribbonGeometry,
  sectorGeometry,
  wallGeometry,
} from './bridgeParts';
import type { WallSlice } from './bridgeParts';
import { stoneMaterials } from './bridgeTextures';
import { brickTexture, getMaterials } from './materials';
import { sunlit } from './sunlit';

export type BridgeMaterial = 'brick' | 'stone';

/** How thick the walls are, and how far from the crown they begin to splay, and by how much. */
const WALL = 0.28;
const WING = 2.4;
export const SPLAY = 0.6;
/** How deep the masonry goes below the water. */
const FOOT = -1.3;
const VOUSSOIRS = 15;
/** The brick of brick bridges, until it joins the config's colours with the world. */
const BRICK = '#ffe6d4';
/** The courses the walls rise in during the third beat. */
const COURSES = 6;

export interface BridgeModel {
  /** The canal runs along its z, the towpath is toward +x, and y = 0 is the water. */
  group: THREE.Group;
  /** Show it `t` of the way built: three equal beats, finished at 1. */
  pose(t: number): void;
  dispose(): void;
}

const clamp = (t: number): number => Math.min(1, Math.max(0, t));

export function createBridgeModel(
  shape: BridgeShape,
  cfg: Config,
  material: BridgeMaterial,
): BridgeModel {
  const mats = getMaterials();
  const own = (color: string, map: THREE.Texture | null = null): THREE.MeshStandardMaterial =>
    sunlit(new THREE.MeshStandardMaterial({ map, color, roughness: 1, side: THREE.DoubleSide }));
  const stone = stoneMaterials();
  const walls = material === 'brick' ? own(BRICK, brickTexture()) : stone.rubble;
  const { dressed } = stone;
  const lane = own(cfg.look.pathColor);
  // One face only: lit from both, a lane shades itself in stripes.
  lane.side = THREE.FrontSide;
  const ledge = own(cfg.look.towpathColor);
  const soil = own(cfg.look.soil);
  const made = [lane, ledge, soil];

  if (material === 'brick') made.push(walls);
  const { crown, half, width: w, radius, centre, springing } = shape;
  const group = new THREE.Group();
  const base = new THREE.Group(); // abutments and the pinch's faces
  const frame = new THREE.Group(); // the timber centering
  const ring = new THREE.Group(); // the arch
  const upper = new THREE.Group(); // walls, lane and parapet
  group.add(base, frame, ring, upper);

  // --- The abutments, a solid block on each bank, up to where the arch springs.
  for (const k of [-1, 1]) {
    // A hair behind the walls' own faces under the arch, so the two never fight.
    const face = crown + k * (half + 0.01);
    const back = face + k * ABUTMENT;
    base.add(
      block(
        Math.min(face, back),
        Math.max(face, back),
        FOOT,
        // Up to under the stone course, not through it: two tops in one plane flicker.
        springing - 0.12,
        -w / 2 + 0.02,
        w / 2 - 0.02,
        walls,
      ),
    );
    courseStones(w, k > 0).forEach(([z, long], i) => {
      base.add(
        block(
          Math.min(face - k * 0.05, back),
          Math.max(face - k * 0.05, back),
          springing - 0.12,
          springing,
          z - long / 2,
          z + long / 2,
          stone.ring[i % 2] as THREE.Material,
        ),
      );
    });
  }
  addPinch(base, shape, cfg, walls, dressed, ledge, soil);

  const sweep = Math.asin(half / radius);
  addCentering(frame, shape, mats.timber, mats.darkTimber);

  // --- The arch ring, in the order it closes: from both springings, the keystone last.
  const stones: THREE.Group[] = [];
  const step = (sweep * 2) / VOUSSOIRS;
  const gap = 0.0018;
  for (let i = 0; i < VOUSSOIRS; i++) {
    const key = i === (VOUSSOIRS - 1) / 2;
    const a0 = -sweep + i * step + gap;
    const course = new THREE.Group();
    const outer = radius + (key ? KEYSTONE : RING);
    courseStones(w + (key ? 0.12 : 0.06), i % 2 === 1).forEach(([z, long], j) => {
      const m = mesh(
        sectorGeometry(crown, centre, radius, outer, a0, a0 + step - 2 * gap, long),
        key ? stone.dressed : (stone.ring[(i + j) % 2] as THREE.Material),
      );
      m.position.z = z;
      course.add(m);
    });
    stones.push(course);
  }
  const closing: THREE.Group[] = [];
  for (let i = 0; i < (VOUSSOIRS - 1) / 2; i++)
    closing.push(stones[i] as THREE.Group, stones[VOUSSOIRS - 1 - i] as THREE.Group);
  closing.push(stones[(VOUSSOIRS - 1) / 2] as THREE.Group);
  ring.add(...closing);
  // Mortar behind the joints, so no light shows through the ring.
  const bed = mesh(
    sectorGeometry(crown, centre, radius + 0.02, radius + RING - 0.02, -sweep, sweep, w - 0.02),
    stone.mortar,
  );

  // --- Walls: a spandrel over each face of the arch, running on as splayed wings.
  const reach = [shape.ends[0].reach, shape.ends[1].reach] as const;
  const xs: number[] = [];
  const from = crown - reach[0];
  const to = crown + reach[1];
  const n = 72;
  for (let i = 0; i <= n; i++) xs.push(from + ((to - from) * i) / n);
  for (const k of [-1, 1]) xs.push(crown + k * half, crown + k * (half - 1e-4), crown + k * WING);
  xs.sort((a, b) => a - b);
  const splay = (x: number): number => {
    const d = Math.abs(x - crown);
    const r = x < crown ? reach[0] : reach[1];
    return d <= WING ? 0 : (SPLAY * (d - WING)) / (r - WING);
  };
  const top = (x: number): number => laneAt(shape, x);
  const foot = (x: number): number => {
    const d = Math.abs(x - crown);
    return d < half ? centre + Math.sqrt((radius + RING - 0.01) ** 2 - d * d) : FOOT;
  };
  const highest = Math.max(shape.top, ...shape.ends.map((e) => e.land)) + 0.01;
  const courses: THREE.Group[] = Array.from({ length: COURSES }, () => new THREE.Group());
  upper.add(...courses);
  // The wings come up out of the ground with the earth they hold back, never ahead of it.
  const wings = new THREE.Group();
  upper.add(wings);
  for (const side of [-1, 1]) {
    const slices = (y0: number, y1: number): WallSlice[] =>
      xs.map((x) => {
        const lo = Math.max(foot(x), y0);
        return {
          x,
          out: side * (w / 2 + splay(x)),
          in: side * (w / 2 + splay(x) - WALL),
          y0: lo,
          y1: Math.max(lo, Math.min(top(x), y1)),
        };
      });
    const spandrel = (part: WallSlice[]): WallSlice[] =>
      part.filter((q) => Math.abs(q.x - crown) <= WING + 1e-6);
    courses.forEach((course, i) => {
      const y0 = i === 0 ? FOOT : (highest * i) / COURSES;
      course.add(mesh(wallGeometry(spandrel(slices(y0, (highest * (i + 1)) / COURSES))), walls));
    });
    for (const k of [-1, 1]) {
      const wing = slices(FOOT, highest).filter((q) => k * (q.x - crown) >= WING - 1e-6);
      wings.add(mesh(wallGeometry(wing), walls));
    }
  }

  // --- The lane, the parapet either side of it, its coping, and the piers at the ends.
  const crest = new THREE.Group();
  upper.add(crest);
  bed.castShadow = false; // hidden, and its shadow would stripe the lane just over it
  ring.add(bed);
  const edge = (x: number, side: number): [number, number, number] => [
    x,
    top(x) + 0.01,
    side * (w / 2 + splay(x) - WALL),
  ];
  crest.add(
    mesh(
      ribbonGeometry(
        xs.map((x) => edge(x, -1)),
        xs.map((x) => edge(x, 1)),
      ),
      lane,
    ),
  );
  const P = shape.parapet;
  for (const side of [-1, 1]) {
    const band = (lo: number, hi: number, proud: number): WallSlice[] =>
      xs.map((x) => ({
        x,
        out: side * (w / 2 + splay(x) + proud),
        in: side * (w / 2 + splay(x) - WALL - proud),
        y0: top(x) + lo,
        y1: top(x) + hi,
      }));
    // From the walls' own top, never over it: two faces in one plane flicker.
    crest.add(mesh(wallGeometry(band(0, P - 0.14, 0)), walls));
    crest.add(mesh(wallGeometry(band(P - 0.14, P, 0.07)), stone.coping));
    for (const x of [from, to]) {
      const z = side * (w / 2 + splay(x) - WALL / 2);
      const y = top(x) + P + 0.12;
      crest.add(block(x - 0.27, x + 0.27, FOOT, y, z - 0.27, z + 0.27, walls));
      crest.add(block(x - 0.33, x + 0.33, y, y + 0.14, z - 0.33, z + 0.33, dressed));
    }
  }
  // The masonry's two ends, which the ramps' earth lies against.
  for (const x of [from, to]) {
    const s = w / 2 + SPLAY - WALL;
    const inward = x < crown ? 0.2 : -0.2;
    crest.add(
      block(Math.min(x, x + inward), Math.max(x, x + inward), FOOT, top(x) - 0.15, -s, s, walls),
    );
  }

  const sunk = springing + 1.6;
  const pose = (t: number): void => {
    const one = clamp(t * 3);
    const two = clamp(t * 3 - 1);
    const three = clamp(t * 3 - 2);
    base.visible = one > 0;
    base.position.y = -sunk * (1 - one);
    frame.visible = one > 0 && three < 0.3;
    frame.position.y = -sunk * (1 - one) - springing * clamp(three / 0.3) ** 2;
    const set = two >= 1 ? closing.length : Math.floor(two * closing.length);
    closing.forEach((m, i) => (m.visible = i < set));
    bed.visible = two >= 1;
    const rise = clamp((three - 0.1) / 0.9);
    courses.forEach((c, i) => (c.visible = rise > i / (COURSES + 1)));
    wings.visible = rise > 0;
    // Sunk by the whole height, their tops stay at or under the ramps' as both rise.
    wings.position.y = -highest * (1 - rise);
    crest.visible = rise >= 1;
  };
  pose(1);
  crest.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === lane) o.castShadow = false;
  });

  return {
    group,
    pose,
    dispose: () => {
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      for (const m of made) m.dispose();
    },
  };
}

/**
 * The centering, as the engineers drew it: two trussed ribs on posts, each a tie beam with a king
 * post, queen posts and struts, on wedges to ease it down, and close lagging boards over both.
 */
function addCentering(
  into: THREE.Group,
  shape: BridgeShape,
  timber: THREE.Material,
  dark: THREE.Material,
): void {
  const { crown, half, width: w, radius, centre, springing } = shape;
  const sweep = Math.asin(half / radius);
  const rib = radius - 0.06;
  const tie = springing - 0.14;
  /** A point under the rib at `u`. */
  const under = (u: number): [number, number] => [
    u,
    centre + Math.sqrt((rib - 0.1) ** 2 - (u - crown) ** 2),
  ];
  for (const z of [-w / 2 + 0.4, w / 2 - 0.4]) {
    const arc = mesh(sectorGeometry(crown, centre, rib - 0.12, rib, -sweep, sweep, 0.12), timber);
    arc.position.z = z;
    into.add(arc, beam([crown - half, tie], [crown + half, tie], z, 0.12, timber));
    const queen = half * 0.52;
    for (const k of [-1, 0, 1]) {
      const u = crown + k * queen;
      into.add(beam([u, tie], under(u), z, 0.09, timber));
    }
    for (const k of [-1, 1]) {
      into.add(
        beam([crown, tie], under(crown + k * queen), z, 0.07, timber),
        beam([crown + k * queen, tie], under(crown + k * half * 0.78), z, 0.07, timber),
        beam([crown + k * queen, tie], under(crown + k * half * 0.26), z, 0.06, timber),
      );
    }
    for (const u of [crown - half + 0.14, crown, crown + half - 0.14]) {
      // The towpath's side stands on its ledge; the rest go down into the water.
      const foot = u > shape.channel / 2 ? 0.3 : -0.9;
      into.add(
        beam([u, foot], [u, tie - 0.18], z, 0.14, dark),
        beam([u - 0.16, tie - 0.14], [u + 0.16, tie - 0.14], z, 0.09, dark),
      );
    }
  }
  const boards = 19;
  for (let i = 0; i < boards; i++) {
    const a = sweep * ((i / (boards - 1)) * 2 - 1) * 0.97;
    const board = block(-0.075, 0.075, -0.03, 0.03, -w / 2 + 0.15, w / 2 - 0.15, timber);
    const r = radius - 0.035;
    board.position.set(crown + r * Math.sin(a), centre + r * Math.cos(a), 0);
    board.rotation.z = -a;
    into.add(board);
  }
}

/** The pinched banks: a faced ledge for the towpath, and the offside's bank built out to meet it. */
function addPinch(
  into: THREE.Group,
  shape: BridgeShape,
  cfg: Config,
  walls: THREE.Material,
  dressed: THREE.Material,
  ledge: THREE.Material,
  soil: THREE.Material,
): void {
  const water = edgeOf(cfg.canal);
  // Just over the track the ground is shaped to, where the two overlap.
  const height = cfg.towpath.height + 0.02;
  const end = shape.width / 2 + PINCH_EASE;
  const n = 48;
  const zs = Array.from({ length: n + 1 }, (_, i) => -end + (2 * end * i) / n);
  const at = zs.map((z) => ({ z, ...pinchAt(shape, z, water, cfg.towpath) }));
  const flat = (x: (q: (typeof at)[number]) => number, y: number) =>
    at.map((q) => [x(q), y, q.z] as const);
  into.add(
    mesh(
      ribbonGeometry(
        flat((p) => p.inner, height),
        flat((p) => p.outer, height),
      ),
      ledge,
    ),
    mesh(
      ribbonGeometry(
        flat(() => -(water + 0.3), 0.08),
        flat((p) => p.offside, 0.08),
      ),
      soil,
    ),
  );
  // Each face, with a row of dressed stone along its top.
  const face = (x: (q: (typeof at)[number]) => number, y: number, back: number): void => {
    for (const [lo, hi, mat, proud] of [
      [FOOT, y - 0.1, walls, 0],
      [y - 0.1, y + 0.02, dressed, 0.03],
    ] as const) {
      into.add(
        mesh(
          ribbonGeometry(
            at.map((p) => [x(p) - back * proud, lo, p.z]),
            at.map((p) => [x(p) - back * proud, hi, p.z]),
          ),
          mat,
        ),
      );
    }
  };
  face((p) => p.inner, height, 1);
  face((p) => p.offside, 0.08, -1);
}
