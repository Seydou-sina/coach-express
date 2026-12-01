// Les prochaines étapes : ce qui est à portée de main (un record à battre, le 50e but d'un joueur, le retour du scout…),
// pour qu'il reste toujours quelque chose à aller chercher au prochain match. Et les étapes franchies, que l'on fête.

import { fmtMoney, REVEAL_APPS } from './economy';
import { clubValue, VALUE_STEPS } from './owner';
import { standings } from './game';
import { BADGES } from './hooks';
import { GAUGE, nextPointIn } from './progress';
import { ovr } from './ratings';
import { countryOf } from './scout';
import { clauseState, dealOf, SLOTS } from './sponsors';
import { fullName, memberById } from './staff';
import { WINDOWS } from './transfers';
import type { Game, Player } from './types';
import { DIVISIONS, MOVES, ROUNDS } from './world';

// ---------- Les paliers ----------

/** Matchs et victoires à la tête du club, buts et matchs d'un joueur sous tes couleurs : les nombres ronds que l'on fête. */
export const MATCH_STEPS = [10, 25, 50, 100, 150, 200, 250, 300, 400, 500];
export const WIN_STEPS = [10, 25, 50, 100, 150, 200, 300];
export const GOAL_STEPS = [10, 25, 50, 75, 100, 150, 200];
export const APP_STEPS = [50, 100, 150, 200, 300];

const nextOf = (steps: number[], n: number): number | null => steps.find((s) => s > n) ?? null;
const crossed = (steps: number[], before: number, after: number): number | null => [...steps].reverse().find((s) => before < s && after >= s) ?? null;
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n > 1 ? many : one}`;
const nth = (n: number): string => `${n}e`;
const short = (p: { first: string; last: string }): string => `${p.first[0]}. ${p.last}`;
const badgeTitle = (id: string): string => BADGES.find((b) => b.id === id)?.title ?? id;
const mineOf = (g: Game): Player[] => g.players.filter((p) => p.clubId === g.userClubId);

// ---------- Les étapes franchies ----------

/** L'état du club juste avant un match : ce qu'il faut pour savoir, après, quelles étapes viennent d'être franchies. */
export interface FeatSnapshot {
  bestStreak: number;
  bestUnbeaten: number;
  played: number;
  wins: number;
  legends: Map<number, { goals: number; apps: number }>;
  /** Le meilleur buteur de l'histoire du club. */
  record: { id: number; goals: number } | null;
}

const topScorer = (g: Game): { id: number; name: string; goals: number } | null => {
  const top = [...g.legends].sort((a, b) => b.goals - a.goals || a.id - b.id)[0];
  return top && top.goals > 0 ? top : null;
};

export function snapshot(g: Game): FeatSnapshot {
  const top = topScorer(g);
  return {
    bestStreak: g.records.bestStreak,
    bestUnbeaten: g.records.bestUnbeaten,
    played: g.records.played,
    wins: g.records.wins,
    legends: new Map(g.legends.map((l) => [l.id, { goals: l.goals, apps: l.apps }])),
    record: top ? { id: top.id, goals: top.goals } : null,
  };
}

/**
 * Les étapes franchies pendant le match qui vient de se jouer (records et légendes déjà mis à jour) :
 * un record battu, un nombre rond de matchs ou de victoires, le 50e but d'un joueur, un nouveau meilleur buteur du club.
 */
export function featsSince(g: Game, before: FeatSnapshot): string[] {
  const rec = g.records;
  const out: string[] = [];
  if (rec.bestStreak > before.bestStreak && rec.bestStreak >= 3) out.push(`${rec.bestStreak} victoires de suite : c'est ta meilleure série à la tête du club.`);
  if (rec.bestUnbeaten > before.bestUnbeaten && rec.bestUnbeaten >= 5) out.push(`${rec.bestUnbeaten} matchs sans défaite : c'est ton record d'invincibilité.`);
  const played = crossed(MATCH_STEPS, before.played, rec.played);
  if (played) out.push(`${nth(played)} match à la tête du club (${plural(rec.wins, 'victoire')}).`);
  const wins = crossed(WIN_STEPS, before.wins, rec.wins);
  if (wins) out.push(`${nth(wins)} victoire avec le club.`);
  for (const l of g.legends) {
    const was = before.legends.get(l.id) ?? { goals: 0, apps: 0 };
    const goals = crossed(GOAL_STEPS, was.goals, l.goals);
    if (goals) out.push(`${nth(goals)} but de ${l.name} sous tes couleurs.`);
    const apps = crossed(APP_STEPS, was.apps, l.apps);
    if (apps) out.push(`${nth(apps)} match de ${l.name} sous tes couleurs.`);
  }
  const top = topScorer(g);
  if (top && before.record && top.id !== before.record.id && top.goals > before.record.goals && top.goals >= 10) {
    out.push(`${top.name} devient le meilleur buteur de l'histoire du club (${top.goals} buts).`);
  }
  return out;
}

