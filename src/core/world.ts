// Création du monde : 4 divisions de 10 clubs, 18 joueurs par club.

import { CITIES, COLORS, FIRST_NAMES, LAST_NAMES, PREFIXES } from './data';
import { emptyScouting } from './scout';
import { emptyStaff } from './staff';
import { gauss, hashSeed, makeRng, pick, rint, rnd, shuffle, type Rng } from './rng';
import { FORMATION_IDS, ovr, STYLES } from './ratings';
import { roundRobin } from './schedule';
import type { Club, Fixture, FormationId, Game, Player, Pos } from './types';

export const DIVISIONS = 4;
export const CLUBS_PER_DIV = 10;
export const ROUNDS = (CLUBS_PER_DIV - 1) * 2;
export const DIV_NAMES = ['Division 1', 'Division 2', 'Division 3', 'Division 4'];
/** Niveau moyen des joueurs de chaque division. */
export const DIV_BASE = [72, 64, 56, 48];
/** Clubs qui montent et qui descendent à la fin de la saison. */
export const MOVES = 2;

export const SQUAD: [Pos, number][] = [['G', 2], ['D', 6], ['M', 6], ['A', 4]];
const clampStat = (x: number): number => Math.max(5, Math.min(99, Math.round(x)));

export function makePlayer(rng: Rng, id: number, clubId: number, pos: Pos, level: number, age: number): Player {
  const L = level + (age <= 19 ? -6 : age <= 21 ? -3 : age >= 32 ? -2 : 0);
  const n = (): number => gauss(rng) * 4;
  let att: number, def: number, phy: number, men: number;
  switch (pos) {
    case 'G':
      [att, def, phy, men] = [L - 35, L + 1, L - 5, L - 2];
      break;
    case 'D':
      [att, def, phy, men] = [L - 18, L + 3, L - 1, L - 4];
      break;
    case 'M':
      [att, def, phy, men] = [L, L - 2, L - 1, L + 4];
      break;
    default:
      [att, def, phy, men] = [L + 3, L - 22, L - 2, L - 6];
  }
  const p: Player = {
    id, clubId, pos, age,
    first: pick(rng, FIRST_NAMES),
    last: pick(rng, LAST_NAMES),
    att: clampStat(att + n()),
    def: clampStat(def + n()),
    phy: clampStat(phy + n()),
    men: clampStat(men + n()),
    pot: 0,
    goals: 0,
    apps: 0,
  };
  // Marge de progression : quelques jeunes sont de vraies pépites.
  const margin = age <= 20 ? rint(rng, 2, 14) : age <= 23 ? rint(rng, 0, 8) : age <= 26 ? rint(rng, 0, 3) : 0;
  p.pot = Math.min(95, ovr(p) + margin);
  return p;
}

/** Sigle de 3 lettres, différent pour chaque club. */
function shortName(city: string, taken: Set<string>): string {
  const letters = city.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
  for (let i = 2; i < letters.length; i++) {
    const s = letters.slice(0, 2) + letters[i];
    if (!taken.has(s)) {
      taken.add(s);
      return s;
    }
  }
  return letters.slice(0, 3);
}

export function makeFixtures(clubs: Club[], seed: number, season: number): Fixture[][] {
  const out: Fixture[][] = [];
  for (let d = 0; d < DIVISIONS; d++) {
    const ids = clubs.filter((c) => c.division === d).map((c) => c.id);
    out.push(roundRobin(ids, makeRng(hashSeed(seed, season, d, 77))));
  }
  return out;
}

export function createWorld(seed: number): Game {
  const rng = makeRng(seed);
  const cities = shuffle(rng, [...CITIES]).slice(0, DIVISIONS * CLUBS_PER_DIV);
  const clubs: Club[] = [];
  const players: Player[] = [];
  let pid = 1;
  const shorts = new Set<string>();

  for (let d = 0; d < DIVISIONS; d++) {
    // Dans une division, les clubs vont d'environ -4 à +4 autour du niveau moyen.
    const spread = shuffle(rng, Array.from({ length: CLUBS_PER_DIV }, (_, i) => -4 + (8 * i) / (CLUBS_PER_DIV - 1)));
    for (let i = 0; i < CLUBS_PER_DIV; i++) {
      const id = clubs.length;
      const city = cities[id];
      const formation: FormationId = rnd(rng) < 0.5 ? pick(rng, ['4-4-2', '4-3-3'] as const) : pick(rng, FORMATION_IDS);
      clubs.push({
        id,
        name: `${pick(rng, PREFIXES)} ${city}`,
        short: shortName(city, shorts),
        colors: COLORS[(id * 7 + rint(rng, 0, 2)) % COLORS.length],
        division: d,
        tactic: { formation, style: pick(rng, STYLES), mentality: 'equilibre' },
        lineup: [],
      });
      const strength = DIV_BASE[d] + spread[i] + gauss(rng);
      // Pas deux joueurs du même nom dans un club : les commentaires restent clairs.
      const names = new Set<string>();
      for (const [pos, count] of SQUAD) {
        for (let k = 0; k < count; k++) {
          const p = makePlayer(rng, pid++, id, pos, strength + gauss(rng) * 3.5, rint(rng, 17, 33));
          for (let tries = 0; names.has(p.last) && tries < 20; tries++) p.last = pick(rng, LAST_NAMES);
          names.add(p.last);
          players.push(p);
        }
      }
    }
  }

  return {
    version: 15,
    seed,
    season: 1,
    round: 0,
    userClubId: -1,
    nextPlayerId: pid,
    clubs,
    players,
    fixtures: makeFixtures(clubs, seed, 1),
    history: [],
    cash: 0,
    buildings: { stade: 1, entrainement: 1, formation: 1, medical: 1 },
    market: [],
    youth: [],
    offer: null,
    report: null,
    notice: null,
    rivalId: -1,
    fans: 50,
    rewards: null,
    story: null,
    nextBoost: null,
    legends: [],
    records: { bigWin: null, streak: 0, bestStreak: 0, unbeaten: 0, bestUnbeaten: 0, wins: 0, played: 0 },
    badges: [],
    cup: { round: 6, rounds: [], byes: [], winner: null },
    cupWins: [],
    staff: emptyStaff(),
    scouting: emptyScouting(),
    free: [],
    mercato: [],
    euro: { round: 4, rounds: [], byes: [], winner: null },
    euroWins: [],
    objectives: [],
  };
}
