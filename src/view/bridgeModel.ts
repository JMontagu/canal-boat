import * as THREE from 'three';
import { earthMaterial, onEarth, paintEarth } from './groundPaint';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { joined } from './joinMeshes';
import {
  ABUTMENT,
  FACE_RING,
  KEYSTONE,
  laneAt,
  PINCH_EASE,
  groundShare,
  pinchAt,
  RING,
  type BridgeShape,
  type BridgeMaterial,
  SPLAY,
  wingAt,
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
import { brickMaterials, stoneMaterials } from './bridgeTextures';
import { getMaterials } from './materials';

export type { BridgeMaterial };

/** How thick the walls are. */
export const WALL = 0.28;
/** How deep the masonry goes below the water. */
export const FOOT = -1.3;
const VOUSSOIRS = 15;
/** The courses of a brick ring, and the longest brick laid in one. */
const BRICK_COURSES = 37;
const BRICK_LONG = 0.36;
/** The brick of brick bridges, until it joins the config's colours with the world. */
/** The height of each course the walls are laid in during the third beat. */
const COURSE = 0.2;
/** Samples of the walls' line under one length of coping, or one stretch of the lane. */
const LENGTH = 6;

export interface BridgeModel {
  /** The canal runs along its z, the towpath is toward +x, and y = 0 is the water. */
  group: THREE.Group;
  /**
   * Show it `t` of the way built: three equal beats, finished at 1. Whatever that shows is made
   * first, and one thing more, so a bridge going up is ready a little ahead and never all at once.
   */
  pose(t: number): void;
  dispose(): void;
}

let hidden: THREE.MeshBasicMaterial | null = null;

/** A material that draws nothing, for a shape that is only there to cast its shadow. */
function unseen(): THREE.MeshBasicMaterial {
  hidden ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  return hidden;
}

const clamp = (t: number): number => Math.min(1, Math.max(0, t));

/** Something to be made, and how far built the bridge first shows it. */
interface Task {
  by: number;
  make(): void;
}

/** A bridge's model, posed `t` of the way built: finished, unless told otherwise. */
export function createBridgeModel(
  shape: BridgeShape,
  cfg: Config,
  material: BridgeMaterial,
  t = 1,
): BridgeModel {
  /** What is still to be made, in the order it shows. */
  const tasks: Task[] = [];
  const mats = getMaterials();
  const stone = stoneMaterials();
  const fired = material === 'brick' ? brickMaterials(cfg.look.brickColor) : null;
  const walls = fired?.wall ?? stone.rubble;
  const { dressed } = stone;
  // Lane, towpath and fill are ground, painted as the land is. The lane shows one face only: lit
  // from both, it shades itself in stripes.
  paintEarth(cfg);
  const lane = earthMaterial(THREE.FrontSide);
  const soil = earthMaterial();
  const { crown, half, width: w, radius, centre, springing } = shape;
  const group = new THREE.Group();
  const base = new THREE.Group(); // abutments
  const pinch = new THREE.Group(); // the banks drawn in, which come with the ground
  const frame = new THREE.Group(); // the timber centering
  const ring = new THREE.Group(); // the arch
  const upper = new THREE.Group(); // walls, lane and parapet
  group.add(base, pinch, frame, ring, upper);

  // --- The abutments, a solid block on each bank, up to where the arch springs.
  const makeBase = (): void => {
    for (const k of [-1, 1]) {
      // A hair behind the walls' own faces under the arch, so the two never fight.
      const face = crown + k * (half + 0.01);
      const back = face + k * ABUTMENT;
      // Its top stays under the road, which comes down past it on the way to the end.
      const springs = Math.min(springing, laneAt(shape, back) - 0.02);
      base.add(
        block(
          Math.min(face, back),
          Math.max(face, back),
          FOOT,
          // Up to under the stone course, not through it: two tops in one plane flicker.
          springs - 0.12,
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
            springs - 0.12,
            springs,
            z - long / 2,
            z + long / 2,
            stone.ring[i % 2] as THREE.Material,
          ),
        );
      });
    }
  };
  // Not needed until it starts to rise.
  tasks.push({ by: 1e-6, make: makeBase });

  const sweep = Math.asin(half / radius);
  let strike: (three: number) => void = () => {};
  tasks.push({
    by: 1e-6,
    make: () => {
      addCentering(frame, shape, mats.timber, mats.darkTimber, cfg.canal.depth);
      strike = striking(frame);
    },
  });

  // --- The arch ring, in the order it closes: from both springings, the keystone last.
  // Stone rings are a few large blocks a course; brick ones are many thin courses in two rings,
  // one over the other on the faces. Either way the keystone is stone.
  const brick = material === 'brick';
  const count = brick ? BRICK_COURSES : VOUSSOIRS;
  const stones: THREE.Group[] = [];
  const step = (sweep * 2) / count;
  const gap = brick ? 0.0012 : 0.0018;
  /** Lay the ring's course `i` in `course`. */
  const makeCourse = (i: number, course: THREE.Group): void => {
    const key = i === (count - 1) / 2;
    const a0 = -sweep + i * step + gap;
    const a1 = a0 + step - 2 * gap;
    const depth = w + (key ? 0.12 : 0.06);
    const tones = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const lay = (r0: number, r1: number, odd: boolean, pick: (j: number) => THREE.Material) => {
      courseStones(depth, odd, brick && !key ? BRICK_LONG : undefined).forEach(([z, long], j) => {
        const geo = sectorGeometry(crown, centre, r0, r1, a0, a1, long);
        geo.translate(0, 0, z);
        const mat = pick(j);
        tones.set(mat, [...(tones.get(mat) ?? []), geo]);
      });
    };
    // On each face the ring stands proud of the wall: deep wedges, pale and dark by turns, that a
    // mason could be seen to have cut, with the keystone standing out furthest.
    const face = (r0: number, r1: number, out: number, mat: THREE.Material, wider = 0): void => {
      for (const side of [-1, 1]) {
        const skew = brick ? gap : gap * 2.5;
        // A hair inside the soffit, so the two never flicker.
        const geo = sectorGeometry(
          crown,
          centre,
          r0 - 0.012,
          r1,
          a0 - wider + skew,
          a1 + wider - skew,
          0.12,
        );
        geo.translate(0, 0, side * (w / 2 + out - 0.06));
        tones.set(mat, [...(tones.get(mat) ?? []), geo]);
      }
    };
    // A keystone as wide as three courses of brick, or one wedge of stone.
    if (key) face(radius, radius + KEYSTONE, 0.13, stone.dressed, brick ? step : 0);
    else if (brick) {
      const set = fired?.ring ?? stone.ring;
      face(radius, radius + FACE_RING / 2 - 0.012, 0.07, set[i % 2] as THREE.Material);
      face(radius + FACE_RING / 2, radius + FACE_RING, 0.07, set[(i + 1) % 2] as THREE.Material);
    } else face(radius, radius + FACE_RING, 0.07, i % 2 ? stone.dressed : stone.ring[0]);
    if (key) lay(radius, radius + RING, true, () => stone.dressed);
    else {
      // Behind the face rings only the underside shows, so one ring of blocks is enough.
      // Brick takes its darker one here and there; stone only its two tones.
      const tone = (j: number): number => (brick && (i * 7 + j * 5) % 13 === 0 ? 2 : (i + j) % 2);
      const set = fired?.ring ?? stone.ring;
      lay(radius, radius + RING, i % 2 === 1, (j) => set[tone(j)] as THREE.Material);
    }
    for (const [mat, parts] of tones) {
      course.add(mesh(mergeGeometries(parts) as THREE.BufferGeometry, mat));
      for (const g of parts) g.dispose();
    }
    // Under the lane by so little that its own shadow would stripe the lane above.
    for (const m of course.children) m.castShadow = false;
  };
  for (let i = 0; i < count; i++) stones.push(new THREE.Group());
  const closing: THREE.Group[] = [];
  for (let i = 0; i < (count - 1) / 2; i++)
    closing.push(stones[i] as THREE.Group, stones[count - 1 - i] as THREE.Group);
  closing.push(stones[(count - 1) / 2] as THREE.Group);
  ring.add(...closing);
  const pairs = (closing.length - 1) / 2;
  closing.forEach((course, i) => {
    // As `pose` shows them: a pair at a time through the second beat, the keystone at its end.
    const by = i === closing.length - 1 ? 2 / 3 : (1 + (Math.floor(i / 2) + 1) / (pairs + 1)) / 3;
    tasks.push({ by, make: () => makeCourse(stones.indexOf(course), course) });
  });
  // Mortar behind the joints, so no light shows through the ring.
  const bed = mesh(
    sectorGeometry(crown, centre, radius + 0.02, radius + RING - 0.02, -sweep, sweep, w - 0.02),
    brick ? stone.brickMortar : stone.mortar,
  );

  // --- Walls: a spandrel over each face of the arch, running on as splayed wings.
  const reach = [shape.ends[0].reach, shape.ends[1].reach] as const;
  const xs: number[] = [];
  const wing = wingAt(shape);
  const from = crown - reach[0];
  const to = crown + reach[1];
  const n = 72;
  for (let i = 0; i <= n; i++) xs.push(from + ((to - from) * i) / n);
  for (const k of [-1, 1]) xs.push(crown + k * half, crown + k * (half - 1e-4), crown + k * wing);
  xs.sort((a, b) => a - b);
  const splay = (x: number): number => {
    const d = Math.abs(x - crown);
    const r = x < crown ? reach[0] : reach[1];
    return d <= wing ? 0 : (SPLAY * (d - wing)) / (r - wing);
  };
  const top = (x: number): number => laneAt(shape, x);
  const foot = (x: number): number => {
    const d = Math.abs(x - crown);
    return d < half ? centre + Math.sqrt((radius + RING - 0.01) ** 2 - d * d) : FOOT;
  };
  const highest = Math.max(shape.top, ...shape.ends.map((e) => e.land)) + 0.01;
  const P = shape.parapet;
  /** The top of the brickwork at `x`: the parapet, under its coping. */
  const lip = (x: number): number => top(x) + P - 0.14;
  const pierTop = (x: number): number => top(x) + P + 0.12;
  const crest = highest + P + 0.3;

  // --- Walls, parapets, piers and ends, all laid together in level courses from the foot up.
  /** The brickwork from `y0` up to `y1`: null where none of it reaches. */
  const brickwork = (y0: number, y1: number): THREE.Mesh | null => {
    const parts: THREE.BufferGeometry[] = [];
    const add = (x0: number, x1: number, z0: number, z1: number, head: number): void => {
      if (Math.min(head, y1) - y0 < 1e-3) return;
      const b = block(x0, x1, y0, Math.min(head, y1), z0, z1, walls);
      parts.push(b.geometry);
    };
    for (const side of [-1, 1]) {
      const slices: WallSlice[] = xs.map((x) => {
        const lo = Math.max(foot(x), y0);
        return {
          x,
          out: side * (w / 2 + splay(x)),
          in: side * (w / 2 + splay(x) - WALL),
          y0: lo,
          y1: Math.max(lo, Math.min(lip(x), y1)),
        };
      });
      // Below the lane the courses run level; the parapet's run with the slope of the deck.
      const low = slices.map((s) => ({ ...s, y1: Math.max(s.y0, Math.min(s.y1, top(s.x))) }));
      const high = slices.map((s) => {
        const lo = Math.min(s.y1, Math.max(s.y0, top(s.x)));
        return { ...s, y0: lo, y1: s.y1 };
      });
      parts.push(wallGeometry(low));
      parts.push(alongDeck(wallGeometry(high), top));
      for (const x of [from, to]) {
        const z = side * (w / 2 + splay(x) - WALL / 2);
        add(x - 0.27, x + 0.27, z - 0.27, z + 0.27, pierTop(x));
      }
    }
    // The masonry's two ends, which the ramps' earth lies against.
    for (const x of [from, to]) {
      const s = w / 2 + SPLAY - WALL;
      const inward = x < crown ? 0.2 : -0.2;
      // It comes up exactly to the road, which is all there is to see of its top once it is built.
      const head = top(x) + 0.01;
      if (Math.min(head, y1) - y0 < 1e-3) continue;
      const end = block(
        Math.min(x, x + inward),
        Math.max(x, x + inward),
        y0,
        Math.min(head, y1),
        -s,
        s,
        walls,
      );
      parts.push(y1 < head ? end.geometry : withoutTop(end.geometry));
    }
    const some = parts.filter((g) => g.getAttribute('position').count > 0);
    const merged = some.length ? mergeGeometries(some) : null;
    for (const g of parts) g.dispose();
    return merged && mesh(merged, walls);
  };
  // One solid wall for each height it reaches, only the tallest so far shown: stacked slabs
  // would shade one another where they meet.
  const courses: THREE.Group[] = [];
  for (let k = 0; k * COURSE < crest; k++) {
    const course = new THREE.Group();
    course.userData.from = k * COURSE;
    courses.push(course);
    // The level climbs through the middle of the third beat: `pose` has the same sum.
    tasks.push({
      by: (2 + 0.15 + 0.7 * ((k * COURSE) / crest)) / 3,
      make: () => {
        const wall = brickwork(FOOT, (k + 1) * COURSE);
        if (wall) course.add(wall);
      },
    });
  }
  upper.add(...courses);

  // --- The lane and the coping, laid length by length as the walls come up to them.
  const laid = (m: THREE.Mesh, at: number): void => {
    m.userData.at = at;
    upper.add(m);
  };
  const lengths: THREE.Mesh[] = [];
  const edge = (x: number, side: number): [number, number, number] => [
    x,
    top(x) + 0.01,
    side * (w / 2 + splay(x) - WALL),
  ];
  const makeLengths = (): void => {
    for (let i = 0; i < xs.length - 1; i += LENGTH) {
      const part = xs.slice(i, i + LENGTH + 1);
      const road = mesh(
        onEarth(
          ribbonGeometry(
            part.map((x) => edge(x, -1)),
            part.map((x) => edge(x, 1)),
          ),
          () => 1,
        ),
        lane,
      );
      road.castShadow = false;
      lengths.push(road);
      laid(road, Math.max(...part.map(top)));
      for (const side of [-1, 1]) {
        const coping = wallGeometry(
          part.map((x) => ({
            x,
            out: side * (w / 2 + splay(x) + 0.07),
            in: side * (w / 2 + splay(x) - WALL - 0.07),
            y0: lip(x),
            y1: top(x) + P,
          })),
        );
        const stones = mesh(alongDeck(coping, top), stone.coping);
        lengths.push(stones);
        laid(stones, Math.max(...part.map(lip)));
      }
    }
    for (const side of [-1, 1]) {
      for (const x of [from, to]) {
        const z = side * (w / 2 + splay(x) - WALL / 2);
        const y = pierTop(x);
        const cap = block(x - 0.33, x + 0.33, y, y + 0.14, z - 0.33, z + 0.33, dressed);
        lengths.push(cap);
        laid(cap, y);
      }
    }
  };
  tasks.push({ by: (2 + 0.15) / 3, make: makeLengths });
  tasks.push({ by: 2 / 3, make: () => addPinch(pinch, shape, cfg, walls, dressed, soil) });
  bed.castShadow = false; // hidden, and its shadow would stripe the lane just over it
  ring.add(bed);
  // The stones cast none, so an unseen sheet deep in the arch shades what is under the deck.
  const shade = mesh(
    sectorGeometry(crown, centre, radius + 0.03, radius + 0.04, -sweep, sweep, w - 0.04),
    unseen(),
  );
  shade.receiveShadow = false;
  bed.add(shade);

  // Finished, it is drawn as one mesh a material, with its walls in one piece: far fewer draw calls.
  const finished = new THREE.Group();
  group.add(finished);
  const finish = (): void => {
    // Joined as they stand once built, though the banks may still be on their way up.
    const [baseY, pinchY] = [base.position.y, pinch.position.y];
    base.position.y = pinch.position.y = 0;
    const parts = [base, pinch, ring, ...lengths, courses.at(-1) as THREE.Group];
    finished.add(...joined(group, parts));
    base.position.y = baseY;
    pinch.position.y = pinchY;
  };
  // In the order they show, and the whole of it last: a stable sort keeps the rest as listed.
  tasks.sort((a, b) => a.by - b.by);
  tasks.push({ by: 1, make: finish });

  const sunk = springing + 1.6;
  const pose = (t: number): void => {
    while (tasks.length > 0 && (tasks[0] as Task).by <= t) (tasks.shift() as Task).make();
    if (t < 1) tasks.shift()?.make();
    const one = clamp(t * 3);
    const two = clamp(t * 3 - 1);
    const three = clamp(t * 3 - 2);
    base.visible = one > 0;
    base.position.y = -sunk * (1 - one);
    frame.visible = one > 0 && three < 0.4;
    frame.position.y = -sunk * (1 - one);
    strike(three);
    // A pair at a time, one from each side, and then the keystone alone.
    const set = two >= 1 ? closing.length : 2 * Math.floor(two * (pairs + 1));
    closing.forEach((m, i) => (m.visible = i < set));
    bed.visible = two >= 1;
    const rise = clamp((three - 0.15) / 0.7);
    const level = rise * crest;
    const tallest = courses.filter((c) => level > (c.userData.from as number)).length - 1;
    courses.forEach((c, i) => (c.visible = rise > 0 && i === tallest));
    for (const m of lengths) m.visible = level >= (m.userData.at as number);
    const ground = groundShare(t);
    pinch.visible = ground > 0;
    pinch.position.y = -(cfg.towpath.height + 0.25) * (1 - ground);
    const done = t >= 1;
    for (const part of [base, pinch, ring, upper]) if (done) part.visible = false;
    if (!done) ring.visible = upper.visible = true;
    finished.visible = done;
  };
  pose(t);

  return {
    group,
    pose,
    dispose: () => {
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}

/**
 * Striking the centering: its wedges are knocked out, so it drops clear of the arch, and then it
 * comes down into the canal timber by timber, from the boards on top to the posts. Call the
 * returned function with how far through the third beat the building is.
 */
function striking(frame: THREE.Group): (three: number) => void {
  const pieces = (frame.children as THREE.Mesh[])
    .map((m, i) => {
      m.geometry.computeBoundingBox();
      const middle = (m.geometry.boundingBox as THREE.Box3).getCenter(new THREE.Vector3());
      const height = middle.y + m.position.y;
      // Those made about their own middles can tumble as they fall.
      const tumble = m.position.x || m.position.y ? (i % 2 ? 0.9 : -0.9) : 0;
      return { m, height, tumble, y: m.position.y, angle: m.rotation.z };
    })
    .sort((a, b) => b.height - a.height);
  return (three) => {
    const wedges = 0.12 * clamp(three / 0.05);
    pieces.forEach(({ m, height, tumble, y, angle }, i) => {
      const k = clamp((three - 0.08 - (0.2 * i) / pieces.length) / 0.12);
      m.position.y = y - wedges - k * k * (height + 1);
      m.rotation.z = angle + k * tumble;
      m.visible = k < 1;
    });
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
  depth: number,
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
      // All stand on the canal's bed, dry until the works are done.
      const foot = -depth;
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

/** How high the offside's built-out bank stands, and how far back into the land it runs. */
const BANK = 0.08;
const BANK_BACK = 0.75;
/** How far below its front the bank's back edge lies, so that it slopes down into the land. */
const BANK_FALL = 0.25;
/** How deep the bank's ends go down into the land, and over what length. */
const DIVE = 0.5;
const DIVE_LONG = 1.2;
/** How far past the water's edge the offside bank stays level. */
const SHORE = 0.12;
/** Over what width the banks give way to the land at their backs. */
const BLEND = 0.35;

/** Lay the texture of `geo`'s upright faces along the deck, `top`, and not level. */
function alongDeck(geo: THREE.BufferGeometry, top: (x: number) => number): THREE.BufferGeometry {
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < p.count; i++)
    if (Math.abs(n.getY(i)) < 0.7) uv.setY(i, p.getY(i) - top(p.getX(i)));
  return geo;
}

/** `geo` without the faces that make its top. */
function withoutTop(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const p = flat.getAttribute('position');
  flat.computeBoundingBox();
  const head = (flat.boundingBox as THREE.Box3).max.y;
  const keep: number[] = [];
  for (let i = 0; i < p.count; i += 3)
    if ([0, 1, 2].some((j) => p.getY(i + j) < head - 1e-4)) keep.push(i, i + 1, i + 2);
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(flat.attributes)) {
    const size = attr.itemSize;
    const data = new Float32Array(keep.length * size);
    keep.forEach((from, to) => {
      for (let c = 0; c < size; c++) data[to * size + c] = attr.getComponent(from, c);
    });
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  if (flat !== geo) flat.dispose();
  geo.dispose();
  return out;
}

/**
 * The pinched banks: a faced ledge for the towpath, backed with earth over the track the ground
 * still has behind it, and the offside's bank built out to meet it.
 */
function addPinch(
  into: THREE.Group,
  shape: BridgeShape,
  cfg: Config,
  walls: THREE.Material,
  dressed: THREE.Material,
  soil: THREE.Material,
): void {
  const water = edgeOf(cfg.canal);
  // Just over the track the ground is shaped to, where the two overlap.
  const height = cfg.towpath.height + 0.02;
  const behind = water + cfg.towpath.verge + cfg.towpath.width - 0.15;
  const end = shape.width / 2 + PINCH_EASE;
  const n = 48;
  const zs = Array.from({ length: n + 1 }, (_, i) => -end + (2 * end * i) / n);
  /** 0 at the pinch's two ends, 1 from `long` in from them. */
  const inward = (z: number, long: number): number =>
    Math.min(1, Math.max(0, (end - Math.abs(z)) / long));
  /** How far the offside bank is built out over the water at `z`. */
  const builtOut = (z: number): number => pinchAt(shape, z, water, cfg.towpath).offside + water;
  const at = zs.map((z) => ({
    z,
    ...pinchAt(shape, z, water, cfg.towpath),
    // Over the water the bank stays clear of it; its ends go down only as it comes back to the
    // canal's own edge.
    bank: BANK - DIVE * (1 - Math.max(inward(z, DIVE_LONG), Math.min(1, builtOut(z) / 0.15))),
    // The towpath and its stonework dip at their ends, under the land's own towpath, together:
    // one closed shape that rises out of the ground with no step.
    top: height - DIVE * (1 - inward(z, DIVE_LONG)),
  }));
  type At = (typeof at)[number];
  const line = (x: (q: At) => number, y: (q: At) => number) =>
    at.map((q) => [x(q), y(q), q.z] as const);
  /** A strip of ground from one line to another, there as much as `from` and `to` say. */
  const sheet = (
    x0: (q: At) => number,
    x1: (q: At) => number,
    y0: (q: At) => number,
    y1: (q: At) => number,
    [from, to]: readonly [number, number] = [1, 1],
    tow?: (x: number, z: number) => number,
  ): void => {
    const geo = ribbonGeometry(line(x0, y0), line(x1, y1));
    const fade = (x: number, z: number): number => {
      const q = pinchAt(shape, z, water, cfg.towpath);
      const [a, b] = [x0({ ...q, z, bank: 0, top: 0 }), x1({ ...q, z, bank: 0, top: 0 })];
      const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1)));
      return from + (to - from) * t;
    };
    const m = mesh(onEarth(geo, undefined, tow, fade), soil);
    m.castShadow = false;
    into.add(m);
  };
  const wall = (
    x: (q: At) => number,
    lo: (q: At) => number,
    hi: (q: At) => number,
    mat: THREE.Material,
  ): void => {
    const geo = ribbonGeometry(line(x, lo), line(x, hi));
    into.add(mesh(mat === soil ? onEarth(geo) : geo, mat));
  };
  const foot = (): number => FOOT;
  const top = (p: At): number => p.top;
  const covered = (p: At): number => Math.max(p.outer, behind);
  // How far across the track a point of the ledge lies, as the land's own towpath is measured, so
  // that the two run into one another at the pinch's ends.
  const across = (x: number, z: number): number => {
    const q = pinchAt(shape, z, water, cfg.towpath);
    return (x - q.inner) / (q.outer - q.inner);
  };
  sheet(
    (p) => p.inner,
    (p) => p.outer,
    top,
    top,
    [1, 1],
    across,
  );
  sheet((p) => p.outer, covered, top, top, [1, 1], across);
  // Behind the old track it breaks up into the land.
  sheet(covered, (p) => covered(p) + BLEND, top, top, [1, 0], across);
  // The bank is level out to just past the water's edge, and only beyond that, over land, slopes
  // away and breaks up into it: anywhere nearer, the water would show through.
  const landward = -(water + BANK_BACK);
  const shore = -(water + SHORE);
  sheet(
    () => landward,
    () => shore,
    (p) => p.bank - BANK_FALL,
    (p) => p.bank,
    [0, 1],
  );
  sheet(
    () => shore,
    (p) => p.offside,
    (p) => p.bank,
    (p) => p.bank,
  );
  // Each face, with a row of dressed stone along its top.
  const face = (x: (q: At) => number, y: (q: At) => number, out: number): void => {
    wall(x, foot, (p) => y(p) - 0.1, walls);
    wall(
      (p) => x(p) - out * 0.03,
      (p) => y(p) - 0.1,
      (p) => y(p) + 0.02,
      dressed,
    );
  };
  face(
    (p) => p.inner,
    (p) => p.top,
    1,
  );
  face(
    (p) => p.offside,
    (p) => p.bank,
    -1,
  );
}
