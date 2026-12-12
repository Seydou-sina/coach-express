// Les finances d'un vrai club : les droits télé, les maillots vendus grâce aux vedettes, et le budget de salaires que
// fixe la direction. Tous les montants sont en milliers d'euros (k€), comme partout.
//
// Droits télé : une part fixe à chaque journée, selon la division ; une part pour chaque match à l'affiche (contre le
// rival, contre un des trois premiers, ou quand on est soi-même dans les trois premiers) ; et une part au classement,
// versée en fin de saison (c'est l'ancienne prime de fin de saison).
//
// Maillots : ce sont les vedettes qui les font vendre, c'est-à-dire les trois joueurs du club les plus au-dessus du niveau de leur
// division, d'autant plus s'ils marquent et sont souvent homme du match. Vendre sa star, c'est aussi perdre ces ventes.
//
// Budget de salaires : la direction le fixe en début de saison, d'après les recettes qu'elle attend (sponsors,
// billetterie, droits télé, maillots) et selon son propriétaire. On ne peut pas faire venir un joueur qui le ferait
// dépasser. Si la masse salariale est déjà au-dessus à la reprise, la direction la gèle à ce niveau.

import { homeGate } from './economy';
import { DIFFICULTY, difficultyOf, divScale, fanFactor, resultBonus, seasonPrize, wageBill } from './values';
import { round1 } from './util';
import { ovr } from './ratings';
import { sponsorPerRound } from './sponsors';
import type { Fixture, Game, OwnerKind, Player, Report } from './types';
import { DIV_BASE, ROUNDS } from './world';
import { userSquad } from './league';
import { isDerby } from './derby';

const income = (g: Game): number => DIFFICULTY[difficultyOf(g)].income;
const scaleOf = (g: Game): number => divScale(g.clubs[g.userClubId].division);

/** Le solde d'une journée, tel que le bilan le montre : toutes les recettes, moins toutes les dépenses. */
export function reportNet(r: Pick<Report, 'tickets' | 'sponsor' | 'bonus' | 'tv' | 'jerseys' | 'wages' | 'upkeep' | 'loan' | 'primes'>): number {
  return round1(r.tickets + r.sponsor + r.bonus + (r.tv ?? 0) + (r.jerseys ?? 0) - r.wages - r.upkeep - (r.loan ?? 0) - (r.primes ?? 0));
}

// ---------- Droits télé ----------

/** Part fixe des droits télé, par journée (× l'échelle de la division). */
export const TV_FIXED = 1;
/** Part d'un match à l'affiche (× l'échelle de la division). */
export const TV_SHOWCASE = 1;

export const tvFixed = (g: Game): number => round1(TV_FIXED * scaleOf(g) * income(g));

/** Le match du club est-il à l'affiche ? Contre le rival, contre un des trois premiers, ou quand on y est soi-même. */
export function onShowcase(g: Game, f: Pick<Fixture, 'home' | 'away'>, top3: Set<number>): boolean {
  const me = g.userClubId;
  const opp = f.home === me ? f.away : f.home;
  return isDerby(g, opp) || top3.has(opp) || top3.has(me);
}
export const tvShowcase = (g: Game): number => round1(TV_SHOWCASE * scaleOf(g) * income(g));

// ---------- Maillots ----------

/** Ce que rapporte une vedette, par journée et par point de « star » (× l'échelle de la division). */
export const JERSEY = 0.25;
/** Combien de joueurs font vendre des maillots. */
export const STARS = 3;

/** Le pouvoir de vente d'un joueur : son avance sur le niveau de sa division, et ce qu'il fait sur le terrain. */
export function starPower(g: Game, p: Player): number {
  const base = DIV_BASE[Math.min(DIV_BASE.length - 1, g.clubs[g.userClubId].division)] + 4;
  const lead = Math.max(0, Math.min(1.5, (ovr(p) - base) / 8));
  const show = 1 + Math.min(0.6, 0.04 * p.goals + 0.08 * (p.motm ?? 0));
  return Math.pow(lead, 1.5) * show;
}

