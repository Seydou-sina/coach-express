// Les formations à effectif égal : chacune joue à sa façon (plus offensive, plus prudente, maîtresse du milieu), mais
// aucune ne doit gagner d'office. Chaque formation affronte le 4-4-2 avec le même effectif (deux équipes jumelles), autant
// de fois à domicile qu'à l'extérieur, sur plusieurs effectifs pris dans des mondes et des divisions différents : une
// formation peut convenir mieux à un effectif qu'à un autre, mais, en moyenne sur les effectifs, aucune ne doit prendre
// plus de points que le 4-4-2, ni moins.
//
//   npm run formations                          moteur par temps forts : 12 effectifs, 400 matchs par effectif (une minute)
//   npm run formations -- --matches 800         davantage de matchs
//   npm run formations -- --moteur noyau        le noyau spatial : 4 effectifs, 24 matchs par effectif, sur 5 processus
//                                               (vingt minutes environ), avec le détail du jeu : tirs, centres, têtes,
//                                               passes en profondeur, possession (--effectifs et --matches pour en
//                                               jouer plus ou moins)
//   npm run formations -- --seulement 4-3-3,3-4-3   quelques formations seulement
//   npm run formations -- --set 4-3-3.att=1.1      essaie d'autres coefficients (moteur par temps forts)
//   npm run formations -- --libres                 les formations libres : dix-huit formes composées à la main, des plus
//                                               sages aux plus extrêmes (--seulement accepte aussi leur identifiant)
//   npm run formations -- --libres --libre handicap=0.12,att.front=0.11   essaie d'autres réglages des formes libres
//
// Les deux moteurs ne tiennent pas les formations de la même façon : dans le moteur par temps forts, chacune a ses
// coefficients d'attaque, de défense et de contrôle (src/core/formations.ts) ; dans le noyau, les joueurs se placent
// selon ses rangées, et le reste suit. Code de sortie 1 si une formation gagne ou perd contre le 4-4-2 plus que le hasard
// ne l'explique.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { playerMap, squadOf } from '../src/core/league';
import { createMatch, simulate } from '../src/core/match';
import { FREE_TUNE, formationDef, formationName, isFormation, isFree } from '../src/core/formations';
import { autoBench, autoLineup, FORMATION_IDS, FORMATIONS } from '../src/core/ratings';
import { FULL_TIME } from '../src/core/spatial/rules';
import { runSpatial } from '../src/core/spatial/step';
import { createSpatial, type Spatial } from '../src/core/spatial/world';
import type { FormationId, Game, Player, PresetId, Tactic } from '../src/core/types';
import { createWorld } from '../src/core/world';

const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const CORE = argOf('moteur') === 'noyau';
const MATCHES = Number(argOf('matches') ?? (CORE ? 24 : 400));
/** Les effectifs : un club de chaque division (du premier au dernier), dans trois mondes. */
const SQUADS: [number, number][] = [99, 4242, 77001].flatMap((seed) => [5, 15, 25, 35].map((club): [number, number] => [seed, club]));
const COUNT = Math.min(SQUADS.length, Number(argOf('effectifs') ?? (CORE ? 4 : SQUADS.length)));
const REF: FormationId = '4-4-2';
const only = argOf('seulement')?.split(',');
/**
 * Des formations libres à l'essai : des formes sages (un 4-3-1-2 à milieux de couloir, un 4-2-2-2), une forme d'une autre
 * époque (le 4-2-4), des formes penchées d'un côté, et les plus extrêmes que le terrain permette (trois défenseurs et
 * trois attaquants avec trois milieux offensifs, cinq défenseurs et un seul attaquant sans couloirs).
 */
