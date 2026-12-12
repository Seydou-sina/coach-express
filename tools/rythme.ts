// Le rythme du jeu dans le noyau spatial : combien de temps un joueur garde le ballon avant de le rejouer, combien de
// temps le ballon voyage, et à quelle allure courent les joueurs selon ce qu'ils font.
//
//   npm run rythme                        8 matchs du championnat type
//   npm run rythme -- --n 16 --set tempo=2
//
// Les repères du football réel : environ 900 passes par match pour 55 à 60 minutes de jeu effectif, soit une passe
// toutes les 3,8 secondes ; un joueur garde le ballon 2 secondes en moyenne (une touche sous la pression, trois ou
// quatre quand il a du temps) ; un joueur de champ court à 2,4 m/s en moyenne pendant le jeu.

import { playerMap, squadOf } from '../src/core/league';
import { autoBench, autoLineup } from '../src/core/ratings';
import { pressureOn } from '../src/core/spatial/kicks';
import { FULL_TIME } from '../src/core/spatial/rules';
import { stepSpatial } from '../src/core/spatial/step';
import { TUNE } from '../src/core/spatial/tune';
import { createSpatial, type Ref } from '../src/core/spatial/world';
import type { Mentality } from '../src/core/types';
import { createWorld } from '../src/core/world';
import { pinReferenceLeague, REFERENCE_SEED } from './league';

