import type { Config, ConfigStore } from '../core/config';

export interface Control {
  group: keyof Config;
  key: string;
  label: string;
  kind: 'range' | 'color' | 'bool' | 'select';
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
}

const r = (
  group: keyof Config,
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
): Control => ({
  group,
  key,
  label,
  kind: 'range',
  min,
  max,
  step,
});
const c = (group: keyof Config, key: string, label: string): Control => ({
  group,
  key,
  label,
  kind: 'color',
});
const b = (group: keyof Config, key: string, label: string): Control => ({
  group,
  key,
  label,
  kind: 'bool',
});
const sel = (group: keyof Config, key: string, label: string, options: string[]): Control => ({
  group,
  key,
  label,
  kind: 'select',
  options,
});

export const GROUP_TITLES: Record<keyof Config, string> = {
  canal: 'Canal',
  towpath: 'Towpath',
  water: 'Water',
  boat: 'Boat',
  survey: 'Survey',
  contours: 'Contours',
  look: 'Look',
  nature: 'Nature',
  sheet: 'Survey sheet',
  path: 'Village path',
  bridge: 'Bridges',
  camera: 'Camera',
  ui: 'Interface',
  opening: 'Opening',
  map: 'Map',
};

/** Every tunable value, grouped for the panel. */
export const PANEL_SCHEMA: Control[] = [
  r('canal', 'width', 'Bed width', 1.5, 6, 0.1),
  r('canal', 'depth', 'Depth', 0.4, 2, 0.05),
  r('canal', 'bankRun', 'Bank slope (run per rise)', 0.3, 3, 0.05),
  r('canal', 'minRadius', 'Tightest turn (radius)', 2.5, 15, 0.5),
  r('canal', 'digSpeed', 'Digging speed', 1, 60, 1),
  r('canal', 'wallSpeed', 'Wall building speed', 2, 80, 1),
  r('canal', 'wallRise', 'Wall rise time (s)', 0.1, 3, 0.1),
  r('canal', 'maxEmbankment', 'Deepest drop to embank', 0, 4, 0.1),
  r('canal', 'maxCutting', 'Highest rise to cut through', 0, 8, 0.1),
  r('canal', 'embankTop', 'Embankment top width', 0.5, 4, 0.1),
  r('canal', 'embankRun', 'Embankment slope (run per rise)', 1, 4, 0.1),
  r('towpath', 'height', 'Height above the water', 0.05, 0.8, 0.05),
  r('towpath', 'width', 'Track width', 0.8, 3, 0.1),
  r('towpath', 'minWidth', 'Narrowest in tight places', 0.4, 1.6, 0.1),
  r('towpath', 'verge', 'Verge by the water', 0.1, 1, 0.05),
  r('towpath', 'stones', 'Stoniness', 0, 1, 0.05),
  r('water', 'frontSpeed', 'Fill-front speed', 1, 30, 0.5),
  r('water', 'drainTime', 'Drain time (s)', 0.5, 15, 0.5),
  r('water', 'dryThreshold', 'Dryness threshold', 0, 0.5, 0.01),
  r('boat', 'speed', 'Speed', 0.5, 12, 0.1),
  r('boat', 'delay', 'Delay behind front', 0, 10, 0.1),
  r('boat', 'bowClearance', 'Water kept ahead of bow', 0, 4, 0.1),
  r('boat', 'minDepth', 'Deep enough (fraction)', 0.1, 1, 0.05),
  r('boat', 'length', 'Length', 3, 9, 0.1),
  r('boat', 'beam', 'Beam', 0.6, 1.6, 0.05),
  r('boat', 'pivot', 'Turns about (from bow)', 0.25, 0.5, 0.01),
  r('boat', 'rudderMax', 'Rudder, hard over (degrees)', 0, 45, 1),
  r('boat', 'rudderSwing', 'Rudder swing (times life)', 1, 3, 0.1),
  r('boat', 'rudderLead', 'Rudder lead', 0, 3, 0.1),
  r('boat', 'wake', 'Wake', 0, 1, 0.05),
  r('boat', 'wakeLength', 'Wake length', 1, 18, 0.5),
  r('boat', 'wakeLinger', 'Ripples on the banks (s)', 1, 20, 0.5),
  r('boat', 'waterline', 'Shade at the waterline', 0, 1, 0.05),
  r('survey', 'markerSize', 'Marker size', 0.5, 2.5, 0.05),
  r('survey', 'endSnap', 'Canal end snap radius', 1, 8, 0.5),
  r('survey', 'dockSnap', 'Dock snap radius', 1, 10, 0.5),
  r('survey', 'flagSpacing', 'Flag spacing', 1, 6, 0.5),
  r('survey', 'gravity', 'Gravity strength', 0, 1, 0.05),
  r('survey', 'gravityRange', 'Gravity range', 0, 0.6, 0.05),
  r('survey', 'deadAngle', 'No-gravity angle (deg)', 0, 15, 0.5),
  b('survey', 'showGuides', 'Show turning circles'),
  r('survey', 'previewEvery', 'Bridge preview re-plan (s)', 0, 1, 0.05),
  r('survey', 'touchSnap', 'Touch snap radius (px)', 12, 80, 2),
  r('survey', 'touchLift', 'Touch aim lift (px)', 0, 160, 5),
  r('survey', 'tapTime', 'Tap time (s)', 0.1, 1, 0.05),
  r('survey', 'tapMove', 'Tap move (px)', 2, 40, 1),
  r('survey', 'reachWash', 'Reach wash opacity', 0, 1, 0.05),
  r('survey', 'reachFade', 'Reach wash fade (s)', 0, 2, 0.05),
  r('survey', 'ringFloat', 'Ring above the banks', 0, 1.5, 0.05),
  r('survey', 'ringGlow', 'Ring glow', 0, 1, 0.05),
  r('survey', 'ringTurn', 'Ring turns to ink (s)', 0, 1, 0.05),
  r('survey', 'sealSize', 'Seal width', 1, 3.5, 0.05),
  r('survey', 'sealFade', 'Seal gone after (s)', 0.5, 4, 0.1),
  r('survey', 'sealSinkAt', 'Seal starts sinking', 0, 0.9, 0.05),
  r('survey', 'sealStampTime', 'Seal stamps in (s)', 0.02, 0.5, 0.01),
  r('survey', 'sealSquashTime', 'Seal squashes in (s)', 0.02, 0.5, 0.01),
  r('survey', 'printFade', 'Dirt print goes in (s)', 0.02, 1, 0.01),
  r('contours', 'interval', 'Interval', 0.1, 2, 0.05),
  r('contours', 'opacity', 'Opacity', 0, 1, 0.01),
  r('contours', 'fadeIn', 'Fade-in (s)', 0.05, 2, 0.05),
  r('contours', 'hold', 'Hold (s)', 0, 15, 0.5),
  r('contours', 'fadeOut', 'Fade-out (s)', 0.1, 6, 0.1),
  b('contours', 'alwaysOn', 'Always on'),
  r('look', 'sunAzimuth', 'Sun direction', 0, 360, 1),
  r('look', 'sunElevation', 'Sun height', 8, 80, 1),
  r('look', 'fogDensity', 'Fog density', 0, 0.04, 0.001),
  r('look', 'shadowSoftness', 'Shadow softness', 0, 8, 0.1),
  c('look', 'grassLow', 'Low grass'),
  c('look', 'grassHigh', 'High grass'),
  c('look', 'soil', 'Soil'),
  c('look', 'waterColor', 'Water colour'),
  c('look', 'boatHull', 'Boat tar'),
  c('look', 'boatTimber', 'Boat oak'),
  c('look', 'boatCloth', 'Boat cloth'),
  c('look', 'boatTrimRed', 'Boat red trim'),
  c('look', 'boatTrimOchre', 'Boat ochre trim'),
  r('look', 'waterOpacity', 'Water opacity', 0.2, 1, 0.01),
  r('look', 'waterSky', 'Sky on the water', 0, 1, 0.01),
  c('look', 'pathColor', 'Village path'),
  c('look', 'towpathColor', 'Towpath'),
  c('look', 'brickColor', 'Bridge brick'),
  c('look', 'leafLight', 'Leaves in the light'),
  c('look', 'leafDark', 'Leaves in the dark'),
  c('look', 'bark', 'Bark'),
  c('look', 'skyBlue', 'Sky blue'),
  c('look', 'skyCloud', 'Clouds'),
  c('look', 'skyHorizon', 'Horizon and haze'),
  c('look', 'shadowTint', 'Light in the shade'),
  r('look', 'brushStrength', 'Brushwork strength', 0, 2, 0.05),
  r('look', 'brushSize', 'Brushwork size', 0.3, 3, 0.05),
  r('look', 'cloudShade', 'Cloud shade', 0, 1, 0.05),
  r('look', 'cloudSize', 'Cloud shade size', 10, 100, 1),
  r('look', 'cloudSpeed', 'Cloud shade speed', 0, 8, 0.1),
  r('look', 'loadingFade', 'Loading screen fade (s, next load)', 0, 3, 0.05),
  r('sheet', 'extent', 'Reach from the centre', 100, 600, 10),
  r('sheet', 'woods', 'Clumps of woods', 0, 200, 5),
  r('sheet', 'hills', 'Hachured hills', 0, 20, 1),
  c('sheet', 'sideColour', 'Cut face of the model'),
  r('sheet', 'sideDepth', 'Depth of the model', 1, 16, 0.5),
  r('sheet', 'outlineWidth', 'Outline width', 0.05, 1, 0.05),
  r('sheet', 'outlineOpacity', 'Outline opacity', 0, 1, 0.05),
  sel('camera', 'inputMode', 'Scroll input', ['auto', 'trackpad', 'mouse']),
  r('camera', 'orbitSpeed', 'Orbit speed', 0.001, 0.015, 0.0005),
  r('camera', 'panSpeed', 'Pan speed', 0.2, 4, 0.1),
  r('camera', 'zoomSpeed', 'Zoom speed', 0.2, 4, 0.1),
  r('camera', 'minZoom', 'Closest zoom', 3, 40, 1),
  r('camera', 'maxZoom', 'Farthest zoom', 60, 250, 5),
  b('opening', 'play', 'Play at page load'),
  r('opening', 'hold', 'Empty lock held (s)', 0, 5, 0.1),
  r('opening', 'creakDelay', 'Water alone before creaks (s)', 0, 3, 0.1),
  r('opening', 'boatTime', 'Boat comes in over (s)', 1, 6, 0.1),
  r('opening', 'recoil', 'Drift back from the gates', 0, 2, 0.05),
  r('opening', 'settle', 'Rock after the bump', 0, 0.15, 0.005),
  r('opening', 'floatUp', 'Camera floats up over (s)', 0.5, 5, 0.05),
  r('opening', 'floatBack', 'Camera sweeps back over (s)', 0.5, 5, 0.05),
  r('opening', 'startBack', 'First view: short of gates', 4, 12, 0.1),
  r('opening', 'startAside', 'First view: from the water', 0.5, 4, 0.1),
  r('opening', 'startHeight', 'First view: height', 1.5, 5, 0.1),
  r('opening', 'startTilt', 'First view: tilt down (degrees)', 10, 60, 1),
  r('opening', 'midHeight', 'Over the gates: height', 4, 14, 0.5),
  r('opening', 'midBack', 'Over the gates: short of them', 8, 25, 0.5),
  r('opening', 'endHeight', 'Closing view: height', 15, 45, 0.5),
  r('opening', 'endBack', 'Closing view: behind the end', 20, 60, 0.5),
  r('opening', 'endTilt', 'Closing view: tilt down (degrees)', 10, 40, 0.5),
  r('opening', 'glintDelay', 'Stillness before the glint (s)', 0, 3, 0.1),
  r('opening', 'glintTime', 'Glint comes down over (s)', 0.5, 5, 0.1),
  r('opening', 'ringFade', 'Ring fades in over (s)', 0.1, 4, 0.1),
  r('opening', 'comeDown', 'Comes down to the game over (s)', 0, 8, 0.1),
  r('nature', 'treeDensity', 'Tree density (new map)', 0, 3, 0.1),
  r('nature', 'flowerDensity', 'Wildflower density (new map)', 0, 3, 0.1),
  r('nature', 'chopTime', 'Tree chopping time (s)', 0.8, 8, 0.1),
  r('nature', 'wiltTime', 'Flower wilting time (s)', 0.5, 6, 0.1),
  r('nature', 'treeClear', 'Trees felled beyond the works', 0, 2, 0.05),
  r('nature', 'flowerClear', 'Flowers cleared beyond the works', 0, 2, 0.05),
  r('nature', 'grassDensity', 'Grass tufts per square unit', 0, 6, 0.1),
  r('nature', 'grassSlope', 'Grass thins from slope', 0, 0.7, 0.01),
  r('nature', 'grassSize', 'Grass height', 0.05, 1, 0.01),
  r('nature', 'grassNear', 'Grass thins from (distance)', 5, 200, 1),
  r('nature', 'grassFar', 'Grass gone at (distance)', 10, 300, 1),
  b('path', 'enabled', 'Village path (new map)'),
  r('path', 'width', 'Path width', 0.6, 4, 0.1),
  r('path', 'maxGrade', 'Steepest gradient (new map)', 0.05, 0.4, 0.005),
  r('path', 'minRadius', 'Tightest bend (new map)', 2, 20, 0.5),
  r('path', 'wander', 'Meander (new map)', 0, 1.5, 0.05),
  r('path', 'towpathOffset', 'Gap beside the canal', 0.3, 4, 0.1),
  r('path', 'scarStrength', 'Old path scar', 0, 1, 0.05),
  r('bridge', 'width', 'Bridge width', 2, 6, 0.1),
  r('bridge', 'channel', 'Water in the bridge hole', 2, 5, 0.1),
  r('bridge', 'towpath', 'Towpath under the arch', 0.8, 2, 0.05),
  r('bridge', 'headroom', 'Headroom under the arch', 1.2, 2.2, 0.05),
  r('bridge', 'length', 'Masonry length', 7, 14, 0.1),
  r('bridge', 'grade', 'Hump and ramp slope', 0.1, 0.5, 0.01),
  r('bridge', 'maxGrade', 'Steepest ramp', 0.2, 0.7, 0.01),
  r('bridge', 'parapet', 'Parapet height', 0.3, 1.5, 0.05),
  r('bridge', 'buildTime', 'Bridge building time (s)', 0.1, 5, 0.1),
  r('bridge', 'brickShare', 'Share of maps in brick', 0, 1, 0.05),
  r('ui', 'undoFade', 'Undo button fade (s)', 0.05, 3, 0.05),
  r('ui', 'undoDim', 'Undo button dimmed', 0, 1, 0.05),
  r('map', 'seed', 'Seed', 1, 99, 1),
  b('map', 'wireframe', 'Wireframe'),
  b('map', 'showFps', 'Show FPS'),
];

