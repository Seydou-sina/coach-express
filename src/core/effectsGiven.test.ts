import { describe, expect, it } from 'vitest';
import { dealEffects, advanceDeadline, deadlineDeals, offerEffects } from './deadline';
import { fact, money, odds } from './effects';
import { makeStory, rewardEffects, winterStory } from './hooks';
import { nextMoment } from './moments';
import { makeRng } from './rng';
import type { Effect } from './effects';
import { startCareer, teamInit } from './game';
import { playerMap } from './league';
import { createMatch } from './match';
import type { Game, Reward, StoryChoice } from './types';
import { WINDOWS } from './transfers';
import { createWorld } from './world';

/** Une carrière toute neuve, à la tête d'un club de la dernière division. */
const newGame = (seed: number): Game => {
  const g = createWorld(seed);
  startCareer(g, 34);
  return g;
};

// Le jeu donne lui-même les effets de chaque choix (voir effects.ts) : l'écran n'a plus à lire leur phrase.

/** Les chiffres d'un effet se retrouvent dans la phrase du choix : les deux disent la même chose. */
function sameNumbers(effects: Effect[], detail: string): void {
  for (const e of effects) {
    const n = e.value.replace(/^[+−]/, '').replace(/\s?(%|k€|M€)$/, '').trim();
    if (n) expect(detail.replace(/\u202f|\u00a0/g, ' '), `${e.label} ${e.value} dans « ${detail} »`).toContain(n);
  }
}

describe('les petites aides', () => {
  it('une somme, une chance, un fait', () => {
    expect(money('caisse', -12)).toEqual({ label: 'Caisse', value: '−12 k€', good: false });
    expect(money('salaires', 0.4, true).good).toBe(false);
    expect(odds('but', 0.38)).toEqual({ label: 'But', value: '38 %', good: true });
    expect(odds('but', 0.1).good).toBe(false);
    expect(fact('il reste', true)).toEqual({ label: 'Il reste', value: '', good: true });
  });
});

describe('les histoires des coulisses', () => {
  it('chaque réponse donne ses effets, et les mêmes chiffres que sa phrase', () => {
    const seen = new Set<string>();
    // Peu de mondes et peu de tirages : chaque histoire fouille tous les clubs pour trouver qui appelle.
    for (let seed = 1; seed <= 3; seed++) {
      const g = newGame(seed);
      const stories = [winterStory(g)];
      for (let k = 0; k < 50; k++) {
        const s = makeStory(g, makeRng(seed * 100 + k));
        if (s) stories.push(s);
      }
      for (const s of stories) {
        seen.add(s.id);
        for (const c of [s.a, s.b, s.c].filter((x): x is StoryChoice => !!x)) {
          expect(c.effects, `${s.id} : ${c.label}`).toBeDefined();
          sameNumbers(c.effects!, c.detail);
          // Un choix sans chiffre dit au moins ce qui se passe.
          if (c.effects!.length === 0) expect(c.note).toBeTruthy();
        }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(8);
  });
});

describe('les cartes de récompense', () => {
  it('donnent leurs effets d’après ce qu’elles portent, pas d’après leur phrase', () => {
    const g = newGame(3);
    const p = g.players.find((x) => x.clubId === g.userClubId)!;
    const cards: Reward[] = [
      { kind: 'cash', title: 'Sponsor local', text: '', amount: 7 },
      { kind: 'fire', title: 'Joueur en feu', text: '', playerIds: [p.id] },
      { kind: 'fans', title: 'Portes ouvertes', text: '', amount: 8 },
      { kind: 'drill', title: 'Travail spécifique', text: '', playerIds: [p.id], stat: 'att' },
      { kind: 'video', title: 'Analyse vidéo', text: '' },
      { kind: 'discount', title: 'Recruteur malin', text: '' },
      { kind: 'amnesty', title: 'Commission clémente', text: '' },
    ];
    const told = cards.map((r) => rewardEffects(g, r).effects.map((e) => `${e.label} ${e.value}`.trim()));
    expect(told[0]).toEqual(['Caisse +7 k€']);
    expect(told[1]).toEqual([`Niveau de ${p.last} +4`]);
    expect(told[2]).toEqual(['Supporters +8']);
    expect(told[3][0]).toMatch(new RegExp(`de ${p.last} \\+2$`));
    expect(told[4]).toEqual(['Contrôle du jeu +6 %']);
    expect(told[5]).toEqual(['Prix du marché −25 %']);
    expect(rewardEffects(g, cards[5]).effects[0].good).toBe(true);
    expect(told[6]).toHaveLength(2);
  });
});

describe('le dernier jour du mercato', () => {
  it('chaque affaire dit son rabais, son prix et son salaire ; l’offre panique, ce qu’elle rapporte', () => {
    const g = newGame(5);
    g.round = WINDOWS[0].to;
    while (advanceDeadline(g)) {
      for (const { l } of deadlineDeals(g)) {
        const fx = dealEffects(g, l);
        const labels = fx.effects.map((e) => e.label);
        expect(labels).toContain('Caisse');
        expect(fx.effects.find((e) => e.label === 'Caisse')!.good).toBe(false);
        if (l.deadline!.kind === 'affaire') expect(fx.effects.find((e) => e.label === 'Prix')).toMatchObject({ good: true });
        expect(fx.note).toMatch(/minuit|Part à/);
      }
      const offer = offerEffects(g);
      if (offer) {
        expect(offer.sell[0]).toMatchObject({ label: 'Caisse', good: true });
        expect(offer.keep).toHaveLength(1);
      }
    }
  });
});

describe('les décisions du match', () => {
  it('la causerie donne ses effets', () => {
    const g = newGame(9);
    const other = g.clubs.find((c) => c.id !== g.userClubId && c.division === g.clubs[g.userClubId].division)!.id;
    const pm = playerMap(g);
    const m = createMatch(5, teamInit(g, g.userClubId, false), teamInit(g, other, true));
    const moment = nextMoment(m, 0, pm);
    expect(moment).not.toBeNull();
    for (const c of moment!.choices) {
      expect(c.effects, c.label).toBeDefined();
      expect(c.effects!.length).toBeGreaterThan(0);
    }
  });
});
