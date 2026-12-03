// Les finances d'un vrai club : droits télé, maillots des vedettes, budget de salaires de la direction.

import { describe, expect, it } from 'vitest';
import { askBoard, canAsk, trustOf, wageRaise } from './board';
import { buyListing, refreshMarket } from './economy';
import { marketWage, wageBill } from './values';
import {
  budgetFormula, budgetNote, budgetRefusal, expectedIncome, fixWageBudget, jerseyIncome, jerseyStars, onShowcase, raiseWageBudget,
  starPower, tvFixed, tvShowcase, wageBudget, wageRoom,
} from './finances';
import { completeRound, endSeason, startCareer } from './game';
import { squadOf, standings } from './league';
import { makeRng } from './rng';
import { signSponsor } from './sponsors';
import type { Game } from './types';
import { createWorld, DIV_BASE, ROUNDS } from './world';

const LONG = 120_000;
const career = (clubId = 33): Game => {
  const g = createWorld(2024);
  startCareer(g, clubId);
  return g;
};

describe('les droits télé', () => {
  it('une part fixe à chaque journée, qui grandit avec la division, et une part pour les matchs à l’affiche', () => {
    const g = career();
    const d4 = tvFixed(g);
    expect(d4).toBeGreaterThan(0);
    g.clubs[33].division = 0;
    expect(tvFixed(g)).toBeCloseTo(d4 * 6, 5);
    expect(tvShowcase(g)).toBeGreaterThan(0);
    g.clubs[33].division = 3;
    // À l'affiche : contre le rival, contre un des trois premiers, ou quand on y est soi-même.
    const other = g.clubs.find((c) => c.division === 3 && c.id !== 33 && c.id !== g.rivalId)!;
    expect(onShowcase(g, { home: 33, away: g.rivalId }, new Set())).toBe(true);
    expect(onShowcase(g, { home: other.id, away: 33 }, new Set([other.id]))).toBe(true);
    expect(onShowcase(g, { home: other.id, away: 33 }, new Set([33]))).toBe(true);
    expect(onShowcase(g, { home: other.id, away: 33 }, new Set())).toBe(false);
  });

  it('chaque journée les verse, et le bilan les détaille', () => {
    const g = career();
    const cash = g.cash;
    completeRound(g);
    expect(g.report!.tv).toBeGreaterThanOrEqual(tvFixed(g));
    const r = g.report!;
    expect(g.cash).toBeCloseTo(cash + r.tickets + r.sponsor + r.bonus + r.tv! + (r.jerseys ?? 0) - r.wages - r.upkeep - (r.loan ?? 0), 0);
  });
});

describe('les maillots des vedettes', () => {
  it('ce sont les joueurs au-dessus du niveau de leur division qui font vendre, d’autant plus s’ils marquent', () => {
    const g = career();
    const p = squadOf(g, 33)[0];
    const base = DIV_BASE[3];
    Object.assign(p, { att: base - 10, def: base - 10, phy: base - 10, men: base - 10, goals: 0, motm: 0 });
    expect(starPower(g, p)).toBe(0);
    Object.assign(p, { att: base + 20, def: base + 20, phy: base + 20, men: base + 20, pos: 'M' });
    const star = starPower(g, p);
    expect(star).toBeGreaterThan(0.5);
    p.goals = 10;
    expect(starPower(g, p)).toBeGreaterThan(star * 1.3);
    expect(jerseyStars(g)[0].p.id).toBe(p.id);
    expect(jerseyStars(g).length).toBeLessThanOrEqual(3);
    // Vendre la star, c'est perdre ces ventes.
    const before = jerseyIncome(g);
    p.clubId = 0;
    expect(jerseyIncome(g)).toBeLessThan(before);
  });
});

