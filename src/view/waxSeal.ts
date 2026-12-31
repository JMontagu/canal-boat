import * as THREE from 'three';
import type { Pt } from '../core/heightmap';
import { blankHeight, EMBOSS, edgeAt, emblemAt, pressedHeight } from './sealShape';
import { sunlit } from './sunlit';
import type { Frame, View } from './view';

/** What the seal is doing: where it lies, and whether it is held down or has been released on. */
export interface SealLook {
  at: Pt;
  y: number;
  state: 'blank' | 'held' | 'approved';
}

const RINGS = 40;
const SPOKES = 112;
const SQUASH_TIME = 0.07;
/** The stamp bites in over this long. The wax starts to sink into the dirt this far through. */
const STAMP_TIME = 0.1;
const FADE_AT = 0.55;

interface Shape {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  index: number[];
}

/** The wax on a polar grid, unit radius. */
function shapeOf(pressed: boolean): Shape {
  const points: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i <= RINGS; i++) {
    const rho = i / RINGS;
    for (let j = 0; j <= SPOKES; j++) {
      const a = (j / SPOKES) * Math.PI * 2;
      const r = rho * edgeAt(a);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      // The stamp reads upright from the camera's side, its top toward -z.
      const mark = pressed ? emblemAt(x / 0.92, -z / 0.92) : 0;
      const h = pressed ? pressedHeight(rho) + mark * EMBOSS : blankHeight(rho, a);
      points.push(x, h, z);
      // Raised wax catches the light, and the angle of face and rim holds shade.
      const hollow = pressed ? Math.max(0, 1 - Math.abs(rho - 0.66) / 0.09) * (1 - mark) : 0;
      const k = 1 + mark * 0.9 - hollow * 0.4;
      colors.push(k, k, k);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SPOKES; j++) {
      const p = i * (SPOKES + 1) + j;
      const q = p + SPOKES + 1;
      index.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  whole.setIndex(index);
  whole.computeVertexNormals();
  const out: Shape = {
    position: new Float32Array(points),
    normal: (whole.getAttribute('normal').array as Float32Array).slice(),
    color: new Float32Array(colors),
    index,
  };
  whole.dispose();
  return out;
}

/**
 * The red wax seal at the far end of a placed line: a glossy blank dollop. Held, it takes its
 * stamp, and is blank again if let off. Released on, it keeps the stamp and sinks into the dirt.
 */
export class WaxSeal implements View {
  readonly label = 'seal';
  readonly group = new THREE.Group();
  /** How far squashed by a press, from 0 to 1. */
  squash = 0;
  /** Seconds since it was released on, or null while it has not been. */
  age: number | null = null;
  /** While the wax is going, how much of it is left to see, from 1 to 0; otherwise 0. */
  lingering = 0;
  /** How far the stamp is pressed in, from 0 to 1. */
  bite = 0;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly blank = shapeOf(false);
  private readonly stamped = shapeOf(true);
  private drawn = 0;

  constructor(private readonly look: () => SealLook | null) {
    this.mat = sunlit(
      new THREE.MeshStandardMaterial({
        color: '#92101c',
        emissive: '#300204',
        roughness: 0.24,
        vertexColors: true,
        side: THREE.DoubleSide,
        // Blended, not dithered: a slow fade must stay smooth.
        transparent: true,
      }),
    );
    for (const name of ['position', 'normal', 'color'] as const)
      this.geo.setAttribute(name, new THREE.BufferAttribute(this.blank[name].slice(), 3));
    this.geo.setIndex(this.blank.index);
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.group.visible = false;
  }

  update({ dt, cfg }: Frame): void {
    const look = this.look();
    // A new seal starts blank.
    if (look && look.state !== 'approved' && this.age !== null) this.bite = 0;
    if (look && look.state !== 'approved') this.age = null;
    else if (look && this.age === null) this.age = 0;
    else if (this.age !== null) this.age += dt;
    const total = cfg.survey.sealFade;
    if (dt > 0) {
      const down = look?.state === 'held' ? 1 : -1;
      this.squash = Math.min(1, Math.max(0, this.squash + (down * dt) / SQUASH_TIME));
      // Held down or released on, the stamp is in it; let off, it is plain wax again.
      const pressed = down === 1 || this.age !== null ? 1 : -1;
      this.bite = Math.min(1, Math.max(0, this.bite + (pressed * dt) / STAMP_TIME));
    }
    // Once released on, it stays where it was to the end, whatever becomes of the survey.
    const fading = this.age !== null && this.age < total;
    const gone = this.age === null ? 0 : Math.max(0, (this.age / total - FADE_AT) / (1 - FADE_AT));
    const sink = Math.min(1, gone);
    this.lingering = fading ? 1 - sink : 0;
    this.group.visible = this.age === null ? look !== null : fading;
    if (!this.group.visible) return;
    if (look) this.group.position.set(look.at.x, look.y, look.at.z);
    const r = cfg.survey.sealSize / 2;
    const s = this.age === null ? this.squash : 0;
    // Held, it gives a little; going, it flattens into the ground.
    this.group.scale.set(
      r * (1 + 0.08 * s),
      r * (1 - 0.25 * s) * (1 - 0.8 * sink),
      r * (1 + 0.08 * s),
    );
    this.mat.opacity = 1 - sink;
    this.pose(this.bite);
  }

  /** Blank, stamped, or between the two. */
  private pose(stamp: number): void {
    if (stamp === this.drawn) return;
    this.drawn = stamp;
    for (const name of ['position', 'normal', 'color'] as const) {
      const attr = this.geo.getAttribute(name) as THREE.BufferAttribute;
      const out = attr.array as Float32Array;
      // The stamp bites: the dollop flattens into the pressed shape.
      for (let i = 0; i < out.length; i++)
        out[i] = this.blank[name][i]! * (1 - stamp) + this.stamped[name][i]! * stamp;
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.group.removeFromParent();
  }
}
