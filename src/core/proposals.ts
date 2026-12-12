// Proposer un joueur à un club : tu choisis le club et ton prix. Le club regarde s'il en a besoin (titulaire chez lui ?
// joueur de rotation ? simple remplaçant ?), son âge et sa caisse ; il accepte, ou l'on négocie : il fait une offre qui
// monte à chaque tour, et après 4 propositions sans accord, il met fin aux négociations.
// Une seule proposition par club et par joueur à chaque période de mercato : on ne peut pas sonder son prix limite.
// Les acheteurs : les clubs du pays et les clubs étrangers (leur caisse compte : aucun n'a un budget sans limite, et
// les étrangers ne veulent que des joueurs à leur niveau), et quelques clubs du bout du monde, toujours preneurs tant
// qu'il leur reste du budget pour la saison. Un joueur vendu à l'étranger quitte le championnat.

import { quickSalesDone, removePlayer, saleWindow, saturation, sellOnAmount } from './economy';
import { divScale, SQUAD_MIN, valueOf } from './values';
import { typicalIncome } from './rivals';
import { tell } from './inbox';
import { ABROAD, canPayWage, cashOf, chargeClub, isForeignClub, logMove, SELL_ON_PCT, sellToAi, spendable, strip } from './mercato';
import { ensureForeignClubs, FOREIGN } from './euro';
import { isAbroadDivision, tierOf } from './countries';
import { isElite } from './haggle';
import { ovr, slotsOf } from './ratings';
import { hashSeed, makeRng, pick, rnd, type Rng } from './rng';
import { isWindowOpen, windowText } from './transfers';
import type { Club, Game, Player } from './types';
import { DIVISIONS } from './world';

export type Interest = 'fort' | 'moyen' | 'faible' | 'aucun';

export const INTEREST_LABEL: Record<Interest, string> = {
  fort: 'Très intéressé',
  moyen: 'Intéressé',
  faible: 'Peu intéressé',
  aucun: 'Pas intéressé',
};

/** Ce que le club paierait au plus : 90 % de la valeur s'il serait titulaire chez lui, 75 % pour un joueur de rotation. */
const STARTER_SHARE = 0.9;
const ROTATION_SHARE = 0.75;
/** Un joueur de 31 ans ou plus vaut 20 % de moins pour lui. */
const VETERAN_SHARE = 0.8;
/**
 * L'appétit d'un club du bout du monde, pour un joueur, à un mercato : de 85 % à 135 % de sa valeur (10 % de plus pour un
 * joueur d'exception). Il change d'un club à l'autre et d'un mercato à l'autre : certains paient plus que la valeur.
 */
const WORLD_MIN = 0.85;
const WORLD_SPREAD = 0.5;
const ELITE_WORLD_BONUS = 0.1;
/** Au-dessus de sa valeur : le club se dit très intéressé. */
const WORLD_KEEN = 1;
/** Pour un joueur d'exception (niveau 91 et plus) : jusqu'à 125 % de sa valeur s'il serait titulaire, 105 % en rotation. */
const ELITE_STARTER = 1.25;
const ELITE_ROTATION = 1.05;

const windowCode = (g: Game): number => (g.round < 8 ? 0 : g.round <= 10 ? 1 : 2);
export function worldAppetite(g: Game, c: Club, p: Player): number {
  const r = rnd(makeRng(hashSeed(g.seed, g.season, windowCode(g), c.id, p.id, 9191)));
  return WORLD_MIN + WORLD_SPREAD * r + (isElite(p) ? ELITE_WORLD_BONUS : 0);
}

const WORLD_TACTIC: Club['tactic'] = { formation: '4-4-2', style: 'possession', mentality: 'equilibre' };
/**
 * Des clubs du bout du monde, inventés : toujours preneurs, tant qu'il leur reste du budget. Ils ne jouent aucune
 * compétition. Chacun dépense au plus, par saison, 12 % des recettes d'un club moyen de Division 1 pour tes joueurs.
 */
