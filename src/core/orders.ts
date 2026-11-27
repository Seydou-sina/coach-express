// Les consignes d'équipe : pressing, hauteur de la défense, largeur, jeu court ou long, piège du hors-jeu.
// Chaque consigne a un prix (rien n'est gratuit) et un contre : le bon choix dépend de l'adversaire.
// Les clubs de l'ordinateur ont des consignes qui suivent leur style de jeu.

import type { Instructions, Pos, Style, Tactic } from './types';

export const PRESS = ['bas', 'normal', 'haut'] as const;
export const LINE = ['basse', 'normale', 'haute'] as const;
export const WIDTH = ['etroit', 'normal', 'large'] as const;
export const PASSING = ['court', 'mixte', 'long'] as const;

export const ORDER_LABEL = {
  press: { bas: 'Bas', normal: 'Normal', haut: 'Haut' },
  line: { basse: 'Basse', normale: 'Normale', haute: 'Haute' },
  width: { etroit: 'Étroit', normal: 'Normal', large: 'Large' },
  passing: { court: 'Court', mixte: 'Mixte', long: 'Long' },
} as const;

/** Ce que fait chaque consigne, dit en clair (prix compris). */
export const ORDER_HELP = {
  press: {
    bas: 'Moins de fatigue et de cartons, défense un peu plus solide, mais moins de ballons récupérés.',
    normal: 'Ni fatigue en plus, ni ballon en moins.',
    haut: 'Récupère le ballon haut (contrôle +4 %), mais fatigue plus vite, prend plus de cartons et laisse des espaces.',
  },
  line: {
    basse: 'Défense +3 %, mais l’équipe attaque moins (−3 %). Rien à craindre des attaquants rapides.',
    normale: 'L’équilibre.',
    haute: 'Attaque +3 % en jouant plus haut, mais défense −3 %, et bien pire face à des attaquants rapides.',
  },
  width: {
    etroit: 'Défense +2 %, attaque −3 %. Bon contre une équipe qui joue large.',
    normal: 'L’équilibre.',
    large: 'Attaque +3 %, défense −2 %. Écarte un bloc bas adverse.',
  },
  passing: {
    court: 'Garde le ballon (contrôle +3 %), mais perd des ballons face à un pressing haut.',
    mixte: 'L’équilibre.',
    long: 'Moins de contrôle (−4 %) mais des attaques directes (+3 %) : idéal contre un pressing haut ou une défense haute.',
  },
  trap: 'Le piège du hors-jeu : défense +2 %, mais il se retourne contre toi face à des attaquants plus rapides que tes défenseurs.',
} as const;

export const DEFAULT_ORDERS: Instructions = { press: 'normal', line: 'normale', width: 'normal', passing: 'mixte', trap: false };

/** Les consignes qui vont avec chaque style, pour les clubs de l'ordinateur (et les vieilles sauvegardes). */
const STYLE_ORDERS: Record<Style, Instructions> = {
  pressing: { press: 'haut', line: 'haute', width: 'normal', passing: 'mixte', trap: false },
  possession: { press: 'normal', line: 'normale', width: 'large', passing: 'court', trap: false },
  contre: { press: 'bas', line: 'basse', width: 'etroit', passing: 'long', trap: false },
};

export const ordersOf = (t: Tactic): Instructions => t.orders ?? STYLE_ORDERS[t.style];
/** Les consignes habituelles d'un style de jeu. */
export const styleOrders = (style: Style): Instructions => ({ ...STYLE_ORDERS[style] });

export interface OrderMods {
  att: number;
  def: number;
  ctl: number;
}

/**
 * L'effet des consignes d'une équipe face à celles de l'adversaire.
 * `oppFaster` : les attaquants adverses sont nettement plus rapides (physique) que nos défenseurs.
 */
