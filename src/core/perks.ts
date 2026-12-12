// Les primes prévues aux contrats, payées après chaque match de championnat, et les clauses libératoires
// que les clubs de l'ordinateur peuvent lever pendant le mercato.

import { round1 } from './util';
import { canPayWage, spendable } from './mercato';
import type { MatchResult } from './match';
import { ovr } from './ratings';
import { hashSeed, makeRng, pick, rnd } from './rng';
import type { Game } from './types';
import { DIVISIONS } from './world';
import { removePlayer } from './economy';
import { sellToAi } from './mercato';

/** Paie les primes du match : buts marqués, match sans but encaissé, victoire. Renvoie le total payé. */
export function payBonuses(g: Game, r: MatchResult, side: 0 | 1): number {
  const goals = [r.hg, r.ag];
  const conceded = goals[side === 0 ? 1 : 0];
  const won = goals[side] > conceded;
  const played = new Set(r.played);
  let total = 0;
  for (const p of g.players) {
    if (p.clubId !== g.userClubId || !p.bonus || !played.has(p.id)) continue;
    const scored = r.scorers.filter((s) => s.playerId === p.id).length;
    const times = p.bonus.kind === 'but' ? scored : p.bonus.kind === 'cleansheet' ? (conceded === 0 ? 1 : 0) : won ? 1 : 0;
    if (times > 0) {
      total += p.bonus.amount * times;
      p.morale = Math.min(100, (p.morale ?? 60) + 2);
    }
  }
  total = round1(total);
  g.cash = round1(g.cash - total);
  return total;
}

/** Chance, à chaque journée de mercato, qu'un club intéressé lève la clause d'un de tes joueurs. */
export const CLAUSE_CHANCE = 0.08;

/** Pendant le mercato : un club riche qui ferait de ton joueur un titulaire peut payer sa clause et l'emmener. */
export function clauseRaids(g: Game): string[] {
  if (g.userClubId < 0) return [];
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, 8181));
  const myDiv = g.clubs[g.userClubId].division;
  const notes: string[] = [];
  for (const p of g.players.filter((x) => x.clubId === g.userClubId && x.clause)) {
    if (rnd(rng) >= CLAUSE_CHANCE) continue;
    const clause = p.clause!;
    const suitors = g.clubs.filter((c) => {
      if (c.id === g.userClubId || c.division >= DIVISIONS || c.division > myDiv || spendable(g, c.id) < clause || !canPayWage(g, c, p)) return false;
      const rivals = g.players.filter((x) => x.clubId === c.id && x.pos === p.pos && !x.loanOut).map(ovr).sort((a, b) => b - a);
      return (rivals[Math.min(1, rivals.length - 1)] ?? 0) < ovr(p);
    });
    if (suitors.length === 0) continue;
    const club = pick(rng, suitors);
    g.cash = round1(g.cash + clause);
    removePlayer(g, p.id);
    sellToAi(g, { ...p }, club.id, clause);
    notes.push(`${club.name} paie la clause libératoire de ${p.first} ${p.last} (${clause} k€) : il quitte le club.`);
  }
  return notes;
}