export const WORLD_SHARE = 0.12;
export const worldBudget = (): number => Math.round(WORLD_SHARE * typicalIncome(divScale(0)));
/** Ce qu'il reste à un club du bout du monde à dépenser cette saison. */
export function worldLeft(g: Game, c: Club): number {
  const spent = g.worldSpent?.season === g.season ? (g.worldSpent.byClub[c.id] ?? 0) : 0;
  return Math.max(0, worldBudget() - spent);
}
/** Ce qu'un acheteur peut mettre aujourd'hui : son budget de la saison (bout du monde), ou la part de sa caisse qu'il engage. */
export const buyerMeans = (g: Game, c: Club): number => (isWorldBuyer(c) ? worldLeft(g, c) : spendable(g, c.id));
export const WORLD_BUYERS: Club[] = [
  { id: 90001, name: "Sable d'Or FC", short: 'SDO', country: 'Émirats', colors: ['#c9a227', '#ffffff'], division: FOREIGN, tactic: WORLD_TACTIC, lineup: [] },
  { id: 90002, name: 'Dragons de Jade', short: 'DJA', country: 'Chine', colors: ['#0f7b5f', '#f2d16b'], division: FOREIGN, tactic: WORLD_TACTIC, lineup: [] },
  { id: 90003, name: 'Club Sierra Azul', short: 'CSA', country: 'Mexique', colors: ['#1d4ed8', '#ffffff'], division: FOREIGN, tactic: WORLD_TACTIC, lineup: [] },
  { id: 90004, name: 'Fjordhavn IF', short: 'FJH', country: 'Norvège', colors: ['#b91c1c', '#ffffff'], division: FOREIGN, tactic: WORLD_TACTIC, lineup: [] },
  { id: 90005, name: 'Kōkai Marines', short: 'KOM', country: 'Japon', colors: ['#0b2545', '#e0e7ff'], division: FOREIGN, tactic: WORLD_TACTIC, lineup: [] },
];
export const isWorldBuyer = (c: Club): boolean => c.id >= 90000;
/** Un club étranger (de Coupe d'Europe) ou du bout du monde. */
export const isAbroad = (c: Club): boolean => c.division >= DIVISIONS;

/** Le club acheteur : du pays, étranger, ou du bout du monde. */
export const buyerOf = (g: Game, id: number): Club | undefined => (id >= 90000 ? WORLD_BUYERS.find((c) => c.id === id) : g.clubs[id]);

const squadOf = (g: Game, clubId: number): Player[] => g.players.filter((p) => p.clubId === clubId && !p.loanOut);

/** Les clubs du pays à qui l'on peut proposer un joueur. */
export const proposalClubs = (g: Game): Club[] => [
  // Les clubs de ton pays, les clubs étrangers inventés, et les premières divisions des autres pays (voir countries.ts).
  ...g.clubs.filter(
    (c) => c.id !== g.userClubId && ((c.division < DIVISIONS && c.cash !== undefined) || (c.division === FOREIGN && !!c.country) || (isAbroadDivision(c.division) && tierOf(c.division) === 0)),
  ),
  ...WORLD_BUYERS,
];

/** Le joueur serait-il titulaire chez lui ? Ou au moins dans ses 14 meilleurs ? */
function roleThere(g: Game, p: Player, c: Club): 'titulaire' | 'rotation' | 'remplacant' {
  const squad = squadOf(g, c.id).sort((a, b) => ovr(b) - ovr(a));
  const need = slotsOf(c.tactic.formation).filter((x) => x === p.pos).length;
  const atPos = squad.filter((x) => x.pos === p.pos);
  const weakestStarter = atPos[Math.max(0, Math.min(need, atPos.length) - 1)];
  if (!weakestStarter || ovr(p) > ovr(weakestStarter) + 1) return 'titulaire';
  const fourteenth = squad[Math.min(13, squad.length - 1)];
  return !fourteenth || ovr(p) >= ovr(fourteenth) ? 'rotation' : 'remplacant';
}

export interface ClubView {
  interest: Interest;
  /** Pourquoi, en une phrase. */
  reason: string;
  /** Ce qu'il paierait au plus (caché au joueur : il ne voit que l'intérêt). */
  max: number;
}

