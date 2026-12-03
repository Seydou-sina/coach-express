// Le vestiaire : sa hiérarchie et sa cohésion.
//
// La hiérarchie : chaque joueur du club a une influence (meneur, expérience, ancienneté au club, capitanat, statut de
// star). Les trois plus influents sont les cadres. Leur humeur déteint sur le groupe : des cadres heureux tirent le moral
// de tous vers le haut et soudent l'équipe, des cadres malheureux plombent l'ambiance.
//
// La cohésion (de 0 à 100) : chaque journée, elle va vers ce que valent l'humeur des cadres et la forme du moment (une
// équipe qui gagne, aux cadres heureux, vers 70 ; une équipe en crise, aux cadres mécontents, vers 30 ; sinon autour de
// 50). Par-dessus, des chocs : les arrivées en nombre, les départs (bien plus quand un cadre s'en va), le choix du
// capitaine, une bagarre. Elle compte en match : de −1 à +1 point de niveau pour tous les joueurs (50 : rien ; 80 et
// plus : +1 ; 20 et moins : −1). Une première version la faisait monter de 1,5 par journée « passée ensemble » : presque
// toutes les équipes dépassaient 80 en cours de saison, un point de niveau offert quoi qu'on fasse. Le vestiaire réagit aussi aux décisions de
// l'entraîneur : le choix du capitaine, la vente d'un cadre. Seule l'équipe du joueur a un vestiaire : les clubs de
// l'ordinateur n'en ont pas (aucun effet), comme ils n'ont pas de moral.

import { hasTrait } from './character';
import { form, squadOf, validLineup } from './game';
import { tell } from './inbox';
import { moraleOf } from './morale';
import { ovr } from './ratings';
import type { Game, Player } from './types';

export const COHESION_START = 50;
/** Le nombre de cadres du vestiaire. */
export const CADRES = 3;

/** Ce qui a fait bouger la cohésion dernièrement. */
export interface CohesionStep {
  season: number;
  /** Après quelle journée (0 : avant la première). */
  round: number;
  delta: number;
  text: string;
}

export interface Dressing {
  cohesion: number;
  /** L'effectif à la dernière journée : pour voir qui est arrivé et qui est parti depuis. */
  roster: number[];
  /** Les cadres à la dernière journée (un départ parmi eux secoue le vestiaire). */
  cadres: number[];
  log: CohesionStep[];
}

const LOG_SIZE = 8;
const clamp = (x: number, lo = 0, hi = 100): number => Math.max(lo, Math.min(hi, x));
const full = (p: Player): string => `${p.first} ${p.last}`;

export const cohesionOf = (g: Game): number => g.dressing?.cohesion ?? COHESION_START;

/** Ce que vaut la cohésion en match : de −1 à +1 point de niveau pour tous les joueurs de l'équipe. */
export const spiritOf = (g: Game): number => Math.round(clamp((cohesionOf(g) - COHESION_START) / 30, -1, 1) * 10) / 10;

export function cohesionWord(c: number): { word: string; tone: 'good' | 'warn' | 'bad' | undefined } {
  if (c >= 80) return { word: 'soudé', tone: 'good' };
  if (c >= 60) return { word: 'uni', tone: 'good' };
  if (c >= 40) return { word: 'correct', tone: undefined };
  if (c >= 20) return { word: 'divisé', tone: 'warn' };
  return { word: 'en crise', tone: 'bad' };
}

/** Le capitaine du club : celui choisi, sinon le joueur au meilleur mental du onze. */
export function clubCaptain(g: Game): number | undefined {
  const club = g.clubs[g.userClubId];
  const squad = squadOf(g, club.id);
  if (club.tactic.captain !== undefined && squad.some((p) => p.id === club.tactic.captain)) return club.tactic.captain;
  const on = new Set(validLineup(g, club));
  return [...squad].filter((p) => on.has(p.id)).sort((a, b) => b.men - a.men || a.id - b.id)[0]?.id;
}

