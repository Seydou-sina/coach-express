// La cellule de recrutement au travail, quand on le lui confie (Staff › Délégations ; voir assistant.ts) :
// - le négociateur vend les joueurs marqués « À vendre », jamais sous leur valeur, un peu au-dessus selon sa note ;
// - le chef scout signe, parmi les pépites des rapports, celles qui comblent un manque de l'effectif.
// Les deux travaillent pendant le mercato, après chaque journée (voir game.ts).

import { delegated, setDelegate } from './assistant';
import { answerOffer, offerLimit, squadRef } from './economy';
import { ensureForeignClubs } from './euro';
import { userSquad } from './league';
import { clubView, completeSale, proposalClubs } from './proposals';
import { slotsOf } from './ratings';
import { seenPotential, signFind } from './scout';
import { credit, fullName, holders, staffLevel } from './staff';
import { isWindowOpen } from './transfers';
import type { Club, Game, Player, Pos } from './types';
import { SQUAD_MIN, valueOf } from './values';

// ---------- Les joueurs à vendre ----------

/** Ce que le négociateur demande au-dessus de la valeur, par point de négociation : +5 % (jusqu'à +25 % et plus). */
export const NEGO_MARGIN = 0.05;

/** Les joueurs du club marqués « À vendre » (ni prêtés, ni empruntés). */
export const forSaleOf = (g: Game): Player[] => userSquad(g).filter((p) => p.forSale && !p.loanIn && !p.loanOut);

/**
 * Marque un joueur « À vendre » (c'est le confier au négociateur : la vente lui est confiée du même coup), ou le retire
 * de la vente. Sans négociateur au club, rien à marquer. Un joueur emprunté ne se vend pas.
 */
export function setForSale(g: Game, playerId: number, on: boolean): boolean {
  const p = g.players.find((x) => x.id === playerId && x.clubId === g.userClubId);
  if (!p || (on && (p.loanIn || !holders(g, 'negociateur').length))) return false;
  if (on) {
    p.forSale = true;
    if (!delegated(g, 'sales')) setDelegate(g, 'sales', true);
  } else delete p.forSale;
  return true;
}

/** Où en est la vente d'un joueur marqué : mercato fermé, ou pas d'acheteur à sa valeur pour l'instant. */
export function saleStatus(g: Game, p: Player): 'ferme' | 'attente' | 'acheteur' {
  if (!isWindowOpen(g)) return 'ferme';
  const buyer = bestBuyer(g, p);
  return buyer && buyer.max >= valueOf(p) ? 'acheteur' : 'attente';
}

/** Le prix que demande le négociateur : sa valeur, plus sa marge. Sans négociateur, la valeur. */
export const askingPrice = (g: Game, p: Player): number => Math.max(1, Math.round(valueOf(p) * (1 + NEGO_MARGIN * staffLevel(g, 'negociateur'))));

/** Le club qui paierait le plus pour lui (ce qu'il paierait au plus reste caché au joueur). */
function bestBuyer(g: Game, p: Player): { club: Club; max: number } | null {
  let best: { club: Club; max: number } | null = null;
  for (const c of proposalClubs(g)) {
    const v = clubView(g, p, c);
    if (v.interest !== 'aucun' && (!best || v.max > best.max)) best = { club: c, max: v.max };
  }
  return best;
}

const kE = (x: number): string => `${x.toLocaleString('fr-FR')} k€`;

