import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { row, slowPace } from '../src/bench/report';
import { benchRequest, DEFAULT_FRAMES } from '../src/bench/request';
import { frameCost, median, onTime } from '../src/bench/stats';
import type { ViewResult } from '../src/bench/measure';
import { FRAME_DT, HeldView, VIEW_NAMES, type Stage } from '../src/bench/views';
import { ContourFade } from '../src/core/contourFade';
import { CameraRig } from '../src/view/cameraRig';
import { makeGame } from './helpers';

/** The bench's stage on seed 7's full map, with nothing drawn. */
function makeStage(): Stage {
  const { game, cfg } = makeGame(7, (c) => {
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
    c.path.enabled = true;
  });
  const rig = new CameraRig(game.site.hm, cfg, 0.5);
  const fade = new ContourFade();
  return {
    game,
    cfg,
    rig,
    fade,
    frame: (dt) => {
      game.update(dt);
      rig.track(game.focus);
      rig.update(dt);
      fade.update(dt, cfg.contours);
    },
  };
}

describe('look-and-feel AC-24: the figures', () => {
  it('counts a frame as on time up to 20 ms after the one before', () => {
    expect(onTime([16, 17, 20, 33])).toBe(0.75);
  });

  it('leaves out a pause only one pass had, and keeps a frame that is slow every time', () => {
    const pass = Array.from({ length: 30 }, (_, i) => (i === 12 ? 25 : 8));
    const paused = pass.map((ms, i) => (i === 3 ? 90 : ms));
    expect(frameCost([pass, paused, pass])).toEqual({ typical: 8, slowest: 25 });
  });

  it('reads a cost finer than a clock that ticks once a millisecond', () => {
    const ticks = Array.from({ length: 40 }, (_, i) => (i % 2 ? 8 : 9));
    expect(frameCost([ticks]).typical).toBeCloseTo(8.5);
  });

  it('takes the middle of an even count', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  const result: ViewResult = {
    view: 'woods',
    onTime: 0.9899,
    interval: 16.7,
    typical: 7.04,
    slowest: 12.5,
    cpu: 3.2,
    calls: 410,
    triangles: 612_345,
  };

  it('never rounds a miss of the 99% target up to it', () => {
    expect(row(result)).toEqual(['In the woods', '98.9%', '7.0', '12.5', '3.2', '410', '612k']);
  });

  it('notices a phone drawing at half pace', () => {
    expect(slowPace([{ ...result, interval: 33.3 }])).toBe(true);
    expect(slowPace([result])).toBe(false);
  });
});

describe('look-and-feel AC-24: the page address', () => {
  it('plays the game unless it asks for the bench', () => {
    expect(benchRequest('')).toBeNull();
    expect(benchRequest('?seed=3')).toBeNull();
  });

  it('reads what to measure or hold', () => {
    expect(benchRequest('?bench')).toEqual({
      hold: null,
      parts: null,
      send: false,
      frames: DEFAULT_FRAMES,
      label: '',
    });
    expect(benchRequest('?bench&hold=woods&label=abc&frames=30')).toEqual({
      hold: 'woods',
      parts: null,
      send: false,
      frames: 30,
      label: 'abc',
    });
    expect(benchRequest('?bench&hold=nowhere')?.hold).toBeNull();
  });
});

describe('look-and-feel AC-24: the six views', () => {
  it('come back to the same moment each time, whatever ran before', () => {
    const stage = makeStage();
    const { game, rig } = stage;
    const seen = (): unknown => ({
      phase: game.phase,
      dug: game.site.path.length,
      plan: game.survey?.points.length,
      boat: game.lockRun.boat.s.toFixed(6),
      water: game.lockRun.water.state,
      camera: rig.camera.position.toArray().map((v) => v.toFixed(3)),
    });
    const first = new Map<string, unknown>();
    for (const name of VIEW_NAMES) {
      const view = new HeldView(stage, name);
      view.rewind(5);
      first.set(name, seen());
      view.rewind(5);
      expect(seen(), name).toEqual(first.get(name));
    }
    for (const name of [...VIEW_NAMES].reverse()) {
      new HeldView(stage, name).rewind(5);
      expect(seen(), name).toEqual(first.get(name));
    }
  });

  it('show what they are named for', () => {
    const stage = makeStage();
    const { game, rig, cfg } = stage;
    const at = (name: (typeof VIEW_NAMES)[number]): void => new HeldView(stage, name).rewind(1);
    at('opening');
    expect(game.history.canUndo).toBe(false);
    at('woods');
    expect(rig.distance).toBe(cfg.camera.minZoom);
    const near = game.site.map.trees.filter(
      (t) => new THREE.Vector2(t.x - rig.target.x, t.z - rig.target.z).length() < 10,
    );
    expect(near.length).toBeGreaterThan(5);
    at('out');
    expect(rig.distance).toBe(cfg.camera.maxZoom);
    at('survey');
    expect(game.survey?.status).toBe('ok');
    at('digging');
    expect(game.phase).toBe('digging');
    at('canal');
    expect(game.site.connectedToDock).toBe(true);
    expect(game.lockRun.water.state).toBe('full');
    expect(game.lockRun.boat.moving).toBe(true);
  });

  it('hold the camera still while the crew works', () => {
    const stage = makeStage();
    const view = new HeldView(stage, 'digging');
    view.rewind(5);
    const before = stage.rig.target.clone();
    const dug = stage.game.site.path.length;
    for (let i = 0; i < 1 / FRAME_DT; i++) view.frame();
    expect(stage.game.site.path.length).toBeGreaterThan(dug);
    expect(stage.rig.target.distanceTo(before)).toBeLessThan(0.3);
  });
});
