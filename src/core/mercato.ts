// Le marché vivant : les clubs de l'ordinateur se transfèrent des joueurs, signent des joueurs libres,
// récupèrent ceux que tu vends ou laisses partir, et peuvent souffler une cible à ton scout.
// Chaque mouvement est inscrit au journal du mercato.

import { divScale, marketWage, SQUAD_MAX, valueOf } from './values';
import { round1 } from './util';
import { budgetRefusal } from './finances';
import { autoLineup, levelAt, ovr, slotsOf } from './ratings';
import { gauss, hashSeed, makeRng, pick, rint, rnd, weighted, type Rng } from './rng';
import type { Club, Game, MercatoMove, Player } from './types';
import { DIV_BASE, DIVISIONS, makePlayer } from './world';
import { signOn } from './contracts';
import { isWindowOpen } from './transfers';
import { clauseRaids } from './perks';
import { note, tell } from './inbox';
import { aiContractsSeasonEnd, aiSeasonFinances, debtLimit, ensureAiContracts, freedNews, initStatures, risingStars } from './rivals';

/** Le club d'arrivée ou de départ dans le journal : un club, un joueur libre, ou l'étranger. */
export const FREE = -1;
export const ABROAD = -2;
/** Chances, à chaque journée, d'un transfert entre deux clubs de l'ordinateur et d'une signature d'un joueur libre. */
const AI_TRANSFER = 0.5;
const FREE_SIGNING = 0.45;
/** En fin de saison, un joueur libéré par un club rival signe aussitôt ailleurs 3 fois sur 5. */
export const FREE_RUSH = 0.6;
/** Chance, à chaque journée, qu'un club souffle à ton scout un joueur de son rapport. */
export const SCOUT_STEAL = 0.1;
/** Taille de la liste des joueurs libres. */
const POOL_MAX = 15;
const LOG_MAX = 80;

const aiClubs = (g: Game) => g.clubs.filter((c) => c.division < DIVISIONS && c.id !== g.userClubId);

// ---------- La caisse des clubs de l'ordinateur ----------

/** Caisse d'un club de l'ordinateur (sans caisse connue : il peut tout payer). */
export const cashOf = (g: Game, clubId: number): number => (clubId === g.userClubId ? g.cash : (g.clubs[clubId]?.cash ?? Infinity));
const canPay = (g: Game, clubId: number, fee: number): boolean => cashOf(g, clubId) >= fee;
/**
 * Pour acheter un joueur du club du joueur, un club de l'ordinateur garde la moitié de sa caisse en réserve :
 * sinon, à force de racheter les joueurs du champion, les grands clubs se ruinent et ne peuvent plus lui résister.
 */
export const BUY_RESERVE = 0.5;
export const spendable = (g: Game, clubId: number): number =>
  clubId === g.userClubId ? g.cash : Math.max(0, cashOf(g, clubId) * (1 - BUY_RESERVE));
/** Un club de l'ordinateur paie (le club du joueur, lui, paie par sa propre caisse ailleurs). */
function pay(g: Game, from: number, to: number, fee: number): void {
  const a = g.clubs[from];
  const b = g.clubs[to];
  if (a && from !== g.userClubId && a.cash !== undefined) a.cash = round1(a.cash - fee);
  if (b && to !== g.userClubId && b.cash !== undefined) b.cash = round1(b.cash + fee);
}
const squadValue = (g: Game, clubId: number): number => g.players.filter((p) => p.clubId === clubId).reduce((s, p) => s + valueOf(p), 0);

/** Caisse de départ : de 6 % à 30 % de la valeur de l'effectif. Certains clubs sont riches, d'autres non. */
export function initClubCash(g: Game): void {
  const rng = makeRng(hashSeed(g.seed, 7070));
  for (const c of aiClubs(g)) c.cash = Math.round((squadValue(g, c.id) * rint(rng, 6, 30)) / 100);
  initStatures(g, makeRng(hashSeed(g.seed, 7171)));
}

