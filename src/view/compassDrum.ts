import * as THREE from 'three';
import type { Config } from '../core/config';
import type { DrumStand } from '../core/drumStand';
import type { Pt } from '../core/heightmap';
import { brassDialTexture, chalkTexture } from './compassFace';
import { stoneTexture, timberTexture } from './materials';
import { sunlit } from './sunlit';
import type { Frame, View } from './view';

/** What the compass is doing: where it stands, whether it can be used, whether it is held down. */
export interface CompassLook {
  at: Pt;
  stand: DrumStand;
  shown: boolean;
  pressed: boolean;
}

/** Seconds the brass takes to sink or rise. */
const SINK_TIME = 0.07;
/** The stone's coping at the top, in units high. */
const CAP = 0.3;
const SEGMENTS = 48;
/** Radii, as shares of the drum's: the shaft, the dial, and the recess the dial sits in. */
const SHAFT = 0.9;
const DIAL = 0.7;
const RECESS = 0.73;

/** What holds the compass up. */
export type Stand = 'drum' | 'pillar' | 'post' | 'tripod';

/** A surface of revolution from `a` to `b`, each a radius and a height, with UVs in world units. */
function band(a: [number, number], b: [number, number], radius: number): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry([new THREE.Vector2(...a), new THREE.Vector2(...b)], SEGMENTS);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * 2 * Math.PI * radius, uv.getY(i) * long);
  return geo;
}

/**
 * The brass compass in the top of its stone drum, standing in the canal end. It fades in and out
 * where it stands, and its brass sinks while pressed.
 */
export class CompassDrum implements View {
  readonly label = 'compass';
  readonly group = new THREE.Group();
  /** How far faded in, from 0 to 1. */
  amount = 0;
  /** How far the brass is down, from 0 to 1. */
  press = 0;
  private readonly drum = new THREE.Group();
  private readonly brass = new THREE.Group();
  private readonly stone: THREE.MeshStandardMaterial;
  private readonly materials: THREE.Material[];
  private readonly stoneMeshes: THREE.Mesh[] = [];
  private readonly halo: THREE.Mesh;
  private readonly dial: THREE.Mesh;
  private readonly bezel: THREE.Mesh;
  private readonly pivot: THREE.Mesh;
  private built = '';
  private radius = 1;
  private height = 1;

  constructor(
    private readonly look: () => CompassLook | null,
    private readonly style: Stand = 'drum',
  ) {
    const own = <T extends THREE.Material>(m: T): T => {
      // Dithered, so a fading solid needs no sorting and never shows its far side through itself.
      m.alphaHash = true;
      return m;
    };
    this.stone = own(
      sunlit(
        new THREE.MeshStandardMaterial({
          ...(style === 'drum'
            ? { map: stoneTexture(), color: '#cfc5b0' }
            : style === 'pillar'
              ? { map: chalkTexture(), color: '#b9ae97' }
              : { map: timberTexture(), color: '#b58f66' }),
          roughness: 0.95,
          side: THREE.DoubleSide,
        }),
      ),
    );
    const dialMap = brassDialTexture();
    const dial = own(
      new THREE.MeshStandardMaterial({
        map: dialMap,
        emissiveMap: dialMap,
        emissive: '#4a4a4a',
        color: dialMap ? '#ffffff' : '#d6a84a',
        roughness: 0.32,
        metalness: 0.2,
      }),
    );
    const brass = own(
      new THREE.MeshStandardMaterial({
        color: '#e0b254',
        emissive: '#4a3308',
        roughness: 0.25,
        metalness: 0.45,
      }),
    );
    const chalk = own(
      new THREE.MeshBasicMaterial({ map: chalkTexture(), color: '#fff6de', toneMapped: false }),
    );
    this.materials = [this.stone, dial, brass, chalk];
    this.halo = new THREE.Mesh(new THREE.BufferGeometry(), chalk);
    this.dial = new THREE.Mesh(new THREE.BufferGeometry(), dial);
    this.bezel = new THREE.Mesh(new THREE.BufferGeometry(), brass);
    this.pivot = new THREE.Mesh(new THREE.BufferGeometry(), brass);
    this.brass.add(this.dial, this.bezel, this.pivot);
    this.group.add(this.drum, this.halo, this.brass);
    this.group.visible = false;
  }

