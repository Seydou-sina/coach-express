// Les tenues : le motif du maillot, le maillot du gardien, le brassard ; et la clé d'un portrait.

import { describe, expect, it } from 'vitest';
import { appearanceOf } from '../core/looks';
import { armbandOf, hexToRgb, keeperKits, patternOf } from './kit';
import { portraitKey, portraitOf, portraitsBusy } from './portraits';

describe('les tenues', () => {
  it('le même club porte toujours le même motif', () => {
    expect(patternOf(['#ff0000', '#ffffff'])).toBe(patternOf(['#ff0000', '#ffffff']));
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(patternOf([`#${(i * 9973).toString(16).padStart(6, '0').slice(-6)}`, '#102030']));
    expect(seen.size).toBeGreaterThanOrEqual(6);
    for (const p of seen) expect(p).toBeGreaterThanOrEqual(0);
  });

  it('les deux gardiens ne se confondent ni avec les équipes, ni entre eux', () => {
    const kit: [[string, string], [string, string]] = [['#facc15', '#000000'], ['#f97316', '#ffffff']];
    const [a, b] = keeperKits(kit);
    expect(a).not.toBe(b);
    const far = (x: string, y: string): number => Math.hypot(...hexToRgb(x).map((v, i) => v - hexToRgb(y)[i]));
    for (const k of [a, b]) for (const team of kit) expect(far(k, team[0])).toBeGreaterThan(60);
  });

  it('le brassard se voit sur le maillot : noir sur un maillot clair, jaune sinon', () => {
    expect(armbandOf('#ffffff')).toBe('#14181c');
    expect(armbandOf('#facc15')).toBe('#14181c');
    expect(armbandOf('#102030')).toBe('#facc15');
    expect(armbandOf('#c81e1e')).toBe('#facc15');
  });
});

describe('les portraits', () => {
  const look = appearanceOf({ id: 12, pos: 'A', age: 24, phy: 70 });
  const ask = { look, shirt: '#c81e1e', trim: '#ffffff', pattern: 1, keeper: false };

  it('ont une clé qui change avec le joueur, son maillot, son poste de gardien et le cadrage', () => {
    const key = portraitKey(ask);
    expect(portraitKey({ ...ask })).toBe(key);
    expect(portraitKey({ ...ask, shirt: '#0000ff' })).not.toBe(key);
    expect(portraitKey({ ...ask, pattern: 2 })).not.toBe(key);
    expect(portraitKey({ ...ask, keeper: true })).not.toBe(key);
    expect(portraitKey({ ...ask, full: true })).not.toBe(key);
    expect(portraitKey({ ...ask, look: appearanceOf({ id: 13, pos: 'A', age: 24, phy: 70 }) })).not.toBe(key);
  });

  it('hors d’un navigateur, rien ne se dessine : la silhouette reste', () => {
    expect(portraitOf(ask)).toBeNull();
    expect(portraitsBusy()).toBe(false);
  });
});