/** Les clubs les plus riches de la division, avec le club du joueur. */
export const budgets = (g: Game, division: number): { clubId: number; cash: number }[] =>
  g.clubs
    .filter((c) => c.division === division)
    .map((c) => ({ clubId: c.id, cash: cashOf(g, c.id) }))
    .filter((x) => Number.isFinite(x.cash))
    .sort((a, b) => b.cash - a.cash);

/** Un joueur qui quitte un club n'emporte ni contrat, ni forme du moment, ni sanctions. */
export function strip(p: Player): Player {
  const out = { ...p };
  for (const k of ['contract', 'wage', 'talks', 'fire', 'out', 'banned', 'yellows', 'focus', 'retrain', 'bonus', 'clause', 'promise', 'morale', 'talked', 'investor', 'prog', 'progCoach', 'streak', 'forSale'] as const) delete out[k];
  return out;
}

export function logMove(g: Game, p: Player, from: number, to: number, fee: number, extra: Partial<MercatoMove> = {}): void {
  g.mercato.push({ season: g.season, round: g.round, name: `${p.first} ${p.last}`, pos: p.pos, level: ovr(p), from, to, fee, ...extra });
  if (g.mercato.length > LOG_MAX) g.mercato.splice(0, g.mercato.length - LOG_MAX);
  if (p.sellOn) paySellOn(g, p, from, to, fee);
}

// ---------- Pourcentage à la revente ----------

/** En vendant, tu peux garder 20 % de la prochaine revente du joueur ; l'acheteur paie alors 10 % de moins. */
export const SELL_ON_PCT = 0.2;
export const SELL_ON_DISCOUNT = 0.1;

/**
 * Le joueur change de club : si un autre club le revend contre de l'argent, le bénéficiaire touche sa part (une seule fois).
 * Le pourcentage disparaît aussi si le joueur revient chez le bénéficiaire ou part libre.
 */
function paySellOn(g: Game, p: Player, from: number, to: number, fee: number): void {
  const s = p.sellOn!;
  if (from === s.clubId) return;
  if (to === s.clubId || to === FREE) {
    delete p.sellOn;
    return;
  }
  if (from < 0 || fee <= 0) return;
  delete p.sellOn;
  const share = round1(fee * s.pct);
  if (s.clubId === g.userClubId) {
    g.cash = round1(g.cash + share);
    tell(g, `${g.clubs[from]?.name ?? 'Son club'} revend ${p.first} ${p.last} : ton pourcentage à la revente (${Math.round(s.pct * 100)} %) te rapporte ${Math.round(share)} k€.`);
  } else {
    const c = g.clubs[s.clubId];
    if (c && c.cash !== undefined) c.cash = round1(c.cash + share);
  }
}

/** Tes joueurs partis ailleurs, sur lesquels tu touches un pourcentage à la revente. */
export const sellOnPlayers = (g: Game): Player[] => g.players.filter((p) => p.sellOn?.clubId === g.userClubId && p.clubId !== g.userClubId);

/** Le titulaire le plus faible d'un club à un poste (sinon son plus faible joueur à ce poste). */
function weakestAt(g: Game, clubId: number, pos: Player['pos'], except?: number): Player | null {
  const club = g.clubs[clubId];
  const squad = g.players.filter((p) => p.clubId === clubId && p.id !== except && !p.loanOut);
  const slots = slotsOf(club.tactic.formation);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const starters = autoLineup(squad, club.tactic.formation)
    .map((id, i) => ({ p: byId.get(id), pos: slots[i] }))
    .filter((x): x is { p: Player; pos: Player['pos'] } => !!x.p && x.pos === pos)
    .sort((a, b) => levelAt(a.p, pos) - levelAt(b.p, pos));
  if (starters.length) return starters[0].p;
  return squad.filter((p) => p.pos === pos).sort((a, b) => ovr(a) - ovr(b))[0] ?? null;
}

/** Un joueur rejoint la liste des joueurs libres. */
export function releaseToFree(g: Game, p: Player, from: number): void {
  g.players = g.players.filter((x) => x.id !== p.id);
  g.free.push({ player: { ...strip(p), clubId: FREE }, from, season: g.season, round: g.round });
}

