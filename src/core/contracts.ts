// Les contrats des joueurs du club : une durée en saisons et un salaire fixé à la signature.
// En dernière année, il faut prolonger le joueur (il dit ce qu'il demande et pourquoi), sinon il part libre en fin de saison.

import { removePlayer } from './economy';
import { marketWage, SQUAD_MIN, valueOf } from './values';
import { round1 } from './util';
import { ovr } from './ratings';
import { hashSeed, makeRng, rint, rnd } from './rng';
import type { Game, Player } from './types';
import { FREE, logMove, releaseToFree } from './mercato';
import { makePromise } from './morale';
import { FAMOUS_REP, reputation, reputationWord } from './coach';
import { agentFee, agentOf, AGENT_STYLE } from './agents';
import { userSquad } from './league';

/** Durée d'un contrat signé avec un joueur acheté, un jeune du centre, une recrue du scout. */
export const NEW_CONTRACT = 3;
/** Une pépite repérée par le scout signe pour plus longtemps. */
export const PROMISE_CONTRACT = 4;
/** Promettre du temps de jeu fait baisser la demande de salaire de 10 %. */
export const PROMISE_DISCOUNT = 0.9;
/** On peut discuter d'une prolongation quand il reste 2 saisons ou moins. */
export const RENEW_FROM = 2;

/** Note moyenne de la saison, à un chiffre après la virgule ; null sans match joué. */
export const seasonRating = (p: Player): number | null => (p.rn ? Math.round(((p.rsum ?? 0) / p.rn) * 10) / 10 : null);


/** Le joueur rejoint le club : salaire du marché, contrat de quelques saisons. */
export function signOn(p: Player, years = NEW_CONTRACT): Player {
  const out = { ...p, wage: marketWage(p), contract: years };
  delete out.talks;
  return out;
}

/** Contrats de départ de l'effectif d'un club que le joueur prend en main : de 1 à 4 saisons. */
export function initContracts(g: Game): void {
  const rng = makeRng(hashSeed(g.seed, g.userClubId, g.season, 3131));
  for (const p of userSquad(g)) {
    p.contract = p.age >= 31 ? rint(rng, 1, 2) : rint(rng, 1, 4);
    p.wage = marketWage(p);
    delete p.talks;
  }
}

/** Un joueur arrivé sans contrat (jeune qui remplace un retraité, vieille sauvegarde) en reçoit un. */
export function fillContracts(g: Game): void {
  for (const p of userSquad(g)) {
    if (p.contract === undefined) p.contract = NEW_CONTRACT;
    if (p.wage === undefined) p.wage = marketWage(p);
  }
}

/** La saison à la fin de laquelle le contrat se termine. */
export const contractEnd = (g: Game, p: Player): number => g.season + Math.max(1, p.contract ?? 1) - 1;
export const canRenew = (p: Player): boolean => !p.loanIn && (p.contract ?? 0) >= 1 && (p.contract ?? 0) <= RENEW_FROM;
/** Joueurs du club en dernière année de contrat. */
export const expiring = (g: Game): Player[] => userSquad(g).filter((p) => (p.contract ?? 0) === 1 && !p.loanIn);

/** À la trêve : les joueurs en fin de contrat, à prolonger avant la fin de la saison. */
export function contractsReminder(g: Game): string | null {
  const list = expiring(g);
  if (list.length === 0) return null;
  const names = list.slice(0, 4).map((p) => p.last).join(', ') + (list.length > 4 ? `, et ${list.length - 4} autre${list.length > 5 ? 's' : ''}` : '');
  const n = list.length;
  return `Contrats : ${n} joueur${n > 1 ? 's' : ''} en fin de contrat (${names}). Prolonge${n > 1 ? '-les' : '-le'} avant la fin de la saison, sinon ${n > 1 ? 'ils partiront' : 'il partira'} libre${n > 1 ? 's' : ''}.`;
}
/** Durée maximale d'une prolongation, selon l'âge. */
export const maxYears = (p: Player): number => (p.age >= 31 ? 1 : p.age >= 29 ? 2 : 4);

const snubs = (g: Game, p: Player): number => (p.talks && p.talks.season === g.season ? p.talks.snub : 0);
/** Après une offre refusée, il faut attendre la journée suivante pour en refaire une. */
export const canHaggle = (g: Game, p: Player): boolean => !(p.talks && p.talks.season === g.season && p.talks.round === g.round);

export interface Demand {
  /** Salaire demandé par journée. */
  wage: number;
  /** Ce qui fait monter ou baisser sa demande, en clair. */
  reasons: { text: string; up: boolean }[];
  /** Chance qu'il accepte une offre 15 % plus basse. */
  haggle: number;
  /** Son agent, un carriériste, veut une clause libératoire : sans elle, la demande monte de 10 % (voir `askOf`). */
  clauseWanted?: boolean;
}

