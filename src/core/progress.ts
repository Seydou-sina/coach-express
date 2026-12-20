// La progression des joueurs du club : une jauge visible, de 0 à 100. L'entraînement de chaque journée et chaque match
// joué la remplissent ; pleine, le joueur gagne un point dans une note et la jauge repart avec le surplus.
// Un jeune à fort potentiel qui enchaîne les matchs la remplit bien plus vite ; un remplaçant qui ne joue pas avance
// lentement. (Les joueurs des autres clubs gardent le tirage au sort d'economy.ts, de même vitesse moyenne.)

import { growthFactor } from './character';
import { pickStat, STATS } from './development';
import { trainingBoost } from './values';
import { ovr } from './ratings';
import { weighted, type Rng } from './rng';
import { credit, trainingBonus } from './staff';
import type { Game, Player, Pos, StatKey } from './types';
import { round1 } from './util';
import { userSquad } from './league';
import { drillAfterRound, familyTilt, loadFactors } from './training';

/** Les notes qui progressent le plus à chaque poste (attaque, défense, physique, mental). */
export const GROW: Record<Pos, number[]> = {
  G: [0, 6, 1, 3],
  D: [0.5, 6, 2.5, 1.5],
  M: [3, 3, 2, 2],
  A: [6, 0.3, 2.5, 1.5],
};

export const GAUGE = 100;
/** Une journée pleine se partage entre l'entraînement (pour tous) et le match (pour ceux qui le jouent). */
export const TRAIN_SHARE = 0.4;
export const MATCH_SHARE = 0.6;
/** Âge jusqu'auquel un joueur est « jeune » : il progresse trois fois plus vite, et profite des matchs enchaînés. */
export const YOUNG = 23;
/** Âge après lequel un joueur ne progresse plus. */
export const LAST_AGE = 28;

// L'intensité de l'entraînement vient du programme de la semaine : sa charge (voir training.ts).

// ---------- Ce qui remplit la jauge ----------

/** L'entraîneur particulier (voir individual.ts) : tous les progrès du joueur qu'il suit vont 1,5 fois plus vite. */
export const TUTOR_BOOST = 1.5;
export const tutorBoost = (g: Game, p: Player): number => {
  const t = g.tutor;
  return t && t.playerId === p.id && t.left > 0 && t.club === g.userClubId && p.clubId === g.userClubId ? TUTOR_BOOST : 1;
};

/** Pourquoi un joueur ne progresse plus : trop âgé, ou arrivé à son potentiel. Null s'il progresse. */
export const stuck = (p: Player): 'age' | 'pot' | null => (p.age > LAST_AGE ? 'age' : ovr(p) >= p.pot ? 'pot' : null);

/**
 * Les points de jauge d'une journée pleine (entraînement et match), hors bonus : 33 pour un jeune, 10 après 23 ans,
 * et de moins en moins à mesure que le joueur est fort (pleine vitesse jusqu'à 72, quatre fois plus lent à 88).
 */
export function baseRate(p: Player): number {
  if (stuck(p)) return 0;
  return GAUGE * (p.age <= YOUNG ? 0.33 : 0.1) * Math.max(0.15, Math.min(1, (94 - ovr(p)) / 22));
}

/** Matchs joués d'affilée à partir desquels un jeune est au maximum de son élan. */
export const STREAK_FULL = 6;
/**
 * L'élan d'un jeune qui joue : sa part de match grossit de 10 % par match enchaîné (jusqu'à +50 % au 6e d'affilée), et
 * de sa marge de progression (jusqu'à +25 % à 10 points de son potentiel). Il faut au moins 3 points de marge.
 */
export function youthBoost(p: Player, streak: number): number {
  const margin = p.pot - ovr(p);
  if (p.age > YOUNG || margin < 3) return 1;
  return (1 + 0.1 * Math.max(0, Math.min(STREAK_FULL, streak) - 1)) * (1 + Math.min(0.25, margin / 40));
}

