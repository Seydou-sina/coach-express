// Outil d'équilibrage de carrière : un « pilote automatique » joue plusieurs carrières de 10 saisons,
// en partant d'un club moyen de Division 4, avec des décisions raisonnables (pas les meilleures).
// Il montre, saison après saison : division, place, caisse, salaires, effectif, niveau face aux autres clubs.
// Lancer avec : npm run career

import { canRenew, demandOf, expiring, maxYears, renew } from '../src/core/contracts';
import {
  answerOffer, buyListing, careCost, careLeft, hireStaff, MAX_LEVEL, quickSalePrice, sellNow, signYouth, staffCost,
  STAFF_MAX, treatPlayer, upgradeBuilding, upgradeCost, valueOf, wageBill, upkeep,
} from '../src/core/economy';
import {
  clubLevel, completeCupRound, completeEuroRound, completeRound, createUserMatch, endSeason, playerMap, squadOf, standings, startCareer, validLineup,
} from '../src/core/game';
import { answerStory, applyReward } from '../src/core/hooks';
import { trustOf } from '../src/core/board';
import { simulate } from '../src/core/match';
import { objectiveStatus } from '../src/core/objectives';
import { levelAt, ovr, slotsOf } from '../src/core/ratings';
import { COUNTRIES, knowledgeOf, missionCost, missionRefusal, signFind, startMission } from '../src/core/scout';
import type { BuildingKey, Difficulty, Game, Player, Pos, StaffKey } from '../src/core/types';
import { createWorld, DIV_NAMES, DIVISIONS, ROUNDS } from '../src/core/world';
import { SEAT_MAX, startWorks, worksCost } from '../src/core/stadium';
import { aiWageBill } from '../src/core/rivals';
import { acceptNational, nationalOffer, playNations, reputation } from '../src/core/coach';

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
].slice(0, Number(process.env.CAREERS ?? 6));

/** Ce que le joueur a dépensé en achats sur le marché cette saison (buyListing ne passe pas par le journal du mercato). */
let spent = 0;
let quick = 0;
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
  if (g.rewards) applyReward(g, 0);
  if (g.story) answerStory(g, 'a');
  const squad = mine(g);
  const best11 = new Set([...squad].sort((a, b) => ovr(b) - ovr(a)).slice(0, 11).map((p) => p.id));

  // Une offre : vendre un remplaçant si l'offre vaut sa valeur, garder les titulaires.
  if (g.offer) {
    const p = g.players.find((x) => x.id === g.offer!.playerId);
    answerOffer(g, p && !best11.has(p.id) && g.offer.amount >= valueOf(p) ? 'accept' : 'refuse');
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
    if (mine(g).length < 26 && y.pot + (y.hidden ?? 0) >= avg - 2) signYouth(g, i);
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
  for (const s of ['adjoint', 'kine', 'scout', 'recruteur'] as StaffKey[]) {
    if (g.staff[s] < STAFF_MAX && g.cash >= staffCost(g.staff[s]) * 4) hireStaff(g, s);
  }

  // Le scout : une mission dans le pays qu'il connaît le mieux, pour des pépites.
  if (g.staff.scout > 0) {
    const best = [...COUNTRIES].sort((a, b) => knowledgeOf(g, b.id) - knowledgeOf(g, a.id))[0].id;
    if (!missionRefusal(g, best) && g.cash > missionCost(g, best) * 4) startMission(g, best, null, 'pepites');
    for (let i = g.scouting.finds.length - 1; i >= 0; i--) {
      const f = g.scouting.finds[i];
      if (mine(g).length < 28 && f.kind === 'pepite' && f.price <= g.cash * 0.3) signFind(g, i);
    }
  }

  // Trop de joueurs : vendre le plus faible qui ne joue pas.
  while (mine(g).length > 27) {
    const on = new Set(validLineup(g, g.clubs[g.userClubId]));
    const out = [...mine(g)].filter((p) => !on.has(p.id)).sort((a, b) => ovr(a) - ovr(b))[0];
    if (!out) break;
    const price = quickSalePrice(out, g);
    if (!sellNow(g, out.id)) break;
    quick += price;
  }
}

/** Joue le prochain match du joueur, l'ordinateur faisant les changements à sa place. */
function playNext(g: Game): void {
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
  const g = createWorld(c.seed);
  const d4 = standings(g, DIVISIONS - 1).map((r) => r.clubId).sort((a, b) => clubLevel(g, b) - clubLevel(g, a));
  startCareer(g, d4[c.pick], LEVEL);
  console.log(`\n=== [${LEVEL}] Carrière ${c.seed} : ${g.clubs[g.userClubId].name} (Division 4, ${c.pick + 1}e club le plus fort sur 10)`);
  console.log(' saison  division   place  pts | caisse début → fin | salaires/j  entretien/j | effectif  onze  div.moy  meilleur | objectifs | ventes forcées div. | caisse des 3 premiers rivaux | ventes / achats du joueur | confiance | réput.');
  for (let s = 0; s < SEASONS; s++) {
    spent = 0;
    quick = 0;
    const div = g.clubs[g.userClubId].division;
    const cash0 = g.cash;
    for (const key of Object.keys(money) as (keyof typeof money)[]) money[key] = 0;
    while (g.round < ROUNDS) {
      manage(g);
      playNext(g);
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
    ];
    if (nationalOffer(g)) acceptNational(g);
    if (g.national && playNations(g, playerMap(g))) line.push(g.national.last?.champion ? 'France championne' : `France : ${g.national.last?.games.length} tour(s)`);
    console.log(line.join(' | '));
    if (DETAIL) {
      const sales = g.mercato.filter((m) => m.season === g.season && m.from === g.userClubId);
      const abroad = sales.filter((m) => m.to < 0).reduce((t, m) => t + m.fee, 0);
      const toAi = sales.filter((m) => m.to >= 0).reduce((t, m) => t + m.fee, 0);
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
    const before = g.userClubId;
    endSeason(g);
    if (g.userClubId !== before) console.log(`   → licencié : nouveau club ${g.clubs[g.userClubId].name} (${DIV_NAMES[g.clubs[g.userClubId].division]})`);
    g.clubs[g.userClubId].lineup = validLineup(g, g.clubs[g.userClubId]);
  }
  const b = g.buildings;
  console.log(
    `  Fin : caisse ${Math.round(g.cash)} k€, bâtiments ${b.stade}/${b.entrainement}/${b.formation}/${b.medical}, staff ${g.staff.adjoint}/${g.staff.recruteur}/${g.staff.kine}/${g.staff.scout}, ` +
      `seats ${g.seats?.vip ?? 0}/${g.seats?.loges ?? 0}, trophées ${g.badges.length}, nations ${g.national?.wins.length ?? '-'}, coupes ${g.cupWins.length}, Europe ${g.euroWins.length}, valeur de l'effectif ${Math.round(mine(g).reduce((s, p) => s + valueOf(p), 0))} k€ (vente rapide ${Math.round(mine(g).reduce((s, p) => s + quickSalePrice(p), 0))})`,
  );
}
