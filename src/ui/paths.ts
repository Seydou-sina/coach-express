// Des trajets de joueur, pour le banc d'essai des mouvements et pour les tests : un joueur qui court comme dans le
// noyau du match, dont on ne garde, comme pour le match, que dix positions par seconde reliées par une courbe.

import { curve } from './spatialLive';

/** Où est un joueur à l'instant t (mètres, sur le terrain 3D). */
export type Path = (t: number) => { x: number; z: number };

export interface Order {
  /** Jusqu'à cet instant (secondes), il va vers ce point, à cette part de sa vitesse de pointe. */
  until: number;
  to: [number, number];
  k?: number;
}

/**
 * Un joueur qui court comme dans le noyau du match (voir `move` dans core/spatial/step.ts) : il accélère vers son but,
 * freine plus fort qu'il n'accélère, ralentit en arrivant. Comme pour le match, on ne garde que dix positions par
 * seconde, reliées par une courbe : on voit ce que voit le terrain.
 */
export function runner(start: [number, number], orders: Order[], top = 7.2, acc = 4.4): Path {
  const DT = 0.02;
  const pts: number[] = [];
  let [x, z] = start;
  let vx = 0;
  let vz = 0;
  const end = orders[orders.length - 1].until + 1;
  for (let tick = 0; tick * DT <= end; tick++) {
    if (tick % 5 === 0) pts.push(x, z);
    const t = tick * DT;
    const o = orders.find((q) => t < q.until) ?? orders[orders.length - 1];
    const dx = o.to[0] - x;
    const dz = o.to[1] - z;
    const d = Math.hypot(dx, dz);
    const want = Math.min(top * (o.k ?? 1), d * 2.2);
    let ax = (d > 1e-9 ? (dx / d) * want : 0) - vx;
    let az = (d > 1e-9 ? (dz / d) * want : 0) - vz;
    const a = Math.hypot(ax, az);
    const most = (ax * vx + az * vz < 0 ? 1.6 : 1) * acc * DT;
    if (a > most) {
      ax *= most / a;
      az *= most / a;
    }
    vx += ax;
    vz += az;
    x += vx * DT;
    z += vz * DT;
  }
  const count = pts.length / 2;
  return (t) => {
    const pos = Math.max(0, Math.min(count - 1, t * 10));
    const i = Math.floor(pos);
    const k = pos - i;
    const at = (n: number): number => Math.max(0, Math.min(count - 1, n)) * 2;
    const [a0, a1, a2, a3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return { x: curve(pts[a0], pts[a1], pts[a2], pts[a3], k), z: curve(pts[a0 + 1], pts[a1 + 1], pts[a2 + 1], pts[a3 + 1], k) };
  };
}
