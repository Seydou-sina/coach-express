// Outil d'équilibrage de carrière : un « pilote automatique » joue plusieurs carrières de 10 saisons,
// en partant d'un club moyen de Division 4, avec des décisions raisonnables (pas les meilleures).
// Il montre, saison après saison : division, place, caisse, salaires, effectif, niveau face aux autres clubs.
// Lancer avec : npm run career

import { canRenew, demandOf, expiring, maxYears, renew } from '../src/core/contracts';
import { answerOffer, buyListing, careCost, careLeft, quickSalePrice, sellNow, sellOnAmount, signYouth, treatPlayer, upgradeBuilding, upkeep } from '../src/core/economy';
import { MAX_LEVEL, marketWage, upgradeCost, valueOf, wageBill } from '../src/core/values';
import {
  candidatesFor, courseCostOf, courseRefusal, DEPT_KEYS, hire, hireCost, hireRefusal, holders, membersOf, scoutsOf, startCourse, staffReview, staffWages,
} from '../src/core/staff';
import { completeCupRound, completeEuroRound, completeRound, createUserMatch, endSeason, startCareer } from '../src/core/game';
import { availableSquad, clubLevel, playerMap, squadOf, standings, validLineup } from '../src/core/league';
import { answerStory, applyReward } from '../src/core/hooks';
import { trustOf } from '../src/core/board';
import { simulate, tired } from '../src/core/match';
import { moraleBonus } from '../src/core/morale';
import { formBonus } from '../src/core/form';
import { objectiveStatus } from '../src/core/objectives';
import { autoLineup, levelAt, ovr, slotsOf } from '../src/core/ratings';
import { budgetRefusal, wageBudget } from '../src/core/finances';
import { COUNTRIES, knowledgeOf, missionCost, missionRefusal, signFind, startMission } from '../src/core/scout';
import type { BuildingKey, Difficulty, Game, Player, Pos } from '../src/core/types';
import { createWorld, DIV_NAMES, DIVISIONS, ROUNDS } from '../src/core/world';
import { SEAT_MAX, startWorks, worksCost } from '../src/core/stadium';
import { autoSign } from '../src/core/sponsors';
import { clubValue } from '../src/core/owner';
import { aiWageBill } from '../src/core/rivals';
import { freeBonus, signFree } from '../src/core/mercato';
import { proposeSwap, swapTerms } from '../src/core/swaps';
import { alreadyTried, answerCounter, clubView, proposalClubs, proposeSale } from '../src/core/proposals';
import { isWindowOpen } from '../src/core/transfers';
import { acceptNational, nationalOffer, playNations, reputation } from '../src/core/coach';
import { hireTutor, playSolo, soloCandidates, soloLeft, tutorCost, tutorOf } from '../src/core/individual';
import { freshOf, TIRED } from '../src/core/fresh';
import type { SessionKey } from '../src/core/training';

/** Nombre de saisons par carrière (SEASONS=15 npm run career pour voir plus loin). */
const SEASONS = Number(process.env.SEASONS ?? 10);
/** Niveau de difficulté (DIFFICULTY=facile|normal|difficile npm run career). */
const LEVEL = (process.env.DIFFICULTY ?? 'normal') as Difficulty;
const CAREERS = [
  { seed: 101, pick: 4 },
  { seed: 202, pick: 5 },
  { seed: 303, pick: 6 },
  { seed: 404, pick: 3 },
  { seed: 505, pick: 5 },
  { seed: 606, pick: 7 },
  { seed: 707, pick: 4 },
  { seed: 808, pick: 5 },
  { seed: 909, pick: 6 },
  { seed: 1010, pick: 3 },
  { seed: 1111, pick: 5 },
  { seed: 1212, pick: 7 },
]
  // ONLY=606 npm run career : une seule carrière, celle de cette graine.
  .filter((c) => !process.env.ONLY || c.seed === Number(process.env.ONLY))
  .slice(0, Number(process.env.CAREERS ?? 6));
