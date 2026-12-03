// Le caractère des joueurs. Un joueur sur deux environ a un trait marqué, qui pèse sur les cartons, la progression,
// le moral du groupe, les grands matchs ou sa forme. Le trait est tiré une fois pour toutes de l'identifiant du joueur :
// il ne change jamais, et les anciennes sauvegardes n'ont rien à convertir. Il vaut pour tous les clubs.
//
// Deux situations en naissent dans le club du joueur : un bon joueur laissé trop longtemps en tribune réclame du temps
// de jeu, puis son transfert ; un ambitieux appelé par un club plus huppé veut partir (voir hooks.ts).

import { originOf } from './origin';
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
  // Un joueur invité (voir origin.ts) garde le trait de son identifiant d'origine.
  const id = originOf(p.id);
  let t = drawn.get(id);
  if (t === undefined) {
    const rng = makeRng(hashSeed(id, 47110));
    rnd(rng);
    const i = weighted(rng, WEIGHTS);
    t = i === 0 ? null : TRAIT_KEYS[i - 1];
    drawn.set(id, t);
  }
  return t;
}
export const hasTrait = (p: Pick<Player, 'id'>, t: TraitKey): boolean => traitOf(p) === t;

// ---------- En match ----------

/** Ce qu'apporte un meneur présent sur le terrain à toute son équipe (un seul compte). */
export const LEADER_LIFT = 0.5;
/** Ce que vaut un grand soir pour celui qui les aime le plus. */
export const BIG_NIGHT = 2;

/**
 * Les points de niveau en plus qu'un joueur doit au caractère, le sien et celui de ses coéquipiers : le meneur sur le
 * terrain, le grand soir.
 */
export function traitLift(p: Pick<Player, 'id'>, team: { on: number[]; sentOff?: number[]; big?: boolean; spirit?: number }): number {
  // La cohésion du vestiaire (voir dressing.ts) s'y ajoute pour l'équipe du joueur.
  return leaderLift(team) + bigNight(p, team) + (team.spirit ?? 0);
}

/** Ce que le meneur présent sur le terrain apporte à chacun (à calculer une fois par équipe). */
export function leaderLift(team: { on: number[]; sentOff?: number[] }): number {
  const off = team.sentOff ?? [];
  return team.on.some((id) => hasTrait({ id }, 'meneur') && !off.includes(id)) ? LEADER_LIFT : 0;
}

/**
 * Ce qu'un grand soir change pour ce joueur : de −2 à +2 points de niveau, selon son goût des grands matchs (une note
 * cachée, voir plus bas). Le joueur des grands soirs y gagne toujours ses 2 points.
 */
export const bigNight = (p: Pick<Player, 'id'>, team: { big?: boolean }): number => (team.big ? bigSwing(p) : 0);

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

// ---------- Les notes cachées ----------
//
// Trois choses qu'on ne lit sur aucune fiche avant d'avoir vu jouer le joueur : sa régularité (joue-t-il toujours à son
// niveau ?), son goût des grands matchs, et sa robustesse (se blesse-t-il souvent ?). Chacune a cinq degrés, tirés une
// fois pour toutes de son identifiant, comme son trait, et en accord avec lui : un irrégulier l'est, un professionnel
// est régulier, un joueur des grands soirs les aime. Le club les découvre en le faisant jouer (voir `knows`).

export type HiddenKey = 'reg' | 'big' | 'rob';
export const HIDDEN_KEYS: HiddenKey[] = ['reg', 'big', 'rob'];
export const HIDDEN_LABEL: Record<HiddenKey, string> = { reg: 'Régularité', big: 'Grands matchs', rob: 'Robustesse' };
/** Ce qu'on en dit, du degré 1 au degré 5. */
export const HIDDEN_WORDS: Record<HiddenKey, readonly [string, string, string, string, string]> = {
  reg: ['Très irrégulier', 'Irrégulier', 'Dans la moyenne', 'Régulier', 'Un métronome'],
  big: ['Se cache dans les grands matchs', 'Moins bon dans les grands matchs', 'Égal à lui-même', 'Aime les grands matchs', 'Se sublime dans les grands matchs'],
  rob: ['Très fragile', 'Fragile', 'Dans la moyenne', 'Solide', 'Jamais blessé'],
};
/** Ce que change chaque note, en une phrase. */
export const HIDDEN_TEXT: Record<HiddenKey, string> = {
  reg: 'Son niveau varie plus ou moins d’un match à l’autre.',
  big: 'En coupe, en Coupe d’Europe, contre ton rival et contre les trois premiers.',
  rob: 'Son risque de blessure en match.',
};

export type Degree = 1 | 2 | 3 | 4 | 5;
/** La part de chaque degré parmi les joueurs sans trait qui en décide. */
const DEGREE_ODDS = [10, 22, 36, 22, 10];
/** Pour les grands matchs : un peu moins de bons, les joueurs des grands soirs occupant déjà le degré 5. */
const BIG_ODDS = [12, 24, 38, 20, 6];

const hiddenDrawn = new Map<number, Record<HiddenKey, Degree>>();

