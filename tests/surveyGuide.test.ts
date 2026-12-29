import { bridgeMaterial, shapeOver, wingAt } from '../src/core/bridgeShape';
import { WING_FOLD } from '../src/view/bridgeInk';
import { placedBridge } from '../src/view/pathBridges';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { onDeck } from '../src/core/footpath';
import { END_SNAP_RADIUS } from '../src/core/routePlanner';
import { guideStateFor } from '../src/view/guideState';
import { HOVER_LINE, INK, SurveyGuide } from '../src/view/surveyGuide';
import { dig, finishDig, makeGame } from './helpers';

type Pt = { x: number; z: number };
const colorOf = (m: THREE.Mesh): THREE.Color => (m.material as THREE.MeshBasicMaterial).color;
const hex = (c: THREE.Color): string => c.getHexString();

function setup(seed = 7) {
  const g = makeGame(seed);
  const guide = new SurveyGuide(g.game.site.hm);
  const end = g.game.site.path.end as Pt;
  const h = g.game.site.map.lock.dir;
  const ahead = (d: number): Pt => ({ x: end.x + h.x * d, z: end.z + h.z * d });
  const show = (cursor: Pt | null, time = 0): void =>
    guide.update(guideStateFor(g.game, cursor), g.cfg, time);
  return { ...g, guide, end, ahead, show };
}

const ribbonCount = (guide: SurveyGuide): number =>
  (guide.group.children[0] as THREE.Mesh).geometry.drawRange.count;
const circlesVisible = (guide: SurveyGuide): boolean[] => guide.circles.map((c) => c.visible);
const wash = (guide: SurveyGuide): THREE.Mesh => guide.group.children[0] as THREE.Mesh;
const ink = (guide: SurveyGuide): THREE.Mesh => guide.group.children[1] as THREE.Mesh;
const inkCount = (guide: SurveyGuide): number => ink(guide).geometry.drawRange.count;

describe('SurveyGuide: idle', () => {
  it('rings the canal end as a snap point and shows nothing else', () => {
    const s = setup();
    s.show(null);
    expect(s.guide.endRing.visible).toBe(true);
    expect(s.guide.endRing.position.x).toBeCloseTo(s.end.x);
    expect(ribbonCount(s.guide)).toBe(0);
    expect(s.guide.flagCount).toBe(0);
    expect(s.guide.targetRing.visible).toBe(false);
  });

  it('highlights the end and shows the buildable line when the cursor is over it', () => {
    const s = setup();
    s.show(null);
    const calm = s.guide.endRing.scale.x;
    s.show({ x: s.end.x + 1, z: s.end.z });
    expect(s.guide.endRing.scale.x).toBeGreaterThan(calm);
    expect(hex(colorOf(s.guide.endRing))).toBe(hex(INK.validHot));
    expect(ribbonCount(s.guide)).toBe(HOVER_LINE * 2 * 6);
  });

  it('survey AC-17: while the end is held on touch and not yet aimed, a short straight line runs ahead', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.guide.update({ ...guideStateFor(s.game, null), holdLine: true }, s.cfg, 0);
    expect(ribbonCount(s.guide)).toBe(HOVER_LINE * 2 * 6);
    // Once aimed, the survey line shows instead.
    s.game.updateSurvey(s.ahead(4));
    s.guide.update({ ...guideStateFor(s.game, null), holdLine: false }, s.cfg, 0);
    expect(ribbonCount(s.guide)).toBeLessThan(HOVER_LINE * 2 * 6);
  });

  it('does not highlight the end when the cursor is further away than the snap radius', () => {
    const s = setup();
    s.show({ x: s.end.x + END_SNAP_RADIUS + 2, z: s.end.z });
    expect(ribbonCount(s.guide)).toBe(0);
  });

  it('always marks the dock, in gilt ink, with a surveyor’s staff', () => {
    const s = setup();
    s.show(null);
    expect(s.guide.dockRing.visible).toBe(true);
    expect(s.guide.dockRing.position.x).toBeCloseTo(s.map.dock.pos.x);
    expect(hex(colorOf(s.guide.dockRing))).toBe(hex(INK.dock));
    expect(s.guide.beacon.visible).toBe(true);
    expect(s.guide.beacon.position.x).toBeCloseTo(s.map.dock.pos.x);
  });
});

