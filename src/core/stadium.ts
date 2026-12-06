// Le stade et la banque : des chantiers qui durent et réduisent la capacité pendant les travaux,
// des places VIP et des loges qui rapportent plus, et un emprunt pour financer ce qu'on ne peut pas payer tout de suite.

import { MAX_LEVEL, scale, upgradeCost } from './values';
import { round1 } from './util';
import { tell } from './inbox';
import { hashSeed } from './rng';
import { COUNTRY, homeCountry, type CountryId } from './countries';
import type { Club, Game } from './types';

export type WorksKind = 'stade' | 'vip' | 'loges';

/** Places VIP et loges : 3 niveaux chacune. */
export const SEAT_MAX = 3;
const VIP_COST = [25, 60, 120];
const LOGES_COST = [40, 90, 180];
/** Durée des chantiers, en journées de championnat : agrandir le stade prend plus de temps à chaque niveau. */
const STADE_ROUNDS = [3, 4, 5, 6];
const SEAT_ROUNDS = 2;
/** Part de la capacité ouverte pendant les travaux. */
export const WORKS_CAPACITY: Record<WorksKind, number> = { stade: 0.75, vip: 0.9, loges: 0.9 };
/** Recette en plus par niveau de places VIP et de loges. */
const VIP_BONUS = 0.06;
const LOGES_BONUS = 0.1;

export const WORKS_LABEL: Record<WorksKind, string> = { stade: 'Agrandir le stade', vip: 'Places VIP', loges: 'Loges' };

export const seatsOf = (g: Game): { vip: number; loges: number } => g.seats ?? { vip: 0, loges: 0 };

/** Ce que les places VIP et les loges ajoutent à la recette d'un match à domicile. */
export const seatFactor = (g: Game, s = seatsOf(g)): number => 1 + VIP_BONUS * s.vip + LOGES_BONUS * s.loges;
/** Pendant un chantier, une partie du stade est fermée. */
export const worksFactor = (g: Game): number => (g.works ? WORKS_CAPACITY[g.works.kind] : 1);
/** Tout ce qui fait varier la recette d'un match à domicile, à part le niveau du stade et les supporters. */
export const gateFactor = (g: Game): number => seatFactor(g) * worksFactor(g);
/** Entretien des places VIP et des loges, par journée. */
export const seatUpkeep = (g: Game): number => round1(0.25 * (seatsOf(g).vip + seatsOf(g).loges));

export const worksLevel = (g: Game, kind: WorksKind): number => (kind === 'stade' ? g.buildings.stade : seatsOf(g)[kind]);
export const worksMax = (kind: WorksKind): number => (kind === 'stade' ? MAX_LEVEL : SEAT_MAX);
export function worksCost(g: Game, kind: WorksKind): number {
  const lvl = worksLevel(g, kind);
  if (lvl >= worksMax(kind)) return Infinity;
  return kind === 'stade' ? upgradeCost(lvl) : (kind === 'vip' ? VIP_COST : LOGES_COST)[lvl];
}
export const worksRounds = (g: Game, kind: WorksKind): number => (kind === 'stade' ? STADE_ROUNDS[g.buildings.stade - 1] ?? 6 : SEAT_ROUNDS);

export type WorksRefusal = 'busy' | 'max' | 'cash' | null;
export function worksRefusal(g: Game, kind: WorksKind, paidByBoard = false): WorksRefusal {
  if (g.works) return 'busy';
  if (worksLevel(g, kind) >= worksMax(kind)) return 'max';
  if (!paidByBoard && g.cash < worksCost(g, kind)) return 'cash';
  return null;
}

/** Lance un chantier (un seul à la fois). Payé tout de suite, sauf quand la direction le finance. */
export function startWorks(g: Game, kind: WorksKind, paidByBoard = false): boolean {
  if (worksRefusal(g, kind, paidByBoard)) return false;
  if (!paidByBoard) g.cash = round1(g.cash - worksCost(g, kind));
  const n = worksRounds(g, kind);
  g.works = { kind, left: n, total: n };
  return true;
}