/**
 * Un joueur rejoint un club de l'ordinateur : il prend la place d'un titulaire, qui passe remplaçant, et c'est le plus
 * faible joueur du club à ce poste (souvent un remplaçant) qui part libre. L'effectif reste à 18.
 */
export function joinAiClub(g: Game, p: Player, clubId: number): void {
  const out = g.players
    .filter((x) => x.clubId === clubId && x.id !== p.id && x.pos === p.pos && !x.loanOut)
    .sort((a, b) => ovr(a) - ovr(b))[0];
  g.players = g.players.filter((x) => x.id !== p.id);
  g.players.push({ ...strip(p), clubId });
  if (out) releaseToFree(g, out, clubId);
  g.clubs[clubId].lineup = [];
}

/**
 * Un club de l'ordinateur autour de la division donnée, qui peut payer ce montant.
 * Si aucun ne le peut, le joueur part à l'étranger (ABROAD) : personne ne paie au-delà de sa caisse.
 */
export function buyerNear(g: Game, division: number, rng: Rng, fee = 0): number {
  const near = aiClubs(g).filter((c) => Math.abs(c.division - division) <= 1);
  const pool = near.length ? near : aiClubs(g);
  const able = pool.filter((c) => spendable(g, c.id) >= fee);
  return able.length ? pick(rng, able).id : ABROAD;
}

/** Un joueur du club du joueur part chez un club de l'ordinateur (vente, offre acceptée, vente forcée). */
export function sellToAi(g: Game, p: Player, clubId: number, fee: number): void {
  const from = p.clubId;
  logMove(g, p, from, clubId, fee, { ex: true });
  if (clubId === ABROAD) {
    g.players = g.players.filter((x) => x.id !== p.id);
    return;
  }
  pay(g, clubId, from, fee);
  joinAiClub(g, p, clubId);
}

// ---------- Joueurs libres ----------

/** Prime à verser pour signer un joueur libre, et le salaire qu'il demande. */
export const freeBonus = (p: Player): number => Math.max(1, Math.round(valueOf(p) * 0.25));
export const freeWage = (p: Player): number => round1(marketWage(p) * 1.1);
export const freeYears = (p: Player): number => (p.age >= 31 ? 1 : 2);

/** Niveau moyen des 11 meilleurs joueurs du club du joueur. */
function userLevel(g: Game): number {
  const best = g.players
    .filter((p) => p.clubId === g.userClubId)
    .map(ovr)
    .sort((a, b) => b - a)
    .slice(0, 11);
  return best.length ? best.reduce((s, x) => s + x, 0) / best.length : DIV_BASE[DIVISIONS - 1];
}

/** Garde les joueurs libres les plus intéressants pour le club du joueur. */
function trimPool(g: Game): void {
  if (g.free.length <= POOL_MAX) return;
  const ref = userLevel(g) - 4;
  g.free = g.free.sort((a, b) => Math.abs(ovr(a.player) - ref) - Math.abs(ovr(b.player) - ref)).slice(0, POOL_MAX);
}

/** Au début d'une carrière : quelques joueurs sans club, plutôt expérimentés. */
export function initFreeAgents(g: Game): void {
  const rng = makeRng(hashSeed(g.seed, g.userClubId, 6161));
  // Des joueurs un peu sous le niveau de ton onze : des remplaçants utiles, pas des stars.
  const ref = g.userClubId >= 0 ? userLevel(g) - 6 : DIV_BASE[DIVISIONS - 1];
  g.free = Array.from({ length: 8 }, () => {
    const p = makePlayer(rng, g.nextPlayerId++, FREE, pick(rng, ['G', 'D', 'D', 'M', 'M', 'A', 'A'] as const), ref - 4 + gauss(rng) * 4, rint(rng, 24, 33));
    return { player: p, from: FREE, season: g.season, round: 0 };
  });
}

