// L'économie du club du joueur : caisse, valeur des joueurs, bâtiments, marché, jeunes, offres.
// Tous les montants sont en milliers d'euros (k€).

import { gauss, hashSeed, makeRng, pick, rint, rnd, weighted, type Rng } from './rng';
import { ovr } from './ratings';
import type { BuildingKey, Fixture, Game, Player, Pos, StatKey } from './types';
import { isAbroadDivision, tierOf } from './countries';
import {
  AI_COACH_LEVEL,
  CARE_DISCOUNT,
  COACH_GAIN,
  credit,
  doubt,
  ensureCandidates,
  EXTRA_CARE,
  initStaff,
  LEGACY_RECRUIT_LEVEL,
  staffLevel,
  staffNewSeason,
  staffWages,
} from './staff';
import { GROW, progressAfterRound, type Gain } from './progress';
import { loadFactors } from './training';
import { sponsorPerRound } from './sponsors';
import { budgetFixed, budgetRefusal, fixWageBudget, jerseyIncome, tvFixed, tvShowcase } from './finances';
import { DIV_BASE, makePlayer } from './world';
import { initScouting } from './scout';
import { initContracts, signOn } from './contracts';
import { buyerNear, canPayWage, initClubCash, initFreeAgents, SELL_ON_DISCOUNT, SELL_ON_PCT, sellToAi, spendable } from './mercato';
import { haggleTurn, isElite, live, MAX_TRIES, type HaggleOutcome } from './haggle';

import { tell } from './inbox';
import { userSquad } from './league';
import { gateFactor, loanPayment, seatUpkeep, startWorks, worksAfterRound } from './stadium';
import { debtPayments, isOpenAt, isWindowOpen, loanFee, optionPrice, splitPlan, SPLIT_ROUNDS } from './transfers';
import { SQUAD_MAX, SQUAD_MIN, REVEAL_APPS, TRAINING, scale, fanFactor, upgradeCost, ticketIncome, fmtMoney, valueOf, marketWage, wageBill, DIFFICULTY, difficultyOf, incomeFactor, seasonPrize, resultBonus } from './values';
import { round1 } from './util';
import { isDerby } from './derby';

export const START_CASH = 50;

const UPKEEP_PER_LEVEL = 0.3;

export const BUILDING_KEYS: BuildingKey[] = ['stade', 'entrainement', 'formation', 'medical', 'recrutement'];
export const BUILDING_LABEL: Record<BuildingKey, string> = {
  stade: 'Stade',
  entrainement: "Centre d'entraînement",
  formation: 'Centre de formation',
  medical: 'Centre médical',
  recrutement: 'Centre de recrutement',
};

// ---------- Centre médical ----------

/** Par niveau du centre médical : soins possibles entre deux matchs, risque de blessure, matchs d'absence en moins. */
const CARE_SLOTS = [0, 1, 1, 2, 3];
const CARE_RISK = [1, 0.95, 0.9, 0.85, 0.8];
const CARE_CUT = [0, 0, 1, 1, 1];

/** Soins possibles entre deux matchs : ceux du bâtiment, et un de plus avec un très bon médecin chef. */
export const careSlots = (g: Game, level = g.buildings.medical): number =>
  (CARE_SLOTS[level - 1] ?? 0) + (staffLevel(g, 'medecin') >= EXTRA_CARE ? 1 : 0);
export const careLeft = (g: Game): number => Math.max(0, careSlots(g) - (g.careUsed ?? 0));
/** Ce que le centre médical change en match pour l'équipe du joueur. */
export const careInMatch = (g: Game): { risk: number; cut: number } => ({
  // Un entraînement intense expose davantage aux blessures ; un entraînement léger les épargne.
  risk: (CARE_RISK[g.buildings.medical - 1] ?? 1) * loadFactors(g).risk,
  cut: CARE_CUT[g.buildings.medical - 1] ?? 0,
});
/** Ce que l'équipe médicale change en match : risque de blessure (kiné), chance de raccourcir une absence d'un match (médecin chef). */
export const medicalInMatch = (g: Game): { risk: number; shorter: number } => ({
  risk: Math.max(0.4, 1 - 0.12 * staffLevel(g, 'kine')),
  shorter: Math.min(1, staffLevel(g, 'medecin') / 2),
});
/** Prix d'une séance de soins : un match d'absence en moins pour un blessé. Le médecin chef le fait baisser. */
export const careCost = (g: Game): number => round1(2 * scale(g) * (1 - CARE_DISCOUNT * staffLevel(g, 'medecin')));

