// Le rythme de la saison : six périodes de trois journées de championnat. Chacune a son thème (la rentrée, la semaine
// du derby, le choc de Noël, le sprint final…) et trois défis, un facile, un moyen et un difficile, chacun avec sa
// prime ; les trois réussis, une prime de plus et les supporters en fête. Tout suit le temps du jeu : une période dure
// trois matchs, qu'on les joue en une soirée ou en un mois, et rien ne se perd quand on ne joue pas.

import { grantBadges, WINTER_ROUND } from './hooks';
import { tell } from './inbox';
import { clubLevel, standings, userSquad } from './league';
import type { MatchResult } from './match';
import { hashSeed, makeRng, pick, shuffle, type Rng } from './rng';
import { gateFactor } from './stadium';
import type { Fixture, Game, Period, PeriodChallenge, PeriodChallengeKind, PeriodEventKind } from './types';
import { round1 } from './util';
import { fanFactor, fmtMoney, scale, ticketIncome } from './values';
import { ROUNDS } from './world';

export const PERIOD_ROUNDS = 3;
export const PERIODS = ROUNDS / PERIOD_ROUNDS;
/** La période d'une journée (comptée à partir de 0). */
export const periodOf = (round: number): number => Math.floor(round / PERIOD_ROUNDS);
/** Les journées d'une période, numérotées à partir de 1 comme à l'écran. */
export const periodSpan = (index: number): [number, number] => [index * PERIOD_ROUNDS + 1, (index + 1) * PERIOD_ROUNDS];

const YOUNG = 21;
/** Avoir le ballon plus souvent que l'adversaire. */
const POSSESSION = 0.5;
const LATE = 75;
const GOALS = 3;
/** La prime de chaque niveau de défi, et celle des trois réussis, en multiples de l'échelle de la division. */
const LEVEL_PRIZE = [0, 1.5, 2.5, 4] as const;
const BONUS = 3;
/** Les supporters : un peu pour chaque défi, davantage pour les trois. */
const FANS_DONE = 1;
const FANS_PERFECT = 2;
/** Les trophées des défis (voir BADGES dans hooks.ts). */
export const PERIOD_BADGE_COUNT = 25;

export interface PeriodEvent {
  title: string;
  text: string;
  /** Les primes des défis (et celle des trois réussis) sont multipliées d'autant. */
  mult: number;
}

export const PERIOD_EVENTS: Record<PeriodEventKind, PeriodEvent> = {
  rentree: { title: 'La rentrée', text: "Le public découvre l'équipe : chaque victoire fait monter les supporters un peu plus.", mult: 1 },
  derby: { title: 'La semaine du derby', text: 'Le derby est le grand défi de la période, et toutes les primes sont augmentées de moitié.', mult: 1.5 },
  stade: { title: 'La fièvre du stade', text: 'Chaque victoire à domicile rapporte un quart de recette en plus.', mult: 1 },
  jeunes: { title: 'La vitrine des jeunes', text: "Chaque but d'un joueur de 21 ans ou moins fait monter les supporters, et les primes sont augmentées d'un quart.", mult: 1.25 },
  gros: { title: 'Les gros morceaux', text: "Battre un club mieux classé est le grand défi, et les primes sont augmentées d'un quart.", mult: 1.25 },
  noel: { title: 'Le choc de Noël', text: "Le dernier match avant la trêve est un défi à part, et les primes sont augmentées d'un quart.", mult: 1.25 },
  sprint: { title: 'Le sprint final', text: 'Tout se joue maintenant : toutes les primes sont augmentées de moitié.', mult: 1.5 },
};

/** Les défis qu'on peut tirer à chaque niveau (le derby et le choc de Noël viennent du calendrier, pas du tirage). */
const POOL: Record<1 | 2 | 3, PeriodChallengeKind[]> = {
  1: ['first_goal', 'clean_sheet', 'goals', 'possession'],
  2: ['home_win', 'away_win', 'late_goal', 'young_scorer', 'score3'],
  3: ['two_wins', 'unbeaten', 'brace', 'big_win', 'giant'],
};

