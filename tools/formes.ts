// Les formes libres, sans jouer un match : ce que la forme d'une formation fait d'elle-même au moteur par temps forts.
//
// Dans ce moteur, chaque ligne vaut la moyenne de ses joueurs, et un attaquant tire cinq fois plus souvent qu'un
// défenseur. Selon le nombre de joueurs à chaque poste, les moyennes des lignes et l'adresse des tireurs changent : une
// forme prend ou perd des points par match avant tout coefficient. On le calcule ici pour chacune des 3 449 formes que
// le terrain permet, sur les douze effectifs du banc des formations (`npm run formations`), par rapport au 4-4-2 ; puis
// on cherche les poids qui le redonnent poste par poste. Ce sont les poids `FREE_TUNE.lines` de src/core/formations.ts :
// l'outil les compare à ceux qu'il trouve, et sort avec le code 1 s'ils ne sont plus à jour (un effectif de départ ou
// une règle de niveau a changé).
//
//   npm run formes              les poids, leur erreur, et les formes où la règle se trompe le plus
//   npm run formes -- --detail  en plus : l'effet de chaque formation toute faite, voie par voie

import type { Spot } from '../src/core/attributes';
import { BANDS, FORMATION_IDS, FREE_TUNE, formationOf, shapeProblem, type Shape } from '../src/core/formations';
import { squadOf } from '../src/core/league';
import { TUNE } from '../src/core/match';
import { autoLineup, levelIn, slotsOf } from '../src/core/ratings';
import type { FormationId, Player } from '../src/core/types';
import { createWorld } from '../src/core/world';

/** Les mêmes effectifs que le banc des formations : un club de chaque division, dans trois mondes. */
const SQUADS: [number, number][] = [99, 4242, 77001].flatMap((seed) => [5, 15, 25, 35].map((club): [number, number] => [seed, club]));
const squads: Player[][] = SQUADS.map(([seed, club]) => squadOf(createWorld(seed), club));
/** Ce que pèse la qualité des tirs, en points par match pour une unité de logarithme (le poids de l'attaque, ramené au but). */
const SHOT_WORTH = FREE_TUNE.worth.att / (TUNE.shotExp + TUNE.goalExp);

/** Les forces brutes d'un effectif dans une formation, en logarithme : attaque, défense, contrôle, qualité des tirs. */
function raw(squad: Player[], f: FormationId): number[] {
  const on = autoLineup(squad, f);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const slots = slotsOf(f);
  const sum = { G: 0, D: 0, M: 0, A: 0 };
  const cnt = { G: 0, D: 0, M: 0, A: 0 };
  on.forEach((id, i) => {
    sum[slots[i]] += levelIn(byId.get(id)!, f, i);
    cnt[slots[i]]++;
  });
  const [g, d, m, a] = [sum.G / cnt.G, sum.D / cnt.D, sum.M / cnt.M, sum.A / cnt.A];
  // Qui tire (les mêmes poids que `pickShooter`, match.ts), et son adresse face au gardien.
  let w = 0;
  let q = 0;
  on.forEach((id, i) => {
    const p = byId.get(id)!;
    const wi = (slots[i] === 'A' ? 5 : slots[i] === 'M' ? 2 : slots[i] === 'D' ? 0.6 : 0) * (p.att / 50);
    w += wi;
    q += wi * Math.pow((2 * p.att) / (p.att + g), 0.8);
  });
  return [(0.7 * a + 0.3 * m) / TUNE.scale, (0.55 * d + 0.2 * m + 0.25 * g) / TUNE.scale, (0.6 * m + 0.2 * d + 0.2 * a) / TUNE.scale, Math.log(q / w)];
}
const BASE = squads.map((s) => raw(s, '4-4-2'));
/** L'écart moyen des quatre forces brutes d'une formation avec celles du 4-4-2, sur les douze effectifs. */
function effect(f: FormationId): number[] {
  const out = [0, 0, 0, 0];
  squads.forEach((squad, s) => raw(squad, f).forEach((v, k) => (out[k] += (v - BASE[s][k]) / squads.length)));
  return out;
}
/** Le même écart, en points par match. */
const points = (e: number[]): number => FREE_TUNE.worth.att * e[0] + FREE_TUNE.worth.def * e[1] + FREE_TUNE.worth.ctl * e[2] + SHOT_WORTH * e[3];