  update({ dt, cfg }: Frame): void {
    const look = this.look();
    const shown = look?.shown ?? false;
    const step = (v: number, on: boolean, time: number): number =>
      time <= 0 ? Number(on) : Math.min(1, Math.max(0, v + ((on ? 1 : -1) * dt) / time));
    if (dt > 0) {
      this.amount = step(this.amount, shown, cfg.survey.compassFade);
      this.press = step(this.press, shown && (look?.pressed ?? false), SINK_TIME);
    }
    // A compass fading out holds its place: only one that shows moves to its stand.
    if (look && (shown || this.built === '')) this.stand(look, cfg);
    this.group.visible = this.amount > 0 && this.built !== '';
    for (const m of this.materials) m.opacity = this.amount;
    for (const m of this.stoneMeshes) m.castShadow = this.amount > 0.5;
    this.brass.position.y = this.height - this.press * cfg.survey.compassSink;
  }

  private stand({ at, stand }: CompassLook, cfg: Config): void {
    const radius = cfg.survey.compassSize / 2;
    const height = stand.top - stand.bed;
    this.group.position.set(at.x, stand.bed, at.z);
    const key = `${radius} ${height} ${cfg.survey.compassSink}`;
    if (key === this.built) return;
    this.built = key;
    this.radius = radius;
    this.height = height;
    this.build(cfg.survey.compassSink);
  }

  private build(sink: number): void {
    const r = this.radius;
    const h = this.height;
    for (const m of this.stoneMeshes) m.geometry.dispose();
    this.stoneMeshes.length = 0;
    this.drum.clear();
    const lip = r * 0.97;
    const hole = r * RECESS;
    const floor = h - sink - 0.1;
    const add = (geo: THREE.BufferGeometry): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, this.stone);
      mesh.receiveShadow = true;
      this.stoneMeshes.push(mesh);
      this.drum.add(mesh);
      return mesh;
    };
    // Each is a profile from the bed up to the recess the dial sits in.
    const top: Array<[number, number]> = [
      [r, h - 0.06],
      [lip, h],
      [hole, h],
      [hole, floor],
      [0, floor],
    ];
    const profiles: Record<Stand, Array<[number, number]>> = {
      drum: [[r * SHAFT, 0], [r * SHAFT, h - CAP], [r, h - CAP + 0.06], ...top],
      // A turned pillar of dressed stone: a plinth, a slender waist and a moulded head.
      pillar: [
        [r * 0.85, 0],
        [r * 0.85, 0.22],
        [r * 0.55, 0.42],
        [r * 0.42, h - 0.55],
        [r * 0.56, h - 0.45],
        [r * 0.5, h - 0.36],
        [r, h - 0.2],
        ...top,
      ],
      // A squared oak stump with a broad turned head.
      post: [[r * 0.45, 0], [r * 0.4, h - 0.3], [r, h - 0.22], ...top],
      tripod: [[0, h - 0.3], [r * 0.7, h - 0.26], ...top],
    };
    const profile = profiles[this.style];
    for (let i = 1; i < profile.length; i++) add(band(profile[i - 1]!, profile[i]!, r));
    if (this.style === 'tripod') {
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.5;
        const head = new THREE.Vector3(Math.cos(a) * r * 0.35, h - 0.25, Math.sin(a) * r * 0.35);
        const foot = new THREE.Vector3(Math.cos(a) * r * 0.95, 0, Math.sin(a) * r * 0.95);
        const span = head.clone().sub(foot);
        const leg = add(new THREE.CylinderGeometry(0.11, 0.06, span.length(), 8));
        leg.position.copy(foot).addScaledVector(span, 0.5);
        leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), span.normalize());
      }
    }
    for (const m of [this.halo, this.dial, this.bezel, this.pivot]) m.geometry.dispose();
    this.halo.geometry = new THREE.RingGeometry(r * 0.78, lip, SEGMENTS).rotateX(-Math.PI / 2);
    this.halo.position.y = h + 0.012;
    this.dial.geometry = new THREE.CircleGeometry(r * DIAL, SEGMENTS).rotateX(-Math.PI / 2);
    this.dial.position.y = 0.02;
    this.bezel.geometry = new THREE.TorusGeometry(r * DIAL, r * 0.045, 8, SEGMENTS).rotateX(
      Math.PI / 2,
    );
    this.bezel.position.y = 0.02;
    this.pivot.geometry = new THREE.SphereGeometry(r * 0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    this.pivot.position.y = 0.02;
  }
}
