// La physique du ballon : il roule et ralentit sur la pelouse, vole, retombe et rebondit.
// Le noyau avance par pas fixes de 20 ms. On n'y utilise que l'addition, la multiplication, la division et la racine
// carrée, qui donnent le même résultat sur toutes les machines : c'est ce qui rend un match rejouable à l'identique.

/** Le pas de temps du noyau, en secondes : 50 pas par seconde. */
export const DT = 0.02;

export interface Ball {
  x: number;
  y: number;
  /** Hauteur au-dessus de la pelouse. */
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

/** Pesanteur, en m/s². */
const GRAVITY = 9.81;
/** Freinage de l'air, par mètre parcouru : il compte surtout sur les longs ballons frappés fort. */
const AIR_DRAG = 0.0133;
/** Sur la pelouse, le ballon perd une vitesse constante, plus une part de sa vitesse : une passe à 15 m/s roule 30 mètres. */
const ROLL_DECEL = 0.8;
const ROLL_DRAG = 0.35;
/** Au rebond, il garde 62 % de sa vitesse verticale et 78 % de sa vitesse au sol. */
const BOUNCE = 0.62;
const BOUNCE_GRIP = 0.78;
/** En dessous de cette vitesse de chute, il ne rebondit plus : il roule. */
const SETTLE = 0.9;

export const newBall = (x: number, y: number): Ball => ({ x, y, z: 0, vx: 0, vy: 0, vz: 0 });

/** Fait avancer le ballon d'un pas. */
export function stepBall(b: Ball): void {
  if (b.z > 0 || b.vz > 0) {
    // En l'air : la pesanteur le ramène au sol, l'air le freine.
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
    const keep = Math.max(0, 1 - AIR_DRAG * v * DT);
    b.vx *= keep;
    b.vy *= keep;
    b.vz = b.vz * keep - GRAVITY * DT;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.z += b.vz * DT;
    if (b.z <= 0) {
      b.z = 0;
      if (-b.vz > SETTLE) {
        b.vz = -b.vz * BOUNCE;
        b.vx *= BOUNCE_GRIP;
        b.vy *= BOUNCE_GRIP;
      } else b.vz = 0;
    }
    return;
  }
  // Au sol : il roule en ralentissant, jusqu'à l'arrêt.
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  if (v <= 0) return;
  const next = Math.max(0, v - (ROLL_DECEL + ROLL_DRAG * v) * DT);
  const k = next / v;
  b.vx *= k;
  b.vy *= k;
  b.x += b.vx * DT;
  b.y += b.vy * DT;
}
