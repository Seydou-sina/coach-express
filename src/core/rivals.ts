// Les clubs de l'ordinateur vivent comme de vrais clubs.
// - Chaque joueur d'un club rival a un contrat (1 à 4 saisons) et un salaire, fixé au prix du marché à la signature.
// - Chaque club gagne son argent comme le tien : billetterie, sponsors, droits télé, primes de classement et de
//   résultat. Sa « taille » (son public, ses sponsors) pèse sur la billetterie et les sponsors ; sa division et sa
//   place font le reste. Il paie ses joueurs et son fonctionnement ; ce qui reste va en caisse.
// - Sa direction tient un budget de salaires : la moitié environ des recettes qu'elle attend. Au-dessus, le club
//   vend et ne prolonge plus ses anciens (un relégué perd ses meilleurs joueurs) ; en dessous, il recrute (un promu se
//   renforce). Dans le rouge, il doit vendre.
// - La taille bouge : un titre, un podium ou des installations neuves la font grandir, une saison ratée la fait
//   baisser ; une montée fait du club un petit de sa nouvelle division, une descente un gros.
// - De temps en temps, un repreneur rachète un club (mécène, fonds, magnat) : il gonfle son budget quelques saisons,
//   puis se retire. Aucun joueur ne tombe du ciel : tout renfort s'achète.
// - Ta domination attire les repreneurs chez tes rivaux : les meilleurs clubs de ta division que ton onze dépasse
//   peuvent être rachetés, et un club racheté recrute sans plafond de niveau tant que l'argent suit.
// - En fin de contrat, le club prolonge ses joueurs utiles ; les autres partent libres (et un jeune les remplace).
//   Un bon joueur ambitieux refuse parfois de prolonger : c'est l'occasion de le signer sans indemnité.

import { divScale, marketWage, TITLE_PRIZE, valueOf, wageOf } from './values';
import { round1 } from './util';
import { note } from './inbox';
import { ABROAD, FREE, logMove, releaseToFree, spendable, strip } from './mercato';
import { ovr, slotsOf } from './ratings';
import { gauss, rint, rnd, weighted, type Rng } from './rng';
import type { Club, ClubBooks, Game, OwnerKind, Player } from './types';
import { DIV_BASE, DIVISIONS, makePlayer, ROUNDS } from './world';
import { clubLevel, squadOf } from './league';
import { COUNTRY, countriesOf, isAbroadDivision, leagueName, slotOf, tierOf } from './countries';
import { EURO_BASE, FOREIGN } from './euro';

/** La taille d'un club, relative à sa division. Au départ : de 0,75 (petit) à 1,3 (grand). Ensuite : de 0,65 à 1,5. */
const START_MIN = 0.75;
const START_MAX = 1.3;
export const STATURE_MIN = 0.65;
export const STATURE_MAX = 1.5;

// ---------- Les recettes d'une saison (toutes × l'échelle de la division, comme celles du joueur) ----------

/** Recette d'un match à domicile, pour un club de taille moyenne (un stade de niveau 1 en Division 4, 3 en Division 1). */
const GATE = 6;
/** Le public suit les résultats : +10 % de recettes au stade pour le premier, −10 % pour le dernier. */
const FILL_SWING = 0.1;
/** Sponsors, par journée, pour un club de taille moyenne (le montant habituel du sponsor maillot du joueur). */
const SPONSOR = 7;
/** Droits télé, par journée : la part fixe, et les matchs à l'affiche (plus nombreux pour les trois premiers). */
const TV = 1;
const SHOWCASE = 0.3;
const SHOWCASE_TOP = 0.7;
/** Primes : la part au classement (par place gagnée sur le dernier), la victoire, le nul. */
const PLACE_PRIZE = 4;
const WIN_BONUS = 4;
const DRAW_BONUS = 1.5;

