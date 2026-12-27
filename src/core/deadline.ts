// Le dernier jour du mercato, comme à la télévision : la journée qui précède la fermeture d'une période de transferts
// (la 4e journée l'été, la 11e l'hiver) se joue heure par heure, de 9 h à 23 h 59. À chaque heure, l'horloge avance,
// les autres clubs officialisent des transferts (le fil « Officiel »), et une affaire tombe, qui ne dure pas :
// - 13 h, la bonne affaire : un club pressé de vendre brade un bon joueur (40 % sous sa valeur), jusqu'à 21 h ;
// - 17 h, l'offre panique : un club qui n'a pas trouvé son joueur surpaie l'un des tiens (+35 %), une heure seulement ;
// - 21 h, le prêt de la dernière heure : un grand espoir prêté jusqu'à la fin de la saison, jusqu'à minuit ;
// - 23 h 59, le coup de poker : un joueur bien au-dessus de ton niveau, à son prix, jusqu'à minuit.
// Rien n'oblige à le vivre : jouer le match ferme le mercato, et les affaires disparaissent avec le marché du jour.

import { ROUNDS, DIV_BASE, makePlayer } from './world';
import { aiTransfer } from './mercato';
import { tell } from './inbox';
import { clubLevel, userSquad } from './league';
import { ovr } from './ratings';
import { gauss, hashSeed, makeRng, pick, rint, rnd, weighted } from './rng';
import { loanFee, optionPrice, WINDOWS } from './transfers';
import type { DeadlineDay, Game, Listing, MercatoMove, Pos } from './types';
import { fmtMoney, SQUAD_MIN, valueOf } from './values';
import { canPayWage, spendable } from './mercato';
import { effect, fact, money, type Effect } from './effects';
import { marketWage } from './values';

const SALT = 4242;

/** Les heures de la journée, de l'ouverture à la dernière minute. */
export const DEADLINE_HOURS = ['9 h', '13 h', '17 h', '21 h', '23 h 59'] as const;
export const LAST_HOUR = DEADLINE_HOURS.length - 1;

export type DeadlineKind = NonNullable<Listing['deadline']>['kind'];
/** Ce qui tombe à chaque heure (rien à l'ouverture). */
export const DEADLINE_DROP: (DeadlineKind | 'offre' | null)[] = [null, 'affaire', 'offre', 'pret', 'poker'];
export const DEADLINE_LABEL: Record<DeadlineKind | 'offre', string> = {
  affaire: 'La bonne affaire',
  offre: 'L’offre panique',
  pret: 'Le prêt de la dernière heure',
  poker: 'Le coup de poker',
};
/** Le prix des affaires, par rapport à la valeur du joueur ; ce que l'offre panique paie en plus. */
export const BARGAIN = 0.6;
export const POKER = 1.05;
export const PANIC = 1.35;

/** Est-ce le dernier jour d'un mercato (la journée qui vient est la dernière de la période) ? */
export const isDeadlineDay = (g: Game): boolean => g.userClubId >= 0 && g.round < ROUNDS && WINDOWS.some((w) => w.to === g.round);

/** Le dernier jour en cours (null s'il n'a pas commencé, ou si ce n'est pas le jour). */
export function deadlineOf(g: Game): DeadlineDay | null {
  const d = g.deadline;
  return isDeadlineDay(g) && d && d.season === g.season && d.round === g.round ? d : null;
}

/** L'heure où l'on en est (0 si la journée n'a pas commencé). */
export const deadlineHour = (g: Game): number => deadlineOf(g)?.hour ?? 0;

/** Les affaires du jour encore sur le marché, avec leur place dans le marché. */
export const deadlineDeals = (g: Game): { l: Listing; index: number }[] =>
  g.market.map((l, index) => ({ l, index })).filter((x) => x.l.deadline !== undefined);

/** Le dernier jour attend-il encore quelque chose de toi : une heure à venir, ou une affaire encore sur la table ? */
export const deadlinePending = (g: Game): boolean => isDeadlineDay(g) && (deadlineHour(g) < LAST_HOUR || deadlineDeals(g).length > 0 || !!g.offer?.deadline);

/** L'heure où une affaire part, dite en clair. */
export const dealExpiry = (l: Listing): string => (l.deadline!.until >= LAST_HOUR ? 'Jusqu’à minuit' : `Part à ${DEADLINE_HOURS[l.deadline!.until + 1]}`);

/** Ce que vaut un joueur face à ton onze : son niveau, moins le niveau moyen de tes titulaires. */
const versusEleven = (g: Game, level: number): Effect[] => {
  const gap = Math.round(level - clubLevel(g, g.userClubId));
  return gap === 0 ? [] : [effect('face à ton onze', gap)];
};

/** Ce qu'une affaire du jour change, en chiffres (voir effects.ts) : son rabais, ce qu'elle coûte, ce qu'elle apporte. */
export function dealEffects(g: Game, l: Listing): { effects: Effect[]; note: string } {
  const p = l.player;
  if (l.deadline?.kind === 'pret' && l.loan)
    return { effects: [...versusEleven(g, ovr(p)), money('caisse', -l.loan.fee)], note: `Prêt jusqu’à la fin de la saison · potentiel ${p.pot}. ${dealExpiry(l)}.` };
  const cut = Math.round((l.price / Math.max(1, Math.round(valueOf(p))) - 1) * 100);
  return {
    effects: [...versusEleven(g, ovr(p)), ...(cut !== 0 ? [effect('prix', cut, '%', true)] : []), money('caisse', -l.price), money('salaires', marketWage(p), true)],
    note: `${dealExpiry(l)}.`,
  };
}