function medicalEffect(level: number): string {
  const parts: string[] = [];
  const slots = CARE_SLOTS[level - 1];
  parts.push(slots === 0 ? 'Infirmerie de base, sans soins' : `${slots} soin${slots > 1 ? 's' : ''} entre deux matchs`);
  if (CARE_RISK[level - 1] < 1) parts.push(`blessures −${Math.round(100 * (1 - CARE_RISK[level - 1]))} %`);
  if (CARE_CUT[level - 1] > 0) parts.push('absences plus courtes d’un match');
  return parts.join(', ');
}

/** Soigne un blessé : un match d'absence en moins. */
export function treatPlayer(g: Game, playerId: number): boolean {
  const p = g.players.find((x) => x.id === playerId);
  const cost = careCost(g);
  if (!p || p.clubId !== g.userClubId || !(p.out ?? 0) || careLeft(g) <= 0 || g.cash < cost) return false;
  g.cash = round1(g.cash - cost);
  // Ce que le médecin chef a fait économiser sur ce soin.
  credit(g, 'care', round1(2 * scale(g)) - cost);
  g.careUsed = (g.careUsed ?? 0) + 1;
  p.out = p.out! > 1 ? p.out! - 1 : undefined;
  return true;
}

/** Ce que rapporte un bâtiment à un niveau donné, dit en clair. */
export function buildingEffect(g: Game, key: BuildingKey, level: number): string {
  if (key === 'stade') return `${fmtMoney(ticketIncome(g, level))} par match à domicile`;
  if (key === 'entrainement') return `Progression des joueurs ×${TRAINING[level - 1].toLocaleString('fr-FR')}`;
  if (key === 'medical') return medicalEffect(level);
  if (key === 'recrutement') return `${level} poste${level > 1 ? 's' : ''} dans la cellule de recrutement (chef scout, scouts, analyste, négociateur)`;
  return `Jeunes de niveau ${youthLevel(g, level)} environ, potentiel ${level >= 4 ? 'très élevé' : level >= 2 ? 'élevé' : 'correct'}`;
}

// ---------- Staff (les personnes, les candidats et les stages sont dans staff.ts) ----------

/** L'adjoint améliore le contrôle du jeu en match. */
export const adjointBoost = (g: Game): number => 1 + 0.015 * staffLevel(g, 'adjoint');
/** L'ostéopathe ralentit la fatigue en match ; l'intensité de l'entraînement la fait monter ou baisser. */
export const kineDrain = (g: Game): number => (1 - 0.08 * staffLevel(g, 'osteo')) * loadFactors(g).drain;
/** La récupération entre deux matchs dans le club du joueur : l'ostéopathe l'accélère, l'intensité de l'entraînement la règle. */
export const recoveryBoost = (g: Game): number => (1 + 0.05 * staffLevel(g, 'osteo')) * loadFactors(g).rest;
/** Le négociateur fait baisser les prix du marché. */
const marketDiscount = (g: Game): number => 1 - 0.05 * staffLevel(g, 'negociateur');
/**
 * L'erreur sur un potentiel, une fois passée entre les mains de celui qui juge : entière sans personne, réduite avec
 * quelqu'un, et undefined (potentiel connu avec précision) quand il est assez bon.
 */
const estimate = (noise: number, level: number): number | undefined => (doubt(level) <= 0 ? undefined : Math.round(noise * doubt(level)) || 0);

/** Le niveau de référence de l'effectif : la moyenne de ses 16 meilleurs joueurs. */
export function squadRef(g: Game): number {
  const best = userSquad(g)
    .map(ovr)
    .sort((a, b) => b - a)
    .slice(0, 16);
  return best.length ? best.reduce((t, x) => t + x, 0) / best.length : 0;
}

/**
 * Le niveau des jeunes du centre : un jeune de 16 à 18 ans est loin de l'équipe première. D'ordinaire, de 12 points
 * (centre de niveau 1) à 4 points (niveau 5) sous le niveau de la division. Un club bien au-dessus de sa division attire
 * de meilleurs jeunes : 20 points sous ses 16 meilleurs joueurs avec un centre de niveau 1, 12 points sous avec un centre
 * de niveau 5.
 */
