// Le calibrage du noyau spatial (étape 6) : il rejoue avec le noyau le championnat type et l'effet du niveau de la
// référence (tools/reference.ts), puis compare chaque mesure à tools/reference.json.
// Le noyau est des centaines de fois plus lent que le moteur actuel : on joue moins de matchs, répartis sur plusieurs
// processus, et on tient compte de la marge d'erreur de l'échantillon pour juger un écart.
//
//   npm run calibrate                                 120 matchs de championnat et 60 matchs de niveau, sur 4 processus
//   npm run calibrate -- --league 200 --level 100     davantage de matchs
//   npm run calibrate -- --set skill=1.6,home=0.02    essaie d'autres réglages (voir src/core/spatial/tune.ts)
//   npm run calibrate -- --league 0 --levels 0,5,10,20 --level 400
//                                                     l'effet du niveau seul, pour plusieurs écarts (400 matchs chacun)
//
// Code de sortie 1 si une mesure s'écarte de la référence au-delà de sa tolérance (ou de sa marge d'erreur).

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { playerMap, squadOf } from '../src/core/league';
import { autoBench, autoLineup } from '../src/core/ratings';
import { FULL_TIME } from '../src/core/spatial/rules';
import { runSpatial } from '../src/core/spatial/step';
import { TUNE } from '../src/core/spatial/tune';
import { createSpatial } from '../src/core/spatial/world';
import type { Mentality, Player, Style, Tactic } from '../src/core/types';
import { createWorld } from '../src/core/world';
import { pinReferenceLeague, REFERENCE_SEED } from './league';

const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

