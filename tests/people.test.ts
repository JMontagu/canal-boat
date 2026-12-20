import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { generateMap } from '../src/core/mapgen';
import { createDockCrowd, createVillagers, Person } from '../src/view/people';

const gentleman = { kind: 'gentleman', coat: '#4a5d7a', accent: '#d8cdb4' } as const;
const lady = { kind: 'lady', coat: '#8a3f46', accent: '#d9c9a0' } as const;
const child = { kind: 'child', coat: '#9a8a52', accent: '#4a3d30' } as const;

describe('Person', () => {
  it('is about the height of a small figure, with a child shorter than an adult', () => {
    const adult = new Person(gentleman, 1);
    const kid = new Person(child, 2);
    expect(adult.height).toBeGreaterThan(1.1);
    expect(adult.height).toBeLessThan(1.6);
    expect(kid.height).toBeLessThan(adult.height * 0.75);
    const box = new THREE.Box3().setFromObject(adult.group);
    expect(box.max.y - box.min.y).toBeGreaterThan(1.0);
  });

  it('dresses a gentleman in a tricorn hat and a lady in a bonnet and skirt', () => {
    const count = (p: Person): number => {
      let n = 0;
      p.group.traverse((o) => o instanceof THREE.Mesh && n++);
      return n;
    };
    const g = new Person(gentleman, 1);
    const l = new Person(lady, 1);
    expect(count(g)).toBeGreaterThan(6);
    expect(count(l)).toBeGreaterThan(5);
    const hatBrims = g.head.children.filter(
      (c) =>
        (c as THREE.Mesh).geometry instanceof THREE.CylinderGeometry &&
        ((c as THREE.Mesh).geometry as THREE.CylinderGeometry).parameters.radialSegments === 3,
    );
    expect(hatBrims).toHaveLength(1);
    const skirt: THREE.Mesh[] = [];
    l.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry instanceof THREE.ConeGeometry) skirt.push(o);
    });
    expect(skirt).toHaveLength(1);
  });

  it('stands still with arms down and sways a little', () => {
    const p = new Person(gentleman, 3);
    p.update(1.3, false);
    for (const a of p.arms) expect(Math.abs(a.rotation.z)).toBeLessThan(0.3);
    expect(p.body.position.y).toBe(0);
    expect(Math.abs(p.body.rotation.z)).toBeLessThan(0.05);
  });

  it('throws both arms up, waves and hops when celebrating', () => {
    const p = new Person(lady, 5);
    let maxHop = 0;
    for (let t = 0; t < 3; t += 0.05) {
      p.update(t, true);
      maxHop = Math.max(maxHop, p.body.position.y);
      expect(Math.abs((p.arms[0] as THREE.Group).rotation.z)).toBeGreaterThan(2);
      expect(Math.abs((p.arms[1] as THREE.Group).rotation.z)).toBeGreaterThan(2);
      expect((p.arms[0] as THREE.Group).rotation.z).toBeLessThan(0);
      expect((p.arms[1] as THREE.Group).rotation.z).toBeGreaterThan(0);
    }
    expect(maxHop).toBeGreaterThan(0.08);
  });

  it('looks toward a point', () => {
    const p = new Person(gentleman, 1);
    p.group.position.set(0, 0, 0);
    p.lookAt(5, 0);
    expect(Math.sin(p.group.rotation.y)).toBeCloseTo(1);
    p.lookAt(0, -5);
    expect(Math.cos(p.group.rotation.y)).toBeCloseTo(-1);
  });

  it('moves out of step with its neighbours', () => {
    const a = new Person(gentleman, 1);
    const b = new Person(gentleman, 2);
    a.update(2, false);
    b.update(2, false);
    expect(a.head.rotation.y).not.toBeCloseTo(b.head.rotation.y, 3);
  });
});

describe('dock crowd', () => {
  const map = generateMap(7, 65);
  const half = 1.5;

  it('waits on the quay beside the canal, in six places, on the stone, clear of the water', () => {
    const crowd = createDockCrowd(map.dock.pos, map.dock.dir, map.H, half);
    expect(crowd.people).toHaveLength(6);
    expect(crowd.group.position.x).toBeCloseTo(map.dock.pos.x);
    expect(crowd.group.position.y).toBe(map.H);
    for (const p of crowd.people) {
      expect(p.group.position.y).toBeCloseTo(0.46);
      expect(Math.abs(p.group.position.x)).toBeGreaterThan(half + 1.0);
      expect(Math.abs(p.group.position.x)).toBeLessThan(half + 1.05 + 3.0);
      expect(Math.abs(p.group.position.z)).toBeLessThan(3);
    }
  });

  it('stands on the bank the quay is on, and on the other bank when asked', () => {
    const left = createDockCrowd(map.dock.pos, map.dock.dir, map.H, half, 1);
    const right = createDockCrowd(map.dock.pos, map.dock.dir, map.H, half, -1);
    for (const p of left.people) expect(p.group.position.x).toBeGreaterThan(0);
    for (const p of right.people) expect(p.group.position.x).toBeLessThan(0);
  });

  it('faces the water, and is a mixed group', () => {
    const crowd = createDockCrowd(map.dock.pos, map.dock.dir, map.H, half);
    for (const p of crowd.people) {
      const fx = Math.sin(p.group.rotation.y);
      expect(fx).toBeLessThan(-0.5);
    }
    const kinds = new Set(crowd.people.map((p) => p.style.kind));
    expect(kinds.has('gentleman')).toBe(true);
    expect(kinds.has('lady')).toBe(true);
    expect(kinds.has('child')).toBe(true);
  });

  it('are not on top of one another', () => {
    const crowd = createDockCrowd(map.dock.pos, map.dock.dir, map.H, half);
    for (let i = 0; i < crowd.people.length; i++) {
      for (let j = i + 1; j < crowd.people.length; j++) {
        const a = (crowd.people[i] as Person).group.position;
        const b = (crowd.people[j] as Person).group.position;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.7);
      }
    }
  });

  it('cheers together only when told the boat has docked', () => {
    const crowd = createDockCrowd(map.dock.pos, map.dock.dir, map.H, half);
    crowd.update(2, false);
    for (const p of crowd.people)
      expect(Math.abs((p.arms[0] as THREE.Group).rotation.z)).toBeLessThan(0.3);
    crowd.update(2, true);
    for (const p of crowd.people)
      expect(Math.abs((p.arms[0] as THREE.Group).rotation.z)).toBeGreaterThan(2);
  });
});

describe('villagers', () => {
  it('stand on the green near the well, on the village level', () => {
    for (const seed of [1, 2, 3]) {
      const v = generateMap(seed, 65).village;
      const crowd = createVillagers(v);
      expect(crowd.people.length).toBeGreaterThanOrEqual(3);
      for (const p of crowd.people) {
        const d = Math.hypot(p.group.position.x - v.center.x, p.group.position.z - v.center.z);
        expect(d).toBeGreaterThan(1.4);
        expect(d).toBeLessThan(v.green);
        expect(p.group.position.y).toBe(v.level);
      }
    }
  });
});
