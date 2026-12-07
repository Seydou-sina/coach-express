// La tactique dans le noyau spatial (étape 4) : les consignes du jeu (formation, style, état d'esprit, pressing,
// hauteur de la défense, largeur, jeu court ou long) deviennent des réglages concrets du terrain : où se tient le bloc,
// à partir d'où on presse et à combien, quelles passes on préfère, quel risque on accepte, à quel rythme on joue.
// Le piège du hors-jeu : la ligne monte d'un bloc (voir `aims` dans `brain.ts`).

import { ordersOf } from '../orders';
import type { Mentality, Style, Tactic } from '../types';
import { TUNE } from './tune';

export interface TeamPlan {
  /** Hauteur du bloc : toute l'équipe avance (+) ou recule (−) de tant de mètres. */
  line: number;
  /** En défense, les lignes se resserrent : 1 = les places de la formation, 0,7 = un bloc très compact. */
  compact: number;
  /** En attaque, l'équipe s'écarte : multiplie la distance de chaque joueur à l'axe. */
  width: number;
  /** On va presser le porteur quand il est à moins de tant de mètres de son propre but (sinon on attend). */
  pressFrom: number;
  /** Combien de joueurs vont au porteur (1 ou 2), et à quelle distance le premier se tient de lui. */
  pressers: number;
  pressGap: number;
  /** Jeu long (+1) ou court (−1) : les passes de plus de 25 mètres valent plus, ou moins. */
  direct: number;
  /** Goût du risque : un ballon perdu coûte moins cher à une équipe offensive, un tir lui plaît davantage. */
  risk: number;
  /** Temps qu'un joueur que personne ne presse prend avant de rejouer : court pour jouer vite, long pour poser le jeu. */
  tempo: number;
  /** Le piège du hors-jeu : la ligne de défense monte d'un seul bloc, à plat, pour laisser les attaquants hors jeu. */
  trap: boolean;
  /** Quand l'équipe attaque : de combien de mètres elle monte en plus (une équipe offensive) ou en moins. */
  attack: number;
  /**
   * La contre-attaque : ses attaquants restent devant quand l'équipe défend (`stayUp`), prêts à partir ; et dans les
   * secondes qui suivent la récupération du ballon (`counter` : la force de cette transition, de 0 à 1), ils plongent
   * dans le dos de la défense et la passe en profondeur vaut davantage.
   */
  stayUp: boolean;
  counter: number;
  /** Le style de jeu (pour l'avantage de style : voir `setEdges` dans world.ts). */
  style?: Style;
  /** L'état d'esprit (pour le bloc bas et le contre d'une équipe dominée : voir `setEdges`). */
  mentality?: Mentality;
}

/** Le réglage d'une équipe sans consigne particulière. */
export const NEUTRAL_PLAN: TeamPlan = { line: 0, compact: 0.86, width: 1, pressFrom: 62, pressers: 1, pressGap: 1.2, direct: 0, risk: 1, tempo: 0.75, trap: false, attack: 0, stayUp: false, counter: 0 };

/** Traduit la tactique d'une équipe en réglages du terrain. */
export function planOf(t: Tactic | undefined): TeamPlan {
  if (!t) return { ...NEUTRAL_PLAN };
  const o = ordersOf(t);
  const plan: TeamPlan = { ...NEUTRAL_PLAN };
  // Hauteur de la défense : le bloc recule ou monte ; un bloc bas se resserre davantage.
  if (o.line === 'basse') {
    plan.line = -TUNE.lowLine;
    plan.compact = TUNE.lowCompact;
  } else if (o.line === 'haute') {
    plan.line = 2;
    plan.compact = 0.9;
  }
  // Largeur en attaque.
  plan.width = o.width === 'etroit' ? 0.8 : o.width === 'large' ? 1.2 : 1;
  // Pressing : bas, on attend dans son camp (le bloc recule un peu), on n'attaque le porteur que près de son but et on
  // le tient à distance ; haut, on le harcèle à deux jusque dans le camp adverse, mais on laisse relancer le gardien et
  // ses défenseurs (à moins de 40 mètres de leur but) : presser jusque-là ouvrait trop le jeu. Les blocs ne montent
  // ni ne descendent trop : deux blocs hauts ouvraient le jeu (plus de 4 buts par match), deux blocs bas le fermaient.
  if (o.press === 'bas') {
    plan.pressFrom = 34;
    plan.pressGap = TUNE.lowGap;
    plan.line -= 2;
  } else if (o.press === 'haut') {
    plan.pressFrom = 65;
    plan.pressers = 2;
    plan.pressGap = 1.3;
  }
  plan.direct = o.passing === 'long' ? 1 : o.passing === 'court' ? -1 : 0;
  plan.risk = t.mentality === 'offensif' ? 1.3 : t.mentality === 'defensif' ? TUNE.shyRisk : 1;
  // Le style donne le rythme : la contre-attaque joue vite, la possession pose le jeu.
  plan.tempo = t.style === 'contre' ? 0.45 : t.style === 'possession' ? TUNE.possTempo : 0.65;
  // La possession tient au ballon : elle craint davantage de le perdre ; la contre-attaque accepte le risque.
  plan.risk *= t.style === 'possession' ? TUNE.possRisk : t.style === 'contre' ? 1.15 : 1;
  // L'état d'esprit avance ou recule encore un peu le bloc, en défense comme en attaque.
  plan.line += t.mentality === 'offensif' ? 3 : t.mentality === 'defensif' ? -TUNE.shyLine : 0;
  plan.attack = t.mentality === 'offensif' ? 4 : t.mentality === 'defensif' ? -TUNE.shyAttack : 0;
  plan.style = t.style;
  plan.mentality = t.mentality;
  // La contre-attaque laisse ses attaquants devant et part vite à la récupération du ballon.
  plan.stayUp = t.style === 'contre';
  plan.counter = t.style === 'contre' ? TUNE.counter : 0;
  // Le piège du hors-jeu fait jouer la ligne un peu plus haut.
  plan.trap = !!o.trap;
  if (plan.trap) plan.line += 2;
  return plan;
}
