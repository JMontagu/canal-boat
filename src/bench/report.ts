import type { ViewResult } from './measure';
import { VIEW_TITLES } from './views';

/** One measurement of the six views, and what it was made on. */
export interface Report {
  /** The build measured, if the address named one. */
  label: string;
  /** `Cool`, or `Warm` after ten minutes of play. */
  when: string;
  device: string;
  screen: string;
  views: ViewResult[];
}

export const COLUMNS = ['View', 'On time', 'Typical', 'Slowest', 'CPU', 'Calls', 'Triangles'];

/** A view's row under `COLUMNS`. Times are in milliseconds. */
export function row(r: ViewResult): string[] {
  return [
    VIEW_TITLES[r.view],
    `${(Math.floor(r.onTime * 1000) / 10).toFixed(1)}%`,
    r.typical.toFixed(1),
    r.slowest.toFixed(1),
    r.cpu.toFixed(1),
    String(r.calls),
    `${Math.round(r.triangles / 1000)}k`,
  ];
}

/** A phone in Low Power Mode draws at half pace, which would spoil the figures. */
export function slowPace(views: readonly ViewResult[]): boolean {
  return views.length > 0 && views.every((v) => v.interval > 30 && v.typical < 16);
}