/** Ce que l'offre panique change, selon la réponse : vendre, ou refuser. */
export function offerEffects(g: Game): { sell: Effect[]; keep: Effect[] } | null {
  const o = g.offer;
  const p = o?.deadline ? g.players.find((x) => x.id === o.playerId) : undefined;
  if (!o || !p) return null;
  const over = Math.round((o.amount / Math.max(1, Math.round(valueOf(p))) - 1) * 100);
  return { sell: [money('caisse', o.amount), ...(over !== 0 ? [effect('prix', over, '%')] : []), fact('il part tout de suite', false)], keep: [fact('il reste au club', true)] };
}

/** Un joueur à vendre pour une affaire du jour : son niveau, par rapport à la division. */
function dealPlayer(g: Game, kind: DeadlineKind, seed: number): Listing {
  const rng = makeRng(seed);
  // Par rapport au onze du club (au moins le niveau de la division) : une affaire doit l'intéresser.
  const base = Math.max(DIV_BASE[g.clubs[g.userClubId].division], clubLevel(g, g.userClubId));
  const pos = pick(rng, ['D', 'M', 'M', 'A', 'A'] as Pos[]);
  if (kind === 'pret') {
    const p = makePlayer(rng, g.nextPlayerId++, -1, pos, base + 1 + gauss(rng) * 2, rint(rng, 19, 21));
    p.pot = Math.min(95, ovr(p) + rint(rng, 8, 14));
    return { player: p, price: Math.round(valueOf(p) * 1.2), loan: { fee: loanFee(p), option: optionPrice(p) }, deadline: { kind, until: LAST_HOUR } };
  }
  if (kind === 'poker') {
    const p = makePlayer(rng, g.nextPlayerId++, -1, pos, base + 7 + gauss(rng) * 2, rint(rng, 24, 28));
    return { player: p, price: Math.max(1, Math.round(valueOf(p) * POKER)), deadline: { kind, until: LAST_HOUR } };
  }
  const p = makePlayer(rng, g.nextPlayerId++, -1, pos, base + 2 + gauss(rng) * 2, rint(rng, 23, 29));
  return { player: p, price: Math.max(1, Math.round(valueOf(p) * BARGAIN)), deadline: { kind, until: 2 } };
}

/** L'offre panique : un club de ta division ou du dessus surpaie l'un de tes joueurs (ses cadres d'abord). */
function panicOffer(g: Game, seed: number): void {
  const rng = makeRng(seed);
  const mine = userSquad(g).filter((p) => !p.loanIn && !p.out);
  if (mine.length <= SQUAD_MIN) return;
  const target = mine[weighted(rng, mine.map((p) => Math.max(1, ovr(p) - 30) ** 2))];
  const div = g.clubs[g.userClubId].division;
  const amount = Math.round(valueOf(target) * PANIC);
  const bidders = g.clubs.filter((c) => c.id !== g.userClubId && c.division <= div && c.division >= div - 1 && spendable(g, c.id) >= amount && canPayWage(g, c, target));
  if (bidders.length === 0) return;
  const bidder = pick(rng, bidders);
  g.offer = { playerId: target.id, clubId: bidder.id, amount, countered: true, open: amount, limit: amount, deadline: true };
  tell(g, `Offre reçue : ${bidder.name}, aux abois, propose ${fmtMoney(amount)} pour ${target.first} ${target.last}. Une heure pour répondre.`);
}

/**
 * L'horloge avance d'une heure : les affaires de l'heure passée expirent, d'autres clubs officialisent un ou deux
 * transferts, et l'affaire de la nouvelle heure tombe. Rend faux si la journée est finie ou si ce n'est pas le jour.
 */
export function advanceDeadline(g: Game): boolean {
  if (!isDeadlineDay(g)) return false;
  const d = deadlineOf(g) ?? (g.deadline = { season: g.season, round: g.round, hour: 0, feed: [] });
  if (d.hour >= LAST_HOUR) return false;
  d.hour++;
  const seed = hashSeed(g.seed, g.season, g.round, d.hour, SALT);
  // Ce qui expire : les affaires dont l'heure est passée, l'offre panique.
  g.market = g.market.filter((l) => !l.deadline || l.deadline.until >= d.hour);
  if (g.offer?.deadline) g.offer = null;
  // Le fil « Officiel » : un ou deux transferts entre clubs de l'ordinateur.
  const rng = makeRng(seed + 1);
  const moves = 1 + (rnd(rng) < 0.6 ? 1 : 0);
  for (let i = 0; i < moves; i++) {
    const before = g.mercato.length;
    const last = g.mercato[g.mercato.length - 1];
    if (aiTransfer(g, rng)) {
      const m: MercatoMove | undefined = g.mercato[g.mercato.length - 1];
      if (m && (g.mercato.length > before || m !== last)) d.feed.push({ ...m });
    }
  }
  // L'affaire de l'heure.
  const drop = DEADLINE_DROP[d.hour];
  if (drop === 'offre') panicOffer(g, seed + 2);
  else if (drop) g.market.push(dealPlayer(g, drop, seed + 3));
  return true;
}
