// Les offres d'emploi de fin de saison : un club plus ambitieux, ou un défi à relever ailleurs.
// Changer de club relance la carrière sur un nouveau projet, en gardant trophées et palmarès de l'entraîneur.

import { scale } from './values';
import { fixWageBudget } from './finances';
import { clubLevel, standings } from './league';
import { pickRival } from './hooks';
import type { Game } from './types';
import { DIVISIONS, MOVES, ROUNDS } from './world';
import { COUNTRY, countriesOf, divisionCode, slotOf, leagueName } from './countries';
import { initScouting } from './scout';
import { initStaff, LEGACY_RECRUIT_LEVEL } from './staff';
import { resetSponsors } from './sponsors';
import { initContracts } from './contracts';
import { resetBoard } from './board';
import { reputation } from './coach';

export interface JobOffer {
  clubId: number;
  kind: 'ambition' | 'defi' | 'etranger';
  title: string;
  text: string;
  /** Division du club la saison prochaine. */
  nextDivision: number;
  /** Niveau moyen de son meilleur onze. */
  level: number;
  /** Le pays du club, s'il est à l'étranger (voir countries.ts). */
  country?: string;
}

/** Division de chaque club la saison prochaine, d'après le classement final (montées et descentes). */
/** Après un licenciement : un club en difficulté dans la division où l'entraîneur aurait joué la saison prochaine. */
export function firedOffer(g: Game): JobOffer | undefined {
  const next = nextDivisions(g);
  const me = g.userClubId;
  const myNext = next.get(me) ?? g.clubs[me].division;
  const pool = [...next.entries()]
    .filter(([id, div]) => id !== me && div === myNext)
    .map(([id, div]) => ({ id, div, level: clubLevel(g, id) }))
    .sort((a, b) => a.level - b.level);
  // Pas le plus faible de tous : un des trois plus faibles, pour un vrai défi sans être hors de portée.
  const pick = pool[Math.min(2, pool.length - 1)];
  if (!pick) return undefined;
  return {
    clubId: pick.id,
    kind: 'defi',
    title: 'Un nouveau départ',
    text: `${g.clubs[pick.id].name} cherche un entraîneur pour se relever en ${leagueName(g, pick.div)}.`,
    nextDivision: pick.div,
    level: pick.level,
  };
}

export function nextDivisions(g: Game): Map<number, number> {
  const out = new Map<number, number>();
  for (let d = 0; d < DIVISIONS; d++) {
    const table = standings(g, d);
    table.forEach((r, i) => {
      let next = d;
      if (d > 0 && i < MOVES) next = d - 1;
      if (d < DIVISIONS - 1 && i >= table.length - MOVES) next = d + 1;
      out.set(r.clubId, next);
    });
  }
  return out;
}

/**
 * Les offres reçues en fin de saison, et seulement quand la saison est finie : un club plus ambitieux, un défi, et pour
 * un entraîneur de Division 1 qui a brillé, un club d'un autre pays (voir countries.ts). Jamais plus de trois.
 */
