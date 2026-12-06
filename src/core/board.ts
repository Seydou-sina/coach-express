// La direction : sa confiance envers l'entraîneur (0 à 100), qui bouge avec les résultats et les objectifs.
// Trop basse en fin de saison, l'entraîneur est remercié et doit reprendre un club plus modeste.
// Une fois par saison, on peut lui demander un coup de pouce (budget de transferts, budget de salaires, agrandissement du
// stade).

import { MAX_LEVEL, scale, upgradeCost } from './values';
import { round1 } from './util';
import { budgetFixed, fixWageBudget, wageBudget } from './finances';
import { tell } from './inbox';
import { objectiveStatus } from './objectives';
import type { Game, SeasonSummary } from './types';
import { startWorks } from './stadium';
import { accountsDelta, fireBelowOf, resetOwner, ultimatumOf } from './owner';
import { toGauge } from './util';

export const TRUST_START = 60;
/** Sous ce seuil en fin de saison, l'entraîneur est licencié (avec les sociétaires ; un propriétaire a le sien, voir owner.ts). */
export const FIRE_BELOW = 25;
/** Sous ce seuil à la trêve, la direction pose un ultimatum (idem). */
export const ULTIMATUM = 35;
export { fireBelowOf, ultimatumOf };

export const trustOf = (g: Game): number => g.board?.trust ?? TRUST_START;
const board = (g: Game) => (g.board ??= { trust: TRUST_START });

export function boardMood(trust: number): { word: string; cls: string } {
  if (trust >= 80) return { word: 'confiance totale', cls: 'money-good' };
  if (trust >= 60) return { word: 'sereine', cls: 'money-good' };
  if (trust >= 40) return { word: 'attentive', cls: '' };
  if (trust >= FIRE_BELOW) return { word: 'inquiète', cls: 'money-bad' };
  return { word: 'sur la sellette', cls: 'money-bad' };
}

/** Après chaque match de championnat : le résultat, et la place par rapport à l'objectif. */
export function boardAfterMatch(g: Game, result: 'win' | 'draw' | 'loss', derby: boolean, position: number): string[] {
  if (g.userClubId < 0) return [];
  const b = board(g);
  const before = b.trust;
  let delta = result === 'win' ? 2 : result === 'loss' ? -2 : 0;
  if (derby) delta += result === 'win' ? 1 : result === 'loss' ? -1 : 0;
  const target = g.objectives.find((o) => o.id === 'league')?.target;
  if (target && g.round >= 6) delta += position <= target ? 0.5 : position > target + 2 ? -1 : 0;
  b.trust = toGauge(b.trust + delta);
  const notes: string[] = [];
  if (before >= ultimatumOf(g) && b.trust < ultimatumOf(g)) notes.push(`La direction s'inquiète : sa confiance tombe à ${b.trust}/100.`);
  return notes;
}

/** Ce que la fin de saison change à la confiance : objectifs atteints ou manqués, montée, titre, descente. */
export function seasonTrustDelta(g: Game, outcome: SeasonSummary['outcome']): number {
  let d = 0;
  for (const o of g.objectives) {
    const st = objectiveStatus(g, o).state;
    d += st === 'ok' ? 8 : st === 'ko' ? -6 : 0;
  }
  // Une descente coûte cher… sauf pour un club tout juste monté : la direction savait que ce serait dur.
  const last = g.history[g.history.length - 1];
  const name = g.clubs[g.userClubId].name;
  const justUp = !!last && (last.club ?? name) === name && (last.outcome === 'promu' || (last.outcome === 'champion' && last.division > 0));
  d += outcome === 'champion' ? 12 : outcome === 'promu' ? 8 : outcome === 'relegue' ? (justUp ? -12 : -25) : 0;
  // Un fonds d'investissement regarde aussi si la caisse a grossi.
  d += accountsDelta(g);
  return d;
}

/** Le verdict de fin de saison : la confiance après le bilan, et le licenciement éventuel. */
export function boardVerdict(g: Game, outcome: SeasonSummary['outcome']): { trust: number; fired: boolean } {
  const trust = toGauge(trustOf(g) + seasonTrustDelta(g, outcome));
  return { trust, fired: trust < fireBelowOf(g) };
}

/**
 * La saison suivante, la direction repart d'une confiance plus mesurée : elle attend de nouveaux résultats.
 * Elle garde 60 % de l'écart avec la normale (une confiance de 100 devient 84, une confiance de 30 devient 42).
 */
