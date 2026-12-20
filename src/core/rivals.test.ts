// Les clubs de l'ordinateur vivent comme de vrais clubs : ils gagnent leur argent comme le joueur (billetterie,
// sponsors, droits télé, primes), tiennent un budget de salaires, vendent quand ils paient trop (un relégué),
// recrutent quand ils ont de la marge (un promu), grandissent avec leurs résultats, et sont parfois rachetés.
// Aucun joueur ne tombe du ciel.

import { describe, expect, it } from 'vitest';
import { expectedIncome, seasonForecast } from './finances';
import { completeRound, endSeason, startCareer } from './game';
import { clubLevel, squadOf } from './league';
import { aiTransfer, buyChance, cashOf, foreignCap, isForeignClub, mercatoAfterRound, mercatoSeasonEnd, spendable } from './mercato';
import { clubView, proposalClubs, proposeSale, WORLD_BUYERS, worldBudget, worldLeft } from './proposals';
import { ensureForeignClubs, FOREIGN } from './euro';
import { isAbroadDivision, tierOf } from './countries';
import { valueOf } from './values';
import { countryOf, scoutPlayer, startMission, teamLevel } from './scout';
import { addMember } from './staff';
import { ovr } from './ratings';
import {
  aiBudget, aiExpected, aiIncome, aiSeasonFinances, aiTakeovers, aiWageBill, BACKER, BUDGET_SLACK, clubMoney, meansOf, mustSell, overBudget,
  rivalBackers, STATURE_MAX, STATURE_MIN, statureOf, WAGE_SHARE, type SeasonPlace,
} from './rivals';
import { makeRng } from './rng';
import { readSaveFile, SAVE_VERSION } from './saveFile';
import type { Club, Game, Story } from './types';
import { answerStory, makeStory } from './hooks';
import { createWorld, DIVISIONS, ROUNDS } from './world';

const LONG = 120_000;
const ME = 33;
const career = (seed = 2525): Game => {
  const g = createWorld(seed);
  startCareer(g, ME);
  return g;
};
const ai = (g: Game, division?: number): Club[] =>
  g.clubs.filter((c) => c.division < DIVISIONS && c.id !== g.userClubId && (division === undefined || c.division === division));
const bill = (g: Game, c: Club): number => aiWageBill(g, c.id) * ROUNDS;
/** Fait descendre (ou monter) un club comme le ferait la fin de saison : sa division change, et sa taille avec elle. */
const move = (g: Game, c: Club, division: number): void => {
  const places = new Map<number, SeasonPlace>(g.clubs.map((x) => [x.id, { division: x.division, position: 5 }]));
  c.division = division;
  aiSeasonFinances(g, places, makeRng(3));
};

describe('les recettes des clubs de l’ordinateur', () => {
  it('viennent de la billetterie, des sponsors, de la télé et des primes, et grandissent avec la division', () => {
    const g = career();
    const c = ai(g, 1)[0];
    const lines = aiIncome(g, c, 1, 5, 7, 4);
    expect(lines.gate).toBeGreaterThan(0);
    expect(lines.sponsors).toBeGreaterThan(0);
    expect(lines.tv).toBeGreaterThan(0);
    expect(lines.prize).toBeGreaterThan(0);
    expect(Math.abs(lines.total - (lines.gate + lines.sponsors + lines.tv + lines.prize))).toBeLessThanOrEqual(2);
    const totals = [0, 1, 2, 3].map((d) => aiIncome(g, c, d, 5, 7, 4).total);
    expect(totals[0]).toBeGreaterThan(totals[1] * 1.5);
    expect(totals[1]).toBeGreaterThan(totals[2] * 1.5);
    expect(totals[2]).toBeGreaterThan(totals[3] * 1.5);
  });

  it('un grand club gagne plus qu’un petit (public, sponsors), le champion plus que le dernier (télé, primes)', () => {
    const g = career();
    const c = ai(g, 1)[0];
    c.stature = 0.8;
    const small = aiIncome(g, c, 1, 5, 7, 4);
    c.stature = 1.3;
    const big = aiIncome(g, c, 1, 5, 7, 4);
    expect(big.gate).toBeGreaterThan(small.gate * 1.5);
    expect(big.sponsors).toBeGreaterThan(small.sponsors * 1.5);
    expect(big.tv).toBe(small.tv);
    const first = aiIncome(g, c, 1, 1, 12, 3);
    const last = aiIncome(g, c, 1, 10, 2, 4);
    expect(first.prize).toBeGreaterThan(last.prize * 2);
    expect(first.tv).toBeGreaterThan(last.tv);
    expect(first.gate).toBeGreaterThan(last.gate);
  });

  it('un monde neuf est à l’équilibre : chaque club paie ce que son budget permet, personne ne doit vendre', () => {
    for (const seed of [2525, 2024, 61]) {
      const g = career(seed);
      for (const c of ai(g)) {
        expect(c.stature).toBeGreaterThanOrEqual(0.75);
        expect(c.stature).toBeLessThanOrEqual(1.3);
        expect(mustSell(g, c)).toBe(false);
      }
      for (let d = 0; d < DIVISIONS; d++) {
        const cs = ai(g, d);
        const paid = cs.reduce((s, c) => s + bill(g, c), 0);
        const allowed = cs.reduce((s, c) => s + aiBudget(g, c), 0);
        expect(paid / allowed).toBeGreaterThan(0.93);
        expect(paid / allowed).toBeLessThan(1.07);
      }
    }
  });

  it('le budget de salaires est une part des recettes attendues', () => {
    const g = career();
    const c = ai(g, 0)[0];
    expect(aiBudget(g, c)).toBe(Math.round(WAGE_SHARE * aiExpected(g, c).total));
  });
});

