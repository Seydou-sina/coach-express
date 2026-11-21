// La Coupe : les 40 clubs, des matchs à élimination directe, les tirs au but en cas d'égalité.
// Les clubs de Division 4 et six clubs de Division 3 jouent un tour préliminaire ; les autres entrent en seizièmes.

import { hashSeed, makeRng, shuffle, type Rng } from './rng';
import type { Cup, CupTie, Game } from './types';
import { DIVISIONS, ROUNDS } from './world';

export const CUP_ROUND_NAMES = [
  'Tour préliminaire',
  'Seizièmes de finale',
  'Huitièmes de finale',
  'Quarts de finale',
  'Demi-finales',
  'Finale',
];
export const CUP_ROUNDS = CUP_ROUND_NAMES.length;
/** Chaque tour de coupe se joue une fois ce nombre de journées de championnat disputées. */
export const CUP_AT = [2, 5, 8, 11, 14, 16];
/** Prime versée au club du joueur quand il passe un tour (en k€). La dernière récompense la victoire finale. */
export const CUP_PRIZE = [6, 10, 16, 28, 45, 90];

export const emptyCup = (): Cup => ({ round: CUP_ROUNDS, rounds: [], byes: [], winner: null });

/** Le petit reçoit : le club de la division la plus basse joue à domicile. */
function pair(g: Game, clubs: number[]): CupTie[] {
  const ties: CupTie[] = [];
  for (let i = 0; i + 1 < clubs.length; i += 2) {
    const [a, b] = [clubs[i], clubs[i + 1]];
    const aHome = g.clubs[a].division >= g.clubs[b].division;
    ties.push({ home: aHome ? a : b, away: aHome ? b : a, hg: null, ag: null, pens: null });
  }
  return ties;
}

const cupRng = (g: Game, round: number): Rng => makeRng(hashSeed(g.seed, g.season, 700 + round));

/** Tirage au sort du début de saison. */
export function drawCup(g: Game): void {
  const rng = cupRng(g, 0);
  const d4 = g.clubs.filter((c) => c.division === DIVISIONS - 1).map((c) => c.id);
  const d3 = shuffle(rng, g.clubs.filter((c) => c.division === DIVISIONS - 2).map((c) => c.id));
  const first = [...d4, ...d3.slice(0, 6)];
  const firstSet = new Set(first);
  g.cup = {
    round: 0,
    rounds: [pair(g, shuffle(rng, first))],
    byes: g.clubs.filter((c) => c.division < DIVISIONS && !firstSet.has(c.id)).map((c) => c.id),
    winner: null,
  };
}

export const tieWinner = (t: CupTie): number | null => {
  if (t.hg === null || t.ag === null) return null;
  if (t.hg !== t.ag) return t.hg > t.ag ? t.home : t.away;
  if (!t.pens) return null;
  return t.pens[0] > t.pens[1] ? t.home : t.away;
};

/** Un tour de coupe attend d'être joué. */
export const cupDue = (g: Game): boolean =>
  g.cup.round < CUP_ROUNDS && g.cup.round < g.cup.rounds.length && g.round >= CUP_AT[g.cup.round] && g.round < ROUNDS;

/** Le match de coupe du joueur dans le tour en cours, s'il est encore en lice. */
export function userCupTie(g: Game): { idx: number; tie: CupTie; side: 0 | 1 } | null {
  if (g.userClubId < 0 || !cupDue(g)) return null;
  const ties = g.cup.rounds[g.cup.round];
  const idx = ties.findIndex((t) => t.home === g.userClubId || t.away === g.userClubId);
  if (idx < 0) return null;
  return { idx, tie: ties[idx], side: ties[idx].home === g.userClubId ? 0 : 1 };
}

/** Une fois tous les matchs du tour joués : les vainqueurs passent, et le tour suivant est tiré au sort. */
export function advanceCup(g: Game): void {
  const k = g.cup.round;
  const winners = g.cup.rounds[k].map(tieWinner).filter((w): w is number => w !== null);
  g.cup.round = k + 1;
  if (k === CUP_ROUNDS - 1) {
    g.cup.winner = winners[0] ?? null;
    return;
  }
  const next = k === 0 ? [...winners, ...g.cup.byes] : winners;
  g.cup.rounds.push(pair(g, shuffle(cupRng(g, k + 1), next)));
}

/** Où en est le joueur dans la coupe, en une phrase. */
export function cupStatus(g: Game): string {
  const me = g.userClubId;
  if (g.cup.rounds.length === 0) return 'Pas de coupe cette saison.';
  if (g.cup.winner === me) return 'Tu as remporté la Coupe !';
  for (let k = 0; k < g.cup.rounds.length; k++) {
    const tie = g.cup.rounds[k].find((t) => t.home === me || t.away === me);
    if (!tie) {
      if (k === 0) continue;
      break;
    }
    const w = tieWinner(tie);
    if (w !== null && w !== me) return `Éliminé en ${CUP_ROUND_NAMES[k].toLowerCase()} par ${g.clubs[w].name}.`;
    if (w === null) return `Prochain tour : ${CUP_ROUND_NAMES[k].toLowerCase()}, après la journée ${CUP_AT[k]}.`;
  }
  if (g.cup.winner !== null) return `${g.clubs[g.cup.winner].name} a remporté la Coupe.`;
  const k = g.cup.round;
  const inNext = g.cup.rounds[k]?.some((t) => t.home === me || t.away === me);
  return inNext ? `Prochain tour : ${CUP_ROUND_NAMES[k].toLowerCase()}, après la journée ${CUP_AT[k]}.` : 'Tu entres en lice en seizièmes de finale.';
}
