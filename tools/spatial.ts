// Le banc d'essai du noyau spatial (src/core/spatial) : il joue des matchs entiers sans écran, mesure le temps qu'ils
// prennent, compte ce qui s'y passe, vérifie qu'aucun ne se bloque et qu'une graine redonne le même match, puis dépose
// un extrait à regarder dans le jeu.
//
//   npm run spatial                          5 matchs, les mesures, et l'extrait
//   npm run spatial -- --matches 250         250 matchs (épreuve d'endurance), sans extrait
//   npm run spatial -- --matches 250 --from 251    les 250 suivants (pour en lancer plusieurs en même temps)
//   npm run spatial -- --trace 30            les 30 premières décisions d'un porteur du ballon, avec les options écartées
//
// L'extrait (les cinq premières minutes) est écrit dans sauvegardes/noyau-spatial.json : on l'ouvre avec
// « Revoir un match exporté », sur l'écran d'accueil ou dans Gestion › Sauvegarde.
// Code de sortie 1 si un match se bloque ou si la même graine ne redonne pas le même match.

import { mkdirSync, writeFileSync } from 'node:fs';
import { playerMap, squadOf } from '../src/core/league';
import { autoBench, autoLineup } from '../src/core/ratings';
import { DT } from '../src/core/spatial/ball';
import { H, W } from '../src/core/spatial/pitch';
import { runSpatial, stepSpatial } from '../src/core/spatial/step';
import { createSpatial, hashSpatial, timeOf, type Option, type Spatial } from '../src/core/spatial/world';
import { createWorld } from '../src/core/world';
import { MATCH_FILE, MATCH_FILE_VERSION, type MatchFile, type Spot } from '../src/ui/replay';