/** Ce que le calendrier de la période permet. */
interface Ctx {
  g: Game;
  /** Les matchs de championnat du club qui restent à jouer dans la période. */
  left: Fixture[];
  rival?: Fixture;
  xmas?: Fixture;
  /** Le mieux classé des adversaires de la période, s'il est devant (avant la première journée : sur le papier). */
  giant: { clubId: number; rank: number; paper: boolean } | null;
  young: boolean;
}

const opponent = (g: Game, f: { home: number; away: number }): number => (f.home === g.userClubId ? f.away : f.home);

function context(g: Game, index: number): Ctx {
  const me = g.userClubId;
  const div = g.clubs[me].division;
  const from = Math.max(g.round, index * PERIOD_ROUNDS);
  const left = (g.fixtures[div] ?? []).filter((f) => f.round >= from && f.round < (index + 1) * PERIOD_ROUNDS && (f.home === me || f.away === me));
  const rival = g.rivalId >= 0 ? left.find((f) => opponent(g, f) === g.rivalId) : undefined;
  const xmas = left.find((f) => f.round === WINTER_ROUND);
  // Le club le mieux classé de la période, s'il est devant (au classement, ou sur le papier avant la première journée).
  const order = g.round > 0
    ? standings(g, div).map((r) => r.clubId)
    : g.clubs.filter((c) => c.division === div).map((c) => c.id).sort((a, b) => clubLevel(g, b) - clubLevel(g, a));
  const myRank = order.indexOf(me);
  const above = left.map((f) => opponent(g, f)).filter((id) => id !== g.rivalId && order.indexOf(id) >= 0 && order.indexOf(id) < myRank);
  const best = above.sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
  const young = userSquad(g).some((p) => p.age <= YOUNG && p.pos !== 'G');
  return { g, left, rival, xmas, giant: best === undefined ? null : { clubId: best, rank: order.indexOf(best) + 1, paper: g.round === 0 }, young };
}

const rankText = (rank: number): string => (rank === 1 ? '1er' : `${rank}e`);

/** Un défi, s'il est possible avec ce calendrier (sans sa prime). */
function build(kind: PeriodChallengeKind, c: Ctx): Omit<PeriodChallenge, 'reward' | 'state' | 'count'> | null {
  const n = c.left.length;
  const homes = c.left.some((f) => f.home === c.g.userClubId);
  const aways = c.left.some((f) => f.away === c.g.userClubId);
  const name = (id: number) => c.g.clubs[id].name;
  switch (kind) {
    case 'home_win':
      return homes ? { kind, level: 2, text: 'Gagner un match à domicile', target: 1 } : null;
    case 'goals':
      return n >= 2 ? { kind, level: 1, text: `Marquer ${GOALS} buts sur la période`, target: GOALS } : null;
    case 'late_goal':
      return { kind, level: 2, text: "Marquer dans le dernier quart d'heure", target: 1 };
    case 'first_goal':
      return { kind, level: 1, text: 'Ouvrir le score dans un match', target: 1 };
    case 'away_win':
      return aways ? { kind, level: 2, text: "Gagner un match à l'extérieur", target: 1 } : null;
    case 'clean_sheet':
      return { kind, level: 1, text: 'Garder ta cage inviolée', target: 1 };
    case 'young_scorer':
      return c.young ? { kind, level: 2, text: `Faire marquer un joueur de ${YOUNG} ans ou moins`, target: 1 } : null;
    case 'possession':
      return { kind, level: 1, text: "Avoir le ballon plus souvent que l'adversaire dans un match", target: 1 };
    case 'two_wins':
      return n >= 2 ? { kind, level: 3, text: 'Gagner 2 matchs', target: 2 } : null;
    case 'noel':
      return c.xmas && opponent(c.g, c.xmas) !== c.g.rivalId ? { kind, level: 2, text: `Gagner le choc de Noël contre ${name(opponent(c.g, c.xmas))}`, target: 1, clubId: opponent(c.g, c.xmas) } : null;
    case 'score3':
      return { kind, level: 2, text: 'Marquer 3 buts dans un match', target: 1 };
    case 'unbeaten':
      return n >= 2 ? { kind, level: 3, text: `Rester invaincu sur les ${n} journées`, target: n } : null;
    case 'brace':
      return { kind, level: 3, text: 'Voir un de tes joueurs marquer un doublé', target: 1 };
    case 'big_win':
      return { kind, level: 3, text: "Gagner un match avec 2 buts d'écart ou plus", target: 1 };
    case 'giant':
      return c.giant ? { kind, level: 3, text: c.giant.paper ? `Battre ${name(c.giant.clubId)}, plus fort que toi sur le papier` : `Battre ${name(c.giant.clubId)}, ${rankText(c.giant.rank)} du classement`, target: 1, clubId: c.giant.clubId } : null;
    case 'derby':
      return c.rival ? { kind, level: 3, text: `Gagner le derby contre ${name(c.g.rivalId)}`, target: 1, clubId: c.g.rivalId } : null;
  }
}

