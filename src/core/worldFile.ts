// Les mondes à partager : un fichier « monde » (les clubs et leurs couleurs, les noms des divisions, les joueurs et leurs
// notes) qu'on exporte d'une partie et qu'on reprend pour lancer une carrière, comme les bases de données qu'on s'échange
// pour Football Manager.
//
// Le fichier ne garde que le monde, pas la carrière : ni caisse, ni contrats, ni statistiques, ni historique. Exporté en
// cours de carrière, il prend le monde tel qu'il est devenu (chaque club dans sa division du moment, chaque joueur à son
// âge et à son niveau du moment). Relu, il redevient un monde neuf, saison 1, à l'écran « Choisis ton club ».
//
// Il est relu avec méfiance : un fichier abîmé ou retouché à la main ne doit pas casser une partie. Chaque champ est
// vérifié, et le monde est reconstruit à partir d'un monde neuf (createWorld), dont le fichier remplace les clubs, les
// joueurs et les noms des divisions ; les calendriers sont refaits. Le fichier est lisible et retouchable à la main.

import { SPOT_LINE, SPOTS, spotOf, type Spot } from './attributes';
import { COUNTRY, COUNTRY_IDS, divisionCode, slotOf, type CountryId } from './countries';
import { leagueNamesRefusal } from './editor';
import { FORMATION_IDS } from './formations';
import { PATTERNS } from './identity';
import { GUEST_BASE } from './origin';
import { ovr, STYLES } from './ratings';
import type { CrestPattern, FormationId, Game, Player, Style } from './types';
import { ABROAD_ID_BASE, addAbroad, CLUBS_PER_DIV, createWorld, DIVISIONS, leagueFixtures, makeFixtures } from './world';

export const WORLD_APP = 'coach-express-monde';
/** Version du format des fichiers monde. À augmenter (avec de quoi relire les anciens) dès que le format change. */
export const WORLD_VERSION = 1;
/** Un effectif, dans un fichier monde : assez pour une feuille de match, pas plus que le plus grand effectif du jeu. */
export const WORLD_SQUAD_MIN = 14;
export const WORLD_SQUAD_MAX = 40;

export interface WorldClub {
  name: string;
  short: string;
  colors: [string, string];
  pattern: CrestPattern;
  /** Sa division : 0 à 3 dans le premier pays, 10 à 13 dans le deuxième, et ainsi de suite (voir countries.ts). */
  division: number;
  formation: FormationId;
  style: Style;
}

export interface WorldPlayer {
  /** Son club : son rang dans la liste des clubs du fichier (0 : le premier). */
  club: number;
  first: string;
  last: string;
  age: number;
  spot: Spot;
  att: number;
  def: number;
  phy: number;
  men: number;
  pot: number;
  /** Son identifiant : son visage, son caractère et ses notes détaillées en sont tirés. */
  id: number;
  /** L'identifiant dont il tient ses notes détaillées, s'il n'est pas le sien (voir Player.detailSeed). */
  seed?: number;
  nation?: string;
}

export interface WorldData {
  /** La graine du monde : le hasard des saisons à venir en part. */
  seed: number;
  /** Les quatre pays : le premier est celui de la carrière. */
  countries: CountryId[];
  leagueNames?: Partial<Record<CountryId, string[]>>;
  clubs: WorldClub[];
  players: WorldPlayer[];
}

export interface WorldFile {
  app: typeof WORLD_APP;
  version: number;
  exportedAt: string;
  world: WorldData;
}

/** Un fichier qui n'est pas un monde lisible. Le message s'adresse au joueur. */
export class WorldError extends Error {}

/** Les numéros de division d'un monde de quatre pays, dans l'ordre : 0 à 3, 10 à 13, 20 à 23, 30 à 33. */
const CODES = COUNTRY_IDS.flatMap((_, slot) => Array.from({ length: DIVISIONS }, (_, tier) => divisionCode(slot, tier)));

