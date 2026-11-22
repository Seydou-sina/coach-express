// Le scout : il part en mission à l'étranger (un pays, un poste, une tranche d'âge) et revient avec un rapport.
// Plus il connaît le pays, meilleurs sont les joueurs, plus juste est son avis sur leur potentiel, plus bas sont les prix.
// Chaque mission dans un pays fait grandir sa connaissance de ce pays.

import { round1, scale, SQUAD_MAX, valueOf } from './economy';
import { ovr } from './ratings';
import { gauss, hashSeed, makeRng, pick, rint, rnd, shuffle, weighted, type Rng } from './rng';
import type { Game, Player, Pos, ScoutBand, ScoutFind, Scouting, StatKey } from './types';
import { makePlayer } from './world';
import { NEW_CONTRACT, PROMISE_CONTRACT, signOn } from './contracts';
import { isWindowOpen } from './transfers';

export interface Country {
  id: string;
  name: string;
  /** Ce que le pays a de spécial, en clair. */
  profile: string;
  /** Durée d'une mission, en journées de championnat. */
  trip: number;
  /** Frais de mission en Division 4 (multipliés selon la division). */
  cost: number;
  /** Niveau des joueurs repérés, par rapport à ton équipe. */
  strength: number;
  /** Talent des jeunes : potentiel en plus. */
  youth: number;
  /** Les prix pratiqués (1 = normal). */
  price: number;
  /** Chances de trouver un gardien, un défenseur, un milieu, un attaquant. */
  posts: [number, number, number, number];
  /** Une note un peu plus haute chez les joueurs du pays. */
  boost: Partial<Record<StatKey, number>>;
  first: string[];
  last: string[];
}

