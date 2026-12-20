import { describe, expect, it } from 'vitest';
import { factorsAt, setSession } from './training';
import { answerOffer, buyListing, careCost, careLeft, careSlots, initCareer, treatPlayer, quickSalePrice, sellNow, signYouth, START_CASH, adjointBoost, makeYouth, progressChance, refreshMarket, upgradeBuilding, upkeep } from './economy';
import { SQUAD_MAX, SQUAD_MIN, upgradeCost, valueOf, wageBill, wageOf } from './values';
import { answerStory, applyReward, BADGES, hooksAfterRound, pickRival, refreshBadges } from './hooks';
import { CUP_AT, CUP_PRIZE, CUP_ROUNDS, cupDue, cupStatus, tieWinner, userCupTie } from './cup';
import { readSaveFile, SAVE_VERSION, SaveError, saveFileName, toSaveFile } from './saveFile';
import { isImportant, kindOf, markAllRead, markRead, MESSAGE_RULES, ruleOf, targetOf, tell, toHandle, unread } from './inbox';
import { sponsorIncome } from './economy';
import { DIFFICULTY } from './values';
import { EURO_AT, EURO_ROUNDS, FOREIGN, drawEuro, euroDue, euroReached, inEuro } from './euro';
import { makeObjectives, objectiveStatus } from './objectives';
import { jobOffers } from './jobs';
import { applyChoice as answerMoment, MAX_MOMENTS, nextMoment as momentNow } from './moments';
import { captainOf, penaltyTakers, takePenalty } from './match';
import { adviceAgainst, DEFAULT_ORDERS, orderMods, ordersOf } from './orders';
import type { Game, Instructions, Player, RoleKey } from './types';
import { available, BENCH_SIZE } from './ratings';
import { WINTER_ROUND } from './hooks';
import { completeEuroRound, targetBoost } from './game';
import { clubLevel } from './league';
import { completeCupRound, completeRound, createUserMatch, endSeason, startCareer, teamInit } from './game';
import { nextUserMatch, form, playerMap, validBench, squadOf, standings, validLineup } from './league';
import { createMatch, MAX_SUBS, maxSubs, powers, resultOf, simulate, stepMinute, substitute, undoableSub, undoSubstitute } from './match';
import { applyChoice, LATE_MINUTE, nextMoment } from './moments';
import { makeRng, rnd } from './rng';
import { autoLineup, FIRE_BONUS, FORMATION_IDS, levelAt, ovr, slotsOf } from './ratings';
import { roundRobin } from './schedule';
import { CLUBS_PER_DIV, createWorld, DIV_BASE, DIVISIONS, ROUNDS } from './world';
import { canRenew, contractsReminder, demandOf, endContracts, expiring, maxYears, PROMISE_DISCOUNT, renew, seasonRating } from './contracts';
import { askBoard, boardAfterMatch, boardVerdict, nextSeasonTrust, trustOf } from './board';
import { checkPromises, moraleAfterMatch, moraleBonus, moraleOf, talkTo } from './morale';
import { firedOffer } from './jobs';
import { borrow, capacityOf, cityOf, clubSeed, crowdOf, matchStadium, earlyRepayment, stadiumName, gateFactor, LOAN_PLANS, loanMax, loanRemaining, repayLoan, startWorks, worksAfterRound, worksRefusal } from './stadium';
import { homeGate } from './economy';
import { careInMatch, kineDrain, medicalInMatch } from './economy';
import { featsSince, latestFeats, nextSteps, snapshot } from './milestones';
import {
  baseRate, GAUGE, gaugeGain, MATCH_SHARE, nextPointIn, progressAfterCup, progressAfterRound, ratingBonus, STREAK_FULL,
  stuck, TRAIN_SHARE, youthBoost,
} from './progress';
import { strip } from './mercato';
import {
  autoSign, awaiting, bonusTotal, clauseState, clauseText, dealOf, fixedSeason, HAGGLE_GAIN, LOCAL_SHARE, negotiateSponsor, offersFor, refreshSponsors,
  settleSponsors, signSponsor, slotOpen, slotStandard, sponsorsWaiting,
} from './sponsors';
import { sponsorStandard } from './values';
import { switchClub } from './jobs';
import { seasonCard, seasonCardFile, seasonCardText } from './seasonCard';
import { ALL_OPEN, allOpen, FEATURES, isOpen, justOpened, nextOpening, openAll, openingNote, screenOpen, subOpen } from './unlocks';
import {
  accountsDelta, ambitionOf, clubValue, fireBelowOf, markValue, OWNER, ownerName, settleTakeover, TAKEOVER_ROUND, takeoverBid, takeoverChance,
  takeoverOdds, takeoverStory, ultimatumOf, valueGain,
} from './owner';
import { trainingBoost } from './values';
import { awardsNote, BEST_MORALE, divisionAwards, ELEVEN_MORALE, seasonAwards, settleDivisionAwards } from './awards';
import { credit } from './staff';
import { attachSpatial } from './spatialMatch';
import { tripOf } from './scout';
import {
  courseCostOf, courseRoundsOf, fairWage, GOURMAND_RAISE, LEAD_BONUS, LEGEND_APPS, legendCandidate, levelOfPower, maxCourses, staffNewSeason,
  staffReview, tallyOf, tallyParts, TRAIT_LABEL,
} from './staff';
import { finishingWord } from './stats';
import { acceptNational, autoNationalSquad, nationalOffer, nationalOffers, nationalPool, nationalSquad, nationOf, picksRefusal, playNations, reputation, reputationWord, rivalNations, setNationalPicks } from './coach';
import { note } from './inbox';
import { clauseRaids, payBonuses } from './perks';
import { bonusAmount } from './contracts';
import type { MatchResult } from './match';
import { borrowListing, debtPayments, endLoans, exerciseOption, isWindowOpen, lendPlayer, loanDestination, loanedIn, loanedOut, splitPlan, windowText } from './transfers';
import { seasonOutcome } from './league';
import { ABROAD, budgets, cashOf, FREE, freeBonus, freeWage, joinAiClub, logMove, mercatoAfterRound, SELL_ON_DISCOUNT, SELL_ON_PCT, sellOnPlayers, signFree, spendable } from './mercato';
import { cleanIdentity, clubTheme, contrast, identityOf, identityRefusal, setIdentity, suggestShort } from './identity';
import { alreadyTried, answerCounter, buyerOf, clubView, isAbroad, pendingCounter, proposalClubs, proposeSale, WORLD_BUYERS, worldAppetite } from './proposals';
import { ensureForeignClubs } from './euro';
import { askValue, BENCH_FACTOR, isKeyPlayer, KEY_PREMIUM, negotiateSwap, offerValue, proposeSwap, SURPLUS_SHARE, SWAP_MARGIN, swapBlocked, swapLimit, swapTargets, swapTerms, wouldPlay } from './swaps';
import { makeOneYouth, saturation, SATURATION_FLOOR, squadRef, youthCap, youthLevel } from './economy';
import { acceptSellerPrice, negotiateBuy, negotiateOffer, offerLimit, QUICK_DECAY, quickSaleBuyer, quickSalesDone, sellerFloor, sellOnAmount } from './economy';
import { marketWage } from './values';
import { haggleTurn, MAX_TRIES } from './haggle';
import { aiContractsSeasonEnd, aiSeasonFinances, aiWageBill, risingStars, statureOf } from './rivals';
import { canRetrain, developmentAfterRound, levelIfRetrained, retrainRounds, setFocus, startRetrain, stopRetrain } from './development';
import { COUNTRIES, countryOf, knowledgeOf, maxMissions, missionCost, scoutPlayer, signFind, startMission } from './scout';
import {
  addMember, candidatesFor, courseCost, courseRefusal, courseRounds, DEPT_KEYS, DEPT_ROLES, deptCapacity, dismiss, dismissRefusal, hire, hireCost,
  hireRefusal, holders, makeMember, MAX_COURSES, memberLevel, membersOf, roleEffect, ROLE_KEYS, scoutsOf, severance, SOLID, staffAfterRound,
  staffLevel, staffWages, staffWindow, startCourse, trainingBonus,
} from './staff';