/** Le joueur signe un joueur libre : une prime, et un contrat court au salaire qu'il demande. */
export function signFree(g: Game, index: number): boolean {
  const a = g.free[index];
  if (!a) return false;
  const bonus = freeBonus(a.player);
  if (g.cash < bonus || g.players.filter((p) => p.clubId === g.userClubId).length >= SQUAD_MAX || budgetRefusal(g, freeWage(a.player))) return false;
  g.cash = round1(g.cash - bonus);
  const p = signOn({ ...a.player, clubId: g.userClubId }, freeYears(a.player));
  p.wage = freeWage(a.player);
  g.players.push(p);
  g.free.splice(index, 1);
  logMove(g, p, FREE, g.userClubId, bonus);
  return true;
}

// ---------- Chaque journée ----------

/** Un club ambitieux achète à un club plus modeste un joueur meilleur que son titulaire le plus faible. */
export function aiTransfer(g: Game, rng: Rng): boolean {
  const clubs = aiClubs(g).filter((c) => cashOf(g, c.id) > 0);
  if (clubs.length === 0) return false;
  const buyer = clubs[weighted(rng, clubs.map((c) => (DIVISIONS - c.division) * Math.sqrt(Math.max(1, cashOf(g, c.id)) / divScale(c.division))))];
  const slots = slotsOf(buyer.tactic.formation).filter((s) => s !== 'G');
  const pos = pick(rng, slots);
  const weak = weakestAt(g, buyer.id, pos);
  if (!weak) return false;
  const w = ovr(weak);
  const targets = g.players
    .filter((p) => !p.loanOut && p.pos === pos && p.age <= 30 && ovr(p) > w + 1 && ovr(p) <= w + 8 && canPay(g, buyer.id, valueOf(p)))
    .filter((p) => {
      const c = g.clubs[p.clubId];
      return c && c.id !== buyer.id && c.id !== g.userClubId && c.division < DIVISIONS && c.division >= buyer.division;
    })
    .sort((a, b) => ovr(b) - ovr(a))
    .slice(0, 5);
  if (targets.length === 0) return false;
  const p = pick(rng, targets);
  const seller = p.clubId;
  logMove(g, p, seller, buyer.id, valueOf(p));
  const div = g.clubs[g.userClubId].division;
  if (buyer.division === div || g.clubs[seller].division === div) {
    note(g, `Mercato : ${p.first} ${p.last} (niveau ${ovr(p)}) quitte ${g.clubs[seller].name} pour ${buyer.name} (${Math.round(valueOf(p))} k€).`);
  }
  pay(g, buyer.id, seller, valueOf(p));
  // Le club vendeur reçoit le joueur que l'acheteur ne fait plus jouer : chacun garde 18 joueurs.
  g.players = g.players.map((x) => (x.id === p.id ? { ...strip(x), clubId: buyer.id } : x.id === weak.id ? { ...strip(x), clubId: seller } : x));
  g.clubs[buyer.id].lineup = [];
  g.clubs[seller].lineup = [];
  return true;
}

/**
 * Un club trop endetté vend son joueur le plus cher (30 ans ou moins) au club le plus riche capable de payer ;
 * le joueur le plus faible de l'acheteur à ce poste part en échange. Une vente par journée au plus.
 */
