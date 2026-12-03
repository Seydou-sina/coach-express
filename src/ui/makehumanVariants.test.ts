import { describe, expect, it } from 'vitest';
import { SKIN_TONES } from '../core/looks';
import { MAKEHUMAN_VARIANTS, variantFile, variantOf } from './makehumanVariants';

describe('les joueurs MakeHuman', () => {
  it('ont chacun leur fichier, et au moins deux visages pour chaque teint du jeu', () => {
    MAKEHUMAN_VARIANTS.forEach((_, k) => expect(variantFile(k)).toBe(`makehuman-${k + 1}.glb`));
    SKIN_TONES.forEach((_, tone) => {
      const fit = MAKEHUMAN_VARIANTS.filter((v) => v.teints.includes(tone));
      expect(fit.length).toBeGreaterThanOrEqual(2);
    });
  });

  it('donnent à un joueur du jeu toujours le même visage, qui va à son teint', () => {
    SKIN_TONES.forEach((_, tone) => {
      const seen = new Set<number>();
      for (let i = 0; i <= 100; i++) {
        const visage = i / 100;
        const k = variantOf(tone, visage);
        expect(variantOf(tone, visage)).toBe(k);
        expect(MAKEHUMAN_VARIANTS[k].teints).toContain(tone);
        seen.add(k);
      }
      // Tous les visages qui vont à ce teint servent.
      expect(seen.size).toBe(MAKEHUMAN_VARIANTS.filter((v) => v.teints.includes(tone)).length);
    });
  });
});
