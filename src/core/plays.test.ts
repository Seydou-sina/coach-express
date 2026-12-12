// La façon dont chaque occasion est amenée (corner, coup franc, frappe de loin…), et la recherche ciblée du scout.

import { describe, expect, it } from 'vitest';
import { completeRound, createUserMatch, startCareer } from './game';
import { createMatch, setPiece, simulate, type MatchEvent, type Play } from './match';
import { ovr, stars } from './ratings';
import { bestCountryFor, cleanCriteria, COUNTRIES, countryOf, meetsCriteria, missionCost, seenPotential, startMission, TARGETED_FEE } from './scout';
import { addMember, scoutsOf } from './staff';
import type { Game } from './types';
import { createWorld } from './world';

const SHOTS = ['goal', 'save', 'miss', 'post'];

describe('les façons de se créer une occasion', () => {
  /** Tous les tirs de quelques matchs entre deux mêmes équipes. */
  const shots = (): MatchEvent[] => {
    const g = createWorld(2024);
    startCareer(g, 33);
    const um = createUserMatch(g)!;
    const [home, away] = um.match.teams;
    const all: MatchEvent[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const m = createMatch(seed, { ...home, ai: true }, { ...away, ai: true });
      simulate(m, um.pm);
      all.push(...m.events.filter((e) => SHOTS.includes(e.type)));
    }
    return all;
  };

  it('range chaque tir dans une façon de jouer, accordée à sa qualité et à son texte', () => {
    const all = shots();
    expect(all.length).toBeGreaterThan(300);
    const seen = new Set<Play>();
    for (const e of all) {
      expect(e.play).toBeDefined();
      seen.add(e.play!);
      if (e.kind === 3) expect(e.play).toBe('penalty');
      if (e.kind === 0) expect(['long', 'freekick']).toContain(e.play);
      if (e.kind === 2) expect(['through', 'cross', 'corner', 'farpost']).toContain(e.play);
      if (e.play === 'corner') expect(e.text).toMatch(/[Cc]orner/);
      if (e.play === 'freekick') expect(e.text).toMatch(/[Cc]oup franc/);
      if (e.play === 'penalty') expect(e.text).toMatch(/[Pp]enalty/);
      // Un coup franc direct ou une frappe de loin ne doivent rien à un passeur.
      if (e.kind === 0) expect(e.assistId).toBeUndefined();
      expect(e.text).not.toMatch(/\{\w\}/);
    }
    // Sur 40 matchs, on voit de tout : jeu collectif, exploits, centres, corners, frappes de loin, coups francs.
    for (const p of ['combo', 'solo', 'cross', 'farpost', 'through', 'long', 'corner', 'freekick'] as Play[]) expect(seen).toContain(p);
    const goals = all.filter((e) => e.type === 'goal');
    expect(new Set(goals.map((e) => e.play)).size).toBeGreaterThanOrEqual(5);
    expect(goals.every((e) => e.text.startsWith('BUT'))).toBe(true);
  });

  it('ne change rien au déroulement du match : même graine, mêmes actions', () => {
    const a = shots();
    const b = shots();
    expect(b.map((e) => [e.minute, e.type, e.playerId, e.play, e.text])).toEqual(a.map((e) => [e.minute, e.type, e.playerId, e.play, e.text]));
  });

  it('garde la façon de jouer d’un coup de pied arrêté décidé par l’entraîneur', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    const um = createUserMatch(g)!;
    const taker = um.match.teams[um.uf.side].on[9];
    const words = { goal: 'BUT ! Coup franc.', saved: 'Arrêté.', missed: 'À côté.' };
    expect(setPiece(um.match, um.uf.side, taker, 1, { kind: 4, play: 'freekick', ...words })).toMatchObject({ type: 'goal', play: 'freekick', kind: 4 });
    expect(setPiece(um.match, um.uf.side, taker, 0, { kind: 2, play: 'corner', ...words }).play).toBe('corner');
  });
});

