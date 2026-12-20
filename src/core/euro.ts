// La Coupe d'Europe : en finissant dans les 2 premiers de Division 1, le club du joueur affronte
// la saison suivante 15 grands clubs étrangers, inventés comme le reste du monde.
// Quatre tours à élimination directe, tirs au but en cas d'égalité.

import { gauss, hashSeed, makeRng, pick, rint, rnd, shuffle, type Rng } from './rng';
import { FORMATION_IDS, STYLES } from './ratings';
import type { Club, Cup, CupTie, Game } from './types';
import { makePlayer, ROUNDS, SQUAD } from './world';

/** Les clubs étrangers ont leur propre « division », hors des 4 divisions du pays. */
export const FOREIGN = 9;
/** Niveau moyen des joueurs des clubs étrangers : au-dessus de la Division 1 (72). */
export const EURO_BASE = 79;
export const EURO_ROUND_NAMES = ['Huitièmes de finale', 'Quarts de finale', 'Demi-finales', 'Finale'];
export const EURO_ROUNDS = EURO_ROUND_NAMES.length;
/** Chaque tour se joue une fois ce nombre de journées de championnat disputées (pas les mêmes que la coupe nationale). */
export const EURO_AT = [4, 9, 13, 17];
/** Prime versée au club du joueur pour chaque tour passé (k€). La dernière récompense la victoire finale (le double d'avant). */
export const EURO_PRIZE = [50, 90, 150, 560];
/** Places qualificatives : les 2 premiers de Division 1. */
export const EURO_SPOTS = 2;

export const emptyEuro = (): Cup => ({ round: EURO_ROUNDS, rounds: [], byes: [], winner: null });

/** Le joueur participe à la Coupe d'Europe cette saison. */
export const inEuro = (g: Game): boolean => g.euro.rounds.length > 0;

/** Clubs étrangers inventés : nom, sigle, pays, couleurs. */
const FOREIGN_CLUBS: [string, string, string, [string, string]][] = [
  ['Real Valdemora', 'VAL', 'Espagne', ['#ffffff', '#7c3aed']],
  ['Atlético San Lorián', 'SLO', 'Espagne', ['#be123c', '#ffffff']],
  ['Inter Castelvecchio', 'CAS', 'Italie', ['#1e3a8a', '#111827']],
  ['Juventina Bellaterra', 'BEL', 'Italie', ['#111827', '#ffffff']],
  ['Borussia Kaltenfeld', 'KAL', 'Allemagne', ['#facc15', '#111827']],
  ['Eintracht Mühlenbach', 'MUH', 'Allemagne', ['#b91c1c', '#111827']],
  ['Sporting Alvarinho', 'ALV', 'Portugal', ['#10b981', '#ffffff']],
  ['Benfica do Monteiro', 'MON', 'Portugal', ['#e63946', '#ffffff']],
  ['Royal Northbridge', 'NOR', 'Angleterre', ['#0ea5e9', '#ffffff']],
  ['Ashworth United', 'ASH', 'Angleterre', ['#7f1d1d', '#93c5fd']],
  ['PSV Dorrestein', 'DOR', 'Pays-Bas', ['#f97316', '#111827']],
  ['Club Ravelsbeke', 'RAV', 'Belgique', ['#1d4ed8', '#111827']],
  ['Dynamo Velikograd', 'VEL', 'Serbie', ['#1e40af', '#ffffff']],
  ['Galata Yenikent', 'YEN', 'Turquie', ['#facc15', '#b91c1c']],
  ['Celtic Glenmorrow', 'GLE', 'Écosse', ['#065f46', '#ffffff']],
];

const FOREIGN_FIRST = [
  'Álvaro', 'Iker', 'Sergio', 'Matteo', 'Lorenzo', 'Giorgio', 'Lukas', 'Jonas', 'Felix', 'João', 'Rui', 'Tiago',
  'Harry', 'Jack', 'Liam', 'Daan', 'Sem', 'Milan', 'Nikola', 'Luka', 'Emre', 'Kerem', 'Callum', 'Ewan',
];
const FOREIGN_LAST = [
  'Herrera', 'Montoya', 'Ortega', 'Bianchi', 'Esposito', 'Ferrara', 'Krüger', 'Hoffmann', 'Brandt', 'Carvalho', 'Pereira',
  'Moura', 'Whitfield', 'Holloway', 'Barnes', 'de Vries', 'Bakker', 'Janssens', 'Petrović', 'Jovanović', 'Yıldız',
  'Aksoy', 'MacLeod', 'Fraser', 'Vasquez', 'Romero', 'Galli', 'Weber', 'Costa', 'Sinclair',
];

/** Crée les 15 clubs étrangers la première fois que le joueur se qualifie. */
export function ensureForeignClubs(g: Game): void {
  if (g.clubs.some((c) => c.division === FOREIGN)) return;
  const rng = makeRng(hashSeed(g.seed, 4040));
  const spread = shuffle(rng, Array.from({ length: FOREIGN_CLUBS.length }, (_, i) => -5 + (10 * i) / (FOREIGN_CLUBS.length - 1)));
  FOREIGN_CLUBS.forEach(([name, short, country, colors], i) => {
    const club: Club = {
      id: g.clubs.length,
      name,
      short,
      country,
      colors,
      division: FOREIGN,
      tactic: { formation: pick(rng, FORMATION_IDS), style: pick(rng, STYLES), mentality: 'equilibre' },
      lineup: [],
    };
    g.clubs.push(club);
    const strength = EURO_BASE + spread[i] + gauss(rng);
    const names = new Set<string>();
    for (const [pos, count] of SQUAD) {
      for (let k = 0; k < count; k++) {
        const p = makePlayer(rng, g.nextPlayerId++, club.id, pos, strength + gauss(rng) * 3.5, rint(rng, 19, 32));
        p.first = pick(rng, FOREIGN_FIRST);
        do p.last = pick(rng, FOREIGN_LAST);
        while (names.has(p.last) && names.size < FOREIGN_LAST.length);
        names.add(p.last);
        g.players.push(p);
      }
    }
  });
}

