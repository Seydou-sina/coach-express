// Les petites aides du cœur du jeu, écrites une seule fois : bornes, arrondis, pluriels, le nom d'un joueur.

import type { Game, Player } from './types';

/** x ramené entre lo et hi. */
export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
/** Une jauge de 0 à 100 (confiance de la direction, moral, supporters) : arrondie et bornée. */
export const toGauge = (x: number): number => Math.max(0, Math.min(100, Math.round(x)));
/** Une note de joueur : arrondie, de 5 à 99. */
export const clampStat = (x: number): number => Math.max(5, Math.min(99, Math.round(x)));
/** Arrondi au dixième (les montants, en k€). */
export const round1 = (x: number): number => Math.round(x * 10) / 10;
/** « 1 but », « 3 buts » ; `many` pour un pluriel qui ne prend pas de s. */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n > 1 ? many : one}`;
/** Le prénom et le nom d'un joueur. */
export const playerName = (p: Pick<Player, 'first' | 'last'>): string => `${p.first} ${p.last}`;
/** Ajoute un effet au prochain match du joueur, en le combinant avec celui qui est peut-être déjà prévu. */
export function addBoost(g: Game, b: { att: number; def: number; ctl: number; label: string }): void {
  const cur = g.nextBoost;
  g.nextBoost = cur ? { att: cur.att * b.att, def: cur.def * b.def, ctl: cur.ctl * b.ctl, label: `${cur.label} ; ${b.label}` } : b;
}
