// Les affiches du noyau spatial : pour chaque rencontre de deux styles, d'où viennent les buts et les tirs.
// Il éclaire l'écart entre les affiches que mesure « npm run calibrate » (buts par affiche).
//
//   npm run affiches                      8 matchs par affiche
//   npm run affiches -- --matches 16      davantage de matchs
//   npm run affiches -- --only contre/possession   une seule affiche
//   npm run affiches -- --set cross=1     essaie d'autres réglages (voir src/core/spatial/tune.ts)
//   npm run affiches -- --jumelles        deux équipes jumelles en 4-4-2, que seul le style sépare (toutes les affiches,
//                                         y compris celles qui manquent au championnat type)

import { playerMap, squadOf } from '../src/core/league';
import { autoBench, autoLineup } from '../src/core/ratings';
import { W, MID } from '../src/core/spatial/pitch';
import { FULL_TIME } from '../src/core/spatial/rules';
import { stepSpatial } from '../src/core/spatial/step';
import { TUNE } from '../src/core/spatial/tune';
import { createSpatial, type Spatial, type SpatialTeam } from '../src/core/spatial/world';
import type { Player, Style, Tactic } from '../src/core/types';
import { createWorld } from '../src/core/world';
import { pinReferenceLeague, REFERENCE_SEED } from './league';

