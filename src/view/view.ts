import type { Frustum } from 'three';
import type { Config } from '../core/config';

/** What every view is told each frame. */
export interface Frame {
  /** Real seconds since the last frame, for easing and fades. */
  dt: number;
  /** Seconds of animation since the page loaded: sways, ripples, cheering. Runs while idle. */
  time: number;
  /** Seconds of play (`Game.time`), which times the works rising and the trees falling. */
  gameTime: number;
  cfg: Config;
  /** How strongly the contour lines show, from 0 to 1. */
  contourAlpha: number;
  /**
   * Where the camera is, for views that draw less far from it. Absent (as in the studio, which
   * shows several cameras at once), they draw everything and let the shader thin it.
   */
  eye?: { x: number; y: number; z: number };
  /** What the camera sees, for views that leave out what is off screen. Absent as `eye` is. */
  sight?: Frustum;
}

/**
 * One thing drawn in the world, brought up to date each frame from the core state it was given
 * when it was made. `World` keeps a list of them and updates each in turn.
 */
export interface View {
  /** Names the view in the bench's figures, when its field in `World` doesn't. */
  readonly label?: string;
  update(frame: Frame): void;
}
