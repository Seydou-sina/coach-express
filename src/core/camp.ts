// Les stages : la présaison (6 séances avant la première journée) et, si le club part au soleil pendant la trêve
// hivernale, un stage de 4 séances. À la différence du programme de la semaine (training.ts), qui tourne tout seul, les
// séances d'un stage se jouent une à une, à la Top Eleven : on choisit l'exercice, puis on voit ce que chacun y a gagné
// (jauge de progression, note détaillée travaillée) et ce qu'il y a laissé (fraîcheur), le joueur qui s'est distingué et,
// parfois, un blessé.
//
// Une séance :
// - remplit la jauge de progression de ceux qui la suivent, d'une part de journée selon l'exercice (le travail de fond
//   le plus, la récupération rien) ; un joueur tiré au sort, « le joueur de la séance », en prend deux fois plus ;
// - spécialise leurs notes détaillées, comme une séance de la semaine en plus fort (une fois et demie), à somme nulle ;
//   les gardiens, pendant un exercice de joueurs de champ, travaillent réflexes et sorties ;
// - entame leur fraîcheur selon sa charge (la récupération en rend un tiers de ce qui manque) ;
// - fait courir un petit risque de blessure aux séances chargées (physique, puissance, match amical), plus grand pour un
//   joueur déjà entamé, réduit par le centre médical et le kiné.
// Les matchs amicaux préparent le premier match après le stage (+2 % au collectif chacun, jusqu'à +4 %).
//
// À la fin du stage, une semaine de repos (comme entre deux journées) rend une partie de la fraîcheur perdue, et le
// bilan part dans les messages. L'adjoint peut finir le stage à ta place ; il le fait de lui-même si le match commence.

import { familiesOf, FAMILY_OF, type DetailKey } from './attributes';
import { growthFactor } from './character';
import { careInMatch, medicalInMatch, recoveryBoost } from './economy';
import { freshOf, MATCH_COST, matchLoad, rest, tire, WEEK_REST } from './fresh';
import { tell } from './inbox';
import { userSquad } from './league';
import { baseRate, progressInCamp } from './progress';
import { hashSeed, makeRng, pick, rnd, weighted } from './rng';
import { learn, learnRate, SESSIONS, type SessionKey } from './training';
import type { Game, Player, StatKey } from './types';
import { addBoost, plural, round1 } from './util';
import { trainingBoost } from './values';

export type CampKind = 'presaison' | 'treve';
export type CampDrill = 'collectif' | 'finition' | 'passes' | 'technique' | 'defense' | 'physique' | 'puissance' | 'mental' | 'amical' | 'repos';

export interface CampDrillInfo {
  label: string;
  /** Ce qu'il fait, en une phrase. */
  text: string;
  /** Sa charge : ce qu'il coûte en fraîcheur (0 à 2) ; au-delà de 1, un petit risque de blessure. */
  load: number;
  /** Ce qu'il remplit de la jauge de progression, en journées pleines (une journée : 33 points pour un jeune). */
  days: number;
  /** Les notes détaillées travaillées. */
  details?: DetailKey[];
  /** Qui le suit : les joueurs de champ (les gardiens font alors leur travail à part), ou tout le monde. */
  who: 'field' | 'all';
  /** Son rangement à l'écran. */
  group: 'fond' | 'specialite' | 'repos';
}

/** Un exercice repris du programme de la semaine : mêmes notes, même charge. */
const fromSession = (k: SessionKey, days: number): CampDrillInfo => {
  const s = SESSIONS[k];
  return { label: s.label, text: s.text, load: s.load, days, details: s.details, who: s.who === 'all' ? 'all' : 'field', group: 'specialite' };
};

export const CAMP_DRILLS: Record<CampDrill, CampDrillInfo> = {
  collectif: { label: 'Travail de fond', text: 'Un peu de tout, en grand groupe : la plus grosse part de progression, sans spécialiser personne.', load: 1, days: 0.8, who: 'all', group: 'fond' },
  amical: {
    label: 'Match amical',
    text: 'Contre un club du coin : de la progression, et la mise en place du premier match (+2 % au collectif, jusqu’à +4 %).',
    load: 1.5, days: 0.5, who: 'all', group: 'fond',
  },
  finition: fromSession('finition', 0.5),
  passes: fromSession('passes', 0.5),
  technique: fromSession('technique', 0.5),
  defense: fromSession('defense', 0.5),
  physique: fromSession('physique', 0.6),
  puissance: fromSession('puissance', 0.6),
  mental: fromSession('mental', 0.4),
  repos: { label: 'Récupération', text: 'Piscine et soins : chacun regagne un tiers de la fraîcheur qui lui manque. Pas de progrès.', load: 0, days: 0, who: 'all', group: 'repos' },
};
export const CAMP_DRILL_KEYS = Object.keys(CAMP_DRILLS) as CampDrill[];

