import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import type { Pt } from '../src/core/heightmap';
import { lookOpacity, undoLook, UndoFade, type UndoLook } from '../src/ui/undoButton';
import { dig, makeGame, settle, surveyDig, surveyTo, raiseWalls } from './helpers';

describe('Undo button: when it shows', () => {
  it('undo-redo AC-8: shown with a line to undo or a survey to cancel, hidden otherwise', () => {
    const { game, map } = makeGame();
    expect(undoLook(game)).toBe('hidden');
    game.beginSurvey(game.site.path.end as Pt);
    expect(undoLook(game)).toBe('full');
    game.cancelSurvey();
    expect(undoLook(game)).toBe('hidden');
    surveyDig(game, map.route[10] as Pt);
    expect(undoLook(game)).toBe('full');
    surveyDig(game, map.route[20] as Pt);
    expect(game.undo()).toBe(true);
    expect(undoLook(game)).toBe('full');
    expect(game.undo()).toBe(true);
    // Everything undone: nothing left to take back, though redo still could.
    expect(game.history.canRedo).toBe(true);
    expect(undoLook(game)).toBe('hidden');
  });

  it('survey AC-29: full while the weir is open with no line dug, dimmed while it drains', () => {
    const { game } = makeGame();
    expect(game.toggleLock()).toBe('opened');
    expect(undoLook(game)).toBe('full');
    expect(game.undo()).toBe(true);
    expect(undoLook(game)).toBe('dim');
    for (let i = 0; i < 300 && game.blocked; i++) game.update(1 / 30);
    expect(undoLook(game)).toBe('hidden');
  });

  it('survey AC-29: a press while dimmed undoes nothing and nudges the lock', () => {
    const { game, map } = makeGame();
    dig(game, map.route.slice(0, 12));
    const dug = game.site.path.length;
    let nudges = 0;
    (game.events as { onBlocked?: () => void }).onBlocked = () => nudges++;
    game.toggleLock();
    game.undo();
    expect(undoLook(game)).toBe('dim');
    expect(game.undo()).toBe(false);
    expect(nudges).toBe(1);
    expect(game.site.path.length).toBe(dug);
  });

  it('undo-redo AC-9: dimmed while the first line is worked, full once it is done', () => {
    // Sloping ground, so the masons have walls to build after the digging.
    const { game } = makeGame(7);
    raiseWalls(game);
    surveyTo(game, 20);
    expect(game.approveSurvey()).toBe(true);
    const phases = new Set<string>();
    while (game.phase !== 'idle') {
      phases.add(game.phase);
      expect(undoLook(game)).toBe('dim');
      game.update(0.1);
    }
    expect(phases.has('digging')).toBe(true);
    expect(phases.has('building')).toBe(true);
    expect(undoLook(game)).toBe('full');
  });

  it('survey AC-29: full while the weir is open, dimmed while it drains, full once drained', () => {
    const { game, map } = makeGame();
    dig(game, map.route.slice(0, 12));
    expect(undoLook(game)).toBe('full');
    expect(game.toggleLock()).toBe('opened');
    expect(undoLook(game)).toBe('full');
    settle(game);
    expect(undoLook(game)).toBe('full');
    expect(game.toggleLock()).toBe('closed');
    expect(undoLook(game)).toBe('dim');
    for (let i = 0; i < 300 && game.blocked; i++) game.update(1 / 30);
    expect(undoLook(game)).toBe('full');
  });
});

describe('Undo button: the fade', () => {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const run = (fade: UndoFade, look: UndoLook, seconds: number, dt = 1 / 60): number => {
    let o = fade.opacity;
    for (let t = 0; t < seconds - 1e-9; t += dt) o = fade.update(dt, look, cfg);
    return o;
  };

  it('undo-redo AC-10: fades in over ui.undoFade seconds, not at once', () => {
    const fade = new UndoFade();
    const first = fade.update(1 / 60, 'full', cfg);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.1);
    expect(run(fade, 'full', cfg.ui.undoFade / 2 - 1 / 60)).toBeCloseTo(0.5, 1);
    expect(run(fade, 'full', cfg.ui.undoFade / 2)).toBeCloseTo(1, 5);
  });

  it('undo-redo AC-10: dims to ui.undoDim and comes back, and fades away when hidden', () => {
    const fade = new UndoFade();
    run(fade, 'full', cfg.ui.undoFade);
    const part = fade.update(0.1, 'dim', cfg);
    expect(part).toBeLessThan(1);
    expect(part).toBeGreaterThan(cfg.ui.undoDim);
    expect(run(fade, 'dim', cfg.ui.undoFade)).toBeCloseTo(cfg.ui.undoDim, 5);
    expect(run(fade, 'full', cfg.ui.undoFade)).toBeCloseTo(1, 5);
    expect(fade.update(0.1, 'hidden', cfg)).toBeGreaterThan(0);
    expect(run(fade, 'hidden', cfg.ui.undoFade)).toBe(0);
  });

  it('undo-redo AC-10: reads ui.undoFade and ui.undoDim live', () => {
    const live = cloneConfig(DEFAULT_CONFIG);
    const fade = new UndoFade();
    live.ui.undoFade = 2;
    expect(fade.update(1, 'full', live)).toBeCloseTo(0.5, 5);
    live.ui.undoFade = 0;
    expect(fade.update(1 / 60, 'full', live)).toBe(1);
    live.ui.undoDim = 0.45;
    expect(lookOpacity('dim', live)).toBe(0.45);
    expect(fade.update(1 / 60, 'dim', live)).toBe(0.45);
  });
});