describe('le budget de salaires', () => {
  it('la direction le fixe d’après les recettes attendues ; un propriétaire l’élargit', () => {
    const g = career();
    const { amount } = fixWageBudget(g);
    expect(amount).toBeGreaterThanOrEqual(wageBill(g));
    g.cash = 0;
    expect(budgetFormula(g)).toBeCloseTo(0.78 * expectedIncome(g), 0);
    // Des réserves dans la caisse : la direction en engage un peu, dans une limite.
    g.cash = 1_000_000;
    expect(budgetFormula(g)).toBeCloseTo(1.25 * 0.78 * expectedIncome(g), 0);
    g.cash = 0;
    expect(wageBudget(g)).toBe(amount);
    const plain = budgetFormula(g);
    g.owner = { kind: 'magnat', name: 'X', since: 1 };
    expect(budgetFormula(g)).toBeGreaterThan(plain * 1.2);
    // Changer de propriétaire : l'ancien budget ne vaut plus, la formule reprend la main jusqu'au prochain fixage.
    expect(wageBudget(g)).toBeGreaterThanOrEqual(budgetFormula(g));
  });

  it('gelé à la masse salariale si elle le dépasse déjà, et le message le dit', () => {
    const g = career();
    for (const p of squadOf(g, 33)) p.wage = 50;
    const note = budgetNote(g);
    expect(g.wageBudget!.frozen).toBe(true);
    expect(wageBudget(g)).toBe(wageBill(g));
    expect(wageRoom(g)).toBe(0);
    expect(note).toMatch(/gèle/);
  });

  it('on peut demander à la direction de le relever : 10 % de plus jusqu’à la fin de la saison, si elle a confiance', () => {
    const g = career();
    // Refusée sous 65 de confiance : la demande de la saison est perdue, et ça agace.
    fixWageBudget(g);
    const before = wageBudget(g);
    g.board = { trust: 60 };
    expect(askBoard(g, 'salaires')).toBe('refused');
    expect(wageBudget(g)).toBe(before);
    expect(trustOf(g)).toBe(57);
    expect(canAsk(g)).toBe(false);
    expect(askBoard(g, 'salaires')).toBe('impossible');

    // Acceptée : même gelé, le budget monte de 10 % et laisse de la marge pour une recrue.
    g.season++;
    for (const p of squadOf(g, 33)) p.wage = 50;
    fixWageBudget(g);
    expect(wageRoom(g)).toBe(0);
    g.board = { trust: 80 };
    const raise = wageRaise(g);
    expect(raise).toBeCloseTo(wageBudget(g) * 0.1, 0);
    const frozen = wageBudget(g);
    expect(askBoard(g, 'salaires')).toBe('ok');
    expect(wageBudget(g)).toBeCloseTo(frozen + raise, 5);
    expect(g.wageBudget!.frozen).toBe(false);
    expect(wageRoom(g)).toBeGreaterThan(0);
    expect(trustOf(g)).toBe(74);
    expect((g.inbox ?? []).some((m) => /^La direction relève le budget de salaires/.test(m.text))).toBe(true);
  });

  it('bloque toute arrivée qui le dépasserait, sur le marché comme ailleurs ; un départ libère de la marge', () => {
    const g = career();
    g.round = 0;
    refreshMarket(g, makeRng(5));
    g.cash = 10_000;
    const l = g.market[0];
    // Plus aucune marge : l'achat est refusé, avec une raison lisible.
    g.wageBudget = { season: g.season, clubId: 33, owner: null, amount: wageBill(g), frozen: false };
    expect(budgetRefusal(g, marketWage(l.player))).toMatch(/Budget de salaires dépassé/);
    expect(buyListing(g, 0)).toBe(false);
    // Un joueur qui part au même salaire laisse la place.
    expect(budgetRefusal(g, marketWage(l.player), marketWage(l.player))).toBeNull();
    // Avec de la marge, l'achat passe.
    g.wageBudget.amount = wageBill(g) + marketWage(l.player) + 1;
    expect(buyListing(g, 0)).toBe(true);
  });

  it('un meilleur sponsor en cours de saison relève le budget, jamais il ne le baisse', () => {
    const g = career();
    fixWageBudget(g);
    const before = wageBudget(g);
    const offer = g.sponsors?.offers.find((o) => o.slot === 'maillot');
    if (offer) {
      expect(signSponsor(g, offer.id)).toBe(true);
      expect(wageBudget(g)).toBeGreaterThanOrEqual(before);
    }
    g.wageBudget!.amount = before + 100;
    expect(raiseWageBudget(g)).toBe(false);
    expect(wageBudget(g)).toBe(before + 100);
  });

  it('une saison entière : budget fixé à la reprise et annoncé, la part télé au classement versée', () => {
    const g = career();
    while (g.round < ROUNDS) completeRound(g);
    const position = standings(g, 3).findIndex((r) => r.clubId === 33) + 1;
    expect(position).toBeGreaterThan(0);
    endSeason(g);
    expect((g.inbox ?? []).some((m) => /Droits télé, part au classement/.test(m.text))).toBe(true);
    expect((g.inbox ?? []).some((m) => /Budget de salaires/.test(m.text))).toBe(true);
    expect(g.wageBudget?.season).toBe(g.season);
  }, LONG);
});