/** L'intérêt d'un club pour ton joueur, et ce qu'il paierait au plus (avec ou sans pourcentage à la revente). */
export function clubView(g: Game, p: Player, c: Club, sellOn = false): ClubView {
  if (isWorldBuyer(c)) {
    const appetite = worldAppetite(g, c, p);
    const share = appetite * (p.age >= 31 ? VETERAN_SHARE : 1) * saturation(g, p);
    const wanted = sellOn ? sellOnAmount(valueOf(p) * share) : valueOf(p) * share;
    if (wanted < 1) return { interest: 'aucun', reason: 'Il ne les intéresse pas.', max: 0 };
    // Son budget de la saison limite l'offre.
    const left = worldLeft(g, c);
    const max = Math.floor(Math.min(wanted, left));
    if (max < 1) return { interest: 'aucun', reason: 'Leur budget de la saison est dépensé.', max: 0 };
    if (max < wanted * 0.7) return { interest: 'faible', reason: 'Ils le voudraient, mais leur budget de la saison est juste.', max };
    return appetite >= WORLD_KEEN
      ? { interest: 'fort', reason: 'Prêt à payer plus que sa valeur.', max }
      : { interest: 'moyen', reason: 'Preneur, mais il compte ses sous.', max };
  }
  const role = roleThere(g, p, c);
  if (role === 'remplacant') return { interest: 'aucun', reason: 'Il ne jouerait pas chez eux.', max: 0 };
  // Un club du pays tient son budget de salaires (voir rivals.ts) : l'indemnité ne suffit pas, il faut payer le joueur.
  if (!canPayWage(g, c, p)) return { interest: 'aucun', reason: 'Son salaire dépasse leur budget.', max: 0 };
  // Un joueur d'exception (niveau 91 et plus) : le club peut payer plus que sa valeur.
  let share = isElite(p) ? (role === 'titulaire' ? ELITE_STARTER : ELITE_ROTATION) : role === 'titulaire' ? STARTER_SHARE : ROTATION_SHARE;
  if (p.age >= 31) share *= VETERAN_SHARE;
  // Le marché sature : au-delà de 2 ventes à ton initiative pendant ce mercato, chacune fait baisser le prix de 20 %
  // (60 % du prix au moins ; un joueur d'exception y échappe).
  const wanted = valueOf(p) * share * saturation(g, p);
  const max = Math.floor(Math.min(sellOn ? sellOnAmount(wanted) : wanted, spendable(g, c.id)));
  if (max < 1) return { interest: 'aucun', reason: 'Leur caisse est vide.', max: 0 };
  // La caisse limite l'offre : le club reste intéressé, mais ne peut pas suivre.
  if (max < wanted * 0.7) return { interest: 'faible', reason: 'Ils le voudraient, mais leur caisse est juste.', max };
  return role === 'titulaire'
    ? { interest: 'fort', reason: p.age >= 31 ? 'Il serait titulaire, malgré son âge.' : 'Il serait titulaire chez eux.', max }
    : { interest: 'moyen', reason: 'Il ferait partie de leur rotation.', max };
}

const triedKey = (playerId: number, clubId: number): string => `${playerId}-${clubId}`;

/** Ce club a-t-il déjà reçu une proposition pour ce joueur pendant ce mercato ? */
export function alreadyTried(g: Game, playerId: number, clubId: number): boolean {
  const t = g.saleTried;
  return !!t && t.window === saleWindow(g) && t.keys.includes(triedKey(playerId, clubId));
}

function markTried(g: Game, playerId: number, clubId: number): void {
  const w = saleWindow(g);
  if (!g.saleTried || g.saleTried.window !== w) g.saleTried = { window: w, keys: [] };
  g.saleTried.keys.push(triedKey(playerId, clubId));
}

/** Pourquoi on ne peut pas proposer ce joueur à ce club (null si on peut). */
export function proposalRefusal(g: Game, playerId: number, clubId: number, price: number): string | null {
  const p = g.players.find((x) => x.id === playerId && x.clubId === g.userClubId);
  const c = buyerOf(g, clubId);
  if (!p) return 'Ce joueur n’est plus au club.';
  if (p.loanIn) return 'Un joueur emprunté ne peut pas être vendu.';
  if (!c || !proposalClubs(g).some((x) => x.id === c.id)) return 'Choisis un club.';
  if (!isWindowOpen(g)) return `${windowText(g)}. Les ventes se font pendant le mercato.`;
  if (squadOf(g, g.userClubId).length <= SQUAD_MIN) return `Tu ne peux pas descendre sous ${SQUAD_MIN} joueurs.`;
  if (alreadyTried(g, playerId, clubId)) return 'Ce club a déjà reçu une proposition pour lui pendant ce mercato.';
  if (!Number.isFinite(price) || price < 1) return 'Indique un prix.';
  return null;
}

export type ProposalResult =
  | { kind: 'accepte'; amount: number }
  | { kind: 'contre'; amount: number; tries: number; left: number }
  | { kind: 'rupture'; reason: string }
  | { kind: 'refuse'; reason: string };

