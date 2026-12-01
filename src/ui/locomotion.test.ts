// La façon dont un joueur se déplace : face au jeu à petite allure (pas de côté, recul), dans sa course au-delà ; un
// demi-tour qui prend le temps d'un demi-tour ; un corps qui penche selon ce que font ses jambes.

import { describe, expect, it } from 'vitest';
import { JOCKEY_MAX, MAX_SPIN, newMotion, stepMotion, type Motion, type MotionInput } from './locomotion';
import { runner, type Path } from './paths';

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const deg = (d: number): number => (d * Math.PI) / 180;

interface Shot {
  t: number;
  m: Motion;
  /** La direction du ballon, et celle de sa course (d'après sa vitesse). */
  toBall: number;
  heading: number;
}

/** Fait vivre un joueur le long d'un trajet, soixante fois par seconde, et garde ce qu'il devient à chaque image. */
function play(path: Path, ball: (t: number) => [number, number], seconds: number, extra: Partial<MotionInput> = {}, m = newMotion()): Shot[] {
  const out: Shot[] = [];
  const dt = 1 / 60;
  for (let t = 0; t <= seconds; t += dt) {
    const p = path(t);
    const [bx, bz] = ball(t);
    stepMotion(m, { x: p.x, z: p.z, dt, ballX: bx, ballZ: bz, ...extra });
    out.push({ t, m: { ...m }, toBall: Math.atan2(bx - p.x, bz - p.z), heading: Math.atan2(m.vx, m.vz) });
  }
  return out;
}

/** Il se décale de quatre mètres sur le côté, sans hâte. */
const shift = runner([0, 0], [{ until: 0.6, to: [0, 0] }, { until: 9, to: [4, 0], k: 0.3 }]);
/** Il recule de sept mètres. */
const retreat = runner([0, 0], [{ until: 0.4, to: [0, 0] }, { until: 9, to: [-7, 0], k: 0.4 }]);
/** Un aller à fond, puis il repart d'où il vient. */
const there = runner([0, 0], [{ until: 2.6, to: [30, 0] }, { until: 9, to: [-10, 0] }]);
/** Un sprint tout droit. */
const dash = runner([0, 0], [{ until: 9, to: [80, 0] }]);

