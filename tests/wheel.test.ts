import { describe, expect, it } from 'vitest';
import { detectDevice, wheelAction, type WheelLike } from '../src/ui/wheel';

const ev = (over: Partial<WheelLike> = {}): WheelLike => ({
  deltaX: 0,
  deltaY: 0,
  deltaMode: 0,
  ctrlKey: false,
  altKey: false,
  ...over,
});

describe('detectDevice', () => {
  it('reads whole-number notches of 50 or more as a mouse wheel', () => {
    expect(detectDevice(ev({ deltaY: 100 }))).toBe('mouse');
    expect(detectDevice(ev({ deltaY: -120 }))).toBe('mouse');
    expect(detectDevice(ev({ deltaY: 3, deltaMode: 1 }))).toBe('mouse');
  });

  it('reads small, fractional or sideways scrolls as a trackpad', () => {
    expect(detectDevice(ev({ deltaY: 4 }))).toBe('trackpad');
    expect(detectDevice(ev({ deltaY: 12.5 }))).toBe('trackpad');
    expect(detectDevice(ev({ deltaY: 100, deltaX: 3 }))).toBe('trackpad');
  });

  it('gives no signal for a pinch', () => {
    expect(detectDevice(ev({ deltaY: 2, ctrlKey: true }))).toBeNull();
  });
});

describe('wheelAction', () => {
  it('always zooms on a pinch', () => {
    expect(wheelAction(ev({ deltaY: 3, ctrlKey: true }), 'trackpad', 'trackpad').action).toBe(
      'zoom',
    );
  });

  it('pans on trackpad scroll and orbits with Option held', () => {
    expect(wheelAction(ev({ deltaY: 6 }), 'trackpad', 'trackpad').action).toBe('pan');
    expect(wheelAction(ev({ deltaY: 6, altKey: true }), 'trackpad', 'trackpad').action).toBe(
      'orbit',
    );
  });

  it('zooms on a mouse wheel', () => {
    expect(wheelAction(ev({ deltaY: 100 }), 'mouse', 'trackpad').action).toBe('zoom');
  });

  it('auto mode follows the detected device and remembers it for unclear events', () => {
    const first = wheelAction(ev({ deltaY: 5 }), 'auto', 'mouse');
    expect(first).toEqual({ action: 'pan', device: 'trackpad' });
    const second = wheelAction(ev({ deltaY: 100 }), 'auto', first.device);
    expect(second).toEqual({ action: 'zoom', device: 'mouse' });
    expect(wheelAction(ev({ deltaY: 2, ctrlKey: true }), 'auto', 'trackpad').device).toBe(
      'trackpad',
    );
  });
});
