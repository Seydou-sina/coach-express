// Mesure en lot des rôles dans le noyau spatial : chacun doit changer ce qu'il promet. L'équipe à domicile joue avec un
// rôle, puis avec son contraire, aux mêmes places, contre la même équipe jumelle sans rôle ; on compare la mesure.
//
//   npm run roles                     8 matchs de 30 minutes par rôle (quelques minutes)
//   npm run roles -- --matches 16     davantage de matchs
//   npm run roles -- --only lat       un seul duel de rôles (le début du nom de l'un des deux suffit)
//
// Code de sortie 1 si un rôle ne déplace pas sa mesure dans le sens attendu.

import { playerMap, squadOf } from '../src/core/game';
import { autoLineup } from '../src/core/ratings';
import { ROLES, withRole, type PlayRole } from '../src/core/roles';
import { DT } from '../src/core/spatial/ball';
import { stepSpatial } from '../src/core/spatial/step';
import { createSpatial, type Spatial } from '../src/core/spatial/world';
import type { FormationId, Player, Tactic } from '../src/core/types';
import { createWorld } from '../src/core/world';

const arg = (name: string, fallback: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const MATCHES = arg('matches', 8);
const onlyAt = process.argv.indexOf('--only');
const ONLY = onlyAt >= 0 ? process.argv[onlyAt + 1].toLowerCase() : '';
const MINUTES = 30;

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
interface Seen { depthOn: number; wideOn: number; nOn: number; depthOff: number; nOff: number; throughs: number }
type Metric = (w: Spatial, seen: Seen) => number;
const perMatch = (v: number): number => (v * 90) / MINUTES;

interface Check {
  /** Le rôle qui doit faire monter la mesure, et celui qui doit la faire baisser. */
  high: PlayRole;
  low: PlayRole;
  formation: FormationId;
  /** Les places (rangs dans la formation) qui reçoivent le rôle. */
  places: number[];
  what: string;
  metric: Metric;
  digits: number;
}

const CHECKS: Check[] = [
  { high: 'lat_off', low: 'lat_def', formation: '4-4-2', places: [1, 4], what: 'distance de leur but aux latéraux, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  { high: 'debordant', low: 'interieur', formation: '4-3-3', places: [8, 10], what: 'écart à l’axe des ailiers, quand l’équipe a le ballon (m)', metric: (_, s) => s.wideOn / s.nOn, digits: 1 },
  { high: 'debordant', low: 'interieur', formation: '4-3-3', places: [8, 10], what: 'centres de l’équipe, par match', metric: (w) => perMatch(w.stats.crosses[0]), digits: 1 },
  { high: 'relayeur', low: 'sentinelle', formation: '4-3-3', places: [6], what: 'distance de son but au milieu défensif, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  { high: 'relayeur', low: 'meneur_recule', formation: '4-4-2', places: [6, 7], what: 'distance de leur but aux milieux centraux, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  // Le meneur reculé face à la sentinelle, qui joue aussi bas que lui : face au relayeur, qui monte et fait lui-même des
  // appels, on compterait surtout les coureurs.
  { high: 'meneur_recule', low: 'sentinelle', formation: '4-3-3', places: [6], what: 'passes en profondeur qu’il joue, par match', metric: (_, s) => perMatch(s.throughs), digits: 2 },
  { high: 'meneur', low: 'second', formation: '4-2-3-1', places: [8], what: 'passes en profondeur qu’il joue, par match', metric: (_, s) => perMatch(s.throughs), digits: 2 },
  { high: 'second', low: 'meneur', formation: '4-2-3-1', places: [8], what: 'distance de son but au milieu offensif, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  { high: 'profondeur', low: 'pivot', formation: '4-4-2', places: [9, 10], what: 'distance de leur but aux avant-centres, quand l’équipe a le ballon (m)', metric: (_, s) => s.depthOn / s.nOn, digits: 1 },
  { high: 'profondeur', low: 'pivot', formation: '4-4-2', places: [9, 10], what: 'hors-jeu de l’équipe, par match', metric: (w) => perMatch(w.stats.offsides[0]), digits: 2 },
  { high: 'stoppeur', low: 'couverture', formation: '4-4-2', places: [2, 3], what: 'ballons pris dans les pieds de l’adversaire, par match', metric: (w) => perMatch(w.stats.tackles[0]), digits: 1 },
  { high: 'stoppeur', low: 'couverture', formation: '4-4-2', places: [2, 3], what: 'distance de leur but aux défenseurs centraux, quand l’équipe défend (m)', metric: (_, s) => s.depthOff / s.nOff, digits: 1 },
];

function measure(c: Check, role: PlayRole, seedBase: number): number {
  let sum = 0;
  for (let k = 0; k < MATCHES; k++) {
    let tactic: Tactic = { formation: c.formation, style: 'possession', mentality: 'equilibre' };
    for (const i of c.places) tactic = withRole(tactic, i, role);
    const plain: Tactic = { formation: c.formation, style: 'possession', mentality: 'equilibre' };
    const w = createSpatial(seedBase + k, [
      { on: autoLineup(A, c.formation), formation: c.formation, tactic },
      { on: autoLineup(B, c.formation), formation: c.formation, tactic: plain },
    ], pm);
    const seen: Seen = { depthOn: 0, wideOn: 0, nOn: 0, depthOff: 0, nOff: 0, throughs: 0 };
    const ids = new Set(c.places.map((i) => w.teams[0][i].id));
    let read = 0;
    const end = Math.round((MINUTES * 60) / DT);
    while (w.tick < end && !w.finished) {
      stepSpatial(w);
      // Une passe en profondeur jouée par un des joueurs observés (la frappe est encore en l'air juste après le pas).
      for (; read < w.events.length; read++) {
        const e = w.events[read];
        if (e.type === 'pass' && e.s === 0 && ids.has(e.id) && w.kick?.through) seen.throughs++;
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
        }
      }
    }
    sum += c.metric(w, seen);
  }
  return sum / MATCHES;
}

const started = Date.now();
console.log(`\nLes rôles dans le noyau spatial : ${MATCHES} matchs de ${MINUTES} minutes par rôle, deux équipes jumelles\n`);
let failed = 0;
CHECKS.filter((c) => !ONLY || c.high.startsWith(ONLY) || c.low.startsWith(ONLY)).forEach((c, n) => {
  // Les mêmes graines pour les deux rôles : seul le rôle change.
  const low = measure(c, c.low, 7000 + n * 100);
  const high = measure(c, c.high, 7000 + n * 100);
  const ok = high > low;
  if (!ok) failed++;
  console.log(`${ok ? '  ' : '✗ '}${`${ROLES[c.low].label} → ${ROLES[c.high].label}`.padEnd(48)} ${low.toFixed(c.digits).padStart(6)} → ${high.toFixed(c.digits).padStart(6)}   ${c.what} (${c.formation})`);
});
console.log(`\n${failed === 0 ? 'Chaque rôle déplace sa mesure dans le sens attendu.' : `${failed} rôle(s) sans l'effet attendu.`} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
if (failed > 0) process.exitCode = 1;
