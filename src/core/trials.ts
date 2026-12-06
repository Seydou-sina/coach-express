// Les joueurs à l'essai du stage de présaison (voir camp.ts) : trois joueurs sans club invités à suivre le stage — un
// jeune qui sort d'un centre de formation, un joueur dans la force de l'âge, un vétéran. On ne connaît d'abord leur
// niveau qu'à peu près (une fourchette) ; chaque séance qu'ils suivent la resserre. On peut les signer à tout moment du
// stage, sans prime, au salaire d'un joueur libre ; ceux qu'on ne signe pas repartent à la fin du stage.

import { trialEstimate, type Trial } from './camp';
import { signOn } from './contracts';
import { budgetRefusal } from './finances';
import { clubLevel, userSquad } from './league';
import { FREE, freeWage, freeYears, logMove } from './mercato';
import { ovr } from './ratings';
import { gauss, hashSeed, makeRng, pick, rint } from './rng';
import type { Game, Pos } from './types';
import { SQUAD_MAX } from './values';
import { makePlayer } from './world';

const SALT = 7731;
/**
 * Les numéros des joueurs à l'essai : à part de ceux du monde (qui restent ainsi les mêmes qu'on invite ou non), un
 * par saison et par profil. Le visage et le caractère d'un joueur venant de son numéro, il les garde en signant.
 */
export const TRIAL_ID_BASE = 1_000_000;
export const trialId = (season: number, i: number): number => TRIAL_ID_BASE + season * 10 + i;
/** Les trois profils invités : leur âge, et leur niveau par rapport au onze du club. */
const PROFILES: { age: [number, number]; gap: number }[] = [
  { age: [18, 19], gap: -9 },
  { age: [22, 26], gap: -4 },
  { age: [29, 32], gap: -2 },
];

/** Au début de la présaison : trois joueurs à l'essai, aux postes où l'effectif est le plus court. */
export function inviteTrials(g: Game): void {
  const camp = g.camp;
  if (!camp || camp.kind !== 'presaison' || g.userClubId < 0) return;
  const rng = makeRng(hashSeed(g.seed, g.season, g.userClubId, SALT));
  const ref = clubLevel(g, g.userClubId);
  const count: Record<Pos, number> = { G: 0, D: 0, M: 0, A: 0 };
  for (const p of userSquad(g)) count[p.pos]++;
  // Les postes les moins fournis (deux gardiens comptent comme cinq joueurs de champ).
  const need = (['D', 'M', 'A', 'G'] as Pos[]).sort((a, b) => count[a] * (a === 'G' ? 2.5 : 1) - count[b] * (b === 'G' ? 2.5 : 1));
  camp.trials = PROFILES.map((pr, i) => {
    const pos = i === 0 ? pick(rng, ['D', 'M', 'A'] as Pos[]) : need[(i - 1) % need.length];
    const p = makePlayer(rng, trialId(g.season, i), FREE, pos, ref + pr.gap + gauss(rng) * 3, rint(rng, pr.age[0], pr.age[1]));
    // Le jeune a de la marge : c'est tout l'intérêt de l'essai.
    if (i === 0) p.pot = Math.min(95, ovr(p) + rint(rng, 6, 16));
    return { player: p, seen: 0 };
  });
}

/** Pourquoi on ne peut pas signer ce joueur à l'essai (null si on peut). */
export function trialRefusal(g: Game, id: number): string | null {
  const t = g.camp?.trials?.find((x) => x.player.id === id);
  if (!t || t.gone) return 'il n’est plus à l’essai';
  if (t.signed) return 'il a déjà signé';
  if (userSquad(g).length >= SQUAD_MAX) return 'ton effectif est complet';
  return budgetRefusal(g, freeWage(t.player));
}

/** Signe le joueur à l'essai : un contrat court, au salaire d'un joueur libre, sans prime. */
export function signTrial(g: Game, id: number): boolean {
  if (trialRefusal(g, id)) return false;
  const t = g.camp!.trials!.find((x) => x.player.id === id)!;
  const p = signOn({ ...t.player, clubId: g.userClubId }, freeYears(t.player));
  p.wage = freeWage(t.player);
  g.players.push(p);
  t.signed = true;
  logMove(g, p, FREE, g.userClubId, 0);
  return true;
}

/** Renvoie le joueur à l'essai : il quitte le stage. */
export function releaseTrial(g: Game, id: number): boolean {
  const t = g.camp?.trials?.find((x) => x.player.id === id);
  if (!t || t.signed || t.gone) return false;
  t.gone = true;
  return true;
}

/** Ce qu'on croit d'un joueur à l'essai (voir camp.ts). */
export const trialGuess = (t: Trial) => trialEstimate(t, ovr(t.player));