describe('hasard', () => {
  it('donne la même suite pour la même graine', () => {
    const a = makeRng(42), b = makeRng(42);
    for (let i = 0; i < 100; i++) expect(rnd(a)).toBe(rnd(b));
  });
  it('reste entre 0 et 1', () => {
    const r = makeRng(7);
    for (let i = 0; i < 1000; i++) {
      const x = rnd(r);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('calendrier', () => {
  const ids = Array.from({ length: 10 }, (_, i) => i);
  const fx = roundRobin(ids, makeRng(1));

  it('compte 18 journées de 5 matchs', () => {
    expect(fx).toHaveLength(90);
    for (let r = 0; r < 18; r++) {
      const round = fx.filter((f) => f.round === r);
      expect(round).toHaveLength(5);
      expect(new Set(round.flatMap((f) => [f.home, f.away])).size).toBe(10);
    }
  });
  it('fait jouer chaque paire une fois à domicile et une fois à l’extérieur', () => {
    for (const a of ids) for (const b of ids) {
      if (a === b) continue;
      expect(fx.filter((f) => f.home === a && f.away === b)).toHaveLength(1);
    }
  });
  it('donne 9 matchs à domicile à chaque club', () => {
    for (const a of ids) expect(fx.filter((f) => f.home === a)).toHaveLength(9);
  });
});

describe('monde', () => {
  const g = createWorld(123);
  it('crée 40 clubs de 18 joueurs', () => {
    expect(g.clubs).toHaveLength(DIVISIONS * CLUBS_PER_DIV);
    for (const c of g.clubs) expect(squadOf(g, c.id)).toHaveLength(18);
    expect(new Set(g.clubs.map((c) => c.name)).size).toBe(g.clubs.length);
    expect(new Set(g.clubs.map((c) => c.short)).size).toBe(g.clubs.length);
    for (const c of g.clubs) expect(new Set(squadOf(g, c.id).map((p) => p.last)).size).toBe(18);
  });
  it('est identique pour la même graine', () => {
    expect(createWorld(123)).toEqual(g);
  });
  it('aligne 11 joueurs différents dans chaque formation, gardien dans le but', () => {
    const squad = squadOf(g, 0);
    for (const f of FORMATION_IDS) {
      const l = autoLineup(squad, f);
      expect(new Set(l).size).toBe(11);
      expect(l).not.toContain(-1);
      expect(squad.find((p) => p.id === l[0])!.pos).toBe('G');
      expect(slotsOf(f)).toHaveLength(11);
    }
  });
});

describe('match', () => {
  const g = createWorld(555);
  const pm = playerMap(g);
  const make = (seed: number) => createMatch(seed, teamInit(g, 30, true), teamInit(g, 31, true));

  it('donne le même résultat pour la même graine', () => {
    expect(simulate(make(9), pm)).toEqual(simulate(make(9), pm));
  });
  it('dure 90 minutes et compte les buts comme les événements', () => {
    const m = make(10);
    const r = simulate(m, pm);
    expect(m.minute).toBe(90);
    expect(r.scorers.filter((s) => s.side === 0)).toHaveLength(r.hg);
    expect(r.scorers.filter((s) => s.side === 1)).toHaveLength(r.ag);
    expect(r.played.length).toBeGreaterThanOrEqual(22);
  });
  it('limite les remplacements à 5 et interdit de faire rentrer un joueur sorti', () => {
    const m = createMatch(11, teamInit(g, 30, false), teamInit(g, 31, true));
    stepMinute(m, pm);
    const t = m.teams[0];
    const firstOut = t.on[10];
    for (let i = 0; i < MAX_SUBS; i++) expect(substitute(m, 0, t.on[10 - i], t.bench[0], pm)).toBe(true);
    expect(substitute(m, 0, t.on[1], t.bench[0], pm)).toBe(false);
    expect(t.off).toContain(firstOut);
    expect(t.bench).not.toContain(firstOut);
    expect(new Set(t.on).size).toBe(11);
  });
  it('annule le dernier changement tant que le jeu n’a pas repris', () => {
    const m = createMatch(12, teamInit(g, 30, false), teamInit(g, 31, true));
    for (let i = 0; i < 30; i++) stepMinute(m, pm);
    const t = m.teams[0];
    const on = [...t.on];
    const bench = [...t.bench];
    const events = m.events.length;
    expect(substitute(m, 0, on[5], bench[1], pm)).toBe(true);
    expect(undoableSub(m, 0)).toEqual({ outId: on[5], inId: bench[1] });
    expect(undoSubstitute(m, 0)).toBe(true);
    expect(t.on).toEqual(on);
    expect(t.bench).toEqual(bench);
    expect(t.off).toEqual([]);
    expect(t.subs).toBe(0);
    expect(m.events).toHaveLength(events);
    // Une fois le jeu reparti, le changement est définitif.
    expect(substitute(m, 0, on[5], bench[1], pm)).toBe(true);
    stepMinute(m, pm);
    expect(undoableSub(m, 0)).toBeNull();
    expect(undoSubstitute(m, 0)).toBe(false);
  });
});

describe('saison', () => {
  it('se joue en entier, puis fait monter et descendre 2 clubs par division', () => {
    const g = createWorld(77);
    initCareer(g, 35);
    const um = createUserMatch(g)!;
    expect(um.match.teams[um.uf.side].ai).toBe(false);
    expect(um.match.teams[um.uf.side === 0 ? 1 : 0].ai).toBe(true);

    while (g.round < ROUNDS) completeRound(g);
    for (let d = 0; d < DIVISIONS; d++) {
      const t = standings(g, d);
      expect(t).toHaveLength(10);
      expect(t.every((r) => r.p === ROUNDS)).toBe(true);
      expect(t.reduce((s, r) => s + r.gf - r.ga, 0)).toBe(0);
    }
    const before = standings(g, 3).map((r) => r.clubId);
    endSeason(g);
    expect(g.season).toBe(2);
    expect(g.round).toBe(0);
    expect(g.history).toHaveLength(1);
    for (let d = 0; d < DIVISIONS; d++) expect(g.clubs.filter((c) => c.division === d)).toHaveLength(10);
    expect(g.clubs[before[0]].division).toBe(2);
    expect(g.clubs[before[1]].division).toBe(2);
    // Les clubs de l'ordinateur gardent 18 joueurs ; celui du joueur perd ses fins de contrat, sans passer sous le minimum.
    for (const c of g.clubs) {
      if (c.id === g.userClubId) expect(squadOf(g, c.id).length).toBeGreaterThanOrEqual(SQUAD_MIN);
      else expect(squadOf(g, c.id)).toHaveLength(18);
    }
    expect(g.players.every((p) => p.goals === 0 && p.apps === 0)).toBe(true);
  });
});

describe('décisions en plein match', () => {
  const g = createWorld(555);
  const pm = playerMap(g);
  // On cherche une graine de match qui contient un coup franc.
  const withFk = (() => {
    for (let seed = 1; seed < 50; seed++) {
      const m = createMatch(seed, teamInit(g, 30, false), teamInit(g, 31, true));
      if (m.fkMinute > 0) return seed;
    }
    throw new Error('aucun coup franc trouvé');
  })();
  // Ces tests fixent les décisions prévues, et effacent les situations nées sur le terrain (carton, blessure, penalty)
  // qui passeraient sinon en priorité.
  const make = () => {
    const m = createMatch(withFk, teamInit(g, 30, false), teamInit(g, 31, true));
    m.plan = { half: 45, late: 68, oppswitch: 0, lastcorner: 87 };
    return m;
  };
  const runTo = (m: ReturnType<typeof make>, minute: number) => {
    while (m.minute < minute) stepMinute(m, pm);
    m.flags = {};
    m.pendingPenalty = null;
  };

  it('propose la causerie à la mi-temps, une seule fois, et jamais à l’ordinateur', () => {
    const m = make();
    runTo(m, 44);
    expect(nextMoment(m, 0, pm)).toBeNull();
    runTo(m, 45);
    const mo = nextMoment(m, 0, pm)!;
    expect(mo.id).toBe('half');
    expect(mo.choices).toHaveLength(3);
    expect(nextMoment(m, 1, pm)).toBeNull();
    applyChoice(m, 0, 'half', 'cheer', pm);
    expect(nextMoment(m, 0, pm)).toBeNull();
    expect(m.teams[0].boosts).toHaveLength(1);
  });

  it('applique un effet qui change vraiment les forces, puis qui s’arrête', () => {
    const m = make();
    runTo(m, 45);
    const before = powers(m, 0, pm).ctl;
    applyChoice(m, 0, 'half', 'cheer', pm);
    expect(powers(m, 0, pm).ctl / before).toBeCloseTo(1.06, 5);

    const m2 = make();
    runTo(m2, m2.fkMinute);
    const att = powers(m2, 0, pm).att;
    applyChoice(m2, 0, 'freekick', 'short', pm);
    expect(powers(m2, 0, pm).att / att).toBeCloseTo(1.1, 5);
    const until = m2.teams[0].boosts[0].until;
    m2.minute = until + 1;
    m2.teams[0].tactic.mentality = m2.teams[0].baseMentality;
    expect(m2.teams[0].boosts[0].until).toBe(m2.fkMinute + 15);
    const after = powers(m2, 0, pm);
    m2.teams[0].boosts = [];
    expect(powers(m2, 0, pm).att).toBeCloseTo(after.att, 8);
  });

  it('fait tirer le coup franc tout de suite', () => {
    const m = make();
    runTo(m, m.fkMinute);
    const mo = nextMoment(m, 0, pm)!;
    expect(mo.id).toBe('freekick');
    const shots = m.teams[0].shots;
    const events = m.events.length;
    applyChoice(m, 0, 'freekick', 'direct', pm);
    expect(m.teams[0].shots).toBe(shots + 1);
    const ev = m.events[events];
    expect(['goal', 'save', 'miss']).toContain(ev.type);
    expect(ev.kind).toBe(4);
    expect(m.teams[0].goals).toBe(m.events.filter((e) => e.type === 'goal' && e.side === 0).length);
  });

  it('propose une consigne de fin de match adaptée au score', () => {
    const m = make();
    runTo(m, LATE_MINUTE);
    m.asked = ['half', 'freekick'];
    m.teams[0].goals = 0;
    m.teams[1].goals = 1;
    expect(nextMoment(m, 0, pm)!.choices[0].id).toBe('allin');
    m.teams[0].goals = 2;
    expect(nextMoment(m, 0, pm)!.choices[0].id).toBe('lock');
    // Avec deux buts d'avance, la décision devient « match en main ».
    m.teams[1].goals = 0;
    expect(nextMoment(m, 0, pm)!.id).toBe('momentum');
  });

  it('reste reproductible : mêmes décisions, même match', () => {
    const play = () => {
      const m = make();
      while (!m.finished) {
        stepMinute(m, pm);
        const mo = nextMoment(m, 0, pm);
        if (mo) applyChoice(m, 0, mo.id, mo.choices[0].id, pm);
      }
      return m.events;
    };
    expect(play()).toEqual(play());
  });
});

describe('économie du club', () => {
  const fresh = () => {
    const g = createWorld(2024);
    initCareer(g, 33);
    return g;
  };

  it('démarre avec une caisse, 6 joueurs sur le marché et 3 jeunes', () => {
    const g = fresh();
    expect(g.cash).toBe(START_CASH);
    expect(g.market).toHaveLength(6);
    expect(g.youth).toHaveLength(3);
    expect(g.youth.every((p) => p.age <= 18 && p.hidden !== undefined && p.pot > 0)).toBe(true);
  });

  it('achète un joueur si la caisse le permet, sinon refuse', () => {
    const g = fresh();
    g.cash = 10000;
    const { player, price } = g.market[0];
    expect(buyListing(g, 0)).toBe(true);
    expect(g.cash).toBe(10000 - price);
    expect(g.market).toHaveLength(5);
    expect(squadOf(g, 33).some((p) => p.id === player.id)).toBe(true);
    g.cash = 0;
    expect(buyListing(g, 0)).toBe(false);
    expect(squadOf(g, 33)).toHaveLength(19);
  });

  it('limite l’effectif entre ' + SQUAD_MIN + ' et ' + SQUAD_MAX + ' joueurs', () => {
    const g = fresh();
    g.cash = 1e6;
    while (squadOf(g, 33).length < SQUAD_MAX) {
      // Le marché ne propose que 6 joueurs : on le réapprovisionne pour remplir l'effectif.
      if (g.market.length === 0) refreshMarket(g, makeRng(squadOf(g, 33).length));
      if (g.youth.length > 0) expect(signYouth(g, 0)).toBe(true);
      else expect(buyListing(g, 0)).toBe(true);
    }
    if (g.market.length === 0) refreshMarket(g, makeRng(99));
    expect(buyListing(g, 0)).toBe(false);
    // Avec 30 joueurs : 11 titulaires, 7 remplaçants, et 12 joueurs en réserve qui ne vont pas sur la feuille de match.
    const ti = teamInit(g, 33, false);
    expect(ti.on).toHaveLength(11);
    expect(ti.bench).toHaveLength(BENCH_SIZE);
    while (squadOf(g, 33).length > SQUAD_MIN) expect(sellNow(g, squadOf(g, 33)[0].id)).toBe(true);
    expect(sellNow(g, squadOf(g, 33)[0].id)).toBe(false);
    expect(validLineup(g, g.clubs[33])).toHaveLength(11);
  });

  it('vend tout de suite à 60 % de la valeur', () => {
    const g = fresh();
    const p = squadOf(g, 33)[5];
    const price = quickSalePrice(p);
    expect(price).toBe(Math.max(1, Math.round(valueOf(p) * 0.6)));
    sellNow(g, p.id);
    expect(g.cash).toBe(START_CASH + price);
  });

  it('fait baisser le prix des ventes immédiates en série, pendant un même mercato', () => {
    const g = fresh();
    for (const c of g.clubs) if (c.id !== 33) c.cash = 100000;
    const [a, b, c, d] = squadOf(g, 33).slice(10, 14);
    const at = (p: typeof a, f: number) => Math.max(1, Math.round(valueOf(p) * 0.6 * f));
    // Les deux premières au prix normal, puis −20 % à chaque nouvelle vente.
    expect(quickSalePrice(a, g)).toBe(at(a, 1));
    expect(sellNow(g, a.id)).toBe(true);
    expect(quickSalePrice(b, g)).toBe(at(b, 1));
    expect(sellNow(g, b.id)).toBe(true);
    expect(quickSalePrice(c, g)).toBe(at(c, QUICK_DECAY));
    const cash = g.cash;
    expect(sellNow(g, c.id)).toBe(true);
    expect(g.cash).toBeCloseTo(cash + at(c, QUICK_DECAY), 5);
    expect(quickSalePrice(d, g)).toBe(at(d, QUICK_DECAY ** 2));
    expect(quickSalesDone(g)).toBe(3);
    // Au mercato suivant, le marché a de nouveau faim.
    g.round = 8;
    expect(quickSalesDone(g)).toBe(0);
    expect(quickSalePrice(d, g)).toBe(at(d, 1));
  });

  it("un club de l'ordinateur garde la moitié de sa caisse pour t'acheter un joueur", () => {
    const g = fresh();
    const p = squadOf(g, 33)[5];
    const price = quickSalePrice(p, g);
    for (const c of g.clubs) if (c.id !== 33) c.cash = price * 1.5;
    expect(spendable(g, g.clubs.find((c) => c.id !== 33)!.id)).toBeCloseTo(price * 0.75, 5);
    expect(quickSaleBuyer(g, p)).toBe(ABROAD);
    expect(sellNow(g, p.id)).toBe(false);
    for (const c of g.clubs) if (c.id !== 33) c.cash = price * 2;
    expect(sellNow(g, p.id)).toBe(true);
  });

  it('améliore un bâtiment contre de l’argent', () => {
    const g = fresh();
    expect(upgradeBuilding(g, 'entrainement')).toBe(true);
    expect(g.buildings.entrainement).toBe(2);
    expect(g.cash).toBe(START_CASH - upgradeCost(1));
    expect(upgradeBuilding(g, 'entrainement')).toBe(false);
    expect(g.buildings.entrainement).toBe(2);
  });

  it('soigne les blessés au centre médical, selon son niveau', () => {
    const g = fresh();
    const p = squadOf(g, 33)[3];
    p.out = 3;
    // Au niveau 1, pas de soins.
    expect(careSlots(g)).toBe(0);
    expect(treatPlayer(g, p.id)).toBe(false);
    g.buildings.medical = 4;
    expect(careSlots(g)).toBe(2);
    const cash = g.cash;
    expect(treatPlayer(g, p.id)).toBe(true);
    expect(p.out).toBe(2);
    expect(g.cash).toBeCloseTo(cash - careCost(g), 5);
    expect(treatPlayer(g, p.id)).toBe(true);
    expect(p.out).toBe(1);
    // Plus de soins avant le prochain match.
    expect(careLeft(g)).toBe(0);
    expect(treatPlayer(g, p.id)).toBe(false);
    // Un joueur valide ou d'un autre club ne se soigne pas.
    g.careUsed = 0;
    expect(treatPlayer(g, squadOf(g, 33)[4].id)).toBe(false);
    const other = squadOf(g, 34)[0];
    other.out = 2;
    expect(treatPlayer(g, other.id)).toBe(false);
    // Le dernier match d'absence soigné, il redevient disponible.
    expect(treatPlayer(g, p.id)).toBe(true);
    expect(p.out).toBeUndefined();
    expect(available(p)).toBe(true);
  });

  it('rend les soins après chaque match du club', () => {
    const g = createWorld(77);
    startCareer(g, 33);
    g.buildings.medical = 5;
    g.careUsed = 3;
    completeRound(g);
    expect(careLeft(g)).toBe(3);
  });

  it('tient les comptes après chaque journée', () => {
    const g = fresh();
    const before = g.cash;
    const wages = wageBill(g);
    completeRound(g);
    const r = g.report!;
    expect(r.wages).toBe(wages);
    expect(r.sponsor).toBeGreaterThan(0);
    // Droits télé et maillots compris (voir finances.ts).
    expect(r.tv).toBeGreaterThan(0);
    expect(g.cash).toBeCloseTo(before + r.tickets + r.sponsor + r.bonus + r.tv! + (r.jerseys ?? 0) - r.wages - r.upkeep, 5);
    expect(g.market).toHaveLength(6);
  });

  it('fait progresser les jeunes au fil de la saison et verse la prime de fin de saison', () => {
    const g = fresh();
    const young = g.players.filter((p) => p.age <= 21 && p.pot > ovr(p) + 3);
    const level = () => young.reduce((s, p) => s + ovr(g.players.find((x) => x.id === p.id) ?? p), 0) / young.length;
    const start = level();
    while (g.round < ROUNDS) completeRound(g);
    expect(level()).toBeGreaterThan(start + 1);
    expect(g.players.every((p) => ovr(p) <= p.pot + 1)).toBe(true);
    const cash = g.cash;
    endSeason(g);
    expect(g.cash).toBeGreaterThan(cash);
    // La part télé au classement (l'ancienne prime de fin de saison) est annoncée dans les messages.
    expect((g.inbox ?? []).some((m) => m.text.includes('Droits télé, part au classement'))).toBe(true);
    expect(g.youth).toHaveLength(3);
    expect(Number.isFinite(g.cash)).toBe(true);
  });

  it('gère une offre : accepter fait partir le joueur et entrer l’argent', () => {
    const g = fresh();
    const p = squadOf(g, 33)[3];
    g.offer = { playerId: p.id, clubId: 20, amount: 77, countered: false };
    expect(answerOffer(g, 'counter')).toBe(true);
    if (g.offer) {
      expect(g.offer.amount).toBe(92);
      expect(answerOffer(g, 'counter')).toBe(false);
      expect(answerOffer(g, 'accept')).toBe(true);
      expect(g.cash).toBe(START_CASH + 92);
      expect(squadOf(g, 33).some((x) => x.id === p.id)).toBe(false);
    } else {
      expect(g.notice).toContain('retire son offre');
      expect(g.cash).toBe(START_CASH);
    }
  });
});

describe('rival, récompenses, histoires et trophées', () => {
  const fresh = () => {
    const g = createWorld(909);
    startCareer(g, 36);
    return g;
  };
  const fakeResult = (g: ReturnType<typeof fresh>, mine: number, theirs: number, opp = 31) => {
    const f = { round: g.round, home: 36, away: opp, hg: mine, ag: theirs };
    const scorer = squadOf(g, 36).find((p) => p.pos === 'A')!.id;
    const eleven = [scorer, ...squadOf(g, 36).filter((p) => p.id !== scorer).slice(0, 10).map((p) => p.id)];
    const result = {
      hg: mine, ag: theirs, played: eleven, shots: [0, 0] as [number, number], onTarget: [0, 0] as [number, number], possession: 0.5, pens: null,
      scorers: Array.from({ length: mine }, (_, i) => ({ playerId: scorer, minute: 10 + i, side: 0 as const })),
    };
    hooksAfterRound(g, f, result);
    return scorer;
  };

  it('désigne un rival dans la même division', () => {
    const g = fresh();
    expect(g.rivalId).toBe(pickRival(g));
    expect(g.rivalId).not.toBe(36);
    expect(g.clubs[g.rivalId].division).toBe(g.clubs[36].division);
  });

  it('fait compter le derby double pour les supporters', () => {
    const a = fresh();
    fakeResult(a, 2, 0, a.rivalId);
    const b = fresh();
    fakeResult(b, 2, 0, b.clubs.find((c) => c.division === 3 && c.id !== 36 && c.id !== b.rivalId)!.id);
    expect(a.fans - 50).toBe(2 * (b.fans - 50));
    expect(a.badges).toContain('derby');
    expect(b.badges).not.toContain('derby');
  });

  it('propose 3 cartes différentes après un match, et applique celle qui est choisie', () => {
    const g = fresh();
    completeRound(g);
    expect(g.rewards).toHaveLength(3);
    expect(new Set(g.rewards!.map((r) => r.kind)).size).toBe(3);
    g.rewards = [{ kind: 'cash', title: 't', text: 't', amount: 9 }, { kind: 'fans', title: 't', text: 't', amount: 8 }, { kind: 'discount', title: 't', text: 't' }];
    const cash = g.cash;
    expect(applyReward(g, 0)).toBe(true);
    expect(g.cash).toBe(cash + 9);
    expect(g.rewards).toBeNull();
    expect(applyReward(g, 0)).toBe(false);
  });

  it('met un joueur en feu : niveau +' + FIRE_BONUS + ' en match pendant 3 matchs, sans changer sa valeur', () => {
    const g = fresh();
    const p = squadOf(g, 36).find((x) => x.pos === 'A')!;
    const level = levelAt(p, 'A');
    const general = ovr(p);
    g.rewards = [{ kind: 'fire', title: 't', text: 't', playerIds: [p.id] }];
    applyReward(g, 0);
    expect(levelAt(p, 'A')).toBeCloseTo(level + FIRE_BONUS, 8);
    expect(ovr(p)).toBe(general);
    for (let i = 0; i < 3; i++) {
      expect(p.fire).toBe(3 - i);
      fakeResult(g, 1, 1);
    }
    expect(p.fire).toBeUndefined();
  });

  it('applique une histoire au prochain match, puis l’efface', () => {
    const g = fresh();
    g.story = { id: 'bonus', title: 't', text: 't', a: { label: 'a', detail: 'a' }, b: { label: 'b', detail: 'b' }, cost: 3 };
    const cash = g.cash;
    answerStory(g, 'a');
    expect(g.cash).toBe(cash - 3);
    expect(g.story).toBeNull();
    const um = createUserMatch(g)!;
    expect(um.match.teams[um.uf.side].boosts).toEqual([{ att: 1.06, def: 1, ctl: 1, until: 90 }]);
    completeRound(g);
    expect(g.nextBoost).toBeNull();
  });

  it('laisse partir la star contre de l’argent', () => {
    const g = fresh();
    const star = squadOf(g, 36)[0];
    g.story = { id: 'star', title: 't', text: 't', a: { label: 'a', detail: 'a' }, b: { label: 'b', detail: 'b' }, playerId: star.id, amount: 120, cost: 5 };
    const cash = g.cash;
    answerStory(g, 'b');
    expect(g.cash).toBe(cash + 120);
    expect(squadOf(g, 36).some((p) => p.id === star.id)).toBe(false);
  });

  it('tient les records, les légendes et débloque les trophées de série', () => {
    const g = fresh();
    const scorer = fakeResult(g, 5, 0);
    fakeResult(g, 1, 0);
    fakeResult(g, 2, 1);
    expect(g.records.bestStreak).toBe(3);
    expect(g.records.bigWin!.margin).toBe(5);
    expect(g.badges).toEqual(expect.arrayContaining(['first_win', 'thrash', 'streak3']));
    expect(g.notice).toContain('Trophée débloqué');
    expect(g.legends.find((l) => l.id === scorer)).toMatchObject({ goals: 8, apps: 3 });
    fakeResult(g, 0, 1);
    expect(g.records.streak).toBe(0);
    expect(g.records.bestStreak).toBe(3);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
  });

  it('joue 2 saisons complètes avec tout branché, sans rien casser', () => {
    const g = fresh();
    for (let s = 0; s < 2; s++) {
      while (g.round < ROUNDS) {
        completeRound(g);
        if (g.rewards) applyReward(g, 0);
        if (g.story) answerStory(g, 'a');
      }
      endSeason(g);
      expect(g.rewards).toBeNull();
      expect(g.story).toBeNull();
      expect(g.clubs[g.rivalId].division).toBe(g.clubs[36].division);
    }
    // 18 journées par saison, plus au moins le tour préliminaire de la coupe.
    expect(g.records.played).toBeGreaterThanOrEqual(2 * ROUNDS + 2);
    expect(g.legends.reduce((x, l) => x + l.apps, 0)).toBeGreaterThanOrEqual(2 * ROUNDS * 11);
    expect(g.fans).toBeGreaterThanOrEqual(0);
    expect(g.fans).toBeLessThanOrEqual(100);
    expect(Number.isFinite(g.cash)).toBe(true);
  });
});

describe('coupe', () => {
  const fresh = (clubId = 36) => {
    const g = createWorld(1234);
    startCareer(g, clubId);
    return g;
  };

  it('tire un tour préliminaire de 8 matchs avec tous les clubs de Division 4', () => {
    const g = fresh();
    expect(g.cup.round).toBe(0);
    expect(g.cup.rounds[0]).toHaveLength(8);
    expect(g.cup.byes).toHaveLength(24);
    const first = g.cup.rounds[0].flatMap((t) => [t.home, t.away]);
    expect(new Set(first).size).toBe(16);
    for (const c of g.clubs.filter((x) => x.division === 3)) expect(first).toContain(c.id);
    // Le petit reçoit.
    for (const t of g.cup.rounds[0]) expect(g.clubs[t.home].division).toBeGreaterThanOrEqual(g.clubs[t.away].division);
  });

  it('s’intercale après 2 journées de championnat, et le joueur joue son match', () => {
    const g = fresh();
    expect(nextUserMatch(g)!.kind).toBe('league');
    completeRound(g);
    completeRound(g);
    expect(g.round).toBe(CUP_AT[0]);
    expect(cupDue(g)).toBe(true);
    const next = nextUserMatch(g)!;
    expect(next.kind).toBe('cup');
    const um = createUserMatch(g)!;
    expect(um.match.cup).toBe(true);
    const cash = g.cash;
    const result = simulate(um.match, um.pm);
    completeCupRound(g, { idx: um.uf.idx, result });
    expect(g.cup.round).toBe(1);
    expect(g.cup.rounds[1]).toHaveLength(16);
    expect(g.round).toBe(CUP_AT[0]);
    expect(nextUserMatch(g)!.kind).toBe('league');
    const tie = g.cup.rounds[0][um.uf.idx];
    const qualified = tieWinner(tie) === 36;
    expect(g.notice).toContain(qualified ? 'qualifié' : 'éliminé');
    if (qualified) expect(g.cash).toBeGreaterThanOrEqual(cash + CUP_PRIZE[0]);
    expect(g.rewards).toHaveLength(3);
    expect(cupStatus(g).length).toBeGreaterThan(10);
  });

  it('départage un match nul par une prolongation, puis aux tirs au but', () => {
    const g = fresh();
    const pm = playerMap(g);
    let extra = 0;
    let decidedInExtra = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const r = simulate(createMatch(seed, teamInit(g, 30, true), teamInit(g, 31, true), { cup: true }), pm);
      const league = simulate(createMatch(seed, teamInit(g, 30, true), teamInit(g, 31, true)), pm);
      expect(league.pens).toBeNull();
      expect(league.aet).toBe(false);
      if (league.hg !== league.ag) {
        // Sans égalité à la 90e, la coupe se joue comme un match de championnat.
        expect([r.hg, r.ag]).toEqual([league.hg, league.ag]);
        expect(r.aet).toBe(false);
        expect(r.pens).toBeNull();
        continue;
      }
      extra++;
      expect(r.aet).toBe(true);
      if (r.hg === r.ag) {
        expect(r.pens).not.toBeNull();
        expect(r.pens![0]).not.toBe(r.pens![1]);
      } else {
        decidedInExtra++;
        expect(r.pens).toBeNull();
      }
    }
    expect(extra).toBeGreaterThan(3);
    expect(decidedInExtra).toBeGreaterThan(0);
  });

  it('propose une décision avant la prolongation, et un 6e changement', () => {
    const g = fresh();
    const pm = playerMap(g);
    for (let seed = 1; seed <= 80; seed++) {
      const m = createMatch(seed, teamInit(g, 30, false), teamInit(g, 31, true), { cup: true });
      while (!m.finished && !(m.aet && m.minute === 90)) {
        stepMinute(m, pm);
        // Les autres décisions sont ignorées : seule la prolongation compte ici.
        const mo = nextMoment(m, 0, pm);
        if (mo && mo.id !== 'extratime') m.asked.push(mo.id);
        if (m.pendingPenalty !== null) m.pendingPenalty = null;
      }
      if (!m.aet) continue;
      const mo = nextMoment(m, 0, pm)!;
      expect(mo.id).toBe('extratime');
      expect(mo.choices.map((c) => c.id)).toEqual(['et_attack', 'et_hold', 'et_legs']);
      applyChoice(m, 0, 'extratime', 'et_hold', pm);
      expect(m.calm[0]).toBeCloseTo(0.05, 5);
      expect(maxSubs(m)).toBe(MAX_SUBS + 1);
      while (!m.finished) stepMinute(m, pm);
      expect(m.minute).toBe(120);
      return;
    }
    throw new Error('aucun match nul en 80 essais');
  });

  it('va jusqu’à un vainqueur avant la fin de la saison, puis repart la saison suivante', () => {
    const g = fresh();
    while (g.round < ROUNDS) completeRound(g);
    expect(g.cup.round).toBe(CUP_ROUNDS);
    expect(g.cup.rounds.map((r) => r.length)).toEqual([8, 16, 8, 4, 2, 1]);
    expect(g.cup.winner).not.toBeNull();
    expect(g.cup.rounds.flat().every((t) => tieWinner(t) !== null)).toBe(true);
    expect(userCupTie(g)).toBeNull();
    endSeason(g);
    expect(g.cup.round).toBe(0);
    expect(g.cup.winner).toBeNull();
  });
});

describe('staff', () => {
  const fresh = () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    g.cash = 1000;
    return g;
  };

  /** Le candidat de base (un stagiaire) d'un métier. */
  const baseFor = (g: Game, role: RoleKey) => g.staff.candidates.find((c) => c.base && c.member.role === role)!;

  it('propose à chaque mercato des candidats aux notes et aux prix variés, avec toujours un stagiaire par métier', () => {
    const g = fresh();
    expect(g.staff.members).toEqual([]);
    for (const role of ROLE_KEYS) expect(baseFor(g, role).member.model).toBe('stagiaire');
    for (const dept of DEPT_KEYS) {
      const list = candidatesFor(g, dept);
      expect(list.length).toBe(DEPT_ROLES[dept].length + 3);
      for (const c of list) {
        expect(c.member.skill).toBeGreaterThanOrEqual(1);
        expect(c.member.skill).toBeLessThanOrEqual(5);
        expect(c.fee).toBeGreaterThan(0);
        expect(c.member.wage).toBeGreaterThan(0);
        // Seul le chef de service a une note de direction ; seuls les scouts connaissent des pays.
        expect(c.member.lead !== undefined).toBe(c.member.role === DEPT_ROLES[dept][0]);
        expect(c.member.knowledge !== undefined).toBe(c.member.role === 'chefscout' || c.member.role === 'scout');
      }
    }
    // Le prix suit la qualité : une note de 5 coûte bien plus cher, à l'embauche comme en salaire, qu'une note de 1.
    const rng = makeRng(1);
    const weak = makeMember(g, rng, 'kine', 1);
    const strong = makeMember(g, rng, 'kine', 5);
    expect(strong.wage).toBeGreaterThan(weak.wage * 3);
    expect(roleEffect('kine', memberLevel(g, strong))).not.toBe(roleEffect('kine', memberLevel(g, weak)));
    // Les candidats changent à la trêve, puis à la saison suivante.
    const before = g.staff.candidates.map((c) => c.member.id);
    while (g.round < 8) completeRound(g);
    expect(g.staff.window).toBe(staffWindow(g));
    expect(g.staff.candidates.map((c) => c.member.id)).not.toEqual(before);
    expect(g.inbox!.some((m) => /^Staff : de nouveaux candidats/.test(m.text))).toBe(true);
  });

  it('engage le chef d’abord, dans la limite des postes ouverts, contre une prime et un salaire', () => {
    const g = fresh();
    const before = upkeep(g);
    // Sans médecin chef, pas de kiné.
    expect(hireRefusal(g, baseFor(g, 'kine').member.id)).toBe('chief');
    const boss = baseFor(g, 'medecin');
    expect(hire(g, boss.member.id)).toBe(true);
    expect(g.cash).toBe(1000 - boss.fee);
    expect(holders(g, 'medecin')).toHaveLength(1);
    expect(upkeep(g)).toBeCloseTo(before + boss.member.wage, 5);
    expect(staffWages(g)).toBe(boss.member.wage);
    // Un autre stagiaire se présente aussitôt pour le métier.
    expect(baseFor(g, 'medecin').member.id).not.toBe(boss.member.id);
    // Centre médical de niveau 1 : un seul poste ouvert. Au niveau 3, un deuxième ; au niveau 5, le troisième.
    expect(deptCapacity(g, 'medical')).toBe(1);
    expect(hireRefusal(g, baseFor(g, 'kine').member.id)).toBe('full');
    g.buildings.medical = 3;
    expect(deptCapacity(g, 'medical')).toBe(2);
    expect(hire(g, baseFor(g, 'kine').member.id)).toBe(true);
    expect(hireRefusal(g, baseFor(g, 'osteo').member.id)).toBe('full');
    g.buildings.medical = 5;
    expect(hire(g, baseFor(g, 'osteo').member.id)).toBe(true);
    expect(membersOf(g, 'medical').map((m) => m.role)).toEqual(['medecin', 'kine', 'osteo']);
    // Le métier est tenu : il faut dire qui l'on remplace.
    expect(hireRefusal(g, baseFor(g, 'kine').member.id)).toBe('taken');
    // Un poste par niveau à l'entraînement ; au recrutement, les postes s'ouvrent avec la division.
    expect(deptCapacity(g, 'entrainement')).toBe(g.buildings.entrainement);
    expect(deptCapacity(g, 'recrutement')).toBe(1);
    g.cash = 0;
    expect(hireRefusal(g, baseFor(g, 'adjoint').member.id)).toBe('cash');
    expect(hire(g, baseFor(g, 'adjoint').member.id)).toBe(false);
  });

  it('remplace quelqu’un contre son indemnité de départ, et ne laisse pas partir un chef qui a une équipe', () => {
    const g = fresh();
    g.buildings.medical = 3;
    const boss = addMember(g, 'medecin', 2, 2);
    const kine = addMember(g, 'kine', 2);
    const better = baseFor(g, 'kine');
    const cash = g.cash;
    expect(hireCost(g, better.member.id, kine.id)).toBeCloseTo(better.fee + severance(kine), 5);
    expect(hire(g, better.member.id, kine.id)).toBe(true);
    expect(g.cash).toBeCloseTo(cash - better.fee - severance(kine), 5);
    expect(holders(g, 'kine').map((m) => m.id)).toEqual([better.member.id]);
    // Le chef ne part pas tant qu'il a une équipe ; le kiné, si.
    expect(dismissRefusal(g, boss.id)).toBe('team');
    expect(dismiss(g, boss.id)).toBe(false);
    expect(dismiss(g, better.member.id)).toBe(true);
    expect(dismiss(g, boss.id)).toBe(true);
    expect(membersOf(g, 'medical')).toEqual([]);
  });

  it('le chef tire son service vers le haut : sa direction augmente l’effet de chacun', () => {
    const g = fresh();
    const kine = addMember(g, 'kine', 3);
    const alone = memberLevel(g, kine);
    addMember(g, 'medecin', 3, 5);
    expect(memberLevel(g, kine)).toBeGreaterThan(alone);
    // Une note de 3 sous un chef donne les effets « à seuil » ; un poste vide ne donne rien.
    expect(staffLevel(g, 'kine')).toBeGreaterThanOrEqual(SOLID);
    expect(staffLevel(g, 'osteo')).toBe(0);
  });

  it('un stage de qualification ajoute un point, deux fois au plus, et la personne travaille à mi-temps entre-temps', () => {
    const g = fresh();
    const m = addMember(g, 'kine', 2);
    const wage = m.wage;
    const full = staffLevel(g, 'kine');
    expect(startCourse(g, m.id)).toBe(true);
    expect(g.cash).toBe(1000 - courseCost(3));
    expect(courseRefusal(g, m.id)).toBe('busy');
    expect(staffLevel(g, 'kine')).toBeLessThan(full);
    let notes: string[] = [];
    for (let i = 0; i < courseRounds(3); i++) notes = staffAfterRound(g);
    expect(m.course).toBeUndefined();
    expect(m.skill).toBe(3);
    expect(m.model).toBe('diplome');
    expect(m.wage).toBeGreaterThan(wage);
    expect(notes.some((n) => /^Staff : .* revient de stage, prévention 2 → 3/.test(n))).toBe(true);
    expect(staffLevel(g, 'kine')).toBeGreaterThan(full);
    expect(startCourse(g, m.id)).toBe(true);
    for (let i = 0; i < courseRounds(4); i++) staffAfterRound(g);
    expect(m.skill).toBe(4);
    expect(m.courses).toBe(MAX_COURSES);
    expect(courseRefusal(g, m.id)).toBe('max');
    // Un chef peut aussi travailler sa direction ; une note de 5 ne monte plus.
    const boss = addMember(g, 'medecin', 5, 2);
    expect(courseRefusal(g, boss.id, 'skill')).toBe('top');
    expect(startCourse(g, boss.id, 'lead')).toBe(true);
    for (let i = 0; i < courseRounds(3); i++) staffAfterRound(g);
    expect(boss.lead).toBe(3);
  });

  it('chaque préparateur fait progresser sa note plus vite', () => {
    const g = fresh();
    expect(trainingBonus(g)).toEqual({ att: 0, def: 0, phy: 0, men: 0 });
    addMember(g, 'physique', 5);
    const bonus = trainingBonus(g);
    expect(bonus.phy).toBeGreaterThan(0.15);
    expect(bonus.att).toBe(0);
    // Sur une saison, les joueurs du club (qui travaillent tous le physique) gagnent plus de points de physique qu'avec
    // le même club sans préparateur.
    const gains = (x: Game) => {
      const before = squadOf(x, 36).reduce((s, p) => s + p.phy, 0);
      for (let i = 0; i < 17; i++) completeRound(x);
      return squadOf(x, 36).reduce((s, p) => s + p.phy, 0) - before;
    };
    const plain = fresh();
    for (const x of [g, plain]) for (const p of squadOf(x, 36)) Object.assign(p, { age: 19, pot: 90, focus: 'phy' });
    expect(gains(g)).toBeGreaterThan(gains(plain) + 3);
  });

  it('l’ostéopathe garde les joueurs plus frais, l’adjoint améliore le contrôle du jeu', () => {
    const plain = fresh();
    const a = createUserMatch(plain)!;
    simulate(a.match, a.pm);
    const g = fresh();
    addMember(g, 'osteo', 3);
    addMember(g, 'adjoint', 1, 1);
    const b = createUserMatch(g)!;
    expect(adjointBoost(g)).toBeGreaterThan(1.01);
    expect(b.match.teams[b.uf.side].boosts).toEqual([{ att: 1, def: 1, ctl: adjointBoost(g), until: 90 }]);
    expect(b.match.teams[b.uf.side === 0 ? 1 : 0].boosts).toEqual([]);
    simulate(b.match, b.pm);
    const energy = (m: typeof a.match, side: 0 | 1) => {
      const t = m.teams[side];
      const starters = t.on.filter((id) => !t.bench.includes(id) && t.energy[id] < 100);
      return starters.reduce((s, id) => s + t.energy[id], 0) / starters.length;
    };
    expect(energy(b.match, b.uf.side)).toBeGreaterThan(energy(a.match, a.uf.side) + 2);
  });

  it('l’observateur et l’analyste donnent le vrai potentiel, le négociateur fait baisser les prix', () => {
    const g = fresh();
    expect(g.youth.some((p) => p.hidden !== undefined)).toBe(true);
    // Engager un bon observateur précise tout de suite le potentiel des jeunes déjà en vue ; l'analyste, celui du marché.
    g.buildings.formation = 3;
    addMember(g, 'directeur', 2, 2);
    addMember(g, 'chefscout', 2, 2);
    // Trois postes au recrutement : chef scout, analyste… (le centre de recrutement au niveau 3).
    g.buildings.recrutement = 3;
    for (const role of ['observateur', 'analyste'] as const) {
      const expert = { member: makeMember(g, makeRng(3), role, 5), fee: 10 };
      g.staff.candidates.push(expert);
      expect(hire(g, expert.member.id)).toBe(true);
    }
    expect([...g.youth, ...g.market.map((l) => l.player)].every((p) => p.hidden === undefined)).toBe(true);
    g.buildings.recrutement = 3;
    addMember(g, 'negociateur', 4);
    const without = fresh();
    completeRound(g);
    completeRound(without);
    expect(g.market.every((l) => l.player.hidden === undefined)).toBe(true);
    const sum = (x: typeof g) => x.market.reduce((s, l) => s + l.price, 0);
    expect(sum(g)).toBeLessThan(sum(without));
  });

  it('le directeur du centre relève le potentiel des jeunes, l’éducateur leur niveau', () => {
    const youth = (prepare: (g: Game) => void) => {
      const g = fresh();
      prepare(g);
      const rng = makeRng(11);
      const kids = Array.from({ length: 60 }, () => {
        makeYouth(g, rng);
        return g.youth;
      }).flat();
      const mean = (f: (p: Player) => number) => kids.reduce((s, p) => s + f(p), 0) / kids.length;
      return { level: mean(ovr), room: mean((p) => p.pot - ovr(p)) };
    };
    const plain = youth(() => {});
    const taught = youth((g) => void addMember(g, 'educateur', 5));
    const spotted = youth((g) => void addMember(g, 'directeur', 5, 5));
    expect(taught.level).toBeGreaterThan(plain.level + 1.5);
    expect(spotted.room).toBeGreaterThan(plain.room + 1.5);
  });
});

describe('ce que le staff apporte, ses traits de caractère et les anciens du club', () => {
  const fresh = () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    g.cash = 1000;
    return g;
  };

  it('le kiné évite des blessures et le médecin chef raccourcit des absences, dans le moteur par temps forts', () => {
    const g = fresh();
    addMember(g, 'medecin', 5, 5);
    addMember(g, 'kine', 5);
    const squad = new Set(squadOf(g, 36).map((p) => p.id));
    let spared = 0;
    let cut = 0;
    let hurt = 0;
    for (let i = 0; i < 120; i++) {
      const um = createUserMatch(g)!;
      // Le même match, avec d'autres cartons et d'autres blessures à chaque fois.
      um.match.rng2 = makeRng(1000 + i);
      um.match.teams[um.uf.side].ai = true;
      const r = simulate(um.match, um.pm);
      for (const id of r.spared ?? []) expect(squad.has(id)).toBe(true);
      spared += (r.spared ?? []).length;
      const mine = (r.injuries ?? []).filter((x) => squad.has(x.playerId));
      hurt += mine.length;
      cut += mine.filter((x) => x.cut).length;
      // L'adversaire n'a pas de médecin : aucune de ses absences n'est raccourcie.
      expect((r.injuries ?? []).filter((x) => !squad.has(x.playerId) && x.cut)).toEqual([]);
    }
    expect(hurt).toBeGreaterThan(5);
    expect(spared).toBeGreaterThan(2);
    expect(cut).toBeGreaterThan(2);
  });

  it('l’équipe médicale compte aussi dans le moteur spatial : moins de blessures, moins de fatigue', () => {
    const g = fresh();
    addMember(g, 'kine', 5);
    addMember(g, 'osteo', 5);
    g.buildings.medical = 4;
    const um = createUserMatch(g)!;
    const live = attachSpatial(um.match, um.pm);
    const side = um.uf.side;
    const other = side === 0 ? 1 : 0;
    expect(live.w.injuryBase[side]).toBeCloseTo(careInMatch(g).risk, 5);
    expect(live.w.injuryRisk[side]).toBeCloseTo(careInMatch(g).risk * medicalInMatch(g).risk, 5);
    expect(live.w.injuryRisk[side]).toBeLessThan(live.w.injuryBase[side]);
    expect(live.w.drain[side]).toBeCloseTo(kineDrain(g), 5);
    expect(live.w.drain[side]).toBeLessThan(0.8);
    expect([live.w.injuryRisk[other], live.w.injuryBase[other], live.w.drain[other]]).toEqual([1, 1, 1]);
  });

  it('tient le compte de la saison et le dit dans le bilan de la journée et dans la boîte de réception', () => {
    const g = fresh();
    addMember(g, 'medecin', 5, 5);
    addMember(g, 'kine', 5);
    expect(tallyParts(g, 'medical')).toEqual([]);
    expect(staffReview(g)).toBeNull();
    const um = createUserMatch(g)!;
    um.match.teams[um.uf.side].ai = true;
    const result = simulate(um.match, um.pm);
    const [a, b] = squadOf(g, 36);
    result.spared = [a.id];
    result.injuries = [{ playerId: b.id, out: 2, cut: true }];
    if (um.uf.kind !== 'league') throw new Error('la saison commence par un match de championnat');
    completeRound(g, { div: um.uf.div, idx: um.uf.idx, result });
    expect(tallyOf(g)).toMatchObject({ season: 1, spared: 1, shortened: 1 });
    expect(tallyParts(g, 'medical')).toEqual(['1 blessure évitée', '1 absence raccourcie']);
    expect(g.report!.staff).toEqual([
      `ton médecin chef raccourcit d'un match l'absence de ${b.first} ${b.last}.`,
      `ton kiné évite une blessure à ${a.first} ${a.last}.`,
    ]);
    expect(g.inbox!.some((m) => m.text === `Staff : ton kiné évite une blessure à ${a.first} ${a.last}.`)).toBe(true);
    expect(staffReview(g)).toBe('Staff : bilan de la saison. 1 blessure évitée, 1 absence raccourcie.');
    // Le compte repart de zéro à la saison suivante.
    g.season++;
    expect(tallyParts(g, 'medical')).toEqual([]);
    expect(tallyOf(g)).toMatchObject({ season: 2, spared: 0 });
  });

  it('attribue aux préparateurs les points qui ne seraient pas tombés sans eux, et au négociateur ce qu’il fait économiser', () => {
    const g = fresh();
    addMember(g, 'physique', 5);
    for (const p of squadOf(g, 36)) Object.assign(p, { age: 19, pot: 90, focus: 'phy' });
    let coached = 0;
    const coachedIn = (r: typeof g.report): number => r?.gains.filter((x) => x.coach).length ?? 0;
    for (let i = 0; i < 12; i++) {
      // Un match de coupe joué en tête de journée ajoute ses points au bilan précédent : on les compte aussi.
      const prev = g.report;
      const before = coachedIn(prev);
      completeRound(g);
      if (prev && prev !== g.report) coached += coachedIn(prev) - before;
      coached += coachedIn(g.report);
      // Seule la note du préparateur lui est créditée.
      expect(g.report!.gains.filter((x) => x.coach).every((x) => x.stat === 'phy')).toBe(true);
    }
    expect(coached).toBeGreaterThan(0);
    expect(tallyOf(g).coached).toBe(coached);
    expect(tallyParts(g, 'entrainement')[0]).toMatch(/points? de progression gagnés? grâce aux préparateurs/);
    // Un achat sur le marché : le négociateur a fait baisser le prix, et le jeu le compte.
    addMember(g, 'negociateur', 5);
    g.round = 0;
    refreshMarket(g, makeRng(5));
    g.cash = 5000;
    expect(buyListing(g, 0)).toBe(true);
    expect(tallyOf(g).saved).toBeGreaterThan(0);
    expect(tallyParts(g, 'recrutement').join(' ')).toMatch(/économisés à l'achat/);
  });

  it('les traits de caractère changent vraiment quelque chose', () => {
    const g = fresh();
    const m = addMember(g, 'kine', 2);
    m.trait = 'pedagogue';
    expect(courseCostOf(m, 3)).toBeLessThan(courseCost(3));
    expect(courseRoundsOf(m, 3)).toBe(courseRounds(3) - 1);
    const cash = g.cash;
    expect(startCourse(g, m.id)).toBe(true);
    expect(g.cash).toBe(cash - courseCostOf(m, 3));
    expect(m.course!.left).toBe(courseRounds(3) - 1);
    delete m.course;
    m.trait = 'ambitieux';
    expect(maxCourses(m)).toBe(MAX_COURSES + 1);
    // Un meneur porte plus haut tout son service.
    const boss = addMember(g, 'medecin', 3, 4);
    const before = memberLevel(g, m);
    boss.trait = 'meneur';
    expect(memberLevel(g, m)).toBeGreaterThan(before);
    // Un modeste demande moins ; un gourmand obtient son augmentation à chaque saison.
    const rng = makeRng(2);
    const plain = makeMember(g, rng, 'osteo', 4);
    expect(fairWage({ ...plain, trait: 'modeste' })).toBeLessThan(fairWage(plain));
    boss.trait = 'gourmand';
    const wage = boss.wage;
    const notes = staffNewSeason(g);
    expect(boss.wage).toBeCloseTo(wage + GOURMAND_RAISE, 5);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/^Staff : .* obtient son augmentation/);
    // Les scouts : le globe-trotter rentre plus tôt, le polyglotte apprend plus vite, l'œil de lynx ne se trompe pas de pépite.
    const scout = addMember(g, 'chefscout', 3);
    expect(tripOf(g, 'br')).toBe(countryOf('br').trip);
    scout.trait = 'globetrotter';
    expect(tripOf(g, 'br')).toBe(countryOf('br').trip - 1);
    expect(startMission(g, 'br', null, 'pepites')).toBe(true);
    expect(g.scouting.missions[0].left).toBe(countryOf('br').trip - 1);
    const learnt = (trait: 'polyglotte' | undefined) => {
      const h = fresh();
      const s = addMember(h, 'chefscout', 3);
      s.trait = trait;
      s.knowledge!.it = 10;
      startMission(h, 'it', null, 'pepites');
      for (let i = 0; i < countryOf('it').trip; i++) completeRound(h);
      return s.knowledge!.it - 10;
    };
    // Le double, à l'arrondi près.
    expect(Math.abs(learnt('polyglotte') - 2 * learnt(undefined))).toBeLessThanOrEqual(1);
    const fooled = (trait: 'lynx' | undefined) => {
      const h = fresh();
      const s = addMember(h, 'chefscout', 3);
      s.trait = trait;
      s.knowledge!.es = 5;
      const r = makeRng(99);
      // Une fausse pépite : un potentiel surestimé de 8 points ou plus (une erreur ordinaire ne dépasse pas 7).
      return Array.from({ length: 200 }, () => scoutPlayer(h, r, 'es', null, 'espoirs')).filter((f) => (f.player.hidden ?? 0) >= 8).length;
    };
    expect(fooled(undefined)).toBeGreaterThan(10);
    expect(fooled('lynx')).toBe(0);
  });

  it('donne un trait à une partie des candidats, toujours un trait de leur métier', () => {
    const g = fresh();
    const seen = new Set<string>();
    for (let season = 1; season <= 6; season++) {
      g.season = season;
      g.staff.window = '';
      completeRound(g);
      for (const c of g.staff.candidates) {
        const t = c.member.trait;
        if (!t) continue;
        seen.add(t);
        expect(TRAIT_LABEL[t]).toBeTruthy();
        expect(t).not.toBe('ancien');
        if (t === 'meneur') expect(c.member.lead).toBeDefined();
        if (t === 'globetrotter' || t === 'lynx' || t === 'polyglotte') expect(c.member.knowledge).toBeDefined();
      }
      const withTrait = g.staff.candidates.filter((c) => c.member.trait).length;
      expect(withTrait).toBeGreaterThan(2);
      expect(withTrait).toBeLessThan(g.staff.candidates.length - 2);
    }
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it('un ancien du club qui prend sa retraite se propose pour le staff, et vaut plus que sa note', () => {
    const g = fresh();
    const striker = squadOf(g, 36).find((p) => p.pos === 'A')!;
    expect(legendCandidate(g, striker, LEGEND_APPS - 1)).toBeNull();
    expect(legendCandidate(g, striker, 70)).toMatch(/^Staff : .*, 70 matchs sous tes couleurs, raccroche les crampons et se propose comme entraîneur offensif/);
    const c = g.staff.candidates.find((x) => x.legend)!;
    expect(c.member).toMatchObject({ role: 'offensif', first: striker.first, last: striker.last, trait: 'ancien', skill: 3 });
    addMember(g, 'adjoint', 2, 2);
    g.buildings.entrainement = 2;
    expect(hire(g, c.member.id)).toBe(true);
    expect(staffLevel(g, 'offensif')).toBeGreaterThan(levelOfPower(3 * (1 + LEAD_BONUS * 2)));

    // En fin de saison : le défenseur de 34 ans, 64 matchs au club, raccroche et frappe à la porte.
    const h = fresh();
    h.board = { trust: 90 };
    const old = squadOf(h, 36).find((p) => p.pos === 'D')!;
    Object.assign(old, { age: 34, contract: 3 });
    h.legends.push({ id: old.id, name: `${old.first} ${old.last}`, goals: 2, apps: 64 });
    endSeason(h);
    expect(h.userClubId).toBe(36);
    expect(h.players.some((p) => p.id === old.id)).toBe(false);
    const back = h.staff.candidates.find((x) => x.legend)!;
    expect(back.member).toMatchObject({ role: 'defensif', first: old.first, last: old.last, age: 35, skill: 3, trait: 'ancien' });
    expect(h.inbox!.some((m) => /raccroche les crampons et se propose comme entraîneur défensif/.test(m.text))).toBe(true);
  });
});

describe('les prochaines étapes et la cérémonie de fin de saison', () => {
  const fresh = () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    g.cash = 1000;
    return g;
  };

  it('reconnaît les étapes franchies pendant un match', () => {
    const g = fresh();
    const p = squadOf(g, 36)[10];
    g.records = { bigWin: null, streak: 2, bestStreak: 2, unbeaten: 4, bestUnbeaten: 4, wins: 9, played: 24 };
    g.legends = [
      { id: p.id, name: 'Hugo Pradel', goals: 8, apps: 49 },
      { id: 999999, name: 'Vieux Buteur', goals: 9, apps: 80 },
    ];
    const before = snapshot(g);
    expect(featsSince(g, before)).toEqual([]);
    Object.assign(g.records, { streak: 3, bestStreak: 3, unbeaten: 5, bestUnbeaten: 5, wins: 10, played: 25 });
    Object.assign(g.legends[0], { goals: 10, apps: 50 });
    expect(featsSince(g, before)).toEqual([
      "3 victoires de suite : c'est ta meilleure série à la tête du club.",
      "5 matchs sans défaite : c'est ton record d'invincibilité.",
      '25e match à la tête du club (10 victoires).',
      '10e victoire avec le club.',
      '10e but de Hugo Pradel sous tes couleurs.',
      '50e match de Hugo Pradel sous tes couleurs.',
      "Hugo Pradel devient le meilleur buteur de l'histoire du club (10 buts).",
    ]);
  });

  it('fête une étape franchie après le match, jusqu’au match suivant', () => {
    const g = fresh();
    g.records.played = 9;
    expect(latestFeats(g)).toEqual([]);
    completeRound(g);
    expect(g.records.played).toBe(10);
    expect(latestFeats(g)).toContain(`10e match à la tête du club (${g.records.wins} victoire${g.records.wins > 1 ? 's' : ''}).`);
    expect(g.inbox!.some((m) => /^Étape franchie : 10e match à la tête du club/.test(m.text))).toBe(true);
    // Au match suivant, la fête est passée (sauf nouvelle étape).
    g.records.streak = 0;
    g.records.bestStreak = 9;
    g.records.bestUnbeaten = 99;
    g.legends = [];
    completeRound(g);
    expect(latestFeats(g)).toEqual([]);
  });

  it('propose les étapes les plus proches, quatre au plus et variées', () => {
    const g = fresh();
    expect(nextSteps(g)).toEqual([]);
    const [a] = squadOf(g, 36);
    g.records = { bigWin: null, streak: 2, bestStreak: 2, unbeaten: 2, bestUnbeaten: 2, wins: 5, played: 48 };
    g.legends = [{ id: a.id, name: `${a.first} ${a.last}`, goals: 23, apps: 20 }];
    addMember(g, 'chefscout', 3);
    startMission(g, 'br', null, 'pepites');
    g.scouting.missions[0].left = 2;
    expect(nextSteps(g)).toHaveLength(4);
    const steps = nextSteps(g, 20);
    const ids = steps.map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(['streak', `goals-${a.id}`, 'played', 'mission-1']));
    // Le record et le trophée « Sur la lancée » tomberaient au même match : une seule ligne.
    expect(ids).not.toContain('streak3');
    expect(steps.map((s) => s.near)).toEqual([...steps.map((s) => s.near)].sort((x, y) => x - y));
    for (const group of new Set(steps.map((s) => s.group))) expect(steps.filter((s) => s.group === group).length).toBeLessThanOrEqual(2);
    expect(steps.find((s) => s.id === 'streak')!.text).toBe('Une victoire de plus et tu bats ton record : 2 victoires de suite.');
    expect(steps.find((s) => s.id === `goals-${a.id}`)).toMatchObject({ playerId: a.id, text: `${a.first[0]}. ${a.last} à 2 buts de son 25e sous tes couleurs.` });
    expect(steps.find((s) => s.id === 'played')!.text).toBe('Ton 50e match à la tête du club dans 2 matchs.');
    // Le classement et le mercato entrent en jeu à partir de la 4e journée.
    g.round = 3;
    const later = nextSteps(g, 20).map((s) => s.id);
    expect(later).toContain('window-end');
    expect(later.some((id) => id === 'promo' || id === 'promo-lead')).toBe(true);
  });

  it('remet les prix de la saison : joueur, buteur, onze type, plus beau match, staff, chiffres', () => {
    const g = fresh();
    g.board = { trust: 90 };
    addMember(g, 'kine', 4);
    while (g.round < ROUNDS) completeRound(g);
    credit(g, 'spared', 2);
    const { awards, eleven, figures } = seasonAwards(g);
    const squad = squadOf(g, 36);
    const best = awards.find((a) => a.id === 'best')!;
    const bestPlayer = squad.find((p) => p.id === best.playerId)!;
    // Le joueur de la saison a la meilleure note moyenne parmi ceux qui ont assez joué.
    for (const p of squad) if ((p.rn ?? 0) >= (bestPlayer.rn ?? 0)) expect(seasonRating(p)!).toBeLessThanOrEqual(seasonRating(bestPlayer)!);
    const scorer = awards.find((a) => a.id === 'scorer')!;
    expect(squad.find((p) => p.id === scorer.playerId)!.goals).toBe(Math.max(...squad.map((p) => p.goals)));
    // (Deux blessures évitées comptées ici, plus celles que le kiné a vraiment évitées pendant la saison.)
    expect(awards.find((a) => a.id === 'staff')!.detail).toMatch(/^équipe médicale : \d+ blessures évitées$/);
    expect(awards.find((a) => a.id === 'staff')!.name).toMatch(/, kinésithérapeute$/);
    // Le onze type : onze joueurs différents, le gardien d'abord.
    expect(eleven).toHaveLength(11);
    expect(new Set(eleven.map((p) => p.playerId)).size).toBe(11);
    expect(eleven[0].pos).toBe('G');
    expect(squad.find((p) => p.id === eleven[0].playerId)!.pos).toBe('G');
    // Les chiffres recoupent le classement.
    const row = standings(g, 3).find((r) => r.clubId === 36)!;
    const plural = (n: number, one: string) => `${n} ${one}${n > 1 ? 's' : ''}`;
    expect(figures.find((f) => f.label === 'Championnat')!.value).toBe(`${plural(row.w, 'victoire')}, ${plural(row.d, 'nul')}, ${plural(row.l, 'défaite')}`);
    expect(figures.find((f) => f.label === 'Buts')!.value).toBe(`${row.gf} marqués, ${row.ga} encaissés`);
    const win = awards.find((a) => a.id === 'match');
    if (row.w > 0) expect(win!.name).toMatch(/^\d+-\d+ (contre|chez) /);
    // Le palmarès entre dans la boîte de réception et dans l'histoire du club.
    expect(awardsNote(g)).toMatch(/^Trophées de la saison 1 : joueur de la saison /);
    endSeason(g);
    expect(g.history.at(-1)!.best).toBe(best.name);
    expect(g.inbox!.some((m) => m.text.startsWith(`Trophées de la saison 1 : joueur de la saison ${best.name}`))).toBe(true);
  });
});

describe('la carte de la saison à partager', () => {
  it('dit le club, le verdict, la place, les chiffres et les héros de la saison', () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    g.board = { trust: 90 };
    while (g.round < ROUNDS) completeRound(g);
    const card = seasonCard(g);
    const club = g.clubs[36];
    const row = standings(g, 3).find((r) => r.clubId === 36)!;
    const pos = standings(g, 3).findIndex((r) => r.clubId === 36) + 1;
    expect(card.club).toMatchObject({ name: club.name, short: club.short, colors: club.colors });
    expect(card).toMatchObject({ season: 1, division: 'Division 4' });
    expect(['Champion !', 'Montée !', 'Maintien']).toContain(card.title);
    expect(card.place).toBe(`${pos === 1 ? '1er' : `${pos}e`} sur 10 · ${row.pts} point${row.pts > 1 ? 's' : ''}`);
    expect(card.figures.map((f) => f.label)).toEqual(['Bilan', 'Buts', 'Supporters', 'Valeur du club']);
    expect(card.figures[0].value).toBe(`${row.w} V · ${row.d} N · ${row.l} D`);
    expect(card.figures[1].value).toBe(`${row.gf} pour · ${row.ga} contre`);
    expect(card.heroes[0]).toMatchObject({ label: 'Joueur de la saison', name: seasonAwards(g).awards.find((a) => a.id === 'best')!.name });
    expect(new Set(card.heroes.map((h) => h.name)).size).toBe(card.heroes.length);
    expect(card.heroes.length).toBeLessThanOrEqual(3);
    if (card.outcome === 'champion') expect(card.honours[0]).toBe('Champion de Division 4');
    expect(seasonCardFile({ ...card, club: { ...card.club, name: 'Étoile Lac-Vermeil' } })).toBe('coach-express-etoile-lac-vermeil-saison-1.png');
    expect(seasonCardText(card)).toMatch(new RegExp(`^${club.name}, saison 1 : (champion|montée|maintien) en Division 4 \\(`));
  });

  it('compte une Coupe gagnée et un joueur élu dans la division parmi les trophées', () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    g.board = { trust: 90 };
    while (g.round < ROUNDS) completeRound(g);
    g.cupWins.push(1);
    const hero = squadOf(g, 36).find((p) => p.pos === 'M')!;
    Object.assign(hero, { rn: 18, rsum: 18 * 9.6 });
    const card = seasonCard(g);
    expect(card.honours).toContain('Vainqueur de la Coupe');
    expect(card.honours).toContain(`${hero.first} ${hero.last}, joueur de la saison de la division`);
  });
});

