// L'éditeur : renommer, le bac à sable et sa marque, les noms des divisions, et les mondes à partager.

import { describe, expect, it } from 'vitest';
import { spotOf } from './attributes';
import { divisionCode, divisionName, leagueName, moveHome } from './countries';
import { budgetEditRefusal, budgetsOf, CASH_MAX, changesPlay, editBudgets, editPlayer, playerEditOf, playerEditRefusal, renameLeagues, WAGES_MAX } from './editor';
import { budgetRefusal, wageBudget } from './finances';
import { completeRound, startCareer } from './game';
import { squadOf, standings } from './league';
import { identityOf, identityRefusal, setIdentity } from './identity';
import { ovr } from './ratings';
import type { Game } from './types';
import { CLUBS_PER_DIV, createWorld, DIVISIONS } from './world';
import { readWorldFile, toWorldFile, worldGame, worldOf, WorldError, type WorldData } from './worldFile';

const world = (seed = 4242): Game => createWorld(seed, 'fr', { abroad: true });
const career = (seed = 4243): Game => {
  const g = world(seed);
  startCareer(g, 33);
  return g;
};

describe('renommer', () => {
  it('un joueur change de nom sans que le jeu change, ni que la carrière soit marquée', () => {
    const g = career();
    const p = squadOf(g, 34)[0];
    const edit = { ...playerEditOf(p), first: '  Jean-Pierre ', last: "D'Arnaud" };
    expect(changesPlay(p, edit)).toBe(false);
    expect(editPlayer(g, p.id, edit)).toBe(true);
    expect(p.first).toBe('Jean-Pierre');
    expect(p.last).toBe("D'Arnaud");
    expect(g.edited).toBeUndefined();
  });

  it('un nom vide ou fait de chiffres est refusé', () => {
    const g = career();
    const p = g.players[0];
    expect(playerEditRefusal(g, p.id, { ...playerEditOf(p), first: '' })).toMatch(/prénom/);
    expect(playerEditRefusal(g, p.id, { ...playerEditOf(p), last: '1234' })).toMatch(/nom/);
  });

  it('un club étranger peut prendre l’abréviation d’un club du pays du joueur, pas celle d’un club de son pays', () => {
    const g = world();
    const spanish = g.clubs.find((c) => c.division === divisionCode(1, 2))!;
    const otherSpanish = g.clubs.find((c) => c.division === divisionCode(1, 0))!;
    // Un club français dont l’abréviation n’existe pas en Espagne.
    const french = g.clubs.find((c) => c.division < DIVISIONS && !g.clubs.some((s) => s.division >= 10 && s.division < 20 && s.short === c.short))!;
    expect(identityRefusal(g, spanish.id, { ...identityOf(spanish), short: french.short })).toBeNull();
    expect(identityRefusal(g, spanish.id, { ...identityOf(spanish), short: otherSpanish.short })).toMatch(/abréviation/);
    // Avant la carrière, rien n'arrive dans la boîte de réception.
    expect(setIdentity(g, spanish.id, { ...identityOf(spanish), name: 'Real Nuevo Mundo' })).toBe(true);
    expect(g.clubs[spanish.id].name).toBe('Real Nuevo Mundo');
  });
});

describe('le bac à sable', () => {
  it('pendant une carrière, la première retouche la marque « monde modifié », une fois pour toutes', () => {
    const g = career();
    g.round = 3;
    const p = squadOf(g, g.userClubId)[0];
    expect(editPlayer(g, p.id, { ...playerEditOf(p), att: 99, pot: 99 })).toBe(true);
    expect(p.att).toBe(99);
    expect(g.edited).toEqual({ season: 1, round: 3 });
    g.round = 5;
    editPlayer(g, p.id, { ...playerEditOf(p), age: 20 });
    expect(g.edited).toEqual({ season: 1, round: 3 });
  });

  it('avant la carrière, le monde de départ se retouche sans marque', () => {
    const g = world();
    const p = g.players[0];
    expect(editPlayer(g, p.id, { ...playerEditOf(p), def: 90, pot: 99 })).toBe(true);
    expect(g.edited).toBeUndefined();
  });

  it('changer de poste change de ligne ; la composition du club est refaite', () => {
    const g = career();
    const club = g.clubs[g.userClubId];
    club.lineup = squadOf(g, club.id).slice(0, 11).map((p) => p.id);
    const p = squadOf(g, club.id).find((x) => x.pos === 'D' && club.lineup.includes(x.id))!;
    const edit = { ...playerEditOf(p), spot: 'BU' as const, pot: 99 };
    expect(editPlayer(g, p.id, edit)).toBe(true);
    expect(p.pos).toBe('A');
    expect(spotOf(p)).toBe('BU');
    expect(club.lineup).toEqual([]);
  });

  it('le potentiel ne descend pas sous le niveau du joueur ; les notes restent entre 5 et 99', () => {
    const g = career();
    const p = squadOf(g, g.userClubId)[0];
    expect(playerEditRefusal(g, p.id, { ...playerEditOf(p), pot: ovr(p) - 1 })).toMatch(/potentiel/);
    expect(playerEditRefusal(g, p.id, { ...playerEditOf(p), men: 100 })).toMatch(/notes/);
    expect(playerEditRefusal(g, p.id, { ...playerEditOf(p), age: 14 })).toMatch(/âge/);
  });
});