export function orderMods(own: Instructions, opp: Instructions, oppFaster: boolean): OrderMods {
  let att = 1;
  let def = 1;
  let ctl = 1;
  // Pressing
  if (own.press === 'haut') {
    ctl *= 1.04;
    def *= 0.98;
  } else if (own.press === 'bas') {
    ctl *= 0.97;
    def *= 1.02;
  }
  // Hauteur de la défense
  if (own.line === 'haute') {
    att *= 1.03;
    def *= oppFaster ? 0.93 : 0.97;
  } else if (own.line === 'basse') {
    att *= 0.97;
    def *= 1.03;
  }
  // Largeur
  if (own.width === 'large') {
    att *= opp.line === 'basse' ? 1.06 : 1.03;
    def *= 0.98;
  } else if (own.width === 'etroit') {
    att *= 0.97;
    def *= opp.width === 'large' ? 1.04 : 1.02;
  }
  // Jeu court ou long
  if (own.passing === 'court') {
    ctl *= opp.press === 'haut' ? 0.98 : 1.03;
    att *= 0.98;
  } else if (own.passing === 'long') {
    ctl *= 0.96;
    att *= 1.03 * (opp.press === 'haut' ? 1.05 : 1) * (opp.line === 'haute' ? 1.03 : 1);
  }
  // Piège du hors-jeu
  if (own.trap) def *= oppFaster ? 0.93 : 1.02;
  return { att, def, ctl };
}

/** Le pressing pèse sur la fatigue et sur le nombre de fautes. */
export const pressDrain = (o: Instructions): number => (o.press === 'haut' ? 1.1 : o.press === 'bas' ? 0.92 : 1);
export const pressFouls = (o: Instructions): number => (o.press === 'haut' ? 1.2 : o.press === 'bas' ? 0.85 : 1);

/** Écart de vitesse : physique moyen des attaquants d'une équipe moins celui des défenseurs de l'autre. */
export function speedGap(attackers: { phy: number; slot: Pos }[], defenders: { phy: number; slot: Pos }[]): number {
  const a = attackers.filter((x) => x.slot === 'A');
  const d = defenders.filter((x) => x.slot === 'D');
  if (a.length === 0 || d.length === 0) return 0;
  return a.reduce((s, x) => s + x.phy, 0) / a.length - d.reduce((s, x) => s + x.phy, 0) / d.length;
}
/** À partir de cet écart, les attaquants adverses font peur à une défense haute ou au piège du hors-jeu. */
export const FAST_GAP = 5;

export interface Advice {
  text: string;
  /** La consigne conseillée, à appliquer d'un clic. */
  set?: Partial<Instructions>;
}

/** Les conseils de l'adjoint face au prochain adversaire. */
export function adviceAgainst(opp: Instructions, theirFaster: boolean, oursFaster: boolean): Advice[] {
  const out: Advice[] = [];
  if (opp.press === 'haut') out.push({ text: 'Il presse haut : joue long pour sauter son pressing, évite le jeu court.', set: { passing: 'long' } });
  if (opp.line === 'haute')
    out.push({
      text: oursFaster
        ? 'Sa défense joue haut et tes attaquants sont plus rapides : jeu long dans son dos !'
        : 'Sa défense joue haut : des ballons longs dans son dos peuvent faire mal.',
      set: { passing: 'long' },
    });
  if (opp.line === 'basse') out.push({ text: 'Il défend en bloc bas : joue large pour l’écarter.', set: { width: 'large' } });
  if (opp.width === 'large') out.push({ text: 'Il joue sur les côtés : resserre ta défense (jeu étroit).', set: { width: 'etroit' } });
  if (theirFaster)
    out.push({ text: 'Ses attaquants sont plus rapides que tes défenseurs : pas de défense haute, pas de piège du hors-jeu.', set: { line: 'normale', trap: false } });
  if (opp.passing === 'court' && opp.press !== 'haut') out.push({ text: 'Il aime garder le ballon : un pressing haut peut le gêner.', set: { press: 'haut' } });
  if (out.length === 0) out.push({ text: 'Rien de particulier à contrer : garde tes consignes habituelles.' });
  return out;
}
