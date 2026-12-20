// Les duels de styles dans le noyau spatial : possession, contre-attaque et pressing jouent chacun à leur façon, mais
// aucun ne doit en battre un autre (il n'y a plus de pierre-feuille-ciseaux). Deux équipes jumelles en 4-4-2, que seul
// le style sépare, se rencontrent autant de fois à domicile qu'à l'extérieur.
//
//   npm run styles                       48 matchs par duel, sur 6 processus (six à dix minutes)
//   npm run styles -- --matches 144      davantage de matchs : une avance d'un demi-point par match se voit
//   npm run styles -- --plus 10          l'équipe A relevée de 10 points de niveau (l'effet du niveau selon le style)
//   npm run styles -- --set duel=0.25    essaie d'autres réglages (voir src/core/spatial/tune.ts)
//
// Code de sortie 1 si un duel penche d'un côté au-delà du hasard, entre deux styles comme entre deux équipes du même
// style.

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { playerMap, squadOf } from '../src/core/league';
import { autoBench, autoLineup } from '../src/core/ratings';
import { FULL_TIME } from '../src/core/spatial/rules';
import { runSpatial } from '../src/core/spatial/step';
import { TUNE } from '../src/core/spatial/tune';
import { createSpatial } from '../src/core/spatial/world';
import type { Player, Style, Tactic } from '../src/core/types';
import { createWorld } from '../src/core/world';