describe('les comptes de fin de saison', () => {
  it('les recettes, moins les salaires et le fonctionnement, vont en caisse ; le surplus s’investit', () => {
    const g = career();
    const c = ai(g, 1)[0];
    const before = c.cash!;
    const places = new Map<number, SeasonPlace>(g.clubs.map((x) => [x.id, { division: x.division, position: 4, wins: 8, draws: 4 }]));
    aiSeasonFinances(g, places, makeRng(1));
    const b = c.books!;
    expect(b.season).toBe(g.season);
    expect(b.position).toBe(4);
    expect(b.income).toBe(b.gate + b.sponsors + b.tv + b.prize);
    expect(b.wages).toBeGreaterThan(0);
    expect(b.costs).toBeGreaterThan(0);
    expect(b.net).toBe(b.income + b.backer - b.wages - b.costs);
    expect(c.cash).toBeCloseTo(before + b.net - b.invest, 0);
    expect(c.cashStart).toBe(c.cash);
    expect(b.invest).toBeGreaterThanOrEqual(0);
  });

  it('une caisse bien garnie part en partie dans les installations, et le club grandit', () => {
    const a = career();
    const b = structuredClone(a);
    const id = ai(a, 1)[0].id;
    b.clubs[id].cash = b.clubs[id].cash! + 5000;
    const places = new Map<number, SeasonPlace>(a.clubs.map((x) => [x.id, { division: x.division, position: 5 }]));
    aiSeasonFinances(a, places, makeRng(1));
    aiSeasonFinances(b, places, makeRng(1));
    expect(b.clubs[id].books!.invest).toBeGreaterThan(a.clubs[id].books!.invest + 1000);
    expect(b.clubs[id].stature!).toBeGreaterThan(a.clubs[id].stature!);
  });

  it('le solde des transferts de la saison figure dans les comptes', () => {
    const g = career();
    const c = ai(g, 1)[0];
    c.cash = c.cash! - 40;
    aiSeasonFinances(g, undefined, makeRng(1));
    expect(c.books!.transfers).toBe(-40);
  });
});