/** Ce qu'une note de match ajoute ou retire à la jauge : +3 par point au-dessus de 6,5 (de −5 à +9). */
export const ratingBonus = (rating: number | undefined): number => (rating === undefined ? 0 : Math.max(-5, Math.min(9, (rating - 6.5) * 3)));

/**
 * La part de chaque note dans les progrès du joueur : son axe de travail d'abord (70 %), le reste selon son poste et
 * les séances de la semaine (une famille travaillée revient un peu plus souvent, voir training.ts).
 */
function mix(g: Game, p: Player): number[] {
  const tilt = familyTilt(g, p);
  const weights = GROW[p.pos].map((x, i) => x * tilt[STATS[i]]);
  const total = weights.reduce((s, x) => s + x, 0);
  const byPost = weights.map((x) => x / total);
  if (!p.focus) return byPost;
  return byPost.map((x, i) => (STATS[i] === p.focus ? 0.7 : 0) + 0.3 * x);
}

/** Ce que les préparateurs ajoutent à la jauge de ce joueur : le bonus de chacun, pesé par la part de sa note. */
export function coachShare(g: Game, p: Player, bonus: Record<StatKey, number>): number {
  return mix(g, p).reduce((s, x, i) => s + x * bonus[STATS[i]], 0);
}

/**
 * Ce que gagne la jauge d'un joueur du club pour une journée : l'entraînement, le match s'il l'a joué (avec sa note),
 * et à part ce qui vient des préparateurs. `streak` : ses matchs joués d'affilée, celui-ci compris.
 */
export function gaugeGain(g: Game, p: Player, played: boolean, streak: number, rating?: number, training = true): { own: number; coach: number } {
  // Le caractère : un professionnel ou un ambitieux progresse plus vite (voir character.ts) ; l'entraîneur particulier aussi.
  const rate = baseRate(p) * trainingBoost(g) * growthFactor(p) * tutorBoost(g, p);
  if (rate <= 0) return { own: 0, coach: 0 };
  const train = training ? rate * TRAIN_SHARE * loadFactors(g).gauge : 0;
  const match = played ? Math.max(0, rate * MATCH_SHARE * youthBoost(p, streak) + ratingBonus(rating)) : 0;
  const own = train + match;
  return { own, coach: own * coachShare(g, p, trainingBonus(g)) };
}

/** Dans combien de matchs (s'il les joue tous) le joueur gagnera son prochain point ; null s'il ne progresse plus. */
export function nextPointIn(g: Game, p: Player): number | null {
  if (stuck(p)) return null;
  let prog = p.prog ?? 0;
  let streak = p.streak ?? 0;
  for (let n = 1; n <= 40; n++) {
    streak++;
    const gain = gaugeGain(g, p, true, streak);
    prog += gain.own + gain.coach;
    if (prog >= GAUGE) return n;
  }
  return null;
}

export type Gain = { playerId: number; stat: StatKey; coach?: boolean };

/** Ajoute à la jauge, et donne les points gagnés quand elle déborde. */
function fill(g: Game, p: Player, gain: { own: number; coach: number }, rng: Rng, bonus: Record<StatKey, number>): Gain[] {
  if (gain.own + gain.coach <= 0) return [];
  p.prog = (p.prog ?? 0) + gain.own + gain.coach;
  p.progCoach = (p.progCoach ?? 0) + gain.coach;
  const out: Gain[] = [];
  while (p.prog >= GAUGE && !stuck(p)) {
    // Sans les préparateurs, la jauge ne serait pas encore pleine : ce point leur est dû, dans une note qu'ils encadrent.
    const coached = p.prog - p.progCoach < GAUGE;
    p.prog -= GAUGE;
    if (coached) p.progCoach = p.prog;
    const stat = pickGrowth(g, p, rng, coached ? bonus : null);
    if (!stat) continue;
    p[stat]++;
    out.push(coached ? { playerId: p.id, stat, coach: true } : { playerId: p.id, stat });
    if (coached) credit(g, 'coached');
  }
  // Arrivé à son potentiel : la jauge ne garde pas un point d'avance.
  if (stuck(p)) p.prog = Math.min(p.prog, GAUGE - 1);
  p.prog = round1(p.prog);
  p.progCoach = round1(Math.min(p.progCoach, p.prog));
  if (!p.progCoach) delete p.progCoach;
  return out;
}