describe('les noms des divisions', () => {
  it('ils remplacent « Division n » partout, pays par pays, et suivent leur pays', () => {
    const g = world();
    expect(renameLeagues(g, 'es', ['Primera Inventada', '', 'Tercera', ''])).toBe(true);
    expect(leagueName(g, divisionCode(1, 0))).toBe('Primera Inventada');
    expect(leagueName(g, divisionCode(1, 1))).toBe('Division 2');
    expect(divisionName(g, divisionCode(1, 2))).toBe('Tercera · Espagne');
    expect(leagueName(g, 0)).toBe('Division 1');
    // L'Espagne devient le pays du joueur : ses noms la suivent.
    moveHome(g, 1);
    expect(leagueName(g, 0)).toBe('Primera Inventada');
    expect(divisionName(g, 2)).toBe('Tercera');
  });

  it('deux divisions d’un pays ne portent pas le même nom ; tout vider rend les noms d’origine', () => {
    const g = world();
    expect(renameLeagues(g, 'fr', ['Élite', 'Élite', '', ''])).toBe(false);
    expect(renameLeagues(g, 'fr', ['Division 2', '', '', ''])).toBe(false);
    expect(renameLeagues(g, 'fr', ['Élite', '', '', ''])).toBe(true);
    expect(renameLeagues(g, 'fr', ['', '', '', ''])).toBe(true);
    expect(g.leagueNames).toBeUndefined();
  });
});

describe('les mondes à partager', () => {
  const roundTrip = (g: Game): Game => worldGame(readWorldFile(JSON.stringify(toWorldFile(worldOf(g)))));

  it('un monde retouché fait l’aller-retour par un fichier : clubs, joueurs, notes et noms des divisions', () => {
    const g = world(77);
    const p = g.players[5];
    editPlayer(g, p.id, { ...playerEditOf(p), first: 'Zinédine', att: 97, pot: 99 });
    setIdentity(g, 3, { ...identityOf(g.clubs[3]), name: 'Olympique Lumière', colors: ['#ffffff', '#1d428a'] });
    renameLeagues(g, 'fr', ['Ligue des Étoiles', '', '', '']);
    const h = roundTrip(g);
    expect(h.userClubId).toBe(-1);
    expect(h.custom).toBe(true);
    expect(h.clubs).toHaveLength(160);
    expect(h.clubs[3].name).toBe('Olympique Lumière');
    expect(h.clubs[3].colors).toEqual(['#ffffff', '#1d428a']);
    const q = h.players.find((x) => x.id === p.id)!;
    expect(q.first).toBe('Zinédine');
    expect(q.att).toBe(97);
    expect(spotOf(q)).toBe(spotOf(p));
    expect(leagueName(h, 0)).toBe('Ligue des Étoiles');
    expect(h.players).toHaveLength(g.players.length);
    // Chaque division a son calendrier complet.
    for (let d = 0; d < DIVISIONS; d++) expect(h.fixtures[d]).toHaveLength((CLUBS_PER_DIV * (CLUBS_PER_DIV - 1)));
    expect(h.nextPlayerId).toBeGreaterThan(Math.max(...h.players.filter((x) => x.id < 10_000_000).map((x) => x.id)));
  });

  it('exporté en cours de carrière, c’est le monde du moment ; relu, il redevient un monde neuf où l’on peut jouer', () => {
    const g = career(78);
    for (let k = 0; k < 4; k++) completeRound(g);
    const me = g.clubs[g.userClubId].name;
    const h = roundTrip(g);
    expect(h.season).toBe(1);
    expect(h.round).toBe(0);
    expect(h.clubs.find((c) => c.name === me)).toBeDefined();
    expect(h.players.every((p) => p.goals === 0 && p.apps === 0 && p.contract === undefined)).toBe(true);
    startCareer(h, h.clubs.find((c) => c.name === me)!.id);
    completeRound(h);
    expect(standings(h, 0).every((r) => r.p === 1)).toBe(true);
    expect(standings(h, divisionCode(2, 3)).every((r) => r.p === 1)).toBe(true);
  });

  it('une carrière dans un autre pays exporte ce pays en premier', () => {
    const g = world(79);
    moveHome(g, 2);
    const w = worldOf(g);
    expect(w.countries[0]).toBe('it');
    const h = worldGame(w);
    expect(h.clubs.filter((c) => c.division < DIVISIONS).every((c) => !c.country)).toBe(true);
    expect(h.clubs[0].name).toBe(g.clubs.find((c) => c.division === 0)!.name);
  });

  it('un fichier qui n’est pas un monde, ou un monde abîmé, est refusé avec une raison', () => {
    const base = worldOf(world(80));
    const read = (w: unknown): string => {
      try {
        readWorldFile(JSON.stringify({ app: 'coach-express-monde', version: 1, exportedAt: '', world: w }));
        return '';
      } catch (e) {
        expect(e).toBeInstanceOf(WorldError);
        return (e as Error).message;
      }
    };
    expect(() => readWorldFile('pas du json')).toThrow(WorldError);
    expect(() => readWorldFile(JSON.stringify({ app: 'coach-express', version: 16, state: {} }))).toThrow(/sauvegarde/);
    expect(() => readWorldFile(JSON.stringify({ ...toWorldFile(base), version: 99 }))).toThrow(/plus récente/);
    expect(read({ ...base, clubs: base.clubs.slice(1) })).toMatch(/160 clubs/);
    const noKeeper: WorldData = { ...base, players: base.players.filter((p) => !(p.club === 7 && p.spot === 'GB')) };
    expect(read(noKeeper)).toMatch(/gardien/);
    const twins: WorldData = { ...base, players: base.players.map((p, i) => (i === 1 ? { ...p, id: base.players[0].id } : p)) };
    expect(read(twins)).toMatch(/identifiant/);
    const shuffled: WorldData = { ...base, clubs: base.clubs.map((c, i) => (i === 0 ? { ...c, division: 1 } : c)) };
    expect(read(shuffled)).toMatch(/division/);
    expect(read({ ...base, countries: ['fr', 'fr', 'it', 'de'] })).toMatch(/pays/);
    expect(read(base)).toBe('');
  });
});