describe('le dévoilement de la première saison', () => {
  const fresh = () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    return g;
  };

  it('ouvre d’abord le match, l’équipe, le classement et le calendrier, puis une partie à chaque match', () => {
    const g = fresh();
    expect(allOpen(g)).toBe(false);
    for (const s of ['club', 'squad', 'table', 'fixtures']) expect(screenOpen(g, s)).toBe(true);
    for (const s of ['market', 'manage', 'trophy']) expect(screenOpen(g, s)).toBe(false);
    expect(subOpen(g, 'squad', 'compo')).toBe(true);
    expect(subOpen(g, 'squad', 'progression')).toBe(false);
    expect(subOpen(g, 'market', 'offre')).toBe(true);
    expect(justOpened(g)).toEqual([]);
    expect(nextOpening(g)).toMatchObject({ in: 1 });
    expect(nextOpening(g)!.features.map((f) => f.key)).toEqual(['market', 'manage']);
    // Chaque partie s'ouvre au match prévu, jamais avant.
    for (let played = 1; played <= ALL_OPEN; played++) {
      g.records.played = played;
      for (const f of FEATURES) expect(isOpen(g, f.key)).toBe(played >= f.at);
      expect(justOpened(g).map((f) => f.key)).toEqual(FEATURES.filter((f) => f.at === played).map((f) => f.key));
    }
    expect(allOpen(g)).toBe(true);
    expect(nextOpening(g)).toBeNull();
    expect(subOpen(g, 'manage', 'sponsors')).toBe(true);
  });

  it('annonce chaque ouverture après le match, dans la boîte de réception', () => {
    const g = fresh();
    completeRound(g);
    expect(g.records.played).toBe(1);
    expect(openingNote(g)).toBe('Nouveau dans ton club : le marché, la gestion du club.');
    expect(g.inbox!.some((m) => m.text === 'Nouveau dans ton club : le marché, la gestion du club.')).toBe(true);
    if (g.rewards) applyReward(g, 0);
    if (g.story) answerStory(g, 'a');
    completeRound(g);
    expect(g.inbox!.some((m) => m.text === 'Nouveau dans ton club : la progression des joueurs, le staff et les bâtiments.')).toBe(true);
  });

  it('s’ouvre en entier d’un coup, dès la deuxième saison, et pour une partie déjà commencée', () => {
    const g = fresh();
    openAll(g);
    expect(allOpen(g)).toBe(true);
    expect(justOpened(g)).toEqual([]);
    expect(screenOpen(g, 'market')).toBe(true);
    const h = fresh();
    h.season = 2;
    expect(allOpen(h)).toBe(true);
    expect(openingNote(h)).toBeNull();
    // Une sauvegarde d'avant le dévoilement garde tous ses écrans, même en début de première saison.
    const old = structuredClone(fresh()) as unknown as Record<string, unknown>;
    delete old.unlockAll;
    const back = readSaveFile(JSON.stringify({ state: { game: old }, version: 15 })).game;
    expect(back.unlockAll).toBe(true);
    expect(screenOpen(back, 'manage')).toBe(true);
    // Une carrière neuve, elle, se dévoile.
    expect(fresh().unlockAll).toBeUndefined();
  });
});

describe('le rachat du club et sa valeur', () => {
  const fresh = () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    return g;
  };
  /** Une partie où un repreneur se présente cette saison (on cherche une saison où le sort le veut). */
  const withBid = () => {
    const g = fresh();
    g.board = { trust: 70 };
    for (let season = 2; season < 60; season++) {
      g.season = season;
      if (takeoverBid(g)) return g;
    }
    throw new Error('aucun repreneur en 60 saisons');
  };

  it('donne au club une valeur faite de son effectif, de ses installations, de son renom et de sa caisse', () => {
    const g = fresh();
    const v = clubValue(g);
    expect(v.total).toBe(v.assets + v.squad + v.cash + v.brand);
    expect(v.assets).toBe(0);
    expect(v.squad).toBeGreaterThan(0);
    expect(v.cash).toBe(Math.round(g.cash));
    expect(valueGain(g)).toBe(0);
    // Un bâtiment amélioré, des supporters en plus, de l'argent en caisse : la valeur monte d'autant.
    g.cash += 100;
    expect(clubValue(g).total).toBe(v.total + 100);
    expect(valueGain(g)).toBe(100);
    g.buildings.stade = 2;
    expect(clubValue(g).assets).toBe(upgradeCost(1));
    g.fans += 20;
    expect(clubValue(g).brand).toBeGreaterThan(v.brand);
    // Un emprunt pèse sur la valeur.
    const before = clubValue(g).total;
    g.loan = { amount: 40, total: 44, perRound: 2, left: 10 };
    expect(clubValue(g).total).toBe(before - 20);
    markValue(g);
    expect(valueGain(g)).toBe(0);
  });

  it('ne voit pas de repreneur la première saison, et plus souvent quand la caisse est basse ou après une montée', () => {
    const g = fresh();
    expect(takeoverChance(g)).toBe(0);
    g.season = 3;
    const calm = takeoverChance(g);
    expect(calm).toBeCloseTo(0.2, 5);
    g.cash = 0;
    expect(takeoverChance(g)).toBeGreaterThan(calm);
    g.cash = 500;
    g.history.push({ season: 2, division: 3, position: 1, points: 40, outcome: 'champion' });
    expect(takeoverChance(g)).toBeGreaterThan(calm);
    // Un propriétaire tout juste arrivé est tranquille trois saisons.
    g.owner = { kind: 'mecene', name: 'Hélène Vasseur', since: 2 };
    expect(takeoverChance(g)).toBe(0);
    g.season = 5;
    expect(takeoverChance(g)).toBeGreaterThan(0);
    // Sur beaucoup de saisons, un repreneur se présente à peu près une fois sur cinq.
    const h = fresh();
    h.cash = 500;
    let bids = 0;
    for (let season = 2; season < 202; season++) {
      h.season = season;
      if (takeoverBid(h)) bids++;
    }
    expect(bids).toBeGreaterThan(20);
    expect(bids).toBeLessThan(65);
  });

  it('présente l’offre après la 13e journée, et la direction écoute d’autant plus l’entraîneur qu’elle lui fait confiance', () => {
    const g = withBid();
    const story = takeoverStory(g)!;
    expect(story).toMatchObject({ id: 'takeover', title: 'Offre de rachat du club', amount: g.takeover!.cash });
    expect(story.c).toBeDefined();
    expect(TAKEOVER_ROUND).toBe(12);
    // L'avis pèse de 15 points sans confiance à 45 points avec une confiance totale.
    expect(takeoverOdds(0, 'a')).toBeCloseTo(0.65, 5);
    expect(takeoverOdds(100, 'a')).toBeCloseTo(0.95, 5);
    expect(takeoverOdds(100, 'b')).toBeCloseTo(0.05, 5);
    expect(takeoverOdds(80, 'c')).toBe(0.5);
  });

  it('un rachat apporte de l’argent, un propriétaire et ses exigences', () => {
    // On rejoue la décision à plusieurs journées jusqu'à voir un rachat accepté et un rachat repoussé.
    let sold: Game | null = null;
    let kept: Game | null = null;
    for (let round = 0; round < 40 && !(sold && kept); round++) {
      const g = withBid();
      g.round = round;
      takeoverStory(g);
      const bid = g.takeover!;
      const cash = g.cash;
      const note = settleTakeover(g, 'a')!;
      expect(g.takeover).toBeUndefined();
      if (g.owner) {
        sold = g;
        expect(g.owner).toMatchObject({ kind: bid.kind, name: bid.name, since: g.season });
        expect(g.cash).toBe(cash + bid.cash);
        expect(g.board!.trust).toBe(75);
        expect(note).toMatch(/^Rachat du club : .* devient propriétaire et injecte /);
        expect(ownerName(g)).toBe(bid.name);
        expect(fireBelowOf(g)).toBe(OWNER[bid.kind].fireBelow);
        expect(ultimatumOf(g)).toBe(OWNER[bid.kind].ultimatum);
        expect(ambitionOf(g)).toBe(OWNER[bid.kind].ambition);
      } else {
        kept = g;
        expect(g.cash).toBe(cash);
        expect(note).toMatch(/^Rachat du club : la direction repousse l'offre de /);
        expect(ownerName(g)).toBe('Les sociétaires du club');
        expect(fireBelowOf(g)).toBe(25);
      }
    }
    expect(sold).not.toBeNull();
    expect(kept).not.toBeNull();
  });

  it('un magnat licencie vite et vise plus haut ; un fonds juge les comptes ; changer de club remet tout à zéro', () => {
    const g = fresh();
    const target = makeObjectives(g).find((o) => o.id === 'league')!.target;
    g.owner = { kind: 'magnat', name: 'Viktor Arkadine', since: 1 };
    expect(makeObjectives(g).find((o) => o.id === 'league')!.target).toBeLessThanOrEqual(Math.max(1, target));
    if (target > 3) expect(makeObjectives(g).find((o) => o.id === 'league')!.target).toBeLessThan(target);
    // À 35 de confiance : gardé par les sociétaires, remercié par le magnat.
    g.board = { trust: 35 };
    g.objectives = [];
    expect(boardVerdict(g, 'maintenu').fired).toBe(true);
    delete g.owner;
    expect(boardVerdict(g, 'maintenu').fired).toBe(false);
    // Le fonds : la caisse doit avoir grossi depuis le début de la saison.
    g.owner = { kind: 'fonds', name: 'Altitude Capital', since: 1 };
    markValue(g);
    g.cash += 10;
    expect(accountsDelta(g)).toBe(5);
    g.cash -= 30;
    expect(accountsDelta(g)).toBe(-8);
    expect(boardVerdict(g, 'maintenu').trust).toBe(35 - 8);
    switchClub(g, 5);
    expect(g.owner).toBeUndefined();
    expect(accountsDelta(g)).toBe(0);
  });

  it('en jeu : l’offre arrive comme une histoire après la 13e journée, et la réponse la règle', () => {
    const g = withBid();
    g.round = 0;
    g.fixtures = g.fixtures.map((div) => div.map((f) => ({ ...f, hg: null, ag: null })));
    while (g.round <= TAKEOVER_ROUND) {
      if (g.story && g.story.id !== 'takeover') answerStory(g, 'a');
      if (g.rewards) applyReward(g, 0);
      completeRound(g);
    }
    expect(g.story).toMatchObject({ id: 'takeover' });
    expect(g.takeover).toBeDefined();
    expect(answerStory(g, 'c')).toBe(true);
    expect(g.story).toBeNull();
    expect(g.takeover).toBeUndefined();
    expect(g.inbox!.some((m) => m.text.startsWith('Rachat du club : '))).toBe(true);
  });
});

