import { describe, expect, it } from 'vitest';
import { abilitiesAt, abilitiesOf, abilityOf, giftsOf, gradeOf, keeperBoost, mix, playBoost, type AbilityKey } from './abilities';
import { spotOf } from './attributes';
import { startCareer } from './game';
import { squadOf } from './league';
import { makeRng } from './rng';
import { makeMember, staffLevel } from './staff';
import {
  GRADE_COST,
  learnable,
  PLACE_LEVELS,
  roundsTo,
  startStudy,
  stopStudy,
  studentsOf,
  studyAfterRound,
  studyFactors,
  studyPlaces,
  studyRate,
  STUDY_FRESH,
  studyShare,
  AI_PLACES,
  AI_TARGET,
  seedLearned,
  studyOf,
  tierOf,
} from './study';
import { setSession } from './training';
import type { Game, Player } from './types';
import { createWorld } from './world';

const ME = 36;
const fresh = (): Game => {
  const g = createWorld(909);
  startCareer(g, ME);
  return g;
};
/** Met un entraîneur adjoint de cette note (ou personne). */
function adjoint(g: Game, skill: number | null): void {
  g.staff.members = g.staff.members.filter((m) => m.role !== 'adjoint');
  if (skill !== null) g.staff.members.push(makeMember(g, makeRng(1), 'adjoint', skill, 1));
}
/** Un joueur de champ du club sans capacité de naissance, et une capacité de son poste. */
function plain(g: Game, nth = 0): { p: Player; key: AbilityKey } {
  const p = squadOf(g, ME).filter((x) => x.pos !== 'G' && !abilityOf(x))[nth];
  return { p, key: abilitiesAt(spotOf(p))[0] };
}

