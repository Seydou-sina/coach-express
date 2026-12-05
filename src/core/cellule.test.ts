// La cellule de recrutement au travail : le négociateur vend les joueurs « À vendre » (jamais sous leur valeur), le
// chef scout signe les pépites qui comblent un manque.

import { describe, expect, it } from 'vitest';
import { canDelegate, delegated, setDelegate } from './assistant';
import { askingPrice, celluleAfterRound, forSaleOf, setForSale, squadNeeds, usefulPepite, YOUNG_AGE } from './cellule';
import { squadRef } from './economy';
import { completeRound, startCareer } from './game';
import { userSquad } from './league';
import { makeRng } from './rng';
import { scoutPlayer } from './scout';
import { addMember, holders } from './staff';
import type { Game } from './types';
import { valueOf } from './values';
import { createWorld } from './world';

const career = (seed = 5150): Game => {
  const g = createWorld(seed);
  startCareer(g, 33);
  return g;
};
/** Un club avec négociateur (et chef scout) à qui l'on a confié les deux tâches. */
const withCell = (seed?: number, nego = 3): Game => {
  const g = career(seed);
  if (!holders(g, 'negociateur').length) addMember(g, 'negociateur', nego);
  if (!holders(g, 'chefscout').length) addMember(g, 'chefscout', 2);
  expect(setDelegate(g, 'sales', true)).toBe(true);
  expect(setDelegate(g, 'youth', true)).toBe(true);
  return g;
};

describe('le négociateur vend les joueurs « À vendre »', () => {
  it('il faut un négociateur pour lui confier les ventes', () => {
    const g = career();
    g.staff.members = g.staff.members.filter((m) => m.role !== 'negociateur');
    expect(canDelegate(g, 'sales')).toBe(false);
    expect(setDelegate(g, 'sales', true)).toBe(false);
    addMember(g, 'negociateur', 1);
    expect(setDelegate(g, 'sales', true)).toBe(true);
    expect(delegated(g, 'sales')).toBe(true);
    // L'adjoint garde ses propres tâches : sans adjoint, pas de tactique déléguée.
    expect(canDelegate(g, 'tactic')).toBe(holders(g, 'adjoint').length > 0);
  });

  it('ne vend jamais sous la valeur, et demande plus selon sa note', () => {
    let sold = 0;
    let waited = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = withCell(6000 + seed);
      const squad = [...userSquad(g)].sort((a, b) => valueOf(b) - valueOf(a));
      const picks = squad.slice(0, 3);
      for (const p of picks) setForSale(g, p.id, true);
      const values = new Map(picks.map((p) => [p.id, valueOf(p)]));
      const before = g.cash;
      const notes = celluleAfterRound(g);
      for (const p of picks) {
        const gone = !g.players.some((x) => x.id === p.id && x.clubId === g.userClubId);
        if (!gone) {
          waited++;
          continue;
        }
        sold++;
        const line = notes.find((n) => n.includes(`${p.first} ${p.last}`))!;
        const price = Number(line.match(/pour ([\d\s ]+) k€/)![1].replace(/\s/g, ''));
        expect(price).toBeGreaterThanOrEqual(values.get(p.id)!);
      }
      expect(g.cash).toBeGreaterThanOrEqual(before);
    }
    // Sur 36 joueurs, certains trouvent preneur, d'autres attendent un acheteur qui paie leur valeur.
    expect(sold).toBeGreaterThan(0);
    expect(sold + waited).toBe(36);
  });

  it('demande 5 % de plus par point de négociation', () => {
    const g = withCell(5150, 4);
    const p = userSquad(g)[0];
    expect(askingPrice(g, p)).toBeGreaterThan(valueOf(p));
    g.staff.members = g.staff.members.filter((m) => m.role !== 'negociateur');
    expect(askingPrice(g, p)).toBe(Math.max(1, Math.round(valueOf(p))));
  });

  it('ne fait rien sans délégation, hors mercato, ni pour un joueur emprunté', () => {
    const g = withCell();
    const p = [...userSquad(g)].sort((a, b) => valueOf(b) - valueOf(a))[0];
    setForSale(g, p.id, true);
    setDelegate(g, 'sales', false);
    expect(celluleAfterRound(g)).toEqual([]);
    setDelegate(g, 'sales', true);
    g.round = 5; // entre les deux mercatos
    expect(celluleAfterRound(g).filter((n) => n.includes('vend'))).toEqual([]);
    expect(forSaleOf(g).map((x) => x.id)).toEqual([p.id]);
    setForSale(g, p.id, false);
    expect(forSaleOf(g)).toEqual([]);
    p.loanIn = { season: g.season, option: 10 };
    expect(setForSale(g, p.id, true)).toBe(false);
  });

  it('travaille tout seul après chaque journée de mercato', () => {
    const g = withCell(6003);
    const picks = [...userSquad(g)].sort((a, b) => valueOf(b) - valueOf(a)).slice(0, 4);
    for (const p of picks) setForSale(g, p.id, true);
    for (let i = 0; i < 3; i++) completeRound(g);
    const left = forSaleOf(g).length;
    expect(left).toBeLessThan(picks.length);
    expect((g.inbox ?? []).some((m) => /\(négociateur\) vend/.test(m.text))).toBe(true);
    expect(g.staff.tally?.earned ?? 0).toBeGreaterThanOrEqual(0);
  });
});