describe('les sponsors', () => {
  const fresh = () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    return g;
  };

  it('commence avec le sponsor local au montant de toujours, et trois offres pour le maillot', () => {
    const g = fresh();
    const local = dealOf(g, 'maillot')!;
    expect(local).toMatchObject({ name: 'Sponsor local', open: true, clauses: [], perRound: Math.round(sponsorStandard(g)) });
    expect(sponsorIncome(g)).toBe(local.perRound);
    const offers = offersFor(g, 'maillot');
    expect(offers.map((o) => o.profile)).toEqual(['sur', 'equilibre', 'ambitieux']);
    expect(offers.map((o) => o.clauses.length)).toEqual([0, 1, 2]);
    expect(new Set(offers.map((o) => o.name)).size).toBe(3);
    const [safe, mid, bold] = offers;
    // Moins de fixe, plus de primes : l'offre ambitieuse rapporte moins à coup sûr, et bien plus si tout réussit.
    expect(safe.perRound).toBeGreaterThan(mid.perRound);
    expect(mid.perRound).toBeGreaterThan(bold.perRound);
    expect(fixedSeason(bold) + bonusTotal(bold)).toBeGreaterThan(fixedSeason(safe) * 1.2);
    for (const o of offers) {
      expect(o.seasons).toBeGreaterThanOrEqual(1);
      expect(o.seasons).toBeLessThanOrEqual(3);
      for (const c of o.clauses) expect(clauseText(c).length).toBeGreaterThan(5);
    }
    expect(awaiting(g, 'maillot')).toBe(true);
    expect(sponsorsWaiting(g)).toBe(true);
    // En Division 4, avec un stade de niveau 1 : ni équipementier, ni nom du stade.
    expect(slotOpen(g, 'equipementier')).toBe(false);
    expect(slotOpen(g, 'stade')).toBe(false);
    expect(offersFor(g, 'equipementier')).toEqual([]);
  });

  it('signe une offre : elle remplace le sponsor local, et les autres offres de l’emplacement s’en vont', () => {
    const g = fresh();
    const bold = offersFor(g, 'maillot')[2];
    expect(signSponsor(g, bold.id)).toBe(true);
    expect(dealOf(g, 'maillot')).toMatchObject({ name: bold.name, perRound: bold.perRound, seasons: bold.seasons });
    expect(dealOf(g, 'maillot')!.open).toBeUndefined();
    expect(sponsorIncome(g)).toBe(bold.perRound);
    expect(offersFor(g, 'maillot')).toEqual([]);
    expect(awaiting(g, 'maillot')).toBe(false);
    expect(signSponsor(g, bold.id)).toBe(false);
    // Un contrat ferme n'attire plus d'offres ; la somme fixe tombe à chaque journée.
    expect(refreshSponsors(g)).toBe(false);
    completeRound(g);
    expect(g.report!.sponsor).toBe(bold.perRound);
  });

  it('se négocie une fois par offre : il monte de 8 %, ne bouge pas, ou se retire (jamais la dernière offre)', () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const g = createWorld(seed);
      startCareer(g, 36);
      for (const o of [...offersFor(g, 'maillot')]) {
        const before = { perRound: o.perRound, bonus: bonusTotal(o), left: offersFor(g, 'maillot').length };
        const res = negotiateSponsor(g, o.id)!;
        seen.add(res);
        if (res === 'better') {
          expect(o.perRound).toBeCloseTo(before.perRound * HAGGLE_GAIN, 1);
          expect(bonusTotal(o)).toBeGreaterThanOrEqual(before.bonus);
        } else if (res === 'same') expect(o.perRound).toBe(before.perRound);
        else expect(offersFor(g, 'maillot')).toHaveLength(before.left - 1);
        if (res !== 'gone') expect(negotiateSponsor(g, o.id)).toBeNull();
      }
      expect(offersFor(g, 'maillot').length).toBeGreaterThanOrEqual(1);
    }
    expect([...seen].sort()).toEqual(['better', 'gone', 'same']);
  });

  it('ouvre l’équipementier en Division 3 et le nom du stade au niveau 3, pour un dixième du maillot chacun', () => {
    const g = fresh();
    g.clubs[36].division = 2;
    g.buildings.stade = 3;
    expect(refreshSponsors(g)).toBe(true);
    expect(offersFor(g, 'equipementier')).toHaveLength(3);
    expect(offersFor(g, 'stade').every((o) => o.name.startsWith('Stade '))).toBe(true);
    expect(slotStandard(g, 'equipementier')).toBeCloseTo(slotStandard(g, 'maillot') * 0.1, 5);
    // Les supporters font monter ou baisser ce que proposent les sponsors.
    const calm = slotStandard(g, 'maillot');
    g.fans = 95;
    expect(slotStandard(g, 'maillot')).toBeGreaterThan(calm * 1.05);
    // Un deuxième appel n'ajoute rien : les offres sont déjà là.
    expect(refreshSponsors(g)).toBe(false);
    const before = sponsorIncome(g);
    signSponsor(g, offersFor(g, 'equipementier')[0].id);
    expect(sponsorIncome(g)).toBeGreaterThan(before);
  });

  it('verse les primes en fin de saison, puis laisse la place au sponsor local quand le contrat s’achève', () => {
    const g = fresh();
    g.fans = 50;
    g.sponsors!.deals.maillot = {
      slot: 'maillot', name: 'Meubles Castelroc', perRound: 5, seasons: 2,
      clauses: [{ kind: 'supporters', target: 40, bonus: 30 }, { kind: 'buts', target: 999, bonus: 50 }],
    };
    expect(clauseState(g, g.sponsors!.deals.maillot.clauses[0])).toMatchObject({ now: 50, met: true });
    const cash = g.cash;
    const first = settleSponsors(g);
    expect(g.cash).toBe(cash + 30);
    expect(first).toEqual([
      'Sponsors : Meubles Castelroc verse 30 k€ de prime (finir la saison avec 40 de supporters ou plus).',
      'Sponsors : pas de prime de Meubles Castelroc pour « marquer 999 buts en championnat ».',
    ]);
    expect(dealOf(g, 'maillot')!.seasons).toBe(1);
    expect(offersFor(g, 'maillot')).toEqual([]);
    // Dernière saison du contrat : la prime tombe encore, puis il s'arrête.
    const last = settleSponsors(g);
    expect(g.cash).toBe(cash + 60);
    expect(last.some((n) => /le contrat de Meubles Castelroc \(sponsor maillot\) est arrivé à son terme/.test(n))).toBe(true);
    expect(dealOf(g, 'maillot')).toBeUndefined();
    expect(sponsorIncome(g)).toBeCloseTo(sponsorStandard(g) * LOCAL_SHARE, 1);
    expect(refreshSponsors(g)).toBe(true);
    expect(offersFor(g, 'maillot')).toHaveLength(3);
  });

  it('suit le club sur une saison entière, puis reste à l’ancien club si l’entraîneur en change', () => {
    const g = fresh();
    g.board = { trust: 90 };
    autoSign(g);
    const deal = dealOf(g, 'maillot')!;
    expect(deal.clauses).toHaveLength(1);
    while (g.round < ROUNDS) completeRound(g);
    const seasons = deal.seasons;
    endSeason(g);
    expect(g.inbox!.some((m) => m.text.startsWith(`Sponsors : `) && m.text.includes(deal.name))).toBe(true);
    // Le contrat a perdu une saison ; s'il s'est achevé, de nouvelles offres attendent.
    if (seasons > 1) expect(dealOf(g, 'maillot')!.seasons).toBe(seasons - 1);
    else expect(offersFor(g, 'maillot')).toHaveLength(3);
    switchClub(g, 5);
    expect(g.sponsors).toBeUndefined();
    expect(sponsorIncome(g)).toBe(Math.round(sponsorStandard(g)));
  });

  it('signale une prime toute proche dans les prochaines étapes', () => {
    const g = fresh();
    for (let i = 0; i < 4; i++) completeRound(g);
    const gf = standings(g, 3).find((r) => r.clubId === 36)!.gf;
    g.sponsors!.deals.maillot = { slot: 'maillot', name: 'Kervo', perRound: 5, seasons: 1, clauses: [{ kind: 'buts', target: gf + 2, bonus: 40 }] };
    const step = nextSteps(g, 20).find((s) => s.id === 'sponsor-maillot-buts')!;
    expect(step.text).toBe('Encore 2 buts pour la prime de Kervo (+40 k€).');
  });

  it('donne à une ancienne sauvegarde le sponsor de toujours, sans engagement, et les premières offres', () => {
    const g = fresh();
    completeRound(g);
    const old = structuredClone(g) as unknown as Record<string, unknown>;
    delete old.sponsors;
    const back = readSaveFile(JSON.stringify({ state: { game: old }, version: 14 })).game;
    expect(dealOf(back, 'maillot')).toMatchObject({ open: true, perRound: Math.round(sponsorStandard(back)) });
    expect(offersFor(back, 'maillot')).toHaveLength(3);
    expect(back.version).toBe(SAVE_VERSION);
    completeRound(back);
  });
});

describe('la jauge de progression', () => {
  const fresh = () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    return g;
  };
  /** Un joueur du club réglé pour le test : âge, niveau (par ses notes) et potentiel. */
  const player = (g: Game, age: number, level: number, pot: number): Player => {
    const p = squadOf(g, 36).find((x) => x.pos === 'M')!;
    Object.assign(p, { age, att: level, def: level, phy: level, men: level, pot });
    for (const k of ['prog', 'progCoach', 'streak', 'focus'] as const) delete p[k];
    return p;
  };
  const total = (p: Player): number => p.att + p.def + p.phy + p.men;

  it('se remplit à l’entraînement, davantage en match, et donne un point quand elle est pleine', () => {
    const g = fresh();
    const p = player(g, 25, 60, 70);
    const rest = gaugeGain(g, p, false, 0).own;
    const game = gaugeGain(g, p, true, 1).own;
    // Une journée pleine se partage entre l'entraînement et le match ; pour un joueur ordinaire, elle vaut en moyenne
    // exactement l'ancienne chance de progresser.
    expect(rest).toBeCloseTo(baseRate(p) * trainingBoost(g) * TRAIN_SHARE, 5);
    expect(game).toBeCloseTo(baseRate(p) * trainingBoost(g) * (TRAIN_SHARE + MATCH_SHARE), 5);
    expect(game).toBeCloseTo(GAUGE * progressChance(p, true, trainingBoost(g)), 5);
    // La jauge avance sans rien donner, puis déborde : un point, et le surplus est gardé.
    expect(progressAfterRound(g, new Set([p.id]), new Map(), makeRng(1)).filter((x) => x.playerId === p.id)).toEqual([]);
    expect(p.prog).toBeCloseTo(game, 1);
    p.prog = 99;
    const before = total(p);
    const gains = progressAfterRound(g, new Set([p.id]), new Map(), makeRng(1)).filter((x) => x.playerId === p.id);
    expect(gains).toHaveLength(1);
    expect(total(p)).toBe(before + 1);
    expect(p.prog).toBeCloseTo(99 + game - GAUGE, 1);
  });

  it('un jeune à potentiel qui enchaîne les matchs progresse bien plus vite ; un match manqué casse la série', () => {
    const g = fresh();
    const p = player(g, 19, 55, 75);
    expect(youthBoost(p, 1)).toBeCloseTo(1.25, 5);
    expect(youthBoost(p, STREAK_FULL)).toBeCloseTo(1.5 * 1.25, 5);
    expect(youthBoost(p, 30)).toBe(youthBoost(p, STREAK_FULL));
    // Ni un joueur de 24 ans, ni un jeune déjà près de son potentiel n'ont cet élan.
    expect(youthBoost({ ...p, age: 24 }, STREAK_FULL)).toBe(1);
    expect(youthBoost({ ...p, pot: 57 }, STREAK_FULL)).toBe(1);
    // La série se compte match après match, et retombe à zéro au premier match manqué.
    progressAfterRound(g, new Set([p.id]), new Map(), makeRng(1));
    progressAfterRound(g, new Set([p.id]), new Map(), makeRng(1));
    expect(p.streak).toBe(2);
    progressAfterRound(g, new Set(), new Map(), makeRng(1));
    expect(p.streak).toBeUndefined();
    // Sur une saison : le jeune titulaire gagne bien plus de points que le même jeune resté sur le banc.
    const season = (plays: boolean): number => {
      const h = fresh();
      const q = player(h, 19, 55, 85);
      const start = total(q);
      for (let i = 0; i < 18; i++) progressAfterRound(h, new Set(plays ? [q.id] : []), new Map(), makeRng(i));
      return total(q) - start;
    };
    const regular = season(true);
    const bench = season(false);
    expect(regular).toBeGreaterThanOrEqual(8);
    expect(bench).toBeLessThanOrEqual(3);
    expect(regular).toBeGreaterThanOrEqual(bench * 3);
  });

  it('compte la note du match, et s’arrête au potentiel ou après 28 ans', () => {
    const g = fresh();
    const p = player(g, 25, 60, 70);
    expect(ratingBonus(8.5)).toBeGreaterThan(0);
    expect(ratingBonus(5)).toBeLessThan(0);
    expect(ratingBonus(undefined)).toBe(0);
    expect(gaugeGain(g, p, true, 1, 9).own).toBeGreaterThan(gaugeGain(g, p, true, 1, 5).own);
    // Un mauvais match ne fait jamais reculer la jauge.
    expect(gaugeGain(g, p, true, 1, 3).own).toBeGreaterThanOrEqual(gaugeGain(g, p, false, 0).own);
    expect(stuck(p)).toBeNull();
    expect(nextPointIn(g, p)).toBeGreaterThan(1);
    p.prog = 99;
    expect(nextPointIn(g, p)).toBe(1);
    expect(nextSteps(g, 20).map((s) => s.id)).toContain(`point-${p.id}`);
    const old = player(g, 29, 60, 70);
    expect(stuck(old)).toBe('age');
    expect(gaugeGain(g, old, true, 1).own).toBe(0);
    expect(nextPointIn(g, old)).toBeNull();
    const done = player(g, 22, 70, 70);
    expect(stuck(done)).toBe('pot');
    done.prog = 99;
    expect(progressAfterRound(g, new Set([done.id]), new Map(), makeRng(1)).filter((x) => x.playerId === done.id)).toEqual([]);
    expect(done.prog).toBe(99);
  });

  it('la charge du programme se paie : plus de progrès, plus de blessures et de fatigue', () => {
    const g = fresh();
    const p = player(g, 25, 60, 70);
    const normal = { gauge: gaugeGain(g, p, false, 0).own, risk: careInMatch(g).risk, drain: kineDrain(g) };
    expect(createUserMatch(g)!.match.teams.every((t) => t.drain === undefined)).toBe(true);
    // Une séance de physique à la place d'un jeu collectif : charge 4, l'ancien « intense ».
    expect(setSession(g, 2, 'physique')).toBe(true);
    expect(gaugeGain(g, p, false, 0).own).toBeCloseTo(normal.gauge * factorsAt(4).gauge, 5);
    expect(careInMatch(g).risk).toBeGreaterThan(normal.risk);
    expect(kineDrain(g)).toBeGreaterThan(normal.drain);
    const um = createUserMatch(g)!;
    expect(um.match.teams[um.uf.side].drain).toBeCloseTo(factorsAt(4).drain, 5);
    expect(um.match.teams[um.uf.side === 0 ? 1 : 0].drain).toBeUndefined();
    // Un repos : charge 2, l'ancien « léger ».
    setSession(g, 2, 'repos');
    expect(gaugeGain(g, p, false, 0).own).toBeLessThan(normal.gauge);
    expect(careInMatch(g).risk).toBeLessThan(normal.risk);
    // Le match, lui, compte autant quelle que soit la charge.
    expect(gaugeGain(g, p, true, 1).own - gaugeGain(g, p, false, 0).own).toBeCloseTo(baseRate(p) * trainingBoost(g) * MATCH_SHARE, 5);
    setSession(g, 2, 'collectif');
    expect(gaugeGain(g, p, false, 0).own).toBeCloseTo(normal.gauge, 5);
  });

  it('un match de coupe fait progresser ceux qui l’ont joué, et un transfert remet la jauge à zéro', () => {
    const g = fresh();
    const p = player(g, 20, 55, 80);
    const other = squadOf(g, 36).find((x) => x.id !== p.id)!;
    Object.assign(other, { age: 20, pot: 90 });
    delete other.prog;
    progressAfterCup(g, [p.id], new Map(), makeRng(1));
    expect(p.prog).toBeGreaterThan(0);
    expect(p.streak).toBe(1);
    expect(other.prog).toBeUndefined();
    const gone = strip({ ...p, progCoach: 3 });
    expect(gone.prog).toBeUndefined();
    expect(gone.progCoach).toBeUndefined();
    expect(gone.streak).toBeUndefined();
  });

  it('une saison jouée remplit des jauges et donne des points, visibles dans le bilan de la journée', () => {
    const g = fresh();
    let gains = 0;
    for (let i = 0; i < 10; i++) {
      completeRound(g);
      gains += g.report!.gains.length;
    }
    const squad = squadOf(g, 36);
    expect(gains).toBeGreaterThan(5);
    expect(squad.some((p) => (p.prog ?? 0) > 0)).toBe(true);
    expect(squad.every((p) => (p.prog ?? 0) < GAUGE)).toBe(true);
    expect(squad.some((p) => (p.streak ?? 0) >= 5)).toBe(true);
  });
});

describe('les prix de la division', () => {
  const season = () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    g.board = { trust: 90 };
    while (g.round < ROUNDS) completeRound(g);
    return g;
  };

  it('met en concurrence tous les clubs de la division, et compose un onze type en 4-4-2', () => {
    const g = season();
    const { division, awards, eleven } = divisionAwards(g);
    expect(division).toBe(3);
    const inDiv = g.players.filter((p) => g.clubs[p.clubId].division === 3);
    const best = awards.find((a) => a.id === 'best')!;
    const bestPlayer = inDiv.find((p) => p.id === best.playerId)!;
    // Personne, dans toute la division, n'a une meilleure note en ayant autant joué.
    for (const p of inDiv) if ((p.rn ?? 0) >= (bestPlayer.rn ?? 0)) expect(seasonRating(p)!).toBeLessThanOrEqual(seasonRating(bestPlayer)!);
    const scorer = awards.find((a) => a.id === 'scorer')!;
    expect(inDiv.find((p) => p.id === scorer.playerId)!.goals).toBe(Math.max(...inDiv.map((p) => p.goals)));
    for (const a of awards) expect(a.mine).toBe(a.clubId === 36);
    expect(eleven.map((p) => p.pos)).toEqual(['G', 'D', 'D', 'D', 'D', 'M', 'M', 'M', 'M', 'A', 'A']);
    expect(new Set(eleven.map((p) => p.playerId)).size).toBe(11);
    // Plusieurs clubs sont représentés : ce n'est pas le onze d'un seul.
    expect(new Set(eleven.map((p) => p.clubId)).size).toBeGreaterThan(1);
  });

  it('récompense les joueurs du club qui sont élus : moral, supporters, trophées, histoire du club', () => {
    const g = season();
    // On fait de deux joueurs du club, un attaquant et un gardien, les meilleurs de la division, et de loin.
    const squad = squadOf(g, 36);
    const star = squad.find((p) => p.pos === 'A')!;
    const keeper = squad.find((p) => p.pos === 'G')!;
    const back = squad.find((p) => p.pos === 'D')!;
    Object.assign(star, { rn: 18, rsum: 18 * 9.5, goals: 40, morale: 50 });
    Object.assign(keeper, { rn: 18, rsum: 18 * 9, morale: 50 });
    Object.assign(back, { rn: 18, rsum: 18 * 9, morale: 95 });
    g.fans = 50;
    const { awards, eleven } = divisionAwards(g);
    expect(awards.find((a) => a.id === 'best')).toMatchObject({ playerId: star.id, mine: true });
    expect(awards.find((a) => a.id === 'scorer')).toMatchObject({ playerId: star.id, mine: true });
    expect(eleven.filter((p) => p.mine).map((p) => p.playerId).sort()).toEqual([star.id, keeper.id, back.id].sort());
    const res = settleDivisionAwards(g);
    expect(res).toMatchObject({ divisionBest: `${star.first} ${star.last}`, inEleven: 3 });
    expect(res.note).toMatch(/^Prix de la Division 4 : joueur de la saison .* \(ton club\) ; .* ; 3 de tes joueurs dans le onze type \(/);
    // Élu et dans le onze : les deux coups de moral s'ajoutent ; le moral ne dépasse jamais 100.
    expect(star.morale).toBe(50 + BEST_MORALE + ELEVEN_MORALE);
    expect(keeper.morale).toBe(50 + ELEVEN_MORALE);
    expect(back.morale).toBe(100);
    expect(g.fans).toBe(50 + 3 + 3);
    expect(g.badges).toEqual(expect.arrayContaining(['mvp', 'eleven3']));
    // En fin de saison, tout cela entre dans la boîte de réception et dans l'histoire du club.
    const h = season();
    const hero = squadOf(h, 36).find((p) => p.pos === 'M')!;
    Object.assign(hero, { rn: 18, rsum: 18 * 9.5 });
    endSeason(h);
    expect(h.history.at(-1)).toMatchObject({ divisionBest: `${hero.first} ${hero.last}` });
    expect(h.history.at(-1)!.inEleven).toBeGreaterThanOrEqual(1);
    expect(h.inbox!.some((m) => m.text.startsWith('Prix de la Division 4 : joueur de la saison '))).toBe(true);
    expect(h.badges).toContain('mvp');
  });

  it('ne donne rien à un club dont aucun joueur n’est retenu', () => {
    const g = season();
    for (const p of squadOf(g, 36)) Object.assign(p, { rn: 18, rsum: 18 * 3, goals: 0 });
    g.fans = 50;
    const badges = [...g.badges];
    const res = settleDivisionAwards(g);
    expect(res.inEleven).toBe(0);
    expect(res.divisionBest).toBeUndefined();
    expect(res.note).toMatch(/aucun de tes joueurs dans le onze type\.$/);
    expect(g.fans).toBe(50);
    expect(g.badges).toEqual(badges);
  });
});

describe('fichier de sauvegarde', () => {
  const played = () => {
    const g = createWorld(31);
    startCareer(g, 34);
    completeRound(g);
    completeRound(g);
    return g;
  };

  it("se relit à l'identique après un export", () => {
    const g = played();
    const text = JSON.stringify(toSaveFile({ game: g, sound: false }));
    const back = readSaveFile(text);
    expect(back.game).toEqual(g);
    expect(back.sound).toBe(false);
    expect(back.version).toBe(SAVE_VERSION);
  });

  it('accepte le contenu brut du stockage du navigateur', () => {
    const g = played();
    expect(readSaveFile(JSON.stringify({ state: { game: g, sound: true }, version: SAVE_VERSION })).game).toEqual(g);
  });

  it('met à niveau une sauvegarde de la première version', () => {
    const g = played() as unknown as Record<string, unknown>;
    const later = ['cash', 'buildings', 'market', 'youth', 'offer', 'report', 'notice', 'rivalId', 'fans', 'rewards', 'story',
      'nextBoost', 'legends', 'records', 'badges', 'cup', 'cupWins', 'staff'];
    for (const k of later) delete g[k];
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 1 }));
    expect(back.game.cash).toBe(START_CASH);
    expect(back.game.staff.members).toEqual([]);
    expect(back.game.staff.candidates.length).toBeGreaterThan(0);
    expect(back.game.cup.rounds).toEqual([]);
    expect(back.game.clubs[back.game.rivalId].division).toBe(back.game.clubs[34].division);
    // La partie reprise se joue normalement.
    completeRound(back.game);
    expect(back.game.round).toBe(3);
  });

  it("ajoute le centre médical à une sauvegarde d'avant", () => {
    const g = played();
    delete (g.buildings as Partial<typeof g.buildings>).medical;
    delete g.careUsed;
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 6 }));
    expect(back.game.buildings.medical).toBe(1);
    expect(back.game.version).toBe(SAVE_VERSION);
    completeRound(back.game);
  });

  it("ajoute le scout à une sauvegarde d'avant", () => {
    const g = played() as unknown as Record<string, unknown>;
    delete g.scouting;
    g.staff = { adjoint: 1, recruteur: 0, kine: 2 };
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 7 }));
    // Pas de scout ; l'adjoint reste adjoint, le kiné de niveau 2 devient une équipe médicale complète.
    expect(scoutsOf(back.game)).toEqual([]);
    expect(back.game.scouting).toEqual({ missions: [], finds: [], nextId: 1 });
    expect(back.game.staff.members.map((m) => m.role)).toEqual(['adjoint', 'medecin', 'kine', 'osteo']);
    completeRound(back.game);
  });

  /** Une partie telle qu'on la sauvegardait avant le staff en personnes : un niveau par poste, les pays connus du club. */
  const oldSave = (levels: Record<string, number>) => {
    const g = played() as unknown as Record<string, unknown> & { scouting: Record<string, unknown> };
    const rng = makeRng(8);
    const knowledge: Record<string, number> = {};
    for (const c of COUNTRIES) knowledge[c.id] = 10 + Math.floor(rnd(rng) * 60);
    g.staff = levels;
    g.scouting.knowledge = knowledge;
    return { g, knowledge };
  };

  it("fait découvrir le Mali au scout d'une sauvegarde d'avant", () => {
    const { g, knowledge: before } = oldSave({ adjoint: 0, recruteur: 0, kine: 0, scout: 2 });
    delete (g.scouting.knowledge as Record<string, number>).ml;
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 12 }));
    // La connaissance des pays, jusque-là celle du club, appartient maintenant au chef scout.
    const k = scoutsOf(back.game)[0].knowledge!;
    expect(k.ml).toBeGreaterThanOrEqual(5);
    expect(k.ml).toBeLessThanOrEqual(20);
    for (const c of COUNTRIES) if (c.id !== 'ml') expect(k[c.id]).toBe(before[c.id]);
    expect((back.game.scouting as unknown as Record<string, unknown>).knowledge).toBeUndefined();
    expect(back.game.version).toBe(SAVE_VERSION);
    // Une mission au Mali rapporte des joueurs maliens.
    const rng = makeRng(42);
    const find = scoutPlayer(back.game, rng, 'ml', null, 'pepites');
    expect(countryOf('ml').last).toContain(find.player.last);
  });

  it("transforme les anciens niveaux du staff en personnes, sans perdre d'effet", () => {
    const { g, knowledge } = oldSave({ adjoint: 2, recruteur: 1, kine: 3, scout: 3 });
    g.scouting.missions = [
      { id: 1, country: 'br', pos: null, band: 'pepites', left: 2 },
      { id: 2, country: 'it', pos: 'D', band: 'confirmes', left: 1 },
    ];
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 13 })).game;
    expect(back.staff.members.map((m) => m.role).sort()).toEqual(
      ['adjoint', 'medecin', 'kine', 'osteo', 'observateur', 'analyste', 'negociateur', 'chefscout', 'scout'].sort(),
    );
    // Chaque ancien niveau se retrouve : le niveau 2 donne les effets « à seuil », le niveau 3 le haut de l'échelle.
    expect(staffLevel(back, 'adjoint')).toBeGreaterThanOrEqual(SOLID);
    expect(staffLevel(back, 'kine')).toBeGreaterThanOrEqual(3);
    expect(staffLevel(back, 'negociateur')).toBeGreaterThanOrEqual(1);
    // Le chef scout garde ce que le club savait des pays, et les deux missions en cours sont les siennes.
    const boss = holders(back, 'chefscout')[0];
    expect(boss.knowledge).toEqual(knowledge);
    expect(back.scouting.missions.map((m) => m.scoutId)).toEqual([boss.id, boss.id]);
    // L'ancien niveau 3 menait deux missions à la fois : un second scout le permet toujours.
    expect(maxMissions(back)).toBe(2);
    for (let i = 0; i < 3; i++) completeRound(back);
    expect(back.scouting.missions).toEqual([]);
    expect(back.scouting.finds.length).toBeGreaterThan(0);
  });

  it("refuse proprement ce qui n'est pas une sauvegarde", () => {
    const bad = ['pas du json', '[]', '{"state":{}}', '{"app":"autre","state":{"game":{}}}', '{"state":{"game":{"clubs":[]}}}',
      '{"state":{"game":null},"version":4}'];
    for (const text of bad) expect(() => readSaveFile(text)).toThrow(SaveError);
    expect(() => readSaveFile(JSON.stringify({ state: { game: played() }, version: SAVE_VERSION + 1 }))).toThrow(/plus récente/);
  });

  it('donne un nom de fichier lisible', () => {
    const g = played();
    g.clubs[34].name = 'Étoile Saint-Aldric';
    expect(saveFileName(g)).toBe('coach-express-etoile-saint-aldric-saison1-journee3.json');
  });
});

describe('équilibre de la progression et de l’argent', () => {
  const youngster = (level: number, pot = 95) => {
    const g = createWorld(5);
    const p = { ...squadOf(g, 30).find((x) => x.pos === 'A')!, age: 18, pot };
    const k = level - ovr(p);
    return { ...p, att: p.att + k, def: p.def + k, phy: p.phy + k, men: p.men + k };
  };

  it('ralentit la progression des joueurs déjà forts', () => {
    const low = progressChance(youngster(65), true);
    expect(progressChance(youngster(72), true)).toBeCloseTo(low, 8);
    expect(progressChance(youngster(83), true)).toBeLessThan(low * 0.55);
    // Au-delà de 90, le frein atteint son plancher : 15 % de la vitesse normale.
    expect(progressChance(youngster(92), true)).toBeCloseTo(low * 0.15, 8);
    expect(progressChance(youngster(70, 70), true)).toBe(0);
    expect(progressChance(youngster(65), false)).toBeCloseTo(low / 2, 8);
  });

  it('fait sortir du centre de formation des jeunes sous le niveau de la division, au potentiel plafonné', () => {
    const g = createWorld(8);
    const d1 = g.clubs.find((c) => c.division === 0)!.id;
    startCareer(g, d1);
    g.buildings.formation = 5;
    const levels: number[] = [];
    for (let i = 0; i < 30; i++) {
      makeYouth(g, makeRng(i));
      for (const p of g.youth) {
        expect(p.pot).toBeLessThanOrEqual(92);
        expect(p.pot).toBeGreaterThan(ovr(p));
        levels.push(ovr(p));
      }
    }
    // Niveau moyen de la Division 1 : 72. Les jeunes arrivent en dessous, à quelques exceptions près.
    expect(levels.reduce((s, x) => s + x, 0) / levels.length).toBeLessThan(72);
  });

  it('paie un joueur de 85 moins de 7 k€ par journée', () => {
    expect(wageOf(youngster(85))).toBeLessThan(7);
    expect(wageOf(youngster(50))).toBeGreaterThan(0.3);
  });

  it('débloque « Pépite » quand le recruteur révèle un jeune de 4 étoiles', () => {
    const g = createWorld(8);
    startCareer(g, 36);
    g.cash = 1000;
    const gem = { ...g.youth[0], pot: 85, hidden: 3 };
    g.youth = [gem];
    signYouth(g, 0);
    refreshBadges(g);
    expect(g.badges).not.toContain('gem');
    addMember(g, 'observateur', 4);
    // L'observateur révèle le potentiel des jeunes à venir ; celui d'un jeune déjà signé se révèle en jouant, ou par une carte.
    g.players.find((p) => p.id === gem.id)!.hidden = undefined;
    refreshBadges(g);
    expect(g.badges).toContain('gem');
  });
});

