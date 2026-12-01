// Les allures du fichier des mouvements : le pied d'appui ne dérive pas, les allures sont calées les unes sur les
// autres, le plongeon retourné part bien de l'autre côté ; et l'outil qui les fabrique fait ce qu'il dit.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MovesFile } from '../src/ui/moves';
import { drift, gait, steps } from './allures';
import { footballer, Skeleton, twin, type Frames } from './squelette';

const file = JSON.parse(readFileSync('public/models/mouvements.json', 'utf8')) as MovesFile;
const sk = new Skeleton(footballer('public/models/athlete.glb'), file.bones);
const frames = (name: string): Frames => {
  const m = file.moves[name];
  return { fps: m.fps, count: m.hips.length / 3, q: Float64Array.from(m.q), hips: Float64Array.from(m.hips) };
};

/** Les allures, et où va le joueur dans chacune (x vers sa gauche, z devant lui). */
const GAITS: [string, [number, number]][] = [
  ['marche', [0, 1]], ['trot', [0, 1]], ['course', [0, 1]], ['sprint', [0, 1]],
  ['recul', [0, -1]], ['pas-g', [1, 0]], ['pas-d', [-1, 0]], ['garde-g', [1, 0]], ['garde-d', [-1, 0]], ['garde-recul', [0, -1]],
];

describe('les appuis des allures', () => {
  it('le pied qui porte le joueur ne dérive pas de plus d’un centimètre et demi sur la pelouse', () => {
    for (const [name, dir] of GAITS) {
      expect(drift(sk, frames(name), file.moves[name].stride!, dir), name).toBeLessThan(0.015);
    }
  });

  it('une allure jouée à la mauvaise vitesse, elle, patine : la mesure le voit', () => {
    // Le sprint à la longueur de cycle d'avant (4,3 m au lieu de celle qu'il couvre vraiment).
    expect(drift(sk, frames('sprint'), 4.3)).toBeGreaterThan(0.1);
    expect(drift(sk, frames('marche'), 2.2)).toBeGreaterThan(0.1);
  });

  it('les deux pieds se posent tour à tour : le gauche au repère de l’allure, le droit une moitié de cycle plus tard', () => {
    for (const [name, dir] of GAITS) {
      const m = frames(name);
      const N = m.count - 1;
      const along = (p: { x: number; z: number }): number => p.x * dir[0] + p.z * dir[1];
      // Le milieu de l'appui de chaque pied : les images où il est au sol et recule sous le corps.
      const middle = (side: 'L' | 'R'): number => {
        const at: { y: number; d: number }[] = [];
        for (let f = 0; f < N; f++) {
          sk.pose(m, f);
          at.push({ y: sk.at(`Foot_${side}`).y, d: along(sk.at(`Foot_${side}`)) });
        }
        const floor = Math.min(...at.map((a) => a.y)) + 0.03;
        // La moyenne d'instants sur un cycle se fait sur le cercle.
        let [c, s] = [0, 0];
        for (let f = 0; f < N; f++) {
          if (at[f].y > floor || at[(f + 1) % N].d >= at[(f + N - 1) % N].d) continue;
          c += Math.cos((2 * Math.PI * f) / N);
          s += Math.sin((2 * Math.PI * f) / N);
        }
        return ((Math.atan2(s, c) / (2 * Math.PI)) % 1 + 1) % 1;
      };
      const apart = (a: number, b: number): number => Math.abs(((((a - b) % 1) + 1.5) % 1) - 0.5);
      const [l, r] = [middle('L'), middle('R')];
      expect(apart(r, l + 0.5), `${name} : les deux pieds`).toBeLessThan(0.06);
      expect(apart(l, file.moves[name].mid!), `${name} : le repère du pied gauche`).toBeLessThan(0.12);
    }
    sk.rest();
  });
});

describe('l’outil des allures', () => {
  it('retrouve la vitesse et l’appui d’un cycle de pas chassés, dans leur direction', () => {
    const made = steps(sk, frames('attente'), 0, { dir: [1, 0], speed: 2, cycle: 0.48, duty: 0.4, lift: 0.07, wide: 0.24, crouch: 0.06, bob: 0.01, lean: 0.04, arms: 0.04 });
    expect(made.stride).toBeCloseTo(0.96, 6);
    expect(drift(sk, made.frames, made.stride, [1, 0])).toBeLessThan(0.002);
    // Nettoyé comme un mouvement capté, sans rien lui dire de sa vitesse : il la mesure.
    const cleaned = gait(sk, made.frames, { dir: [1, 0] });
    expect(cleaned.speed).toBeGreaterThan(1.8);
    expect(cleaned.speed).toBeLessThan(2.2);
    expect(cleaned.duty).toBeGreaterThan(0.3);
    expect(cleaned.duty).toBeLessThan(0.5);
    expect(drift(sk, cleaned.frames, cleaned.stride, [1, 0])).toBeLessThan(0.004);
  });

  it('tire d’une course une allure plus lente, à plus petite foulée, sans que le pied patine', () => {
    const slow = gait(sk, frames('course'), { speed: 3.6, duty: 0.3 });
    expect(slow.speed).toBe(3.6);
    expect(slow.stride).toBeCloseTo(3.6 * file.moves.course.duration, 2);
    expect(slow.short).toBeLessThan(0.005);
    expect(drift(sk, slow.frames, slow.stride)).toBeLessThan(0.004);
  });

  it('retourne un geste gauche-droite : deux fois, on retrouve le geste', () => {
    expect(twin('UpperLeg_L')).toBe('UpperLeg_R');
    expect(twin('Hand_R')).toBe('Hand_L');
    expect(twin('Chest')).toBe('Chest');
    const dive = frames('plongeon');
    const back = sk.mirror(sk.mirror(dive));
    let worst = 0;
    for (let i = 0; i < dive.q.length; i += 4) {
      // Une rotation et son opposée sont la même rotation.
      // (Le fichier arrondit ses rotations au millième : on compare leurs directions.)
      const dot = Math.abs(dive.q[i] * back.q[i] + dive.q[i + 1] * back.q[i + 1] + dive.q[i + 2] * back.q[i + 2] + dive.q[i + 3] * back.q[i + 3]);
      const size = Math.hypot(dive.q[i], dive.q[i + 1], dive.q[i + 2], dive.q[i + 3]) * Math.hypot(back.q[i], back.q[i + 1], back.q[i + 2], back.q[i + 3]);
      worst = Math.max(worst, 1 - dot / size);
    }
    expect(worst).toBeLessThan(1e-4);
  });

  it('le plongeon du gardien part à sa droite, et le plongeon retourné à sa gauche', () => {
    const hands = (name: string): number => {
      const m = frames(name);
      sk.pose(m, Math.round(file.moves[name].hit! * m.fps));
      const x = (sk.at('Hand_L').x + sk.at('Hand_R').x) / 2;
      sk.rest();
      return x;
    };
    // La gauche du joueur est vers +x.
    expect(hands('plongeon')).toBeLessThan(-0.6);
    expect(hands('plongeon-g')).toBeGreaterThan(0.6);
    expect(hands('plongeon-g')).toBeCloseTo(-hands('plongeon'), 2);
    expect(file.moves['plongeon-g'].hit).toBe(file.moves.plongeon.hit);
    // Le geste dure jusqu'à ce que le gardien se soit relevé.
    expect(file.moves.plongeon.duration - file.moves.plongeon.hit!).toBeGreaterThan(2.2);
  });
});
