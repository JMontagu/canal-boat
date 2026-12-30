import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BOAT_STYLE, CargoBoat, HOLD_FLOOR } from '../src/view/cargoBoat';
import { BOAT_SINK, BOAT_SWAY } from '../src/view/structures';

const size = (boat: CargoBoat): THREE.Vector3 => {
  boat.group.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(boat.group, true).getSize(new THREE.Vector3());
};

const colour = (boat: CargoBoat, name: string): string => {
  const mesh = boat.group.getObjectByName(name) as THREE.Mesh;
  return `#${(mesh.material as THREE.MeshStandardMaterial).color.getHexString()}`;
};

describe('the cargo boat model', () => {
  it('boat-and-completion AC-8: is as long, rudder included, and as wide as its style', () => {
    const s = size(new CargoBoat());
    expect(s.z).toBeCloseTo(BOAT_STYLE.boat.length, 2);
    expect(s.x).toBeCloseTo(BOAT_STYLE.boat.beam, 2);
  });

  it('takes a new size and colours, without being rebuilt', () => {
    const style = structuredClone(BOAT_STYLE);
    const boat = new CargoBoat(style);
    const geometry = (boat.group.getObjectByName('hull') as THREE.Mesh).geometry;
    style.boat.length = 8;
    style.boat.beam = 1.5;
    style.look.boatHull = '#ff0000';
    style.look.boatTimber = '#00ff00';
    style.look.boatCloth = '#0000ff';
    boat.configure(style);
    expect(size(boat).z).toBeCloseTo(8, 2);
    expect(size(boat).x).toBeCloseTo(1.5, 2);
    expect(colour(boat, 'hull')).toBe('#ff0000');
    expect(colour(boat, 'timber')).toBe('#00ff00');
    expect(colour(boat, 'cloth')).toBe('#0000ff');
    expect((boat.group.getObjectByName('hull') as THREE.Mesh).geometry).toBe(geometry);
  });

  it('keeps the water, at its highest on the rocking boat, out of the hold', () => {
    const half = BOAT_STYLE.boat.length / 2;
    const water = BOAT_SINK + 0.02 + BOAT_SWAY.bob + half * Math.sin(BOAT_SWAY.pitch);
    expect(HOLD_FLOOR).toBeGreaterThan(water);
  });
});
