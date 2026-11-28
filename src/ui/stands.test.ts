// Le stade en 3D : sa forme selon le nombre de places, et la place de ses étages de gradins.

import { describe, expect, it } from 'vitest';
import { crowdExcite, MEDIUM_UNDER, SMALL_UNDER, stadiumPlan, tierLayout } from './stands';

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
