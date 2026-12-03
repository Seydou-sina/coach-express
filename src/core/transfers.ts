// Les transferts « comme en vrai » : deux périodes de mercato (été et hiver), les prêts dans les deux sens
// (avec option d'achat pour un joueur emprunté), et le paiement d'un achat en plusieurs fois.

import { NEW_CONTRACT } from './contracts';
import { removePlayer } from './economy';
import { marketWage, SQUAD_MAX, SQUAD_MIN, valueOf } from './values';
import { round1 } from './util';
import { budgetRefusal } from './finances';
import { tell } from './inbox';
import { logMove, releaseToFree } from './mercato';
import { autoLineup, levelAt, ovr, slotsOf } from './ratings';
import { gauss, hashSeed, makeRng, rint } from './rng';
import type { Game, Player } from './types';
import { DIVISIONS, makePlayer, ROUNDS } from './world';
import { leagueName } from './countries';
import { userSquad } from './league';

// ---------- Les périodes de transfert ----------

/** Le mercato d'été couvre les journées 1 à 4, celui d'hiver les journées 9 à 11 (autour de la trêve). */
export const WINDOWS = [
  { from: 0, to: 3, name: "d'été" },
  { from: 8, to: 10, name: "d'hiver" },
] as const;

export const isOpenAt = (round: number): boolean => round >= ROUNDS || WINDOWS.some((w) => round >= w.from && round <= w.to);
/** Le mercato est-il ouvert pour la journée qui vient ? */
export const isWindowOpen = (g: Game): boolean => isOpenAt(g.round);

export function windowText(g: Game): string {
  const w = WINDOWS.find((x) => g.round >= x.from && g.round <= x.to);
  if (w) return `Mercato ${w.name} ouvert jusqu'à la journée ${w.to + 1}`;
  if (g.round >= ROUNDS) return 'Mercato ouvert';
  const next = WINDOWS.find((x) => x.from > g.round);
  return next ? `Mercato fermé : réouverture à la journée ${next.from + 1}` : 'Mercato fermé : réouverture la saison prochaine';
}

export const CLOSED = 'Le mercato est fermé : achats, ventes et prêts attendent sa réouverture.';

// ---------- Prêter un de tes joueurs ----------


/** Un club qui ferait jouer ton joueur : il serait titulaire, dans ta division ou en dessous (la plus haute possible). */
export function loanDestination(g: Game, p: Player): number | null {
  const myDiv = g.clubs[g.userClubId].division;
  const fits = g.clubs
    .filter((c) => c.id !== g.userClubId && c.division < DIVISIONS && c.division >= myDiv)
    .filter((c) => {
      const squad = g.players.filter((x) => x.clubId === c.id && !x.loanOut);
      const slots = slotsOf(c.tactic.formation);
      const byId = new Map(squad.map((x) => [x.id, x]));
      const weakest = autoLineup(squad, c.tactic.formation)
        .map((id, i) => ({ q: byId.get(id), s: slots[i] }))
        .filter((x) => x.q && x.s === p.pos)
        .map((x) => levelAt(x.q!, x.s));
      return weakest.length > 0 && Math.min(...weakest) < ovr(p);
    })
    .sort((a, b) => a.division - b.division || a.id - b.id);
  return fits[0]?.id ?? null;
}

export type LendRefusal = 'closed' | 'squad' | 'age' | 'nobody' | null;
export function lendRefusal(g: Game, p: Player): LendRefusal {
  if (!isWindowOpen(g)) return 'closed';
  if (userSquad(g).length <= SQUAD_MIN) return 'squad';
  if (p.age > 30 || p.loanIn) return 'age';
  if (loanDestination(g, p) === null) return 'nobody';
  return null;
}

/** Prête un joueur jusqu'à la fin de la saison : il joue ailleurs (et y progresse), son salaire est payé par l'autre club. */
export function lendPlayer(g: Game, playerId: number): boolean {
  const p = userSquad(g).find((x) => x.id === playerId);
  if (!p || lendRefusal(g, p)) return false;
  const dest = loanDestination(g, p)!;
  const club = g.clubs[g.userClubId];
  if (club.lineup.includes(p.id)) club.lineup = [];
  if (g.offer?.playerId === p.id) g.offer = null;
  logMove(g, p, g.userClubId, dest, 0, { ex: true, loan: true });
  // Le club d'accueil libère son joueur le plus faible au même poste : il garde 18 joueurs.
  const squad = g.players.filter((x) => x.clubId === dest && !x.loanOut && x.pos === p.pos).sort((a, b) => ovr(a) - ovr(b));
  if (squad[0]) releaseToFree(g, squad[0], dest);
  p.clubId = dest;
  p.loanOut = { owner: g.userClubId, season: g.season };
  p.morale = Math.min(100, (p.morale ?? 60) + 8);
  g.clubs[dest].lineup = [];
  tell(g, `${p.first} ${p.last} est prêté à ${g.clubs[dest].name} (${leagueName(g, g.clubs[dest].division)}) jusqu'à la fin de la saison.`);
  return true;
}

