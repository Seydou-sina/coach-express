import { describe, expect, it } from 'vitest';
import { familiesOf } from './attributes';
import {
  adjointDrill, AMICAL_BOOST, autoCamp, CAMP_TOTAL, campFreshness, campGoals, campPodium, campRisk, campStars, campYield, chooseDest, destCost, destRefusal,
  canTest, finishCamp, friendlyOffers, needsDest, newCamp, playCampSession, runCampTests, trialEstimate,
  type CampDrill,
} from './camp';
import { freshOf } from './fresh';
import { knows } from './character';
import { cohesionOf } from './dressing';
import { CAMP_EVENT_KEYS, CAMP_EVENTS, eventPlayer, eventText, resolveCampEvent } from './campEvents';
import { ovr } from './ratings';
import { inviteTrials, releaseTrial, signTrial, TRIAL_ID_BASE, trialRefusal } from './trials';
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

describe('les objectifs du stage et son podium', () => {
  const run = (plan: CampDrill[], seed = 909, club = ME): Game => {
    const g = createWorld(seed);
    startCareer(g, club);
    g.camp = newCamp('presaison');
    for (const d of plan) playCampSession(g, d);
    return g;
  };

  it('garde ce que chacun a gagné, et range le podium par points puis par jauge', () => {
    const g = run(['collectif', 'collectif']);
    const camp = g.camp!;
    const total = Object.values(camp.gains ?? {}).reduce((s, x) => s + x.points, 0);
    expect(total).toBe(camp.points);
    const podium = campPodium(g, camp);
    expect(podium).toHaveLength(3);
    for (let i = 1; i < podium.length; i++) {
      const [a, b] = [podium[i - 1].gain, podium[i].gain];
      expect(a.points > b.points || (a.points === b.points && a.gauge >= b.gauge)).toBe(true);
    }
    expect(Object.values(camp.stars ?? {}).reduce((s, x) => s + x, 0)).toBe(2);
    // La jauge de chacun, après la séance, pour la remplir à l'écran.
    expect(camp.last!.rows.every((r) => r.prog !== undefined && r.prog >= 0 && r.prog <= 100)).toBe(true);
  });

  it('une récupération ne rapporte rien, mais compte dans ce qu’on pouvait gagner : c’est son prix', () => {
    const g = run(['repos', 'repos']);
    expect(campYield(g.camp!)).toBe(0);
    expect(g.camp!.room ?? 0).toBeGreaterThan(0);
    expect(campPodium(g, g.camp!)).toEqual([]);
  });

  it('un stage varié et dosé tient les trois objectifs ; tout en fond ou tout en physique, non', () => {
    const plans: Record<string, CampDrill[]> = {
      dose: ['collectif', 'technique', 'collectif', 'repos', 'collectif', 'amical'],
      fond: ['collectif', 'collectif', 'collectif', 'collectif', 'collectif', 'collectif'],
      physique: ['physique', 'puissance', 'physique', 'puissance', 'physique', 'puissance'],
    };
    const stars = (plan: CampDrill[]): number[] => [11, 22, 33].map((seed) => {
      const g = run(plan, seed);
      return campStars(g, g.camp!);
    });
    expect(stars(plans.dose)).toEqual([3, 3, 3]);
    // Tout en fond : beaucoup de progrès, mais une équipe entamée et rien de varié.
    for (const seed of [11, 22, 33]) {
      const g = run(plans.fond, seed);
      const goals = Object.fromEntries(campGoals(g, g.camp!).map((x) => [x.key, x.done]));
      expect(goals).toEqual({ progres: true, forme: false, variete: false });
    }
    expect(Math.max(...stars(plans.physique))).toBeLessThanOrEqual(1);
  });
});

