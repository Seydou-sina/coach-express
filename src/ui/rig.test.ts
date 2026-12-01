// Le joueur du terrain 3D : le gardien va au ballon (bon côté, bonne hauteur, bon moment), et deux adversaires qui
// courent côte à côte s'appuient l'un sur l'autre. Le corps est ici un faux modèle : on regarde ce qu'on lui demande.

import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { newMotion, type Motion } from './locomotion';
import type { MoveName } from './moves';
import type { Body } from './playerModel';
import { CATCH_HEIGHT, DIVE_SPAN, freshRig, placeRig, rubOf, STAND_REACH, type Pose, type Rig, type Save } from './rig';

/** Les gestes que connaît le faux modèle : leur durée et l'instant de leur contact. */
const MOVES: Partial<Record<MoveName, { duration: number; hit: number }>> = {
  plongeon: { duration: 3.2, hit: 0.87 }, 'plongeon-g': { duration: 3.2, hit: 0.87 }, prise: { duration: 1.25, hit: 0.42 }, passe: { duration: 1.4, hit: 0.46 },
};
const info = (name: MoveName): { duration: number; hit: number } | undefined => MOVES[name];

/** Un gardien, avec un faux corps qui garde ce qu'on lui a fait jouer. */
function keeper(): { rig: Rig; seen: { act?: { name: MoveName; t: number; w: number }; dir?: number }[] } {
  const seen: { act?: { name: MoveName; t: number; w: number }; dir?: number }[] = [];
  const model: Body = {
    group: new Group(), detail: () => undefined, build: () => undefined, wear: () => undefined, number: () => undefined, freeze: () => undefined,
    animate: (_step, _speed, pose) => {
      seen.push({ act: pose.act ? { name: pose.act.name, t: pose.act.t, w: pose.act.w } : undefined, dir: pose.dir });
    },
    stride: () => 0,
    hands: (out) => out,
  };
  const root = new Group();
  const body = new Group();
  root.add(body);
  return { rig: { root, body, model, limbs: null, ...freshRig() }, seen };
}

/** Le gardien attend à l'origine, tourné vers +x (d'où vient le ballon), puis un tir lui arrive à l'instant 1. */
function shot(save: Omit<Save, 'at' | 'from'>, scale = 1): { at: (from: number) => { x: number; y: number; z: number; act?: { name: MoveName; t: number; w: number } }; rig: Rig } {
  const { rig, seen } = keeper();
  const aim = new Vector3(20, 0, 0);
  const dt = 1 / 60;
  const out = new Map<number, { x: number; y: number; z: number; act?: { name: MoveName; t: number; w: number } }>();
  for (let t = -1; t < 3.6; t += dt) {
    const from = t - 1;
    const pose: Pose = { scale, keeper: true, save: from > -0.6 && from < 2.3 ? { ...save, at: 1, from } : undefined };
    placeRig(rig, 0, 0, dt, t, aim, pose, info);
    out.set(Math.round(from * 60), { x: rig.root.position.x, y: rig.root.position.y + rig.body.position.y * scale, z: rig.root.position.z, act: seen[seen.length - 1].act });
  }
  return { at: (from) => out.get(Math.round(from * 60))!, rig };
}

