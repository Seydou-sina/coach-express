// Les scouts : chacun part en mission à l'étranger (un pays, un poste, une tranche d'âge) et revient avec un rapport.
// Plus il connaît le pays, meilleurs sont les joueurs, plus juste est son avis sur leur potentiel, plus bas sont les prix.
// Chaque mission dans un pays fait grandir SA connaissance de ce pays : elle part avec lui s'il quitte le club.
// Son flair fait le niveau des joueurs ramenés ; l'analyste rend les rapports fiables, le négociateur baisse les prix.

import { fmtMoney, marketWage, scale, SQUAD_MAX, valueOf, wageBill } from './values';
import { round1 } from './util';
import { budgetRefusal } from './finances';
import { ovr, stars, POS_ORDER } from './ratings';
import { gauss, hashSeed, makeRng, pick, rint, rnd, weighted, type Rng } from './rng';
import type { Game, Player, Pos, ScoutBand, ScoutCriteria, ScoutFind, Scouting, StaffMember, StandingMission, StatKey } from './types';
import { tell } from './character';
import { credit, fullName, memberById, memberLevel, onMission, scoutsOf, SOLID, staffLevel } from './staff';
import { makePlayer } from './world';
import { NEW_CONTRACT, PROMISE_CONTRACT, signOn } from './contracts';
import { isWindowOpen } from './transfers';
import { emptyScouting } from './world';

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
/** Un joueur repéré attend ta réponse pendant 3 journées, puis signe ailleurs. */
export const FIND_DAYS = 3;
const STAT_KEYS: StatKey[] = ['att', 'def', 'phy', 'men'];

/** Nouveau club, nouvelle cellule : ni mission ni rapport en cours. */
export function initScouting(g: Game): void {
  g.scouting = emptyScouting();
}

/** Un scout peut-il partir tout de suite ? Pas s'il est déjà en mission ou en stage. */
export const scoutReady = (g: Game, m: StaffMember): boolean => !m.course && !onMission(g, m);
/**
 * Le scout dont on parle : celui qu'on désigne, sinon le premier prêt à partir, sinon le chef scout.
 * Undefined s'il n'y a aucun scout au club.
 */
export function scoutFor(g: Game, scoutId?: number): StaffMember | undefined {
  const all = scoutsOf(g);
  if (scoutId !== undefined) return all.find((m) => m.id === scoutId);
  return all.find((m) => scoutReady(g, m)) ?? all[0];
}

/** Ce qu'un scout sait d'un pays, de 0 à 100 (sans scout désigné : celui qui partirait). */
export const knowledgeOf = (g: Game, country: string, scoutId?: number): number => scoutFor(g, scoutId)?.knowledge?.[country] ?? 0;
/** Nombre de missions possibles en même temps : une par scout. */
export const maxMissions = (g: Game): number => scoutsOf(g).length;
/** Le flair d'un scout sur l'échelle des effets (1 pour un débutant, 3 et plus pour un expert bien dirigé). */
const flairOf = (g: Game, scout: StaffMember | undefined): number => (scout ? Math.max(0.6, memberLevel(g, scout)) : 1);
/** Une recherche ciblée coûte plus cher : le scout observe davantage de joueurs pour n'en garder que quelques-uns. */
export const TARGETED_FEE = 1.3;

/** Les critères réellement donnés (sans les cases laissées vides) ; undefined s'il n'y en a aucun. */
export function cleanCriteria(c?: ScoutCriteria): ScoutCriteria | undefined {
  if (!c) return undefined;
  const out: ScoutCriteria = {};
  if (c.stat) out.stat = c.stat;
  if (c.minLevel !== undefined && c.minLevel > 0) out.minLevel = Math.round(c.minLevel);
  if (c.minStars !== undefined && c.minStars > 1) out.minStars = Math.min(5, Math.round(c.minStars));
  if (c.maxPrice !== undefined && c.maxPrice > 0) out.maxPrice = c.maxPrice;
  return Object.keys(out).length > 0 ? out : undefined;
}

export const missionCost = (g: Game, country: string, criteria?: ScoutCriteria): number =>
  round1(countryOf(country).cost * scale(g) * 0.6 * (cleanCriteria(criteria) ? TARGETED_FEE : 1));

/** Ce que vaut l'avis du scout sur ce pays, dit en clair. */
export function knowledgeWord(k: number): string {
  if (k >= 80) return 'il connaît le pays par cœur';
  if (k >= 55) return 'il connaît bien le pays';
  if (k >= 30) return 'il commence à connaître le pays';
  return 'il découvre le pays : rapports peu fiables';
}

