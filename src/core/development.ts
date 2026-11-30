// Le plan de progression des joueurs du club : un axe de travail (la note qui progresse en priorité)
// et la reconversion à un autre poste, qui prend quelques journées.

import { round1 } from './economy';
import { SOLID, staffLevel } from './staff';
import { ovr, trueLevel } from './ratings';
import { rnd, weighted, type Rng } from './rng';
import type { Game, Player, Pos, StatKey } from './types';

export const STATS: StatKey[] = ['att', 'def', 'phy', 'men'];
export const STAT_LABEL: Record<StatKey, string> = { att: 'Attaque', def: 'Défense', phy: 'Physique', men: 'Mental' };
/** Part des progrès qui vont à l'axe de travail choisi. */
export const FOCUS_SHARE = 0.7;
/** Ce qui compte pour le niveau à chaque poste, pour conseiller un axe de travail. */
export const KEY_STATS: Record<Pos, StatKey[]> = { G: ['def', 'men'], D: ['def', 'phy'], M: ['att', 'def'], A: ['att', 'phy'] };

/** La note qui progresse : l'axe de travail le plus souvent, sinon selon le poste. */
export function pickStat(p: Player, rng: Rng, byPost: number[]): StatKey {
  if (p.focus && rnd(rng) < FOCUS_SHARE) return p.focus;
  return STATS[weighted(rng, byPost)];
}

export function setFocus(g: Game, playerId: number, focus: StatKey | null): boolean {
  const p = g.players.find((x) => x.id === playerId && x.clubId === g.userClubId);
  if (!p) return false;
  if (focus) p.focus = focus;
  else delete p.focus;
  return true;
}

// ---------- Reconversion ----------

/** Niveau qu'aurait le joueur s'il était formé à ce poste. */
export const levelIfRetrained = (p: Player, pos: Pos): number => Math.round(trueLevel({ ...p, pos }, pos));

export const canRetrain = (p: Player, to: Pos): boolean => p.pos !== 'G' && to !== 'G' && to !== p.pos;

/** Durée de la reconversion, en journées : plus courte pour un jeune, avec un bon centre d'entraînement et un adjoint. */
export function retrainRounds(g: Game, p: Player): number {
  const base = p.age <= 21 ? 4 : p.age <= 25 ? 6 : p.age <= 28 ? 8 : 10;
  return Math.max(2, base - Math.floor((g.buildings.entrainement - 1) / 2) - (staffLevel(g, 'adjoint') >= SOLID ? 1 : 0));
}

export function startRetrain(g: Game, playerId: number, to: Pos): boolean {
  const p = g.players.find((x) => x.id === playerId && x.clubId === g.userClubId);
  if (!p || !canRetrain(p, to)) return false;
  const n = retrainRounds(g, p);
  p.retrain = { to, left: n, total: n };
  return true;
}

export function stopRetrain(g: Game, playerId: number): boolean {
  const p = g.players.find((x) => x.id === playerId && x.clubId === g.userClubId);
  if (!p?.retrain) return false;
  delete p.retrain;
  return true;
}

/** Après chaque journée : les reconversions avancent ; une fois finie, le joueur change de poste. */
export function developmentAfterRound(g: Game): string[] {
  if (g.userClubId < 0) return [];
  const notes: string[] = [];
  for (const p of g.players) {
    if (p.clubId !== g.userClubId || !p.retrain) continue;
    p.retrain.left--;
    if (p.retrain.left > 0) continue;
    const before = ovr(p);
    const from = p.pos;
    p.pos = p.retrain.to;
    delete p.retrain;
    // Sa marge de progression reste la même à son nouveau poste.
    const after = ovr(p);
    p.pot = Math.max(after, Math.min(95, p.pot + after - before));
    const club = g.clubs[g.userClubId];
    if (club.lineup.includes(p.id)) club.lineup = [];
    notes.push(`${p.first} ${p.last} a fini sa reconversion : ${POST_WORD[from]} hier, ${POST_WORD[p.pos]} aujourd'hui (niveau ${after}).`);
  }
  return notes;
}

const POST_WORD: Record<Pos, string> = { G: 'gardien', D: 'défenseur', M: 'milieu', A: 'attaquant' };

/** Part d'avancement d'une reconversion, de 0 à 1. */
export const retrainShare = (p: Player): number => (p.retrain ? round1(1 - p.retrain.left / p.retrain.total) : 0);
