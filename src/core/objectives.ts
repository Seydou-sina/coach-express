// Les objectifs de la direction : 3 ou 4 buts par saison, adaptés à la division et à la force de l'équipe,
// chacun récompensé par une prime en fin de saison. Il y a ainsi toujours quelque chose à viser,
// y compris une fois champion de Division 1.

import { CUP_ROUND_NAMES } from './cup';
import { fmtMoney, scale } from './values';
import { round1 } from './util';
import { EURO_ROUND_NAMES, inEuro } from './euro';
import { clubLevel, standings } from './league';
import { ambitionOf } from './owner';
import { hashSeed, makeRng, pick } from './rng';
import type { Game, Objective, ObjectiveId } from './types';
import { DIVISIONS, MOVES, ROUNDS } from './world';
import { leagueName } from './countries';

export type ObjectiveState = 'ok' | 'ko' | 'pending';

const YOUTH_AGE = 21;
const YOUTH_APPS = 8;
const FANS_TARGET = 60;

/** Rang du club du joueur dans sa division d'après la force de son meilleur onze (1 = le plus fort). */
function strengthRank(g: Game): number {
  const div = g.clubs[g.userClubId].division;
  const mine = clubLevel(g, g.userClubId);
  return g.clubs.filter((c) => c.division === div && c.id !== g.userClubId && clubLevel(g, c.id) > mine).length + 1;
}

/** Tour de coupe nationale à atteindre selon la division : du tour préliminaire passé en Division 4 aux demi-finales en Division 1. */
const CUP_TARGET = [4, 3, 2, 1];

/** Les objectifs de la saison qui commence. */
export function makeObjectives(g: Game): Objective[] {
  if (g.userClubId < 0) return [];
  const div = g.clubs[g.userClubId].division;
  const S = scale(g);
  const r = strengthRank(g);
  const out: Objective[] = [];

  // 1. Le championnat : un peu au-dessus de ce que promet l'effectif, sans jamais viser moins que le maintien.
  let target = r <= 1 ? 1 : r - 1;
  // Un propriétaire ambitieux en demande davantage : une ou deux places de mieux.
  target = Math.max(1, target - ambitionOf(g));
  if (div > 0 && target <= 3) target = Math.min(target, MOVES);
  target = Math.min(target, 10 - MOVES);
  const leagueText =
    target === 1
      ? `Finir champion de ${leagueName(g, div)}`
      : div > 0 && target <= MOVES
        ? `Monter en division supérieure (finir dans les ${MOVES} premiers)`
        : div < DIVISIONS - 1 && target === 10 - MOVES
          ? `Se maintenir en ${leagueName(g, div)} (finir au moins ${target}e)`
          : `Finir dans les ${target} premiers de ${leagueName(g, div)}`;
  out.push({ id: 'league', text: leagueText, target, reward: Math.round(12 * S) });

  // 2. La coupe nationale.
  if (g.cup.rounds.length > 0) {
    const t = CUP_TARGET[div];
    out.push({ id: 'cup', text: `Atteindre les ${CUP_ROUND_NAMES[t].toLowerCase()} de la Coupe`, target: t, reward: Math.round(8 * S) });
  }

  // 3. La Coupe d'Europe, si le club y participe : atteindre les quarts.
  if (inEuro(g)) {
    out.push({ id: 'euro', text: `Atteindre les ${EURO_ROUND_NAMES[1].toLowerCase()} de la Coupe d'Europe`, target: 1, reward: 60 });
  }

  // 4. Un défi de club, tiré au sort parmi ceux qui ont du sens cette saison.
  const challenges: ObjectiveId[] = ['youth', 'cash'];
  if (g.rivalId >= 0) challenges.push('rival');
  if (g.fans < FANS_TARGET + 15) challenges.push('fans');
  const id = pick(makeRng(hashSeed(g.seed, g.season, 3131)), challenges);
  const reward = Math.round(6 * S);
  if (id === 'youth') {
    out.push({ id, text: `Faire jouer au moins ${YOUTH_APPS} matchs à 2 joueurs de ${YOUTH_AGE} ans ou moins`, target: 2, reward });
  } else if (id === 'rival') {
    out.push({ id, text: `Battre ton rival, ${g.clubs[g.rivalId].name}, en championnat`, target: 1, reward });
  } else if (id === 'fans') {
    out.push({ id, text: `Finir la saison avec des supporters à ${FANS_TARGET} ou plus`, target: FANS_TARGET, reward });
  } else {
    const goal = Math.max(0, Math.round(g.cash / 10) * 10) + Math.round(10 * S);
    out.push({ id: 'cash', text: `Finir la saison avec au moins ${fmtMoney(goal)} en caisse`, target: goal, reward });
  }
  return out;
}