/** Le monde d'une partie, sans la carrière. Une partie d'avant les autres pays les reçoit d'abord (sur une copie). */
export function worldOf(game: Game): WorldData {
  let g = game;
  if (!g.abroad) {
    g = structuredClone(game);
    addAbroad(g);
  }
  // Les clubs des quatre championnats (pas les clubs inventés d'une ancienne Coupe d'Europe), rangés par division.
  const clubs = g.clubs
    .filter((c) => CODES.includes(c.division))
    .sort((a, b) => CODES.indexOf(a.division) - CODES.indexOf(b.division) || a.id - b.id);
  const rank = new Map(clubs.map((c, i) => [c.id, i]));
  const players: WorldPlayer[] = [];
  for (const p of g.players) {
    // Un joueur prêté revient dans son club.
    const club = rank.get(p.loanOut ? p.loanOut.owner : p.clubId);
    if (club === undefined || p.id >= GUEST_BASE) continue;
    players.push({
      club, first: p.first, last: p.last, age: p.age, spot: spotOf(p), att: p.att, def: p.def, phy: p.phy, men: p.men, pot: Math.max(p.pot, ovr(p)), id: p.id,
      ...(p.detailSeed !== undefined ? { seed: p.detailSeed } : {}),
      ...(p.nation ? { nation: p.nation } : {}),
    });
  }
  players.sort((a, b) => a.club - b.club || a.id - b.id);
  return {
    seed: g.seed,
    countries: [...(g.countries ?? ['fr'])],
    ...(g.leagueNames ? { leagueNames: structuredClone(g.leagueNames) } : {}),
    clubs: clubs.map((c) => ({
      name: c.name, short: c.short, colors: [c.colors[0], c.colors[1]], pattern: c.pattern ?? 'uni', division: c.division, formation: c.tactic.formation, style: c.tactic.style,
    })),
    players,
  };
}

export const toWorldFile = (world: WorldData): WorldFile => ({ app: WORLD_APP, version: WORLD_VERSION, exportedAt: new Date().toISOString(), world });