describe('le chef scout signe les pépites utiles', () => {
  it('voit les besoins de l’effectif, ligne par ligne', () => {
    const g = career();
    const needs = squadNeeds(g);
    expect(needs.map((n) => n.pos)).toEqual(['G', 'D', 'M', 'A']);
    expect(needs[0].want).toBe(2);
    for (const n of needs) expect(n.short).toBe(n.have < n.want || n.young === 0);
  });

  it('signe une pépite qui donne une relève à une ligne qui n’en a pas, et laisse les autres', () => {
    const g = withCell();
    g.cash = 10_000;
    // Plus aucun jeune gardien : la ligne manque de relève.
    for (const p of userSquad(g)) if (p.pos === 'G' && p.age <= YOUNG_AGE) p.age = YOUNG_AGE + 3;
    // Des milieux jeunes et nombreux : pas de manque au milieu.
    const rng = makeRng(77);
    const keeper = scoutPlayer(g, rng, 'br', 'G', 'pepites');
    keeper.player.pot = Math.max(keeper.player.pot, Math.round(squadRef(g)) + 5);
    delete keeper.player.hidden;
    keeper.price = 1;
    const weak = scoutPlayer(g, rng, 'br', 'G', 'pepites');
    weak.player.pot = Math.round(squadRef(g)) - 15;
    delete weak.player.hidden;
    weak.price = 1;
    g.scouting.finds.push(keeper, weak);
    expect(usefulPepite(g, keeper.player)).toBe(true);
    expect(usefulPepite(g, weak.player)).toBe(false);
    const notes = celluleAfterRound(g);
    expect(notes.some((n) => n.includes('(chef scout) signe la pépite') && n.includes(keeper.player.last))).toBe(true);
    expect(userSquad(g).some((p) => p.id === keeper.player.id)).toBe(true);
    // Une fois la relève trouvée, la seconde n'est plus utile (et elle était trop faible de toute façon).
    expect(g.scouting.finds).toContain(weak);
  });

  it('ne signe rien sans qu’on le lui confie', () => {
    const g = withCell();
    setDelegate(g, 'youth', false);
    g.cash = 10_000;
    for (const p of userSquad(g)) if (p.pos === 'G' && p.age <= YOUNG_AGE) p.age = YOUNG_AGE + 3;
    const f = scoutPlayer(g, makeRng(78), 'br', 'G', 'pepites');
    f.player.pot = 99;
    f.price = 1;
    g.scouting.finds.push(f);
    expect(celluleAfterRound(g)).toEqual([]);
    expect(g.scouting.finds).toContain(f);
  });
});
