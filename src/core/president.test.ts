import { describe, expect, it } from 'vitest';
import { trustOf } from './board';
import { wageBudget } from './finances';
import { completeRound, startCareer } from './game';
import { userSquad } from './league';
import { moraleOf } from './morale';
import {
  answerMeeting,
  CRISIS_GAP,
  MISSED,
  openBudgetMeeting,
  PLEDGE,
  pledgeAfterMatch,
  pledgesSeasonEnd,
  presidentAfterRound,
  presidentName,
  renewTarget,
} from './president';
import { ovr } from './ratings';
import type { Game } from './types';
import { createWorld } from './world';

const career = (trust = 60): Game => {
  const g = createWorld(777);
  startCareer(g, 33);
  g.unlockAll = true;
  g.board = { trust };
  // Aucun contrat ne finit, sauf ceux qu'un test choisit.
  for (const p of userSquad(g)) p.contract = 3;
  return g;
};
/** Le club du joueur perd ses matchs de championnat des journées `from` à `to` (incluse) ; la journée suivante est à jouer. */
const lose = (g: Game, from: number, to: number): void => {
  const me = g.userClubId;
  for (let r = from; r <= to; r++) {
    const f = g.fixtures[g.clubs[me].division].find((x) => x.round === r && (x.home === me || x.away === me))!;
    [f.hg, f.ag] = f.home === me ? [0, 1] : [1, 0];
  }
  g.round = to + 1;
};

