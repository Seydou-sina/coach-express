// Outil d'équilibrage : simule plus de 10 000 matchs et compare avec le vrai football.
// Lancer avec : npm run balance

import { completeRound, endSeason } from '../src/core/game';
import { playerMap, squadOf, standings } from '../src/core/league';
import { createMatch, simulate, type TeamInit } from '../src/core/match';
import { autoLineup, FORMATION_IDS, MENTALITIES, ovr, STYLES } from '../src/core/ratings';
import type { Game, Mentality, Style, FormationId } from '../src/core/types';
import { createWorld, DIVISIONS, ROUNDS } from '../src/core/world';

const pct = (x: number): string => (100 * x).toFixed(1).padStart(5) + ' %';
const num = (x: number, d = 2): string => x.toFixed(d);

// ---------- 1. Saisons complètes ----------
const WORLDS = 8;
const SEASONS = 4;
let matches = 0, goals = 0, shots = 0, onTarget = 0, homeW = 0, draws = 0, awayW = 0;
let cards = 0, reds = 0, injuries = 0;
let champPts = 0, lastPts = 0, tables = 0;
const scoreCount = new Map<string, number>();

for (let w = 0; w < WORLDS; w++) {
  const g = createWorld(1000 + w * 17);
  for (let s = 0; s < SEASONS; s++) {
    while (g.round < ROUNDS) completeRound(g);
    for (let d = 0; d < DIVISIONS; d++) {
      for (const f of g.fixtures[d]) {
        matches++;
        goals += f.hg! + f.ag!;
        if (f.hg! > f.ag!) homeW++;
        else if (f.hg! < f.ag!) awayW++;
        else draws++;
        const key = `${f.hg}-${f.ag}`;
        scoreCount.set(key, (scoreCount.get(key) ?? 0) + 1);
      }
      const t = standings(g, d);
      champPts += t[0].pts;
      lastPts += t[t.length - 1].pts;
      tables++;
    }
    endSeason(g);
  }
}

// Tirs : on rejoue un échantillon de matchs pour compter les tirs.
{
  const g = createWorld(4242);
  const pm = playerMap(g);
  let n = 0;
  for (let i = 0; i < 2000; i++) {
    const a = (i * 7) % 10, b = (i * 3 + 1) % 10;
    if (a === b) continue;
    const r = simulate(createMatch(i + 1, team(g, 30 + a), team(g, 30 + b)), pm);
    shots += r.shots[0] + r.shots[1];
    onTarget += r.onTarget[0] + r.onTarget[1];
    cards += (r.yellows?.length ?? 0) + (r.reds?.length ?? 0);
    reds += r.reds?.length ?? 0;
    injuries += r.injuries?.length ?? 0;
    n++;
  }
  shots /= n;
  onTarget /= n;
  cards /= n;
  reds /= n;
  injuries /= n;
}

function team(g: Game, clubId: number, over?: { formation?: FormationId; style?: Style; mentality?: Mentality }): TeamInit {
  const club = g.clubs[clubId];
  const tactic = { ...club.tactic, mentality: 'equilibre' as Mentality, ...over };
  const squad = squadOf(g, clubId);
  const on = autoLineup(squad, tactic.formation);
  const set = new Set(on);
  return { clubId, name: club.name, ai: true, tactic, on, bench: squad.filter((p) => !set.has(p.id)).map((p) => p.id) };
}

