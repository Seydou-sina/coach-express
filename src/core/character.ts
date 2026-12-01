// Le caractère des joueurs. Un joueur sur deux environ a un trait marqué, qui pèse sur les cartons, la progression,
// le moral du groupe, les grands matchs ou sa forme. Le trait est tiré une fois pour toutes de l'identifiant du joueur :
// il ne change jamais, et les anciennes sauvegardes n'ont rien à convertir. Il vaut pour tous les clubs.
//
// Deux situations en naissent dans le club du joueur : un bon joueur laissé trop longtemps en tribune réclame du temps
// de jeu, puis son transfert ; un ambitieux appelé par un club plus huppé veut partir (voir hooks.ts).

import { hashSeed, makeRng, rnd, weighted } from './rng';
import type { Player } from './types';

export type TraitKey = 'meneur' | 'pro' | 'tete' | 'ambitieux' | 'grandsoir' | 'irregulier' | 'fidele';
export type Trait = TraitKey | null;

export const TRAITS: Record<TraitKey, { label: string; text: string; weight: number }> = {
  meneur: {
    label: 'Meneur',
    text: "Sur le terrain, toute l'équipe gagne un demi-point de niveau. Quand il joue, une défaite pèse moitié moins sur le moral du groupe.",
    weight: 7,
  },
  pro: {
    label: 'Professionnel',
    text: 'Progresse 15 % plus vite, récupère 10 % plus vite entre les matchs, prend moins de cartons.',
    weight: 10,
  },
  tete: {
    label: 'Tête brûlée',
    text: 'Prend bien plus de cartons, et se retrouve souvent au cœur des histoires de vestiaire.',
    weight: 8,
  },
  ambitieux: {
    label: 'Ambitieux',
    text: "Progresse 10 % plus vite, mais supporte mal la tribune, et voudra partir si un club plus huppé l'appelle.",
    weight: 9,
  },
  grandsoir: {
    label: 'Joueur des grands soirs',
    text: '+2 de niveau en coupe, en Coupe d’Europe, contre ton rival et contre les trois premiers.',
    weight: 7,
  },
  irregulier: {
    label: 'Irrégulier',
    text: 'Sa forme du moment pèse 60 % de plus, dans un sens comme dans l’autre.',
    weight: 7,
  },
  fidele: {
    label: 'Fidèle',
    text: 'Ne se plaint jamais d’être remplaçant et ne demande jamais à partir.',
    weight: 6,
  },
};
export const TRAIT_KEYS = Object.keys(TRAITS) as TraitKey[];
/** Part des joueurs sans trait marqué (même échelle que les poids). */
const NONE_WEIGHT = 46;

/** Les traits déjà tirés : on les demande des milliers de fois par match. */
const drawn = new Map<number, Trait>();
const WEIGHTS = [NONE_WEIGHT, ...TRAIT_KEYS.map((k) => TRAITS[k].weight)];

/** Le trait d'un joueur : tiré de son identifiant, toujours le même. */
export function traitOf(p: Pick<Player, 'id'>): Trait {
  let t = drawn.get(p.id);
  if (t === undefined) {
    const rng = makeRng(hashSeed(p.id, 47110));
    rnd(rng);
    const i = weighted(rng, WEIGHTS);
    t = i === 0 ? null : TRAIT_KEYS[i - 1];
    drawn.set(p.id, t);
  }
  return t;
}
export const hasTrait = (p: Pick<Player, 'id'>, t: TraitKey): boolean => traitOf(p) === t;

// ---------- En match ----------

/** Ce qu'apporte un meneur présent sur le terrain à toute son équipe (un seul compte). */
export const LEADER_LIFT = 0.5;
/** Ce que vaut un grand soir pour celui qui les aime. */
export const BIG_NIGHT = 2;

/**
 * Les points de niveau en plus qu'un joueur doit au caractère, le sien et celui de ses coéquipiers : le meneur sur le
 * terrain, le grand soir.
 */
export function traitLift(p: Pick<Player, 'id'>, team: { on: number[]; sentOff?: number[]; big?: boolean }): number {
  return leaderLift(team) + bigNight(p, team);
}

/** Ce que le meneur présent sur le terrain apporte à chacun (à calculer une fois par équipe). */
export function leaderLift(team: { on: number[]; sentOff?: number[] }): number {
  const off = team.sentOff ?? [];
  return team.on.some((id) => hasTrait({ id }, 'meneur') && !off.includes(id)) ? LEADER_LIFT : 0;
}

/** Ce qu'un grand soir apporte à ce joueur. */
export const bigNight = (p: Pick<Player, 'id'>, team: { big?: boolean }): number => (team.big && hasTrait(p, 'grandsoir') ? BIG_NIGHT : 0);

/** Le risque de carton d'un joueur (1 = normal). */
export function cardFactor(p: Pick<Player, 'id'>): number {
  const t = traitOf(p);
  return t === 'tete' ? 1.8 : t === 'pro' ? 0.65 : 1;
}

/** Ce que le caractère change au poids de la forme du moment. */
export const formFactor = (p: Pick<Player, 'id'>): number => (hasTrait(p, 'irregulier') ? 1.6 : 1);

// ---------- Entre les matchs ----------

/** Vitesse de progression (1 = normale). */
export function growthFactor(p: Pick<Player, 'id'>): number {
  const t = traitOf(p);
  return t === 'pro' ? 1.15 : t === 'ambitieux' ? 1.1 : 1;
}

/** Récupération entre les matchs (1 = normale). */
export const restFactor = (p: Pick<Player, 'id'>): number => (hasTrait(p, 'pro') ? 1.1 : 1);

/** Moral perdu par match passé en tribune quand on fait partie des meilleurs (le reste de l'effectif perd moitié moins). */
export function benchSting(p: Pick<Player, 'id'>): number {
  const t = traitOf(p);
  return t === 'fidele' ? 0.5 : t === 'ambitieux' ? 3 : 2;
}

/**
 * Au bout de combien de matchs d'affilée en tribune un des meilleurs joueurs réclame du temps de jeu ; null s'il ne
 * réclame jamais. Quatre matchs de plus sans jouer, il demande son transfert.
 */
export function patienceOf(p: Pick<Player, 'id'>): number | null {
  const t = traitOf(p);
  return t === 'fidele' ? null : t === 'ambitieux' ? 3 : 5;
}
export const PATIENCE_MORE = 4;
