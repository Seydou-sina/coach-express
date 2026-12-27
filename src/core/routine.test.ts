import { describe, expect, it } from 'vitest';
import { assistantPrepare, canDelegate, delegated, setDelegate, SOLO_FRESH_MIN, soloDrillFor, staffRoutine } from './assistant';
import { careLeft } from './economy';
import { freshOf } from './fresh';
import { startCareer } from './game';
import { soloDone, soloLeft, soloSlots } from './individual';
import { userSquad } from './league';
import { makePress } from './press';
import { ovr } from './ratings';
import { missionCost, scoutAfterRound, setStanding, standingMissions, standingOf, startMission } from './scout';
import { addMember, holders, scoutsOf } from './staff';
import type { Game } from './types';
import { wageBill } from './values';
import { createWorld } from './world';

// Ce que le staff fait tout seul quand on le lui confie : la presse, les séances individuelles, les soins, et les
// scouts qui repartent en mission permanente.

/** Une carrière neuve, avec de quoi déléguer : un adjoint, un médecin chef, un chef scout et un scout. */
const career = (seed = 2468): Game => {
  const g = createWorld(seed);
  startCareer(g, 34);
  g.cash = 5000;
  for (const role of ['adjoint', 'medecin', 'chefscout', 'scout'] as const) if (!holders(g, role).length) addMember(g, role, 3, 2);
  g.buildings.medical = Math.max(g.buildings.medical, 3);
  return g;
};

describe('les nouvelles tâches de l’adjoint', () => {
  it('ne font rien tant qu’on ne les a pas confiées', () => {
    const g = career();
    const before = soloLeft(g);
    staffRoutine(g);
    expect(soloLeft(g)).toBe(before);
    expect(delegated(g, 'solo')).toBe(false);
  });

  it('les séances individuelles : une par joueur frais, toutes données, sans blessé', () => {
    const g = career();
    expect(canDelegate(g, 'solo')).toBe(true);
    expect(setDelegate(g, 'solo', true)).toBe(true);
    const done = soloDone(g);
    expect(done.length).toBe(Math.min(soloSlots(g), done.length));
    expect(done.length).toBeGreaterThan(0);
    // Un joueur n'a qu'une séance, et il reste frais.
    expect(new Set(done.map((r) => r.id)).size).toBe(done.length);
    for (const r of done) {
      expect(r.hurt).toBeUndefined();
      const p = g.players.find((x) => x.id === r.id)!;
      expect(r.key).toBe(soloDrillFor(p));
    }
    expect(g.notice ?? '').toMatch(/Séances individuelles/);
    // Le rappeler ne change plus rien : la semaine est faite.
    const cash = g.cash;
    const n = soloDone(g).length;
    assistantPrepare(g);
    expect(soloDone(g).length).toBe(n);
    expect(g.cash).toBe(cash);
  });

  it('ne fait pas travailler un joueur fatigué', () => {
    const g = career();
    for (const p of userSquad(g)) p.fresh = SOLO_FRESH_MIN - 10;
    setDelegate(g, 'solo', true);
    expect(soloDone(g).length).toBe(0);
    for (const p of userSquad(g)) expect(freshOf(p)).toBe(SOLO_FRESH_MIN - 10);
  });

  it('la presse : l’adjoint répond, la conférence disparaît', () => {
    const g = career();
    g.rivalId = g.clubs.find((c) => c.id !== g.userClubId && c.division === g.clubs[g.userClubId].division)!.id;
    setDelegate(g, 'press', true);
    g.press = makePress(g) ?? { opponentId: g.rivalId, why: 'Un match qui compte.', questions: [] };
    assistantPrepare(g);
    expect(g.press).toBeNull();
  });
});

describe('les soins confiés au médecin', () => {
  it('soigne le plus fort d’abord, sans descendre sous une journée de salaires', () => {
    const g = career();
    expect(canDelegate(g, 'care')).toBe(true);
    const [a, b] = userSquad(g);
    a.out = 2;
    b.out = 1;
    const slots = careLeft(g);
    expect(slots).toBeGreaterThan(0);
    setDelegate(g, 'care', true);
    expect(careLeft(g)).toBeLessThan(slots);
    // Le plus fort des deux blessés a eu le premier soin.
    const [strong, weak] = ovr(a) >= ovr(b) ? [a, b] : [b, a];
    expect((strong.out ?? 0) < (strong === a ? 2 : 1) || (weak.out ?? 0) === (weak === a ? 2 : 1)).toBe(true);
    expect(g.notice ?? '').toMatch(/Soins donnés/);
    // Sans argent de côté, il ne soigne pas.
    const h = career(99);
    h.cash = wageBill(h) - 0.1;
    userSquad(h)[0].out = 3;
    setDelegate(h, 'care', true);
    expect(userSquad(h)[0].out).toBe(3);
  });
});

describe('la mission permanente d’un scout', () => {
  const withScout = (): { g: Game; id: number } => {
    const g = career(1357);
    expect(scoutsOf(g).length).toBeGreaterThan(0);
    return { g, id: scoutsOf(g)[0].id };
  };

  it('il repart pour la même mission à son retour, et s’arrête quand on éteint la boucle', () => {
    const { g, id } = withScout();
    expect(startMission(g, 'es', 'A', 'pepites', undefined, id, true)).toBe(true);
    expect(standingOf(g, id)).toMatchObject({ country: 'es', pos: 'A', band: 'pepites' });
    const trips: number[] = [];
    for (let k = 0; k < 12; k++) {
      scoutAfterRound(g);
      trips.push(g.scouting.missions.filter((m) => m.scoutId === id).length);
    }
    // Toujours en mission : rentré, il est reparti dans la même journée.
    expect(trips.every((n) => n === 1)).toBe(true);
    expect(g.scouting.finds.length + (g.staff.tally?.found ?? 0)).toBeGreaterThan(0);
    expect(g.scouting.missions[0]).toMatchObject({ country: 'es', pos: 'A', band: 'pepites' });
    // La boucle éteinte : il finit sa mission et reste au club.
    setStanding(g, id, false);
    for (let k = 0; k < 8; k++) scoutAfterRound(g);
    expect(g.scouting.missions.length).toBe(0);
  });

  it('reste à quai si la caisse ne garde pas une journée de salaires, et repart quand elle revient', () => {
    const { g, id } = withScout();
    startMission(g, 'es', null, 'espoirs', undefined, id, true);
    g.cash = wageBill(g) + missionCost(g, 'es') - 0.5;
    let notes: string[] = [];
    for (let k = 0; k < 8 && g.scouting.missions.length > 0; k++) notes = scoutAfterRound(g);
    expect(g.scouting.missions.length).toBe(0);
    expect(notes.join(' ')).toMatch(/reste à quai/);
    // Rien de plus les journées suivantes : il ne le répète pas.
    expect(scoutAfterRound(g).join(' ')).not.toMatch(/reste à quai/);
    g.cash = 5000;
    standingMissions(g);
    expect(g.scouting.missions.length).toBe(1);
  });

  it('une mission en cours se rend permanente après coup', () => {
    const { g, id } = withScout();
    expect(setStanding(g, id, true)).toBe(false);
    startMission(g, 'it', 'D', 'confirmes', undefined, id);
    expect(standingOf(g, id)).toBeUndefined();
    expect(setStanding(g, id, true)).toBe(true);
    expect(standingOf(g, id)).toMatchObject({ country: 'it', pos: 'D' });
  });
});