/** La part des recettes attendues que la direction d'un club consacre aux salaires de ses joueurs. */
export const WAGE_SHARE = 0.48;
/** Le fonctionnement (staff, stade, centre de formation, déplacements) : une part des recettes. */
const COSTS_SHARE = 0.46;
/** Un club tolère 12 % de dépassement de son budget de salaires avant de vendre. */
export const BUDGET_SLACK = 1.12;
/** Au-delà de 45 % d'une saison de recettes en caisse, le club investit la moitié du surplus dans ses installations. */
const RESERVE = 0.45;
const INVEST_SHARE = 0.5;

// ---------- La taille qui bouge ----------

/** Un titre, un podium, une saison ratée (les trois derniers). */
const TITLE_GAIN = 0.04;
const PODIUM_GAIN = 0.02;
const FLOP_LOSS = 0.02;
/** Investir 20 % d'une saison de recettes fait grandir le club de 0,03 (son plafond par saison). */
const INVEST_GAIN = 0.15;
const INVEST_CAP = 0.03;
/** Sans résultats ni investissements, un club revient peu à peu vers la moyenne de sa division. */
const REVERT = 0.06;
/** Une montée fait du club un petit de sa nouvelle division ; une descente, un gros. */
const PROMOTED = 0.82;
const RELEGATED = 1.18;

// ---------- Les repreneurs ----------

/** Ce qu'apporte un repreneur : son budget de salaires, et ce qu'il met en caisse à son arrivée (en saisons de recettes). */
export const BACKER: Record<OwnerKind, { budget: number; cash: number; label: string }> = {
  mecene: { budget: 1.1, cash: 0.25, label: 'un mécène local' },
  fonds: { budget: 1.25, cash: 0.5, label: "un fonds d'investissement" },
  magnat: { budget: 1.5, cash: 1, label: 'un magnat' },
};
/** Chaque saison, il remet en caisse de quoi payer ce qu'il a promis : 60 % des recettes par point de budget en plus. */
const BACKER_PAYS = 0.6;
/** Une saison sur deux environ, un club du pays est racheté ; le repreneur reste 4 à 7 saisons. */
const TAKEOVER_CHANCE = 0.45;

/** Les 3 meilleurs clubs de ta division : quand ton onze les dépasse, des repreneurs s'intéressent à eux. */
const RIVALS_TOP = 3;
/** En fin de saison et à l'ouverture du mercato d'hiver : un tiers de chances par point d'écart avec ton onze (sûr à 3). */
const RIVAL_CHANCE = 1 / 3;
/** À 3 points d'écart, c'est un fonds qui rachète ; à 6, un magnat (Divisions 1 et 2) ; en dessous, un mécène. */
const FUND_GAP = 3;
const MAGNATE_GAP = 6;

/** Un bon joueur (4 points au-dessus du onze de son club) refuse de prolonger une fois sur trois. */
const AMBITION_GAP = 4;
const AMBITION_CHANCE = 1 / 3;
/** Un club garde ses 14 meilleurs joueurs, et ses jeunes prometteurs ; jamais un joueur de 34 ans ou plus. */
const KEEP_RANK = 14;
const RETIRE_AGE = 34;

const aiClubs = (g: Game): Club[] => g.clubs.filter((c) => c.division < DIVISIONS && c.id !== g.userClubId);
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
const r2 = (x: number): number => Math.round(x * 100) / 100;

/** Ce que coûtent les joueurs d'un club rival à chaque journée (les stars payées par des investisseurs ne comptent pas). */
export const aiWageBill = (g: Game, clubId: number): number =>
  round1(squadOf(g, clubId).filter((p) => !p.investor).reduce((s, p) => s + wageOf(p), 0));

/** Donne un contrat aux joueurs des clubs rivaux qui n'en ont pas (début de partie, arrivée d'un nouveau joueur). */
export function ensureAiContracts(g: Game, rng: Rng): void {
  const ai = new Set(aiClubs(g).map((c) => c.id));
  for (const p of g.players) {
    if (!ai.has(p.clubId) || p.contract !== undefined) continue;
    p.contract = p.age >= 31 ? rint(rng, 1, 2) : rint(rng, 1, 4);
    p.wage = marketWage(p);
  }
}

