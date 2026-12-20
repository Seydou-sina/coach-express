// Mesure en lot des rôles et des consignes individuelles dans le noyau spatial : chacun doit changer ce qu'il promet.
// L'équipe à domicile joue avec un rôle, puis avec son contraire, aux mêmes places (ou bien ses joueurs reçoivent une
// consigne au cran « moins », puis au cran « plus »), contre la même équipe jumelle sans rôle ni consigne ; on compare.
//
//   npm run roles                     8 matchs de 30 minutes par valeur (quelques minutes)
//   npm run roles -- --matches 16     davantage de matchs
//   npm run roles -- --only lat       un seul duel (le début du nom d'un des deux rôles, ou de la consigne : shoot, tirer…)
//
// Code de sortie 1 si un rôle ou une consigne ne déplace pas sa mesure dans le sens attendu.

import { playerMap, squadOf } from '../src/core/league';
import { autoLineup } from '../src/core/ratings';
import { ORDERS, ROLES, withOrder, withRole, type OrderKey, type PlayRole } from '../src/core/roles';
import { DT } from '../src/core/spatial/ball';
import { stepSpatial } from '../src/core/spatial/step';
import { createSpatial, type Spatial } from '../src/core/spatial/world';
import type { FormationId, Player, Tactic } from '../src/core/types';
import { TUNE } from '../src/core/spatial/tune';
import { createWorld } from '../src/core/world';

