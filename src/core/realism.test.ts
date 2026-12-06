// Les scores réalistes : les gros écarts adoucis, le bloc bas et le contre d'une équipe dominée, dans les deux moteurs,
// et le petit club de l'ordinateur qui ferme le jeu chez plus fort que lui. Les grandes mesures (buts par match,
// victoires du favori selon l'écart) se font avec `npm run realisme`.

import { describe, expect, it } from 'vitest';
import { createUserMatch, startCareer, UNDERDOG_GAP } from './game';
import { clubLevel, playerMap, squadOf } from './league';
import { createMatch, simulate, soften, TUNE as FAST, type TeamInit } from './match';
import { autoLineup } from './ratings';
import { planOf } from './spatial/tactics';
import { TUNE } from './spatial/tune';
import { createSpatial, dominance, setEdges, sideCentresOf, type Centres } from './spatial/world';
import type { Game, Mentality, Player, Style, Tactic } from './types';
import { createWorld } from './world';

const clampNote = (v: number): number => Math.max(1, Math.min(99, v));

/** Deux équipes jumelles tirées du même effectif, la première relevée de `plus` points. */
function twins(plus: number): { g: Game; pm: Map<number, Player>; strong: Player[]; weak: Player[] } {
  const g = createWorld(99);
  const pm = playerMap(g);
  const base = squadOf(g, 35);
  const copy = (offset: number, d: number): Player[] => {
    const squad = base.map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id, att: clampNote(p.att + d), def: clampNote(p.def + d), phy: clampNote(p.phy + d), men: clampNote(p.men + d) }));
    for (const p of squad) pm.set(p.id, p);
    return squad;
  };
  return { g, pm, strong: copy(920000, plus), weak: copy(910000, 0) };
}
const tacticOf = (g: Game, clubId: number, over: { style?: Style; mentality?: Mentality } = {}): Tactic => ({
  ...g.clubs[clubId].tactic, formation: '4-4-2', style: 'possession', mentality: 'equilibre', ...over,
});

describe('les gros écarts sont adoucis', () => {
  it('dans le moteur par temps forts : un rapport de forces ne change pas jusqu’à dix points, puis compte moins', () => {
    const at = (points: number): number => Math.exp(points / FAST.scale);
    expect(soften(at(6))).toBeCloseTo(at(6), 10);
    expect(soften(at(-10))).toBeCloseTo(at(-10), 10);
    // Vingt points d'écart comptent comme quatorze, dans les deux sens.
    expect(soften(at(20))).toBeCloseTo(at(10 + 10 * FAST.gapSlope), 10);
    expect(soften(at(-20))).toBeCloseTo(at(-10 - 10 * FAST.gapSlope), 10);
  });

  it('dans le noyau : au-delà de dix points, chaque équipe est comparée à une moyenne décalée', () => {
    const centres = { pass: 0.5, quick: 0.5 } as Centres;
    expect(sideCentresOf(centres, 8)).toEqual([centres, centres]);
    const [strong, weak] = sideCentresOf(centres, 20);
    // Le plus fort perd la moitié du surplus adouci, le plus faible la gagne : vingt points en valent quatorze.
    const shift = ((20 - TUNE.gapKnee) * (1 - TUNE.gapSlope)) / 2 / 99;
    expect(strong.pass).toBeCloseTo(0.5 + shift, 10);
    expect(weak.pass).toBeCloseTo(0.5 - shift, 10);
    const [weakHome, strongAway] = sideCentresOf(centres, -20);
    expect(weakHome.pass).toBeCloseTo(0.5 - shift, 10);
    expect(strongAway.pass).toBeCloseTo(0.5 + shift, 10);
  });
});

