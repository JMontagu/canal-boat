import * as THREE from 'three';

export const BEAM_HEIGHT = 18;
export const BEAM_RADIUS = 0.95;
export const MOTE_COUNT = 64;

const GOLD = new THREE.Color('#ffe4a0');
const WARM = new THREE.Color('#ffd27a');

const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uAlpha;
uniform float uPower;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  float h = vUv.y;
  float centre = pow(abs(dot(normalize(vN), normalize(vV))), uPower);
  float fade = smoothstep(0.0, 0.04, h) * (1.0 - smoothstep(0.3, 1.0, h));
  float bands = 0.55 + 0.45 * sin(h * 46.0 - uTime * 3.0 + vUv.x * 12.566);
  float shimmer = 0.75 + 0.25 * sin(uTime * 2.2 + vUv.x * 25.0);
  gl_FragColor = vec4(uColor * (0.9 + 0.5 * bands), uAlpha * centre * fade * bands * shimmer);
}`;

const FLAT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const GLOW_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float core = smoothstep(1.0, 0.0, d);
  float pulse = 0.5 + 0.5 * sin(d * 14.0 - uTime * 3.0);
  gl_FragColor = vec4(uColor, uAlpha * (core * core * 0.6 + core * 0.4 * pulse));
}`;

const MOTE_VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uRise;
uniform float uRadius;
uniform float uScale;
varying float vA;
void main() {
  float t = fract(aSeed * 7.0 + uTime * (0.12 + 0.1 * fract(aSeed * 13.0)));
  float ang = aSeed * 18.85 + uTime * 0.8 + t * 3.0;
  float rad = uRadius * (0.25 + 0.75 * fract(aSeed * 5.0)) * (1.0 - 0.4 * t);
  vec3 p = vec3(cos(ang) * rad, t * uRise, sin(ang) * rad);
  vA = sin(t * 3.14159);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (0.18 + 0.16 * fract(aSeed * 17.0)) * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const MOTE_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  float star = max(smoothstep(1.0, 0.0, d), smoothstep(0.12, 0.0, min(abs(c.x), abs(c.y))) * smoothstep(1.0, 0.2, d));
  gl_FragColor = vec4(uColor, star * vA);
}`;

function additive(extra: THREE.ShaderMaterialParameters): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    // It shows one side at a time or adds up in any order, so it need not be drawn twice.
    forceSinglePass: true,
    fog: false,
    toneMapped: false,
    ...extra,
  });
}

/**
 * The shimmering goal at the dock: a tall banded column of light, a pulsing glow on the ground
 * and rising sparkles. It calls the player to the dock from across the map and settles into a
 * quiet celebration once the canal is joined to it.
 */
export class GoalMarker {
  readonly group = new THREE.Group();
  readonly beam: THREE.Mesh;
  readonly core: THREE.Mesh;
  readonly glow: THREE.Mesh;
  readonly motes: THREE.Points;
  private readonly mats: THREE.ShaderMaterial[] = [];

  constructor() {
    const column = (radius: number, alpha: number, power: number): THREE.Mesh => {
      const geo = new THREE.CylinderGeometry(radius, radius, BEAM_HEIGHT, 28, 1, true);
      geo.translate(0, BEAM_HEIGHT / 2, 0);
      const m = additive({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: GOLD.clone() },
          uAlpha: { value: alpha },
          uPower: { value: power },
        },
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
      });
      this.mats.push(m);
      const mesh = new THREE.Mesh(geo, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 8;
      return mesh;
    };
    this.beam = column(BEAM_RADIUS, 0.5, 1.6);
    this.core = column(0.38, 0.9, 1.2);

    const flat = new THREE.PlaneGeometry(2, 2);
    flat.rotateX(-Math.PI / 2);
    const glowMat = additive({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: GOLD.clone() },
        uAlpha: { value: 0.8 },
      },
      vertexShader: FLAT_VERT,
      fragmentShader: GLOW_FRAG,
    });
    this.mats.push(glowMat);
    this.glow = new THREE.Mesh(flat, glowMat);
    this.glow.position.y = 0.2;
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 8;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTE_COUNT * 3), 3));
    const seeds = new Float32Array(MOTE_COUNT);
    for (let i = 0; i < MOTE_COUNT; i++) seeds[i] = (i + 0.5) / MOTE_COUNT;
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    const moteMat = additive({
      uniforms: {
        uTime: { value: 0 },
        uRise: { value: 10 },
        uRadius: { value: 1.7 },
        uScale: { value: 520 },
        uColor: { value: GOLD.clone() },
      },
      vertexShader: MOTE_VERT,
      fragmentShader: MOTE_FRAG,
    });
    this.mats.push(moteMat);
    this.motes = new THREE.Points(geo, moteMat);
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 9;

    this.group.add(this.beam, this.core, this.glow, this.motes);
  }

  /**
   * `connected`: the canal is joined, so the column goes out and gentle sparkles remain.
   * `hot`: the survey is snapped onto the dock, so the column and glow brighten.
   */
  update(
    pos: { x: number; y: number; z: number },
    connected: boolean,
    hot: boolean,
    time: number,
  ): void {
    this.group.position.set(pos.x, pos.y, pos.z);
    this.beam.visible = !connected;
    this.core.visible = !connected;
    const boost = hot ? 1.5 : 1;
    (this.beam.material as THREE.ShaderMaterial).uniforms.uAlpha!.value = 0.5 * boost;
    (this.core.material as THREE.ShaderMaterial).uniforms.uAlpha!.value = 0.9 * boost;
    const glowU = (this.glow.material as THREE.ShaderMaterial).uniforms;
    glowU.uAlpha!.value = connected ? 0.4 : 0.8 * boost;
    (glowU.uColor!.value as THREE.Color).copy(connected ? WARM : GOLD);
    this.glow.scale.setScalar(connected ? 2.6 : hot ? 4.6 : 3.6 + Math.sin(time * 2.4) * 0.25);
    const moteU = (this.motes.material as THREE.ShaderMaterial).uniforms;
    moteU.uRise!.value = connected ? 4.5 : 10;
    moteU.uRadius!.value = connected ? 2.2 : 1.7;
    (moteU.uColor!.value as THREE.Color).copy(connected ? WARM : GOLD);
    for (const m of this.mats) m.uniforms.uTime!.value = time;
  }

  dispose(): void {
    for (const o of [this.beam, this.core, this.glow]) o.geometry.dispose();
    this.motes.geometry.dispose();
    for (const m of this.mats) m.dispose();
    this.group.removeFromParent();
  }
}