/** Le nombre de séances de chaque stage. */
export const CAMP_TOTAL: Record<CampKind, number> = { presaison: 6, treve: 4 };
export const CAMP_TITLE: Record<CampKind, string> = { presaison: 'Stage de présaison', treve: 'Stage de la trêve' };
/**
 * Le stage de présaison fait beaucoup progresser : chaque séance y vaut trois fois une séance de la trêve (jauge de
 * progression et notes détaillées). Six séances de présaison valent ainsi à peu près une demi-saison d'entraînement.
 */
export const CAMP_GROWTH: Record<CampKind, number> = { presaison: 3, treve: 1 };
/** Points de fraîcheur qu'une séance de charge 1 coûte à un joueur de champ au physique moyen. */
export const CAMP_FRESH = 6;
/** La récupération : la part de la fraîcheur manquante qu'elle rend. */
export const CAMP_REST = 0.35;
/** Les notes détaillées : une séance de stage vaut une fois et demie une séance de la semaine. */
export const CAMP_DRILL = 1.5;
/** Le risque de blessure par point de charge au-delà de 1, pour un joueur frais. */
export const CAMP_INJURY = 0.006;
/** Un match amical : +2 % au collectif du premier match ; deux au plus comptent. */
export const AMICAL_BOOST = 0.02;
export const AMICAL_MAX = 2;
/** Le travail des gardiens pendant un exercice de joueurs de champ. */
const KEEPER_WORK: DetailKey[] = ['ref', 'sor'];
/** Les absences d'une blessure de stage, en journées : courtes, le plus souvent. */
const HURT_LENGTH = [1, 2, 3];
const HURT_ODDS = [60, 30, 10];
const SALT = 7717;

/** Ce que l'adjoint fait faire quand on lui laisse le stage : du fond, du physique, un amical, et du repos si besoin. */
const ADJOINT_PLAN: Record<CampKind, CampDrill[]> = {
  presaison: ['physique', 'collectif', 'technique', 'defense', 'collectif', 'amical'],
  treve: ['collectif', 'finition', 'amical', 'collectif'],
};
/** Sous cette fraîcheur moyenne, l'adjoint fait souffler l'équipe. */
const ADJOINT_REST = 72;

/** Une ligne du compte rendu d'une séance : un joueur, ce qu'il a gagné et laissé. */
export interface CampRow {
  id: number;
  /** Points de jauge gagnés. */
  gauge: number;
  /** Les points de note gagnés (jauge pleine). */
  points?: StatKey[];
  /** La note détaillée travaillée, et ce qu'elle a pris. */
  dk?: DetailKey;
  dv?: number;
  /** Fraîcheur après la séance, et ce qu'elle a bougé. */
  fresh: number;
  dfresh: number;
}

export interface CampReport {
  drill: CampDrill;
  rows: CampRow[];
  /** Le joueur de la séance : deux fois plus de progrès. */
  star?: number;
  hurt?: { id: number; out: number }[];
}

export interface Camp {
  kind: CampKind;
  total: number;
  /** Les séances jouées, dans l'ordre. */
  done: CampDrill[];
  /** Le compte rendu de la dernière séance, pour l'écran. */
  last?: CampReport;
  /** Les points de note gagnés et les blessés, depuis le début du stage. */
  points: number;
  hurt: number;
}

export const newCamp = (kind: CampKind): Camp => ({ kind, total: CAMP_TOTAL[kind], done: [], points: 0, hurt: 0 });
export const campLeft = (c: Camp): number => Math.max(0, c.total - c.done.length);

/** Les joueurs qui suivent le stage : tout l'effectif, sauf les blessés. */
const trainees = (g: Game): Player[] => userSquad(g).filter((p) => !p.out);

/** La fraîcheur moyenne de ceux qui suivent le stage. */
export function campFreshness(g: Game): number {
  const squad = trainees(g);
  return squad.length === 0 ? 100 : Math.round(squad.reduce((s, p) => s + freshOf(p), 0) / squad.length);
}

/** Le risque de blessure d'un joueur dans cet exercice (0 pour les séances légères). */
export function campRisk(g: Game, p: Player, drill: CampDrill): number {
  const load = CAMP_DRILLS[drill].load;
  if (load <= 1) return 0;
  return CAMP_INJURY * (load - 1) * careInMatch(g).risk * medicalInMatch(g).risk * (1 + (100 - freshOf(p)) / 60);
}