describe('fin de partie : Coupe d’Europe, objectifs, riposte des grands clubs', () => {
  /** Un club de Division 1 rendu nettement plus fort que les autres. */
  const strongD1 = (seed = 61) => {
    const g = createWorld(seed);
    const me = g.clubs.find((c) => c.division === 0)!.id;
    startCareer(g, me);
    for (const p of squadOf(g, me)) {
      p.att += 14;
      p.def += 14;
      p.phy += 14;
      p.men += 14;
    }
    return { g, me };
  };

  it('crée 15 clubs étrangers hors des divisions et de la coupe nationale', () => {
    const { g, me } = strongD1();
    drawEuro(g);
    const foreign = g.clubs.filter((c) => c.division === FOREIGN);
    expect(foreign).toHaveLength(15);
    expect(new Set(foreign.map((c) => c.short)).size).toBe(15);
    for (const c of foreign) {
      expect(squadOf(g, c.id)).toHaveLength(18);
      expect(c.country).toBeTruthy();
    }
    expect(g.euro.rounds[0]).toHaveLength(8);
    expect(g.euro.rounds[0].flatMap((x) => [x.home, x.away])).toContain(me);
    // Un club étranger n'a pas de forme en championnat (l'écran Club plantait sur ce cas).
    expect(form(g, foreign[0].id)).toEqual([]);
    // Les clubs étrangers ne jouent ni le championnat ni la coupe nationale.
    for (let d = 0; d < DIVISIONS; d++) expect(standings(g, d)).toHaveLength(10);
    endSeason(g);
    const cupClubs = [...g.cup.byes, ...g.cup.rounds[0].flatMap((x) => [x.home, x.away])];
    expect(cupClubs).toHaveLength(40);
    expect(cupClubs.every((id) => g.clubs[id].division < DIVISIONS)).toBe(true);
  });

  it('se joue entre les journées, jusqu’à un vainqueur, sans casser la saison', () => {
    const { g, me } = strongD1();
    drawEuro(g);
    expect(inEuro(g)).toBe(true);
    while (g.round < EURO_AT[0]) completeRound(g);
    expect(euroDue(g)).toBe(true);
    expect(nextUserMatch(g)!.kind).toBe('euro');
    const um = createUserMatch(g)!;
    expect(um.match.cup).toBe(true);
    completeEuroRound(g, { idx: um.uf.idx, result: simulate(um.match, um.pm) });
    expect(g.euro.round).toBe(1);
    expect(g.notice).toMatch(/Coupe d'Europe/);
    while (g.round < ROUNDS) completeRound(g);
    expect(g.euro.round).toBe(EURO_ROUNDS);
    expect(g.euro.rounds.map((r) => r.length)).toEqual([8, 4, 2, 1]);
    expect(g.euro.winner).not.toBeNull();
    expect(euroReached(g)).toBeGreaterThanOrEqual(0);
    expect(g.records.played).toBeGreaterThan(ROUNDS);
    if (g.euro.winner === me) expect(g.euroWins).toContain(g.season);
  });

  it('qualifie les 2 premiers de Division 1 et fait vieillir les joueurs étrangers sans erreur', () => {
    const { g, me } = strongD1(62);
    while (g.round < ROUNDS) completeRound(g);
    const pos = standings(g, 0).findIndex((r) => r.clubId === me) + 1;
    expect(pos).toBeLessThanOrEqual(2);
    endSeason(g);
    expect(inEuro(g)).toBe(true);
    expect(g.badges).toContain('euro_in');
    expect(g.notice).toMatch(/qualifié pour la Coupe d'Europe/);
    // Une deuxième fin de saison fait vieillir les étrangers : aucune note ne doit devenir invalide.
    while (g.round < ROUNDS) completeRound(g);
    endSeason(g);
    const foreign = g.players.filter((p) => g.clubs[p.clubId].division === FOREIGN);
    expect(foreign.length).toBe(15 * 18);
    expect(foreign.every((p) => Number.isFinite(ovr(p)) && ovr(p) > 40)).toBe(true);
  });

  it('fixe des objectifs adaptés et verse leurs primes en fin de saison', () => {
    const g = createWorld(63);
    startCareer(g, 36);
    expect(g.objectives.length).toBeGreaterThanOrEqual(3);
    expect(g.objectives[0].id).toBe('league');
    expect(g.objectives[0].target).toBeGreaterThanOrEqual(1);
    expect(g.objectives[0].target).toBeLessThanOrEqual(8);
    expect(g.objectives.some((o) => o.id === 'cup')).toBe(true);
    for (const o of g.objectives) expect(objectiveStatus(g, o).state).not.toBe('ko');
    while (g.round < ROUNDS) completeRound(g);
    const states = g.objectives.map((o) => objectiveStatus(g, o).state);
    expect(states.every((s) => s === 'ok' || s === 'ko')).toBe(true);
    const expected = g.objectives.filter((_, i) => states[i] === 'ok').reduce((s, o) => s + o.reward, 0);
    const cash = g.cash;
    endSeason(g);
    expect(g.notice).toMatch(/Objectifs de la direction/);
    // Caisse = avant + primes d'objectifs + prime de classement (aucune vente forcée ici).
    const prize = g.history[g.history.length - 1];
    expect(g.cash).toBeGreaterThanOrEqual(cash + expected);
    expect(prize).toBeTruthy();
    expect(g.objectives.length).toBeGreaterThanOrEqual(3);
  });

  it('vise le titre quand l’équipe est la plus forte, et ajoute la Coupe d’Europe quand on y joue', () => {
    const { g } = strongD1();
    expect(makeObjectives(g)[0]).toMatchObject({ id: 'league', target: 1 });
    drawEuro(g);
    expect(makeObjectives(g).some((o) => o.id === 'euro')).toBe(true);
  });

  it('n’offre plus de stars aux grands clubs quand le joueur domine : aucun joueur ne tombe du ciel', () => {
    const { g, me } = strongD1();
    const ids = new Set(g.players.map((p) => p.id));
    const before = Math.max(...g.clubs.filter((c) => c.division === 0 && c.id !== me).map((c) => clubLevel(g, c.id)));
    endSeason(g);
    expect(g.players.some((p) => p.investor)).toBe(false);
    expect((g.inbox ?? []).some((m) => /Pour te détrôner|recrutent une star/.test(m.text))).toBe(false);
    // Les seuls nouveaux joueurs des clubs de l'ordinateur sont des jeunes (ils remplacent un retraité ou un joueur
    // libéré) ou la recrue confirmée d'un club qui vient de vendre sa vedette à l'étranger : jamais une star.
    const fresh = g.players.filter((p) => !ids.has(p.id) && p.clubId !== me && g.clubs[p.clubId].division === 0);
    for (const p of fresh) expect(ovr(p)).toBeLessThan(before + 2);
  });

  it('met à niveau une sauvegarde d’avant la Coupe d’Europe', () => {
    const g = createWorld(65);
    startCareer(g, 34);
    completeRound(g);
    const old = structuredClone(g) as unknown as Record<string, unknown>;
    delete old.euro;
    delete old.euroWins;
    delete old.objectives;
    const back = readSaveFile(JSON.stringify({ state: { game: old }, version: 4 }));
    expect(back.game.euro.rounds).toEqual([]);
    expect(back.game.euroWins).toEqual([]);
    expect(back.game.objectives.length).toBeGreaterThanOrEqual(3);
    completeRound(back.game);
    expect(back.game.round).toBe(2);
    // Les saisons passées reçoivent le nom du club (une seule équipe avant les changements de club).
    const withHistory = structuredClone(old) as Record<string, unknown>;
    withHistory.history = [{ season: 1, division: 3, position: 2, points: 30, outcome: 'promu' }];
    const migrated = readSaveFile(JSON.stringify({ state: { game: withHistory }, version: 4 }));
    expect(migrated.game.history[0].club).toBe(migrated.game.clubs[34].name);
    expect(migrated.game.version).toBe(SAVE_VERSION);
  });
});

describe('variété : cartons, blessures, décisions, cartes, saisons', () => {
  /** Joue un match du joueur jusqu'au bout en prenant toujours le premier choix proposé. */
  const playAuto = (g: ReturnType<typeof createWorld>) => {
    const um = createUserMatch(g)!;
    const seen: string[] = [];
    while (!um.match.finished) {
      stepMinute(um.match, um.pm);
      let mo = momentNow(um.match, um.uf.side, um.pm);
      while (mo) {
        seen.push(mo.id);
        answerMoment(um.match, um.uf.side, mo.id, mo.choices[0].id, um.pm);
        mo = momentNow(um.match, um.uf.side, um.pm);
      }
    }
    return { um, seen };
  };

  it('distribue environ 4 cartons et une blessure tous les deux matchs, de façon reproductible', () => {
    const g = createWorld(71);
    const pm = playerMap(g);
    let cards = 0, reds = 0, injuries = 0;
    const n = 300;
    for (let i = 0; i < n; i++) {
      const r = simulate(createMatch(1000 + i, teamInit(g, 30 + (i % 5), true), teamInit(g, 35 + (i % 5), true)), pm);
      cards += (r.yellows?.length ?? 0) + (r.reds?.length ?? 0);
      reds += r.reds?.length ?? 0;
      injuries += r.injuries?.length ?? 0;
    }
    expect(cards / n).toBeGreaterThan(3);
    expect(cards / n).toBeLessThan(5);
    expect(reds / n).toBeLessThan(0.35);
    expect(injuries / n).toBeGreaterThan(0.3);
    expect(injuries / n).toBeLessThan(0.9);
    const again = simulate(createMatch(1000, teamInit(g, 30, true), teamInit(g, 35, true)), pm);
    const first = simulate(createMatch(1000, teamInit(g, 30, true), teamInit(g, 35, true)), pm);
    expect(again).toEqual(first);
  });

  it('suspend un joueur après 3 jaunes, et ne l’aligne pas tant qu’il est suspendu ou blessé', () => {
    const g = createWorld(72);
    startCareer(g, 36);
    const [a, b] = squadOf(g, 36).filter((p) => p.pos !== 'G');
    a.banned = 1;
    b.out = 2;
    for (const clubId of [36, 30]) {
      const ti = teamInit(g, clubId, clubId !== 36);
      for (const id of [...ti.on, ...ti.bench]) expect(available(g.players.find((p) => p.id === id)!)).toBe(true);
    }
    // La composition choisie est réparée : le blessé est remplacé à son poste.
    g.clubs[36].lineup = [...validLineup(g, g.clubs[36])];
    g.clubs[36].lineup[1] = b.id;
    expect(validLineup(g, g.clubs[36])).not.toContain(b.id);
    completeRound(g);
    expect(a.banned).toBeUndefined();
    expect(b.out).toBe(1);
    // Trois jaunes : un match de suspension.
    const c = squadOf(g, 36).find((p) => p.pos === 'D' && !p.banned && !p.out)!;
    c.yellows = 2;
    const um = createUserMatch(g)!;
    const r = simulate(um.match, um.pm);
    r.yellows = [...(r.yellows ?? []), c.id];
    completeRound(g, { div: um.uf.div, idx: um.uf.idx, result: r });
    expect(c.banned).toBe(1);
    expect(c.yellows).toBe(0);
    expect(g.notice).toMatch(/suspendu/);
  });

  it('laisse le joueur choisir son tireur de penalty, et le tire tout seul en accéléré', () => {
    const g = createWorld(73);
    startCareer(g, 36);
    const um = createUserMatch(g)!;
    const m = um.match;
    stepMinute(m, um.pm);
    m.pendingPenalty = um.uf.side;
    const mo = momentNow(m, um.uf.side, um.pm)!;
    expect(mo.id).toBe('penalty');
    const takers = penaltyTakers(m, um.uf.side, um.pm);
    expect(mo.choices).toHaveLength(takers.length);
    const shots = m.teams[um.uf.side].shots;
    answerMoment(m, um.uf.side, 'penalty', mo.choices[2].id, um.pm);
    expect(m.pendingPenalty).toBeNull();
    expect(m.teams[um.uf.side].shots).toBe(shots + 1);
    expect(m.events[m.events.length - 1].playerId).toBe(takers[2].player.id);
    // Sans décision, le penalty est tiré à la minute suivante par le meilleur tireur.
    m.pendingPenalty = um.uf.side;
    stepMinute(m, um.pm);
    expect(m.pendingPenalty).toBeNull();
    expect(takePenalty(m, um.pm)).toBeNull();
  });

  it('varie les décisions d’un match à l’autre, sans jamais dépasser 3 par match', () => {
    const g = createWorld(74);
    startCareer(g, 36);
    const kinds = new Set<string>();
    const perMatch: number[] = [];
    for (let i = 0; i < 18; i++) {
      const { um, seen } = playAuto(g);
      seen.forEach((id) => kinds.add(id));
      perMatch.push(seen.length);
      expect(seen.length).toBeLessThanOrEqual(MAX_MOMENTS);
      completeRound(g, { div: um.uf.div, idx: um.uf.idx, result: resultOf(um.match, um.pm) });
      g.rewards = null;
      g.story = null;
    }
    expect(kinds.size).toBeGreaterThanOrEqual(6);
    // Pas toujours le même nombre de décisions.
    expect(new Set(perMatch).size).toBeGreaterThan(1);
  });

  it('ne repropose pas les mêmes cartes d’un match à l’autre, et déclenche la trêve hivernale', () => {
    const g = createWorld(75);
    startCareer(g, 36);
    let previous: string[] = [];
    let repeats = 0;
    let winter = false;
    while (g.round < ROUNDS) {
      const round = g.round;
      completeRound(g);
      const kinds = (g.rewards ?? []).map((r) => r.kind);
      repeats += kinds.filter((k) => previous.includes(k)).length;
      previous = kinds;
      if (round === WINTER_ROUND) {
        expect(g.story?.id).toBe('winter');
        // Deux choix seulement : le tournoi ou le repos (plus de stage au soleil).
        expect(g.story?.c).toBeUndefined();
        winter = true;
        answerStory(g, 'b');
        expect(squadOf(g, 36).every((p) => !p.out)).toBe(true);
      }
      if (g.rewards) applyReward(g, 0);
      if (g.story) answerStory(g, 'b');
    }
    expect(winter).toBe(true);
    expect(repeats).toBe(0);
  });

  it('propose de changer de club en fin de saison, et garde la carrière de l’entraîneur', () => {
    const g = createWorld(76);
    const me = g.clubs.find((c) => c.division === 2)!.id;
    startCareer(g, me);
    for (const p of squadOf(g, me)) {
      p.att += 12;
      p.def += 12;
      p.phy += 12;
      p.men += 12;
    }
    while (g.round < ROUNDS) completeRound(g);
    const offers = jobOffers(g);
    expect(offers.length).toBeGreaterThanOrEqual(1);
    const target = offers[0];
    expect(target.clubId).not.toBe(me);
    const badges = g.badges.length;
    endSeason(g, { newClubId: target.clubId });
    expect(g.userClubId).toBe(target.clubId);
    expect(g.clubs[g.userClubId].division).toBe(target.nextDivision);
    expect(g.badges).toContain('move');
    expect(g.badges.length).toBeGreaterThan(badges);
    expect(g.history).toHaveLength(1);
    expect(g.history[0].club).toBe(g.clubs[me].name);
    expect(g.legends).toEqual([]);
    expect(g.rivalId).not.toBe(g.userClubId);
    expect(g.notice).toMatch(/prends les rênes/);
    expect(g.objectives.length).toBeGreaterThanOrEqual(3);
    // Une offre qui n'existe pas est ignorée.
    while (g.round < ROUNDS) completeRound(g);
    const before = g.userClubId;
    endSeason(g, { newClubId: 9999 });
    expect(g.userClubId).toBe(before);
  });
});

describe('feuille de match : 11 titulaires, 7 remplaçants, le reste en réserve', () => {
  const big = () => {
    const g = createWorld(81);
    startCareer(g, 36);
    // On complète l'effectif à 30 avec des jeunes du centre.
    while (squadOf(g, 36).length < 30) {
      if (g.youth.length === 0) makeYouth(g, makeRng(squadOf(g, 36).length));
      signYouth(g, 0);
    }
    return g;
  };

  it('limite le banc à 7 joueurs disponibles, avec un gardien', () => {
    const g = big();
    const ti = teamInit(g, 36, false);
    expect(ti.bench).toHaveLength(BENCH_SIZE);
    expect(new Set([...ti.on, ...ti.bench]).size).toBe(18);
    expect(ti.bench.some((id) => g.players.find((p) => p.id === id)!.pos === 'G')).toBe(true);
    // Un remplaçant blessé est remplacé sur le banc par un joueur de la réserve.
    const hurt = g.players.find((p) => p.id === ti.bench[1])!;
    hurt.out = 2;
    const again = teamInit(g, 36, false);
    expect(again.bench).toHaveLength(BENCH_SIZE);
    expect(again.bench).not.toContain(hurt.id);
    // L'ordinateur aussi n'a que 7 remplaçants.
    expect(teamInit(g, 30, true).bench.length).toBeLessThanOrEqual(BENCH_SIZE);
  });

  it('garde les remplaçants choisis par le joueur, et complète si besoin', () => {
    const g = big();
    const club = g.clubs[36];
    const on = validLineup(g, club);
    const reserve = squadOf(g, 36).filter((p) => !on.includes(p.id) && !validBench(g, club, on).includes(p.id));
    const picked = reserve.slice(0, 3).map((p) => p.id);
    club.subs = picked;
    const bench = validBench(g, club, on);
    expect(bench).toHaveLength(BENCH_SIZE);
    for (const id of picked) expect(bench).toContain(id);
    // Un match se joue avec ce banc.
    const um = createUserMatch(g)!;
    expect(um.match.teams[um.uf.side].bench).toEqual(expect.arrayContaining(picked));
    expect(um.match.teams[um.uf.side].bench.length).toBeLessThanOrEqual(BENCH_SIZE);
  });
});

describe('le scout', () => {
  const ready = (level = 1) => {
    const g = createWorld(4321);
    startCareer(g, 35);
    // Les anciens niveaux 1, 2 et 3 du scout : un chef scout de note 1, 3 ou 5.
    if (level > 0) addMember(g, 'chefscout', [0, 1, 3, 5][level]);
    g.cash = 500;
    return g;
  };
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

  it('connaît bien deux pays au départ, à peine les autres', () => {
    const g = ready(2);
    const k = COUNTRIES.map((c) => knowledgeOf(g, c.id)).sort((a, b) => b - a);
    expect(k[1]).toBeGreaterThanOrEqual(50);
    expect(k[2]).toBeLessThanOrEqual(20);
  });

  it('part en mission contre des frais, une seule à la fois par scout', () => {
    const g = ready();
    const cost = missionCost(g, 'br');
    expect(startMission(g, 'br', 'A', 'pepites')).toBe(true);
    expect(g.cash).toBeCloseTo(500 - cost, 5);
    expect(startMission(g, 'it', null, 'confirmes')).toBe(false);
    // Un second scout : une seconde mission, avec ses propres pays.
    const second = addMember(g, 'scout', 2);
    expect(maxMissions(g)).toBe(2);
    expect(startMission(g, 'it', null, 'confirmes')).toBe(true);
    expect(g.scouting.missions.map((m) => m.scoutId)).toEqual([scoutsOf(g)[0].id, second.id]);
    expect(second.knowledge).not.toEqual(scoutsOf(g)[0].knowledge);
    // Un scout en mission ne se remplace pas et ne part pas en stage.
    expect(dismissRefusal(g, second.id)).toBe('mission');
    expect(courseRefusal(g, second.id)).toBe('mission');
    // Sans scout, pas de mission.
    const h = ready(0);
    expect(startMission(h, 'br', null, 'pepites')).toBe(false);
  });

  it('rentre au bout du voyage avec des joueurs du pays, au poste et à l’âge demandés', () => {
    const g = ready(2);
    const before = knowledgeOf(g, 'br');
    startMission(g, 'br', 'A', 'pepites');
    for (let i = 0; i < COUNTRIES.find((c) => c.id === 'br')!.trip; i++) completeRound(g);
    expect(g.scouting.missions).toHaveLength(0);
    // De 1 à 3 joueurs par mission, selon le flair du scout et sa connaissance du pays.
    expect(g.scouting.finds.length).toBeGreaterThanOrEqual(1);
    expect(g.scouting.finds.length).toBeLessThanOrEqual(3);
    for (const f of g.scouting.finds) {
      expect(f.player.pos).toBe('A');
      expect(f.player.nation).toBe('br');
      expect(f.player.age).toBeGreaterThanOrEqual(16);
      expect(f.player.age).toBeLessThanOrEqual(19);
      expect(f.kind).toBe('pepite');
    }
    expect(knowledgeOf(g, 'br')).toBeGreaterThan(before);
  });

  it('trouve de meilleurs joueurs, moins chers et mieux jugés, dans un pays bien connu', () => {
    const g = ready(2);
    const sample = (k: number) => {
      scoutsOf(g)[0].knowledge!.es = k;
      const rng = makeRng(99);
      return Array.from({ length: 200 }, () => scoutPlayer(g, rng, 'es', null, 'espoirs'));
    };
    const low = sample(5);
    const high = sample(95);
    expect(mean(high.map((f) => ovr(f.player)))).toBeGreaterThan(mean(low.map((f) => ovr(f.player))) + 2);
    expect(mean(high.map((f) => f.price / valueOf(f.player)))).toBeLessThan(mean(low.map((f) => f.price / valueOf(f.player))));
    // Les fausses pépites (potentiel surestimé) sont bien plus rares quand le scout connaît le pays.
    const fooled = (xs: typeof low) => xs.filter((f) => (f.player.hidden ?? 0) >= 7).length;
    expect(fooled(high)).toBeLessThan(fooled(low));
  });

  it('signe une pépite du rapport, qui disparaît sinon au bout de 3 journées', () => {
    const g = ready(1);
    const rng = makeRng(7);
    g.scouting.finds = [scoutPlayer(g, rng, 'sn', null, 'pepites'), scoutPlayer(g, rng, 'sn', null, 'pepites')];
    const n = squadOf(g, 35).length;
    const cash = g.cash;
    const price = g.scouting.finds[0].price;
    expect(signFind(g, 0)).toBe(true);
    expect(squadOf(g, 35)).toHaveLength(n + 1);
    expect(g.cash).toBeCloseTo(cash - price, 5);
    expect(g.scouting.finds).toHaveLength(1);
    for (let i = 0; i < 3; i++) completeRound(g);
    expect(g.scouting.finds).toHaveLength(0);
  });
});

describe('les contrats', () => {
  const club = () => {
    const g = createWorld(2468);
    startCareer(g, 36);
    return g;
  };

  it("donne à chaque joueur du club un contrat de 1 à 4 saisons et un salaire fixe", () => {
    const g = club();
    const squad = squadOf(g, 36);
    for (const p of squad) {
      expect(p.contract).toBeGreaterThanOrEqual(1);
      expect(p.contract).toBeLessThanOrEqual(4);
      expect(p.wage).toBe(wageOf(p));
    }
    expect(expiring(g).length).toBeGreaterThan(0);
    // Le salaire ne suit plus le niveau : il est fixé jusqu'à la prochaine signature.
    const p = squad[0];
    const before = wageOf(p);
    p.att += 10;
    expect(wageOf(p)).toBe(before);
    // Les clubs rivaux aussi ont des contrats, au salaire du marché.
    expect(squadOf(g, 0).every((x) => (x.contract ?? 0) >= 1 && x.wage === marketWage(x))).toBe(true);
  });

  it('fait payer plus cher une pépite et un remplaçant qui veut jouer', () => {
    const g = club();
    g.round = 10;
    const p = { ...squadOf(g, 36)[2], age: 21, apps: 1, goals: 0, wage: 1 };
    p.pot = ovr(p) + 10;
    const d = demandOf(g, p);
    expect(d.reasons.map((r) => r.text).join(' ')).toMatch(/avenir/);
    expect(d.reasons.map((r) => r.text).join(' ')).toMatch(/temps de jeu/);
    expect(d.wage).toBeGreaterThan(wageOf({ ...p, wage: undefined }) * 1.3);
    const vet = { ...p, age: 32, apps: 10, wage: 5 };
    expect(demandOf(g, vet).wage).toBeLessThan(5);
  });

  it('prolonge au salaire demandé, ou se vexe quand on marchande trop', () => {
    const g = club();
    const p = expiring(g)[0];
    expect(canRenew(p)).toBe(true);
    const ask = demandOf(g, p).wage;
    expect(renew(g, p.id, Math.min(2, maxYears(p)), 'accept')).toBe('signed');
    expect(p.contract).toBe(1 + Math.min(2, maxYears(p)));
    expect(p.wage).toBe(ask);
    expect(canRenew(p)).toBe(Math.min(2, maxYears(p)) === 1);
    // Marchander : il finit par se vexer, et on ne peut pas réessayer avant la journée suivante.
    let refused = false;
    for (const q of expiring(g)) {
      const res = renew(g, q.id, 1, 'haggle');
      if (res === 'refused') {
        refused = true;
        expect(renew(g, q.id, 1, 'haggle')).toBe('impossible');
        expect(demandOf(g, q).reasons.some((r) => /Vexé/.test(r.text))).toBe(true);
        expect(renew(g, q.id, 1, 'accept')).toBe('signed');
      } else expect(res).toBe('signed');
    }
    expect(typeof refused).toBe('boolean');
    // Trop long pour un vétéran.
    const old = squadOf(g, 36).find((x) => x.age >= 31 && canRenew(x));
    if (old) expect(renew(g, old.id, 3, 'accept')).toBe('impossible');
  });

  it('laisse partir libres les fins de contrat, sans passer sous le minimum', () => {
    const g = club();
    // Un effectif large : toutes les fins de contrat partent.
    for (let i = 0; i < 6; i++) buyListing(Object.assign(g, { cash: 1000 }), 0);
    const leaving = expiring(g).map((p) => p.id);
    const others = squadOf(g, 36).filter((p) => p.contract! > 1).map((p) => [p.id, p.contract!] as const);
    const notes = endContracts(g);
    expect(notes.join(' ')).toMatch(/Fin de contrat/);
    for (const id of leaving) expect(g.players.some((p) => p.id === id)).toBe(false);
    for (const [id, c] of others) expect(g.players.find((x) => x.id === id)!.contract).toBe(c - 1);
    // Un effectif tout juste au minimum : la direction prolonge d'office.
    const h = club();
    for (const p of squadOf(h, 36)) p.contract = 1;
    endContracts(h);
    expect(squadOf(h, 36)).toHaveLength(SQUAD_MIN);
    expect(squadOf(h, 36).every((p) => p.contract === 1)).toBe(true);
  });

  it('fait baisser la valeur d’un joueur en dernière année', () => {
    const g = club();
    const p = squadOf(g, 36)[1];
    p.contract = 3;
    const v = valueOf(p);
    p.contract = 1;
    expect(valueOf(p)).toBeLessThan(v);
  });

  it('signe un contrat à chaque arrivée et en donne un aux joueurs d’une ancienne sauvegarde', () => {
    const g = club();
    g.cash = 1000;
    buyListing(g, 0);
    const bought = squadOf(g, 36).at(-1)!;
    expect(bought.contract).toBe(3);
    expect(bought.wage).toBeGreaterThan(0);
    const old = JSON.parse(JSON.stringify(g));
    for (const p of old.players) {
      delete p.contract;
      delete p.wage;
    }
    const back = readSaveFile(JSON.stringify({ state: { game: old }, version: 8 }));
    expect(back.game.players.filter((p) => p.clubId === 36).every((p) => (p.contract ?? 0) >= 1)).toBe(true);
  });
});

describe('le marché vivant', () => {
  const career = () => {
    const g = createWorld(1357);
    startCareer(g, 33);
    g.cash = 1000;
    return g;
  };
  const aiSizesOk = (g: ReturnType<typeof career>) =>
    g.clubs.filter((c) => c.id !== g.userClubId).every((c) => squadOf(g, c.id).length === 18);

  it('fait bouger des joueurs entre les clubs de l’ordinateur à chaque saison, sans changer la taille des effectifs', () => {
    const g = career();
    while (g.round < ROUNDS) completeRound(g);
    const moves = g.mercato.filter((m) => m.season === 1);
    // Six transferts par saison en moyenne, selon les parties de deux à neuf.
    expect(moves.length).toBeGreaterThanOrEqual(2);
    expect(aiSizesOk(g)).toBe(true);
    expect(g.free.length).toBeLessThanOrEqual(15);
    endSeason(g);
    expect(aiSizesOk(g)).toBe(true);
    expect(new Set(g.players.map((p) => p.id)).size).toBe(g.players.length);
  });

  it('envoie un joueur vendu dans un club de l’ordinateur, qui libère un joueur en échange', () => {
    const g = career();
    const p = squadOf(g, 33)[4];
    const free = g.free.length;
    expect(sellNow(g, p.id)).toBe(true);
    const moved = g.players.find((x) => x.id === p.id)!;
    expect(moved.clubId).not.toBe(33);
    expect(moved.contract).toBeUndefined();
    expect(squadOf(g, moved.clubId)).toHaveLength(18);
    expect(g.free.length).toBe(free + 1);
    expect(g.mercato.at(-1)).toMatchObject({ from: 33, to: moved.clubId, ex: true });
  });

  it('met les fins de contrat sur la liste des joueurs libres', () => {
    const g = career();
    for (let i = 0; i < 6; i++) buyListing(g, 0);
    const leaving = expiring(g).map((p) => p.id);
    endContracts(g);
    for (const id of leaving) {
      const a = g.free.find((x) => x.player.id === id)!;
      expect(a.from).toBe(33);
      expect(a.player.clubId).toBe(FREE);
      expect(a.player.contract).toBeUndefined();
    }
  });

  it('signe un joueur libre contre une prime, pour un contrat court', () => {
    const g = career();
    const a = g.free[0];
    const bonus = freeBonus(a.player);
    const wage = freeWage(a.player);
    expect(signFree(g, 0)).toBe(true);
    const p = squadOf(g, 33).find((x) => x.id === a.player.id)!;
    expect(g.cash).toBeCloseTo(1000 - bonus, 5);
    expect(p.wage).toBe(wage);
    expect(p.contract).toBe(a.player.age >= 31 ? 1 : 2);
    expect(g.free.includes(a)).toBe(false);
  });

  it('peut souffler à ton scout un joueur de son rapport', () => {
    const g = career();
    addMember(g, 'chefscout', 1);
    const rng = makeRng(5);
    g.scouting.finds = Array.from({ length: 30 }, () => scoutPlayer(g, rng, 'br', null, 'confirmes'));
    const notes = mercatoAfterRound(g);
    expect(g.scouting.finds.length).toBeLessThan(30);
    expect(notes.some((n) => /souffle/.test(n))).toBe(true);
    expect(aiSizesOk(g)).toBe(true);
  });

  it('ajoute des joueurs libres à une sauvegarde d’avant', () => {
    const g = career() as unknown as Record<string, unknown>;
    delete g.free;
    delete g.mercato;
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 9 }));
    expect(back.game.free.length).toBeGreaterThan(0);
    expect(back.game.mercato).toEqual([]);
  });
});