export const youthLevel = (g: Game, level: number): number =>
  Math.max(DIV_BASE[g.clubs[g.userClubId].division] - 14 + 2 * level, Math.round(squadRef(g) - 22 + 2 * level));
/** Potentiel maximal d'un jeune du centre : 16 points au-dessus du niveau de la division, ou 3 au-dessus de l'effectif (99 au plus). */
export const youthCap = (g: Game): number => Math.min(99, Math.max(DIV_BASE[g.clubs[g.userClubId].division] + 16, Math.round(squadRef(g)) + 3));

/** Ce que coûtent les bâtiments et le staff à chaque journée. */
export const upkeep = (g: Game): number =>
  round1(UPKEEP_PER_LEVEL * BUILDING_KEYS.reduce((s, k) => s + g.buildings[k] - 1, 0) + staffWages(g) + seatUpkeep(g));
export { staffWages };

// ---------- Recettes de la journée ----------

/** Sponsors : la somme fixe de tous les contrats, versée à chaque journée quel que soit le résultat. */
export const sponsorIncome = (g: Game): number => sponsorPerRound(g);
/** Recette d'un match à domicile, selon le stade et l'humeur des supporters. */
export const homeGate = (g: Game): number => Math.round(ticketIncome(g, g.buildings.stade) * fanFactor(g) * incomeFactor(g) * gateFactor(g));

const STATS: StatKey[] = ['att', 'def', 'phy', 'men'];

/**
 * Les joueurs des clubs de l'ordinateur : après chaque journée, ceux qui ont encore une marge peuvent gagner un point
 * dans une note. Les jeunes progressent vite, ceux qui ont joué deux fois plus que les autres. (Les joueurs de ton
 * club, eux, ont une jauge visible, de même vitesse moyenne : voir progress.ts.)
 */
export function progressChance(p: Player, played: boolean, training = 1): number {
  if (p.age > 28 || ovr(p) >= p.pot) return 0;
  let chance = p.age <= 23 ? 0.33 : 0.1;
  if (!played) chance *= 0.5;
  // Plus un joueur est fort, plus chaque point est dur à gagner : pleine vitesse jusqu'à 72, quatre fois plus lent à 88.
  chance *= Math.max(0.15, Math.min(1, (94 - ovr(p)) / 22));
  return chance * training;
}

/** Le centre d'entraînement d'un club de chaque division (celui que trouve un entraîneur qui y prend un poste). */
export const CENTRE_BY_DIV = [3, 2, 2, 1];
/** La taille d'un grand club (un niveau de centre de plus), et celle d'un très grand (deux) : voir rivals.ts. */
export const BIG_CLUB = 1.15;
export const HUGE_CLUB = 1.35;

/**
 * Le rythme d'entraînement d'un club de l'ordinateur : le centre d'un club de sa division, un niveau de plus pour un grand
 * club et deux pour un très grand, et des préparateurs moyens (comme pour les capacités, voir study.ts). Sans lui, ses
 * joueurs progressaient comme dans le plus petit des centres et sans préparateur : le club du joueur, une fois équipé,
 * les distançait saison après saison, et le championnat n'était plus disputé.
 */
export function aiTraining(g: Game, clubId: number): number {
  const c = g.clubs[clubId];
  if (!c || clubId === g.userClubId) return 1;
  const tier = tierOf(c.division);
  if (tier < 0 || tier >= CENTRE_BY_DIV.length) return 1;
  const size = c.stature ?? 1;
  const level = Math.min(TRAINING.length, CENTRE_BY_DIV[tier] + (size >= BIG_CLUB ? 1 : 0) + (size >= HUGE_CLUB ? 1 : 0));
  return TRAINING[level - 1] * (1 + COACH_GAIN * AI_COACH_LEVEL);
}

