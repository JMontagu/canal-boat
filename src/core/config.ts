/** Every tunable value lives here. The tuning panel reads and writes this object. */
export interface Config {
  canal: {
    width: number;
    depth: number;
    bankRun: number;
    /** Tightest turn the canal can make, measured at the centreline. */
    minRadius: number;
    /** How fast the crew digs along an approved survey line, in units per second. */
    digSpeed: number;
    /** How fast the retaining walls are built along the canal, in units per second. */
    wallSpeed: number;
    /** How long each stretch of wall takes to rise, in seconds. */
    wallRise: number;
    /** The furthest the land may lie below the water: a line over lower land is blocked. */
    maxEmbankment: number;
    /** The furthest the land may rise above the water and still be cut through level. */
    maxCutting: number;
    /** Width of an embankment's level top, from the canal's edge to where its side starts. */
    embankTop: number;
    /** How far an embankment's sides run out for each unit of height. */
    embankRun: number;
  };
  towpath: {
    height: number;
    width: number;
    minWidth: number;
    verge: number;
    stones: number;
  };
  water: { frontSpeed: number; drainTime: number; dryThreshold: number };
  boat: {
    speed: number;
    delay: number;
    /** Water kept free ahead of the bow where the boat stops. */
    bowClearance: number;
    /** Water this deep, as a fraction of the canal depth, is deep enough for the bow. */
    minDepth: number;
    /** The hull's length, rudder included, and its width. */
    length: number;
    beam: number;
    /** How far along the hull from the bow it turns about, as a fraction: 0.5 is its middle. */
    pivot: number;
    /** The furthest the rudder goes over to either side, in degrees. */
    rudderMax: number;
    /** How much larger than life the rudder's swing is on a gentle bend: 1 is true to life. */
    rudderSwing: number;
    /** How far the boat travels between the rudder starting to move and its heading changing. */
    rudderLead: number;
    /** How strongly the wake shows, from 0, none, to 1. */
    wake: number;
    /** How far behind the stern the wake reaches before it has faded out. */
    wakeLength: number;
    /** How many seconds the ripples stay along the banks after the boat passes. */
    wakeLinger: number;
    /** How dark the band of water round the hull is, from 0, none, to 1. */
    waterline: number;
  };
  survey: {
    /** Size of the survey stakes, tags and rings, as a multiple. */
    markerSize: number;
    /** How close the cursor must be to the canal end to pick it up. */
    endSnap: number;
    /** How close the cursor must be to the dock to snap the survey onto it. */
    dockSnap: number;
    /** Distance between flags along the line. */
    flagSpacing: number;
    /** How strongly a line near the tightest turn is pulled onto it, from 0 to 1. */
    gravity: number;
    /** How close to the tightest turn a line must be for gravity to act, as a share of it. */
    gravityRange: number;
    /** Within this many degrees of straight ahead there is no gravity. */
    deadAngle: number;
    /** Draw the turning circles faintly while surveying, as a guide to the gravity. */
    showGuides: boolean;
    /** Seconds between re-plans of the path works a survey line would need, while it is aimed. */
    previewEvery: number;
    /** On touch, how close a tap must be to the canal end or the target stake, in screen pixels. */
    touchSnap: number;
    /** On touch, how far above the sliding fingertip the target is held, in screen pixels. */
    touchLift: number;
    /** The longest a touch can last and still count as a tap, in seconds. */
    tapTime: number;
    /** The furthest a touch can move and still count as a tap, in screen pixels. */
    tapMove: number;
    /** How strongly the reachable land is washed in parchment while the end is held on touch. */
    reachWash: number;
    /** How long the reach wash takes to fade in or out, in seconds. */
    reachFade: number;
    /** How far above the banks the canal end's brass ring floats, in units. */
    ringFloat: number;
    /** How strong the golden glow under the floating ring is, from 0 to 1. */
    ringGlow: number;
    /** Seconds the ring takes to sink and turn to ink, or back, and to fade in or out. */
    ringTurn: number;
    /** The width of the wax seal, in units. */
    sealSize: number;
    /** Seconds from releasing on the seal until its stamped wax has faded away. */
    sealFade: number;
    /** How far through `sealFade` the wax starts to sink, from 0 to 1. */
    sealSinkAt: number;
    /** Seconds for the stamp to press into the wax. */
    sealStampTime: number;
    /** Seconds for the wax to squash under a press. */
    sealSquashTime: number;
    /** Seconds for the print in the dirt to go once the digging cuts it. */
    printFade: number;
  };
  contours: {
    interval: number;
    opacity: number;
    fadeIn: number;
    hold: number;
    fadeOut: number;
    alwaysOn: boolean;
  };
  look: {
    sunAzimuth: number;
    sunElevation: number;
    fogDensity: number;
    shadowSoftness: number;
    grassLow: string;
    grassHigh: string;
    soil: string;
    waterColor: string;
    waterOpacity: number;
    /** How strongly the sky shows on the water, 0 to 1. */
    waterSky: number;
    /** The worn earth of the village path. */
    pathColor: string;
    towpathColor: string;
    /** The brick of a brick bridge. */
    brickColor: string;
    /** The trees' leaves where the sun catches them, and in their depths. */
    leafLight: string;
    leafDark: string;
    bark: string;
    /** The painted sky: the blue between the clouds, the clouds, and the hazy horizon. */
    skyBlue: string;
    skyCloud: string;
    skyHorizon: string;
    /** The colour of the light in the shade. */
    shadowTint: string;
    /** The boat's colours: its tarred hull, bare oak and canvas. */
    boatHull: string;
    boatTimber: string;
    boatCloth: string;
    /** The two paints on the boat: its cabin roof's edge and the band on its tiller. */
    boatTrimRed: string;
    boatTrimOchre: string;
    /** How strongly the brushwork breaks up the natural colours. 0 is plain colour. */
    brushStrength: number;
    /** The size of the brushwork's dabs, as a multiple. */
    brushSize: number;
    /** How much of the sun a cloud takes. 0 is no cloud shade. */
    cloudShade: number;
    /** How broad the patches of cloud shade are, in units. */
    cloudSize: number;
    /** How fast the cloud shade drifts, in units per second. 0 holds it still. */
    cloudSpeed: number;
    /** How long the loading screen takes to fade, in seconds. Shows at the next page load. */
    loadingFade: number;
  };
  /** The survey sheet past the map's edges. All are read when the sheet is built. */
  sheet: {
    /** How far the sheet reaches from the map's centre, in units. */
    extent: number;
    /** Clumps of woods marks, and hachured hills. */
    woods: number;
    hills: number;
    /** The model's cut face, the earth's colour. */
    sideColour: string;
    /** How far below the lowest ground, or the canal's bed, the sheet lies. */
    sideDepth: number;
    /** The ink line round the top edge of the model. */
    outlineWidth: number;
    outlineOpacity: number;
  };
  camera: {
    orbitSpeed: number;
    panSpeed: number;
    zoomSpeed: number;
    minZoom: number;
    maxZoom: number;
    /** How scroll wheel and trackpad scroll events are read: auto, trackpad or mouse. */
    inputMode: string;
  };
  nature: {
    /** Trees across the map. Steep slopes and hills get more. 0 is none. Applies on a new map. */
    treeDensity: number;
    /** Patches of wildflowers across the map. 0 is none. Applies on a new map. */
    flowerDensity: number;
    /** How long a tree takes to be chopped down and cleared, in seconds. */
    chopTime: number;
    /** How long a flower takes to wilt, brown and vanish, in seconds. */
    wiltTime: number;
    /** A tree this near the edge of the works (the canal's cut, a bridge, new path) is felled. */
    treeClear: number;
    /** A flower this near the edge of the works is cleared. */
    flowerClear: number;
    /** Tufts of grass per square unit of flat ground. 0 is none. */
    grassDensity: number;
    /** Grass starts to thin at this slope, a rise over a run, and is gone where soil shows. */
    grassSlope: number;
    /** A tuft's typical height. */
    grassSize: number;
    /** Tufts start to thin this far from the camera. */
    grassNear: number;
    /** No tufts are drawn this far from the camera or further. */
    grassFar: number;
  };
  path: {
    /** Draw the village path and build bridges where the canal crosses it. Applies on a new map. */
    enabled: boolean;
    /** Width of the worn track. */
    width: number;
    /** Steepest gradient the path will take, as a rise over a run. Applies on a new map. */
    maxGrade: number;
    /** Tightest bend in the path, measured at its centreline. Applies on a new map. */
    minRadius: number;
    /** How much the path meanders on level ground. 0 is the smoothest line. Applies on a new map. */
    wander: number;
    /** Gap between the water's edge and a stretch of path re-routed to run beside the canal. */
    towpathOffset: number;
    /** How worn the scar of a re-routed path's old line is, as a share of the path. */
    scarStrength: number;
  };
  /** The humpback bridges that carry the village path over the player's canal. */
  bridge: {
    /** Along the canal. It still decides what counts as a short crossing, for the next line. */
    width: number;
    /** The width of the water in the bridge hole. */
    channel: number;
    /** The towpath's width under the arch, held at `towpath.minWidth` or more. */
    towpath: number;
    /** The least height of the arch above the towpath. */
    headroom: number;
    /** The length of the masonry on level land, end to end. */
    length: number;
    /** The slope of the hump and its ramps where there is room, as a rise over a run. */
    grade: number;
    /** The steepest a ramp may be in a tight place. */
    maxGrade: number;
    /** The parapet's height above the lane. */
    parapet: number;
    /** How long one bridge takes to build, in seconds, shared equally by its three beats. */
    buildTime: number;
    /** The share of maps whose bridges are brick: 0 is always stone, 1 always brick. */
    brickShare: number;
  };
  ui: {
    /** How long the undo button takes to fade between hidden, dimmed and full, in seconds. */
    undoFade: number;
    /** The undo button's opacity while undo is blocked, from 0 to 1. */
    undoDim: number;
  };
  /** The opening: the short film of the boat, the lock and the light before play begins. */
  opening: {
    /** Whether the start menu and the opening show at page load. */
    play: boolean;
    /** How long the empty lock is held before the boat comes into view, in seconds. */
    hold: number;
    /** From the boat coming into view to its touching the gates. */
    boatTime: number;
    /** How far the boat drifts back from the gates. */
    recoil: number;
    /** How far the boat rocks after the bump, in radians. 0 is none. */
    settle: number;
    /** How long the camera's one rise takes, over the gates and back to the wide view. */
    rise: number;
    /** The first view: short of the gates, from the water's edge, above the water; tilt in degrees. */
    startBack: number;
    startAside: number;
    startHeight: number;
    startTilt: number;
    /** Degrees the first view turns left of the gates' middle, in a wide picture only. */
    startTurn: number;
    /** The point over the gates that the rise passes near, above the water and short of them. */
    midHeight: number;
    midBack: number;
    /** The closing view: behind the canal's end on the dock light's line, above the water. */
    endHeight: number;
    endBack: number;
    endTilt: number;
    /** The stillness before the glint leaves the light, and how long it takes to land. */
    glintDelay: number;
    glintTime: number;
    /** How long the glint's trail of survey ink is. 0 is none. */
    inkLength: number;
    /** How long the ring takes to fade in this once. */
    ringFade: number;
    /** How long the camera takes to come down to the gameplay view on the first survey. */
    comeDown: number;
  };
  map: { seed: number; wireframe: boolean; showFps: boolean };
}

