// Le propriétaire du club et la valeur du club. Au départ, le club appartient à ses sociétaires : patients, sans moyens.
// De temps en temps, un repreneur se présente (mécène local, fonds d'investissement, magnat) : il apporte de l'argent
// et des ambitions, mais aussi ses exigences. L'entraîneur donne son avis ; la direction le suit d'autant plus qu'elle
// lui fait confiance.

import { quickSalePrice } from './economy';
import { divScale, fmtMoney, scale, upgradeCost } from './values';
import { round1 } from './util';
import { effect, money } from './effects';
import { fixWageBudget } from './finances';
import { hashSeed, makeRng, pick, rnd } from './rng';
import type { Game, Owner, OwnerKind, Story } from './types';

// ---------- La valeur du club ----------

export interface ClubValue {
  total: number;
  /** Les installations : ce qu'ont coûté les bâtiments, les places VIP et les loges. */
  assets: number;
  /** L'effectif : ce que rapporterait la vente de tous les joueurs. */
  squad: number;
  /** La caisse, moins ce qui reste à rembourser. */
  cash: number;
  /** Le renom : la division et les supporters. */
  brand: number;
}

/** Ce que vaut le club aujourd'hui, en k€, et de quoi cette valeur est faite. */
export function clubValue(g: Game): ClubValue {
  if (g.userClubId < 0) return { total: 0, assets: 0, squad: 0, cash: 0, brand: 0 };
  let assets = 0;
  for (const level of Object.values(g.buildings)) for (let l = 1; l < level; l++) assets += upgradeCost(l);
  assets += ((g.seats?.vip ?? 0) + (g.seats?.loges ?? 0)) * 40;
  const squad = g.players.filter((p) => p.clubId === g.userClubId && !p.loanIn).reduce((s, p) => s + quickSalePrice(p), 0);
  const debts = (g.loan ? g.loan.perRound * g.loan.left : 0) + (g.debts ?? []).reduce((s, d) => s + d.due, 0);
  const cash = Math.round(g.cash - debts);
  const brand = Math.round(scale(g) * (40 + g.fans) * 1.5);
  return { total: Math.max(0, Math.round(assets + squad + cash + brand)), assets: Math.round(assets), squad: Math.round(squad), cash, brand };
}

/** La valeur du club au début de la saison, pour mesurer le chemin parcouru (null si elle n'a pas été notée). */
export const valueGain = (g: Game): number | null => (g.valueStart?.season === g.season ? clubValue(g).total - g.valueStart.value : null);
/** Note la valeur du club au début de la saison. */
export function markValue(g: Game): void {
  if (g.userClubId >= 0) g.valueStart = { season: g.season, value: clubValue(g).total, cash: g.cash };
}

/** Un fonds d'investissement juge aussi les comptes : en fin de saison, +5 de confiance si la caisse a grossi, −8 sinon. */
export function accountsDelta(g: Game): number {
  if (g.owner?.kind !== 'fonds' || g.valueStart?.season !== g.season) return 0;
  return g.cash > g.valueStart.cash ? 5 : -8;
}

/** Les valeurs rondes que l'on vise : 250 k€, 500 k€, 1 M€, 2 M€… */
export const VALUE_STEPS = [250, 500, 1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000];

// ---------- Les propriétaires ----------

export const OWNER_LABEL: Record<OwnerKind, string> = { mecene: 'Mécène local', fonds: "Fonds d'investissement", magnat: 'Magnat' };

/** Ce que chaque propriétaire apporte et exige. */
export const OWNER: Record<OwnerKind, { cash: number; ambition: number; fireBelow: number; ultimatum: number; fans: number; text: string; wants: string }> = {
  // Peu d'argent, beaucoup de patience : il aime son club.
  mecene: { cash: 60, ambition: 0, fireBelow: 20, ultimatum: 30, fans: 3, text: 'Un enfant du pays qui a réussi : peu d’argent, beaucoup de patience.', wants: 'Il te laisse le temps de construire : la direction te remercie seulement sous 20 de confiance.' },
  // Beaucoup d'argent, mais il compte : la caisse doit grossir.
  fonds: { cash: 150, ambition: 1, fireBelow: 25, ultimatum: 35, fans: 0, text: 'Des financiers : beaucoup d’argent, et l’œil sur les comptes.', wants: 'Il vise une place de mieux au classement, et veut voir la caisse grossir à chaque saison.' },
  // Énormément d'argent, aucune patience : le titre, vite.
  magnat: { cash: 350, ambition: 2, fireBelow: 40, ultimatum: 50, fans: 6, text: 'Une fortune venue d’ailleurs : énormément d’argent, aucune patience.', wants: 'Il vise deux places de mieux au classement, et te remercie dès que la confiance passe sous 40.' },
};

