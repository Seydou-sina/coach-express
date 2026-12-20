// Les pays du monde : leur création, leurs journées, leurs montées, et le pays du joueur laissé intact.

import { describe, expect, it } from 'vitest';
import { COUNTRY, COUNTRY_IDS, countriesOf, divisionCode, divisionName, isAbroadDivision, slotOf, tierOf } from './countries';
import { completeRound, endSeason, startCareer } from './game';
import { clubLevel, fixturesOf, standings } from './league';
import { ABROAD_ID_BASE, addAbroad, CLUBS_PER_DIV, createWorld, DIVISIONS, ROUNDS } from './world';

describe('les numéros de division', () => {
  it('le pays du joueur garde 0 à 3 ; les autres prennent 10 à 13, 20 à 23, 30 à 33', () => {
    expect(divisionCode(0, 2)).toBe(2);
    expect(divisionCode(2, 1)).toBe(21);
    expect(tierOf(21)).toBe(1);
    expect(slotOf(21)).toBe(2);
    expect(slotOf(3)).toBe(0);
    // Les clubs étrangers inventés pour la Coupe d'Europe (division 9) ne sont d'aucun championnat.
    expect(slotOf(9)).toBe(-1);
    expect(isAbroadDivision(9)).toBe(false);
    expect(isAbroadDivision(13)).toBe(true);
  });
});

describe('un monde de quatre pays', () => {
  it('le pays du joueur est exactement celui de sa graine ; les autres s’ajoutent, à part', () => {
    const alone = createWorld(77);
    const g = createWorld(77, 'fr', { abroad: true });
    expect(g.clubs).toHaveLength(4 * DIVISIONS * CLUBS_PER_DIV);
    expect(JSON.stringify(g.clubs.slice(0, 40))).toBe(JSON.stringify(alone.clubs));
    expect(JSON.stringify(g.players.slice(0, alone.players.length))).toBe(JSON.stringify(alone.players));
    expect(g.nextPlayerId).toBe(alone.nextPlayerId);
    expect(countriesOf(g)).toEqual(['fr', 'es', 'it', 'de']);
    const spain = g.clubs.filter((c) => slotOf(c.division) === 1);
    expect(spain).toHaveLength(40);
    expect(spain.every((c) => c.country === 'Espagne')).toBe(true);
    expect(COUNTRY.es.prefixes).toContain(spain[0].name.split(' ')[0]);
    const spanish = g.players.filter((p) => spain.some((c) => c.id === p.clubId));
    expect(spanish.every((p) => p.id >= ABROAD_ID_BASE)).toBe(true);
    expect(spanish.every((p) => COUNTRY.es.first.includes(p.first))).toBe(true);
    expect(divisionName(g, 12)).toBe('Division 3 · Espagne');
    expect(divisionName(g, 2)).toBe('Division 3');
  });

  it('on peut commencer en Espagne : ses clubs sont alors aux divisions 0 à 3, la France part à l’étranger', () => {
    const g = createWorld(77, 'es', { abroad: true });
    expect(countriesOf(g)[0]).toBe('es');
    const home = g.clubs.filter((c) => c.division < DIVISIONS);
    expect(home.every((c) => !c.country)).toBe(true);
    expect(COUNTRY.es.prefixes).toContain(home[0].name.split(' ')[0]);
    expect(g.clubs.filter((c) => c.country === 'France')).toHaveLength(40);
  });
});