console.log(`\n=== ${matches} matchs de championnat (${WORLDS} mondes x ${SEASONS} saisons) ===`);
console.log(`Buts par match        ${num(goals / matches)}      cible ~2,7`);
console.log(`Tirs par match        ${num(shots, 1)}      cible ~25`);
console.log(`Tirs cadrés par match ${num(onTarget, 1)}       cible ~9`);
console.log(`Cartons par match     ${num(cards, 1)}       cible ~4 (dont ${num(reds)} rouge)`);
console.log(`Blessures par match   ${num(injuries)}`);
console.log(`Victoires à domicile  ${pct(homeW / matches)}   cible ~45 %`);
console.log(`Matchs nuls           ${pct(draws / matches)}   cible ~25 %`);
console.log(`Victoires extérieur   ${pct(awayW / matches)}   cible ~30 %`);
console.log(`Points du champion    ${num(champPts / tables, 1)} sur ${ROUNDS} matchs (${num(champPts / tables / ROUNDS)} par match, cible ~2,2)`);
console.log(`Points du dernier     ${num(lastPts / tables, 1)} (${num(lastPts / tables / ROUNDS)} par match, cible ~0,7)`);
const top = [...scoreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
console.log(`Scores les plus fréquents : ${top.map(([k, v]) => `${k} (${pct(v / matches).trim()})`).join(', ')}`);

// ---------- 2. Duels entre tactiques, à effectif identique ----------
// La même équipe joue contre elle-même : seul le choix tactique diffère.
function duel(overA: Parameters<typeof team>[2], overB: Parameters<typeof team>[2], n = 1500): { pts: number; gf: number; ga: number } {
  const g = createWorld(99);
  const pm = playerMap(g);
  // Deux clubs de même niveau : on copie l'effectif du club 35 dans le club 36.
  const clone = squadOf(g, 35).map((p, i) => ({ ...p, id: 900000 + i, clubId: 36 }));
  g.players = g.players.filter((p) => p.clubId !== 36).concat(clone);
  for (const p of clone) pm.set(p.id, p);
  let pts = 0, gf = 0, ga = 0;
  for (let i = 0; i < n; i++) {
    // Une fois à domicile, une fois à l'extérieur, pour neutraliser l'avantage du terrain.
    const aHome = i % 2 === 0;
    const A = team(g, 35, overA), B = team(g, 36, overB);
    const r = simulate(createMatch(7000 + i, aHome ? A : B, aHome ? B : A), pm);
    const a = aHome ? r.hg : r.ag, b = aHome ? r.ag : r.hg;
    gf += a; ga += b;
    pts += a > b ? 3 : a === b ? 1 : 0;
  }
  return { pts: pts / n, gf: gf / n, ga: ga / n };
}

console.log('\n=== Formations : points par match de la ligne contre la colonne (égalité parfaite = ~1,37) ===');
console.log('        ' + FORMATION_IDS.map((f) => f.padStart(7)).join(''));
for (const a of FORMATION_IDS) {
  const row = FORMATION_IDS.map((b) => num(duel({ formation: a, style: 'possession' }, { formation: b, style: 'possession' }, 800).pts).padStart(7));
  console.log(a.padEnd(8) + row.join(''));
}

console.log('\n=== Styles : points par match de la ligne contre la colonne ===');
console.log('            ' + STYLES.map((s) => s.padStart(11)).join(''));
for (const a of STYLES) {
  const row = STYLES.map((b) => num(duel({ formation: '4-4-2', style: a }, { formation: '4-4-2', style: b }, 800).pts).padStart(11));
  console.log(a.padEnd(12) + row.join(''));
}

console.log('\n=== Mentalités contre « équilibré » : points, buts pour, buts contre ===');
for (const m of MENTALITIES) {
  const d = duel({ formation: '4-4-2', style: 'possession', mentality: m }, { formation: '4-4-2', style: 'possession' });
  console.log(`${m.padEnd(10)} ${num(d.pts)} pts   ${num(d.gf)} pour   ${num(d.ga)} contre`);
}

// ---------- 3. Stabilité sur 12 saisons ----------
console.log('\n=== Niveau moyen des joueurs par division, saison après saison ===');
{
  const g = createWorld(31337);
  for (let s = 1; s <= 12; s++) {
    if (s === 1 || s % 3 === 0) {
      const avg = Array.from({ length: DIVISIONS }, (_, d) => {
        const ps = g.players.filter((p) => g.clubs[p.clubId].division === d);
        return ps.reduce((x, p) => x + ovr(p), 0) / ps.length;
      });
      const age = g.players.reduce((x, p) => x + p.age, 0) / g.players.length;
      console.log(`Saison ${String(s).padStart(2)} : ${avg.map((a) => num(a, 1)).join('  ')}   âge moyen ${num(age, 1)}`);
    }
    while (g.round < ROUNDS) completeRound(g);
    endSeason(g);
  }
}