const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const MATCHES = Number(argOf('matches') ?? 8);
const set = argOf('set');
for (const part of set ? set.split(',') : []) {
  const [key, value] = part.split('=');
  if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key}`);
  (TUNE as Record<string, number>)[key] = Number(value);
}

// Le championnat type de la référence : les dix clubs d'une division, avec leur tactique, en état d'esprit équilibré.
const g = pinReferenceLeague(createWorld(REFERENCE_SEED));
const pm = playerMap(g);
const CLUBS = Array.from({ length: 10 }, (_, k) => 30 + k);
const styleOf = (id: number): Style => g.clubs[id].tactic.style;
const side = (clubId: number): SpatialTeam => {
  const tactic: Tactic = { ...g.clubs[clubId].tactic, mentality: 'equilibre' };
  const squad = squadOf(g, clubId);
  const on = autoLineup(squad, tactic.formation);
  return { on, formation: tactic.formation, tactic, bench: autoBench(squad, on) };
};

// Les équipes jumelles (--jumelles) : le même effectif deux fois, en 4-4-2, chacune avec son style et ses consignes.
const TWINS = process.argv.includes('--jumelles');
const twinWorld = createWorld(99);
for (const p of twinWorld.players) pm.set(p.id, p);
const twinOf = (offset: number): Player[] => {
  const squad = squadOf(twinWorld, 35).map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id }));
  for (const p of squad) pm.set(p.id, p);
  return squad;
};
const twinSquads = [twinOf(910000), twinOf(930000)] as const;
const twinSide = (k: 0 | 1, style: Style): SpatialTeam => {
  const tactic: Tactic = { ...twinWorld.clubs[35].tactic, formation: '4-4-2', style, mentality: 'equilibre' };
  delete tactic.orders;
  const on = autoLineup(twinSquads[k], '4-4-2');
  return { on, formation: '4-4-2', tactic, bench: autoBench(twinSquads[k], on) };
};

/** Ce qu'on relève pour une équipe, sur tous les matchs d'une affiche. */
interface Tally {
  goals: number; shots: number; onTarget: number; shotDist: number; headers: number;
  /** Les buts selon le début de l'action : remise en jeu, ballon gagné dans le camp adverse, contre (gagné dans son camp, but en moins de 12 s), action construite. */
  setPiece: number; high: number; counter: number; built: number;
  /** Ballons perdus en jeu (hors remise en jeu) dans son tiers, au milieu, dans le tiers adverse. */
  lostOwn: number; lostMid: number; lostHigh: number;
  passes: number; passesOk: number; tackles: number; interceptions: number; fouls: number; spells: number; possession: number; crosses: number; throughs: number; room: number; roomN: number;
}
const blank = (): Tally => ({ goals: 0, shots: 0, onTarget: 0, shotDist: 0, headers: 0, setPiece: 0, high: 0, counter: 0, built: 0, lostOwn: 0, lostMid: 0, lostHigh: 0, passes: 0, passesOk: 0, tackles: 0, interceptions: 0, fouls: 0, spells: 0, possession: 0, crosses: 0, throughs: 0, room: 0, roomN: 0 });

/** Joue un match en suivant chaque possession : où et comment elle a commencé. */
function play(home: SpatialTeam, away: SpatialTeam, seed: number, t: [Tally, Tally]): void {
  const w: Spatial = createSpatial(seed, [home, away], pm);
  let spell = -1;
  let start = { tick: 0, depth: 0, restart: false };
  let seen = 0;
  const end = Math.round(FULL_TIME / 0.02) + 3000;
  for (let n = 0; n < end && !w.finished; n++) {
    stepSpatial(w);
    if (w.spellSide !== spell && w.owner) {
      spell = w.spellSide;
      const s = w.owner.s;
      start = { tick: w.tick, depth: s === 0 ? w.ball.x : W - w.ball.x, restart: !!w.taken };
      if (!w.taken) {
        const lost: 0 | 1 = s === 0 ? 1 : 0;
        const d = W - start.depth;
        t[lost][d < W / 3 ? 'lostOwn' : d < (2 * W) / 3 ? 'lostMid' : 'lostHigh']++;
      }
    }
    for (; seen < w.events.length; seen++) {
      const e = w.events[seen];
      if ((e.type === 'shot' || e.type === 'header') && e.s !== -1) {
        // Une tête de défenseur n'est pas un tir.
        if (e.type === 'header' && !(w.kick?.header)) continue;
        const gx = e.s === 0 ? W : 0;
        t[e.s].shotDist += Math.hypot(gx - e.x, MID - e.y);
      }
      if (e.type === 'goal') {
        const s: 0 | 1 = e.x > W / 2 ? 0 : 1;
        const secs = (w.tick - start.tick) * 0.02;
        const k = start.restart ? 'setPiece' : start.depth > W / 2 ? 'high' : secs < 12 ? 'counter' : 'built';
        t[s][k]++;
      }
    }
  }
  for (const s of [0, 1] as const) {
    const x = w.stats;
    t[s].goals += w.score[s];
    t[s].shots += x.shots[s];
    t[s].onTarget += x.onTarget[s];
    t[s].headers += x.headers[s];
    t[s].passes += x.passes[s];
    t[s].passesOk += x.passesOk[s];
    t[s].tackles += x.tackles[s];
    t[s].interceptions += x.interceptions[s];
    t[s].fouls += x.fouls[s];
    t[s].spells += x.spells[s];
    t[s].possession += x.possession[s] / Math.max(1, x.possession[0] + x.possession[1]);
    t[s].crosses += x.crosses[s];
    t[s].throughs += x.throughs[s];
    // L'espace que cette équipe laisse au porteur adverse.
    t[s].room += x.roomSum[s];
    t[s].roomN += x.roomN[s];
  }
}

const ALL: [Style, Style][] = [['pressing', 'pressing'], ['possession', 'possession'], ['contre', 'possession'], ['contre', 'pressing'], ['possession', 'pressing'], ['contre', 'contre']];
const label = (a: Style, b: Style): string => `${a} contre ${b}${TWINS ? ' (jumelles)' : ''}`;
// --only pressing/pressing : une seule affiche.
const only = argOf('only');
const PAIRS = only ? ALL.filter(([a, b]) => `${a}/${b}` === only) : ALL;
const started = Date.now();
console.log(`\nAffiches du noyau spatial : ${MATCHES} matchs par affiche${set ? `, réglages essayés : ${set}` : ''}\n`);
for (const [a, b] of PAIRS) {
  const A = CLUBS.filter((c) => styleOf(c) === a);
  const B = CLUBS.filter((c) => styleOf(c) === b);
  if (!TWINS && (A.length === 0 || B.length === 0)) continue;
  // Chaque style joue tantôt à domicile, tantôt à l'extérieur ; on range les chiffres par style.
  const t: [Tally, Tally] = [blank(), blank()];
  let played = 0;
  for (let k = 0; played < MATCHES && k < 200; k++) {
    const swap = k % 2 === 1;
    const pair: [Tally, Tally] = [blank(), blank()];
    if (TWINS) {
      const x = twinSide(0, a);
      const y = twinSide(1, b);
      play(swap ? y : x, swap ? x : y, 1000 + k, pair);
    } else {
      const x = A[k % A.length];
      const y = B[(k * 3 + 1) % B.length];
      if (x === y) continue;
      play(side(swap ? y : x), side(swap ? x : y), 1000 + k, pair);
    }
    const [first, second] = swap ? [pair[1], pair[0]] : pair;
    for (const [into, from] of [[t[0], first], [t[1], second]] as const) for (const key of Object.keys(into) as (keyof Tally)[]) into[key] += from[key];
    played++;
  }
  const per = (v: number, d = 1): string => (v / played).toFixed(d);
  const line = (label: string, x: Tally): string =>
    `  ${label.padEnd(11)} buts ${per(x.goals, 2)} (arrêtés ${per(x.setPiece, 2)}, pressing ${per(x.high, 2)}, contre ${per(x.counter, 2)}, construits ${per(x.built, 2)})` +
    `  tirs ${per(x.shots)} à ${(x.shotDist / Math.max(1, x.shots)).toFixed(1)} m, cadrés ${per(x.onTarget)}, têtes ${per(x.headers)}` +
    `  possession ${((100 * x.possession) / played).toFixed(0)} %, passes/possession ${(x.passes / Math.max(1, x.spells)).toFixed(1)}, centres ${per(x.crosses)}, profondeur ${per(x.throughs)}` +
    `  perd ${per(x.lostOwn, 0)}/${per(x.lostMid, 0)}/${per(x.lostHigh, 0)} ballons (son tiers/milieu/tiers adverse)` +
    `  passes ${per(x.passes, 0)} (${((100 * x.passesOk) / Math.max(1, x.passes)).toFixed(0)} %), duels gagnés ${per(x.tackles)}, interceptions ${per(x.interceptions)}, fautes ${per(x.fouls)}` +
    `  laisse ${(x.room / Math.max(1, x.roomN)).toFixed(1)} m au porteur`;
  console.log(`${label(a, b)} : ${per(t[0].goals + t[1].goals, 2)} buts par match`);
  console.log(line(a, t[0]));
  console.log(line(b, t[1]));
}
console.log(`\n(${((Date.now() - started) / 1000).toFixed(0)} s)`);