export const COUNTRIES: Country[] = [
  {
    id: 'es', name: 'Espagne', profile: 'Milieux techniques et intelligents', trip: 2, cost: 4, strength: 1, youth: 3, price: 1.15,
    posts: [1, 3, 5, 3], boost: { men: 3 },
    first: ['Javier', 'Pablo', 'Sergio', 'Álvaro', 'Iker', 'Raúl', 'Adrián', 'Marcos'],
    last: ['García', 'Moreno', 'Navarro', 'Romero', 'Ortega', 'Serrano', 'Molina', 'Castillo', 'Iglesias', 'Vidal'],
  },
  {
    id: 'it', name: 'Italie', profile: 'Défenseurs solides et bons gardiens', trip: 2, cost: 4, strength: 1, youth: 1, price: 1.1,
    posts: [2, 5, 3, 2], boost: { def: 3 },
    first: ['Matteo', 'Lorenzo', 'Davide', 'Federico', 'Alessio', 'Simone', 'Riccardo', 'Gianluca'],
    last: ['Bianchi', 'Rinaldi', 'Ferraro', 'Galli', 'Conti', 'Marchetti', 'Barbieri', 'Fontana', 'Santoro', 'Leone'],
  },
  {
    id: 'de', name: 'Allemagne', profile: 'Joueurs complets et endurants', trip: 2, cost: 4, strength: 1, youth: 2, price: 1.1,
    posts: [2, 3, 4, 3], boost: { phy: 2, men: 1 },
    first: ['Lukas', 'Jonas', 'Felix', 'Niklas', 'Tobias', 'Florian', 'Moritz', 'Jannik'],
    last: ['Becker', 'Hoffmann', 'Wagner', 'Krüger', 'Neumann', 'Brandt', 'Vogel', 'Lehmann', 'Hartmann', 'Keller'],
  },
  {
    id: 'en', name: 'Angleterre', profile: 'Prêts à jouer tout de suite, mais chers', trip: 2, cost: 5, strength: 2, youth: 1, price: 1.35,
    posts: [1, 3, 3, 3], boost: { phy: 2 },
    first: ['Harry', 'Jack', 'Oliver', 'Callum', 'Mason', 'Jamie', 'Reece', 'Connor'],
    last: ['Walker', 'Bennett', 'Hughes', 'Fletcher', 'Turner', 'Collins', 'Barnes', 'Shaw', 'Mitchell', 'Ward'],
  },
  {
    id: 'pt', name: 'Portugal', profile: 'Ailiers et attaquants vifs', trip: 2, cost: 3, strength: 0, youth: 4, price: 0.95,
    posts: [1, 2, 3, 4], boost: { att: 2 },
    first: ['Tiago', 'Rúben', 'Diogo', 'Gonçalo', 'Rafael', 'Nuno', 'Bernardo', 'Vítor'],
    last: ['Silva', 'Ferreira', 'Carvalho', 'Pereira', 'Mendes', 'Rocha', 'Lopes', 'Teixeira', 'Pinto', 'Correia'],
  },
  {
    id: 'nl', name: 'Pays-Bas', profile: 'Formation réputée : beaucoup de jeunes', trip: 2, cost: 3, strength: 0, youth: 5, price: 1,
    posts: [1, 3, 4, 3], boost: { men: 2 },
    first: ['Daan', 'Sem', 'Bram', 'Jesse', 'Thijs', 'Luuk', 'Ruben', 'Stijn'],
    last: ['de Vries', 'Bakker', 'Visser', 'Smit', 'Mulder', 'de Boer', 'Dekker', 'Vos', 'Jansen', 'van Dijk'],
  },
  {
    id: 'be', name: 'Belgique', profile: 'Jeunes polyvalents à bon prix', trip: 2, cost: 3, strength: 0, youth: 4, price: 0.9,
    posts: [1, 3, 4, 3], boost: {},
    first: ['Arthur', 'Jules', 'Louis', 'Wout', 'Senne', 'Noah', 'Robbe', 'Matthias'],
    last: ['Peeters', 'Janssens', 'Maes', 'Claes', 'Wouters', 'Goossens', 'Mertens', 'Lambert', 'Dupont', 'Hermans'],
  },
  {
    id: 'tr', name: 'Turquie', profile: "Joueurs d'expérience abordables", trip: 3, cost: 3, strength: -1, youth: 1, price: 0.8,
    posts: [1, 3, 3, 3], boost: { men: 1 },
    first: ['Emre', 'Burak', 'Mert', 'Kerem', 'Arda', 'Cengiz', 'Oğuz', 'Yusuf'],
    last: ['Yılmaz', 'Demir', 'Şahin', 'Çelik', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Kaya'],
  },
  {
    id: 'br', name: 'Brésil', profile: 'Attaquants et dribbleurs de génie', trip: 4, cost: 6, strength: 1, youth: 6, price: 1.05,
    posts: [1, 2, 4, 6], boost: { att: 3 },
    first: ['Gabriel', 'Lucas', 'Thiago', 'Vinícius', 'Rodrigo', 'Matheus', 'Caio', 'Everton'],
    last: ['Santos', 'Oliveira', 'Souza', 'Lima', 'Ribeiro', 'Almeida', 'Nascimento', 'Barbosa', 'Araújo', 'Cardoso'],
  },
  {
    id: 'ar', name: 'Argentine', profile: 'Milieux créatifs et buteurs', trip: 4, cost: 6, strength: 1, youth: 5, price: 1,
    posts: [1, 3, 4, 5], boost: { att: 1, men: 2 },
    first: ['Nicolás', 'Facundo', 'Joaquín', 'Lautaro', 'Agustín', 'Franco', 'Thiago', 'Emiliano'],
    last: ['Fernández', 'González', 'Martínez', 'Sosa', 'Acosta', 'Benítez', 'Medina', 'Herrera', 'Aguirre', 'Ríos'],
  },
  {
    id: 'sn', name: 'Sénégal', profile: 'Jeunes athlètes, très bon marché', trip: 3, cost: 4, strength: -1, youth: 6, price: 0.7,
    posts: [1, 4, 4, 3], boost: { phy: 4 },
    first: ['Moussa', 'Cheikh', 'Ibrahima', 'Pape', 'Mamadou', 'Abdou', 'Lamine', 'Ousmane'],
    last: ['Diop', 'Ndiaye', 'Sarr', 'Faye', 'Gueye', 'Diallo', 'Mbaye', 'Cissé', 'Seck', 'Thiam'],
  },
  {
    id: 'ml', name: 'Mali', profile: 'Milieux infatigables, à petit prix', trip: 3, cost: 4, strength: -1, youth: 5, price: 0.65,
    posts: [1, 3, 5, 3], boost: { phy: 2, men: 2 },
    first: ['Adama', 'Bakary', 'Souleymane', 'Boubacar', 'Modibo', 'Amadou', 'Hamari', 'Yacouba'],
    last: ['Traoré', 'Coulibaly', 'Keïta', 'Diarra', 'Konaté', 'Sissoko', 'Doumbia', 'Dembélé', 'Kanouté', 'Samassa'],
  },
  {
    id: 'jp', name: 'Japon', profile: 'Milieux disciplinés et rapides', trip: 4, cost: 5, strength: -1, youth: 3, price: 0.8,
    posts: [1, 2, 5, 2], boost: { men: 2, phy: 1 },
    first: ['Takumi', 'Daichi', 'Kaoru', 'Ritsu', 'Hiroki', 'Kenta', 'Yuto', 'Sota'],
    last: ['Tanaka', 'Suzuki', 'Takahashi', 'Watanabe', 'Ito', 'Nakamura', 'Kobayashi', 'Yamada', 'Sasaki', 'Kato'],
  },
];

export const countryOf = (id: string): Country => COUNTRIES.find((c) => c.id === id) ?? COUNTRIES[0];

export const BAND_LABEL: Record<ScoutBand, string> = { pepites: 'Pépites (16-19 ans)', espoirs: 'Espoirs (20-23 ans)', confirmes: 'Confirmés (24-29 ans)' };
const BAND_AGES: Record<ScoutBand, [number, number]> = { pepites: [16, 19], espoirs: [20, 23], confirmes: [24, 29] };
const POSTS: Pos[] = ['G', 'D', 'M', 'A'];
/** Un joueur repéré attend ta réponse pendant 3 journées, puis signe ailleurs. */
export const FIND_DAYS = 3;
const STAT_KEYS: StatKey[] = ['att', 'def', 'phy', 'men'];

export const emptyScouting = (): Scouting => ({ knowledge: {}, missions: [], finds: [], nextId: 1 });

/** Un nouveau scout connaît bien deux pays, et à peine les autres. */
export function initScouting(g: Game): void {
  const rng = makeRng(hashSeed(g.seed, g.userClubId, 5150));
  const home = new Set(shuffle(rng, COUNTRIES.map((c) => c.id)).slice(0, 2));
  const knowledge: Record<string, number> = {};
  for (const c of COUNTRIES) knowledge[c.id] = home.has(c.id) ? rint(rng, 50, 60) : rint(rng, 5, 20);
  g.scouting = { knowledge, missions: [], finds: [], nextId: 1 };
}

export const knowledgeOf = (g: Game, country: string): number => g.scouting.knowledge[country] ?? 0;
/** Nombre de missions possibles en même temps. */
export const maxMissions = (g: Game): number => (g.staff.scout >= 3 ? 2 : g.staff.scout > 0 ? 1 : 0);
export const missionCost = (g: Game, country: string): number => round1(countryOf(country).cost * scale(g) * 0.6);

/** Ce que vaut l'avis du scout sur ce pays, dit en clair. */
export function knowledgeWord(k: number): string {
  if (k >= 80) return 'il connaît le pays par cœur';
  if (k >= 55) return 'il connaît bien le pays';
  if (k >= 30) return 'il commence à connaître le pays';
  return 'il découvre le pays : rapports peu fiables';
}

export type MissionRefusal = 'no-scout' | 'busy' | 'cash' | null;

export function missionRefusal(g: Game, country: string): MissionRefusal {
  if (g.staff.scout <= 0) return 'no-scout';
  if (g.scouting.missions.length >= maxMissions(g)) return 'busy';
  if (g.cash < missionCost(g, country)) return 'cash';
  return null;
}

export function startMission(g: Game, country: string, pos: Pos | null, band: ScoutBand): boolean {
  if (!COUNTRIES.some((c) => c.id === country) || missionRefusal(g, country)) return false;
  g.cash = round1(g.cash - missionCost(g, country));
  g.scouting.missions.push({ id: g.scouting.nextId++, country, pos, band, left: countryOf(country).trip });
  return true;
}

/** Niveau moyen des 11 meilleurs joueurs du club : les joueurs repérés sont jugés par rapport à lui. */
function teamLevel(g: Game): number {
  const best = g.players
    .filter((p) => p.clubId === g.userClubId)
    .map(ovr)
    .sort((a, b) => b - a)
    .slice(0, 11);
  return best.length ? best.reduce((s, x) => s + x, 0) / best.length : 50;
}

/** makePlayer retire des points aux plus jeunes : on vise d'autant plus haut. */
const youthAllowance = (age: number): number => (age <= 19 ? 6 : age <= 21 ? 3 : 0);

/** Un joueur repéré par le scout, avec son prix et l'avis (plus ou moins juste) du scout sur son potentiel. */
export function scoutPlayer(g: Game, rng: Rng, countryId: string, pos: Pos | null, band: ScoutBand): ScoutFind {
  const c = countryOf(countryId);
  const know = knowledgeOf(g, countryId) / 100;
  const lvl = Math.max(1, g.staff.scout);
  const ref = teamLevel(g);
  const [lo, hi] = BAND_AGES[band];
  const age = rint(rng, lo, hi);
  const post = pos ?? POSTS[weighted(rng, c.posts)];

  let target: number;
  if (band === 'pepites') target = ref - 14 + 4 * know + lvl + gauss(rng) * 3;
  else if (band === 'espoirs') target = ref - 8 + c.strength + 4 * know + lvl + gauss(rng) * 3;
  else target = ref - 4 + c.strength + 4 * know + (lvl - 1) + gauss(rng) * 3;

  const p: Player = makePlayer(rng, g.nextPlayerId++, -1, post, target + youthAllowance(age), age);
  p.first = pick(rng, c.first);
  p.last = pick(rng, c.last);
  p.nation = c.id;
  for (const k of STAT_KEYS) if (c.boost[k]) p[k] = Math.min(99, p[k] + c.boost[k]!);

  // Potentiel : les pépites d'un pays formateur, repérées par un scout qui le connaît, visent très haut.
  const o = ovr(p);
  if (band === 'pepites') {
    p.pot = Math.min(95, Math.max(o + 6, Math.round(ref + rint(rng, -6, 4) + 0.6 * c.youth + 7 * know + 1.5 * lvl)));
  } else if (band === 'espoirs') {
    p.pot = Math.min(95, o + rint(rng, 3, Math.round(6 + 0.6 * c.youth + 5 * know + lvl)));
  } else {
    p.pot = Math.min(95, o + (age <= 26 ? rint(rng, 0, 3) : 0));
  }

  // L'avis du scout sur le potentiel : parfois trop optimiste (une fausse pépite) quand il connaît mal le pays.
  if (age <= 23) {
    if (rnd(rng) < 0.35 * (1 - know) * (1 - 0.15 * (lvl - 1))) {
      p.hidden = rint(rng, 7, 12);
    } else {
      const spread = Math.round(6 * (1 - know)) - (lvl - 1);
      if (spread > 0) p.hidden = rint(rng, -spread, spread);
    }
  }

  const kind = band === 'pepites' ? 'pepite' : 'recrue';
  const base = valueOf(p) * c.price;
  const price =
    kind === 'pepite'
      ? Math.max(1, Math.round(base * 0.4 * (1 - 0.25 * know)))
      : Math.max(1, Math.round(base * (1.05 - 0.25 * know) * (1 - 0.04 * (lvl - 1))));
  return { player: p, kind, price, left: FIND_DAYS, country: c.id };
}

/** Le scout rentre de mission : 2 à 4 joueurs, et une meilleure connaissance du pays. */
function returnFromMission(g: Game, m: Scouting['missions'][number]): string {
  const c = countryOf(m.country);
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, m.id, 5151));
  const know = knowledgeOf(g, m.country);
  const n = Math.min(4, 2 + (g.staff.scout >= 2 ? 1 : 0) + (know >= 60 ? 1 : 0));
  const finds = Array.from({ length: n }, () => scoutPlayer(g, rng, m.country, m.pos, m.band));
  g.scouting.finds.push(...finds);
  g.scouting.knowledge[m.country] = Math.min(100, know + 12 + 4 * Math.max(1, g.staff.scout));
  return `Ton scout rentre de ${c.name} avec ${n} joueurs à étudier (Marché › Scout).`;
}