/** La durée d'une mission pour ce scout, en journées : un globe-trotter rentre une journée plus tôt. */
export const tripOf = (g: Game, country: string, scoutId?: number): number =>
  Math.max(1, countryOf(country).trip - (scoutFor(g, scoutId)?.trait === 'globetrotter' ? 1 : 0));

/** Pourquoi la mission est impossible : aucun scout, scout déjà parti (ou en stage), caisse insuffisante. */
export type MissionRefusal = 'no-scout' | 'busy' | 'cash' | null;

export function missionRefusal(g: Game, country: string, criteria?: ScoutCriteria, scoutId?: number): MissionRefusal {
  const scout = scoutFor(g, scoutId);
  if (!scout) return 'no-scout';
  if (!scoutReady(g, scout)) return 'busy';
  if (g.cash < missionCost(g, country, criteria)) return 'cash';
  return null;
}

/**
 * Envoie un scout en mission (celui qu'on désigne, sinon le premier prêt à partir).
 * Avec des critères, c'est une recherche ciblée : il ne ramène que les joueurs qui y répondent.
 * `standing` : une mission permanente, qu'il refera de lui-même à chaque retour (voir `setStanding`).
 */
export function startMission(g: Game, country: string, pos: Pos | null, band: ScoutBand, criteria?: ScoutCriteria, scoutId?: number, standing = false): boolean {
  const wanted = cleanCriteria(criteria);
  const scout = scoutFor(g, scoutId);
  if (!scout || !COUNTRIES.some((c) => c.id === country) || missionRefusal(g, country, wanted, scout.id)) return false;
  g.cash = round1(g.cash - missionCost(g, country, wanted));
  g.scouting.missions.push({ id: g.scouting.nextId++, country, pos, band, left: tripOf(g, country, scout.id), scoutId: scout.id, ...(wanted ? { criteria: wanted } : {}) });
  if (standing) (g.scouting.standing ??= {})[scout.id] = { country, pos, band, ...(wanted ? { criteria: wanted } : {}) };
  return true;
}

// ---------- Les missions permanentes ----------

/** La mission permanente d'un scout (undefined : il attend qu'on l'envoie). */
export const standingOf = (g: Game, scoutId: number): StandingMission | undefined => g.scouting.standing?.[scoutId];

/**
 * Rend permanente la mission en cours d'un scout (il la refera à chaque retour), ou l'arrête. Rend faux s'il n'a pas
 * de mission à répéter.
 */
export function setStanding(g: Game, scoutId: number, on: boolean): boolean {
  if (!on) {
    if (g.scouting.standing) delete g.scouting.standing[scoutId];
    return true;
  }
  const m = g.scouting.missions.find((x) => x.scoutId === scoutId);
  if (!m) return false;
  (g.scouting.standing ??= {})[scoutId] = { country: m.country, pos: m.pos, band: m.band, ...(m.criteria ? { criteria: m.criteria } : {}) };
  return true;
}

/**
 * Les scouts en mission permanente repartent : la même mission, dès qu'ils sont libres et que la caisse garde de quoi
 * payer une journée de salaires après le voyage. Un scout qui a quitté le club n'a plus de mission. Rend ce qu'il faut
 * dire à l'entraîneur : rien quand tout roule, un mot quand un scout reste à quai faute d'argent (une fois, à son retour).
 */
export function standingMissions(g: Game, back: number[] = []): string[] {
  const notes: string[] = [];
  const orders = g.scouting.standing;
  if (!orders || g.userClubId < 0) return notes;
  for (const key of Object.keys(orders)) {
    const id = Number(key);
    const o = orders[id];
    const scout = scoutsOf(g).find((m) => m.id === id);
    if (!scout) {
      delete orders[id];
      continue;
    }
    if (!scoutReady(g, scout)) continue;
    const cost = missionCost(g, o.country, o.criteria);
    if (g.cash - cost < wageBill(g)) {
      if (back.includes(id)) notes.push(`${fullName(scout)} reste à quai : la caisse ne permet pas de repartir en ${countryOf(o.country).name} (${fmtMoney(cost)}).`);
      continue;
    }
    startMission(g, o.country, o.pos, o.band, o.criteria, id);
  }
  return notes;
}

