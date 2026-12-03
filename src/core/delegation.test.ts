// Trois nouveautés : la Coupe des nations jouée match par match, les tâches confiées à l'adjoint,
// et la composition libre avant le coup d'envoi.

import { describe, expect, it } from 'vitest';
import { assistantPrepare, assistantTactic, canDelegate, delegated, setDelegate } from './assistant';
import {
  acceptNational, completeNationsMatch, createNationsMatch, nationalOffers, nationKit, nationsFixture, nationsRunning, playNations, rivalNations,
  setNationalPicks,
} from './coach';
import { completeCupRound, completeRound, createUserMatch, startCareer } from './game';
import { nextUserMatch, playerMap, squadOf, validBench, validLineup } from './league';
import { simulate, stepMinute, substitute, swapBeforeKickoff, type MatchResult } from './match';
import { DEFAULT_ORDERS } from './orders';
import { BEATS } from './ratings';
import { addMember } from './staff';
import type { Game } from './types';
import { createWorld } from './world';

describe('la Coupe des nations, match par match', () => {
  const coach = (): Game => {
    const g = createWorld(2222);
    startCareer(g, 33);
    for (let s = 1; s <= 3; s++) g.history.push({ season: s, division: 0, position: 1, points: 45, outcome: 'champion' });
    acceptNational(g);
    return g;
  };
  /** Un résultat écrit à la main : victoire ou défaite de la sélection, quel que soit son camp. */
  const result = (side: 0 | 1, won: boolean): MatchResult => {
    const us = won ? 2 : 0;
    const them = won ? 0 : 1;
    return { hg: side === 0 ? us : them, ag: side === 0 ? them : us, scorers: [], played: [], shots: [3, 3], onTarget: [1, 1], possession: 0.5, pens: null };
  };

  it('prépare un match que le sélectionneur dirige, toujours le même tant qu’il n’est pas joué', () => {
    const g = coach();
    expect(nationsFixture(g)).toMatchObject({ round: 0, side: 0 });
    const nm = createNationsMatch(g, playerMap(g))!;
    const mine = nm.match.teams[nm.side];
    expect(mine.ai).toBe(false);
    expect(mine.name).toBe('France');
    expect(mine.on).toHaveLength(11);
    expect(mine.bench).toHaveLength(7);
    expect(nm.match.teams[nm.side === 0 ? 1 : 0].ai).toBe(true);
    expect(nm.match.cup).toBe(true);
    // Tous les joueurs du match existent, même ceux des sélections inventées pour l'occasion.
    expect(nm.match.teams.flatMap((t) => [...t.on, ...t.bench]).every((id) => nm.pm.has(id))).toBe(true);
    const again = createNationsMatch(g, playerMap(g))!;
    expect(again.opp).toBe(nm.opp);
    expect(again.match.teams.map((t) => t.on)).toEqual(nm.match.teams.map((t) => t.on));
    // Le match se joue jusqu'au bout : en coupe, il y a toujours un vainqueur.
    const r = simulate(nm.match, nm.pm);
    expect(r.hg !== r.ag || r.pens !== null).toBe(true);
  });

  it('avance d’un tour à chaque victoire, et s’arrête à la première défaite', () => {
    const g = coach();
    const first = nationsFixture(g)!;
    expect(completeNationsMatch(g, result(first.side, true))).toBe(true);
    expect(nationsRunning(g)).toBe(true);
    expect(g.national!.last?.season).not.toBe(g.season);
    // Entre deux tours, on ne change ni de joueurs ni de sélection.
    expect(setNationalPicks(g, [])).toBe(false);
    expect(nationalOffers(g)).toEqual([]);
    const second = nationsFixture(g)!;
    expect(second.round).toBe(1);
    expect(second.opp).not.toBe(first.opp);
    expect(completeNationsMatch(g, result(second.side, false))).toBe(true);
    expect(nationsRunning(g)).toBe(false);
    expect(nationsFixture(g)).toBeNull();
    expect(g.national!.last).toMatchObject({ season: g.season, champion: false });
    expect(g.national!.last!.games.map((m) => m.opp)).toEqual([first.opp, second.opp]);
    expect(g.national!.wins).toEqual([]);
    expect(playNations(g, playerMap(g))).toBe(false);
  });

  it('sacre la sélection après trois victoires', () => {
    const g = coach();
    for (let k = 0; k < 3; k++) completeNationsMatch(g, result(nationsFixture(g)!.side, true));
    expect(g.national!.last).toMatchObject({ season: g.season, champion: true });
    expect(g.national!.last!.games).toHaveLength(3);
    expect(g.national!.wins).toEqual([g.season]);
    expect(g.inbox!.some((m) => /remporte la Coupe des nations/.test(m.text))).toBe(true);
  });

  it('compte une qualification aux tirs au but, et laisse simuler les tours restants', () => {
    const g = coach();
    const first = nationsFixture(g)!;
    const draw: MatchResult = { ...result(first.side, true), hg: 1, ag: 1, pens: first.side === 0 ? [5, 4] : [4, 5], aet: true };
    completeNationsMatch(g, draw);
    expect(nationsRunning(g)).toBe(true);
    expect(g.national!.run!.games[0]).toMatchObject({ hg: 1, ag: 1, pens: [5, 4], aet: true });
    expect(playNations(g, playerMap(g))).toBe(true);
    const last = g.national!.last!;
    expect(last.games[0]).toMatchObject({ opp: first.opp, hg: 1, ag: 1 });
    expect(last.games.length).toBeGreaterThanOrEqual(2);
    expect(nationsRunning(g)).toBe(false);
  });

  it('donne à chaque sélection un sigle et deux couleurs', () => {
    for (const name of ['France', ...rivalNations(coach())]) {
      const kit = nationKit(name);
      expect(kit.short).toMatch(/^[A-Z]{3}$/);
      expect(kit.colors[0]).not.toBe(kit.colors[1]);
    }
  });
});