const NAMES: Record<OwnerKind, string[]> = {
  mecene: ['Gaston Leroy-Marchal', 'Hélène Vasseur', 'Bernard Kerouac', 'Solange Morvan', 'Amadou Cissokho'],
  fonds: ['Altitude Capital', 'Fonds Méridien', 'Hexagone Partenaires', 'Crédit Vauban Sport', 'Granit Investissements'],
  magnat: ['Viktor Arkadine', 'le cheikh Nasser al-Rahim', 'Wei Zhang', 'Rodrigo Santamaría', 'Dimitri Valakos'],
};

export const ownerOf = (g: Game): Owner | null => g.owner ?? null;
export const ownerName = (g: Game): string => g.owner?.name ?? 'Les sociétaires du club';
/** Sous cette confiance en fin de saison, l'entraîneur est remercié : cela dépend du propriétaire (25 par défaut). */
export const fireBelowOf = (g: Game): number => (g.owner ? OWNER[g.owner.kind].fireBelow : 25);
/** Sous cette confiance à la trêve, la direction pose un ultimatum (35 par défaut). */
export const ultimatumOf = (g: Game): number => (g.owner ? OWNER[g.owner.kind].ultimatum : 35);
/** De combien de places le propriétaire durcit l'objectif de championnat. */
export const ambitionOf = (g: Game): number => (g.owner ? OWNER[g.owner.kind].ambition : 0);
/** Ce que le repreneur injecte dans la caisse, selon la division. */
export const takeoverCash = (g: Game, kind: OwnerKind): number => Math.round(OWNER[kind].cash * divScale(g.clubs[g.userClubId].division));

// ---------- L'offre de rachat ----------

/** La journée après laquelle un repreneur peut se présenter. */
export const TAKEOVER_ROUND = 12;
/** Saisons pendant lesquelles un nouveau propriétaire n'a pas à craindre une autre offre. */
export const TAKEOVER_REST = 3;

/**
 * Un repreneur se présente-t-il cette saison ? Jamais la première saison, ni dans les 3 saisons qui suivent un rachat.
 * Sinon une fois sur cinq environ ; plus souvent quand la caisse est basse (le club cherche de l'argent) ou après une
 * montée (le club attire).
 */
export function takeoverChance(g: Game): number {
  if (g.userClubId < 0 || g.season < 2) return 0;
  if (g.owner && g.season - g.owner.since < TAKEOVER_REST) return 0;
  let chance = 0.2;
  if (g.cash < 20 * scale(g)) chance += 0.15;
  const last = g.history[g.history.length - 1];
  if (last && (last.outcome === 'promu' || (last.outcome === 'champion' && last.division > 0))) chance += 0.15;
  return chance;
}

/** Le repreneur de la saison, s'il y en a un : son genre dépend de la division (les magnats visent le haut). */
export function takeoverBid(g: Game): { kind: OwnerKind; name: string; cash: number } | null {
  const rng = makeRng(hashSeed(g.seed, g.season, g.userClubId, 9900));
  if (rnd(rng) >= takeoverChance(g)) return null;
  const div = g.clubs[g.userClubId].division;
  const roll = rnd(rng);
  // Division 4 : surtout des mécènes. Division 1 : surtout des fonds et des magnats.
  const kind: OwnerKind = roll < [0.15, 0.3, 0.5, 0.7][div] ? 'mecene' : roll < [0.6, 0.7, 0.85, 0.95][div] ? 'fonds' : 'magnat';
  const names = NAMES[kind].filter((n) => n !== g.owner?.name);
  return { kind, name: pick(rng, names), cash: takeoverCash(g, kind) };
}

