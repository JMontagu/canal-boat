import * as THREE from 'three';
import type { Pt } from '../core/heightmap';
import { steerStep } from '../core/steering';
import { washTexture } from './inkTextures';
import { INK } from './surveyGuide';
import type { Frame, View } from './view';

const VERT = /* glsl */ `
varying vec2 vXZ;
#include <fog_pars_vertex>
void main() {
  vXZ = position.xz;
  vec4 mvPosition = modelViewMatrix * vec4(position + vec3(0.0, 0.04, 0.0), 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform vec2 uEnd;
uniform vec2 uHead;
uniform float uRadius;
uniform float uWash;
uniform float uAmount;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform sampler2D uMap;
uniform float uHasMap;
varying vec2 vXZ;
#include <fog_pars_fragment>
void main() {
  vec2 r = vXZ - uEnd;
  float fwd = dot(r, uHead);
  float lat = uHead.x * r.y - uHead.y * r.x;
  // Distance outside the nearer turning circle: negative inside it.
  float dc = length(vec2(fwd, abs(lat) - uRadius)) - uRadius;
  float aaF = max(fwidth(fwd), 1e-4);
  float aaC = max(fwidth(dc), 1e-4);
  // The reach: ahead of the end and outside both turning circles, as the steering allows.
  float reach = smoothstep(-aaF, aaF, fwd) * smoothstep(-aaC, aaC, dc);
  // Its edge in ink: the front of each turning circle, and the line abreast of the end beyond them.
  // A pen stroke: a twelfth of a unit wide close up, and never thinner than a pixel and a half.
  float wC = max(0.06, 0.75 * aaC);
  float wF = max(0.06, 0.75 * aaF);
  float inkC = (1.0 - smoothstep(wC - aaC, wC + aaC, abs(dc))) * smoothstep(-aaF, aaF, fwd);
  float inkL = (1.0 - smoothstep(wF - aaF, wF + aaF, abs(fwd))) * step(2.0 * uRadius, abs(lat));
  float ink = max(inkC, inkL);
  vec3 grain = uHasMap > 0.5 ? texture2D(uMap, vXZ / 3.0).rgb : vec3(1.0);
  vec3 col = mix(uPaper * grain, uInk, ink);
  float a = max(reach * uWash, ink * 0.85) * uAmount;
  if (a < 0.002) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** The canal end being held, which the reach is measured from. */
export interface ReachHold {
  end: Pt;
  /** The way the canal points at its end, a unit vector. */
  heading: Pt;
}

/**
 * While the canal end is held on touch, the land the survey line can reach turns to a parchment
 * wash, bounded by the inked turning circles (survey AC-17). The reach is the steering's: ahead of
 * the end and outside both circles of `canal.minRadius`. It is drawn over the terrain's own
 * geometry, so it follows the ground, fades in when the end is picked up and out when the survey
 * ends, over `survey.reachFade` seconds, at `survey.reachWash` opacity.
 */
export class ReachWash implements View {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  /** How much of the wash is showing, from 0 to 1. */
  amount = 0;
  /** The end being held, or null. Set each frame by whoever knows whether it is held. */
  hold: ReachHold | null = null;
  /** The last end held, kept so the wash fades out where it was. */
  private shown: ReachHold | null = null;
  /** The line has just been approved: the wash shows no more than this as it fades. */
  linger = 0;
  private readonly map = washTexture();

  constructor(terrain: THREE.BufferGeometry) {
    if (this.map) {
      this.map.wrapS = THREE.RepeatWrapping;
      this.map.wrapT = THREE.RepeatWrapping;
    }
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uEnd: { value: new THREE.Vector2() },
          uHead: { value: new THREE.Vector2(0, 1) },
          uRadius: { value: 5 },
          uWash: { value: 0.5 },
          uAmount: { value: 0 },
          uPaper: { value: new THREE.Color() },
          uInk: { value: new THREE.Color() },
          uMap: { value: null },
          uHasMap: { value: 0 },
        },
      ]),
      vertexShader: VERT,
      fragmentShader: FRAG,
    });
    const u = this.material.uniforms;
    (u.uPaper as THREE.IUniform).value = INK.parchment.clone();
    (u.uInk as THREE.IUniform).value = INK.valid.clone();
    (u.uMap as THREE.IUniform).value = this.map;
    (u.uHasMap as THREE.IUniform).value = this.map ? 1 : 0;
    this.mesh = new THREE.Mesh(terrain, this.material);
    this.mesh.frustumCulled = false;
    // Over the ground, under the survey line's own wash and ink.
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  update(frame: Frame): void {
    const { survey, canal } = frame.cfg;
    if (this.hold) this.shown = this.hold;
    const goal = this.hold ? 1 : 0;
    const step = survey.reachFade > 0 ? frame.dt / survey.reachFade : 1;
    if (!this.hold && this.linger > 0) this.amount = Math.min(this.amount, this.linger);
    else
      this.amount =
        goal > this.amount
          ? Math.min(goal, this.amount + step)
          : Math.max(goal, this.amount - step);
    this.mesh.visible = this.amount > 0 && this.shown !== null;
    if (!this.mesh.visible || !this.shown) return;
    const u = this.material.uniforms;
    (u.uEnd as THREE.IUniform<THREE.Vector2>).value.set(this.shown.end.x, this.shown.end.z);
    (u.uHead as THREE.IUniform<THREE.Vector2>).value.set(
      this.shown.heading.x,
      this.shown.heading.z,
    );
    (u.uRadius as THREE.IUniform).value = Math.max(0.5, canal.minRadius);
    (u.uWash as THREE.IUniform).value = survey.reachWash;
    (u.uAmount as THREE.IUniform).value = this.amount;
  }

  /**
   * Is `p` (in the terrain's own coordinates) on the land the wash covers? Exactly where the
   * steering can take the line: the shader draws the same test.
   */
  covers(p: Pt, radius: number): boolean {
    const h = this.shown;
    if (!h) return false;
    const behind = { x: h.end.x - h.heading.x, z: h.end.z - h.heading.z };
    return steerStep(h.end, behind, p, radius, 0.5) !== null;
  }

  /** The terrain's geometry is shared, and stays with the terrain. */
  dispose(): void {
    this.material.dispose();
    this.map?.dispose();
    this.mesh.removeFromParent();
  }
}
