import { describe, expect, it } from 'vitest';
import { aiTraining, BIG_CLUB } from './economy';
import { freshOf, TIRED } from './fresh';
import { completeRound, startCareer } from './game';
import {
  aiSoloAfterRound,
  hireTutor,
  playSolo,
  SOLO_BASE,
  soloDone,
  soloFresh,
  soloGauge,
  soloKeys,
  soloLeft,
  soloRefusal,
  soloRisk,
  soloSlots,
  TUTOR_ROUNDS,
  tutorAfterRound,
  tutorCost,
  tutorOf,
  tutorRefusal,
} from './individual';
import { squadOf, userSquad } from './league';
import { gaugeGain, LAST_AGE, stuck, TUTOR_BOOST } from './progress';
import { ovr } from './ratings';
import { addMember, SOLID, staffLevel } from './staff';
import type { Game, Player } from './types';
import { createWorld } from './world';

/** Un club de Division 4. */
const ME = 36;
const fresh = (club = ME): Game => {
  const g = createWorld(909);
  startCareer(g, club);
  return g;
};
/** Les joueurs de champ du club qui progressent encore, du plus jeune au plus âgé. */
const prospects = (g: Game): Player[] =>
  userSquad(g)
    .filter((p) => !stuck(p) && p.pos !== 'G')
    .sort((a, b) => a.age - b.age || a.id - b.id);
const statSum = (ps: Player[]): number => ps.reduce((s, p) => s + p.att + p.def + p.phy + p.men, 0);

describe('les séances particulières', () => {
  it('trois par semaine ; une de plus avec un centre de niveau 3, une autre avec un bon adjoint', () => {
    const g = fresh();
    g.buildings.entrainement = 1;
    expect(soloSlots(g)).toBe(SOLO_BASE);
    g.buildings.entrainement = 3;
    expect(soloSlots(g)).toBe(SOLO_BASE + 1);
    addMember(g, 'adjoint', 4);
    expect(staffLevel(g, 'adjoint')).toBeGreaterThanOrEqual(SOLID);
    expect(soloSlots(g)).toBe(SOLO_BASE + 2);
  });

  it('remplit la jauge tout de suite et coûte de la fraîcheur, les deux à proportion de la charge', () => {
    const g = fresh();
    const p = prospects(g)[0];
    p.prog = 0;
    p.fresh = 100;
    // Un exercice chargé (charge 2) vaut et coûte deux fois un exercice ordinaire (charge 1).
    expect(soloGauge(g, p, 'physique')).toBeCloseTo(2 * soloGauge(g, p, 'defense'), 0);
    expect(soloFresh(p, 'physique')).toBeCloseTo(2 * soloFresh(p, 'defense'), 0);
    const gauge = soloGauge(g, p, 'defense');
    const cost = soloFresh(p, 'defense');
    const r = playSolo(g, p.id, 'defense');
    expect(r).not.toBeNull();
    expect(gauge).toBeGreaterThan(5);
    expect(r!.gauge).toBeCloseTo(gauge, 0);
    expect(r!.prog).toBe(Math.round(p.prog ?? 0));
    expect(freshOf(p)).toBeCloseTo(100 - cost, 0);
    expect(r!.dfresh).toBeCloseTo(-cost, 0);
    // Ses notes de tacle montent (à somme nulle dans sa famille, voir training.ts).
    expect(r!.dk).toBe('tac');
    expect(r!.dv!).toBeGreaterThan(0);
    expect(soloDone(g)).toHaveLength(1);
  });

  it('se donnent une par une jusqu’au bout de la semaine ; de nouvelles reviennent après le match', () => {
    const g = fresh();
    const p = prospects(g)[0];
    const slots = soloSlots(g);
    for (let i = 0; i < slots; i++) expect(playSolo(g, p.id, 'mental')).not.toBeNull();
    expect(soloLeft(g)).toBe(0);
    expect(soloRefusal(g, p)).toMatch(/Plus de séance/);
    expect(playSolo(g, p.id, 'mental')).toBeNull();
    completeRound(g);
    expect(soloDone(g)).toEqual([]);
    expect(soloLeft(g)).toBe(slots);
  });

  it('refuse un joueur d’un autre club, un joueur qui ne progresse plus, un blessé, un exercice d’un autre poste', () => {
    const g = fresh();
    const p = prospects(g)[0];
    expect(soloRefusal(g, squadOf(g, 0)[0])).toMatch(/pas au club/);
    const { pot, age } = p;
    p.pot = ovr(p);
    expect(soloRefusal(g, p)).toMatch(/potentiel/);
    p.pot = pot;
    p.age = LAST_AGE + 1;
    expect(soloRefusal(g, p)).toMatch(/ne progresse plus/);
    p.age = age;
    p.out = 2;
    expect(soloRefusal(g, p)).toMatch(/blessé/);
    p.out = 0;
    expect(soloRefusal(g, p)).toBeNull();
    const keeper = userSquad(g).find((x) => x.pos === 'G')!;
    expect(soloKeys(keeper)).toContain('gardiens');
    expect(soloKeys(keeper)).not.toContain('finition');
    expect(soloKeys(p)).not.toContain('gardiens');
    expect(playSolo(g, p.id, 'gardiens')).toBeNull();
    expect(soloDone(g)).toEqual([]);
  });

  it('aucun risque de blessure pour un joueur frais ; un risque qui grandit avec la fatigue et la charge', () => {
    const g = fresh();
    const p = prospects(g)[0];
    p.fresh = 100;
    expect(soloRisk(g, p, 'physique')).toBe(0);
    p.fresh = TIRED;
    expect(soloRisk(g, p, 'physique')).toBe(0);
    p.fresh = 50;
    const tired = soloRisk(g, p, 'physique');
    expect(tired).toBeGreaterThan(0);
    expect(soloRisk(g, p, 'mental')).toBeLessThan(tired);
    p.fresh = 30;
    expect(soloRisk(g, p, 'physique')).toBeGreaterThan(tired);
  });
});

