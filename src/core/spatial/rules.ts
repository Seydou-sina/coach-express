// Les règles du noyau spatial (étape 5) : fautes et cartons, coups francs et penalties, hors-jeu, mi-temps et fin du
// match, fatigue, blessures et remplacements.

import { ABILITY_EFFECT, mix } from '../abilities';
import { playOf, postRole } from '../roles';
import { dayNoise, frailty, traitLift } from '../character';
import { levelAt, slotsOf, spotsOf } from '../ratings';
import { rnd } from '../rng';
import type { FormationId, Pos } from '../types';
import { DT } from './ball';
import { setRestart } from './kicks';
import { TUNE } from './tune';
import { anchorOf, H, MID, W } from './pitch';
import { bodyOf, clamp, dirOf, emit, goalX, makeBody, other, setEdges, timeOf, type Body, type Ref, type Spatial } from './world';

/** La mi-temps et la fin du match, en secondes de jeu. */
export const HALF_TIME = 45 * 60;
export const FULL_TIME = 90 * 60;
/** Ce qu'ajoutent à l'arrêt de jeu suivant un carton, une blessure (les soins) et un changement (secondes ; voir `stoppage` dans step.ts). */
export const EXTRA_STOPPAGE = { card: 15, injury: 50, sub: 25 } as const;
/** Changements permis par équipe. */
export const MAX_SUBS = 5;

/** La profondeur d'un point pour une équipe qui attaque : sa distance à son propre but, comptée vers le but adverse. */
export const depthOf = (x: number, s: 0 | 1): number => (s === 0 ? x : W - x);

/** Le point est dans la surface de réparation que défend ce camp. */
export function inOwnBox(s: 0 | 1, x: number, y: number): boolean {
  return Math.abs(x - (s === 0 ? 0 : W)) < 16.5 && Math.abs(y - MID) < 20.15;
}

// ---------------------------------------------------------------------------
// Hors-jeu
// ---------------------------------------------------------------------------

/**
 * La ligne du hors-jeu pour une équipe qui attaque, en profondeur : l'avant-dernier adversaire (gardien compris), ou le
 * ballon s'il est plus loin, et jamais avant la ligne médiane.
 */
export function offsideLine(w: Spatial, s: 0 | 1): number {
  let first = -Infinity;
  let second = -Infinity;
  for (const q of w.teams[other(s)]) {
    if (q.off) continue;
    const d = depthOf(q.x, s);
    if (d > first) {
      second = first;
      first = d;
    } else if (d > second) second = d;
  }
  return Math.max(second, depthOf(w.ball.x, s), W / 2);
}

/** Ce joueur est-il hors jeu, à l'instant où le ballon part vers lui ? */
export const isOffside = (w: Spatial, s: 0 | 1, p: Body): boolean => depthOf(p.x, s) > offsideLine(w, s) + 0.15;

// ---------------------------------------------------------------------------
// Fautes et cartons
// ---------------------------------------------------------------------------

/** La chance qu'un défenseur qui va au contact commette une faute. */
export function foulChance(w: Spatial, fouler: Ref): number {
  const q = bodyOf(w, fouler);
  const plan = w.plans[fouler.s];
  // Un défenseur peu adroit, fatigué, ou dans une équipe qui harcèle, accroche plus souvent ; un joueur averti se retient,
  // et dans sa propre surface, où la faute coûte un penalty, chacun fait bien plus attention.
  const base = clamp(0.05 + (1 - q.tackle) * 0.1 + (plan.pressers > 1 ? 0.03 : 0) + (q.energy < 0.6 ? 0.03 : 0), 0.03, 0.25);
  // Une tête brûlée accroche plus souvent, un professionnel moins (son caractère, voir character.ts).
  return base * (q.yellow ? 0.5 : 1) * (inOwnBox(fouler.s, w.ball.x, w.ball.y) ? TUNE.boxFoul : 1) * (w.hot.includes(q.id) ? 1.8 : 1) * Math.sqrt(q.rash) * mix(1, ABILITY_EFFECT.tacleur.fouls, q.gifts.tacleur);
}

/**
 * Une faute : coup franc, ou penalty si elle a lieu dans la surface du fautif ; carton selon le danger de l'action ;
 * parfois une blessure pour celui qui la subit.
 */