/** Les réglages essayés, sous la forme « skill=1.6,home=0.02 ». */
function applySet(text: string | undefined): void {
  if (!text) return;
  for (const part of text.split(',')) {
    const [key, value] = part.split('=');
    if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key} (connus : ${Object.keys(TUNE).join(', ')})`);
    (TUNE as Record<string, number>)[key] = Number(value);
  }
}

interface LeagueRow { kind: 'league'; hg: number; ag: number; shots: number; onTarget: number; yellows: number; reds: number; injuries: number; crosses: number; headers: number; headerGoals: number; corners: number; styles: string; passes: number; passesOk: number; offsides: number; penalties: number; fouls: number; dead: number; throughs: number }
interface LevelRow { kind: 'level'; plus: number; pts: number; gf: number; ga: number; homePts: number }
type Row = LeagueRow | LevelRow;

// ---------------------------------------------------------------------------------------------------------- travailleur
/** Joue une tranche de matchs et écrit une ligne par match. */
function work(jobs: string): void {
  const out = (r: Row): void => {
    process.stdout.write(`R ${JSON.stringify(r)}\n`);
  };
  for (const job of jobs.split(',')) {
    const [kind, fromText, countText] = job.split(':');
    const from = Number(fromText);
    const count = Number(countText);
    if (kind === 'league') {
      // Le championnat type de la référence : les dix clubs d'une division, avec leur tactique, en état d'esprit équilibré.
      const g = pinReferenceLeague(createWorld(REFERENCE_SEED));
      const pm = playerMap(g);
      for (let i = from; i < from + count; i++) {
        const a = (i * 7) % 10;
        const b = (i * 3 + 1) % 10;
        if (a === b) continue;
        const side = (clubId: number) => {
          const tactic: Tactic = { ...g.clubs[clubId].tactic, mentality: 'equilibre' };
          const squad = squadOf(g, clubId);
          const on = autoLineup(squad, tactic.formation);
          return { on, formation: tactic.formation, tactic, bench: autoBench(squad, on) };
        };
        const w = createSpatial(i + 1, [side(30 + a), side(30 + b)], pm);
        runSpatial(w, FULL_TIME);
        const s = w.stats;
        out({
          kind: 'league', hg: w.score[0], ag: w.score[1], shots: s.shots[0] + s.shots[1], onTarget: s.onTarget[0] + s.onTarget[1],
          yellows: s.yellows[0] + s.yellows[1], reds: s.reds[0] + s.reds[1], injuries: s.injuries[0] + s.injuries[1],
          crosses: s.crosses[0] + s.crosses[1], headers: s.headers[0] + s.headers[1], headerGoals: s.headerGoals[0] + s.headerGoals[1], corners: s.corners, passes: s.passes[0] + s.passes[1], passesOk: s.passesOk[0] + s.passesOk[1], offsides: s.offsides[0] + s.offsides[1], penalties: s.penalties[0] + s.penalties[1], fouls: s.fouls[0] + s.fouls[1], dead: s.dead, throughs: s.throughs[0] + s.throughs[1],
          styles: [g.clubs[30 + a].tactic.style, g.clubs[30 + b].tactic.style].sort().join(' / '),
        });
      }
    } else if (kind === 'level') {
      // L'effet du niveau : deux équipes jumelles, l'une relevée de `plus` points sur ses quatre notes, autant à domicile
      // qu'à l'extérieur.
      const plus = Number(job.split(':')[3] ?? 10);
      const world = createWorld(99);
      const pm = playerMap(world);
      const base = squadOf(world, 35);
      const clamp = (v: number): number => Math.max(1, Math.min(99, v));
      const twin = (offset: number, plus: number): Player[] => {
        const squad = base.map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id, att: clamp(p.att + plus), def: clamp(p.def + plus), phy: clamp(p.phy + plus), men: clamp(p.men + plus) }));
        for (const p of squad) pm.set(p.id, p);
        return squad;
      };
      const strong = twin(921000, plus);
      const even = twin(910000, 0);
      const team = (clubId: number, squad: Player[]) => {
        const tactic: Tactic = { ...world.clubs[clubId].tactic, formation: '4-4-2', style: 'possession' as Style, mentality: 'equilibre' as Mentality };
        const on = autoLineup(squad, '4-4-2');
        return { on, formation: '4-4-2' as const, tactic, bench: autoBench(squad, on) };
      };
      for (let i = from; i < from + count; i++) {
        const aHome = i % 2 === 0;
        const A = team(35, strong);
        const B = team(36, even);
        const w = createSpatial(51000 + plus * 2000 + i, aHome ? [A, B] : [B, A], pm);
        runSpatial(w, FULL_TIME);
        const gf = w.score[aHome ? 0 : 1];
        const ga = w.score[aHome ? 1 : 0];
        const [h, a] = w.score;
        out({ kind: 'level', plus, pts: gf > ga ? 3 : gf === ga ? 1 : 0, gf, ga, homePts: h > a ? 3 : h === a ? 1 : 0 });
      }
    }
  }
}

// ------------------------------------------------------------------------------------------------------------ meneur
/** Répartit les matchs sur plusieurs processus et rassemble leurs lignes. */
async function drive(): Promise<void> {
  const league = Number(argOf('league') ?? 120);
  const level = Number(argOf('level') ?? 60);
  /** Les écarts de niveau essayés (10 seulement par défaut) : la référence mesure aussi 0, 5 et 20. */
  const levels = (argOf('levels') ?? '10').split(',').map(Number);
  const procs = Math.max(1, Number(argOf('procs') ?? 4));
  const set = argOf('set');
  const self = fileURLToPath(import.meta.url);
  const slice = (total: number, k: number): [number, number] => {
    const size = Math.ceil(total / procs);
    const from = k * size;
    return [from, Math.max(0, Math.min(size, total - from))];
  };
  const started = Date.now();
  console.log(`\nCalibrage du noyau spatial : ${league} matchs de championnat et ${level} matchs de niveau (écarts : ${levels.join(', ')}), sur ${procs} processus${set ? `, réglages essayés : ${set}` : ''}`);
  const rows: Row[] = [];
  await Promise.all(
    Array.from({ length: procs }, (_, k) => {
      const [lf, lc] = slice(league, k);
      const [vf, vc] = slice(level, k);
      const jobs = [lc > 0 ? `league:${lf}:${lc}` : '', ...levels.map((plus) => (vc > 0 ? `level:${vf}:${vc}:${plus}` : ''))].filter(Boolean).join(',');
      if (!jobs) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        const child = spawn(process.execPath, ['--import', 'tsx', self, '--worker', jobs, ...(set ? ['--set', set] : [])], { stdio: ['ignore', 'pipe', 'inherit'] });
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
        child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`processus ${k} : code ${code}`))));
      });
    }),
  );

  const L = rows.filter((r): r is LeagueRow => r.kind === 'league');
  const V = rows.filter((r): r is LevelRow => r.kind === 'level');
  const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
  const se = (v: number[]): number => {
    const m = mean(v);
    return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1) / Math.max(1, v.length));
  };
  const share = (v: boolean[]): [number, number] => {
    const p = v.filter(Boolean).length / Math.max(1, v.length);
    return [p, Math.sqrt((p * (1 - p)) / Math.max(1, v.length))];
  };
  const measures: Record<string, [number, number]> = {};
  if (L.length > 0) Object.assign(measures, {
    buts: [mean(L.map((r) => r.hg + r.ag)), se(L.map((r) => r.hg + r.ag))],
    tirs: [mean(L.map((r) => r.shots)), se(L.map((r) => r.shots))],
    tirsCadres: [mean(L.map((r) => r.onTarget)), se(L.map((r) => r.onTarget))],
    jaunes: [mean(L.map((r) => r.yellows)), se(L.map((r) => r.yellows))],
    rouges: [mean(L.map((r) => r.reds)), se(L.map((r) => r.reds))],
    blessures: [mean(L.map((r) => r.injuries)), se(L.map((r) => r.injuries))],
    domicile: share(L.map((r) => r.hg > r.ag)),
    nuls: share(L.map((r) => r.hg === r.ag)),
    exterieur: share(L.map((r) => r.hg < r.ag)),
    zeroZero: share(L.map((r) => r.hg + r.ag === 0)),
    quatreButs: share(L.map((r) => r.hg + r.ag >= 4)),
  });
  for (const plus of levels) {
    const R = V.filter((r) => r.plus === plus);
    if (R.length === 0) continue;
    measures[`niveau+${plus}_points`] = [mean(R.map((r) => r.pts)), se(R.map((r) => r.pts))];
    measures[`niveau+${plus}_buts`] = [mean(R.map((r) => r.gf)), se(R.map((r) => r.gf))];
    if (plus === 0) measures.avantageDomicile = [mean(R.map((r) => r.homePts)), se(R.map((r) => r.homePts))];
  }

  const ref = JSON.parse(readFileSync(new URL('./reference.json', import.meta.url), 'utf8')) as { metrics: Record<string, { label: string; value: number; tol: number }> };
  const fmt = (v: number): string => v.toFixed(3).padStart(8);
  console.log(`\n  noyau    marge  référence   écart  ${''.padEnd(2)}mesure`);
  let off = 0;
  for (const [key, [value, err]] of Object.entries(measures)) {
    const r = ref.metrics[key];
    if (!r) continue;
    const gap = value - r.value;
    const allowed = Math.max(r.tol, 2 * err);
    const ok = Math.abs(gap) <= allowed;
    if (!ok) off++;
    console.log(`${fmt(value)}  ±${err.toFixed(3)}  ${fmt(r.value)} ${(gap >= 0 ? '+' : '') + gap.toFixed(3).padStart(7)}  ${ok ? ' ' : '✗'} ${r.label}`);
  }
  // Hors référence (le moteur actuel ne les mesure pas) : les centres, les têtes et les corners.
  if (L.length === 0) {
    console.log(`\n${V.length} matchs de niveau, en ${((Date.now() - started) / 1000).toFixed(0)} s.`);
    console.log(off === 0 ? 'Le noyau tient la référence sur ces mesures.' : `${off} mesure(s) hors de la référence.`);
    console.log(`Réglages : ${Object.entries(TUNE).map(([k, v]) => `${k}=${v}`).join(', ')}${set ? ` (essai : ${set})` : ''}`);
    if (off > 0) process.exitCode = 1;
    return;
  }
  const avg = (f: (r: LeagueRow) => number, d = 1): string => mean(L.map(f)).toFixed(d);
  console.log(`\n  Sans référence, par match : centres ${avg((r) => r.crosses)}, tirs de la tête ${avg((r) => r.headers)}, buts de la tête ${avg((r) => r.headerGoals, 2)}, corners ${avg((r) => r.corners)}.`);
  console.log(`  Le jeu, par match : ballon en jeu ${avg((r) => 90 - r.dead / 60)} min (55 à 60 en vrai), passes ${avg((r) => r.passes, 0)} dont ${(100 * mean(L.map((r) => r.passesOk)) / Math.max(1, mean(L.map((r) => r.passes)))).toFixed(0)} % réussies (900 et 80 % environ), passes en profondeur ${avg((r) => r.throughs)}, hors-jeu ${avg((r) => r.offsides)} (environ 4), fautes ${avg((r) => r.fouls)} (environ 22), penalties ${avg((r) => r.penalties, 2)} (environ 0,3).`);
  // Les buts par affiche : deux styles qui se rencontrent (les matchs sans tirage suffisant sont regroupés quand même).
  const byStyle = new Map<string, number[]>();
  for (const r of L) byStyle.set(r.styles, [...(byStyle.get(r.styles) ?? []), r.hg + r.ag]);
  console.log(`  Buts par affiche : ${[...byStyle].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k} ${mean(v).toFixed(1)} (${v.length})`).join(' · ')}`);
  console.log(`\n${L.length} matchs de championnat, ${V.length} matchs de niveau, en ${((Date.now() - started) / 1000).toFixed(0)} s.`);
  console.log(off === 0 ? 'Le noyau tient la référence sur ces mesures.' : `${off} mesure(s) hors de la référence (au-delà de sa tolérance ou de deux marges d'erreur).`);
  console.log(`Réglages : ${Object.entries(TUNE).map(([k, v]) => `${k}=${v}`).join(', ')}${set ? ` (essai : ${set})` : ''}`);
  if (off > 0) process.exitCode = 1;
}

const workerAt = process.argv.indexOf('--worker');
if (workerAt >= 0) {
  applySet(argOf('set'));
  work(process.argv[workerAt + 1]);
} else {
  applySet(argOf('set'));
  await drive();
}