export function jobOffers(g: Game): JobOffer[] {
  if (g.userClubId < 0 || g.round < ROUNDS) return [];
  const next = nextDivisions(g);
  const me = g.userClubId;
  const myDiv = g.clubs[me].division;
  const myNext = next.get(me) ?? myDiv;
  const position = standings(g, myDiv).findIndex((r) => r.clubId === me) + 1;
  const myLevel = clubLevel(g, me);
  const others = [...next.entries()].filter(([id]) => id !== me).map(([id, div]) => ({ id, div, level: clubLevel(g, id) }));
  const offers: JobOffer[] = [];

  // Un club plus ambitieux, si la saison a été bonne… ou si la réputation de l'entraîneur le précède.
  if (position <= 3 || reputation(g) >= 50) {
    const bigger = myNext > 0 ? others.filter((c) => c.div < myNext) : others.filter((c) => c.div === 0 && c.level > myLevel + 1);
    const best = bigger.sort((a, b) => b.level - a.level)[0];
    if (best) {
      offers.push({
        clubId: best.id,
        kind: 'ambition',
        title: 'Un club plus ambitieux',
        text: `${g.clubs[best.id].name} te veut pour viser le titre en ${leagueName(g, best.div)}. Effectif plus fort, budget plus gros.`,
        nextDivision: best.div,
        level: best.level,
      });
    }
  }

  // Un défi : relever le club le plus faible de la division en dessous.
  const lower = Math.min(DIVISIONS - 1, myNext + 1);
  const weakest = others.filter((c) => c.div === lower).sort((a, b) => a.level - b.level)[0];
  if (weakest) {
    offers.push({
      clubId: weakest.id,
      kind: 'defi',
      title: 'Un défi à relever',
      text: `${g.clubs[weakest.id].name} est au plus mal en ${leagueName(g, lower)}. Sa direction compte sur toi pour tout reconstruire.`,
      nextDivision: lower,
      level: weakest.level,
    });
  }
  // Partir à l'étranger : un club de Division 1 d'un autre pays, à peu près de ton niveau (4 points de moins à 10 de plus),
  // qui ne descend pas.
  if (myDiv === 0 && g.abroad && (position <= 3 || reputation(g) >= 60)) {
    const candidates = countriesOf(g).slice(1).flatMap((_, k) => {
      const table = standings(g, divisionCode(k + 1, 0));
      return table.slice(0, table.length - MOVES).map((r) => ({ id: r.clubId, level: clubLevel(g, r.clubId) }));
    });
    const fit = candidates.filter((c) => c.level >= myLevel - 4 && c.level <= myLevel + 10).sort((a, b) => b.level - a.level)[0];
    if (fit) {
      const club = g.clubs[fit.id];
      const country = COUNTRY[countriesOf(g)[slotOf(club.division)]];
      offers.push({
        clubId: fit.id,
        kind: 'etranger',
        title: 'Un club étranger',
        text: `${club.name} te propose de partir ${country.in} : un autre championnat, un autre pays, une Division 1 à conquérir.`,
        nextDivision: 0,
        level: fit.level,
        country: country.name,
      });
    }
  }
  return offers;
}

/** Installations de départ selon la division du nouveau club (Division 1 à 4). */
const BUILDINGS_BY_DIV = [3, 2, 2, 1];

/**
 * Le joueur prend les rênes d'un autre club. Appelé en fin de saison, une fois les montées et descentes faites.
 * La carrière (trophées, palmarès, saisons) suit l'entraîneur ; la caisse, les installations, le staff,
 * les records et les légendes sont ceux du nouveau club. Renvoie le message à afficher.
 */
export function switchClub(g: Game, clubId: number): string {
  const old = g.clubs[g.userClubId];
  g.userClubId = clubId;
  const club = g.clubs[clubId];
  club.lineup = [];
  const div = club.division;
  const level = BUILDINGS_BY_DIV[div] ?? 1;
  g.buildings = { stade: level, entrainement: level, formation: level, medical: level, recrutement: Math.max(level, LEGACY_RECRUIT_LEVEL[div] ?? 1) };
  g.careUsed = 0;
  // Le staff reste à l'ancien club (les scouts emportent leur connaissance des pays, et leurs rapports restent là-bas).
  // Un club de Division 1 a déjà un chef dans chaque service.
  initScouting(g);
  initStaff(g, div === 0);
  // Les sponsors de l'ancien club restent là-bas : le nouveau a les siens, proposés au début de la saison.
  resetSponsors(g);
  initContracts(g);
  // Nouveau club, nouvelle direction ; chantier, places et emprunt restent à l'ancien club.
  resetBoard(g);
  delete g.works;
  delete g.seats;
  delete g.loan;
  g.cash = Math.round(30 * scale(g));
  g.fans = 50;
  // Nouveau club : sa direction fixe son budget de salaires.
  fixWageBudget(g);
  g.legends = [];
  g.records = { bigWin: null, streak: 0, bestStreak: 0, unbeaten: 0, bestUnbeaten: 0, wins: 0, played: 0 };
  g.offer = null;
  g.report = null;
  g.rewards = null;
  g.story = null;
  g.nextBoost = null;
  g.rivalId = pickRival(g);
  return `Tu quittes ${old.name} et prends les rênes de ${club.name}, en ${leagueName(g, div)}. Nouveau départ !`;
}