describe('le président', () => {
  it('le propriétaire préside ; sinon un nom tiré pour le club, toujours le même', () => {
    const g = career();
    const name = presidentName(g);
    expect(name).toMatch(/^\S+ \S+/);
    expect(presidentName(g)).toBe(name);
    g.owner = { kind: 'mecene', name: 'Hélène Vasseur', since: 1 };
    expect(presidentName(g)).toBe('Hélène Vasseur');
  });

  it('trois défaites de suite : la réunion de crise ; promettre une victoire, et la tenir', () => {
    const g = career(50);
    lose(g, 0, 1);
    expect(presidentAfterRound(g)).toEqual([]);
    expect(g.meeting ?? null).toBeNull();
    lose(g, 0, 2);
    presidentAfterRound(g);
    expect(g.meeting).toMatchObject({ kind: 'crise', round: 3, text: expect.stringMatching(/^3 défaites de suite/) });
    expect(g.meeting!.answers.map((a) => a.label)).toEqual(['Je vous promets une victoire', "J'ai besoin de temps", 'Les joueurs vont m’entendre']);
    expect(answerMeeting(g, 0)).toBe(true);
    expect(answerMeeting(g, 1)).toBe(false);
    expect(g.pledges).toEqual([expect.objectContaining({ kind: 'win' })]);
    pledgeAfterMatch(g, true);
    expect(trustOf(g)).toBe(50 + PLEDGE.win.kept);
    expect(g.pledges).toEqual([]);
  });

  it('la victoire promise ne vient pas : la confiance chute', () => {
    const g = career(50);
    lose(g, 0, 2);
    presidentAfterRound(g);
    answerMeeting(g, 0);
    pledgeAfterMatch(g, false);
    expect(trustOf(g)).toBe(50 + PLEDGE.win.broken);
  });

  it("« Les joueurs vont m'entendre » : la direction apprécie, le groupe moins", () => {
    const g = career(50);
    lose(g, 0, 2);
    presidentAfterRound(g);
    const p = userSquad(g)[0];
    const before = moraleOf(p);
    answerMeeting(g, 2);
    expect(trustOf(g)).toBe(52);
    expect(moraleOf(p)).toBe(Math.max(0, before - 5));
    expect(g.meeting!.outcome).toBe('Direction +2, moral du groupe −5.');
  });

  it('une réunion sans réponse avant le match : la direction le note', () => {
    const g = career(50);
    lose(g, 0, 2);
    presidentAfterRound(g);
    const notes = presidentAfterRound(g);
    expect(notes[0]).toMatch(/^Tu n'es pas venu à la réunion/);
    expect(trustOf(g)).toBe(50 + MISSED);
    expect(g.meeting ?? null).toBeNull();
  });

  it(`au plus une réunion de crise toutes les ${CRISIS_GAP} journées`, () => {
    const g = career(50);
    lose(g, 0, 2);
    presidentAfterRound(g);
    answerMeeting(g, 1);
    lose(g, 0, 5);
    presidentAfterRound(g);
    expect(g.meeting ?? null).toBeNull();
    lose(g, 0, 8);
    presidentAfterRound(g);
    expect(g.meeting?.kind).toBe('crise');
  });

  it('un des trois meilleurs en fin de contrat : promettre sa prolongation, et la faire', () => {
    const g = career(50);
    const star = [...userSquad(g)].sort((a, b) => ovr(b) - ovr(a))[1];
    star.contract = 1;
    g.round = 1;
    expect(renewTarget(g)).toBeNull();
    g.round = 4;
    presidentAfterRound(g);
    expect(g.meeting).toMatchObject({
      kind: 'prolongation',
      playerId: star.id,
      text: `${star.first} ${star.last} n'a plus qu'un an de contrat. Je ne veux pas le voir partir libre.`,
    });
    answerMeeting(g, 0);
    expect(g.pledges).toEqual([expect.objectContaining({ kind: 'renew', playerId: star.id })]);
    // Une fois par joueur et par saison.
    g.round = 9;
    expect(presidentAfterRound(g)).toEqual([]);
    expect(g.meeting ?? null).toBeNull();
    star.contract = 3;
    g.round = 10;
    expect(presidentAfterRound(g)).toEqual([expect.stringMatching(/^Promesse tenue : .+ a prolongé/)]);
    expect(trustOf(g)).toBe(50 + PLEDGE.renew.kept);
  });

  it('la prolongation promise et pas faite : reprochée en fin de saison', () => {
    const g = career(50);
    const star = [...userSquad(g)].sort((a, b) => ovr(b) - ovr(a))[0];
    star.contract = 1;
    g.round = 4;
    presidentAfterRound(g);
    answerMeeting(g, 0);
    expect(pledgesSeasonEnd(g)).toEqual([expect.stringMatching(/^Promesse non tenue : .+ n'a pas prolongé/)]);
    expect(trustOf(g)).toBe(50 + PLEDGE.renew.broken);
    expect(g.pledges).toEqual([]);
  });

  it('vendu entre-temps : la promesse tombe sans effet', () => {
    const g = career(50);
    const star = [...userSquad(g)].sort((a, b) => ovr(b) - ovr(a))[0];
    star.contract = 1;
    g.round = 4;
    presidentAfterRound(g);
    answerMeeting(g, 0);
    star.clubId = 0;
    expect(pledgesSeasonEnd(g)).toEqual([]);
    expect(trustOf(g)).toBe(50);
  });
});

describe('la réunion du budget', () => {
  it('des comptes sains : demander 10 % de plus, accepté avec la confiance', () => {
    const g = career(70);
    const before = wageBudget(g);
    openBudgetMeeting(g, false);
    expect(g.meeting!.answers.map((a) => a.label)).toEqual(['Demander 10 % de plus', 'Ça me va', 'On fera avec moins']);
    expect(g.meeting!.answers[0].detail).toBe('Il faut 60 de confiance. Oui : budget de salaires +10 %, direction −4. Non : direction −2.');
    answerMeeting(g, 0);
    expect(wageBudget(g)).toBeCloseTo(before * 1.1, 0);
    expect(trustOf(g)).toBe(66);
    expect(g.meeting!.outcome).toMatch(/^Le président accepte\. Budget de salaires \+10 %, direction −4\. Budget : .+ par journée\.$/);
  });

  it('refusé sans la confiance', () => {
    const g = career(50);
    const before = wageBudget(g);
    openBudgetMeeting(g, false);
    answerMeeting(g, 0);
    expect(wageBudget(g)).toBe(before);
    expect(trustOf(g)).toBe(48);
    expect(g.meeting!.outcome).toBe('Le président refuse. Direction −2.');
  });

  it('dans le rouge : défendre le budget sans la confiance, c’est la baisse quand même', () => {
    const g = career(50);
    const before = wageBudget(g);
    openBudgetMeeting(g, true);
    expect(g.meeting!.text).toMatch(/^Les comptes sont dans le rouge/);
    answerMeeting(g, 0);
    expect(wageBudget(g)).toBeCloseTo(before * 0.9, 0);
    expect(trustOf(g)).toBe(48);
  });

  it('la journée la ferme : une réunion du budget laissée sans réponse coûte', () => {
    const g = career(60);
    openBudgetMeeting(g, false);
    completeRound(g);
    expect(g.meeting?.kind).not.toBe('budget');
    expect((g.inbox ?? []).some((m) => /^Tu n'es pas venu à la réunion/.test(m.text))).toBe(true);
  }, 60000);
});
