import * as THREE from 'three';

/**
 * How far a caster may move, in units, before the shadows are drawn again: an eighth of one texel
 * of the shadow map, too little to see.
 */
const TOLERANCE = 0.01;
/** How far the shadow of anything that sways may fall beyond the thing itself. */
const SHADOW_LENGTH = 6;

/** Values of a mesh's `userData` that say how its shadow changes. */
export interface CasterData {
  /** Counts the changes to its shadow, where its buffers change for other reasons too. */
  castRevision?: number;
  /** For a skinned mesh, how far from its own origin each bone's part reaches. */
  boneReach?: readonly number[];
}

/** Numbers that grow as needed, reused from frame to frame. */
class Row {
  data = new Float64Array(1024);
  length = 0;
  push(v: number): void {
    if (this.length === this.data.length) {
      const bigger = new Float64Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data[this.length++] = v;
  }
}

/** Everything the shadows depend on: exact values, and matrices with how far each one reaches. */
class Casters {
  readonly exact = new Row();
  /** Sixteen numbers a matrix. */
  readonly places = new Row();
  /** For each matrix, how far its part reaches from its origin. */
  readonly reach = new Row();
  /** For each matrix, 1 while the shadow it moves is on screen. */
  readonly seen = new Row();

  clear(): void {
    this.exact.length = this.places.length = this.reach.length = this.seen.length = 0;
  }

  place(m: THREE.Matrix4, reach: number, seen: boolean): void {
    for (const v of m.elements) this.places.push(v);
    this.reach.push(reach);
    this.seen.push(seen ? 1 : 0);
  }
}

/**
 * Decides when the sun's shadows are drawn again. The sun and most of the land stand still, so
 * the last shadows are right until something that casts one has moved, changed or gone. It looks at
 * the scene itself, so nothing that casts a shadow has to say when it moves. What moves off screen
 * waits until it comes into view.
 */
export class ShadowPace {
  private now = new Casters();
  private drawn = new Casters();
  private readonly sphere = new THREE.Sphere();

  /**
   * True when the shadows drawn last no longer match the scene, whose world matrices must be up to
   * date. It takes them to be drawn then. `view` is what the camera sees.
   */
  due(scene: THREE.Object3D, sun: THREE.DirectionalLight, view: THREE.Frustum): boolean {
    const { now } = this;
    now.clear();
    for (const v of [...sun.position.toArray(), ...sun.target.position.toArray()])
      now.exact.push(v);
    now.exact.push(sun.shadow.mapSize.x);
    this.collect(scene, view);
    if (!this.changed()) return false;
    this.now = this.drawn;
    this.drawn = now;
    return true;
  }

  /** Have the shadows drawn next time whatever has moved, as when the graphics chip lost them. */
  reset(): void {
    this.drawn.clear();
  }

  private collect(o: THREE.Object3D, view: THREE.Frustum): void {
    if (!o.visible) return;
    if (o instanceof THREE.Mesh && o.castShadow) this.take(o, view);
    for (const c of o.children) this.collect(c, view);
  }

  private take(m: THREE.Mesh, view: THREE.Frustum): void {
    const { exact } = this.now;
    const geo = m.geometry as THREE.BufferGeometry;
    const data = m.userData as CasterData;
    const position = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
    exact.push(m.id);
    exact.push(geo.id);
    exact.push(position?.version ?? -1);
    exact.push(geo.drawRange.start);
    exact.push(geo.drawRange.count === Infinity ? -1 : geo.drawRange.count);
    if (m instanceof THREE.InstancedMesh)
      exact.push(data.castRevision ?? m.instanceMatrix.version + m.count / 65536);
    if (m instanceof THREE.SkinnedMesh) {
      const seen = this.inView(m.boundingSphere, m, view);
      m.skeleton.bones.forEach((b, i) =>
        this.now.place(b.matrixWorld, data.boneReach?.[i] ?? 1, seen),
      );
      return;
    }
    if (position && !geo.boundingSphere) geo.computeBoundingSphere();
    const s = geo.boundingSphere;
    const seen = m instanceof THREE.InstancedMesh || this.inView(s, m, view);
    this.now.place(m.matrixWorld, s ? s.center.length() + s.radius : 0, seen);
  }

  /** Whether a caster or its shadow could be on screen. */
  private inView(bounds: THREE.Sphere | null, m: THREE.Mesh, view: THREE.Frustum): boolean {
    if (!bounds) return true;
    this.sphere.copy(bounds).applyMatrix4(m.matrixWorld);
    this.sphere.radius += SHADOW_LENGTH;
    return view.intersectsSphere(this.sphere);
  }

  private changed(): boolean {
    const { now, drawn } = this;
    if (now.exact.length !== drawn.exact.length || now.places.length !== drawn.places.length)
      return true;
    for (let i = 0; i < now.exact.length; i++)
      if (now.exact.data[i] !== drawn.exact.data[i]) return true;
    const a = now.places.data;
    const b = drawn.places.data;
    for (let i = 0; i < now.reach.length; i++) {
      if (now.seen.data[i] === 0) continue;
      const at = i * 16;
      let turn = 0;
      let shift = 0;
      for (let k = 0; k < 15; k++) {
        const d = (a[at + k] as number) - (b[at + k] as number);
        if (k < 12) turn += d * d;
        else shift += d * d;
      }
      if (Math.sqrt(shift) + Math.sqrt(turn) * (now.reach.data[i] as number) > TOLERANCE)
        return true;
    }
    return false;
  }
}
