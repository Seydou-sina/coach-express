// Les rôles : à chaque place de sa formation, l'entraîneur peut demander à son joueur une façon de jouer. Un latéral
// offensif monte dédoubler, un défensif reste derrière ; un ailier débordant reste dans son couloir et centre, un
// ailier intérieur repique vers l'axe et tire ; un avant-centre en pivot décroche et garde le ballon, un attaquant de
// profondeur prend sans cesse le dos de la défense… Sans rôle choisi, le joueur joue comme le veut son poste.
//
// Les rôles appartiennent à la place, pas au joueur : un remplaçant qui entre prend le rôle de la place. Ils sont gardés
// pour chaque formation (revenir à une formation rend ses rôles). Seul le noyau spatial en tient compte : le moteur par
// temps forts ne connaît pas les positions.

import type { Spot } from './attributes';
import { isFree, moveTo } from './formations';
import { spotsOf } from './ratings';
import type { FormationId, Tactic } from './types';

export type PlayRole =
  | 'lat_def' | 'lat_off'
  | 'stoppeur' | 'couverture'
  | 'sentinelle' | 'relayeur' | 'meneur_recule'
  | 'debordant' | 'interieur'
  | 'meneur' | 'second'
  | 'pivot' | 'profondeur';

export const ROLES: Record<PlayRole, { label: string; text: string }> = {
  lat_def: { label: 'Latéral défensif', text: 'Reste derrière quand l’équipe attaque : il ne laisse pas son couloir ouvert aux contres.' },
  lat_off: { label: 'Latéral offensif', text: 'Monte dédoubler son ailier quand l’équipe attaque, et centre volontiers ; son couloir reste ouvert derrière lui.' },
  stoppeur: { label: 'Stoppeur', text: 'Sort au contact de l’attaquant et le serre de près : plus de ballons gagnés, plus de risques.' },
  couverture: { label: 'Défenseur de couverture', text: 'Reste un peu en retrait de sa ligne et ne sort jamais presser : il couvre le dos des autres.' },
  sentinelle: { label: 'Sentinelle', text: 'Ne quitte pas sa place devant la défense, même quand l’équipe attaque, et ne monte jamais dans la surface.' },
  relayeur: { label: 'Relayeur', text: 'Fait les allers-retours : il monte avec l’attaque, jusque dans la surface adverse.' },
  meneur_recule: { label: 'Meneur reculé', text: 'Décroche pour recevoir le ballon loin de la pression, et cherche la passe en profondeur.' },
  debordant: { label: 'Ailier débordant', text: 'Reste collé à la ligne de touche et centre dès qu’il le peut.' },
  interieur: { label: 'Ailier intérieur', text: 'Repique vers l’axe, ballon au pied, et tente sa chance plutôt que de centrer.' },
  meneur: { label: 'Meneur de jeu', text: 'Se place entre les lignes et cherche la dernière passe.' },
  second: { label: 'Second attaquant', text: 'Monte à hauteur de l’avant-centre et file dans la surface à chaque centre.' },
  pivot: { label: 'Point d’appui', text: 'Décroche pour servir de relais : il garde le ballon dos au but et ne prend pas la profondeur.' },
  profondeur: { label: 'Attaquant de profondeur', text: 'Prend sans cesse le dos de la défense, à la limite du hors-jeu.' },
};
export const ROLE_KEYS = Object.keys(ROLES) as PlayRole[];

/** Les rôles possibles à chaque poste (le gardien n'en a pas). */
export const ROLES_BY_SPOT: Record<Spot, readonly PlayRole[]> = {
  GB: [],
  DG: ['lat_def', 'lat_off'],
  DD: ['lat_def', 'lat_off'],
  DC: ['stoppeur', 'couverture'],
  MDC: ['sentinelle', 'relayeur', 'meneur_recule'],
  MC: ['relayeur', 'meneur_recule', 'sentinelle'],
  MG: ['debordant', 'interieur'],
  MD: ['debordant', 'interieur'],
  MOC: ['meneur', 'second'],
  AG: ['debordant', 'interieur'],
  AD: ['debordant', 'interieur'],
  BU: ['pivot', 'profondeur'],
};

