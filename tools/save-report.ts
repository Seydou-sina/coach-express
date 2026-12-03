// Résume une partie exportée depuis le jeu.
// Usage : npm run save              (le fichier le plus récent du dossier sauvegardes/)
//         npm run save -- chemin.json

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cupStatus } from '../src/core/cup';
import { euroStatus } from '../src/core/euro';
import { objectiveStatus } from '../src/core/objectives';
import { upkeep } from '../src/core/economy';
import { fmtMoney, valueOf, wageBill } from '../src/core/values';
import { form, squadOf, standings } from '../src/core/league';
import { BADGES } from '../src/core/hooks';
import { MENTALITY_LABEL, ovr, stars, STYLE_LABEL } from '../src/core/ratings';
import { readSaveFile, SaveError } from '../src/core/saveFile';
import { ROLE_LABEL } from '../src/core/staff';
import { DIV_NAMES, ROUNDS } from '../src/core/world';

function pickFile(): string {
  const arg = process.argv[2];
  if (arg) return resolve(arg);
  const dir = resolve('sauvegardes');
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ path: join(dir, f), time: statSync(join(dir, f)).mtimeMs }))
    .sort((a, b) => b.time - a.time);
  if (files.length === 0) {
    console.error("Aucun fichier .json dans le dossier sauvegardes/. Exporte ta partie depuis l'onglet Gestion du jeu et dépose le fichier ici.");
    process.exit(1);
  }
  return files[0].path;
}

const file = pickFile();
let save: ReturnType<typeof readSaveFile>;
try {
  save = readSaveFile(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(e instanceof SaveError ? e.message : `Lecture impossible : ${(e as Error).message}`);
  process.exit(1);
}

const g = save.game;
const out = (s = ''): void => console.log(s);
out(`Fichier : ${file}${save.version < 4 ? ` (ancienne version ${save.version}, mise à niveau)` : ''}`);
if (g.userClubId < 0) {
  out('Carrière créée, mais aucun club choisi.');
  process.exit(0);
}

const me = g.userClubId;
const club = g.clubs[me];
const div = club.division;
const table = standings(g, div);
const pos = table.findIndex((r) => r.clubId === me) + 1;
const row = table[pos - 1];
const squad = squadOf(g, me).sort((a, b) => ovr(b) - ovr(a));
const avg = squad.reduce((s, p) => s + ovr(p), 0) / squad.length;

out(`\n=== ${club.name} · saison ${g.season} · ${DIV_NAMES[div]} · journée ${Math.min(g.round + 1, ROUNDS)}/${ROUNDS} ===`);
out(`Classement : ${pos}e, ${row.pts} pts (${row.w} V, ${row.d} N, ${row.l} D, ${row.gf} buts pour, ${row.ga} contre)`);
out(`Forme : ${form(g, me).join(' ') || '—'}`);
out(`Tactique : ${club.tactic.formation} · ${STYLE_LABEL[club.tactic.style]} · ${MENTALITY_LABEL[club.tactic.mentality]}`);
out(`Coupe : ${cupStatus(g)}`);
out(`Coupe d'Europe : ${euroStatus(g)}`);
for (const o of g.objectives) {
  const st = objectiveStatus(g, o);
  out(`Objectif ${st.state === 'ok' ? 'atteint' : st.state === 'ko' ? 'manqué' : 'en cours'} : ${o.text} (${st.progress}, prime ${fmtMoney(o.reward)})`);
}

out(`\nCaisse : ${fmtMoney(g.cash)} · salaires ${fmtMoney(wageBill(g))} et bâtiments/staff ${fmtMoney(upkeep(g))} par journée`);
out(`Supporters : ${g.fans}/100 · rival : ${g.rivalId >= 0 ? g.clubs[g.rivalId].name : 'aucun'}`);
out(`Bâtiments : stade ${g.buildings.stade}, entraînement ${g.buildings.entrainement}, formation ${g.buildings.formation}, médical ${g.buildings.medical ?? 1}`);
out(`Staff : ${g.staff.members.map((m) => `${ROLE_LABEL[m.role].toLowerCase()} ${m.skill}`).join(', ') || 'personne'}`);

out(`\nEffectif : ${squad.length} joueurs, niveau moyen ${avg.toFixed(1)}`);
for (const p of squad) {
  const pot = p.hidden === undefined ? '★'.repeat(stars(p.pot)) : '? (caché)';
  out(
    `  ${p.pos} ${`${p.first} ${p.last}`.padEnd(24)} ${String(p.age).padStart(2)} ans  niv ${String(ovr(p)).padStart(2)}  pot ${pot.padEnd(9)}` +
      `  ${String(p.apps).padStart(2)} m  ${String(p.goals).padStart(2)} b  ${fmtMoney(valueOf(p))}${p.fire ? '  EN FEU' : ''}`,
  );
}

out(`\n${DIV_NAMES[div]} :`);
table.forEach((r, i) => {
  const diff = r.gf - r.ga;
  out(`  ${String(i + 1).padStart(2)}. ${g.clubs[r.clubId].name.padEnd(26)} ${String(r.pts).padStart(2)} pts  ${diff >= 0 ? '+' : ''}${diff}${r.clubId === me ? '   <- toi' : ''}`);
});

const rec = g.records;
out(`\nRecords : ${rec.wins} victoires en ${rec.played} matchs, série record ${rec.bestStreak}, invaincu ${rec.bestUnbeaten}${rec.bigWin ? `, plus large victoire ${rec.bigWin.text}` : ''}`);
out(`Trophées (${g.badges.length}/${BADGES.length}) : ${g.badges.map((id) => BADGES.find((b) => b.id === id)?.title ?? id).join(', ') || 'aucun'}`);
if (g.history.length) {
  out(`Saisons passées : ${g.history.map((h) => `S${h.season} ${DIV_NAMES[h.division]} ${h.position}e (${h.outcome})`).join(' · ')}`);
}
const waiting = [g.rewards ? 'une carte de récompense' : '', g.story ? `l'histoire « ${g.story.title} »` : '', g.offer ? 'une offre' : ''].filter(Boolean);
if (waiting.length) out(`En attente : ${waiting.join(', ')}`);