/** La place qu'on attend d'un club de cette taille, et ce qu'elle lui vaut en victoires. */
const placeOfSize = (size: number): number => clamp(5.5 - (size - 1) * 12, 1.5, 9.5);
const winsAt = (place: number): number => 11.5 - 0.95 * place;
const DRAWS = 4.6;

/**
 * La taille du club. Au départ, c'est celle qui explique ses salaires : celle d'un club dont le budget (la part des
 * recettes qu'il attend) paie tout juste son effectif. Un monde neuf est ainsi à l'équilibre : personne ne doit vendre
 * dès la première journée.
 */
export function statureOf(g: Game, c: Club): number {
  if (c.stature === undefined) {
    const bill = aiWageBill(g, c.id) * ROUNDS;
    const S = divScale(c.division);
    const budgetAt = (size: number): number => WAGE_SHARE * incomeOf(S, size, placeOfSize(size), winsAt(placeOfSize(size)), DRAWS).total;
    let lo = START_MIN;
    let hi = START_MAX;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (budgetAt(mid) < bill) lo = mid;
      else hi = mid;
    }
    c.stature = bill > 0 ? r2((lo + hi) / 2) : 1;
  }
  return c.stature;
}

/** Fixe la taille de tous les clubs rivaux (début de carrière). */
export function initStatures(g: Game, rng: Rng): void {
  ensureAiContracts(g, rng);
  for (const c of aiClubs(g)) statureOf(g, c);
}

/**
 * Recalcule la taille de chaque club rival d'après son effectif d'aujourd'hui (une sauvegarde d'avant les vrais
 * comptes), et note sa caisse comme celle du début de sa saison.
 */
export function refitStatures(g: Game): void {
  for (const c of aiClubs(g)) {
    if (c.cash === undefined) continue;
    delete c.stature;
    statureOf(g, c);
    c.cashStart ??= c.cash;
  }
}

/** Les recettes d'une saison, ligne par ligne. */
export interface ClubIncome {
  gate: number;
  sponsors: number;
  tv: number;
  prize: number;
  total: number;
}

/**
 * Les recettes d'un club rival sur une saison : la division où il joue, sa taille (public et sponsors), sa place
 * (1 à 10), ses victoires et ses nuls.
 */
export function aiIncome(g: Game, c: Club, division: number, position: number, wins: number, draws: number): ClubIncome {
  return incomeOf(divScale(division), statureOf(g, c), position, wins, draws);
}

/** Les recettes d'une saison d'un club de cette taille, à l'échelle `S` de sa division. */
function incomeOf(S: number, size: number, position: number, wins: number, draws: number): ClubIncome {
  const fill = 1 + FILL_SWING * (1 - (2 * (position - 1)) / 9);
  const gate = (ROUNDS / 2) * GATE * S * Math.pow(size, 1.5) * fill;
  const sponsors = ROUNDS * SPONSOR * S * size;
  const tv = ROUNDS * TV * S * (1 + (position <= 3 ? SHOWCASE_TOP : SHOWCASE));
  const prize = ((11 - position) * PLACE_PRIZE * (position === 1 ? TITLE_PRIZE : 1) + wins * WIN_BONUS + draws * DRAW_BONUS) * S;
  return { gate: Math.round(gate), sponsors: Math.round(sponsors), tv: Math.round(tv), prize: Math.round(prize), total: Math.round(gate + sponsors + tv + prize) };
}

/** Les recettes d'une saison d'un club de taille moyenne, au milieu du classement, à cette échelle. */
export const typicalIncome = (scale: number): number => incomeOf(scale, 1, 5.5, winsAt(5.5), DRAWS).total;

/**
 * L'échelle des recettes d'un club : celle de sa division ; pour un club d'un autre pays, celle de son rang, relevée
 * par la force de son pays ; pour un grand club étranger de Coupe d'Europe, celle d'une Division 1 d'un niveau au-dessus
 * (un salaire, donc un train de vie, grimpe de 8 % par point de niveau).
 */
export function moneyScale(g: Game, c: Club): number {
  if (c.division === FOREIGN) return divScale(0) * Math.pow(1.08, EURO_BASE - DIV_BASE[0]);
  if (isAbroadDivision(c.division)) return divScale(tierOf(c.division)) * Math.pow(1.08, COUNTRY[countriesOf(g)[slotOf(c.division)]]?.strength ?? 0);
  return divScale(c.division);
}

