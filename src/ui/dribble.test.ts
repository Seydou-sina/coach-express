// La conduite de balle : qui a le ballon dans les pieds, et où on le dessine devant lui.

import { describe, expect, it } from 'vitest';
import { carrierOf, newDribble, pushOf, PUSH_FROM, stepDribble, TOUCH_AT, type Dribble } from './dribble';

/** Deux équipes de trois joueurs, loin les uns des autres. */
const field = (): { x: number; y: number }[][] => [
  [{ x: 5, y: 34 }, { x: 30, y: 20 }, { x: 40, y: 40 }],
  [{ x: 100, y: 34 }, { x: 60, y: 30 }, { x: 45, y: 41 }],
];

/**
 * Un porteur qui court tout droit (vers +x) à vitesse constante : on rend, image par image, la distance du ballon
 * dessiné devant lui, et ce qu'il devient. Le cycle de ses jambes avance de `cycle` mètres par tour.
 */
function run(speed: number, seconds: number, opts: { kickAt?: number; cycle?: number; d?: Dribble; leftFooted?: boolean } = {}): { t: number; gap: number; side: number; drawn: boolean; d: Dribble }[] {
  const d = opts.d ?? newDribble();
  const out: { t: number; gap: number; side: number; drawn: boolean; d: Dribble }[] = [];
  const dt = 1 / 60;
  const place = { x: 0, z: 0 };
  const cycle = opts.cycle ?? 2.2;
  for (let t = 0; t <= seconds; t += dt) {
    const px = speed * t;
    const kicked = opts.kickAt !== undefined && t > opts.kickAt;
    const drawn = stepDribble(d, {
      dt, who: kicked ? null : { side: 0, idx: 1 }, px, pz: 0, bx: px + 0.7, bz: 0, speed, stride: ((px / cycle) % 1 + 1) % 1, scale: 1,
      leftFooted: !!opts.leftFooted, nextKick: opts.kickAt === undefined ? Infinity : Math.max(0, opts.kickAt - t),
      kicking: opts.kickAt !== undefined && t > opts.kickAt - 0.18 && t <= opts.kickAt,
    }, place);
    out.push({ t, gap: drawn ? place.x - px : 0.7, side: drawn ? place.z : 0, drawn, d: { ...d } });
  }
  return out;
}

describe('qui a le ballon dans les pieds', () => {
  it('celui devant qui le ballon roule, à 70 cm ; personne si le ballon est en l’air ou libre', () => {
    const pos = field();
    expect(carrierOf(pos, { x: 30.7, y: 20 }, 0, null)).toEqual({ side: 0, idx: 1 });
    expect(carrierOf(pos, { x: 60, y: 29.3 }, 0, null)).toEqual({ side: 1, idx: 1 });
    expect(carrierOf(pos, { x: 30.7, y: 20 }, 0.5, null)).toBeNull();
    expect(carrierOf(pos, { x: 50, y: 10 }, 0, null)).toBeNull();
    // Un ballon dans les jambes d'un joueur (un contrôle en cours) n'est pas encore « tenu ».
    expect(carrierOf(pos, { x: 30.2, y: 20 }, 0, null)).toBeNull();
  });

  it('entre deux joueurs à la même distance, le porteur d’avant le garde', () => {
    // Le ballon est à 70 cm des deux : 40,7 et 45 − 0,7 ne se touchent pas ; on rapproche les joueurs.
    const pos = [[{ x: 40, y: 40 }], [{ x: 41.4, y: 40 }]];
    const ball = { x: 40.7, y: 40 };
    expect(carrierOf(pos, ball, 0, { side: 1, idx: 0 })).toEqual({ side: 1, idx: 0 });
    expect(carrierOf(pos, ball, 0, { side: 0, idx: 0 })).toEqual({ side: 0, idx: 0 });
  });
});

