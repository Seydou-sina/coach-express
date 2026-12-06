import { describe, expect, it } from 'vitest';
import { advanceDeadline, BARGAIN, deadlineDeals, deadlineHour, deadlineOf, isDeadlineDay, LAST_HOUR, PANIC } from './deadline';
import { answerOffer, buyListing } from './economy';
import { startCareer } from './game';
import { userSquad } from './league';
import { ovr } from './ratings';
import type { Game } from './types';
import { valueOf } from './values';
import { createWorld } from './world';

const ME = 36;
const at = (round: number): Game => {
  const g = createWorld(909);
  startCareer(g, ME);
  g.round = round;
  g.cash = 5000;
  return g;
};

describe('le dernier jour du mercato', () => {
  it('c’est la veille de la fermeture : la 4e journée l’été, la 11e l’hiver', () => {
    expect([0, 1, 2, 3, 4, 8, 9, 10, 11].filter((r) => isDeadlineDay(at(r)))).toEqual([3, 10]);
  });

  it('l’horloge avance de 9 h à 23 h 59, puis s’arrête ; un autre jour, rien', () => {
    const g = at(3);
    expect(deadlineOf(g)).toBeNull();
    for (let i = 1; i <= LAST_HOUR; i++) {
      expect(advanceDeadline(g)).toBe(true);
      expect(deadlineHour(g)).toBe(i);
    }
    expect(advanceDeadline(g)).toBe(false);
    // Le fil « Officiel » : au moins un transfert par heure, en général.
    expect(deadlineOf(g)!.feed.length).toBeGreaterThan(0);
    expect(advanceDeadline(at(5))).toBe(false);
    // La journée jouée, le jour est passé.
    g.round = 4;
    expect(deadlineOf(g)).toBeNull();
  });

  it('13 h : la bonne affaire, bradée, qu’on peut acheter… jusqu’à ce que sonnent 21 h', () => {
    const g = at(3);
    advanceDeadline(g);
    const [deal] = deadlineDeals(g);
    expect(deal.l.deadline).toEqual({ kind: 'affaire', until: 2 });
    expect(deal.l.price).toBeLessThan(valueOf(deal.l.player) * BARGAIN + 1);
    const g2 = structuredClone(g);
    const n = userSquad(g2).length;
    expect(buyListing(g2, deal.index)).toBe(true);
    expect(userSquad(g2).length).toBe(n + 1);
    advanceDeadline(g);
    expect(deadlineDeals(g).map((x) => x.l.deadline!.kind)).toEqual(['affaire']);
    advanceDeadline(g);
    expect(deadlineDeals(g).map((x) => x.l.deadline!.kind)).toEqual(['pret']);
  });

  it('17 h : l’offre panique surpaie un de tes joueurs, et expire à l’heure suivante', () => {
    const g = at(10);
    advanceDeadline(g);
    advanceDeadline(g);
    const o = g.offer!;
    expect(o.deadline).toBe(true);
    const p = g.players.find((x) => x.id === o.playerId)!;
    expect(o.amount).toBe(Math.round(valueOf(p) * PANIC));
    const g2 = structuredClone(g);
    const cash = g2.cash;
    expect(answerOffer(g2, 'accept')).toBe(true);
    expect(g2.cash).toBe(cash + o.amount);
    advanceDeadline(g);
    expect(g.offer).toBeNull();
  });

  it('21 h et minuit : un espoir à prêter, puis une vedette au-dessus de ton niveau', () => {
    const g = at(3);
    for (let i = 0; i < LAST_HOUR; i++) advanceDeadline(g);
    const deals = deadlineDeals(g).map((x) => x.l);
    expect(deals.map((l) => l.deadline!.kind)).toEqual(['pret', 'poker']);
    expect(deals[0].loan).toBeDefined();
    expect(deals[0].player.age).toBeLessThanOrEqual(21);
    const market = g.market.filter((l) => !l.deadline);
    const avg = market.reduce((s, l) => s + ovr(l.player), 0) / market.length;
    expect(ovr(deals[1].player)).toBeGreaterThan(avg + 4);
  });
});