// Toutes les formes que le terrain permet.
const FIELD = BANDS.flatMap((b) => [b.left, b.mid, b.right].filter((s): s is Spot => s !== null));
const AXIS = BANDS.map((b) => b.mid);
const shapes: Shape[] = [];
const walk = (k: number, left: number, cur: Record<string, number>): void => {
  if (k === FIELD.length) {
    if (left === 0) shapes.push({ GB: 1, ...cur } as Shape);
    return;
  }
  for (let n = 0; n <= Math.min(AXIS.includes(FIELD[k]) ? 3 : 1, left); n++) walk(k + 1, left - n, { ...cur, [FIELD[k]]: n });
};
walk(0, 10, {});
const valid = shapes.filter((s) => shapeProblem(s) === null);
const started = Date.now();
const data = valid.map((shape) => ({ shape, f: formationOf(shape), y: points(effect(formationOf(shape))) }));

// Les traits d'une forme : le nombre de joueurs de chaque paire de couloirs et de chaque axe, et le carré de ce dernier.
const PAIRS: [string, Spot[]][] = BANDS.flatMap((b): [string, Spot[]][] => (b.left && b.right ? [[`${b.left}, ${b.right}`, [b.left, b.right]]] : []));
const traits = (s: Shape): number[] => [...PAIRS.map(([, spots]) => spots.reduce((t, x) => t + s[x], 0)), ...AXIS.map((x) => s[x]), ...AXIS.map((x) => s[x] ** 2)];
const NAMES = [...PAIRS.map(([name]) => name), ...AXIS, ...AXIS.map((x) => `${x}²`)];

/** Résout A·x = b (pivot de Gauss). */
function solve(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}
const X = data.map((d) => traits(d.shape));
const k = NAMES.length;
const XtX = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((t, row) => t + row[i] * row[j], 0)));
const Xty = Array.from({ length: k }, (_, i) => X.reduce((t, row, q) => t + row[i] * data[q].y, 0));
const found = solve(XtX, Xty);

/** Les poids rangés dans le jeu, dans le même ordre. */
const kept = [...PAIRS.map(([, spots]) => FREE_TUNE.lines[spots[0]][0]), ...AXIS.map((x) => FREE_TUNE.lines[x][0]), ...AXIS.map((x) => FREE_TUNE.lines[x][1])];
const errorOf = (w: number[]): { rms: number; worst: { f: FormationId; miss: number }[] } => {
  const miss = X.map((row, q) => ({ f: data[q].f, miss: row.reduce((t, v, i) => t + v * w[i], 0) - data[q].y }));
  return { rms: Math.sqrt(miss.reduce((t, m) => t + m.miss ** 2, 0) / miss.length), worst: [...miss].sort((a, b) => Math.abs(b.miss) - Math.abs(a.miss)).slice(0, 5) };
};
const n = (v: number, d = 4): string => `${v >= 0 ? '+' : ''}${v.toFixed(d)}`;

console.log(`\n${data.length} formes, ${squads.length} effectifs (${((Date.now() - started) / 1000).toFixed(0)} s). L'effet d'une forme sur le 4-4-2, avant tout coefficient :`);
const ys = data.map((d) => d.y);
console.log(`  de ${n(Math.min(...ys), 2)} à ${n(Math.max(...ys), 2)} point par match, ${n(ys.reduce((a, b) => a + b, 0) / ys.length, 2)} en moyenne.\n`);
console.log('  poste          trouvé    dans le jeu');
let stale = 0;
NAMES.forEach((name, i) => {
  const off = Math.abs(found[i] - kept[i]) > 0.0015;
  if (off) stale++;
  console.log(`${off ? '✗ ' : '  '}${name.padEnd(13)}  ${n(found[i])}   ${n(kept[i])}`);
});
const mine = errorOf(kept);
const best = errorOf(found);
console.log(`\n  Erreur de la règle du jeu : ${mine.rms.toFixed(3)} point par match en moyenne, ${Math.abs(mine.worst[0].miss).toFixed(3)} au pire (au mieux possible : ${best.rms.toFixed(3)} et ${Math.abs(best.worst[0].miss).toFixed(3)}).`);
console.log(`  Là où elle se trompe le plus : ${mine.worst.map((m) => `${m.f.slice(2)} ${n(m.miss, 3)}`).join(', ')}.`);

if (process.argv.includes('--detail')) {
  console.log('\n  formation   attaque   défense   contrôle   tirs      en points par match');
  for (const f of FORMATION_IDS) {
    const e = effect(f);
    console.log(`  ${f.padEnd(10)}  ${e.map((v) => n(v, 3).padEnd(8)).join('  ')}  ${n(points(e), 3)}`);
  }
}
if (stale > 0 || Math.abs(mine.worst[0].miss) > 0.08) {
  console.log(`\n${stale} poids ne sont plus ceux que l'outil trouve : à reporter dans FREE_TUNE.lines (src/core/formations.ts), puis relancer « npm run formations -- --libres ».`);
  process.exitCode = 1;
} else console.log('\nLes poids du jeu sont à jour.');