describe('la recherche ciblée du scout', () => {
  const ready = (): Game => {
    const g = createWorld(4242);
    startCareer(g, 33);
    addMember(g, 'chefscout', 3);
    g.cash = 500;
    return g;
  };
  /** Laisse passer les journées jusqu'au retour du scout. */
  const wait = (g: Game, country: string): void => {
    for (let i = 0; i < countryOf(country).trip; i++) completeRound(g);
  };

  it('ne compte que les critères vraiment donnés, et coûte plus cher qu’une mission ordinaire', () => {
    expect(cleanCriteria({})).toBeUndefined();
    expect(cleanCriteria({ minLevel: 0, minStars: 1, maxPrice: 0 })).toBeUndefined();
    expect(cleanCriteria({ stat: 'att', maxPrice: 40 })).toEqual({ stat: 'att', maxPrice: 40 });
    const g = ready();
    expect(missionCost(g, 'br', { stat: 'att' })).toBeCloseTo(missionCost(g, 'br') * TARGETED_FEE, 1);
    expect(missionCost(g, 'br', {})).toBe(missionCost(g, 'br'));
    const before = g.cash;
    expect(startMission(g, 'br', 'A', 'espoirs', { stat: 'att', maxPrice: 60 })).toBe(true);
    expect(g.cash).toBeCloseTo(before - missionCost(g, 'br', { stat: 'att' }), 5);
    expect(g.scouting.missions[0].criteria).toEqual({ stat: 'att', maxPrice: 60 });
  });

  it('ne ramène que des joueurs qui remplissent tous les critères', () => {
    // Une mission ordinaire sert de repère : son joueur médian fixe un niveau et un prix raisonnables à exiger.
    const plain = ready();
    startMission(plain, 'br', 'A', 'espoirs');
    wait(plain, 'br');
    const usual = plain.scouting.finds;
    // Une mission ramène 1 à 3 joueurs.
    expect(usual.length).toBeGreaterThanOrEqual(1);
    expect(usual.length).toBeLessThanOrEqual(3);
    expect(usual.every((f) => f.fit === undefined)).toBe(true);
    const minLevel = Math.min(...usual.map((f) => ovr(f.player)));
    const maxPrice = Math.max(...usual.map((f) => f.price));

    const g = ready();
    const criteria = { stat: 'att' as const, minLevel, maxPrice };
    startMission(g, 'br', 'A', 'espoirs', criteria);
    wait(g, 'br');
    const finds = g.scouting.finds;
    expect(finds.length).toBeGreaterThanOrEqual(1);
    expect(finds.length).toBeLessThanOrEqual(3);
    for (const f of finds) {
      expect(f.fit).toBe('match');
      expect(meetsCriteria(f, criteria)).toBe(true);
      expect(ovr(f.player)).toBeGreaterThanOrEqual(minLevel);
      expect(f.price).toBeLessThanOrEqual(maxPrice);
      expect(f.player.pos).toBe('A');
      expect(f.player.nation).toBe('br');
    }
    // Les plus forts sur la qualité recherchée passent en premier.
    const score = finds.map((f) => f.player.att * 2 + ovr(f.player));
    expect(score).toEqual([...score].sort((a, b) => b - a));
    expect(g.inbox!.some((m) => /^Ton scout .+ rentre de Brésil avec \d joueurs? qui correspond/.test(m.text))).toBe(true);
  });

  it('exige un potentiel minimal, d’après l’estimation du scout', () => {
    const g = ready();
    startMission(g, 'br', null, 'pepites', { minStars: 3 });
    wait(g, 'br');
    for (const f of g.scouting.finds.filter((x) => x.fit === 'match')) expect(stars(seenPotential(f.player))).toBeGreaterThanOrEqual(3);
    expect(g.scouting.finds.length).toBeGreaterThanOrEqual(1);
  });

  it('revient avec le profil le plus proche quand personne ne remplit la demande', () => {
    const g = ready();
    startMission(g, 'br', null, 'confirmes', { minLevel: 99, maxPrice: 1 });
    wait(g, 'br');
    expect(g.scouting.finds).toHaveLength(1);
    expect(g.scouting.finds[0].fit).toBe('close');
    expect(g.inbox!.some((m) => /^Ton scout .+ rentre de Brésil sans personne qui remplisse tous tes critères/.test(m.text))).toBe(true);
  });

  it('conseille le pays qui convient à la recherche', () => {
    const g = ready();
    const scout = scoutsOf(g)[0];
    for (const c of COUNTRIES) scout.knowledge![c.id] = 30;
    // À connaissance égale : le pays formateur pour des pépites, le pays bon marché quand le budget est serré.
    const youth = bestCountryFor(g, null, 'pepites');
    expect(youth.youth).toBe(Math.max(...COUNTRIES.map((c) => c.youth)));
    const cheap = bestCountryFor(g, 'M', 'confirmes', { maxPrice: 20 });
    expect(cheap.price).toBeLessThan(1);
    // Un pays connu par cœur l'emporte.
    scout.knowledge!.it = 100;
    expect(bestCountryFor(g, 'D', 'confirmes').id).toBe('it');
  });
});