/** Les étapes franchies au dernier match joué, pour les fêter sur l'écran du club ; vide dès qu'un autre match est passé. */
export const latestFeats = (g: Game): string[] => (g.feats && g.feats.at === g.records.played ? g.feats.lines : []);

// ---------- Les prochaines étapes ----------

export type StepGroup = 'record' | 'joueur' | 'club' | 'classement' | 'attente';

export interface Step {
  id: string;
  group: StepGroup;
  text: string;
  /** Proximité, à peu près en matchs : plus c'est petit, plus c'est proche. */
  near: number;
  /** Avancement de 0 à 1, quand il se mesure. */
  progress?: number;
  /** Le joueur concerné, pour ouvrir sa fiche. */
  playerId?: number;
}

export const STEP_GROUP_LABEL: Record<StepGroup, string> = {
  record: 'Record',
  joueur: 'Joueur',
  club: 'Club',
  classement: 'Classement',
  attente: 'Bientôt',
};

function recordSteps(g: Game): Step[] {
  const rec = g.records;
  const out: Step[] = [];
  // La série de victoires en cours, face à la meilleure.
  if (rec.streak >= 1 && rec.bestStreak >= 2) {
    const need = rec.bestStreak + 1 - rec.streak;
    if (need >= 1 && need <= 3) {
      out.push({
        id: 'streak', group: 'record', near: need, progress: rec.streak / (rec.bestStreak + 1),
        text: need === 1
          ? `Une victoire de plus et tu bats ton record : ${rec.bestStreak} victoires de suite.`
          : `Encore ${need} victoires de suite pour battre ton record (${rec.bestStreak}).`,
      });
    }
  }
  // Le trophée d'une série, quand il est à portée (inutile de le dire deux fois si le record tombe au même match).
  const recordNeed = out[0] ? rec.bestStreak + 1 - rec.streak : 0;
  for (const [id, goal] of [['streak3', 3], ['streak5', 5]] as const) {
    const need = goal - rec.streak;
    if (g.badges.includes(id) || rec.streak < 1 || need < 1 || need > 2) continue;
    if (need === recordNeed) break;
    out.push({ id, group: 'record', near: need + 0.2, progress: rec.streak / goal, text: `Encore ${plural(need, 'victoire')} de suite pour le trophée « ${badgeTitle(id)} ».` });
    break;
  }
  // L'invincibilité.
  if (rec.unbeaten >= 3 && rec.bestUnbeaten >= 4) {
    const need = rec.bestUnbeaten + 1 - rec.unbeaten;
    if (need >= 1 && need <= 3) {
      out.push({
        id: 'unbeaten', group: 'record', near: need + 0.1, progress: rec.unbeaten / (rec.bestUnbeaten + 1),
        text: `Encore ${plural(need, 'match')} sans défaite pour battre ton record (${rec.bestUnbeaten}).`,
      });
    }
  }
  if (!g.badges.includes('unbeaten10') && rec.unbeaten >= 6 && rec.unbeaten < 10) {
    const need = 10 - rec.unbeaten;
    out.push({ id: 'unbeaten10', group: 'record', near: need + 0.2, progress: rec.unbeaten / 10, text: `Encore ${plural(need, 'match')} sans défaite pour le trophée « ${badgeTitle('unbeaten10')} ».` });
  }
  return out;
}