/** La place qu'une direction attend : celle de sa taille, corrigée par sa dernière saison dans cette division. */
function expectedPlace(g: Game, c: Club): number {
  const guess = placeOfSize(statureOf(g, c));
  return c.books && c.books.division === c.division ? (guess + c.books.position) / 2 : guess;
}

/** Les recettes qu'un club attend de la saison, dans sa division d'aujourd'hui. */
export function aiExpected(g: Game, c: Club): ClubIncome {
  const place = expectedPlace(g, c);
  return aiIncome(g, c, c.division, place, winsAt(place), DRAWS);
}

/** Le budget de salaires d'un club rival, par saison : une part des recettes attendues, gonflée par son repreneur. */
export const aiBudget = (g: Game, c: Club): number => Math.round(WAGE_SHARE * aiExpected(g, c).total * (c.backer ? BACKER[c.backer.kind].budget : 1));

/** Ce qu'il reste sous le budget, par journée (négatif : le club paie trop). */
export const aiWageRoom = (g: Game, c: Club): number => round1(aiBudget(g, c) / ROUNDS - aiWageBill(g, c.id));

/** Le club paie-t-il nettement plus que son budget ? Il doit alors vendre, et ne prolonge plus ses anciens. */
export const overBudget = (g: Game, c: Club): boolean => aiWageBill(g, c.id) * ROUNDS > aiBudget(g, c) * BUDGET_SLACK;

/** La dette tolérée avant de devoir vendre : 10 % des salaires d'une saison. */
export const debtLimit = (g: Game, clubId: number): number => Math.round(aiWageBill(g, clubId) * ROUNDS * 0.1);

/** Le club doit-il vendre ? Sa dette dépasse 10 % de ses salaires d'une saison, ou il paie bien plus que son budget. */
export const mustSell = (g: Game, c: Club): boolean => (c.cash ?? 0) < -debtLimit(g, c.id) || overBudget(g, c);

/** L'argent d'un club rival, tel qu'on le montre : ce qu'il attend de la saison, ce qu'il paie, ce qu'il a. */
export interface ClubMoney {
  /** Les recettes qu'il attend cette saison. */
  income: ClubIncome;
  /** Les salaires de la saison, et le budget que sa direction s'est fixé. */
  wages: number;
  budget: number;
  cash: number;
  backer: OwnerKind | null;
  /** Ce qu'il fera au mercato : vendre (trop de salaires, ou trop de dettes), recruter (de la marge et de l'argent). */
  mood: 'vend' | 'recrute' | null;
}

/** Au-delà de 8 % de marge sous son budget, avec de l'argent en caisse, un club cherche des renforts. */
const KEEN_ROOM = 0.08;

/** Les comptes d'un club de l'ordinateur à montrer (null pour ton club, ou un club sans caisse connue). */
export function clubMoney(g: Game, c: Club): ClubMoney | null {
  if (c.id === g.userClubId || c.division >= DIVISIONS || c.cash === undefined) return null;
  const budget = aiBudget(g, c);
  const wages = Math.round(aiWageBill(g, c.id) * ROUNDS);
  const mood = mustSell(g, c) ? 'vend' : c.cash > 0 && budget - wages > KEEN_ROOM * budget ? 'recrute' : null;
  return { income: aiExpected(g, c), wages, budget, cash: Math.round(c.cash), backer: c.backer?.kind ?? null, mood };
}

/** Un club ne forme ni n'attire des jeunes plus de 5 points au-dessus (ou au-dessous) de ce qu'il a déjà. */
const MEANS_CAP = 5;

/**
 * Les moyens d'un club rival, en points de niveau : de combien les jeunes qu'il fait monter dépassent son effectif
 * (son budget de salaires est au-dessus de ce qu'il paie : un promu, un club racheté) ou restent en dessous (il paie
 * déjà trop : un relégué). Un salaire grimpe de 8 % par point de niveau. Zéro pour ton club et les clubs étrangers.
 */
