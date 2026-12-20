// Les promesses aux joueurs : du temps de jeu (la moitié des matchs qui restent, voir morale.ts) ou une place de
// titulaire (4 des 6 prochains matchs de championnat). On les suit match après match : tenue, le joueur est ravi et le
// vestiaire le voit ; rompue, il exige son départ et part tout de suite, vendu à 80 % de sa valeur à un club qui peut
// payer, même hors mercato ; et si c'est un cadre, tout le vestiaire t'en veut. Si aucun club ne peut l'acheter, il
// reste et demande son transfert (son agent lui cherche un club, voir economy.ts) : il ne croit plus à tes promesses
// jusqu'à l'intersaison.

import { cadresOf, shiftCohesion } from './dressing';
import { removePlayer } from './economy';
import { userSquad } from './league';
import { ABROAD, buyerNear, sellToAi } from './mercato';
import { moraleOf } from './morale';
import { hashSeed, makeRng } from './rng';
import type { Game, Player } from './types';
import { playerName, round1, toGauge } from './util';
import { fmtMoney, SQUAD_MIN, valueOf } from './values';
import { ROUNDS } from './world';

/** Une place de titulaire : sur les 6 prochains matchs de championnat (moins en fin de saison), titulaire 4 fois. */
export const XI_GAMES = 6;
export const XI_SHARE = 2 / 3;
/** Pas de promesse de titulaire à moins de 3 journées de la fin. */
export const XI_MIN = 3;
/** Le moral d'un joueur à qui l'on promet une place de titulaire (plus qu'un temps de jeu). */
export const XI_MORALE = 12;
export const KEPT_MORALE = 10;
export const BROKEN_MORALE = -30;
/** Une promesse rompue envers un cadre : le vestiaire perd confiance. Tenue, il la regagne un peu. */
export const BROKEN_COHESION = -3;
export const KEPT_COHESION = 1;
/** Une promesse rompue : le joueur part tout de suite, vendu à cette part de sa valeur. */
export const BROKEN_SALE = 0.8;

const stamp = (g: Game): number => g.season * 100 + g.round;

/** Pourquoi on ne peut pas lui promettre une place de titulaire (null : on peut). */
export function starterRefusal(g: Game, p: Player): string | null {
  if (p.promise || p.promiseXi) return 'Il a déjà ta promesse.';
  if (p.betrayed !== undefined) return 'Il ne croit plus à tes promesses.';
  if (ROUNDS - g.round < XI_MIN) return 'Trop tard dans la saison.';
  return null;
}

/** Promettre une place de titulaire : il patiente, ravi, mais il compte ses matchs. Faux si ce n'est pas possible. */
export function promiseStarter(g: Game, playerId: number): boolean {
  const p = userSquad(g).find((x) => x.id === playerId);
  if (!p || starterRefusal(g, p)) return false;
  const games = Math.min(XI_GAMES, ROUNDS - g.round);
  p.promiseXi = { need: Math.ceil(games * XI_SHARE), games, log: [] };
  p.morale = toGauge(moraleOf(p) + XI_MORALE);
  delete p.benched;
  delete p.wantsTime;
  delete p.wantsOut;
  return true;
}

/** Une promesse en cours, pour l'écran : ce qui est fait, ce qu'il faut, ce qui reste, et si elle est en danger. */
export interface PromiseView {
  p: Player;
  kind: 'xi' | 'time';
  /** Matchs comme titulaire (place de titulaire) ou matchs joués depuis la promesse (temps de jeu). */
  done: number;
  need: number;
  /** Matchs de championnat qui restent pour la tenir. */
  left: number;
  /** Plus de marge : encore un raté et elle est rompue. */
  danger: boolean;
  /** Place de titulaire : titulaire ou non, match après match. */
  log?: boolean[];
  games?: number;
}

export function promiseView(g: Game, p: Player): PromiseView | null {
  if (p.promiseXi) {
    const x = p.promiseXi;
    const done = x.log.filter(Boolean).length;
    const left = x.games - x.log.length;
    return { p, kind: 'xi', done, need: x.need, left, danger: x.need - done >= left, log: x.log, games: x.games };
  }
  if (p.promise) {
    const later = p.promise.season > g.season;
    const from = later ? 0 : (p.promise.from ?? 0);
    const done = later ? 0 : Math.max(0, p.apps - from);
    const need = Math.max(1, p.promise.apps - from);
    const left = later ? ROUNDS : ROUNDS - g.round;
    return { p, kind: 'time', done, need, left, danger: !later && need - done >= left };
  }
  return null;
}

