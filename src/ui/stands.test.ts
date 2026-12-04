// Le stade en 3D : sa forme selon le nombre de places, et la place de ses étages de gradins.

import { describe, expect, it } from 'vitest';
import { crowdExcite, LARGEST, MEDIUM_UNDER, SMALL_UNDER, stadiumPlan, tierLayout, type StadiumLook, type StadiumPlan } from './stands';

describe('le stade en 3D', () => {
  it('grandit avec le nombre de places', () => {
    const small = stadiumPlan(SMALL_UNDER - 1);
    const medium = stadiumPlan(SMALL_UNDER);
    const big = stadiumPlan(MEDIUM_UNDER);
    expect([small.size, medium.size, big.size]).toEqual(['petit', 'moyen', 'grand']);
    // Un petit stade : pas de toit derrière les buts, des pylônes pour les projecteurs, une tribune principale plus courte.
    expect(small.ends.roof).toBe(false);
    expect(small.masts).toBe(true);
    expect(small.span).toBeLessThan(1);
    expect(big.main.tiers.length).toBeGreaterThan(medium.main.tiers.length);
    expect(medium.masts || big.masts).toBe(false);
  });

  const look = (seed: number, more: Partial<StadiumLook> = {}): StadiumLook => ({ seed, name: 'Stade de Solangis', vip: 0, loges: 0, works: null, ...more });
  const plans = (capacity: number): StadiumPlan[] => Array.from({ length: 40 }, (_, i) => stadiumPlan(capacity, look(i + 1)));

  it("prend l'allure de son club : toujours la même pour une graine, différente d'un club à l'autre", () => {
    expect(stadiumPlan(9000, look(7))).toEqual(stadiumPlan(9000, look(7)));
    expect(new Set(plans(9000).map((p) => JSON.stringify(p.style))).size).toBeGreaterThan(10);
    // Des stades moyens aux coins ouverts, d'autres fermés ; un kop seulement entre des coins ouverts, des pylônes là où
    // aucun toit ne court tout autour.
    const medium = plans(9000);
    expect(medium.some((p) => p.corners) && medium.some((p) => !p.corners)).toBe(true);
    expect(medium.some((p) => p.kop)).toBe(true);
    for (const p of medium) {
      if (p.kop) expect(p.corners).toBe(false);
      expect(p.masts).toBe(!p.corners);
    }
    // Des grands stades à la tribune principale d'honneur : plus haute que des tribunes d'un étage derrière les buts.
    expect(plans(30000).some((p) => p.ends.tiers.length === 1 && p.main.tiers.length === 2)).toBe(true);
    // Un vieux match, sans allure : le stade d'avant.
    expect(stadiumPlan(9000).style).toEqual({ seats: 'club', concrete: 'vert', roof: 'sombre', band: 'blanc' });
    expect(stadiumPlan(9000)).toMatchObject({ corners: true, kop: null, name: '', vip: 0, loges: 0, works: null, roofForm: 'poutre' });
  });

  it('donne à chaque club sa forme de toit, sans courbe sur un petit stade', () => {
    const forms = (capacity: number): Set<string> => new Set(plans(capacity).map((p) => p.roofForm));
    expect(forms(9000)).toEqual(new Set(['poutre', 'treillis', 'haubans', 'courbe']));
    expect(forms(30000)).toEqual(new Set(['poutre', 'treillis', 'haubans', 'courbe']));
    expect(forms(3000)).toEqual(new Set(['poutre', 'treillis', 'haubans']));
    // La forme vient du club, pas de ses places : elle lui reste quand son stade grandit. Un toit courbe attend que le
    // stade soit assez grand ; avant, une poutre.
    for (let seed = 1; seed <= 40; seed++) {
      const [small, medium, big] = [3000, 9000, 30000].map((c) => stadiumPlan(c, look(seed)).roofForm);
      expect(big).toBe(medium);
      expect(small).toBe(medium === 'courbe' ? 'poutre' : medium);
    }
  });

  it("grandit à chaque agrandissement, et gagne un étage pour ses loges", () => {
    const rows = (p: StadiumPlan): number => [...p.main.tiers, ...p.ends.tiers].reduce((a, b) => a + b, 0);
    // Les places du stade du joueur, niveau par niveau.
    const levels = [2500, 4500, 8000, 13000, 20000, 30000];
    for (let i = 1; i < levels.length; i++) expect(rows(stadiumPlan(levels[i]))).toBeGreaterThan(rows(stadiumPlan(levels[i - 1])));
    expect(rows(stadiumPlan(LARGEST * 2))).toBe(rows(stadiumPlan(LARGEST)));
    // Les loges se logent entre deux étages : une tribune principale d'un étage en gagne un second.
    expect(stadiumPlan(9000, look(5)).main.tiers).toHaveLength(1);
    expect(stadiumPlan(9000, look(5, { loges: 1 })).main.tiers).toHaveLength(2);
    expect(stadiumPlan(3000, look(5, { loges: 2 })).main.tiers).toHaveLength(2);
    // Ce que le club a bâti passe tel quel au stade.
    expect(stadiumPlan(9000, look(5, { vip: 3, loges: 2, works: 'stade' }))).toMatchObject({ vip: 3, loges: 2, works: 'stade', name: 'Stade de Solangis' });
  });

  it('empile les étages en hauteur et en recul, à 30°', () => {
    const [low, high] = tierLayout([18, 16]);
    expect(low.y0).toBeCloseTo(1.3);
    expect(low.top).toBeCloseTo(10.3);
    expect(low.back).toBeCloseTo(-15.59, 1);
    // Le second étage commence au-dessus et derrière le premier : la place du bandeau.
    expect(high.y0).toBeCloseTo(12.9);
    expect(high.z0).toBeCloseTo(-16.49, 1);
    expect((high.top - high.y0) / (high.z0 - high.back)).toBeCloseTo(Math.tan(Math.PI / 6), 2);
  });

  it("s'enthousiasme sur un but, se lève sur une occasion", () => {
    expect(crowdExcite(0, false)).toBe(0);
    expect(crowdExcite(0, true)).toBeGreaterThan(0);
    expect(crowdExcite(1, false)).toBe(1);
    expect(crowdExcite(0.1, true)).toBe(crowdExcite(0, true));
  });
});