/** Les vedettes du club et ce que chacune rapporte en maillots à chaque journée. */
export function jerseyStars(g: Game): { p: Player; amount: number }[] {
  const k = JERSEY * scaleOf(g) * income(g) * fanFactor(g);
  return userSquad(g)
    .filter((p) => !p.loanIn)
    .map((p) => ({ p, amount: round1(k * starPower(g, p)) }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, STARS);
}
export const jerseyIncome = (g: Game): number => round1(jerseyStars(g).reduce((s, x) => s + x.amount, 0));

// ---------- Budget de salaires ----------

/** La part des recettes attendues que la direction accepte de consacrer aux salaires des joueurs. */
export const BUDGET_SHARE = 0.78;
/** Ce que chaque propriétaire ajoute au budget. */
export const OWNER_BUDGET: Record<OwnerKind, number> = { mecene: 1.08, fonds: 1.15, magnat: 1.3 };

/** La place sur laquelle la direction compte pour la part télé au classement. */
const EXPECTED_PLACE = 5;
/** La part des réserves de la caisse qu'elle accepte d'engager sur la saison, et son plafond (part du budget). */
const RESERVE_SHARE = 0.25;
const RESERVE_CAP = 0.25;

/** Ce que la direction attend comme recettes, par journée : régulières, et part télé au classement étalée sur la saison. */
export function expectedIncome(g: Game): number {
  const regular = sponsorPerRound(g) + homeGate(g) / 2 + tvFixed(g) + tvShowcase(g) * 0.35 + jerseyIncome(g) + resultBonus(g, 'win') * 0.45;
  return round1(regular + seasonPrize(g, EXPECTED_PLACE) / ROUNDS);
}

/**
 * Les mêmes recettes attendues, sur la saison et rangées comme les comptes des autres clubs (voir rivals.ts) :
 * billetterie, sponsors (et maillots), droits télé, primes (résultats et part au classement).
 */
export function seasonForecast(g: Game): { gate: number; sponsors: number; tv: number; prize: number; total: number } {
  const gate = Math.round((homeGate(g) / 2) * ROUNDS);
  const sponsors = Math.round((sponsorPerRound(g) + jerseyIncome(g)) * ROUNDS);
  const tv = Math.round((tvFixed(g) + tvShowcase(g) * 0.35) * ROUNDS);
  const prize = Math.round(resultBonus(g, 'win') * 0.45 * ROUNDS + seasonPrize(g, EXPECTED_PLACE));
  return { gate, sponsors, tv, prize, total: gate + sponsors + tv + prize };
}

/** Le budget que la direction calcule aujourd'hui (avant gel) : une part des recettes attendues, et un peu des réserves. */
export function budgetFormula(g: Game): number {
  const base = BUDGET_SHARE * expectedIncome(g) * (g.owner ? OWNER_BUDGET[g.owner.kind] : 1);
  const reserves = Math.min(RESERVE_CAP * base, (RESERVE_SHARE * Math.max(0, g.cash)) / ROUNDS);
  return round1(base + reserves);
}

/** Le budget en vigueur : celui fixé pour la saison (et ce club, ce propriétaire), sinon celui du jour. */
export function wageBudget(g: Game): number {
  const b = g.wageBudget;
  if (b && b.season === g.season && b.clubId === g.userClubId && (b.owner ?? null) === (g.owner?.kind ?? null)) return b.amount;
  return Math.max(budgetFormula(g), wageBill(g));
}

/** La direction fixe le budget de la saison : gelé au niveau de la masse salariale si celle-ci le dépasse déjà. */
export function fixWageBudget(g: Game): { amount: number; frozen: boolean } {
  const formula = budgetFormula(g);
  const bill = wageBill(g);
  const frozen = bill > formula;
  const amount = frozen ? bill : formula;
  g.wageBudget = { season: g.season, clubId: g.userClubId, owner: g.owner?.kind ?? null, amount, frozen };
  return { amount, frozen };
}
/** Un nouveau sponsor en cours de saison : le budget monte si les recettes attendues ont monté. Vrai s'il a monté. */
export function raiseWageBudget(g: Game): boolean {
  const b = g.wageBudget;
  if (!b || !budgetFixed(g) || g.userClubId < 0) return false;
  const formula = budgetFormula(g);
  if (formula <= b.amount + 0.05) return false;
  b.amount = formula;
  b.frozen = false;
  return true;
}

/** Le budget est-il fixé pour cette saison, ce club et ce propriétaire ? */
export const budgetFixed = (g: Game): boolean => wageBudget(g) === g.wageBudget?.amount && g.wageBudget.season === g.season;

/** Ce qu'il reste de marge sous le budget, par journée. */
export const wageRoom = (g: Game): number => round1(wageBudget(g) - wageBill(g));

/**
 * Faire venir un joueur au salaire `wage` (et en laisser partir un au salaire `leaving`) : null si le budget le
 * permet, sinon la raison du refus de la direction.
 */
export function budgetRefusal(g: Game, wage: number, leaving = 0): string | null {
  if (g.userClubId < 0) return null;
  const after = round1(wageBill(g) + wage - leaving);
  const budget = wageBudget(g);
  if (after <= budget + 0.05) return null;
  return `Budget de salaires dépassé : avec lui, la masse salariale passerait à ${after.toLocaleString('fr-FR')} k€ par journée, pour un budget de ${budget.toLocaleString('fr-FR')} k€. Libère d'abord un salaire.`;
}

/** Le message de début de saison : le budget fixé, et s'il est gelé. */
export function budgetNote(g: Game): string {
  const { amount, frozen } = fixWageBudget(g);
  const fmt = (x: number): string => `${x.toLocaleString('fr-FR')} k€`;
  return frozen
    ? `Budget de salaires : la masse salariale (${fmt(amount)} par journée) dépasse ce que la direction peut payer. Elle la gèle à ce niveau : pas de nouvelle recrue sans départ.`
    : `Budget de salaires de la saison : ${fmt(amount)} par journée (masse salariale actuelle : ${fmt(wageBill(g))}). La direction refusera toute arrivée qui le dépasserait.`;
}