/** Ce que demande le joueur pour prolonger, et pourquoi. */
export function demandOf(g: Game, p: Player): Demand {
  const reasons: Demand['reasons'] = [];
  let f = 1;
  let haggle = 0.5;
  const o = ovr(p);
  const share = p.apps / Math.max(1, g.round);
  if (p.age <= 23 && p.pot - o >= 6) {
    f += 0.15;
    reasons.push({ text: 'Il se sait promis à un bel avenir', up: true });
  }
  if (p.goals >= 8) {
    f += 0.15;
    reasons.push({ text: `${p.goals} buts cette saison`, up: true });
  }
  if (g.round >= 6 && share < 0.3 && p.age >= 20) {
    f += 0.25;
    haggle -= 0.2;
    reasons.push({ text: 'Il joue peu et veut du temps de jeu', up: true });
  } else if (g.round >= 6 && share >= 0.7) {
    f -= 0.05;
    haggle += 0.15;
    reasons.push({ text: 'Titulaire, il se sent bien au club', up: false });
  }
  const avg = seasonRating(p);
  if (avg !== null && (p.rn ?? 0) >= 6 && avg >= 7.2) {
    f += 0.1;
    reasons.push({ text: `Excellente saison (note moyenne ${avg.toLocaleString('fr-FR')})`, up: true });
  } else if (avg !== null && (p.rn ?? 0) >= 6 && avg <= 5.8) {
    f -= 0.1;
    haggle += 0.1;
    reasons.push({ text: `Saison difficile (note moyenne ${avg.toLocaleString('fr-FR')})`, up: false });
  }
  if (p.age >= 31) {
    f -= 0.15;
    haggle += 0.1;
    reasons.push({ text: 'En fin de carrière, il veut surtout rester', up: false });
  }
  if (reputation(g) >= FAMOUS_REP) {
    f -= 0.05;
    haggle += 0.1;
    reasons.push({ text: `Il rêve de jouer pour un entraîneur ${reputationWord(reputation(g))}`, up: false });
  }
  if (g.fans >= 70) {
    f -= 0.05;
    reasons.push({ text: "Il aime l'ambiance du stade", up: false });
  }
  // Son agent (voir agents.ts) : un requin pousse la demande et discute peu, un conciliant discute volontiers, un
  // carriériste veut une clause libératoire ; sans agent, la famille discute volontiers elle aussi.
  const agent = agentOf(p);
  const style = AGENT_STYLE[agent.style];
  let clauseWanted = false;
  if (agent.style === 'requin') {
    f += style.wage;
    reasons.push({ text: `Son agent (${agent.name}, profil requin) pousse la demande et discute peu`, up: true });
  } else if (agent.style === 'conciliant') {
    reasons.push({ text: `Son agent (${agent.name}, profil conciliant) discute volontiers`, up: false });
  } else if (agent.style === 'carrieriste') {
    clauseWanted = true;
    reasons.push({ text: `Son agent (${agent.name}, profil carriériste) veut une clause libératoire : sans elle, +10 %`, up: true });
  } else if (agent.style === 'famille') {
    reasons.push({ text: 'Pas encore d’agent : sa famille le conseille, sans commission', up: false });
  }
  haggle += style.haggle;
  const snub = snubs(g, p);
  if (snub > 0) {
    f += 0.1 * snub;
    haggle -= 0.15 * snub;
    reasons.push({ text: 'Vexé par ta dernière offre', up: true });
  }
  // Un joueur ne baisse pas son salaire, sauf un vétéran (jusqu'à 20 %).
  const floor = (p.wage ?? 0) * (p.age >= 31 ? 0.8 : 1);
  return { wage: round1(Math.max(marketWage(p) * f, floor)), reasons, haggle: Math.max(0.05, Math.min(0.9, haggle)), ...(clauseWanted ? { clauseWanted } : {}) };
}

export type RenewResult = 'signed' | 'refused' | 'impossible';

// ---------- Primes et clause libératoire ----------

export type BonusKind = 'but' | 'cleansheet' | 'victoire';
export const BONUS_LABEL: Record<BonusKind, string> = {
  but: 'par but marqué',
  cleansheet: 'par match sans but encaissé',
  victoire: 'par victoire',
};
/** Une prime fait baisser le salaire fixe de 15 % ; elle vaut 40 % du salaire par but ou match sans but encaissé, 30 % par victoire. */
export const BONUS_DISCOUNT = 0.85;
export const bonusAmount = (wage: number, kind: BonusKind): number => round1(wage * (kind === 'victoire' ? 0.3 : 0.4));
/** Les primes qui ont un sens à chaque poste. */
export const bonusKinds = (p: Player): BonusKind[] => (p.pos === 'G' || p.pos === 'D' ? ['cleansheet', 'victoire'] : ['but', 'victoire']);
/** Une clause libératoire : à 2 fois la valeur, il demande 4 % de moins ; à 1,5 fois, 8 % de moins. */
export const CLAUSES = [
  { factor: 2, discount: 0.96, label: '2 fois sa valeur' },
  { factor: 1.5, discount: 0.92, label: '1,5 fois sa valeur' },
] as const;

