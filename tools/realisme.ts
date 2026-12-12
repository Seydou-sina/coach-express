// Le réalisme des scores : ce que donnent les deux moteurs de match, à comparer au football réel.
//
//   npm run realisme                                      le moteur par temps forts (les autres matchs) : des milliers de matchs
//   npm run realisme -- --moteur noyau --n 75 --part 0    le noyau spatial (le match du joueur, lent) : une tranche de matchs,
//                                                         en lignes brutes ; en lancer plusieurs à la fois (--part 0, 1, 2…)
//   npm run realisme -- --lire fichier1,fichier2…         rassemble les lignes brutes du noyau et affiche les tableaux
//   … --seulement championnat,ecarts,reglages,jumelles    une partie des mesures ; --set skill=1.2 : un réglage du noyau à l'essai
//
// Les mesures : le championnat type (buts, tirs, répartition des scores, et dans le noyau les allures de course) ; le
// favori contre le plus faible selon l'écart de niveau, sur les affiches du championnat type ramenées à un écart voulu ;
// ce que les réglages du plus faible y changent (bloc bas, contre, style qui bat celui du favori) ; et la mesure de la
// référence, sur deux équipes jumelles.
//
// Les repères du football réel (grands championnats européens, ordres de grandeur) : 2,7 à 2,8 buts par match, 25 tirs
// dont 8 à 9 cadrés, 44 % de victoires à domicile, 25 % de nuls, 31 % à l'extérieur, 7 % de 0-0, un match sur deux à
// plus de 2,5 buts ; le premier d'un championnat bat le dernier trois fois sur quatre et perd une fois sur dix ; un
// joueur de champ court 10 à 11 km, dont 1 % du temps au-dessus de 25 km/h (7 m/s).

import { readFileSync } from 'node:fs';
import { clubLevel, playerMap, squadOf } from '../src/core/league';
import { createMatch, simulate, type TeamInit } from '../src/core/match';
import { autoBench, autoLineup, BEATS, STYLES } from '../src/core/ratings';
import { FULL_TIME } from '../src/core/spatial/rules';
import { runSpatial } from '../src/core/spatial/step';
import { TUNE } from '../src/core/spatial/tune';
import { createSpatial } from '../src/core/spatial/world';
import type { Game, Mentality, Player, Style, Tactic } from '../src/core/types';
import { createWorld, DIVISIONS } from '../src/core/world';
import { pinReferenceLeague, REFERENCE_SEED } from './league';

