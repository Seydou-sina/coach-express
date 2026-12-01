// La conduite de balle. Le match tient le ballon collé à 70 cm devant son porteur : c'est juste pour le jeu, mais à
// l'écran un ballon soudé au joueur ne ressemble pas à du football. Ici, on dessine ce que fait un vrai porteur : il
// pousse le ballon du pied qui avance, le ballon file devant lui, ralentit, et il le retouche quelques foulées plus
// loin — tout près quand il trottine, loin devant quand il sprinte. Le ballon retrouve sa vraie place à temps pour
// chaque passe, chaque tir, et dès qu'il change de pieds.
// Rien ici ne change le match : ce n'est que l'endroit où l'on dessine le ballon.

import { swingFoot } from './gait';

interface Pt {
  x: number;
  y: number;
}

/** La distance où le match tient le ballon devant son porteur (mètres), et l'écart qu'on tolère pour le reconnaître. */
const HELD_AT = 0.7;
const HELD_SLACK = 0.16;

/**
 * Qui a le ballon dans les pieds : le joueur devant qui le ballon roule, au sol, à la distance où le match le tient.
 * `prev` : le porteur de l'image d'avant, qu'on garde tant qu'il n'est pas clairement dépossédé.
 */
export function carrierOf(pos: readonly (readonly Pt[])[], ball: Pt, z: number, prev: { side: number; idx: number } | null): { side: 0 | 1; idx: number } | null {
  if (z > 0.12) return null;
  let best: { side: 0 | 1; idx: number } | null = null;
  let least = HELD_SLACK;
  for (const side of [0, 1] as const) {
    const team = pos[side];
    if (!team) continue;
    for (let idx = 0; idx < team.length; idx++) {
      const off = Math.abs(Math.hypot(ball.x - team[idx].x, ball.y - team[idx].y) - HELD_AT);
      // Le porteur d'avant garde la main à écart égal.
      const mine = !!prev && prev.side === side && prev.idx === idx;
      if (off - (mine ? 0.06 : 0) < least) {
        least = off - (mine ? 0.06 : 0);
        best = { side, idx };
      }
    }
  }
  return best;
}

export interface Dribble {
  side: number;
  idx: number;
  /** Depuis combien de temps il porte le ballon (secondes), et la part du dessin qui est à nous (0 : le ballon du match). */
  held: number;
  w: number;
  /** Entre deux touches : où on en est (de 0 à 1), et le nombre de pas qui les séparent. */
  s: number;
  every: number;
  /** Le pied de la dernière touche (1 : gauche, −1 : droit), et de quel côté roule le ballon (mètres, positif à gauche). */
  foot: 1 | -1;
  lat: number;
  /** L'élan donné à la dernière touche : jusqu'où le ballon s'éloigne (mètres, à taille réelle). */
  push: number;
  stride: number;
}

export const newDribble = (): Dribble => ({ side: -1, idx: -1, held: 0, w: 0, s: 0, every: 2, foot: -1, lat: 0, push: 0, stride: 0 });

export interface DribbleInput {
  /** Le temps de match écoulé depuis l'image d'avant (secondes). */
  dt: number;
  /** Le porteur, et où il est ; le ballon du match (mètres du terrain 3D). */
  who: { side: number; idx: number } | null;
  px: number;
  pz: number;
  bx: number;
  bz: number;
  /** Sa vitesse (m/s), le cycle de ses jambes (de 0 à 1), sa taille à l'écran (1 : nature), son bon pied. */
  speed: number;
  stride: number;
  scale: number;
  leftFooted: boolean;
  /** Le temps avant la prochaine frappe du match (secondes ; l'infini si on ne sait pas), et s'il frappe en ce moment. */
  nextKick: number;
  kicking: boolean;
}

/** La distance du ballon au joueur à l'instant de la touche (mètres, à taille réelle) : là où arrive le pied qui avance. */
export const TOUCH_AT = 0.42;
/** Au-dessus de cette vitesse, il pousse le ballon loin devant et ne le retouche qu'une foulée sur deux. */
export const PUSH_FROM = 5.8;
/** Le moment du cycle des jambes où le pied droit touche le ballon (le gauche : une moitié de cycle plus tard). */
const TOUCH_PHASE = 0.6;
/** Le temps que le ballon met à passer du match à nous, ou à revenir (par seconde). */
const TAKE = 7;
const GIVE = 16;