describe('le plan de progression', () => {
  const club = () => {
    const g = createWorld(97531);
    startCareer(g, 37);
    return g;
  };

  it("fait porter la plupart des progrès sur l'axe de travail choisi", () => {
    const g = club();
    const young = squadOf(g, 37).filter((p) => p.pos === 'D');
    for (const p of young) {
      p.age = 18;
      p.pot = 95;
      setFocus(g, p.id, 'att');
    }
    const before = young.map((p) => ({ att: p.att, def: p.def }));
    for (let i = 0; i < 10; i++) completeRound(g);
    const now = young.map((id) => g.players.find((x) => x.id === id.id)!);
    const att = now.reduce((s, p, i) => s + p.att - before[i].att, 0);
    const def = now.reduce((s, p, i) => s + p.def - before[i].def, 0);
    // Sans axe, un défenseur progresse surtout en défense ; avec l'axe Attaque, c'est l'inverse.
    expect(att).toBeGreaterThan(def);
    expect(setFocus(g, now[0].id, null)).toBe(true);
    expect(now[0].focus).toBeUndefined();
  });

  it('reconvertit un joueur en quelques journées, en gardant sa marge de progression', () => {
    const g = club();
    const p = squadOf(g, 37).find((x) => x.pos === 'D')!;
    expect(canRetrain(p, 'G')).toBe(false);
    expect(canRetrain(p, 'D')).toBe(false);
    p.age = 20;
    const n = retrainRounds(g, p);
    expect(n).toBe(4);
    expect(startRetrain(g, p.id, 'M')).toBe(true);
    const margin = p.pot - ovr(p);
    const target = levelIfRetrained(p, 'M');
    for (let i = 0; i < n - 1; i++) developmentAfterRound(g);
    expect(p.pos).toBe('D');
    const notes = developmentAfterRound(g);
    expect(p.pos).toBe('M');
    expect(p.retrain).toBeUndefined();
    expect(ovr(p)).toBe(target);
    expect(p.pot - ovr(p)).toBe(Math.min(margin, 95 - ovr(p)));
    expect(notes.join(' ')).toMatch(/reconversion/);
    // Une reconversion peut être arrêtée.
    const q = squadOf(g, 37).find((x) => x.pos === 'A')!;
    startRetrain(g, q.id, 'M');
    expect(stopRetrain(g, q.id)).toBe(true);
    expect(q.retrain).toBeUndefined();
    // Un gardien ne se reconvertit pas.
    const gk = squadOf(g, 37).find((x) => x.pos === 'G')!;
    expect(startRetrain(g, gk.id, 'D')).toBe(false);
  });
});

describe('la caisse des clubs de l’ordinateur', () => {
  const career = () => {
    const g = createWorld(8642);
    startCareer(g, 33);
    return g;
  };
  const aiTotal = (g: ReturnType<typeof career>) => g.clubs.filter((c) => c.cash !== undefined).reduce((s, c) => s + c.cash!, 0);

  it('donne une caisse à chaque club de l’ordinateur, plus grosse en Division 1', () => {
    const g = career();
    const ai = g.clubs.filter((c) => c.division < DIVISIONS && c.id !== 33);
    expect(ai.every((c) => (c.cash ?? -1) > 0)).toBe(true);
    expect(g.clubs[33].cash).toBeUndefined();
    const avg = (d: number) => {
      const cs = ai.filter((c) => c.division === d).map((c) => c.cash!);
      return cs.reduce((a, b) => a + b, 0) / cs.length;
    };
    expect(avg(0)).toBeGreaterThan(avg(3) * 3);
    expect(budgets(g, g.clubs[33].division)[0].cash).toBeGreaterThan(0);
  });

  it('fait payer le club qui achète un joueur que tu vends', () => {
    const g = career();
    const p = squadOf(g, 33)[3];
    const before = aiTotal(g);
    const price = quickSalePrice(p);
    sellNow(g, p.id);
    const buyer = g.players.find((x) => x.id === p.id)!.clubId;
    expect(aiTotal(g)).toBeCloseTo(before - price, 5);
    expect(cashOf(g, buyer)).toBeLessThan(Infinity);
  });

  it("ne reçoit d'offre que d'un club qui peut payer", () => {
    const g = career();
    for (const c of g.clubs) if (c.id !== 33) c.cash = 0;
    for (let i = 0; i < 8; i++) completeRound(g);
    expect(g.offer).toBeNull();
  });

  it('oblige un club dans le rouge à vendre son meilleur joueur', () => {
    const g = career();
    const broke = g.clubs.find((c) => c.id !== 33 && c.division === 1)!;
    broke.cash = -100;
    for (const c of g.clubs) if (c.id !== 33 && c.id !== broke.id) c.cash = 100000;
    const best = squadOf(g, broke.id).filter((p) => p.age <= 30 && p.pos !== 'G').sort((a, b) => valueOf(b) - valueOf(a))[0];
    mercatoAfterRound(g);
    expect(g.players.find((p) => p.id === best.id)!.clubId).not.toBe(broke.id);
    expect(broke.cash!).toBeGreaterThan(-100);
    expect(squadOf(g, broke.id)).toHaveLength(18);
    expect(g.mercato.some((m) => m.forced)).toBe(true);
  });

  it('ajoute les caisses à une sauvegarde d’avant', () => {
    const g = career();
    for (const c of g.clubs) delete c.cash;
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 10 }));
    expect(back.game.clubs.filter((c) => c.cash !== undefined).length).toBeGreaterThan(30);
  });
});

describe('les notes de match', () => {
  it('note chaque joueur entré en jeu de 3 à 10, et désigne un homme du match', () => {
    const g = createWorld(31415);
    const pm = playerMap(g);
    for (let seed = 1; seed <= 20; seed++) {
      const r = simulate(createMatch(seed, teamInit(g, 0, true), teamInit(g, 1, true)), pm);
      expect(r.ratings!.map((x) => x.playerId).sort()).toEqual([...new Set(r.played)].sort());
      for (const x of r.ratings!) {
        expect(x.rating).toBeGreaterThanOrEqual(3);
        expect(x.rating).toBeLessThanOrEqual(10);
        expect(x.rating * 2).toBe(Math.round(x.rating * 2));
      }
      const best = Math.max(...r.ratings!.map((x) => x.rating));
      expect(r.ratings!.find((x) => x.playerId === r.motm)!.rating).toBe(best);
      // Un buteur a une meilleure note que 6 en moyenne.
      for (const sc of r.scorers) expect(r.ratings!.find((x) => x.playerId === sc.playerId)!.rating).toBeGreaterThanOrEqual(5.5);
    }
  });

  it('tient la moyenne de la saison, puis la remet à zéro', () => {
    const g = createWorld(2718);
    startCareer(g, 33);
    for (let i = 0; i < 4; i++) completeRound(g);
    const rated = g.players.filter((p) => (p.rn ?? 0) > 0);
    expect(rated.length).toBeGreaterThan(400);
    for (const p of rated.slice(0, 50)) {
      expect(p.rn).toBeLessThanOrEqual(p.apps);
      const avg = seasonRating(p)!;
      expect(avg).toBeGreaterThanOrEqual(3);
      expect(avg).toBeLessThanOrEqual(10);
    }
    expect(g.players.reduce((s, p) => s + (p.motm ?? 0), 0)).toBeGreaterThanOrEqual(4 * 20);
    while (g.round < ROUNDS) completeRound(g);
    endSeason(g);
    expect(g.players.every((p) => !p.rn && !p.motm)).toBe(true);
  });

  it('fait peser une excellente saison sur la demande de salaire', () => {
    const g = createWorld(1618);
    startCareer(g, 33);
    g.round = 12;
    const p = { ...squadOf(g, 33)[5], age: 26, apps: 12, goals: 2, rn: 12, rsum: 12 * 7.6, wage: 0 };
    const d = demandOf(g, p);
    expect(d.reasons.some((r) => /Excellente saison/.test(r.text))).toBe(true);
    const weak = demandOf(g, { ...p, rsum: 12 * 5.4 });
    expect(weak.reasons.some((r) => /Saison difficile/.test(r.text))).toBe(true);
    expect(weak.wage).toBeLessThan(d.wage);
  });
});

describe('la pression au sommet', () => {
  const champion = () => {
    const g = createWorld(4242);
    const d1 = g.clubs.find((c) => c.division === 0)!;
    startCareer(g, d1.id);
    return { g, name: d1.name };
  };
  const title = (season: number, club: string) =>
    ({ season, division: 0, position: 1, points: 40, outcome: 'champion' as const, club });

  it('motive les adversaires du champion, de plus en plus à chaque titre', () => {
    const { g, name } = champion();
    expect(targetBoost(g)).toBe(1);
    g.history.push(title(1, name));
    expect(targetBoost(g)).toBe(1.04);
    g.history.push(title(2, name));
    expect(targetBoost(g)).toBe(1.06);
    g.history.push(title(3, name), title(4, name));
    expect(targetBoost(g)).toBe(1.08);
    // Un titre gagné avec un autre club ne compte pas.
    g.history.push(title(5, 'Autre club'));
    expect(targetBoost(g)).toBe(1);
  });

  it("ne vend pas un joueur sur-le-champ si aucun club ne peut le payer", () => {
    const { g } = champion();
    for (const c of g.clubs) if (c.id !== g.userClubId) c.cash = 0;
    const p = squadOf(g, g.userClubId)[3];
    const cash = g.cash;
    expect(sellNow(g, p.id)).toBe(false);
    expect(g.cash).toBe(cash);
    expect(g.players.find((x) => x.id === p.id)!.clubId).toBe(g.userClubId);
  });
});

describe('la boîte de réception', () => {
  it('garde chaque message, avec sa journée', () => {
    const g = createWorld(999);
    startCareer(g, 33);
    // Le message de bienvenue mis à part.
    expect(g.inbox!.at(-1)!.text).toMatch(/^Bienvenue à .* Partie › Identité/);
    g.inbox = [];
    tell(g, 'Premier message.', null, 'Second message : Dupont rejoint Avenir pour 12 k€.');
    expect(g.notice).toContain('Premier message.');
    expect(g.inbox!.map((m) => m.text)).toEqual(['Premier message.', 'Second message : Dupont rejoint Avenir pour 12 k€.']);
    expect(g.inbox![1]).toMatchObject({ season: 1, round: 0, read: false });
    expect(kindOf(g.inbox![1])).toBe('transferts');
    expect(unread(g)).toBe(2);
    markAllRead(g);
    expect(unread(g)).toBe(0);
    // Les messages de la saison arrivent tout seuls, et la boîte ne grossit pas sans fin.
    while (g.round < ROUNDS) completeRound(g);
    endSeason(g);
    expect(g.inbox!.length).toBeGreaterThan(2);
    for (let i = 0; i < 200; i++) tell(g, `Message ${i}`);
    expect(g.inbox!.length).toBe(120);
    expect(g.inbox!.at(-1)!.text).toBe('Message 199');
    expect(new Set(g.inbox!.map((m) => m.id)).size).toBe(120);
  });
});

describe('les niveaux de difficulté', () => {
  it('change la caisse de départ, les recettes et la force des adversaires', () => {
    const make = (d: 'facile' | 'normal' | 'difficile') => {
      const g = createWorld(5555);
      startCareer(g, 35, d);
      return g;
    };
    const [easy, normal, hard] = [make('facile'), make('normal'), make('difficile')];
    expect([easy.cash, normal.cash, hard.cash]).toEqual([80, 50, 35]);
    expect(sponsorIncome(easy)).toBeGreaterThan(sponsorIncome(normal));
    expect(sponsorIncome(hard)).toBeLessThan(sponsorIncome(normal));
    const oppBoost = (g: ReturnType<typeof make>) => {
      const um = createUserMatch(g)!;
      const opp = um.match.teams[um.uf.side === 0 ? 1 : 0];
      return opp.boosts.reduce((s, b) => s * b.ctl, 1);
    };
    expect(oppBoost(easy)).toBeCloseTo(DIFFICULTY.facile.opponents, 5);
    expect(oppBoost(normal)).toBe(1);
    expect(oppBoost(hard)).toBeCloseTo(DIFFICULTY.difficile.opponents, 5);
    // Une vieille sauvegarde, sans difficulté, se joue en normal.
    delete normal.difficulty;
    expect(oppBoost(normal)).toBe(1);
  });
});

describe('les consignes tactiques', () => {
  it("suivent le style par défaut, et chaque consigne a un prix, sans contrer celles de l'adversaire", () => {
    expect(ordersOf({ formation: '4-4-2', style: 'pressing', mentality: 'equilibre' }).press).toBe('haut');
    expect(ordersOf({ formation: '4-4-2', style: 'contre', mentality: 'equilibre' }).passing).toBe('long');
    const base = { ...DEFAULT_ORDERS };
    // Défense haute et piège du hors-jeu se paient cher face à des attaquants rapides : seule la vitesse les contre.
    expect(orderMods({ ...base, line: 'haute', trap: true }, true).def).toBeLessThan(0.9);
    expect(orderMods({ ...base, trap: true }, false).def).toBeGreaterThan(1);
    // Rien n'est gratuit : chaque consigne fait baisser au moins une force.
    for (const o of [{ press: 'haut' }, { press: 'bas' }, { line: 'haute' }, { line: 'basse' }, { width: 'large' }, { width: 'etroit' }, { passing: 'court' }, { passing: 'long' }] as Partial<Instructions>[]) {
      const m = orderMods({ ...base, ...o }, false);
      expect(Math.min(m.att, m.def, m.ctl)).toBeLessThan(1);
    }
    // L'adjoint ne conseille que face à la vitesse : rien à contrer chez un adversaire qui presse haut ou défend bas.
    expect(adviceAgainst({ ...base, press: 'haut', line: 'basse', width: 'large', passing: 'court' }, false, false).every((a) => !a.set)).toBe(true);
    expect(adviceAgainst(base, true, false)[0].set).toEqual({ line: 'normale', trap: false });
  });

  it('font jouer le capitaine et le tireur choisis', () => {
    const g = createWorld(3141);
    const pm = playerMap(g);
    const home = teamInit(g, 0, true);
    const away = teamInit(g, 1, true);
    const m = createMatch(9, home, away);
    const t = m.teams[0];
    const lowMental = [...t.on.slice(1)].sort((a, b) => pm.get(a)!.men - pm.get(b)!.men)[0];
    expect(captainOf(t, pm)).not.toBe(lowMental);
    t.tactic.captain = lowMental;
    expect(captainOf(t, pm)).toBe(lowMental);
    t.tactic.captain = 999999;
    expect(captainOf(t, pm)).toBeUndefined();
    const weakest = [...t.on.slice(1)].sort((a, b) => pm.get(a)!.att - pm.get(b)!.att)[0];
    t.tactic.taker = weakest;
    expect(penaltyTakers(m, 0, pm)[0].player.id).toBe(weakest);
  });
});

describe('la direction', () => {
  const career = () => {
    const g = createWorld(6060);
    startCareer(g, 35);
    return g;
  };

  it('suit les résultats, pose ses limites et répond aux demandes', () => {
    const g = career();
    expect(trustOf(g)).toBe(60);
    boardAfterMatch(g, 'win', false, 1);
    expect(trustOf(g)).toBe(62);
    boardAfterMatch(g, 'loss', true, 1);
    expect(trustOf(g)).toBe(59);
    // Une demande par saison : refusée sous le seuil, acceptée au-dessus.
    g.board!.trust = 50;
    expect(askBoard(g, 'budget')).toBe('refused');
    expect(askBoard(g, 'budget')).toBe('impossible');
    g.season++;
    g.board!.trust = 80;
    const cash = g.cash;
    expect(askBoard(g, 'budget')).toBe('ok');
    expect(g.cash).toBeGreaterThan(cash);
    expect(trustOf(g)).toBe(75);
    expect(nextSeasonTrust(100)).toBe(84);
    expect(nextSeasonTrust(30)).toBe(42);
  });

  it('licencie un entraîneur sans confiance, qui rebondit dans un club de la même division', () => {
    const g = career();
    while (g.round < ROUNDS) completeRound(g);
    g.board = { trust: 5 };
    const old = g.userClubId;
    const out = seasonOutcome(g);
    expect(boardVerdict(g, out.outcome).fired).toBe(true);
    const offer = firedOffer(g)!;
    endSeason(g);
    expect(g.userClubId).not.toBe(old);
    expect(g.userClubId).toBe(offer.clubId);
    expect(g.clubs[g.userClubId].division).toBe(offer.nextDivision);
    expect(trustOf(g)).toBe(60);
  });
});

describe('le moral des joueurs', () => {
  it('monte avec les victoires et le temps de jeu, et pèse en match', () => {
    const g = createWorld(7070);
    startCareer(g, 35);
    const squad = squadOf(g, 35);
    const starter = squad[0];
    const benched = squad.find((p) => p.id !== starter.id)!;
    moraleAfterMatch(g, 'win', new Set([starter.id]), starter.id);
    expect(moraleOf(starter)).toBeGreaterThan(moraleOf(benched));
    expect(moraleBonus({ ...starter, morale: 100 })).toBe(2);
    expect(moraleBonus({ ...starter, morale: 0 })).toBe(-3);
    expect(moraleBonus({ ...starter, morale: undefined })).toBe(0);
    // Un entretien remonte le moral, pas plus d'une fois toutes les 3 journées.
    benched.morale = 30;
    expect(talkTo(g, benched.id)).toMatch(/rassuré/);
    expect(moraleOf(benched)).toBe(42);
    expect(talkTo(g, benched.id)).toBeNull();
  });

  it('tient compte des promesses de temps de jeu', () => {
    const g = createWorld(8080);
    startCareer(g, 35);
    const p = expiring(g)[0] ?? squadOf(g, 35)[0];
    p.contract = 1;
    const normal = demandOf(g, p).wage;
    expect(renew(g, p.id, 1, 'accept', true)).toBe('signed');
    expect(p.wage).toBeCloseTo(normal * PROMISE_DISCOUNT, 1);
    expect(p.promise).toBeDefined();
    // Promesse non tenue en fin de saison : le moral chute.
    p.promise = { season: g.season, apps: 99 };
    const before = moraleOf(p);
    const notes = checkPromises(g);
    expect(notes.join(' ')).toMatch(/non tenue/);
    expect(moraleOf(p)).toBe(before - 30);
    expect(p.promise).toBeUndefined();
  });
});

describe('le stade et la banque', () => {
  const club = () => {
    const g = createWorld(9191);
    startCareer(g, 35);
    g.cash = 1000;
    return g;
  };

  it('agrandit le stade par un chantier qui ferme une partie des tribunes', () => {
    const g = club();
    const gate = homeGate(g);
    expect(upgradeBuilding(g, 'stade')).toBe(true);
    expect(g.buildings.stade).toBe(1);
    expect(g.works).toMatchObject({ kind: 'stade', left: 3, total: 3 });
    expect(homeGate(g)).toBeLessThan(gate);
    expect(worksRefusal(g, 'vip')).toBe('busy');
    for (let i = 0; i < 3; i++) worksAfterRound(g);
    expect(g.works).toBeUndefined();
    expect(g.buildings.stade).toBe(2);
    expect(homeGate(g)).toBeGreaterThan(gate);
  });

  it('fait rapporter plus les places VIP et les loges', () => {
    const g = club();
    const before = gateFactor(g);
    expect(startWorks(g, 'loges')).toBe(true);
    for (let i = 0; i < 2; i++) worksAfterRound(g);
    expect(g.seats).toEqual({ vip: 0, loges: 1 });
    expect(gateFactor(g)).toBeCloseTo(before * 1.1, 5);
  });

  it('prête de l’argent, se rembourse à chaque journée, ou en avance', () => {
    const g = club();
    const cash = g.cash;
    const amount = loanMax(g);
    expect(borrow(g, amount + 1, 0)).toBe(false);
    expect(borrow(g, amount, 0)).toBe(true);
    expect(g.cash).toBe(cash + amount);
    expect(g.loan!.total).toBeCloseTo(amount * 1.1, 5);
    expect(g.loan!.perRound * LOAN_PLANS[0].rounds).toBeCloseTo(amount * 1.1, -1);
    expect(borrow(g, 10, 0)).toBe(false);
    const left = loanRemaining(g);
    completeRound(g);
    expect(loanRemaining(g)).toBeCloseTo(left - g.loan!.perRound, 1);
    expect(g.report!.loan).toBe(g.loan!.perRound);
    // Le dernier versement solde exactement le reste.
    const h = club();
    borrow(h, 60, 0);
    let paid = 0;
    for (let i = 0; i < 18; i++) paid += (h.loan ? (completeRound(h), h.report!.loan ?? 0) : 0);
    expect(h.loan).toBeUndefined();
    expect(paid).toBeCloseTo(66, 5);
    const pay = earlyRepayment(g);
    const c = g.cash;
    expect(repayLoan(g)).toBe(true);
    expect(g.loan).toBeUndefined();
    expect(g.cash).toBeCloseTo(c - pay, 1);
    // Sans la confiance de la direction, la banque refuse.
    g.board = { trust: 10 };
    expect(borrow(g, 10, 0)).toBe(false);
  });
});

describe('les transferts', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    g.cash = 5000;
    return g;
  };

  it("n'ouvre le mercato qu'en été et en hiver", () => {
    const g = club();
    expect(isWindowOpen(g)).toBe(true);
    expect(windowText(g)).toMatch(/été.*journée 4/);
    g.round = 5;
    expect(isWindowOpen(g)).toBe(false);
    expect(windowText(g)).toMatch(/journée 9/);
    expect(buyListing(g, 0)).toBe(false);
    expect(sellNow(g, squadOf(g, 33)[3].id)).toBe(false);
    g.round = 9;
    expect(isWindowOpen(g)).toBe(true);
  });

  it('achète en plusieurs fois : 40 % tout de suite, le reste sur 9 journées', () => {
    const g = club();
    const price = g.market[0].price;
    const plan = splitPlan(price);
    expect(buyListing(g, 0, true)).toBe(true);
    expect(g.cash).toBeCloseTo(5000 - plan.now, 5);
    expect(g.debts).toHaveLength(1);
    let paid = 0;
    for (let i = 0; i < 9; i++) paid += debtPayments(g);
    expect(paid).toBeCloseTo(plan.total - plan.now, 5);
    expect(g.debts).toBeUndefined();
  });

  it('prête un joueur jusqu’à la fin de la saison, puis le récupère', () => {
    const g = club();
    const p = [...squadOf(g, 33)].filter((x) => x.age <= 30).sort((a, b) => ovr(b) - ovr(a))[0];
    const host = loanDestination(g, p);
    expect(host).not.toBeNull();
    const n = squadOf(g, 33).length;
    expect(lendPlayer(g, p.id)).toBe(true);
    expect(squadOf(g, 33)).toHaveLength(n - 1);
    expect(p.clubId).toBe(host);
    expect(squadOf(g, host!)).toHaveLength(18);
    expect(loanedOut(g)).toHaveLength(1);
    const notes = endLoans(g);
    expect(notes.join(' ')).toMatch(/revient/);
    expect(p.clubId).toBe(33);
    expect(p.loanOut).toBeUndefined();
    expect(squadOf(g, host!)).toHaveLength(18);
  });

  it('emprunte un joueur, puis lève l’option ou le laisse repartir', () => {
    const g = club();
    g.market = g.market.map((l) => ({ ...l, loan: { fee: 5, option: 50 } }));
    const a = g.market[0].player.id;
    const b = g.market[1].player.id;
    expect(borrowListing(g, 0)).toBe(true);
    expect(borrowListing(g, 0)).toBe(true);
    expect(loanedIn(g).map((p) => p.id)).toEqual([a, b]);
    expect(expiring(g).some((p) => p.id === a)).toBe(false);
    expect(exerciseOption(g, a)).toBe(true);
    const kept = g.players.find((p) => p.id === a)!;
    expect(kept.loanIn).toBeUndefined();
    expect(kept.contract).toBe(3);
    endLoans(g);
    expect(g.players.some((p) => p.id === b)).toBe(false);
    expect(g.players.find((p) => p.id === a)!.clubId).toBe(33);
  });
});

describe('les statistiques', () => {
  it('compte les buts attendus de chaque tir, et les chiffres des joueurs et de l’équipe', () => {
    const g = createWorld(4646);
    startCareer(g, 33);
    for (let i = 0; i < 6; i++) completeRound(g);
    const t = g.teamStats!;
    expect(t.played).toBeGreaterThanOrEqual(6);
    expect(t.xgf).toBeGreaterThan(0);
    expect(t.shots).toBeGreaterThan(t.played * 3);
    const squad = squadOf(g, 33);
    // Les tirs comptés par joueur couvrent ceux de l'équipe (championnat et coupes).
    expect(squad.reduce((s, p) => s + (p.shots ?? 0), 0)).toBeGreaterThanOrEqual(t.shots);
    expect(squad.reduce((s, p) => s + p.goals, 0)).toBeGreaterThanOrEqual(t.gf - 1);
    const keeper = squad.find((p) => p.pos === 'G' && p.apps > 0)!;
    expect(keeper.saves ?? 0).toBeGreaterThan(0);
    // Un match : les xG des deux camps égalent la somme des xG des tirs.
    const pm = playerMap(g);
    const r = simulate(createMatch(5, teamInit(g, 0, true), teamInit(g, 1, true)), pm);
    const sum = r.lines!.reduce((s, l) => s + l.xg, 0);
    expect(sum).toBeCloseTo(r.xg![0] + r.xg![1], 1);
    expect(finishingWord(20, 12)).toMatch(/plus que/);
  });
});

describe('primes et clauses libératoires', () => {
  const club = () => {
    const g = createWorld(3737);
    startCareer(g, 33);
    g.cash = 2000;
    return g;
  };

  it('fait baisser le salaire fixe avec une prime ou une clause', () => {
    const g = club();
    const [a, b] = squadOf(g, 33).filter((p) => p.pos === 'A' || p.pos === 'M');
    a.contract = 1;
    b.contract = 1;
    const base = demandOf(g, a).wage;
    expect(renew(g, a.id, 1, 'accept', { bonus: 'but' })).toBe('signed');
    expect(a.wage).toBeCloseTo(base * 0.85, 1);
    expect(a.bonus).toEqual({ kind: 'but', amount: bonusAmount(a.wage!, 'but') });
    expect(renew(g, b.id, 1, 'accept', { clause: 1 })).toBe('signed');
    expect(b.clause).toBeGreaterThan(0);
    expect(b.bonus).toBeUndefined();
  });

  it('paie les primes après le match', () => {
    const g = club();
    const p = squadOf(g, 33)[5];
    p.bonus = { kind: 'but', amount: 2 };
    const cash = g.cash;
    const r = { hg: 2, ag: 0, scorers: [{ playerId: p.id, minute: 10, side: 0 }, { playerId: p.id, minute: 50, side: 0 }], played: [p.id], shots: [5, 2], onTarget: [3, 1], possession: 0.5, pens: null } as MatchResult;
    expect(payBonuses(g, r, 0)).toBe(4);
    expect(g.cash).toBe(cash - 4);
  });

  it('laisse partir un joueur dont un club paie la clause', () => {
    const g = club();
    for (const c of g.clubs) if (c.id !== 33) c.cash = 100000;
    for (const p of squadOf(g, 33)) p.clause = 1;
    const n = squadOf(g, 33).length;
    const cash = g.cash;
    let notes: string[] = [];
    for (let r = 0; r < 4 && notes.length === 0; r++) {
      g.round = r;
      notes = clauseRaids(g);
    }
    expect(notes.join(' ')).toMatch(/clause libératoire/);
    expect(squadOf(g, 33).length).toBeLessThan(n);
    expect(g.cash).toBeGreaterThan(cash);
  });
});

