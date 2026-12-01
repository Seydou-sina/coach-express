// La fraîcheur physique entre les matchs. Chaque joueur a une fraîcheur de 0 à 100 : un match l'entame, le repos la
// rend. Elle sert d'énergie de départ au coup d'envoi suivant : un titulaire qui enchaîne commence déjà entamé, court
// moins vite, finit le match à bout de forces, et c'est lui que les blessures visent d'abord. Il faut donc faire
// tourner, surtout les semaines à deux matchs et avec les joueurs de plus de 28 ans, qui récupèrent moins vite.
// Tous les clubs y sont soumis : l'ordinateur fait tourner son effectif lui aussi.

import type { Player } from './types';

/** Points de fraîcheur que coûtent 90 minutes à un joueur de champ au physique moyen. */
export const MATCH_COST = 21;
/** Un gardien court peu : son match lui coûte quatre fois moins. */
export const KEEPER_SHARE = 0.25;
/** Part du chemin vers 100 regagnée en une semaine sans match (après chaque journée de championnat). */
export const WEEK_REST = 0.55;
/** Entre un match de coupe en semaine et le championnat du week-end : quelques jours seulement. */
export const MIDWEEK_REST = 0.25;
/** Jusqu'à cet âge on récupère à plein ; au-delà, 4 % de moins par année, jusqu'à 30 % de moins. */
export const PRIME_AGE = 28;
const AGE_STEP = 0.04;
const AGE_FLOOR = 0.7;
/** Sous ce seuil un joueur est « fatigué » (alerte) ; sous le second, « épuisé ». */
export const TIRED = 70;
export const SPENT = 50;
/** Au moment de choisir un onze : points de niveau retirés par point de fraîcheur manquant. */
export const SELECT_WEIGHT = 0.22;

export const freshOf = (p: Pick<Player, 'fresh'>): number => p.fresh ?? 100;

/** Ce que la fatigue retire au niveau d'un joueur quand on compose une équipe (0 s'il est frais). */
export const restNeed = (p: Pick<Player, 'fresh'>): number => SELECT_WEIGHT * (100 - freshOf(p));

/**
 * La charge d'un match pour un joueur : 1 pour 90 minutes d'un joueur de champ au physique moyen. Un bon physique
 * encaisse mieux, un pressing haut coûte plus cher, un ostéopathe allège (`drain`, comme pour la fatigue en match).
 */
export function matchLoad(minutes: number, phy: number, keeper: boolean, drain = 1): number {
  const body = (1.3 - phy / 160) / 0.8625;
  return Math.max(0, (minutes / 90) * body * (keeper ? KEEPER_SHARE : 1) * drain);
}

/** Un match vient d'être joué : la fraîcheur baisse d'autant. */
export function tire(p: Player, load: number): void {
  const f = Math.max(0, freshOf(p) - MATCH_COST * load);
  p.fresh = Math.round(f * 10) / 10;
}

/** Ce que l'âge retire à la récupération (1 = aucune perte). */
export const ageRecovery = (age: number): number => Math.max(AGE_FLOOR, 1 - AGE_STEP * Math.max(0, age - PRIME_AGE));

/** Du repos : le joueur regagne une part du chemin qui le sépare de 100. `boost` : staff et entraînement (1 = rien). */
export function rest(p: Player, share: number, boost = 1): void {
  const f = freshOf(p);
  if (f >= 100) {
    delete p.fresh;
    return;
  }
  const next = f + (100 - f) * Math.min(0.95, share * ageRecovery(p.age) * boost);
  if (next >= 99.5) delete p.fresh;
  else p.fresh = Math.round(next * 10) / 10;
}

export type FreshState = 'frais' | 'entame' | 'fatigue' | 'epuise';
export function freshState(raw: number): FreshState {
  // Sur le chiffre affiché : « 80/100 » doit dire « frais », pas « entamé ».
  const f = Math.round(raw);
  return f >= 80 ? 'frais' : f >= TIRED ? 'entame' : f >= SPENT ? 'fatigue' : 'epuise';
}
export const FRESH_LABEL: Record<FreshState, string> = { frais: 'frais', entame: 'entamé', fatigue: 'fatigué', epuise: 'épuisé' };

/** Les titulaires fatigués d'un onze, du plus entamé au moins entamé. */
export function tiredOnes(players: Player[]): Player[] {
  return players.filter((p) => freshOf(p) < TIRED).sort((a, b) => freshOf(a) - freshOf(b));
}

/**
 * Où un joueur qui joue tous les matchs en entier finit par se stabiliser au coup d'envoi (une semaine entre deux
 * matchs). Sert aux explications à l'écran et aux tests.
 */
export function steadyFresh(age: number, cost = MATCH_COST, boost = 1): number {
  const r = Math.min(0.95, WEEK_REST * ageRecovery(age) * boost);
  return Math.max(0, Math.min(100, 100 + cost - cost / r));
}