function train(g: Game, played: Set<number>, rng: Rng, ratings: Map<number, number>): Gain[] {
  // Les autres clubs : un tirage au sort par joueur, au rythme de leur centre d'entraînement.
  const pace = new Map<number, number>();
  for (const p of g.players) {
    if (p.clubId === g.userClubId) continue;
    let t = pace.get(p.clubId);
    if (t === undefined) pace.set(p.clubId, (t = aiTraining(g, p.clubId)));
    const chance = progressChance(p, played.has(p.id), t);
    if (chance <= 0 || rnd(rng) >= chance) continue;
    const stat = STATS[weighted(rng, GROW[p.pos])];
    if (p[stat] < 99) p[stat]++;
  }
  // Ton club : la jauge de chaque joueur (entraînement, match joué, élan des jeunes, préparateurs).
  return progressAfterRound(g, played, ratings, rng);
}

// ---------- Marché, jeunes, offres ----------

const MARKET_POS: Pos[] = ['G', 'D', 'D', 'D', 'M', 'M', 'M', 'A', 'A', 'A'];

/** Six joueurs à vendre, renouvelés à chaque journée. */
export function refreshMarket(g: Game, rng: Rng): void {
  const div = g.clubs[g.userClubId].division;
  const fixed: Pos[] = ['D', 'M', 'A'];
  g.market = Array.from({ length: 6 }, (_, i) => {
    const age = rint(rng, 17, 31);
    const pos = fixed[i] ?? pick(rng, MARKET_POS);
    const p = makePlayer(rng, g.nextPlayerId++, -1, pos, DIV_BASE[div] + 1 + gauss(rng) * 5, age);
    // Sans analyste, le potentiel des jeunes du marché n'est connu qu'à 5 points près.
    const noise = estimate(rint(rng, -5, 5), staffLevel(g, 'analyste'));
    if (age <= 23 && noise !== undefined) p.hidden = noise;
    const price = Math.max(1, Math.round(valueOf(p) * (0.9 + rnd(rng) * 0.4) * marketDiscount(g)));
    // Un joueur de plus de 20 ans sur trois peut aussi être prêté, avec une option d'achat.
    const loan = age >= 20 && rnd(rng) < 0.35 ? { fee: loanFee(p), option: optionPrice(p) } : undefined;
    return loan ? { player: p, price, loan } : { player: p, price };
  });
}

/**
 * Un jeune qui sort du centre de formation. L'éducateur relève son niveau, le directeur du centre son potentiel ;
 * ce potentiel n'est connu qu'à peu près, sauf avec un bon observateur.
 */
export function makeOneYouth(g: Game, rng: Rng): Player {
  const L = g.buildings.formation;
  const taught = Math.round(staffLevel(g, 'educateur'));
  const spotted = Math.round(staffLevel(g, 'directeur'));
  // makePlayer retire 6 points de niveau aux très jeunes joueurs : on vise donc 6 points plus haut.
  const p = makePlayer(rng, g.nextPlayerId++, -1, pick(rng, MARKET_POS), youthLevel(g, L) + taught + 6 + gauss(rng) * 3, rint(rng, 16, 18));
  // Sa marge de progression : de 3 à 8 points avec un centre de niveau 1, de 7 à 16 avec un centre de niveau 5.
  p.pot = Math.min(99, Math.max(ovr(p) + 2, Math.min(youthCap(g), ovr(p) + spotted + rint(rng, 2 + L, 6 + 2 * L))));
  const noise = estimate(rint(rng, -5, 5), staffLevel(g, 'observateur'));
  if (noise !== undefined) p.hidden = noise;
  return p;
}

/** Trois jeunes sortent du centre de formation. */
export function makeYouth(g: Game, rng: Rng): void {
  g.youth = Array.from({ length: 3 }, () => makeOneYouth(g, rng));
}

