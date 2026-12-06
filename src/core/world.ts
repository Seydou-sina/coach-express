// Création du monde : 4 divisions de 10 clubs, 18 joueurs par club.

import { COLORS, FIRST_NAMES, LAST_NAMES } from './data';
import { COUNTRY, COUNTRY_IDS, divisionCode, type CountryData, type CountryId } from './countries';
import { gauss, hashSeed, makeRng, pick, rint, rnd, shuffle, type Rng } from './rng';
import { autoLineup, FORMATION_IDS, levelIn, ovr, STYLES } from './ratings';
import { roundRobin } from './schedule';
import type { Club, Fixture, FormationId, Game, Player, Pos, Scouting, Staff } from './types';
import { clampStat } from './util';

export const DIVISIONS = 4;
export const CLUBS_PER_DIV = 10;
export const ROUNDS = (CLUBS_PER_DIV - 1) * 2;
export const DIV_NAMES = ['Division 1', 'Division 2', 'Division 3', 'Division 4'];
/** Niveau moyen des joueurs de chaque division. */
export const DIV_BASE = [72, 64, 56, 48];
/** Clubs qui montent et qui descendent à la fin de la saison. */
export const MOVES = 2;

export const SQUAD: [Pos, number][] = [['G', 2], ['D', 6], ['M', 6], ['A', 4]];

/** Le nombre de joueurs d'un effectif de départ. */
const SQUAD_SIZE = SQUAD.reduce((t, [, count]) => t + count, 0);
/** Ce qu'une autre formation doit apporter de plus au niveau du onze (points) pour qu'un entraîneur renonce à son idée. */
const FORMATION_SWITCH = 0.6;

/** Les formations voisines de chacune : celles qu'un entraîneur essaie quand la sienne ne convient pas à ses joueurs. */
const COUSINS: Record<FormationId, readonly FormationId[]> = {
  '4-4-2': ['4-3-1-2', '4-2-3-1', '4-3-3'],
  '4-3-3': ['3-4-3', '4-2-3-1', '4-4-2'],
  '3-5-2': ['3-4-3', '5-3-2', '4-3-1-2'],
  '5-3-2': ['5-4-1', '3-5-2', '4-3-1-2'],
  '4-5-1': ['4-2-3-1', '4-1-4-1', '4-3-3'],
  '4-2-3-1': ['4-5-1', '4-3-3', '4-1-4-1'],
  '4-1-4-1': ['4-5-1', '4-2-3-1', '4-4-2'],
  '4-3-1-2': ['4-4-2', '4-3-3', '3-5-2'],
  '3-4-3': ['4-3-3', '3-5-2', '4-4-2'],
  '5-4-1': ['5-3-2', '4-5-1', '4-4-2'],
};

/**
 * La formation qui convient à un effectif : celle que l'entraîneur avait en tête, sauf si une formation voisine donne un
 * onze nettement meilleur.
 */
export function fittingFormation(squad: Player[], wanted: FormationId): FormationId {
  const byId = new Map(squad.map((p) => [p.id, p]));
  const level = (f: FormationId): number => {
    const on = autoLineup(squad, f);
    return on.reduce((t, id, i) => t + (byId.has(id) ? levelIn(byId.get(id)!, f, i) : 0), 0) / Math.max(1, on.length);
  };
  let best = wanted;
  let top = level(wanted) + FORMATION_SWITCH;
  for (const f of COUSINS[wanted]) {
    const v = level(f);
    if (v > top) {
      top = v;
      best = f;
    }
  }
  return best;
}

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

/** Le premier identifiant des joueurs des championnats étrangers : une série à part, qui laisse celle du pays du joueur inchangée. */
export const ABROAD_ID_BASE = 10_000_000;

/** Les calendriers d'un pays (`slot` : son rang, 0 pour celui du joueur), division par division. */
export function leagueFixtures(clubs: Club[], seed: number, season: number, slot: number): Fixture[][] {
  return Array.from({ length: DIVISIONS }, (_, tier) => {
    const code = divisionCode(slot, tier);
    const ids = clubs.filter((c) => c.division === code).map((c) => c.id);
    return roundRobin(ids, makeRng(hashSeed(seed, season, code, 77)));
  });
}

/** Un joueur aux nom et prénom de ce pays (le tirage de `makePlayer` est celui de la France). */
export function nameFor(rng: Rng, p: Player, country: CountryData): void {
  p.first = pick(rng, country.first);
  p.last = pick(rng, country.last);
}

/**
 * Combien le hasard bouscule l'ordre des villes par taille : une ville ne passe que devant celles qui la suivent de
 * moins de 8 places. Les trois plus grandes commencent toujours en première division, celles d'après la 17e jamais.
 */
export const SIZE_SLACK = 8;

/**
 * Les 40 villes d'un pays, de la première division à la dernière : la liste du pays va de la plus grande à la plus
 * petite, et le hasard la bouscule un peu. Le mélange est celui d'avant (il ne fait que départager les villes) : le
 * reste du tirage, les joueurs compris, ne change pas.
 */
function citiesBySize(rng: Rng, all: readonly string[]): string[] {
  const shuffled = shuffle(rng, [...all]);
  const rank = new Map(shuffled.map((city, pos) => [city, all.indexOf(city) + (SIZE_SLACK * pos) / all.length]));
  return [...all].sort((a, b) => rank.get(a)! - rank.get(b)!).slice(0, DIVISIONS * CLUBS_PER_DIV);
}