export const DEFAULT_CONFIG: Config = {
  canal: {
    width: 2.5,
    depth: 1,
    bankRun: 1.5,
    minRadius: 5,
    digSpeed: 10,
    wallSpeed: 14,
    wallRise: 0.7,
    maxEmbankment: 1.5,
    maxCutting: 1.5,
    embankTop: 1.2,
    embankRun: 2,
  },
  towpath: { height: 0.3, width: 1.6, minWidth: 0.8, verge: 0.3, stones: 0.5 },
  water: { frontSpeed: 9.5, drainTime: 4, dryThreshold: 0.05 },
  boat: {
    speed: 3.5,
    delay: 3,
    bowClearance: 0.2,
    minDepth: 0.6,

    length: 9,
    beam: 1.6,
    pivot: 0.33,
    rudderMax: 35,
    rudderSwing: 1.5,
    rudderLead: 1,
    wake: 0.45,
    wakeLength: 9,
    wakeLinger: 8,
    waterline: 0.65,
  },
  survey: {
    markerSize: 1,
    endSnap: 3,
    dockSnap: 4,
    flagSpacing: 2,
    gravity: 0.85,
    gravityRange: 0.3,
    deadAngle: 4,
    showGuides: true,
    previewEvery: 0.25,
    touchSnap: 32,
    touchLift: 60,
    tapTime: 0.35,
    tapMove: 10,
    reachWash: 0.6,
    reachFade: 0.35,
    ringFloat: 0.1,
    ringGlow: 0.6,
    ringTurn: 0.25,
    sealSize: 3,
    sealFade: 0.9,
    sealSinkAt: 0.1,
    sealStampTime: 0.1,
    sealSquashTime: 0.07,
    printFade: 0.15,
  },
  contours: { interval: 1, opacity: 0.55, fadeIn: 0.25, hold: 4, fadeOut: 2, alwaysOn: false },
  look: {
    sunAzimuth: 40,
    sunElevation: 38,
    fogDensity: 0.003,
    shadowSoftness: 3,
    grassLow: '#9c9c52',
    grassHigh: '#d2b870',
    soil: '#776349',
    waterColor: '#3f4229',
    waterOpacity: 0.88,
    waterSky: 0.8,
    pathColor: '#c2a488',
    brickColor: '#b45632',
    towpathColor: '#978367',
    leafLight: '#8d9148',
    leafDark: '#37431f',
    bark: '#6a5641',
    skyBlue: '#8ba5c0',
    skyCloud: '#f4ead6',
    skyHorizon: '#e8dfcd',
    shadowTint: '#a9b7d2',
    boatHull: '#2b2520',
    boatTimber: '#8f7a5c',
    boatCloth: '#cabd9c',
    boatTrimRed: '#8a3a2a',
    boatTrimOchre: '#b58a3a',
    brushStrength: 1,
    brushSize: 1,
    cloudShade: 0.6,
    cloudSize: 20,
    cloudSpeed: 1.2,
    loadingFade: 0.6,
  },
  sheet: {
    extent: 300,
    woods: 60,
    hills: 0,
    sideColour: '#776349',
    sideDepth: 1,
    outlineWidth: 0.2,
    outlineOpacity: 0.5,
  },
  camera: {
    orbitSpeed: 0.005,
    panSpeed: 1,
    zoomSpeed: 1,
    minZoom: 8,
    maxZoom: 150,
    inputMode: 'auto',
  },
  nature: {
    treeDensity: 1,
    flowerDensity: 1,
    chopTime: 2.8,
    wiltTime: 2,
    treeClear: 0.45,
    flowerClear: 0.25,
    grassDensity: 3,
    grassSlope: 0.25,
    grassSize: 0.5,
    grassNear: 60,
    grassFar: 110,
  },
  path: {
    enabled: true,
    width: 1.6,
    maxGrade: 0.167,
    minRadius: 6,
    wander: 0.5,
    towpathOffset: 1.2,
    scarStrength: 0.45,
  },
  bridge: {
    width: 3.2,
    channel: 3,
    towpath: 1.2,
    headroom: 1.6,
    length: 9,
    grade: 0.37,
    maxGrade: 0.5,
    parapet: 1,
    buildTime: 3,
    brickShare: 0.5,
  },
  ui: { undoFade: 0.6, undoDim: 0.3 },
  opening: {
    play: true,
    hold: 1.5,
    boatTime: 2.5,
    recoil: 0.8,
    settle: 0.06,
    rise: 4.25,
    startBack: 7,
    startAside: 1.5,
    startHeight: 2,
    startTilt: 31,
    startTurn: 6,
    midHeight: 7,
    midBack: 17,
    endHeight: 30,
    endBack: 40,
    endTilt: 25,
    glintDelay: 0.5,
    glintTime: 2,
    inkLength: 8,
    ringFade: 1,
    comeDown: 2.5,
  },
  map: { seed: 7, wireframe: false, showFps: true },
};

