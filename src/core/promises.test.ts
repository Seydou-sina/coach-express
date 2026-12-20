import { describe, expect, it } from 'vitest';
import { cadresOf, cohesionOf } from './dressing';
import { completeRound, startCareer } from './game';
import { userSquad, validLineup } from './league';
import { moraleOf, promiseTime } from './morale';
import {
  BROKEN_COHESION,
  BROKEN_MORALE,
  BROKEN_SALE,
  KEPT_COHESION,
  KEPT_MORALE,
  promiseStarter,
  promisesAfterMatch,
  promisesOf,
  promiseView,
  starterRefusal,
  XI_MORALE,
} from './promises';
import type { Game, Player } from './types';
import { valueOf } from './values';
import { createWorld, ROUNDS } from './world';

const career = (): Game => {
  const g = createWorld(777);
  startCareer(g, 33);
  return g;
};
/** Un remplaçant du club (hors cadres), en pleine forme. */
const sub = (g: Game): Player => {
  const cadres = new Set(cadresOf(g).map((c) => c.p.id));
  const p = userSquad(g).filter((x) => !cadres.has(x.id))[0];
  delete p.out;
  delete p.banned;
  p.morale = 50;
  return p;
};
/** Joue `n` matchs de championnat (sans les jouer vraiment) : titulaire ou non. */
const games = (g: Game, p: Player, starts: boolean[]): string[] =>
  starts.flatMap((s) => {
    const notes = promisesAfterMatch(g, new Set(s ? [p.id] : []));
    g.round++;
    return notes;
  });