const FREE_SAMPLE: FormationId[] = [
  'L:121-0-111-1-020', 'L:121-2-000-2-020', 'L:121-0-020-0-121', 'L:030-0-121-1-020', 'L:030-2-101-0-111', 'L:131-0-020-0-111',
  'L:131-2-000-1-020', 'L:121-1-101-2-010', 'L:030-2-121-0-010', 'L:131-1-020-1-010', 'L:121-0-020-1-111', 'L:030-0-020-2-111',
  'L:121-0-021-0-120', 'L:121-0-030-0-111', 'L:131-0-030-0-020', 'L:121-2-000-3-010', 'L:121-3-000-0-111', 'L:130-0-121-0-110',
  // Douze formes de contrôle : elles n'ont servi à régler ni le handicap ni les pentes.
  'L:120-1-021-1-011', 'L:030-3-101-0-020', 'L:121-1-010-2-020', 'L:121-0-020-2-020', 'L:131-0-020-1-020', 'L:111-1-101-1-111',
  'L:030-0-131-0-020', 'L:121-0-111-0-111', 'L:121-1-030-0-020', 'L:030-1-000-3-111', 'L:131-1-010-0-111', 'L:021-2-020-1-020',
];
for (const f of [...FREE_SAMPLE, ...(only ?? [])]) if (!isFormation(f)) throw new Error(`Formation illisible : ${f}`);
const LIBRES = process.argv.includes('--libres');
const OTHERS: FormationId[] = only
  ? (only as FormationId[]).filter((f) => f !== REF)
  : LIBRES
    ? FREE_SAMPLE
    : FORMATION_IDS.filter((f) => f !== REF);
/** Le rang d'une formation, pour tirer ses matchs : celui des dix toutes faites ne change pas, les libres viennent après. */
const rankOf = (f: FormationId): number => (isFree(f) ? 20 + Math.max(0, FREE_SAMPLE.indexOf(f)) : FORMATION_IDS.indexOf(f as PresetId));
const libre = argOf('libre');
for (const part of libre ? libre.split(',') : []) {
  const [key, value] = part.split('=');
  if (key === 'handicap' || key === 'lone' || key === 'trio') {
    FREE_TUNE[key] = Number(value);
    continue;
  }
  const [k, slope] = key.split('.') as ['att' | 'def' | 'ctl', 'back' | 'front' | 'low' | 'high'];
  if (!FREE_TUNE.char[k] || !(slope in FREE_TUNE.char[k])) throw new Error(`Réglage inconnu : ${key} (handicap, ou par exemple att.front)`);
  FREE_TUNE.char[k][slope] = Number(value);
}
const set = argOf('set');
for (const part of set ? set.split(',') : []) {
  const [key, value] = part.split('=');
  const [f, k] = key.split('.') as [PresetId, 'att' | 'def' | 'ctl'];
  if (!FORMATIONS[f] || !['att', 'def', 'ctl'].includes(k)) throw new Error(`Coefficient inconnu : ${key} (par exemple 4-3-3.att)`);
  (FORMATIONS[f] as { att: number; def: number; ctl: number })[k] = Number(value);
}

/**
 * Un match : la formation essayée, l'effectif, ses points et ses buts ; dans le noyau, aussi comment elle a joué (`DETAILS`,
 * pour la formation puis pour le 4-4-2).
 */
interface Row {
  f: FormationId;
  squad: number;
  pts: number;
  gf: number;
  ga: number;
  d?: number[];
}

/** Ce qu'on relève dans le noyau, pour chaque camp : de quoi voir comment une formation gagne ou perd ses matchs. */
const DETAILS = [
  ['tirs', (w: Spatial, s: 0 | 1) => w.stats.shots[s]],
  ['centres', (w: Spatial, s: 0 | 1) => w.stats.crosses[s]],
  ['têtes', (w: Spatial, s: 0 | 1) => w.stats.headers[s]],
  ['buts de la tête', (w: Spatial, s: 0 | 1) => w.stats.headerGoals[s]],
  ['passes en profondeur', (w: Spatial, s: 0 | 1) => w.stats.throughs[s]],
  ['possession (%)', (w: Spatial, s: 0 | 1) => (100 * w.stats.possession[s]) / Math.max(1, w.stats.possession[0] + w.stats.possession[1])],
] as const;

