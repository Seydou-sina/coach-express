// L'entraînement individuel (Équipe › Entraînement), à la Top Eleven : on choisit un joueur qui progresse encore et on
// le fait travailler seul.
// - Les séances particulières : quelques-unes par semaine pour tout le club (trois ; une de plus avec un centre
//   d'entraînement de niveau 3, une autre avec un bon adjoint), à donner une par une, toutes au même joueur si l'on
//   veut. Chacune remplit tout de suite sa jauge de progression, d'autant plus que l'exercice est chargé (voir
//   progress.ts), et travaille ses notes détaillées comme une séance de stage (voir training.ts). Le prix : sa
//   fraîcheur, à proportion de la charge (trois séances ordinaires coûtent à peu près un match), et, pour un joueur déjà
//   fatigué (sous 70 de fraîcheur), un risque de blessure. Aucun exercice ne gagne d'office : la jauge et la fatigue
//   suivent toutes deux la charge, l'exercice dit seulement quelles notes détaillées montent.
// - L'entraîneur particulier : engagé pour six journées de championnat auprès d'un joueur, il fait aller tous ses
//   progrès 1,5 fois plus vite (entraînement, matchs, stage et séances particulières, voir `tutorBoost`). Le prix : son
//   salaire des six journées, payé d'avance, qui grandit avec la division. Un seul à la fois ; il s'en va si le joueur
//   quitte le club.
// Les clubs de l'ordinateur donnent eux aussi leurs séances particulières à leurs meilleurs jeunes (voir
// `aiSoloAfterRound`), au rythme de leur centre d'entraînement (voir `aiTraining`, economy.ts).

import { familiesOf, FAMILY_OF, type DetailKey } from './attributes';
import { growthFactor } from './character';
import { aiTraining, careInMatch, medicalInMatch, progressChance } from './economy';
import { freshOf, MATCH_COST, matchLoad, SPENT, TIRED, tire } from './fresh';
import { userSquad } from './league';
import { daysGain, GROW, LAST_AGE, progressInCamp, stuck, YOUNG } from './progress';
import { ovr } from './ratings';
import { hashSeed, makeRng, rnd, weighted } from './rng';
import { SOLID, staffLevel } from './staff';
import { tierOf } from './study';
import { learn, learnRate, SESSIONS, type SessionKey } from './training';
import type { Game, Player, StatKey } from './types';
import { playerName, round1 } from './util';
import { fmtMoney, scale, trainingBoost } from './values';

// ---------- Les séances particulières ----------

/** Les exercices d'une séance particulière : ceux du programme de la semaine qui spécialisent. */
export const SOLO_KEYS: SessionKey[] = ['finition', 'passes', 'technique', 'defense', 'physique', 'puissance', 'mental', 'gardiens'];
/** Les séances particulières de la semaine : trois pour tout le club. */
export const SOLO_BASE = 3;
/** Une de plus avec un centre d'entraînement de ce niveau, une autre avec un bon adjoint (une note de 3 environ). */
export const SOLO_CENTRE = 3;
/** Ce qu'une séance remplit de la jauge, par point de charge, en journées pleines (une journée : 33 points pour un jeune). */
export const SOLO_DAYS = 0.4;
/** Ce qu'une séance coûte en fraîcheur, par point de charge, à un joueur de champ au physique moyen (un match : 21). */
export const SOLO_FRESH = 8;
/** Les notes détaillées : une séance particulière vaut une fois et demie une séance de la semaine, comme au stage. */
export const SOLO_DRILL = 1.5;
/** Le risque de blessure, par point de charge, d'un joueur à 50 de fraîcheur ; rien à partir de 70, le double à 30. */
export const SOLO_INJURY = 0.03;
/** Les absences d'une blessure de séance, en journées : courtes, le plus souvent (comme au stage). */
const HURT_LENGTH = [1, 2, 3];
const HURT_ODDS = [60, 30, 10];
const SALT = 7741;

/** Ce qu'a donné une séance particulière : à qui, quel exercice, ce qu'il y a gagné et ce qu'il y a laissé. */
export interface SoloReport {
  id: number;
  key: SessionKey;
  /** Les points de jauge gagnés, et les points de note qu'ils ont donnés. */
  gauge: number;
  points?: StatKey[];
  /** Sa jauge après la séance. */
  prog: number;
  /** La note détaillée travaillée, et ce qu'elle a pris. */
  dk?: DetailKey;
  dv?: number;
  /** Sa fraîcheur après la séance, et ce qu'elle a perdu. */
  fresh: number;
  dfresh: number;
  /** Blessé pendant la séance : ses journées d'absence. */
  hurt?: number;
}

/** Les séances particulières de la semaine : trois, une de plus avec un centre de niveau 3, une autre avec un bon adjoint. */
export function soloSlots(g: Game): number {
  return SOLO_BASE + (g.buildings.entrainement >= SOLO_CENTRE ? 1 : 0) + (staffLevel(g, 'adjoint') >= SOLID ? 1 : 0);
}

