import * as THREE from 'three';
import type { Frame, View } from './view';

const VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform float uAmount;
uniform float uTime;
uniform vec3 uColor;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6);
  float shimmer = 0.62 + 0.38 * sin(uTime * 2.6 + vW.x * 1.9 + vW.y * 3.1 + vW.z * 1.7);
  gl_FragColor = vec4(uColor, uAmount * rim * shimmer * 0.7);
}`;

/**
 * A very light edge shimmer on something the player can interact with. It is a thin glow on the
 * silhouette of every part of the object, which comes and goes smoothly as the cursor does. It
 * adds no shadow and no tint to the surface itself.
 */
export class HoverShimmer implements View {
  readonly material: THREE.ShaderMaterial;
  readonly shells: THREE.Mesh[] = [];
  /** How much of the shimmer is showing, from 0 to 1. */
  amount = 0;
  hovered = false;

  constructor(targets: THREE.Object3D[], color = '#fff2c4') {
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        uAmount: { value: 0 },
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(color) },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
    });
    for (const t of targets) {
      const meshes: THREE.Mesh[] = [];
      t.traverse((o) => {
        if (
          o instanceof THREE.Mesh &&
          !(o instanceof THREE.InstancedMesh) &&
          !(o.material instanceof THREE.ShaderMaterial) &&
          !o.userData.noShimmer
        ) {
          meshes.push(o);
        }
      });
      for (const m of meshes) {
        const shell = new THREE.Mesh(m.geometry, this.material);
        shell.renderOrder = 10;
        shell.visible = false;
        shell.frustumCulled = false;
        shell.userData.noShimmer = true;
        m.add(shell);
        this.shells.push(shell);
      }
    }
  }

  update({ dt, time }: Frame): void {
    const target = this.hovered ? 1 : 0;
    this.amount += (target - this.amount) * Math.min(1, dt * 7);
    if (Math.abs(this.amount - target) < 0.004) this.amount = target;
    this.material.uniforms.uAmount!.value = this.amount;
    this.material.uniforms.uTime!.value = time;
    const show = this.amount > 0.004;
    for (const s of this.shells) s.visible = show;
  }

  dispose(): void {
    for (const s of this.shells) s.removeFromParent();
    this.material.dispose();
  }
}
