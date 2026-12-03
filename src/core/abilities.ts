// Les capacités spéciales. Trois joueurs sur dix en ont une : un geste qu'ils font mieux que les autres, quel que soit
// leur niveau. Elle se voit sur leur fiche (ce n'est pas une note cachée) et compte dans les matchs.
//
// Comme le poste précis et les notes détaillées, la capacité est tirée une fois pour toutes de l'identifiant du joueur :
// les sauvegardes n'ont rien à garder. Elle dépend de son poste précis (un gardien arrête les penalties, il ne les tire
// pas) : un joueur reconverti sur une autre ligne peut donc en changer, ou la perdre.

import { spotOf, type Spot } from './attributes';
import { hashSeed, makeRng, rnd } from './rng';
import type { Player } from './types';

export type AbilityKey =
  | 'coupfranc' | 'penalty' | 'centreur' | 'renard' | 'loin' | 'dribbleur' | 'passeur'
  | 'tacleur' | 'aerien' | 'infatigable' | 'parepenalty' | 'libero';

export const ABILITIES: Record<AbilityKey, { label: string; text: string }> = {
  coupfranc: { label: 'Tireur de coups francs', text: 'Ses coups francs directs sont bien plus précis, et il les place loin du gardien.' },
  penalty: { label: 'Tireur de penalties', text: 'Il transforme ses penalties plus souvent que les autres.' },
  centreur: { label: 'Centreur', text: 'Ses centres et ses corners arrivent là où il les veut.' },
  renard: { label: 'Renard des surfaces', text: 'À moins de douze mètres du but, il cadre et place ses tirs bien mieux.' },
  loin: { label: 'Frappe de loin', text: 'Il tente sa chance de bien plus loin que les autres, et ses tirs lointains sont plus précis.' },
  dribbleur: { label: 'Dribbleur', text: 'On lui prend le ballon dans les pieds bien moins souvent.' },
  passeur: { label: 'Dernière passe', text: 'Ses passes en profondeur prennent la défense à contre-pied : elles trouvent plus souvent le coureur.' },
  tacleur: { label: 'Récupérateur', text: 'Il gagne plus de duels face au porteur du ballon, et commet moins de fautes.' },
  aerien: { label: 'Roi des airs', text: 'Il gagne plus de duels aériens, en attaque comme en défense, et ses têtes sont plus précises.' },
  infatigable: { label: 'Infatigable', text: 'Il se fatigue bien moins vite pendant le match.' },
  parepenalty: { label: 'Pare-penalties', text: 'Face à lui, les penalties sont manqués plus souvent.' },
  libero: { label: 'Gardien libéro', text: 'Il sort bien plus loin de son but au-devant des ballons en profondeur.' },
};
export const ABILITY_KEYS = Object.keys(ABILITIES) as AbilityKey[];

/** La part des joueurs qui ont une capacité spéciale. */
export const ABILITY_SHARE = 0.3;

/** Les capacités possibles à chaque poste. */
const BY_SPOT: Record<Spot, readonly AbilityKey[]> = {
  GB: ['parepenalty', 'libero'],
  DG: ['centreur', 'infatigable', 'tacleur'],
  DC: ['aerien', 'tacleur', 'aerien', 'tacleur', 'passeur'],
  DD: ['centreur', 'infatigable', 'tacleur'],
  MDC: ['tacleur', 'infatigable', 'passeur', 'tacleur'],
  MG: ['centreur', 'dribbleur', 'coupfranc', 'infatigable'],
  MC: ['passeur', 'loin', 'infatigable', 'coupfranc', 'tacleur'],
  MD: ['centreur', 'dribbleur', 'coupfranc', 'infatigable'],
  MOC: ['passeur', 'loin', 'coupfranc', 'dribbleur', 'penalty'],
  AG: ['dribbleur', 'centreur', 'loin', 'dribbleur'],
  BU: ['renard', 'aerien', 'penalty', 'loin', 'renard'],
  AD: ['dribbleur', 'centreur', 'loin', 'dribbleur'],
};

type Who = Pick<Player, 'id' | 'pos' | 'spot' | 'detailSeed'>;
const drawn = new Map<string, AbilityKey | null>();