/** De temps en temps, un autre club fait une offre pour l'un de tes joueurs. */
function maybeOffer(g: Game, rng: Rng): void {
  g.offer = null;
  const mine = userSquad(g).filter((p) => !p.loanIn);
  // Un joueur à qui l'on n'a pas tenu sa promesse demande à partir : son agent lui cherche un club (voir promises.ts).
  const leaving = mine.filter((p) => p.betrayed !== undefined && p.wantsOut);
  if (mine.length <= SQUAD_MIN || !isOpenAt(g.round + 1) || rnd(rng) > (leaving.length > 0 ? 0.6 : 0.3)) return;
  const target = leaving[0] ?? mine[weighted(rng, mine.map((p) => Math.max(1, ovr(p) - 30)))];
  const div = g.clubs[g.userClubId].division;
  const value = valueOf(target);
  // Les clubs de ton pays, à ton niveau ou un cran au-dessus ; en Division 1 ou 2, aussi la division correspondante des
  // autres pays (voir countries.ts). Chacun paie de sa caisse.
  const bidders = g.clubs.filter(
    (c) =>
      c.id !== g.userClubId &&
      ((c.division <= div && c.division >= div - 1) || (div <= 1 && isAbroadDivision(c.division) && tierOf(c.division) === div)) &&
      spendable(g, c.id) >= value * 0.9 &&
      // Un club du pays doit aussi pouvoir payer son salaire (voir rivals.ts).
      canPayWage(g, c, target),
  );
  if (bidders.length === 0) return;
  const bidder = pick(rng, bidders);
  // Un club très riche (plus de 4 fois la valeur du joueur en caisse) n'hésite pas à surpayer.
  const rich = (bidder.cash ?? 0) >= value * 4 ? 0.2 : 0;
  const amount = Math.round(value * (0.85 + rich + rnd(rng) * 0.5));
  const first = Math.min(amount, Math.round(spendable(g, bidder.id)));
  g.offer = { playerId: target.id, clubId: bidder.id, amount: first, countered: false, open: first, limit: offerLimit(g, target, bidder.id, first) };
  tell(g, `Offre reçue : ${bidder.name} propose ${fmtMoney(g.offer.amount)} pour ${target.first} ${target.last}. Réponds avant le prochain match.`);
}

export function removePlayer(g: Game, playerId: number): void {
  g.players = g.players.filter((p) => p.id !== playerId);
  const club = g.clubs[g.userClubId];
  // Si le joueur était titulaire, la composition sera refaite automatiquement.
  if (club.lineup.includes(playerId)) club.lineup = [];
  if (g.offer?.playerId === playerId) g.offer = null;
}

// ---------- Actions du joueur (elles renvoient false si elles sont impossibles) ----------

/** Lance la carrière : le joueur prend un club, avec une caisse de départ, un marché et trois jeunes. */
export function initCareer(g: Game, clubId: number): void {
  g.userClubId = clubId;
  g.cash = DIFFICULTY[difficultyOf(g)].cash;
  // Le centre de recrutement ouvre d'emblée autant de postes qu'en ouvrait la division (1 en Division 4).
  g.buildings = { stade: 1, entrainement: 1, formation: 1, medical: 1, recrutement: LEGACY_RECRUIT_LEVEL[g.clubs[clubId]?.division ?? 3] ?? 1 };
  g.careUsed = 0;
  initStaff(g);
  initScouting(g);
  initContracts(g);
  initFreeAgents(g);
  initClubCash(g);
  g.offer = null;
  g.report = null;
  g.notice = null;
  const rng = makeRng(hashSeed(g.seed, clubId, 808));
  refreshMarket(g, rng);
  makeYouth(g, rng);
}

/** Le moins que le vendeur acceptera : 15 % sous son prix (5 % pour un joueur d'exception, très demandé). */
export const sellerFloor = (p: Player, price: number): number => Math.max(1, Math.round(price * (isElite(p) ? 0.95 : 0.85)));

/**
 * Négocie un achat (marché ou rapport du scout) : tu proposes un prix, le vendeur accepte, baisse son prix, ou après
 * 4 propositions refuse de négocier davantage (le prix affiché tient toujours). Un accord fixe le nouveau prix : il ne
 * reste qu'à acheter (tout de suite, ou en plusieurs fois sur le marché).
 */
export function negotiateBuy(g: Game, source: 'market' | 'scout', index: number, ask: number): HaggleOutcome | null {
  const item = source === 'market' ? g.market[index] : g.scouting.finds[index];
  if (!item || item.noDeal || !isWindowOpen(g) || !(ask >= 1)) return null;
  const { outcome, state } = haggleTurn(g, item.haggle, ask, item.price, sellerFloor(item.player, item.price), true);
  if (outcome.kind === 'accord') {
    item.price = Math.min(item.price, outcome.price);
    item.haggle = null;
    item.noDeal = true;
  } else if (outcome.kind === 'contre') item.haggle = state;
  else {
    item.haggle = null;
    item.noDeal = true;
  }
  return outcome;
}

