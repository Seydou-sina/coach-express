// Mesure en lot de la tactique dans le noyau spatial (étape 4) : chaque consigne doit déplacer ce qu'elle promet.
// L'équipe à domicile joue avec chacune des valeurs d'une consigne, toutes les autres restant les mêmes, contre le même
// adversaire sans consigne particulière ; on compare la mesure qui doit bouger.
//
//   npm run tactics                    6 matchs de 30 minutes par valeur (quelques minutes)
//   npm run tactics -- --matches 12    davantage de matchs par valeur
//   npm run tactics -- --only pressing une seule consigne (le début de son nom suffit)
//   npm run tactics -- --set dwell=0   essaie d'autres réglages (voir src/core/spatial/tune.ts)
//
// Code de sortie 1 si une consigne ne fait pas bouger sa mesure dans l'ordre attendu.

import { playerMap, squadOf } from '../src/core/league';
import { DEFAULT_ORDERS } from '../src/core/orders';
import { autoLineup } from '../src/core/ratings';
import { runSpatial } from '../src/core/spatial/step';
import { TUNE } from '../src/core/spatial/tune';
import { createSpatial, type Spatial } from '../src/core/spatial/world';
import type { Instructions, Mentality, Style, Tactic } from '../src/core/types';
import { createWorld } from '../src/core/world';

