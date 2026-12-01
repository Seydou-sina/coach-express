// Le choix de l'allure : une allure par vitesse, des pas de côté et un recul face au jeu, et surtout un pied d'appui
// qui ne patine pas — la longueur du cycle suit toujours le mélange des mouvements.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gaitMix, MAX_CADENCE, newMix, strideStep, swingFoot, WALK_TO_TROT, type GaitClip, type GaitMix, type GaitSet } from './gait';
import type { MovesFile } from './moves';

const file = JSON.parse(readFileSync('public/models/mouvements.json', 'utf8')) as MovesFile;
const clip = (name: string): GaitClip => ({ stride: file.moves[name].stride!, duration: file.moves[name].duration });
/** Les allures du jeu, telles que le fichier des mouvements les donne. */
const SET: GaitSet = { walk: clip('marche'), trot: clip('trot'), run: clip('course'), sprint: clip('sprint'), back: clip('recul'), left: clip('pas-g'), right: clip('pas-d') };
const natural = (g: GaitClip): number => g.stride / g.duration;
const PARTS = ['walk', 'trot', 'run', 'sprint', 'back', 'left', 'right'] as const;
const sum = (m: GaitMix): number => m.still + PARTS.reduce((s, p) => s + m[p], 0);
/** La distance que les pieds couvrent en un cycle, d'après le mélange : celle de chaque allure, selon sa part, à la taille du dessin. */
const covered = (m: GaitMix, set: GaitSet, size = 1): number => size * PARTS.reduce((s, p) => s + m[p] * (set[p]?.stride ?? 0), 0);

describe('le fichier des mouvements', () => {
  it('donne à chaque allure la distance de son cycle et le repère de son pied gauche', () => {
    for (const name of ['marche', 'trot', 'course', 'sprint', 'recul', 'pas-g', 'pas-d', 'garde-g', 'garde-d', 'garde-recul']) {
      const m = file.moves[name];
      expect(m, name).toBeDefined();
      expect(m.stride, name).toBeGreaterThan(0.5);
      expect(m.mid, name).toBeGreaterThanOrEqual(0);
      expect(m.mid, name).toBeLessThan(1);
    }
    // De la marche au sprint, chaque allure va plus vite que la précédente, à une cadence de vrai joueur.
    const speeds = [SET.walk, SET.trot!, SET.run, SET.sprint!].map(natural);
    expect(speeds[0]).toBeCloseTo(1.45, 1);
    expect(speeds[1]).toBeCloseTo(3, 1);
    expect(speeds[2]).toBeGreaterThan(4.5);
    expect(speeds[3]).toBeGreaterThan(7);
    for (const g of [SET.trot!, SET.run, SET.sprint!]) {
      // Entre 2,6 et 4,2 pas par seconde.
      expect(2 / g.duration).toBeGreaterThan(2.6);
      expect(2 / g.duration).toBeLessThan(4.2);
    }
  });
});

