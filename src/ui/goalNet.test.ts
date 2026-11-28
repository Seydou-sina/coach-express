// Le filet du but : il se creuse là où le ballon arrive, ses bords tiennent, et il revient en place.

import { describe, expect, it } from 'vitest';
import { MeshBasicMaterial } from 'three';
import { createGoalNet, DEPTH } from './goalNet';

/** La position du point de la toile le plus proche de (y, z) sur le fond du but. */
function backPoint(pos: ArrayLike<number>, y: number, z: number): [number, number, number] {
  let best = 0;
  let bd = Infinity;
  for (let k = 0; k < pos.length; k += 3) {
    const d = Math.hypot(pos[k + 1] - y, pos[k + 2] - z);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return [pos[best], pos[best + 1], pos[best + 2]];
}

describe('le filet du but', () => {
  it('se creuse au point d’impact, vers l’extérieur du terrain, et revient en place', () => {
    const gx = 52.5;
    const net = createGoalNet(gx, 1, new MeshBasicMaterial());
    const pos = net.mesh.geometry.getAttribute('position').array as Float32Array;
    const rest = Float32Array.from(pos);
    const at = backPoint(rest, 1.2, 1.5);
    expect(at[0]).toBeCloseTo(gx + DEPTH, 5);

    net.hit(1.5, 1.2, 1);
    for (let i = 0; i < 12; i++) net.update(1 / 60);
    // Au point d'impact, le fond est poussé derrière sa place ; loin de lui, presque pas.
    const k = Array.from(rest).findIndex((_, n) => n % 3 === 0 && rest[n] === at[0] && rest[n + 1] === at[1] && rest[n + 2] === at[2]);
    expect(pos[k] - rest[k]).toBeGreaterThan(0.2);
    const far = Array.from(rest).findIndex((_, n) => n % 3 === 0 && Math.abs(rest[n + 2] + 2.5) < 0.2 && Math.abs(rest[n + 1] - 1.2) < 0.2 && rest[n] === gx + DEPTH);
    expect(Math.abs(pos[far] - rest[far])).toBeLessThan(pos[k] - rest[k]);
    // Les bords tiennent : la barre, le sol, les côtés.
    for (let n = 0; n < pos.length; n += 3) {
      const edge = rest[n + 1] === 2.44 && rest[n] === gx;
      const ground = rest[n + 1] === 0;
      const sides = Math.abs(Math.abs(rest[n + 2]) - 3.66) < 1e-5;
      if (edge || ground || sides) expect([pos[n], pos[n + 1], pos[n + 2]]).toEqual([rest[n], rest[n + 1], rest[n + 2]]);
    }
    // Après quelques secondes, la toile a repris sa forme.
    for (let i = 0; i < 300; i++) net.update(1 / 60);
    for (let n = 0; n < pos.length; n++) expect(pos[n]).toBeCloseTo(rest[n], 5);
    net.dispose();
  });

  it('ne bouge pas à l’arrêt sur image', () => {
    const net = createGoalNet(-52.5, -1, new MeshBasicMaterial());
    const pos = net.mesh.geometry.getAttribute('position').array as Float32Array;
    net.hit(0, 1, 1);
    const frozen = Float32Array.from(pos);
    net.update(0);
    expect(Array.from(pos)).toEqual(Array.from(frozen));
    // Et ce but s'ouvre vers les x décroissants : le ballon pousse le fond dans ce sens.
    for (let i = 0; i < 10; i++) net.update(1 / 60);
    const moved = Array.from(pos).some((v, n) => n % 3 === 0 && v < frozen[n] - 0.1);
    expect(moved).toBe(true);
  });
});