export function foul(w: Spatial, fouler: Ref, victim: Ref): void {
  const b = w.ball;
  const q = bodyOf(w, fouler);
  const v = bodyOf(w, victim);
  const a = victim.s;
  w.stats.fouls[fouler.s]++;
  emit(w, 'foul', fouler);
  w.events[w.events.length - 1].victim = v.id;

  // Le danger : l'attaquant fauché était-il proche du but, et seul face au gardien ? (les défenseurs encore entre lui et
  // le but, gardien non compté)
  const toGoal = Math.abs(goalX(a) - v.x);
  let behind = 0;
  for (let i = 1; i < w.teams[fouler.s].length; i++) {
    const d = w.teams[fouler.s][i];
    if (!d.off && i !== fouler.i && depthOf(d.x, a) > depthOf(v.x, a)) behind++;
  }
  const box = inOwnBox(fouler.s, b.x, b.y);
  // Le dernier rempart qui fauche un attaquant lancé vers le but est expulsé (pas le gardien, et pas dans sa surface,
  // où il y a déjà penalty).
  // Il faut une vraie occasion : l'attaquant lancé vers le but, à moins de 25 mètres ; l'arbitre ne siffle pas toujours.
  const towards = (v.vx * dirOf(a) > 2);
  const lastMan = behind === 0 && toGoal < 25 && towards && !box && fouler.i !== 0 && rnd(w.rng) < TUNE.lastMan;
  if (lastMan) sendOff(w, fouler, true);
  // Une faute grossière (un tacle les deux pieds en avant, un coup) vaut un rouge direct : rare, plus fréquente chez un
  // joueur qui perd ses nerfs.
  else if (rnd(w.rng) < 0.001 + (1 - q.calm) * 0.003) sendOff(w, fouler, true);
  // L'arbitre hésite davantage à sortir un second carton.
  // Un joueur sur les nerfs proteste et récidive : l'arbitre l'avertit bien plus volontiers.
  else if (rnd(w.rng) < clamp(0.12 + (toGoal < 30 ? 0.1 : 0) + (1 - q.calm) * 0.1, 0.05, 0.4) * (q.yellow ? TUNE.secondYellow : 1) * (w.hot.includes(q.id) ? 3 : 1) * q.rash) caution(w, fouler);

  // Une faute sur quarante environ (`TUNE.hurt`) blesse sa victime ; moins souvent avec un centre médical et un kiné.
  // Un joueur fragile se blesse plus souvent (sa robustesse, une note cachée : voir character.ts).
  const hurt = rnd(w.rng);
  const frail = frailty({ id: v.id });
  if (hurt < TUNE.hurt * w.injuryRisk[a] * frail) injure(w, victim);
  else if (hurt < TUNE.hurt * w.injuryBase[a] * frail) w.spared.push(v.id);
  if (box) {
    w.stats.penalties[a]++;
    setRestart(w, 'penalty', a, goalX(a) - dirOf(a) * 11, MID);
  } else setRestart(w, 'freekick', a, clamp(b.x, 1, W - 1), clamp(b.y, 1, H - 1));
}

/** Un avertissement ; le second vaut une expulsion. */
export function caution(w: Spatial, r: Ref): void {
  const p = bodyOf(w, r);
  if (p.yellow) {
    // Le gardien n'est jamais expulsé ici : un second carton pour lui reste un avertissement.
    if (r.i !== 0) sendOff(w, r, false);
    return;
  }
  p.yellow = true;
  w.stats.yellows[r.s]++;
  w.pendingDead += EXTRA_STOPPAGE.card;
  emit(w, 'yellow', r);
}

/** Un joueur expulsé quitte le terrain : il va se ranger le long de la touche, et son équipe joue à dix. */
export function sendOff(w: Spatial, r: Ref, straight: boolean): void {
  const p = bodyOf(w, r);
  if (p.off) return;
  p.off = true;
  p.vx = p.vy = 0;
  w.stats.reds[r.s]++;
  w.pendingDead += EXTRA_STOPPAGE.card;
  w.events.push({ tick: w.tick, type: 'red', s: r.s, id: p.id, x: p.x, y: p.y, straight });
  if (w.owner && w.owner.s === r.s && w.owner.i === r.i) w.owner = null;
}

/** La place d'un joueur qui ne joue plus (expulsé) : le long de la touche, du côté des bancs. */
export const benchSpot = (s: 0 | 1): { x: number; y: number } => ({ x: W / 2 + (s === 0 ? -10 : 10), y: H + 2.5 });

// ---------------------------------------------------------------------------
// Blessures et remplacements
// ---------------------------------------------------------------------------