export function meansOf(g: Game, c: Club | undefined): number {
  if (!c || c.id === g.userClubId || c.division >= DIVISIONS || c.cash === undefined) return 0;
  const bill = aiWageBill(g, c.id) * ROUNDS;
  if (bill <= 0) return 0;
  return clamp(Math.log(aiBudget(g, c) / bill) / Math.log(1.08), -MEANS_CAP, MEANS_CAP);
}

/** Ce que la saison a donné à un club : sa division, sa place, ses victoires et ses nuls. */
export interface SeasonPlace {
  division: number;
  position: number;
  wins?: number;
  draws?: number;
}

/**
 * Le bilan de la saison d'un club rival : ses recettes, moins les salaires et le fonctionnement ; ce qu'il investit
 * dans ses installations ; puis sa taille, qui suit ses résultats. Appelé en fin de saison, une fois les montées et les
 * descentes faites (`places` garde la division où chacun a joué).
 */
export function aiSeasonFinances(g: Game, places: Map<number, SeasonPlace> | undefined, rng: Rng): void {
  for (const c of aiClubs(g)) {
    if (c.cash === undefined) continue;
    const place = places?.get(c.id);
    const division = place?.division ?? c.division;
    const position = place?.position ?? 5;
    // Le public et les sponsors varient un peu d'une saison à l'autre (±4 %) ; la télé et les primes sont fixées.
    const noise = 1 + (rnd(rng) - 0.5) * 0.08;
    const raw = aiIncome(g, c, division, position, place?.wins ?? winsAt(position), place?.draws ?? DRAWS);
    const gate = Math.round(raw.gate * noise);
    const sponsors = Math.round(raw.sponsors * noise);
    const income = gate + sponsors + raw.tv + raw.prize;
    const wages = Math.round(aiWageBill(g, c.id) * ROUNDS);
    const costs = Math.round(COSTS_SHARE * income);
    const backer = c.backer ? Math.round((BACKER[c.backer.kind].budget - 1) * BACKER_PAYS * income) : 0;
    const net = income + backer - wages - costs;
    const transfers = Math.round(c.cash - (c.cashStart ?? c.cash));
    let cash = c.cash + net;
    // Une caisse bien garnie part en partie dans les installations : le club grandit.
    const invest = Math.max(0, Math.round(INVEST_SHARE * (cash - RESERVE * income)));
    cash -= invest;
    const books: ClubBooks = {
      season: g.season, division, position,
      gate, sponsors, tv: raw.tv, prize: raw.prize,
      backer, wages, costs, transfers, invest, income, net,
    };
    // La taille : les résultats, les investissements, le retour vers la moyenne ; puis la montée ou la descente.
    let size = statureOf(g, c);
    size += position === 1 ? TITLE_GAIN : position <= 3 ? PODIUM_GAIN : position >= 8 ? -FLOP_LOSS : 0;
    size += Math.min(INVEST_CAP, (INVEST_GAIN * invest) / Math.max(1, income));
    size -= REVERT * (size - 1);
    if (c.division < division) size *= PROMOTED;
    else if (c.division > division) size *= RELEGATED;
    c.stature = r2(clamp(size, STATURE_MIN, STATURE_MAX));
    c.cash = Math.round(cash);
    c.cashStart = c.cash;
    c.books = books;
  }
}

/**
 * Les repreneurs : ceux dont le temps est fini se retirent (le club devra réduire son train de vie), et un club du
 * pays, plutôt un grand d'une des trois premières divisions, trouve parfois un repreneur. Renvoie les actualités.
 */