describe('la conduite de balle', () => {
  it('le ballon reste devant le porteur, entre le pied et quelques mètres, et le dessin prend la main en douceur', () => {
    const shots = run(3, 4);
    expect(shots[0].d.w).toBeLessThan(0.2);
    const settled = shots.filter((s) => s.t > 1);
    for (const s of settled) {
      expect(s.drawn).toBe(true);
      expect(s.d.w).toBeGreaterThan(0.99);
      expect(s.gap).toBeGreaterThanOrEqual(TOUCH_AT - 1e-6);
      expect(s.gap).toBeLessThanOrEqual(TOUCH_AT + pushOf(3, 2) + 1e-6);
    }
    // Il s'éloigne puis revient : ce n'est plus un ballon soudé au joueur.
    const gaps = settled.map((s) => s.gap);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.3);
    expect(Math.min(...gaps)).toBeLessThan(TOUCH_AT + 0.03);
    // D'une image à l'autre, il ne saute pas.
    for (let i = 1; i < settled.length; i++) expect(Math.abs(settled[i].gap - settled[i - 1].gap)).toBeLessThan(0.06);
  });

  it('une touche par foulée au trot, du bon pied ; une foulée sur deux en sprint, le ballon poussé loin', () => {
    const jog = run(3, 6, { cycle: 2.16 }).filter((s) => s.t > 1);
    const sprint = run(7.5, 6, { cycle: 3.7 }).filter((s) => s.t > 1);
    const touches = (shots: typeof jog): number[] => {
      const at: number[] = [];
      for (let i = 1; i < shots.length; i++) if (shots[i].d.s < shots[i - 1].d.s - 0.5) at.push(shots[i].t);
      return at;
    };
    const tj = touches(jog);
    const ts = touches(sprint);
    // Au trot : une touche par cycle (2,16 m à 3 m/s : toutes les 0,72 s) ; en sprint : tous les deux cycles.
    expect(tj[1] - tj[0]).toBeCloseTo(2.16 / 3, 1);
    expect(ts[1] - ts[0]).toBeCloseTo((2 * 3.7) / 7.5, 1);
    expect(jog.every((s) => s.d.every === 2 && s.d.foot === -1)).toBe(true);
    expect(sprint[sprint.length - 1].d.every).toBe(4);
    // Le ballon roule du côté du pied qui le pousse : à droite pour un droitier, à gauche pour un gaucher.
    expect(jog[jog.length - 1].side).toBeGreaterThan(0.05);
    expect(run(3, 3, { leftFooted: true }).pop()!.side).toBeLessThan(-0.05);
    // Au trot il reste à moins d'un mètre ; en sprint il part à plus de deux mètres.
    expect(Math.max(...jog.map((s) => s.gap))).toBeLessThan(1);
    expect(Math.max(...sprint.map((s) => s.gap))).toBeGreaterThan(2);
    expect(7.5).toBeGreaterThan(PUSH_FROM);
  });

  it('en marchant, il le touche à chaque pas, un pied après l’autre', () => {
    const walk = run(1.3, 6, { cycle: 1.57 }).filter((s) => s.t > 1.5);
    const feet = new Set(walk.map((s) => s.d.foot));
    expect(feet.size).toBe(2);
    expect(walk.every((s) => s.d.every === 1)).toBe(true);
    expect(Math.max(...walk.map((s) => s.gap))).toBeLessThan(TOUCH_AT + 0.15);
  });

  it('avant une passe, le ballon revient dans les pieds ; à la frappe, le dessin rend le ballon du match', () => {
    const shots = run(7.5, 3, { cycle: 3.7, kickAt: 2 });
    // Une demi-seconde avant, il peut être loin ; juste avant la frappe, il est au pied.
    const early = shots.filter((s) => s.t > 1 && s.t < 1.4);
    expect(Math.max(...early.map((s) => s.gap))).toBeGreaterThan(1.2);
    const close = shots.find((s) => s.t >= 1.86)!;
    expect(close.gap).toBeLessThan(TOUCH_AT + 0.25);
    // Pendant le geste, le dessin s'efface : à la frappe, c'est le ballon du match (à 70 cm) que l'on voit.
    const hit = shots.find((s) => s.t >= 2)!;
    expect(hit.d.w).toBeLessThan(0.1);
    expect(Math.abs(hit.gap - 0.7)).toBeLessThan(0.05);
    // Après : plus de porteur, plus de dessin.
    const after = shots[shots.length - 1];
    expect(after.drawn).toBe(false);
    expect(after.d.w).toBe(0);
    expect(after.d.side).toBe(-1);
  });

  it('un nouveau porteur repart du ballon du match', () => {
    const d = newDribble();
    run(3, 2, { d });
    expect(d.w).toBeGreaterThan(0.99);
    const place = { x: 0, z: 0 };
    stepDribble(d, { dt: 1 / 60, who: { side: 1, idx: 4 }, px: 50, pz: 0, bx: 50.7, bz: 0, speed: 3, stride: 0.2, scale: 1, leftFooted: true, nextKick: Infinity, kicking: false }, place);
    expect(d.side).toBe(1);
    expect(d.idx).toBe(4);
    expect(d.w).toBeLessThan(0.1);
    expect(d.foot).toBe(1);
    expect(Math.abs(place.x - 50.7)).toBeLessThan(0.05);
  });

  it('suit la taille du dessin : un joueur agrandi a le ballon plus loin de lui', () => {
    const d = newDribble();
    const place = { x: 0, z: 0 };
    let far = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      const px = 3 * t;
      stepDribble(d, { dt: 1 / 60, who: { side: 0, idx: 1 }, px, pz: 0, bx: px + 0.7, bz: 0, speed: 3, stride: ((px / 2.16) % 1 + 1) % 1, scale: 1.5, leftFooted: false, nextKick: Infinity, kicking: false }, place);
      if (t > 1) far = Math.max(far, place.x - px);
    }
    expect(far).toBeGreaterThan(1.5 * TOUCH_AT);
    expect(far).toBeLessThanOrEqual(1.5 * (TOUCH_AT + pushOf(3, 2)) + 1e-6);
  });
});