/** Le potentiel d'un joueur tel que le scout l'estime (son avis peut être faux tant qu'il connaît mal le pays). */
export const seenPotential = (p: Player): number => p.pot + (p.hidden ?? 0);

/** Le joueur remplit-il tous les critères de la recherche ? */
export function meetsCriteria(f: ScoutFind, c: ScoutCriteria): boolean {
  if (c.minLevel !== undefined && ovr(f.player) < c.minLevel) return false;
  if (c.minStars !== undefined && stars(seenPotential(f.player)) < c.minStars) return false;
  if (c.maxPrice !== undefined && f.price > c.maxPrice) return false;
  return true;
}

/** De combien un joueur s'écarte de la demande (0 = il la remplit) : sert à ramener le profil le plus proche. */
function shortfall(f: ScoutFind, c: ScoutCriteria): number {
  let gap = 0;
  if (c.minLevel !== undefined) gap += Math.max(0, c.minLevel - ovr(f.player)) / 4;
  if (c.minStars !== undefined) gap += Math.max(0, c.minStars - stars(seenPotential(f.player)));
  if (c.maxPrice !== undefined) gap += Math.max(0, f.price - c.maxPrice) / Math.max(1, c.maxPrice);
  return gap;
}

/**
 * Le pays que le scout conseille pour une recherche : celui qu'il connaît bien, qui forme le poste demandé, dont les
 * jeunes ont du talent (pépites) ou dont les joueurs sont forts, et où les prix restent dans le budget.
 */
export function bestCountryFor(g: Game, pos: Pos | null, band: ScoutBand, criteria?: ScoutCriteria, scoutId?: number): Country {
  const score = (c: Country): number => {
    const know = knowledgeOf(g, c.id, scoutId) / 100;
    const post = pos ? c.posts[POS_ORDER.indexOf(pos)] / Math.max(...c.posts) : 0.5;
    const talent = band === 'pepites' ? c.youth * 4 : c.strength * 5;
    const cheap = criteria?.maxPrice !== undefined ? (1 - c.price) * 40 : 0;
    const gift = criteria?.stat ? (c.boost[criteria.stat] ?? 0) * 4 : 0;
    return 45 * know + 25 * post + talent + cheap + gift;
  };
  return [...COUNTRIES].sort((a, b) => score(b) - score(a))[0];
}

/** Niveau moyen des 11 meilleurs joueurs du club : les joueurs repérés sont jugés par rapport à lui. */
export function teamLevel(g: Game): number {
  const best = g.players
    .filter((p) => p.clubId === g.userClubId)
    .map(ovr)
    .sort((a, b) => b - a)
    .slice(0, 11);
  return best.length ? best.reduce((s, x) => s + x, 0) / best.length : 50;
}

/**
 * Le niveau habituel des joueurs que le scout trouve dans ce pays, pour cette tranche d'âge (à 3 ou 4 points près) :
 * il sert à proposer des critères qu'il peut vraiment remplir.
 */
export function expectedLevel(g: Game, countryId: string, band: ScoutBand, scoutId?: number): number {
  const know = knowledgeOf(g, countryId, scoutId) / 100;
  return Math.round(bandLevel(teamLevel(g), countryOf(countryId), band, know, flairOf(g, scoutFor(g, scoutId))));
}

/**
 * Le niveau des joueurs qu'un scout trouve, par rapport au onze du club (`ref`) : sa connaissance du pays (0 à 1) et
 * son flair comptent, mais un joueur repéré reste à faire. Une pépite de 16 à 19 ans est loin de l'équipe première (de
 * 15 à 11 points dessous), un espoir de 20 à 23 ans s'en approche (de 9 à 5 dessous), un joueur confirmé vaut à peu
 * près un titulaire (de 5 à 1 dessous), dans un pays de la force du tien.
 */
function bandLevel(ref: number, c: Country, band: ScoutBand, know: number, lvl: number): number {
  if (band === 'pepites') return ref - 16 + 3 * know + 0.7 * lvl;
  if (band === 'espoirs') return ref - 10 + c.strength + 3 * know + 0.7 * lvl;
  return ref - 5 + c.strength + 3 * know + 0.5 * (lvl - 1);
}

/**
 * Une vraie pépite est rare : de 1 joueur repéré sur 15 (un scout débutant qui découvre le pays) à 1 sur 4 (un expert
 * qui le connaît par cœur). Elle peut dépasser de 4 à 10 points le niveau de ton onze. Les autres ont le potentiel d'un
 * joueur de ton effectif, sans plus : de 10 points sous ton onze à son niveau, un peu mieux dans un pays formateur que le
 * scout connaît.
 */
