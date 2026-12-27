import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Pt } from '../core/heightmap';
import type { MapData } from '../core/mapgen';
import { sketchSheet, type SheetSketch } from '../core/surveySheet';
import { hillMarks, Ink, treeMark } from './sheetInk';
import { sheetLevel } from './modelSides';
import { INK } from './surveyGuide';
import type { Frame, View } from './view';

/** What the sheet is drawn from. */
export interface SheetSite {
  map: MapData;
  /** True once the canal joins the outflow, which then shows its wash. */
  readonly connectedToDock: boolean;
}

/** Widths of the pen's lines on the sheet, in units. */
const CONTOUR_WIDTH = 0.17;
const BANK_WIDTH = 0.22;
/** How far one layer of ink lies above the one below. */
const LAYER = 0.04;

/**
 * The survey sheet the model sits on: parchment out past the haze, with the country beyond the map
 * drawn on it flat in ink. It is built when the map is, and again only when a setting it is drawn
 * from changes.
 */
export class SurveySheet implements View {
  readonly group = new THREE.Group();
  /** How many times the sheet has been drawn, and its country sketched afresh. */
  drawn = 0;
  sketched = 0;
  /** The country as it is drawn now. */
  sketch: SheetSketch | null = null;
  private sketchKey = '';
  private drawnKey = '';
  private outflowWash: THREE.Mesh | null = null;
  private extent = 0;

  constructor(
    private readonly site: SheetSite,
    cfg: Config,
  ) {
    this.sync(cfg);
  }

  update({ cfg }: Frame): void {
    this.sync(cfg);
    if (this.outflowWash) this.outflowWash.visible = this.site.connectedToDock;
  }

  private sync(cfg: Config): void {
    const { extent, woods, hills, sideDepth } = cfg.sheet;
    const sketchKey = `${extent} ${woods} ${hills} ${cfg.contours.interval}`;
    const { canal, path, look } = cfg;
    const key = `${sketchKey} ${sideDepth} ${canal.width} ${canal.depth} ${path.width} ${look.pathColor} ${look.waterColor}`;
    if (key === this.drawnKey) return;
    if (sketchKey !== this.sketchKey) {
      this.sketch = sketchSheet(this.site.map, {
        extent,
        woods,
        hills,
        interval: cfg.contours.interval,
      });
      this.sketchKey = sketchKey;
      this.sketched++;
    }
    this.drawnKey = key;
    this.draw(cfg, this.sketch as SheetSketch);
  }

  private draw(cfg: Config, sketch: SheetSketch): void {
    this.clear();
    this.drawn++;
    const level = sheetLevel(this.site.map, cfg);
    const half = canalHalf(cfg);
    const extent = Math.max(Math.abs(sketch.feeder[1]!.x), Math.abs(sketch.feeder[1]!.z));
    this.extent = extent;

    const paper = new THREE.PlaneGeometry(extent * 2, extent * 2);
    paper.rotateX(-Math.PI / 2);
    this.add(paper, INK.parchment, 1, 0, level);

    const contours = new Ink();
    const c = sketch.contours;
    for (let i = 0; i < c.length; i += 4) {
      contours.line({ x: c[i]!, z: c[i + 1]! }, { x: c[i + 2]!, z: c[i + 3]! }, CONTOUR_WIDTH);
    }
    this.add(contours.geometry(), INK.valid, 0.4, 1, level);

    const wash = (line: Pt[]): THREE.Mesh => {
      const ink = new Ink();
      ink.line(line[0]!, line[1]!, half * 2);
      return this.add(ink.geometry(), new THREE.Color(cfg.look.waterColor), 0.4, 2, level);
    };
    wash(sketch.feeder);
    this.outflowWash = wash(sketch.outflow);
    this.outflowWash.visible = this.site.connectedToDock;

    const path = new Ink();
    for (const line of sketch.path) path.line(line[0]!, line[1]!, cfg.path.width);
    this.add(path.geometry(), new THREE.Color(cfg.look.pathColor), 1, 3, level);

    const drawings = new Ink();
    for (const line of [sketch.feeder, sketch.outflow]) {
      drawings.beside(line[0]!, line[1]!, half, BANK_WIDTH);
      drawings.beside(line[0]!, line[1]!, -half, BANK_WIDTH);
    }
    for (const hill of sketch.hills) hillMarks(drawings, hill);
    for (const tree of sketch.woods.flat()) treeMark(drawings, tree);
    this.add(drawings.geometry(), INK.valid, 0.85, 4, level);
  }

  /** One layer of flat colour on the sheet, unlit, as paper and ink are. */
  private add(
    geo: THREE.BufferGeometry,
    color: THREE.Color,
    opacity: number,
    layer: number,
    level: number,
  ): THREE.Mesh {
    const mat = new THREE.MeshBasicMaterial({
      color,
      opacity,
      transparent: opacity < 1,
      depthWrite: opacity === 1,
      polygonOffset: layer > 0,
      polygonOffsetFactor: -layer,
      polygonOffsetUnits: -layer,
    });
    fadeRim(mat, this.extent);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = level + layer * LAYER;
    mesh.renderOrder = 2 + layer;
    this.group.add(mesh);
    return mesh;
  }

  private clear(): void {
    for (const o of [...this.group.children]) {
      const mesh = o as THREE.Mesh;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      this.group.remove(mesh);
    }
    this.outflowWash = null;
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}

/** The share of the way out where the sheet starts to fade into the horizon. */
const RIM = 0.7;

/**
 * Fade a layer of the sheet into the haze's colour toward its far edge, so the edge never shows
 * against the sky, however thin the haze is set.
 */
function fadeRim(mat: THREE.MeshBasicMaterial, extent: number): void {
  const from = (extent * RIM).toFixed(1);
  const to = extent.toFixed(1);
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvSheet = (modelMatrix * vec4(transformed, 1.0)).xz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;')
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        #ifdef USE_FOG
          float rim = max(abs(vSheet.x), abs(vSheet.y));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(${from}, ${to}, rim));
        #endif`,
      );
  };
  mat.customProgramCacheKey = () => `sheet-rim:${to}`;
}

/** Half the width between a canal's banks. */
const canalHalf = (cfg: Config): number => cfg.canal.width / 2 + 0.2;