const arg = (name: string, fallback: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const MATCHES = arg('matches', 5);
const FROM = arg('from', 1);
const endurance = process.argv.includes('--matches');

const g = createWorld(2024);
const pm = playerMap(g);
const FORMATION = '4-4-2' as const;
const lineup = (clubId: number): number[] => autoLineup(squadOf(g, clubId), FORMATION);
/** Les dix clubs d'une division se rencontrent tour à tour : chaque graine tire une affiche différente. */
const fixture = (seed: number): [number, number] => {
  const a = (seed * 7) % 10;
  const b = (seed * 3 + 1) % 10;
  return [30 + a, 30 + (a === b ? (b + 1) % 10 : b)];
};
const kickOff = (seed: number): Spatial => {
  const [home, away] = fixture(seed);
  const side = (id: number) => ({ on: lineup(id), formation: FORMATION, bench: autoBench(squadOf(g, id), lineup(id)) });
  return createSpatial(seed, [side(home), side(away)], pm);
};

// ---------- 0. La trace des décisions : ce que le porteur a pesé, et ce qu'il a choisi ----------
const traceCount = arg('trace', 0);
if (traceCount > 0) {
  const w = kickOff(2026);
  w.trace = [];
  while (w.trace.length < traceCount && w.tick < (90 * 60) / DT) stepSpatial(w);
  const [home, away] = fixture(2026);
  const nameOf = (id: number): string => pm.get(id)?.last ?? `Joueur ${id}`;
  const pct = (v: number): string => `${Math.round(v * 100)} %`;
  const label = (o: Option, side: 0 | 1): string => {
    switch (o.kind) {
      case 'pass':
        return `passe ${o.high ? 'aérienne ' : ''}à ${nameOf(w.teams[side][o.to].id)}`;
      case 'through':
        return `passe en profondeur pour ${nameOf(w.teams[side][o.to].id)}`;
      case 'cross':
        return `centre pour ${nameOf(w.teams[side][o.to].id)}`;
      case 'carry':
        return 'conduit le ballon';
      case 'hold':
        return 'protège le ballon';
      case 'shoot':
        return 'tire';
      default:
        return 'dégage';
    }
  };
  const fmt = (o: Option, side: 0 | 1): string => `${label(o, side)} (réussite ${pct(o.p)}, valeur ${o.u.toFixed(3)})`;
  console.log(`
${g.clubs[home].short} contre ${g.clubs[away].short} : les ${w.trace.length} premières décisions du porteur du ballon
`);
  // Une même décision répétée (il continue de conduire ou de protéger le ballon) n'est affichée qu'une fois.
  let again = 0;
  w.trace.forEach((t, k) => {
    const prev = w.trace![k - 1];
    if (prev && prev.id === t.id && prev.chosen.kind === t.chosen.kind && prev.chosen.to === t.chosen.to) {
      again++;
      return;
    }
    if (again > 0) console.log(`              (décision reprise ${again} fois)`);
    again = 0;
    console.log(`${(t.tick * DT).toFixed(1).padStart(6)} s  ${g.clubs[t.s === 0 ? home : away].short}  ${nameOf(t.id)} : ${fmt(t.chosen, t.s)}`);
    for (const o of t.options) if (o !== t.chosen) console.log(`              plutôt que : ${fmt(o, t.s)}`);
  });
  if (again > 0) console.log(`              (décision reprise ${again} fois)`);
  process.exit(0);
}

// ---------- 1. Des matchs entiers de 90 minutes ----------
const SECONDS = 90 * 60;
console.log(`\nNoyau spatial : ${MATCHES} matchs de 90 minutes, graines ${FROM} à ${FROM + MATCHES - 1} (${SECONDS / DT} pas de ${DT * 1000} ms chacun)\n`);
const sum = { throughs: 0, throughsOk: 0, crosses: 0, crossesOk: 0, headers: 0, headerGoals: 0, fouls: 0, yellows: 0, reds: 0, offsides: 0, penalties: 0, injuries: 0, subs: 0, goals: 0, shots: 0, onTarget: 0, saves: 0, blocks: 0, passes: 0, passesOk: 0, tackles: 0, interceptions: 0, throws: 0, corners: 0, goalKicks: 0, home: 0, draw: 0 };
let total = 0;
let worstIdle = 0;
const blocked: string[] = [];
for (let seed = FROM; seed < FROM + MATCHES; seed++) {
  const w = kickOff(seed);
  const t0 = performance.now();
  runSpatial(w, SECONDS);
  const ms = performance.now() - t0;
  total += ms;
  const s = w.stats;
  const both = (p: [number, number]): number => p[0] + p[1];
  sum.goals += both(w.score);
  sum.shots += both(s.shots);
  sum.onTarget += both(s.onTarget);
  sum.saves += both(s.saves);
  sum.blocks += both(s.blocks);
  sum.fouls += both(s.fouls);
  sum.throughs += both(s.throughs);
  sum.throughsOk += both(s.throughsOk);
  sum.crosses += both(s.crosses);
  sum.crossesOk += both(s.crossesOk);
  sum.headers += both(s.headers);
  sum.headerGoals += both(s.headerGoals);
  sum.yellows += both(s.yellows);
  sum.reds += both(s.reds);
  sum.offsides += both(s.offsides);
  sum.penalties += both(s.penalties);
  sum.injuries += both(s.injuries);
  sum.subs += both(s.subsMade);
  sum.passes += both(s.passes);
  sum.passesOk += both(s.passesOk);
  sum.tackles += both(s.tackles);
  sum.interceptions += both(s.interceptions);
  sum.throws += s.throws;
  sum.corners += s.corners;
  sum.goalKicks += s.goalKicks;
  if (w.score[0] > w.score[1]) sum.home++;
  else if (w.score[0] === w.score[1]) sum.draw++;
  if (s.idle > worstIdle) worstIdle = s.idle;
  const state = [w.ball.x, w.ball.y, w.ball.z, ...w.teams.flat().flatMap((p) => [p.x, p.y, p.vx, p.vy])];
  // Un match bloqué : une remise en jeu forcée, un ballon abandonné plus de 8 secondes, ou un nombre indéfini.
  if (s.stalls > 0 || s.idle > 8 || !state.every(Number.isFinite)) blocked.push(`graine ${seed} (remises forcées ${s.stalls}, ballon abandonné ${s.idle.toFixed(1)} s)`);
  if (!endurance) {
    console.log(
      `graine ${seed} : ${ms.toFixed(0).padStart(5)} ms   empreinte ${hashSpatial(w)}   ${w.score[0]}-${w.score[1]}, ${both(s.shots)} tirs, ` +
        `${both(s.passes)} passes (${Math.round((100 * both(s.passesOk)) / both(s.passes))} % réussies), possession ${Math.round((100 * s.possession[0]) / both(s.possession))} %`,
    );
  }
}
const per = (v: number, d = 1): string => (v / MATCHES).toFixed(d);
const perMatch = total / MATCHES;
console.log(`\nPar match, en moyenne :`);
console.log(`  buts ${per(sum.goals, 2)}   tirs ${per(sum.shots)}   cadrés ${per(sum.onTarget)}   arrêts ${per(sum.saves)}   contrés ${per(sum.blocks)}`);
console.log(`  passes ${per(sum.passes, 0)} (${((100 * sum.passesOk) / sum.passes).toFixed(1)} % réussies)   interceptions ${per(sum.interceptions)}   duels gagnés ${per(sum.tackles)}`);
console.log(`  passes en profondeur ${per(sum.throughs)} (${sum.throughs > 0 ? ((100 * sum.throughsOk) / sum.throughs).toFixed(0) : 0} % reprises par le coureur)`);
console.log(`  centres ${per(sum.crosses)} (${sum.crosses > 0 ? ((100 * sum.crossesOk) / sum.crosses).toFixed(0) : 0} % touchés d'abord par l'équipe qui centre), têtes au but ${per(sum.headers)}, buts de la tête ${per(sum.headerGoals)}`);
console.log(`  touches ${per(sum.throws)}   corners ${per(sum.corners)}   six mètres ${per(sum.goalKicks)}`);
console.log(`  fautes ${per(sum.fouls)}   jaunes ${per(sum.yellows)}   rouges ${per(sum.reds, 2)}   hors-jeu ${per(sum.offsides)}   penalties ${per(sum.penalties, 2)}   blessures ${per(sum.injuries, 2)}   changements ${per(sum.subs)}`);
console.log(`  victoires à domicile ${((100 * sum.home) / MATCHES).toFixed(0)} %   nuls ${((100 * sum.draw) / MATCHES).toFixed(0)} %`);
console.log(`\nTemps par match : ${perMatch.toFixed(0)} ms, soit ${((SECONDS * 1000) / perMatch).toFixed(0)} fois plus vite que le temps réel.`);
console.log(`Matchs bloqués : ${blocked.length} sur ${MATCHES} (plus long ballon abandonné : ${worstIdle.toFixed(1)} s)`);
for (const b of blocked.slice(0, 10)) console.log(`  ${b}`);
if (blocked.length > 0) process.exitCode = 1;

if (!endurance) {
  // ---------- 2. La même graine redonne le même match ----------
  const first = kickOff(99);
  const second = kickOff(99);
  runSpatial(first, SECONDS);
  runSpatial(second, SECONDS);
  const same = hashSpatial(first) === hashSpatial(second);
  console.log(`Même graine, même match : ${same ? 'oui' : 'NON'} (${hashSpatial(first)} et ${hashSpatial(second)})`);
  if (!same) process.exitCode = 1;

  // ---------- 3. Un extrait à regarder dans le jeu ----------
  const CLIP = 300;
  const RATE = 10;
  const SEED = 2026;
  const cm = (v: number): number => Math.round(v * 100) / 100;
  const [home, away] = fixture(SEED);
  const w = kickOff(SEED);
  const name = (id: number): string => pm.get(id)?.last ?? `Joueur ${id}`;
  const club = (id: number): MatchFile['teams'][number] => ({
    name: g.clubs[id].name,
    short: g.clubs[id].short,
    colors: g.clubs[id].colors,
    players: lineup(id).map((pid) => {
      const p = pm.get(pid)!;
      return { id: pid, name: `${p.first} ${p.last}`, position: p.pos };
    }),
  });
  const file: MatchFile = {
    format: MATCH_FILE,
    version: MATCH_FILE_VERSION,
    pitch: { length: W, width: H, unit: 'm', axes: "x : du but de l'équipe à domicile (0) à celui de l'équipe à l'extérieur (105) ; y : de 0 à 68 ; z : hauteur du ballon." },
    rate: RATE,
    match: { title: 'Noyau spatial · étape 2', weather: 'clear', minutes: CLIP / 60, extraTime: false, score: [0, 0], penalties: null, duration: CLIP },
    teams: [club(home), club(away)],
    lineups: [
      { t: 0, side: 0, formation: FORMATION, players: lineup(home) },
      { t: 0, side: 1, formation: FORMATION, players: lineup(away) },
    ],
    events: [
      { t: 0, minute: 1, type: 'info', side: -1, weight: 1, text: 'Noyau spatial, étape 2 : le ballon vit, mais les choix des joueurs sont encore provisoires, sans fautes ni hors-jeu.' },
    ],
    scenes: [],
    frames: [],
  };
  const every = Math.round(1 / RATE / DT);
  let seen = 0;
  const minuteOf = (t: number): number => Math.floor(t / 60 - 1e-9) + 1;
  for (let i = 1; i <= CLIP / DT; i++) {
    stepSpatial(w);
    // Les temps forts du noyau deviennent des événements du fichier.
    for (; seen < w.events.length; seen++) {
      const e = w.events[seen];
      const t = cm(e.tick * DT);
      const add = (type: MatchFile['events'][number]['type'], side: 0 | 1 | -1, weight: 0 | 1 | 2, text: string): void => {
        file.events.push({ t, minute: minuteOf(t), type, side, weight, ...(e.id >= 0 && { playerId: e.id }), text });
      };
      const side: 0 | 1 = e.s === 1 ? 1 : 0;
      const them: 0 | 1 = side === 0 ? 1 : 0;
      // Un but compte pour l'équipe qui attaque ce but-là : celui de droite est attaqué par l'équipe à domicile.
      if (e.type === 'goal') add('goal', e.x > W / 2 ? 0 : 1, 2, `BUT ! ${name(e.id)} marque.`);
      else if (e.type === 'save') add('save', them, 1, `${name(e.id)} capte le tir.`);
      else if (e.type === 'parry') add('save', them, 1, `${name(e.id)} repousse le tir.`);
      else if (e.type === 'post') add('post', side, 1, `${name(e.id)} trouve le montant !`);
      else if (e.type === 'miss') add('miss', side, 1, `${name(e.id)} tire à côté.`);
      else if (e.type === 'corner') add('info', side, 1, `Corner, joué par ${name(e.id)}.`);
      else if (e.type === 'freekick') add('info', side, 1, `Coup franc, joué par ${name(e.id)}.`);
      else if (e.type === 'penalty') add('info', side, 2, `Penalty, tiré par ${name(e.id)} !`);
      else if (e.type === 'offside') add('info', side, 1, `${name(e.id)} est signalé hors jeu.`);
      else if (e.type === 'yellow') add('yellow', side, 1, `Carton jaune pour ${name(e.id)}.`);
      else if (e.type === 'red') add('red', side, 2, `Carton rouge pour ${name(e.id)} !`);
      else if (e.type === 'injury') add('injury', side, 1, `${name(e.id)} est blessé.`);
      else if (e.type === 'sub') add('sub', side, 1, `Changement : ${name(e.id)} remplace ${name(e.out ?? -1)}.`);
      else if (e.type === 'half') add('half', -1, 1, 'Mi-temps.');
      else if (e.type === 'full') add('full', -1, 1, 'Fin du match.');
    }
    if (i % every !== 0) continue;
    const spots = (s: 0 | 1): Spot[] => w.teams[s].map((p) => [cm(p.x), cm(p.y)]);
    file.frames.push({ t: cm(timeOf(w)), minute: minuteOf(timeOf(w)), ball: [cm(w.ball.x), cm(w.ball.y), cm(w.ball.z)], home: spots(0), away: spots(1) });
  }
  file.match.score = [w.score[0], w.score[1]];
  mkdirSync(new URL('../sauvegardes/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../sauvegardes/noyau-spatial.json', import.meta.url), JSON.stringify(file));
  console.log(`\nExtrait de ${CLIP / 60} minutes écrit dans sauvegardes/noyau-spatial.json (${file.frames.length} images, ${file.events.length - 1} temps forts) : à ouvrir avec « Revoir un match exporté ».`);
}