/** LOG_SEASON=7 : le détail de chaque journée de cette saison (résultat, niveau du onze, moral, forme, fraîcheur, blessés). */
const LOG_SEASON = Number(process.env.LOG_SEASON ?? 0);

/** Ce que le joueur a dépensé en achats sur le marché cette saison (buyListing ne passe pas par le journal du mercato). */
let spent = 0;
let quick = 0;
/** SIMPLE=1 npm run career : le pilote d'avant, sans joueurs libres, sans échanges ni pourcentage à la revente. */
const SIMPLE = !!process.env.SIMPLE;
/** NO_FREE=1 ou NO_SWAPS=1 : sans joueurs libres, ou sans échanges (pour mesurer chacun). */
const NO_FREE = !!process.env.NO_FREE;
const NO_SWAPS = !!process.env.NO_SWAPS;
/** NO_SOLO=1 : sans entraînement individuel (ni séances particulières, ni entraîneur particulier). */
const NO_SOLO = !!process.env.NO_SOLO;
/** NO_QUICK_PCT=1 : pas de pourcentage à la revente sur les ventes immédiates. */
const NO_QUICK_PCT = !!process.env.NO_QUICK_PCT;
/** NO_PROPOSE=1 : pas de propositions de vente aux clubs (ventes immédiates seulement). */
const NO_PROPOSE = !!process.env.NO_PROPOSE;
/** Bilan de la carrière : échanges (nombre, argent versé ou reçu), joueurs libres signés, pourcentages touchés. */
/** D'où viennent les joueurs libres signés (FREE_ORIGINS=1). */
const freeOrigins: Record<string, number> = {};
const moves = { proposed: 0, proposedCash: 0, swaps: 0, swapCash: 0, free: 0, freeBonus: 0, sellOn: 0, sellOnCash: 0 };
/** La fabrique de joueurs de la saison : pépites des scouts signées (et leur prix), jeunes du centre signés, et leur potentiel. */
const factory = { finds: 0, findCost: 0, findPot: 0, youth: 0, youthLevel: 0, youthPot: 0 };
/** Au plus 2 échanges par saison. */
let swapsThisSeason = 0;
const SWAPS_PER_SEASON = 2;
/** DETAIL=1 npm run career : le détail des recettes et dépenses de chaque saison. */
const DETAIL = !!process.env.DETAIL;
/** RIVALS=1 npm run career : la caisse des clubs de l'ordinateur, division par division. */
const RIVALS = !!process.env.RIVALS;
const money = { tickets: 0, sponsor: 0, bonus: 0, wages: 0, upkeep: 0, primes: 0 };
function track(g: Game): void {
  const r = g.report;
  if (!r || r.season !== g.season || (r as { counted?: boolean }).counted) return;
  (r as { counted?: boolean }).counted = true;
  money.tickets += r.tickets;
  money.sponsor += r.sponsor;
  money.bonus += r.bonus;
  money.wages += r.wages;
  money.upkeep += r.upkeep;
  money.primes += r.primes ?? 0;
}

const k = (x: number): string => `${Math.round(x)}`.padStart(5);
const mine = (g: Game): Player[] => squadOf(g, g.userClubId);

/** Niveau du titulaire le plus faible à chaque poste. */
function weakest(g: Game): Record<Pos, number> {
  const club = g.clubs[g.userClubId];
  const slots = slotsOf(club.tactic.formation);
  const byId = new Map(mine(g).map((p) => [p.id, p]));
  const out: Record<Pos, number> = { G: 99, D: 99, M: 99, A: 99 };
  validLineup(g, club).forEach((id, i) => {
    const p = byId.get(id);
    if (p) out[slots[i]] = Math.min(out[slots[i]], levelAt(p, slots[i]));
  });
  return out;
}