describe('la taille d’un club suit ses résultats', () => {
  it('un titre la fait grandir, une saison ratée la fait baisser', () => {
    const g = career();
    const [first, last] = ai(g, 1);
    first.stature = 1;
    last.stature = 1;
    first.cash = 0;
    last.cash = 0;
    const places = new Map<number, SeasonPlace>(g.clubs.map((x) => [x.id, { division: x.division, position: 5 }]));
    places.set(first.id, { division: 1, position: 1 });
    places.set(last.id, { division: 1, position: 10 });
    aiSeasonFinances(g, places, makeRng(1));
    expect(first.stature!).toBeGreaterThan(1);
    expect(last.stature!).toBeLessThan(1);
  });

  it('une montée fait du club un petit de sa nouvelle division, mais plus riche ; une descente, un gros, mais plus pauvre', () => {
    const g = career();
    const up = ai(g, 1)[0];
    const down = ai(g, 0)[0];
    up.cash = 0;
    down.cash = 0;
    const sizes = [statureOf(g, up), statureOf(g, down)];
    const incomes = [aiExpected(g, up).total, aiExpected(g, down).total];
    const places = new Map<number, SeasonPlace>(g.clubs.map((x) => [x.id, { division: x.division, position: 5 }]));
    up.division = 0;
    down.division = 1;
    aiSeasonFinances(g, places, makeRng(1));
    expect(up.stature!).toBeLessThan(sizes[0]);
    expect(down.stature!).toBeGreaterThan(sizes[1]);
    expect(aiExpected(g, up).total).toBeGreaterThan(incomes[0] * 1.25);
    expect(aiExpected(g, down).total).toBeLessThan(incomes[1] * 0.8);
  });

  it('reste entre ses bornes, saison après saison', () => {
    const g = career();
    const places = new Map<number, SeasonPlace>(g.clubs.map((x, i) => [x.id, { division: x.division, position: i % 2 ? 1 : 10 }]));
    for (let s = 0; s < 25; s++) aiSeasonFinances(g, places, makeRng(s));
    for (const c of ai(g)) {
      expect(c.stature!).toBeGreaterThanOrEqual(STATURE_MIN);
      expect(c.stature!).toBeLessThanOrEqual(STATURE_MAX);
    }
  });
});

describe('le budget de salaires guide le mercato des autres clubs', () => {
  it('un relégué paie trop : il doit vendre, et ses meilleurs joueurs partent pendant le mercato', () => {
    const g = career();
    const c = ai(g, 0)[2];
    expect(overBudget(g, c)).toBe(false);
    const before = bill(g, c);
    const best = Math.max(...squadOf(g, c.id).map(ovr));
    move(g, c, 1);
    expect(bill(g, c)).toBeGreaterThan(aiBudget(g, c) * BUDGET_SLACK);
    expect(mustSell(g, c)).toBe(true);
    expect(clubMoney(g, c)!.mood).toBe('vend');
    // Les jeunes qu'il fait monter sont à la mesure de ses moyens : moins bons que son effectif.
    expect(meansOf(g, c)).toBeLessThan(-2);
    for (let r = 0; r < 4; r++) {
      mercatoAfterRound(g);
      g.round++;
    }
    expect(bill(g, c)).toBeLessThan(before);
    expect(Math.max(...squadOf(g, c.id).map(ovr))).toBeLessThanOrEqual(best);
    expect(g.mercato.some((m) => m.from === c.id && m.forced)).toBe(true);
    expect(squadOf(g, c.id)).toHaveLength(18);
    // Une vente rapporte : sa caisse a grossi.
    expect(c.cash!).toBeGreaterThan(c.cashStart!);
  });

  it('un promu a de la marge : il cherche des renforts plus souvent, et ses jeunes sont meilleurs', () => {
    const g = career();
    const c = ai(g, 1)[2];
    c.cash = 300;
    const chance = buyChance(g, c);
    move(g, c, 0);
    c.cash = 300;
    expect(aiBudget(g, c)).toBeGreaterThan(bill(g, c) * 1.2);
    expect(clubMoney(g, c)!.mood).toBe('recrute');
    expect(buyChance(g, c)).toBeGreaterThan(chance * 2);
    expect(meansOf(g, c)).toBeGreaterThan(2);
  });

  it('un club n’achète pas un joueur dont il ne peut pas payer le salaire, même la caisse pleine', () => {
    const g = career();
    const c = ai(g, 1)[0];
    c.cash = 100_000;
    // Son budget est déjà largement dépassé.
    for (const p of squadOf(g, c.id)) p.wage = p.wage! * 1.5;
    for (let seed = 1; seed <= 25; seed++) expect(aiTransfer(g, makeRng(seed), c)).toBe(false);
    // Avec ses salaires d'origine, la caisse pleine finit par servir.
    for (const p of squadOf(g, c.id)) p.wage = p.wage! / 1.5;
    c.stature = Math.min(STATURE_MAX, c.stature! + 0.2);
    let bought = false;
    for (let seed = 1; seed <= 25 && !bought; seed++) bought = aiTransfer(g, makeRng(seed), c);
    expect(bought).toBe(true);
    expect(squadOf(g, c.id)).toHaveLength(18);
  });

  it('ne compte que pour les clubs de l’ordinateur', () => {
    const g = career();
    expect(clubMoney(g, g.clubs[ME])).toBeNull();
    expect(meansOf(g, g.clubs[ME])).toBe(0);
  });
});