describe('la destination du stage et les matchs amicaux', () => {
  it('on choisit où partir avant la première séance : on paie, et la mer soude le groupe', () => {
    const g = inCamp();
    g.cash = 100;
    expect(needsDest(g.camp!)).toBe(true);
    const cohesion = cohesionOf(g);
    expect(chooseDest(g, 'mer')).toBe(true);
    expect(g.cash).toBe(100 - destCost(g, 'mer'));
    expect(cohesionOf(g)).toBeGreaterThan(cohesion);
    expect(needsDest(g.camp!)).toBe(false);
    expect(destRefusal(g, 'montagne')).toBe('la destination est déjà choisie');
  });

  it('sans assez d’argent, on reste au club ; une séance jouée sans choix part du club', () => {
    const g = inCamp();
    g.cash = 1;
    expect(destRefusal(g, 'montagne')).toBe('ta caisse ne suffit pas');
    expect(chooseDest(g, 'montagne')).toBe(false);
    expect(destRefusal(g, 'club')).toBeNull();
    playCampSession(g, 'collectif');
    expect(g.camp!.dest).toBe('club');
    // La trêve n'a pas de destination à choisir : on part au soleil.
    const t = fresh();
    t.camp = newCamp('treve');
    expect(needsDest(t.camp)).toBe(false);
  });

  it('l’altitude fait progresser plus et fatigue plus ; la mer fatigue moins', () => {
    const plan: CampDrill[] = ['collectif', 'collectif', 'collectif'];
    const run = (dest: 'club' | 'montagne' | 'mer') => {
      const g = inCamp();
      g.cash = 1000;
      chooseDest(g, dest);
      for (const d of plan) playCampSession(g, d);
      return { yield: campYield(g.camp!), fresh: campFreshness(g) };
    };
    const club = run('club');
    const mountain = run('montagne');
    const sea = run('mer');
    expect(mountain.yield).toBeGreaterThan(club.yield * 1.1);
    expect(mountain.fresh).toBeLessThan(club.fresh);
    expect(sea.fresh).toBeGreaterThan(club.fresh);
  });

  it('trois affiches par amical, de plus en plus fortes et lucratives ; le match paie et se garde', () => {
    const g = inCamp();
    const offers = friendlyOffers(g);
    expect(offers.map((o) => o.tier)).toEqual(['local', 'egal', 'grand']);
    expect(new Set(offers.map((o) => o.opp)).size).toBe(3);
    expect(offers[2].level).toBeGreaterThan(offers[0].level);
    expect(offers[2].gate).toBeGreaterThan(offers[1].gate);
    expect(offers[1].gate).toBeGreaterThan(offers[0].gate);
    // Toujours les mêmes pour cette séance.
    expect(friendlyOffers(g)).toEqual(offers);
    const cash = g.cash;
    const fans = g.fans;
    const report = playCampSession(g, 'amical', 'grand')!;
    expect(report.friendly).toMatchObject({ tier: 'grand', opp: offers[2].opp, gate: offers[2].gate });
    expect(g.cash).toBe(cash + offers[2].gate);
    expect(g.fans).toBeGreaterThanOrEqual(fans + offers[2].fans);
    expect(g.camp!.friendlies).toHaveLength(1);
    // Un club affronté n'est plus proposé.
    expect(friendlyOffers(g).some((o) => o.opp === offers[2].opp)).toBe(false);
  });
});