const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const set = argOf('set');
for (const part of set ? set.split(',') : []) {
  const [key, value] = part.split('=');
  if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key} (connus : ${Object.keys(TUNE).join(', ')})`);
  (TUNE as Record<string, number>)[key] = Number(value);
}
const MATCHES = Number(argOf('matches') ?? 48);
const PLUS = Number(argOf('plus') ?? 0);

const STYLES: Style[] = ['possession', 'contre', 'pressing'];
const NAME: Record<Style, string> = { possession: 'possession', contre: 'contre-attaque', pressing: 'pressing' };
/** Les six duels : chaque style contre lui-même, et les trois rencontres de deux styles. */
const DUELS: [Style, Style][] = [...STYLES.map((s): [Style, Style] => [s, s]), ['possession', 'contre'], ['contre', 'pressing'], ['pressing', 'possession']];

interface Row { a: Style; b: Style; pts: number; gf: number; ga: number; sf: number; sa: number; poss: number }

/** Joue les matchs d'un duel et écrit une ligne par match : les chiffres de l'équipe A. */
function work(a: Style, b: Style): void {
  const world = createWorld(99);
  const pm = playerMap(world);
  const base = squadOf(world, 35);
  const clamp = (v: number): number => Math.max(1, Math.min(99, v));
  const twin = (offset: number, plus: number): Player[] => {
    const squad = base.map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id, att: clamp(p.att + plus), def: clamp(p.def + plus), phy: clamp(p.phy + plus), men: clamp(p.men + plus) }));
    for (const p of squad) pm.set(p.id, p);
    return squad;
  };
  const A = twin(921000, PLUS);
  const B = twin(910000, 0);
  const team = (squad: Player[], style: Style) => {
    const tactic: Tactic = { ...world.clubs[35].tactic, formation: '4-4-2', style, mentality: 'equilibre' };
    const on = autoLineup(squad, '4-4-2');
    return { on, formation: '4-4-2' as const, tactic, bench: autoBench(squad, on) };
  };
  const seed = 80000 + STYLES.indexOf(a) * 5000 + STYLES.indexOf(b) * 1000;
  for (let i = 0; i < MATCHES; i++) {
    const aHome = i % 2 === 0;
    const w = createSpatial(seed + i, aHome ? [team(A, a), team(B, b)] : [team(B, b), team(A, a)], pm);
    runSpatial(w, FULL_TIME);
    const x = aHome ? 0 : 1;
    const y = 1 - x;
    const row: Row = {
      a, b, pts: w.score[x] > w.score[y] ? 3 : w.score[x] === w.score[y] ? 1 : 0, gf: w.score[x], ga: w.score[y],
      sf: w.stats.shots[x], sa: w.stats.shots[y], poss: w.stats.possession[x] / Math.max(1, w.stats.possession[0] + w.stats.possession[1]),
    };
    process.stdout.write(`R ${JSON.stringify(row)}\n`);
  }
}

async function drive(): Promise<void> {
  const self = fileURLToPath(import.meta.url);
  const started = Date.now();
  console.log(`\nLes duels de styles dans le noyau spatial : ${MATCHES} matchs par duel, deux équipes jumelles en 4-4-2${PLUS ? `, l'équipe A relevée de ${PLUS} points` : ''}${set ? `, réglages essayés : ${set}` : ''}\n`);
  const rows: Row[] = [];
  await Promise.all(
    DUELS.map(([a, b]) => new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, ['--import', 'tsx', self, '--worker', `${a}:${b}`, '--matches', String(MATCHES), '--plus', String(PLUS), ...(set ? ['--set', set] : [])], { stdio: ['ignore', 'pipe', 'inherit'] });
      let buffer = '';
      child.stdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString();
        let nl;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (line.startsWith('R ')) rows.push(JSON.parse(line.slice(2)) as Row);
        }
      });
      child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`duel ${a} / ${b} : code ${code}`))));
    })),
  );

  const ref = JSON.parse(readFileSync(new URL('./reference.json', import.meta.url), 'utf8')) as { metrics: Record<string, { value: number }> };
  const mean = (v: number[]): number => v.reduce((x, y) => x + y, 0) / Math.max(1, v.length);
  const se = (v: number[]): number => {
    const m = mean(v);
    return Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, v.length - 1) / Math.max(1, v.length));
  };
  console.log('  duel (A contre B)                      points de A (référence)   points de B   avance de A    buts          tirs          possession de A');
  let failed = 0;
  let seen = 0;
  const f = (v: number, d = 2): string => v.toFixed(d);
  for (const [a, b] of DUELS) {
    const R = rows.filter((r) => r.a === a && r.b === b);
    const pts = mean(R.map((r) => r.pts));
    // Les points de B : 3 pour une défaite de A, 1 pour un nul.
    const ptsB = mean(R.map((r) => (r.pts === 0 ? 3 : r.pts === 1 ? 1 : 0)));
    const want = ref.metrics[`style_${a}_contre_${b}`]?.value;
    // Aucune des deux équipes ne doit dominer au-delà du hasard, qu'elles aient le même style ou non. L'avance de A (ses
    // points moins ceux de B) se compte match par match, avec sa marge d'erreur ; on en tolère deux et demie (un duel
    // sur quatre-vingts sonnerait par hasard). Sur 48 matchs, seule une avance d'un point environ se voit ; il en faut
    // 150 pour voir un demi-point. Avec un écart de niveau, on ne juge rien : on regarde.
    const lead = R.map((r) => (r.pts === 3 ? 3 : r.pts === 0 ? -3 : 0));
    const margin = Math.max(0.2, 2.5 * se(lead));
    seen = Math.max(seen, margin);
    const ok = PLUS !== 0 || Math.abs(mean(lead)) <= margin;
    if (!ok) failed++;
    console.log(
      `${ok ? '  ' : '✗ '}${`${NAME[a]} contre ${NAME[b]}`.padEnd(36)} ${f(pts)} (${want !== undefined && PLUS === 0 ? f(want) : '—'})`.padEnd(64) +
      `${f(ptsB)}          ${mean(lead) >= 0 ? '+' : ''}${f(mean(lead))} ±${f(se(lead))}   ${f(mean(R.map((r) => r.gf)))} – ${f(mean(R.map((r) => r.ga)))}   ${f(mean(R.map((r) => r.sf)), 1).padStart(4)} – ${f(mean(R.map((r) => r.sa)), 1).padEnd(5)}  ${f(100 * mean(R.map((r) => r.poss)), 0)} %`,
    );
  }
  const verdict =
    PLUS !== 0
      ? 'Avec un écart de niveau, rien n’est jugé.'
      : failed === 0
        ? `Aucun style n’en bat un autre (sur ${MATCHES} matchs, seule une avance de plus de ${f(seen, 1)} point par match se verrait).`
        : `${failed} duel(s) penchent d'un côté.`;
  console.log(`\n${verdict} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
  if (failed > 0) process.exitCode = 1;
}

const workerAt = process.argv.indexOf('--worker');
if (workerAt >= 0) {
  const [a, b] = process.argv[workerAt + 1].split(':') as [Style, Style];
  work(a, b);
} else await drive();