function clubSteps(g: Game): Step[] {
  const rec = g.records;
  const out: Step[] = [];
  const played = nextOf(MATCH_STEPS, rec.played);
  if (played && played - rec.played <= 5) {
    const left = played - rec.played;
    out.push({
      id: 'played', group: 'club', near: left, progress: rec.played / played,
      text: left === 1 ? `Le prochain match sera ton ${nth(played)} à la tête du club.` : `Ton ${nth(played)} match à la tête du club dans ${left} matchs.`,
    });
  }
  const wins = nextOf(WIN_STEPS, rec.wins);
  if (wins && wins - rec.wins <= 3) {
    const left = wins - rec.wins;
    out.push({ id: 'wins', group: 'club', near: left * 2, progress: rec.wins / wins, text: `Encore ${plural(left, 'victoire')} pour ta ${nth(wins)} avec le club.` });
  }
  // La valeur du club, quand un chiffre rond est tout proche (à 6 % près).
  const value = clubValue(g).total;
  const round = VALUE_STEPS.find((v) => v > value);
  if (round && round - value <= round * 0.06) {
    out.push({ id: 'value', group: 'club', near: 2.2, progress: value / round, text: `Encore ${Math.ceil(round - value)} k€ pour que le club vaille ${fmtMoney(round)}.` });
  }
  // Une prime de sponsor à portée : encore quelques buts, encore quelques supporters.
  for (const slot of SLOTS) {
    const deal = dealOf(g, slot);
    for (const c of deal?.clauses ?? []) {
      if (c.kind !== 'buts' && c.kind !== 'supporters') continue;
      const st = clauseState(g, c);
      const left = c.target - st.now;
      if (st.met || left > (c.kind === 'buts' ? 5 : 6)) continue;
      const what = c.kind === 'buts' ? plural(left, 'but') : `${plural(left, 'point')} de supporters`;
      out.push({ id: `sponsor-${slot}-${c.kind}`, group: 'club', near: c.kind === 'buts' ? left * 0.8 : Math.ceil(left / 3), progress: st.now / c.target, text: `Encore ${what} pour la prime de ${deal!.name} (+${c.bonus} k€).` });
    }
  }
  if (!g.badges.includes('rich') && g.cash >= 200 && g.cash < 300) {
    out.push({ id: 'rich', group: 'club', near: 3, progress: g.cash / 300, text: `Encore ${Math.ceil(300 - g.cash)} k€ en caisse pour le trophée « ${badgeTitle('rich')} ».` });
  }
  if (!g.badges.includes('fans') && g.fans >= 80 && g.fans < 90) {
    out.push({ id: 'fans', group: 'club', near: Math.ceil((90 - g.fans) / 3), progress: g.fans / 90, text: `Encore ${plural(90 - g.fans, 'point')} de supporters pour le trophée « ${badgeTitle('fans')} ».` });
  }
  return out;
}