describe("l'adjoint à qui l'on délègue", () => {
  const withAssistant = (): Game => {
    const g = createWorld(2024);
    startCareer(g, 33);
    addMember(g, 'adjoint', 1);
    return g;
  };
  const opponent = (g: Game) => {
    const uf = nextUserMatch(g)!;
    return g.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home];
  };

  it('ne prend rien en charge sans adjoint', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    expect(canDelegate(g)).toBe(false);
    expect(setDelegate(g, 'tactic', true)).toBe(false);
    expect(delegated(g, 'tactic')).toBe(false);
    // Une tâche confiée ne vaut plus rien si l'adjoint n'est plus là.
    g.delegate = { tactic: true, subs: true };
    const before = structuredClone(g.clubs[33].tactic);
    assistantPrepare(g);
    expect(g.clubs[33].tactic).toEqual(before);
    expect(createUserMatch(g)!.match.teams.some((t) => t.autoSubs)).toBe(false);
  });

  it('règle la tactique contre chaque adversaire, match après match, sans toucher à la formation', () => {
    const g = withAssistant();
    const captain = squadOf(g, 33)[3].id;
    g.clubs[33].tactic = { ...g.clubs[33].tactic, captain };
    const formation = g.clubs[33].tactic.formation;
    expect(setDelegate(g, 'tactic', true)).toBe(true);
    for (let k = 0; k < 4; k++) {
      const opp = opponent(g);
      const t = g.clubs[33].tactic;
      expect(BEATS[t.style]).toBe(opp.tactic.style);
      expect(t.formation).toBe(formation);
      expect(t.captain).toBe(captain);
      expect(t.orders).toBeDefined();
      expect(t).toEqual(assistantTactic(g));
      const um = createUserMatch(g)!;
      expect(um.match.teams[um.uf.side].tactic.style).toBe(t.style);
      const played = simulate(um.match, um.pm);
      if (um.uf.kind === 'cup') completeCupRound(g, { idx: um.uf.idx, result: played });
      else completeRound(g, { div: um.uf.div, idx: um.uf.idx, result: played });
      assistantPrepare(g);
    }
    // On reprend la main : l'adjoint ne touche plus à rien.
    setDelegate(g, 'tactic', false);
    const mine = { ...g.clubs[33].tactic, mentality: 'offensif' as const, orders: DEFAULT_ORDERS };
    g.clubs[33].tactic = mine;
    assistantPrepare(g);
    expect(g.clubs[33].tactic).toEqual(mine);
  });

  it('attaque contre plus faible et se replie contre plus fort', () => {
    const g = withAssistant();
    const opp = opponent(g);
    const shift = (d: number): void => {
      for (const p of squadOf(g, opp.id)) {
        p.att += d;
        p.def += d;
        p.phy += d;
        p.men += d;
      }
    };
    shift(-25);
    expect(assistantTactic(g)!.mentality).toBe('offensif');
    shift(50);
    expect(assistantTactic(g)!.mentality).toBe('defensif');
  });

  it('compose le meilleur onze disponible, sans le joueur qui vient de se blesser', () => {
    const g = withAssistant();
    setDelegate(g, 'lineup', true);
    const lineup = g.clubs[33].lineup;
    expect(lineup).toHaveLength(11);
    const hurt = g.players.find((p) => p.id === lineup[5])!;
    hurt.out = 2;
    assistantPrepare(g);
    expect(g.clubs[33].lineup).toHaveLength(11);
    expect(g.clubs[33].lineup).not.toContain(hurt.id);
    expect(validLineup(g, g.clubs[33])).toEqual(g.clubs[33].lineup);
    expect(validBench(g, g.clubs[33], g.clubs[33].lineup)).not.toContain(hurt.id);
  });

  it('remplace lui-même un joueur épuisé pendant le match', () => {
    const g = withAssistant();
    setDelegate(g, 'subs', true);
    const um = createUserMatch(g)!;
    const t = um.match.teams[um.uf.side];
    expect(t.autoSubs).toBe(true);
    expect(um.match.teams[um.uf.side === 0 ? 1 : 0].autoSubs).toBeUndefined();
    while (um.match.minute < 59) stepMinute(um.match, um.pm);
    const subsBefore = t.subs;
    const spent = t.on.slice(1).find((id) => !t.sentOff.includes(id))!;
    t.energy[spent] = 1;
    stepMinute(um.match, um.pm);
    expect(t.subs).toBe(subsBefore + 1);
    expect(t.off).toContain(spent);
    // Sans délégation, personne ne change à ta place.
    setDelegate(g, 'subs', false);
    expect(createUserMatch(g)!.match.teams.some((x) => x.autoSubs)).toBe(false);
  });
});

describe("la composition avant le coup d'envoi", () => {
  it('échange un titulaire et un remplaçant sans compter de changement, puis plus du tout une fois le match lancé', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    const um = createUserMatch(g)!;
    const m = um.match;
    const t = m.teams[um.uf.side];
    const [out, inn] = [t.on[4], t.bench[1]];
    expect(swapBeforeKickoff(m, um.uf.side, out, inn)).toBe(true);
    expect(t.on[4]).toBe(inn);
    expect(t.bench[1]).toBe(out);
    expect(t.subs).toBe(0);
    expect(t.off).toEqual([]);
    expect(t.energy[inn]).toBe(100);
    stepMinute(m, um.pm);
    expect(swapBeforeKickoff(m, um.uf.side, inn, out)).toBe(false);
    expect(substitute(m, um.uf.side, inn, out, um.pm)).toBe(true);
    expect(t.subs).toBe(1);
  });
});