export const nextSeasonTrust = (trust: number): number => toGauge(TRUST_START + (trust - TRUST_START) * 0.6);

/** À la trêve : un ultimatum si la confiance est basse. */
export function winterWarning(g: Game): string | null {
  return trustOf(g) < ultimatumOf(g)
    ? `Ultimatum de la direction : confiance ${trustOf(g)}/100. Sans redressement, tu seras remercié en fin de saison.`
    : null;
}

/** Nouveau club, nouvelle direction : la confiance repart de zéro. */
export function resetBoard(g: Game): void {
  g.board = { trust: TRUST_START };
  // Le président de l'ancien club ne convoque plus personne, et ce qu'on lui avait promis tombe.
  g.meeting = null;
  g.pledges = [];
  // Le propriétaire de l'ancien club reste là-bas.
  resetOwner(g);
}

// ---------- Les demandes à la direction (une par saison) ----------

export type BoardRequest = 'budget' | 'salaires' | 'stade';

export const canAsk = (g: Game): boolean => g.board?.asked !== g.season;
export const budgetGift = (g: Game): number => Math.round(15 * scale(g));
/** De combien la direction relève le budget de salaires : 10 % de plus, jusqu'à la fin de la saison. */
export const WAGE_RAISE = 0.1;
export const wageRaise = (g: Game): number => round1(Math.max(0.1, WAGE_RAISE * wageBudget(g)));
/** Confiance minimale pour que la direction accepte. */
export const REQUEST_TRUST: Record<BoardRequest, number> = { budget: 60, salaires: 65, stade: 70 };
/** Ce que coûte une demande acceptée, en points de confiance. */
export const REQUEST_COST: Record<BoardRequest, number> = { budget: 5, salaires: 6, stade: 8 };

/** La réponse de la direction à la demande de la saison, telle qu'elle est rangée dans la boîte de réception. */
export function boardAnswer(g: Game): string | null {
  if (canAsk(g)) return null;
  const answer = [...(g.inbox ?? [])]
    .reverse()
    .find((m) => m.season === g.season && /^La direction (refuse :|débloque un budget|relève le budget de salaires|finance l'agrandissement)/.test(m.text));
  return answer?.text ?? null;
}

/** Une demande : acceptée si la confiance est assez haute (elle en coûte un peu), sinon refusée (et ça agace). */
export function askBoard(g: Game, what: BoardRequest): 'ok' | 'refused' | 'impossible' {
  if (g.userClubId < 0 || !canAsk(g)) return 'impossible';
  if (what === 'stade' && (g.buildings.stade >= MAX_LEVEL || g.works)) return 'impossible';
  const b = board(g);
  b.asked = g.season;
  if (b.trust < REQUEST_TRUST[what]) {
    b.trust = toGauge(b.trust - 3);
    tell(g, `La direction refuse : elle attend d'abord des résultats (confiance ${b.trust}/100).`);
    return 'refused';
  }
  if (what === 'budget') {
    const gift = budgetGift(g);
    g.cash = round1(g.cash + gift);
    b.trust = toGauge(b.trust - REQUEST_COST.budget);
    tell(g, `La direction débloque un budget de ${gift} k€ pour les transferts. Elle attend des résultats en retour.`);
  } else if (what === 'salaires') {
    // Le budget de la saison doit être fixé avant d'être relevé (une partie chargée en cours de saison ne l'a pas encore).
    if (!budgetFixed(g)) fixWageBudget(g);
    const raise = wageRaise(g);
    const wb = g.wageBudget!;
    wb.amount = round1(wb.amount + raise);
    wb.frozen = false;
    b.trust = toGauge(b.trust - REQUEST_COST.salaires);
    const fmt = (x: number): string => `${x.toLocaleString('fr-FR')} k€`;
    tell(g, `La direction relève le budget de salaires de ${fmt(raise)} par journée (${fmt(wb.amount)} en tout) jusqu'à la fin de la saison. Elle attend des résultats en retour.`);
  } else {
    const cost = upgradeCost(g.buildings.stade);
    startWorks(g, 'stade', true);
    b.trust = toGauge(b.trust - REQUEST_COST.stade);
    tell(g, `La direction finance l'agrandissement du stade (${cost} k€) : les travaux commencent, pour ${g.works?.total ?? 0} journées.`);
  }
  return 'ok';
}