function forcedSale(g: Game, rng: Rng): string | null {
  // Un club vend de force quand sa dette dépasse 10 % de ses salaires d'une saison.
  const broke = aiClubs(g).filter((c) => (c.cash ?? 0) < -debtLimit(g, c.id));
  if (broke.length === 0) return null;
  const seller = pick(rng, broke);
  const star = g.players
    .filter((p) => p.clubId === seller.id && p.age <= 30 && p.pos !== 'G' && !p.loanOut)
    .sort((a, b) => valueOf(b) - valueOf(a))[0];
  if (!star) return null;
  const fee = valueOf(star);
  const buyer = aiClubs(g)
    .filter((c) => c.id !== seller.id && canPay(g, c.id, fee) && c.division <= seller.division + 1)
    .sort((a, b) => cashOf(g, b.id) - cashOf(g, a.id))[0];
  if (!buyer) {
    const price = Math.round(fee * 0.7);
    logMove(g, star, seller.id, ABROAD, price, { forced: true });
    seller.cash = round1((seller.cash ?? 0) + price);
    const squad = g.players.filter((p) => p.clubId === seller.id && p.id !== star.id);
    const level = squad.reduce((s, p) => s + ovr(p), 0) / Math.max(1, squad.length) - 2;
    g.players = g.players.filter((p) => p.id !== star.id);
    g.players.push(makePlayer(rng, g.nextPlayerId++, seller.id, star.pos, level + 4 + gauss(rng) * 3, rint(rng, 18, 21)));
    seller.lineup = [];
    return null;
  }
  const weak = weakestAt(g, buyer.id, star.pos);
  if (!weak) return null;
  logMove(g, star, seller.id, buyer.id, fee, { forced: true });
  pay(g, buyer.id, seller.id, fee);
  g.players = g.players.map((x) => (x.id === star.id ? { ...strip(x), clubId: buyer.id } : x.id === weak.id ? { ...strip(x), clubId: seller.id } : x));
  seller.lineup = [];
  buyer.lineup = [];
  const div = g.clubs[g.userClubId].division;
  return seller.division === div || buyer.division === div
    ? `Caisse dans le rouge : ${seller.name} doit vendre ${star.first} ${star.last} à ${buyer.name} pour ${Math.round(fee)} k€.`
    : null;
}

/** Un club signe un joueur libre qui renforce son onze. Ton rival saute sur tes anciens joueurs. */
/**
 * Un club de l'ordinateur qui a besoin de ce joueur libre (meilleur que son titulaire le plus faible à ce poste, à peu
 * près du niveau de sa division) et peut payer la prime le signe. Renvoie ce club, ou null si aucun n'en veut.
 */
function placeFree(g: Game, a: Game['free'][number], rng: Rng): Club | null {
  const p = a.player;
  const fits = aiClubs(g).filter((c) => {
    if (c.id === a.from || !canPay(g, c.id, freeBonus(p))) return false;
    const weak = weakestAt(g, c.id, p.pos);
    return weak && ovr(weak) < ovr(p) - 1 && Math.abs(DIV_BASE[c.division] - ovr(p)) <= 10;
  });
  if (fits.length === 0) return null;
  const exMine = a.from === g.userClubId;
  const rival = exMine ? fits.find((c) => c.id === g.rivalId) : undefined;
  const club = rival && rnd(rng) < 0.5 ? rival : pick(rng, fits);
  g.free = g.free.filter((x) => x !== a);
  logMove(g, p, FREE, club.id, freeBonus(p), exMine ? { ex: true } : {});
  pay(g, club.id, FREE, freeBonus(p));
  joinAiClub(g, p, club.id);
  return club;
}

function aiSignsFree(g: Game, rng: Rng): string | null {
  if (g.free.length === 0) return null;
  const a = g.free[weighted(rng, g.free.map((x) => Math.max(1, ovr(x.player) - 30)))];
  const p = a.player;
  const exMine = a.from === g.userClubId;
  const club = placeFree(g, a, rng);
  if (!club || !exMine) return null;
  return club.id === g.rivalId
    ? `${p.first} ${p.last}, que tu as laissé partir, signe chez ton rival ${club.name} !`
    : `${p.first} ${p.last}, que tu as laissé partir, signe à ${club.name}.`;
}

/** Un club souffle à ton scout un joueur de son rapport. */
function stealFromScout(g: Game, rng: Rng): string[] {
  const notes: string[] = [];
  const div = g.clubs[g.userClubId].division;
  for (const f of [...g.scouting.finds]) {
    if (rnd(rng) >= SCOUT_STEAL) continue;
    const near = aiClubs(g).filter((c) => Math.abs(c.division - div) <= 1 && canPay(g, c.id, f.price));
    if (near.length === 0) continue;
    const club = pick(rng, near);
    pay(g, club.id, ABROAD, f.price);
    g.scouting.finds = g.scouting.finds.filter((x) => x !== f);
    const p = { ...f.player, clubId: club.id };
    logMove(g, p, ABROAD, club.id, f.price, { scout: true });
    g.players.push(p);
    joinAiClub(g, p, club.id);
    notes.push(`${club.name} te souffle ${p.first} ${p.last}, repéré par ton scout.`);
  }
  return notes;
}