const GEM_BASE = 0.06;
const GEM_FLAIR = 0.07;
/** Une pépite se signe pour 55 % à 70 % de sa valeur (selon la connaissance du pays), au prix du pays. */
const PEPITE_PRICE = 0.7;
const PEPITE_KNOW = 0.15;
/** Un joueur à recruter s'achète de 90 % à 105 % de sa valeur, au prix du pays. */
const RECRUE_PRICE = 1.05;
const RECRUE_KNOW = 0.15;

/** makePlayer retire des points aux plus jeunes : on vise d'autant plus haut. */
const youthAllowance = (age: number): number => (age <= 19 ? 6 : age <= 21 ? 3 : 0);

/**
 * Un joueur repéré par un scout, avec son prix et l'avis (plus ou moins juste) du club sur son potentiel.
 * Le flair du scout et sa connaissance du pays font le joueur ; l'analyste fait la justesse de l'avis, le négociateur le prix.
 */
export function scoutPlayer(g: Game, rng: Rng, countryId: string, pos: Pos | null, band: ScoutBand, scoutId?: number): ScoutFind {
  const c = countryOf(countryId);
  const scout = scoutFor(g, scoutId);
  const know = (scout?.knowledge?.[countryId] ?? 0) / 100;
  const lvl = flairOf(g, scout);
  const judge = staffLevel(g, 'analyste');
  const deal = staffLevel(g, 'negociateur');
  const ref = teamLevel(g);
  const [lo, hi] = BAND_AGES[band];
  const age = rint(rng, lo, hi);
  const post = pos ?? POS_ORDER[weighted(rng, c.posts)];

  const target = bandLevel(ref, c, band, know, lvl) + gauss(rng) * 3;

  const p: Player = makePlayer(rng, g.nextPlayerId++, -1, post, target + youthAllowance(age), age);
  p.first = pick(rng, c.first);
  p.last = pick(rng, c.last);
  p.nation = c.id;
  for (const k of STAT_KEYS) if (c.boost[k]) p[k] = Math.min(99, p[k] + c.boost[k]!);

  // Potentiel : une vraie pépite est rare (plus fréquente chez un scout de flair qui connaît le pays) ; les autres
  // jeunes ont le potentiel d'un joueur de l'effectif, un peu mieux dans un pays formateur.
  const o = ovr(p);
  if (band === 'pepites') {
    const gem = rnd(rng) < GEM_BASE + GEM_FLAIR * know * Math.min(3, lvl);
    const reach = gem ? rint(rng, 4, 10) : rint(rng, -10, 0) + Math.round(2 * know);
    p.pot = Math.min(95, Math.max(o + 4, Math.round(ref + reach + 0.4 * c.youth)));
  } else if (band === 'espoirs') {
    p.pot = Math.min(95, o + rint(rng, 2, Math.round(4 + 0.4 * c.youth + 3 * know + 0.7 * lvl)));
  } else {
    p.pot = Math.min(95, o + (age <= 26 ? rint(rng, 0, 3) : 0));
  }

  // L'avis du scout sur le potentiel : parfois trop optimiste (une fausse pépite) quand il connaît mal le pays.
  if (age <= 23) {
    // (Un scout à l'œil de lynx ne s'emballe jamais pour une fausse pépite.)
    if (rnd(rng) < 0.35 * (1 - know) * (1 - 0.15 * (judge - 1)) && scout?.trait !== 'lynx') {
      p.hidden = rint(rng, 7, 12);
    } else {
      const spread = Math.round(6 * (1 - know) - (judge - 1));
      if (spread > 0) p.hidden = rint(rng, -spread, spread);
    }
  }

  // Ce que le rapport dit de plus (les notes cachées, voir character.ts) : un scout qui connaît bien le pays a vu le
  // joueur assez souvent pour juger de sa régularité ; un bon analyste a épluché son passé médical.
  if (know >= 0.5) tell(p, 'reg');
  if (judge >= SOLID) tell(p, 'rob');

  const kind = band === 'pepites' ? 'pepite' : 'recrue';
  const base = valueOf(p) * c.price;
  const price =
    kind === 'pepite'
      ? Math.max(1, Math.round(base * (PEPITE_PRICE - PEPITE_KNOW * know)))
      : Math.max(1, Math.round(base * (RECRUE_PRICE - RECRUE_KNOW * know) * (1 - 0.03 * deal)));
  return { player: p, kind, price, left: FIND_DAYS, country: c.id };
}