describe('de vraies villes, des clubs inventés', () => {
  // Les clubs de 40 mondes, chacun avec son pays, sa ville, son préfixe et son rang (0 : première division).
  const worlds = Array.from({ length: 40 }, (_, i) => createWorld(i + 1, 'fr', { abroad: true }));
  const clubs = worlds.flatMap((g, w) =>
    g.clubs.map((c) => {
      const id = countriesOf(g)[slotOf(c.division)];
      const [prefix, ...rest] = c.name.split(' ');
      return { w, id, prefix, city: rest.join(' '), tier: tierOf(c.division) };
    }),
  );

  it('chaque pays a ses villes, de la plus grande à la plus petite, et pour certaines les préfixes à éviter', () => {
    // Autant de villes qu'avant : le tirage du monde, joueurs compris, reste celui de chaque graine.
    expect(COUNTRY_IDS.map((id) => COUNTRY[id].cities.length)).toEqual([44, 40, 40, 40]);
    for (const id of COUNTRY_IDS) {
      const { cities, prefixes, avoid } = COUNTRY[id];
      expect(new Set(cities).size).toBe(cities.length);
      for (const [city, list] of Object.entries(avoid)) {
        expect(cities).toContain(city);
        for (const prefix of list) expect(prefixes).toContain(prefix);
        expect(list.length).toBeLessThan(prefixes.length);
      }
    }
  });

  it("ne donne jamais à un club le préfixe d'un vrai club de sa ville", () => {
    for (const c of clubs) {
      expect(COUNTRY[c.id].cities).toContain(c.city);
      expect(COUNTRY[c.id].prefixes).toContain(c.prefix);
      expect(COUNTRY[c.id].avoid[c.city] ?? []).not.toContain(c.prefix);
    }
    // Les préfixes restent variés, même pour une ville qui en écarte plusieurs.
    expect(new Set(clubs.filter((c) => c.city === 'Barcelona').map((c) => c.prefix)).size).toBeGreaterThan(2);
    expect(clubs.some((c) => c.city === 'Marseille' && c.prefix === 'Olympique')).toBe(false);
  });

  it('met les grandes villes en haut : les trois plus grandes toujours en première division, les petites jamais', () => {
    for (const id of COUNTRY_IDS) {
      const { cities } = COUNTRY[id];
      const mine = clubs.filter((c) => c.id === id);
      const size = (c: { city: string }): number => cities.indexOf(c.city);
      const top = mine.filter((c) => c.tier === 0);
      for (const city of cities.slice(0, 3)) expect(top.filter((c) => c.city === city)).toHaveLength(worlds.length);
      expect(Math.max(...top.map(size))).toBeLessThan(17);
      // En moyenne, chaque division a des villes plus petites que celle du dessus.
      const mean = (tier: number): number => {
        const list = mine.filter((c) => c.tier === tier).map(size);
        return list.reduce((a, b) => a + b, 0) / list.length;
      };
      expect(mean(0)).toBeLessThan(mean(1));
      expect(mean(1)).toBeLessThan(mean(2));
      expect(mean(2)).toBeLessThan(mean(3));
      // Le hasard bouscule l'ordre : la première division change d'une partie à l'autre.
      const tops = new Set(worlds.map((_, w) => JSON.stringify(top.filter((c) => c.w === w).map((c) => c.city).sort())));
      expect(tops.size).toBeGreaterThan(10);
    }
    // En France, 44 villes pour 40 clubs : les 4 qui manquent sont parmi les plus petites, et pas toujours les mêmes.
    const french = clubs.filter((c) => c.id === 'fr');
    for (let w = 0; w < worlds.length; w++) {
      const present = new Set(french.filter((c) => c.w === w).map((c) => c.city));
      for (const city of COUNTRY.fr.cities.slice(0, 33)) expect(present).toContain(city);
    }
    expect(new Set(french.map((c) => c.city)).size).toBeGreaterThan(40);
  });
});

describe('les saisons des autres pays', () => {
  it('ils jouent leur journée en même temps que le pays du joueur', () => {
    const g = createWorld(78, 'fr', { abroad: true });
    startCareer(g, 33);
    completeRound(g);
    for (const code of [10, 21, 33]) {
      const table = standings(g, code);
      expect(table).toHaveLength(CLUBS_PER_DIV);
      expect(table.every((r) => r.p === 1)).toBe(true);
    }
  });

  it('au bout de la saison : montées, descentes, nouveaux calendriers, et des jeunes de leur pays pour remplacer les retraités', () => {
    const g = createWorld(79, 'fr', { abroad: true });
    startCareer(g, 33);
    const started = Date.now();
    for (let k = 0; k < ROUNDS; k++) completeRound(g);
    const perRound = (Date.now() - started) / ROUNDS;
    // Quatre pays : la journée reste rapide (une seconde au plus, même sur une machine chargée).
    expect(perRound).toBeLessThan(1000);
    const up = standings(g, 21).slice(0, 2).map((r) => r.clubId);
    const down = standings(g, 20).slice(-2).map((r) => r.clubId);
    const before = new Set(g.players.map((p) => p.id));
    endSeason(g);
    for (const id of up) expect(g.clubs[id].division).toBe(20);
    for (const id of down) expect(g.clubs[id].division).toBe(21);
    expect(fixturesOf(g, 20).every((f) => f.hg === null)).toBe(true);
    expect(fixturesOf(g, 20).length).toBeGreaterThan(0);
    // Les nouveaux venus des clubs étrangers ont un identifiant de leur série et un nom de leur pays.
    const young = g.players.filter((p) => !before.has(p.id) && isAbroadDivision(g.clubs[p.clubId]?.division ?? -1));
    expect(young.length).toBeGreaterThan(0);
    for (const p of young) {
      expect(p.id).toBeGreaterThanOrEqual(ABROAD_ID_BASE);
      expect(COUNTRY[countriesOf(g)[slotOf(g.clubs[p.clubId].division)]].first).toContain(p.first);
    }
  });

  it('une partie d’avant les autres pays les reçoit, une seule fois', () => {
    const g = createWorld(80);
    startCareer(g, 33);
    expect(g.abroad).toBeUndefined();
    addAbroad(g);
    const n = g.clubs.length;
    expect(n).toBe(160);
    addAbroad(g);
    expect(g.clubs).toHaveLength(n);
    expect(fixturesOf(g, 30).length).toBeGreaterThan(0);
  });
});