/** Les trois notes cachées d'un joueur : tirées de son identifiant, toujours les mêmes. */
export function hiddenOf(p: Pick<Player, 'id'>): Record<HiddenKey, Degree> {
  const id = originOf(p.id);
  let h = hiddenDrawn.get(id);
  if (!h) {
    const rng = makeRng(hashSeed(id, 61803));
    const t = traitOf({ id });
    const draw = (odds: number[]): Degree => (weighted(rng, odds) + 1) as Degree;
    const reg = draw(DEGREE_ODDS);
    const big = draw(BIG_ODDS);
    const rob = draw(DEGREE_ODDS);
    h = {
      // Un irrégulier l'est (degré 1 ou 2), un professionnel est régulier (4 ou 5).
      reg: t === 'irregulier' ? (reg <= 3 ? 1 : 2) : t === 'pro' ? (reg >= 3 ? 5 : 4) : reg,
      big: t === 'grandsoir' ? 5 : big,
      // Un professionnel s'entretient : jamais fragile.
      rob: t === 'pro' && rob < 3 ? 3 : rob,
    };
    hiddenDrawn.set(id, h);
  }
  return h;
}

/** De combien de points de niveau un joueur peut s'écarter de son niveau un jour donné, selon sa régularité. */
const DAY_SWING: Record<Degree, number> = { 1: 2.4, 2: 1.6, 3: 1, 4: 0.5, 5: 0.2 };
/**
 * Le jour du joueur : ce match-là, il est au-dessus ou en dessous de son niveau, de plus ou moins de points selon sa
 * régularité. Tiré de son identifiant et de la graine du match : le même match redonne le même jour.
 */
export function dayNoise(id: number, matchSeed: number): number {
  // Demandé à chaque minute de chaque match pour chaque joueur : les jours du match en cours sont gardés.
  if (matchSeed !== daySeed) {
    daySeed = matchSeed;
    days.clear();
  }
  let day = days.get(id);
  if (day === undefined) {
    day = (rnd(makeRng(hashSeed(originOf(id), matchSeed, 9091))) * 2 - 1) * DAY_SWING[hiddenOf({ id }).reg];
    days.set(id, day);
  }
  return day;
}
let daySeed = NaN;
const days = new Map<number, number>();

/** Ce qu'un grand match change au niveau d'un joueur : de −2 (il s'y cache) à +2 (il s'y sublime). */
export const bigSwing = (p: Pick<Player, 'id'>): number => hiddenOf(p).big - 3;

/** Le risque de blessure d'un joueur, par rapport à un joueur ordinaire (1). */
const FRAILTY: Record<Degree, number> = { 1: 1.7, 2: 1.3, 3: 1, 4: 0.75, 5: 0.55 };
export const frailty = (p: Pick<Player, 'id'>): number => FRAILTY[hiddenOf(p).rob];

// ---------- Ce que le club sait de ses joueurs ----------

/** Combien de matchs joués sous tes ordres il faut pour connaître chaque note (pour les grands matchs : de grands matchs). */
export const REVEAL_AFTER: Record<HiddenKey, number> = { reg: 8, big: 3, rob: 12 };
/** Le rang de chaque note dans `Player.told` (ce qu'un rapport a déjà appris au club). */
const TOLD_BIT: Record<HiddenKey, number> = { reg: 1, big: 2, rob: 4 };

/** Le club connaît-il cette note du joueur ? Il l'a vu assez jouer, ou un rapport la lui a apprise. */
export function knows(p: Pick<Player, 'seen' | 'seenBig' | 'told'>, k: HiddenKey): boolean {
  if ((p.told ?? 0) & TOLD_BIT[k]) return true;
  return (k === 'big' ? (p.seenBig ?? 0) : (p.seen ?? 0)) >= REVEAL_AFTER[k];
}
/** Combien de matchs (de grands matchs, pour cette note-là) il reste à lui voir jouer avant de la connaître. */
export const matchesToKnow = (p: Pick<Player, 'seen' | 'seenBig' | 'told'>, k: HiddenKey): number =>
  knows(p, k) ? 0 : REVEAL_AFTER[k] - (k === 'big' ? (p.seenBig ?? 0) : (p.seen ?? 0));
/** Un rapport (un scout, une visite médicale) apprend une note au club. */
export function tell(p: Pick<Player, 'told'>, k: HiddenKey): void {
  p.told = (p.told ?? 0) | TOLD_BIT[k];
}

/**
 * Un joueur du club vient de jouer un match : le club l'a vu une fois de plus. Renvoie les notes qu'il vient de
 * découvrir.
 */
export function watch(p: Pick<Player, 'seen' | 'seenBig' | 'told'>, big: boolean): HiddenKey[] {
  const before = HIDDEN_KEYS.filter((k) => knows(p, k));
  p.seen = (p.seen ?? 0) + 1;
  if (big) p.seenBig = (p.seenBig ?? 0) + 1;
  return HIDDEN_KEYS.filter((k) => knows(p, k) && !before.includes(k));
}