describe("la carrière de l'entraîneur", () => {
  it('construit une réputation à partir du palmarès', () => {
    const g = createWorld(1111);
    startCareer(g, 33);
    expect(reputation(g)).toBe(5);
    g.history.push({ season: 1, division: 3, position: 1, points: 40, outcome: 'champion' });
    g.history.push({ season: 2, division: 2, position: 2, points: 35, outcome: 'promu' });
    g.cupWins.push(2);
    expect(reputation(g)).toBe(5 + 5 + 6 + 8);
    g.history.push({ season: 3, division: 1, position: 10, points: 10, outcome: 'relegue', fired: true });
    expect(reputation(g)).toBe(5 + 5 + 6 + 8 - 8 - 10);
    expect(reputationWord(80)).toBe('une légende');
  });

  it('propose la sélection à un entraîneur réputé, qui joue la Coupe des nations une fois par saison', () => {
    const g = createWorld(2222);
    startCareer(g, 33);
    expect(nationalOffer(g)).toBe(false);
    for (let s = 1; s <= 3; s++) g.history.push({ season: s, division: 0, position: 1, points: 45, outcome: 'champion' });
    expect(reputation(g)).toBeGreaterThanOrEqual(60);
    expect(acceptNational(g)).toBe(true);
    expect(nationalOffer(g)).toBe(false);
    expect(nationalSquad(g)).toHaveLength(18);
    expect(nationalSquad(g).every((p) => !p.nation)).toBe(true);
    expect(playNations(g, playerMap(g))).toBe(true);
    const last = g.national!.last!;
    expect(last.games.length).toBeGreaterThanOrEqual(1);
    expect(last.games.length).toBeLessThanOrEqual(3);
    expect(playNations(g, playerMap(g))).toBe(false);
  });

  it('laisse le sélectionneur choisir ses 18 joueurs, et remplace un blessé à son poste', () => {
    const g = createWorld(2222);
    startCareer(g, 33);
    for (let s = 1; s <= 3; s++) g.history.push({ season: s, division: 0, position: 1, points: 45, outcome: 'champion' });
    acceptNational(g);
    const pool = nationalPool(g);
    const keepers = pool.filter((p) => p.pos === 'G').slice(0, 2);
    // 2 gardiens, puis 16 joueurs de champ choisis en bas de la liste : pas les meilleurs.
    const field = pool.filter((p) => p.pos !== 'G').slice(-16);
    const ids = [...keepers, ...field].map((p) => p.id);
    expect(picksRefusal(g, ids.slice(0, 17))).toMatch(/18 joueurs/);
    expect(picksRefusal(g, [...field.map((p) => p.id), ...pool.filter((p) => p.pos !== 'G').slice(0, 2).map((p) => p.id)])).toMatch(/gardiens/);
    expect(picksRefusal(g, ids)).toBeNull();
    expect(setNationalPicks(g, ids)).toBe(true);
    expect(nationalSquad(g).map((p) => p.id).sort()).toEqual([...ids].sort());
    // Un joueur choisi se blesse : le meilleur disponible à son poste le remplace.
    const hurt = g.players.find((p) => p.id === field[0].id)!;
    hurt.out = 3;
    const squad = nationalSquad(g);
    expect(squad).toHaveLength(18);
    expect(squad.some((p) => p.id === hurt.id)).toBe(false);
    expect(squad.filter((p) => p.pos === hurt.pos)).toHaveLength(field.filter((p) => p.pos === hurt.pos).length);
    // Liste vide : retour à la sélection automatique.
    expect(setNationalPicks(g, [])).toBe(true);
    expect(nationalSquad(g).map((p) => p.id)).toEqual(autoNationalSquad(g).map((p) => p.id));
    // Après la Coupe des nations de la saison, la sélection ne change plus.
    playNations(g, playerMap(g));
    expect(setNationalPicks(g, ids)).toBe(false);
  });

  it('rend fiers les joueurs du club sélectionnés', () => {
    const g = createWorld(2222);
    startCareer(g, 33);
    for (let s = 1; s <= 3; s++) g.history.push({ season: s, division: 0, position: 1, points: 45, outcome: 'champion' });
    acceptNational(g);
    const mine = squadOf(g, 33).filter((p) => p.pos !== 'G').slice(0, 3);
    const auto = autoNationalSquad(g);
    const ids = [...auto.filter((p) => p.pos === 'G'), ...auto.filter((p) => p.pos !== 'G').slice(0, 13), ...mine].map((p) => p.id);
    // Les joueurs du club ne sont peut-être pas dans la sélection automatique : on les ajoute.
    const unique = [...new Set(ids)];
    while (unique.length < 18) unique.push(auto.find((p) => !unique.includes(p.id))!.id);
    expect(setNationalPicks(g, unique.slice(0, 18))).toBe(true);
    const before = mine.map((p) => g.players.find((x) => x.id === p.id)!.morale ?? 60);
    playNations(g, playerMap(g));
    mine.forEach((p, i) => expect(g.players.find((x) => x.id === p.id)!.morale!).toBeGreaterThan(before[i]));
  });

  it('range les actualités dans la boîte de réception, sans bulle', () => {
    const g = createWorld(3333);
    startCareer(g, 33);
    g.notice = null;
    note(g, 'Actualité : test.');
    expect(g.notice).toBeNull();
    expect(g.inbox!.at(-1)!.text).toBe('Actualité : test.');
  });
});

describe('les échanges et le pourcentage à la revente', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    g.cash = 5000;
    return g;
  };
  /** Un club de la même division que le joueur, et un de ses joueurs de champ moyens (pas un joueur clé). */
  const target = (g: ReturnType<typeof club>) => {
    const other = g.clubs.find((c) => c.id !== 33 && c.division === g.clubs[33].division)!;
    const theirs = swapTargets(g, other.id).filter((p) => p.pos !== 'G')[6];
    return { other, theirs };
  };

  it('demande plus pour un joueur clé, et compte moins un joueur qui ne jouerait pas', () => {
    const g = club();
    const { other, theirs } = target(g);
    const star = swapTargets(g, other.id)[0];
    expect(isKeyPlayer(g, star)).toBe(true);
    expect(askValue(g, star)).toBe(Math.round(valueOf(star) * (SWAP_MARGIN + KEY_PREMIUM)));
    expect(askValue(g, theirs)).toBe(Math.round(valueOf(theirs) * SWAP_MARGIN));
    const mine = squadOf(g, 33).filter((p) => p.age < 31).sort((a, b) => ovr(a) - ovr(b));
    const weak = mine.find((p) => !wouldPlay(g, p, theirs));
    if (weak) expect(offerValue(g, weak, theirs)).toBe(Math.round(valueOf(weak) * BENCH_FACTOR));
    const good = mine.at(-1)!;
    expect(offerValue(g, good, theirs, true)).toBe(Math.round(valueOf(good) * (wouldPlay(g, good, theirs) ? 1 : BENCH_FACTOR) * (1 - SELL_ON_DISCOUNT)));
  });

  it("conclut l'échange aux conditions du club, seulement pendant le mercato", () => {
    const g = club();
    const { other, theirs } = target(g);
    const mine = squadOf(g, 33).filter((p) => p.pos === theirs.pos).sort((a, b) => ovr(a) - ovr(b))[0];
    g.round = 5;
    expect(swapTerms(g, theirs.id, mine.id).refusal).toMatch(/mercato/);
    expect(proposeSwap(g, theirs.id, mine.id)).toBe(false);
    g.round = 0;
    const terms = swapTerms(g, theirs.id, mine.id);
    expect(terms.refusal).toBeNull();
    const cash = g.cash;
    const size = squadOf(g, 33).length;
    const theirSize = squadOf(g, other.id).length;
    expect(proposeSwap(g, theirs.id, mine.id)).toBe(true);
    expect(g.cash).toBeCloseTo(cash - terms.cash, 5);
    expect(squadOf(g, 33)).toHaveLength(size);
    expect(squadOf(g, other.id)).toHaveLength(theirSize);
    const arrived = g.players.find((p) => p.id === theirs.id)!;
    expect(arrived.clubId).toBe(33);
    expect(arrived.contract).toBeGreaterThan(0);
    expect(g.players.find((p) => p.id === mine.id)!.clubId).toBe(other.id);
    expect(g.mercato.filter((m) => m.swap)).toHaveLength(2);
  });

  it("fait payer au club une partie de la différence quand ton joueur vaut plus, dans la limite de sa caisse", () => {
    const g = club();
    const { other, theirs } = target(g);
    const best = [...squadOf(g, 33)].filter((p) => p.age < 31).sort((a, b) => valueOf(b) - valueOf(a))[0];
    const surplus = offerValue(g, best, theirs) - askValue(g, theirs);
    if (surplus <= 0) return;
    other.cash = 100000;
    expect(swapTerms(g, theirs.id, best.id).cash).toBe(-Math.floor(surplus * SURPLUS_SHARE));
    other.cash = 0;
    expect(swapTerms(g, theirs.id, best.id).cash).toBe(0);
  });

  it("refuse l'échange si ta caisse ne couvre pas le complément", () => {
    const g = club();
    const { theirs } = target(g);
    const weakest = [...squadOf(g, 33)].sort((a, b) => valueOf(a) - valueOf(b))[0];
    g.cash = 0;
    const terms = swapTerms(g, theirs.id, weakest.id);
    expect(terms.cash).toBeGreaterThan(0);
    expect(terms.refusal).toMatch(/caisse/);
  });

  it('verse le pourcentage à la revente une seule fois, quand le club revend le joueur', () => {
    const g = club();
    const p = squadOf(g, 33)[8];
    const buyer = g.clubs.find((c) => c.id !== 33 && c.division === g.clubs[33].division)!;
    buyer.cash = 100000;
    g.offer = { playerId: p.id, clubId: buyer.id, amount: 200, countered: false };
    const cash = g.cash;
    expect(answerOffer(g, 'accept', true)).toBe(true);
    expect(g.cash).toBeCloseTo(cash + sellOnAmount(200), 5);
    const sold = g.players.find((x) => x.id === p.id)!;
    expect(sold.sellOn).toEqual({ clubId: 33, pct: SELL_ON_PCT });
    expect(sellOnPlayers(g).map((x) => x.id)).toContain(p.id);
    // Le club le revend 500 k€ : 20 % pour toi.
    const third = g.clubs.find((c) => c.id !== 33 && c.id !== buyer.id && c.division < DIVISIONS)!;
    const before = g.cash;
    logMove(g, sold, buyer.id, third.id, 500);
    expect(g.cash).toBeCloseTo(before + 500 * SELL_ON_PCT, 5);
    expect(sold.sellOn).toBeUndefined();
    logMove(g, sold, third.id, buyer.id, 500);
    expect(g.cash).toBeCloseTo(before + 500 * SELL_ON_PCT, 5);
  });

  it('perd le pourcentage si le joueur part libre', () => {
    const g = club();
    const p = { ...squadOf(g, 33)[8], sellOn: { clubId: 33, pct: SELL_ON_PCT }, clubId: 40 };
    logMove(g, p, 40, FREE, 0);
    expect(p.sellOn).toBeUndefined();
  });
});

describe('les salaires et contrats des clubs rivaux', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    return g;
  };
  const rival = (g: ReturnType<typeof club>) => g.clubs.find((c) => c.id !== 33 && c.division === 1)!;

  it('donne une taille à chaque club rival, entre 0,75 et 1,3', () => {
    const g = club();
    for (const c of g.clubs.filter((x) => x.id !== 33 && x.division < DIVISIONS)) {
      expect(c.stature).toBeGreaterThanOrEqual(0.75);
      expect(c.stature).toBeLessThanOrEqual(1.3);
      expect(statureOf(g, c)).toBe(c.stature);
      expect(c.cashStart).toBe(c.cash);
    }
  });

  it('fait payer les salaires, sauf ceux des stars payées par des investisseurs', () => {
    const g = club();
    const c = rival(g);
    const squad = squadOf(g, c.id);
    const bill = aiWageBill(g, c.id);
    expect(bill).toBeCloseTo(squad.reduce((s, p) => s + p.wage!, 0), 1);
    squad[0].investor = true;
    expect(aiWageBill(g, c.id)).toBeCloseTo(bill - squad[0].wage!, 1);
  });

  it('retire de la caisse les salaires de la saison : un club qui paie plus finit plus pauvre', () => {
    const a = club();
    const b = structuredClone(a);
    const c = rival(b);
    const extra = 10;
    squadOf(b, c.id)[0].wage! += extra;
    const places = new Map<number, { division: number; position: number }>();
    a.clubs.forEach((x) => places.set(x.id, { division: x.division, position: 5 }));
    aiSeasonFinances(a, places, makeRng(1));
    aiSeasonFinances(b, places, makeRng(1));
    // Les recettes ne dépendent pas des salaires : tout ce qu'il paie en plus sort de sa caisse (ou de ce qu'il
    // aurait investi dans ses installations).
    const spent = (x: typeof a) => x.clubs[c.id].cash! + x.clubs[c.id].books!.invest;
    expect(spent(a) - spent(b)).toBeGreaterThan(extra * ROUNDS - 2);
    expect(spent(a) - spent(b)).toBeLessThanOrEqual(extra * ROUNDS + 2);
    expect(b.clubs[c.id].books!.wages - a.clubs[c.id].books!.wages).toBe(extra * ROUNDS);
  });

  it('prolonge les joueurs utiles, laisse partir les vieux, et garde 18 joueurs', () => {
    const g = club();
    const c = rival(g);
    const squad = squadOf(g, c.id).sort((x, y) => ovr(y) - ovr(x));
    const size = squad.length;
    const useful = squad[5];
    useful.contract = 1;
    useful.age = 25;
    const old = squad[8];
    old.contract = 1;
    old.age = 34;
    const later = squad[10];
    later.contract = 3;
    const freed = aiContractsSeasonEnd(g, makeRng(7));
    expect(freed.map((p) => p.id)).toContain(old.id);
    expect(g.free.some((a) => a.player.id === old.id) || freed.some((p) => p.id === old.id)).toBe(true);
    expect(squadOf(g, c.id)).toHaveLength(size);
    expect(g.players.find((p) => p.id === later.id)!.contract).toBe(2);
    const kept = g.players.find((p) => p.id === useful.id);
    // Un bon joueur refuse parfois de prolonger : sinon il signe 2 à 4 saisons au salaire du marché.
    if (kept) {
      expect(kept.contract).toBeGreaterThanOrEqual(2);
      expect(kept.wage).toBe(marketWage(kept));
    }
  });

  it('fait avancer les contrats des clubs rivaux à chaque fin de saison', () => {
    const g = club();
    const c = rival(g);
    const p = squadOf(g, c.id).find((x) => (x.contract ?? 0) >= 3)!;
    const before = p.contract!;
    for (let r = 0; r < ROUNDS; r++) completeRound(g);
    endSeason(g);
    const after = g.players.find((x) => x.id === p.id);
    if (after && after.clubId === c.id) expect(after.contract).toBe(before - 1);
  });
});

describe('sauvegarde : salaires des clubs rivaux', () => {
  it("donne contrats et taille aux clubs rivaux d'une sauvegarde plus ancienne", () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    for (const p of g.players) if (p.clubId !== 33) {
      delete p.contract;
      delete p.wage;
    }
    for (const c of g.clubs) delete c.stature;
    const back = readSaveFile(JSON.stringify({ state: { game: g }, version: 11 }));
    const rival = back.game.clubs.find((c) => c.id !== 33 && c.division < DIVISIONS)!;
    expect(rival.stature).toBeGreaterThan(0);
    expect(back.game.players.filter((p) => p.clubId === rival.id).every((p) => (p.contract ?? 0) >= 1 && p.wage !== undefined)).toBe(true);
    expect(back.game.version).toBe(SAVE_VERSION);
  });
});

describe('le marché des joueurs libres', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    return g;
  };

  it("fait partir le plus faible joueur du poste, pas un titulaire, quand un club rival recrute", () => {
    const g = club();
    const c = g.clubs.find((x) => x.id !== 33 && x.division === 1)!;
    const defenders = squadOf(g, c.id).filter((p) => p.pos === 'D').sort((a, b) => ovr(a) - ovr(b));
    const newcomer = squadOf(g, 33).find((p) => p.pos === 'D')!;
    const size = squadOf(g, c.id).length;
    joinAiClub(g, { ...newcomer }, c.id);
    expect(squadOf(g, c.id)).toHaveLength(size);
    expect(g.free.at(-1)!.player.id).toBe(defenders[0].id);
    for (const d of defenders.slice(1)) expect(g.players.find((p) => p.id === d.id)!.clubId).toBe(c.id);
  });

  it('fait signer aussitôt une partie des joueurs libérés en fin de saison', () => {
    const g = club();
    const season = g.season;
    for (let r = 0; r < ROUNDS; r++) completeRound(g);
    endSeason(g);
    const rush = g.mercato.filter((m) => m.season === season && m.round >= ROUNDS && m.from === FREE && m.to >= 0);
    expect(rush.length).toBeGreaterThan(0);
  });
});

describe('les jeunes qui percent et le pourcentage à la revente', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    g.cash = 5000;
    return g;
  };

  it("garde 20 % de la prochaine revente sur une vente immédiate, au prix de 10 % de moins", () => {
    const g = club();
    for (const c of g.clubs) if (c.id !== 33) c.cash = 100000;
    const p = squadOf(g, 33).find((x) => x.age <= 23) ?? squadOf(g, 33)[10];
    const price = quickSalePrice(p, g);
    const cash = g.cash;
    expect(sellNow(g, p.id, true)).toBe(true);
    expect(g.cash).toBeCloseTo(cash + sellOnAmount(price), 5);
    expect(g.players.find((x) => x.id === p.id)!.sellOn).toEqual({ clubId: 33, pct: SELL_ON_PCT });
  });

  it('fait monter un jeune qui perce dans la division du dessus, et te verse ton pourcentage', () => {
    const g = club();
    // Un jeune de Division 2, parmi les meilleurs de son club, au niveau de la Division 1 ; c'est un de tes anciens joueurs.
    const seller = g.clubs.find((c) => c.id !== 33 && c.division === 1)!;
    const p = squadOf(g, seller.id).sort((a, b) => ovr(b) - ovr(a))[0];
    p.age = 20;
    p.att = p.def = p.phy = p.men = 80;
    p.sellOn = { clubId: 33, pct: SELL_ON_PCT };
    for (const c of g.clubs) if (c.division === 0 && c.id !== 33) c.cash = 100000;
    const cash = g.cash;
    // Une chance sur deux à chaque essai : on essaie plusieurs graines.
    for (let seed = 1; seed < 40 && g.players.find((x) => x.id === p.id)!.clubId === seller.id; seed++) risingStars(g, makeRng(seed));
    const moved = g.players.find((x) => x.id === p.id)!;
    expect(g.clubs[moved.clubId].division).toBe(0);
    expect(moved.contract).toBeGreaterThanOrEqual(2);
    expect(moved.sellOn).toBeUndefined();
    expect(g.cash).toBeGreaterThan(cash);
    expect(squadOf(g, seller.id)).toHaveLength(18);
  });
});

describe('la boîte de réception, seul endroit des messages', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    return g;
  };

  it('garde les messages importants à traiter jusqu’à ce qu’on les marque comme lus', () => {
    const g = club();
    expect(isImportant('Hugo Pradel est blessé : 2 matchs d’absence.')).toBe(true);
    expect(isImportant('Mercato : un transfert sans importance.')).toBe(false);
    tell(g, 'Hugo Pradel est blessé : 2 matchs d’absence.', 'Les supporters chantent.');
    expect(toHandle(g).map((m) => m.text)).toEqual(['Hugo Pradel est blessé : 2 matchs d’absence.']);
    // Fermer la boîte : le reste est lu, le message important reste à traiter.
    markAllRead(g, false);
    expect(unread(g)).toBe(1);
    markRead(g, toHandle(g)[0].id);
    expect(toHandle(g)).toHaveLength(0);
    expect(unread(g)).toBe(0);
  });

  it('ne jette jamais un message à traiter quand la boîte est pleine', () => {
    const g = club();
    tell(g, 'Hugo Pradel est blessé : 2 matchs d’absence.');
    for (let i = 0; i < 200; i++) tell(g, `Message ordinaire ${i}.`);
    expect(g.inbox!.length).toBeLessThanOrEqual(120);
    expect(toHandle(g)).toHaveLength(1);
  });

  it('résume chaque match du club : résultat, classement, argent de la journée', () => {
    const g = club();
    for (let r = 0; r < 3; r++) completeRound(g);
    const summaries = g.inbox!.filter((m) => m.summary && m.text.startsWith('Journée'));
    expect(summaries).toHaveLength(3);
    // Les matchs de coupe ont aussi leur résumé.
    for (const m of g.inbox!.filter((x) => x.summary && x.text.startsWith('Coupe'))) expect(m.text).toMatch(/· (qualifié pour le tour suivant|éliminé).$/);
    expect(summaries[0].text).toMatch(/^Journée 1 : (victoire|défaite|match nul) \d+-\d+ (contre|chez) .+ · \d+(er|e) du classement · caisse [+−]/);
  });

  it("annonce une offre reçue dans la boîte de réception", () => {
    const g = club();
    for (const c of g.clubs) if (c.id !== 33) c.cash = 100000;
    for (let r = 0; r < 4 && !g.offer; r++) completeRound(g);
    if (!g.offer) return;
    const last = g.inbox!.filter((m) => m.text.startsWith('Offre reçue'));
    expect(last.length).toBeGreaterThan(0);
    expect(last.at(-1)!.important).toBe(true);
  });
});

describe('les messages à traiter ne restent pas indéfiniment', () => {
  it('redevient un message ordinaire après 2 journées, ou quand l’offre est réglée', () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    tell(g, 'Hugo Pradel est blessé : 1 match d’absence.');
    expect(toHandle(g)).toHaveLength(1);
    g.round += 3;
    expect(toHandle(g)).toHaveLength(0);
    markAllRead(g, false);
    expect(unread(g)).toBe(0);
    g.offer = { playerId: squadOf(g, 33)[5].id, clubId: 0, amount: 100, countered: false };
    tell(g, 'Offre reçue : un club propose 100 k€ pour un joueur. Réponds avant le prochain match.');
    expect(toHandle(g)).toHaveLength(1);
    g.offer = null;
    expect(toHandle(g)).toHaveLength(0);
  });
});

describe('les règles des messages', () => {
  /** Un exemple réel par règle, dans l'ordre de MESSAGE_RULES. */
  const SAMPLES = [
    'Offre reçue : Avenir Vauxclair propose 277 k€ pour Erwan Renard. Réponds avant le prochain match.',
    "Hugo Pradel est blessé : 2 matchs d'absence.",
    'Ultimatum de la direction : confiance 24/100. Sans redressement, tu seras remercié en fin de saison.',
    'La direction te remercie (confiance 18/100). Tu rebondis à FC Lac-Vermeil.',
    "Rachat du club : Altitude Capital (fonds d'investissement) devient propriétaire et injecte 150 k€. Il vise une place de mieux au classement, et veut voir la caisse grossir à chaque saison.",
    'Caisse dans le rouge : la direction vend Hugo Pradel pour 120 k€.',
    'Avenir Montsérac paie la clause libératoire de Bilal Le Gall (900 k€) : il quitte le club.',
    "Promesse non tenue : Erwan Renard (3 matchs sur 8 promis) t'en veut.",
    'Contrats : 3 joueurs en fin de contrat (Pradel, Bamba, Renard). Prolonge-les avant la fin de la saison, sinon ils partiront libres.',
    'Ton scout rentre du Brésil avec 4 joueurs à étudier (Marché › Scout).',
    'Moussa Ferreira est suspendu pour le prochain match (3 cartons jaunes).',
    'Fin de contrat : Pablo Lambert (niveau 81, 22 ans) quitte Stade Haute-Vigne libre. Marché › Libres.',
    'Fin de contrat : Hugo Pradel, Amadou Bamba quittent le club libres.',
    'Fin de contrat : Sofiane Kanouté (niveau 82) quitte Olympique Lormière et signe aussitôt à Avenir Montsérac.',
    'Racing Lussange te souffle Diego Silva, repéré par ton scout.',
    'Avenir Montsérac revend Sofiane Fournier : ton pourcentage à la revente (20 %) te rapporte 43 k€.',
    'Échange conclu avec Avenir Montsérac : Seydou Picard arrive, Sofiane Fournier part (tu ajoutes 184 k€).',
    'Erwan Renard est prêté à Racing Grisemont (Division 2) jusqu’à la fin de la saison.',
    "Jules Barbier a fini sa reconversion : défenseur hier, milieu aujourd'hui (niveau 74).",
    'Capacités : Hugo Pradel passe au niveau argent en Frappe de loin.',
    "Pour garder 16 joueurs, la direction a prolongé d'un an Bamba, Renard.",
    'Staff : ton kiné évite une blessure à Hugo Pradel.',
    'Prix de la Division 4 : joueur de la saison Hugo Pradel (ton club) ; 2 de tes joueurs dans le onze type (H. Pradel, A. Bamba).',
    'Trophée débloqué : Pépite !',
    "Coupe d'Europe : tu élimines Real Brumal et te qualifies pour les quarts de finale. Prime : 200 k€.",
    'Coupe : tu es éliminé en huitièmes de finale par Racing Lussange.',
    'La France remporte la Coupe des nations ! Ta réputation grimpe.',
    'Fin des travaux : le stade passe au niveau 4, toutes ses tribunes sont ouvertes.',
    'Sponsors : Kervo verse 45 k€ de prime (marquer 26 buts en championnat).',
    'La banque te prête 120 k€ : 7,4 k€ à rembourser à chaque journée pendant 18 journées.',
    'La direction débloque un budget de 90 k€ pour les transferts. Elle attend des résultats en retour.',
    "La direction relève le budget de salaires de 1,2 k€ par journée (13,4 k€ en tout) jusqu'à la fin de la saison. Elle attend des résultats en retour.",
    'Objectifs de la direction : 2 sur 3 atteints, prime de 108 k€.',
    'Nouveau rival cette saison : Racing Lussange.',
    'Mercato : Pablo Lambert (niveau 81) quitte Stade Haute-Vigne pour Racing Lussange (520 k€).',
    'Un jeune du centre de formation attire déjà les regards.',
    'Bienvenue à US Saint-Aldric ! Tu peux personnaliser ton club (nom, couleurs, blason) dans Gestion › Identité.',
  ];

  it('a un exemple pour chaque règle, reconnu par cette règle et pas par une autre avant elle', () => {
    expect(SAMPLES).toHaveLength(MESSAGE_RULES.length);
    SAMPLES.forEach((text, i) => expect(ruleOf(text), text).toBe(MESSAGE_RULES[i]));
  });

  it('laisse les messages ordinaires sans bouton ni urgence', () => {
    for (const text of ["Issa Carpentier apprécie l'attention, même si tout va bien pour lui.", 'Partie reprise depuis ton fichier de sauvegarde.']) {
      expect(ruleOf(text)).toBeUndefined();
      expect(isImportant(text)).toBe(false);
    }
  });

  it('envoie les résumés de match vers le classement, la Coupe ou la Coupe d’Europe', () => {
    const at = (text: string) => targetOf({ id: 1, season: 1, round: 0, text, read: false, summary: true });
    expect(at('Journée 3 : victoire 2-0 contre X · 1er du classement.')).toBe('classement');
    expect(at('Coupe, huitièmes de finale : 2-1 contre X · qualifié pour le tour suivant.')).toBe('coupe');
    expect(at("Coupe d'Europe, quarts de finale : 0-1 chez X · éliminé.")).toBe('europe');
  });

  it('rappelle à la trêve les joueurs en fin de contrat', () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    const n = expiring(g).length;
    const text = contractsReminder(g);
    if (n === 0) expect(text).toBeNull();
    else {
      expect(text).toMatch(new RegExp(`^Contrats : ${n} joueur`));
      expect(isImportant(text!)).toBe(true);
    }
  });
});

describe('les suspensions et la prime de fin de saison', () => {
  it("ne met pas une suspension dans « à traiter », mais lui garde son bouton ; la prime mène aux finances", () => {
    expect(isImportant('Moussa Ferreira est suspendu pour le prochain match (3 cartons jaunes).')).toBe(false);
    expect(ruleOf('Moussa Ferreira est suspendu pour le prochain match (3 cartons jaunes).')?.target).toBe('compo');
    expect(ruleOf('Prime de fin de saison : 240 k€.')?.target).toBe('finances');
  });
});

describe("l'identité du club", () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    return g;
  };

  it('change le nom, l’abréviation, les couleurs et le blason, et annonce le nouveau nom', () => {
    const g = club();
    const before = g.clubs[33].name;
    const ok = setIdentity(g, 33, { name: '  Les   Aigles de Brume ', short: 'agb', colors: ['#1D428A', '#FFD100'], pattern: 'rayures' });
    expect(ok).toBe(true);
    expect(g.clubs[33]).toMatchObject({ name: 'Les Aigles de Brume', short: 'AGB', colors: ['#1d428a', '#ffd100'], pattern: 'rayures' });
    expect(g.inbox!.at(-1)!.text).toBe(`${before} s'appelle désormais Les Aigles de Brume (AGB).`);
    expect(identityOf(g.clubs[33]).pattern).toBe('rayures');
  });

  it('refuse un nom ou une abréviation déjà pris, trop courts, ou deux couleurs trop proches', () => {
    const g = club();
    const mine = identityOf(g.clubs[33]);
    const other = g.clubs.find((c) => c.id !== 33 && !c.country)!;
    expect(identityRefusal(g, 33, mine)).toBeNull();
    expect(identityRefusal(g, 33, { ...mine, name: other.name.toUpperCase() })).toMatch(/déjà ce nom/);
    expect(identityRefusal(g, 33, { ...mine, short: other.short })).toMatch(/abréviation/);
    expect(identityRefusal(g, 33, { ...mine, name: 'AB' })).toMatch(/3 à 24/);
    expect(identityRefusal(g, 33, { ...mine, short: 'A' })).toMatch(/2 à 4/);
    expect(identityRefusal(g, 33, { ...mine, name: 'FC <script>' })).toMatch(/lettres/);
    expect(identityRefusal(g, 33, { ...mine, colors: ['#ffffff', '#f5f5f5'] })).toMatch(/se ressemblent/);
    expect(setIdentity(g, 33, { ...mine, colors: ['#ffffff', '#f5f5f5'] })).toBe(false);
  });

  it('accepte les couleurs de départ de tous les clubs, et propose une abréviation d’après le nom', () => {
    const g = club();
    for (const c of g.clubs.filter((x) => !x.country)) expect(contrast(c.colors[0], c.colors[1])).toBeGreaterThanOrEqual(2.2);
    expect(suggestShort('Racing Club de Brumeval')).toBe('BRU');
    expect(suggestShort('Les Aigles de Brume')).toBe('AB');
    expect(cleanIdentity({ name: ' X  Y ', short: ' ab ', colors: ['#AAAAAA', '#000000'], pattern: 'uni' }).short).toBe('AB');
  });
});