/** Un scout rentre de mission : 1 à 3 joueurs, et une meilleure connaissance du pays (la sienne). */
function returnFromMission(g: Game, m: Scouting['missions'][number]): string {
  const c = countryOf(m.country);
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, m.id, 5151));
  const scout = (m.scoutId !== undefined ? memberById(g, m.scoutId) : undefined) ?? scoutsOf(g)[0];
  const lvl = flairOf(g, scout);
  const know = scout?.knowledge?.[m.country] ?? 0;
  const n = 1 + (lvl >= SOLID ? 1 : 0) + (know >= 60 ? 1 : 0);
  const learn = (): void => {
    if (scout) (scout.knowledge ??= {})[m.country] = Math.min(100, Math.round(know + (12 + 4 * lvl) * (scout.trait === 'polyglotte' ? 2 : 1)));
  };
  const who = scout ? `Ton scout ${fullName(scout)}` : 'Ton scout';
  const wanted = cleanCriteria(m.criteria);
  if (!wanted) {
    const finds = Array.from({ length: n }, () => scoutPlayer(g, rng, m.country, m.pos, m.band, scout?.id));
    g.scouting.finds.push(...finds);
    credit(g, 'found', finds.length);
    learn();
    return `${who} rentre de ${c.name} avec ${n} joueurs à étudier (Marché › Scout).`;
  }
  // Recherche ciblée : il observe plus de joueurs, et ne garde que ceux qui remplissent tous les critères
  // (les plus forts sur la qualité recherchée d'abord). Personne ? Il ramène le profil le plus proche de la demande.
  const seen = Array.from({ length: n + 2 + Math.round(2 * lvl) }, () => scoutPlayer(g, rng, m.country, m.pos, m.band, scout?.id));
  const key = wanted.stat;
  const worth = (f: ScoutFind): number => (key ? f.player[key] * 2 + ovr(f.player) : ovr(f.player));
  const matches = seen.filter((f) => meetsCriteria(f, wanted)).sort((a, b) => worth(b) - worth(a)).slice(0, n);
  learn();
  if (matches.length > 0) {
    g.scouting.finds.push(...matches.map((f): ScoutFind => ({ ...f, fit: 'match' })));
    credit(g, 'found', matches.length);
    const k = matches.length;
    return `${who} rentre de ${c.name} avec ${k} joueur${k > 1 ? 's' : ''} qui ${k > 1 ? 'correspondent' : 'correspond'} à tes critères (Marché › Scout).`;
  }
  const closest = [...seen].sort((a, b) => shortfall(a, wanted) - shortfall(b, wanted) || worth(b) - worth(a))[0];
  g.scouting.finds.push({ ...closest, fit: 'close' });
  credit(g, 'found', 1);
  return `${who} rentre de ${c.name} sans personne qui remplisse tous tes critères : il ramène le profil le plus proche (Marché › Scout).`;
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
  if (gone > 0) notes.push(`${gone} joueur${gone > 1 ? 's' : ''} repéré${gone > 1 ? 's' : ''} par tes scouts ${gone > 1 ? 'ont' : 'a'} signé ailleurs.`);
  for (const m of g.scouting.missions) m.left--;
  const back = g.scouting.missions.filter((x) => x.left <= 0);
  for (const m of back) notes.push(returnFromMission(g, m));
  g.scouting.missions = g.scouting.missions.filter((x) => x.left > 0);
  // Ceux qui ont une mission permanente repartent aussitôt.
  notes.push(...standingMissions(g, back.map((m) => m.scoutId).filter((id): id is number => id !== undefined)));
  return notes;
}

/** Signe une pépite ou achète une recrue du rapport du scout. */
export function signFind(g: Game, index: number): boolean {
  const f = g.scouting.finds[index];
  const squad = g.players.filter((p) => p.clubId === g.userClubId).length;
  if (!f || g.cash < f.price || squad >= SQUAD_MAX || !isWindowOpen(g) || budgetRefusal(g, marketWage(f.player))) return false;
  g.cash = round1(g.cash - f.price);
  credit(g, 'signed');
  // Ce que le négociateur a fait gagner sur une recrue (3 % par niveau).
  if (f.kind === 'recrue') credit(g, 'saved', f.price * (1 / (1 - 0.03 * staffLevel(g, 'negociateur')) - 1));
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
