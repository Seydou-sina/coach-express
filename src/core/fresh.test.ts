// La fraîcheur physique entre les matchs : ce qu'un match coûte, ce que le repos rend, et qui en tient compte.

import { describe, expect, it } from 'vitest';
import { assistantPrepare, canDelegate } from './assistant';
import { addMember } from './staff';
import { CUP_AT, cupDue } from './cup';
import { ageRecovery, freshOf, freshState, matchLoad, MATCH_COST, MIDWEEK_REST, rest, steadyFresh, tire, tiredOnes, TIRED, WEEK_REST } from './fresh';
import { completeCupRound, completeRound, createUserMatch, endSeason, fatigueNote, startCareer, teamInit } from './game';
import { availableSquad, playerMap, squadOf, validLineup } from './league';
import { createMatch, resultOf, simulate, stepMinute, substitute } from './match';
import { autoLineup, levelAt, slotsOf } from './ratings';
import { attachSpatial, simulateSpatial } from './spatialMatch';
import { STUDY_FRESH } from './study';
import type { Player } from './types';
import { createWorld, ROUNDS } from './world';

const LONG = 120_000;
const player = (over: Partial<Player> = {}): Player => ({ ...createWorld(1).players[30], ...over });

describe('la fraîcheur : ce que coûte un match, ce que rend le repos', () => {
  it('un match entier coûte une vingtaine de points à un joueur de champ, quatre fois moins à un gardien', () => {
    expect(matchLoad(90, 69, false)).toBeCloseTo(1, 1);
    expect(matchLoad(90, 69, true)).toBeCloseTo(0.25, 1);
    // Une demi-heure en fin de match : un tiers de la charge. Un bon physique encaisse mieux, le pressing coûte.
    expect(matchLoad(30, 69, false)).toBeCloseTo(1 / 3, 1);
    expect(matchLoad(90, 90, false)).toBeLessThan(matchLoad(90, 50, false));
    expect(matchLoad(90, 69, false, 1.1)).toBeGreaterThan(matchLoad(90, 69, false));
    const p = player();
    tire(p, 1);
    expect(freshOf(p)).toBe(100 - MATCH_COST);
    // Jamais sous zéro.
    for (let i = 0; i < 10; i++) tire(p, 1);
    expect(freshOf(p)).toBe(0);
  });

  it('le repos rend une part du chemin vers 100, et un joueur de plus de 28 ans récupère moins vite', () => {
    const young = player({ age: 24, fresh: 60 });
    const old = player({ age: 33, fresh: 60 });
    rest(young, WEEK_REST);
    rest(old, WEEK_REST);
    expect(freshOf(young)).toBeCloseTo(60 + 40 * WEEK_REST, 1);
    expect(freshOf(old)).toBeLessThan(freshOf(young));
    expect(ageRecovery(28)).toBe(1);
    expect(ageRecovery(33)).toBeCloseTo(0.8, 5);
    expect(ageRecovery(45)).toBe(0.7);
    // Reposé jusqu'au bout, le champ disparaît : absent vaut 100 (les anciennes sauvegardes n'ont rien à convertir).
    for (let i = 0; i < 12; i++) rest(young, WEEK_REST);
    expect(young.fresh).toBeUndefined();
    expect(freshOf(young)).toBe(100);
  });

  it('qui joue tout se stabilise vers 83 à 25 ans, bien plus bas à 34 ans', () => {
    const run = (age: number): number => {
      const p = player({ age });
      for (let i = 0; i < 30; i++) {
        tire(p, 1);
        rest(p, WEEK_REST);
      }
      return freshOf(p);
    };
    expect(run(25)).toBeCloseTo(steadyFresh(25), 0);
    expect(run(25)).toBeGreaterThan(80);
    expect(run(25)).toBeLessThan(86);
    expect(run(34)).toBeLessThan(TIRED + 3);
    // Un match sur deux : presque frais.
    const half = player({ age: 25 });
    for (let i = 0; i < 30; i++) {
      if (i % 2 === 0) tire(half, 1);
      rest(half, WEEK_REST);
    }
    expect(freshOf(half)).toBeGreaterThan(90);
    expect(freshState(95)).toBe('frais');
    expect(freshState(75)).toBe('entame');
    expect(freshState(60)).toBe('fatigue');
    expect(freshState(30)).toBe('epuise');
  });
});

