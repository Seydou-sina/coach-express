// Le terrain du noyau spatial : ses dimensions, ses buts, et la place de base de chaque joueur dans sa formation.
// Repère commun à tout le jeu : x va du but de l'équipe à domicile (0) à celui de l'équipe à l'extérieur (105),
// y de 0 à 68 (les bancs sont du côté 68), z est la hauteur. L'équipe à domicile attaque vers les x croissants.

import { placesOf } from '../formations';
import type { FormationId, Pos } from '../types';

/** Longueur et largeur du terrain, en mètres. */
export const W = 105;
export const H = 68;
export const MID = H / 2;
/** Le but : demi-largeur entre les poteaux, et hauteur sous la barre. */
export const GOAL_HALF = 3.66;
export const GOAL_HEIGHT = 2.44;

export interface Vec {
  x: number;
  y: number;
}

/** Part du déplacement du ballon que suit chaque ligne : le bloc coulisse avec le jeu, le gardien à peine. */
export const FOLLOW: Record<Pos, number> = { G: 0.07, D: 0.42, M: 0.52, A: 0.5 };

/**
 * Place de base d'un joueur dans sa formation (son rang parmi ses onze places), ballon au centre du terrain : à la
 * profondeur de son poste précis, à sa place dans sa rangée (voir formations.ts).
 */
export function anchorOf(side: 0 | 1, formation: FormationId, idx: number): Vec {
  const { x, y } = placesOf(formation)[idx];
  return side === 0 ? { x, y } : { x: W - x, y: H - y };
}