/** Les séances déjà données cette semaine (une nouvelle semaine commence à chaque journée). */
export function soloDone(g: Game): SoloReport[] {
  const s = g.solo;
  return s && s.season === g.season && s.round === g.round && s.club === g.userClubId ? s.done : [];
}

export const soloLeft = (g: Game): number => Math.max(0, soloSlots(g) - soloDone(g).length);

/** Les exercices qu'il peut faire : ceux des gardiens pour un gardien, ceux des joueurs de champ sinon (et ceux de tous). */
export function soloKeys(p: Pick<Player, 'pos'>): SessionKey[] {
  return SOLO_KEYS.filter((k) => {
    const who = SESSIONS[k].who;
    return who === 'all' || (who === 'keepers') === (p.pos === 'G');
  });
}

/** Pourquoi ce joueur ne peut pas avoir de séance particulière (null : il peut). */
export function soloRefusal(g: Game, p: Player): string | null {
  if (p.clubId !== g.userClubId) return 'Il n’est pas au club.';
  const why = stuck(p);
  if (why === 'age') return `Il ne progresse plus (plus de ${LAST_AGE} ans).`;
  if (why === 'pot') return 'Il a atteint son potentiel.';
  if ((p.out ?? 0) > 0) return 'Il est blessé.';
  if (soloLeft(g) <= 0) return 'Plus de séance cette semaine : elles reviennent après le match.';
  return null;
}

/** Les joueurs qui peuvent travailler seuls : ceux qui progressent encore, les plus jeunes et les plus prometteurs d'abord. */
export function soloCandidates(g: Game): Player[] {
  return userSquad(g)
    .filter((p) => !stuck(p))
    .sort((a, b) => a.age - b.age || b.pot - ovr(b) - (a.pot - ovr(a)) || a.id - b.id);
}

/** La fraîcheur que coûte l'exercice à ce joueur (un bon physique encaisse mieux, un gardien court peu). */
export function soloFresh(p: Player, key: SessionKey): number {
  return round1(SOLO_FRESH * SESSIONS[key].load * matchLoad(90, p.phy, p.pos === 'G'));
}

/** Le risque de blessure de l'exercice pour ce joueur, tel qu'il arrive : rien s'il est frais (70 et plus). */
export function soloRisk(g: Game, p: Player, key: SessionKey): number {
  const tired = (TIRED - freshOf(p)) / (TIRED - SPENT);
  if (tired <= 0) return 0;
  return Math.min(0.5, SOLO_INJURY * SESSIONS[key].load * tired * careInMatch(g).risk * medicalInMatch(g).risk);
}

/** Ce que l'exercice vaut en journées pleines d'entraînement : sa charge fait tout. */
export const soloDays = (key: SessionKey): number => SOLO_DAYS * SESSIONS[key].load;

/** Ce que l'exercice remplira de sa jauge, préparateurs, caractère et entraîneur particulier compris. */
export function soloGauge(g: Game, p: Player, key: SessionKey): number {
  const x = daysGain(g, p, soloDays(key));
  return round1(x.own + x.coach);
}

/** Donne une séance particulière à ce joueur, et en rend le compte rendu (null si ce n'est pas possible). */
export function playSolo(g: Game, playerId: number, key: SessionKey): SoloReport | null {
  const p = g.players.find((x) => x.id === playerId);
  if (!p || soloRefusal(g, p) || !soloKeys(p).includes(key)) return null;
  if (!g.solo || soloDone(g) !== g.solo.done) g.solo = { season: g.season, round: g.round, club: g.userClubId, done: [] };
  const week = g.solo;
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, week.done.length, p.id, SALT));
  const s = SESSIONS[key];
  const before = freshOf(p);
  // Le risque se lit avant la séance : c'est la fatigue avec laquelle il arrive qui compte.
  const risk = soloRisk(g, p, key);
  // Les notes détaillées de l'exercice : la première de son métier est celle qu'on montre.
  const report: SoloReport = { id: p.id, key, gauge: 0, prog: 0, fresh: before, dfresh: 0 };
  if (s.details) {
    const fams = familiesOf(p);
    const dk = s.details.find((k) => fams[FAMILY_OF[k]].includes(k));
    const was = dk ? (p.drill?.[dk] ?? 0) : 0;
    learn(p, s.details, learnRate(p) * trainingBoost(g) * growthFactor(p) * SOLO_DRILL);
    if (dk) {
      report.dk = dk;
      report.dv = Math.round(((p.drill?.[dk] ?? 0) - was) * 100) / 100;
    }
  }
  // La jauge de progression, d'un coup (préparateurs et entraîneur particulier compris).
  const res = progressInCamp(g, p, soloDays(key), rng);
  report.gauge = res.gauge;
  if (res.gains.length > 0) report.points = res.gains.map((x) => x.stat);
  report.prog = Math.round(p.prog ?? 0);
  // La fraîcheur, à proportion de la charge.
  tire(p, soloFresh(p, key) / MATCH_COST);
  report.fresh = freshOf(p);
  report.dfresh = round1(report.fresh - before);
  if (risk > 0 && rnd(rng) < risk) {
    const out = HURT_LENGTH[weighted(rng, HURT_ODDS)];
    p.out = Math.max(p.out ?? 0, out);
    report.hurt = out;
  }
  week.done.push(report);
  return report;
}