/** Deux équipes jumelles : l'effectif d'un club, recopié sous d'autres numéros (mêmes qualités, mêmes traits cachés). */
function twins(world: Game, club: number): [Player[], Player[], Tactic] {
  const base = squadOf(world, club);
  const copy = (offset: number): Player[] => base.map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id }));
  return [copy(921000), copy(910000), world.clubs[club].tactic];
}

/** Joue les matchs d'une formation contre le 4-4-2, effectif par effectif, et donne chaque match à `emit`. */
function work(f: FormationId, emit: (row: Row) => void): void {
  for (let s = 0; s < COUNT; s++) {
    const [seed, club] = SQUADS[s];
    const world = createWorld(seed);
    const pm = playerMap(world);
    const [A, B, base] = twins(world, club);
    for (const p of [...A, ...B]) pm.set(p.id, p);
    // Le même style et les mêmes consignes des deux côtés : seule la formation change.
    const tactic = (formation: FormationId): Tactic => ({ ...base, formation, style: 'possession', mentality: 'equilibre', orders: undefined });
    for (let i = 0; i < MATCHES; i++) {
      const aHome = i % 2 === 0;
      const matchSeed = 60000 + s * 7919 + rankOf(f) * 100003 + i;
      let a: number, b: number;
      let d: number[] | undefined;
      if (CORE) {
        const team = (squad: Player[], formation: FormationId) => {
          const on = autoLineup(squad, formation);
          return { on, formation, tactic: tactic(formation), bench: autoBench(squad, on) };
        };
        const w = createSpatial(matchSeed, aHome ? [team(A, f), team(B, REF)] : [team(B, REF), team(A, f)], pm);
        runSpatial(w, FULL_TIME);
        [a, b] = aHome ? [w.score[0], w.score[1]] : [w.score[1], w.score[0]];
        const mine = aHome ? 0 : 1;
        d = DETAILS.flatMap(([, get]) => [get(w, mine), get(w, mine === 0 ? 1 : 0)]);
      } else {
        const team = (squad: Player[], formation: FormationId, clubId: number) => {
          const on = autoLineup(squad, formation);
          const set = new Set(on);
          return { clubId, name: formation, ai: true, tactic: tactic(formation), on, bench: squad.filter((p) => !set.has(p.id)).map((p) => p.id) };
        };
        const r = simulate(createMatch(matchSeed, aHome ? team(A, f, 1) : team(B, REF, 2), aHome ? team(B, REF, 2) : team(A, f, 1)), pm);
        [a, b] = aHome ? [r.hg, r.ag] : [r.ag, r.hg];
      }
      emit({ f, squad: s, pts: a > b ? 3 : a === b ? 1 : 0, gf: a, ga: b, d });
    }
  }
}

