import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Config } from '../core/config';
import type { DrumStand } from '../core/drumStand';
import type { Pt } from '../core/heightmap';
import { brassDialTexture, chalkTexture } from './compassFace';
import type { Frame, View } from './view';

/** What the compass is doing: where it stands, whether it can be used, whether it is down. */
export interface CompassLook {
  at: Pt;
  stand: DrumStand;
  shown: boolean;
  /** Pushed into the dirt: held, or a survey is on. */
  pressed: boolean;
}

/** A solid brass button, or a thick brass cap on a narrower plunger. */
export type ButtonStyle = 'solid' | 'plunger';

/** Seconds the button takes to go down or come up. */
const TRAVEL_TIME = 0.16;
const SEGMENTS = 48;
/** The button's radius as a share of the halo's, and how thick the plunger's cap is. */
const BUTTON = 0.8;
const CAP = 0.55;

/**
 * The brass compass as a great button in the canal end. Up, it stands proud above the banks;
 * pressed, it goes down into the dirt until only its face shows. It fades in and out where it is.
 */
export class CompassButton implements View {
  readonly label = 'compass';
  readonly group = new THREE.Group();
  /** How far faded in, from 0 to 1. */
  amount = 0;
  /** How far down it is, from 0 to 1. */
  press = 0;
  private readonly button = new THREE.Group();
  private readonly materials: THREE.Material[];
  private readonly halo: THREE.Mesh;
  private readonly socket: THREE.Mesh;
  private readonly lip: THREE.Mesh;
  private readonly wall: THREE.Mesh;
  private readonly shaft: THREE.Mesh;
  private readonly bevel: THREE.Mesh;
  private readonly dial: THREE.Mesh;
  private readonly pivot: THREE.Mesh;
  private built = '';
  private height = 1;