/** Accepte le dernier prix du vendeur : il devient le prix d'achat. */
export function acceptSellerPrice(g: Game, source: 'market' | 'scout', index: number): boolean {
  const item = source === 'market' ? g.market[index] : g.scouting.finds[index];
  if (!item || !live(g, item.haggle)) return false;
  item.price = item.haggle.offer;
  item.haggle = null;
  item.noDeal = true;
  return true;
}

export function buyListing(g: Game, index: number, split = false): boolean {
  const l = g.market[index];
  if (!l || !isWindowOpen(g) || userSquad(g).length >= SQUAD_MAX) return false;
  if (budgetRefusal(g, marketWage(l.player))) return false;
  const plan = splitPlan(l.price);
  if (g.cash < (split ? plan.now : l.price)) return false;
  if (split) {
    g.cash = round1(g.cash - plan.now);
    (g.debts ??= []).push({ label: `${l.player.first} ${l.player.last}`, due: round1(plan.total - plan.now), perRound: plan.perRound, left: SPLIT_ROUNDS });
  } else g.cash = round1(g.cash - l.price);
  // Ce que le négociateur a fait gagner sur cet achat.
  credit(g, 'saved', l.price * (1 / marketDiscount(g) - 1));
  g.players.push(signOn({ ...l.player, clubId: g.userClubId }));
  g.market.splice(index, 1);
  return true;
}

export function signYouth(g: Game, index: number): boolean {
  const p = g.youth[index];
  if (!p || userSquad(g).length >= SQUAD_MAX) return false;
  g.players.push(signOn({ ...p, clubId: g.userClubId }));
  g.youth.splice(index, 1);
  return true;
}

/**
 * Vente immédiate : le joueur part tout de suite, mais à 60 % de sa valeur. Le marché sature : au-delà de 2 ventes immédiates
 * dans la même période de mercato, chaque vente fait baisser de 20 % le prix des suivantes (on ne brade pas dix joueurs au même prix).
 */
/** Le prix d'une offre acceptée avec un pourcentage à la revente. */
export const sellOnAmount = (amount: number): number => Math.round(amount * (1 - SELL_ON_DISCOUNT));

export const QUICK_DECAY = 0.8;
/** La période de mercato en cours (été, hiver, fin de saison), pour les règles « une fois par mercato ». */
export const saleWindow = (g: Game): string => `${g.season}-${g.round < 8 ? 'ete' : g.round <= 10 ? 'hiver' : 'fin'}`;
/** Nombre de ventes immédiates déjà faites pendant cette période de mercato. */
export const quickSalesDone = (g: Game): number => (g.quickSold?.window === saleWindow(g) ? g.quickSold.count : 0);
/** Le marché ne descend jamais sous 60 % du prix normal, quel que soit le nombre de ventes. */
export const SATURATION_FLOOR = 0.6;
/**
 * Ce qu'il reste du prix une fois le marché saturé : −20 % par vente au-delà de 2 pendant ce mercato, 60 % au moins.
 * Un joueur d'exception (niveau 91 et plus) y échappe : il trouve toujours preneur au prix fort.
 */
export function saturation(g: Game, p?: Player): number {
  if (p && isElite(p)) return 1;
  return Math.max(SATURATION_FLOOR, QUICK_DECAY ** Math.max(0, quickSalesDone(g) - 1));
}
export const quickSalePrice = (p: Player, g?: Game): number =>
  Math.max(1, Math.round(valueOf(p) * 0.6 * (g ? saturation(g, p) : 1)));

/** Le club qui achèterait tout de suite ce joueur, ou -2 (ABROAD) si aucun club ne peut payer : la vente est alors impossible. */
export const quickSaleBuyer = (g: Game, p: Player): number =>
  buyerNear(g, g.clubs[g.userClubId].division, makeRng(hashSeed(g.seed, g.season, g.round, p.id, 6363)), quickSalePrice(p, g), p);

