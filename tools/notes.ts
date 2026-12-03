// Mesure en lot des qualités des joueurs dans le noyau spatial : chacune doit déplacer ce qu'elle promet.
// Deux équipes jumelles se rencontrent ; les onze joueurs de l'équipe à domicile reçoivent une qualité basse, puis
// haute, toutes les autres restant les mêmes, et on compare la mesure qui doit bouger. Les qualités viennent des notes
// détaillées des joueurs (voir `QUALITY` dans src/core/spatial/world.ts) : on les règle ici directement sur le terrain,
// pour n'en faire bouger qu'une à la fois.
//
//   npm run notes                     8 matchs de 30 minutes par valeur, davantage pour les mesures rares (dix minutes)
//   npm run notes -- --matches 16     davantage de matchs par valeur
//   npm run notes -- --only finish    une seule qualité (le début de son nom suffit)
//
// Code de sortie 1 si une qualité ne fait pas bouger sa mesure dans le sens attendu.

import { playerMap, squadOf } from '../src/core/game';
import { autoLineup } from '../src/core/ratings';
import { runSpatial } from '../src/core/spatial/step';
import { createSpatial, type Body, type Spatial } from '../src/core/spatial/world';
import { createWorld } from '../src/core/world';

const arg = (name: string, fallback: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const MATCHES = arg('matches', 8);
const onlyAt = process.argv.indexOf('--only');
const ONLY = onlyAt >= 0 ? process.argv[onlyAt + 1].toLowerCase() : '';
const MINUTES = 30;
const LOW = 0.2;
const HIGH = 0.8;

const g = createWorld(2024);
const pm = playerMap(g);
const FORMATION = '4-4-2' as const;
const on = autoLineup(squadOf(g, 30), FORMATION);

type Quality = 'pass' | 'touch' | 'finish' | 'crossing' | 'heading' | 'tackle' | 'mark' | 'place' | 'power' | 'stamina' | 'vision' | 'keep';

interface Check {
  quality: Quality;
  /** La note détaillée d'où elle vient surtout, et ce qui est mesuré. */
  note: string;
  what: string;
  metric: (w: Spatial) => number;
  /** La mesure doit monter (1) ou baisser (−1) quand la qualité monte. */
  order: 1 | -1;
  digits: number;
  /** Une mesure rare (quelques centres repris par match) demande plus de matchs : combien de fois plus. */
  times?: number;
}

const ratio = (a: number, b: number): number => (b > 0 ? a / b : 0);
const perMatch = (v: number): number => (v * 90) / MINUTES;

const CHECKS: Check[] = [
  { quality: 'pass', note: 'Passe', what: 'part de ses passes réussies', metric: (w) => ratio(w.stats.passesOk[0], w.stats.passes[0]), order: 1, digits: 3 },
  { quality: 'touch', note: 'Dribble', what: 'ballons que l’adversaire lui prend dans les pieds, par match', metric: (w) => perMatch(w.stats.tackles[1]), order: -1, digits: 1 },
  // Un bon finisseur tente aussi sa chance de moins bonnes positions : on compte ses buts, pas la part de ses tirs cadrés.
  { quality: 'finish', note: 'Finition', what: 'buts marqués, par match', metric: (w) => perMatch(w.score[0]), order: 1, digits: 2, times: 12 },
  // Un bon centreur centre davantage, y compris de moins bonnes positions : on compte les centres repris, pas leur part.
  { quality: 'crossing', note: 'Centre', what: 'centres repris par un coéquipier, par match', metric: (w) => perMatch(w.stats.crossesOk[0]), order: 1, digits: 1, times: 10 },
  { quality: 'heading', note: 'Jeu de tête', what: 'têtes au but, par match', metric: (w) => perMatch(w.stats.headers[0]), order: 1, digits: 1, times: 3 },
  { quality: 'tackle', note: 'Tacle', what: 'ballons pris dans les pieds de l’adversaire, par match', metric: (w) => perMatch(w.stats.tackles[0]), order: 1, digits: 1 },
  { quality: 'mark', note: 'Marquage', what: 'part des passes adverses réussies', metric: (w) => ratio(w.stats.passesOk[1], w.stats.passes[1]), order: -1, digits: 3, times: 2 },
  { quality: 'place', note: 'Placement', what: 'passes adverses coupées, par match', metric: (w) => perMatch(w.stats.interceptions[0]), order: 1, digits: 1 },
  { quality: 'power', note: 'Force', what: 'duels gagnés de plus que l’adversaire, par match', metric: (w) => perMatch(w.stats.tackles[0] - w.stats.tackles[1]), order: 1, digits: 1 },
  {
    quality: 'stamina', note: 'Endurance', what: 'énergie moyenne de ses joueurs à la 30e minute',
    metric: (w) => w.teams[0].reduce((t, p) => t + p.energy, 0) / w.teams[0].length, order: 1, digits: 3,
  },
  { quality: 'vision', note: 'Vision', what: 'passes en profondeur tentées, par match', metric: (w) => perMatch(w.stats.throughs[0]), order: 1, digits: 1 },
  { quality: 'keep', note: 'Réflexes', what: 'buts encaissés, par match', metric: (w) => perMatch(w.score[1]), order: -1, digits: 2, times: 8 },
];

/** Joue les matchs d'une valeur et renvoie la moyenne de la mesure. */
function measure(c: Check, value: number, seedBase: number): number {
  let sum = 0;
  const matches = MATCHES * (c.times ?? 1);
  for (let k = 0; k < matches; k++) {
    const w = createSpatial(seedBase + k, [{ on, formation: FORMATION }, { on, formation: FORMATION }], pm);
    for (const p of w.teams[0]) (p as Body)[c.quality] = value;
    runSpatial(w, MINUTES * 60);
    sum += c.metric(w);
  }
  return sum / matches;
}

const started = Date.now();
console.log(`\nLes qualités dans le noyau spatial : ${MATCHES} matchs de ${MINUTES} minutes par valeur, deux équipes jumelles ; qualité à ${LOW} puis ${HIGH} pour toute l'équipe à domicile\n`);
let failed = 0;
CHECKS.filter((c) => c.quality.startsWith(ONLY) || c.note.toLowerCase().startsWith(ONLY)).forEach((c, n) => {
  // Les mêmes graines pour les deux valeurs : seule la qualité change.
  const low = measure(c, LOW, 9000 + n * 1000);
  const high = measure(c, HIGH, 9000 + n * 1000);
  const ok = c.order > 0 ? high > low : high < low;
  if (!ok) failed++;
  console.log(`${ok ? '  ' : '✗ '}${c.note.padEnd(12)} ${low.toFixed(c.digits).padStart(7)} → ${high.toFixed(c.digits).padStart(7)}   ${c.what}`);
});
console.log(`\n${failed === 0 ? 'Chaque qualité déplace sa mesure dans le sens attendu.' : `${failed} qualité(s) sans l'effet attendu.`} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
if (failed > 0) process.exitCode = 1;