describe('l’entraîneur particulier', () => {
  it('coûte six journées de salaire, payées d’avance, plus cher dans les grandes divisions', () => {
    const g = fresh();
    const [p, q] = prospects(g);
    g.cash = 1000;
    const cost = tutorCost(g);
    expect(cost).toBe(12);
    expect(tutorCost(fresh(3))).toBe(72);
    expect(hireTutor(g, p.id)).toBe(true);
    expect(g.cash).toBe(1000 - cost);
    expect(tutorOf(g)).toEqual({ p, left: TUTOR_ROUNDS, total: TUTOR_ROUNDS });
    // Un seul à la fois.
    expect(tutorRefusal(g, p)).toMatch(/déjà son entraîneur/);
    expect(tutorRefusal(g, q)).toMatch(/suit déjà/);
    expect(hireTutor(g, q.id)).toBe(false);
  });

  it('refuse sans l’argent en caisse', () => {
    const g = fresh();
    const p = prospects(g)[0];
    g.cash = tutorCost(g) - 1;
    expect(tutorRefusal(g, p)).toMatch(/en caisse/);
    expect(hireTutor(g, p.id)).toBe(false);
    expect(g.tutor).toBeUndefined();
  });

  it('fait progresser son joueur 1,5 fois plus vite pendant six journées, puis s’en va', () => {
    const g = fresh();
    const p = prospects(g)[0];
    g.cash = 1000;
    const before = gaugeGain(g, p, true, 0).own;
    hireTutor(g, p.id);
    expect(gaugeGain(g, p, true, 0).own).toBeCloseTo(before * TUTOR_BOOST, 5);
    // Ses séances particulières aussi.
    const solo = soloGauge(g, p, 'defense');
    for (let i = 0; i < TUTOR_ROUNDS - 1; i++) expect(tutorAfterRound(g)).toEqual([]);
    expect(tutorOf(g)!.left).toBe(1);
    const notes = tutorAfterRound(g);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/a fini ses 6 journées/);
    expect(g.tutor).toBeUndefined();
    expect(gaugeGain(g, p, true, 0).own).toBeCloseTo(before, 5);
    expect(soloGauge(g, p, 'defense')).toBeCloseTo(solo / TUTOR_BOOST, 0);
  });

  it('s’en va si son joueur quitte le club', () => {
    const g = fresh();
    const p = prospects(g)[0];
    g.cash = 1000;
    hireTutor(g, p.id);
    p.clubId = 0;
    expect(tutorAfterRound(g)).toEqual(['Ton entraîneur particulier s’en va : son joueur a quitté le club.']);
    expect(g.tutor).toBeUndefined();
  });
});

describe('les clubs de l’ordinateur', () => {
  it('s’entraînent au rythme de leur centre : plus vite en Division 1, plus vite encore pour un grand club', () => {
    const g = fresh();
    const d1 = g.clubs.find((c) => c.division === 0)!;
    const d4 = g.clubs.find((c) => c.division === 3 && c.id !== ME)!;
    d1.stature = 1;
    d4.stature = 1;
    expect(aiTraining(g, ME)).toBe(1);
    // Des entraîneurs, même en Division 4 ; un centre de niveau 3 en Division 1.
    expect(aiTraining(g, d4.id)).toBeGreaterThan(1);
    expect(aiTraining(g, d1.id)).toBeGreaterThan(aiTraining(g, d4.id) * 1.2);
    const pace = aiTraining(g, d1.id);
    d1.stature = BIG_CLUB;
    expect(aiTraining(g, d1.id)).toBeGreaterThan(pace);
  });

  it('donnent eux aussi des séances particulières à leurs meilleurs jeunes, pas à ceux du joueur', () => {
    const g = fresh();
    const theirs = g.players.filter((p) => p.clubId >= 0 && p.clubId !== g.userClubId && p.age <= 21 && !stuck(p));
    const mine = userSquad(g);
    const before = statSum(theirs);
    const own = statSum(mine);
    for (let r = 0; r < 6; r++) {
      g.round = r;
      aiSoloAfterRound(g);
    }
    expect(statSum(theirs)).toBeGreaterThan(before);
    expect(statSum(mine)).toBe(own);
  });
});
