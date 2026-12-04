import { describe, expect, it } from 'vitest';
import { completeRound, endSeason, startCareer } from './game';
import { kindOf } from './inbox';
import { squadOf } from './league';
import type { MatchResult } from './match';
import { challengeNote, currentPeriod, drawPeriod, ensurePeriod, PERIOD_ROUNDS, periodAfterMatch, periodOf } from './period';
import type { Game, PeriodChallenge, PeriodChallengeKind } from './types';
import { scale } from './values';
import { createWorld, ROUNDS } from './world';

const ME = 36;
const fresh = (): Game => {
  const g = createWorld(909);
  startCareer(g, ME);
  return g;
};

/** Un match du club, à domicile ou non : le score, la possession, et qui a marqué (le buteur et les minutes). */
function play(g: Game, opts: { mine: number; theirs: number; opp?: number; away?: boolean; possession?: number; scorer?: number; minutes?: number[] }) {
  const opp = opts.opp ?? g.clubs.find((c) => c.division === g.clubs[ME].division && c.id !== ME && c.id !== g.rivalId)!.id;
  const side = opts.away ? 1 : 0;
  const f = opts.away ? { home: opp, away: ME } : { home: ME, away: opp };
  const scorer = opts.scorer ?? squadOf(g, ME).find((p) => p.pos === 'A')!.id;
  const other = squadOf(g, opp)[0].id;
  const minutes = opts.minutes ?? Array.from({ length: opts.mine }, (_, i) => 10 + i);
  const r: MatchResult = {
    hg: opts.away ? opts.theirs : opts.mine,
    ag: opts.away ? opts.mine : opts.theirs,
    played: squadOf(g, ME).slice(0, 11).map((p) => p.id),
    shots: [0, 0],
    onTarget: [0, 0],
    possession: side === 0 ? (opts.possession ?? 0.4) : 1 - (opts.possession ?? 0.4),
    pens: null,
    scorers: [
      ...minutes.map((minute) => ({ playerId: scorer, minute, side: side as 0 | 1 })),
      ...Array.from({ length: opts.theirs }, (_, i) => ({ playerId: other, minute: 50 + i, side: (1 - side) as 0 | 1 })),
    ],
  };
  periodAfterMatch(g, f, r);
}

/** Remplace les défis de la période par ceux qu'on veut tester. */
function setChallenges(g: Game, kinds: [PeriodChallengeKind, number, number?][]): PeriodChallenge[] {
  const p = currentPeriod(g)!;
  p.challenges = kinds.map(([kind, target, clubId]) => ({ kind, level: 1, text: kind, target, count: 0, reward: 10, state: 'open', clubId }));
  p.bonus = 20;
  return p.challenges;
}

