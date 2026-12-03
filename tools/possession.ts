// Le diagnostic des possessions du noyau spatial : il joue le match de deux équipes jumelles (celles du test du niveau, à
// forces égales, en 4-4-2) et dit où va le ballon, ce que choisit le porteur selon sa place, ce que valent ses
// estimations (la chance qu'il donne à une passe, à côté de ce qui arrive vraiment), et comment finissent les possessions.
//
//   npm run possession
//   npm run possession -- --matches 12                       davantage de matchs (5 secondes par match)
//   npm run possession -- --style pressing                   un autre style que la possession
//   npm run possession -- --orders passing=mixte,press=haut  d'autres consignes que celles du style
//   npm run possession -- --set possRisk=1.1                 d'autres réglages (voir src/core/spatial/tune.ts)
//
// Huit matchs suffisent pour les grandes masses (où est le ballon, ce que choisit le porteur) ; pour les buts, il en faut
// deux cents : voir « npm run calibrate ».

import { playerMap, squadOf } from '../src/core/league';
import { styleOrders } from '../src/core/orders';
import { autoBench, autoLineup } from '../src/core/ratings';
import { pressureOn } from '../src/core/spatial/kicks';
import { depthOf, FULL_TIME } from '../src/core/spatial/rules';
import { stepSpatial } from '../src/core/spatial/step';
import { TUNE } from '../src/core/spatial/tune';
import { createSpatial } from '../src/core/spatial/world';
import type { Mentality, Player, Style, Tactic } from '../src/core/types';
import { createWorld } from '../src/core/world';