describe('le choix de l’allure', () => {
  it('les parts des mouvements font toujours un', () => {
    for (const size of [1, 1.2, 1.5, 2]) {
      for (let v = 0; v <= 9; v += 0.37) {
        for (let d = -Math.PI; d <= Math.PI; d += 0.41) {
          const m = gaitMix(v, d, SET, newMix(), size);
          expect(sum(m)).toBeCloseTo(1, 9);
          for (const p of PARTS) expect(m[p]).toBeGreaterThanOrEqual(0);
          expect(m.still).toBeGreaterThanOrEqual(-1e-12);
        }
      }
    }
  });

  it('à l’arrêt il ne bouge pas ; à sa vitesse naturelle, chaque allure joue seule', () => {
    expect(gaitMix(0, 0, SET).still).toBe(1);
    expect(gaitMix(natural(SET.walk), 0, SET).walk).toBeCloseTo(1, 6);
    expect(gaitMix(natural(SET.trot!), 0, SET).trot).toBeCloseTo(1, 6);
    expect(gaitMix(natural(SET.run), 0, SET).run).toBeCloseTo(1, 6);
    expect(gaitMix(natural(SET.sprint!), 0, SET).sprint).toBeCloseTo(1, 6);
    expect(gaitMix(9, 0, SET).sprint).toBeCloseTo(1, 6);
    // On marche jusqu'à 1,9 m/s, on trotte à partir de 2,5 : jamais une marche étirée à la place d'un petit trot.
    expect(gaitMix(WALK_TO_TROT[0], 0, SET).trot).toBe(0);
    expect(gaitMix(WALK_TO_TROT[1], 0, SET).walk).toBeCloseTo(0, 9);
    expect(gaitMix(2.6, 0, SET).trot).toBeCloseTo(1, 6);
    // Entre deux allures : les deux voisines seulement.
    const mid = gaitMix(4, 0, SET);
    expect(mid.trot).toBeGreaterThan(0.3);
    expect(mid.run).toBeGreaterThan(0.3);
    expect(mid.walk + mid.sprint + mid.back + mid.left + mid.right).toBe(0);
  });

  it('le pied d’appui ne patine pas : un cycle couvre exactement ce que couvrent les pieds', () => {
    for (const size of [1, 1.2, 1.5]) {
      // Devant : de la petite marche au sprint.
      for (let v = 0.5; v <= natural(SET.sprint!) + 1e-9; v += 0.1) {
        const m = gaitMix(v, 0, SET, newMix(), size);
        expect(covered(m, SET, size) / m.cycle, `devant à ${v.toFixed(1)} m/s, taille ${size}`).toBeCloseTo(1, 9);
      }
      // Face au jeu : pas de côté et recul, jusqu'à leur vitesse naturelle.
      for (const [dir, g] of [[Math.PI / 2, SET.left!], [-Math.PI / 2, SET.right!], [Math.PI, SET.back!]] as const) {
        for (let v = 0.5; v <= natural(g) + 1e-9; v += 0.1) {
          const m = gaitMix(v, dir, SET, newMix(), size);
          expect(covered(m, SET, size) / m.cycle, `à ${v.toFixed(1)} m/s vers ${dir.toFixed(2)}`).toBeCloseTo(1, 9);
        }
      }
    }
  });

  it('un joueur dessiné plus grand garde la cadence d’un vrai joueur, et fait des pas plus petits pour sa taille', () => {
    const real = gaitMix(5, 0, SET, newMix(), 1);
    const drawn = gaitMix(5, 0, SET, newMix(), 1.5);
    expect(drawn.cycle).toBeCloseTo(real.cycle, 9);
    expect(drawn.run).toBeCloseTo(real.run / 1.5, 9);
    expect(drawn.still).toBeCloseTo(1 / 3, 6);
    // La cadence : celle du mélange, pas plus de 2,7 cycles par seconde même au-delà du sprint.
    expect(5 / real.cycle).toBeGreaterThan(1.4);
    expect(5 / real.cycle).toBeLessThan(1.7);
    expect(9.5 / gaitMix(9.5, 0, SET).cycle).toBeLessThanOrEqual(MAX_CADENCE + 1e-9);
    // Un grand joueur fait de plus grands pas.
    const m = gaitMix(3, 0, SET);
    expect(strideStep(m, 1, 1.08)).toBeCloseTo(strideStep(m, 1, 1) / 1.08, 9);
    expect(strideStep(m, m.cycle, 1)).toBeCloseTo(1, 9);
  });

  it('face au jeu, il fait des pas de côté ou recule, sans mêler la marche', () => {
    const left = gaitMix(2, Math.PI / 2, SET);
    expect(left.left).toBeGreaterThan(0.9);
    expect(left.right + left.back + left.walk + left.trot).toBeCloseTo(0, 9);
    const right = gaitMix(2, -Math.PI / 2, SET);
    expect(right.right).toBeGreaterThan(0.9);
    const back = gaitMix(2, Math.PI, SET);
    expect(back.back).toBeGreaterThan(0.85);
    expect(back.sign).toBe(1);
    // En biais : les deux voisins, à parts égales.
    const slant = gaitMix(2, Math.PI / 4, SET);
    expect(slant.left).toBeCloseTo(slant.walk + slant.trot + slant.run, 6);
    // À petite vitesse, les pas raccourcissent avant de ralentir : le repos s'y mêle.
    const slow = gaitMix(0.6, Math.PI / 2, SET);
    expect(slow.still).toBeGreaterThan(0.3);
    expect(slow.left).toBeGreaterThan(0.3);
  });

  it('sans trot, sans recul ni pas de côté (le mannequin de secours), il marche, court, et recule en marchant à l’envers', () => {
    const bare: GaitSet = { walk: { stride: 1.65, duration: 1.1 }, run: { stride: 2.93, duration: 0.667 } };
    expect(gaitMix(1.2, 0, bare).walk).toBeGreaterThan(0.8);
    expect(gaitMix(5, 0, bare).run).toBeCloseTo(1, 6);
    const back = gaitMix(1.4, Math.PI, bare);
    expect(back.sign).toBe(-1);
    expect(back.walk).toBeGreaterThan(0.9);
    expect(back.run).toBe(0);
    // De côté : il n'a que sa marche.
    expect(sum(gaitMix(1.4, Math.PI / 2, bare))).toBeCloseTo(1, 9);
    expect(strideStep(back, 1)).toBeLessThan(0);
  });

  it('dit quel pied passe devant', () => {
    expect(swingFoot(0.5)).toBe('right');
    expect(swingFoot(0.3)).toBe('right');
    expect(swingFoot(0.0)).toBe('left');
    expect(swingFoot(0.9)).toBe('left');
  });
});
