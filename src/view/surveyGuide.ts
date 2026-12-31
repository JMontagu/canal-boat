import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Phase } from '../core/game';
import type { PathSketch } from '../core/pathPreview';
import type { DigPlan } from '../core/routePlanner';
import type { Heightmap, Pt } from '../core/heightmap';
import { GoalMarker } from './goal';
import { PathCutouts } from './pathCutouts';
import {
  bannerTexture,
  compassRingTexture,
  compassRoseTexture,
  stationTexture,
  tagTexture,
  waxSealTexture,
  washTexture,
} from './inkTextures';

/** The ink and paper colours of the survey, as on a plan drawn in the 1700s. */
export const INK = {
  /** Iron-gall ink: a line that can be dug. */
  valid: new THREE.Color('#2b2015'),
  validHot: new THREE.Color('#150e07'),
  /** Cinnabar: out of reach. */
  tight: new THREE.Color('#a8382a'),
  /** Ochre: something is in the way. */
  blocked: new THREE.Color('#a9741c'),
  washValid: new THREE.Color('#ead8a6'),
  washTight: new THREE.Color('#e0a898'),
  washBlocked: new THREE.Color('#e0bf74'),
  /** The dock mark, in gilt ink, and the wax seal that marks the canal complete. */
  dock: new THREE.Color('#8a5f14'),
  seal: new THREE.Color('#9c2f24'),
  parchment: new THREE.Color('#f1e4c2'),
  stake: new THREE.Color('#3a2a1c'),
};

/** The ink a survey line is drawn in: iron-gall, or a colour that says why it can't be dug. */
export const inkOf = (status: DigPlan['status']): THREE.Color =>
  status === 'tooTight' ? INK.tight : status === 'blocked' ? INK.blocked : INK.valid;

const MAX_POINTS = 700;
const MAX_FLAGS = 320;
const CIRCLE_POINTS = 72;
const INK_QUADS = 5200;
const LIFT = 0.14;
const WASH_OPACITY = 0.62;
const INK_OPACITY = 0.92;
/** Length of the highlighted buildable line shown when hovering the canal end. */
export const HOVER_LINE = 8;

export interface GuideState {
  phase: Phase;
  /** The canal end, the snap point a survey starts from. Null when there is nothing to pick up. */
  end: Pt | null;
  heading: Pt | null;
  /** The cursor is over the canal end. */
  endHot: boolean;
  /**
   * The end is held on touch and the finger has not aimed yet: a short straight line runs ahead
   * of it, as when the cursor is over it (survey AC-17).
   */
  holdLine: boolean;
  /** The survey line being laid, while surveying. */
  plan: DigPlan | null;
  /** Stakes to stand along the line. */
  flags: Pt[];
  /** The line has just been approved: how much of it still shows as it fades, from 1 to 0. */
  linger?: number;
  /** The wax seal lies at the end of the line, in place of its target ring. */
  sealed?: boolean;
  /** The survey is snapped onto the dock. */
  dockHot: boolean;
  dock: Pt;
  /** The dug canal is joined to the dock. */
  connected: boolean;
  /** Digging is possible: the lock is closed. */
  editable: boolean;
  /** The village path's bridges and re-routes the survey line would need, while surveying. */
  pathSketch: PathSketch | null;
}

/** Quads written into a fixed buffer, drawn as thin ink strokes. */
class InkStrips {
  readonly pos = new Float32Array(INK_QUADS * 18);
  used = 0;

  reset(): void {
    this.used = 0;
  }

  get quads(): number {
    return this.used / 18;
  }

  quad(a: number[], b: number[], c: number[], d: number[]): void {
    if (this.used + 18 > this.pos.length) return;
    this.pos.set([...a, ...b, ...c, ...b, ...d, ...c], this.used);
    this.used += 18;
  }
}

/** A faint hand-drawn waver, so ruled lines do not look machine-made. */
const wobble = (s: number, k: number): number =>
  0.035 * Math.sin(s * 2.9 + k) + 0.02 * Math.sin(s * 7.3 + k * 2);

/**
 * The survey tool, drawn as ink on a paper plan laid over the land. The canal end is marked by
 * `CanalEndRing`; hovering it shows the buildable line. A survey draws the route as a parchment wash
 * between inked banks, a dashed centre line and chain ticks, with a stake and inked tag at each
 * station. Out of reach shows the turning circles as compass arcs in cinnabar. The dock is a
 * compass rose that is sealed in red wax when the canal reaches it. Stakes are pulled up as the
 * crew digs past them. Where the line would cross the village path, paper cut-outs show the
 * bridges and re-routed path it would need.
 */