/**
 * Le préfixe d'un club, parmi ceux qu'aucun vrai club de sa ville ne porte (pas d'« Olympique » à Marseille) : aucun
 * nom n'est celui d'un vrai club. Le tirage est celui d'avant, réparti sur les préfixes permis : rien d'autre ne bouge.
 */
function clubPrefix(rng: Rng, country: CountryData, city: string): string {
  const avoid = country.avoid[city] ?? [];
  const allowed = country.prefixes.filter((p) => !avoid.includes(p));
  return allowed[Math.floor(rnd(rng) * country.prefixes.length) % allowed.length];
}

/**
 * Les 4 divisions de 10 clubs d'un pays, ajoutées aux clubs et aux joueurs : `slot` est son rang (0 : le pays du
 * joueur, aux divisions 0 à 3), `nextId` donne les identifiants des joueurs. Les clubs portent le nom d'une vraie ville,
 * les grandes en haut ; leurs joueurs sont ceux qu'une graine a toujours donnés.
 */
function buildLeague(rng: Rng, country: CountryData, slot: number, clubs: Club[], players: Player[], nextId: () => number): void {
  const french = country.id === 'fr';
  const cities = citiesBySize(rng, country.cities);
  const shorts = new Set<string>();
  const first = clubs.length;
  for (let d = 0; d < DIVISIONS; d++) {
    // Dans une division, les clubs vont d'environ -4 à +4 autour du niveau moyen.
    const spread = shuffle(rng, Array.from({ length: CLUBS_PER_DIV }, (_, i) => -4 + (8 * i) / (CLUBS_PER_DIV - 1)));
    for (let i = 0; i < CLUBS_PER_DIV; i++) {
      const id = clubs.length;
      const city = cities[id - first];
      const formation: FormationId = rnd(rng) < 0.5 ? pick(rng, ['4-4-2', '4-3-3'] as const) : pick(rng, FORMATION_IDS);
      clubs.push({
        id,
        name: `${clubPrefix(rng, country, city)} ${city}`,
        short: shortName(city, shorts),
        colors: COLORS[(id * 7 + rint(rng, 0, 2)) % COLORS.length],
        division: divisionCode(slot, d),
        tactic: { formation, style: pick(rng, STYLES), mentality: 'equilibre' },
        lineup: [],
        // Un club d'un autre pays que celui du joueur dit d'où il vient (comme les clubs étrangers de la Coupe d'Europe).
        ...(slot > 0 ? { country: country.name } : {}),
      });
      const strength = DIV_BASE[d] + country.strength + spread[i] + gauss(rng);
      // Pas deux joueurs du même nom dans un club : les commentaires restent clairs.
      const names = new Set<string>();
      for (const [pos, count] of SQUAD) {
        for (let k = 0; k < count; k++) {
          const p = makePlayer(rng, nextId(), id, pos, strength + gauss(rng) * 3.5, rint(rng, 17, 33));
          if (!french) nameFor(rng, p, country);
          for (let tries = 0; names.has(p.last) && tries < 20; tries++) p.last = pick(rng, french ? LAST_NAMES : country.last);
          names.add(p.last);
          players.push(p);
        }
      }
      // L'entraîneur adapte son idée à son effectif : il garde la formation tirée, sauf si une autre convient nettement
      // mieux à ses joueurs (trois défenseurs centraux de métier, deux milieux défensifs, des ailiers…).
      clubs[id].tactic.formation = fittingFormation(players.slice(-SQUAD_SIZE), formation);
    }
  }
}

/**
 * Les trois autres pays (voir countries.ts) : leurs clubs, leurs joueurs, leurs calendriers. Leur tirage et la série de
 * leurs identifiants sont à part : le pays du joueur reste exactement celui de sa graine.
 */
export function addAbroad(g: Game): void {
  if (g.countries && g.abroad) return;
  const home = g.countries?.[0] ?? 'fr';
  const countries: CountryId[] = [home, ...COUNTRY_IDS.filter((c) => c !== home)];
  const rng = makeRng(hashSeed(g.seed, 31337, 2024));
  let aid = g.nextAbroadId ?? ABROAD_ID_BASE;
  for (let slot = 1; slot < countries.length; slot++) buildLeague(rng, COUNTRY[countries[slot]], slot, g.clubs, g.players, () => aid++);
  g.nextAbroadId = aid;
  g.countries = countries;
  g.abroad = countries.slice(1).map((_, k) => ({ fixtures: leagueFixtures(g.clubs, g.seed, g.season, k + 1) }));
}

/** Un staff vide (voir staff.ts) et une cellule de recrutement sans mission (voir scout.ts) : ceux d'un monde neuf. */
export const emptyStaff = (): Staff => ({ members: [], candidates: [], window: '', nextId: 1 });
export const emptyScouting = (): Scouting => ({ missions: [], finds: [], nextId: 1 });

/**
 * Un monde neuf. `home` : le pays du joueur (ses divisions 0 à 3) ; `abroad` : avec les trois autres pays (une nouvelle
 * carrière dans le jeu les a toujours ; les outils de mesure et la plupart des tests s'en passent).
 */
export function createWorld(seed: number, home: CountryId = 'fr', opts: { abroad?: boolean } = {}): Game {
  const rng = makeRng(seed);
  const clubs: Club[] = [];
  const players: Player[] = [];
  let pid = 1;
  buildLeague(rng, COUNTRY[home], 0, clubs, players, () => pid++);

  const g: Game = {
    version: 17,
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
    buildings: { stade: 1, entrainement: 1, formation: 1, medical: 1, recrutement: 1 },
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
    ...(home !== 'fr' ? { countries: [home] } : {}),
  };
  if (opts.abroad) addAbroad(g);
  return g;
}