/** Après chaque journée : les missions avancent, les joueurs repérés non signés finissent par partir ailleurs. */
export function scoutAfterRound(g: Game): string[] {
  if (g.userClubId < 0) return [];
  const notes: string[] = [];
  let gone = 0;
  if (isWindowOpen(g)) for (const f of g.scouting.finds) f.left--;
  g.scouting.finds = g.scouting.finds.filter((f) => {
    if (f.left > 0) return true;
    gone++;
    return false;
  });
  if (gone > 0) notes.push(`${gone} joueur${gone > 1 ? 's' : ''} repéré${gone > 1 ? 's' : ''} par ton scout ${gone > 1 ? 'ont' : 'a'} signé ailleurs.`);
  for (const m of g.scouting.missions) m.left--;
  for (const m of g.scouting.missions.filter((x) => x.left <= 0)) notes.push(returnFromMission(g, m));
  g.scouting.missions = g.scouting.missions.filter((x) => x.left > 0);
  return notes;
}

/** Signe une pépite ou achète une recrue du rapport du scout. */
export function signFind(g: Game, index: number): boolean {
  const f = g.scouting.finds[index];
  const squad = g.players.filter((p) => p.clubId === g.userClubId).length;
  if (!f || g.cash < f.price || squad >= SQUAD_MAX || !isWindowOpen(g)) return false;
  g.cash = round1(g.cash - f.price);
  g.players.push(signOn({ ...f.player, clubId: g.userClubId }, f.kind === 'pepite' ? PROMISE_CONTRACT : NEW_CONTRACT));
  g.scouting.finds.splice(index, 1);
  return true;
}

/** Laisse filer un joueur du rapport. */
export function dropFind(g: Game, index: number): boolean {
  if (!g.scouting.finds[index]) return false;
  g.scouting.finds.splice(index, 1);
  return true;
}