/** L'influence d'un joueur dans le vestiaire, et ce qui la fait. */
export function influenceOf(g: Game, p: Player, captain = clubCaptain(g), stars = starsOf(g)): { score: number; why: string[] } {
  const why: string[] = [];
  let score = 0;
  if (hasTrait(p, 'meneur')) {
    score += 30;
    why.push('meneur');
  }
  if (p.age > 22) score += Math.min(20, (p.age - 22) * 2.5);
  if (p.age >= 29) why.push('expérimenté');
  const apps = g.legends.find((l) => l.id === p.id)?.apps ?? 0;
  score += Math.min(25, apps / 3);
  if (apps >= 30) why.push(`${apps} matchs au club`);
  if (p.id === captain) {
    score += 15;
    why.push('capitaine');
  }
  if (stars.has(p.id)) {
    score += 10;
    why.push('star');
  }
  if (hasTrait(p, 'fidele')) score += 5;
  return { score, why };
}

/** Les trois meilleurs joueurs du club. */
function starsOf(g: Game): Set<number> {
  return new Set([...squadOf(g, g.userClubId)].sort((a, b) => ovr(b) - ovr(a) || a.id - b.id).slice(0, 3).map((p) => p.id));
}

/** Les cadres du vestiaire : les plus influents, du plus au moins influent. */
export function cadresOf(g: Game): { p: Player; score: number; why: string[] }[] {
  const captain = clubCaptain(g);
  const stars = starsOf(g);
  return squadOf(g, g.userClubId)
    .filter((p) => !p.loanIn)
    .map((p) => ({ p, ...influenceOf(g, p, captain, stars) }))
    .sort((a, b) => b.score - a.score || a.p.id - b.p.id)
    .slice(0, CADRES);
}

function dressingOf(g: Game): Dressing {
  return (g.dressing ??= { cohesion: COHESION_START, roster: squadOf(g, g.userClubId).map((p) => p.id), cadres: cadresOf(g).map((c) => c.p.id), log: [] });
}

/** Fait bouger la cohésion, et garde la raison. */
export function shiftCohesion(g: Game, delta: number, text: string, after = g.round): void {
  if (delta === 0) return;
  const d = dressingOf(g);
  const before = d.cohesion;
  d.cohesion = Math.round(clamp(d.cohesion + delta) * 10) / 10;
  const real = Math.round((d.cohesion - before) * 10) / 10;
  if (real === 0) return;
  // La même raison deux fois de suite (la dérive de chaque journée) ne fait qu'une ligne : les vrais événements restent en vue.
  const last = d.log[0];
  if (last && last.text === text && last.season === g.season) {
    last.delta = Math.round((last.delta + real) * 10) / 10;
    last.round = after;
    if (last.delta === 0) d.log.shift();
    return;
  }
  d.log = [{ season: g.season, round: after, delta: real, text }, ...d.log].slice(0, LOG_SIZE);
}

/** Où va la cohésion : l'humeur des cadres (60 : rien) et la forme des cinq derniers matchs (une victoire +2, une défaite −2). */
export function cohesionTarget(g: Game): number {
  const cadres = cadresOf(g);
  const mood = cadres.reduce((s, c) => s + moraleOf(c.p), 0) / Math.max(1, cadres.length);
  const run = form(g, g.userClubId, 5).reduce((s, l) => s + (l === 'V' ? 2 : l === 'D' ? -2 : 0), 0);
  return clamp(COHESION_START + (mood - 60) / 2 + run, 15, 85);
}

/**
 * Après chaque match de championnat du club : la cohésion va d'un cinquième vers sa cible ; les arrivées et les départs
 * depuis la dernière journée la secouent ; l'humeur des cadres déteint sur le moral des autres. Renvoie les nouvelles à
 * annoncer.
 */
