import { describe, expect, it } from 'vitest';
import { keyAction } from '../src/ui/keys';

describe('keyAction', () => {
  it('opens and closes the weir with Space', () => {
    expect(keyAction({ code: 'Space' })).toBe('weir');
  });

  it('does not repeat while Space is held, and leaves shortcuts with modifiers alone', () => {
    expect(keyAction({ code: 'Space', repeat: true })).toBeNull();
    expect(keyAction({ code: 'Space', ctrlKey: true })).toBeNull();
    expect(keyAction({ code: 'Space', metaKey: true })).toBeNull();
    expect(keyAction({ code: 'Space', altKey: true })).toBeNull();
  });

  it('keeps the other keys: undo, redo, the panel and cancel', () => {
    expect(keyAction({ code: 'KeyZ' })).toBe('undo');
    expect(keyAction({ code: 'KeyZ', shiftKey: true })).toBe('redo');
    expect(keyAction({ code: 'Backquote' })).toBe('panel');
    expect(keyAction({ code: 'Escape' })).toBe('cancel');
    expect(keyAction({ code: 'KeyQ' })).toBeNull();
    expect(keyAction({ code: 'ArrowLeft' })).toBeNull();
  });
});