const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const N = Number(argOf('n') ?? 8);
for (const pair of (argOf('set') ?? '').split(',').filter(Boolean)) {
  const [key, value] = pair.split('=');
  if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key}`);
  (TUNE as Record<string, number>)[key] = Number(value);
}

const g = pinReferenceLeague(createWorld(REFERENCE_SEED));
const pm = playerMap(g);
const DT = 0.02;

/** Les temps de balle (secondes), selon que le joueur était pressé (un adversaire à moins de 2,5 m) au moment de rejouer. */
const heldFree: number[] = [];
const heldPressed: number[] = [];
/** Ce que le porteur fait du ballon. */
const ends = { passe: 0, tir: 0, perdu: 0, autre: 0 };
let live = 0, owned = 0, flight = 0, loose = 0, restart = 0, passes = 0, goals = 0, shots = 0;
/** L'allure des joueurs de champ selon leur tâche : avec le ballon, dans l'équipe qui l'a, dans celle qui défend, ballon libre ou arrêté. */
const pace = { porteur: [0, 0, 0], attaque: [0, 0, 0], defense: [0, 0, 0], libre: [0, 0, 0], arret: [0, 0, 0] };

for (let k = 0; k < N; k++) {
  const a = (k * 7) % 10;
  const b = (k * 3 + 1) % 10;
  const side = (clubId: number) => {
    const tactic = { ...g.clubs[clubId].tactic, mentality: 'equilibre' as Mentality };
    const squad = squadOf(g, clubId);
    const on = autoLineup(squad, tactic.formation);
    return { on, formation: tactic.formation, tactic, bench: autoBench(squad, on) };
  };
  const w = createSpatial(k + 1, [side(30 + a), side(30 + b)], pm);
  let prev: Ref | null = null;
  let prevHeld = 0;
  let prevPress = 9;
  while (w.tick < FULL_TIME / DT && !w.finished) {
    const before = w.tick;
    stepSpatial(w);
    if (w.tick - before !== 1) continue;
    live += DT;
    const owner = w.owner;
    if (w.restart) restart += DT;
    else if (owner) owned += DT;
    else if (w.kick) flight += DT;
    else loose += DT;
    // Le porteur vient de lâcher le ballon : ce qu'il en a fait, et combien de temps il l'a gardé.
    if (prev && (!owner || owner.s !== prev.s || owner.i !== prev.i)) {
      const kick = w.kick;
      if (!owner && kick && kick.from.s === prev.s && kick.from.i === prev.i) {
        if (kick.shot) ends.tir++;
        else {
          ends.passe++;
          (prevPress < 2.5 ? heldPressed : heldFree).push(prevHeld);
        }
      } else if (owner && owner.s !== prev.s) ends.perdu++;
      else if (!owner && !w.restart) ends.perdu++;
      else ends.autre++;
    }
    prev = owner && !w.restart ? { s: owner.s, i: owner.i } : null;
    if (owner) {
      prevHeld = w.held;
      prevPress = pressureOn(w, owner);
    }
    if (w.tick % 10 === 0) {
      for (const s of [0, 1] as const) {
        w.teams[s].forEach((p, i) => {
          if (i === 0 || p.off) return;
          const v = Math.hypot(p.vx, p.vy);
          const key = w.restart ? 'arret' : !owner ? 'libre' : owner.s === s ? (owner.i === i ? 'porteur' : 'attaque') : 'defense';
          pace[key][0] += v;
          pace[key][1]++;
          if (v > 5.5) pace[key][2]++;
        });
      }
    }
  }
  passes += w.stats.passes[0] + w.stats.passes[1];
  shots += w.stats.shots[0] + w.stats.shots[1];
  goals += w.score[0] + w.score[1];
}

const mean = (list: number[]): number => list.reduce((s, x) => s + x, 0) / Math.max(1, list.length);
const quant = (list: number[], q: number): number => [...list].sort((x, y) => x - y)[Math.floor(q * (list.length - 1))] ?? 0;
const per = (x: number): string => (x / N).toFixed(0);
console.log(`\n${N} matchs : ${(goals / N).toFixed(2)} buts, ${(shots / N).toFixed(1)} tirs, ${per(passes)} passes, ${(live / N / 60).toFixed(1)} min de jeu effectif, une passe toutes les ${(live / Math.max(1, passes)).toFixed(2)} s`);
console.log(`Le temps de jeu : ballon dans les pieds ${((100 * owned) / live).toFixed(0)} %, en vol après un coup de pied ${((100 * flight) / live).toFixed(0)} %, libre ${((100 * loose) / live).toFixed(0)} %, remise en jeu attendue ${((100 * restart) / live).toFixed(0)} %`);
console.log(`Ce que devient le ballon, par match : ${per(ends.passe)} passes, ${per(ends.tir)} tirs, ${per(ends.perdu)} ballons perdus dans les pieds, ${per(ends.autre)} autres`);
const all = [...heldFree, ...heldPressed];
console.log(`Le temps de balle avant une passe : ${mean(all).toFixed(2)} s en moyenne (médiane ${quant(all, 0.5).toFixed(2)}, neuf sur dix sous ${quant(all, 0.9).toFixed(2)})`);
console.log(`  libre de ses mouvements (${((100 * heldFree.length) / Math.max(1, all.length)).toFixed(0)} % des passes) : ${mean(heldFree).toFixed(2)} s ; pressé : ${mean(heldPressed).toFixed(2)} s`);
console.log(`Le vol du ballon : ${(flight / Math.max(1, passes + shots)).toFixed(2)} s par coup de pied`);
const samples = Object.values(pace).reduce((s, x) => s + x[1], 0);
const paceOf = (key: keyof typeof pace): string => `${(pace[key][0] / Math.max(1, pace[key][1])).toFixed(2)} m/s (${((100 * pace[key][1]) / samples).toFixed(0)} % du temps, ${((100 * pace[key][2]) / Math.max(1, pace[key][1])).toFixed(0)} % au-dessus de 5,5 m/s)`;
console.log(`La vitesse moyenne en jeu : ${(Object.values(pace).reduce((s, x) => s + x[0], 0) / samples).toFixed(2)} m/s, dont ${((100 * Object.values(pace).reduce((s, x) => s + x[2], 0)) / samples).toFixed(1)} % du temps au-dessus de 5,5 m/s`);
console.log(`L'allure des joueurs de champ : porteur ${paceOf('porteur')}, ses coéquipiers ${paceOf('attaque')}, l'équipe qui défend ${paceOf('defense')}, ballon libre ou en vol ${paceOf('libre')}, remise en jeu ${paceOf('arret')}`);