describe('SurveyGuide: surveying', () => {
  it('draws the ghost line, the target ring and a flag every two units for a valid line', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(20));
    s.show(s.ahead(20));
    const plan = s.game.survey;
    expect(plan?.status).toBe('ok');
    expect(ribbonCount(s.guide)).toBe(((plan?.points.length ?? 0) + 1 - 1) * 6);
    expect(s.guide.flagCount).toBe(s.game.flags().length);
    expect(s.guide.flagCount).toBeGreaterThan(8);
    expect(s.guide.targetRing.visible).toBe(true);
    expect(hex(colorOf(s.guide.targetRing))).toBe(hex(INK.valid));
    expect(hex(colorOf(wash(s.guide)))).toBe(hex(INK.washValid));
    // The turning circles show faintly as a guide to survey gravity, never as a warning.
    expect(circlesVisible(s.guide).every((v) => v)).toBe(true);
    for (const c of s.guide.circles)
      expect((c.material as THREE.LineDashedMaterial).opacity).toBeLessThan(0.4);
    expect(s.guide.group.children).not.toContain(undefined);
  });

  it('puts each flag on the ground at the planned points', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(16));
    s.show(null);
    const flags = s.game.flags();
    const m = new THREE.Matrix4();
    for (let i = 0; i < flags.length; i++) {
      s.guide.poles.getMatrixAt(i, m);
      const p = new THREE.Vector3().setFromMatrixPosition(m);
      expect(p.x).toBeCloseTo((flags[i] as Pt).x);
      expect(p.z).toBeCloseTo((flags[i] as Pt).z);
      expect(p.y).toBeCloseTo(s.game.site.hm.surfaceAt(p.x, p.z));
    }
  });

  it('draws the red turning circles and a link to the cursor when the target is out of reach', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    const plan = s.game.updateSurvey(s.ahead(-4));
    s.show(null);
    expect(plan?.status).toBe('tooTight');
    expect(circlesVisible(s.guide).every((v) => v)).toBe(true);
    expect(hex(colorOf(s.guide.targetRing))).toBe(hex(INK.tight));
    expect(hex(colorOf(wash(s.guide)))).toBe(hex(INK.washTight));
    expect(s.guide.flagCount).toBe(0);
  });

  it('draws a blocked line in ochre ink and stops the mark where it is blocked', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    const plan = s.game.updateSurvey(s.ahead(300));
    s.show(null);
    expect(plan?.status).toBe('blocked');
    expect(hex(colorOf(s.guide.targetRing))).toBe(hex(INK.blocked));
    expect(hex(colorOf(wash(s.guide)))).toBe(hex(INK.washBlocked));
    expect(s.guide.flagCount).toBeGreaterThan(5);
    const at = plan?.blockedAt as Pt;
    expect(s.guide.targetRing.position.x).toBeCloseTo(at.x);
  });

  it('makes the dock ring bigger when the survey is snapped onto it', () => {
    const s = setup();
    s.show(null);
    const calm = s.guide.dockRing.scale.x;
    s.game.beginSurvey(s.end);
    s.game.updateSurvey({ x: s.map.dock.pos.x + 1, z: s.map.dock.pos.z });
    s.show(null);
    expect(s.guide.dockRing.scale.x).toBeGreaterThan(calm);
  });
});