describe('les tests physiques et les joueurs à l’essai', () => {
  const started = (): Game => {
    const g = inCamp();
    inviteTrials(g);
    chooseDest(g, 'club');
    return g;
  };

  it('les tests du premier jour mesurent chacun et apprennent au club sa robustesse, une seule fois', () => {
    const g = started();
    const squad = squadOf(g, ME);
    expect(canTest(g.camp!)).toBe(true);
    const tests = runCampTests(g)!;
    expect(tests.rows).toHaveLength(squad.length + 3);
    for (const r of tests.rows) {
      expect(r.sprint).toBeGreaterThanOrEqual(3.7);
      expect(r.sprint).toBeLessThanOrEqual(4.6);
      expect(r.vma).toBeGreaterThanOrEqual(14);
      expect(r.vma).toBeLessThanOrEqual(21);
    }
    expect(squad.every((p) => knows(p, 'rob'))).toBe(true);
    expect(tests.learned.length).toBeGreaterThan(0);
    expect(canTest(g.camp!)).toBe(false);
    expect(runCampTests(g)).toBeNull();
  });

  it('pas de tests avant la destination, ni après la première séance', () => {
    const g = inCamp();
    expect(canTest(g.camp!)).toBe(false);
    chooseDest(g, 'club');
    playCampSession(g, 'collectif');
    expect(canTest(g.camp!)).toBe(false);
  });

  it('trois joueurs à l’essai à chaque présaison, à part des numéros du monde', () => {
    const g = fresh();
    const next = g.nextPlayerId;
    endSeason(g);
    const trials = g.camp!.trials!;
    expect(trials).toHaveLength(3);
    expect(trials.every((t) => t.player.id >= TRIAL_ID_BASE && t.player.clubId === -1)).toBe(true);
    expect(trials.map((t) => t.player.age)).toEqual([expect.any(Number), expect.any(Number), expect.any(Number)]);
    expect(trials[0].player.age).toBeLessThanOrEqual(19);
    expect(trials[0].player.pot - ovr(trials[0].player)).toBeGreaterThanOrEqual(6);
    // Les numéros du monde n'ont pas bougé pour eux.
    expect(g.nextPlayerId).toBeGreaterThanOrEqual(next);
    expect(g.players.some((p) => p.id >= TRIAL_ID_BASE)).toBe(false);
  });

  it('la fourchette de niveau contient toujours la vérité et se resserre à chaque séance', () => {
    const g = started();
    for (const t of g.camp!.trials!) {
      const truth = ovr(t.player);
      let width = Infinity;
      for (let seen = 0; seen <= 6; seen++) {
        const e = trialEstimate({ ...t, seen }, truth);
        expect(e.lo).toBeLessThanOrEqual(truth);
        expect(e.hi).toBeGreaterThanOrEqual(truth);
        expect(e.potLo).toBeLessThanOrEqual(t.player.pot);
        expect(e.potHi).toBeGreaterThanOrEqual(t.player.pot);
        expect(e.hi - e.lo).toBeLessThanOrEqual(width);
        width = e.hi - e.lo;
      }
      expect(trialEstimate({ ...t, seen: 4 }, truth)).toMatchObject({ lo: truth, hi: truth });
    }
    // Une séance (pas une récupération) les fait mieux connaître.
    playCampSession(g, 'collectif');
    playCampSession(g, 'repos');
    expect(g.camp!.trials!.map((t) => t.seen)).toEqual([1, 1, 1]);
  });

  it('on signe un joueur à l’essai sans prime ; on en renvoie un ; les autres repartent à la fin', () => {
    const g = started();
    g.cash = 500;
    const [a, b, c] = g.camp!.trials!;
    const cash = g.cash;
    expect(trialRefusal(g, a.player.id)).toBeNull();
    expect(signTrial(g, a.player.id)).toBe(true);
    expect(g.cash).toBe(cash);
    const signed = g.players.find((p) => p.id === a.player.id)!;
    expect(signed.clubId).toBe(ME);
    expect(signed.wage).toBeGreaterThan(0);
    expect(signTrial(g, a.player.id)).toBe(false);
    expect(releaseTrial(g, b.player.id)).toBe(true);
    expect(trialRefusal(g, b.player.id)).toBe('il n’est plus à l’essai');
    // Signé, il s'entraîne avec le groupe.
    const report = playCampSession(g, 'collectif')!;
    expect(report.rows.some((r) => r.id === a.player.id)).toBe(true);
    finishCamp(g);
    expect(g.players.some((p) => p.id === c.player.id)).toBe(false);
    expect(g.players.some((p) => p.id === a.player.id)).toBe(true);
  });
});