describe('le déplacement d’un joueur', () => {
  it('lancé, il regarde où il court', () => {
    const shots = play(dash, () => [80, 0], 4);
    const last = shots[shots.length - 1];
    expect(last.m.speed).toBeGreaterThan(6.5);
    expect(last.m.stance).toBe('course');
    expect(Math.abs(wrap(last.m.face - last.heading))).toBeLessThan(0.03);
    expect(Math.abs(last.m.dir)).toBeLessThan(0.03);
    // Le ballon sur le côté n'y change rien : au-delà du petit trot, on se tourne dans sa course.
    const side = play(dash, (t) => [dash(t).x, 12], 4);
    expect(side[side.length - 1].m.stance).toBe('course');
    expect(side[side.length - 1].m.speed).toBeGreaterThan(JOCKEY_MAX);
  });

  it('pour se décaler de quelques mètres, il reste face au ballon et fait des pas de côté', () => {
    const shots = play(shift, () => [2, 14], 4);
    const moving = shots.filter((s) => s.m.speed > 1);
    expect(moving.length).toBeGreaterThan(40);
    for (const s of moving) {
      expect(['gauche', 'droite']).toContain(s.m.stance);
      // Jamais plus de 45° entre son corps et le ballon ; et il va bien de côté par rapport à son corps.
      expect(Math.abs(wrap(s.m.face - s.toBall))).toBeLessThan(deg(45));
      expect(Math.abs(Math.abs(s.m.dir) - Math.PI / 2)).toBeLessThan(0.45);
    }
    // À aucun moment il ne tourne le dos au ballon, ni ne pivote comme une girouette.
    for (const s of shots.filter((x) => x.t > 0.3)) expect(Math.cos(s.m.face - s.toBall)).toBeGreaterThan(0.6);
    expect(Math.max(...shots.map((s) => Math.abs(s.m.spin)))).toBeLessThan(3);
    // Il va vers +x, le ballon est vers +z : c'est sa gauche.
    expect(moving[moving.length >> 1].m.stance).toBe('gauche');
    expect(moving[moving.length >> 1].m.dir).toBeGreaterThan(0);
  });

  it('il recule sans quitter le ballon des yeux', () => {
    const shots = play(retreat, () => [14, 0], 4);
    const moving = shots.filter((s) => s.m.speed > 1);
    expect(moving.length).toBeGreaterThan(40);
    for (const s of moving) {
      expect(s.m.stance).toBe('recul');
      expect(Math.cos(s.m.face - s.toBall)).toBeGreaterThan(0.9);
      expect(Math.abs(s.m.dir)).toBeGreaterThan(2.7);
    }
  });

  it('loin du jeu, il se tourne et marche vers sa place ; le gardien, lui, reste face au ballon', () => {
    const far = play(shift, () => [2, 60], 4);
    const moving = far.filter((s) => s.m.speed > 1.2);
    expect(moving.length).toBeGreaterThan(30);
    for (const s of moving.slice(20)) {
      expect(s.m.stance).toBe('course');
      expect(Math.abs(wrap(s.m.face - s.heading))).toBeLessThan(0.35);
    }
    const keeper = play(shift, () => [2, 60], 4, { keeper: true }).filter((s) => s.m.speed > 1.2);
    for (const s of keeper) expect(Math.cos(s.m.face - s.toBall)).toBeGreaterThan(0.6);
  });

  it('le porteur du ballon court où il l’emmène, même à petite allure', () => {
    const shots = play(shift, () => [2, 14], 4, { carrier: true }).filter((s) => s.m.speed > 1.2);
    for (const s of shots.slice(20)) {
      expect(s.m.stance).toBe('course');
      expect(Math.abs(wrap(s.m.face - s.heading))).toBeLessThan(0.3);
    }
  });

  it('un demi-tour prend le temps d’un demi-tour : il freine, pivote, puis repart', () => {
    const shots = play(there, () => [-10, 0], 6);
    // Il ne tourne jamais plus vite qu'un homme ne pivote.
    expect(Math.max(...shots.map((s) => Math.abs(s.m.spin)))).toBeLessThanOrEqual(MAX_SPIN + 1e-9);
    // Lancé vers +x (π/2), il finit lancé vers −x.
    const before = shots.find((s) => s.t > 2.4)!;
    expect(Math.abs(wrap(before.m.face - Math.PI / 2))).toBeLessThan(0.1);
    const firstTurned = shots.find((s) => s.t > 2.6 && Math.abs(wrap(s.m.face - Math.PI / 2)) > deg(30))!;
    const fullyTurned = shots.find((s) => s.t > 2.6 && Math.abs(wrap(s.m.face - Math.PI / 2)) > deg(150))!;
    // Le pivot dure entre un quart de seconde et une seconde.
    expect(fullyTurned.t - firstTurned.t).toBeGreaterThan(0.25);
    expect(fullyTurned.t - firstTurned.t).toBeLessThan(1);
    // Il ne pivote pas en pleine vitesse : quand il commence à tourner, il a déjà beaucoup freiné.
    expect(firstTurned.m.speed).toBeLessThan(3.5);
    // Il penche en arrière en freinant, puis en avant en repartant.
    const braking = shots.filter((s) => s.t > 2.7 && s.t < firstTurned.t);
    expect(Math.min(...braking.map((s) => s.m.lean))).toBeLessThan(-0.08);
    const away = shots.filter((s) => s.t > fullyTurned.t + 0.2 && s.t < fullyTurned.t + 1);
    expect(Math.max(...away.map((s) => s.m.lean))).toBeGreaterThan(0.08);
  });

  it('il penche en avant au départ, et vers l’intérieur de ses virages', () => {
    const start = play(dash, () => [80, 0], 1.2);
    expect(Math.max(...start.map((s) => s.m.lean))).toBeGreaterThan(0.1);
    // Un cercle de dix mètres de rayon, parcouru à 6 m/s en tournant vers sa gauche (son cap augmente).
    const circle: Path = (t) => ({ x: 10 * Math.sin(-0.6 * t), z: 10 * Math.cos(-0.6 * t) });
    const left = play(circle, (t) => [circle(t + 0.5).x, circle(t + 0.5).z], 4).filter((s) => s.t > 1.5);
    const turning = wrap(left[left.length - 1].m.face - left[left.length - 2].m.face);
    for (const s of left) expect(Math.sign(s.m.bank)).toBe(turning > 0 ? -1 : 1);
    expect(Math.max(...left.map((s) => Math.abs(s.m.bank)))).toBeGreaterThan(0.05);
  });

  it('après une coupe, il est posé là sans vitesse ; figé, il ne tourne plus', () => {
    const m = newMotion();
    play(dash, () => [80, 0], 2, {}, m);
    expect(m.speed).toBeGreaterThan(5);
    m.fresh = true;
    stepMotion(m, { x: -40, z: 20, dt: 1 / 60, ballX: 0, ballZ: 0 });
    expect(m.speed).toBe(0);
    expect(m.spin).toBe(0);
    // Il regarde déjà le ballon : personne ne pivote après une coupe.
    expect(m.face).toBeCloseTo(Math.atan2(40, -20), 9);
    expect(m.lean).toBe(0);
    stepMotion(m, { x: -40, z: 20, dt: 1 / 60, ballX: 0, ballZ: 0 });
    expect(m.speed).toBe(0);
    expect(Math.abs(m.spin)).toBeLessThan(1e-9);
    // Figé (à terre, en plein plongeon) : son corps garde son orientation, où que soit le ballon.
    const face = m.face;
    for (let i = 0; i < 60; i++) stepMotion(m, { x: -40, z: 20, dt: 1 / 60, ballX: -80, ballZ: 60, frozen: true });
    expect(m.face).toBe(face);
    // À l'arrêt sur image, rien ne bouge.
    const frozen = { ...m };
    stepMotion(m, { x: -40, z: 20, dt: 0, ballX: 30, ballZ: -10 });
    expect(m.face).toBe(frozen.face);
    expect(m.speed).toBe(frozen.speed);
  });

  it('à la limite entre deux secteurs, il n’hésite pas', () => {
    // Il va presque droit vers le ballon, puis de plus en plus de côté, en oscillant autour de la limite (50°).
    const m = newMotion();
    let changes = 0;
    let last = m.stance;
    const dt = 1 / 60;
    let x = 0;
    let z = 0;
    for (let t = 0; t < 6; t += dt) {
      const angle = deg(50 + 5 * Math.sin(t * 7));
      x += Math.sin(angle) * 2 * dt;
      z += Math.cos(angle) * 2 * dt;
      stepMotion(m, { x, z, dt, ballX: x, ballZ: z + 15 });
      if (t > 1 && m.stance !== last) changes++;
      last = m.stance;
    }
    expect(changes).toBeLessThanOrEqual(1);
  });
});
