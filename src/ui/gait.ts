// Le choix de l'allure : selon la vitesse du joueur et la direction où il va par rapport à son corps, la part de
// chaque mouvement de jambes (repos, marche, trot, course, sprint, recul, pas de côté), et la distance que couvre un
// cycle. Le cycle des jambes avance avec la distance parcourue, et non avec le temps : à la bonne longueur de cycle,
// le pied d'appui reste où il s'est posé au lieu de patiner.
// Rien ici ne dessine : le modèle 3D (playerModel.ts) applique ce mélange, et les tests le vérifient.

/** Une allure : la distance que couvre son cycle (mètres) et sa durée (secondes). */
export interface GaitClip {
  stride: number;
  duration: number;
}

/** Les allures qu'un corps sait jouer. Le trot, le sprint, le recul et les pas de côté peuvent manquer. */
export interface GaitSet {
  walk: GaitClip;
  run: GaitClip;
  trot?: GaitClip;
  sprint?: GaitClip;
  back?: GaitClip;
  left?: GaitClip;
  right?: GaitClip;
}

export interface GaitMix {
  /** La part de chaque mouvement : leur somme vaut 1. */
  still: number;
  walk: number;
  trot: number;
  run: number;
  sprint: number;
  back: number;
  left: number;
  right: number;
  /** La distance d'un cycle de jambes à cette allure (mètres), et le sens où il avance (−1 : la marche jouée à l'envers). */
  cycle: number;
  sign: 1 | -1;
}

export const newMix = (): GaitMix => ({ still: 1, walk: 0, trot: 0, run: 0, sprint: 0, back: 0, left: 0, right: 0, cycle: 1, sign: 1 });

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const natural = (g: GaitClip): number => g.stride / g.duration;

/** On passe de la marche au trot entre ces deux vitesses (m/s) : en dessous on marche, au-dessus on court. */
export const WALK_TO_TROT: [number, number] = [1.9, 2.5];
/** Sans trot (le mannequin de secours) : on passe de la marche à la course entre ces deux vitesses. */
const WALK_TO_RUN: [number, number] = [1.9, 3.6];
/** Les jambes ne tournent jamais plus vite que cela (cycles par seconde) : au-delà, on accepte un peu de glissement. */
export const MAX_CADENCE = 2.7;
/** Un cycle ne couvre jamais moins que cela (mètres) : à très petite vitesse, on ne piétine pas sur place. */
const MIN_CYCLE = 0.3;

/**
 * Le mélange des mouvements de jambes d'un joueur qui avance à `speed` (m/s sur le terrain) dans la direction `dir`
 * par rapport à son corps (radians : 0 droit devant, positif vers sa gauche, π en arrière). `size` : combien de fois
 * plus grand que nature il est dessiné. Un joueur agrandi garde la cadence d'un vrai joueur, et fait des pas plus
 * petits pour sa taille : ses pieds couvrent ainsi le même terrain sans patiner, au rythme du jeu.
 */
export function gaitMix(speed: number, dir: number, g: GaitSet, out: GaitMix = newMix(), size = 1): GaitMix {
  const c = Math.cos(dir);
  const s = Math.sin(dir);
  // La part de chaque direction : devant, derrière, à gauche, à droite (leur somme vaut 1).
  let fwd = c > 0 ? c * c : 0;
  let back = c < 0 ? c * c : 0;
  let left = s > 0 ? s * s : 0;
  let right = s < 0 ? s * s : 0;
  out.sign = 1;
  // Sans pas de côté : on avance ou on recule. Sans recul : la marche jouée à l'envers, à petite allure.
  if (!g.left || !g.right) {
    fwd = c >= -0.2 ? 1 : 0;
    back = 1 - fwd;
    left = right = 0;
  }
  const reversed = !g.back && back > 0.5;
  if (!g.back) {
    out.sign = reversed ? -1 : 1;
    fwd = 1;
    back = 0;
  }

  // --- Devant : de la marche au sprint, selon la vitesse ---
  const nWalk = natural(g.walk);
  const nRun = natural(g.run);
  let walk = 1;
  let trot = 0;
  let run = 0;
  let sprint = 0;
  if (reversed) {
    // On ne court pas à reculons.
  } else if (g.trot) {
    const nTrot = natural(g.trot);
    trot = smooth(WALK_TO_TROT[0], WALK_TO_TROT[1], speed);
    walk = 1 - trot;
    run = trot * clamp01((speed - nTrot) / (nRun - nTrot));
    trot -= run;
  } else {
    run = smooth(WALK_TO_RUN[0], WALK_TO_RUN[1], speed);
    walk = 1 - run;
  }
  if (g.sprint && run > 0) {
    sprint = run * clamp01((speed - nRun) / (natural(g.sprint) - nRun));
    run -= sprint;
  }
  const strideFwd = walk * g.walk.stride + trot * (g.trot?.stride ?? 0) + run * g.run.stride + sprint * (g.sprint?.stride ?? 0);

  // --- L'ampleur : à petite vitesse, les pas raccourcissent (le repos s'y mêle) avant de ralentir ---
  const slowest = fwd * nWalk + back * (g.back ? natural(g.back) : nWalk) + left * (g.left ? natural(g.left) : nWalk) + right * (g.right ? natural(g.right) : nWalk);
  const move = smooth(0.08, 0.3, speed) * Math.min(1, Math.sqrt(speed / slowest));
  // L'ampleur des pas à l'écran : celle de l'allure, ramenée à la taille du dessin.
  const amp = move / Math.max(1, size);
  out.still = 1 - amp;
  out.walk = amp * fwd * walk;
  out.trot = amp * fwd * trot;
  out.run = amp * fwd * run;
  out.sprint = amp * fwd * sprint;
  out.back = amp * back;
  out.left = amp * left;
  out.right = amp * right;
  const stride = fwd * strideFwd + back * (g.back?.stride ?? 0) + left * (g.left?.stride ?? 0) + right * (g.right?.stride ?? 0);
  out.cycle = Math.max(MIN_CYCLE, move * stride, speed / MAX_CADENCE);
  return out;
}

/** L'avance du cycle des jambes (de 0 à 1) d'un joueur qui parcourt `distance` mètres à cette allure, à sa taille `tall` (1 : 1,80 m). */
export const strideStep = (mix: GaitMix, distance: number, tall = 1): number => (mix.sign * distance) / (mix.cycle * tall);

/**
 * Le pied qui passe devant, et où il en est : le cycle met le pied gauche sous la hanche à 0,5, donc le pied droit
 * passe devant le corps à ce moment-là, et le gauche une moitié de cycle plus tard (à 0). Sert à la conduite de balle :
 * le ballon est poussé par le pied qui avance.
 */
export const swingFoot = (stride: number): 'left' | 'right' => (stride >= 0.25 && stride < 0.75 ? 'right' : 'left');