describe('les repreneurs des clubs de l’ordinateur', () => {
  /** Tire jusqu'à ce qu'un club soit racheté. */
  const takeover = (g: Game): { club: Club; notes: string[] } => {
    for (let seed = 1; seed < 60; seed++) {
      const notes = aiTakeovers(g, makeRng(seed));
      const club = g.clubs.find((c) => c.backer);
      if (club) return { club, notes };
    }
    throw new Error('aucun rachat');
  };

  it('un repreneur met de l’argent en caisse et gonfle le budget de salaires', () => {
    const g = career();
    const cash = new Map(g.clubs.map((c) => [c.id, c.cash ?? 0]));
    const budget = new Map(ai(g).map((c) => [c.id, aiBudget(g, c)]));
    const { club, notes } = takeover(g);
    const kind = club.backer!.kind;
    expect(club.id).not.toBe(ME);
    expect(club.division).toBeLessThan(DIVISIONS - 1);
    expect(club.cash!).toBeGreaterThan(cash.get(club.id)!);
    expect(aiBudget(g, club)).toBeGreaterThan(budget.get(club.id)! * (BACKER[kind].budget - 0.03));
    expect(notes.some((n) => n.startsWith('Actualité : ') && n.includes(club.name))).toBe(true);
    expect(clubMoney(g, club)!.backer).toBe(kind);
    // Chaque saison, il remet la main à la poche.
    aiSeasonFinances(g, undefined, makeRng(1));
    expect(club.books!.backer).toBeGreaterThan(0);
  });

  it('se retire au bout de quelques saisons : le club devra réduire son train de vie', () => {
    const g = career();
    const { club } = takeover(g);
    const backed = aiBudget(g, club);
    expect(club.backer!.until).toBeGreaterThanOrEqual(g.season + 4);
    g.season = club.backer!.until;
    const notes = aiTakeovers(g, makeRng(999));
    expect(club.backer).toBeUndefined();
    expect(notes.some((n) => n.includes(club.name) && /se retire/.test(n))).toBe(true);
    expect(aiBudget(g, club)).toBeLessThan(backed);
  });
});

