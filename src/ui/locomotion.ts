// La façon dont un joueur se déplace : où regarde son corps, de quel côté il va par rapport à lui, comment il penche.
// À petite allure, près du jeu, un joueur ne se retourne pas pour faire trois mètres : il reste face au ballon et fait
// des pas de côté, ou recule. Au-delà, il se tourne dans sa course. Un demi-tour prend le temps d'un demi-tour : le
// corps freine, pivote, puis repart, au lieu de se retourner d'un coup. Et il penche selon ce que font ses jambes : en
// avant quand il accélère, en arrière quand il freine, vers l'intérieur de ses virages.
// Rien ici ne dessine ni ne connaît le modèle 3D : on donne une position par image, on reçoit une orientation. Les
// vitesses sont en mètres par seconde de terrain.

/** Comment le corps est tourné par rapport à sa course : dans sa course, en pas de côté (vers sa gauche ou sa droite), ou à reculons. */
export type Stance = 'course' | 'gauche' | 'droite' | 'recul';

export interface Motion {
  /** La position à l'image d'avant ; `fresh` : il vient d'être posé là (une coupe), il n'a pas de vitesse. */
  px: number;
  pz: number;
  fresh: boolean;
  /** Sa vitesse et son accélération, lissées. */
  vx: number;
  vz: number;
  ax: number;
  az: number;
  speed: number;
  /** Où regarde son corps (radians, 0 vers +z, π/2 vers +x), et à quelle vitesse il tourne. */
  face: number;
  spin: number;
  stance: Stance;
  /** Il reste face au jeu (pas de côté, recul) plutôt que de se tourner dans sa course. */
  jockey: boolean;
  /** Où il va par rapport à son corps (radians : 0 droit devant, positif vers sa gauche, π en arrière). */
  dir: number;
  /** Il penche vers l'avant (radians ; négatif : vers l'arrière) et de côté (négatif : vers sa gauche). */
  lean: number;
  bank: number;
  /** Sa tête, tournée vers le ballon (radians, positif vers sa gauche). */
  look: number;
}

export const newMotion = (): Motion => ({
  px: 0, pz: 0, fresh: true, vx: 0, vz: 0, ax: 0, az: 0, speed: 0, face: 0, spin: 0, stance: 'course', jockey: false, dir: 0, lean: 0, bank: 0, look: 0,
});

export interface MotionInput {
  x: number;
  z: number;
  /** Le temps de match écoulé depuis l'image d'avant (secondes) : nul à l'arrêt sur image. */
  dt: number;
  ballX: number;
  ballZ: number;
  /** Il ne tourne plus : à terre, ou en plein plongeon. */
  frozen?: boolean;
  /** Le gardien fait face au ballon où qu'il soit ; un joueur de champ, seulement près du jeu. */
  keeper?: boolean;
  /** Il a le ballon dans les pieds : il court où il l'emmène. */
  carrier?: boolean;
}

/** Au-dessus de cette vitesse, on ne fait plus de pas de côté ni de recul : on se tourne et on court (avec un peu de marge pour ne pas hésiter). */
export const JOCKEY_MAX = 3.1;
const JOCKEY_BAND = 0.35;
/** Un joueur de champ ne reste face au jeu que si le ballon est à moins de cela (mètres). */
export const JOCKEY_NEAR = 30;
/** En dessous de cette vitesse, il n'a pas de direction à lui : il regarde le ballon. */
const STILL = 0.45;
/** Le corps devance sa course : il se tourne vers là où sa vitesse sera dans ce délai (secondes). */
const LEAD = 0.22;
/** La raideur du pivot (plus c'est grand, plus il tourne vite) et sa vitesse de rotation la plus grande (radians par seconde). */
const TURN = 95;
export const MAX_SPIN = 8.5;
/** Les secteurs : dans un cône de 50° vers le ballon il avance ; au-delà de 130° il recule ; entre les deux, pas de côté. */
const AHEAD = (50 * Math.PI) / 180;
const BEHIND = (130 * Math.PI) / 180;
const SECTOR_BAND = (9 * Math.PI) / 180;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
const OFFSET: Record<Stance, number> = { course: 0, gauche: -Math.PI / 2, droite: Math.PI / 2, recul: Math.PI };

/**
 * Fait avancer le déplacement d'un joueur d'une image : sa vitesse, la façon dont il se tient par rapport à sa course,
 * l'orientation de son corps, ses appuis penchés, sa tête.
 */