export class SurveyGuide {
  readonly group = new THREE.Group();
  private readonly washGeo = new THREE.BufferGeometry();
  private readonly washMat: THREE.MeshBasicMaterial;
  private readonly wash: THREE.Mesh;
  private readonly washPos = new Float32Array(MAX_POINTS * 2 * 3);
  private readonly washUv = new Float32Array(MAX_POINTS * 2 * 2);
  private readonly strips = new InkStrips();
  private readonly inkGeo = new THREE.BufferGeometry();
  private readonly inkMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: INK_OPACITY,
    depthWrite: false,
    side: THREE.DoubleSide,
    // It shows one side at a time or adds up in any order, so it need not be drawn twice.
    forceSinglePass: true,
  });
  private readonly ink: THREE.Mesh;
  /** The two turning circles, drawn as dashed compass arcs. */
  readonly circles: THREE.Line[] = [];
  private readonly arcMat = new THREE.LineDashedMaterial({
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    dashSize: 0.5,
    gapSize: 0.32,
  });
  /** One material for each turning circle, so the one the cursor is near can glow. */
  private readonly circleMats = [0, 1].map(
    () =>
      new THREE.LineDashedMaterial({
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        dashSize: 0.5,
        gapSize: 0.32,
      }),
  );
  /** The turning circles' opacities as last drawn, to fade them from. */
  private circleShown = [0, 0];
  private readonly link: THREE.Line;
  private readonly linkPos = new Float32Array(6);
  readonly targetRing: THREE.Mesh;
  readonly dockRing: THREE.Mesh;
  /** The surveyor's staff and banner that stand at the dock until the canal is joined to it. */
  readonly beacon = new THREE.Group();
  /** The shimmering goal: a column of light, a glow and sparkles at the dock. */
  readonly goal = new GoalMarker();
  /** Paper cut-outs of the bridges and re-routed path the survey line would need. */
  readonly cutouts: PathCutouts;
  private readonly banner: THREE.Mesh;
  readonly poles: THREE.InstancedMesh;
  /** Paper tags hanging from the stakes. */
  readonly pennants: THREE.InstancedMesh;
  /** Ink circles on the ground at each station. */
  readonly marks: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly roseTex = compassRoseTexture();
  private readonly sealTex = waxSealTexture();
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(
    private readonly hm: Heightmap,
    seed = 0,
  ) {
    const own = <T extends { dispose(): void } | null>(x: T): T => {
      if (x) this.disposables.push(x);
      return x;
    };
    this.cutouts = new PathCutouts(hm, { ink: INK.valid, paper: INK.parchment }, seed);

    // Parchment wash under the line.
    const index: number[] = [];
    for (let i = 0; i < MAX_POINTS - 1; i++) {
      const a = i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    this.washGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.washPos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.washGeo.setAttribute(
      'uv',
      new THREE.BufferAttribute(this.washUv, 2).setUsage(THREE.DynamicDrawUsage),
    );
    this.washGeo.setIndex(index);
    this.washGeo.setDrawRange(0, 0);
    this.washMat = new THREE.MeshBasicMaterial({
      map: own(washTexture()),
      transparent: true,
      opacity: WASH_OPACITY,
      depthWrite: false,
      side: THREE.DoubleSide,
      // It shows one side at a time or adds up in any order, so it need not be drawn twice.
      forceSinglePass: true,
    });
    this.wash = new THREE.Mesh(this.washGeo, this.washMat);
    this.wash.frustumCulled = false;
    this.wash.renderOrder = 5;

    // Ink strokes over the wash.
    this.inkGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.strips.pos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.inkGeo.setDrawRange(0, 0);
    this.ink = new THREE.Mesh(this.inkGeo, this.inkMat);
    this.ink.frustumCulled = false;
    this.ink.renderOrder = 6;

    // Compass arcs for the turning circles, and the link to the cursor.
    for (let c = 0; c < 2; c++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array((CIRCLE_POINTS + 1) * 3), 3),
      );
      const line = new THREE.Line(g, this.circleMats[c] as THREE.Material);
      line.frustumCulled = false;
      line.renderOrder = 6;
      line.visible = false;
      this.circles.push(line);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.linkPos, 3));
    this.link = new THREE.Line(lg, this.arcMat);
    this.link.frustumCulled = false;
    this.link.renderOrder = 6;
    this.link.visible = false;

    // Marks drawn flat on the ground.
    const flat = new THREE.PlaneGeometry(2, 2);
    flat.rotateX(-Math.PI / 2);
    const mark = (map: THREE.Texture | null): THREE.Mesh => {
      const m = new THREE.Mesh(
        flat,
        new THREE.MeshBasicMaterial({
          map,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          side: THREE.DoubleSide,
          // It shows one side at a time or adds up in any order, so it need not be drawn twice.
          forceSinglePass: true,
        }),
      );
      m.renderOrder = 7;
      m.visible = false;
      m.frustumCulled = false;
      return m;
    };
    const ringTex = own(compassRingTexture());
    this.targetRing = mark(ringTex);
    this.dockRing = mark(this.roseTex);
    own(this.roseTex);
    own(this.sealTex);

    // Surveyor's staff at the dock.
    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 5.2, 6),
      new THREE.MeshBasicMaterial({ color: INK.stake }),
    );
    staff.position.y = 2.6;
    this.banner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1),
      new THREE.MeshBasicMaterial({
        map: own(bannerTexture()),
        color: INK.parchment,
        side: THREE.DoubleSide,
      }),
    );
    this.banner.position.set(0.78, 4.6, 0);
    this.beacon.add(staff, this.banner);
    this.beacon.visible = false;
    this.beacon.renderOrder = 7;

    // Stakes, paper tags and ground marks, one of each per station.
    const pole = new THREE.CylinderGeometry(0.03, 0.04, 1.25, 5);
    pole.translate(0, 0.62, 0);
    this.poles = new THREE.InstancedMesh(
      pole,
      new THREE.MeshBasicMaterial({ color: INK.stake }),
      MAX_FLAGS,
    );
    const tag = new THREE.PlaneGeometry(0.5, 0.34);
    tag.translate(0.27, 1.02, 0);
    this.pennants = new THREE.InstancedMesh(
      tag,
      new THREE.MeshBasicMaterial({
        map: own(tagTexture()),
        color: INK.parchment,
        side: THREE.DoubleSide,
      }),
      MAX_FLAGS,
    );
    const stationFlat = new THREE.PlaneGeometry(1, 1);
    stationFlat.rotateX(-Math.PI / 2);
    this.marks = new THREE.InstancedMesh(
      stationFlat,
      new THREE.MeshBasicMaterial({
        map: own(stationTexture()),
        color: INK.valid,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        // It shows one side at a time or adds up in any order, so it need not be drawn twice.
        forceSinglePass: true,
      }),
      MAX_FLAGS,
    );
    this.marks.renderOrder = 7;
    for (const f of [this.poles, this.pennants, this.marks]) {
      f.count = 0;
      f.frustumCulled = false;
    }

    this.group.add(
      this.wash,
      this.ink,
      ...this.circles,
      this.link,
      this.targetRing,
      this.dockRing,
      this.beacon,
      this.goal.group,
      this.cutouts.group,
      this.marks,
      this.poles,
      this.pennants,
    );
  }

  update(state: GuideState, cfg: Config, time: number): void {
    const pulse = 1 + Math.sin(time * 3) * 0.06;
    const surveying = state.phase === 'surveying';
    const showTool =
      state.editable &&
      (state.phase === 'idle' || state.phase === 'surveying') &&
      state.end !== null;
    const end = state.end;

    // The line: the survey, or the buildable line when hovering the end or holding it on touch.
    let line: Pt[] = [];
    let ink = INK.valid;
    let wash = INK.washValid;
    const plan = state.plan;
    const straight =
      showTool &&
      ((state.phase === 'idle' && state.endHot) || (surveying && state.holdLine)) &&
      end !== null &&
      state.heading !== null;
    if (straight && end && state.heading) {
      for (let k = 0; k <= HOVER_LINE * 2; k++) {
        line.push({ x: end.x + state.heading.x * k * 0.5, z: end.z + state.heading.z * k * 0.5 });
      }
    } else if (showTool && surveying && plan && plan.status !== 'none') {
      line = [plan.origin, ...plan.points];
      ink = inkOf(plan.status);
      if (plan.status === 'tooTight') wash = INK.washTight;
      else if (plan.status === 'blocked') wash = INK.washBlocked;
    }
    // An approved line stays as it was drawn while it fades with its seal (survey AC-37).
    const linger = surveying ? 0 : (state.linger ?? 0);
    this.washMat.opacity = WASH_OPACITY * (linger || 1);
    this.inkMat.opacity = INK_OPACITY * (linger || 1);
    if (!linger) {
      this.washMat.color.copy(wash);
      this.inkMat.color.copy(ink);
      this.arcMat.color.copy(ink);
      this.fillWash(line, cfg.canal.width / 2);
      this.drawInk(line, cfg.canal.width / 2);
    }

    // The turning circles. Out of reach they are struck firmly in red with a line to the cursor.
    // Otherwise, while surveying, they show faintly as a guide to survey gravity, and the one the
    // cursor is near glows more strongly the harder gravity pulls the line onto it.
    const tight = showTool && surveying && plan?.status === 'tooTight' && plan.circles !== null;
    const guides =
      showTool &&
      surveying &&
      cfg.survey.showGuides &&
      plan !== null &&
      plan.circles !== null &&
      plan.status !== 'none';
    const showCircles = tight || guides;
    for (const [k, c] of this.circles.entries()) {
      if (!linger) c.visible = showCircles;
      else this.circleMats[k]!.opacity = this.circleShown[k]! * linger;
    }
    this.link.visible = tight;
    if (showCircles && plan?.circles) {
      this.arc(this.circles[0] as THREE.Line, plan.circles.left, cfg.canal.minRadius);
      this.arc(this.circles[1] as THREE.Line, plan.circles.right, cfg.canal.minRadius);
      const h = plan.circles.heading;
      const lat = h.x * (plan.target.z - plan.origin.z) - h.z * (plan.target.x - plan.origin.x);
      const near = lat >= 0 ? 0 : 1;
      this.circleMats.forEach((m, k) => {
        m.color.copy(ink);
        m.opacity = tight ? 0.9 : k === near ? 0.2 + 0.7 * plan.pull : 0.14;
        this.circleShown[k] = m.opacity;
      });
    }
    if (tight && plan?.circles) {
      const y0 = this.hm.surfaceAt(plan.origin.x, plan.origin.z) + LIFT;
      const y1 = this.hm.surfaceAt(plan.target.x, plan.target.z) + LIFT;
      this.linkPos.set([plan.origin.x, y0, plan.origin.z, plan.target.x, y1, plan.target.z]);
      (this.link.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      this.link.computeLineDistances();
    }

    // Where the survey is aiming.
    this.targetRing.visible =
      showTool && surveying && !state.sealed && plan !== null && plan.status !== 'none';
    if (this.targetRing.visible && plan) {
      this.tint(this.targetRing, ink);
      const at = plan.status === 'blocked' && plan.blockedAt ? plan.blockedAt : plan.target;
      this.place(this.targetRing, at, 1.0 * cfg.survey.markerSize);
    }

    // The dock: a gilt compass rose to aim at, sealed in red wax once the canal is joined to it.
    const dockMat = this.dockRing.material as THREE.MeshBasicMaterial;
    const dockMap = state.connected ? this.sealTex : this.roseTex;
    if (dockMat.map !== dockMap) {
      dockMat.map = dockMap;
      dockMat.needsUpdate = true;
    }
    this.tint(this.dockRing, state.connected ? INK.seal : INK.dock);
    this.dockRing.visible = true;
    const dockScale = state.connected ? 1.5 : state.dockHot ? 2.8 : 2.1 * pulse;
    this.place(this.dockRing, state.dock, dockScale);
    this.beacon.visible = !state.connected;
    this.beacon.position.set(
      state.dock.x,
      this.hm.surfaceAt(state.dock.x, state.dock.z),
      state.dock.z,
    );
    this.banner.rotation.y = Math.sin(time * 1.6) * 0.25;
    this.goal.update(
      {
        x: state.dock.x,
        y: this.hm.surfaceAt(state.dock.x, state.dock.z),
        z: state.dock.z,
      },
      state.connected,
      state.dockHot,
      time,
    );

    this.updateStakes(state.flags, time, cfg.survey.markerSize);

    // The bridges and re-routed path the line would need, as paper cut-outs on the ground.
    this.cutouts.update(showTool && surveying ? state.pathSketch : null, cfg);
  }

  /** Total stakes currently standing. */
  get flagCount(): number {
    return this.poles.count;
  }

  dispose(): void {
    this.washGeo.dispose();
    this.washMat.dispose();
    this.inkGeo.dispose();
    this.inkMat.dispose();
    this.arcMat.dispose();
    for (const m of this.circleMats) m.dispose();
    for (const c of this.circles) c.geometry.dispose();
    this.link.geometry.dispose();
    for (const r of [this.targetRing, this.dockRing]) (r.material as THREE.Material).dispose();
    this.targetRing.geometry.dispose();
    this.beacon.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    for (const f of [this.poles, this.pennants, this.marks]) {
      f.geometry.dispose();
      (f.material as THREE.Material).dispose();
    }
    this.goal.dispose();
    this.cutouts.dispose();
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }

  private tint(mesh: THREE.Mesh, color: THREE.Color): void {
    (mesh.material as THREE.MeshBasicMaterial).color.copy(color);
  }

  private updateStakes(flags: Pt[], time: number, size: number): void {
    const n = Math.min(flags.length, MAX_FLAGS);
    for (let i = 0; i < n; i++) {
      const p = flags[i] as Pt;
      const y = this.hm.surfaceAt(p.x, p.z);
      this.dummy.position.set(p.x, y, p.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(size);
      this.dummy.updateMatrix();
      this.poles.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.set(p.x, y + LIFT, p.z);
      this.dummy.scale.setScalar(0.46 * size);
      this.dummy.updateMatrix();
      this.marks.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.set(p.x, y, p.z);
      this.dummy.scale.setScalar(size);
      this.dummy.rotation.y = Math.sin(time * 2.4 + i * 1.7) * 0.35 + 0.4;
      this.dummy.updateMatrix();
      this.pennants.setMatrixAt(i, this.dummy.matrix);
    }
    for (const f of [this.poles, this.pennants, this.marks]) {
      f.count = n;
      f.instanceMatrix.needsUpdate = true;
    }
  }

  private frames(line: Pt[]): {
    nx: number[];
    nz: number[];
    tx: number[];
    tz: number[];
    cum: number[];
  } {
    const n = line.length;
    const nx: number[] = [];
    const nz: number[] = [];
    const tx: number[] = [];
    const tz: number[] = [];
    const cum: number[] = [0];
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)] as Pt;
      const b = line[Math.min(n - 1, i + 1)] as Pt;
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      tx.push(dx);
      tz.push(dz);
      nx.push(-dz);
      nz.push(dx);
      if (i > 0) {
        const p = line[i - 1] as Pt;
        const q = line[i] as Pt;
        cum.push((cum[i - 1] as number) + Math.hypot(q.x - p.x, q.z - p.z));
      }
    }
    return { nx, nz, tx, tz, cum };
  }

  /** The parchment wash laid between the banks. */
  private fillWash(line: Pt[], half: number): void {
    const n = Math.min(line.length, MAX_POINTS);
    const f = this.frames(line.slice(0, n));
    for (let i = 0; i < n; i++) {
      const p = line[i] as Pt;
      const w = half + 0.15;
      const nxi = f.nx[i] as number;
      const nzi = f.nz[i] as number;
      const lx = p.x + nxi * w;
      const lz = p.z + nzi * w;
      const rx = p.x - nxi * w;
      const rz = p.z - nzi * w;
      this.washPos.set(
        [lx, this.hm.surfaceAt(lx, lz) + LIFT, lz, rx, this.hm.surfaceAt(rx, rz) + LIFT, rz],
        i * 6,
      );
      const v = (f.cum[i] as number) / 3;
      this.washUv.set([0, v, 1, v], i * 4);
    }
    this.washGeo.setDrawRange(0, Math.max(0, n - 1) * 6);
    for (const name of ['position', 'uv']) {
      (this.washGeo.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /**
   * Inked banks, a dashed centre line, and chain ticks every unit with a longer cross-tick every
   * five, with a bar across each end, like the survey plans of the canal age.
   */
  private drawInk(line: Pt[], half: number): void {
    const s = this.strips;
    s.reset();
    const n = Math.min(line.length, MAX_POINTS);
    if (n >= 2) {
      const pts = line.slice(0, n);
      const f = this.frames(pts);
      const total = f.cum[n - 1] as number;
      const y = (x: number, z: number): number => this.hm.surfaceAt(x, z) + LIFT + 0.02;
      const at = (
        d: number,
      ): { x: number; z: number; tx: number; tz: number; nx: number; nz: number } => {
        let lo = 0;
        let hi = n - 1;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if ((f.cum[mid] as number) <= d) lo = mid;
          else hi = mid;
        }
        const span = (f.cum[hi] as number) - (f.cum[lo] as number) || 1;
        const t = Math.min(1, Math.max(0, (d - (f.cum[lo] as number)) / span));
        const a = pts[lo] as Pt;
        const b = pts[hi] as Pt;
        return {
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          tx: (f.tx[lo] as number) * (1 - t) + (f.tx[hi] as number) * t,
          tz: (f.tz[lo] as number) * (1 - t) + (f.tz[hi] as number) * t,
          nx: (f.nx[lo] as number) * (1 - t) + (f.nx[hi] as number) * t,
          nz: (f.nz[lo] as number) * (1 - t) + (f.nz[hi] as number) * t,
        };
      };
      // A short stroke from lateral offset l0 to l1 at distance d, `t` thick along the line.
      const cross = (d: number, l0: number, l1: number, t: number): void => {
        const p = at(d);
        const c = (l: number, k: number): number[] => {
          const x = p.x + p.nx * l + p.tx * k;
          const z = p.z + p.nz * l + p.tz * k;
          return [x, y(x, z), z];
        };
        s.quad(c(l0, -t), c(l1, -t), c(l0, t), c(l1, t));
      };
      // A stroke along the line between distances d0 and d1 at lateral offset l, `t` thick.
      const along = (d0: number, d1: number, l: number, t: number, k: number): void => {
        const a = at(d0);
        const b = at(d1);
        const lw0 = l + wobble(d0, k);
        const lw1 = l + wobble(d1, k);
        const c = (p: typeof a, lat: number): number[] => {
          const x = p.x + p.nx * lat;
          const z = p.z + p.nz * lat;
          return [x, y(x, z), z];
        };
        s.quad(c(a, lw0 - t), c(a, lw0 + t), c(b, lw1 - t), c(b, lw1 + t));
      };

      // Banks, one segment per sample so the stroke follows the curve.
      for (let i = 0; i < n - 1; i++) {
        const d0 = f.cum[i] as number;
        const d1 = f.cum[i + 1] as number;
        along(d0, d1, half + 0.1, 0.05, 0.4);
        along(d0, d1, -(half + 0.1), 0.05, 2.2);
      }
      // Dashed centre line.
      for (let d = 0; d < total; d += 1.1) along(d, Math.min(total, d + 0.65), 0, 0.04, 4.1);
      // Chain ticks inside each bank, longer cross-ticks every five units.
      for (let d = 0.5, k = 0; d < total; d += 1, k++) {
        if (k % 5 === 4) cross(d, -(half + 0.4), half + 0.4, 0.05);
        else {
          cross(d, half - 0.35, half + 0.1, 0.035);
          cross(d, -(half + 0.1), -(half - 0.35), 0.035);
        }
      }
      // A bar across the far end of the line; the canal end's ring marks the near one.
      cross(Math.max(0.02, total - 0.01), -(half + 0.6), half + 0.6, 0.07);
    }
    this.inkGeo.setDrawRange(0, s.used / 3);
    (this.inkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  private place(mesh: THREE.Mesh, p: Pt, radius: number): void {
    mesh.position.set(p.x, this.hm.surfaceAt(p.x, p.z) + LIFT, p.z);
    mesh.scale.setScalar(radius);
  }

  /** A compass arc: a dashed circle struck around `centre`. */
  private arc(line: THREE.Line, centre: Pt, radius: number): void {
    const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= CIRCLE_POINTS; i++) {
      const a = ((i % CIRCLE_POINTS) / CIRCLE_POINTS) * Math.PI * 2;
      const x = centre.x + Math.cos(a) * radius;
      const z = centre.z + Math.sin(a) * radius;
      attr.setXYZ(i, x, this.hm.surfaceAt(x, z) + LIFT, z);
    }
    attr.needsUpdate = true;
    line.computeLineDistances();
  }
}