export function dressingAfterMatch(g: Game, _result: 'win' | 'draw' | 'loss'): string[] {
  if (g.userClubId < 0) return [];
  const d = dressingOf(g);
  // La journée qu'on vient de jouer (g.round compte encore à partir de 0 pendant qu'on la traite).
  const after = g.round + 1;
  const notes: string[] = [];
  const squad = squadOf(g, g.userClubId);
  const now = new Set(squad.map((p) => p.id));
  const before = new Set(d.roster);
  // Les arrivées : chacune demande un temps d'adaptation au groupe (au plus −8 d'un coup).
  const arrived = squad.filter((p) => !before.has(p.id));
  if (arrived.length > 0) shiftCohesion(g, -Math.min(8, 2 * arrived.length), arrived.length === 1 ? `Arrivée de ${arrived[0].last}` : `${arrived.length} arrivées`, after);
  // Les départs : un cadre qui s'en va secoue tout le vestiaire.
  const gone = d.roster.filter((id) => !now.has(id));
  const cadresGone = gone.filter((id) => d.cadres.includes(id));
  if (cadresGone.length > 0) {
    shiftCohesion(g, -8 * cadresGone.length, cadresGone.length === 1 ? 'Départ d’un cadre' : 'Départ de cadres', after);
    for (const q of squad) q.morale = clamp(moraleOf(q) - 3 * cadresGone.length);
    notes.push(`Le vestiaire accuse le coup : ${cadresGone.length === 1 ? 'un de ses cadres est parti' : 'plusieurs de ses cadres sont partis'}. Cohésion et moral en baisse.`);
  }
  const others = gone.length - cadresGone.length;
  if (others > 0) shiftCohesion(g, -Math.min(4, others), others === 1 ? 'Un départ' : `${others} départs`, after);
  // La cohésion va vers ce que valent l'humeur des cadres et la forme du moment.
  const drift = Math.round(((cohesionTarget(g) - d.cohesion) / 5) * 10) / 10;
  shiftCohesion(g, drift, 'Les résultats et l’humeur des cadres', after);
  // L'humeur des cadres déteint sur le moral des autres.
  const cadres = cadresOf(g);
  const mood = cadres.reduce((s, c) => s + moraleOf(c.p), 0) / Math.max(1, cadres.length);
  const ids = new Set(cadres.map((c) => c.p.id));
  if (mood >= 70) {
    for (const q of squad) if (!ids.has(q.id)) q.morale = clamp(moraleOf(q) + 1);
  } else if (mood <= 40) {
    for (const q of squad) if (!ids.has(q.id)) q.morale = clamp(moraleOf(q) - 1);
    const worst = [...cadres].sort((a, b) => moraleOf(a.p) - moraleOf(b.p))[0];
    if (worst && moraleOf(worst.p) <= 35) notes.push(`${full(worst.p)}, un cadre du vestiaire, plombe l'ambiance : son moral déteint sur le groupe.`);
  }
  d.roster = [...now];
  d.cadres = cadres.map((c) => c.p.id);
  return notes;
}

/** L'intersaison : la cohésion se garde en partie, l'effectif et les cadres sont relus. */
export function dressingSeasonEnd(g: Game): void {
  if (g.userClubId < 0) return;
  const d = dressingOf(g);
  d.cohesion = Math.round((COHESION_START + (d.cohesion - COHESION_START) * 0.6) * 10) / 10;
  d.roster = squadOf(g, g.userClubId).map((p) => p.id);
  d.cadres = cadresOf(g).map((c) => c.p.id);
  d.log = [];
}

/** Le vestiaire réagit au choix d'un nouveau capitaine : un cadre rassure, un autre froisse les cadres. */
export function captainChosen(g: Game, before: number | undefined, after: number | undefined): void {
  if (before === after || after === undefined || g.userClubId < 0) return;
  const p = squadOf(g, g.userClubId).find((x) => x.id === after);
  if (!p) return;
  const cadres = cadresOf(g).filter((c) => c.p.id !== after);
  // Le capitanat compte dans l'influence : on regarde ce qu'il était avant d'avoir le brassard.
  const was = influenceOf(g, p, before).score;
  const lowest = cadres.length > 0 ? Math.min(...cadres.map((c) => influenceOf(g, c.p, before).score)) : 0;
  if (was >= lowest) {
    shiftCohesion(g, 2, `${p.last} capitaine`);
    tell(g, `${full(p)} reçoit le brassard : le vestiaire approuve, c'est l'un de ses cadres.`);
  } else {
    shiftCohesion(g, -3, `${p.last} capitaine`);
    for (const c of cadres) c.p.morale = clamp(moraleOf(c.p) - 4);
    tell(g, `${full(p)} reçoit le brassard : les cadres du vestiaire (${cadres.map((c) => c.p.last).join(', ')}) l'auraient voulu pour l'un d'eux.`);
  }
}