/** La capacité spéciale d'un joueur, ou null s'il n'en a pas : tirée de son identifiant, selon son poste précis. */
export function abilityOf(p: Who): AbilityKey | null {
  const spot = spotOf(p);
  const seed = p.detailSeed ?? p.id;
  const key = `${seed}:${spot}`;
  let a = drawn.get(key);
  if (a === undefined) {
    const rng = makeRng(hashSeed(seed, 16180));
    // Les deux tirages se font toujours, dans le même ordre : changer de poste ne change pas qui a une capacité.
    const has = rnd(rng) < ABILITY_SHARE;
    const pick = rnd(rng);
    const list = BY_SPOT[spot];
    a = has ? list[Math.floor(pick * list.length)] : null;
    drawn.set(key, a);
  }
  return a;
}
export const hasAbility = (p: Who, a: AbilityKey): boolean => abilityOf(p) === a;

// ---------- Ce que chaque capacité change, dans les deux moteurs de match ----------

/** Dans le noyau spatial (les joueurs y sont vraiment sur le terrain). */
export const ABILITY_EFFECT = {
  /** Coup franc direct : l'imprécision du tir (1 = celle d'un autre joueur), la part de tirs placés en plus, et son envie de tirer. */
  coupfranc: { spread: 0.55, placed: 0.25, want: 1.5 },
  /** Penalty : la chance de marquer en plus. */
  penalty: { score: 0.08 },
  /** Centre et corner : l'imprécision, et la chance qu'il estime avoir de servir son coéquipier en plus. */
  centreur: { spread: 0.6, deliver: 0.08 },
  /** À moins de `within` mètres du but : l'imprécision, les tirs placés en plus. */
  renard: { within: 12, spread: 0.72, placed: 0.15 },
  /**
   * À plus de `beyond` mètres : l'imprécision, et la part du seuil de tir qu'il garde. Dans le noyau, on ne tire guère
   * au-delà de douze mètres : lui tente sa chance jusqu'à vingt mètres environ.
   */
  loin: { beyond: 14, spread: 0.68, threshold: 0.4 },
  /** La chance qu'on lui prenne le ballon dans un duel, en moins. */
  dribbleur: { duel: 0.1 },
  /**
   * Passe en profondeur : l'imprécision, et le temps (secondes) que les défenseurs pris à contre-pied mettent à se
   * retourner (0,45 pour la passe d'un autre joueur).
   */
  passeur: { spread: 0.6, turn: 0.8 },
  /** Sa chance de prendre le ballon dans un duel en plus, et la part de ses fautes qu'il commet encore. */
  tacleur: { duel: 0.1, fouls: 0.7 },
  /** Duel aérien : sa chance en plus ; l'imprécision de ses têtes au but. */
  aerien: { duel: 0.12, spread: 0.78 },
  /** La part de la fatigue d'un autre joueur. */
  infatigable: { drain: 0.7 },
  /** Penalty face à lui : la chance de marquer en moins. */
  parepenalty: { score: 0.1 },
  /** Jusqu'où il sort de plus (mètres). */
  libero: { reach: 6 },
} as const;

/** Les façons de marquer du moteur par temps forts (voir match.ts) que chaque capacité favorise, et de combien. */
const PLAY_BOOST: Partial<Record<AbilityKey, { plays: readonly string[]; boost: number }>> = {
  coupfranc: { plays: ['freekick'], boost: 1.5 },
  penalty: { plays: ['penalty'], boost: 1.08 },
  renard: { plays: ['combo', 'through'], boost: 1.15 },
  loin: { plays: ['long'], boost: 1.3 },
  dribbleur: { plays: ['solo'], boost: 1.2 },
  aerien: { plays: ['cross', 'corner', 'farpost', 'fkcross'], boost: 1.2 },
};

/**
 * Dans le moteur par temps forts : ce que la capacité du tireur change à sa chance de marquer selon la façon dont
 * l'occasion est amenée (1 : rien). Les capacités qui ne tiennent pas à la frappe (centreur, dernière passe,
 * récupérateur, infatigable, gardien libéro) n'y comptent pas : ce moteur ne connaît pas les positions.
 */
export function playBoost(shooter: Who | undefined, play: string): number {
  const a = shooter ? abilityOf(shooter) : null;
  const b = a ? PLAY_BOOST[a] : undefined;
  return b && b.plays.includes(play) ? b.boost : 1;
}
/** Ce que le gardien adverse change à la chance de marquer un penalty (1 : rien). */
export const keeperBoost = (keeper: Who | undefined, play: string): number =>
  play === 'penalty' && keeper && hasAbility(keeper, 'parepenalty') ? 0.88 : 1;
