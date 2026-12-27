// Les effets d'un choix, tirés de sa phrase : ce qui est chiffré devient une pastille, le reste se lit dessous.

import { describe, expect, it } from 'vitest';
import { choiceArt, effectsOf } from './choiceArt';

describe('les effets d’un choix', () => {
  it('un effet chiffré devient une pastille ; ce que la phrase dit de plus reste', () => {
    expect(effectsOf('Contrôle du jeu +6 % jusqu’à la 30e. Aucun risque.')).toEqual({
      effects: [{ label: 'Contrôle du jeu', value: '+6 %', good: true }],
      rest: 'Jusqu’à la 30e. Aucun risque.',
    });
    expect(effectsOf('Direction −3.')).toEqual({ effects: [{ label: 'Direction', value: '−3', good: false }], rest: '' });
  });

  it('plusieurs effets dans une phrase, chacun avec son sens', () => {
    const r = effectsOf('Direction +2, moral du groupe −5.');
    expect(r.effects).toEqual([
      { label: 'Direction', value: '+2', good: true },
      { label: 'Moral du groupe', value: '−5', good: false },
    ]);
    expect(r.rest).toBe('');
    expect(effectsOf('Moral de Renard −4, supporters +2.').effects.map((e) => `${e.label} ${e.value}`)).toEqual(['Moral de Renard −4', 'Supporters +2']);
    const promise = effectsOf('Victoire au prochain match : direction +6, sinon −8.');
    expect(promise.effects.map((e) => `${e.label} ${e.value}`)).toEqual(['Direction +6', 'Sinon −8']);
    expect(promise.rest).toBe('Victoire au prochain match.');
    expect(effectsOf('Les supporters viennent voir un entraînement : humeur +8, donc plus de recettes au stade.').rest).toBe('Les supporters viennent voir un entraînement, donc plus de recettes au stade.');
  });

  it('ce qui vaut mieux bas : monter coûte, baisser rapporte', () => {
    expect(effectsOf('Fatigue +10 %, fautes −15 %.').effects.map((e) => e.good)).toEqual([false, true]);
  });

  it('une phrase sans chiffre reste entière', () => {
    expect(effectsOf('Tous les cartons jaunes de tes joueurs sont effacés et les suspensions levées.')).toEqual({
      effects: [],
      rest: 'Tous les cartons jaunes de tes joueurs sont effacés et les suspensions levées.',
    });
  });

  it('chaque réponse a son pictogramme, d’après ce qu’elle dit', () => {
    expect(choiceArt('Rester calmes').icon).toBe('clock');
    expect(choiceArt('Exiger beaucoup').icon).toBe('bolt');
    expect(choiceArt('Les libérer').icon).toBe('star');
    expect(choiceArt('Une réponse sans indice').icon).toBe('target');
  });
});