describe('SurveyGuide: digging and completion', () => {
  it('hides the survey tool while the crew digs, and thins the flags as it goes', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(24));
    s.game.approveSurvey();
    s.show(null);
    const start = s.guide.flagCount;
    expect(s.guide.endRing.visible).toBe(false);
    expect(s.guide.targetRing.visible).toBe(false);
    expect(start).toBeGreaterThan(8);
    for (let i = 0; i < 8; i++) s.game.update(0.25);
    s.show(null);
    expect(s.guide.flagCount).toBeLessThan(start);
    expect(s.game.phase === 'digging' ? s.guide.flagCount : 0).toBeGreaterThanOrEqual(0);
    finishDig(s.game);
    s.show(null);
    expect(s.guide.flagCount).toBe(0);
    expect(s.guide.endRing.visible).toBe(true);
  });

  it('hides the survey tool while water is in the canal, but keeps the dock marked', () => {
    const s = setup();
    dig(s.game, s.map.route.slice(0, 12));
    s.game.toggleLock();
    s.show(null);
    expect(s.guide.endRing.visible).toBe(false);
    expect(s.guide.dockRing.visible).toBe(true);
  });

  it('seals the dock in red wax and takes down the staff once the canal is joined to it', () => {
    const s = setup();
    dig(s.game, s.map.route);
    expect(s.game.site.connectedToDock).toBe(true);
    s.show(null);
    expect(hex(colorOf(s.guide.dockRing))).toBe(hex(INK.seal));
    expect(s.guide.beacon.visible).toBe(false);
  });
});

describe('SurveyGuide: ink and paper', () => {
  it('draws no ink when there is no line, and some for a survey', () => {
    const s = setup();
    s.show(null);
    expect(inkCount(s.guide)).toBe(0);
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(20));
    s.show(null);
    expect(inkCount(s.guide)).toBeGreaterThan(300);
    expect(hex(colorOf(ink(s.guide)))).toBe(hex(INK.valid));
  });

  it('draws more ink for a longer line, and the hover line in the same style', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(10));
    s.show(null);
    const short = inkCount(s.guide);
    s.game.updateSurvey(s.ahead(30));
    s.show(null);
    expect(inkCount(s.guide)).toBeGreaterThan(short * 2);
    s.game.cancelSurvey();
    s.show({ x: s.end.x + 1, z: s.end.z });
    expect(inkCount(s.guide)).toBeGreaterThan(100);
  });

  it('keeps every stroke on the paper, close to the surveyed line', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    const plan = s.game.updateSurvey(s.ahead(24));
    s.show(null);
    const line = [plan?.origin as Pt, ...(plan?.points ?? [])];
    const pos = ink(s.guide).geometry.getAttribute('position') as THREE.BufferAttribute;
    const limit = s.cfg.canal.width / 2 + 0.9;
    for (let i = 0; i < inkCount(s.guide); i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      expect(Number.isFinite(x + y + z)).toBe(true);
      const d = Math.min(...line.map((p) => Math.hypot(p.x - x, p.z - z)));
      expect(d).toBeLessThan(limit);
      expect(y).toBeGreaterThan(s.game.site.hm.surfaceAt(x, z) - 0.01);
    }
  });

  it('never overflows its buffer, even for the longest line', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(300));
    expect(() => s.show(null)).not.toThrow();
    const pos = ink(s.guide).geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(inkCount(s.guide)).toBeLessThanOrEqual(pos.count);
    for (let i = 0; i < inkCount(s.guide); i += 97) expect(Number.isFinite(pos.getX(i))).toBe(true);
  });

  it('lays the parchment wash between the banks with texture coordinates along the line', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    const plan = s.game.updateSurvey(s.ahead(18));
    s.show(null);
    const uv = wash(s.guide).geometry.getAttribute('uv') as THREE.BufferAttribute;
    const n = (plan?.points.length ?? 0) + 1;
    expect(uv.getY(2 * (n - 1))).toBeGreaterThan(uv.getY(0));
    expect(uv.getX(0)).toBe(0);
    expect(uv.getX(1)).toBe(1);
  });

  it('strikes the turning circles as dashed arcs of the minimum radius', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    const plan = s.game.updateSurvey(s.ahead(-4));
    s.show(null);
    const arc = s.guide.circles[0] as THREE.Line;
    const dashed = arc.material as THREE.LineDashedMaterial;
    expect(dashed.isLineDashedMaterial).toBe(true);
    expect(hex(dashed.color)).toBe(hex(INK.tight));
    expect(arc.geometry.getAttribute('lineDistance')).toBeDefined();
    const pos = arc.geometry.getAttribute('position') as THREE.BufferAttribute;
    const c = plan?.circles?.left as Pt;
    for (let i = 0; i < pos.count; i += 9) {
      expect(Math.hypot(pos.getX(i) - c.x, pos.getZ(i) - c.z)).toBeCloseTo(
        s.cfg.canal.minRadius,
        3,
      );
    }
    expect(pos.getX(pos.count - 1)).toBeCloseTo(pos.getX(0));
  });

  it('stands a stake, a paper tag and a ground mark at every station', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(20));
    s.show(null);
    const n = s.game.flags().length;
    expect(n).toBeGreaterThan(8);
    expect(s.guide.poles.count).toBe(n);
    expect(s.guide.pennants.count).toBe(n);
    expect(s.guide.marks.count).toBe(n);
    const m = new THREE.Matrix4();
    const flags = s.game.flags();
    for (let i = 0; i < n; i++) {
      s.guide.marks.getMatrixAt(i, m);
      const p = new THREE.Vector3().setFromMatrixPosition(m);
      expect(p.x).toBeCloseTo((flags[i] as Pt).x);
      expect(p.y).toBeGreaterThan(s.game.site.hm.surfaceAt(p.x, p.z));
    }
  });

  it('uses ink and paper colours, not signal colours', () => {
    for (const c of [INK.valid, INK.validHot, INK.stake]) {
      const hsl = { h: 0, s: 0, l: 0 };
      c.getHSL(hsl, THREE.SRGBColorSpace);
      expect(hsl.l).toBeLessThan(0.2);
    }
    const hsl = { h: 0, s: 0, l: 0 };
    INK.parchment.getHSL(hsl, THREE.SRGBColorSpace);
    expect(hsl.l).toBeGreaterThan(0.8);
    expect(INK.tight.r).toBeGreaterThan(INK.tight.g * 3);
  });
});