export function aiTakeovers(g: Game, rng: Rng): string[] {
  const notes: string[] = [];
  for (const c of aiClubs(g)) {
    if (!c.backer || g.season < c.backer.until) continue;
    delete c.backer;
    notes.push(`Actualité : le propriétaire de ${c.name} se retire. Le club devra réduire son train de vie.`);
  }
  if (rnd(rng) >= TAKEOVER_CHANCE) return notes;
  const open = aiClubs(g).filter((c) => !c.backer && c.division < DIVISIONS - 1 && c.cash !== undefined);
  if (open.length === 0) return notes;
  const c = open[weighted(rng, open.map((x) => (DIVISIONS - x.division) ** 2 * statureOf(g, x)))];
  const draw = rnd(rng);
  // Un magnat ne vise que les deux premières divisions.
  const kind: OwnerKind = draw < 0.5 ? 'mecene' : draw < 0.85 || c.division > 1 ? 'fonds' : 'magnat';
  c.backer = { kind, since: g.season + 1, until: g.season + rint(rng, 4, 7) };
  c.cash = Math.round((c.cash ?? 0) + BACKER[kind].cash * aiExpected(g, c).total);
  c.cashStart = c.cash;
  notes.push(`Actualité : ${BACKER[kind].label} rachète ${c.name} (${leagueName(g, c.division)}) et promet des renforts.`);
  return notes;
}

/**
 * Ta domination attire les repreneurs chez tes rivaux : chaque club du top 3 de ta division que ton onze dépasse peut
 * être racheté, d'autant plus sûrement que l'écart est grand. Son repreneur paie les renforts, que le club recrute
 * sans plafond de niveau tant que l'argent suit (voir aiTransfer, mercato.ts). Appelé en fin de saison, une fois les
 * montées et les descentes faites (c'est la division où tu joueras), et à l'ouverture du mercato d'hiver (`winter`).
 * Renvoie les actualités.
 */
export function rivalBackers(g: Game, rng: Rng, winter = false): string[] {
  if (g.userClubId < 0) return [];
  const div = g.clubs[g.userClubId].division;
  if (div >= DIVISIONS) return [];
  const mine = clubLevel(g, g.userClubId);
  const notes: string[] = [];
  const top = aiClubs(g)
    .filter((c) => c.division === div && c.cash !== undefined)
    .map((c) => ({ c, level: clubLevel(g, c.id) }))
    .sort((a, b) => b.level - a.level || a.c.id - b.c.id)
    .slice(0, RIVALS_TOP);
  for (const { c, level } of top) {
    const gap = mine - level;
    if (c.backer || gap <= 0 || rnd(rng) >= gap * RIVAL_CHANCE) continue;
    const kind: OwnerKind = gap >= MAGNATE_GAP && div <= 1 ? 'magnat' : gap >= FUND_GAP ? 'fonds' : 'mecene';
    c.backer = { kind, since: winter ? g.season : g.season + 1, until: g.season + rint(rng, 4, 7) };
    const gift = Math.round(BACKER[kind].cash * aiExpected(g, c).total);
    // Son apport n'est pas un transfert : il compte dans la caisse de départ de la saison (voir aiSeasonFinances).
    c.cashStart = (c.cashStart ?? c.cash ?? 0) + gift;
    c.cash = Math.round((c.cash ?? 0) + gift);
    notes.push(`Actualité : ${BACKER[kind].label} rachète ${c.name} pour te détrôner et promet des renforts${winter ? ' dès cet hiver' : ''}.`);
  }
  return notes;
}

/**
 * Les fins de contrat des clubs rivaux : prolonger les joueurs utiles, laisser partir les autres (remplacés par un jeune).
 * Renvoie les joueurs devenus libres.
 */
