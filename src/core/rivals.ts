// Les clubs de l'ordinateur ont de vrais salaires et de vrais contrats.
// - Chaque joueur d'un club rival a un contrat (1 à 4 saisons) et un salaire, fixé au prix du marché à la signature.
// - Chaque club a une « taille » fixée au départ : ses recettes suivent la masse salariale moyenne de sa division,
//   selon sa taille et son classement. Un club qui dépense plus que ses recettes finit dans le rouge, et doit vendre.
// - En fin de contrat, le club prolonge ses joueurs utiles ; les autres partent libres (et un jeune les remplace).
//   Un bon joueur ambitieux refuse parfois de prolonger : c'est l'occasion de le signer sans indemnité.

import { divScale, marketWage, round1, valueOf, wageOf } from './economy';
import { note } from './inbox';
import { ABROAD, FREE, logMove, releaseToFree, spendable, strip } from './mercato';
import { ovr, slotsOf } from './ratings';
import { gauss, rint, rnd, type Rng } from './rng';
import type { Club, Game, Player } from './types';
import { DIV_BASE, DIVISIONS, makePlayer, ROUNDS } from './world';

/** La taille d'un club, relative à sa division : de 0,75 (petit) à 1,3 (grand). */
const STATURE_MIN = 0.75;
const STATURE_MAX = 1.3;
/** Chaque saison, la taille se rapproche de 20 % de la masse salariale réelle du club. */
const STATURE_DRIFT = 0.2;
/** Le classement fait varier les recettes : +8 % pour le premier, −8 % pour le dernier. */
const PLACE_SWING = 0.08;
/** Frais de fonctionnement et investissements : chaque saison, 6 % de la caisse (sinon les caisses ne font que grossir). */
const RUNNING_COSTS = 0.06;
/** Un bon joueur (4 points au-dessus du onze de son club) refuse de prolonger une fois sur trois. */
const AMBITION_GAP = 4;
const AMBITION_CHANCE = 1 / 3;
/** Un club garde ses 14 meilleurs joueurs, et ses jeunes prometteurs ; jamais un joueur de 34 ans ou plus. */
const KEEP_RANK = 14;
const RETIRE_AGE = 34;

const aiClubs = (g: Game): Club[] => g.clubs.filter((c) => c.division < DIVISIONS && c.id !== g.userClubId);
const squadOf = (g: Game, clubId: number): Player[] => g.players.filter((p) => p.clubId === clubId);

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

/** La masse salariale moyenne d'un club de la division, par saison. */
function divisionBill(g: Game, division: number): number {
  const clubs = aiClubs(g).filter((c) => c.division === division);
  return clubs.length ? (clubs.reduce((s, c) => s + aiWageBill(g, c.id), 0) / clubs.length) * ROUNDS : 0;
}

/** La taille du club, calculée une fois pour toutes à partir de sa masse salariale de départ. */
export function statureOf(g: Game, c: Club): number {
  if (c.stature === undefined) {
    const avg = divisionBill(g, c.division);
    c.stature = avg > 0 ? Math.max(STATURE_MIN, Math.min(STATURE_MAX, (aiWageBill(g, c.id) * ROUNDS) / avg)) : 1;
    c.stature = Math.round(c.stature * 100) / 100;
  }
  return c.stature;
}

/** Fixe la taille de tous les clubs rivaux (début de carrière). */
export function initStatures(g: Game, rng: Rng): void {
  ensureAiContracts(g, rng);
  for (const c of aiClubs(g)) statureOf(g, c);
}

/** Les recettes d'un club rival sur une saison, selon sa taille, la division où il a joué et sa place (1 à 10). */
export function aiRevenue(g: Game, c: Club, division: number, position: number): number {
  const place = 1 + PLACE_SWING * (1 - (2 * (position - 1)) / 9);
  return Math.round(divisionBill(g, division) * statureOf(g, c) * place);
}

/**
 * Le bilan de la saison d'un club rival : recettes et prime de classement, moins les salaires et les frais de fonctionnement.
 * Appelé en fin de saison, avant que les divisions ne changent.
 */
export function aiSeasonFinances(g: Game, places: Map<number, { division: number; position: number }> | undefined, rng: Rng): void {
  // Les recettes se calculent sur les masses salariales d'avant les changements : on les fige d'abord.
  const lines = aiClubs(g)
    .filter((c) => c.cash !== undefined)
    .map((c) => {
      const place = places?.get(c.id);
      const position = place?.position ?? 5;
      const prize = place ? (11 - place.position) * 4 * divScale(place.division) : 0;
      const noise = 1 + (rnd(rng) - 0.5) * 0.1;
      return { c, net: aiRevenue(g, c, place?.division ?? c.division, position) * noise + prize * 0.6 - aiWageBill(g, c.id) * ROUNDS };
    });
  for (const { c, net } of lines) c.cash = Math.round((c.cash ?? 0) * (1 - RUNNING_COSTS) + net);
  // La taille suit peu à peu la masse salariale : un club qui grandit attire plus de public et de sponsors.
  for (const { c } of lines) {
    const avg = divisionBill(g, c.division);
    if (avg <= 0) continue;
    const share = (aiWageBill(g, c.id) * ROUNDS) / avg;
    const next = (1 - STATURE_DRIFT) * statureOf(g, c) + STATURE_DRIFT * share;
    c.stature = Math.round(Math.max(STATURE_MIN, Math.min(STATURE_MAX, next)) * 100) / 100;
  }
}

/** La dette tolérée avant de devoir vendre : 10 % des salaires d'une saison. */
export const debtLimit = (g: Game, clubId: number): number => Math.round(aiWageBill(g, clubId) * ROUNDS * 0.1);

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
    const broke = (c.cash ?? 0) < 0;
    squad.forEach((p, rank) => {
      if (p.investor || (p.contract ?? 1) > 1) {
        if (p.contract !== undefined && p.contract > 1) p.contract--;
        return;
      }
      const promising = p.age <= 23 && p.pot >= ovr(p) + 4;
      let keep = p.age < RETIRE_AGE && (rank < KEEP_RANK || promising);
      // Un club dans le rouge ne prolonge pas ses joueurs de 29 ans ou plus.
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
      // Un jeune du club, un peu sous la moyenne de l'équipe, le remplace : l'effectif reste à 18.
      const rest = squadOf(g, c.id);
      const level = rest.reduce((s, x) => s + ovr(x), 0) / Math.max(1, rest.length) - 3;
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
      .filter((b) => b.division === c.division - 1 && spendable(g, b.id) >= fee)
      .map((b) => ({ b, weak: weakestStarter(g, b, p.pos) }))
      .filter((x): x is { b: Club; weak: Player } => !!x.weak && ovr(x.weak) < ovr(p) - 1)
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
