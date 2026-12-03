// Le vestiaire : ses cadres, sa cohésion, ses réactions, et ce que la cohésion vaut en match.

import { describe, expect, it } from 'vitest';
import { hasTrait } from './character';
import {
  cadresOf, captainChosen, clubCaptain, COHESION_START, cohesionOf, cohesionTarget, dressingAfterMatch, dressingSeasonEnd, shiftCohesion, spiritOf,
} from './dressing';
import { startCareer, teamInit } from './game';
import { playerMap, squadOf } from './league';
import { moraleOf } from './morale';
import { createSpatial } from './spatial/world';
import type { Game } from './types';
import { createWorld } from './world';

const career = (): Game => {
  const g = createWorld(777);
  startCareer(g, 33);
  return g;
};

describe('la hiérarchie du vestiaire', () => {
  it('trois cadres, et un meneur passe devant un joueur sans influence', () => {
    const g = career();
    const cadres = cadresOf(g);
    expect(cadres).toHaveLength(3);
    for (const c of cadres) expect(c.score).toBeGreaterThan(0);
    const leader = squadOf(g, g.userClubId).find((p) => hasTrait(p, 'meneur'));
    if (leader) expect(cadres.map((c) => c.p.id)).toContain(leader.id);
  });

  it('le capitaine compte parmi ce qui fait l’influence', () => {
    const g = career();
    expect(cadresOf(g).some((c) => c.why.includes('capitaine'))).toBe(true);
    expect(clubCaptain(g)).toBeDefined();
  });
});

describe('la cohésion', () => {
  it('commence à 50, et ne vaut rien en match à 50 ; de −1 à +1 point de niveau aux extrêmes', () => {
    const g = career();
    expect(cohesionOf(g)).toBe(COHESION_START);
    expect(spiritOf(g)).toBe(0);
    shiftCohesion(g, 30, 'essai');
    expect(spiritOf(g)).toBe(1);
    shiftCohesion(g, -60, 'essai');
    expect(spiritOf(g)).toBe(-1);
  });

  it('va vers sa cible (l’humeur des cadres), et baisse avec les arrivées et le départ d’un cadre', () => {
    const g = career();
    // Des cadres aux anges : la cible monte, la cohésion la suit d'un cinquième par journée.
    for (const c of cadresOf(g)) c.p.morale = 100;
    const target = cohesionTarget(g);
    expect(target).toBeGreaterThan(COHESION_START + 15);
    dressingAfterMatch(g, 'draw');
    expect(cohesionOf(g)).toBeCloseTo(COHESION_START + (target - COHESION_START) / 5, 0);
    // Une arrivée : −2.
    const recruit = g.players.find((p) => p.clubId !== g.userClubId && p.clubId >= 0)!;
    recruit.clubId = g.userClubId;
    const before = cohesionOf(g);
    dressingAfterMatch(g, 'draw');
    expect(g.dressing!.log.some((s) => s.text === `Arrivée de ${recruit.last}` && s.delta === -2)).toBe(true);
    expect(cohesionOf(g)).toBeLessThan(before + (target - before) / 5);
    // Le départ d'un cadre : cohésion −8, moral de tous −3, et une nouvelle.
    const cadre = cadresOf(g)[0].p;
    const other = squadOf(g, g.userClubId).find((p) => p.id !== cadre.id)!;
    const morale = moraleOf(other);
    cadre.clubId = -1;
    const c0 = cohesionOf(g);
    const notes = dressingAfterMatch(g, 'draw');
    expect(cohesionOf(g)).toBeLessThan(c0 - 5);
    expect(moraleOf(other)).toBeLessThanOrEqual(morale - 2);
    expect(notes.join(' ')).toMatch(/cadres?/);
    expect(g.dressing!.log[0].text).toBeTruthy();
  });

  it('l’intersaison en garde une partie', () => {
    const g = career();
    shiftCohesion(g, 30, 'essai');
    dressingSeasonEnd(g);
    expect(cohesionOf(g)).toBe(COHESION_START + 30 * 0.6);
  });

  it('un capitaine qui n’est pas un cadre froisse les cadres', () => {
    const g = career();
    const cadres = cadresOf(g);
    const nobody = [...squadOf(g, g.userClubId)].filter((p) => !cadres.some((c) => c.p.id === p.id)).sort((a, b) => a.age - b.age)[0];
    const before = clubCaptain(g);
    const moods = new Map(squadOf(g, g.userClubId).map((p) => [p.id, moraleOf(p)]));
    g.clubs[g.userClubId].tactic.captain = nobody.id;
    captainChosen(g, before, nobody.id);
    expect(cohesionOf(g)).toBe(COHESION_START - 3);
    // Les cadres (le nouveau capitaine mis à part) perdent 4 points de moral.
    for (const c of cadresOf(g).filter((x) => x.p.id !== nobody.id)) expect(moraleOf(c.p)).toBe(Math.max(0, moods.get(c.p.id)! - 4));
  });
});

describe('la cohésion en match', () => {
  it('seule l’équipe du joueur la reçoit ; dans le noyau, elle relève le niveau de chacun', () => {
    const g = career();
    shiftCohesion(g, 30, 'essai');
    const mine = teamInit(g, g.userClubId, false);
    expect(mine.spirit).toBe(1);
    expect(teamInit(g, g.userClubId === 30 ? 31 : 30, true).spirit).toBeUndefined();
    const pm = playerMap(g);
    const side = { on: mine.on, formation: mine.tactic.formation };
    const plain = createSpatial(1, [side, side], pm);
    const lifted = createSpatial(1, [{ ...side, spirit: 1 }, side], pm);
    expect(lifted.teams[0][5].finish).toBeGreaterThan(plain.teams[0][5].finish);
    expect(lifted.teams[1][5].finish).toBe(plain.teams[1][5].finish);
  });
});