  constructor(
    private readonly look: () => CompassLook | null,
    private readonly style: ButtonStyle = 'solid',
  ) {
    const lit = (params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...params });
    const dialMap = brassDialTexture();
    const dial = lit({
      map: dialMap,
      emissiveMap: dialMap,
      emissive: '#4a4a4a',
      color: dialMap ? '#ffffff' : '#d6a84a',
      roughness: 0.32,
      metalness: 0.2,
    });
    const brass = lit({ color: '#e0b254', emissive: '#4a3308', roughness: 0.25, metalness: 0.45 });
    // The wall is a deeper brass than the face, so the button's thickness shows.
    const deep = lit({ color: '#9c6c1c', emissive: '#2a1c04', roughness: 0.3, metalness: 0.4 });
    const iron = lit({ color: '#3a332a', roughness: 0.6, metalness: 0.3 });
    const soil = lit({ color: '#6b5138', roughness: 1 });
    const shadow = new THREE.MeshBasicMaterial({ color: '#1f170e' });
    const chalk = new THREE.MeshBasicMaterial({
      map: chalkTexture(),
      color: '#fff6de',
      toneMapped: false,
    });
    this.materials = [dial, brass, deep, iron, soil, shadow, chalk];
    // Dithered, so a fading solid needs no sorting and never shows its far side through itself.
    for (const m of this.materials) m.alphaHash = true;
    const mesh = (m: THREE.Material): THREE.Mesh => new THREE.Mesh(new THREE.BufferGeometry(), m);
    this.halo = mesh(chalk);
    this.socket = mesh(shadow);
    this.lip = mesh(soil);
    this.wall = mesh(deep);
    this.shaft = mesh(iron);
    this.bevel = mesh(brass);
    this.dial = mesh(dial);
    this.pivot = mesh(brass);
    this.wall.castShadow = this.shaft.castShadow = true;
    this.button.add(this.wall, this.shaft, this.bevel, this.dial, this.pivot);
    this.group.add(this.halo, this.socket, this.lip, this.button);
    this.group.visible = false;
  }

  update({ dt, cfg }: Frame): void {
    const look = this.look();
    const shown = look?.shown ?? false;
    const step = (v: number, on: boolean, time: number): number =>
      time <= 0 ? Number(on) : Math.min(1, Math.max(0, v + ((on ? 1 : -1) * dt) / time));
    if (dt > 0) {
      this.amount = step(this.amount, shown, cfg.survey.compassFade);
      this.press = step(this.press, shown && (look?.pressed ?? false), TRAVEL_TIME);
    }
    // A compass fading out holds its place: only one that shows moves to its stand.
    if (look && (shown || this.built === '')) this.stand(look, cfg);
    this.group.visible = this.amount > 0 && this.built !== '';
    for (const m of this.materials) m.opacity = this.amount;
    const eased = this.press * this.press * (3 - 2 * this.press);
    this.button.position.y = this.height + (cfg.survey.compassDown - this.height) * eased;
  }

  private stand({ at, stand }: CompassLook, cfg: Config): void {
    const radius = cfg.survey.compassSize / 2;
    this.group.position.set(at.x, stand.bed, at.z);
    this.height = stand.top - stand.bed;
    const key = `${radius} ${this.height}`;
    if (key === this.built) return;
    this.built = key;
    this.build(radius, this.height);
  }

  /** `r` is the halo's radius, `h` how high the face stands over the bed when up. */
  private build(r: number, h: number): void {
    const b = r * BUTTON;
    const face = b * 0.92;
    const rise = r * 0.1;
    for (const o of [this.halo, this.socket, this.lip, ...this.button.children])
      (o as THREE.Mesh).geometry.dispose();
    const flat = (inner: number, outer: number): THREE.BufferGeometry =>
      new THREE.RingGeometry(inner, outer, SEGMENTS).rotateX(-Math.PI / 2);
    // On the dirt: chalk outermost, turned earth, then the dark slot the button goes down.
    this.halo.geometry = flat(b + r * 0.12, r * 1.08);
    this.halo.position.y = 0.04;
    this.socket.geometry = flat(0, b + r * 0.05);
    this.socket.position.y = 0.03;
    this.lip.geometry = new THREE.TorusGeometry(b + r * 0.09, r * 0.06, 8, SEGMENTS).rotateX(
      Math.PI / 2,
    );
    // The button, built down from its face at 0. What is below the bed is hidden by the ground.
    const tube = (radius: number, from: number, to: number): THREE.BufferGeometry =>
      new THREE.CylinderGeometry(radius, radius, to - from, SEGMENTS, 1, true).translate(
        0,
        (from + to) / 2,
        0,
      );
    const solid = this.style === 'solid';
    this.wall.geometry = tube(b, solid ? -h - 0.1 : -CAP, -0.07);
    this.shaft.geometry = solid
      ? new THREE.BufferGeometry()
      : mergeUnder(tube(b * 0.5, -h - 0.1, -CAP), flat(0, b), -CAP);
    this.bevel.geometry = new THREE.LatheGeometry(
      [
        new THREE.Vector2(b, -0.07),
        new THREE.Vector2(b * 0.975, -0.015),
        new THREE.Vector2(face, 0),
      ],
      SEGMENTS,
    );
    // The face, gently domed, with the dial laid flat over it from above.
    const curve = Array.from({ length: 9 }, (_, i) => {
      const k = 1 - i / 8;
      return new THREE.Vector2(face * k, rise * (1 - k * k));
    });
    const top = new THREE.LatheGeometry(curve, SEGMENTS);
    const at = top.getAttribute('position');
    const uv = top.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, at.getX(i) / (2 * face) + 0.5, -at.getZ(i) / (2 * face) + 0.5);
    this.dial.geometry = top;
    this.pivot.geometry = new THREE.SphereGeometry(r * 0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    this.pivot.position.y = rise;
  }
}

/** The plunger's shaft with the underside of its cap, at height `y`, as one geometry. */
function mergeUnder(
  shaft: THREE.BufferGeometry,
  under: THREE.BufferGeometry,
  y: number,
): THREE.BufferGeometry {
  under.translate(0, y, 0);
  const merged = mergeGeometries([shaft, under]);
  shaft.dispose();
  under.dispose();
  return merged;
}