describe('ta domination attire les repreneurs chez tes rivaux', () => {
  /** Le onze du joueur, rendu bien plus fort (ou bien plus faible) que sa division. */
  const setMine = (g: Game, value: number): void => {
    for (const p of squadOf(g, ME)) for (const k of ['att', 'def', 'phy', 'men'] as const) p[k] = value;
  };
  const top3 = (g: Game): Club[] =>
    ai(g, g.clubs[ME].division)
      .sort((a, b) => clubLevel(g, b.id) - clubLevel(g, a.id) || a.id - b.id)
      .slice(0, 3);

  it('ton onze les dépasse de loin : les 3 meilleurs clubs de ta division sont rachetés, et seulement eux', () => {
    const g = career();
    for (const c of g.clubs) delete c.backer;
    setMine(g, 90);
    const top = top3(g);
    const cash = top.map((c) => c.cash ?? 0);
    const notes = rivalBackers(g, makeRng(1));
    top.forEach((c, i) => {
      // En Division 4, un fonds au plus : le magnat ne vise que les deux premières divisions.
      expect(c.backer?.kind).toBe('fonds');
      expect(c.cash!).toBeGreaterThan(cash[i]);
      expect(notes.some((n) => n.includes(c.name) && /te détrôner/.test(n))).toBe(true);
    });
    expect(g.clubs.filter((c) => c.backer)).toHaveLength(3);
    // Un club déjà racheté ne l'est pas deux fois.
    expect(rivalBackers(g, makeRng(2))).toEqual([]);
  });

  it('personne n’est racheté tant que ton onze ne dépasse pas les meilleurs', () => {
    const g = career();
    for (const c of g.clubs) delete c.backer;
    setMine(g, 20);
    for (let seed = 1; seed <= 20; seed++) expect(rivalBackers(g, makeRng(seed))).toEqual([]);
    expect(g.clubs.some((c) => c.backer)).toBe(false);
  });

  it('un club racheté recrute aussi à l’étranger ; au pays, jamais plus haut que sa division', () => {
    const buys = (backed: boolean): number[] => {
      const g = createWorld(2525, 'fr', { abroad: true });
      startCareer(g, ME);
      const c = ai(g, 2)[0];
      c.cash = 100_000;
      if (backed) c.backer = { kind: 'fonds', since: g.season, until: g.season + 5 };
      // De la marge dans son budget de salaires, pour ne mesurer que l'endroit où il cherche.
      for (const p of squadOf(g, c.id)) p.wage = 0.1;
      for (let seed = 1; seed <= 30; seed++) aiTransfer(g, makeRng(seed), c);
      return g.mercato.filter((m) => m.to === c.id).map((m) => g.clubs[m.from].division);
    };
    const plain = buys(false);
    const rich = buys(true);
    expect(plain.length).toBeGreaterThan(0);
    expect(plain.every((d) => d >= 2 && d < DIVISIONS)).toBe(true);
    expect(rich.some((d) => isAbroadDivision(d))).toBe(true);
    // À l'étranger, jusqu'à la division du dessus ; au pays, sa division ou en dessous.
    expect(rich.every((d) => (isAbroadDivision(d) ? tierOf(d) >= 1 : d >= 2 && d < DIVISIONS))).toBe(true);
  }, LONG);

  it('à l’ouverture du mercato d’hiver aussi, si ton onze domine', () => {
    const g = career();
    for (const c of g.clubs) delete c.backer;
    setMine(g, 90);
    g.round = 8;
    const notes = rivalBackers(g, makeRng(1), true);
    expect(notes.length).toBe(3);
    expect(notes.every((n) => /dès cet hiver/.test(n))).toBe(true);
    expect(g.clubs.filter((c) => c.backer).every((c) => c.backer!.since === g.season)).toBe(true);
  });
});

describe('le club du joueur dans les comptes de sa division', () => {
  it('ses recettes attendues se rangent comme celles des autres clubs', () => {
    const g = career();
    const f = seasonForecast(g);
    expect(f.total).toBe(f.gate + f.sponsors + f.tv + f.prize);
    expect(Math.abs(f.total - expectedIncome(g) * ROUNDS)).toBeLessThan(6);
  });
});

describe('une sauvegarde d’avant les vrais comptes', () => {
  it('reprend à l’équilibre : la taille de chaque club est recalculée, personne ne doit vendre à la reprise', () => {
    const g = career();
    // Comme une vieille partie : des tailles sans rapport avec les effectifs, pas de caisse de début de saison.
    for (const c of ai(g)) {
      c.stature = 0.75;
      delete c.cashStart;
    }
    expect(ai(g).filter((c) => mustSell(g, c)).length).toBeGreaterThan(10);
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 17 }));
    const clubs = back.game.clubs.filter((c) => c.division < DIVISIONS && c.id !== ME);
    expect(clubs.filter((c) => mustSell(back.game, c))).toHaveLength(0);
    for (const c of clubs) expect(c.cashStart).toBe(c.cash);
    expect(back.game.version).toBe(SAVE_VERSION);
  });
});

describe('le monde au fil des saisons', () => {
  it('reste cohérent : 18 joueurs par club, des comptes pour tous, aucun joueur tombé du ciel', () => {
    const g = career(77);
    for (let s = 0; s < 2; s++) {
      while (g.round < ROUNDS) {
        g.rewards = null;
        g.story = null;
        completeRound(g);
      }
      endSeason(g);
      g.camp = null;
    }
    for (const c of ai(g)) {
      // (Un club que le joueur a dirigé puis quitté garde l'effectif qu'il lui a laissé.)
      if (c.id !== ME) expect(squadOf(g, c.id)).toHaveLength(18);
      expect(c.books?.season).toBe(g.season - 1);
      expect(c.cash).toBeDefined();
    }
    expect(g.players.some((p) => p.investor)).toBe(false);
    // Les masses salariales restent à la mesure des budgets : la division ne vit pas au-dessus de ses moyens.
    for (let d = 0; d < DIVISIONS; d++) {
      const cs = ai(g, d);
      const paid = cs.reduce((t, c) => t + bill(g, c), 0);
      const allowed = cs.reduce((t, c) => t + aiBudget(g, c), 0);
      expect(paid / allowed).toBeLessThan(1.2);
    }
  }, LONG);
});