describe('le gardien face à un tir', () => {
  it('plonge du côté où passe le ballon : sa gauche est vers −z quand il regarde vers +x', () => {
    const left = shot({ dx: 0.3, dz: -1.9, high: 1, kind: 'prise' });
    expect(left.at(0).act?.name).toBe('plongeon-g');
    expect(left.rig.saveSide).toBe(1);
    expect(left.rig.saveReach).toBeCloseTo(1.9, 6);
    const right = shot({ dx: 0.3, dz: 2.1, high: 1, kind: 'parade' });
    expect(right.at(0).act?.name).toBe('plongeon');
    expect(right.rig.saveSide).toBe(-1);
  });

  it('le geste est calé sur l’instant où le ballon arrive, et dure jusqu’à ce qu’il se soit relevé', () => {
    const s = shot({ dx: 0.3, dz: -1.9, high: 1, kind: 'prise' });
    expect(s.at(0).act?.t).toBeCloseTo(0.87, 2);
    expect(s.at(0).act?.w).toBeCloseTo(1, 6);
    expect(s.at(-0.3).act?.t).toBeCloseTo(0.57, 2);
    expect(s.at(1.5).act?.name).toBe('plongeon-g');
    // Avant et après : il attend sur ses appuis.
    expect(s.at(-0.8).act).toBeUndefined();
    expect(s.at(2.55).act?.w ?? 0).toBeLessThan(0.3);
  });

  it('va au ballon : il fait le pas de côté qu’il faut pour que ses mains y arrivent, puis revient à sa place', () => {
    const far = shot({ dx: 0.3, dz: -2.2, high: 1, kind: 'prise' });
    // Au contact : décalé vers sa gauche (−z) de ce qui manque à l'envergure du plongeon.
    expect(far.at(0).z).toBeCloseTo(-(2.2 - DIVE_SPAN), 1);
    expect(far.at(-0.6).z).toBeCloseTo(0, 6);
    expect(far.at(0.8).z).toBeCloseTo(-(2.2 - DIVE_SPAN), 1);
    expect(Math.abs(far.at(2.5).z)).toBeLessThan(0.02);
    // Un ballon plus près que l'envergure : il plonge moins loin, sans jamais repartir de l'autre côté.
    const near = shot({ dx: 0.3, dz: -0.9, high: 1, kind: 'prise' });
    expect(near.at(0).z).toBeGreaterThan(0);
    expect(near.at(0).z).toBeLessThan(0.45);
    // Battu : le même tir, il arrive trop court.
    const beaten = shot({ dx: 0.3, dz: -2.2, high: 1, kind: 'battu' });
    expect(Math.abs(beaten.at(0).z)).toBeLessThan(Math.abs(far.at(0).z) - 0.3);
    expect(beaten.at(0).act?.name).toBe('plongeon-g');
    // Même quand le ballon lui passe tout près : battu, il s'est jeté.
    const through = shot({ dx: 0.3, dz: 0.3, high: 0.4, kind: 'battu' });
    expect(through.rig.saveDive).toBe(true);
    expect(through.at(0).act?.name).toBe('plongeon');
  });

  it('plonge à la bonne hauteur : au ras du sol, ou vers la lucarne', () => {
    const mid = shot({ dx: 0.3, dz: -2, high: 1, kind: 'parade' });
    const low = shot({ dx: 0.3, dz: -2, high: 0.2, kind: 'parade' });
    const high = shot({ dx: 0.3, dz: -2, high: 2.1, kind: 'parade' });
    expect(mid.at(-0.05).y).toBeCloseTo(0, 1);
    expect(low.at(-0.05).y).toBeLessThan(-0.5);
    expect(high.at(-0.05).y).toBeGreaterThan(0.7);
    // Une fois retombé, plus de hauteur ajoutée.
    for (const s of [low, high]) expect(Math.abs(s.at(1).y)).toBeLessThan(1e-6);
  });

  it('prend debout un ballon qui lui arrive dessus, et saute s’il est haut', () => {
    const chest = shot({ dx: 0.3, dz: -0.2, high: 1.4, kind: 'prise' });
    expect(chest.rig.saveDive).toBe(false);
    expect(chest.at(0).act?.name).toBe('prise');
    expect(chest.at(0).act?.t).toBeCloseTo(0.42, 2);
    expect(chest.at(0).y).toBeCloseTo(0, 6);
    // Il se met dans l'axe du ballon.
    expect(chest.at(0).z).toBeCloseTo(-0.2, 1);
    const up = shot({ dx: 0.3, dz: 0.3, high: 2.35, kind: 'prise' });
    expect(up.at(0).act?.name).toBe('prise');
    expect(up.at(0).y).toBeCloseTo(2.35 - CATCH_HEIGHT, 1);
    expect(up.at(-0.5).y).toBeCloseTo(0, 6);
    expect(up.at(0.5).y).toBeCloseTo(0, 6);
    // Un ballon bas un peu décalé : il se couche dessus.
    const low = shot({ dx: 0.3, dz: -0.5, high: 0.2, kind: 'prise' });
    expect(low.rig.saveDive).toBe(true);
    expect(0.5).toBeLessThan(STAND_REACH);
  });

  it('agrandi à l’écran, il plonge moins loin : son envergure est plus grande', () => {
    const real = shot({ dx: 0.3, dz: -2.4, high: 1, kind: 'prise' }, 1);
    const drawn = shot({ dx: 0.3, dz: -2.4, high: 1, kind: 'prise' }, 1.5);
    expect(real.at(0).z).toBeCloseTo(-(2.4 - DIVE_SPAN), 1);
    expect(drawn.at(0).z).toBeCloseTo(-(2.4 - DIVE_SPAN * 1.5), 1);
  });
});

describe('le duel à l’épaule', () => {
  const running = (vx: number, vz: number): Motion => ({ ...newMotion(), vx, vz, speed: Math.hypot(vx, vz), face: Math.atan2(vx, vz), fresh: false });

  it('deux adversaires côte à côte, dans le même sens, s’appuient l’un sur l’autre', () => {
    // Ils courent vers +x ; l'autre est vers −z : c'est la gauche de celui qui regarde vers +x.
    const a = rubOf(running(5, 0), 0, 0, running(5, 0.3), 0, -0.9);
    expect(a?.side).toBe(1);
    expect(a!.w).toBeGreaterThan(0.6);
    const b = rubOf(running(5, 0.3), 0, -0.9, running(5, 0), 0, 0);
    expect(b?.side).toBe(-1);
  });

  it('rien s’ils se croisent, s’ils sont l’un derrière l’autre, loin, ou à l’arrêt', () => {
    expect(rubOf(running(5, 0), 0, 0, running(-5, 0), 0, -0.9)).toBeUndefined();
    expect(rubOf(running(5, 0), 0, 0, running(5, 0), 1, 0)).toBeUndefined();
    expect(rubOf(running(5, 0), 0, 0, running(5, 0), 0, -1.6)).toBeUndefined();
    expect(rubOf(running(1, 0), 0, 0, running(1, 0), 0, -0.9)).toBeUndefined();
  });
});