/** La note qui gagne le point : celle d'un préparateur si le point lui est dû, sinon l'axe de travail ou le poste. */
function pickGrowth(g: Game, p: Player, rng: Rng, bonus: Record<StatKey, number> | null): StatKey | null {
  if (bonus) {
    const w = mix(g, p).map((x, i) => (p[STATS[i]] >= 99 ? 0 : x * bonus[STATS[i]]));
    if (w.some((x) => x > 0)) return STATS[weighted(rng, w)];
  }
  const tilt = familyTilt(g, p);
  const byPost = GROW[p.pos].map((x, i) => x * tilt[STATS[i]]);
  for (let tries = 0; tries < 6; tries++) {
    const stat = pickStat(p, rng, byPost);
    if (p[stat] < 99) return stat;
  }
  return null;
}


/**
 * Après une journée de championnat : l'entraînement pour tout l'effectif, le match pour ceux qui l'ont joué (leurs
 * matchs d'affilée comptent ; un match manqué remet la série à zéro). Renvoie les points gagnés.
 */
export function progressAfterRound(g: Game, played: Set<number>, ratings: Map<number, number>, rng: Rng): Gain[] {
  if (g.userClubId < 0) return [];
  const bonus = trainingBonus(g);
  const gains: Gain[] = [];
  // Les séances de la semaine spécialisent ceux qui les suivent (voir training.ts).
  drillAfterRound(g, userSquad(g));
  for (const p of userSquad(g)) {
    const on = played.has(p.id);
    if (on) p.streak = (p.streak ?? 0) + 1;
    else delete p.streak;
    gains.push(...fill(g, p, gaugeGain(g, p, on, p.streak ?? 0, ratings.get(p.id)), rng, bonus));
  }
  return gains;
}

/**
 * Une séance de stage (voir camp.ts) ou une séance particulière (voir individual.ts) : `days` journées pleines d'un coup,
 * préparateurs et entraîneur particulier compris. Renvoie les points de jauge gagnés et les points de note qu'ils donnent.
 */
export function progressInCamp(g: Game, p: Player, days: number, rng: Rng): { gauge: number; gains: Gain[] } {
  const gain = daysGain(g, p, days);
  if (gain.own <= 0) return { gauge: 0, gains: [] };
  return { gauge: round1(gain.own + gain.coach), gains: fill(g, p, gain, rng, trainingBonus(g)) };
}

/** Ce que `days` journées pleines d'entraînement remplissent de sa jauge : sa part, et celle des préparateurs. */
export function daysGain(g: Game, p: Player, days: number): { own: number; coach: number } {
  const rate = baseRate(p) * trainingBoost(g) * growthFactor(p) * tutorBoost(g, p);
  if (rate <= 0 || days <= 0) return { own: 0, coach: 0 };
  const own = rate * days;
  return { own, coach: own * coachShare(g, p, trainingBonus(g)) };
}

/** Après un match de coupe : seuls ceux qui l'ont joué avancent (pas d'entraînement en plus, et la série continue). */
export function progressAfterCup(g: Game, played: number[], ratings: Map<number, number>, rng: Rng): Gain[] {
  if (g.userClubId < 0) return [];
  const on = new Set(played);
  const bonus = trainingBonus(g);
  const gains: Gain[] = [];
  for (const p of userSquad(g)) {
    if (!on.has(p.id)) continue;
    p.streak = (p.streak ?? 0) + 1;
    gains.push(...fill(g, p, gaugeGain(g, p, true, p.streak, ratings.get(p.id), false), rng, bonus));
  }
  return gains;
}