/** Un joueur se blesse : il est remplacé s'il reste un changement, sinon il continue, diminué. */
export function injure(w: Spatial, r: Ref): void {
  const p = bodyOf(w, r);
  w.stats.injuries[r.s]++;
  w.pendingDead += EXTRA_STOPPAGE.injury;
  emit(w, 'injury', r);
  p.hurt = true;
  p.energy *= 0.6;
  // L'entraîneur décide lui-même : le pont lui pose la question.
  if (w.askInjury[r.s]) return;
  const inId = pickBench(w, r.s, p.slot);
  if (inId !== null) substitute(w, r.s, r.i, inId);
}

/** Le meilleur remplaçant pour ce poste : du même poste si possible, jamais un gardien pour un joueur de champ. */
export function pickBench(w: Spatial, s: 0 | 1, slot: Pos): number | null {
  if (w.subs[s] >= w.maxSubs) return null;
  let best: number | null = null;
  let top = -Infinity;
  for (const id of w.bench[s]) {
    const pl = w.pm.get(id);
    if (!pl) continue;
    if ((slot === 'G') !== (pl.pos === 'G')) continue;
    const v = levelAt(pl, slot) + (pl.pos === slot ? 5 : 0);
    if (v > top) {
      top = v;
      best = id;
    }
  }
  return best;
}

/**
 * Remet une équipe en place dans une formation, ses joueurs dans l'ordre donné (leurs numéros) : après un échange de
 * postes ou un changement de formation décidé par l'entraîneur. Chacun garde ses qualités, son énergie et sa position
 * du moment ; seule sa place dans la formation change.
 */
export function reform(w: Spatial, s: 0 | 1, formation: FormationId, order: readonly number[]): void {
  const team = w.teams[s];
  const byId = new Map(team.map((p) => [p.id, p]));
  if (order.length !== team.length || order.some((id) => !byId.has(id))) return;
  const before = [...team];
  const slots = slotsOf(formation);
  order.forEach((id, i) => {
    const p = byId.get(id)!;
    const a = anchorOf(s, formation, i);
    p.slot = slots[i];
    p.ax = a.x;
    p.ay = a.y;
    team[i] = p;
  });
  w.formations[s] = formation;
  const field = team.slice(1);
  w.centre[s] = field.reduce((t, p) => t + p.ax, 0) / Math.max(1, field.length);
  w.all = [...w.teams[0], ...w.teams[1]];
  // Ce qui désignait un joueur par son rang le suit à sa nouvelle place.
  const moved = (i: number): number => (i >= 0 && i < before.length ? team.indexOf(before[i]) : i);
  const follow = (r: Ref | null): void => {
    if (r && r.s === s) r.i = moved(r.i);
  };
  follow(w.owner);
  follow(w.last);
  if (w.kick) {
    follow(w.kick.from);
    follow(w.kick.to);
  }
  if (w.restart && w.restart.s === s) {
    w.restart.taker = moved(w.restart.taker);
    if (w.restart.mate !== undefined) w.restart.mate = moved(w.restart.mate);
  }
  if (w.takenMate >= 0 && w.owner?.s === s) w.takenMate = moved(w.takenMate);
  const chase = w.chase[s];
  if (chase) chase.i = moved(chase.i);
  w.roles[s].marks.length = 0;
}

/** Un changement : le remplaçant entre près de la ligne médiane et prend la place du sortant dans la formation. */
export function substitute(w: Spatial, s: 0 | 1, i: number, inId: number): boolean {
  const team = w.teams[s];
  const out = team[i];
  if (!out || out.off || w.subs[s] >= w.maxSubs || !w.bench[s].includes(inId)) return false;
  const fresh = makeBody(s, w.formations[s], i, inId, w.pm, w.sideCentres?.[s] ?? w.centres, traitLift({ id: inId }, { on: w.teams[s].map((b) => (b.off ? -1 : b.id)), big: w.big[s], spirit: w.spirit[s] }) + dayNoise(inId, w.seed), spotsOf(w.formations[s])[i]);
  fresh.x = W / 2 + (s === 0 ? -2 : 2);
  fresh.y = H - 0.3;
  team[i] = fresh;
  w.bench[s] = w.bench[s].filter((id) => id !== inId);
  w.subs[s]++;
  w.stats.subsMade[s]++;
  w.pendingDead += EXTRA_STOPPAGE.sub;
  w.events.push({ tick: w.tick, type: 'sub', s, id: inId, x: fresh.x, y: fresh.y, out: out.id });
  w.all = [...w.teams[0], ...w.teams[1]];
  // L'entrant prend le rôle de la place.
  fresh.role = w.playRoles[s][i] ?? null;
  fresh.play = playOf(fresh.role ?? postRole(w.formations[s], i), w.playerOrders[s][inId]);
  setEdges(w);
  if (w.owner && w.owner.s === s && w.owner.i === i) w.owner = null;
  // Le sortant devait jouer la remise en jeu : le coéquipier le plus proche du ballon la prend.
  const r = w.restart;
  if (r && r.s === s && r.taker === i && i > 0) {
    let near = Infinity;
    team.forEach((p, j) => {
      const d = Math.hypot(p.x - r.x, p.y - r.y);
      if (j > 0 && j !== i && !p.off && d < near) {
        near = d;
        r.taker = j;
      }
    });
  }
  return true;
}