describe('les défis de la période', () => {
  it('ouvre la saison sur la rentrée : trois défis, un de chaque niveau, et un message', () => {
    const g = fresh();
    const p = currentPeriod(g)!;
    expect(p.index).toBe(0);
    expect(p.event).toBe('rentree');
    expect(p.challenges.map((c) => c.level)).toEqual([1, 2, 3]);
    // Les primes grandissent avec le niveau du défi et suivent la division.
    const [a, b, c] = p.challenges.map((x) => x.reward);
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
    expect(a).toBeCloseTo(1.5 * scale(g), 0);
    const news = g.inbox!.find((m) => m.text.startsWith('Journées 1 à 3 : La rentrée'))!;
    expect(kindOf(news)).toBe('competitions');
  });

  it('fait du derby le grand défi de sa période', () => {
    const g = fresh();
    const div = g.clubs[ME].division;
    const derby = g.fixtures[div].find((f) => (f.home === ME && f.away === g.rivalId) || (f.away === ME && f.home === g.rivalId))!;
    const index = periodOf(derby.round);
    g.round = index * PERIOD_ROUNDS;
    const p = drawPeriod(g, index);
    const big = p.challenges.find((c) => c.level === 3)!;
    expect(big.kind).toBe('derby');
    expect(big.clubId).toBe(g.rivalId);
    // Hors de la rentrée, de Noël et du sprint final, la période devient la semaine du derby.
    if (![0, 2, 5].includes(index)) expect(p.event).toBe('derby');
    // Le même tirage pour la même partie.
    expect(drawPeriod(g, index)).toEqual(p);
  });

  it('paie chaque défi réussi, puis la prime des trois, et débloque le trophée', () => {
    const g = fresh();
    setChallenges(g, [['clean_sheet', 1], ['score3', 1], ['possession', 1]]);
    const cash = g.cash;
    play(g, { mine: 3, theirs: 0, possession: 0.6 });
    const p = currentPeriod(g)!;
    expect(p.challenges.every((c) => c.state === 'done')).toBe(true);
    expect(p.perfect).toBe(true);
    expect(g.cash).toBeCloseTo(cash + 3 * 10 + 20, 5);
    expect(g.records.challengesDone).toBe(3);
    expect(g.records.perfectPeriods).toBe(1);
    expect(g.badges).toContain('period_perfect');
  });

  it('compte ce qui se cumule, et fait échouer ce qui ne se rattrape pas', () => {
    const g = fresh();
    const [goals, unbeaten, wins] = setChallenges(g, [['goals', 3], ['unbeaten', 3], ['two_wins', 2]]);
    play(g, { mine: 2, theirs: 1 });
    expect(goals.count).toBe(2);
    expect(wins.count).toBe(1);
    expect(challengeNote(g, goals)).toBe('2 buts sur 3');
    play(g, { mine: 1, theirs: 2 });
    expect(goals.state).toBe('done');
    expect(unbeaten.state).toBe('failed');
    expect(challengeNote(g, unbeaten)).toBe('Manqué');
    expect(wins.state).toBe('open');
  });

  it('juge le derby et le club mieux classé sur leur match, et seulement celui-là', () => {
    const g = fresh();
    const other = g.clubs.find((c) => c.division === g.clubs[ME].division && c.id !== ME && c.id !== g.rivalId)!.id;
    const [derby] = setChallenges(g, [['derby', 1, g.rivalId]]);
    play(g, { mine: 4, theirs: 0, opp: other });
    expect(derby.state).toBe('open');
    play(g, { mine: 1, theirs: 1, opp: g.rivalId, away: true });
    expect(derby.state).toBe('failed');
  });

  it('reconnaît un jeune buteur, un but tardif et une victoire à l’extérieur', () => {
    const g = fresh();
    const young = squadOf(g, ME).find((p) => p.pos !== 'G')!;
    young.age = 19;
    const [y, late, away, home] = setChallenges(g, [['young_scorer', 1], ['late_goal', 1], ['away_win', 1], ['home_win', 1]]);
    play(g, { mine: 1, theirs: 0, away: true, scorer: young.id, minutes: [88] });
    expect([y.state, late.state, away.state, home.state]).toEqual(['done', 'done', 'done', 'open']);
  });

  it('ferme la période à sa dernière journée, puis en tire une nouvelle', () => {
    const g = fresh();
    for (let k = 0; k < PERIOD_ROUNDS; k++) completeRound(g);
    expect(g.round).toBe(PERIOD_ROUNDS);
    const prev = g.inbox!.find((m) => m.text.startsWith('Fin de la période « La rentrée »'));
    expect(prev).toBeDefined();
    const p = currentPeriod(g)!;
    expect(p.index).toBe(1);
    expect(p.challenges.every((c) => c.state === 'open')).toBe(true);
  });

  it('donne ses défis à une partie d’avant, et repart à la rentrée à chaque saison', () => {
    const g = fresh();
    delete g.period;
    expect(currentPeriod(g)).toBeNull();
    completeRound(g);
    expect(currentPeriod(g)?.index).toBe(0);
    while (g.round < ROUNDS) completeRound(g);
    expect(currentPeriod(g)).toBeNull();
    endSeason(g);
    const p = currentPeriod(g)!;
    expect([p.season, p.index, p.event]).toEqual([g.season, 0, 'rentree']);
    // Rien ne bouge si la période est déjà là.
    ensurePeriod(g);
    expect(currentPeriod(g)).toBe(p);
  });

  it('donne un quart de recette en plus pendant la fièvre du stade', () => {
    const g = fresh();
    setChallenges(g, []);
    currentPeriod(g)!.event = 'stade';
    const cash = g.cash;
    play(g, { mine: 1, theirs: 0 });
    expect(g.cash).toBeGreaterThan(cash);
    expect(g.inbox!.some((m) => m.text.startsWith('La fièvre du stade'))).toBe(true);
  });
});
