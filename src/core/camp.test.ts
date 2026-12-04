import { describe, expect, it } from 'vitest';
import { familiesOf } from './attributes';
import {
  adjointDrill, AMICAL_BOOST, autoCamp, CAMP_TOTAL, campFreshness, campRisk, finishCamp, newCamp, playCampSession,
} from './camp';
import { freshOf } from './fresh';
import { completeRound, endSeason, startCareer } from './game';
import { answerStory, WINTER_ROUND } from './hooks';
import { kindOf } from './inbox';
import { squadOf } from './league';
import { baseRate } from './progress';
import type { Game, Player } from './types';
import { createWorld } from './world';

const ME = 36;
const fresh = (): Game => {
  const g = createWorld(909);
  startCareer(g, ME);
  return g;
};
/** Un club au début d'un stage de présaison. */
const inCamp = (): Game => {
  const g = fresh();
  g.camp = newCamp('presaison');
  return g;
};
const familySum = (p: Player, fam: 'att' | 'def' | 'phy' | 'men'): number => familiesOf(p)[fam].reduce((s, k) => s + (p.drill?.[k] ?? 0), 0);

describe('les stages, séance par séance', () => {
  it('ouvre un stage de présaison à chaque intersaison, pas au tout premier match d’une carrière', () => {
    const g = fresh();
    expect(g.camp).toBeUndefined();
    endSeason(g);
    expect(g.camp).toMatchObject({ kind: 'presaison', total: CAMP_TOTAL.presaison, done: [], points: 0, hurt: 0 });
  });

  it('une séance de fond : la jauge monte, la fraîcheur baisse, le joueur de la séance compte double', () => {
    const g = inCamp();
    const squad = squadOf(g, ME);
    const prog = new Map(squad.map((p) => [p.id, p.prog ?? 0]));
    const report = playCampSession(g, 'collectif')!;
    expect(report.drill).toBe('collectif');
    expect(report.rows).toHaveLength(squad.filter((p) => !p.out).length);
    expect(report.hurt).toBeUndefined();
    for (const r of report.rows) {
      const p = squad.find((x) => x.id === r.id)!;
      expect(r.dfresh).toBeLessThan(0);
      expect(freshOf(p)).toBe(r.fresh);
      // Ceux qui progressent encore ont pris de la jauge (ou un point, si elle a débordé).
      if (baseRate(p) > 0) expect(r.gauge > 0 && ((p.prog ?? 0) > prog.get(p.id)! || (r.points?.length ?? 0) > 0)).toBe(true);
      else expect(r.gauge).toBe(0);
    }
    // Le joueur de la séance, tiré parmi ceux qui progressent encore.
    const star = report.rows.find((r) => r.id === report.star)!;
    expect(star.gauge).toBeGreaterThan(0);
    expect(g.camp!.done).toEqual(['collectif']);
    expect(g.camp!.last).toBe(report);
  });

  it('spécialise sans rien ajouter, et les gardiens font leur travail pendant un exercice de joueurs de champ', () => {
    const g = inCamp();
    const report = playCampSession(g, 'finition')!;
    const squad = squadOf(g, ME);
    const striker = squad.find((p) => p.pos === 'A' && !p.out)!;
    const keeper = squad.find((p) => p.pos === 'G' && !p.out)!;
    expect(striker.drill!.fin!).toBeGreaterThan(0);
    expect(familySum(striker, 'att')).toBeCloseTo(0, 9);
    expect(report.rows.find((r) => r.id === striker.id)).toMatchObject({ dk: 'fin' });
    expect(keeper.drill!.ref!).toBeGreaterThan(0);
    expect(keeper.drill!.fin).toBeUndefined();
    expect(report.rows.find((r) => r.id === keeper.id)).toMatchObject({ dk: 'ref' });
    // Un gardien court peu : la séance lui coûte moins qu'à un joueur de champ.
    expect(report.rows.find((r) => r.id === keeper.id)!.dfresh).toBeGreaterThan(report.rows.find((r) => r.id === striker.id)!.dfresh);
  });

  it('la récupération rend de la fraîcheur sans faire progresser ; les blessés ne s’entraînent pas', () => {
    const g = inCamp();
    const hurt = squadOf(g, ME)[3];
    hurt.out = 2;
    playCampSession(g, 'physique');
    const after = campFreshness(g);
    expect(after).toBeLessThan(100);
    expect(freshOf(hurt)).toBe(100);
    const report = playCampSession(g, 'repos')!;
    expect(campFreshness(g)).toBeGreaterThan(after);
    expect(report.rows.every((r) => r.gauge === 0 && r.dfresh >= 0)).toBe(true);
    expect(report.rows.some((r) => r.id === hurt.id)).toBe(false);
    expect(report.star).toBeUndefined();
  });

  it('le risque de blessure : nul aux séances légères, plus grand pour un joueur entamé', () => {
    const g = inCamp();
    const p = squadOf(g, ME).find((x) => x.pos === 'M')!;
    expect(campRisk(g, p, 'collectif')).toBe(0);
    expect(campRisk(g, p, 'repos')).toBe(0);
    const freshRisk = campRisk(g, p, 'physique');
    expect(freshRisk).toBeGreaterThan(0);
    expect(campRisk(g, p, 'amical')).toBeLessThan(freshRisk);
    p.fresh = 60;
    expect(campRisk(g, p, 'physique')).toBeGreaterThan(freshRisk);
    // Sur beaucoup de séances chargées, il y a des blessés, mais pas une hécatombe.
    let hurt = 0;
    let players = 0;
    for (let season = 1; season <= 12; season++) {
      const h = inCamp();
      h.season = season;
      for (let i = 0; i < CAMP_TOTAL.presaison; i++) players += playCampSession(h, 'physique')!.rows.length;
      hurt += h.camp!.hurt;
    }
    expect(hurt).toBeGreaterThan(0);
    expect(hurt / players).toBeLessThan(0.03);
  });

  it('se joue jusqu’au bout, pas une séance de plus ; l’adjoint finit et fait souffler une équipe entamée', () => {
    const g = inCamp();
    expect(adjointDrill(g)).toBe('physique');
    for (const p of squadOf(g, ME)) p.fresh = 60;
    expect(adjointDrill(g)).toBe('repos');
    autoCamp(g);
    expect(g.camp!.done).toHaveLength(CAMP_TOTAL.presaison);
    expect(playCampSession(g, 'collectif')).toBeNull();
    const none = fresh();
    expect(playCampSession(none, 'collectif')).toBeNull();
  });

  it('se termine par une semaine de repos, la mise en place des amicaux et un bilan dans les messages', () => {
    const g = inCamp();
    for (const d of ['amical', 'amical', 'amical', 'collectif'] as const) playCampSession(g, d);
    const tired = campFreshness(g);
    finishCamp(g);
    expect(g.camp).toBeNull();
    // Les deux séances restantes jouées par l'adjoint, puis la semaine de repos.
    expect(campFreshness(g)).toBeGreaterThan(tired);
    // Trois amicaux, deux comptent.
    expect(g.nextBoost?.ctl).toBeCloseTo(1 + 2 * AMICAL_BOOST, 9);
    expect(g.nextBoost?.label).toContain('Matchs amicaux du stage');
    const msg = (g.inbox ?? []).find((m) => m.text.startsWith('Stage de présaison terminé : 6 séances'));
    expect(msg).toBeTruthy();
    expect(kindOf(msg!)).toBe('equipe');
  });

  it('à la trêve, « Stage au soleil » ouvre un stage de quatre séances ; le match venu, l’adjoint le termine', () => {
    const g = fresh();
    for (let i = 0; i <= WINTER_ROUND; i++) {
      completeRound(g);
      g.rewards = null;
      if (g.round <= WINTER_ROUND) g.story = null;
    }
    expect(g.story?.id).toBe('winter');
    const cash = g.cash;
    const cost = g.story!.cost!;
    answerStory(g, 'a');
    expect(g.cash).toBeCloseTo(cash - cost, 5);
    expect(g.camp).toMatchObject({ kind: 'treve', total: CAMP_TOTAL.treve, done: [] });
    playCampSession(g, 'collectif');
    const round = g.round;
    completeRound(g);
    expect(g.round).toBe(round + 1);
    expect(g.camp).toBeNull();
    expect((g.inbox ?? []).some((m) => m.text.startsWith('Stage de la trêve terminé : 4 séances'))).toBe(true);
  });
});
