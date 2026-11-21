// Le marché vivant : les clubs de l'ordinateur se transfèrent des joueurs, signent des joueurs libres,
// récupèrent ceux que tu vends ou laisses partir, et peuvent souffler une cible à ton scout.
// Chaque mouvement est inscrit au journal du mercato.

import { marketWage, round1, SQUAD_MAX, valueOf } from './economy';
import { autoLineup, levelAt, ovr, slotsOf } from './ratings';
import { gauss, hashSeed, makeRng, pick, rint, rnd, shuffle, weighted, type Rng } from './rng';
import type { Game, MercatoMove, Player } from './types';
import { DIV_BASE, DIVISIONS, makePlayer } from './world';
import { signOn } from './contracts';

/** Le club d'arrivée ou de départ dans le journal : un club, un joueur libre, ou l'étranger. */
export const FREE = -1;
export const ABROAD = -2;
/** Chances, à chaque journée, d'un transfert entre deux clubs de l'ordinateur et d'une signature d'un joueur libre. */
const AI_TRANSFER = 0.5;
const FREE_SIGNING = 0.45;
/** Chance, à chaque journée, qu'un club souffle à ton scout un joueur de son rapport. */
export const SCOUT_STEAL = 0.1;
/** Taille de la liste des joueurs libres. */
const POOL_MAX = 15;
const LOG_MAX = 80;

const aiClubs = (g: Game) => g.clubs.filter((c) => c.division < DIVISIONS && c.id !== g.userClubId);

/** Un joueur qui quitte un club n'emporte ni contrat, ni forme du moment, ni sanctions. */
function strip(p: Player): Player {
  const out = { ...p };
  for (const k of ['contract', 'wage', 'talks', 'fire', 'out', 'banned', 'yellows', 'focus', 'retrain'] as const) delete out[k];
  return out;
}

export function logMove(g: Game, p: Player, from: number, to: number, fee: number, extra: Partial<MercatoMove> = {}): void {
  g.mercato.push({ season: g.season, round: g.round, name: `${p.first} ${p.last}`, pos: p.pos, level: ovr(p), from, to, fee, ...extra });
  if (g.mercato.length > LOG_MAX) g.mercato.splice(0, g.mercato.length - LOG_MAX);
}

