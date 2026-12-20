// Les valeurs de base de l'économie : l'argent tel qu'on l'affiche, la valeur et le salaire d'un joueur, l'échelle des
// montants selon la division, la difficulté, et les grandeurs simples (effectif, bâtiments, billetterie, primes). Elles
// ne dépendent que de la base du jeu : les modules qui en ont besoin les prennent ici sans passer par economy.ts (qui
// fait vivre l'économie de la journée et de la saison), ce qui les garde hors de sa boucle d'imports.

import { ovr } from './ratings';
import { round1 } from './util';
import type { Difficulty, Game, Player } from './types';
import { userSquad } from './league';

/** L'effectif du club du joueur : 15 joueurs au moins, 30 au plus. */
export const SQUAD_MAX = 30;
export const SQUAD_MIN = 15;
/** Le niveau le plus haut d'un bâtiment. */
export const MAX_LEVEL = 5;

/** Matchs à jouer pour que le potentiel d'un joueur soit connu avec précision. */
export const REVEAL_APPS = 5;

/** Les revenus grandissent avec la division : Division 1, 2, 3, 4. */
const DIV_SCALE = [6, 3.2, 1.8, 1];

/** Prix pour passer du niveau N au niveau N+1. */
const UPGRADE_COST = [0, 30, 70, 150, 300];

/** Recette d'un match à domicile en Division 4, selon le niveau du stade. */
const TICKETS = [6, 9, 13, 18, 24];

/** Vitesse de progression des joueurs selon le niveau du centre d'entraînement. */
export const TRAINING = [1, 1.12, 1.24, 1.36, 1.48];


/** Les montants grandissent avec la division du joueur. */
export const scale = (g: Game): number => DIV_SCALE[g.clubs[g.userClubId].division];

/** Les montants d'une division donnée (Division 1 = 6, Division 4 = 1). */
export const divScale = (division: number): number => DIV_SCALE[Math.min(DIV_SCALE.length - 1, Math.max(0, division))];

/** Les supporters contents remplissent le stade : de −25 % à +25 % de recettes. */
export const fanFactor = (g: Game): number => 0.75 + (0.5 * g.fans) / 100;

export const upgradeCost = (level: number): number => (level >= MAX_LEVEL ? Infinity : UPGRADE_COST[level]);

export const ticketIncome = (g: Game, level: number): number => Math.round(TICKETS[level - 1] * Math.pow(scale(g), 0.6));

export function fmtMoney(k: number): string {
  const abs = Math.abs(k);
  if (abs >= 1000) return `${(k / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M€`;
  return `${k.toLocaleString('fr-FR', { maximumFractionDigits: abs >= 100 ? 0 : 1 })} k€`;
}

const baseValue = (level: number): number => 10 * Math.pow(1.09, level - 40);

/** Valeur d'un joueur : son niveau, son âge, et la marge de progression qu'on lui prête. */
export function valueOf(p: Player): number {
  const o = ovr(p);
  const age = p.age <= 21 ? 1.3 : p.age <= 25 ? 1.15 : p.age <= 29 ? 1 : p.age <= 31 ? 0.75 : 0.5;
  // Tant que le potentiel est caché, la valeur suit l'estimation des recruteurs, pas la vérité.
  const room = p.age <= 26 ? Math.max(0, p.pot + (p.hidden ?? 0) - o) : 0;
  const lastYear = p.contract === 1 ? LAST_YEAR_VALUE : 1;
  return Math.max(1, Math.round(baseValue(o) * age * (1 + room * 0.03) * lastYear));
}

/**
 * Salaire versé à chaque journée. Il grimpe moins vite que la valeur du joueur :
 * une très bonne équipe coûte cher, sans ruiner un club qui gagne.
 */
export const marketWage = (p: Player): number => round1(0.2 * Math.pow(1.08, ovr(p) - 40));

/** Le salaire du joueur : celui de son contrat s'il est au club, sinon ce qu'il demanderait. */
export const wageOf = (p: Player): number => p.wage ?? marketWage(p);

/** Un joueur en dernière année de contrat vaut moins cher : il pourrait partir pour rien. */
export const LAST_YEAR_VALUE = 0.8;

export const wageBill = (g: Game): number => round1(userSquad(g).reduce((s, p) => s + wageOf(p), 0));

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { facile: 'Facile', normal: 'Normal', difficile: 'Difficile' };

/** Ce que change chaque niveau : caisse de départ, recettes (sponsors, billetterie, primes), force des adversaires. */
export const DIFFICULTY: Record<Difficulty, { cash: number; income: number; opponents: number; text: string }> = {
  facile: { cash: 80, income: 1.2, opponents: 0.96, text: 'Caisse de départ 80 k€, recettes +20 %, adversaires −4 %.' },
  normal: { cash: 50, income: 1, opponents: 1, text: 'Le jeu tel qu’il est pensé : caisse de départ 50 k€.' },
  difficile: { cash: 35, income: 0.9, opponents: 1.04, text: 'Caisse de départ 35 k€, recettes −10 %, adversaires +4 %.' },
};

export const difficultyOf = (g: Game): Difficulty => g.difficulty ?? 'normal';

/** Ce que la difficulté fait aux recettes (sponsors, billetterie, primes) : ×1,2 en facile, ×0,9 en difficile. */
export const incomeFactor = (g: Game): number => DIFFICULTY[difficultyOf(g)].income;

/** Le champion touche le double de sa prime de classement (les clubs de l'ordinateur aussi, voir rivals.ts). */
export const TITLE_PRIZE = 2;

/** Prime de fin de saison selon la place au classement : le titre compte double. */
export const seasonPrize = (g: Game, position: number): number =>
  Math.round((11 - position) * 4 * scale(g) * incomeFactor(g) * (position === 1 ? TITLE_PRIZE : 1));

/** Le montant habituel du sponsor maillot, par journée : il grandit avec la division (voir sponsors.ts pour les contrats). */
export const sponsorStandard = (g: Game): number => 7 * scale(g) * incomeFactor(g);

/** Prime de résultat (doublée dans un derby). */
export const resultBonus = (g: Game, result: 'win' | 'draw' | 'loss'): number =>
  round1((result === 'win' ? 4 * scale(g) : result === 'draw' ? 1.5 * scale(g) : 0) * incomeFactor(g));

/** Vitesse de progression des joueurs du club, selon le centre d'entraînement. */
export const trainingBoost = (g: Game): number => TRAINING[g.buildings.entrainement - 1];