describe('le bloc bas et le contre d’une équipe dominée', () => {
  it('dans le noyau : seule une équipe défensive nettement plus faible reçoit le bloc bas', () => {
    const { g, pm, strong, weak } = twins(10);
    const side = (squad: Player[], tactic: Tactic) => ({ on: autoLineup(squad, '4-4-2'), formation: '4-4-2' as const, tactic });
    const w = createSpatial(1, [side(strong, tacticOf(g, 35)), side(weak, tacticOf(g, 36, { mentality: 'defensif' }))], pm);
    expect(w.gap).toBeGreaterThan(8);
    expect(dominance(w, 0)).toBe(0);
    expect(dominance(w, 1)).toBeGreaterThan(0.5);
    expect(w.low).toEqual([0, TUNE.lowBlock * dominance(w, 1)]);
    // Le favori ferme le jeu à son tour : il n'est pas dominé, il ne reçoit rien ; l'autre, revenu à l'équilibre, perd le sien.
    w.plans[0] = planOf(tacticOf(g, 35, { mentality: 'defensif' }));
    w.plans[1] = planOf(tacticOf(g, 36));
    setEdges(w);
    expect(w.low).toEqual([0, 0]);
    // À forces égales, le bloc bas ne donne rien.
    const even = twins(0);
    const flat = createSpatial(1, [side(even.strong, tacticOf(even.g, 35)), side(even.weak, tacticOf(even.g, 36, { mentality: 'defensif' }))], even.pm);
    expect(flat.low).toEqual([0, 0]);
  });

  it('dans le moteur par temps forts : face à dix points de plus, bloc bas et contre font mieux tenir le plus faible', () => {
    const { g, pm, strong, weak } = twins(10);
    const init = (clubId: number, squad: Player[], tactic: Tactic): TeamInit => {
      const on = autoLineup(squad, tactic.formation);
      return { clubId, name: g.clubs[clubId].name, ai: true, tactic, on, bench: squad.filter((p) => !on.includes(p.id)).map((p) => p.id) };
    };
    /** Les points par match du favori, et les buts qu'il marque, sur 600 matchs (autant à domicile qu'à l'extérieur). */
    const duel = (over: { style?: Style; mentality?: Mentality }): { pts: number; goals: number } => {
      let pts = 0;
      let goals = 0;
      const n = 600;
      for (let i = 0; i < n; i++) {
        const favHome = i % 2 === 0;
        const A = init(35, strong, tacticOf(g, 35));
        const B = init(36, weak, tacticOf(g, 36, over));
        const m = createMatch(7000 + i, favHome ? A : B, favHome ? B : A);
        simulate(m, pm);
        const gf = m.teams[favHome ? 0 : 1].goals;
        const ga = m.teams[favHome ? 1 : 0].goals;
        pts += gf > ga ? 3 : gf === ga ? 1 : 0;
        goals += gf;
      }
      return { pts: pts / n, goals: goals / n };
    };
    const plain = duel({});
    const low = duel({ mentality: 'defensif' });
    const lowCounter = duel({ mentality: 'defensif', style: 'contre' });
    // Le bloc bas fait marquer moins le favori ; avec le contre, il lui prend nettement des points.
    expect(low.goals).toBeLessThan(plain.goals - 0.2);
    expect(lowCounter.pts).toBeLessThan(plain.pts - 0.15);
  });
});

describe('le petit chez le gros', () => {
  it('un club de l’ordinateur nettement plus faible que toi ferme le jeu, pas un club de ton niveau', () => {
    const fresh = (): Game => {
      const g = createWorld(31);
      startCareer(g, 33);
      return g;
    };
    const even = fresh();
    const first = createUserMatch(even)!.match;
    const oppSide = first.teams[0].ai ? 0 : 1;
    const oppId = first.teams[oppSide].clubId;
    const gap = clubLevel(even, 33) - clubLevel(even, oppId);
    if (Math.abs(gap) < UNDERDOG_GAP - 1) expect(first.teams[oppSide].tactic.mentality).toBe('equilibre');
    // Le même adversaire, affaibli de quinze points : il joue le bloc bas.
    const g = fresh();
    for (const p of squadOf(g, oppId)) for (const k of ['att', 'def', 'phy', 'men'] as const) p[k] = clampNote(p[k] - 15 - Math.max(0, -gap));
    const m = createUserMatch(g)!.match;
    expect(m.teams[oppSide].tactic.mentality).toBe('defensif');
    expect(m.teams[oppSide].baseMentality).toBe('defensif');
    expect(m.teams[oppSide === 0 ? 1 : 0].tactic.mentality).not.toBe('defensif');
  });
});
