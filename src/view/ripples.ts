import * as THREE from 'three';

/** Texels along each side of the map, and the units of water it spans. */
const SIZE = 256;
const SPAN = 64;

/**
 * Where the water's surface is disturbed, and how much: a small map over the water near the boat,
 * which the water's shader reads to warp its own surface. Nothing is drawn over the water.
 */
export class RippleMap {
  private readonly data = new Uint8Array(SIZE * SIZE);
  private readonly texture = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RedFormat);
  readonly uniforms = {
    uRippleMap: { value: this.texture },
    uRippleCorner: { value: new THREE.Vector2(-SPAN / 2, -SPAN / 2) },
    uRippleSpan: { value: SPAN },
  };
  private marked = false;

  constructor() {
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  /** Start again, with the map centred on (`x`, `z`), to the nearest texel. */
  clear(x: number, z: number): void {
    const texel = SPAN / SIZE;
    this.uniforms.uRippleCorner.value.set(
      Math.round((x - SPAN / 2) / texel) * texel,
      Math.round((z - SPAN / 2) / texel) * texel,
    );
    if (!this.marked) return;
    this.data.fill(0);
    this.marked = false;
    this.texture.needsUpdate = true;
  }

  /** Disturb the water within `radius` of (`x`, `z`), by up to `strength`, from 0 to 1. */
  stamp(x: number, z: number, radius: number, strength: number): void {
    if (strength <= 0) return;
    const per = SIZE / SPAN;
    const corner = this.uniforms.uRippleCorner.value;
    const [cx, cz] = [(x - corner.x) * per - 0.5, (z - corner.y) * per - 0.5];
    const r = radius * per;
    for (let j = Math.max(0, Math.ceil(cz - r)); j <= Math.min(SIZE - 1, cz + r); j++)
      for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(SIZE - 1, cx + r); i++) {
        const d = ((i - cx) ** 2 + (j - cz) ** 2) / (r * r);
        if (d >= 1) continue;
        const v = Math.round(255 * Math.min(1, strength) * (1 - d));
        if (v <= (this.data[j * SIZE + i] as number)) continue;
        this.data[j * SIZE + i] = v;
        this.marked = true;
        this.texture.needsUpdate = true;
      }
  }

  /** How disturbed the water is at a point, from 0 to 1. */
  at(x: number, z: number): number {
    const corner = this.uniforms.uRippleCorner.value;
    const i = Math.floor(((x - corner.x) * SIZE) / SPAN);
    const j = Math.floor(((z - corner.y) * SIZE) / SPAN);
    if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) return 0;
    return (this.data[j * SIZE + i] as number) / 255;
  }
}

/** The one boat's ripples, on all the water drawn. */
export const rippleMap = new RippleMap();

/**
 * `rippleSlope(xz, time)`: how the disturbed surface tilts there, two trains of short waves
 * crossing, bent by broad noise. Needs `BRUSH_GLSL`.
 */
export const RIPPLE_GLSL = /* glsl */ `
uniform sampler2D uRippleMap;
uniform vec2 uRippleCorner;
uniform float uRippleSpan;
vec2 rippleSlope(vec2 xz, float time) {
  vec2 at = (xz - uRippleCorner) / uRippleSpan;
  if (at.x <= 0.0 || at.y <= 0.0 || at.x >= 1.0 || at.y >= 1.0) return vec2(0.0);
  float much = texture2D(uRippleMap, at).r;
  if (much <= 0.0) return vec2(0.0);
  float bend = softNoise(xz * 0.21);
  float one = cos(dot(xz, vec2(6.0, 3.6)) - time * 3.0 + bend * 14.0);
  float two = cos(dot(xz, vec2(-2.8, 6.8)) - time * 2.3 + bend * 11.0);
  return much * 0.5 * (vec2(0.86, 0.51) * one + vec2(-0.38, 0.92) * two);
}
`;
