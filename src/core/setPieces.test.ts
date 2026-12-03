// Les coups de pied arrêtés : les tireurs désignés et la combinaison sur corner, dans la tactique et sur le terrain.

import { describe, expect, it } from 'vitest';
import { createMatch, penaltyTakers } from './match';
import { freeKick } from './moments';
import { teamInit } from './game';
import { playerMap, squadOf } from './league';
import { autoLineup } from './ratings';
import { setPiecesOf, takerOf, withCornerAim, withTaker } from './setPieces';
import { cornerRunners } from './spatial/brain';
import { directChance, setRestart, TAKER_REACH } from './spatial/kicks';
import { MID, W } from './spatial/pitch';
import { createSpatial, type Spatial } from './spatial/world';
import type { Tactic } from './types';
import { createWorld } from './world';

const BASE: Tactic = { formation: '4-4-2', style: 'possession', mentality: 'equilibre' };

describe('les coups de pied arrêtés dans la tactique', () => {
  it('l’ancien tireur unique vaut pour les penalties et les coups francs, pas pour les corners', () => {
    const old: Tactic = { ...BASE, taker: 7 };
    expect(takerOf(old, 'penalty')).toBe(7);
    expect(takerOf(old, 'freekick')).toBe(7);
    expect(takerOf(old, 'corner')).toBeUndefined();
    expect(setPiecesOf(old)).toEqual({ penalty: 7, freekick: 7 });
  });

  it('désigner un tireur répartit d’abord l’ancien réglage, puis le remplace', () => {
    const t = withTaker({ ...BASE, taker: 7 }, 'penalty', 9);
    expect(t.taker).toBeUndefined();
    expect(takerOf(t, 'penalty')).toBe(9);
    // L'ancien tireur garde les coups francs.
    expect(takerOf(t, 'freekick')).toBe(7);
    // « Automatique » efface le tireur désigné.
    expect(takerOf(withTaker(t, 'freekick', null), 'freekick')).toBeUndefined();
    expect(takerOf(withTaker(t, 'corner', 4), 'corner')).toBe(4);
  });

  it('la combinaison sur corner s’enregistre, et s’efface', () => {
    const t = withCornerAim(BASE, 'far');
    expect(t.setPieces?.aim).toBe('far');
    expect(withCornerAim(t, null).setPieces?.aim).toBeUndefined();
    expect(setPiecesOf(t)).toEqual({ aim: 'far' });
  });
});