const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const MATCHES = Number(argOf('matches') ?? 8);
const STYLE = (argOf('style') ?? 'possession') as Style;
for (const part of (argOf('set') ?? '').split(',').filter(Boolean)) {
  const [key, value] = part.split('=');
  if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key}`);
  (TUNE as Record<string, number>)[key] = Number(value);
}

/** Les consignes du style, sauf celles qu'on a demandé de changer. */
const ORDERS = styleOrders(STYLE);
for (const part of (argOf('orders') ?? '').split(',').filter(Boolean)) {
  const [key, value] = part.split('=');
  (ORDERS as unknown as Record<string, unknown>)[key] = value === 'true' ? true : value === 'false' ? false : value;
}
const world = createWorld(99);
const pm = playerMap(world);
const base = squadOf(world, 35);
const twin = (offset: number): Player[] => {
  const squad = base.map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id }));
  for (const p of squad) pm.set(p.id, p);
  return squad;
};
const A0 = twin(921000);
const B0 = twin(910000);
const team = (clubId: number, squad: Player[]) => {
  const tactic: Tactic = { ...world.clubs[clubId].tactic, formation: '4-4-2', style: STYLE, mentality: 'equilibre' as Mentality, orders: ORDERS };
  const on = autoLineup(squad, '4-4-2');
  return { on, formation: '4-4-2' as const, tactic, bench: autoBench(squad, on) };
};

const ZONES = ['son tiers (0-35 m)', 'son camp (35-52)', 'camp adverse (52-70)', 'dernier tiers (70+)'];
const zoneOf = (d: number): number => (d < 35 ? 0 : d < 52.5 ? 1 : d < 70 ? 2 : 3);
const time = [0, 0, 0, 0];
const kinds = ZONES.map(() => ({ n: 0, back: 0, side: 0, forward: 0, through: 0, cross: 0, carry: 0, hold: 0, shoot: 0, clear: 0, press: 0, tight: 0, fwdSeen: 0, pFwd: 0, nFwd: 0 }));
const ends: Record<string, number> = {};
const reach = [0, 0, 0, 0];
let spells = 0;
let spellTime = 0;
let goals = 0;
let shots = 0;
const shotDist: number[] = [];
const types: Record<string, number> = {};
let passes = 0;
// Ce que le passeur croyait (sa chance estimée), et ce qui est arrivé : par tranche de chance, vers l'avant ou non.
const belief: Record<string, number[][]> = { avant: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], autres: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] };
const band = (p: number): number => (p < 0.4 ? 0 : p < 0.6 ? 1 : p < 0.8 ? 2 : 3);

for (let m = 0; m < MATCHES; m++) {
  const aHome = m % 2 === 0;
  const A = team(35, A0);
  const B = team(36, B0);
  const w = createSpatial(51000 + m, aHome ? [A, B] : [B, A], pm);
  w.trace = [];
  let seenTrace = 0;
  let seenEvents = 0;
  let side: 0 | 1 | -1 = -1;
  let far = 0;
  let began = 0;
  let pending: { s: 0 | 1; p: number; fwd: boolean } | null = null;
  const settle = (ok: boolean): void => {
    if (!pending) return;
    const row = belief[pending.fwd ? 'avant' : 'autres'][band(pending.p)];
    row[0]++;
    row[1] += ok ? 1 : 0;
    row[2] += pending.p;
    pending = null;
  };
  const close = (why: string): void => {
    if (side < 0) return;
    spells++;
    spellTime += (w.tick - began) * 0.02;
    reach[zoneOf(far)]++;
    ends[why] = (ends[why] ?? 0) + 1;
    side = -1;
  };
  const steps = FULL_TIME / 0.02;
  for (let k = 0; k < steps; k++) {
    stepSpatial(w);
    const o = w.owner;
    if (o && !w.restart) {
      const p = w.teams[o.s][o.i];
      const d = depthOf(p.x, o.s);
      time[zoneOf(d)]++;
      if (pending && w.held > 0.1) settle(o.s === pending.s);
      if (side !== o.s) {
        close('ballon perdu en jeu');
        side = o.s;
        far = d;
        began = w.tick;
      }
      far = Math.max(far, d);
    }
    for (; seenEvents < w.events.length; seenEvents++) {
      const e = w.events[seenEvents];
      types[e.type] = (types[e.type] ?? 0) + 1;
      if (e.type === 'pass') passes++;
      if (e.type === 'dead') settle(false);
      if (e.type === 'shot') {
        shots++;
        shotDist.push(Math.hypot((e.s === 0 ? 105 : 0) - e.x, 34 - e.y));
        if (side === e.s) close('tir');
      } else if (e.type === 'dead' && side >= 0) close(side === e.s ? 'arrêt de jeu, ballon gardé' : 'ballon sorti ou faute, perdu');
    }
    for (; seenTrace < w.trace.length; seenTrace++) {
      const t = w.trace[seenTrace];
      const body = w.teams[t.s].find((b) => b.id === t.id);
      if (!body || body === w.teams[t.s][0]) continue;
      const d = depthOf(body.x, t.s);
      const z = kinds[zoneOf(d)];
      z.n++;
      const c = t.chosen;
      if (c.kind === 'pass') {
        const gain = depthOf(c.x, t.s) - d;
        settle(false);
        pending = { s: t.s, p: c.p, fwd: gain > 8 };
        if (gain > 8) z.forward++;
        else if (gain < -3) z.back++;
        else z.side++;
      } else z[c.kind]++;
      const idx = w.teams[t.s].indexOf(body);
      const press = pressureOn(w, { s: t.s, i: idx });
      z.press += Math.min(press, 15);
      if (press < 2) z.tight++;
      // La meilleure passe vers l'avant parmi les options gardées : ce qu'elle vaut à côté du choix.
      const fwd = t.options.filter((x) => (x.kind === 'pass' || x.kind === 'through') && depthOf(x.x, t.s) - d > 8);
      if (fwd.length > 0) {
        z.fwdSeen++;
        z.pFwd += fwd[0].p;
        z.nFwd++;
      }
    }
  }
  close('fin');
  goals += w.score[0] + w.score[1];
}

const pct = (a: number, b: number): string => `${Math.round((100 * a) / Math.max(1, b))} %`;
const total = time.reduce((a, b) => a + b, 0);
console.log(`\n${MATCHES} matchs, style ${STYLE} : ${(goals / MATCHES).toFixed(2)} buts, ${(shots / MATCHES).toFixed(1)} tirs, ${Math.round(passes / MATCHES / 2)} passes par équipe, ${Math.round(spells / MATCHES / 2)} possessions par équipe de ${(spellTime / spells).toFixed(1)} s`);
console.log(`Tirs : distance médiane ${shotDist.sort((a, b) => a - b)[Math.floor(shotDist.length / 2)]?.toFixed(1)} m ; au-delà de 18 m : ${pct(shotDist.filter((d) => d > 18).length, shotDist.length)}`);
console.log('\nOù est le ballon (part du temps de possession), et jusqu\'où va une possession :');
ZONES.forEach((z, i) => console.log(`  ${z.padEnd(22)} ${pct(time[i], total).padStart(5)} du temps ; ${pct(reach[i], spells).padStart(5)} des possessions s'arrêtent là`));
console.log('\nCe que choisit le porteur, selon sa place :');
ZONES.forEach((name, i) => {
  const z = kinds[i];
  console.log(`  ${name.padEnd(22)} ${String(Math.round(z.n / MATCHES)).padStart(4)} décisions/match ; pressé à ${(z.press / Math.max(1, z.n)).toFixed(1)} m (${pct(z.tight, z.n)} à moins de 2 m)`);
  console.log(`      passe arrière ${pct(z.back, z.n)}, latérale ${pct(z.side, z.n)}, avant ${pct(z.forward, z.n)}, profondeur ${pct(z.through, z.n)}, centre ${pct(z.cross, z.n)}, conduite ${pct(z.carry, z.n)}, garde ${pct(z.hold, z.n)}, tir ${pct(z.shoot, z.n)}, dégagement ${pct(z.clear, z.n)}`);
  console.log(`      une passe vers l'avant figure parmi ses cinq meilleures options ${pct(z.fwdSeen, z.n)} du temps (chance de réussir ${(z.pFwd / Math.max(1, z.nFwd)).toFixed(2)})`);
});
console.log('\nLa chance estimée par le passeur, et la part des passes vraiment reçues par un coéquipier :');
for (const [name, rows] of Object.entries(belief)) {
  console.log(`  ${name.padEnd(7)}${rows.map((r, i) => `${['<40 %', '40-60 %', '60-80 %', '>80 %'][i]} : ${r[0] ? `${Math.round((100 * r[1]) / r[0])} % reçues (estimé ${Math.round((100 * r[2]) / r[0])} %, ${Math.round(r[0] / MATCHES)}/match)` : '—'}`).join(' ; ')}`);
}
console.log('\nComment finissent les possessions :');
for (const [k, v] of Object.entries(ends).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(34)} ${pct(v, spells)}`);
console.log('\nÉvénements par match :', Object.entries(types).filter(([, v]) => v / MATCHES >= 0.5).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / MATCHES).toFixed(1)}`).join(', '));
