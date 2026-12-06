import { describe, expect, it } from 'vitest';
import { isDerby } from './derby';
import { FEED_MAX, feedAfterMatch, feedOf, likesText, syncFeed } from './feed';
import { completeRound, startCareer } from './game';
import { squadOf, userFixture, userSquad } from './league';
import { ovr } from './ratings';
import type { Game } from './types';
import { createWorld } from './world';

const career = (): Game => {
  const g = createWorld(777);
  startCareer(g, 33);
  return g;
};
/** Le club du joueur perd ses `n` premiers matchs de championnat. */
const lose = (g: Game, n: number): void => {
  const me = g.userClubId;
  for (let r = 0; r < n; r++) {
    const f = g.fixtures[g.clubs[me].division].find((x) => x.round === r && (x.home === me || x.away === me))!;
    [f.hg, f.ag] = f.home === me ? [0, 1] : [1, 0];
  }
  g.round = n;
};
const noResult = { scorers: [], motm: null, shots: [9, 7] as [number, number], onTarget: [3, 2] as [number, number] };

describe('le fil des supporters après un match', () => {
  it('la journée le nourrit : les ultras avec le score, puis un joueur ou le tacticien', () => {
    const g = career();
    const f = userFixture(g)!.fixture;
    completeRound(g);
    const posts = feedOf(g).reverse();
    expect(posts.length).toBeGreaterThanOrEqual(2);
    expect(posts.length).toBeLessThanOrEqual(3);
    expect(posts[0]).toMatchObject({ who: 'ultras', img: { kind: 'score', home: f.home, away: f.away, hg: f.hg, ag: f.ag } });
    expect(['lucas', 'tactique']).toContain(posts[1].who);
    for (const p of posts) expect(p.likes).toBeGreaterThan(0);
  }, 60000);

  it('un doublé : Lucas et le visage du buteur', () => {
    const g = career();
    const me = g.userClubId;
    const opp = g.clubs.find((c) => c.division === g.clubs[me].division && c.id !== me && !isDerby(g, c.id))!;
    const p = userSquad(g)[0];
    feedAfterMatch(
      g,
      { home: me, away: opp.id, hg: 2, ag: 0 },
      { ...noResult, scorers: [0, 1].map((k) => ({ playerId: p.id, minute: 10 + k, side: 0 as const })) },
    );
    const lucas = feedOf(g).find((x) => x.who === 'lucas')!;
    expect(lucas.text).toMatch(/^DOUBLÉ de /);
    expect(lucas.img).toEqual({ kind: 'player', playerId: p.id, tag: 'Doublé' });
  });

  it('un derby gagné : la banderole de Josette', () => {
    const g = career();
    feedAfterMatch(g, { home: g.userClubId, away: g.rivalId, hg: 1, ag: 0 }, noResult);
    const josette = feedOf(g).find((x) => x.who === 'josette')!;
    expect(josette.img).toMatchObject({ kind: 'banner', text: expect.stringMatching(/EST À NOUS$/) });
    expect(feedOf(g).find((x) => x.who === 'ultras')!.text).toMatch(/^Le derby.* est à nous/);
  });

  it('trois défaites de suite : Gégé râle, banderole à l’appui', () => {
    const g = career();
    const me = g.userClubId;
    g.rivalId = -1;
    const at = (r: number) => g.fixtures[g.clubs[me].division].find((x) => x.round === r && (x.home === me || x.away === me))!;
    // La dernière défaite n'est pas un derby (sa banderole passerait avant).
    let k = 2;
    while (isDerby(g, at(k).home === me ? at(k).away : at(k).home)) k++;
    lose(g, k + 1);
    feedAfterMatch(g, at(k), noResult);
    expect(feedOf(g).find((x) => x.who === 'gege')).toMatchObject({
      text: `${k + 1} défaites de suite. Il est où, le plan de jeu ?`,
      img: { kind: 'banner', text: 'RÉVEILLEZ-VOUS' },
      mood: 'down',
    });
  });

  it('les « j’aime » suivent la division', () => {
    const g = career();
    const me = g.userClubId;
    const opp = g.clubs.find((c) => c.division === g.clubs[me].division && c.id !== me && !isDerby(g, c.id))!;
    feedAfterMatch(g, { home: me, away: opp.id, hg: 1, ag: 0 }, noResult);
    const low = feedOf(g).find((x) => x.who === 'ultras')!.likes;
    g.clubs[me].division = 0;
    g.feed = [];
    feedAfterMatch(g, { home: me, away: opp.id, hg: 1, ag: 0 }, noResult);
    expect(feedOf(g).find((x) => x.who === 'ultras')!.likes).toBeGreaterThan(low * 10);
    expect(likesText(1234)).toBe('1,2 k');
    expect(likesText(87)).toBe('87');
  });

  it(`garde ses ${FEED_MAX} derniers messages`, () => {
    const g = career();
    const me = g.userClubId;
    const opp = g.clubs.find((c) => c.division === g.clubs[me].division && c.id !== me)!;
    for (let r = 0; r < 30; r++) {
      g.round = r;
      feedAfterMatch(g, { home: me, away: opp.id, hg: 1, ag: 1 }, noResult);
    }
    expect(g.feed!.length).toBe(FEED_MAX);
    expect(feedOf(g)[0].id).toBe(Math.max(...g.feed!.map((x) => x.id)));
  });
});

describe('le fil des supporters au mercato', () => {
  it('sans effectif connu, il le retient sans rien publier ; puis chaque départ et chaque arrivée a son annonce', () => {
    const g = career();
    syncFeed(g);
    expect(g.feed ?? []).toEqual([]);
    expect(g.feedRoster!.players.length).toBe(userSquad(g).length);
    // Le meilleur joueur part dans un autre club ; un bon joueur d'ailleurs arrive.
    const star = [...userSquad(g)].sort((a, b) => ovr(b) - ovr(a))[0];
    const other = g.clubs.find((c) => c.id !== g.userClubId && c.division === 0)!;
    star.clubId = other.id;
    const recruit = [...squadOf(g, other.id)].sort((a, b) => ovr(b) - ovr(a))[1];
    recruit.clubId = g.userClubId;
    syncFeed(g);
    const posts = feedOf(g).reverse();
    expect(posts.map((x) => x.who)).toEqual(['mercato', 'ultras', 'mercato', 'gege']);
    expect(posts[0]).toMatchObject({ text: expect.stringMatching(new RegExp(`^OFFICIEL : ${recruit.first} ${recruit.last} \\(.+, \\d+ ans\\) rejoint`)) });
    expect(posts[0].img).toEqual({ kind: 'official', playerId: recruit.id, arrival: true, club: g.userClubId });
    expect(posts[2].text).toBe(`OFFICIEL : ${star.first} ${star.last} quitte le club pour ${other.name}.`);
    expect(posts[3].text).toMatch(/^Vendre .+ \? Bravo la direction…$/);
    // Rien de neuf : rien de publié.
    syncFeed(g);
    expect(g.feed!.length).toBe(4);
  });

  it('un nouveau club : de nouveaux supporters, le fil repart de zéro', () => {
    const g = career();
    syncFeed(g);
    userSquad(g)[0].clubId = 0;
    syncFeed(g);
    expect(g.feed!.length).toBeGreaterThan(0);
    g.userClubId = 1;
    syncFeed(g);
    expect(g.feed).toEqual([]);
    expect(g.feedRoster!.clubId).toBe(1);
  });
});
