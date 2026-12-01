// Le moral des joueurs du club (0 à 100) : il monte avec les victoires et le temps de jeu, baisse quand un bon joueur
// reste en tribune ou qu'une promesse n'est pas tenue. En match, un moral au top vaut jusqu'à 2 points de niveau,
// un moral au plus bas en coûte jusqu'à 3. Un entretien individuel peut le relever.

import { formBonus } from './form';
import type { Game, Player } from './types';
import { ROUNDS } from './world';

export const MORALE_START = 60;
/** Un entretien individuel par joueur toutes les 3 journées au plus. */
export const TALK_EVERY = 3;

const clamp = (x: number): number => Math.max(0, Math.min(100, Math.round(x)));
export const moraleOf = (p: Player): number => p.morale ?? MORALE_START;

/** Points de niveau en plus (ou en moins) en match. Les joueurs de l'ordinateur n'ont pas de moral : effet nul. */
export const moraleBonus = (p: Player): number => (p.morale === undefined ? 0 : Math.max(-3, Math.min(2, (p.morale - MORALE_START) / 12)));

/** Tout ce qui fait qu'un joueur vaut, ce jour-là, plus ou moins que ses notes : son moral et sa forme (voir form.ts). */
export const dayBonus = (p: Player): number => moraleBonus(p) + formBonus(p);

export function moraleWord(m: number): { word: string; cls: string } {
  if (m >= 80) return { word: 'au top', cls: 'money-good' };
  if (m >= 60) return { word: 'bon', cls: 'money-good' };
  if (m >= 40) return { word: 'moyen', cls: '' };
  if (m >= 25) return { word: 'en baisse', cls: 'money-bad' };
  return { word: 'au plus bas', cls: 'money-bad' };
}

const mine = (g: Game): Player[] => g.players.filter((p) => p.clubId === g.userClubId);

/**
 * Après un match du club : le résultat pour tous ; du temps de jeu pour ceux qui ont joué ; de la frustration pour les
 * bons joueurs restés en tribune ; l'homme du match aux anges. Le moral revient doucement vers la normale.
 */
export function moraleAfterMatch(g: Game, result: 'win' | 'draw' | 'loss', played: Set<number>, motm: number | null): void {
  const squad = mine(g);
  const best18 = new Set([...squad].sort((a, b) => b.att + b.def + b.phy + b.men - (a.att + a.def + a.phy + a.men)).slice(0, 18).map((p) => p.id));
  for (const p of squad) {
    let m = moraleOf(p);
    m += result === 'win' ? 3 : result === 'loss' ? -3 : 0;
    if (played.has(p.id)) m += 2;
    else if (!(p.out ?? 0) && !(p.banned ?? 0)) m -= best18.has(p.id) ? 2 : 1;
    if (p.id === motm) m += 5;
    m += (MORALE_START - m) * 0.08;
    p.morale = clamp(m);
  }
}

export const canTalk = (g: Game, p: Player): boolean => p.talked === undefined || g.season * 100 + g.round - p.talked >= TALK_EVERY;

/** Un entretien individuel : un joueur au moral bas en a bien besoin, un joueur heureux un peu moins. */
export function talkTo(g: Game, playerId: number): string | null {
  const p = mine(g).find((x) => x.id === playerId);
  if (!p || !canTalk(g, p)) return null;
  const before = moraleOf(p);
  p.morale = clamp(before + (before < 50 ? 12 : 5));
  p.talked = g.season * 100 + g.round;
  return before < 50
    ? `${p.first} ${p.last} sort de ton bureau rassuré : son moral remonte.`
    : `${p.first} ${p.last} apprécie l'attention, même si tout va bien pour lui.`;
}

/** Une promesse de temps de jeu : jouer au moins la moitié des matchs de championnat qui restent. */
export function makePromise(g: Game, p: Player): void {
  const left = ROUNDS - g.round;
  p.promise = left >= 4 ? { season: g.season, apps: p.apps + Math.ceil(left / 2) } : { season: g.season + 1, apps: Math.ceil(ROUNDS / 2) };
}

/** En fin de saison : les promesses de la saison sont tenues ou non. */
export function checkPromises(g: Game): string[] {
  const notes: string[] = [];
  for (const p of mine(g)) {
    if (!p.promise || p.promise.season !== g.season) continue;
    if (p.apps >= p.promise.apps) {
      p.morale = clamp(moraleOf(p) + 10);
      notes.push(`Promesse tenue : ${p.first} ${p.last} a eu son temps de jeu.`);
    } else {
      p.morale = clamp(moraleOf(p) - 30);
      notes.push(`Promesse non tenue : ${p.first} ${p.last} (${p.apps} matchs sur ${p.promise.apps} promis) t'en veut.`);
    }
    delete p.promise;
  }
  return notes;
}