function playerSteps(g: Game): Step[] {
  const squad = mineOf(g);
  const legend = new Map(g.legends.map((l) => [l.id, l]));
  const out: Step[] = [];
  for (const p of squad) {
    const l = legend.get(p.id);
    if (!l) continue;
    const goals = nextOf(GOAL_STEPS, l.goals);
    if (goals && goals - l.goals <= 3) {
      const left = goals - l.goals;
      out.push({ id: `goals-${p.id}`, group: 'joueur', near: left * 1.5, progress: l.goals / goals, playerId: p.id, text: `${short(p)} à ${plural(left, 'but')} de son ${nth(goals)} sous tes couleurs.` });
    }
    const apps = nextOf(APP_STEPS, l.apps);
    if (apps && apps - l.apps <= 3) {
      const left = apps - l.apps;
      out.push({ id: `apps-${p.id}`, group: 'joueur', near: left, progress: l.apps / apps, playerId: p.id, text: `${short(p)} à ${plural(left, 'match')} de son ${nth(apps)} sous tes couleurs.` });
    }
  }
  // Le record de buts du club, quand un joueur de l'effectif s'en approche.
  const top = topScorer(g);
  if (top && top.goals >= 10) {
    const chaser = squad
      .map((p) => ({ p, goals: legend.get(p.id)?.goals ?? 0 }))
      .filter((x) => x.p.id !== top.id && top.goals - x.goals <= 4 && top.goals - x.goals >= 0)
      .sort((a, b) => b.goals - a.goals)[0];
    if (chaser) {
      const gap = top.goals - chaser.goals;
      out.push({
        id: 'record-goals', group: 'joueur', near: gap * 1.5 + 0.5, progress: chaser.goals / (top.goals + 1), playerId: chaser.p.id,
        text: gap === 0
          ? `${short(chaser.p)} a égalé le record de buts du club (${top.name}, ${top.goals}) : encore un et il est seul en tête.`
          : `${short(chaser.p)} à ${plural(gap, 'but')} du record du club (${top.name}, ${top.goals}).`,
      });
    }
  }
  // Le trophée du buteur de la saison.
  if (!g.badges.includes('scorer')) {
    const best = [...squad].sort((a, b) => b.goals - a.goals)[0];
    if (best && best.goals >= 8 && best.goals < 12) {
      out.push({ id: 'scorer', group: 'joueur', near: (12 - best.goals) * 1.5, progress: best.goals / 12, playerId: best.id, text: `${short(best)} à ${plural(12 - best.goals, 'but')} du trophée « ${badgeTitle('scorer')} ».` });
    }
  }
  // Un joueur à un match de son prochain point : le jeune au plus fort potentiel d'abord.
  const ready = squad
    .filter((p) => nextPointIn(g, p) === 1)
    .sort((a, b) => a.age - b.age || b.pot - ovr(b) - (a.pot - ovr(a)))[0];
  if (ready) {
    out.push({ id: `point-${ready.id}`, group: 'joueur', near: 1.05, progress: Math.min(1, (ready.prog ?? 0) / GAUGE), playerId: ready.id, text: `${short(ready)} gagne un point au prochain match, s'il le joue.` });
  }
  // Un potentiel qui va se révéler.
  const hidden = squad
    .filter((p) => p.hidden !== undefined && p.age <= 23 && REVEAL_APPS - p.apps >= 1 && REVEAL_APPS - p.apps <= 2)
    .sort((a, b) => b.pot + (b.hidden ?? 0) - (a.pot + (a.hidden ?? 0)))[0];
  if (hidden) {
    const left = REVEAL_APPS - hidden.apps;
    out.push({ id: `reveal-${hidden.id}`, group: 'joueur', near: left + 0.3, progress: hidden.apps / REVEAL_APPS, playerId: hidden.id, text: `Encore ${plural(left, 'match')} et le vrai potentiel de ${short(hidden)} se révèle.` });
  }
  return out;
}

function tableSteps(g: Game): Step[] {
  if (g.round < 3 || g.round >= ROUNDS) return [];
  const div = g.clubs[g.userClubId].division;
  const table = standings(g, div);
  const pos = table.findIndex((r) => r.clubId === g.userClubId);
  if (pos < 0) return [];
  const pts = table[pos].pts;
  const left = ROUNDS - g.round;
  const out: Step[] = [];
  const points = (n: number): string => plural(n, 'point');
  if (div > 0) {
    // La montée : les MOVES premiers.
    if (pos >= MOVES) {
      const gap = table[MOVES - 1].pts - pts;
      if (gap <= Math.min(6, left * 3)) {
        out.push({
          id: 'promo', group: 'classement', near: Math.max(1, Math.ceil(gap / 3)) + 0.4,
          text: gap === 0 ? `À égalité de points avec le ${nth(MOVES)} : la montée se joue maintenant.` : `À ${points(gap)} de la ${nth(MOVES)} place, celle de la montée.`,
        });
      }
    } else {
      const lead = pts - table[MOVES].pts;
      out.push({ id: 'promo-lead', group: 'classement', near: 2.4, text: `${points(lead)} d'avance sur le ${nth(MOVES + 1)} pour la montée, à ${plural(left, 'journée')} de la fin.` });
    }
  } else if (pos > 0) {
    const gap = table[0].pts - pts;
    if (gap <= Math.min(6, left * 3)) out.push({ id: 'title', group: 'classement', near: Math.max(1, Math.ceil(gap / 3)) + 0.4, text: gap === 0 ? 'À égalité de points avec le leader : le titre se joue maintenant.' : `À ${points(gap)} du leader.` });
  } else {
    out.push({ id: 'title-lead', group: 'classement', near: 2.4, text: `En tête avec ${points(pts - table[1].pts)} d'avance, à ${plural(left, 'journée')} de la fin.` });
  }
  // Le maintien : les MOVES derniers descendent (sauf dans la dernière division).
  if (div < DIVISIONS - 1) {
    const safe = table.length - MOVES - 1;
    if (pos > safe) {
      const gap = table[safe].pts - pts;
      out.push({ id: 'safety', group: 'classement', near: 1.2, text: gap === 0 ? 'À égalité de points avec le premier non-relégable.' : `À ${points(gap)} du maintien.` });
    } else if (pos >= safe - 1 && pts - table[safe + 1].pts <= 4) {
      out.push({ id: 'safety-lead', group: 'classement', near: 1.6, text: `Seulement ${points(pts - table[safe + 1].pts)} d'avance sur la zone de relégation.` });
    }
  }
  return out;
}