/** La gestion de la semaine : ce que ferait un joueur raisonnable entre deux matchs. */
function manage(g: Game): void {
  // Les sponsors : l'offre équilibrée de chaque emplacement en attente.
  autoSign(g);
  if (g.rewards) applyReward(g, 0);
  if (g.story) answerStory(g, 'a');
  const squad = mine(g);
  const best11 = new Set([...squad].sort((a, b) => ovr(b) - ovr(a)).slice(0, 11).map((p) => p.id));

  // Une offre : vendre un remplaçant si l'offre vaut sa valeur, garder les titulaires.
  if (g.offer) {
    const p = g.players.find((x) => x.id === g.offer!.playerId);
    const yes = p && !best11.has(p.id) && g.offer.amount >= valueOf(p);
    // Un jeune vendu : garder 20 % de sa prochaine revente.
    const keep = !SIMPLE && !!p && p.age <= 23;
    if (yes && keep) moves.sellOn++;
    answerOffer(g, yes ? 'accept' : 'refuse', yes ? keep : false);
  }
  // Soigner les blessés quand c'est possible et pas ruineux.
  for (const p of mine(g).filter((x) => (x.out ?? 0) > 0)) if (careLeft(g) > 0 && g.cash > careCost(g) * 3) treatPlayer(g, p.id);

  // Contrats : à partir de la 10e journée, prolonger les 16 meilleurs et les jeunes prometteurs.
  if (g.round >= 10) {
    const top16 = new Set([...mine(g)].sort((a, b) => ovr(b) - ovr(a)).slice(0, 16).map((p) => p.id));
    for (const p of expiring(g)) {
      const promising = p.age <= 21 && p.pot >= ovr(p) + 5;
      if ((top16.has(p.id) || promising) && canRenew(p) && g.cash > demandOf(g, p).wage * 18) renew(g, p.id, Math.min(2, maxYears(p)), 'accept');
    }
  }

  // Les jeunes du centre, s'ils ont du potentiel.
  const avg = [...mine(g)].sort((a, b) => ovr(b) - ovr(a)).slice(0, 11).reduce((s, p) => s + ovr(p), 0) / 11;
  for (let i = g.youth.length - 1; i >= 0; i--) {
    const y = g.youth[i];
    if (mine(g).length < 26 && y.pot + (y.hidden ?? 0) >= avg - 2 && signYouth(g, i)) {
      factory.youth++;
      factory.youthLevel += ovr(y);
      factory.youthPot += y.pot;
    }
  }

  if (!SIMPLE) {
    // Les joueurs libres : un vrai renfort sans indemnité (une prime, un salaire un peu plus haut).
    for (let i = NO_FREE ? -1 : g.free.length - 1; i >= 0; i--) {
      const p = g.free[i].player;
      const bonus = freeBonus(p);
      const a = g.free[i];
      const origin = a.from < 0 ? 'sans club' : a.round >= ROUNDS ? 'fin de saison' : 'remplacé en cours de saison';
      if (mine(g).length < 28 && p.age <= 31 && ovr(p) >= weakest(g)[p.pos] + 2 && bonus <= g.cash * 0.3 && signFree(g, i)) {
        freeOrigins[origin] = (freeOrigins[origin] ?? 0) + 1;
        moves.free++;
        moves.freeBonus += bonus;
      }
    }
    // Les échanges, pendant le mercato : un remplaçant contre un joueur nettement meilleur que le titulaire le plus faible
    // à son poste, dans un club d'une division voisine. Le moins cher des échanges possibles.
    if (!NO_SWAPS && isWindowOpen(g) && swapsThisSeason < SWAPS_PER_SEASON) {
      const w = weakest(g);
      const myDiv = g.clubs[g.userClubId].division;
      const on = new Set(validLineup(g, g.clubs[g.userClubId]));
      const targets = g.players
        .filter((p) => {
          const c = g.clubs[p.clubId];
          return c && c.id !== g.userClubId && c.division < DIVISIONS && Math.abs(c.division - myDiv) <= 1 && !p.loanOut && !p.loanIn && p.age <= 29 && ovr(p) >= w[p.pos] + 4;
        })
        .sort((a, b) => ovr(b) - ovr(a))
        .slice(0, 8);
      const offered = mine(g).filter((p) => !on.has(p.id) && !p.loanIn && !p.loanOut);
      let best: { t: number; m: number; cash: number; keep: boolean } | null = null;
      for (const t of targets) {
        for (const m of offered) {
          const keep = m.age <= 23;
          const terms = swapTerms(g, t.id, m.id, keep);
          if (!terms.refusal && terms.cash <= g.cash * 0.4 && (!best || terms.cash < best.cash)) best = { t: t.id, m: m.id, cash: terms.cash, keep };
        }
      }
      if (best && proposeSwap(g, best.t, best.m, best.keep)) {
        swapsThisSeason++;
        moves.swaps++;
        moves.swapCash += best.cash;
      }
    }
  }

  // Le marché : un vrai renfort, pas trop cher.
  const weak = weakest(g);
  for (let i = g.market.length - 1; i >= 0; i--) {
    const l = g.market[i];
    if (mine(g).length < 28 && ovr(l.player) >= weak[l.player.pos] + 3 && l.price <= g.cash * 0.5 && buyListing(g, i)) spent += l.price;
  }

  // Bâtiments et staff, quand la caisse est confortable.
  for (const b of ['entrainement', 'stade', 'medical', 'formation'] as BuildingKey[]) {
    if (g.buildings[b] < MAX_LEVEL && g.cash >= upgradeCost(g.buildings[b]) * 3) upgradeBuilding(g, b);
  }
  // Places VIP et loges, quand le stade est déjà grand et la caisse pleine.
  if (!g.works && g.buildings.stade >= 3) {
    for (const kind of ['vip', 'loges'] as const) {
      const lvl = g.seats?.[kind] ?? 0;
      if (!g.works && lvl < SEAT_MAX && g.cash >= worksCost(g, kind) * 4) startWorks(g, kind);
    }
  }
  // Le staff, service par service : un poste libre se pourvoit avec le meilleur candidat que la caisse permet (prime ≤ un
  // quart de la caisse) ; sinon un candidat nettement meilleur (2 points de plus) remplace la personne en poste.
  for (const dept of DEPT_KEYS) {
    const list = candidatesFor(g, dept).sort((a, b) => b.member.skill - a.member.skill);
    const fresh = list.find((c) => !hireRefusal(g, c.member.id) && g.cash >= c.fee * 4);
    if (fresh) {
      hire(g, fresh.member.id);
      continue;
    }
    for (const c of list) {
      const old = holders(g, c.member.role).sort((a, b) => a.skill - b.skill)[0];
      if (!old || c.member.skill < old.skill + 2 || hireRefusal(g, c.member.id, old.id) || g.cash < hireCost(g, c.member.id, old.id) * 5) continue;
      hire(g, c.member.id, old.id);
      break;
    }
  }
  // Les stages de qualification, quand la caisse est confortable.
  for (const m of g.staff.members) {
    if (!courseRefusal(g, m.id) && g.cash >= courseCostOf(m, m.skill + 1) * 5) startCourse(g, m.id);
  }

  // Les scouts : chacun part dans le pays qu'il connaît le mieux, pour des pépites.
  if (scoutsOf(g).length > 0) {
    for (const scout of scoutsOf(g)) {
      const best = [...COUNTRIES].sort((a, b) => knowledgeOf(g, b.id, scout.id) - knowledgeOf(g, a.id, scout.id))[0].id;
      if (!missionRefusal(g, best, undefined, scout.id) && g.cash > missionCost(g, best) * 4) startMission(g, best, null, 'pepites', undefined, scout.id);
    }
    for (let i = g.scouting.finds.length - 1; i >= 0; i--) {
      const f = g.scouting.finds[i];
      if (mine(g).length < 28 && f.kind === 'pepite' && f.price <= g.cash * 0.3 && signFind(g, i)) {
        factory.finds++;
        factory.findCost += f.price;
        factory.findPot += f.player.pot;
      }
    }
  }

  // Trop de joueurs : vendre le plus faible qui ne joue pas.
  while (mine(g).length > 27) {
    const on = new Set(validLineup(g, g.clubs[g.userClubId]));
    const out = [...mine(g)].filter((p) => !on.has(p.id)).sort((a, b) => ovr(a) - ovr(b))[0];
    if (!out) break;
    // Un jeune prometteur vendu : garder 20 % de sa prochaine revente (prix −10 %).
    const keep = !SIMPLE && !NO_QUICK_PCT && out.age <= 21 && out.pot + (out.hidden ?? 0) >= ovr(out) + 6;
    // D'abord le proposer, à sa valeur, à un club qui en a besoin (et accepter une contre-offre).
    if (!SIMPLE && !NO_PROPOSE && isWindowOpen(g)) {
      const order = { fort: 0, moyen: 1, faible: 2, aucun: 3 } as const;
      const target = proposalClubs(g)
        .map((c) => ({ c, v: clubView(g, out, c, keep) }))
        .filter((x) => (x.v.interest === 'fort' || x.v.interest === 'moyen') && !alreadyTried(g, out.id, x.c.id))
        .sort((a, b) => order[a.v.interest] - order[b.v.interest])[0];
      if (target) {
        const before = g.cash;
        const res = proposeSale(g, out.id, target.c.id, Math.round(valueOf(out)), keep);
        if (res.kind === 'contre') answerCounter(g, true);
        // (Le pilote ne négocie pas : il prend la première offre du club.)
        if (!g.players.some((p) => p.id === out.id && p.clubId === g.userClubId)) {
          moves.proposed++;
          moves.proposedCash += g.cash - before;
          if (keep) moves.sellOn++;
          continue;
        }
      }
    }
    const price = keep ? sellOnAmount(quickSalePrice(out, g)) : quickSalePrice(out, g);
    if (!sellNow(g, out.id, keep)) break;
    if (keep) moves.sellOn++;
    quick += price;
  }
}