/** Après chaque journée : le chantier avance ; une fois fini, le stade gagne son niveau ou ses places. */
export function worksAfterRound(g: Game): void {
  const w = g.works;
  if (!w || g.userClubId < 0) return;
  w.left--;
  if (w.left > 0) return;
  delete g.works;
  if (w.kind === 'stade') {
    g.buildings.stade++;
    tell(g, `Fin des travaux : le stade passe au niveau ${g.buildings.stade}, toutes ses tribunes sont ouvertes.`);
  } else {
    const s = { ...seatsOf(g) };
    s[w.kind]++;
    g.seats = s;
    tell(g, `Fin des travaux : ${w.kind === 'vip' ? 'les nouvelles places VIP' : 'les nouvelles loges'} accueillent leurs premiers spectateurs.`);
  }
}

// ---------- La banque ----------

/** Deux formules : remboursement en une saison (+10 % d'intérêts) ou en deux saisons (+18 %). */
export const LOAN_PLANS = [
  { rounds: 18, rate: 0.1, label: 'Sur une saison (18 journées)' },
  { rounds: 36, rate: 0.18, label: 'Sur deux saisons (36 journées)' },
] as const;
/** Montant maximal d'un emprunt, selon la division. */
export const loanMax = (g: Game): number => Math.round(60 * scale(g));
/** Avant de prêter, la banque demande l'avis de la direction. */
export const LOAN_TRUST = 30;

export type LoanRefusal = 'busy' | 'trust' | 'amount' | null;
export function loanRefusal(g: Game, amount: number): LoanRefusal {
  if (g.loan) return 'busy';
  if ((g.board?.trust ?? 60) < LOAN_TRUST) return 'trust';
  if (amount <= 0 || amount > loanMax(g)) return 'amount';
  return null;
}

export function borrow(g: Game, amount: number, planIndex: number): boolean {
  const plan = LOAN_PLANS[planIndex];
  if (!plan || loanRefusal(g, amount)) return false;
  const total = round1(amount * (1 + plan.rate));
  g.loan = { amount, total, perRound: round1(total / plan.rounds), left: plan.rounds };
  g.cash = round1(g.cash + amount);
  tell(g, `La banque te prête ${amount} k€ : ${g.loan.perRound} k€ à rembourser à chaque journée pendant ${plan.rounds} journées.`);
  return true;
}

/** L'échéance de la journée (0 sans emprunt). La dernière solde exactement ce qui reste dû. */
export function loanPayment(g: Game): number {
  const l = g.loan;
  if (!l) return 0;
  const pay = l.left <= 1 ? l.total : Math.min(l.perRound, l.total);
  l.total = round1(l.total - pay);
  l.left--;
  if (l.left <= 0 || l.total <= 0) {
    delete g.loan;
    tell(g, 'Dernière échéance payée : ton emprunt est remboursé.');
  }
  return pay;
}

/** Ce qu'il reste à payer ; un remboursement anticipé annule une partie des intérêts (5 % de réduction). */
export const loanRemaining = (g: Game): number => (g.loan ? g.loan.total : 0);
export const earlyRepayment = (g: Game): number => round1(loanRemaining(g) * 0.95);

export function repayLoan(g: Game): boolean {
  if (!g.loan) return false;
  const cost = earlyRepayment(g);
  if (g.cash < cost) return false;
  g.cash = round1(g.cash - cost);
  delete g.loan;
  tell(g, `Emprunt remboursé en avance : ${cost} k€.`);
  return true;
}

/** Places du stade selon son niveau (pour l'affichage : la recette se calcule ailleurs). */
const CAPACITY = [2500, 4500, 8000, 13000, 20000, 30000];

/** Les places d'un stade de ce niveau, avec ses places VIP et ses loges (hors travaux). */
export const placesAt = (level: number, s: { vip: number; loges: number }): number =>
  CAPACITY[Math.max(0, Math.min(MAX_LEVEL, level))] + 300 * s.vip + 100 * s.loges;

/** Le nombre de places du stade, travaux compris (une partie des tribunes est fermée pendant un chantier). */
export function capacityOf(g: Game): number {
  return Math.round(placesAt(g.buildings.stade, seatsOf(g)) * worksFactor(g));
}

/**
 * L'affluence d'un match : à domicile, le stade se remplit selon l'humeur des supporters (plein pour un derby) ;
 * à l'extérieur, le nombre de tes supporters qui font le déplacement.
 */
