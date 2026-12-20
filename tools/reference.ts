// La référence du moteur de match : sa « signature » chiffrée, gardée dans tools/reference.json.
// Tout nouveau moteur (le noyau spatial à venir) devra retrouver ces chiffres, à la tolérance près, avant de remplacer
// l'actuel : l'économie et la progression du jeu sont réglées dessus.
//
//   npm run reference              mesure le moteur et le compare à la référence (code de sortie 1 s'il s'en écarte)
//   npm run reference -- --write   mesure le moteur et enregistre la référence
//
// Les graines sont fixes : le même moteur redonne exactement les mêmes chiffres.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { playerMap, squadOf } from '../src/core/league';
import { createMatch, simulate, type MatchState, type PlayerMap, type TeamInit } from '../src/core/match';
import { autoLineup, MENTALITIES, STYLES } from '../src/core/ratings';
import type { Game, Mentality, Player, Style } from '../src/core/types';
import { createWorld } from '../src/core/world';
import { pinReferenceLeague, REFERENCE_SEED } from './league';

/** Un moteur de match, vu d'ici : deux équipes et une graine en entrée, un match joué en sortie. */
type Engine = (seed: number, home: TeamInit, away: TeamInit, pm: PlayerMap) => MatchState;
const ENGINES: Record<string, Engine> = {
  /** Le moteur actuel : minute par minute, une occasion à la fois, sans position des joueurs. */
  'temps-forts': (seed, home, away, pm) => {
    const m = createMatch(seed, home, away);
    simulate(m, pm);
    return m;
  },
};
const engineName = process.env.ENGINE ?? 'temps-forts';
const play = ENGINES[engineName];
if (!play) throw new Error(`Moteur inconnu : ${engineName} (connus : ${Object.keys(ENGINES).join(', ')})`);

interface Metric {
  label: string;
  value: number;
  /** Écart toléré, dans l'unité de la valeur. */
  tol: number;
}
const metrics: Record<string, Metric> = {};
const set = (key: string, label: string, value: number, tol: number): void => {
  metrics[key] = { label, value: Math.round(value * 1000) / 1000, tol };
};
let played = 0;
const started = Date.now();

const clampStat = (v: number): number => Math.max(1, Math.min(99, v));
/** Une équipe prête à jouer, tirée d'un effectif. */
function teamOf(clubId: number, squad: Player[], over: { style?: Style; mentality?: Mentality }, g: Game): TeamInit {
  const club = g.clubs[clubId];
  const tactic = { ...club.tactic, formation: '4-4-2' as const, style: 'possession' as Style, mentality: 'equilibre' as Mentality, ...over };
  const on = autoLineup(squad, tactic.formation);
  const taken = new Set(on);
  return { clubId, name: club.name, ai: true, tactic, on, bench: squad.filter((p) => !taken.has(p.id)).map((p) => p.id) };
}