/** Un nouveau joueur pour un club étranger (après un départ à la retraite) : prénom et nom étrangers. */
export function foreignize(rng: Rng, p: { first: string; last: string }): void {
  p.first = pick(rng, FOREIGN_FIRST);
  p.last = pick(rng, FOREIGN_LAST);
}

function pair(rng: Rng, clubs: number[]): CupTie[] {
  const ties: CupTie[] = [];
  for (let i = 0; i + 1 < clubs.length; i += 2) {
    const aHome = rnd(rng) < 0.5;
    const [a, b] = [clubs[i], clubs[i + 1]];
    ties.push({ home: aHome ? a : b, away: aHome ? b : a, hg: null, ag: null, pens: null });
  }
  return ties;
}

const euroRng = (g: Game, round: number): Rng => makeRng(hashSeed(g.seed, g.season, 800 + round));

/** Tirage des huitièmes : le club du joueur et les 15 clubs étrangers. */
export function drawEuro(g: Game, abroadTop: number[] = []): void {
  // Avec les autres pays (voir countries.ts) : les cinq premiers de chaque première division étrangère. Sans eux, les
  // clubs étrangers inventés pour l'occasion.
  let field: number[];
  if (abroadTop.length >= 15) field = [g.userClubId, ...abroadTop.filter((id) => id !== g.userClubId).slice(0, 15)];
  else {
    ensureForeignClubs(g);
    field = [g.userClubId, ...g.clubs.filter((c) => c.division === FOREIGN).map((c) => c.id)];
  }
  const rng = euroRng(g, 0);
  g.euro = { round: 0, rounds: [pair(rng, shuffle(rng, field))], byes: [], winner: null };
}

export const euroTieWinner = (t: CupTie): number | null => {
  if (t.hg === null || t.ag === null) return null;
  if (t.hg !== t.ag) return t.hg > t.ag ? t.home : t.away;
  if (!t.pens) return null;
  return t.pens[0] > t.pens[1] ? t.home : t.away;
};

/** Un tour de Coupe d'Europe attend d'être joué. */
export const euroDue = (g: Game): boolean =>
  g.euro.round < EURO_ROUNDS && g.euro.round < g.euro.rounds.length && g.round >= EURO_AT[g.euro.round] && g.round < ROUNDS;

/** Le match européen du joueur dans le tour en cours, s'il est encore en lice. */
export function userEuroTie(g: Game): { idx: number; tie: CupTie; side: 0 | 1 } | null {
  if (g.userClubId < 0 || !euroDue(g)) return null;
  const ties = g.euro.rounds[g.euro.round];
  const idx = ties.findIndex((t) => t.home === g.userClubId || t.away === g.userClubId);
  if (idx < 0) return null;
  return { idx, tie: ties[idx], side: ties[idx].home === g.userClubId ? 0 : 1 };
}

/** Une fois tous les matchs du tour joués : les vainqueurs passent, et le tour suivant est tiré au sort. */
export function advanceEuro(g: Game): void {
  const k = g.euro.round;
  const winners = g.euro.rounds[k].map(euroTieWinner).filter((w): w is number => w !== null);
  g.euro.round = k + 1;
  if (k === EURO_ROUNDS - 1) {
    g.euro.winner = winners[0] ?? null;
    return;
  }
  g.euro.rounds.push(pair(euroRng(g, k + 1), shuffle(euroRng(g, k + 11), winners)));
}

/** Le dernier tour atteint par le joueur cette saison (-1 s'il ne participe pas). */
export function euroReached(g: Game): number {
  let reached = -1;
  g.euro.rounds.forEach((ties, k) => {
    if (ties.some((t) => t.home === g.userClubId || t.away === g.userClubId)) reached = k;
  });
  return reached;
}

/** Où en est le joueur dans la Coupe d'Europe, en une phrase. */
export function euroStatus(g: Game): string {
  const me = g.userClubId;
  if (!inEuro(g)) return `Finis dans les ${EURO_SPOTS} premiers de Division 1 pour jouer la Coupe d'Europe la saison suivante.`;
  if (g.euro.winner === me) return "Tu as remporté la Coupe d'Europe !";
  for (let k = 0; k < g.euro.rounds.length; k++) {
    const tie = g.euro.rounds[k].find((t) => t.home === me || t.away === me);
    if (!tie) break;
    const w = euroTieWinner(tie);
    if (w !== null && w !== me) return `Éliminé en ${EURO_ROUND_NAMES[k].toLowerCase()} par ${g.clubs[w].name}.`;
    if (w === null) return `Prochain tour : ${EURO_ROUND_NAMES[k].toLowerCase()}, après la journée ${EURO_AT[k]}.`;
  }
  return g.euro.winner !== null ? `${g.clubs[g.euro.winner].name} a remporté la Coupe d'Europe.` : 'Coupe d’Europe en cours.';
}