/** Le noyau est lent : une formation par processus, cinq à la fois. */
async function gather(): Promise<Row[]> {
  const rows: Row[] = [];
  const self = fileURLToPath(import.meta.url);
  const queue = [...OTHERS];
  const one = (f: FormationId): Promise<void> =>
    new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          '--import',
          'tsx',
          self,
          '--worker',
          f,
          '--moteur',
          'noyau',
          '--matches',
          String(MATCHES),
          '--effectifs',
          String(COUNT),
          ...(set ? ['--set', set] : []),
          ...(libre ? ['--libre', libre] : []),
        ],
        {
          stdio: ['ignore', 'pipe', 'inherit'],
        },
      );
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
      child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${f} : code ${code}`))));
    });
  const lane = async (): Promise<void> => {
    for (let f = queue.shift(); f; f = queue.shift()) await one(f);
  };
  await Promise.all(Array.from({ length: 5 }, lane));
  return rows;
}

async function drive(): Promise<void> {
  const started = Date.now();
  console.log(
    `\nLes formations contre le 4-4-2, à effectif égal (${CORE ? 'noyau spatial' : 'moteur par temps forts'}) : ${COUNT} effectifs, ${MATCHES} matchs par effectif${set ? `, coefficients essayés : ${set}` : ''}\n`,
  );
  let rows: Row[] = [];
  if (CORE) rows = await gather();
  // Le moteur par temps forts est rapide : tout se joue ici.
  else for (const f of OTHERS) work(f, (row) => rows.push(row));

  const mean = (v: number[]): number => v.reduce((x, y) => x + y, 0) / Math.max(1, v.length);
  const se = (v: number[]): number => {
    const m = mean(v);
    return Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, v.length - 1) / Math.max(1, v.length));
  };
  const n = (v: number, d = 2): string => v.toFixed(d);
  /** Le nom d'une formation dans les tableaux : une formation libre y montre aussi sa forme, poste par poste. */
  const label = (f: FormationId): string => {
    if (!isFree(f)) return f.padEnd(10);
    const d = formationDef(f);
    return `${formationName(f).padEnd(10)} ${f.slice(2)} ${d.att.toFixed(2)}/${d.def.toFixed(2)}/${d.ctl.toFixed(2)}`;
  };
  console.log('  formation   points (4-4-2)   avance sur le 4-4-2   buts pour – contre   selon l’effectif (avance)');
  let failed = 0;
  let seen = 0;
  for (const f of [...OTHERS].sort(
    (x, y) => mean(rows.filter((r) => r.f === y).map((r) => r.pts)) - mean(rows.filter((r) => r.f === x).map((r) => r.pts)),
  )) {
    const R = rows.filter((r) => r.f === f);
    // L'avance se compte match par match (3, 0 ou −3), avec sa marge d'erreur ; on en tolère deux et demie, et au moins
    // 0,1 point par match (moins de deux points sur une saison de dix-huit journées).
    const lead = R.map((r) => (r.pts === 3 ? 3 : r.pts === 0 ? -3 : 0));
    const margin = Math.max(0.1, 2.5 * se(lead));
    seen = Math.max(seen, margin);
    const ok = Math.abs(mean(lead)) <= margin;
    if (!ok) failed++;
    const per = Array.from({ length: COUNT }, (_, s) => mean(lead.filter((_, k) => R[k].squad === s)));
    const ptsRef = mean(R.map((r) => (r.pts === 0 ? 3 : r.pts === 1 ? 1 : 0)));
    console.log(
      `${ok ? '  ' : '✗ '}${label(f)}  ${n(mean(R.map((r) => r.pts)))} (${n(ptsRef)})      ${mean(lead) >= 0 ? '+' : ''}${n(mean(lead))} ±${n(se(lead))}        ` +
        `${n(mean(R.map((r) => r.gf)))} – ${n(mean(R.map((r) => r.ga)))}          de ${n(Math.min(...per))} à ${n(Math.max(...per))}`,
    );
  }
  // Dans le noyau : comment chacune a joué, par match (pour la formation – pour le 4-4-2 en face).
  if (CORE) {
    console.log(`\n  formation   ${DETAILS.map(([name]) => name.padEnd(22)).join('')}`);
    for (const f of OTHERS) {
      const R = rows.filter((r) => r.f === f && r.d);
      const cells = DETAILS.map((_, k) => `${n(mean(R.map((r) => r.d![2 * k])), 1)} – ${n(mean(R.map((r) => r.d![2 * k + 1])), 1)}`.padEnd(22));
      console.log(`  ${label(f)}  ${cells.join('')}`);
    }
  }
  const verdict =
    failed === 0
      ? `Aucune formation ne gagne ni ne perd d'office (seule une avance de plus de ${n(seen)} point par match se verrait).`
      : `${failed} formation(s) gagnent ou perdent contre le 4-4-2 plus que le hasard ne l'explique.`;
  console.log(`\n${verdict} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
  if (failed > 0) process.exitCode = 1;
}

const workerAt = process.argv.indexOf('--worker');
if (workerAt >= 0) work(process.argv[workerAt + 1] as FormationId, (row) => process.stdout.write(`R ${JSON.stringify(row)}\n`));
else await drive();