/** Le thème de la période : la rentrée, Noël et le sprint final ont leur place ; ailleurs, le derby s'il y en a un. */
function eventFor(index: number, c: Ctx, prev: PeriodEventKind | undefined, rng: Rng): PeriodEventKind {
  if (index === 0) return 'rentree';
  if (index === periodOf(WINTER_ROUND) && c.xmas) return 'noel';
  if (index === PERIODS - 1) return 'sprint';
  if (c.rival) return 'derby';
  const options: PeriodEventKind[] = [];
  if (c.left.some((f) => f.home === c.g.userClubId)) options.push('stade');
  if (c.young) options.push('jeunes');
  if (c.giant) options.push('gros');
  const fresh = options.filter((x) => x !== prev);
  return fresh.length > 0 ? pick(rng, fresh) : (options[0] ?? 'stade');
}

/** Le défi que le thème impose, et à quel niveau. */
const FORCED: Partial<Record<PeriodEventKind, PeriodChallengeKind>> = { stade: 'home_win', jeunes: 'young_scorer', noel: 'noel', gros: 'giant', sprint: 'unbeaten' };

/** Tire la période : son thème, puis un défi de chaque niveau (sans reprendre ceux de la période d'avant, si possible). */
export function drawPeriod(g: Game, index: number, prev?: Period | null): Period {
  const rng = makeRng(hashSeed(g.seed, g.season, index, 7307));
  const c = context(g, index);
  const last = prev && prev.season === g.season ? prev : null;
  const event = eventFor(index, c, last?.event, rng);
  const mult = PERIOD_EVENTS[event].mult;
  const S = scale(g);
  const used = new Set(last?.challenges.map((x) => x.kind) ?? []);
  const chosen: Omit<PeriodChallenge, 'reward' | 'state' | 'count'>[] = [];
  // Le derby, quand il tombe dans la période, est toujours le grand défi ; le thème impose aussi le sien.
  const forced = [c.rival ? build('derby', c) : null, FORCED[event] ? build(FORCED[event]!, c) : null].filter((x) => x !== null);
  for (const level of [1, 2, 3] as const) {
    const own = forced.find((x) => x.level === level);
    if (own) {
      chosen.push(own);
      continue;
    }
    const options = shuffle(rng, POOL[level].map((k) => build(k, c)).filter((x) => x !== null));
    const pickOne = options.find((x) => !used.has(x.kind)) ?? options[0];
    if (pickOne) chosen.push(pickOne);
  }
  const prize = (k: number): number => round1(Math.max(1, k * S * mult));
  return {
    season: g.season,
    index,
    event,
    challenges: chosen.map((x) => ({ ...x, count: 0, reward: prize(LEVEL_PRIZE[x.level]), state: 'open' as const })),
    bonus: prize(BONUS),
  };
}

