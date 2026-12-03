// La causerie d'avant-match : toujours proposée, son effet selon le contexte, et le meneur qui relaie le message.

import { describe, expect, it } from 'vitest';
import { hasTrait } from './character';
import { startCareer, teamInit } from './game';
import { playerMap } from './league';
import { createMatch, type MatchState } from './match';
import { applyChoice, MAX_MOMENTS, nextMoment } from './moments';
import type { Game } from './types';
import { createWorld } from './world';

const setup = (): { g: Game; m: MatchState } => {
  const g = createWorld(1357);
  startCareer(g, 34);
  const other = g.clubs.find((c) => c.id !== g.userClubId && c.division === g.clubs[g.userClubId].division)!.id;
  return { g, m: createMatch(5, teamInit(g, g.userClubId, false), teamInit(g, other, true)) };
};

describe('la causerie d’avant-match', () => {
  it('est proposée avant le coup d’envoi, avec trois tons, et ne compte pas parmi les trois décisions du match', () => {
    const { g, m } = setup();
    const pm = playerMap(g);
    const moment = nextMoment(m, 0, pm)!;
    expect(moment.id).toBe('talk');
    expect(moment.choices.map((c) => c.id)).toEqual(['talk_calm', 'talk_demand', 'talk_free']);
    for (const c of moment.choices) expect(c.detail).toMatch(/%/);
    applyChoice(m, 0, 'talk', 'talk_calm', pm);
    expect(m.asked).toEqual(['talk']);
    // Une fois donnée, elle ne revient pas ; les décisions du match restent au nombre de trois.
    expect(nextMoment(m, 0, pm)?.id).not.toBe('talk');
    expect(m.asked.filter((x) => x !== 'talk').length).toBeLessThan(MAX_MOMENTS);
  });

  it('« Ne rien dire » : la causerie est close, sans effet', () => {
    const { g, m } = setup();
    const pm = playerMap(g);
    expect(nextMoment(m, 0, pm)!.skip?.id).toBe('talk_none');
    const before = m.teams[0].boosts.length;
    applyChoice(m, 0, 'talk', 'talk_none', pm);
    expect(m.asked).toEqual(['talk']);
    expect(m.teams[0].boosts.length).toBe(before);
  });

  it('« Rester calmes » : contrôle du jeu +6 % jusqu’à la 30e (+2 avec un meneur titulaire)', () => {
    const { g, m } = setup();
    const pm = playerMap(g);
    const before = m.teams[0].boosts.length;
    applyChoice(m, 0, 'talk', 'talk_calm', pm);
    const b = m.teams[0].boosts[before];
    const leader = m.teams[0].on.some((id) => hasTrait({ id }, 'meneur'));
    expect(b.ctl).toBeCloseTo(leader ? 1.08 : 1.06);
    expect(b.until).toBe(30);
  });

  it('exiger d’un outsider peut le crisper ; d’un favori, jamais', () => {
    const { g, m } = setup();
    const pm = playerMap(g);
    // L'équipe du joueur rendue nettement plus forte, puis nettement plus faible.
    const mine = m.teams[0].on.map((id) => pm.get(id)!);
    for (const p of mine) p.att = p.def = p.phy = p.men = 95;
    expect(nextMoment(m, 0, pm)!.choices[1].detail).toMatch(/Aucun risque/);
    for (const p of mine) p.att = p.def = p.phy = p.men = 20;
    expect(nextMoment(m, 0, pm)!.choices[1].detail).toMatch(/1 fois sur 3/);
  });
});