/** L'exercice d'une séance particulière, selon le poste : le cœur du métier, d'une charge ordinaire. */
const SOLO_DRILL: Record<Pos, SessionKey> = { G: 'gardiens', D: 'defense', M: 'passes', A: 'finition' };

/**
 * L'entraînement individuel, comme un joueur raisonnable : les séances de la semaine au jeune le plus prometteur tant
 * qu'il est frais (sous 70, il risquerait la blessure : on passe au suivant), et l'entraîneur particulier pour lui quand
 * la caisse en vaut cinq fois le prix.
 */
function individual(g: Game): void {
  if (NO_SOLO) return;
  const keen = soloCandidates(g)
    .filter((p) => p.age <= 23 && !(p.out ?? 0))
    .sort((a, b) => b.pot - a.pot || a.age - b.age || a.id - b.id);
  if (keen.length === 0) return;
  if (!tutorOf(g) && g.cash >= 5 * tutorCost(g)) hireTutor(g, keen[0].id);
  for (const p of keen) {
    while (soloLeft(g) > 0 && freshOf(p) >= TIRED && !(p.out ?? 0)) if (!playSolo(g, p.id, SOLO_DRILL[p.pos])) break;
    if (soloLeft(g) === 0) break;
  }
}

/** Le détail d'une journée : le résultat du club, le niveau de son onze, la fraîcheur des titulaires, les blessés. */
function logRound(g: Game): void {
  const div = g.clubs[g.userClubId].division;
  const f = g.fixtures[div]?.find((x) => x.round === g.round - 1 && (x.home === g.userClubId || x.away === g.userClubId));
  if (!f || f.hg === null || f.ag === null) return;
  const home = f.home === g.userClubId;
  const xi = validLineup(g, g.clubs[g.userClubId]).map((id) => g.players.find((p) => p.id === id)!).filter(Boolean);
  const fresh = xi.length ? Math.round(xi.reduce((s, p) => s + freshOf(p), 0) / xi.length) : 0;
  const hurt = mine(g).filter((p) => (p.out ?? 0) > 0).length;
  const avg = (f: (p: Player) => number): string => (xi.reduce((s, p) => s + f(p), 0) / Math.max(1, xi.length)).toFixed(2);
  const opp = g.clubs[home ? f.away : f.home];
  console.log(`      j${g.round} ${home ? f.hg : f.ag}-${home ? f.ag : f.hg} ${home ? 'contre' : 'chez'} ${opp.name} (${clubLevel(g, opp.id)}) · onze ${clubLevel(g, g.userClubId)} · fraîcheur ${fresh} · blessés ${hurt} · séances ${g.solo?.done.length ?? 0}`);
  console.log(`        moral ${avg(moraleBonus)} · forme ${avg(formBonus)} · fatigue ${avg((p) => tired(freshOf(p)))}`);
}