describe('les coups de pied arrêtés sur le terrain du noyau', () => {
  const g = createWorld(2024);
  const pm = playerMap(g);
  const on = autoLineup(squadOf(g, 30), '4-4-2');
  const match = (home: Tactic): Spatial =>
    createSpatial(1, [{ on, formation: '4-4-2', tactic: home }, { on: autoLineup(squadOf(g, 31), '4-4-2'), formation: '4-4-2', tactic: BASE }], pm);
  /** L'équipe à domicile installée dans le camp adverse. */
  const attacking = (w: Spatial): Spatial => {
    w.restart = null;
    for (const p of w.teams[0]) [p.x, p.y] = [p.ax + (p.slot === 'G' ? 0 : 38), p.ay];
    for (const p of w.teams[1]) [p.x, p.y] = [Math.min(W - 1.5, p.ax + 20), p.ay];
    return w;
  };
  const idx = (w: Spatial, id: number): number => w.teams[0].findIndex((p) => p.id === id);

  it('le tireur de penalties désigné le tire, même s’il joue en défense', () => {
    const back = on[2];
    const w = attacking(match(withTaker(BASE, 'penalty', back)));
    setRestart(w, 'penalty', 0, W - 11, MID);
    expect(w.restart!.taker).toBe(idx(w, back));
  });

  it('un tireur de corners trop loin du ballon, ou sorti, laisse faire le choix automatique', () => {
    // Le milieu de couloir du côté du corner (le corner se tire en y = 0,5).
    const probe = attacking(match(BASE));
    const wide = [on[5], on[8]].sort((a, b) => probe.teams[0][idx(probe, a)].y - probe.teams[0][idx(probe, b)].y)[0];
    const auto = attacking(match(BASE));
    setRestart(auto, 'corner', 0, W - 0.5, 0.5);
    const w = attacking(match(withTaker(BASE, 'corner', wide)));
    setRestart(w, 'corner', 0, W - 0.5, 0.5);
    expect(w.restart!.taker).toBe(idx(w, wide));
    // Trop loin : on le ramène dans son camp.
    const far = attacking(match(withTaker(BASE, 'corner', wide)));
    far.teams[0][idx(far, wide)].x = W - 0.5 - TAKER_REACH - 5;
    setRestart(far, 'corner', 0, W - 0.5, 0.5);
    expect(far.restart!.taker).toBe(auto.restart!.taker);
    // Expulsé.
    const off = attacking(match(withTaker(BASE, 'corner', wide)));
    off.teams[0][idx(off, wide)].off = true;
    setRestart(off, 'corner', 0, W - 0.5, 0.5);
    expect(off.restart!.taker).not.toBe(idx(off, wide));
  });

  it('avec une combinaison vers un point, le meilleur joueur de tête prend la place de ce point', () => {
    const w = attacking(match(BASE));
    setRestart(w, 'corner', 0, W - 0.5, 0.5);
    const usual = cornerRunners(w, 0, w.restart!.taker, -1);
    const team = w.teams[0];
    const aerial = (i: number): number => team[i].heading + 0.3 * team[i].power;
    const star = usual.reduce((a, b) => (aerial(b) > aerial(a) ? b : a), usual[0]);
    for (const [aim, at] of [['near', 0], ['spot', 1], ['far', 2]] as const) {
      w.setPieces[0] = { aim };
      const list = cornerRunners(w, 0, w.restart!.taker, -1);
      expect(list[at]).toBe(star);
      // Les mêmes joueurs montent, seulement à d'autres places.
      expect(list.filter((i) => i >= 0).sort()).toEqual([...usual].sort());
    }
  });

  it('joué à deux, un coéquipier (ni le tireur, ni un attaquant) vient près du drapeau', () => {
    const w = attacking(match(withCornerAim(BASE, 'short')));
    setRestart(w, 'corner', 0, W - 0.5, 0.5);
    const mate = w.restart!.mate!;
    expect(mate).toBeGreaterThan(0);
    expect(mate).not.toBe(w.restart!.taker);
    expect(w.teams[0][mate].slot).not.toBe('A');
    // Il ne monte pas dans la surface.
    expect(cornerRunners(w, 0, w.restart!.taker, mate)).not.toContain(mate);
    // Sans combinaison, personne ne vient.
    const plain = attacking(match(BASE));
    setRestart(plain, 'corner', 0, W - 0.5, 0.5);
    expect(plain.restart!.mate).toBeUndefined();
  });

  it('sur un coup franc, le tireur tente sa chance seulement bien placé, et d’autant plus qu’il est adroit', () => {
    const w = attacking(match(BASE));
    const r = { s: 0 as const, i: 9 };
    const p = w.teams[0][9];
    const at = (x: number, y: number): number => {
      [p.x, p.y] = [x, y];
      return directChance(w, r);
    };
    expect(at(W - 22, MID)).toBeGreaterThan(0);
    // Trop loin, ou trop excentré : il joue le coup franc comme une remise en jeu.
    expect(at(W - 32, MID)).toBe(0);
    expect(at(W - 20, MID + 16)).toBe(0);
    // Plus près, plus souvent ; plus adroit, plus souvent ; spécialiste, presque toujours.
    expect(at(W - 18, MID)).toBeGreaterThan(at(W - 26, MID));
    const plain = at(W - 22, MID);
    p.finish += 0.2;
    expect(at(W - 22, MID)).toBeGreaterThan(plain);
    p.ability = 'coupfranc';
    expect(at(W - 22, MID)).toBeGreaterThan(0.8);
    // Le gardien ne frappe pas les coups francs.
    expect(directChance(w, { s: 0, i: 0 })).toBe(0);
  });
});

describe('les tireurs dans le moteur par temps forts', () => {
  it('le tireur de penalties et celui des coups francs désignés passent en premier ; le tireur de corners centre les coups francs', () => {
    const g = createWorld(3141);
    const pm = playerMap(g);
    const m = createMatch(9, teamInit(g, 0, true), teamInit(g, 1, true));
    const t = m.teams[0];
    const field = t.on.slice(1);
    const weakest = [...field].sort((a, b) => pm.get(a)!.att - pm.get(b)!.att)[0];
    t.tactic = withTaker(withTaker(t.tactic, 'penalty', weakest), 'freekick', weakest);
    expect(penaltyTakers(m, 0, pm)[0].player.id).toBe(weakest);
    expect(freeKick(m, 0, pm).striker.id).toBe(weakest);
    // Le tireur de corners désigné centre les coups francs, s'il n'est pas celui qu'on cherche de la tête.
    const fk = freeKick(m, 0, pm);
    const crosser = field.find((id) => id !== fk.target.id && id !== weakest)!;
    t.tactic = withTaker(t.tactic, 'corner', crosser);
    expect(freeKick(m, 0, pm).crosser.id).toBe(crosser);
  });
});