/** Le négociateur vend ce qu'il peut, au prix demandé ou à ce que l'acheteur peut payer, jamais sous la valeur. */
function negotiatorSales(g: Game): string[] {
  const nego = holders(g, 'negociateur')[0];
  if (!nego || !delegated(g, 'sales') || !isWindowOpen(g)) return [];
  const notes: string[] = [];
  const who = `${fullName(nego)} (négociateur)`;
  // Une offre reçue pour un joueur à vendre : il la négocie jusqu'à son prix, si le club peut payer la valeur.
  const o = g.offer;
  const offered = o ? g.players.find((p) => p.id === o.playerId && p.forSale) : undefined;
  if (o && offered && userSquad(g).length > SQUAD_MIN) {
    const limit = o.limit ?? offerLimit(g, offered, o.clubId, o.open ?? o.amount);
    const value = valueOf(offered);
    if (limit >= value) {
      const price = Math.max(o.amount, Math.min(limit, askingPrice(g, offered)));
      const buyer = g.clubs[o.clubId]?.name ?? 'un club';
      g.offer = { ...o, amount: price };
      if (answerOffer(g, 'accept')) {
        credit(g, 'earned', price - value);
        notes.push(`Staff : ${who} vend ${offered.first} ${offered.last} à ${buyer} pour ${kE(price)} (valeur ${kE(value)}).`);
      }
    }
  }
  ensureForeignClubs(g);
  for (const p of forSaleOf(g)) {
    if (userSquad(g).length <= SQUAD_MIN) break;
    const value = valueOf(p);
    const buyer = bestBuyer(g, p);
    if (!buyer || buyer.max < value) continue;
    const price = Math.max(value, Math.min(buyer.max, askingPrice(g, p)));
    const where = completeSale(g, p, buyer.club, price, false);
    credit(g, 'earned', price - value);
    notes.push(`Staff : ${who} vend ${p.first} ${p.last} à ${where} pour ${kE(price)} (valeur ${kE(value)}).`);
  }
  return notes;
}

// ---------- Les besoins de l'effectif, et les pépites ----------

export const LINES: Pos[] = ['G', 'D', 'M', 'A'];
const LINE_NAME: Record<Pos, string> = { G: 'gardien', D: 'défenseur', M: 'milieu', A: 'attaquant' };
/** Jusqu'à cet âge, un joueur compte comme la relève de sa ligne. */
export const YOUNG_AGE = 21;

/** Une ligne de l'effectif : combien de joueurs, combien il en faut (deux par place, deux gardiens), et ses jeunes. */
export interface LineNeed {
  pos: Pos;
  have: number;
  want: number;
  young: number;
  /** Trop courte, ou sans relève. */
  short: boolean;
}

/** Les besoins de l'effectif, ligne par ligne, d'après la formation (les joueurs prêtés ne comptent pas). */
export function squadNeeds(g: Game): LineNeed[] {
  const slots = slotsOf(g.clubs[g.userClubId].tactic.formation);
  const squad = userSquad(g).filter((p) => !p.loanOut);
  return LINES.map((pos) => {
    const at = squad.filter((p) => p.pos === pos);
    const want = pos === 'G' ? 2 : 2 * slots.filter((s) => s === pos).length;
    const young = at.filter((p) => p.age <= YOUNG_AGE).length;
    return { pos, have: at.length, want, young, short: at.length < want || young === 0 };
  });
}

/** La pépite comble-t-elle un manque, et vaut-elle l'effectif (son potentiel, tel que l'estime le scout) ? */
export const usefulPepite = (g: Game, p: Player): boolean =>
  !!squadNeeds(g).find((n) => n.pos === p.pos)?.short && seenPotential(p) >= Math.round(squadRef(g));

/** Le chef scout signe les pépites utiles du rapport, tant qu'il y a un manque et de quoi les payer. */
function chiefSignings(g: Game): string[] {
  const chief = holders(g, 'chefscout')[0];
  if (!chief || !delegated(g, 'youth') || !isWindowOpen(g)) return [];
  const notes: string[] = [];
  // Les plus prometteuses d'abord ; après chaque signature, les besoins sont recalculés.
  const order = g.scouting.finds
    .filter((f) => f.kind === 'pepite')
    .sort((a, b) => seenPotential(b.player) - seenPotential(a.player));
  for (const f of order) {
    if (!usefulPepite(g, f.player)) continue;
    const line = squadNeeds(g).find((n) => n.pos === f.player.pos)!;
    const why = line.have < line.want ? `il manquait un ${LINE_NAME[line.pos]}` : `aucun ${LINE_NAME[line.pos]} de ${YOUNG_AGE} ans ou moins`;
    const index = g.scouting.finds.indexOf(f);
    if (index < 0 || !signFind(g, index)) continue;
    const p = f.player;
    notes.push(`Staff : ${fullName(chief)} (chef scout) signe la pépite ${p.first} ${p.last}, ${p.age} ans, pour ${kE(f.price)} : ${why}.`);
  }
  return notes;
}

/** Après chaque journée : le négociateur vend, puis le chef scout signe (une vente peut libérer de la place). */
export function celluleAfterRound(g: Game): string[] {
  if (g.userClubId < 0) return [];
  return [...negotiatorSales(g), ...chiefSignings(g)];
}