describe('la fraîcheur dans la saison', () => {
  it('une journée entame ceux qui ont joué, dans tous les clubs, et laisse les autres frais', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    completeRound(g);
    const pm = playerMap(g);
    for (const c of g.clubs.filter((x) => x.division < 4)) {
      const squad = squadOf(g, c.id);
      const played = squad.filter((p) => p.apps > 0);
      const idle = squad.filter((p) => p.apps === 0);
      expect(played.length).toBeGreaterThanOrEqual(11);
      // Après une semaine de repos, un titulaire de champ a récupéré une partie de son match, pas tout.
      const field = played.filter((p) => p.pos !== 'G' && freshOf(p) < 100);
      expect(field.length).toBeGreaterThanOrEqual(8);
      for (const p of field) expect(freshOf(p)).toBeGreaterThan(80);
      // (Sauf les élèves : une semaine de travail sur une capacité coûte un peu de fraîcheur, voir study.ts.)
      for (const p of idle) expect(p.study ? p.fresh : undefined).toBe(p.study ? 100 - STUDY_FRESH : undefined);
    }
    expect(pm.size).toBeGreaterThan(0);
  });

  it('le coup d’envoi se donne avec la fraîcheur du jour, dans les deux moteurs', () => {
    const g = createWorld(77);
    startCareer(g, 35);
    const club = g.clubs[35];
    const on = validLineup(g, club);
    const pm = playerMap(g);
    pm.get(on[4])!.fresh = 62;
    pm.get(on[9])!.fresh = 80;
    const um = createUserMatch(g)!;
    const mine = um.match.teams[um.uf.side];
    expect(mine.energy[on[4]]).toBe(62);
    expect(mine.energy[on[9]]).toBe(80);
    expect(mine.energy[on[1]]).toBe(100);
    const live = attachSpatial(um.match, um.pm);
    const body = (id: number) => live.w.teams[um.uf.side].find((p) => p.id === id)!;
    expect(body(on[4]).energy).toBeCloseTo(0.62, 5);
    expect(body(on[1]).energy).toBe(1);
  });

  it('un remplaçant entre avec sa fraîcheur, et ne paie que le temps qu’il joue', () => {
    const g = createWorld(77);
    startCareer(g, 35);
    const pm = playerMap(g);
    const um = createUserMatch(g)!;
    const side = um.uf.side;
    const t = um.match.teams[side];
    const sub = t.bench.find((id) => pm.get(id)!.pos !== 'G')!;
    const out = t.on[6];
    t.fresh = { ...t.fresh, [sub]: 70 };
    while (um.match.minute < 60) stepMinute(um.match, pm);
    expect(substitute(um.match, side, out, sub, pm)).toBe(true);
    expect(t.energy[sub]).toBe(70);
    while (!um.match.finished) stepMinute(um.match, pm);
    const r = resultOf(um.match, pm);
    const load = (id: number): number => r.load!.find((l) => l.playerId === id)!.load;
    expect(load(sub)).toBeGreaterThan(0.2);
    expect(load(sub)).toBeLessThan(0.5);
    expect(load(out)).toBeGreaterThan(0.5);
    expect(load(out)).toBeLessThan(load(t.on[5]) + 0.25);
    // Le gardien, lui, ne se fatigue presque pas.
    expect(load(t.on[0])).toBeLessThan(0.35);
    // Tous ceux qui ont joué sont comptés, et personne d'autre.
    expect(r.load!.map((l) => l.playerId).sort()).toEqual([...r.played].sort());
  });

  it('le match joué sur le noyau spatial compte la même charge que le moteur par temps forts', () => {
    const g = createWorld(77);
    startCareer(g, 35);
    const um = createUserMatch(g)!;
    simulateSpatial(um.match, um.pm);
    const r = resultOf(um.match, um.pm);
    const starters = um.match.teams[um.uf.side].on.filter((id) => !um.match.teams[um.uf.side].sentOff.includes(id) && !(um.match.teams[um.uf.side].entered?.[id]));
    for (const id of starters.slice(1)) {
      const l = r.load!.find((x) => x.playerId === id)!.load;
      expect(l).toBeGreaterThan(0.7);
      expect(l).toBeLessThan(1.5);
    }
  }, LONG);

  it('l’ordinateur fait tourner un titulaire fatigué quand un remplaçant frais le vaut ; le joueur, lui, décide', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    const other = g.clubs.find((c) => c.division === g.clubs[33].division && c.id !== 33)!;
    const squad = availableSquad(g, other.id);
    const best = autoLineup(squad, other.tactic.formation);
    const slots = slotsOf(other.tactic.formation);
    const pm = playerMap(g);
    // Un titulaire de champ dont la doublure est à moins de 5 points de niveau.
    const i = best.findIndex((id, k) => {
      if (k === 0) return false;
      const p = pm.get(id)!;
      return squad.some((q) => !best.includes(q.id) && q.pos === p.pos && levelAt(p, slots[k]) - levelAt(q, slots[k]) < 5);
    });
    expect(i).toBeGreaterThan(0);
    const starter = pm.get(best[i])!;
    expect(teamInit(g, other.id, true).on).toContain(starter.id);
    starter.fresh = 55;
    const rotated = teamInit(g, other.id, true);
    expect(rotated.on).not.toContain(starter.id);
    // Il reste sur la feuille de match, et entrerait avec sa fatigue.
    if (rotated.bench.includes(starter.id)) expect(rotated.fresh?.[starter.id]).toBe(55);
    // Sans fatigue, le « meilleur onze » ne change pas : la rotation ne se déclenche que sur demande.
    expect(autoLineup(squad, other.tactic.formation)).toEqual(best);
    expect(autoLineup(squad, other.tactic.formation, undefined, true)).not.toContain(starter.id);

    // Le club du joueur garde sa composition : c'est à lui de faire tourner.
    const mine = validLineup(g, g.clubs[33]);
    const tiredOne = pm.get(mine[5])!;
    tiredOne.fresh = 40;
    expect(validLineup(g, g.clubs[33])).toEqual(mine);
    expect(tiredOnes(mine.map((id) => pm.get(id)!)).map((p) => p.id)).toEqual([tiredOne.id]);
    expect(fatigueNote(g)).toContain(tiredOne.last);
    expect(fatigueNote(g)).toContain('40 %');
    tiredOne.fresh = 90;
    expect(fatigueNote(g)).toBeNull();
  });

  it('l’adjoint à qui on confie la composition fait souffler les joueurs fatigués', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    if (!canDelegate(g)) addMember(g, 'adjoint', 2);
    expect(canDelegate(g)).toBe(true);
    const club = g.clubs[33];
    const pm = playerMap(g);
    const best = autoLineup(availableSquad(g, 33), club.tactic.formation);
    for (const id of best.slice(1)) pm.get(id)!.fresh = 35;
    const rested = autoLineup(availableSquad(g, 33), club.tactic.formation, undefined, true);
    // Avec dix titulaires à bout de forces, le onze du jour n'est plus le même.
    expect(rested.filter((id) => !best.includes(id)).length).toBeGreaterThan(2);
    g.delegate = { lineup: true };
    assistantPrepare(g);
    expect(club.lineup).toEqual(rested);
    // Il s'en occupe : pas d'alerte pour le joueur.
    expect(fatigueNote(g)).toBeNull();
  });

  it('un match de coupe en semaine laisse moins de temps pour récupérer', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    while (g.round < CUP_AT[0] && g.round < ROUNDS) completeRound(g);
    // completeRound joue le tour de coupe en attente juste avant la journée : on le joue ici à la main pour regarder.
    expect(cupDue(g)).toBe(true);
    const before = new Map(g.players.map((p) => [p.id, freshOf(p)]));
    const apps = new Map(g.players.map((p) => [p.id, p.apps]));
    completeCupRound(g);
    const played = g.players.filter((p) => p.apps > (apps.get(p.id) ?? 0) && p.pos !== 'G');
    expect(played.length).toBeGreaterThan(20);
    let lower = 0;
    for (const p of played) if (freshOf(p) < before.get(p.id)! - 5) lower++;
    // Ceux qui ont joué l'essentiel du match abordent le championnat nettement plus entamés.
    expect(lower).toBeGreaterThan(played.length * 0.6);
    // Ceux qui n'ont pas joué n'ont ni perdu ni gagné : leur semaine de repos est déjà comptée.
    for (const p of g.players) if (p.apps === apps.get(p.id)) expect(freshOf(p)).toBe(before.get(p.id));
    expect(MIDWEEK_REST).toBeLessThan(WEEK_REST);
  });

  it('une saison entière reste jouable : les réguliers tournent autour de 80, et l’intersaison remet tout le monde à neuf', () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    g.board = { trust: 90 };
    while (g.round < ROUNDS) completeRound(g);
    const regulars = g.players.filter((p) => p.clubId >= 0 && p.pos !== 'G' && p.apps >= ROUNDS * 0.8);
    expect(regulars.length).toBeGreaterThan(100);
    const avg = regulars.reduce((s, p) => s + freshOf(p), 0) / regulars.length;
    expect(avg).toBeGreaterThan(74);
    expect(avg).toBeLessThan(90);
    endSeason(g);
    expect(g.players.every((p) => p.fresh === undefined)).toBe(true);
  }, LONG);

  it('le match de démonstration et les matchs sans fraîcheur démarrent à 100', () => {
    const g = createWorld(5);
    const [a, b] = g.clubs.filter((c) => c.division === 0);
    const m = createMatch(9, teamInit(g, a.id, true), teamInit(g, b.id, true));
    expect(Object.values(m.teams[0].energy).every((e) => e === 100)).toBe(true);
    const r = simulate(m, playerMap(g));
    expect(r.load!.length).toBe(r.played.length);
  });
});