describe('les imprévus du stage', () => {
  const started = (): Game => {
    const g = inCamp();
    inviteTrials(g);
    chooseDest(g, 'club');
    return g;
  };

  it('un imprévu tombe après la 2e et la 4e séance de présaison, jamais deux fois le même', () => {
    const g = started();
    playCampSession(g, 'collectif');
    expect(g.camp!.event).toBeUndefined();
    playCampSession(g, 'collectif');
    const first = g.camp!.event!;
    expect(first).toMatchObject({ after: 2 });
    expect(CAMP_EVENT_KEYS).toContain(first.key);
    expect(resolveCampEvent(g, 0)).toBe(true);
    expect(resolveCampEvent(g, 0)).toBe(false);
    expect(g.camp!.lastEvent?.choice).toBe(0);
    playCampSession(g, 'collectif');
    expect(g.camp!.lastEvent).toBeUndefined();
    playCampSession(g, 'collectif');
    expect(g.camp!.event!.key).not.toBe(first.key);
    // Pas tranché : l'adjoint s'en charge à la séance suivante.
    playCampSession(g, 'repos');
    expect(g.camp!.events!.map((e) => e.after)).toEqual([2, 4]);
    playCampSession(g, 'amical');
    expect(g.camp!.event).toBeUndefined();
  });

  it('chaque choix fait ce qu’il annonce : cohésion, caisse, moral du joueur de la carte', () => {
    const g = started();
    playCampSession(g, 'collectif');
    playCampSession(g, 'collectif');
    const ev = g.camp!.event!;
    ev.key = 'retard';
    ev.who = squadOf(g, g.userClubId)[0].id;
    const p = eventPlayer(g, g.camp!, ev)!;
    p.morale = 60;
    const coh = cohesionOf(g);
    const cash = g.cash;
    resolveCampEvent(g, 0);
    expect(cohesionOf(g)).toBe(coh + CAMP_EVENTS.retard.choices[0].effect.cohesion!);
    expect(p.morale).toBe(52);
    expect(g.cash).toBeGreaterThan(cash);
  });

  it('la fraîcheur de groupe se gagne ou se perd au point près', () => {
    const g = started();
    playCampSession(g, 'physique');
    playCampSession(g, 'physique');
    const ev = g.camp!.event!;
    ev.key = 'chaleur';
    delete ev.who;
    const before = campFreshness(g);
    resolveCampEvent(g, 0);
    expect(campFreshness(g) - before).toBeGreaterThanOrEqual(4);
    expect(campFreshness(g) - before).toBeLessThanOrEqual(5);
  });

  it('l’imprévu du joueur à l’essai le fait mieux connaître ; l’adjoint, lui, le fait attendre', () => {
    const g = started();
    playCampSession(g, 'collectif');
    playCampSession(g, 'collectif');
    const ev = g.camp!.event!;
    const t = g.camp!.trials![0];
    ev.key = 'essai';
    ev.who = t.player.id;
    expect(eventText(g, g.camp!, ev)).toContain(t.player.last);
    resolveCampEvent(g, 0);
    expect(t.seen).toBe(4);
    expect(CAMP_EVENTS.essai.adjoint).toBe(1);
  });

  it('avec l’adjoint, les imprévus sont tranchés et comptés dans le bilan', () => {
    const g = started();
    autoCamp(g);
    expect(g.camp!.event).toBeUndefined();
    expect(g.camp!.events).toHaveLength(2);
    finishCamp(g);
    expect(g.inbox!.at(-1)!.text).toMatch(/2 imprévus au vestiaire/);
  });

  it('la trêve n’en a qu’un', () => {
    const g = fresh();
    g.camp = newCamp('treve');
    autoCamp(g);
    expect(g.camp!.events).toHaveLength(1);
  });
});
