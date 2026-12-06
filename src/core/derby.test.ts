import { describe, expect, it } from 'vitest';
import { cityOf, derbyHistory, derbyName, derbyRecord, isDerby, neighbours, neighboursOf, recordDerby, REGIONS } from './derby';
import { COUNTRY, type CountryId } from './countries';
import { startCareer } from './game';
import { hooksAfterRound } from './hooks';
import type { MatchResult } from './match';
import { makePress } from './press';
import { fixturesOf } from './league';
import type { Game } from './types';
import { createWorld } from './world';

/** Un club de Division 1 à 4 qui a un voisin dans sa division, et ce voisin. */
const withNeighbour = (seed = 909): { g: Game; me: number; opp: number } => {
  const g = createWorld(seed);
  for (const c of g.clubs.filter((x) => x.division < 4)) {
    const opp = g.clubs.find((o) => o.division === c.division && neighbours(g, c.id, o.id));
    if (opp) {
      startCareer(g, c.id);
      if (g.rivalId === opp.id) continue;
      return { g, me: c.id, opp: opp.id };
    }
  }
  throw new Error('aucun voisin');
};

const result = (hg: number, ag: number): MatchResult => ({ hg, ag, scorers: [], played: [], shots: [0, 0], onTarget: [0, 0], possession: 50, pens: null });

describe('les derbys', () => {
  it('chaque ville de chaque pays est dans une région, une seule', () => {
    for (const id of Object.keys(REGIONS) as CountryId[]) {
      const all = REGIONS[id].flatMap((r) => r.cities);
      expect(new Set(all).size).toBe(all.length);
      expect([...all].sort()).toEqual([...COUNTRY[id].cities].sort());
    }
  });

  it('la ville se lit à la fin du nom ; un club renommé sans ville n’a plus de voisin', () => {
    const { g, me, opp } = withNeighbour();
    expect(cityOf(g, me)?.city).toBe(COUNTRY.fr.cities.find((c) => g.clubs[me].name.endsWith(c)));
    expect(neighbours(g, opp, me)).toBe(true);
    expect(neighboursOf(g)).toContain(opp);
    g.clubs[opp].name = 'Les Inventés';
    expect(cityOf(g, opp)).toBeNull();
    expect(isDerby(g, opp)).toBe(false);
  });

  it('le rival et le voisin font un derby, un autre club non ; le voisin a le nom de sa région', () => {
    const { g, me, opp } = withNeighbour();
    expect(isDerby(g, g.rivalId)).toBe(true);
    expect(isDerby(g, opp)).toBe(true);
    expect(isDerby(g, me)).toBe(false);
    const other = g.clubs.find((c) => c.division === g.clubs[me].division && c.id !== me && c.id !== g.rivalId && !neighbours(g, me, c.id))!;
    expect(isDerby(g, other.id)).toBe(false);
    expect(derbyName(g, opp)).toMatch(/^Derby (breton|provençal|rhônalpin|occitan|du Nord|aquitain|ligérien|de l'Est|normand|bourguignon|corse)$/);
    if (!neighbours(g, me, g.rivalId)) expect(derbyName(g, g.rivalId)).toBe('Derby');
    expect(derbyName(g, other.id)).toBeNull();
  });

  it('chaque derby joué reste au palmarès : bilan et plus belle victoire', () => {
    const { g, me, opp } = withNeighbour();
    hooksAfterRound(g, { home: me, away: opp, hg: 3, ag: 0 }, result(3, 0));
    hooksAfterRound(g, { home: opp, away: me, hg: 1, ag: 1 }, result(1, 1));
    recordDerby(g, opp, 0, 2, true, true);
    // Un match qui n'est pas un derby n'y entre pas.
    const other = g.clubs.find((c) => c.division === g.clubs[me].division && !isDerby(g, c.id) && c.id !== me)!;
    hooksAfterRound(g, { home: me, away: other.id, hg: 5, ag: 0 }, result(5, 0));
    expect(derbyRecord(g, opp)).toMatchObject({ w: 1, d: 1, l: 1 });
    const [h] = derbyHistory(g);
    expect(h).toMatchObject({ club: me, opp, w: 1, d: 1, l: 1 });
    expect(h.best).toMatchObject({ gf: 3, ga: 0, home: true });
    expect(h.games.find((x) => x.cup)).toMatchObject({ gf: 0, ga: 2 });
  });

  it('la presse vient pour le derby du voisin, et lui donne son nom', () => {
    const { g, me, opp } = withNeighbour();
    g.round = fixturesOf(g, g.clubs[me].division).find((f) => (f.home === me && f.away === opp) || (f.away === me && f.home === opp))!.round;
    const press = makePress(g);
    expect(press?.why).toMatch(/^Le derby .+ contre .+ attire les journalistes\.$/);
  });
});