/** Après chaque journée de championnat : le marché bouge. */
export function mercatoAfterRound(g: Game): string[] {
  if (g.userClubId < 0) return [];
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, 6060));
  const notes: string[] = [];
  // Un joueur arrivé dans un club rival signe son contrat.
  ensureAiContracts(g, makeRng(hashSeed(g.seed, g.season, g.round, 6066)));
  // Transferts et ventes forcées pendant les périodes de mercato ; les joueurs libres signent toute l'année.
  const open = isWindowOpen(g);
  const forced = open ? forcedSale(g, rng) : null;
  if (forced) notes.push(forced);
  if (open && rnd(rng) < AI_TRANSFER) aiTransfer(g, rng);
  if (rnd(rng) < FREE_SIGNING) {
    const note = aiSignsFree(g, rng);
    if (note) notes.push(note);
  }
  if (open) notes.push(...stealFromScout(g, rng));
  if (open) notes.push(...clauseRaids(g));
  trimPool(g);
  return notes;
}

// ---------- Fin de saison ----------

/**
 * Entre deux saisons (après le vieillissement) : les joueurs libres vieillissent, les plus âgés arrêtent ;
 * des clubs de l'ordinateur libèrent un vétéran et le remplacent par un jeune.
 */
export function mercatoSeasonEnd(g: Game, places?: Map<number, { division: number; position: number }>): void {
  if (g.userClubId < 0) return;
  const rng = makeRng(hashSeed(g.seed, g.season, 6262));
  // Bilan de la saison : recettes (selon la taille du club et sa place) et prime de classement, moins les salaires.
  // Un club qui dépense plus qu'il ne gagne finit dans le rouge : il devra vendre.
  ensureAiContracts(g, rng);
  aiSeasonFinances(g, places, rng);
  g.free = g.free
    .map((a) => {
      const p = { ...a.player, age: a.player.age + 1 };
      if (p.age >= 31) for (const k of ['att', 'def', 'phy', 'men'] as const) p[k] = Math.max(5, p[k] - rint(rng, 0, 2));
      return { ...a, player: p };
    })
    .filter((a) => a.player.age < 34);
  // Fins de contrat : les clubs prolongent leurs joueurs utiles, les autres partent libres.
  const freed = aiContractsSeasonEnd(g, rng);
  // Les meilleurs joueurs libérés trouvent vite preneur : 3 fois sur 5, un autre club les signe aussitôt.
  const signed: string[] = [];
  const freedIds = new Set(freed.map((p) => p.id));
  for (const a of [...g.free].filter((x) => freedIds.has(x.player.id)).sort((x, y) => ovr(y.player) - ovr(x.player))) {
    if (rnd(rng) >= FREE_RUSH) continue;
    const club = placeFree(g, a, rng);
    if (club && signed.length < 3 && ovr(a.player) >= userLevel(g) - 6) {
      signed.push(`Fin de contrat : ${a.player.first} ${a.player.last} (niveau ${ovr(a.player)}) quitte ${g.clubs[a.from]?.name ?? 'son club'} et signe aussitôt à ${club.name}.`);
    }
  }
  // Les jeunes qui percent sont achetés par la division du dessus (ou par l'étranger) ; ils signent un nouveau contrat.
  const stars = risingStars(g, rng);
  trimPool(g);
  note(g, ...signed, ...stars);
  freedNews(g, freed);
}

/** Les mouvements d'une saison, du plus récent au plus ancien. */
export const movesOf = (g: Game, season: number): MercatoMove[] => g.mercato.filter((m) => m.season === season).reverse();