describe('les acheteurs étrangers ont une vraie caisse', () => {
  const abroad = (seed = 82): Game => {
    const g = createWorld(seed, 'fr', { abroad: true });
    startCareer(g, ME);
    ensureForeignClubs(g);
    return g;
  };
  /** Un joueur du club, mis au niveau voulu. */
  const star = (g: Game, level: number, k = 0) => {
    const p = [...squadOf(g, ME)].sort((a, b) => ovr(b) - ovr(a))[k];
    p.att = p.def = p.phy = p.men = level;
    p.age = 27;
    return p;
  };

  it('plus aucun club n’a un budget sans limite : chaque club étranger a sa caisse, sous son plafond', () => {
    const g = abroad();
    const foreign = g.clubs.filter(isForeignClub);
    expect(foreign.length).toBeGreaterThan(100);
    for (const c of foreign) {
      const cash = cashOf(g, c.id);
      expect(Number.isFinite(cash)).toBe(true);
      expect(cash).toBeGreaterThan(0);
      expect(cash).toBeLessThanOrEqual(foreignCap(g, c));
      // La même caisse à chaque lecture, avant comme après la première journée.
      expect(cashOf(g, c.id)).toBe(cash);
    }
    // Un club d'une première division étrangère, ou de Coupe d'Europe, est plus riche qu'un club de quatrième division.
    const top = foreign.filter((c) => c.division === FOREIGN || tierOf(c.division) === 0);
    const low = foreign.filter((c) => c.division !== FOREIGN && tierOf(c.division) === 3);
    const avg = (cs: Club[]) => cs.reduce((s, c) => s + cashOf(g, c.id), 0) / cs.length;
    expect(avg(top)).toBeGreaterThan(avg(low) * 3);
  });

  it('un club étranger ne paie pas plus que ce qu’il peut engager, et sa caisse baisse quand il achète', () => {
    const g = abroad();
    const p = star(g, 97);
    for (const c of proposalClubs(g).filter((x) => isForeignClub(x))) {
      expect(clubView(g, p, c).max).toBeLessThanOrEqual(spendable(g, c.id));
      // Trop cher pour lui : il le voudrait, mais ne peut pas suivre.
      expect(['faible', 'aucun']).toContain(clubView(g, p, c).interest);
    }
    const q = star(g, 83, 1);
    const buyer = proposalClubs(g).find((c) => isForeignClub(c) && clubView(g, q, c).interest === 'fort')!;
    expect(buyer).toBeDefined();
    const before = cashOf(g, buyer.id);
    const max = clubView(g, q, buyer).max;
    expect(proposeSale(g, q.id, buyer.id, max).kind).toBe('accepte');
    expect(cashOf(g, buyer.id)).toBeCloseTo(before - max, 5);
    // Il lui reste moins pour le suivant.
    const r = star(g, 83, 2);
    expect(clubView(g, r, buyer).max).toBeLessThan(max);
  });

  it('entre deux saisons, un club étranger remet de côté, sans dépasser son plafond', () => {
    const g = abroad();
    const [poor, rich] = g.clubs.filter((c) => isForeignClub(c) && tierOf(c.division) === 0);
    poor.cash = 0;
    rich.cash = foreignCap(g, rich);
    mercatoSeasonEnd(g);
    expect(poor.cash).toBeGreaterThan(0);
    expect(poor.cash).toBeLessThan(foreignCap(g, poor) / 2);
    expect(rich.cash).toBe(foreignCap(g, rich));
  });

  it('un club du bout du monde a un budget par saison : il s’épuise, puis revient la saison suivante', () => {
    const g = abroad();
    const world = WORLD_BUYERS[0];
    expect(worldLeft(g, world)).toBe(worldBudget());
    // Un joueur bien plus cher que son budget : il ne peut pas suivre.
    const p = star(g, 96);
    expect(valueOf(p)).toBeGreaterThan(worldBudget() * 3);
    const view = clubView(g, p, world);
    expect(view.max).toBeLessThanOrEqual(worldBudget());
    expect(view.interest).toBe('faible');
    expect(proposeSale(g, p.id, world.id, view.max)).toEqual({ kind: 'accepte', amount: view.max });
    expect(worldLeft(g, world)).toBe(worldBudget() - view.max);
    // Budget dépensé : plus preneur cette saison ; les autres clubs du bout du monde ont encore le leur.
    g.worldSpent!.byClub[world.id] = worldBudget();
    const q = star(g, 70, 1);
    expect(clubView(g, q, world)).toMatchObject({ interest: 'aucun', max: 0 });
    expect(clubView(g, q, WORLD_BUYERS[1]).max).toBeGreaterThan(0);
    g.season++;
    expect(worldLeft(g, world)).toBe(worldBudget());
    expect(clubView(g, q, world).max).toBeGreaterThan(0);
  });
});