/** Ce que chaque rôle change sur le terrain du noyau. */
export interface RoleEffect {
  /** Quand son équipe a le ballon : de combien de mètres il monte (+) ou reste en retrait (−). */
  attack?: number;
  /** Quand son équipe défend : de combien de mètres il reste en retrait (−) de sa ligne. */
  defend?: number;
  /** Quand son équipe a le ballon : sa distance à l'axe, multipliée (1,3 : collé à la touche ; 0,5 : dans l'axe). */
  width?: number;
  /** À chaque centre ou corner, il file dans la surface (true), ou jamais (false). */
  box?: boolean;
  /** Ce que valent à ses yeux un centre, une passe en profondeur, garder le ballon, et son seuil de tir (multiplicateurs). */
  cross?: number;
  through?: number;
  hold?: number;
  shot?: number;
  /** Il prend le dos de la défense dès que le porteur lève la tête, même pressé. */
  runs?: boolean;
  /** Il ne prend jamais la profondeur. */
  noRuns?: boolean;
  /** Il ne sort jamais presser le porteur ; ou il y va plus volontiers (le temps qu'il lui faut compte pour tant). */
  noPress?: boolean;
  pressEager?: number;
  /** Jusqu'où il sort presser le porteur : de combien de mètres plus loin de son but (+) ou plus près (−) que son équipe. */
  pressReach?: number;
  /** Sa fatigue, multipliée : celui qui harcèle sans cesse le porteur s'use plus vite. */
  drain?: number;
  /** La distance (mètres) à laquelle il marque son attaquant, en plus ou en moins. */
  markGap?: number;
  /** Son goût de la conduite de balle (1,35 : il dribble plus ; 0,7 : moins), et sa crainte de perdre le ballon, quoi qu'il fasse. */
  carry?: number;
  care?: number;
  /**
   * Des passes sûres : la chance de réussir qu'il exige d'une passe (ou d'une passe en profondeur), tant qu'il a une passe
   * aussi sûre qui ne le fait pas reculer. Une passe qu'il croit réussir à une chance sur deux rate six fois sur dix ; à
   * sept sur dix, une fois sur dix.
   */
  sure?: number;
  /** La chance qu'il prête à ses passes difficiles : leur vraie chance, à cette puissance (sous 1 : il y croit davantage). */
  caution?: number;
}

export const ROLE_EFFECT: Record<PlayRole, RoleEffect> = {
  lat_def: { attack: -10, box: false, cross: 0.7 },
  lat_off: { attack: 12, width: 1.1, cross: 1.3 },
  stoppeur: { pressEager: 0.75, markGap: -0.4 },
  couverture: { defend: -3, noPress: true, markGap: 0.3 },
  sentinelle: { attack: -9, box: false, through: 0.9 },
  relayeur: { attack: 8, box: true },
  meneur_recule: { attack: -3, box: false, through: 1.9 },
  debordant: { width: 1.3, cross: 1.5, shot: 1.1 },
  interieur: { width: 0.55, cross: 0.55, shot: 0.8, attack: 3 },
  meneur: { through: 1.35, box: false },
  second: { attack: 7, box: true, shot: 0.9 },
  pivot: { attack: -5, hold: 1.4, noRuns: true },
  profondeur: { runs: true, attack: 2 },
};

/** Le rôle demandé à la place `i` de la formation de cette tactique, s'il en a un et s'il convient à son poste. */
export function roleAt(t: Pick<Tactic, 'roles' | 'formation'> | undefined, i: number): PlayRole | null {
  const r = t?.roles?.[t.formation]?.[i] ?? null;
  if (!r || !t) return null;
  return ROLES_BY_SPOT[spotsOf(t.formation)[i]].includes(r) ? r : null;
}

/**
 * Le jeu que veut le poste de la place `i` de cette formation, quand on n'y a choisi aucun rôle : le plus souvent aucun
 * en particulier. Mais dans une défense à cinq sans milieu de couloir ni ailier devant elle (le 5-3-2), les latéraux
 * sont des pistons : ils montent tout le couloir quand l'équipe attaque, comme des latéraux offensifs. (Avant, ils
 * restaient à hauteur de défense : personne n'occupait les côtés, l'équipe centrait trois fois par match et perdait plus
 * d'un point par match contre le 4-4-2 dans le noyau, voir `npm run formations -- --moteur noyau`.)
 */
export function postRole(f: FormationId, i: number): PlayRole | null {
  const spots = spotsOf(f);
  if (spots[i] !== 'DG' && spots[i] !== 'DD') return null;
  const backs = spots.filter((s) => s === 'DG' || s === 'DC' || s === 'DD').length;
  const wide = spots.some((s) => s === 'MG' || s === 'MD' || s === 'AG' || s === 'AD');
  return backs === 5 && !wide ? 'lat_off' : null;
}

/** La tactique avec ce rôle à la place `i` de sa formation (null : le jeu de son poste, sans rôle particulier). */
export function withRole(t: Tactic, i: number, role: PlayRole | null): Tactic {
  const f: FormationId = t.formation;
  const list = [...(t.roles?.[f] ?? Array<PlayRole | null>(11).fill(null))];
  while (list.length < 11) list.push(null);
  list[i] = role;
  return { ...t, roles: { ...t.roles, [f]: list } };
}

/**
 * La tactique et le onze une fois le joueur de la place `i` posé sur une place libre du poste `spot` (voir `moveTo`,
 * formations.ts) : la formation change de forme, sans replacer les autres. Les rôles suivent les places : chacun garde
 * le sien, sauf le joueur déplacé s'il change de poste. `rank` : son rang parmi les joueurs de ce poste, de la gauche
 * vers la droite. Renvoie la raison du refus (une phrase) si le déplacement n'est pas possible.
 */
