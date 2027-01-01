import type * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SurveyGuide } from '../src/view/surveyGuide';
import type { Pt } from '../src/core/heightmap';
import { endUsable, Press, pressedStill, ringPress, sealPress } from '../src/ui/press';
import { guideStateFor } from '../src/view/guideState';
import { dig, makeGame } from './helpers';

/** A press as the mouse makes it: the ring, or the seal, is the ten pixels round the origin. */
function setup() {
  const g = makeGame();
  const on = { x: 0, y: 0 };
  const off = { x: 30, y: 0 };
  const hit = (s: { x: number; y: number }): boolean => Math.hypot(s.x, s.y) <= 10;
  const press = new Press();
  const ring = ringPress(() => g.game, hit);
  const seal = sealPress(() => g.game, hit);
  const end = (): Pt => g.game.site.path.end as Pt;
  const h = g.game.site.map.lock.dir;
  const ahead = (d: number): Pt => ({ x: end().x + h.x * d, z: end().z + h.z * d });
  return { ...g, press, ring, seal, on, off, ahead };
}

describe('a press on the canal end', () => {
  it('survey AC-31: turns the survey on, and off, only on release', () => {
    const { game, press, ring, on } = setup();
    const start = vi.fn();
    const cancel = vi.fn();
    game.events.onSurveyStart = start;
    game.events.onSurveyCancel = cancel;
    expect(press.start(ring, on)).toBe(true);
    expect(game.phase).toBe('idle');
    expect(press.release(on)).toBe(true);
    expect(game.phase).toBe('surveying');
    press.start(ring, on);
    expect(game.phase).toBe('surveying');
    press.release(on);
    expect(game.phase).toBe('idle');
    expect(start).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('survey AC-32: sliding off abandons it, and sliding back does not take it up', () => {
    const { game, press, ring, on, off } = setup();
    press.start(ring, on);
    expect(press.move(off)).toBe(false);
    expect(press.release(on)).toBe(false);
    expect(game.phase).toBe('idle');
    press.start(ring, on);
    press.abandon();
    expect(press.release(on)).toBe(false);
    expect(game.phase).toBe('idle');
  });

  it('survey AC-21: is refused, and given up, while the end cannot be used', () => {
    const { game, map, press, ring, on } = setup();
    press.start(ring, on);
    game.toggleLock();
    expect(press.held).toBeNull();
    expect(press.release(on)).toBe(false);
    expect(press.start(ring, on)).toBe(false);
    game.toggleLock();
    for (let i = 0; i < 300 && game.blocked; i++) game.update(1 / 30);
    expect(press.start(ring, on)).toBe(true);
    press.abandon();
    dig(game, map.route);
    expect(game.site.connectedToDock).toBe(true);
    expect(endUsable(game)).toBe(false);
    expect(press.start(ring, on)).toBe(false);
    game.undo();
    expect(endUsable(game)).toBe(true);
  });
});

describe('the placed line and its seal', () => {
  it('survey AC-23: there is a seal exactly when a line that can be dug is placed', () => {
    const { game, ahead } = setup();
    expect(game.sealPoint).toBeNull();
    game.beginSurvey(game.site.path.end as Pt);
    expect(game.sealPoint).toBeNull();
    game.updateSurvey(ahead(12));
    expect(game.sealPoint).toBeNull();
    expect(game.placeSurvey()).toBe(true);
    expect(game.sealPoint).not.toBeNull();
    game.updateSurvey(ahead(14));
    expect(game.sealPoint).toBeNull();
    // Too short: it would end on the ring.
    game.updateSurvey(ahead(1));
    expect(game.placeSurvey()).toBe(false);
    game.cancelSurvey();
    expect(game.sealPoint).toBeNull();
  });

  it('survey AC-18: a refused click leaves a placed line as it was', () => {
    const { game, ahead } = setup();
    const invalid = vi.fn();
    game.events.onInvalid = invalid;
    game.beginSurvey(game.site.path.end as Pt);
    const behind = ahead(-8);
    expect(game.placeSurveyAt(behind)).toBe(false);
    expect(game.sealPoint).toBeNull();
    expect(game.survey?.target.x).toBeCloseTo(behind.x);
    expect(game.placeSurveyAt(ahead(12))).toBe(true);
    const placed = game.sealPoint;
    expect(game.placeSurveyAt(behind)).toBe(false);
    expect(game.sealPoint).toBe(placed);
    expect(invalid).toHaveBeenCalledTimes(2);
    expect(game.sameSpot(ahead(12), 1)).toBe(true);
    expect(game.sameSpot(ahead(16), 1)).toBe(false);
  });

  it('survey AC-24: releasing a press on the seal approves the line at once', () => {
    const { game, press, seal, on, off, ahead } = setup();
    game.beginSurvey(game.site.path.end as Pt);
    expect(press.start(seal, on)).toBe(false);
    game.placeSurveyAt(ahead(12));
    press.start(seal, on);
    expect(game.phase).toBe('surveying');
    press.move(off);
    expect(press.release(on)).toBe(false);
    press.start(seal, on);
    expect(press.release(on)).toBe(true);
    expect(game.phase).not.toBe('surveying');
    expect(game.phase).not.toBe('idle');
    expect(game.sealPoint).toBeNull();
  });

  it('survey AC-24: the crew does not dig until the wax has gone', () => {
    const { game, cfg, press, seal, on, ahead } = setup();
    game.beginSurvey(game.site.path.end as Pt);
    game.placeSurveyAt(ahead(12));
    const dug = game.site.path.length;
    press.start(seal, on);
    press.release(on);
    for (let t = 0; t < cfg.survey.sealFade - 0.1; t += 0.05) game.update(0.05);
    expect(game.site.path.length).toBe(dug);
    for (let t = 0; t < 1; t += 0.05) game.update(0.05);
    expect(game.site.path.length).toBeGreaterThan(dug);
  });

  it('survey AC-37: an approved line fades from the ground with its wax', () => {
    const { game, cfg, ahead } = setup();
    const guide = new SurveyGuide(game.site.hm);
    game.beginSurvey(game.site.path.end as Pt);
    game.placeSurveyAt(ahead(12));
    guide.update(guideStateFor(game, null), cfg, 0);
    const [wash, ink] = guide.group.children as THREE.Mesh[];
    const drawn = ink!.geometry.drawRange.count;
    const full = (ink!.material as THREE.Material).opacity;
    game.approveSurvey(cfg.survey.sealFade);
    guide.update({ ...guideStateFor(game, null), linger: 0.5 }, cfg, 0);
    expect(ink!.geometry.drawRange.count).toBe(drawn);
    expect((ink!.material as THREE.Material).opacity).toBeCloseTo(full / 2);
    expect(wash!.geometry.drawRange.count).toBeGreaterThan(0);
    guide.update({ ...guideStateFor(game, null), linger: 0 }, cfg, 0);
    expect(ink!.geometry.drawRange.count).toBe(0);
    expect((ink!.material as THREE.Material).opacity).toBeCloseTo(full);
  });

  it('survey AC-3: the seal takes the place of the last stake and the target ring', () => {
    const { game, cfg, ahead } = setup();
    game.beginSurvey(game.site.path.end as Pt);
    game.updateSurvey(ahead(12));
    const open = guideStateFor(game, null);
    expect(open.sealed).toBe(false);
    game.placeSurvey();
    const sealed = guideStateFor(game, null);
    expect(sealed.sealed).toBe(true);
    expect(sealed.flags.length).toBeLessThan(open.flags.length);
    const at = game.sealPoint as Pt;
    for (const f of sealed.flags)
      expect(Math.hypot(f.x - at.x, f.z - at.z)).toBeGreaterThanOrEqual(cfg.survey.sealSize / 2);
  });
});

describe('a press while the camera moves', () => {
  it('opening AC-22: counts if the pointer stays still, and slides off by its own travel', () => {
    const { game, press } = setup();
    // The ring has moved on under the pointer by the time it is let go.
    let moved = false;
    const ring = ringPress(
      () => game,
      () => !moved,
    );
    const down = { x: 50, y: 50 };
    press.start(pressedStill(ring, down, 10), down);
    moved = true;
    expect(press.held).toBe('ring');
    expect(press.release({ x: 53, y: 52 })).toBe(true);
    expect(game.phase).toBe('surveying');
    press.start(pressedStill(ring, down, 10), down);
    expect(press.move({ x: 70, y: 50 })).toBe(false);
    expect(press.release(down)).toBe(false);
    expect(game.phase).toBe('surveying');
  });
});