/** L'histoire qui annonce l'offre : l'entraîneur donne son avis. Null s'il n'y a pas de repreneur cette saison. */
export function takeoverStory(g: Game): Story | null {
  const bid = takeoverBid(g);
  if (!bid) return null;
  g.takeover = bid;
  const spec = OWNER[bid.kind];
  return {
    id: 'takeover',
    amount: bid.cash,
    title: 'Offre de rachat du club',
    text: `${bid.name} (${OWNER_LABEL[bid.kind].toLowerCase()}) veut racheter le club, estimé à ${fmtMoney(clubValue(g).total)}, et promet d'y injecter ${fmtMoney(bid.cash)}. ${spec.text} ${spec.wants} La direction te demande ton avis : elle t'écoutera d'autant plus qu'elle te fait confiance.`,
    a: { label: 'Soutenir le rachat', detail: `S'il se fait : +${fmtMoney(bid.cash)} en caisse, et un propriétaire qui sait que tu l'as voulu (confiance +5).`, effects: [money('caisse', bid.cash), effect('direction', 5)], note: 'Si le rachat se fait.' },
    b: { label: "S'y opposer", detail: "Le club reste à ses propriétaires actuels, si la direction te suit. Si le rachat se fait malgré toi, le nouveau propriétaire s'en souviendra (confiance −10).", effects: [effect('direction', -10)], note: 'Seulement si le rachat se fait malgré toi ; sinon le club reste à ses propriétaires.' },
    c: { label: 'Ne pas te prononcer', detail: 'La direction décide seule : une chance sur deux.', effects: [], note: 'La direction décide seule : une chance sur deux.' },
  };
}

/** Chance que le rachat se fasse, selon ton avis et la confiance de la direction (qui pèse de 15 à 45 points). */
export function takeoverOdds(trust: number, advice: 'a' | 'b' | 'c'): number {
  const weight = 0.15 + (0.3 * Math.max(0, Math.min(100, trust))) / 100;
  return 0.5 + (advice === 'a' ? weight : advice === 'b' ? -weight : 0);
}

/**
 * La direction tranche. Si le rachat se fait : l'argent arrive, le club change de propriétaire, les supporters
 * réagissent, et la confiance bouge selon ton avis. Renvoie le message pour la boîte de réception.
 */
export function settleTakeover(g: Game, advice: 'a' | 'b' | 'c'): string | null {
  const bid = g.takeover;
  delete g.takeover;
  if (!bid || g.userClubId < 0) return null;
  const trust = g.board?.trust ?? 60;
  const sold = rnd(makeRng(hashSeed(g.seed, g.season, g.round, 9901))) < takeoverOdds(trust, advice);
  if (!sold) {
    return advice === 'b'
      ? `Rachat du club : la direction t'a suivi, l'offre de ${bid.name} est repoussée. Le club reste à ${ownerName(g).toLowerCase()}.`
      : `Rachat du club : la direction repousse l'offre de ${bid.name}. Le club reste à ${ownerName(g).toLowerCase()}.`;
  }
  g.owner = { kind: bid.kind, name: bid.name, since: g.season };
  g.cash = round1(g.cash + bid.cash);
  g.fans = Math.max(0, Math.min(100, g.fans + OWNER[bid.kind].fans));
  const delta = advice === 'a' ? 5 : advice === 'b' ? -10 : 0;
  g.board = { ...(g.board ?? { trust: 60 }), trust: Math.max(0, Math.min(100, trust + delta)) };
  // Le nouveau propriétaire fixe son budget de salaires, plus large.
  fixWageBudget(g);
  return `Rachat du club : ${bid.name} (${OWNER_LABEL[bid.kind].toLowerCase()}) devient propriétaire et injecte ${fmtMoney(bid.cash)}. ${OWNER[bid.kind].wants}${advice === 'b' ? ' Il sait que tu étais contre.' : ''}`;
}

/** Nouveau club : son propriétaire n'est pas celui de l'ancien (un club de Division 1 a parfois déjà un fonds derrière lui). */
export function resetOwner(g: Game): void {
  delete g.owner;
  delete g.takeover;
}