export function aiContractsSeasonEnd(g: Game, rng: Rng): Player[] {
  const freed: Player[] = [];
  for (const c of aiClubs(g)) {
    const squad = squadOf(g, c.id)
      .filter((p) => !p.loanOut)
      .sort((a, b) => ovr(b) - ovr(a));
    const top11 = squad.slice(0, 11).reduce((s, p) => s + ovr(p), 0) / Math.max(1, Math.min(11, squad.length));
    // Dans le rouge, ou bien au-dessus de son budget de salaires (un relégué) : le club se serre la ceinture.
    const broke = (c.cash ?? 0) < 0 || overBudget(g, c);
    squad.forEach((p, rank) => {
      if (p.investor || (p.contract ?? 1) > 1) {
        if (p.contract !== undefined && p.contract > 1) p.contract--;
        return;
      }
      const promising = p.age <= 23 && p.pot >= ovr(p) + 4;
      let keep = p.age < RETIRE_AGE && (rank < KEEP_RANK || promising);
      // Un club qui se serre la ceinture ne prolonge pas ses joueurs de 29 ans ou plus.
      if (broke && p.age >= 29) keep = false;
      // Un joueur bien meilleur que son équipe veut voir plus haut.
      if (keep && ovr(p) >= top11 + AMBITION_GAP && rnd(rng) < AMBITION_CHANCE) keep = false;
      if (keep) {
        p.contract = p.age >= 31 ? rint(rng, 1, 2) : rint(rng, 2, 4);
        p.wage = marketWage(p);
        return;
      }
      freed.push(p);
      logMove(g, p, c.id, FREE, 0);
      releaseToFree(g, p, c.id);
      // Un jeune du club, un peu sous la moyenne de l'équipe, le remplace : l'effectif reste à 18. Il est à la mesure
      // des moyens du club : meilleur si le budget le permet, moins bon si le club paie déjà trop.
      const rest = squadOf(g, c.id);
      const level = rest.reduce((s, x) => s + ovr(x), 0) / Math.max(1, rest.length) - 3 + meansOf(g, c);
      const young = makePlayer(rng, g.nextPlayerId++, c.id, p.pos, level + 1 + gauss(rng) * 3, rint(rng, 18, 21));
      young.contract = rint(rng, 2, 4);
      young.wage = marketWage(young);
      g.players.push(young);
      c.lineup = [];
    });
  }
  return freed;
}

/** Les actualités de fin de contrat : les meilleurs joueurs devenus libres que tu peux encore signer. */
export function freedNews(g: Game, freed: Player[]): void {
  const available = new Set(g.free.map((a) => a.player.id));
  const best = freed
    .filter((p) => available.has(p.id))
    .sort((a, b) => ovr(b) - ovr(a))
    .slice(0, 4);
  for (const p of best) {
    const from = g.free.find((a) => a.player.id === p.id)?.from ?? -1;
    note(g, `Fin de contrat : ${p.first} ${p.last} (niveau ${ovr(p)}, ${p.age} ans) quitte ${g.clubs[from]?.name ?? 'son club'} libre. Marché › Libres.`);
  }
}

// ---------- Les jeunes qui percent ----------

/** Un jeune (24 ans ou moins) parmi les 3 meilleurs de son club, au niveau de la division du dessus, est repéré. */
const STAR_AGE = 24;
/** Chaque fin de saison, un jeune repéré change de club une fois sur deux ; 10 mouvements au plus. */
const STAR_CHANCE = 0.5;
const STAR_MOVES = 10;
/** En Division 1, un jeune de niveau 78 ou plus peut partir dans un grand club étranger (3 fois sur 10). */
const ABROAD_ABOVE = 6;
const ABROAD_CHANCE = 0.3;
/** Le club qui achète paie 15 % de plus que sa valeur (30 % pour un club étranger). */
const STAR_PREMIUM = 1.15;
/** Pour un jeune qui perce, un club accepte de dépasser son budget de salaires de 8 %. */
const STAR_STRETCH = 0.08;
const ABROAD_PREMIUM = 1.3;

/** Signe un nouveau contrat (le joueur change de club). */
function freshContract(p: Player, rng: Rng): Player {
  return { ...strip(p), contract: rint(rng, 2, 4), wage: marketWage(p) };
}

/** Le titulaire le plus faible d'un club à un poste (le moins bon des joueurs qui occupent ce poste dans sa formation). */
function weakestStarter(g: Game, c: Club, pos: Player['pos']): Player | null {
  const need = slotsOf(c.tactic.formation).filter((x) => x === pos).length;
  const atPos = squadOf(g, c.id)
    .filter((p) => p.pos === pos && !p.loanOut)
    .sort((a, b) => ovr(b) - ovr(a));
  return atPos[Math.max(0, Math.min(need, atPos.length) - 1)] ?? null;
}