function waitSteps(g: Game): Step[] {
  const out: Step[] = [];
  const days = (n: number): string => plural(n, 'journée');
  for (const m of g.scouting.missions) {
    if (m.left > 3) continue;
    const scout = m.scoutId !== undefined ? memberById(g, m.scoutId) : undefined;
    out.push({ id: `mission-${m.id}`, group: 'attente', near: m.left, text: `${scout ? scout.last : 'Ton scout'} rentre de mission (${countryOf(m.country).name}) dans ${days(m.left)}.` });
  }
  for (const m of g.staff.members) {
    if (m.course && m.course.left <= 3) out.push({ id: `course-${m.id}`, group: 'attente', near: m.course.left + 0.2, text: `${fullName(m)} revient de stage dans ${days(m.course.left)}.` });
  }
  const squad = mineOf(g);
  const back = squad.filter((p) => (p.out ?? 0) >= 1 && (p.out ?? 0) <= 3).sort((a, b) => ovr(b) - ovr(a))[0];
  if (back) out.push({ id: `back-${back.id}`, group: 'attente', near: back.out! + 0.1, playerId: back.id, text: `${short(back)} revient de blessure dans ${plural(back.out!, 'match')}.` });
  const retrain = squad.filter((p) => p.retrain && p.retrain.left <= 3).sort((a, b) => a.retrain!.left - b.retrain!.left)[0];
  if (retrain) out.push({ id: `retrain-${retrain.id}`, group: 'attente', near: retrain.retrain!.left + 0.3, playerId: retrain.id, text: `${short(retrain)} finit sa reconversion dans ${days(retrain.retrain!.left)}.` });
  if (g.works && g.works.left <= 3) out.push({ id: 'works', group: 'attente', near: g.works.left + 0.3, text: `Fin des travaux au stade dans ${days(g.works.left)}.` });
  // Le mercato : sa dernière journée, ou son ouverture prochaine.
  const open = WINDOWS.find((w) => g.round >= w.from && g.round <= w.to);
  if (open && g.round === open.to) out.push({ id: 'window-end', group: 'attente', near: 0.9, text: `Dernière journée du mercato ${open.name} : après ce match, il ferme.` });
  const next = WINDOWS.find((w) => w.from > g.round && w.from - g.round <= 2);
  if (!open && next) out.push({ id: 'window-open', group: 'attente', near: next.from - g.round + 0.5, text: `Le mercato ${next.name} ouvre dans ${days(next.from - g.round)}.` });
  return out;
}

/**
 * Les prochaines étapes du club, les plus proches d'abord : quatre au plus, et pas plus de deux du même genre pour que
 * la liste reste variée.
 */
export function nextSteps(g: Game, max = 4): Step[] {
  if (g.userClubId < 0) return [];
  const all = [...recordSteps(g), ...playerSteps(g), ...clubSteps(g), ...tableSteps(g), ...waitSteps(g)].sort((a, b) => a.near - b.near);
  const taken = new Map<StepGroup, number>();
  const out: Step[] = [];
  for (const s of all) {
    const n = taken.get(s.group) ?? 0;
    if (n >= 2) continue;
    taken.set(s.group, n + 1);
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