describe('SurveyGuide: the shimmering goal', () => {
  it('stands a column of light at the dock, together with the surveyor’s marks', () => {
    const s = setup();
    s.show(null, 1.5);
    const goal = s.guide.goal;
    expect(goal.group.position.x).toBeCloseTo(s.map.dock.pos.x);
    expect(goal.group.position.z).toBeCloseTo(s.map.dock.pos.z);
    expect(goal.group.position.y).toBeCloseTo(
      s.game.site.hm.surfaceAt(s.map.dock.pos.x, s.map.dock.pos.z),
    );
    expect(goal.beam.visible).toBe(true);
    expect(s.guide.group.children).toContain(goal.group);
    expect(s.guide.dockRing.visible).toBe(true);
    expect(s.guide.beacon.visible).toBe(true);
    expect((goal.beam.material as THREE.ShaderMaterial).uniforms.uTime!.value).toBe(1.5);
  });

  it('brightens when the survey snaps onto the dock', () => {
    const s = setup();
    s.show(null);
    const calm = (s.guide.goal.core.material as THREE.ShaderMaterial).uniforms.uAlpha!
      .value as number;
    s.game.beginSurvey(s.end);
    s.game.updateSurvey({ x: s.map.dock.pos.x + 1, z: s.map.dock.pos.z });
    s.show(null);
    const hot = (s.guide.goal.core.material as THREE.ShaderMaterial).uniforms.uAlpha!
      .value as number;
    expect(hot).toBeGreaterThan(calm);
  });

  it('puts the column out, keeping the glow, once the canal is joined', () => {
    const s = setup();
    dig(s.game, s.map.route);
    s.show(null);
    expect(s.guide.goal.beam.visible).toBe(false);
    expect(s.guide.goal.glow.visible).toBe(true);
  });

  it('stays on show while water is in the canal, so the goal is never lost', () => {
    const s = setup();
    dig(s.game, s.map.route.slice(0, 12));
    s.game.toggleLock();
    s.show(null);
    expect(s.guide.goal.beam.visible).toBe(true);
  });
});