describe('la promesse d’une place de titulaire', () => {
  it('4 matchs sur les 6 prochains ; il est ravi, et ne réclame plus rien', () => {
    const g = career();
    const p = sub(g);
    p.wantsTime = true;
    expect(promiseStarter(g, p.id)).toBe(true);
    expect(p.promiseXi).toEqual({ need: 4, games: 6, log: [] });
    expect(moraleOf(p)).toBe(50 + XI_MORALE);
    expect(p.wantsTime).toBeUndefined();
    expect(starterRefusal(g, p)).toMatch(/déjà/);
    expect(promiseTime(g, p.id)).toBe(false);
    expect(promiseStarter(g, p.id)).toBe(false);
  });

  it('tenue dès la 4e titularisation : moral en hausse', () => {
    const g = career();
    const p = sub(g);
    promiseStarter(g, p.id);
    const notes = games(g, p, [true, false, true, true, true]);
    expect(notes.join(' ')).toMatch(/^Promesse tenue : .+ a été titulaire 4 fois sur 5\./);
    expect(p.promiseXi).toBeUndefined();
    expect(moraleOf(p)).toBe(50 + XI_MORALE + KEPT_MORALE);
  });

  it('rompue dès qu’elle devient impossible : il part aussitôt, vendu à 80 % de sa valeur, même hors mercato', () => {
    const g = career();
    const p = sub(g);
    promiseStarter(g, p.id);
    games(g, p, [false, true]);
    expect(promiseView(g, p)).toMatchObject({ kind: 'xi', done: 1, need: 4, left: 4, danger: false });
    // Plus de marge : il doit être titulaire aux trois derniers matchs.
    expect(games(g, p, [false])).toEqual([]);
    expect(promiseView(g, p)).toMatchObject({ done: 1, left: 3, danger: true });
    g.round = 5;
    const cash = g.cash;
    const price = Math.round(valueOf(p) * BROKEN_SALE);
    const notes = games(g, p, [false]);
    expect(notes.join(' ')).toMatch(/^Promesse non tenue : .+ \(titulaire 1 fois sur 4, 4 promises\) exige son départ\. .+ l’achète \d/);
    expect(userSquad(g).some((x) => x.id === p.id)).toBe(false);
    const now = g.players.find((x) => x.id === p.id)!;
    expect(now.clubId).not.toBe(g.userClubId);
    expect(notes[0]).toContain(g.clubs[now.clubId].name);
    expect(g.cash).toBeCloseTo(cash + price, 5);
  });

  it('si aucun club ne peut l’acheter, il reste et demande son transfert ; trahi, il ne croit plus aux promesses', () => {
    const g = career();
    const p = sub(g);
    for (const c of g.clubs) if (c.id !== g.userClubId) c.cash = 0;
    promiseStarter(g, p.id);
    const notes = games(g, p, [false, false, false]);
    expect(notes.join(' ')).toMatch(/^Promesse non tenue : .+ \(titulaire 0 fois sur 3, 4 promises\) demande son transfert\.$/);
    expect(p.wantsOut).toBe(true);
    expect(p.betrayed).toBeDefined();
    expect(moraleOf(p)).toBe(50 + XI_MORALE + BROKEN_MORALE);
    // Trahi, il ne croit plus aux promesses.
    expect(starterRefusal(g, p)).toMatch(/ne croit plus/);
    expect(promiseTime(g, p.id)).toBe(false);
  });

  it('un match où il est blessé ne compte pas', () => {
    const g = career();
    const p = sub(g);
    promiseStarter(g, p.id);
    p.out = 2;
    games(g, p, [false, false, false]);
    expect(p.promiseXi?.log).toEqual([]);
    delete p.out;
    games(g, p, [false]);
    expect(p.promiseXi?.log).toEqual([false]);
  });

  it('envers un cadre, le vestiaire le voit : la cohésion baisse si elle est rompue, monte si elle est tenue', () => {
    const g = career();
    const [a, b] = cadresOf(g).map((c) => c.p);
    for (const p of [a, b]) {
      delete p.out;
      promiseStarter(g, p.id);
    }
    const before = cohesionOf(g);
    for (let i = 0; i < 4; i++) {
      promisesAfterMatch(g, new Set([a.id]));
      g.round++;
    }
    expect(cohesionOf(g)).toBe(before + BROKEN_COHESION + KEPT_COHESION);
    // Le cadre trahi est parti ; l'autre reste, ravi.
    expect(userSquad(g).some((x) => x.id === b.id)).toBe(false);
    expect(userSquad(g).some((x) => x.id === a.id)).toBe(true);
    expect(a.wantsOut).toBeUndefined();
  });

  it('pas de promesse de titulaire à deux journées de la fin ; en fin de saison, 2 matchs sur les 3 derniers', () => {
    const g = career();
    const p = sub(g);
    g.round = ROUNDS - 2;
    expect(starterRefusal(g, p)).toMatch(/Trop tard/);
    g.round = ROUNDS - 3;
    expect(promiseStarter(g, p.id)).toBe(true);
    expect(p.promiseXi).toMatchObject({ need: 2, games: 3 });
  });

  it('la journée la suit : un titulaire de la composition compte un match de plus', () => {
    const g = career();
    const club = g.clubs[g.userClubId];
    const p = userSquad(g).find((x) => validLineup(g, club).includes(x.id))!;
    promiseStarter(g, p.id);
    completeRound(g);
    expect(p.promiseXi?.log).toEqual([true]);
  }, 60000);
});

describe('la promesse de temps de jeu', () => {
  it('tenue dès qu’il a joué ses matchs, rompue dès qu’il ne peut plus les jouer', () => {
    const g = career();
    const [p, q] = [sub(g), userSquad(g).filter((x) => !cadresOf(g).some((c) => c.p.id === x.id))[1]];
    g.round = 10;
    p.apps = 2;
    q.apps = 2;
    promiseTime(g, p.id);
    promiseTime(g, q.id);
    expect(p.promise).toEqual({ season: g.season, apps: 2 + 4, from: 2 });
    expect(promisesOf(g).map((v) => v.p.id)).toEqual(expect.arrayContaining([p.id, q.id]));
    p.apps = 6;
    q.apps = 2;
    g.round = 14;
    const notes = promisesAfterMatch(g, new Set());
    expect(notes.find((n) => n.includes(p.last))).toMatch(/^Promesse tenue : .+ a eu son temps de jeu\./);
    // 2 matchs + les 3 journées qui restent après celle-ci : il ne peut plus arriver à 6.
    expect(notes.find((n) => n.includes(q.last))).toMatch(/^Promesse non tenue : .+ \(2 matchs sur 6 promis\) exige son départ\./);
    expect(userSquad(g).some((x) => x.id === q.id)).toBe(false);
  });
});