/** Les promesses en cours dans le club, les plus menacées d'abord. */
export function promisesOf(g: Game): PromiseView[] {
  return userSquad(g)
    .map((p) => promiseView(g, p))
    .filter((v): v is PromiseView => v !== null)
    .sort((a, b) => Number(b.danger) - Number(a.danger) || a.left - (a.need - a.done) - (b.left - (b.need - b.done)) || a.p.id - b.p.id);
}

function keep(g: Game, p: Player, what: string): string {
  p.morale = toGauge(moraleOf(p) + KEPT_MORALE);
  if (cadresOf(g).some((c) => c.p.id === p.id)) shiftCohesion(g, KEPT_COHESION, `Promesse tenue envers ${playerName(p)}`);
  return `Promesse tenue : ${playerName(p)} ${what}. Il est ravi.`;
}

/**
 * Le club qui achète tout de suite un joueur trahi, à ce prix : un club autour de ta division qui peut payer le prix et
 * son salaire. Null si aucun ne le peut, s'il est prêté chez toi, ou si l'effectif est déjà au plus juste.
 */
export function brokenBuyer(g: Game, p: Player, price: number): number | null {
  if (p.loanIn || userSquad(g).length <= SQUAD_MIN) return null;
  const buyer = buyerNear(g, g.clubs[g.userClubId].division, makeRng(hashSeed(g.seed, g.season, g.round, p.id, 6767)), price, p);
  return buyer === ABROAD ? null : buyer;
}

function breakPromise(g: Game, p: Player, what: string): string {
  const cadre = cadresOf(g).some((c) => c.p.id === p.id);
  if (cadre) shiftCohesion(g, BROKEN_COHESION, `Promesse rompue envers ${playerName(p)}`);
  const upset = cadre ? ' Le vestiaire t’en veut.' : '';
  const price = Math.max(1, Math.round(valueOf(p) * BROKEN_SALE));
  const buyer = brokenBuyer(g, p, price);
  if (buyer !== null) {
    // Il exige son départ et l'obtient : même hors mercato, le club qui l'achète paie de sa caisse.
    g.cash = round1(g.cash + price);
    removePlayer(g, p.id);
    sellToAi(g, p, buyer, price);
    return `Promesse non tenue : ${playerName(p)} (${what}) exige son départ. ${g.clubs[buyer].name} l’achète ${fmtMoney(price)}.${upset}`;
  }
  // Personne ne peut l'acheter : il reste, et demande son transfert.
  p.morale = toGauge(moraleOf(p) + BROKEN_MORALE);
  p.wantsOut = true;
  p.betrayed = stamp(g);
  delete p.wantsTime;
  delete p.benched;
  return `Promesse non tenue : ${playerName(p)} (${what}) demande son transfert.${upset}`;
}

/**
 * Après un match de championnat du club : les promesses avancent. `starters` : ses titulaires. Un joueur blessé ou
 * suspendu qui n'a pas joué ne compte pas ce match-là (on ne pouvait pas l'aligner).
 */
export function promisesAfterMatch(g: Game, starters: Set<number>): string[] {
  const notes: string[] = [];
  // Les matchs de championnat qui restent après celui-ci.
  const after = ROUNDS - g.round - 1;
  for (const p of userSquad(g)) {
    const x = p.promiseXi;
    if (x) {
      const started = starters.has(p.id);
      if (started || !((p.out ?? 0) > 0 || (p.banned ?? 0) > 0)) x.log.push(started);
      const done = x.log.filter(Boolean).length;
      const left = x.games - x.log.length;
      if (done >= x.need) {
        delete p.promiseXi;
        notes.push(keep(g, p, `a été titulaire ${done} fois sur ${x.log.length}`));
      } else if (done + left < x.need) {
        delete p.promiseXi;
        notes.push(breakPromise(g, p, `titulaire ${done} fois sur ${x.log.length}, ${x.need} promises`));
      } else if (after === 0) {
        // La saison finit avant : blessé ou suspendu, il n'a pas pu jouer assez. La promesse tombe, sans rancune.
        delete p.promiseXi;
        notes.push(`Fin de saison : ta promesse de titularisation à ${playerName(p)} tombe d'elle-même (absent trop souvent).`);
      }
    }
    const t = p.promise;
    if (t && t.season === g.season) {
      if (p.apps >= t.apps) {
        delete p.promise;
        notes.push(keep(g, p, 'a eu son temps de jeu'));
      } else if (p.apps + after < t.apps) {
        delete p.promise;
        notes.push(breakPromise(g, p, `${p.apps} matchs sur ${t.apps} promis`));
      }
    }
  }
  return notes;
}
