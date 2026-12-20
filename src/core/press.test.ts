// Les conférences de presse : quand elles ont lieu, ce que changent les réponses, et le pari réglé après le match.

import { describe, expect, it } from 'vitest';
import { derbyName } from './derby';
import { completeRound, startCareer } from './game';
import { nextUserMatch, squadOf } from './league';
import { moraleOf } from './morale';
import { answerPress, effectText, makePress, PRESS_GAP, settlePress, skipPress } from './press';
import type { Game } from './types';
import { createWorld, ROUNDS } from './world';

const career = (): Game => {
  const g = createWorld(4321);
  startCareer(g, 34);
  return g;
};
const nextOpponent = (g: Game): number => {
  const uf = nextUserMatch(g)!;
  return uf.side === 0 ? uf.fixture.away : uf.fixture.home;
};

describe('les conférences de presse', () => {
  it('un match ordinaire de début de saison n’en a pas ; le derby, si', () => {
    const g = career();
    g.rivalId = -1;
    expect(makePress(g)).toBeNull();
    g.rivalId = nextOpponent(g);
    const press = makePress(g)!;
    expect(press.opponentId).toBe(g.rivalId);
    expect(press.questions[0].text).toMatch(/derby/);
    expect(press.questions.length).toBeLessThanOrEqual(2);
    // Chaque réponse dit ses effets.
    for (const q of press.questions) for (const a of q.answers) expect(a.detail.length).toBeGreaterThan(5);
  });

  it('une réponse s’applique tout de suite, une seule fois ; le pari attend le match', () => {
    const g = career();
    g.rivalId = nextOpponent(g);
    g.press = makePress(g);
    const fans = g.fans;
    // « On va les battre » : supporters +3, défense −3 % au prochain match, et un pari.
    expect(answerPress(g, 0, 0)).toBe(true);
    expect(g.fans).toBe(fans + 3);
    expect(g.nextBoost?.def).toBeCloseTo(0.97);
    expect(g.pressBet?.opponentId).toBe(g.rivalId);
    expect(answerPress(g, 0, 1)).toBe(false);
    // Le pari est tenu : supporters +4, moral du groupe +3.
    const p = squadOf(g, g.userClubId)[0];
    const morale = moraleOf(p);
    const before = g.fans;
    settlePress(g, g.rivalId, true);
    expect(g.fans).toBe(before + 4);
    expect(moraleOf(p)).toBe(Math.min(100, morale + 3));
    expect(g.pressBet).toBeNull();
    expect(g.press).toBeNull();
  });

  it('un pari perdu coûte la confiance de la direction', () => {
    const g = career();
    g.rivalId = nextOpponent(g);
    g.press = makePress(g);
    answerPress(g, 0, 0);
    g.board = { trust: 60 };
    settlePress(g, g.rivalId, false);
    expect(g.board.trust).toBe(57);
  });

  it('on parle du joueur qu’on dit sur le départ : un fidèle et un ambitieux ne réagissent pas pareil', () => {
    const g = career();
    g.rivalId = nextOpponent(g);
    const p = squadOf(g, g.userClubId)[3];
    p.wantsOut = true;
    const press = makePress(g)!;
    const q = press.questions[1];
    expect(q.playerId).toBe(p.id);
    // « Il n'est pas à vendre » déplaît à celui qui veut partir.
    expect(q.answers[0].effect.player).toBeLessThan(0);
    expect(q.answers[0].detail).toMatch(new RegExp(p.last));
  });

  it('laisser l’adjoint répondre clôt la conférence, sans effet', () => {
    const g = career();
    g.rivalId = nextOpponent(g);
    g.press = makePress(g);
    const fans = g.fans;
    skipPress(g);
    expect(g.press).toBeNull();
    expect(g.fans).toBe(fans);
    expect(g.pressBet ?? null).toBeNull();
  });

  it('au plus une conférence toutes les trois journées ; seul un derby passe outre', () => {
    let seen = 0;
    for (const seed of [11, 22, 33]) {
      const g = createWorld(seed);
      startCareer(g, g.clubs.find((c) => c.division === seed % 4)!.id);
      let last: number | undefined;
      while (g.round < ROUNDS) {
        completeRound(g);
        g.rewards = null;
        g.story = null;
        const press = makePress(g);
        if (!press) continue;
        seen++;
        if (!derbyName(g, press.opponentId) && last !== undefined) expect(g.round - last).toBeGreaterThanOrEqual(PRESS_GAP);
        last = g.round;
        g.press = press;
        skipPress(g);
      }
    }
    // Quelques-unes par saison, pas une à chaque match.
    expect(seen).toBeGreaterThanOrEqual(6);
    expect(seen).toBeLessThanOrEqual(3 * 9);
  });

  it('les effets se disent en clair', () => {
    expect(effectText({})).toBe('Aucun effet.');
    expect(effectText({ team: 3, fans: -2, boost: { att: 1.04, def: 1, ctl: 1 } })).toBe('Moral du groupe +3, supporters −2, attaque +4 % au prochain match.');
    expect(effectText({ player: 8 }, 'Diop')).toBe('Moral de Diop +8.');
  });
});