describe('les capacités à entraîner', () => {
  it('donne une, deux ou trois places d’élève selon l’entraîneur adjoint', () => {
    const g = fresh();
    adjoint(g, null);
    expect(studyPlaces(g)).toBe(1);
    adjoint(g, 5);
    expect(staffLevel(g, 'adjoint')).toBeGreaterThanOrEqual(PLACE_LEVELS[1]);
    expect(studyPlaces(g)).toBe(3);
  });

  it('ne prend pas plus d’élèves que de places, et laisse changer de capacité', () => {
    const g = fresh();
    adjoint(g, null);
    const a = plain(g, 0);
    const b = plain(g, 1);
    expect(startStudy(g, a.p.id, a.key)).toBe(true);
    expect(startStudy(g, b.p.id, b.key)).toBe(false);
    expect(studentsOf(g).map((p) => p.id)).toEqual([a.p.id]);
    // Changer de capacité : les points en cours repartent de zéro.
    a.p.study!.pts = 50;
    const other = learnable(a.p).find((k) => k !== a.key);
    if (other) {
      expect(startStudy(g, a.p.id, other)).toBe(true);
      expect(a.p.study).toEqual({ key: other, pts: 0, club: ME });
    }
    expect(stopStudy(g, a.p.id)).toBe(true);
    expect(startStudy(g, b.p.id, b.key)).toBe(true);
  });

  it('garde deux capacités au plus, celle de naissance comprise', () => {
    const g = fresh();
    const born = squadOf(g, ME).find((x) => x.pos !== 'G' && abilityOf(x) && abilitiesAt(spotOf(x)).length >= 3)!;
    const others = abilitiesAt(spotOf(born)).filter((k) => k !== abilityOf(born));
    expect(learnable(born)).toEqual(others);
    born.learned = { [others[0]]: 1 };
    // Deux capacités : il ne peut plus que monter celle qu'il apprend.
    expect(learnable(born)).toEqual([others[0]]);
    born.learned = { [others[0]]: 3 };
    expect(learnable(born)).toEqual([]);
    expect(abilitiesOf(born)).toEqual([
      { key: abilityOf(born), grade: 3 },
      { key: others[0], grade: 3 },
    ]);
  });

  it('fait apprendre plus vite un jeune, un joueur doué, avec un bon préparateur et les bonnes séances', () => {
    const g = fresh();
    const { p, key } = plain(g);
    const base = studyRate(g, p, key);
    const at = (age: number): number => studyRate(g, { ...p, age }, key);
    expect(at(19)).toBeGreaterThan(at(26));
    expect(at(26)).toBeGreaterThan(at(33));
    expect(
      studyRate(
        g,
        {
          ...p,
          att: p.att + 15,
          def: p.def + 15,
          phy: p.phy + 15,
          men: p.men + 15,
        },
        key,
      ),
    ).toBeGreaterThan(base);
    // Les séances qui travaillent les mêmes notes l'aident.
    const before = studyFactors(g, p, 'renard').sessions;
    setSession(g, 0, 'finition');
    expect(studyFactors(g, p, 'renard').sessions).toBeGreaterThan(before);
  });

  it('fait passer bronze, argent puis or, coûte un peu de fraîcheur, et libère la place en or', () => {
    const g = fresh();
    const { p, key } = plain(g);
    delete p.fresh;
    delete p.out;
    startStudy(g, p.id, key);
    const rate = studyRate(g, p, key);
    const notes1 = studyAfterRound(g);
    expect(p.study!.pts).toBeCloseTo(rate, 5);
    expect(p.fresh).toBe(100 - STUDY_FRESH);
    expect(notes1).toEqual([]);
    expect(studyShare(p)).toBeCloseTo(rate / GRADE_COST[1], 5);
    const all: string[] = [];
    for (let k = 0; k < 60 && p.study; k++) all.push(...studyAfterRound(g));
    expect(gradeOf(p, key)).toBe(3);
    expect(p.study).toBeUndefined();
    expect(all).toHaveLength(3);
    expect(all[0]).toMatch(/^Capacités : .* passe au niveau bronze en /);
    expect(all[1]).toMatch(/niveau argent/);
    expect(all[2]).toMatch(/maîtrise .* \(or\)/);
  });

  it('ne fait pas travailler un blessé, et oublie le travail d’un joueur parti', () => {
    const g = fresh();
    const { p, key } = plain(g);
    startStudy(g, p.id, key);
    p.out = 2;
    studyAfterRound(g);
    expect(p.study!.pts).toBe(0);
    delete p.out;
    p.clubId = 0;
    studyAfterRound(g);
    expect(p.study).toBeUndefined();
  });

  it('dit combien de journées il reste', () => {
    const g = fresh();
    const { p, key } = plain(g);
    const rate = studyRate(g, p, key);
    expect(roundsTo(g, p, key, 1)).toBe(Math.ceil(GRADE_COST[1] / rate));
    expect(roundsTo(g, p, key)).toBe(Math.ceil((GRADE_COST[1] + GRADE_COST[2] + GRADE_COST[3]) / rate));
  });
});

describe('les niveaux dans les matchs', () => {
  it('donne une part de l’effet selon le niveau, et tout l’effet en or', () => {
    expect(mix(1, 1.5, undefined)).toBe(1);
    expect(mix(1, 1.5, 1)).toBe(1.5);
    expect(mix(1, 1.5, 0.4)).toBeCloseTo(1.2, 10);
    const g = fresh();
    const { p } = plain(g);
    const spot = spotOf(p);
    const striker = squadOf(g, ME).find((x) => x.pos === 'A' && !abilityOf(x))!;
    expect(playBoost(striker, 'long')).toBe(1);
    if (abilitiesAt(spotOf(striker)).includes('loin')) {
      striker.learned = { loin: 1 };
      const bronze = playBoost(striker, 'long');
      striker.learned = { loin: 3 };
      expect(bronze).toBeGreaterThan(1);
      expect(playBoost(striker, 'long')).toBeGreaterThan(bronze);
      expect(giftsOf(striker)).toEqual({ loin: 1 });
    }
    expect(spot).toBeTruthy();
    const keeper = squadOf(g, ME).find((x) => x.pos === 'G' && !abilityOf(x))!;
    keeper.learned = { parepenalty: 2 };
    expect(keeperBoost(keeper, 'penalty')).toBeGreaterThan(0.88);
    expect(keeperBoost(keeper, 'penalty')).toBeLessThan(1);
  });
});