/** Joue la séance suivante du stage avec cet exercice, et en rend le compte rendu (null s'il n'y a pas de séance à jouer). */
export function playCampSession(g: Game, drill: CampDrill): CampReport | null {
  const camp = g.camp;
  const d = CAMP_DRILLS[drill];
  if (!camp || !d || campLeft(camp) === 0 || g.userClubId < 0) return null;
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, camp.done.length, SALT));
  const squad = trainees(g);
  const boost = trainingBoost(g);
  const recovery = recoveryBoost(g);
  // Le joueur de la séance, parmi ceux qui progressent encore.
  const keen = d.days > 0 ? squad.filter((p) => baseRate(p) > 0) : [];
  const star = keen.length > 0 ? pick(rng, keen).id : undefined;
  const rows: CampRow[] = [];
  const hurt: { id: number; out: number }[] = [];
  for (const p of squad) {
    const before = freshOf(p);
    const row: CampRow = { id: p.id, gauge: 0, fresh: before, dfresh: 0 };
    if (drill === 'repos') {
      rest(p, CAMP_REST, recovery);
    } else {
      // Les notes détaillées : l'exercice, ou le travail des gardiens pendant un exercice de joueurs de champ.
      const keys = p.pos === 'G' && d.who === 'field' ? KEEPER_WORK : d.details;
      if (keys) {
        const fams = familiesOf(p);
        const dk = keys.find((k) => fams[FAMILY_OF[k]].includes(k));
        const was = dk ? (p.drill?.[dk] ?? 0) : 0;
        learn(p, keys, learnRate(p) * boost * growthFactor(p) * CAMP_DRILL * CAMP_GROWTH[camp.kind]);
        if (dk) {
          row.dk = dk;
          row.dv = Math.round(((p.drill?.[dk] ?? 0) - was) * 100) / 100;
        }
      }
      // La jauge de progression.
      const res = progressInCamp(g, p, d.days * (p.id === star ? 2 : 1) * CAMP_GROWTH[camp.kind], rng);
      row.gauge = res.gauge;
      if (res.gains.length > 0) row.points = res.gains.map((x) => x.stat);
      // La fraîcheur : la charge, pesée comme un match (un bon physique encaisse mieux, un gardien court peu).
      tire(p, (CAMP_FRESH * d.load * matchLoad(90, p.phy, p.pos === 'G')) / MATCH_COST);
      // Le risque, pour les séances chargées.
      const risk = campRisk(g, p, drill);
      if (risk > 0 && rnd(rng) < risk) {
        const out = HURT_LENGTH[weighted(rng, HURT_ODDS)];
        p.out = Math.max(p.out ?? 0, out);
        hurt.push({ id: p.id, out });
      }
    }
    row.fresh = freshOf(p);
    row.dfresh = round1(row.fresh - before);
    rows.push(row);
  }
  const report: CampReport = { drill, rows };
  if (star !== undefined) report.star = star;
  if (hurt.length > 0) report.hurt = hurt;
  camp.done.push(drill);
  camp.last = report;
  camp.points += rows.reduce((s, r) => s + (r.points?.length ?? 0), 0);
  camp.hurt += hurt.length;
  return report;
}

/** L'exercice que l'adjoint choisirait pour la séance suivante. */
export function adjointDrill(g: Game): CampDrill {
  const camp = g.camp;
  if (!camp) return 'collectif';
  if (campFreshness(g) < ADJOINT_REST) return 'repos';
  return ADJOINT_PLAN[camp.kind][camp.done.length] ?? 'collectif';
}

/** L'adjoint joue les séances qui restent. */
export function autoCamp(g: Game): void {
  while (g.camp && campLeft(g.camp) > 0) {
    if (!playCampSession(g, adjointDrill(g))) break;
  }
}

/** Le stage se termine (l'adjoint joue d'abord ce qui reste) : la semaine de repos, la mise en place, le bilan. */
export function finishCamp(g: Game): void {
  const camp = g.camp;
  if (!camp) return;
  autoCamp(g);
  const recovery = recoveryBoost(g);
  for (const p of userSquad(g)) rest(p, WEEK_REST, recovery);
  const amical = Math.min(AMICAL_MAX, camp.done.filter((d) => d === 'amical').length);
  if (amical > 0) {
    const pct = Math.round(AMICAL_BOOST * amical * 100);
    addBoost(g, { att: 1, def: 1, ctl: 1 + AMICAL_BOOST * amical, label: `Matchs amicaux du stage : contrôle du jeu +${pct} %` });
  }
  const hurt = camp.hurt > 0 ? plural(camp.hurt, 'blessé') : 'aucun blessé';
  tell(
    g,
    `${CAMP_TITLE[camp.kind]} terminé : ${plural(camp.done.length, 'séance')}, ${plural(camp.points, 'point')} de progression, ${hurt}. ` +
      `Fraîcheur moyenne à la reprise : ${campFreshness(g)}.`,
  );
  g.camp = null;
}