// ---------- 1. Un championnat type : les dix clubs d'une même division ----------
{
  const g = pinReferenceLeague(createWorld(REFERENCE_SEED));
  const pm = playerMap(g);
  const N = 3000;
  let n = 0, goals = 0, shots = 0, onTarget = 0, xg = 0, yellows = 0, reds = 0, injuries = 0, home = 0, draw = 0, nilNil = 0, four = 0, poss = 0;
  const quarters = [0, 0, 0, 0, 0, 0];
  const plays = new Map<string, number>();
  for (let i = 0; i < N; i++) {
    const a = (i * 7) % 10;
    const b = (i * 3 + 1) % 10;
    if (a === b) continue;
    const squadA = squadOf(g, 30 + a);
    const squadB = squadOf(g, 30 + b);
    const tA = { ...teamOf(30 + a, squadA, {}, g), tactic: { ...g.clubs[30 + a].tactic, mentality: 'equilibre' as Mentality } };
    const tB = { ...teamOf(30 + b, squadB, {}, g), tactic: { ...g.clubs[30 + b].tactic, mentality: 'equilibre' as Mentality } };
    tA.on = autoLineup(squadA, tA.tactic.formation);
    tB.on = autoLineup(squadB, tB.tactic.formation);
    tA.bench = squadA.filter((p) => !tA.on.includes(p.id)).map((p) => p.id);
    tB.bench = squadB.filter((p) => !tB.on.includes(p.id)).map((p) => p.id);
    const m = play(i + 1, tA, tB, pm);
    const [h, w] = m.teams;
    n++;
    goals += h.goals + w.goals;
    shots += h.shots + w.shots;
    onTarget += h.onTarget + w.onTarget;
    poss += m.poss / Math.max(1, m.minute);
    if (h.goals > w.goals) home++;
    else if (h.goals === w.goals) draw++;
    if (h.goals + w.goals === 0) nilNil++;
    if (h.goals + w.goals >= 4) four++;
    for (const e of m.events) {
      if (e.xg !== undefined) xg += e.xg;
      if (e.type === 'yellow') yellows++;
      else if (e.type === 'red') reds++;
      else if (e.type === 'injury') injuries++;
      else if (e.type === 'goal') {
        quarters[Math.min(5, Math.floor((e.minute - 1) / 15))]++;
        plays.set(e.play ?? 'autre', (plays.get(e.play ?? 'autre') ?? 0) + 1);
      }
    }
  }
  played += n;
  set('buts', 'Buts par match', goals / n, 0.15);
  set('tirs', 'Tirs par match', shots / n, 2);
  set('tirsCadres', 'Tirs cadrés par match', onTarget / n, 1);
  set('xg', 'Buts attendus par match', xg / n, 0.2);
  set('jaunes', 'Cartons jaunes par match', yellows / n, 0.5);
  set('rouges', 'Cartons rouges par match', reds / n, 0.06);
  set('blessures', 'Blessures par match', injuries / n, 0.12);
  set('domicile', 'Victoires à domicile (part)', home / n, 0.03);
  set('nuls', 'Matchs nuls (part)', draw / n, 0.03);
  set('exterieur', "Victoires à l'extérieur (part)", (n - home - draw) / n, 0.03);
  set('zeroZero', 'Matchs sans but (part)', nilNil / n, 0.02);
  set('quatreButs', 'Matchs à 4 buts ou plus (part)', four / n, 0.04);
  set('possessionDomicile', "Part du jeu de l'équipe à domicile", poss / n, 0.03);
  quarters.forEach((q, i) => set(`butsQuart${i + 1}`, `Buts entre la ${i * 15 + 1}e et la ${i * 15 + 15}e minute (part)`, q / goals, 0.03));
  for (const [name, count] of [...plays.entries()].sort()) set(`buts_${name}`, `Buts sur « ${name} » (part)`, count / goals, 0.04);
}

// ---------- 2. Deux équipes jumelles : seul ce qu'on fait varier les sépare ----------
const world = createWorld(99);
const pmTwin = playerMap(world);
const base = squadOf(world, 35);
/** Une copie de l'effectif de référence, avec toutes ses notes relevées de `plus` points. */
function twin(offset: number, plus: number): Player[] {
  const squad = base.map((p, i) => ({
    ...p, id: offset + i, detailSeed: p.detailSeed ?? p.id, att: clampStat(p.att + plus), def: clampStat(p.def + plus), phy: clampStat(p.phy + plus), men: clampStat(p.men + plus),
  }));
  for (const p of squad) pmTwin.set(p.id, p);
  return squad;
}
/** L'équipe A contre l'équipe B, autant de fois à domicile qu'à l'extérieur. Renvoie les chiffres de A. */
function duel(
  squadA: Player[], squadB: Player[], overA: { style?: Style; mentality?: Mentality }, overB: { style?: Style; mentality?: Mentality }, n: number, seed: number,
): { pts: number; gf: number; ga: number; homePts: number } {
  let pts = 0, gf = 0, ga = 0, homePts = 0;
  for (let i = 0; i < n; i++) {
    const aHome = i % 2 === 0;
    const A = teamOf(35, squadA, overA, world);
    const B = teamOf(36, squadB, overB, world);
    const m = play(seed + i, aHome ? A : B, aHome ? B : A, pmTwin);
    const a = m.teams[aHome ? 0 : 1].goals;
    const b = m.teams[aHome ? 1 : 0].goals;
    gf += a;
    ga += b;
    pts += a > b ? 3 : a === b ? 1 : 0;
    const h = m.teams[0].goals, w = m.teams[1].goals;
    homePts += h > w ? 3 : h === w ? 1 : 0;
  }
  played += n;
  return { pts: pts / n, gf: gf / n, ga: ga / n, homePts: homePts / n };
}