describe('la fabrique de joueurs est freinée : un joueur repéré reste à faire', () => {
  /** Un club avec un scout de ce niveau, qui connaît le Brésil à ce point (0 à 100). */
  const withScout = (skill: number, know: number): Game => {
    const g = career(3131);
    g.cash = 5000;
    const scout = addMember(g, 'chefscout', skill);
    (scout.knowledge ??= {}).br = know;
    return g;
  };
  const sample = (g: Game, band: 'pepites' | 'espoirs' | 'confirmes', n = 400) => {
    const rng = makeRng(11);
    return Array.from({ length: n }, () => scoutPlayer(g, rng, 'br', null, band));
  };
  const mean = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;

  it('une pépite de 16 à 19 ans est loin de l’équipe première, même trouvée par un expert', () => {
    const g = withScout(5, 100);
    const ref = teamLevel(g);
    const finds = sample(g, 'pepites');
    expect(mean(finds.map((f) => ovr(f.player)))).toBeLessThan(ref - 6);
    expect(mean(finds.map((f) => ovr(f.player)))).toBeGreaterThan(ref - 16);
    // Un espoir s'en approche, un confirmé vaut à peu près un titulaire : jamais mieux que le onze en moyenne.
    expect(mean(sample(g, 'espoirs').map((f) => ovr(f.player)))).toBeLessThan(ref);
    expect(mean(sample(g, 'confirmes').map((f) => ovr(f.player)))).toBeLessThan(ref + 2);
  });

  it('une vraie pépite est rare : 1 sur 4 au mieux pour un expert, bien moins pour un débutant', () => {
    const gems = (g: Game): number => {
      const ref = teamLevel(g);
      return sample(g, 'pepites').filter((f) => f.player.pot >= ref + 4).length / 400;
    };
    const expert = gems(withScout(5, 100));
    const novice = gems(withScout(1, 10));
    expect(expert).toBeGreaterThan(0.12);
    expect(expert).toBeLessThan(0.4);
    expect(novice).toBeLessThan(expert / 2);
    // Les autres ont le potentiel d'un joueur de l'effectif : en moyenne, pas au-dessus du onze de plus de 4 points.
    const g = withScout(5, 100);
    expect(mean(sample(g, 'pepites').map((f) => f.player.pot))).toBeLessThan(teamLevel(g) + 4);
  });

  it('une pépite ne se signe plus pour une bouchée de pain : plus de la moitié de sa valeur au prix du pays', () => {
    for (const know of [10, 100]) {
      const g = withScout(3, know);
      const br = countryOf('br');
      const ratio = mean(sample(g, 'pepites', 200).map((f) => f.price / (valueOf(f.player) * br.price)));
      expect(ratio).toBeGreaterThan(0.5);
      expect(ratio).toBeLessThan(0.75);
    }
  });

  it('une mission ramène 1 à 3 joueurs', () => {
    for (const [skill, know] of [[1, 10], [5, 100]] as const) {
      const g = withScout(skill, know);
      startMission(g, 'br', null, 'pepites');
      for (let i = 0; i < countryOf('br').trip; i++) {
        g.rewards = null;
        completeRound(g);
      }
      expect(g.scouting.finds.length).toBeGreaterThanOrEqual(1);
      expect(g.scouting.finds.length).toBeLessThanOrEqual(3);
    }
  }, LONG);
});

