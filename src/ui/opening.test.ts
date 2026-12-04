// Le plan d'ouverture : la caméra survole le stade, sans à-coup ni tournis, et se pose exactement sur le plan habituel.

import { describe, expect, it } from 'vitest';
import { INTRO_BANNER, INTRO_S, openingShot, smoother, type Shot } from './opening';

/** La caméra de télévision avant le coup d'envoi, dans la tribune côté bancs. */
const tv: Shot = { eye: [0, 25, 65], aim: [0, 1, 0], fov: 30 };
const at = (p: number, reach = 1): Shot => openingShot(p, reach, tv);
const dist = (a: number[], b: number[]): number => Math.hypot(...a.map((v, i) => v - b[i]));

describe('le plan d’ouverture', () => {
  it('part haut, derrière la tribune principale, en visant le terrain', () => {
    const { eye, aim } = at(0);
    expect(eye[1]).toBeGreaterThan(80);
    // La tribune principale est du côté des z négatifs, en face des bancs ; le coin droit, du côté des x positifs.
    expect(eye[2]).toBeLessThan(-80);
    expect(eye[0]).toBeGreaterThan(0);
    expect(Math.hypot(aim[0], aim[2])).toBe(0);
  });

  it('se pose exactement sur le plan habituel, quel qu’il soit', () => {
    expect(at(1)).toEqual(tv);
    const wide: Shot = { eye: [0, 88, 66], aim: [0, 0, 3], fov: 40 };
    expect(openingShot(1, 0.74, wide)).toEqual(wide);
    // Avant le dernier tiers, la caméra est encore à son tour, loin du plan habituel.
    expect(dist(at(0.5).eye, tv.eye)).toBeGreaterThan(30);
  });

  it('glisse sans à-coup et tourne sans donner le tournis', () => {
    const step = 1 / 400;
    let worst = 0;
    let fastest = 0;
    for (let p = 0; p < 1; p += step) {
      const a = at(p);
      const b = at(p + step);
      worst = Math.max(worst, dist(a.eye, b.eye));
      const angle = Math.abs(Math.atan2(b.eye[2], b.eye[0]) - Math.atan2(a.eye[2], a.eye[0]));
      fastest = Math.max(fastest, Math.min(angle, 2 * Math.PI - angle));
      // Jamais sous les toits : la caméra reste au-dessus des tribunes jusqu'à rejoindre la sienne.
      expect(a.eye[1]).toBeGreaterThanOrEqual(tv.eye[1] - 1e-9);
    }
    // Pas plus de 2,5 m d'une image à l'autre à 50 images par seconde (8 s de survol, 400 pas).
    expect(worst).toBeLessThan(2.5);
    // Au plus 45° par seconde autour du stade.
    expect((fastest / step / INTRO_S) * (180 / Math.PI)).toBeLessThan(45);
  });

  it('tourne plus près d’un petit stade', () => {
    expect(Math.hypot(at(0.2, 0.74).eye[0], at(0.2, 0.74).eye[2])).toBeLessThan(Math.hypot(at(0.2).eye[0], at(0.2).eye[2]));
  });

  it('montre le bandeau du stade pendant le tour, pas pendant l’arrivée', () => {
    expect(INTRO_BANNER[0]).toBeGreaterThan(0);
    expect(INTRO_BANNER[1]).toBeLessThan(1);
    expect(smoother(0)).toBe(0);
    expect(smoother(1)).toBe(1);
    expect(smoother(0.5)).toBeCloseTo(0.5, 9);
  });
});
