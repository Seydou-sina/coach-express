// Les coups de pied arrêtés : les tireurs désignés et la combinaison sur corner, dans la tactique et sur le terrain.

import { describe, expect, it } from 'vitest';
import { createMatch, penaltyTakers } from './match';
import { freeKick } from './moments';
import { teamInit } from './game';
import { playerMap, squadOf } from './league';
import { autoLineup } from './ratings';
import { clubHabits, crowdEdge, habitsOf, markLag, MIXED_ZONES, setPiecesOf, stayOf, takerOf, UP_COUNT, withCornerAim, withPlan, withTaker } from './setPieces';
import { aims, cornerGuard, cornerRunners } from './spatial/brain';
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
    p.gifts = { coupfranc: 1 };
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

describe('le plan des coups de pied arrêtés', () => {
  const g = createWorld(2024);
  const pm = playerMap(g);
  const onA = autoLineup(squadOf(g, 30), '4-4-2');
  const onB = autoLineup(squadOf(g, 31), '4-4-2');
  const game = (home: Tactic, away: Tactic = BASE): Spatial =>
    createSpatial(1, [{ on: onA, formation: '4-4-2', tactic: home }, { on: onB, formation: '4-4-2', tactic: away }], pm);
  /** Une attaque installée de l'équipe à domicile, et un corner pour elle. */
  const corner = (home: Tactic, away: Tactic = BASE): Spatial => {
    const w = game(home, away);
    w.restart = null;
    for (const p of w.teams[0]) [p.x, p.y] = [p.ax + (p.slot === 'G' ? 0 : 38), p.ay];
    for (const p of w.teams[1]) [p.x, p.y] = [Math.min(W - 1.5, p.ax + 20), p.ay];
    setRestart(w, 'corner', 0, W - 0.5, 0.5);
    return w;
  };
  const aerial = (w: Spatial, s: 0 | 1, i: number): number => w.teams[s][i].heading + 0.3 * w.teams[s][i].power;

  it('chaque réglage s’enregistre ; la valeur par défaut, ou null, l’efface', () => {
    let t = withPlan(BASE, 'up', 'massif');
    t = withPlan(withPlan(withPlan(t, 'defend', 'homme'), 'stay', 0), 'wide', 'centre');
    expect(t.setPieces).toEqual({ up: 'massif', defend: 'homme', stay: 0, wide: 'centre' });
    expect(setPiecesOf(t)).toEqual({ up: 'massif', defend: 'homme', stay: 0, wide: 'centre' });
    expect(withPlan(t, 'up', 'normal').setPieces?.up).toBeUndefined();
    expect(withPlan(t, 'defend', 'zone').setPieces?.defend).toBeUndefined();
    expect(withPlan(t, 'stay', 2).setPieces?.stay).toBeUndefined();
    expect(withPlan(t, 'wide', null).setPieces?.wide).toBeUndefined();
  });

  it('le nombre compte dans les duels, pas avec les réglages par défaut ; un bon marqueur suit son attaquant de plus près', () => {
    expect(crowdEdge({}, {})).toBe(0);
    expect(crowdEdge({ up: 'massif' }, {})).toBeGreaterThan(0);
    expect(crowdEdge({ up: 'prudent' }, {})).toBeLessThan(0);
    expect(crowdEdge({}, { stay: 0 })).toBeLessThan(crowdEdge({}, { stay: 1 }));
    // Les écrans gênent les marqueurs, pas la zone, et d'autant plus que l'attaque monte en nombre.
    expect(crowdEdge({}, { defend: 'homme' })).toBeGreaterThan(crowdEdge({}, { defend: 'mixte' }));
    expect(crowdEdge({ up: 'massif' }, { defend: 'homme' }) - crowdEdge({ up: 'massif' }, {})).toBeGreaterThan(crowdEdge({ up: 'prudent' }, { defend: 'homme' }) - crowdEdge({ up: 'prudent' }, {}));
    expect(markLag(0.9)).toBeLessThan(markLag(0.4));
    expect(markLag(1)).toBeGreaterThanOrEqual(0);
  });

  it('sans réglage, les mêmes joueurs montent qu’avant ; prudent garde ses défenseurs, massif n’en laisse qu’un', () => {
    const plain = corner(BASE);
    const usual = cornerRunners(plain, 0, plain.restart!.taker, -1);
    const normal = corner(withPlan(BASE, 'up', 'normal'));
    expect(cornerRunners(normal, 0, normal.restart!.taker, -1)).toEqual(usual);
    expect(usual.length).toBeLessThanOrEqual(UP_COUNT.normal);

    const careful = corner(withPlan(BASE, 'up', 'prudent'));
    const few = cornerRunners(careful, 0, careful.restart!.taker, -1);
    expect(few.length).toBeLessThanOrEqual(UP_COUNT.prudent);
    expect(few.every((i) => careful.teams[0][i].slot !== 'D')).toBe(true);

    const bold = corner(withPlan(BASE, 'up', 'massif'));
    const many = cornerRunners(bold, 0, bold.restart!.taker, -1);
    expect(many.length).toBeGreaterThan(usual.length);
    expect(many.length).toBeLessThanOrEqual(UP_COUNT.massif);
    // Un seul joueur de champ reste derrière (hors tireur), et c'est un défenseur.
    const behind = bold.teams[0].map((_, i) => i).filter((i) => i > 0 && i !== bold.restart!.taker && !many.includes(i));
    expect(behind).toHaveLength(1);
    expect(bold.teams[0][behind[0]].slot).toBe('D');
  });

  it('en zone, huit défendent (neuf avec un seul devant, dix avec personne) ; chacun à sa place', () => {
    for (const [stay, n] of [[2, 8], [1, 9], [0, 10]] as const) {
      const w = corner(BASE, stay === 2 ? BASE : withPlan(BASE, 'stay', stay));
      const g = cornerGuard(w, 1, cornerRunners(w, 0, w.restart!.taker, -1), null);
      const zones = g.zone.filter((z) => z >= 0);
      expect(zones).toHaveLength(n);
      expect(new Set(zones).size).toBe(n);
      expect(g.mark.every((m) => m < 0)).toBe(true);
    }
  });

  it('à la culotte, le meilleur joueur de tête prend le meilleur des attaquants montés', () => {
    const w = corner(BASE, withPlan(BASE, 'defend', 'homme'));
    const runners = cornerRunners(w, 0, w.restart!.taker, -1).filter((i) => i > 0);
    const g = cornerGuard(w, 1, runners, null);
    const markers = g.mark.map((m, i) => (m >= 0 ? i : -1)).filter((i) => i >= 0);
    expect(markers).toHaveLength(runners.length);
    const bestDef = markers.reduce((a, b) => (aerial(w, 1, b) > aerial(w, 1, a) ? b : a));
    const bestAtt = runners.reduce((a, b) => (aerial(w, 0, b) > aerial(w, 0, a) ? b : a));
    expect(g.mark[bestDef]).toBe(bestAtt);
    // Chaque attaquant n'a qu'un marqueur ; ceux qui restent gardent une zone, les poteaux d'abord.
    expect(new Set(markers.map((i) => g.mark[i])).size).toBe(markers.length);
    expect(g.zone.filter((z) => z >= 0).sort((x, y) => x - y)).toEqual(Array.from({ length: 8 - runners.length }, (_, k) => k));
    // Sur le terrain : un marqueur se tient tout près de son attaquant, côté but.
    const out = aims(w)[1][bestDef];
    const f = w.teams[0][bestAtt];
    expect(Math.hypot(out.x - f.x, out.y - f.y)).toBeLessThan(1.5);
    expect(W - out.x).toBeLessThan(W - f.x);
  });

  it('en défense mixte, les trois meilleurs joueurs de tête gardent les six mètres, les autres marquent', () => {
    const w = corner(BASE, withPlan(BASE, 'defend', 'mixte'));
    const g = cornerGuard(w, 1, cornerRunners(w, 0, w.restart!.taker, -1), null);
    const keepers = g.zone.map((z, i) => (z >= 0 ? i : -1)).filter((i) => i >= 0);
    const top3 = keepers.filter((i) => (MIXED_ZONES as readonly number[]).includes(g.zone[i]));
    expect(top3).toHaveLength(3);
    const minTop = Math.min(...top3.map((i) => aerial(w, 1, i)));
    const markers = g.mark.map((m, i) => (m >= 0 ? i : -1)).filter((i) => i >= 0);
    expect(markers.length).toBeGreaterThan(0);
    expect(markers.every((i) => aerial(w, 1, i) <= minTop)).toBe(true);
  });

  it('un coup franc sur un côté : centré, le tireur de corners le tire et l’équipe monte ; court, un coéquipier vient ; dans l’axe, rien ne change', () => {
    const wideAt = (t: Tactic): Spatial => {
      const w = corner(t);
      setRestart(w, 'freekick', 0, W - 24, MID - 26);
      return w;
    };
    const crosser = onA[6];
    const crossed = wideAt(withTaker(withPlan(BASE, 'wide', 'centre'), 'corner', crosser));
    expect(crossed.restart!.cross).toBe(true);
    expect(crossed.teams[0][crossed.restart!.taker].id).toBe(crosser);
    // Ses grands montent : ceux de la liste se dirigent vers la surface.
    const box = cornerRunners(crossed, 0, crossed.restart!.taker, -1, true);
    const a = aims(crossed)[0];
    for (const i of box) expect(W - a[i].x).toBeLessThan(18);

    const short = wideAt(withPlan(BASE, 'wide', 'court'));
    expect(short.restart!.mate).toBeGreaterThan(0);
    expect(short.restart!.cross).toBeUndefined();

    const auto = wideAt(BASE);
    expect(auto.restart!.cross).toBeUndefined();
    expect(auto.restart!.mate).toBeUndefined();
    // Dans l'axe, le réglage ne compte pas : le coup franc direct reste au tireur de coups francs.
    const central = corner(withPlan(BASE, 'wide', 'centre'));
    setRestart(central, 'freekick', 0, W - 22, MID);
    expect(central.restart!.cross).toBeUndefined();
  });

  it('les habitudes des clubs de l’ordinateur suivent leur style', () => {
    const eleven = autoLineup(squadOf(g, 30), '4-4-2').map((id) => pm.get(id)!);
    const counter = habitsOf(30, 'contre', 'equilibre', eleven);
    expect(counter.up).toBe('prudent');
    expect(stayOf(counter)).toBe(2);
    expect(habitsOf(30, 'possession', 'defensif', eleven).stay).toBe(0);
    // Les mêmes, à chaque fois.
    expect(habitsOf(30, 'pressing', 'offensif', eleven)).toEqual(habitsOf(30, 'pressing', 'offensif', eleven));
    // Une équipe de grands monte en masse, marque à la culotte et centre ses coups francs.
    const tall = eleven.map((p) => (p.pos === 'G' ? p : { ...p, phy: Math.min(99, p.phy + 25), att: p.att }));
    const giants = habitsOf(30, 'possession', 'equilibre', tall.map((p) => ({ ...p, drill: { tet: 20 } })));
    expect(giants.up).toBe('massif');
    expect(giants.defend).toBe('homme');
    expect(giants.wide).toBe('centre');
    expect(clubHabits(g, 30)).toEqual(habitsOf(30, g.clubs[30].tactic.style, g.clubs[30].tactic.mentality, eleven));
  });
});
