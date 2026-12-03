// L'apparence des joueurs : la même pour la vie, vraiment variée, et vraisemblable.

import { describe, expect, it } from 'vitest';
import { appearanceKey, appearanceOf, BEARDS, FACE_TRAITS, BOOT_COLORS, DYED_HAIR, GREY_HAIR, HAIR_COLORS, HAIR_STYLES, heightText, SKIN_TONES, type Looked } from './looks';

const who = (id: number, over: Partial<Looked> = {}): Looked => ({ id, pos: 'M', age: 24, phy: 62, ...over });
const many = (n: number, over: Partial<Looked> = {}) => Array.from({ length: n }, (_, i) => appearanceOf(who(i + 1, over)));
const share = <T,>(list: T[], f: (x: T) => boolean): number => list.filter(f).length / list.length;

describe('l’apparence des joueurs', () => {
  it('est la même à chaque fois pour le même joueur, et ne dépend ni de son club ni du moment', () => {
    for (const id of [1, 33, 4821, 90000]) {
      expect(appearanceOf(who(id))).toEqual(appearanceOf(who(id)));
      expect(appearanceKey(appearanceOf(who(id)))).toBe(appearanceKey(appearanceOf(who(id))));
    }
    expect(appearanceKey(appearanceOf(who(1)))).not.toBe(appearanceKey(appearanceOf(who(2))));
  });

  it('chaque caractéristique a son propre tirage : le teint ne décide plus des cheveux ni de la barbe', () => {
    const all = many(4000);
    for (let tone = 0; tone < SKIN_TONES.length; tone++) {
      const same = all.filter((a) => a.tone === tone);
      expect(same.length).toBeGreaterThan(500);
      // Dans un même teint : plusieurs couleurs de cheveux, toutes les coiffures, toutes les barbes.
      expect(new Set(same.map((a) => a.hair)).size).toBeGreaterThanOrEqual(3);
      expect(new Set(same.map((a) => a.style)).size).toBe(HAIR_STYLES.length);
      expect(new Set(same.map((a) => a.beard)).size).toBe(BEARDS.length);
    }
    // Bien plus de têtes différentes qu'avant (il n'y en avait que cinq, à la coupe près).
    expect(new Set(all.map((a) => [a.tone, a.hair, a.style, a.beard].join())).size).toBeGreaterThan(120);
    // Les traits du visage : étalés de −1 à 1 ; pour les trois premiers, les valeurs moyennes plus fréquentes ; les autres
    // (ceux des joueurs MakeHuman), également répartis, pour qu'ils se voient.
    for (const k of FACE_TRAITS) {
      const v = all.map((a) => a.face[k]);
      expect(Math.min(...v)).toBeLessThan(-0.8);
      expect(Math.max(...v)).toBeGreaterThan(0.8);
      const middle = share(v, (x) => Math.abs(x) < 0.5);
      if (k === 'wide' || k === 'long' || k === 'jaw') expect(middle).toBeGreaterThan(0.65);
      else {
        expect(middle).toBeGreaterThan(0.4);
        expect(middle).toBeLessThan(0.6);
      }
    }
  });

  it('reste vraisemblable : cheveux selon le teint, tailles selon le poste, jeunes rasés de près', () => {
    const all = many(6000);
    const blond = HAIR_COLORS[3];
    const red = HAIR_COLORS[4];
    const natural = all.filter((a) => !a.dyed && !a.grey);
    // Le blond et le roux : chez les teints clairs seulement.
    expect(share(natural.filter((a) => a.tone === 0), (a) => a.hair === blond)).toBeGreaterThan(0.15);
    expect(natural.filter((a) => a.tone >= 2).every((a) => a.hair !== blond && a.hair !== red)).toBe(true);
    // Quelques décolorés, jamais sur un crâne rasé ; toutes les couleurs sont connues.
    expect(share(all, (a) => a.dyed)).toBeGreaterThan(0.03);
    expect(share(all, (a) => a.dyed)).toBeLessThan(0.08);
    expect(all.filter((a) => a.dyed).every((a) => a.style !== 'rasee' && DYED_HAIR.includes(a.hair))).toBe(true);
    for (const a of all) {
      expect([...HAIR_COLORS, ...DYED_HAIR, GREY_HAIR]).toContain(a.hair);
      expect(BOOT_COLORS).toContain(a.boots);
      expect(SKIN_TONES[a.tone]).toBe(a.skin);
    }
    // Les tailles : un gardien est grand, un milieu plus petit ; chacune dans les bornes de son poste.
    const mean = (list: number[]): number => list.reduce((s, x) => s + x, 0) / list.length;
    const heights = (pos: Looked['pos']): number[] => many(1500, { pos }).map((a) => a.height);
    const [g, d, m, f] = (['G', 'D', 'M', 'A'] as const).map(heights);
    expect(Math.min(...g)).toBeGreaterThanOrEqual(183);
    expect(Math.max(...g)).toBeLessThanOrEqual(198);
    expect(Math.min(...m)).toBeGreaterThanOrEqual(166);
    expect(mean(g)).toBeGreaterThan(mean(d) + 3);
    expect(mean(d)).toBeGreaterThan(mean(m) + 3);
    expect(mean(f)).toBeGreaterThan(mean(m));
    // Les jeunes sont plus souvent rasés de près.
    expect(share(many(3000, { age: 19 }), (a) => a.beard === 'rase')).toBeGreaterThan(share(many(3000, { age: 27 }), (a) => a.beard === 'rase') + 0.1);
    // Un bandeau ne tient que dans des cheveux assez longs.
    expect(all.filter((a) => a.band).every((a) => a.style === 'pleine' || a.style === 'volume')).toBe(true);
    expect(share(all, (a) => !!a.band)).toBeGreaterThan(0.01);
    expect(share(all, (a) => a.sleeves)).toBeGreaterThan(0.08);
  });

  it('deux choses suivent la vie du joueur : ses cheveux grisonnent, sa carrure suit son physique', () => {
    // Personne n'est gris à 25 ans ; tous le sont à 38 (sauf les décolorés).
    expect(many(2000, { age: 25 }).some((a) => a.grey)).toBe(false);
    const old = many(2000, { age: 38 });
    expect(share(old.filter((a) => !a.dyed), (a) => a.grey)).toBe(1);
    expect(old.filter((a) => a.grey).every((a) => a.hair === GREY_HAIR)).toBe(true);
    // Le reste ne bouge pas avec l'âge.
    const young = appearanceOf(who(77, { age: 22 }));
    const later = appearanceOf(who(77, { age: 29 }));
    expect([later.tone, later.style, later.beard, later.face, later.height, later.boots, later.band, later.sleeves]).toEqual([
      young.tone, young.style, young.beard, young.face, young.height, young.boots, young.band, young.sleeves,
    ]);
    // Un joueur qui travaille son physique s'étoffe.
    const thin = appearanceOf(who(77, { phy: 40 }));
    const strong = appearanceOf(who(77, { phy: 90 }));
    expect(strong.bulk).toBeGreaterThan(thin.bulk + 0.8);
    expect(strong.wide).toBeGreaterThan(thin.wide);
    for (const a of many(2000)) {
      expect(a.bulk).toBeGreaterThanOrEqual(-1);
      expect(a.bulk).toBeLessThanOrEqual(1);
      expect(a.wide).toBeGreaterThan(0.9);
      expect(a.wide).toBeLessThan(1.1);
    }
  });

  it('écrit la taille à la française', () => {
    expect(heightText(184)).toBe('1,84 m');
    expect(heightText(200)).toBe('2,00 m');
    expect(heightText(168)).toBe('1,68 m');
  });
});