// L'effet du niveau : c'est lui qui fait la valeur d'un recrutement ou d'une progression.
const even = twin(910000, 0);
for (const plus of [0, 5, 10, 20]) {
  const d = duel(twin(920000 + plus * 100, plus), even, {}, {}, 1200, 50000 + plus * 2000);
  set(`niveau+${plus}_points`, `Points par match avec ${plus} points de niveau en plus`, d.pts, 0.1);
  set(`niveau+${plus}_buts`, `Buts marqués par match avec ${plus} points de niveau en plus`, d.gf, 0.12);
  if (plus === 0) set('avantageDomicile', 'Points par match à domicile, à forces égales', d.homePts, 0.1);
}

// Les neuf duels de styles : aucun style n'en bat un autre (il n'y a plus de pierre-feuille-ciseaux).
for (const a of STYLES) {
  for (const b of STYLES) {
    const d = duel(even, twin(930000, 0), { style: a }, { style: b }, 600, 70000 + STYLES.indexOf(a) * 5000 + STYLES.indexOf(b) * 1000);
    set(`style_${a}_contre_${b}`, `Points par match : ${a} contre ${b}`, d.pts, 0.12);
  }
}

// Les états d'esprit : plus de buts des deux côtés en attaquant, moins en défendant.
for (const mentality of MENTALITIES) {
  const d = duel(even, twin(940000, 0), { mentality }, {}, 1000, 90000 + MENTALITIES.indexOf(mentality) * 3000);
  set(`esprit_${mentality}_points`, `Points par match : ${mentality} contre équilibré`, d.pts, 0.1);
  set(`esprit_${mentality}_pour`, `Buts marqués : ${mentality} contre équilibré`, d.gf, 0.12);
  set(`esprit_${mentality}_contre`, `Buts encaissés : ${mentality} contre équilibré`, d.ga, 0.12);
}

// ---------- Résultat ----------
const seconds = (Date.now() - started) / 1000;
const FILE = new URL('./reference.json', import.meta.url);
const fmt = (v: number): string => v.toFixed(3).padStart(8);
console.log(`\nMoteur « ${engineName} » : ${played} matchs en ${seconds.toFixed(1)} s (${((seconds * 1000) / played).toFixed(2)} ms par match)\n`);

if (process.argv.includes('--write')) {
  writeFileSync(FILE, JSON.stringify({ format: 'coach-express-reference', version: 1, engine: engineName, matches: played, metrics }, null, 1) + '\n');
  for (const m of Object.values(metrics)) console.log(`${fmt(m.value)}  ± ${String(m.tol).padEnd(5)} ${m.label}`);
  console.log(`\nRéférence enregistrée dans tools/reference.json (${Object.keys(metrics).length} mesures).`);
} else if (!existsSync(FILE)) {
  console.log("Pas encore de référence : lance « npm run reference -- --write » pour l'enregistrer.");
  process.exitCode = 1;
} else {
  const ref = JSON.parse(readFileSync(FILE, 'utf8')) as { engine: string; metrics: Record<string, Metric> };
  let off = 0;
  console.log(`  mesuré  référence   écart  toléré`);
  for (const [key, r] of Object.entries(ref.metrics)) {
    const now = metrics[key];
    const gap = now ? now.value - r.value : NaN;
    const ok = now !== undefined && Math.abs(gap) <= r.tol + 1e-9;
    if (!ok) off++;
    console.log(`${now ? fmt(now.value) : '       ?'}  ${fmt(r.value)} ${Number.isNaN(gap) ? '       ?' : (gap >= 0 ? '+' : '') + gap.toFixed(3).padStart(7)}  ${String(r.tol).padEnd(6)} ${ok ? ' ' : '✗'} ${r.label}`);
  }
  const extra = Object.keys(metrics).filter((k) => !(k in ref.metrics));
  if (extra.length > 0) console.log(`\nMesures absentes de la référence : ${extra.join(', ')}`);
  console.log(off === 0 ? `\nLe moteur « ${engineName} » tient la référence (« ${ref.engine} ») sur ses ${Object.keys(ref.metrics).length} mesures.` : `\n${off} mesure(s) hors tolérance.`);
  if (off > 0) process.exitCode = 1;
}