/**
 * Les changements de l'entraîneur, pour une équipe qui les laisse au noyau : à la 60e, à la 70e et à la 80e minute, le
 * joueur le plus fatigué sort, à moins que tout le monde soit encore frais. Ils se font quand le jeu est arrêté.
 */
function autoSubs(w: Spatial): void {
  const minute = Math.floor(timeOf(w) / 60);
  for (const s of [0, 1] as const) {
    if (!w.autoSubs[s] || w.subs[s] >= w.maxSubs) continue;
    if (minute >= 60 && w.subsPlanned[s] < (minute >= 80 ? 3 : minute >= 70 ? 2 : 1)) {
      w.subsPlanned[s]++;
      w.wantSub[s]++;
    }
    if (w.wantSub[s] === 0 || !w.restart) continue;
    let tired = -1;
    let low = 0.92;
    // Celui qui va jouer la remise en jeu ne sort pas maintenant.
    const busy = w.restart.s === s ? w.restart.taker : -1;
    w.teams[s].forEach((p, i) => {
      if (i > 0 && i !== busy && !p.off && p.energy < low) {
        low = p.energy;
        tired = i;
      }
    });
    w.wantSub[s]--;
    if (tired < 0) continue;
    const inId = pickBench(w, s, w.teams[s][tired].slot);
    if (inId !== null) substitute(w, s, tired, inId);
  }
}

// ---------------------------------------------------------------------------
// Fatigue
// ---------------------------------------------------------------------------

/**
 * Chacun se fatigue en courant, d'autant plus vite qu'il sprinte, et davantage dans une équipe qui presse haut. Une fois
 * par seconde, sa vitesse de pointe et son accélération suivent ce qu'il lui reste d'énergie.
 */
function tire(w: Spatial): void {
  const refresh = w.tick % 50 === 0;
  for (const s of [0, 1] as const) {
    const plan = w.plans[s];
    const press = plan.pressers > 1 ? 1.12 : plan.pressFrom < 50 ? 0.92 : 1;
    for (const p of w.teams[s]) {
      if (p.off) continue;
      const v2 = (p.vx * p.vx + p.vy * p.vy) / (p.topBase * p.topBase);
      // Un joueur endurant se fatigue un tiers moins vite qu'un joueur qui ne l'est pas ; celui à qui l'on demande de
      // presser plus, un peu plus vite.
      p.energy = Math.max(0, p.energy - DT * (2.5e-5 + 1.7e-4 * v2) * press * w.drain[s] * (1.2 - 0.4 * p.stamina) * mix(1, ABILITY_EFFECT.infatigable.drain, p.gifts.infatigable) * (p.play.drain ?? 1));
      if (refresh) {
        p.top = p.topBase * (0.82 + 0.18 * p.energy);
        p.acc = p.accBase * (0.8 + 0.2 * p.energy);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// L'horloge du match
// ---------------------------------------------------------------------------

/**
 * Tout ce qui dépend de l'horloge : la mi-temps (chacun récupère un peu, l'équipe à l'extérieur engage), la fin du match,
 * la fatigue et les changements. Renvoie faux si le match est terminé.
 */
export function referee(w: Spatial): boolean {
  if (w.finished) return false;
  const t = timeOf(w);
  if (t >= w.end) {
    w.finished = true;
    w.events.push({ tick: w.tick, type: 'full', s: -1, id: -1, x: w.ball.x, y: w.ball.y });
    return false;
  }
  if (!w.half && t >= HALF_TIME) {
    w.half = true;
    w.events.push({ tick: w.tick, type: 'half', s: -1, id: -1, x: w.ball.x, y: w.ball.y });
    for (const team of w.teams) for (const p of team) p.energy = Math.min(1, p.energy + 0.08);
    setRestart(w, 'kickoff', 1, W / 2, MID);
  }
  tire(w);
  if (w.tick % 50 === 0) autoSubs(w);
  return true;
}