export function sellNow(g: Game, playerId: number, sellOn = false): boolean {
  const p = g.players.find((x) => x.id === playerId && x.clubId === g.userClubId);
  if (!p || userSquad(g).length <= SQUAD_MIN || !isWindowOpen(g)) return false;
  // Une vente immédiate doit trouver un club capable de payer : l'argent ne tombe pas du ciel.
  const buyer = quickSaleBuyer(g, p);
  if (buyer < 0) return false;
  // Garder 20 % de la prochaine revente : le club paie 10 % de moins.
  const price = sellOn ? sellOnAmount(quickSalePrice(p, g)) : quickSalePrice(p, g);
  if (sellOn) p.sellOn = { clubId: g.userClubId, pct: SELL_ON_PCT };
  g.quickSold = { window: saleWindow(g), count: quickSalesDone(g) + 1 };
  g.cash = round1(g.cash + price);
  removePlayer(g, playerId);
  sellToAi(g, p, buyer, price);
  return true;
}

/**
 * Le plus qu'un club paierait après négociation : 20 % de plus que son offre de départ ; pour un joueur d'exception
 * (niveau 91 et plus), jusqu'à 35 % au-dessus de sa valeur. Dans la limite de ce qu'il peut dépenser.
 */
export function offerLimit(g: Game, p: Player, clubId: number, first: number): number {
  const wanted = Math.max(first * 1.2, isElite(p) ? valueOf(p) * 1.35 : 0);
  return Math.max(first, Math.round(Math.min(wanted, spendable(g, clubId))));
}

/** Négocie une offre reçue : tu demandes un prix, le club accepte, monte son offre ou la retire après 4 propositions. */
export function negotiateOffer(g: Game, ask: number, sellOn = false): HaggleOutcome | null {
  const o = g.offer;
  const p = o ? g.players.find((x) => x.id === o.playerId) : undefined;
  if (!o || !p || userSquad(g).length <= SQUAD_MIN || !(ask >= 1)) return null;
  const open = o.open ?? o.amount;
  const limit = o.limit ?? offerLimit(g, p, o.clubId, open);
  const { outcome, state } = haggleTurn(g, o.haggle, ask, open, limit, false);
  if (outcome.kind === 'accord') {
    g.offer = { ...o, amount: outcome.price, haggle: null };
    answerOffer(g, 'accept', sellOn);
  } else if (outcome.kind === 'contre') {
    g.offer = { ...o, amount: outcome.offer, open, limit, haggle: state };
  } else {
    g.offer = null;
    tell(g, `${g.clubs[o.clubId].name} retire son offre pour ${p.first} ${p.last} : aucun accord après ${MAX_TRIES} propositions.`);
  }
  return outcome;
}

export function answerOffer(g: Game, answer: 'accept' | 'refuse' | 'counter', sellOn = false): boolean {
  const o = g.offer;
  if (!o) return false;
  const p = g.players.find((x) => x.id === o.playerId);
  const bidder = g.clubs[o.clubId].name;
  if (answer === 'refuse' || !p) {
    g.offer = null;
    return true;
  }
  if (answer === 'accept') {
    if (userSquad(g).length <= SQUAD_MIN) return false;
    // Garder 20 % de la prochaine revente : le club paie 10 % de moins.
    const amount = sellOn ? sellOnAmount(o.amount) : o.amount;
    g.cash = round1(g.cash + amount);
    if (sellOn) p.sellOn = { clubId: g.userClubId, pct: SELL_ON_PCT };
    tell(g, `${p.first} ${p.last} rejoint ${bidder} pour ${fmtMoney(amount)}${sellOn ? ` (tu gardes ${Math.round(SELL_ON_PCT * 100)} % de sa prochaine revente)` : ''}.`);
    removePlayer(g, p.id);
    sellToAi(g, p, o.clubId, amount);
    g.offer = null;
    return true;
  }
  if (o.countered) return false;
  // Demander plus : une fois sur deux le club monte de 20 %, sinon il retire son offre.
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, p.id, 606));
  if (rnd(rng) < 0.5) {
    g.offer = { ...o, amount: Math.round(Math.min(o.amount * 1.2, Math.max(o.amount, spendable(g, o.clubId)))), countered: true };
  } else {
    g.offer = null;
    tell(g, `${bidder} refuse de monter et retire son offre pour ${p.first} ${p.last}.`);
  }
  return true;
}

