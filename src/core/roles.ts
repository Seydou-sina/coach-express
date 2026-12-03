// Les rôles : à chaque place de sa formation, l'entraîneur peut demander à son joueur une façon de jouer. Un latéral
// offensif monte dédoubler, un défensif reste derrière ; un ailier débordant reste dans son couloir et centre, un
// ailier intérieur repique vers l'axe et tire ; un avant-centre en pivot décroche et garde le ballon, un attaquant de
// profondeur prend sans cesse le dos de la défense… Sans rôle choisi, le joueur joue comme le veut son poste.
//
// Les rôles appartiennent à la place, pas au joueur : un remplaçant qui entre prend le rôle de la place. Ils sont gardés
// pour chaque formation (revenir à une formation rend ses rôles). Seul le noyau spatial en tient compte : le moteur par
// temps forts ne connaît pas les positions.

import type { Spot } from './attributes';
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
  /** La distance (mètres) à laquelle il marque son attaquant, en plus ou en moins. */
  markGap?: number;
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

/** La tactique avec ce rôle à la place `i` de sa formation (null : le jeu de son poste, sans rôle particulier). */
export function withRole(t: Tactic, i: number, role: PlayRole | null): Tactic {
  const f: FormationId = t.formation;
  const list = [...(t.roles?.[f] ?? Array<PlayRole | null>(11).fill(null))];
  while (list.length < 11) list.push(null);
  list[i] = role;
  return { ...t, roles: { ...t.roles, [f]: list } };
}