export interface PanelActions {
  regenerate: () => void;
  randomSeed: () => void;
  copyConfig: () => void;
  reset: () => void;
}

/** A live tuning panel. Opens with the backtick key. */
export class TuningPanel {
  readonly el: HTMLElement;
  private inputs: Array<{ ctl: Control; input: HTMLInputElement; out?: HTMLElement }> = [];
  private selects: Array<{ ctl: Control; sl: HTMLSelectElement }> = [];
  private toast: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly store: ConfigStore,
    actions: PanelActions,
  ) {
    this.el = document.createElement('aside');
    this.el.id = 'panel';
    this.el.hidden = true;
    const title = document.createElement('h1');
    title.textContent = 'Tuning';
    this.el.append(title);
    const help = document.createElement('p');
    help.className = 'help';
    help.textContent =
      'Click the brass ring at the canal end to lay a survey line toward the cursor, click to place it, then click its wax seal to approve it and watch the canal being dug. Red ink circles show the tightest turn, so a red mark under the cursor means out of reach. Aim at the compass rose at the dock to finish the canal, and it is sealed in wax when joined. Click the ring again, right-click or press Esc to cancel a survey. Click the lock or the boat, or press Space, to open or close the weir, which also resets the canal. Right-drag orbits, Shift + right-drag pans, wheel zooms. Arrows pan, Q and E rotate. Z undoes, Shift + Z redoes.';
    this.el.append(help);

    const buttons = document.createElement('div');
    buttons.className = 'buttons';
    for (const [label, fn] of [
      ['Regenerate map', actions.regenerate],
      ['Random seed', actions.randomSeed],
      ['Copy config', actions.copyConfig],
      ['Reset', actions.reset],
    ] as Array<[string, () => void]>) {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.addEventListener('click', fn);
      buttons.append(btn);
    }
    this.el.append(buttons);
    this.toast = document.createElement('div');
    this.toast.className = 'toast';
    this.el.append(this.toast);

    let current: keyof Config | null = null;
    let section: HTMLElement | null = null;
    for (const ctl of PANEL_SCHEMA) {
      if (ctl.group !== current) {
        current = ctl.group;
        const det = document.createElement('details');
        det.open = ['canal', 'water', 'contours'].includes(ctl.group);
        const sum = document.createElement('summary');
        sum.textContent = GROUP_TITLES[ctl.group];
        det.append(sum);
        this.el.append(det);
        section = det;
      }
      section?.append(this.row(ctl));
    }
    parent.append(this.el);
    this.refresh();
  }

  toggle(force?: boolean): void {
    this.el.hidden = force === undefined ? !this.el.hidden : !force;
  }

  get visible(): boolean {
    return !this.el.hidden;
  }

  /** Re-read every value from the config, e.g. after a reset. */
  refresh(): void {
    for (const { ctl, sl } of this.selects) {
      sl.value = String(
        (this.store.value[ctl.group] as unknown as Record<string, string>)[ctl.key],
      );
    }
    for (const { ctl, input, out } of this.inputs) {
      const v = (
        this.store.value[ctl.group] as unknown as Record<string, number | string | boolean>
      )[ctl.key];
      if (ctl.kind === 'bool') input.checked = v === true;
      else input.value = String(v);
      if (out) out.textContent = String(v);
    }
  }

  flash(message: string): void {
    this.toast.textContent = message;
    window.setTimeout(() => {
      if (this.toast.textContent === message) this.toast.textContent = '';
    }, 2500);
  }

  private row(ctl: Control): HTMLElement {
    const label = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = ctl.label;
    const input = document.createElement('input');
    let out: HTMLElement | undefined;
    if (ctl.kind === 'range') {
      input.type = 'range';
      input.min = String(ctl.min);
      input.max = String(ctl.max);
      input.step = String(ctl.step);
      out = document.createElement('output');
      input.addEventListener('input', () => {
        const n = Number(input.value);
        this.store.set(ctl.group, ctl.key, n);
        if (out) out.textContent = String(n);
      });
    } else if (ctl.kind === 'select') {
      const sl = document.createElement('select');
      for (const o of ctl.options ?? []) sl.add(new Option(o, o));
      sl.addEventListener('change', () => this.store.set(ctl.group, ctl.key, sl.value));
      label.append(name, sl);
      this.selects.push({ ctl, sl });
      return label;
    } else if (ctl.kind === 'color') {
      input.type = 'color';
      input.addEventListener('input', () => this.store.set(ctl.group, ctl.key, input.value));
    } else {
      input.type = 'checkbox';
      input.addEventListener('change', () => this.store.set(ctl.group, ctl.key, input.checked));
    }
    label.append(name, input);
    if (out) label.append(out);
    this.inputs.push({ ctl, input, out });
    return label;
  }
}
