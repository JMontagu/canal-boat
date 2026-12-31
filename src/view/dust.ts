import * as THREE from 'three';

const MAX = 500;

/** Soft dust puffs thrown up by digging. */
export class Dust {
  readonly points: THREE.Points;
  private readonly pos = new Float32Array(MAX * 3);
  private readonly life = new Float32Array(MAX);
  private readonly age = new Float32Array(MAX).fill(1e9);
  private readonly size = new Float32Array(MAX);
  private readonly vel = new Float32Array(MAX * 3);
  private next = 0;
  /** True while any puff may still be in the air, and until its last trace is cleared. */
  private flying = true;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    geo.setAttribute(
      'aLife',
      new THREE.BufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage),
    );
    geo.setAttribute(
      'aSize',
      new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage),
    );
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color('#cdb78f') }, uScale: { value: 400 } },
      vertexShader: /* glsl */ `
        attribute float aLife;
        attribute float aSize;
        varying float vLife;
        uniform float uScale;
        void main() {
          vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (1.0 + (1.0 - aLife) * 1.6) * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.2, d) * vLife * 0.55;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  spawn(x: number, y: number, z: number, count = 3): void {
    this.flying = true;
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      this.pos[i * 3] = x + (Math.random() - 0.5) * 1.2;
      this.pos[i * 3 + 1] = y + 0.2;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 1.2;
      this.vel[i * 3] = (Math.random() - 0.5) * 0.8;
      this.vel[i * 3 + 1] = 0.5 + Math.random() * 0.8;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
      this.age[i] = 0;
      this.life[i] = 0.9 + Math.random() * 0.7;
      this.size[i] = 0.35 + Math.random() * 0.3;
    }
  }

  update(dt: number): void {
    // Nothing to move or draw once the last puff has settled.
    if (!this.flying) return;
    let flying = false;
    const lifeAttr = this.points.geometry.getAttribute('aLife') as THREE.BufferAttribute;
    for (let i = 0; i < MAX; i++) {
      const a = (this.age[i] as number) + dt;
      this.age[i] = a;
      const life = this.life[i] as number;
      if (a >= life) {
        lifeAttr.setX(i, 0);
        continue;
      }
      this.pos[i * 3] = (this.pos[i * 3] as number) + (this.vel[i * 3] as number) * dt;
      this.pos[i * 3 + 1] = (this.pos[i * 3 + 1] as number) + (this.vel[i * 3 + 1] as number) * dt;
      this.pos[i * 3 + 2] = (this.pos[i * 3 + 2] as number) + (this.vel[i * 3 + 2] as number) * dt;
      this.vel[i * 3 + 1] = (this.vel[i * 3 + 1] as number) * (1 - dt * 1.5);
      lifeAttr.setX(i, 1 - a / life);
      flying = true;
    }
    this.flying = flying;
    lifeAttr.needsUpdate = true;
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}
