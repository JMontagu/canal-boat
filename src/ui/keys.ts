export type KeyAction = 'weir' | 'undo' | 'redo' | 'panel' | 'cancel' | null;

export interface KeyLike {
  code: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
}

/**
 * What a key press does. Space opens the weir, and pressing it again closes it and resets the
 * canal. Holding the key down does not repeat it.
 */
export function keyAction(e: KeyLike): KeyAction {
  if (e.code === 'Space') return e.repeat || e.ctrlKey || e.metaKey || e.altKey ? null : 'weir';
  if (e.code === 'Backquote') return 'panel';
  if (e.code === 'Escape') return 'cancel';
  if (e.code === 'KeyZ' && !e.altKey) return e.shiftKey ? 'redo' : 'undo';
  return null;
}