export interface RenewOptions {
  /** Promettre du temps de jeu (−10 % sur la demande). */
  promise?: boolean;
  /** Une prime au contrat (−15 % sur le salaire fixe). */
  bonus?: BonusKind;
  /** Une clause libératoire (indice dans CLAUSES). */
  clause?: number;
}

/** Le salaire fixe demandé avec ces options. */
export function wageWith(base: number, o: RenewOptions): number {
  let w = base;
  if (o.promise) w *= PROMISE_DISCOUNT;
  if (o.bonus) w *= BONUS_DISCOUNT;
  if (o.clause !== undefined && CLAUSES[o.clause]) w *= CLAUSES[o.clause].discount;
  return round1(w);
}

/** Le salaire fixe demandé avec ces options, la clause qu'exige un agent carriériste comprise. */
export function askOf(d: Demand, o: RenewOptions = {}): number {
  const w = wageWith(d.wage, o);
  return d.clauseWanted && (o.clause === undefined || !CLAUSES[o.clause]) ? round1(w * 1.1) : w;
}

/**
 * Prolonge un joueur de `years` saisons après celle-ci. `accept` : au salaire demandé ;
 * `haggle` : 15 % de moins, qu'il peut refuser (il est alors vexé et demande plus).
 */
export function renew(g: Game, playerId: number, years: number, mode: 'accept' | 'haggle', options: RenewOptions | boolean = {}): RenewResult {
  const o: RenewOptions = typeof options === 'boolean' ? { promise: options } : options;
  const promise = !!o.promise;
  const p = userSquad(g).find((x) => x.id === playerId);
  if (!p || !canRenew(p) || years < 1 || years > maxYears(p)) return 'impossible';
  if (mode === 'haggle' && !canHaggle(g, p)) return 'impossible';
  const d = demandOf(g, p);
  // Promesse, prime et clause font baisser le salaire fixe demandé (un agent carriériste veut la clause).
  d.wage = askOf(d, o);
  if (mode === 'haggle') {
    const rng = makeRng(hashSeed(g.seed, g.season, g.round, p.id, 777));
    if (rnd(rng) >= d.haggle) {
      p.talks = { season: g.season, round: g.round, snub: snubs(g, p) + 1 };
      p.morale = Math.max(0, (p.morale ?? 60) - 10);
      return 'refused';
    }
  }
  p.wage = mode === 'haggle' ? round1(d.wage * 0.85) : d.wage;
  p.contract = p.contract! + years;
  delete p.talks;
  // La commission de son agent, payée à la signature.
  const fee = agentFee(p, p.wage);
  if (fee > 0) g.cash = round1(g.cash - fee);
  if (promise) makePromise(g, p);
  if (o.bonus && bonusKinds(p).includes(o.bonus)) p.bonus = { kind: o.bonus, amount: bonusAmount(p.wage, o.bonus) };
  else delete p.bonus;
  if (o.clause !== undefined && CLAUSES[o.clause]) p.clause = Math.round(valueOf({ ...p, contract: 3 }) * CLAUSES[o.clause].factor);
  else delete p.clause;
  return 'signed';
}

/**
 * Fin de saison : chaque contrat perd une saison ; les joueurs arrivés au bout partent libres.
 * Si l'effectif tombait sous le minimum, la direction prolonge d'office les meilleurs d'un an, à leur demande.
 */
export function endContracts(g: Game): string[] {
  if (g.userClubId < 0) return [];
  const leaving = userSquad(g)
    .filter((p) => (p.contract ?? 1) <= 1 && !p.loanIn)
    .sort((a, b) => ovr(b) - ovr(a));
  const keep = Math.max(0, SQUAD_MIN - (userSquad(g).length - leaving.length));
  const kept = leaving.slice(0, keep);
  for (const p of kept) {
    p.wage = demandOf(g, p).wage;
    p.contract = 2;
  }
  const gone = leaving.slice(keep);
  for (const p of gone) {
    logMove(g, p, g.userClubId, FREE, 0, { ex: true });
    removePlayer(g, p.id);
    releaseToFree(g, p, g.userClubId);
  }
  for (const p of userSquad(g)) {
    p.contract = (p.contract ?? NEW_CONTRACT) - 1;
    delete p.talks;
  }
  const notes: string[] = [];
  if (gone.length > 0) {
    notes.push(`Fin de contrat : ${gone.map((p) => `${p.first} ${p.last}`).join(', ')} ${gone.length > 1 ? 'quittent' : 'quitte'} le club libre${gone.length > 1 ? 's' : ''}.`);
  }
  if (kept.length > 0) {
    notes.push(`Pour garder ${SQUAD_MIN} joueurs, la direction a prolongé d'un an ${kept.map((p) => p.last).join(', ')}.`);
  }
  return notes;
}
