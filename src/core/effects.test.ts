import { describe, expect, it } from 'vitest';
import { effect, under } from './effects';
import { effectChips, effectNote, effectText } from './press';
import { meetingChips, meetingEffectText, meetingNote, PLEDGE } from './president';

// Les effets des choix, donnés par le jeu : les pastilles de l'écran doivent dire la même chose que la phrase.

describe('un effet en chiffres', () => {
  it('porte son signe, son unité et sa couleur', () => {
    expect(effect('moral du groupe', 4)).toEqual({ label: 'Moral du groupe', value: '+4', good: true });
    expect(effect('défense', -3, '%')).toEqual({ label: 'Défense', value: '−3 %', good: false });
    // Ce qui vaut mieux bas que haut : une fatigue qui baisse est une bonne nouvelle.
    expect(effect('fatigue', -10, '', true).good).toBe(true);
    expect(under('Sinon', [effect('Direction', -8)])).toEqual([{ label: 'Sinon : direction', value: '−8', good: false }]);
  });
});

describe('une réponse en conférence de presse', () => {
  it('donne chaque effet de sa phrase, pari compris', () => {
    const e = { fans: 3, boost: { att: 1, def: 0.97, ctl: 1 }, bet: { win: { fans: 4, team: 3 }, other: { fans: -5, trust: -3 } } };
    expect(effectText(e)).toBe('Supporters +3, défense −3 % au prochain match. Victoire : moral du groupe +3, supporters +4 ; sinon : supporters −5, direction −3.');
    expect(effectChips(e).map((x) => `${x.label} ${x.value}`)).toEqual([
      'Supporters +3', 'Défense −3 %', 'Victoire : moral du groupe +3', 'Victoire : supporters +4', 'Sinon : supporters −5', 'Sinon : direction −3',
    ]);
    expect(effectChips(e).map((x) => x.good)).toEqual([true, false, true, true, false, false]);
    expect(effectNote(e)).toContain('prochain match');
  });

  it('nomme le joueur dont on parle, et ne dit rien de lui sans son nom', () => {
    expect(effectChips({ player: -6, fire: true }, 'Bamba').map((x) => `${x.label} ${x.value}`)).toEqual(['Moral de Bamba −6', 'Niveau de Bamba +4']);
    expect(effectChips({ player: -6, fire: true })).toEqual([]);
    expect(effectNote({ team: 2 })).toBe('');
  });
});

describe('une réponse au président', () => {
  it('donne le budget en pour cent, et une demande selon sa réponse', () => {
    expect(meetingChips({ budget: -0.05, trust: 2, team: -5 }).map((x) => `${x.label} ${x.value}`)).toEqual(['Budget de salaires −5 %', 'Direction +2', 'Moral du groupe −5']);
    const ask = { ask: { need: 55, ok: { budget: 0.08, trust: -4 }, no: { trust: -2 } } };
    expect(meetingChips(ask).map((x) => `${x.label} ${x.value}`)).toEqual(['Oui : budget de salaires +8 %', 'Oui : direction −4', 'Non : direction −2']);
    expect(meetingEffectText(ask)).toContain('Il faut 55 de confiance');
  });

  it('donne les deux issues d’une promesse', () => {
    expect(meetingChips({ trust: 3, pledge: 'win' }).map((x) => `${x.label} ${x.value}`)).toEqual([
      'Direction +3', `Victoire : direction +${PLEDGE.win.kept}`, `Sinon : direction −${Math.abs(PLEDGE.win.broken)}`,
    ]);
    expect(meetingNote({ pledge: 'renew' })).toContain('fin de saison');
    expect(meetingNote({ trust: 1 })).toBe('');
  });
});