describe('entre les pays', () => {
  /** Une carrière dans le club le plus fort de Division 1, rendu nettement plus fort encore. */
  const strongD1 = (seed: number, lift = 14) => {
    const g = createWorld(seed, 'fr', { abroad: true });
    // Le club le plus fort de Division 1.
    const me = g.clubs.filter((c) => c.division === 0).sort((a, b) => clubLevel(g, b.id) - clubLevel(g, a.id))[0].id;
    startCareer(g, me);
    for (const p of g.players.filter((x) => x.clubId === me)) for (const k of ['att', 'def', 'phy', 'men'] as const) p[k] += lift;
    return { g, me };
  };

  it('la Coupe d’Europe se tire parmi les cinq premiers de chaque Division 1 étrangère, sans club inventé', () => {
    const { g, me } = strongD1(81);
    for (let k = 0; k < ROUNDS; k++) completeRound(g);
    expect(standings(g, 0)[0].clubId).toBe(me);
    const top = [10, 20, 30].flatMap((code) => standings(g, code).slice(0, 5).map((r) => r.clubId));
    endSeason(g);
    const field = g.euro.rounds[0].flatMap((t) => [t.home, t.away]);
    expect(field).toHaveLength(16);
    expect(field).toContain(me);
    expect(new Set(field.filter((id) => id !== me))).toEqual(new Set(top));
    expect(g.clubs.some((c) => c.division === 9)).toBe(false);
  });

  it('un club d’un autre pays peut acheter un joueur ; ses clubs de Division 1 sont parmi ceux à qui le proposer', async () => {
    const { proposalClubs } = await import('./proposals');
    const { g } = strongD1(82);
    const abroad = proposalClubs(g).filter((c) => isAbroadDivision(c.division));
    expect(abroad).toHaveLength(30);
    expect(abroad.every((c) => tierOf(c.division) === 0)).toBe(true);
  });

  it('un entraîneur de Division 1 qui a brillé reçoit l’offre d’un club étranger ; l’accepter change son pays', async () => {
    const { jobOffers } = await import('./jobs');
    // Une bonne équipe, sans plus : un peu renforcée (trois points), pour finir sur le podium quel que soit le hasard
    // de la saison (le plus fort de Division 1 n'y est que six fois sur dix), et d'un niveau comparable aux meilleurs
    // clubs étrangers.
    const { g, me } = strongD1(83, 3);
    for (let k = 0; k < ROUNDS; k++) completeRound(g);
    expect(standings(g, 0).findIndex((r) => r.clubId === me)).toBeLessThan(3);
    const offer = jobOffers(g).find((o) => o.kind === 'etranger');
    expect(offer).toBeDefined();
    expect(offer!.country).toBeTruthy();
    const country = offer!.country!;
    const target = g.clubs[offer!.clubId];
    const formerName = g.clubs[me].name;
    endSeason(g, { newClubId: offer!.clubId });
    expect(g.userClubId).toBe(target.id);
    // Le nouveau pays est le sien : ses clubs aux divisions 0 à 3, sans nom de pays ; l'ancien part à l'étranger.
    expect(COUNTRY[countriesOf(g)[0]].name).toBe(country);
    expect(g.clubs[g.userClubId].division).toBeLessThan(DIVISIONS);
    expect(g.clubs[g.userClubId].country).toBeUndefined();
    expect(g.clubs.find((c) => c.name === formerName)!.country).toBe('France');
    expect(g.clubs.filter((c) => c.division < DIVISIONS)).toHaveLength(40);
    // Les calendriers de la nouvelle saison : le sien et ceux des autres.
    expect(g.fixtures[0].some((f) => f.home === g.userClubId || f.away === g.userClubId)).toBe(true);
    expect(fixturesOf(g, divisionCode(countriesOf(g).indexOf('fr'), 0)).length).toBeGreaterThan(0);
  });
});