describe('SurveyGuide: gravity guides and marker size', () => {
  /** A target on the tightest circle to the left of the canal end. */
  function onCircle(s: ReturnType<typeof setup>, k: number): Pt {
    const r = s.cfg.canal.minRadius * k;
    const prev = s.game.site.path.samples[s.game.site.path.length - 2] as Pt;
    const hl = Math.hypot(s.end.x - prev.x, s.end.z - prev.z);
    const h = { x: (s.end.x - prev.x) / hl, z: (s.end.z - prev.z) / hl };
    const left = { x: -h.z, z: h.x };
    const a = 1.2;
    return {
      x: s.end.x + h.x * r * Math.sin(a) + left.x * r * (1 - Math.cos(a)),
      z: s.end.z + h.z * r * Math.sin(a) + left.z * r * (1 - Math.cos(a)),
    };
  }
  const opacity = (s: ReturnType<typeof setup>, k: number): number =>
    (s.guide.circles[k]?.material as THREE.LineDashedMaterial).opacity;

  it('shows both turning circles faintly while surveying, as a guide to the gravity', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(30));
    s.show(null);
    expect(circlesVisible(s.guide)).toEqual([true, true]);
    expect(opacity(s, 0)).toBeLessThan(0.3);
    expect(opacity(s, 1)).toBeLessThan(0.3);
  });

  it('makes the circle the cursor is near glow harder the harder gravity pulls', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    const glow: number[] = [];
    for (const k of [2, 1.4, 1.15, 1]) {
      s.game.updateSurvey(onCircle(s, k));
      s.show(null);
      glow.push(opacity(s, 0));
    }
    for (let i = 1; i < glow.length; i++)
      expect(glow[i] as number).toBeGreaterThanOrEqual(glow[i - 1] as number);
    expect(glow[glow.length - 1] as number).toBeGreaterThan(0.7);
    expect(glow[0] as number).toBeLessThan(0.3);
    // The other circle stays faint.
    expect(opacity(s, 1)).toBeLessThan(0.3);
  });

  it('glows on the side the cursor is on', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    const t = onCircle(s, 1);
    const prev = s.game.site.path.samples[s.game.site.path.length - 2] as Pt;
    const hl = Math.hypot(s.end.x - prev.x, s.end.z - prev.z);
    const h = { x: (s.end.x - prev.x) / hl, z: (s.end.z - prev.z) / hl };
    // Mirror the target to the right of the heading.
    const lat = h.x * (t.z - s.end.z) - h.z * (t.x - s.end.x);
    const fwd = h.x * (t.x - s.end.x) + h.z * (t.z - s.end.z);
    const mirrored = {
      x: s.end.x + h.x * fwd + h.z * lat,
      z: s.end.z + h.z * fwd - h.x * lat,
    };
    s.game.updateSurvey(t);
    s.show(null);
    expect(opacity(s, 0)).toBeGreaterThan(opacity(s, 1));
    s.game.updateSurvey(mirrored);
    s.show(null);
    expect(opacity(s, 1)).toBeGreaterThan(opacity(s, 0));
  });

  it('hides the guides when they are switched off, but still shows the red circles out of reach', () => {
    const s = setup();
    s.cfg.survey.showGuides = false;
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(30));
    s.show(null);
    expect(circlesVisible(s.guide)).toEqual([false, false]);
    s.game.updateSurvey(s.ahead(-4));
    s.show(null);
    expect(s.game.survey?.status).toBe('tooTight');
    expect(circlesVisible(s.guide)).toEqual([true, true]);
    expect(opacity(s, 0)).toBeGreaterThan(0.8);
  });

  it('scales the rings, stakes, tags and ground marks with the marker size', () => {
    const small = setup();
    const big = setup();
    big.cfg.survey.markerSize = 2;
    for (const s of [small, big]) {
      s.game.beginSurvey(s.end);
      s.game.updateSurvey(s.ahead(20));
      s.show({ x: s.end.x + 1, z: s.end.z });
    }
    expect(big.guide.targetRing.scale.x).toBeCloseTo(small.guide.targetRing.scale.x * 2);
    const scaleOf = (m: THREE.InstancedMesh): number => {
      const mat = new THREE.Matrix4();
      m.getMatrixAt(0, mat);
      return new THREE.Vector3().setFromMatrixScale(mat).x;
    };
    expect(scaleOf(big.guide.poles)).toBeCloseTo(scaleOf(small.guide.poles) * 2);
    expect(scaleOf(big.guide.marks)).toBeCloseTo(scaleOf(small.guide.marks) * 2);
    expect(scaleOf(big.guide.pennants)).toBeCloseTo(scaleOf(small.guide.pennants) * 2);
  });

  it('scales the canal end ring with the marker size too', () => {
    const small = setup();
    const big = setup();
    big.cfg.survey.markerSize = 2.5;
    small.show(null);
    big.show(null);
    expect(big.guide.endRing.scale.x / small.guide.endRing.scale.x).toBeCloseTo(2.5, 1);
  });
});