// ---------- L'entraîneur particulier ----------

/** Un contrat de six journées de championnat. */
export const TUTOR_ROUNDS = 6;
/** Son salaire, par journée, en k€ × l'échelle de la division (12 k€ les six journées en Division 4, 72 en Division 1). */
export const TUTOR_WAGE = 2;

/** Ce que coûtent les six journées de l'entraîneur particulier, payées d'avance. */
export const tutorCost = (g: Game): number => Math.round(TUTOR_WAGE * TUTOR_ROUNDS * scale(g));

/** L'entraîneur particulier du club, s'il en a un : le joueur qu'il suit et les journées qui restent. */
export function tutorOf(g: Game): { p: Player; left: number; total: number } | null {
  const t = g.tutor;
  if (!t || t.club !== g.userClubId || t.left <= 0) return null;
  const p = g.players.find((x) => x.id === t.playerId && x.clubId === g.userClubId);
  return p ? { p, left: t.left, total: t.total } : null;
}

/** Pourquoi on ne peut pas engager un entraîneur particulier pour ce joueur (null : on peut). */
export function tutorRefusal(g: Game, p: Player): string | null {
  if (p.clubId !== g.userClubId) return 'Il n’est pas au club.';
  const now = tutorOf(g);
  if (now) return now.p.id === p.id ? 'Il a déjà son entraîneur particulier.' : `Ton entraîneur particulier suit déjà ${playerName(now.p)}.`;
  const why = stuck(p);
  if (why === 'age') return `Il ne progresse plus (plus de ${LAST_AGE} ans).`;
  if (why === 'pot') return 'Il a atteint son potentiel.';
  if (g.cash < tutorCost(g)) return `Il faut ${fmtMoney(tutorCost(g))} en caisse.`;
  return null;
}

/** Engage l'entraîneur particulier pour ce joueur : six journées, payées d'avance. Faux si ce n'est pas possible. */
export function hireTutor(g: Game, playerId: number): boolean {
  const p = g.players.find((x) => x.id === playerId);
  if (!p || tutorRefusal(g, p)) return false;
  g.cash = round1(g.cash - tutorCost(g));
  g.tutor = { playerId: p.id, left: TUTOR_ROUNDS, total: TUTOR_ROUNDS, club: g.userClubId };
  return true;
}

/** Après chaque journée de championnat : une journée de moins au contrat ; à la fin, ou si le joueur est parti, il s'en va. */
export function tutorAfterRound(g: Game): string[] {
  const t = g.tutor;
  if (!t) return [];
  const p = g.players.find((x) => x.id === t.playerId);
  if (t.club !== g.userClubId || !p || p.clubId !== g.userClubId) {
    delete g.tutor;
    return t.club === g.userClubId ? ['Ton entraîneur particulier s’en va : son joueur a quitté le club.'] : [];
  }
  t.left--;
  if (t.left > 0) return [];
  delete g.tutor;
  return [`L’entraîneur particulier de ${playerName(p)} a fini ses ${t.total} journées.`];
}

// ---------- Les clubs de l'ordinateur ----------

/** Les séances particulières d'un club de l'ordinateur chaque semaine : celles d'un club moyen, une par jeune. */
export const AI_SOLO = 3;

/**
 * Les clubs de l'ordinateur : chaque semaine, leurs meilleurs jeunes (les plus grands potentiels qui progressent encore)
 * ont chacun une séance particulière ordinaire (charge 1). Leurs joueurs n'ont pas de jauge : la séance leur donne une
 * chance de gagner un point, celle de la part de journée qu'elle vaut, au rythme du centre du club (voir economy.ts).
 * Sans fatigue ni blessure : un club de l'ordinateur ménage ses titulaires.
 */
export function aiSoloAfterRound(g: Game): void {
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, SALT));
  const byClub = new Map<number, Player[]>();
  for (const p of g.players) {
    if (p.clubId < 0 || p.clubId === g.userClubId || p.age > YOUNG || (p.out ?? 0) > 0 || stuck(p)) continue;
    const list = byClub.get(p.clubId);
    if (list) list.push(p);
    else byClub.set(p.clubId, [p]);
  }
  const days = SOLO_DAYS * SESSIONS.finition.load;
  for (const [clubId, young] of byClub) {
    const c = g.clubs[clubId];
    if (!c || tierOf(c) < 0) continue;
    young.sort((a, b) => b.pot - a.pot || a.age - b.age || a.id - b.id);
    const pace = aiTraining(g, clubId);
    for (const p of young.slice(0, AI_SOLO)) {
      if (rnd(rng) >= progressChance(p, true, pace) * days) continue;
      const stat = STAT_KEYS[weighted(rng, GROW[p.pos])];
      if (p[stat] < 99) p[stat]++;
    }
  }
}

const STAT_KEYS: StatKey[] = ['att', 'def', 'phy', 'men'];