describe('proposer un joueur à un club', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    for (const c of g.clubs) if (c.id !== 33 && c.cash !== undefined) c.cash = 100000;
    return g;
  };
  /** Un joueur du club, et un club où il serait titulaire. */
  const setup = () => {
    const g = club();
    const p = [...squadOf(g, 33)].filter((x) => x.age < 31).sort((a, b) => ovr(b) - ovr(a))[0];
    const buyer = proposalClubs(g).find((c) => clubView(g, p, c).interest === 'fort')!;
    return { g, p, buyer, max: clubView(g, p, buyer).max };
  };

  it('dit l’intérêt de chaque club, et ce qu’il paierait au plus (sa valeur pour un titulaire)', () => {
    const { g, p, buyer, max } = setup();
    expect(buyer).toBeDefined();
    expect(max).toBe(Math.floor(valueOf(p) * 0.9));
    const weak = [...squadOf(g, 33)].sort((a, b) => ovr(a) - ovr(b))[0];
    const top = proposalClubs(g).find((c) => c.division === 0)!;
    expect(clubView(g, weak, top).interest).toBe('aucun');
  });

  it('accepte un prix raisonnable : l’argent arrive, le joueur part', () => {
    const { g, p, buyer, max } = setup();
    const cash = g.cash;
    expect(proposeSale(g, p.id, buyer.id, max)).toEqual({ kind: 'accepte', amount: max });
    expect(g.cash).toBeCloseTo(cash + max, 5);
    expect(g.players.find((x) => x.id === p.id)!.clubId).toBe(buyer.id);
    expect(g.inbox!.at(-1)!.text).toMatch(/après ta proposition/);
  });

  it('négocie : le club fait une offre qui monte à chaque tour, et l’on peut l’accepter', () => {
    const { g, p, buyer, max } = setup();
    const first = proposeSale(g, p.id, buyer.id, Math.round(max * 1.5));
    expect(first).toEqual({ kind: 'contre', amount: Math.floor(max * 0.8), tries: 1, left: 3 });
    const second = proposeSale(g, p.id, buyer.id, Math.round(max * 1.3));
    expect(second).toEqual({ kind: 'contre', amount: Math.floor(max * 0.88), tries: 2, left: 2 });
    expect(pendingCounter(g)!.history).toHaveLength(2);
    const cash = g.cash;
    expect(answerCounter(g, true)).toBe(true);
    expect(g.cash).toBeCloseTo(cash + Math.floor(max * 0.88), 5);
    expect(g.players.find((x) => x.id === p.id)!.clubId).toBe(buyer.id);
  });

  it('vend à ton prix dès qu’il tient dans ce que le club peut payer, même en cours de négociation', () => {
    const { g, p, buyer, max } = setup();
    proposeSale(g, p.id, buyer.id, Math.round(max * 1.4));
    expect(proposeSale(g, p.id, buyer.id, max)).toEqual({ kind: 'accepte', amount: max });
    expect(pendingCounter(g)).toBeNull();
  });

  it('rompt après 4 propositions sans accord, et le club ne revient pas pendant ce mercato', () => {
    const { g, p, buyer, max } = setup();
    for (let i = 0; i < 3; i++) expect(proposeSale(g, p.id, buyer.id, Math.round(max * 1.3)).kind).toBe('contre');
    const last = proposeSale(g, p.id, buyer.id, Math.round(max * 1.2));
    expect(last.kind).toBe('rupture');
    expect(last.kind === 'rupture' && last.reason).toMatch(/4 propositions/);
    expect(pendingCounter(g)).toBeNull();
    const again = proposeSale(g, p.id, buyer.id, 1);
    expect(again.kind === 'refuse' && again.reason).toMatch(/déjà reçu une proposition/);
    // Au mercato suivant, on peut réessayer.
    g.round = 8;
    expect(alreadyTried(g, p.id, buyer.id)).toBe(false);
  });

  it('compte double un prix plus de deux fois trop haut', () => {
    const { g, p, buyer, max } = setup();
    expect(proposeSale(g, p.id, buyer.id, max * 3)).toMatchObject({ kind: 'contre', tries: 2, left: 2 });
  });

  it('laisse rompre les négociations', () => {
    const { g, p, buyer, max } = setup();
    proposeSale(g, p.id, buyer.id, Math.round(max * 1.3));
    expect(answerCounter(g, false)).toBe(false);
    expect(pendingCounter(g)).toBeNull();
    expect(alreadyTried(g, p.id, buyer.id)).toBe(true);
    expect(g.players.find((x) => x.id === p.id)!.clubId).toBe(33);
  });

  it('laisse expirer la contre-offre au match suivant', () => {
    const { g, p, buyer, max } = setup();
    proposeSale(g, p.id, buyer.id, Math.round(max * 1.15));
    completeRound(g);
    expect(pendingCounter(g)).toBeNull();
    expect(answerCounter(g, true)).toBe(false);
    expect(g.players.find((x) => x.id === p.id)!.clubId).toBe(33);
  });
});

describe('le marché sature aussi pour les propositions', () => {
  it('baisse le prix accepté au-delà de 2 ventes à ton initiative pendant le mercato', () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    for (const c of g.clubs) if (c.id !== 33 && c.cash !== undefined) c.cash = 100000;
    const p = [...squadOf(g, 33)].filter((x) => x.age < 31).sort((a, b) => ovr(b) - ovr(a))[0];
    const buyer = proposalClubs(g).find((c) => clubView(g, p, c).interest === 'fort')!;
    const before = clubView(g, p, buyer).max;
    g.quickSold = { window: `${g.season}-ete`, count: 2 };
    expect(clubView(g, p, buyer).max).toBe(Math.floor(valueOf(p) * 0.9 * 0.8));
    expect(clubView(g, p, buyer).max).toBeLessThan(before);
  });
});

describe('proposer un joueur à l’étranger', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    ensureForeignClubs(g);
    return g;
  };

  it('propose aussi les grands clubs étrangers et les clubs du bout du monde, toujours preneurs', () => {
    const g = club();
    const clubs = proposalClubs(g);
    expect(clubs.some((c) => c.country && !WORLD_BUYERS.includes(c))).toBe(true);
    expect(clubs.filter((c) => WORLD_BUYERS.includes(c))).toHaveLength(WORLD_BUYERS.length);
    const p = squadOf(g, 33)[4];
    const world = WORLD_BUYERS[0];
    // Toujours preneur, tant qu'il lui reste du budget : de 85 % à 135 % de la valeur (moins pour un joueur de 31 ans ou plus).
    const view = clubView(g, p, world);
    const age = p.age >= 31 ? 0.8 : 1;
    expect(['fort', 'moyen']).toContain(view.interest);
    expect(view.max).toBeGreaterThanOrEqual(Math.floor(valueOf(p) * 0.85 * age));
    expect(view.max).toBeLessThanOrEqual(Math.floor(valueOf(p) * 1.35 * age));
  });

  it('fait quitter le championnat au joueur vendu au bout du monde', () => {
    const g = club();
    const p = squadOf(g, 33)[4];
    const world = WORLD_BUYERS[1];
    const max = clubView(g, p, world).max;
    const cash = g.cash;
    expect(proposeSale(g, p.id, world.id, max)).toEqual({ kind: 'accepte', amount: max });
    expect(g.cash).toBeCloseTo(cash + max, 5);
    expect(g.players.some((x) => x.id === p.id)).toBe(false);
    expect(g.inbox!.at(-1)!.text).toContain(`${world.name} (${world.country})`);
    expect(buyerOf(g, world.id)).toBe(world);
  });

  it('fait entrer le joueur dans l’effectif d’un grand club étranger, sans gonfler les joueurs libres du pays', () => {
    const g = club();
    const p = [...squadOf(g, 33)].sort((a, b) => ovr(b) - ovr(a))[0];
    // Un joueur du niveau d'un grand club étranger, à un prix que sa caisse peut suivre.
    p.att = p.def = p.phy = p.men = 84;
    p.age = 28;
    const foreign = proposalClubs(g).find((c) => isAbroad(c) && !WORLD_BUYERS.includes(c) && clubView(g, p, c).interest === 'fort')!;
    expect(foreign).toBeDefined();
    const size = squadOf(g, foreign.id).length;
    const free = g.free.length;
    const max = clubView(g, p, foreign).max;
    const kitty = cashOf(g, foreign.id);
    expect(proposeSale(g, p.id, foreign.id, max).kind).toBe('accepte');
    // Le club étranger a payé de sa caisse.
    expect(cashOf(g, foreign.id)).toBeCloseTo(kitty - max, 5);
    expect(g.players.find((x) => x.id === p.id)!.clubId).toBe(foreign.id);
    expect(squadOf(g, foreign.id)).toHaveLength(size);
    expect(g.free).toHaveLength(free);
  });
});

describe('des sélections nationales qui varient', () => {
  const famous = () => {
    const g = createWorld(2222);
    startCareer(g, 33);
    for (let s = 1; s <= 3; s++) g.history.push({ season: s, division: 0, position: 1, points: 45, outcome: 'champion' });
    return g;
  };

  it('propose une sélection qui change d’une saison à l’autre et suit la formation du club', () => {
    const g = famous();
    acceptNational(g);
    const a = autoNationalSquad(g).map((p) => p.id);
    g.season += 1;
    const b = autoNationalSquad(g).map((p) => p.id);
    expect(a).toHaveLength(18);
    expect(new Set(a).size).toBe(18);
    expect(a.filter((id) => !b.includes(id)).length).toBeGreaterThan(0);
    // 4-3-3, 4-4-2… : au moins 1,6 joueur par poste de titulaire (arrondi en dessous).
    const slots = slotsOf(g.clubs[33].tactic.formation).filter((x) => x !== 'G');
    const squad = autoNationalSquad(g);
    for (const pos of ['D', 'M', 'A'] as const) {
      expect(squad.filter((p) => p.pos === pos).length).toBeGreaterThanOrEqual(Math.floor((slots.filter((x) => x === pos).length * 16) / slots.length));
    }
  });

  it('fait appeler la France et un autre pays, qui change selon les saisons', () => {
    const g = famous();
    const seen = new Set<string>();
    for (let s = 0; s < 8; s++) {
      const offers = nationalOffers(g);
      expect(offers[0].id).toBe('fr');
      expect(offers).toHaveLength(2);
      seen.add(offers[1].id);
      g.season += 1;
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('permet de diriger un autre pays, avec ses propres joueurs', () => {
    const g = famous();
    const other = nationalOffers(g)[1];
    expect(acceptNational(g, other.id)).toBe(true);
    expect(nationOf(g).id).toBe(other.id);
    const squad = nationalSquad(g);
    expect(squad).toHaveLength(18);
    expect(squad.every((p) => p.nation === other.id || g.clubs[p.clubId]?.country === other.name)).toBe(true);
    expect(playNations(g, playerMap(g))).toBe(true);
    expect(g.national!.last!.games.length).toBeGreaterThanOrEqual(1);
    expect(g.national!.last!.games.every((m) => m.opp !== other.name)).toBe(true);
  });

  it('tire les adversaires dans une trentaine de pays, et laisse une autre fédération te débaucher', () => {
    const g = famous();
    acceptNational(g);
    const rivals = rivalNations(g);
    expect(rivals.length).toBeGreaterThanOrEqual(25);
    expect(rivals).not.toContain('France');
    // Une saison sur trois environ, une autre fédération appelle.
    let switched = false;
    for (let s = 0; s < 12 && !switched; s++) {
      const offers = nationalOffers(g);
      if (offers.length) switched = acceptNational(g, offers[0].id);
      else g.season += 1;
    }
    expect(switched).toBe(true);
    expect(nationOf(g).id).not.toBe('fr');
  });
});

describe('la négociation partout où il y a une vente', () => {
  const club = () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    g.cash = 5000;
    for (const c of g.clubs) if (c.id !== 33 && c.cash !== undefined) c.cash = 100000;
    return g;
  };
  const elite = (p: Player) => {
    p.att = p.def = p.phy = p.men = 96;
    return p;
  };

  it('fait avancer l’autre partie vers sa limite, sans recul, et rompt après 4 propositions', () => {
    const g = club();
    // L'autre partie achète : elle offre 100 et ira jusqu'à 150.
    let t = haggleTurn(g, null, 200, 100, 150, false);
    expect(t.outcome).toEqual({ kind: 'contre', offer: 118, tries: 1, left: 3 });
    t = haggleTurn(g, t.state, 190, 100, 150, false);
    expect(t.outcome).toMatchObject({ kind: 'contre', offer: 133, tries: 2 });
    expect(haggleTurn(g, t.state, 150, 100, 150, false).outcome).toEqual({ kind: 'accord', price: 150 });
    t = haggleTurn(g, t.state, 180, 100, 150, false);
    expect(haggleTurn(g, t.state, 180, 100, 150, false).outcome).toEqual({ kind: 'rupture' });
    // Une demande démesurée compte double.
    expect(haggleTurn(g, null, 400, 100, 150, false).outcome).toMatchObject({ tries: 2 });
    // L'autre partie vend : son prix baisse vers sa limite.
    expect(haggleTurn(g, null, 60, 100, 80, true).outcome).toEqual({ kind: 'contre', offer: 93, tries: 1, left: MAX_TRIES - 1 });
  });

  it('négocie une offre reçue : vente au-dessus de l’offre de départ, ou offre retirée après 4 propositions', () => {
    const g = club();
    const p = squadOf(g, 33)[6];
    const limit = offerLimit(g, p, 20, 100);
    expect(limit).toBe(120);
    g.offer = { playerId: p.id, clubId: 20, amount: 100, countered: false, open: 100, limit };
    expect(negotiateOffer(g, 140)).toMatchObject({ kind: 'contre', offer: 107 });
    expect(g.offer!.amount).toBe(107);
    const cash = g.cash;
    expect(negotiateOffer(g, 118)).toEqual({ kind: 'accord', price: 118 });
    expect(g.cash).toBeCloseTo(cash + 118, 5);
    expect(g.offer).toBeNull();
    const q = squadOf(g, 33)[7];
    g.offer = { playerId: q.id, clubId: 20, amount: 100, countered: false, open: 100, limit: 120 };
    for (let i = 0; i < 3; i++) expect(negotiateOffer(g, 160)!.kind).toBe('contre');
    expect(negotiateOffer(g, 160)).toEqual({ kind: 'rupture' });
    expect(g.offer).toBeNull();
    expect(g.inbox!.at(-1)!.text).toMatch(/retire son offre/);
  });

  it('laisse la négociation dépasser la valeur d’un joueur d’exception (niveau 91 et plus)', () => {
    const g = club();
    const star = elite(squadOf(g, 33)[3]);
    expect(offerLimit(g, star, 20, 100)).toBeGreaterThan(valueOf(star));
    // Un tel joueur coûte cher en salaire : la caisse ne suffit pas, seul un club qui peut le payer le veut.
    expect(proposalClubs(g).filter((c) => c.division < DIVISIONS).every((c) => clubView(g, star, c).interest === 'aucun')).toBe(true);
    // Un grand club de Division 1 racheté par un magnat en a les moyens.
    const rich = g.clubs.find((c) => c.division === 0)!;
    rich.stature = 1.5;
    rich.backer = { kind: 'magnat', since: g.season, until: g.season + 5 };
    const buyer = proposalClubs(g).find((c) => clubView(g, star, c).interest === 'fort')!;
    expect(buyer.id).toBe(rich.id);
    expect(clubView(g, star, buyer).max).toBe(Math.floor(valueOf(star) * 1.25));
  });

  it('négocie un achat : le vendeur baisse son prix ; un accord fixe le prix, une rupture garde le prix affiché', () => {
    const g = club();
    const l = g.market[0];
    const price = l.price;
    const floor = sellerFloor(l.player, price);
    expect(negotiateBuy(g, 'market', 0, Math.round(price * 0.6))).toMatchObject({ kind: 'contre' });
    expect(g.market[0].haggle!.offer).toBeLessThan(price);
    expect(acceptSellerPrice(g, 'market', 0)).toBe(true);
    expect(g.market[0].price).toBeLessThan(price);
    expect(g.market[0].noDeal).toBe(true);
    // Un autre : accord direct à son plancher.
    const m = g.market[1];
    const mFloor = sellerFloor(m.player, m.price);
    expect(negotiateBuy(g, 'market', 1, mFloor)).toEqual({ kind: 'accord', price: mFloor });
    expect(g.market[1].price).toBe(mFloor);
    // Un troisième : rupture, le prix ne bouge pas.
    const n = g.market[2];
    const nPrice = n.price;
    for (let i = 0; i < 3; i++) negotiateBuy(g, 'market', 2, Math.round(nPrice * 0.8));
    expect(negotiateBuy(g, 'market', 2, Math.round(nPrice * 0.8))).toEqual({ kind: 'rupture' });
    expect(g.market[2].price).toBe(nPrice);
    expect(g.market[2].noDeal).toBe(true);
    expect(negotiateBuy(g, 'market', 2, nPrice)).toBeNull();
    expect(floor).toBeLessThan(price);
  });

  it('négocie le complément d’un échange : accord à ton complément, ou rupture pour ce mercato', () => {
    const g = club();
    const other = g.clubs.find((c) => c.id !== 33 && c.division === g.clubs[33].division)!;
    const theirs = swapTargets(g, other.id).filter((p) => p.pos !== 'G')[6];
    const mine = squadOf(g, 33).filter((p) => p.pos === theirs.pos).sort((a, b) => ovr(a) - ovr(b))[0];
    const terms = swapTerms(g, theirs.id, mine.id);
    const limit = swapLimit(g, theirs, mine, terms.cash);
    expect(limit).toBeLessThan(terms.cash);
    const cash = g.cash;
    expect(negotiateSwap(g, theirs.id, mine.id, false, limit)).toEqual({ kind: 'accord', price: limit });
    expect(g.cash).toBeCloseTo(cash - limit, 5);
    expect(g.players.find((p) => p.id === theirs.id)!.clubId).toBe(33);
    // Un autre échange : rupture après 4 propositions trop basses.
    const theirs2 = swapTargets(g, other.id).filter((p) => p.pos !== 'G' && p.id !== mine.id)[7];
    const mine2 = squadOf(g, 33).filter((p) => p.id !== theirs.id)[9];
    const t2 = swapTerms(g, theirs2.id, mine2.id);
    const low = swapLimit(g, theirs2, mine2, t2.cash) - 1;
    for (let i = 0; i < 3; i++) negotiateSwap(g, theirs2.id, mine2.id, false, low);
    expect(negotiateSwap(g, theirs2.id, mine2.id, false, low)).toEqual({ kind: 'rupture' });
    expect(swapBlocked(g, theirs2.id, mine2.id)).toBe(true);
    // Ses conditions de départ tiennent toujours.
    expect(proposeSwap(g, theirs2.id, mine2.id)).toBe(true);
  });
});

describe('le centre de formation suit le niveau du club', () => {
  it('donne à un club d’exception de meilleurs jeunes, mais loin de son équipe première, et ne change rien pour un club ordinaire', () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    g.buildings.formation = 5;
    const div = g.clubs[33].division;
    // Club ordinaire : la règle de la division.
    expect(youthLevel(g, 5)).toBe(DIV_BASE[div] - 14 + 10);
    // Club d'exception : tout l'effectif à 92 ou plus.
    for (const p of squadOf(g, 33)) p.att = p.def = p.phy = p.men = 96;
    const ref = squadRef(g);
    expect(ref).toBeGreaterThanOrEqual(91);
    expect(youthLevel(g, 5)).toBe(Math.round(ref - 12));
    expect(youthCap(g)).toBe(Math.min(99, Math.round(ref) + 3));
    const rng = makeRng(77);
    const youths = Array.from({ length: 40 }, () => makeOneYouth(g, rng));
    const avg = youths.reduce((t, p) => t + ovr(p), 0) / youths.length;
    // Un jeune de 16 à 18 ans reste loin de l'équipe première, même dans le meilleur centre.
    expect(avg).toBeGreaterThan(ref - 16);
    expect(avg).toBeLessThan(ref - 8);
    expect(youths.every((p) => ovr(p) < ref)).toBe(true);
    // Quelques-uns ont le potentiel de l'effectif ; aucun ne le dépasse de plus de 3 points.
    expect(youths.some((p) => p.pot >= ref)).toBe(true);
    expect(youths.every((p) => p.pot <= Math.round(ref) + 3)).toBe(true);
  });
});

describe('les clubs du bout du monde peuvent payer plus que la valeur', () => {
  it('a un appétit de 85 % à 135 % de la valeur, qui change d’un club et d’un mercato à l’autre', () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    const players = squadOf(g, 33).filter((p) => p.age < 31).slice(0, 8);
    const appetites = players.flatMap((p) => WORLD_BUYERS.map((c) => worldAppetite(g, c, p)));
    expect(Math.min(...appetites)).toBeGreaterThanOrEqual(0.85);
    expect(Math.max(...appetites)).toBeLessThanOrEqual(1.35);
    // Certains paient plus que la valeur, et le disent.
    const keen = players.flatMap((p) => WORLD_BUYERS.map((c) => ({ p, c, v: clubView(g, p, c) }))).find((x) => x.v.max > valueOf(x.p));
    expect(keen).toBeDefined();
    expect(keen!.v.interest).toBe('fort');
    // Accord au-dessus de la valeur.
    const cash = g.cash;
    expect(proposeSale(g, keen!.p.id, keen!.c.id, keen!.v.max)).toEqual({ kind: 'accepte', amount: keen!.v.max });
    expect(g.cash - cash).toBeGreaterThan(valueOf(keen!.p));
    // Au mercato suivant, l'appétit a changé.
    const p = players.find((x) => x.id !== keen!.p.id)!;
    const before = worldAppetite(g, WORLD_BUYERS[0], p);
    g.round = 8;
    expect(worldAppetite(g, WORLD_BUYERS[0], p)).not.toBe(before);
  });
});

describe('la saturation du marché épargne les joueurs d’exception', () => {
  it('garde le prix fort d’un joueur de niveau 91 et plus, et ne descend jamais sous 60 % pour les autres', () => {
    const g = createWorld(2525);
    startCareer(g, 33);
    const [star, other] = squadOf(g, 33).slice(2, 4);
    star.att = star.def = star.phy = star.men = 96;
    const fresh = WORLD_BUYERS.map((c) => clubView(g, star, c).max);
    // Six ventes déjà faites pendant ce mercato.
    g.quickSold = { window: `${g.season}-ete`, count: 6 };
    expect(saturation(g, star)).toBe(1);
    expect(WORLD_BUYERS.map((c) => clubView(g, star, c).max)).toEqual(fresh);
    expect(saturation(g, other)).toBe(SATURATION_FLOOR);
    g.quickSold = { window: `${g.season}-ete`, count: 2 };
    expect(saturation(g, other)).toBeCloseTo(0.8, 5);
  });
});

describe("l'interface aux couleurs du club", () => {
  it('tire de chaque paire de couleurs un accent lisible sur le fond sombre, et une encre lisible sur l’accent', () => {
    const g = createWorld(2024);
    const pairs = [...new Set(g.clubs.map((c) => c.colors.join(',')))].map((x) => x.split(',') as [string, string]);
    pairs.push(['#ffffff', '#000000'], ['#111827', '#0b1f33'], ['#ffd100', '#1d428a']);
    for (const pair of pairs) {
      const t = clubTheme(pair);
      expect(contrast(t.accent, '#10201a')).toBeGreaterThanOrEqual(3.6);
      expect(contrast(t.ink, t.accent)).toBeGreaterThanOrEqual(4.5);
      expect([t.c1, t.c2]).toEqual(pair.map((c) => c.toLowerCase()));
    }
  });

  it('compte les spectateurs : jamais plus que les places, plus pour un derby, plus de places avec un plus grand stade', () => {
    const g = createWorld(2024);
    initCareer(g, 33);
    const small = capacityOf(g);
    expect(crowdOf(g, true, false)).toBeLessThanOrEqual(small);
    expect(crowdOf(g, true, true)).toBeGreaterThanOrEqual(crowdOf(g, true, false));
    expect(crowdOf(g, false, true)).toBeGreaterThan(crowdOf(g, false, false));
    g.buildings.stade += 1;
    expect(capacityOf(g)).toBeGreaterThan(small);
    g.fans = 100;
    expect(crowdOf(g, true, true)).toBe(capacityOf(g));
  });

  it('montre le stade du match : le sien quand on reçoit, un plus grand chez un club de division plus haute', () => {
    const g = createWorld(2024);
    initCareer(g, 33);
    const mine = matchStadium(g, g.userClubId, false);
    expect(mine.capacity).toBe(capacityOf(g));
    expect(mine.fill).toBeCloseTo(crowdOf(g, true, false) / capacityOf(g), 5);
    const top = g.clubs.find((c) => c.division === 0 && c.id !== g.userClubId)!;
    const low = g.clubs.find((c) => c.division === 3 && c.id !== g.userClubId)!;
    const big = matchStadium(g, top.id, false);
    const small = matchStadium(g, low.id, false);
    expect(big.capacity).toBeGreaterThan(small.capacity);
    for (const s of [mine, big, small, matchStadium(g, top.id, true)]) {
      expect(s.fill).toBeGreaterThan(0);
      expect(s.fill).toBeLessThanOrEqual(1);
      expect(s.away).toBeGreaterThanOrEqual(0);
      expect(s.away).toBeLessThanOrEqual(1);
    }
    expect(matchStadium(g, top.id, true).fill).toBeGreaterThan(big.fill);
  });

  it("donne à chaque stade son allure : la même pour un club, son nom, ses places VIP, ses loges, son chantier", () => {
    const g = createWorld(2024);
    initCareer(g, 33);
    // La même d'une partie à l'autre : elle vient du nom du club.
    const other = createWorld(7);
    initCareer(other, 33);
    const club = g.clubs.find((c) => c.division === 0 && c.id !== g.userClubId)!;
    const twin = other.clubs.find((c) => c.name === club.name);
    const look = matchStadium(g, club.id, false).look!;
    if (twin) expect(matchStadium(other, twin.id, false).look).toEqual(look);
    expect(look.seed).toBe(clubSeed(club.name));
    expect(look.name.length).toBeGreaterThan(5);
    // Les clubs se distinguent : des noms de stade variés dans une même division.
    const names = new Set(g.clubs.filter((c) => c.division === 0).map((c) => matchStadium(g, c.id, false).look!.name));
    expect(names.size).toBeGreaterThan(6);
    // Le sien : ses places VIP, ses loges et son chantier, tels qu'il les a bâtis.
    g.seats = { vip: 2, loges: 1 };
    expect(matchStadium(g, g.userClubId, false).look).toMatchObject({ vip: 2, loges: 1, works: null });
    g.works = { kind: 'loges', left: 2, total: 2 };
    expect(matchStadium(g, g.userClubId, false).look!.works).toBe('loges');
    // Un club de l'ordinateur : des places VIP et des loges selon son rang.
    const low = g.clubs.find((c) => c.division === 3 && c.id !== g.userClubId)!;
    expect(matchStadium(g, low.id, false).look).toMatchObject({ vip: 0, loges: 0, works: null });
    expect(look.vip).toBeGreaterThanOrEqual(2);
  });

  it('nomme un stade dans la langue de son pays, avec la bonne préposition', () => {
    expect(cityOf('Racing Solangis')).toBe('Solangis');
    expect(cityOf('Benfica do Monteiro')).toBe('Monteiro');
    expect(cityOf('Ashworth United')).toBe('Ashworth');
    expect(cityOf('Solangis')).toBe('Solangis');
    // La variante est le reste de la graine par 4 : 0 la ville, 1 le stade municipal.
    expect(stadiumName('FC Aiguemarine', 'France', 0)).toBe('Stade d’Aiguemarine');
    expect(stadiumName('US Le Mans', 'France', 1)).toBe('Stade municipal du Mans');
    expect(stadiumName('AS Pierrehaute', undefined, 0)).toBe('Stade de Pierrehaute');
    expect(stadiumName('Real Valdemora', 'Espagne', 0)).toBe('Estadio Valdemora');
    expect(stadiumName('Inter Castelvecchio', 'Italie', 1)).toBe('Stadio Comunale di Castelvecchio');
    expect(stadiumName('Celtic Glenmorrow', 'Écosse', 0)).toBe('Glenmorrow Park');
    // L'adjectif allemand de la ville : régulier, en « e », ou à part.
    expect(stadiumName('SV Köln', 'Allemagne', 1)).toBe('Kölner Arena');
    expect(stadiumName('Union Karlsruhe', 'Allemagne', 1)).toBe('Karlsruher Arena');
    expect(stadiumName('TSV München', 'Allemagne', 3)).toBe('Stadion an der Münchner Straße');
  });

  it("reçoit les clubs des championnats étrangers dans un stade à la mesure de leur division", () => {
    const g = createWorld(2024, 'fr', { abroad: true });
    initCareer(g, 33);
    const first = g.clubs.find((c) => c.division === 10)!;
    const fourth = g.clubs.find((c) => c.division === 13)!;
    expect(matchStadium(g, first.id, false).capacity).toBeGreaterThan(matchStadium(g, fourth.id, false).capacity);
    expect(matchStadium(g, fourth.id, false).capacity).toBeLessThan(10000);
  });
});