/** Dernier tour atteint par le joueur dans une coupe (-1 s'il n'y joue pas) et s'il en est encore en lice. */
function reached(g: Game, rounds: Game['cup']['rounds'], winner: number | null): { last: number; alive: boolean } {
  const me = g.userClubId;
  let last = -1;
  let alive = false;
  rounds.forEach((ties, k) => {
    const tie = ties.find((t) => t.home === me || t.away === me);
    if (!tie) return;
    last = k;
    alive = tie.hg === null;
  });
  if (winner === me) alive = false;
  return { last, alive };
}

/** Où en est un objectif : atteint, manqué, ou encore à jouer, avec une phrase de suivi. */
/** Le dernier tour de Coupe atteint par le club cette saison (0 = tour préliminaire), ou -1 s'il n'a pas encore joué. */
export const cupReached = (g: Game): number => reached(g, g.cup.rounds, g.cup.winner).last;

export function objectiveStatus(g: Game, o: Objective): { state: ObjectiveState; progress: string } {
  const me = g.userClubId;
  const over = g.round >= ROUNDS;
  switch (o.id) {
    case 'league': {
      const pos = standings(g, g.clubs[me].division).findIndex((r) => r.clubId === me) + 1;
      const okNow = pos <= o.target;
      const place = pos === 1 ? '1er' : `${pos}e`;
      const progress = g.round === 0 ? 'Saison pas encore commencée' : over ? `Fini ${place}` : `Actuellement ${place}`;
      return { state: over ? (okNow ? 'ok' : 'ko') : 'pending', progress };
    }
    case 'cup':
    case 'euro': {
      const cup = o.id === 'cup' ? g.cup : g.euro;
      const names = o.id === 'cup' ? CUP_ROUND_NAMES : EURO_ROUND_NAMES;
      // Le club entre parfois directement au deuxième tour : il est « en lice » sans avoir de match au premier tour.
      const r = reached(g, cup.rounds, cup.winner);
      const byeAlive = o.id === 'cup' && r.last < 0 && g.cup.byes.includes(me) && g.cup.round < 2;
      if (r.last >= o.target) return { state: 'ok', progress: `${names[o.target]} atteints` };
      if (r.alive || byeAlive) return { state: 'pending', progress: r.last >= 0 ? `En lice : ${names[r.last].toLowerCase()}` : 'Entrée en seizièmes de finale' };
      return { state: 'ko', progress: r.last >= 0 ? `Éliminé en ${names[r.last].toLowerCase()}` : 'Éliminé' };
    }
    case 'youth': {
      const count = g.players.filter((p) => p.clubId === me && p.age <= YOUTH_AGE && p.apps >= YOUTH_APPS).length;
      return { state: count >= o.target ? 'ok' : over ? 'ko' : 'pending', progress: `${Math.min(count, o.target)} sur ${o.target}` };
    }
    case 'rival': {
      const div = g.clubs[me].division;
      const won = g.fixtures[div].some((f) => {
        if (f.hg === null || f.ag === null) return false;
        if (f.home === me && f.away === g.rivalId) return f.hg > f.ag;
        if (f.away === me && f.home === g.rivalId) return f.ag > f.hg;
        return false;
      });
      const left = g.fixtures[div].some((f) => f.hg === null && ((f.home === me && f.away === g.rivalId) || (f.away === me && f.home === g.rivalId)));
      return { state: won ? 'ok' : left ? 'pending' : 'ko', progress: won ? 'Rival battu' : left ? 'Derby à venir' : 'Plus de derby cette saison' };
    }
    case 'fans':
      return { state: over ? (g.fans >= o.target ? 'ok' : 'ko') : 'pending', progress: `Supporters à ${g.fans}` };
    case 'cash':
      return { state: over ? (g.cash >= o.target ? 'ok' : 'ko') : 'pending', progress: `Caisse : ${fmtMoney(g.cash)}` };
  }
}

/**
 * Fin de saison : verse les primes des objectifs atteints. Renvoie le nombre d'objectifs atteints
 * et une phrase de bilan pour le joueur.
 */
export function settleObjectives(g: Game): { met: number; total: number; text: string } {
  const total = g.objectives.length;
  if (total === 0) return { met: 0, total: 0, text: '' };
  let met = 0;
  let prize = 0;
  for (const o of g.objectives) {
    if (objectiveStatus(g, o).state === 'ok') {
      met++;
      prize += o.reward;
    }
  }
  g.cash = round1(g.cash + prize);
  const text =
    met === 0
      ? `Objectifs de la direction : aucun atteint sur ${total}.`
      : `Objectifs de la direction : ${met} sur ${total} atteints, prime de ${fmtMoney(prize)}.`;
  return { met, total, text };
}