const arg = (name: string, fallback: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const MATCHES = arg('matches', 6);
const onlyAt = process.argv.indexOf('--only');
const ONLY = onlyAt >= 0 ? process.argv[onlyAt + 1].toLowerCase() : '';
const MINUTES = 30;
const setAt = process.argv.indexOf('--set');
for (const pair of (setAt >= 0 ? process.argv[setAt + 1] : '').split(',').filter(Boolean)) {
  const [key, value] = pair.split('=');
  if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key} (connus : ${Object.keys(TUNE).join(', ')})`);
  (TUNE as Record<string, number>)[key] = Number(value);
}

const g = createWorld(2024);
const pm = playerMap(g);
const FORMATION = '4-4-2' as const;
const lineup = (clubId: number): number[] => autoLineup(squadOf(g, clubId), FORMATION);
const BASE: Tactic = { formation: FORMATION, style: 'possession', mentality: 'equilibre', orders: { ...DEFAULT_ORDERS } };

/** Joue les matchs d'une variante et renvoie la moyenne d'une mesure prise sur l'équipe à domicile. */
function measure(tactic: Tactic, metric: (w: Spatial) => number, seedBase: number): number {
  let sum = 0;
  for (let k = 0; k < MATCHES; k++) {
    const w = createSpatial(seedBase + k, [
      { on: lineup(30), formation: FORMATION, tactic },
      { on: lineup(31), formation: FORMATION, tactic: BASE },
    ], pm);
    runSpatial(w, MINUTES * 60);
    sum += metric(w);
  }
  return sum / MATCHES;
}

const perMatch = (v: number): number => (v * 90) / MINUTES;
const ratio = (a: number, b: number): number => (b > 0 ? a / b : 0);

interface Check {
  name: string;
  /** Ce qui est mesuré, et son unité. */
  what: string;
  values: { label: string; tactic: Tactic }[];
  metric: (w: Spatial) => number;
  /** La mesure doit monter (1) ou baisser (−1) d'une valeur à la suivante. */
  order: 1 | -1;
  digits: number;
}

const withOrders = (o: Partial<Instructions>): Tactic => ({ ...BASE, orders: { ...DEFAULT_ORDERS, ...o } });
const withMentality = (mentality: Mentality): Tactic => ({ ...BASE, mentality });
const withStyle = (style: Style): Tactic => ({ formation: FORMATION, style, mentality: 'equilibre' });

const CHECKS: Check[] = [
  {
    name: 'Pressing', what: 'la relance adverse (à moins de 45 m de son but) : part de ses passes jouées sous la pression, un défenseur à moins de 3 mètres (%)',
    values: [{ label: 'bas', tactic: withOrders({ press: 'bas' }) }, { label: 'normal', tactic: withOrders({ press: 'normal' }) }, { label: 'haut', tactic: withOrders({ press: 'haut' }) }],
    metric: (w) => 100 * ratio(w.stats.buildTight[0], w.stats.buildN[0]), order: 1, digits: 1,
  },
  {
    name: 'Hauteur de la défense', what: 'distance de son but au défenseur le plus reculé, quand on défend (m)',
    values: [{ label: 'basse', tactic: withOrders({ line: 'basse' }) }, { label: 'normale', tactic: withOrders({ line: 'normale' }) }, { label: 'haute', tactic: withOrders({ line: 'haute' }) }],
    metric: (w) => ratio(w.stats.lineSum[0], w.stats.lineN[0]), order: 1, digits: 1,
  },
  {
    name: 'Piège du hors-jeu', what: 'distance de son but au défenseur le plus reculé, quand on défend (m)',
    values: [{ label: 'sans', tactic: withOrders({ trap: false }) }, { label: 'avec', tactic: withOrders({ trap: true }) }],
    metric: (w) => ratio(w.stats.lineSum[0], w.stats.lineN[0]), order: 1, digits: 1,
  },
  {
    name: 'Largeur', what: "écartement des joueurs en largeur, quand on attaque (écart type, m)",
    values: [{ label: 'étroit', tactic: withOrders({ width: 'etroit' }) }, { label: 'normal', tactic: withOrders({ width: 'normal' }) }, { label: 'large', tactic: withOrders({ width: 'large' }) }],
    metric: (w) => ratio(w.stats.spreadSum[0], w.stats.spreadN[0]), order: 1, digits: 2,
  },
  {
    name: 'Jeu court ou long', what: 'part des passes de plus de 30 mètres (%)',
    values: [{ label: 'court', tactic: withOrders({ passing: 'court' }) }, { label: 'mixte', tactic: withOrders({ passing: 'mixte' }) }, { label: 'long', tactic: withOrders({ passing: 'long' }) }],
    metric: (w) => 100 * ratio(w.stats.longPasses[0], w.stats.passes[0]), order: 1, digits: 1,
  },
  {
    name: "État d'esprit", what: 'tirs par match',
    values: [{ label: 'défensif', tactic: withMentality('defensif') }, { label: 'équilibré', tactic: withMentality('equilibre') }, { label: 'offensif', tactic: withMentality('offensif') }],
    metric: (w) => perMatch(w.stats.shots[0]), order: 1, digits: 1,
  },
  {
    name: 'Style', what: 'passes par possession : la possession fait tourner, la contre-attaque va vite vers le but',
    values: [{ label: 'contre', tactic: withStyle('contre') }, { label: 'pressing', tactic: withStyle('pressing') }, { label: 'possession', tactic: withStyle('possession') }],
    metric: (w) => ratio(w.stats.passes[0], w.stats.spells[0]), order: 1, digits: 2,
  },
];

const started = Date.now();
const ran = CHECKS.filter((c) => !ONLY || c.name.toLowerCase().startsWith(ONLY)).length;
console.log(`\nNoyau spatial : effet de chaque consigne, ${MATCHES} matchs de ${MINUTES} minutes par valeur (chiffres ramenés à 90 minutes)\n`);
let wrong = 0;
CHECKS.forEach((c, ci) => {
  if (ONLY && !c.name.toLowerCase().startsWith(ONLY)) return;
  const got = c.values.map((v, vi) => measure(v.tactic, c.metric, 1000 + ci * 100 + vi * 10));
  const ok = got.every((v, i) => i === 0 || (v - got[i - 1]) * c.order > 0);
  if (!ok) wrong++;
  console.log(`${c.name} — ${c.what}`);
  console.log('   ' + c.values.map((v, i) => `${v.label} ${got[i].toFixed(c.digits)}`).join('   ') + `   ${ok ? '✓ dans l’ordre attendu' : '✗ PAS dans l’ordre attendu'}`);
});
console.log(`\n${ran - wrong} consignes sur ${ran} déplacent leur mesure dans l'ordre attendu (${((Date.now() - started) / 1000).toFixed(0)} s).`);
if (wrong > 0) process.exitCode = 1;
