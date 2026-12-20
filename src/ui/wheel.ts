export type WheelAction = 'zoom' | 'pan' | 'orbit';

export interface WheelLike {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
  altKey: boolean;
}

export type Device = 'trackpad' | 'mouse';

/**
 * Browsers send mouse wheels and trackpad scrolls as the same event. A wheel notch is a whole
 * number of 50 or more with no sideways movement. Anything smaller, fractional or sideways is a
 * trackpad. Returns null when the event gives no clear signal.
 */
export function detectDevice(e: WheelLike): Device | null {
  if (e.ctrlKey) return null;
  if (e.deltaMode === 1) return 'mouse';
  if (e.deltaX !== 0) return 'trackpad';
  const ay = Math.abs(e.deltaY);
  if (!Number.isInteger(e.deltaY) || ay < 50) return 'trackpad';
  return 'mouse';
}

/** What a wheel event should do, given the configured mode and the last device seen. */
export function wheelAction(
  e: WheelLike,
  mode: string,
  last: Device,
): { action: WheelAction; device: Device } {
  if (e.ctrlKey) return { action: 'zoom', device: last };
  let device: Device;
  if (mode === 'trackpad') device = 'trackpad';
  else if (mode === 'mouse') device = 'mouse';
  else device = detectDevice(e) ?? last;
  if (device === 'mouse') return { action: 'zoom', device };
  return { action: e.altKey ? 'orbit' : 'pan', device };
}