export function moveInTactic(t: Tactic, on: readonly number[], i: number, spot: Spot, rank?: number): { tactic: Tactic; on: number[] } | string {
  const mv = moveTo(t.formation, on, i, spot, rank);
  if (typeof mv === 'string') return mv;
  const old = t.roles?.[t.formation];
  const kept = spotsOf(t.formation)[i] === spot;
  const next = mv.from.map((k) => (k === i && !kept ? null : (old?.[k] ?? null)));
  const roles = { ...t.roles };
  // Une forme libre qu'on quitte ne garde pas ses rôles : aucun bouton n'y ramène.
  if (isFree(t.formation)) delete roles[t.formation];
  if (next.some((r) => r !== null)) roles[mv.formation] = next;
  else delete roles[mv.formation];
  return { tactic: { ...t, formation: mv.formation, roles: Object.keys(roles).length > 0 ? roles : undefined }, on: mv.on };
}

// ---------- Les consignes individuelles ----------
//
// Au-delà du rôle de sa place, l'entraîneur peut donner à un joueur quatre consignes, chacune à trois crans (moins,
// comme d'habitude, plus) : tirer, dribbler, prendre des risques à la passe, presser. Elles suivent le joueur, où qu'il
// joue (et quand il entre en jeu). Elles se combinent à son rôle : un ailier intérieur à qui l'on demande de tirer plus
// souvent tire encore plus volontiers.

export type OrderKey = 'shoot' | 'dribble' | 'pass' | 'press';
/** −1 : moins (passes sûres) ; 1 : plus (passes risquées) ; absent : comme d'habitude. */
export type PlayerOrders = Partial<Record<OrderKey, -1 | 1>>;
export const ORDER_KEYS: OrderKey[] = ['shoot', 'dribble', 'pass', 'press'];

export const ORDERS: Record<OrderKey, { label: string; less: string; more: string; text: string }> = {
  shoot: { label: 'Tirer', less: 'Moins', more: 'Plus', text: 'Plus : il tente sa chance de moins bonnes positions. Moins : il cherche plutôt un coéquipier.' },
  dribble: { label: 'Dribbler', less: 'Moins', more: 'Plus', text: 'Plus : il garde le ballon et provoque son défenseur, quitte à le perdre. Moins : il le lâche vite.' },
  pass: { label: 'Passes', less: 'Sûres', more: 'Risquées', text: 'Risquées : il tente la passe qui casse les lignes, quitte à la rater. Sûres : il perd moins de ballons, mais le jeu avance moins.' },
  press: { label: 'Presser', less: 'Moins', more: 'Plus', text: 'Plus : il sort harceler le porteur, et se fatigue davantage. Moins : il garde sa place.' },
};

/** Ce que chaque consigne change, selon son cran. */
const ORDER_EFFECT: Record<OrderKey, Record<-1 | 1, RoleEffect>> = {
  shoot: { [-1]: { shot: 1.3 }, 1: { shot: 0.78 } },
  dribble: { [-1]: { carry: 0.7 }, 1: { carry: 1.35 } },
  pass: { [-1]: { care: 1.3, through: 0.8, sure: 0.55 }, 1: { care: 0.75, through: 1.25, caution: 0.5 } },
  press: { [-1]: { pressEager: 1.6, pressReach: -14, drain: 0.96 }, 1: { pressEager: 0.5, pressReach: 16, drain: 1.08 } },
};

const MULTIPLY = ['width', 'cross', 'through', 'hold', 'shot', 'pressEager', 'carry', 'care', 'drain', 'caution'] as const;
const ADD = ['attack', 'defend', 'markGap', 'pressReach'] as const;

/** Ce que changent ensemble le rôle d'un joueur et ses consignes : les multiplicateurs se multiplient, les écarts s'ajoutent. */
export function playOf(role: PlayRole | null, orders: PlayerOrders | undefined): RoleEffect {
  const out: RoleEffect = { ...(role ? ROLE_EFFECT[role] : {}) };
  for (const k of ORDER_KEYS) {
    const v = orders?.[k];
    if (!v) continue;
    const e = ORDER_EFFECT[k][v];
    for (const f of MULTIPLY) if (e[f] !== undefined) out[f] = (out[f] ?? 1) * e[f]!;
    for (const f of ADD) if (e[f] !== undefined) out[f] = (out[f] ?? 0) + e[f]!;
    if (e.sure !== undefined) out.sure = Math.max(out.sure ?? 0, e.sure);
  }
  return out;
}

/** La tactique avec cette consigne donnée à ce joueur (null : comme d'habitude). */
export function withOrder(t: Tactic, playerId: number, k: OrderKey, v: -1 | 1 | null): Tactic {
  const mine: PlayerOrders = { ...t.playerOrders?.[playerId] };
  if (v === null) delete mine[k];
  else mine[k] = v;
  const all = { ...t.playerOrders };
  if (Object.keys(mine).length === 0) delete all[playerId];
  else all[playerId] = mine;
  return { ...t, playerOrders: all };
}