/** La vente faite à ta proposition, et son message. */
function sell(g: Game, p: Player, c: Club, amount: number, sellOn: boolean): void {
  const where = completeSale(g, p, c, amount, sellOn);
  tell(g, `${p.first} ${p.last} rejoint ${where} pour ${amount} k€, après ta proposition${sellOn ? ` (tu gardes ${Math.round(SELL_ON_PCT * 100)} % de sa prochaine revente)` : ''}.`);
}

/**
 * La vente elle-même, sans message : l'argent, le pourcentage à la revente, le départ du joueur. Renvoie l'acheteur tel
 * qu'on l'écrit (avec son pays s'il est étranger). Sert aussi au négociateur (voir cellule.ts).
 */
export function completeSale(g: Game, p: Player, c: Club, amount: number, sellOn: boolean): string {
  g.quickSold = { window: saleWindow(g), count: quickSalesDone(g) + 1 };
  g.cash = Math.round((g.cash + amount) * 10) / 10;
  if (sellOn) p.sellOn = { clubId: g.userClubId, pct: SELL_ON_PCT };
  const where = isAbroad(c) ? `${c.name} (${c.country ?? 'étranger'})` : c.name;
  if (isWorldBuyer(c)) {
    // Le bout du monde : il quitte le jeu, et le club entame son budget de la saison.
    removePlayer(g, p.id);
    logMove(g, p, g.userClubId, ABROAD, amount, { ex: true });
    if (g.worldSpent?.season !== g.season) g.worldSpent = { season: g.season, byClub: {} };
    g.worldSpent.byClub[c.id] = (g.worldSpent.byClub[c.id] ?? 0) + amount;
  } else transferTo(g, p, c, amount);
  return where;
}

/**
 * Ton joueur rejoint le club qui l'achète, qui le paie de sa caisse (l'argent que tu touches se compte ailleurs) : un
 * club du pays (voir `sellToAi`), ou un club étranger, dont le plus faible joueur au même poste s'en va (hors du jeu).
 */
export function transferTo(g: Game, p: Player, c: Club, amount: number): void {
  removePlayer(g, p.id);
  if (!isAbroad(c)) {
    sellToAi(g, p, c.id, amount);
    return;
  }
  logMove(g, p, g.userClubId, c.id, amount, { ex: true });
  chargeClub(g, c.id, amount);
  const out = squadOf(g, c.id)
    .filter((x) => x.pos === p.pos)
    .sort((a, b) => ovr(a) - ovr(b))[0];
  g.players = g.players.filter((x) => x.id !== out?.id);
  g.players.push({ ...strip(p), clubId: c.id });
  c.lineup = [];
}

/** Le club qui vient chercher un de tes joueurs, et ce qu'il met sur la table. */
export interface Suitor {
  club: Club;
  amount: number;
}

/**
 * Le club qui vient chercher un de tes joueurs, dans les histoires (la star veut partir, un ambitieux veut partir, un
 * grand club étranger veut ton meilleur jeune). C'est un vrai club, qui paie de sa vraie caisse : le joueur ferait
 * partie de ses 14 meilleurs (un jeune de 21 ans ou moins compte presque pour son potentiel), il peut payer son
 * salaire, et au moins sa valeur ; il monte jusqu'à `premium` fois sa valeur si sa caisse suit. Un club du pays garde
 * la moitié de sa caisse, comme pour tout achat chez toi ; un club étranger y met tout ce qu'il garde pour recruter
 * chez toi. `where` : 'etranger' (un club étranger seulement) ou 'plus-haut' (un club du pays d'une division supérieure
 * d'abord, sinon un club étranger). Null si aucun club n'en a les moyens : l'histoire n'a pas lieu.
 */
export function suitorFor(g: Game, p: Player, premium: number, rng: Rng, where: 'etranger' | 'plus-haut'): Suitor | null {
  const value = valueOf(p);
  const div = g.clubs[g.userClubId].division;
  // Un monde sans autres pays : les grands clubs étrangers de la Coupe d'Europe font l'affaire.
  if (!g.clubs.some(isForeignClub)) ensureForeignClubs(g);
  const worth = Math.max(ovr(p), p.age <= 21 ? p.pot + (p.hidden ?? 0) - 4 : 0);
  const means = (c: Club): number => (isForeignClub(c) ? cashOf(g, c.id) : spendable(g, c.id));
  const able = (c: Club): boolean => {
    if (means(c) < value || !canPayWage(g, c, p)) return false;
    const squad = squadOf(g, c.id).sort((a, b) => ovr(b) - ovr(a));
    return squad.length === 0 || worth >= ovr(squad[Math.min(13, squad.length - 1)]);
  };
  const home = where === 'plus-haut' ? g.clubs.filter((c) => c.id !== g.userClubId && c.division < div && c.cash !== undefined && able(c)) : [];
  const pool = home.length > 0 ? home : g.clubs.filter((c) => isForeignClub(c) && (c.division === FOREIGN ? !!c.country : tierOf(c.division) === 0) && able(c));
  if (pool.length === 0) return null;
  const club = pick(rng, pool);
  return { club, amount: Math.round(Math.min(value * premium, means(club))) };
}