describe('SurveyGuide: village path cut-outs (village-path AC-13)', () => {
  /** Seed 7 with the path on, surveying toward the first route point whose line crosses it. */
  function acrossPath() {
    const g = makeGame(7, (c) => (c.path.enabled = true));
    const guide = new SurveyGuide(g.game.site.hm, g.map.seed);
    const show = (time = 0): ReturnType<typeof guideStateFor> => {
      const state = guideStateFor(g.game, null);
      guide.update(state, g.cfg, time);
      return state;
    };
    g.game.beginSurvey(g.game.site.path.end as Pt);
    for (const t of g.map.route) {
      // Time passes between aims, as in play, so each line is planned.
      g.game.update(g.cfg.survey.previewEvery);
      if (g.game.updateSurvey(t)?.status === 'ok' && g.game.surveyPathSketch?.bridges.length) break;
    }
    return { ...g, guide, show };
  }

  it('lays a paper cut-out for each bridge and each re-routed stretch the line would need', () => {
    const s = acrossPath();
    const state = s.show();
    const sketch = state.pathSketch!;
    expect(sketch.bridges.length).toBeGreaterThan(0);
    expect(s.guide.cutouts.group.visible).toBe(true);
    const { bridges, strips } = s.guide.cutouts.counts;
    expect(bridges).toBe(sketch.bridges.length);
    // Each re-routed stretch is drawn, broken where it runs over a bridge's drawing.
    expect(strips).toBeGreaterThanOrEqual(sketch.stretches.length);
    // A paper and an ink layer for each, in the survey's parchment and iron-gall ink.
    const meshes: THREE.Mesh[] = [];
    s.guide.cutouts.group.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
    });
    expect(meshes).toHaveLength(2 * (bridges + strips));
    const colours = new Set(meshes.map((m) => hex(colorOf(m))));
    expect(colours).toEqual(new Set([hex(INK.parchment), hex(INK.valid)]));
    // No strip runs over a bridge's drawing.
    for (const m of s.guide.cutouts.group.children.filter((o) => o instanceof THREE.Mesh)) {
      const pos = (m as THREE.Mesh).geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 6) {
        const p = { x: pos.getX(i), z: pos.getZ(i) };
        for (const b of sketch.bridges) expect(onDeck(p, b, -1.5)).toBe(false);
      }
    }
  });

  /** The first bridge's paper: its group, and the sheet's corners in the bridge's own space. */
  const paperOf = (group: THREE.Group) => {
    const drawing = group.children.find((o) => o instanceof THREE.Group) as THREE.Group;
    const sheet = drawing.children[0] as THREE.Mesh;
    const pos = sheet.geometry.getAttribute('position') as THREE.BufferAttribute;
    const at = Array.from({ length: pos.count }, (_, i) => ({ x: pos.getX(i), z: pos.getZ(i) }));
    return { drawing, sheet, at };
  };

  it('bridges AC-10: the paper bridge has the size, place, outline and material of the built one', () => {
    const s = acrossPath();
    const b = s.show().pathSketch!.bridges[0]!;
    const { drawing, at } = paperOf(s.guide.cutouts.group);
    const shape = shapeOver(b, s.cfg.bridge, s.cfg.towpath);
    const material = bridgeMaterial(s.map.seed, s.cfg.bridge.brickShare);
    const model = placedBridge(b, s.cfg, material);
    expect(drawing.position.distanceTo(model.group.position)).toBeLessThan(1e-9);
    expect(drawing.rotation.y).toBeCloseTo(model.group.rotation.y);
    expect(drawing.userData.material).toBe(material);
    // The arch is whole on the flat middle panel.
    const flat = at.filter((p) => p.z === 0).map((p) => p.x);
    expect(Math.min(...flat)).toBeLessThan(shape.crown - shape.half);
    expect(Math.max(...flat)).toBeGreaterThan(shape.crown + shape.half);
    // Both wings fold toward the inked face, and end where the masonry does.
    expect(Math.min(...at.map((p) => p.z))).toBe(0);
    const ends = [Math.min(...at.map((p) => p.x)), Math.max(...at.map((p) => p.x))];
    for (const [k, x] of ends.entries()) {
      expect(at.find((p) => p.x === x)!.z).toBeGreaterThan(0.5);
      // Unfolded, each wing is as long as the masonry's, with its margin of paper.
      const fold = shape.crown + (k ? 1 : -1) * wingAt(shape);
      const long = Math.abs(x - fold) / Math.cos(WING_FOLD) + wingAt(shape);
      expect(long).toBeCloseTo(shape.ends[k]!.reach + 0.4);
    }
    // Both wings and the inked face look back toward the canal's end, against the canal's way.
    drawing.updateMatrixWorld(true);
    const ahead = (x: number, z: number): number => {
      const q = drawing.localToWorld(new THREE.Vector3(x, 0, z));
      return (q.x - drawing.position.x) * b.dir.x + (q.z - drawing.position.z) * b.dir.z;
    };
    for (const p of at.filter((p) => p.z > 0)) expect(ahead(p.x, p.z)).toBeLessThan(0);
    expect(ahead(0, 1)).toBeCloseTo(-1);
    // And the bridge then built stands there.
    s.game.approveSurvey();
    finishDig(s.game);
    const built = s.game.site.footpath.bridges[0]!;
    expect(placedBridge(built, s.cfg, material).group.position).toEqual(model.group.position);
    expect(built.halfSpan).toBe(b.halfSpan);
  });

  it('stands no survey stake inside a bridge’s cut-out', () => {
    const s = acrossPath();
    const state = s.show();
    const bridges = state.pathSketch!.bridges;
    // The line has stakes where the bridge will stand, but the guide leaves them out.
    expect(s.game.flags().some((f) => bridges.some((b) => onDeck(f, b, 0.5)))).toBe(true);
    expect(state.flags.some((f) => bridges.some((b) => onDeck(f, b, 0.5)))).toBe(false);
    expect(state.flags.length).toBeGreaterThan(0);
  });

  it('folds each bridge’s cut-out into three panels, the outer ones in shadow', () => {
    const s = acrossPath();
    s.show();
    const paper = paperOf(s.guide.cutouts.group).sheet;
    const light = paper.geometry.getAttribute('color') as THREE.BufferAttribute;
    const shades = new Set<number>();
    for (let i = 0; i < light.count; i++) shades.add(Math.round(light.getX(i) * 100));
    expect(shades.size).toBe(3);
    expect(Math.max(...shades)).toBe(100);
  });

  it('goes when the survey is cancelled', () => {
    const s = acrossPath();
    s.show();
    s.game.cancelSurvey();
    expect(s.show().pathSketch).toBeNull();
    expect(s.guide.cutouts.group.visible).toBe(false);
    expect(s.guide.cutouts.counts).toEqual({ bridges: 0, strips: 0 });
  });

  it('goes when the survey is approved', () => {
    const s = acrossPath();
    s.show();
    expect(s.game.approveSurvey()).toBe(true);
    expect(s.show().pathSketch).toBeNull();
    expect(s.guide.cutouts.group.visible).toBe(false);
  });

  it('shows nothing for a line that leaves the path alone', () => {
    const s = setup();
    s.game.beginSurvey(s.end);
    s.game.updateSurvey(s.ahead(12));
    s.show(null);
    expect(guideStateFor(s.game, null).pathSketch).toBeNull();
    expect(s.guide.cutouts.group.visible).toBe(false);
  });
});