// ------------------------------------------------------------------------------------------------- la relecture
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
const isText = (x: unknown, lo: number, hi: number, re: RegExp): x is string => typeof x === 'string' && x.trim().length >= lo && x.trim().length <= hi && re.test(x.trim());
const CLUB_NAME = /^[\p{L}\p{N}][\p{L}\p{N} '’.-]*$/u;
const SHORT = /^[\p{Lu}\p{N}]{2,4}$/u;
const PERSON = /^\p{L}[\p{L} '’.-]*$/u;
const HEX = /^#[0-9a-f]{6}$/i;

/** Relit un monde et le vérifie de bout en bout. Lève WorldError, avec un message pour le joueur, s'il n'est pas lisible. */
export function readWorldFile(text: string): WorldData {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new WorldError('Ce fichier n’est pas un monde de Coach Express : choisis le fichier .json exporté depuis l’éditeur.');
  }
  if (!isObj(data) || data.app !== WORLD_APP || !isObj(data.world)) {
    if (isObj(data) && data.app === 'coach-express') throw new WorldError('Ce fichier est une sauvegarde de partie, pas un monde : reprends-le avec « Reprendre une sauvegarde ».');
    throw new WorldError('Ce fichier n’est pas un monde de Coach Express : choisis le fichier .json exporté depuis l’éditeur.');
  }
  if (!isInt(data.version, 1, Number.MAX_SAFE_INTEGER)) throw new WorldError('Ce monde n’indique pas sa version : il a sans doute été abîmé.');
  if (data.version > WORLD_VERSION) throw new WorldError('Ce monde vient d’une version plus récente du jeu : mets le jeu à jour pour l’ouvrir.');
  const w = data.world;
  const bad = (what: string): never => {
    throw new WorldError(`Ce monde est abîmé ou mal retouché : ${what}.`);
  };

  if (!isInt(w.seed, 0, 0x7fffffff)) bad('sa graine (seed) doit être un nombre entier positif');
  const countries = w.countries;
  if (!Array.isArray(countries) || countries.length !== COUNTRY_IDS.length || new Set(countries).size !== COUNTRY_IDS.length || !countries.every((c) => (COUNTRY_IDS as unknown[]).includes(c))) {
    bad(`la liste des pays doit compter une fois chacun de ${COUNTRY_IDS.map((c) => `« ${c} »`).join(', ')}`);
  }

  // Les noms des divisions.
  let leagueNames: WorldData['leagueNames'];
  if (w.leagueNames !== undefined) {
    if (!isObj(w.leagueNames)) bad('les noms des divisions');
    leagueNames = {};
    for (const [country, names] of Object.entries(w.leagueNames as Record<string, unknown>)) {
      if (!(COUNTRY_IDS as string[]).includes(country) || !Array.isArray(names) || names.length !== DIVISIONS || !names.every((n) => typeof n === 'string')) {
        bad(`les noms des divisions de « ${country} »`);
      }
      const refusal = leagueNamesRefusal(names as string[]);
      if (refusal) bad(`${COUNTRY[country as CountryId].name} : ${refusal.charAt(0).toLowerCase()}${refusal.slice(1, -1)}`);
      leagueNames[country as CountryId] = (names as string[]).map((n) => n.replace(/\s+/g, ' ').trim());
    }
  }

  // Les clubs : dix par division, dans chacune des seize divisions.
  if (!Array.isArray(w.clubs) || w.clubs.length !== CODES.length * CLUBS_PER_DIV) bad(`il faut ${CODES.length * CLUBS_PER_DIV} clubs (quatre pays, quatre divisions de ${CLUBS_PER_DIV})`);
  const clubs: WorldClub[] = (w.clubs as unknown[]).map((c, i) => {
    const where = `le club n° ${i + 1}`;
    if (!isObj(c)) return bad(where);
    // Les noms tirés par le jeu dépassent parfois les 24 caractères permis dans l'éditeur.
    if (!isText(c.name, 3, 40, CLUB_NAME)) bad(`${where} : son nom (de 3 à 40 lettres ou chiffres)`);
    const name = (c.name as string).replace(/\s+/g, ' ').trim();
    if (typeof c.short !== 'string' || !SHORT.test(c.short)) bad(`${name} : son abréviation (2 à 4 majuscules ou chiffres)`);
    if (!Array.isArray(c.colors) || c.colors.length !== 2 || !c.colors.every((x) => typeof x === 'string' && HEX.test(x))) bad(`${name} : ses deux couleurs (« #rrggbb »)`);
    const pattern = c.pattern ?? 'uni';
    if (!PATTERNS.some((p) => p.id === pattern)) bad(`${name} : le motif de son blason`);
    if (typeof c.division !== 'number' || !CODES.includes(c.division)) bad(`${name} : sa division (0 à 3, 10 à 13, 20 à 23 ou 30 à 33)`);
    if (!(FORMATION_IDS as unknown[]).includes(c.formation)) bad(`${name} : sa formation`);
    if (!(STYLES as unknown[]).includes(c.style)) bad(`${name} : son style de jeu`);
    const colors = c.colors as string[];
    return {
      name, short: c.short as string, colors: [colors[0].toLowerCase(), colors[1].toLowerCase()], pattern: pattern as CrestPattern,
      division: c.division as number, formation: c.formation as FormationId, style: c.style as Style,
    };
  });
  for (const code of CODES) {
    const n = clubs.filter((c) => c.division === code).length;
    if (n !== CLUBS_PER_DIV) bad(`la division ${code} compte ${n} clubs au lieu de ${CLUBS_PER_DIV}`);
  }
  const names = new Set<string>();
  const shorts = new Set<string>();
  for (const c of clubs) {
    if (names.has(c.name.toLowerCase())) bad(`deux clubs s’appellent « ${c.name} »`);
    names.add(c.name.toLowerCase());
    const key = `${slotOf(c.division)}:${c.short}`;
    if (shorts.has(key)) bad(`deux clubs d’un même pays ont l’abréviation « ${c.short} »`);
    shorts.add(key);
  }

  // Les joueurs.
  if (!Array.isArray(w.players) || w.players.length > clubs.length * WORLD_SQUAD_MAX) bad('la liste des joueurs');
  const ids = new Set<number>();
  const players: WorldPlayer[] = (w.players as unknown[]).map((p, i) => {
    const where = `le joueur n° ${i + 1}`;
    if (!isObj(p)) return bad(where);
    if (!isInt(p.club, 0, clubs.length - 1)) bad(`${where} : son club (le rang du club dans la liste, à partir de 0)`);
    if (!isText(p.first, 1, 20, PERSON) || !isText(p.last, 1, 24, PERSON)) bad(`${where} : son prénom et son nom`);
    const who = `${(p.first as string).trim()} ${(p.last as string).trim()}`;
    if (!isInt(p.age, 15, 45)) bad(`${who} : son âge (15 à 45 ans)`);
    if (!(SPOTS as readonly unknown[]).includes(p.spot)) bad(`${who} : son poste (${SPOTS.join(', ')})`);
    for (const k of ['att', 'def', 'phy', 'men', 'pot'] as const) if (!isInt(p[k], 5, 99)) bad(`${who} : ses notes (5 à 99)`);
    if (!isInt(p.id, 1, GUEST_BASE - 1) || ids.has(p.id)) bad(`${who} : son identifiant (un nombre entier, différent pour chaque joueur)`);
    ids.add(p.id as number);
    if (p.seed !== undefined && !isInt(p.seed, 1, GUEST_BASE - 1)) bad(`${who} : son identifiant de notes détaillées (seed)`);
    if (p.nation !== undefined && !isText(p.nation, 1, 24, /^\p{L}[\p{L} '’-]*$/u)) bad(`${who} : son pays d’origine`);
    return {
      club: p.club as number, first: (p.first as string).replace(/\s+/g, ' ').trim(), last: (p.last as string).replace(/\s+/g, ' ').trim(),
      age: p.age as number, spot: p.spot as Spot, att: p.att as number, def: p.def as number, phy: p.phy as number, men: p.men as number, pot: p.pot as number,
      id: p.id as number, ...(p.seed !== undefined ? { seed: p.seed as number } : {}), ...(p.nation !== undefined ? { nation: (p.nation as string).trim() } : {}),
    };
  });
  clubs.forEach((c, i) => {
    const squad = players.filter((p) => p.club === i);
    if (squad.length < WORLD_SQUAD_MIN || squad.length > WORLD_SQUAD_MAX) bad(`${c.name} compte ${squad.length} joueurs (il en faut de ${WORLD_SQUAD_MIN} à ${WORLD_SQUAD_MAX})`);
    if (!squad.some((p) => p.spot === 'GB')) bad(`${c.name} n’a pas de gardien`);
  });

  return { seed: w.seed as number, countries: countries as CountryId[], ...(leagueNames ? { leagueNames } : {}), clubs, players };
}

/** Le monde neuf, prêt pour l'écran « Choisis ton club », d'un monde relu (voir readWorldFile). */
export function worldGame(w: WorldData): Game {
  const g = createWorld(w.seed, w.countries[0], { abroad: true });
  g.countries = [...w.countries];
  // createWorld fait les clubs dans le même nombre et le même ordre (dix par division, division après division) : le
  // fichier remplace chacun.
  w.clubs.forEach((c, id) => {
    const club = g.clubs[id];
    club.name = c.name;
    club.short = c.short;
    club.colors = [c.colors[0], c.colors[1]];
    club.pattern = c.pattern;
    club.division = c.division;
    club.tactic = { formation: c.formation, style: c.style, mentality: 'equilibre' };
    club.lineup = [];
    delete club.subs;
    const slot = slotOf(c.division);
    if (slot > 0) club.country = COUNTRY[w.countries[slot]].name;
    else delete club.country;
  });
  g.players = w.players.map((wp): Player => {
    const p: Player = {
      id: wp.id, clubId: wp.club, first: wp.first, last: wp.last, age: wp.age, pos: SPOT_LINE[wp.spot], spot: wp.spot,
      att: wp.att, def: wp.def, phy: wp.phy, men: wp.men, pot: wp.pot, goals: 0, apps: 0,
      ...(wp.seed !== undefined ? { detailSeed: wp.seed } : {}),
      ...(wp.nation ? { nation: wp.nation } : {}),
    };
    // Un potentiel sous le niveau du joueur n'a pas de sens : il est relevé.
    p.pot = Math.max(p.pot, ovr(p));
    return p;
  });
  // Les prochains identifiants, au-delà de ceux du fichier, dans chacune des deux séries (voir world.ts).
  const home = g.players.filter((p) => p.id < ABROAD_ID_BASE).map((p) => p.id);
  const abroad = g.players.filter((p) => p.id >= ABROAD_ID_BASE).map((p) => p.id);
  g.nextPlayerId = Math.max(1, ...home) + 1;
  g.nextAbroadId = Math.max(ABROAD_ID_BASE, ...abroad) + 1;
  if (w.leagueNames && Object.keys(w.leagueNames).length > 0) g.leagueNames = structuredClone(w.leagueNames);
  // Les calendriers : les clubs ne sont plus forcément dans les divisions du tirage.
  g.fixtures = makeFixtures(g.clubs, g.seed, g.season);
  g.abroad = w.countries.slice(1).map((_, k) => ({ fixtures: leagueFixtures(g.clubs, g.seed, g.season, k + 1) }));
  g.custom = true;
  return g;
}

