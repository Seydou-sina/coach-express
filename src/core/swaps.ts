// Les échanges : tu proposes un de tes joueurs (avec ou sans argent) contre un joueur d'un club du pays.
// Le club fait ses comptes : ce qu'il demande pour son joueur, ce que vaut le tien pour lui, et le complément d'argent.
// Tu peux aussi garder un pourcentage à la revente sur le joueur qui part : le club l'estime alors un peu moins.

import { signOn } from './contracts';
import { removePlayer, valueOf } from './economy';
import { tell } from './inbox';
import { logMove, SELL_ON_DISCOUNT, SELL_ON_PCT, spendable, strip } from './mercato';
import { ovr } from './ratings';
import { isWindowOpen, windowText } from './transfers';
import type { Game, Player } from './types';
import { DIVISIONS } from './world';

/** Un club ne lâche son joueur que s'il y gagne : il demande 10 % de plus que sa valeur. */
export const SWAP_MARGIN = 1.1;
/** Pour l'un de ses 3 meilleurs joueurs, il demande 25 % de plus encore. */
export const KEY_PREMIUM = 0.25;
/** Un joueur qui ne jouerait pas chez lui ne l'intéresse qu'à 60 % de sa valeur. */
export const BENCH_FACTOR = 0.6;
/** Un joueur de 31 ans ou plus ne vaut plus que 70 % pour lui. */
export const VETERAN_FACTOR = 0.7;
/** Quand ton joueur vaut plus que le sien, le club ne te paie que 80 % de la différence. */
export const SURPLUS_SHARE = 0.8;

const clubOk = (g: Game, clubId: number): boolean => {
  const c = g.clubs[clubId];
  return !!c && clubId !== g.userClubId && c.division < DIVISIONS;
};

/** Les joueurs d'un club du pays que tu peux demander en échange (pas les joueurs prêtés). */
export const swapTargets = (g: Game, clubId: number): Player[] =>
  clubOk(g, clubId) ? g.players.filter((p) => p.clubId === clubId && !p.loanOut && !p.loanIn).sort((a, b) => ovr(b) - ovr(a)) : [];

/** L'un des 3 meilleurs joueurs de son club. */
export function isKeyPlayer(g: Game, p: Player): boolean {
  return swapTargets(g, p.clubId).slice(0, 3).some((x) => x.id === p.id);
}

/** Ce que le club demande pour son joueur. */
export const askValue = (g: Game, theirs: Player): number => Math.round(valueOf(theirs) * (SWAP_MARGIN + (isKeyPlayer(g, theirs) ? KEY_PREMIUM : 0)));

/** Ton joueur jouerait-il chez lui ? (au moins aussi bon que son 14e joueur, sans celui qui part) */
export function wouldPlay(g: Game, mine: Player, theirs: Player): boolean {
  const squad = swapTargets(g, theirs.clubId).filter((p) => p.id !== theirs.id);
  const bar = squad[Math.min(13, squad.length - 1)];
  return !bar || ovr(mine) >= ovr(bar);
}

/** Ce que vaut ton joueur pour le club (moins s'il ne jouerait pas, s'il est vétéran, ou si tu gardes un pourcentage). */
export function offerValue(g: Game, mine: Player, theirs: Player, sellOn = false): number {
  let v = valueOf(mine);
  if (!wouldPlay(g, mine, theirs)) v *= BENCH_FACTOR;
  if (mine.age >= 31) v *= VETERAN_FACTOR;
  if (sellOn) v *= 1 - SELL_ON_DISCOUNT;
  return Math.round(v);
}

export interface SwapTerms {
  /** Le complément : positif, tu paies ; négatif, le club te paie. */
  cash: number;
  /** Pourquoi l'échange est impossible (null s'il est possible). */
  refusal: string | null;
}

/** Les conditions du club pour échanger son joueur contre le tien. */
export function swapTerms(g: Game, theirId: number, myId: number, sellOn = false): SwapTerms {
  const theirs = g.players.find((p) => p.id === theirId);
  const mine = g.players.find((p) => p.id === myId && p.clubId === g.userClubId);
  if (!theirs || !clubOk(g, theirs.clubId) || theirs.loanOut || theirs.loanIn) return { cash: 0, refusal: "Ce joueur n'est pas disponible pour un échange." };
  if (!mine) return { cash: 0, refusal: 'Choisis un de tes joueurs.' };
  if (mine.loanIn || mine.loanOut) return { cash: 0, refusal: 'Un joueur prêté ne peut pas être échangé.' };
  if (!isWindowOpen(g)) return { cash: 0, refusal: `${windowText(g)}. Les échanges se font pendant le mercato.` };
  const gap = askValue(g, theirs) - offerValue(g, mine, theirs, sellOn);
  if (gap > 0) {
    const cash = Math.ceil(gap);
    return { cash, refusal: g.cash < cash ? `Le club demande ${cash} k€ en plus : ta caisse ne suffit pas.` : null };
  }
  // Ton joueur vaut plus : le club paie une partie de la différence, dans la limite de ce qu'il peut dépenser.
  const paid = Math.floor(Math.min(-gap * SURPLUS_SHARE, spendable(g, theirs.clubId)));
  return { cash: paid > 0 ? -paid : 0, refusal: null };
}

/** Conclut l'échange aux conditions du club. Renvoie false si c'est impossible. */
export function proposeSwap(g: Game, theirId: number, myId: number, sellOn = false): boolean {
  const terms = swapTerms(g, theirId, myId, sellOn);
  if (terms.refusal) return false;
  const theirs = g.players.find((p) => p.id === theirId)!;
  const mine = g.players.find((p) => p.id === myId)!;
  const club = g.clubs[theirs.clubId];
  g.cash = Math.round((g.cash - terms.cash) * 10) / 10;
  if (club.cash !== undefined) club.cash = Math.round((club.cash + terms.cash) * 10) / 10;
  if (sellOn) mine.sellOn = { clubId: g.userClubId, pct: SELL_ON_PCT };
  logMove(g, mine, g.userClubId, club.id, Math.max(0, -terms.cash), { ex: true, swap: true });
  logMove(g, theirs, club.id, g.userClubId, Math.max(0, terms.cash), { swap: true });
  removePlayer(g, mine.id);
  g.players = g.players.filter((p) => p.id !== theirs.id);
  g.players.push({ ...strip(mine), clubId: club.id });
  g.players.push(signOn({ ...strip(theirs), clubId: g.userClubId }));
  club.lineup = [];
  const money = terms.cash > 0 ? ` (tu ajoutes ${terms.cash} k€)` : terms.cash < 0 ? ` (${club.name} ajoute ${-terms.cash} k€)` : '';
  tell(g, `Échange conclu avec ${club.name} : ${theirs.first} ${theirs.last} arrive, ${mine.first} ${mine.last} part${money}.`);
  return true;
}