const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const engine = argOf('moteur') ?? 'temps-forts';
const N = Number(argOf('n') ?? (engine === 'noyau' ? 60 : 4000));
const part = Number(argOf('part') ?? 0);
/** Ce qu'on mesure : « championnat », « ecarts », « reglages », ou tout. */
const only = (argOf('seulement') ?? (engine === 'noyau' ? 'championnat,ecarts,reglages' : 'championnat,ecarts,reglages,jumelles')).split(',');
/** Des réglages du noyau à essayer, sous la forme « skill=1.9,saveBase=0.95 » (voir src/core/spatial/tune.ts). */
for (const pair of (argOf('set') ?? '').split(',').filter(Boolean)) {
  const [key, value] = pair.split('=');
  if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key}`);
  (TUNE as Record<string, number>)[key] = Number(value);
}

/** Une ligne brute : le scénario, les buts de l'équipe suivie (le favori, ou l'équipe à domicile en championnat), ceux de l'autre. */
interface Row {
  key: string;
  gf: number;
  ga: number;
  /** Les tirs et les tirs cadrés des deux équipes. */
  sh: number;
  on: number;
  /** En championnat : les deux styles en présence. */
  st?: string;
  /** Noyau, en championnat : la part du temps passée au-dessus de 7 m/s et de 5,5 m/s, et les kilomètres par joueur de champ. */
  fast?: number;
  high?: number;
  km?: number;
  /** Noyau : les minutes de jeu effectif, la vitesse moyenne (m/s) pendant le jeu, près du ballon (moins de 15 m) et loin, et la part du temps au-dessus de 5,5 m/s près et loin. */
  mins?: number;
  mean?: number;
  meanNear?: number;
  meanFar?: number;
  highNear?: number;
  highFar?: number;
  nearShare?: number;
  /** Noyau : les passes des deux équipes, celles qui arrivent, et les possessions (le ballon change d'équipe). */
  pa?: number;
  pok?: number;
  sp?: number;
}
/** Les allures du dernier match joué par le noyau. */
let paces: Pick<Row, 'fast' | 'high' | 'km' | 'mins' | 'mean' | 'meanNear' | 'meanFar' | 'highNear' | 'highFar' | 'nearShare' | 'pa' | 'pok' | 'sp'> | null = null;
/** Des réglages imposés aux deux équipes des affiches à écart voulu : « style=possession,formation=4-4-2 ». */
const forced = Object.fromEntries((argOf('forcer') ?? '').split(',').filter(Boolean).map((x) => x.split('='))) as { style?: Style; formation?: Tactic['formation'] };
type Over = { style?: Style; mentality?: Mentality };

// ---------- Jouer un match avec l'un ou l'autre moteur ----------

function play(seed: number, g: Game, pm: Map<number, Player>, home: { clubId: number; squad: Player[]; tactic: Tactic }, away: { clubId: number; squad: Player[]; tactic: Tactic }): [number, number, number, number] {
  if (engine === 'noyau') {
    const side = (t: typeof home) => {
      const on = autoLineup(t.squad, t.tactic.formation);
      return { on, formation: t.tactic.formation, tactic: t.tactic, bench: autoBench(t.squad, on) };
    };
    const w = createSpatial(seed, [side(home), side(away)], pm);
    // Seconde par seconde, pour relever la vitesse des joueurs de champ.
    let samples = 0, fast = 0, high = 0, metres = 0, near = 0, nearM = 0, nearHigh = 0, farHigh = 0;
    for (let t = 0; t < FULL_TIME && !w.finished; t++) {
      runSpatial(w, 1);
      for (const team of w.teams) for (const p of team.slice(1)) {
        if (p.off) continue;
        const v = Math.hypot(p.vx, p.vy);
        samples++;
        metres += v;
        if (v > 7) fast++;
        if (v > 5.5) high++;
        if (Math.hypot(p.x - w.ball.x, p.y - w.ball.y) < 15) {
          near++;
          nearM += v;
          if (v > 5.5) nearHigh++;
        } else if (v > 5.5) farHigh++;
      }
    }
    const far = Math.max(1, samples - near);
    paces = {
      fast: fast / samples, high: high / samples, km: metres / 20 / 1000, mins: samples / 20 / 60, mean: metres / samples,
      meanNear: nearM / Math.max(1, near), meanFar: (metres - nearM) / far, highNear: nearHigh / Math.max(1, near), highFar: farHigh / far, nearShare: near / samples,
      pa: w.stats.passes[0] + w.stats.passes[1], pok: w.stats.passesOk[0] + w.stats.passesOk[1], sp: w.stats.spells[0] + w.stats.spells[1],
    };
    return [w.score[0], w.score[1], w.stats.shots[0] + w.stats.shots[1], w.stats.onTarget[0] + w.stats.onTarget[1]];
  }
  const init = (t: typeof home): TeamInit => {
    const on = autoLineup(t.squad, t.tactic.formation);
    return { clubId: t.clubId, name: g.clubs[t.clubId].name, ai: true, tactic: t.tactic, on, bench: t.squad.filter((p) => !on.includes(p.id)).map((p) => p.id) };
  };
  const m = createMatch(seed, init(home), init(away));
  simulate(m, pm);
  return [m.teams[0].goals, m.teams[1].goals, m.teams[0].shots + m.teams[1].shots, m.teams[0].onTarget + m.teams[1].onTarget];
}

function measure(): Row[] {
  const rows: Row[] = [];
  // 1. Le championnat type : les dix clubs d'une division, avec leur tactique.
  if (only.includes('championnat')) {
    const g = pinReferenceLeague(createWorld(REFERENCE_SEED));
    const pm = playerMap(g);
    const n = engine === 'noyau' ? N * 2 : N * 5;
    for (let k = 0; k < n; k++) {
      const i = part * 1_000_000 + k;
      const a = (i * 7) % 10;
      const b = (i * 3 + 1) % 10;
      if (a === b) continue;
      const side = (clubId: number) => ({ clubId, squad: squadOf(g, clubId), tactic: { ...g.clubs[clubId].tactic, mentality: 'equilibre' as Mentality } });
      const [h, w, sh, on] = play(i + 1, g, pm, side(30 + a), side(30 + b));
      rows.push({ key: 'championnat', gf: h, ga: w, sh, on, ...(paces ?? {}), st: [g.clubs[30 + a].tactic.style, g.clubs[30 + b].tactic.style].sort().join(' / ') });
    }
  }
  // 2 et 3. L'écart de niveau dans le championnat type : les mêmes affiches, chaque club avec sa formation et son style,
  // mais les deux effectifs ramenés au même niveau, puis le favori relevé de `plus` points (la moitié en plus pour lui, la
  // moitié en moins pour l'autre). Le plus faible joue avec ses réglages, ou avec ceux qu'on essaie.
  {
    const g = pinReferenceLeague(createWorld(REFERENCE_SEED));
    const pm = playerMap(g);
    const clampNote = (v: number): number => Math.max(1, Math.min(99, v));
    const levels = Array.from({ length: 10 }, (_, k) => clubLevel(g, 30 + k));
    const mid = levels.reduce((s, x) => s + x, 0) / 10;
    const made = new Map<string, Player[]>();
    /** L'effectif d'un club, toutes ses notes décalées pour que son niveau soit le niveau moyen plus `plus`. */
    const squadAt = (k: number, plus: number): Player[] => {
      const key = `${k}:${plus}`;
      let squad = made.get(key);
      if (!squad) {
        const d = Math.round(mid + plus - levels[k]);
        const offset = 2_000_000 + made.size * 1000;
        squad = squadOf(g, 30 + k).map((p, n) => ({ ...p, id: offset + n, detailSeed: p.detailSeed ?? p.id, att: clampNote(p.att + d), def: clampNote(p.def + d), phy: clampNote(p.phy + d), men: clampNote(p.men + d) }));
        for (const p of squad) pm.set(p.id, p);
        made.set(key, squad);
      }
      return squad;
    };
    type Setting = 'aucun' | 'bloc bas' | 'bloc bas + contre' | 'style qui bat le sien';
    const run = (key: string, plus: number, setting: Setting, n: number, seedBase: number): void => {
      for (let k = 0; k < n; k++) {
        const i = part * 1_000_000 + k;
        const a = (i * 7) % 10;
        const b = (i * 3 + 1) % 10;
        if (a === b) continue;
        // Le favori : le club à domicile une série de dix affiches sur deux.
        const favHome = Math.floor(i / 10) % 2 === 0;
        const [fav, weak] = favHome ? [a, b] : [b, a];
        const favTactic: Tactic = { ...g.clubs[30 + fav].tactic, mentality: 'equilibre', ...forced };
        let weakTactic: Tactic = { ...g.clubs[30 + weak].tactic, mentality: 'equilibre', ...forced };
        if (setting === 'bloc bas') weakTactic = { ...weakTactic, mentality: 'defensif' };
        else if (setting === 'bloc bas + contre') weakTactic = { ...weakTactic, mentality: 'defensif', style: 'contre' };
        else if (setting === 'style qui bat le sien') weakTactic = { ...weakTactic, style: STYLES.find((st) => BEATS[st] === favTactic.style)! };
        const F = { clubId: 30 + fav, squad: squadAt(fav, plus / 2), tactic: favTactic };
        const Wk = { clubId: 30 + weak, squad: squadAt(weak, -plus / 2), tactic: weakTactic };
        const [h, w, sh, on] = play(seedBase + i, g, pm, favHome ? F : Wk, favHome ? Wk : F);
        rows.push({ key, gf: favHome ? h : w, ga: favHome ? w : h, sh, on });
      }
    };
    const leagueGaps = argOf('ecarts')?.split(',').map(Number) ?? (engine === 'noyau' ? [0, 6, 10, 16, 20] : [0, 4, 6, 10, 16, 20]);
    if (only.includes('ecarts')) leagueGaps.forEach((plus, k) => run(`ligue, écart ${plus}`, plus, 'aucun', N, 1_100_000 + k * 50_000));
    // Les réglages du plus faible : à dix points d'écart, ou aux écarts donnés (« --ecartsReglages 0,10 »).
    const settingGaps = argOf('ecartsReglages')?.split(',').map(Number) ?? [10];
    if (only.includes('reglages'))
      for (const plus of settingGaps)
        (['bloc bas', 'bloc bas + contre', 'style qui bat le sien'] as Setting[]).forEach((setting, k) => run(`ligue, écart ${plus}, ${setting}`, plus, setting, N, 1_500_000 + plus * 7_000 + k * 50_000));
  }
  // 4. Deux équipes jumelles (la mesure de la référence) : le favori relevé de `plus` points, autant à domicile qu'à l'extérieur.
  if (!only.includes('jumelles')) return rows;
  const world = createWorld(99);
  const pm = playerMap(world);
  const base = squadOf(world, 35);
  const clamp = (v: number): number => Math.max(1, Math.min(99, v));
  const twin = (offset: number, plus: number): Player[] => {
    const squad = base.map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id, att: clamp(p.att + plus), def: clamp(p.def + plus), phy: clamp(p.phy + plus), men: clamp(p.men + plus) }));
    for (const p of squad) pm.set(p.id, p);
    return squad;
  };
  const even = twin(910000, 0);
  const tacticOf = (clubId: number, over: Over): Tactic => ({ ...world.clubs[clubId].tactic, formation: '4-4-2', style: 'possession', mentality: 'equilibre', ...over });
  const duel = (key: string, plus: number, weak: Over, n: number, seedBase: number): void => {
    const strong = twin(920000 + plus * 100, plus);
    for (let k = 0; k < n; k++) {
      const i = part * 1_000_000 + k;
      const favHome = i % 2 === 0;
      const A = { clubId: 35, squad: strong, tactic: tacticOf(35, {}) };
      const B = { clubId: 36, squad: even, tactic: tacticOf(36, weak) };
      const [h, w, sh, on] = play(seedBase + i, world, pm, favHome ? A : B, favHome ? B : A);
      rows.push({ key, gf: favHome ? h : w, ga: favHome ? w : h, sh, on });
    }
  };
  const gaps = engine === 'noyau' ? [0, 5, 10] : [0, 3, 5, 8, 10, 15, 20];
  gaps.forEach((plus, k) => duel(`ecart+${plus}`, plus, {}, N, 300000 + k * 40000));
  const settings: [string, Over][] =
    engine === 'noyau'
      ? [['défensif · contre', { mentality: 'defensif', style: 'contre' }], ['équilibré · pressing', { style: 'pressing' }]]
      : [
          ['défensif · possession', { mentality: 'defensif' }], ['offensif · possession', { mentality: 'offensif' }],
          ['équilibré · contre', { style: 'contre' }], ['défensif · contre', { mentality: 'defensif', style: 'contre' }],
          ['équilibré · pressing', { style: 'pressing' }], ['défensif · pressing', { mentality: 'defensif', style: 'pressing' }], ['offensif · pressing', { mentality: 'offensif', style: 'pressing' }],
        ];
  for (const plus of engine === 'noyau' ? [10] : [5, 10])
    settings.forEach(([name, over], k) => duel(`faible+${plus} ${name}`, plus, over, N, 700000 + plus * 10000 + k * 40000));
  return rows;
}

// ---------- Les tableaux ----------

const pct = (x: number): string => `${(100 * x).toFixed(1).padStart(5)} %`;
function report(rows: Row[], title: string): void {
  console.log(`\n=== ${title} ===`);
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(r.key, [...(by.get(r.key) ?? []), r]);
  const league = by.get('championnat') ?? [];
  if (league.length > 0) {
    const n = league.length;
    const share = (f: (r: Row) => boolean): number => league.filter(f).length / n;
    console.log(`\nChampionnat type (${n} matchs ; « pour » = l'équipe à domicile)`);
    console.log(`  buts par match        ${(league.reduce((s, r) => s + r.gf + r.ga, 0) / n).toFixed(2)}`);
    console.log(`  tirs / cadrés         ${(league.reduce((s, r) => s + r.sh, 0) / n).toFixed(1)} / ${(league.reduce((s, r) => s + r.on, 0) / n).toFixed(1)}`);
    if (league[0].mean !== undefined) {
      const avg = (k: 'mins' | 'mean' | 'meanNear' | 'meanFar' | 'highNear' | 'highFar' | 'nearShare'): number => league.reduce((s, r) => s + (r[k] ?? 0), 0) / n;
      console.log(`  jeu effectif          ${avg('mins').toFixed(1)} min ; vitesse moyenne ${avg('mean').toFixed(2)} m/s (près du ballon ${avg('meanNear').toFixed(2)}, loin ${avg('meanFar').toFixed(2)}) ; au-dessus de 5,5 m/s : ${(100 * avg('highNear')).toFixed(1)} % près, ${(100 * avg('highFar')).toFixed(1)} % loin ; ${(100 * avg('nearShare')).toFixed(0)} % du temps près du ballon`);
    }
    if (league[0].pa !== undefined) {
      const sum = (k: 'pa' | 'pok' | 'sp'): number => league.reduce((s, r) => s + (r[k] ?? 0), 0);
      console.log(`  passes                ${(sum('pa') / n).toFixed(0)} par match, dont ${((100 * sum('pok')) / Math.max(1, sum('pa'))).toFixed(0)} % réussies ; ${(sum('sp') / n).toFixed(0)} possessions de ${(sum('pa') / Math.max(1, sum('sp'))).toFixed(1)} passes`);
    }
    if (league[0].km !== undefined) console.log(`  allures               ${(100 * league.reduce((s, r) => s + (r.fast ?? 0), 0) / n).toFixed(1)} % du temps au-dessus de 7 m/s, ${(100 * league.reduce((s, r) => s + (r.high ?? 0), 0) / n).toFixed(1)} % au-dessus de 5,5 m/s, ${(league.reduce((s, r) => s + (r.km ?? 0), 0) / n).toFixed(1)} km par joueur`);
    console.log(`  domicile / nul / ext. ${pct(share((r) => r.gf > r.ga))} ${pct(share((r) => r.gf === r.ga))} ${pct(share((r) => r.gf < r.ga))}`);
    console.log(`  0-0                   ${pct(share((r) => r.gf + r.ga === 0))}`);
    console.log(`  plus de 2,5 buts      ${pct(share((r) => r.gf + r.ga >= 3))}`);
    console.log(`  4 buts ou plus        ${pct(share((r) => r.gf + r.ga >= 4))}`);
    console.log(`  les deux marquent     ${pct(share((r) => r.gf > 0 && r.ga > 0))}`);
    console.log(`  écart de 3 buts ou +  ${pct(share((r) => Math.abs(r.gf - r.ga) >= 3))}`);
    console.log(`  une équipe à 4 buts + ${pct(share((r) => Math.max(r.gf, r.ga) >= 4))}`);
    const pairs = new Map<string, Row[]>();
    for (const r of league) pairs.set(r.st ?? '?', [...(pairs.get(r.st ?? '?') ?? []), r]);
    for (const [st, list] of [...pairs.entries()].sort()) console.log(`    ${st.padEnd(24)} ${String(list.length).padStart(5)} matchs  ${(list.reduce((s, r) => s + r.gf + r.ga, 0) / list.length).toFixed(2)} buts  ${(list.reduce((s, r) => s + r.sh, 0) / list.length).toFixed(1)} tirs`);
    const scores = new Map<string, number>();
    for (const r of league) scores.set(`${r.gf}-${r.ga}`, (scores.get(`${r.gf}-${r.ga}`) ?? 0) + 1);
    const top = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    console.log(`  scores les plus fréquents : ${top.map(([s, c]) => `${s} ${(100 * c / n).toFixed(1)} %`).join(' · ')}`);
  }
  console.log('\nLe favori contre le plus faible (« pour » = le favori)');
  console.log('  scénario                                 matchs   favori gagne    nul    faible gagne   points fav.  buts fav.  buts faible   tirs / cadrés');
  for (const [key, list] of by) {
    if (key === 'championnat') continue;
    const n = list.length;
    const w = list.filter((r) => r.gf > r.ga).length / n;
    const d = list.filter((r) => r.gf === r.ga).length / n;
    const gf = list.reduce((s, r) => s + r.gf, 0) / n;
    const ga = list.reduce((s, r) => s + r.ga, 0) / n;
    console.log(`  ${key.padEnd(40)} ${String(n).padStart(6)}   ${pct(w)}      ${pct(d)}   ${pct(1 - w - d)}       ${(3 * w + d).toFixed(2)}        ${gf.toFixed(2)}      ${ga.toFixed(2)}        ${(list.reduce((s, r) => s + r.sh, 0) / n).toFixed(1)} / ${(list.reduce((s, r) => s + r.on, 0) / n).toFixed(1)}`);
  }
}

// ---------- L'écart de niveau réel entre les clubs d'un même monde ----------
function spread(): void {
  console.log('\nLes niveaux des clubs (monde 4242) : du plus faible au plus fort de chaque division');
  const g = createWorld(REFERENCE_SEED);
  for (let d = 0; d < DIVISIONS; d++) {
    const levels = g.clubs.filter((c) => c.division === d).map((c) => clubLevel(g, c.id)).sort((a, b) => a - b);
    console.log(`  Division ${d + 1} : ${levels.map((x) => x.toFixed(0)).join(' ')}   (écart ${(levels[levels.length - 1] - levels[0]).toFixed(1)})`);
  }
}

const files = argOf('lire');
if (files) {
  const rows = files.split(',').flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith('R ')).map((l) => JSON.parse(l.slice(2)) as Row));
  report(rows, 'Noyau spatial (le match que tu joues)');
} else if (engine === 'noyau') {
  for (const r of measure()) process.stdout.write(`R ${JSON.stringify(r)}\n`);
} else {
  spread();
  report(measure(), 'Moteur par temps forts (les autres matchs)');
}