/**
 * Les jeunes qui percent sont achetés plus haut : par un club de la division du dessus qui en a besoin (son titulaire
 * le plus faible à ce poste fait le chemin inverse), ou, en Division 1, par un grand club étranger. Si c'est un de tes
 * anciens joueurs, ton pourcentage à la revente tombe (voir logMove). Renvoie les actualités de ta division.
 */
export function risingStars(g: Game, rng: Rng): string[] {
  const myDiv = g.userClubId >= 0 ? g.clubs[g.userClubId].division : -1;
  const notes: string[] = [];
  const candidates = aiClubs(g)
    .flatMap((c) =>
      squadOf(g, c.id)
        .filter((p) => !p.loanOut && !p.investor)
        .sort((a, b) => ovr(b) - ovr(a))
        .slice(0, 3)
        .filter((p) => p.age <= STAR_AGE && ovr(p) >= (c.division > 0 ? DIV_BASE[c.division - 1] - 1 : DIV_BASE[0] + ABROAD_ABOVE))
        .map((p) => ({ p, c })),
    )
    .sort((a, b) => ovr(b.p) - ovr(a.p));
  let moves = 0;
  for (const { p, c } of candidates) {
    if (moves >= STAR_MOVES) break;
    if (rnd(rng) >= STAR_CHANCE) continue;
    if (c.division === 0) {
      if (rnd(rng) >= ABROAD_CHANCE) continue;
      const fee = Math.round(valueOf(p) * ABROAD_PREMIUM);
      logMove(g, p, c.id, ABROAD, fee);
      c.cash = round1((c.cash ?? 0) + fee);
      g.players = g.players.filter((x) => x.id !== p.id);
      // Le club réinvestit l'argent : il recrute un joueur un peu moins fort (3 points de moins), déjà confirmé.
      const signing = makePlayer(rng, g.nextPlayerId++, c.id, p.pos, ovr(p) - 3 + gauss(rng), rint(rng, 24, 28));
      g.players.push({ ...signing, contract: rint(rng, 2, 4), wage: marketWage(signing) });
      c.lineup = [];
      moves++;
      if (myDiv === 0) notes.push(`Mercato : ${p.first} ${p.last} (niveau ${ovr(p)}, ${p.age} ans) quitte ${c.name} pour un grand club étranger (${fee} k€).`);
      continue;
    }
    const fee = Math.round(valueOf(p) * STAR_PREMIUM);
    const buyers = aiClubs(g)
      .filter((b) => b.division === c.division - 1 && spendable(g, b.id) >= fee && !overBudget(g, b))
      .map((b) => ({ b, weak: weakestStarter(g, b, p.pos) }))
      .filter((x): x is { b: Club; weak: Player } => !!x.weak && ovr(x.weak) < ovr(p) - 1)
      // L'acheteur doit pouvoir payer son salaire, une fois parti celui qu'il remplace (pour un jeune qui perce, il
      // accepte de dépasser son budget de 8 %).
      .filter((x) => aiWageRoom(g, x.b) + wageOf(x.weak) - marketWage(p) >= -(aiBudget(g, x.b) / ROUNDS) * STAR_STRETCH)
      .sort((x, y) => (y.b.cash ?? 0) - (x.b.cash ?? 0));
    if (buyers.length === 0) continue;
    const { b, weak } = buyers[0];
    logMove(g, p, c.id, b.id, fee);
    b.cash = round1((b.cash ?? 0) - fee);
    c.cash = round1((c.cash ?? 0) + fee);
    // Le titulaire le plus faible de l'acheteur fait le chemin inverse : chacun garde 18 joueurs.
    g.players = g.players.map((x) => (x.id === p.id ? { ...freshContract(x, rng), clubId: b.id } : x.id === weak.id ? { ...freshContract(x, rng), clubId: c.id } : x));
    b.lineup = [];
    c.lineup = [];
    moves++;
    if (b.division === myDiv || c.division === myDiv) {
      notes.push(`Mercato : ${p.first} ${p.last} (niveau ${ovr(p)}, ${p.age} ans) monte de ${c.name} à ${b.name} (${fee} k€).`);
    }
  }
  return notes.slice(0, 4);
}
