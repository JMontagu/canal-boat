import * as THREE from 'three';
import type { Config } from '../core/config';
import type { OpeningGlint } from '../core/opening';
import type { Site } from '../core/site';
import { Glint, GlintPath } from './glint';
import { InkTrail } from './inkTrail';
import type { Frame, View } from './view';

/**
 * The glint's whole flight in the opening: the spark along its path, and the ink it leaves beneath
 * it. Made for one opening and thrown away at its end, so that nothing of it stays in the game.
 */
export class GlintFlight implements View {
  readonly label = 'glint flight';
  readonly group = new THREE.Group();
  private readonly glint: Glint;
  private readonly ink: InkTrail;

  constructor(site: Site, cfg: Config, now: () => OpeningGlint | null) {
    const { map, hm } = site;
    const path = new GlintPath(map, cfg);
    const end = map.stub[map.stub.length - 1]!;
    this.glint = new Glint(() => {
      const at = now();
      return at && { path, flown: at.flown, gone: at.gone };
    });
    this.ink = new InkTrail(hm, () => {
      const at = now();
      return at && { end, heading: map.lock.dir, drawn: path.inked(at.flown), shown: at.ink };
    });
    this.group.add(this.glint.mesh, this.ink.mesh);
  }

  update(frame: Frame): void {
    this.glint.update(frame);
    this.ink.update(frame);
  }

  dispose(): void {
    this.glint.dispose();
    this.ink.dispose();
    this.group.removeFromParent();
  }
}