const arg = (name: string, fallback: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const MATCHES = arg('matches', 8);
const onlyAt = process.argv.indexOf('--only');
const ONLY = onlyAt >= 0 ? process.argv[onlyAt + 1].toLowerCase() : '';
const MINUTES = 30;
// Des réglages du noyau à l'essai : « --set dwell=0,patience=9 » (voir src/core/spatial/tune.ts).
const setAt = process.argv.indexOf('--set');
for (const pair of (setAt >= 0 ? process.argv[setAt + 1] : '').split(',').filter(Boolean)) {
  const [key, value] = pair.split('=');
  if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key} (connus : ${Object.keys(TUNE).join(', ')})`);
  (TUNE as Record<string, number>)[key] = Number(value);
}

const world = createWorld(99);
const pm = playerMap(world);
const base = squadOf(world, 35);
const twin = (offset: number): Player[] => {
  const squad = base.map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id }));
  for (const p of squad) pm.set(p.id, p);
  return squad;
};
const A = twin(921000);
const B = twin(910000);

/** Ce qu'on relève pendant le match : la profondeur et l'écart à l'axe des joueurs observés, quand leur équipe a le ballon ou quand elle défend. */
interface Seen {
  depthOn: number; wideOn: number; nOn: number; depthOff: number; nOff: number; throughs: number; shots: number; dribbles: number; crosses: number; energy: number;
  /** Les passes jouées par les joueurs observés, et celles que l'équipe a perdues (coupées, ratées, sorties). */
  passes: number;
  passesLost: number;
  /** Les ballons repris par l'équipe observée (duel gagné, interception) : la somme des distances à son but, et leur nombre. */
  winX: number; wins: number; closeOff: number;
}
type Metric = (w: Spatial, seen: Seen) => number;
/** Ce qui met fin à une passe : un contrôle (réussie s'il est de l'équipe qui passe), ou ce qui l'en empêche. */
const ISSUES = new Set(['control', 'interception', 'miscontrol', 'tackle', 'clear', 'header', 'block', 'dead', 'save', 'offside']);
const perMatch = (v: number): number => (v * 90) / MINUTES;

interface Check {
  /**
   * Le rôle qui doit faire monter la mesure, et celui qui doit la faire baisser ; ou bien la consigne individuelle, dont
   * le cran « plus » doit la faire monter par rapport au cran « moins ».
   */
  high?: PlayRole;
  low?: PlayRole;
  order?: OrderKey;
  formation: FormationId;
  /** Les places (rangs dans la formation) qui reçoivent le rôle. */
  places: number[];
  what: string;
  /** Une mesure rare se joue sur davantage de matchs : tant de fois le nombre demandé. */
  times?: number;
  metric: Metric;
  digits: number;
}

const CHECKS: Check[] = [
  { high: 'lat_off', low: 'lat_def', formation: '4-4-2', places: [1, 4], what: 'distance de leur but aux latéraux, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  { high: 'debordant', low: 'interieur', formation: '4-3-3', places: [8, 10], what: 'écart à l’axe des ailiers, quand l’équipe a le ballon (m)', metric: (_, s) => s.wideOn / s.nOn, digits: 1 },
  // Les centres des ailiers eux-mêmes : ceux de toute l'équipe départageaient mal les deux rôles (les ailiers n'en font
  // qu'une partie ; sur 24 matchs, 9,5 contre 9,9).
  { high: 'debordant', low: 'interieur', formation: '4-3-3', places: [8, 10], what: 'centres des ailiers dans le jeu, par match', metric: (_, s) => perMatch(s.crosses), digits: 1 },
  { high: 'relayeur', low: 'sentinelle', formation: '4-3-3', places: [6], what: 'distance de son but au milieu défensif, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  { high: 'relayeur', low: 'meneur_recule', formation: '4-4-2', places: [6, 7], what: 'distance de leur but aux milieux centraux, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  // Le meneur reculé face à la sentinelle, qui joue aussi bas que lui : face au relayeur, qui monte et fait lui-même des
  // appels, on compterait surtout les coureurs.
  { high: 'meneur_recule', low: 'sentinelle', formation: '4-3-3', places: [6], what: 'passes en profondeur qu’il joue, par match', metric: (_, s) => perMatch(s.throughs), digits: 2 },
  // Le meneur de jeu face au second attaquant : il reste entre les lignes et distribue le jeu. Ses passes en profondeur
  // (une par match environ) sont trop rares pour départager deux rôles sur quelques matchs : c'était surtout du hasard.
  { high: 'meneur', low: 'second', formation: '4-2-3-1', places: [8], what: 'passes qu’il joue, par match', metric: (_, s) => perMatch(s.passes), digits: 0 },
  { high: 'second', low: 'meneur', formation: '4-2-3-1', places: [8], what: 'distance de son but au milieu offensif, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  { high: 'profondeur', low: 'pivot', formation: '4-4-2', places: [9, 10], what: 'distance de leur but aux avant-centres, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  { high: 'profondeur', low: 'pivot', formation: '4-4-2', places: [9, 10], what: 'passes en profondeur de l’équipe, par match', metric: (w) => perMatch(w.stats.throughs[0]), digits: 2 },
  { high: 'stoppeur', low: 'couverture', formation: '4-4-2', places: [2, 3], what: 'ballons pris dans les pieds de l’adversaire, par match', metric: (w) => perMatch(w.stats.tackles[0]), digits: 1 },
  { high: 'stoppeur', low: 'couverture', formation: '4-4-2', places: [2, 3], what: 'distance de leur but aux défenseurs centraux, quand l’équipe défend (m)', metric: (_, s) => s.depthOff / s.nOff, digits: 1 },
  // Les consignes individuelles : le cran « moins », puis le cran « plus », donnés aux joueurs des places observées.
  // Deux mesures rares, jouées sur davantage de matchs : sur huit, le hasard d'un match les mettait dans le désordre.
  { order: 'shoot', formation: '4-4-2', places: [9, 10], what: 'tirs des avant-centres, par match', metric: (_, s) => perMatch(s.shots), digits: 2, times: 6 },
  { order: 'dribble', formation: '4-4-2', places: [5, 8], what: 'défenseurs dribblés par les milieux de couloir, par match', metric: (_, s) => perMatch(s.dribbles), digits: 1 },
  { order: 'pass', formation: '4-4-2', places: [6, 7], what: 'passes en profondeur jouées par les milieux centraux, par match', metric: (_, s) => perMatch(s.throughs), digits: 2, times: 4 },
  // Le prix des passes risquées : davantage de ballons perdus. (Avant, des passes sûres en perdaient autant.)
  { order: 'pass', formation: '4-4-2', places: [6, 7], what: 'part des passes des milieux centraux que l’équipe perd (%)', metric: (_, s) => (100 * s.passesLost) / Math.max(1, s.passes), digits: 1 },
  { order: 'press', formation: '4-4-2', places: [9, 10], what: 'part du temps passée à moins de 5 m du ballon quand l’adversaire l’a (%)', metric: (_, s) => (100 * s.closeOff) / Math.max(1, s.nOff), digits: 1 },
  { order: 'press', formation: '4-4-2', places: [9, 10], what: 'énergie perdue par les avant-centres à la 30e minute (%)', metric: (_, s) => 100 * (1 - s.energy), digits: 1, times: 3 },
];

/** `value` : le rôle donné aux places observées, ou le cran de la consigne individuelle de leurs joueurs. */
function measure(c: Check, value: PlayRole | -1 | 1, seedBase: number): number {
  let sum = 0;
  const matches = MATCHES * (c.times ?? 1);
  for (let k = 0; k < matches; k++) {
    let tactic: Tactic = { formation: c.formation, style: 'possession', mentality: 'equilibre' };
    const on = autoLineup(A, c.formation);
    for (const i of c.places) tactic = typeof value === 'number' ? withOrder(tactic, on[i], c.order!, value) : withRole(tactic, i, value);
    const plain: Tactic = { formation: c.formation, style: 'possession', mentality: 'equilibre' };
    const w = createSpatial(seedBase + k, [
      { on, formation: c.formation, tactic },
      { on: autoLineup(B, c.formation), formation: c.formation, tactic: plain },
    ], pm);
    const seen: Seen = { depthOn: 0, wideOn: 0, nOn: 0, depthOff: 0, nOff: 0, throughs: 0, shots: 0, dribbles: 0, crosses: 0, energy: 0, passes: 0, passesLost: 0, winX: 0, wins: 0, closeOff: 0 };
    const ids = new Set(c.places.map((i) => w.teams[0][i].id));
    let read = 0;
    // Une passe d'un joueur observé, dont on attend l'issue : le premier contrôle, ou ce qui l'en empêche.
    let pending = false;
    const end = Math.round((MINUTES * 60) / DT);
    while (w.tick < end && !w.finished) {
      stepSpatial(w);
      // Une passe en profondeur jouée par un des joueurs observés (la frappe est encore en l'air juste après le pas).
      for (; read < w.events.length; read++) {
        const e = w.events[read];
        if (pending && ISSUES.has(e.type)) {
          if (e.type !== 'control' || e.s !== 0) seen.passesLost++;
          pending = false;
        }
        if (e.type === 'pass' && e.s === 0 && ids.has(e.id)) pending = true;
        if (e.type === 'pass' && e.s === 0 && ids.has(e.id) && w.kick?.through) seen.throughs++;
        // Un tir du pied, ou de la tête (une tête qui n'est qu'un dégagement n'en est pas un).
        if ((e.type === 'shot' || (e.type === 'header' && w.kick?.header)) && e.s === 0 && ids.has(e.id)) seen.shots++;
        if (e.type === 'dribble' && e.s === 0 && ids.has(e.id)) seen.dribbles++;
        // Un centre dans le jeu (pas celui d'un corner, que tire souvent un ailier, quel que soit son rôle).
        if (e.type === 'cross' && e.s === 0 && ids.has(e.id) && !w.kick?.corner) seen.crosses++;
        if ((e.type === 'tackle' || e.type === 'interception') && e.s === 0) {
          seen.winX += e.x;
          seen.wins++;
        }
        if (e.type === 'pass' && e.s === 0 && ids.has(e.id)) seen.passes++;
      }
      if (w.tick % 25 !== 0 || w.restart || !w.owner) continue;
      for (const i of c.places) {
        const p = w.teams[0][i];
        if (p.off) continue;
        if (w.owner.s === 0) {
          seen.depthOn += p.x;
          seen.wideOn += Math.abs(p.y - 34);
          seen.nOn++;
        } else {
          seen.depthOff += p.x;
          seen.nOff++;
          if (Math.hypot(p.x - w.ball.x, p.y - w.ball.y) < 5) seen.closeOff++;
        }
      }
    }
    seen.energy = c.places.reduce((t, i) => t + w.teams[0][i].energy, 0) / c.places.length;
    sum += c.metric(w, seen);
  }
  return sum / matches;
}

const started = Date.now();
console.log(`\nLes rôles et les consignes individuelles dans le noyau spatial : ${MATCHES} matchs de ${MINUTES} minutes par valeur, deux équipes jumelles\n`);
let failed = 0;
CHECKS.forEach((c, n) => {
  const names = c.order ? [c.order, ORDERS[c.order].label.toLowerCase()] : [c.high!, c.low!];
  if (ONLY && !names.some((x) => x.startsWith(ONLY))) return;
  // Les mêmes graines pour les deux valeurs : seul le rôle, ou le cran de la consigne, change.
  const low = measure(c, c.order ? -1 : c.low!, 7000 + n * 100);
  const high = measure(c, c.order ? 1 : c.high!, 7000 + n * 100);
  const ok = high > low;
  if (!ok) failed++;
  const label = c.order ? `${ORDERS[c.order].label} : ${ORDERS[c.order].less.toLowerCase()} → ${ORDERS[c.order].more.toLowerCase()}` : `${ROLES[c.low!].label} → ${ROLES[c.high!].label}`;
  console.log(`${ok ? '  ' : '✗ '}${label.padEnd(48)} ${low.toFixed(c.digits).padStart(6)} → ${high.toFixed(c.digits).padStart(6)}   ${c.what} (${c.formation})`);
});
console.log(`\n${failed === 0 ? 'Chaque rôle et chaque consigne déplace sa mesure dans le sens attendu.' : `${failed} sans l'effet attendu.`} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
if (failed > 0) process.exitCode = 1;