describe('les budgets du club', () => {
  it('se retouchent pendant une carrière : caisse, budget de salaires, et la carrière est marquée', () => {
    const g = career();
    expect(budgetsOf(g, g.userClubId)).toEqual({ cash: g.cash, wages: wageBudget(g) });
    expect(editBudgets(g, g.userClubId, { cash: 1234.56, wages: 42 })).toBe(true);
    expect(g.cash).toBe(1234.6);
    expect(wageBudget(g)).toBe(42);
    expect(g.edited).toEqual({ season: g.season, round: g.round });
    // La caisse d'un club de l'ordinateur aussi ; elle n'a pas de budget de salaires.
    const other = g.clubs.find((c) => c.id !== g.userClubId && c.cash !== undefined)!;
    expect(budgetsOf(g, other.id)).toEqual({ cash: other.cash });
    expect(editBudgets(g, other.id, { cash: 5000 })).toBe(true);
    expect(other.cash).toBe(5000);
  });

  it('ne marque rien si rien ne change, et refuse les montants impossibles', () => {
    const g = career();
    const now = budgetsOf(g, g.userClubId)!;
    expect(editBudgets(g, g.userClubId, now)).toBe(true);
    expect(g.edited).toBeUndefined();
    expect(budgetEditRefusal(g, g.userClubId, { cash: -1, wages: 10 })).toMatch(/caisse/);
    expect(budgetEditRefusal(g, g.userClubId, { cash: 10, wages: 0 })).toMatch(/salaires/);
    expect(budgetEditRefusal(g, g.userClubId, { cash: CASH_MAX + 1, wages: 10 })).toMatch(/caisse/);
    expect(editBudgets(g, g.userClubId, { cash: 10, wages: WAGES_MAX + 1 })).toBe(false);
    expect(g.edited).toBeUndefined();
  });

  it('n’existent pas avant la carrière (les caisses se fixent au début)', () => {
    const g = world();
    expect(budgetsOf(g, 0)).toBeNull();
    expect(editBudgets(g, 0, { cash: 10 })).toBe(false);
  });

  it('le budget de salaires retouché tient jusqu’à la fin de la saison', () => {
    const g = career();
    editBudgets(g, g.userClubId, { cash: g.cash, wages: 3 });
    expect(budgetRefusal(g, 50)).toMatch(/Budget de salaires dépassé/);
    g.season++;
    expect(wageBudget(g)).not.toBe(3);
  });
});