/** Le titulaire le plus faible d'un club à un poste (sinon son plus faible joueur à ce poste). */
function weakestAt(g: Game, clubId: number, pos: Player['pos'], except?: number): Player | null {
  const club = g.clubs[clubId];
  const squad = g.players.filter((p) => p.clubId === clubId && p.id !== except);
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
 * Un joueur rejoint un club de l'ordinateur, qui libère en échange son plus faible titulaire au même poste :
 * l'effectif reste à 18.
 */
export function joinAiClub(g: Game, p: Player, clubId: number): void {
  const out = weakestAt(g, clubId, p.pos, p.id);
  g.players = g.players.filter((x) => x.id !== p.id);
  g.players.push({ ...strip(p), clubId });
  if (out) releaseToFree(g, out, clubId);
  g.clubs[clubId].lineup = [];
}

/** Un club de l'ordinateur autour de la division donnée, pour un joueur que tu vends. */
export function buyerNear(g: Game, division: number, rng: Rng): number {
  const near = aiClubs(g).filter((c) => Math.abs(c.division - division) <= 1);
  return pick(rng, near.length ? near : aiClubs(g)).id;
}

/** Un joueur du club du joueur part chez un club de l'ordinateur (vente, offre acceptée, vente forcée). */
export function sellToAi(g: Game, p: Player, clubId: number, fee: number): void {
  const from = p.clubId;
  logMove(g, p, from, clubId, fee, { ex: true });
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
  if (g.cash < bonus || g.players.filter((p) => p.clubId === g.userClubId).length >= SQUAD_MAX) return false;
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
function aiTransfer(g: Game, rng: Rng): void {
  const clubs = aiClubs(g);
  const buyer = clubs[weighted(rng, clubs.map((c) => DIVISIONS - c.division))];
  const slots = slotsOf(buyer.tactic.formation).filter((s) => s !== 'G');
  const pos = pick(rng, slots);
  const weak = weakestAt(g, buyer.id, pos);
  if (!weak) return;
  const w = ovr(weak);
  const targets = g.players
    .filter((p) => p.pos === pos && p.age <= 30 && ovr(p) > w + 1 && ovr(p) <= w + 8)
    .filter((p) => {
      const c = g.clubs[p.clubId];
      return c && c.id !== buyer.id && c.id !== g.userClubId && c.division < DIVISIONS && c.division >= buyer.division;
    })
    .sort((a, b) => ovr(b) - ovr(a))
    .slice(0, 5);
  if (targets.length === 0) return;
  const p = pick(rng, targets);
  const seller = p.clubId;
  logMove(g, p, seller, buyer.id, valueOf(p));
  // Le club vendeur reçoit le joueur que l'acheteur ne fait plus jouer : chacun garde 18 joueurs.
  g.players = g.players.map((x) => (x.id === p.id ? { ...strip(x), clubId: buyer.id } : x.id === weak.id ? { ...strip(x), clubId: seller } : x));
  g.clubs[buyer.id].lineup = [];
  g.clubs[seller].lineup = [];
}

/** Un club signe un joueur libre qui renforce son onze. Ton rival saute sur tes anciens joueurs. */
function aiSignsFree(g: Game, rng: Rng): string | null {
  if (g.free.length === 0) return null;
  const a = g.free[weighted(rng, g.free.map((x) => Math.max(1, ovr(x.player) - 30)))];
  const p = a.player;
  const fits = aiClubs(g).filter((c) => {
    const weak = weakestAt(g, c.id, p.pos);
    return weak && ovr(weak) < ovr(p) - 1 && Math.abs(DIV_BASE[c.division] - ovr(p)) <= 10;
  });
  if (fits.length === 0) return null;
  const exMine = a.from === g.userClubId;
  const rival = exMine ? fits.find((c) => c.id === g.rivalId) : undefined;
  const club = rival && rnd(rng) < 0.5 ? rival : pick(rng, fits);
  g.free = g.free.filter((x) => x !== a);
  logMove(g, p, FREE, club.id, 0, exMine ? { ex: true } : {});
  joinAiClub(g, p, club.id);
  if (!exMine) return null;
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
    const near = aiClubs(g).filter((c) => Math.abs(c.division - div) <= 1);
    const club = pick(rng, near.length ? near : aiClubs(g));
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
  if (rnd(rng) < AI_TRANSFER) aiTransfer(g, rng);
  if (rnd(rng) < FREE_SIGNING) {
    const note = aiSignsFree(g, rng);
    if (note) notes.push(note);
  }
  notes.push(...stealFromScout(g, rng));
  trimPool(g);
  return notes;
}

// ---------- Fin de saison ----------

/**
 * Entre deux saisons (après le vieillissement) : les joueurs libres vieillissent, les plus âgés arrêtent ;
 * des clubs de l'ordinateur libèrent un vétéran et le remplacent par un jeune.
 */
export function mercatoSeasonEnd(g: Game): void {
  if (g.userClubId < 0) return;
  const rng = makeRng(hashSeed(g.seed, g.season, 6262));
  g.free = g.free
    .map((a) => {
      const p = { ...a.player, age: a.player.age + 1 };
      if (p.age >= 31) for (const k of ['att', 'def', 'phy', 'men'] as const) p[k] = Math.max(5, p[k] - rint(rng, 0, 2));
      return { ...a, player: p };
    })
    .filter((a) => a.player.age < 34);
  for (const c of shuffle(rng, aiClubs(g))) {
    if (rnd(rng) >= 0.3) continue;
    const vet = g.players.filter((p) => p.clubId === c.id && p.age >= 30).sort((a, b) => b.age - a.age)[0];
    if (!vet) continue;
    const squad = g.players.filter((p) => p.clubId === c.id && p.id !== vet.id);
    const level = squad.reduce((s, p) => s + ovr(p), 0) / Math.max(1, squad.length) - 3;
    logMove(g, vet, c.id, FREE, 0);
    releaseToFree(g, vet, c.id);
    g.players.push(makePlayer(rng, g.nextPlayerId++, c.id, vet.pos, level + 4 + gauss(rng) * 3, rint(rng, 18, 21)));
    c.lineup = [];
  }
  trimPool(g);
}

/** Les mouvements d'une saison, du plus récent au plus ancien. */
export const movesOf = (g: Game, season: number): MercatoMove[] => g.mercato.filter((m) => m.season === season).reverse();