export function crowdOf(g: Game, home: boolean, derby: boolean): number {
  if (!home) return Math.round((150 + 12 * g.fans) * (derby ? 2 : 1) / 50) * 50;
  const fill = Math.min(1, 0.4 + 0.55 * (g.fans / 100) + (derby ? 0.25 : 0));
  return Math.round((capacityOf(g) * fill) / 50) * 50;
}

/** Les places du stade d'un club de l'ordinateur, selon sa division (Division 1 à 4), avant sa taille propre. */
const AI_CAPACITY = [28000, 15000, 8000, 4000];
/** Un grand club étranger reçoit dans un grand stade. */
const FOREIGN_CAPACITY = 40000;
/** La tribune des visiteurs : la part du stade qui leur est réservée. */
export const AWAY_SHARE = 0.12;

/** Le stade d'un match, tel que la vue 3D le montre. */
export interface MatchStadium {
  /** Nombre de places. */
  capacity: number;
  /** Part des places occupées, de 0 à 1. */
  fill: number;
  /** Part de la tribune des visiteurs qui est occupée, de 0 à 1. */
  away: number;
  /** Sa forme, son nom, ses places VIP, ses loges, son chantier (absent des matchs enregistrés avant). */
  look?: StadiumLook;
}

/**
 * Le stade où se joue un match : celui du club du joueur s'il reçoit (ses places, ses supporters), sinon celui du club
 * qui reçoit, d'autant plus grand que sa division est haute et le club important. Pour un derby, tout le monde vient.
 */
export function matchStadium(g: Game, homeId: number, derby: boolean): MatchStadium {
  const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
  const club = g.clubs[homeId];
  if (homeId === g.userClubId) {
    const capacity = capacityOf(g);
    const s = seatsOf(g);
    const look = club ? { ...lookOf(g, club), vip: s.vip, loges: s.loges, works: g.works?.kind ?? null } : undefined;
    return { capacity, fill: crowdOf(g, true, derby) / capacity, away: derby ? 1 : 0.45, ...(look ? { look } : {}) };
  }
  const stature = club?.stature ?? 1;
  // Les championnats étrangers ont leurs divisions à part (10 à 13, 20 à 23…) : chacune a la capacité de son rang.
  const tier = club && club.division >= 10 ? club.division % 10 : club?.division ?? 1;
  const base = !club ? AI_CAPACITY[1] : tier >= 0 && tier < AI_CAPACITY.length ? AI_CAPACITY[tier] : FOREIGN_CAPACITY;
  const capacity = Math.round((base * stature) / 500) * 500;
  const fill = clamp01(0.5 + 0.35 * (stature - 0.75) / 0.55 + (derby ? 0.25 : 0));
  const away = clamp01(crowdOf(g, false, derby) / (AWAY_SHARE * capacity));
  if (!club) return { capacity, fill, away };
  // Un club de l'ordinateur a des places VIP et des loges à la mesure de son rang : aucune en Division 4, toutes chez
  // un grand club de Division 1 ou un club étranger.
  const rank = tier >= 0 && tier < AI_CAPACITY.length ? (AI_CAPACITY.length - 1 - tier) * stature : 3.5 * stature;
  const level = (x: number): number => Math.max(0, Math.min(SEAT_MAX, Math.floor(x)));
  return { capacity, fill, away, look: { ...lookOf(g, club), vip: level(rank), loges: level(rank - 0.8), works: null } };
}

/** Ce qui fait l'allure d'un stade en 3D, au-delà de ses places. */
export interface StadiumLook {
  /** De quoi tirer sa forme et ses couleurs : toujours la même pour un club (elle vient de son nom). */
  seed: number;
  /** Son nom, comme on l'écrit sur la tribune principale. */
  name: string;
  /** Places VIP et loges : 0 à 3 niveaux (voir `SEAT_MAX`). */
  vip: number;
  loges: number;
  /** Le chantier en cours : une partie des tribunes est fermée. */
  works: WorksKind | null;
}

/** La graine d'un club, tirée de son nom : la même d'une partie à l'autre. */
export function clubSeed(name: string): number {
  return hashSeed(...Array.from(name, (ch) => ch.codePointAt(0) ?? 0)) >>> 0;
}

