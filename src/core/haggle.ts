// La négociation, partout où il y a une vente : une offre reçue, un achat sur le marché ou chez le scout, le complément
// d'argent d'un échange (la proposition à un club a la sienne, dans proposals.ts, sur le même principe).
// Tu fais une proposition ; si elle tient dans la limite de l'autre partie, c'est l'accord. Sinon, elle fait un pas vers
// toi (son offre monte, ou son prix baisse), sans jamais revenir en arrière. Après 4 propositions sans accord, elle met fin
// aux négociations. Une proposition démesurée l'agace : elle compte double.

import { ovr } from './ratings';
import type { Game, Haggle, Player } from './types';

export const MAX_TRIES = 4;
/** Les joueurs d'exception (niveau 91 et plus) : la négociation peut dépasser leur valeur. */
export const ELITE_LEVEL = 91;
export const isElite = (p: Player): boolean => ovr(p) >= ELITE_LEVEL;

/** Le chemin parcouru par l'autre partie vers sa limite, après chaque proposition sans accord. */
const STEPS = [0.35, 0.65, 0.85];

export type HaggleOutcome =
  | { kind: 'accord'; price: number }
  | { kind: 'contre'; offer: number; tries: number; left: number }
  | { kind: 'rupture' };

/** La négociation est-elle encore en cours (elle tient jusqu'au prochain match) ? */
export const live = (g: Game, h: Haggle | null | undefined): h is Haggle => !!h && h.season === g.season && h.round === g.round;

/**
 * Un tour de négociation.
 * - `open` : la position de départ de l'autre partie (son offre, ou son prix) ;
 * - `limit` : ce qu'elle acceptera au mieux (le plus qu'elle paiera, ou le moins qu'elle demandera) — caché au joueur ;
 * - `otherSells` : l'autre partie vend (elle veut un prix haut) ; sinon elle achète (elle veut un prix bas).
 */
export function haggleTurn(
  g: Game,
  current: Haggle | null | undefined,
  ask: number,
  open: number,
  limit: number,
  otherSells: boolean,
): { outcome: HaggleOutcome; state: Haggle | null } {
  const price = Math.round(ask);
  const ok = otherSells ? price >= limit : price <= limit;
  if (ok) return { outcome: { kind: 'accord', price }, state: null };
  const prev = live(g, current) ? current : null;
  // Démesuré : moitié moins que sa limite quand elle vend, deux fois plus quand elle achète (l'écart compte, pas le signe).
  const insult = otherSells ? price < limit - Math.abs(limit) * 0.5 : price > limit + Math.abs(limit);
  const tries = Math.min(MAX_TRIES, (prev?.tries ?? 0) + (insult ? 2 : 1));
  if (tries >= MAX_TRIES) return { outcome: { kind: 'rupture' }, state: null };
  const target = open + (limit - open) * STEPS[tries - 1];
  // Un pas vers toi, jamais en arrière.
  const offer = otherSells ? Math.min(prev?.offer ?? open, Math.round(target)) : Math.max(prev?.offer ?? open, Math.round(target));
  const state: Haggle = { tries, offer, season: g.season, round: g.round, history: [...(prev?.history ?? []), { ask: price, offer }] };
  return { outcome: { kind: 'contre', offer, tries, left: MAX_TRIES - tries }, state };
}