describe('les histoires de départ : un vrai club paie, de sa vraie caisse', () => {
  const abroad = (): Game => {
    const g = createWorld(82, 'fr', { abroad: true });
    startCareer(g, ME);
    return g;
  };
  /** Le meilleur jeune du club : 19 ans, mis au niveau voulu, sans marge de progression (sa valeur est simple). */
  const kid = (g: Game, level: number) => {
    const p = squadOf(g, ME)[5];
    p.att = p.def = p.phy = p.men = level;
    p.age = 19;
    p.pot = ovr(p);
    delete p.hidden;
    for (const x of squadOf(g, ME)) if (x.id !== p.id && x.age <= 21) x.age = 22;
    return p;
  };
  /** Tire des histoires jusqu'à obtenir celle-là (null si elle ne sort jamais). */
  const draw = (g: Game, id: Story['id']): Story | null => {
    for (let seed = 1; seed <= 400; seed++) {
      g.recent = [];
      const s = makeStory(g, makeRng(seed));
      if (s?.id === id) return s;
    }
    return null;
  };

  it('un grand club étranger qui veut ton meilleur jeune est un vrai club : il paie de sa caisse, et le joueur le rejoint', () => {
    const g = abroad();
    const p = kid(g, 80);
    const s = draw(g, 'rumor')!;
    expect(s).not.toBeNull();
    const club = g.clubs[s.clubId!];
    expect(isForeignClub(club)).toBe(true);
    expect(s.text).toContain(club.name);
    // Au moins sa valeur, au plus 30 % de mieux, et jamais plus que la caisse du club.
    expect(s.amount!).toBeGreaterThanOrEqual(valueOf(p));
    expect(s.amount!).toBeLessThanOrEqual(Math.round(valueOf(p) * 1.3));
    expect(s.amount!).toBeLessThanOrEqual(cashOf(g, club.id));
    const mine = g.cash;
    const theirs = cashOf(g, club.id);
    const size = squadOf(g, club.id).length;
    g.story = s;
    expect(answerStory(g, 'a')).toBe(true);
    expect(g.cash).toBeCloseTo(mine + s.amount!, 5);
    expect(cashOf(g, club.id)).toBeCloseTo(theirs - s.amount!, 5);
    expect(g.players.find((x) => x.id === p.id)!.clubId).toBe(club.id);
    expect(squadOf(g, club.id)).toHaveLength(size);
  });

  it('un jeune trop cher pour tous les clubs étrangers ne reçoit pas d’offre : l’argent ne vient plus de nulle part', () => {
    const g = abroad();
    const p = kid(g, 95);
    const richest = Math.max(...g.clubs.filter(isForeignClub).map((c) => cashOf(g, c.id)));
    expect(valueOf(p)).toBeGreaterThan(richest);
    expect(draw(g, 'rumor')).toBeNull();
    // Ni la star, ni l'ambitieux : personne ne peut payer ce joueur.
    expect(draw(g, 'star')).toBeNull();
  });

  it('la star qui veut partir est appelée par un vrai club, qui peut payer son indemnité et son salaire', () => {
    const g = career();
    const star = [...squadOf(g, ME)].sort((a, b) => valueOf(b) - valueOf(a))[0];
    const s = draw(g, 'star')!;
    expect(s).not.toBeNull();
    expect(s.playerId).toBe(star.id);
    const club = g.clubs[s.clubId!];
    // Un club du pays d'une division au-dessus, nommé dans l'histoire.
    expect(club.division).toBeLessThan(g.clubs[ME].division);
    expect(s.text).toContain(club.name);
    expect(s.amount!).toBeGreaterThanOrEqual(valueOf(star));
    expect(s.amount!).toBeLessThanOrEqual(spendable(g, club.id));
    const theirs = club.cash!;
    g.story = s;
    answerStory(g, 'b');
    expect(club.cash!).toBeCloseTo(theirs - s.amount!, 5);
    expect(g.players.find((x) => x.id === star.id)!.clubId).toBe(club.id);
  });
});