/** La ville d'un club : son nom sans le préfixe (« Racing », « Real »…) ni le suffixe (« United »), ni « do », « de »… */
export function cityOf(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return name.trim();
  const rest = /^(United|City|Town|FC|SC)$/.test(words[words.length - 1]) ? words.slice(0, -1) : words.slice(1);
  while (rest.length > 1 && /^(do|da|de|di|del|der|van|von)$/.test(rest[0])) rest.shift();
  return rest.join(' ');
}

/** « de Solangis », « d'Aiguemarine », « du Mans », « des Ulis », « de la Roche » : la préposition française devant un nom de ville. */
function deFr(city: string): string {
  if (/^Le /.test(city)) return `du ${city.slice(3)}`;
  if (/^Les /.test(city)) return `des ${city.slice(4)}`;
  if (/^La /.test(city)) return `de la ${city.slice(3)}`;
  if (/^L['’]/.test(city)) return `de l’${city.slice(2)}`;
  return /^[AEIOUYÀÂÉÈÊËÎÏÔÛÜaeiouy]/.test(city) ? `d’${city}` : `de ${city}`;
}

/** Les adjectifs allemands qui ne s'obtiennent pas en ajoutant « er » au nom de la ville. */
const GERMAN_ADJECTIVES: Readonly<Record<string, string>> = {
  München: 'Münchner', Bremen: 'Bremer', Dresden: 'Dresdner', Hannover: 'Hannoveraner', Münster: 'Münsteraner', Halle: 'Hallenser',
};

/** « Kölner », « Karlsruher », « Münchner » : l'adjectif allemand d'une ville, pour « Kölner Arena ». */
export function germanAdjective(city: string): string {
  return GERMAN_ADJECTIVES[city] ?? (city.endsWith('e') ? `${city}r` : `${city}er`);
}

/**
 * Le nom du stade d'un club, dans la langue de son pays : celui de sa ville le plus souvent, parfois celui d'une figure
 * du club (un prénom et un nom du pays). Toujours le même pour un club.
 */
export function stadiumName(name: string, country: string | undefined, seed: number): string {
  const city = cityOf(name);
  const pick = <T>(list: readonly T[], k: number): T => list[(seed >>> k) % list.length];
  const person = (id: CountryId): string => `${pick(COUNTRY[id].first, 5)}-${pick(COUNTRY[id].last, 11)}`;
  const variant = seed % 4;
  switch (country) {
    case 'Espagne':
      return [`Estadio ${city}`, `Estadio Municipal de ${city}`, `Estadio ${person('es').replace('-', ' ')}`, `Nuevo Estadio de ${city}`][variant];
    case 'Italie':
      return [`Stadio ${city}`, `Stadio Comunale di ${city}`, `Stadio ${person('it').replace('-', ' ')}`, `Stadio Comunale ${city}`][variant];
    case 'Allemagne':
      return [`Stadion ${city}`, `${germanAdjective(city)} Arena`, `${pick(COUNTRY.de.last, 11)}-Stadion`, `Stadion an der ${germanAdjective(city)} Straße`][variant];
    case 'Portugal':
      return [`Estádio ${city}`, `Estádio Municipal de ${city}`][variant % 2];
    case 'Angleterre':
    case 'Écosse':
      return [`${city} Park`, `${city} Road`, `${city} Lane`][variant % 3];
    case 'Pays-Bas':
      return `${city} Stadion`;
    case 'Belgique':
      return [`Stade de ${city}`, `${city} Stadion`][variant % 2];
    case 'Serbie':
      return `Stadion ${city}`;
    case 'Turquie':
      return `${city} Stadyumu`;
    default:
      return [`Stade ${deFr(city)}`, `Stade municipal ${deFr(city)}`, `Stade ${person('fr')}`, `Parc des sports ${deFr(city)}`][variant];
  }
}

/** La forme et le nom du stade d'un club, avant ses places VIP, ses loges et son chantier. */
function lookOf(g: Game, club: Club): Pick<StadiumLook, 'seed' | 'name'> {
  const seed = clubSeed(club.name);
  return { seed, name: stadiumName(club.name, club.country ?? homeCountry(g).name, seed) };
}