export function upgradeBuilding(g: Game, key: BuildingKey): boolean {
  if (key === 'stade') return startWorks(g, 'stade');
  const cost = upgradeCost(g.buildings[key]);
  if (g.cash < cost) return false;
  g.cash = round1(g.cash - cost);
  g.buildings[key]++;
  return true;
}

// ---------- Appelé par la saison ----------

/**
 * Après chaque journée : les joueurs progressent, puis, pour le club du joueur,
 * on passe à la caisse, on renouvelle le marché et une offre peut arriver.
 */
export function afterRound(
  g: Game, played: Set<number>, f: Fixture | null, ratings: { playerId: number; rating: number }[] = [], showcase = false,
): void {
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, 4242));
  const gains = train(g, played, rng, new Map(ratings.map((x) => [x.playerId, x.rating])));
  if (g.userClubId < 0 || !f || f.hg === null || f.ag === null) return;

  const home = f.home === g.userClubId;
  const mine = home ? f.hg : f.ag;
  const theirs = home ? f.ag : f.hg;
  const tickets = home ? homeGate(g) : 0;
  const sponsor = sponsorIncome(g);
  // La prime de résultat est doublée dans un derby.
  const derby = isDerby(g, home ? f.away : f.home) ? 2 : 1;
  const bonus = round1(resultBonus(g, mine > theirs ? 'win' : mine === theirs ? 'draw' : 'loss') * derby);
  // Droits télé (part fixe, et le match à l'affiche) et maillots des vedettes : voir finances.ts.
  const tv = round1(tvFixed(g) + (showcase ? tvShowcase(g) : 0));
  const jerseys = jerseyIncome(g);
  const wages = wageBill(g);
  const cost = upkeep(g);
  const loan = round1(loanPayment(g) + debtPayments(g));
  g.cash = round1(g.cash + tickets + sponsor + bonus + tv + jerseys - wages - cost - loan);
  // Une partie chargée en cours de saison n'a pas encore de budget fixé : la direction le fixe maintenant.
  if (!budgetFixed(g)) fixWageBudget(g);
  worksAfterRound(g);

  const revealed: number[] = [];
  for (const p of userSquad(g)) {
    if (p.hidden !== undefined && p.apps >= REVEAL_APPS) {
      delete p.hidden;
      revealed.push(p.id);
    }
  }

  g.report = {
    season: g.season, round: g.round, tickets, sponsor, bonus, tv, showcase: showcase || undefined, jerseys: jerseys || undefined,
    wages, upkeep: cost, loan: loan || undefined, gains, revealed,
  };
  g.notice = null;
  refreshMarket(g, rng);
  maybeOffer(g, rng);
}

/**
 * À la fin de la saison, avant le vieillissement des joueurs : prime de classement,
 * et vente forcée si la caisse est dans le rouge.
 */
export function seasonMoney(g: Game, position: number): void {
  if (g.userClubId < 0) return;
  const prize = seasonPrize(g, position);
  g.cash = round1(g.cash + prize);
  const notes = [`Droits télé, part au classement : ${fmtMoney(prize)}.`];
  while (g.cash < 0 && userSquad(g).length > SQUAD_MIN) {
    const best = userSquad(g).sort((a, b) => valueOf(b) - valueOf(a))[0];
    const price = Math.round(valueOf(best) * 0.8);
    g.cash = round1(g.cash + price);
    notes.push(`Caisse dans le rouge : la direction vend ${best.first} ${best.last} pour ${fmtMoney(price)}.`);
    removePlayer(g, best.id);
    sellToAi(g, best, buyerNear(g, g.clubs[g.userClubId].division, makeRng(hashSeed(g.seed, g.season, best.id, 6464)), price, best), price);
  }
  // Le message en attente (une prolongation signée sur l'écran de fin de saison…) reste lisible.
  tell(g, ...notes);
  g.offer = null;
  g.report = null;
}

/** Au début de la nouvelle saison : nouveaux jeunes et nouveau marché. */
export function seasonIntake(g: Game): void {
  if (g.userClubId < 0) return;
  const rng = makeRng(hashSeed(g.seed, g.season, 909));
  // Nouvelle saison, nouveau mercato : d'autres candidats se présentent pour le staff.
  ensureCandidates(g);
  tell(g, ...staffNewSeason(g));
  makeYouth(g, rng);
  refreshMarket(g, rng);
}