/** Joue le prochain match du joueur, l'ordinateur faisant les changements à sa place. */
function playNext(g: Game): void {
  // Comme un joueur attentif : avant chaque match, le onze le plus en forme (fatigue et forme du moment comprises).
  const club = g.clubs[g.userClubId];
  club.lineup = autoLineup(availableSquad(g, club.id), club.tactic.formation, undefined, true);
  club.subs = [];
  const um = createUserMatch(g);
  if (!um) {
    completeRound(g);
    return;
  }
  um.match.teams[um.uf.side].ai = true;
  const result = simulate(um.match, um.pm);
  if (um.uf.kind === 'cup') completeCupRound(g, { idx: um.uf.idx, result });
  else if (um.uf.kind === 'euro') completeEuroRound(g, { idx: um.uf.idx, result });
  else completeRound(g, { div: um.uf.div, idx: um.uf.idx, result });
}

for (const c of CAREERS) {
  for (const key of Object.keys(moves) as (keyof typeof moves)[]) moves[key] = 0;
  const g = createWorld(c.seed);
  const d4 = standings(g, DIVISIONS - 1).map((r) => r.clubId).sort((a, b) => clubLevel(g, b) - clubLevel(g, a));
  startCareer(g, d4[c.pick], LEVEL);
  console.log(`\n=== [${LEVEL}] Carrière ${c.seed} : ${g.clubs[g.userClubId].name} (Division 4, ${c.pick + 1}e club le plus fort sur 10)`);
  console.log(' saison  division   place  pts | caisse début → fin | salaires/j  entretien/j | effectif  onze  div.moy  meilleur | objectifs | ventes forcées div. | caisse des 3 premiers rivaux | ventes / achats du joueur | confiance | réput.');
  for (let s = 0; s < SEASONS; s++) {
    spent = 0;
    quick = 0;
    for (const key of Object.keys(factory) as (keyof typeof factory)[]) factory[key] = 0;
    swapsThisSeason = 0;
    const div = g.clubs[g.userClubId].division;
    const cash0 = g.cash;
    const budget0 = wageBudget(g);
    let tvSum = 0;
    let jerseySum = 0;
    let blocked = 0;
    for (const key of Object.keys(money) as (keyof typeof money)[]) money[key] = 0;
    while (g.round < ROUNDS) {
      manage(g);
      individual(g);
      // Ce que le budget de salaires a bloqué sur le marché à cette journée.
      blocked += g.market.filter((l) => budgetRefusal(g, marketWage(l.player)) && g.cash >= l.price).length;
      playNext(g);
      if (s + 1 === LOG_SEASON) logRound(g);
      tvSum += g.report?.tv ?? 0;
      jerseySum += g.report?.jerseys ?? 0;
      track(g);
    }
    manage(g);
    const table = standings(g, div);
    const pos = table.findIndex((r) => r.clubId === g.userClubId) + 1;
    const pts = table[pos - 1].pts;
    const others = g.clubs.filter((x) => x.division === div && x.id !== g.userClubId).map((x) => clubLevel(g, x.id));
    const objs = g.objectives.map((o) => objectiveStatus(g, o).state);
    const line = [
      ` ${String(g.season).padStart(4)}   ${DIV_NAMES[div].padEnd(10)} ${String(pos).padStart(4)}e ${String(pts).padStart(4)}`,
      `${k(cash0)} → ${k(g.cash)}`,
      `${String(wageBill(g)).padStart(8)}  ${String(upkeep(g)).padStart(10)}`,
      `${String(mine(g).length).padStart(6)}  ${clubLevel(g, g.userClubId).toFixed(0).padStart(5)}  ${(others.reduce((a, b) => a + b, 0) / others.length).toFixed(0).padStart(6)}  ${Math.max(...others).toFixed(0).padStart(7)}`,
      `${objs.filter((x) => x === 'ok').length}/${objs.length}`,
      String(g.mercato.filter((m) => m.season === g.season && m.forced && g.clubs[m.from]?.division === div).length).padStart(3),
      table.filter((r) => r.clubId !== g.userClubId).slice(0, 3).map((r) => Math.round(g.clubs[r.clubId].cash ?? 0)).join(' / '),
      `${Math.round(g.mercato.filter((m) => m.season === g.season && m.from === g.userClubId).reduce((s, m) => s + m.fee, 0))} / ${Math.round(spent)}`,
      String(trustOf(g)),
      String(reputation(g)),
      `budget ${budget0} (masse ${wageBill(g)}) · télé ${Math.round(tvSum)} · maillots ${Math.round(jerseySum)} · bloqués ${blocked}`,
    ];
    if (nationalOffer(g)) acceptNational(g);
    if (g.national && playNations(g, playerMap(g))) line.push(g.national.last?.champion ? 'France championne' : `France : ${g.national.last?.games.length} tour(s)`);
    console.log(line.join(' | '));
    if (DETAIL) {
      const sales = g.mercato.filter((m) => m.season === g.season && m.from === g.userClubId);
      const abroad = sales.filter((m) => m.to < 0).reduce((t, m) => t + m.fee, 0);
      const toAi = sales.filter((m) => m.to >= 0).reduce((t, m) => t + m.fee, 0);
      // Qui achète : les clubs du pays, les clubs étrangers (autres pays, Coupe d'Europe), le bout du monde et les histoires.
      const home = sales.filter((m) => m.to >= 0 && g.clubs[m.to].division < DIVISIONS);
      const foreign = sales.filter((m) => m.to >= 0 && g.clubs[m.to].division >= DIVISIONS);
      const per = (total: number, n: number): string => (n > 0 ? (total / n).toFixed(0) : '-');
      console.log(`        fabrique : ${factory.finds} pépites signées (${Math.round(factory.findCost)} k€, potentiel moyen ${per(factory.findPot, factory.finds)}), ${factory.youth} jeunes du centre signés (niveau ${per(factory.youthLevel, factory.youth)}, potentiel ${per(factory.youthPot, factory.youth)}), onze ${clubLevel(g, g.userClubId).toFixed(0)}, ventes ${sales.length} pour ${Math.round(sales.reduce((t, m) => t + m.fee, 0))} k€`);
      const sum = (ms: typeof sales): string => `${Math.round(ms.reduce((t, m) => t + m.fee, 0))} (${ms.length})`;
      console.log(`        acheteurs : clubs du pays ${sum(home)}, clubs étrangers ${sum(foreign)}, bout du monde et histoires ${sum(sales.filter((m) => m.to < 0))} · bout du monde seul ${Math.round(Object.values(g.worldSpent?.season === g.season ? g.worldSpent.byClub : {}).reduce((t, x) => t + x, 0))}`);
      const known = money.tickets + money.sponsor + money.bonus - money.wages - money.upkeep - money.primes + abroad + toAi - spent;
      console.log(
        `        billets ${Math.round(money.tickets)}, sponsor ${Math.round(money.sponsor)}, primes de match ${Math.round(money.bonus)}, salaires −${Math.round(money.wages)}, entretien −${Math.round(money.upkeep)}, primes contrat −${Math.round(money.primes)}` +
          ` | ventes : clubs ${Math.round(toAi)} (${sales.filter((m) => m.to >= 0).length}), étranger ${Math.round(abroad)} (${sales.filter((m) => m.to < 0).length}) (dont ventes rapides ${Math.round(quick)}) | autres ${Math.round(g.cash - cash0 - known)}`,
      );
    }
    if (RIVALS) {
      const parts = Array.from({ length: DIVISIONS }, (_, d) => {
        const cs = g.clubs.filter((x) => x.division === d && x.id !== g.userClubId && x.cash !== undefined);
        const cash = cs.reduce((t, x) => t + x.cash!, 0) / cs.length;
        const bill = cs.reduce((t, x) => t + aiWageBill(g, x.id), 0) / cs.length * ROUNDS;
        return `D${d + 1} caisse ${Math.round(cash)} (rouge ${cs.filter((x) => x.cash! < 0).length}) salaires ${Math.round(bill)}`;
      });
      console.log('        rivaux : ' + parts.join(' · '));
    }
    for (const m of g.inbox ?? []) {
      const hit = m.season >= g.season - 1 && /pourcentage à la revente .* te rapporte (\d+) k€/.exec(m.text);
      if (hit && !(m as { counted?: boolean }).counted) {
        (m as { counted?: boolean }).counted = true;
        moves.sellOnCash += Number(hit[1]);
      }
    }
    if (DETAIL) console.log(`        ${staffReview(g) ?? 'Staff : rien à compter cette saison.'}`);
    const before = g.userClubId;
    endSeason(g);
    if (g.userClubId !== before) console.log(`   → licencié : nouveau club ${g.clubs[g.userClubId].name} (${DIV_NAMES[g.clubs[g.userClubId].division]})`);
    g.clubs[g.userClubId].lineup = validLineup(g, g.clubs[g.userClubId]);
  }
  const b = g.buildings;
  console.log(
    `  Fin : caisse ${Math.round(g.cash)} k€, bâtiments ${b.stade}/${b.entrainement}/${b.formation}/${b.medical}, propriétaire ${g.owner ? `${g.owner.kind} (saison ${g.owner.since})` : 'sociétaires'}, valeur du club ${clubValue(g).total} k€, staff ${DEPT_KEYS.map((d) => membersOf(g, d).map((m) => m.skill).join('') || '-').join('/')} (salaires ${staffWages(g)} k€/j), ` +
      `propositions ${moves.proposed} (${Math.round(moves.proposedCash)} k€), échanges ${moves.swaps} (${moves.swapCash >= 0 ? 'payé' : 'reçu'} ${Math.abs(Math.round(moves.swapCash))} k€), libres ${moves.free} (primes ${Math.round(moves.freeBonus)} k€), revente ${moves.sellOn} (touché ${Math.round(moves.sellOnCash)} k€), ` +
      `seats ${g.seats?.vip ?? 0}/${g.seats?.loges ?? 0}, trophées ${g.badges.length}, nations ${g.national?.wins.length ?? '-'}, coupes ${g.cupWins.length}, Europe ${g.euroWins.length}, valeur de l'effectif ${Math.round(mine(g).reduce((s, p) => s + valueOf(p), 0))} k€ (vente rapide ${Math.round(mine(g).reduce((s, p) => s + quickSalePrice(p), 0))})`,
  );
}
if (process.env.FREE_ORIGINS) console.log('Origine des joueurs libres signés :', freeOrigins);