/** Une négociation : 4 propositions au plus ; sans accord, le club y met fin. */
export const MAX_TRIES = 4;
/** Les offres du club montent à chaque tour : 80 %, 88 %, puis 95 % de ce qu'il peut payer. */
const CLUB_STEPS = [0.8, 0.88, 0.95];
/** Un prix plus de deux fois trop haut agace le club : il compte pour deux propositions. */
const INSULT = 2;

/** La négociation en cours (elle tient jusqu'au prochain match), ou null. */
export function pendingCounter(g: Game): NonNullable<Game['saleCounter']> | null {
  const k = g.saleCounter;
  if (!k || k.season !== g.season || k.round !== g.round || !isWindowOpen(g)) return null;
  return g.players.some((p) => p.id === k.playerId && p.clubId === g.userClubId) ? k : null;
}

/** La négociation en cours avec ce club pour ce joueur, s'il y en a une. */
const ongoing = (g: Game, playerId: number, clubId: number) => {
  const k = pendingCounter(g);
  return k && k.playerId === playerId && k.clubId === clubId ? k : null;
};

/**
 * Propose un joueur à un club, à ton prix, ou continue la négociation en cours. Le club accepte si ton prix tient dans
 * ce qu'il peut payer ; sinon il fait une offre (qui monte à chaque tour). Après 4 propositions sans accord, il rompt.
 */
export function proposeSale(g: Game, playerId: number, clubId: number, price: number, sellOn = false): ProposalResult {
  ensureForeignClubs(g);
  const current = ongoing(g, playerId, clubId);
  // Une négociation en cours continue, même si le club est déjà marqué comme sollicité.
  const refusal = current ? (Number.isFinite(price) && price >= 1 ? null : 'Indique un prix.') : proposalRefusal(g, playerId, clubId, price);
  if (refusal) return { kind: 'refuse', reason: refusal };
  const p = g.players.find((x) => x.id === playerId)!;
  const c = buyerOf(g, clubId)!;
  const keep = current ? current.sellOn : sellOn;
  const view = clubView(g, p, c, keep);
  markTried(g, playerId, clubId);
  if (view.interest === 'aucun') {
    g.saleCounter = null;
    return { kind: 'refuse', reason: `${c.name} refuse : ${view.reason.charAt(0).toLowerCase()}${view.reason.slice(1)}` };
  }
  const amount = Math.round(price);
  if (amount <= view.max) {
    g.saleCounter = null;
    sell(g, p, c, amount, keep);
    return { kind: 'accepte', amount };
  }
  const tries = Math.min(MAX_TRIES, (current?.tries ?? 0) + (amount > view.max * INSULT ? 2 : 1));
  if (tries >= MAX_TRIES) {
    g.saleCounter = null;
    return { kind: 'rupture', reason: `${c.name} met fin aux négociations : aucun accord après ${MAX_TRIES} propositions.` };
  }
  // Le club fait un pas vers toi à chaque tour, sans jamais redescendre.
  const offer = Math.max(current?.amount ?? 0, Math.floor(view.max * CLUB_STEPS[tries - 1]));
  g.saleCounter = {
    playerId,
    clubId,
    amount: offer,
    sellOn: keep,
    season: g.season,
    round: g.round,
    tries,
    history: [...(current?.history ?? []), { ask: amount, offer }],
  };
  return { kind: 'contre', amount: offer, tries, left: MAX_TRIES - tries };
}

/** Accepte l'offre du club, ou romps les négociations. */
export function answerCounter(g: Game, accept: boolean): boolean {
  const k = pendingCounter(g);
  g.saleCounter = null;
  if (!k || !accept) return false;
  const p = g.players.find((x) => x.id === k.playerId)!;
  const c = buyerOf(g, k.clubId)!;
  if (buyerMeans(g, c) < k.amount || squadOf(g, g.userClubId).length <= SQUAD_MIN) return false;
  sell(g, p, c, k.amount, k.sellOn);
  return true;
}