/** Les joueurs prêtés (par toi) et ceux que tu as empruntés. */
export const loanedOut = (g: Game): Player[] => g.players.filter((p) => p.loanOut && p.loanOut.owner === g.userClubId);
export const loanedIn = (g: Game): Player[] => userSquad(g).filter((p) => p.loanIn);

// ---------- Emprunter un joueur, avec option d'achat ----------

export const loanFee = (p: Player): number => Math.max(1, Math.round(valueOf(p) * 0.15));
export const optionPrice = (p: Player): number => Math.max(1, Math.round(valueOf(p) * 0.9));

export type BorrowRefusal = 'closed' | 'cash' | 'full' | 'budget' | null;
export function borrowRefusal(g: Game, index: number): BorrowRefusal {
  const l = g.market[index];
  if (!isWindowOpen(g)) return 'closed';
  if (userSquad(g).length >= SQUAD_MAX) return 'full';
  if (!l?.loan || g.cash < l.loan.fee) return 'cash';
  if (budgetRefusal(g, marketWage(l.player))) return 'budget';
  return null;
}

/** Emprunte un joueur du marché jusqu'à la fin de la saison, contre une indemnité ; son salaire est à ta charge. */
export function borrowListing(g: Game, index: number): boolean {
  const l = g.market[index];
  if (!l?.loan || borrowRefusal(g, index)) return false;
  g.cash = round1(g.cash - l.loan.fee);
  const p: Player = { ...l.player, clubId: g.userClubId, contract: 1, wage: marketWage(l.player), loanIn: { season: g.season, option: l.loan.option } };
  g.players.push(p);
  g.market.splice(index, 1);
  logMove(g, p, -2, g.userClubId, l.loan.fee, { loan: true });
  return true;
}

/** Lève l'option d'achat : le joueur reste, avec un vrai contrat. Possible à tout moment de la saison. */
export function exerciseOption(g: Game, playerId: number): boolean {
  const p = loanedIn(g).find((x) => x.id === playerId);
  if (!p?.loanIn || g.cash < p.loanIn.option) return false;
  g.cash = round1(g.cash - p.loanIn.option);
  tell(g, `Option levée : ${p.first} ${p.last} signe pour ${NEW_CONTRACT} saisons (${p.loanIn.option} k€).`);
  delete p.loanIn;
  p.contract = NEW_CONTRACT;
  p.wage = marketWage(p);
  return true;
}

/**
 * Fin de saison : les joueurs prêtés reviennent (le club d'accueil fait monter un jeune à leur place),
 * et les joueurs empruntés sans option levée repartent.
 */
export function endLoans(g: Game): string[] {
  const notes: string[] = [];
  const rng = makeRng(hashSeed(g.seed, g.season, 7171));
  for (const p of g.players.filter((x) => x.loanOut)) {
    const host = p.clubId;
    const owner = p.loanOut!.owner;
    delete p.loanOut;
    p.clubId = owner;
    if (g.clubs[host]?.lineup.includes(p.id)) g.clubs[host].lineup = [];
    const squad = g.players.filter((x) => x.clubId === host);
    const level = squad.reduce((s, x) => s + ovr(x), 0) / Math.max(1, squad.length) - 2;
    g.players.push(makePlayer(rng, g.nextPlayerId++, host, p.pos, level + 4 + gauss(rng) * 3, rint(rng, 18, 21)));
    if (owner === g.userClubId) notes.push(`${p.first} ${p.last} revient de son prêt à ${g.clubs[host].name} (${p.apps} matchs, ${p.goals} buts).`);
  }
  for (const p of loanedIn(g)) {
    removePlayer(g, p.id);
    notes.push(`Fin du prêt : ${p.first} ${p.last} repart (option d'achat non levée).`);
  }
  return notes;
}

// ---------- Payer en plusieurs fois ----------

/** Un achat en plusieurs fois : 40 % tout de suite, le reste (+5 %) sur 9 journées. */
export const SPLIT_NOW = 0.4;
export const SPLIT_ROUNDS = 9;
export const splitPlan = (price: number): { now: number; perRound: number; total: number } => {
  const now = round1(price * SPLIT_NOW);
  const rest = round1(price * (1 - SPLIT_NOW) * 1.05);
  return { now, perRound: round1(rest / SPLIT_ROUNDS), total: round1(now + rest) };
};

/** L'échéance de la journée pour les achats en plusieurs fois. */
export function debtPayments(g: Game): number {
  let paid = 0;
  for (const d of g.debts ?? []) {
    const pay = d.left <= 1 ? d.due : Math.min(d.perRound, d.due);
    d.due = round1(d.due - pay);
    d.left--;
    paid += pay;
  }
  g.debts = (g.debts ?? []).filter((d) => d.left > 0 && d.due > 0);
  if (g.debts.length === 0) delete g.debts;
  return round1(paid);
}