/** Jusqu'où le ballon s'éloigne après une touche, selon l'allure (mètres, à taille réelle). */
export const pushOf = (speed: number, every: number): number =>
  every >= 4 ? 0.4 + 0.22 * speed : every >= 2 ? speed * (0.1 + 0.02 * speed) : 0.1 * speed;

/**
 * Fait avancer la conduite de balle d'une image. Rend vrai si le ballon se dessine ailleurs qu'à sa place du match :
 * `out` reçoit alors sa place à l'écran (mètres du terrain 3D).
 */
export function stepDribble(d: Dribble, i: DribbleInput, out: { x: number; z: number }): boolean {
  const k = (rate: number): number => 1 - Math.exp(-i.dt * rate);
  const same = !!i.who && i.who.side === d.side && i.who.idx === d.idx;
  if (!i.who) {
    // Plus personne ne l'a : le dessin rend la main au ballon du match.
    d.w += (0 - d.w) * k(GIVE);
    d.held = 0;
    if (d.w < 0.01) {
      d.w = 0;
      d.side = d.idx = -1;
    }
    return false;
  }
  if (!same) {
    // Un nouveau porteur : on repart du ballon du match, et la première touche viendra de son bon pied.
    d.side = i.who.side;
    d.idx = i.who.idx;
    d.held = 0;
    d.w = 0;
    d.foot = i.leftFooted ? 1 : -1;
    d.lat = 0;
    d.every = 2;
    d.push = 0;
    // On se cale sur ses jambes : la prochaine touche tombera quand ce pied passera devant.
    const at = i.leftFooted ? (TOUCH_PHASE + 0.5) % 1 : TOUCH_PHASE;
    d.s = 1 - (((at - i.stride) % 1) + 1) % 1;
    d.stride = i.stride;
  }
  d.held += i.dt;
  // Le cycle des jambes a avancé d'autant : le ballon aussi, entre deux touches.
  let step = i.stride - d.stride;
  if (step < -0.5) step += 1;
  if (step > 0.5) step -= 1;
  d.stride = i.stride;
  d.s += (Math.max(0, step) * 2) / d.every;
  if (d.s >= 1) {
    // La touche : du pied qui avance ; à petite allure, un pied après l'autre ; lancé, toujours du bon pied.
    d.s -= Math.floor(d.s);
    d.every = i.speed >= PUSH_FROM ? 4 : i.speed >= 1.6 ? 2 : 1;
    d.foot = d.every === 1 ? (swingFoot(i.stride) === 'left' ? 1 : -1) : i.leftFooted ? 1 : -1;
    d.push = pushOf(i.speed, d.every);
  }
  // Le dessin prend la main en douceur, et la rend avant chaque frappe : le pied frappe un ballon qui est là.
  const want = i.kicking ? 0 : Math.min(1, d.held / 0.25);
  d.w += (want - d.w) * k(want < d.w ? GIVE : TAKE);
  // Une frappe arrive : le ballon ne repart plus loin, il reste à portée de pied.
  const calm = Math.max(0, Math.min(1, (i.nextKick - 0.12) / 0.6));
  const gap = (TOUCH_AT + d.push * calm * 4 * d.s * (1 - d.s)) * i.scale;
  d.lat += (d.foot * 0.11 * i.scale - d.lat) * k(9);
  // Devant lui : dans la direction où le match tient le ballon.
  let fx = i.bx - i.px;
  let fz = i.bz - i.pz;
  const far = Math.hypot(fx, fz);
  if (far < 0.05) return false;
  fx /= far;
  fz /= far;
  // À sa gauche : la direction tournée d'un quart de tour.
  const x = i.px + fx * gap + fz * d.lat;
  const z = i.pz + fz * gap - fx * d.lat;
  out.x = i.bx + (x - i.bx) * d.w;
  out.z = i.bz + (z - i.bz) * d.w;
  return d.w > 0.001;
}
