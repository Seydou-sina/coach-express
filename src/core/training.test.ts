import { describe, expect, it } from 'vitest';
import { detailOf, detailsOf, familiesOf } from './attributes';
import { createUserMatch, startCareer } from './game';
import { squadOf } from './league';
import { progressAfterRound } from './progress';
import { BEATS, STYLES } from './ratings';
import { makeRng } from './rng';
import { attachSpatial } from './spatialMatch';
import {
  DEFAULT_PROGRAM, DRILL_CAP, factorsAt, familyTilt, learn, loadFactors, loadOf, prepFor, PREP_BOOST, PREP_BOOST_COUNTER, programOf, sessionsOn,
  setSession, SET_PIECE_GOAL, SET_PIECE_SPREAD,
} from './training';
import type { Game, Player } from './types';
import { createWorld } from './world';

const ME = 36;
const fresh = (): Game => {
  const g = createWorld(909);
  startCareer(g, ME);
  return g;
};
const fieldPlayer = (g: Game): Player => squadOf(g, ME).find((p) => p.pos === 'A')!;
const familySum = (p: Player, fam: 'att' | 'def' | 'phy' | 'men'): number => familiesOf(p)[fam].reduce((s, k) => s + (p.drill?.[k] ?? 0), 0);

describe("l'entraînement en séances", () => {
  it('commence par trois séances de jeu collectif : la charge normale, rien de changé', () => {
    const g = fresh();
    expect(programOf(g)).toEqual(DEFAULT_PROGRAM);
    expect(loadOf(g)).toBe(3);
    expect(loadFactors(g)).toEqual({ gauge: 1, risk: 1, drain: 1, rest: 1 });
    expect(familyTilt(g, fieldPlayer(g))).toEqual({ att: 1, def: 1, phy: 1, men: 1 });
  });

  it('dit à chaque atelier quelles séances de la semaine le renforcent', () => {
    const g = fresh();
    expect(sessionsOn(g, 'att')).toEqual([]);
    setSession(g, 0, 'finition');
    setSession(g, 1, 'puissance');
    setSession(g, 2, 'finition');
    // La finition travaille l'attaque (deux fois), la séance de force le physique et le jeu de tête (l'attaque aussi).
    expect(sessionsOn(g, 'att')).toEqual([{ key: 'finition', slots: [1, 3] }, { key: 'puissance', slots: [2] }]);
    expect(sessionsOn(g, 'phy')).toEqual([{ key: 'puissance', slots: [2] }]);
    expect(sessionsOn(g, 'men')).toEqual([]);
  });

  it('retrouve l’intensité d’une vieille sauvegarde, et l’oublie dès qu’on touche au programme', () => {
    const g = fresh();
    g.intensity = 'leger';
    expect(loadOf(g)).toBe(2);
    expect(loadFactors(g)).toEqual({ gauge: 0.75, risk: 0.85, drain: 0.96, rest: 1.12 });
    g.intensity = 'intense';
    expect(loadFactors(g)).toEqual({ gauge: 1.3, risk: 1.3, drain: 1.07, rest: 0.88 });
    expect(setSession(g, 0, 'finition')).toBe(true);
    expect(g.intensity).toBeUndefined();
    expect(programOf(g)).toEqual(['finition', 'collectif', 'physique']);
    // Un créneau ou une séance qui n'existent pas.
    expect(setSession(g, 3, 'finition')).toBe(false);
    expect(setSession(g, 0, 'sieste' as never)).toBe(false);
    // Entre deux repères, la charge passe en ligne droite.
    expect(factorsAt(3.5).gauge).toBeCloseTo(1.15, 5);
  });

  it('spécialise sans rien ajouter : la note travaillée monte, sa famille se tasse d’autant', () => {
    const g = fresh();
    const p = fieldPlayer(g);
    const before = detailsOf(p);
    learn(p, ['fin', 'tet'], 1);
    expect(p.drill!.fin).toBeCloseTo(1, 5);
    expect(p.drill!.tet).toBeCloseTo(1, 5);
    // Les trois autres cèdent les deux points à parts (presque) égales, au centième près.
    for (const k of ['pas', 'dri', 'cen'] as const) expect(p.drill![k]).toBeCloseTo(-2 / 3, 1);
    expect(familySum(p, 'att')).toBeCloseTo(0, 9);
    // La note détaillée en tient compte : un point de plus en finition.
    expect(detailOf(p, 'fin')).toBe(Math.min(99, before.fin + 1));
    // Jamais plus de 6 points dans un sens ou dans l'autre.
    for (let i = 0; i < 40; i++) learn(p, ['fin'], 1);
    expect(p.drill!.fin).toBeCloseTo(DRILL_CAP, 5);
    expect(Math.min(...familiesOf(p).att.map((k) => p.drill?.[k] ?? 0))).toBeGreaterThanOrEqual(-DRILL_CAP - 1e-9);
    expect(familySum(p, 'att')).toBeCloseTo(0, 9);
    // Une note déjà au plancher n'empêche pas les autres de céder à sa place.
    const q = squadOf(g, ME).find((x) => x.pos !== 'G' && x.id !== p.id)!;
    q.drill = { pas: -DRILL_CAP, fin: 4, dri: 1, cen: 1, tet: 0 };
    learn(q, ['tet'], 1);
    expect(q.drill.tet).toBeCloseTo(1, 9);
    expect(q.drill.pas).toBeCloseTo(-DRILL_CAP, 9);
    expect(familySum(q, 'att')).toBeCloseTo(0, 9);
    // Le tacle d'un gardien n'est pas de son métier : rien ne bouge.
    const keeper = squadOf(g, ME).find((x) => x.pos === 'G')!;
    learn(keeper, ['tac', 'mar'], 1);
    expect(keeper.drill).toBeUndefined();
  });

  it('fait travailler ceux qui suivent la séance, plus vite les jeunes, pas les blessés', () => {
    const g = fresh();
    setSession(g, 0, 'finition');
    setSession(g, 1, 'gardiens');
    const squad = squadOf(g, ME);
    const young = squad.find((p) => p.pos !== 'G')!;
    const old = squad.find((p) => p.pos !== 'G' && p.id !== young.id)!;
    const hurt = squad.find((p) => p.pos !== 'G' && p.id !== young.id && p.id !== old.id)!;
    const keeper = squad.find((p) => p.pos === 'G')!;
    young.age = 19;
    old.age = 32;
    hurt.out = 3;
    progressAfterRound(g, new Set(), new Map(), makeRng(1));
    expect(young.drill!.fin!).toBeGreaterThan(old.drill!.fin!);
    expect(hurt.drill).toBeUndefined();
    // Le gardien suit la séance des gardiens, pas celle de finition.
    expect(keeper.drill!.ref!).toBeGreaterThan(0);
    expect(keeper.drill!.fin).toBeUndefined();
    // Les points de progression vont un peu plus souvent à l'attaque.
    expect(familyTilt(g, young).att).toBeCloseTo(1.4, 5);
    expect(familyTilt(g, keeper).att).toBe(1);
  });

  it('prépare le prochain match : l’adversaire, et davantage si son style domine le tien', () => {
    const g = fresh();
    const me = g.clubs[ME];
    const opp = g.clubs.find((c) => c.division === me.division && c.id !== ME)!;
    expect(prepFor(g, opp.id)).toEqual({ boost: 1, counter: false, setPieces: false });
    setSession(g, 0, 'adversaire');
    me.tactic.style = STYLES[0];
    opp.tactic.style = STYLES.find((s) => BEATS[s] === STYLES[0])!;
    expect(prepFor(g, opp.id)).toEqual({ boost: PREP_BOOST_COUNTER, counter: true, setPieces: false });
    opp.tactic.style = STYLES[0];
    expect(prepFor(g, opp.id).boost).toBe(PREP_BOOST);
  });

  it('fait entrer la préparation dans le match du joueur, dans les deux moteurs', () => {
    const g = fresh();
    const plain = createUserMatch(g)!;
    const side = plain.uf.side;
    expect(plain.match.teams[side].rehearsed).toBeUndefined();
    setSession(g, 0, 'adversaire');
    setSession(g, 1, 'arretes');
    const um = createUserMatch(g)!;
    const t = um.match.teams[side];
    expect(t.rehearsed).toBe(SET_PIECE_GOAL);
    expect(t.boosts.length).toBe(plain.match.teams[side].boosts.length + 1);
    expect(um.match.teams[side === 0 ? 1 : 0].rehearsed).toBeUndefined();
    const live = attachSpatial(um.match, um.pm);
    expect(live.w.rehearsed[side]).toBe(SET_PIECE_SPREAD);
    expect(live.w.rehearsed[side === 0 ? 1 : 0]).toBe(1);
  });
});