describe('les capacités des clubs de l’ordinateur', () => {
  it('au départ d’une carrière, des joueurs adverses en ont déjà appris une, plus souvent en haut, jamais chez toi', () => {
    const g = fresh();
    const share = (tier: number): number => {
      const ps = g.players.filter((p) => g.clubs[p.clubId] && p.clubId !== ME && tierOf(g.clubs[p.clubId]) === tier);
      return ps.filter((p) => p.learned).length / ps.length;
    };
    expect(share(0)).toBeGreaterThan(share(3));
    expect(share(3)).toBeGreaterThan(0.05);
    expect(squadOf(g, ME).some((p) => p.learned)).toBe(false);
    // Jamais en or, et jamais plus de deux capacités ; le même monde redonne les mêmes.
    for (const p of g.players) {
      for (const grade of Object.values(p.learned ?? {})) expect(grade).toBeLessThan(3);
      expect(abilitiesOf(p).length).toBeLessThanOrEqual(2);
    }
    const again = fresh();
    expect(again.players.map((p) => p.learned)).toEqual(g.players.map((p) => p.learned));
    // Une seconde fois ne change rien.
    const before = g.players.map((p) => p.learned);
    seedLearned(g);
    expect(g.players.map((p) => p.learned)).toEqual(before);
  });

  it('un club de l’ordinateur remplit ses places d’élève selon sa division, sans dépasser sa part de capacités', () => {
    const g = fresh();
    for (const p of g.players) delete p.learned;
    studyAfterRound(g);
    for (const c of g.clubs.filter((x) => x.id !== ME && tierOf(x) >= 0)) {
      const students = squadOf(g, c.id).filter((p) => studyOf(g, p));
      expect(students.length).toBeLessThanOrEqual(AI_PLACES[tierOf(c)]);
      for (const p of students) expect(p.study!.club).toBe(c.id);
    }
    const top = g.clubs.find((c) => c.id !== ME && tierOf(c) === 0)!;
    expect(squadOf(g, top.id).filter((p) => studyOf(g, p))).toHaveLength(AI_PLACES[0]);
    // Un club dont assez de joueurs ont déjà appris une capacité ne prend plus d'élève.
    const full = g.clubs.find((c) => c.id !== ME && tierOf(c) === 3)!;
    const squad = squadOf(g, full.id);
    for (const p of squad) delete p.study;
    squad.slice(0, Math.ceil(AI_TARGET[3] * squad.length)).forEach((p) => (p.learned = { [abilitiesAt(spotOf(p))[0]]: 1 }));
    studyAfterRound(g);
    expect(squad.some((p) => studyOf(g, p))).toBe(false);
  });

  it('un joueur recruté ne garde pas le travail commencé dans son ancien club, ni sa place d’élève chez toi', () => {
    const g = fresh();
    studyAfterRound(g);
    const student = g.players.find((p) => p.clubId !== ME && studyOf(g, p))!;
    student.clubId = ME;
    expect(studyOf(g, student)).toBeUndefined();
    expect(studentsOf(g).map((p) => p.id)).not.toContain(student.id);
    studyAfterRound(g);
    expect(student.study).toBeUndefined();
  });

  it('ne parle que de ton club dans les messages, mais fait progresser les autres', () => {
    const g = fresh();
    for (let k = 0; k < 30; k++) for (const note of studyAfterRound(g)) expect(note).toMatch(/^Capacités : /);
    const goldAi = g.players.filter((p) => p.clubId !== ME && Object.values(p.learned ?? {}).some((x) => x === 3));
    expect(goldAi.length).toBeGreaterThan(0);
  });
});