export function stepMotion(m: Motion, i: MotionInput): Motion {
  const dt = i.dt;
  const k = (rate: number): number => 1 - Math.exp(-dt * rate);
  if (dt > 0) {
    const rx = m.fresh ? 0 : (i.x - m.px) / dt;
    const rz = m.fresh ? 0 : (i.z - m.pz) / dt;
    // La vitesse est lissée sur un dixième de seconde : la foulée ne tressaute pas d'une image à l'autre.
    const vx = m.fresh ? 0 : m.vx + (rx - m.vx) * k(14);
    const vz = m.fresh ? 0 : m.vz + (rz - m.vz) * k(14);
    const ax = m.fresh ? 0 : (vx - m.vx) / dt;
    const az = m.fresh ? 0 : (vz - m.vz) / dt;
    m.ax = m.fresh ? 0 : m.ax + (clamp(ax, -14, 14) - m.ax) * k(9);
    m.az = m.fresh ? 0 : m.az + (clamp(az, -14, 14) - m.az) * k(9);
    m.vx = vx;
    m.vz = vz;
    if (m.fresh) m.spin = 0;
  }
  const placed = m.fresh;
  m.fresh = false;
  m.px = i.x;
  m.pz = i.z;
  m.speed = Math.min(9.5, Math.hypot(m.vx, m.vz));
  const v = m.speed;
  const toBall = Math.atan2(i.ballX - i.x, i.ballZ - i.z);
  if (placed && !i.frozen) {
    // Il vient d'être posé là (une coupe) : il regarde déjà le ballon, droit sur ses jambes, sans avoir à pivoter.
    m.face = toBall;
    m.spin = 0;
    m.stance = 'course';
    m.jockey = false;
    m.dir = m.lean = m.bank = m.look = 0;
    return m;
  }
  const far = Math.hypot(i.ballX - i.x, i.ballZ - i.z);

  // --- Sa course : là où sa vitesse le mène, un peu en avance ---
  const lx = m.vx + m.ax * LEAD;
  const lz = m.vz + m.az * LEAD;
  const moving = v > STILL || Math.hypot(lx, lz) > STILL * 1.6;
  const heading = Math.atan2(lx, lz);

  // --- Comment il se tient : face au jeu à petite allure, dans sa course au-delà ---
  const near = i.keeper || far < JOCKEY_NEAR + (m.jockey ? 3 : -3);
  m.jockey = !i.carrier && near && v < JOCKEY_MAX + (m.jockey ? JOCKEY_BAND : -JOCKEY_BAND);
  if (!m.jockey || !moving) {
    if (!m.jockey) m.stance = 'course';
  } else {
    // Où il va par rapport au ballon : devant, sur un côté, ou à l'opposé. On ne change d'avis qu'en sortant
    // franchement du secteur, pour ne pas hésiter à la limite.
    const rel = wrap(heading - toBall);
    const off = Math.abs(rel);
    const keep = (s: Stance): number => (m.stance === s ? SECTOR_BAND : -SECTOR_BAND);
    if (off < AHEAD + keep('course')) m.stance = 'course';
    else if (off > BEHIND - keep('recul')) m.stance = 'recul';
    else if (m.stance !== 'gauche' && m.stance !== 'droite') m.stance = rel > 0 ? 'gauche' : 'droite';
    else if (off > AHEAD + SECTOR_BAND && off < BEHIND - SECTOR_BAND) m.stance = rel > 0 ? 'gauche' : 'droite';
  }

  // --- Son corps se tourne : un ressort amorti, qui ne dépasse pas une vitesse de pivot ---
  if (dt > 0 && !i.frozen) {
    const target = moving ? heading + OFFSET[m.stance] : toBall;
    // Plusieurs petits pas de calcul si l'image a duré longtemps : le ressort reste stable.
    const n = Math.max(1, Math.ceil(dt / 0.02));
    const h = dt / n;
    const damp = 2 * Math.sqrt(TURN);
    for (let s = 0; s < n; s++) {
      const err = wrap(target - m.face);
      m.spin = clamp(m.spin + (err * TURN - m.spin * damp) * h, -MAX_SPIN, MAX_SPIN);
      m.face += m.spin * h;
    }
    m.face = wrap(m.face);
  } else if (i.frozen) m.spin = 0;

  // --- Où il va par rapport à son corps ---
  if (v > 0.25) m.dir = wrap(Math.atan2(m.vx, m.vz) - m.face);
  else m.dir += (0 - m.dir) * k(6);

  // --- Ses appuis : il penche vers là où il accélère ---
  const fx = Math.sin(m.face);
  const fz = Math.cos(m.face);
  const along = m.ax * fx + m.az * fz;
  const side = m.ax * fz - m.az * fx;
  const forward = m.vx * fx + m.vz * fz;
  m.lean += (clamp(0.011 * forward + (along < 0 ? 0.036 : 0.026) * along, -0.24, 0.3) - m.lean) * k(7);
  m.bank += (clamp(-0.03 * side, -0.26, 0.26) - m.bank) * k(7);

  // --- Sa tête suit le ballon ---
  const look = wrap(toBall - m.face);
  m.look += ((Math.abs(look) < 1.9 && !i.carrier ? look : 0) - m.look) * k(5);
  return m;
}