export function cloneConfig(c: Config): Config {
  return JSON.parse(JSON.stringify(c)) as Config;
}

type Json = Record<string, unknown>;

/** Copy known keys of `src` onto `dst`, keeping only values of the same type as the defaults. */
export function mergeConfig(dst: Config, src: unknown): void {
  if (typeof src !== 'object' || src === null) return;
  const walk = (d: Json, s: Json): void => {
    for (const key of Object.keys(d)) {
      const dv = d[key];
      const sv = s[key];
      if (typeof dv === 'object' && dv !== null) {
        if (typeof sv === 'object' && sv !== null) walk(dv as Json, sv as Json);
      } else if (typeof sv === typeof dv) {
        d[key] = sv;
      }
    }
  };
  walk(dst as unknown as Json, src as Json);
}

export class ConfigStore {
  readonly value: Config = cloneConfig(DEFAULT_CONFIG);
  private listeners: Array<() => void> = [];

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = null) {
    if (storage) {
      try {
        const raw = storage.getItem(ConfigStore.KEY);
        if (raw) mergeConfig(this.value, JSON.parse(raw));
      } catch {
        /* ignore corrupt or unavailable storage */
      }
    }
  }

  static readonly KEY = 'canal-boat-alpha-config';

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  set(group: keyof Config, key: string, value: number | string | boolean): void {
    const g = this.value[group] as unknown as Record<string, unknown>;
    if (typeof g[key] !== typeof value) return;
    g[key] = value;
    this.persist();
    for (const l of this.listeners) l();
  }

  reset(): void {
    const fresh = cloneConfig(DEFAULT_CONFIG);
    Object.assign(this.value, fresh);
    this.persist();
    for (const l of this.listeners) l();
  }

  toJSON(): string {
    return JSON.stringify(this.value, null, 2);
  }

  private persist(): void {
    try {
      this.storage?.setItem(ConfigStore.KEY, JSON.stringify(this.value));
    } catch {
      /* ignore */
    }
  }
}