/** La période en cours, si elle est tirée (une vieille sauvegarde attend la prochaine journée). */
export function currentPeriod(g: Game): Period | null {
  const p = g.period;
  if (!p || g.userClubId < 0 || g.round >= ROUNDS || p.season !== g.season || p.index !== periodOf(g.round)) return null;
  return p;
}

/** Une nouvelle période commence : on tire son thème et ses défis, et la boîte de réception l'annonce. */
export function ensurePeriod(g: Game): void {
  if (g.userClubId < 0 || g.round >= ROUNDS || currentPeriod(g)) return;
  const index = periodOf(g.round);
  g.period = drawPeriod(g, index, g.period);
  const ev = PERIOD_EVENTS[g.period.event];
  const [a, b] = periodSpan(index);
  tell(g, `Journées ${a} à ${b} : ${ev.title}. ${ev.text} Trois défis t'attendent sur l'écran du club.`);
}

const clampFans = (x: number): number => Math.max(0, Math.min(100, Math.round(x)));

/**
 * Après un match de championnat du club : les défis avancent, réussissent ou échouent, le thème joue son rôle, et à la
 * dernière journée de la période, on fait les comptes.
 */
export function periodAfterMatch(g: Game, f: { home: number; away: number }, r: MatchResult): void {
  const p = currentPeriod(g);
  if (!p) return;
  const side = f.home === g.userClubId ? 0 : 1;
  const mine = side === 0 ? r.hg : r.ag;
  const theirs = side === 0 ? r.ag : r.hg;
  const opp = opponent(g, f);
  const win = mine > theirs;
  const squad = new Map(userSquad(g).map((x) => [x.id, x]));
  const goals = [...r.scorers].sort((a, b) => a.minute - b.minute);
  const ours = goals.filter((s) => s.side === side && squad.has(s.playerId));
  const lines: string[] = [];

  // Le match a-t-il fait avancer chaque défi ? (Combien, pour ceux qui se comptent.)
  const step = (c: PeriodChallenge): number | 'failed' => {
    switch (c.kind) {
      case 'home_win':
        return side === 0 && win ? 1 : 0;
      case 'goals':
        return mine;
      case 'late_goal':
        return goals.some((s) => s.side === side && s.minute >= LATE) ? 1 : 0;
      case 'first_goal':
        return goals[0]?.side === side ? 1 : 0;
      case 'away_win':
        return side === 1 && win ? 1 : 0;
      case 'clean_sheet':
        return theirs === 0 ? 1 : 0;
      case 'young_scorer':
        return ours.some((s) => squad.get(s.playerId)!.age <= YOUNG) ? 1 : 0;
      case 'possession': {
        const home = r.possession > 1 ? r.possession / 100 : r.possession;
        return (side === 0 ? home : 1 - home) > POSSESSION ? 1 : 0;
      }
      case 'two_wins':
        return win ? 1 : 0;
      case 'score3':
        return mine >= 3 ? 1 : 0;
      case 'unbeaten':
        return mine < theirs ? 'failed' : 1;
      case 'brace': {
        const by = new Map<number, number>();
        for (const s of ours) by.set(s.playerId, (by.get(s.playerId) ?? 0) + 1);
        return [...by.values()].some((n) => n >= 2) ? 1 : 0;
      }
      case 'big_win':
        return mine - theirs >= 2 ? 1 : 0;
      case 'noel':
      case 'giant':
      case 'derby':
        if (opp !== c.clubId) return 0;
        return win ? 1 : 'failed';
    }
  };

  for (const c of p.challenges) {
    if (c.state !== 'open') continue;
    const s = step(c);
    if (s === 'failed') {
      c.state = 'failed';
      continue;
    }
    c.count = Math.min(c.target, c.count + s);
    if (c.count < c.target) continue;
    c.state = 'done';
    g.cash = round1(g.cash + c.reward);
    g.fans = clampFans(g.fans + FANS_DONE);
    g.records.challengesDone = (g.records.challengesDone ?? 0) + 1;
    lines.push(`Défi réussi : ${c.text}. Prime : ${fmtMoney(c.reward)}.`);
  }
  const badges: string[] = [];
  if (!p.perfect && p.challenges.length > 0 && p.challenges.every((c) => c.state === 'done')) {
    p.perfect = true;
    g.cash = round1(g.cash + p.bonus);
    g.fans = clampFans(g.fans + FANS_PERFECT);
    g.records.perfectPeriods = (g.records.perfectPeriods ?? 0) + 1;
    badges.push('period_perfect');
    lines.push(`Les trois défis de la période sont réussis ! Prime : ${fmtMoney(p.bonus)}, et les supporters sont aux anges.`);
  }
  if ((g.records.challengesDone ?? 0) >= PERIOD_BADGE_COUNT) badges.push('period_25');

  // Le thème de la période.
  if (p.event === 'rentree' && win) g.fans = clampFans(g.fans + 2);
  if (p.event === 'jeunes') g.fans = clampFans(g.fans + ours.filter((s) => squad.get(s.playerId)!.age <= YOUNG).length);
  if (p.event === 'stade' && side === 0 && win) {
    const extra = Math.round(ticketIncome(g, g.buildings.stade) * fanFactor(g) * gateFactor(g) * 0.25);
    if (extra > 0) {
      g.cash = round1(g.cash + extra);
      lines.push(`La fièvre du stade : ${fmtMoney(extra)} de recette en plus.`);
    }
  }

  // Dernière journée de la période : ce qui n'est pas réussi est manqué, et on fait les comptes.
  if (g.round === (p.index + 1) * PERIOD_ROUNDS - 1) {
    for (const c of p.challenges) if (c.state === 'open') c.state = 'failed';
    const done = p.challenges.filter((c) => c.state === 'done');
    const money = done.reduce((s, c) => s + c.reward, 0) + (p.perfect ? p.bonus : 0);
    const title = PERIOD_EVENTS[p.event].title;
    lines.push(
      `Fin de la période « ${title} » : ${done.length} défi${done.length > 1 ? 's' : ''} réussi${done.length > 1 ? 's' : ''} sur ${p.challenges.length}` +
        (money > 0 ? `, ${fmtMoney(round1(money))} de primes.` : '.'),
    );
  }
  tell(g, ...lines);
  if (badges.length > 0) grantBadges(g, badges);
}

/** Où en est un défi, en quelques mots, pour l'écran du club. */
export function challengeNote(g: Game, c: PeriodChallenge): string {
  if (c.state === 'done') return 'Réussi';
  if (c.state === 'failed') return 'Manqué';
  if (c.clubId !== undefined) {
    const f = (g.fixtures[g.clubs[g.userClubId].division] ?? []).find(
      (x) => x.round >= g.round && periodOf(x.round) === periodOf(g.round) && opponent(g, x) === c.clubId && (x.home === g.userClubId || x.away === g.userClubId),
    );
    return f ? `Journée ${f.round + 1}, ${f.home === g.userClubId ? 'à domicile' : "à l'extérieur"}` : 'En cours';
  }
  if (c.target <= 1) return 'En cours';
  if (c.kind === 'goals') return `${c.count} but${c.count > 1 ? 's' : ''} sur ${c.target}`;
  if (c.kind === 'two_wins') return `${c.count} victoire${c.count > 1 ? 's' : ''} sur ${c.target}`;
  return `${c.count} match${c.count > 1 ? 's' : ''} sur ${c.target}`;
}
