// Le banc des coups de pied arrêtés dans le noyau spatial. Sur un match entier, il n'y a qu'une dizaine de corners et un
// penalty de temps en temps : trop peu pour juger un réglage. Ce banc les rejoue directement, des centaines de fois,
// entre deux équipes jumelles placées comme sur une attaque, et compare les réglages sur les mêmes graines.
//
//   npm run coups-de-pied                              400 essais par réglage (deux minutes environ)
//   npm run coups-de-pied -- --essais 1500             davantage d'essais
//   npm run coups-de-pied -- --seulement tireurs       les tireurs seulement (ou : combinaisons, plan)
//
// Il vérifie que le bon tireur désigné fait mieux que le mauvais (penalty, coup franc direct, corner), et que chaque
// combinaison sur corner tient sa promesse : le centre arrive au point demandé et le meilleur joueur de tête le reprend,
// ou, joué à deux, le centre part de plus près. Il donne aussi, pour information, les buts et les tirs de chaque
// combinaison, et les tirs encaissés juste après. Code de sortie 1 si une vérification échoue.
//
// Le plan (« --seulement plan ») : combien montent sur nos corners, comment l'adversaire les défend, combien il laisse
// devant, et ce qu'on fait d'un coup franc sur un côté. Chaque réglage doit avoir son prix : plus de buts contre plus de
// contres, plus de défenseurs contre moins de contre-attaques.

import { detailOf, type DetailKey } from '../src/core/attributes';
import { playerMap, squadOf } from '../src/core/league';
import { autoLineup } from '../src/core/ratings';
import { CORNER_AIM_LABEL, CORNER_AIMS, CORNER_DEFENCES, CORNER_UPS, STAY_UPS, type CornerAim, type SetPieces } from '../src/core/setPieces';
import { cornerRunners } from '../src/core/spatial/brain';
import { DT } from '../src/core/spatial/ball';
import { setRestart } from '../src/core/spatial/kicks';
import { MID, W } from '../src/core/spatial/pitch';
import { stepSpatial } from '../src/core/spatial/step';
import { createSpatial, type RestartKind, type Spatial } from '../src/core/spatial/world';
import type { Player, Tactic } from '../src/core/types';
import { createWorld } from '../src/core/world';

const arg = (name: string, fallback: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const TRIALS = arg('essais', 400);
const onlyAt = process.argv.indexOf('--seulement');
const ONLY = onlyAt >= 0 ? process.argv[onlyAt + 1] : '';

const world = createWorld(99);
const pm = playerMap(world);
const base = squadOf(world, 35);
const twin = (offset: number): Player[] => {
  const squad = base.map((p, k) => ({ ...p, id: offset + k, detailSeed: p.detailSeed ?? p.id }));
  for (const p of squad) pm.set(p.id, p);
  return squad;
};
const A = twin(931000);
const B = twin(932000);
const FORMATION = '4-4-2' as const;
const onA = autoLineup(A, FORMATION);
const onB = autoLineup(B, FORMATION);

/** Ce qui suit un coup de pied arrêté de l'équipe à domicile. */
interface Outcome {
  goals: number; shots: number; onTarget: number; headers: number; starHeaders: number; crossesOk: number; kept: number; against: number;
  /** L'adversaire a ramené le ballon à moins de 35 mètres de notre but dans les 15 secondes : une contre-attaque rapide. */
  reach: number;
  /** Les centres partis du corner ou du coéquipier qui l'a joué à deux : d'où ils partent (distance au but). */
  crossFrom: number; crossN: number;
  /** Là où le centre est repris (première touche) : distance à la ligne de but, et écart à l'axe du côté du tireur (+). */
  metDepth: number; metSide: number; metN: number;
}
const none = (): Outcome => ({ goals: 0, shots: 0, onTarget: 0, headers: 0, starHeaders: 0, crossesOk: 0, kept: 0, against: 0, reach: 0, crossFrom: 0, crossN: 0, metDepth: 0, metSide: 0, metN: 0 });

/**
 * Joue `TRIALS` coups de pied arrêtés de cette sorte pour l'équipe à domicile, avec ces réglages, et relève ce qui suit
 * dans les 12 secondes après la frappe (les tirs adverses : dans les 30 secondes ; les contre-attaques rapides : 15).
 */
function bench(kind: RestartKind, sp: SetPieces, seedBase: number, theirs: SetPieces = {}, wide = false): Outcome {
  const out = none();
  const tactic: Tactic = { formation: FORMATION, style: 'possession', mentality: 'equilibre', setPieces: sp };
  const plain: Tactic = { formation: FORMATION, style: 'possession', mentality: 'equilibre', setPieces: theirs };
  for (let k = 0; k < TRIALS; k++) {
    const w = createSpatial(seedBase + k, [{ on: onA, formation: FORMATION, tactic }, { on: onB, formation: FORMATION, tactic: plain }], pm);
    w.stoppages = false;
    // Une attaque installée : l'équipe à domicile dans le camp adverse, l'autre repliée devant son but.
    for (const p of w.teams[0]) [p.x, p.y] = [p.ax + (p.slot === 'G' ? 0 : 38), p.ay];
    for (const p of w.teams[1]) [p.x, p.y] = [Math.min(W - 1.5, p.ax + 20), p.ay];
    // Un corner d'un côté ou de l'autre ; le coup franc direct à 22 mètres, dans l'axe ; le penalty.
    const top = k % 2 === 0;
    if (kind === 'corner') setRestart(w, 'corner', 0, W - 0.5, top ? 0.5 : 67.5);
    // Le coup franc sur un côté : à 24 à 28 mètres de la ligne de but, à 26 mètres de l'axe.
    else if (kind === 'freekick' && wide) setRestart(w, 'freekick', 0, W - 24 - (k % 5), top ? MID - 26 : MID + 26);
    else if (kind === 'freekick') setRestart(w, 'freekick', 0, W - 22, MID + ((k % 7) - 3));
    else setRestart(w, 'penalty', 0, W - 11, MID);
    const side = top ? -1 : 1;
    const star = kind === 'corner' ? starOf(w) : -1;
    let kicked = -1;
    let crossed = false;
    let met = false;
    let read = w.events.length;
    const crossesOk = w.stats.crossesOk[0];
    const onTarget = w.stats.onTarget[0];
    let reached = false;
    for (let t = 0; t < Math.round(50 / DT) && !w.finished; t++) {
      stepSpatial(w);
      for (; read < w.events.length; read++) {
        const e = w.events[read];
        if (e.type === kind && e.s === 0 && kicked < 0) kicked = w.tick;
        if (kicked < 0) continue;
        const since = (w.tick - kicked) * DT;
        if (since <= 12 && e.s === 0) {
          if (e.type === 'goal') out.goals++;
          const headed = e.type === 'header' && w.kick?.header;
          if (e.type === 'shot' || headed) out.shots++;
          if (headed) {
            out.headers++;
            if (e.id === star) out.starHeaders++;
          }
        }
        // Le premier centre qui suit le corner : d'où il part, et où il est repris.
        if (kind === 'corner' && since <= 8 && !crossed && e.type === 'cross' && e.s === 0) {
          crossed = true;
          out.crossFrom += Math.hypot(W - e.x, MID - e.y);
          out.crossN++;
        } else if (crossed && !met && ['header', 'control', 'interception', 'miscontrol', 'clear'].includes(e.type)) {
          met = true;
          out.metDepth += W - e.x;
          out.metSide += (e.y - MID) * side;
          out.metN++;
        }
        if (since <= 30 && e.s === 1 && (e.type === 'shot' || (e.type === 'header' && w.kick?.header))) out.against++;
      }
      if (kicked >= 0 && !reached && (w.tick - kicked) * DT <= 15 && w.owner?.s === 1 && w.ball.x < 35) {
        reached = true;
        out.reach++;
      }
      if (kicked >= 0 && (w.tick - kicked) * DT >= 30) break;
      // L'équipe a-t-elle encore le ballon 12 secondes après la frappe ?
      if (kicked >= 0 && w.tick - kicked === Math.round(12 / DT) && w.owner?.s === 0) out.kept++;
    }
    out.crossesOk += w.stats.crossesOk[0] - crossesOk;
    out.onTarget += w.stats.onTarget[0] - onTarget;
  }
  return out;
}

/** Le meilleur joueur de tête parmi ceux qui montent dans la surface sur le corner qui se prépare. */
function starOf(w: Spatial): number {
  const r = w.restart!;
  const team = w.teams[0];
  const list = cornerRunners({ ...w, setPieces: [{}, {}] }, 0, r.taker, -1).filter((i) => i >= 0);
  const aerial = (i: number): number => team[i].heading + 0.3 * team[i].power;
  return team[list.reduce((a, b) => (aerial(b) > aerial(a) ? b : a), list[0])].id;
}

/** Les joueurs de champ du onze à domicile, classés selon une note (du meilleur au moins bon). */
const ranked = (score: (p: Player) => number): Player[] => onA.slice(1).map((id) => pm.get(id)!).sort((a, b) => score(b) - score(a));
const d = (p: Player, k: DetailKey): number => detailOf(p, k);

const per100 = (v: number): string => ((100 * v) / TRIALS).toFixed(1).padStart(5);
const mean = (v: number, n: number): string => (n > 0 ? v / n : 0).toFixed(1).padStart(5);
const started = Date.now();
let failed = 0;
const check = (ok: boolean, text: string): void => {
  if (!ok) failed++;
  console.log(`${ok ? '  ' : '✗ '}${text}`);
};

console.log(`\nLes coups de pied arrêtés dans le noyau spatial : ${TRIALS} essais par réglage, deux équipes jumelles\n`);

// --- Les tireurs désignés : le moins bon, puis le meilleur, sur les mêmes graines ---
if (ONLY === '' || ONLY === 'tireurs') {
  console.log('Les tireurs désignés (le moins bon → le meilleur)');
  const byPen = ranked((p) => d(p, 'sfr') + d(p, 'fin'));
  const [pw, pt] = [byPen[byPen.length - 1], byPen[0]];
  const pen = [bench('penalty', { penalty: pw.id }, 81000), bench('penalty', { penalty: pt.id }, 81000)];
  check(pen[1].goals > pen[0].goals, `Penalties      ${per100(pen[0].goals)} → ${per100(pen[1].goals)}   marqués sur 100 (${pw.last} → ${pt.last})`);

  const byFk = ranked((p) => d(p, 'fin') + d(p, 'sfr'));
  const [fw, ft] = [byFk[byFk.length - 1], byFk[0]];
  const fk = [bench('freekick', { freekick: fw.id }, 82000), bench('freekick', { freekick: ft.id }, 82000)];
  check(
    fk[1].onTarget > fk[0].onTarget,
    `Coups francs   ${per100(fk[0].onTarget)} → ${per100(fk[1].onTarget)}   tirs cadrés sur 100 coups francs à 22 m (${fw.last} → ${ft.last} ; tirs ${per100(fk[0].shots).trim()} → ${per100(fk[1].shots).trim()}, buts ${per100(fk[0].goals).trim()} → ${per100(fk[1].goals).trim()})`,
  );

  const byCross = ranked((p) => d(p, 'cen'));
  const [cw, ct] = [byCross[byCross.length - 1], byCross[0]];
  const co = [bench('corner', { corner: cw.id }, 83000), bench('corner', { corner: ct.id }, 83000)];
  check(co[1].crossesOk > co[0].crossesOk, `Corners        ${per100(co[0].crossesOk)} → ${per100(co[1].crossesOk)}   centres repris par un coéquipier, sur 100 corners (${cw.last} → ${ct.last})`);
}

// --- Les combinaisons sur corner, comparées au choix du tireur ---
if (ONLY === '' || ONLY === 'combinaisons') {
  console.log('\nLes combinaisons sur corner, sur 100 corners : buts, tirs, têtes au but (dont le meilleur joueur de tête),');
  console.log('ballons gardés 12 s après, tirs encaissés dans les 20 s ; d’où part le centre, et où il est repris (m)\n');
  const results = new Map<CornerAim | 'auto', Outcome>();
  for (const aim of ['auto', ...CORNER_AIMS] as const) results.set(aim, bench('corner', aim === 'auto' ? {} : { aim }, 84000));
  for (const [aim, o] of results) {
    const label = aim === 'auto' ? 'Au choix du tireur' : CORNER_AIM_LABEL[aim].label;
    console.log(
      `  ${label.padEnd(19)} buts ${per100(o.goals)}  tirs ${per100(o.shots)}  têtes ${per100(o.headers)} (${per100(o.starHeaders).trim()})  gardés ${per100(o.kept)}  encaissés ${per100(o.against)}` +
        `   centre de ${mean(o.crossFrom, o.crossN)} m, repris à ${mean(o.metDepth, o.metN)} m du but, ${mean(o.metSide, o.metN)} m de l’axe`,
    );
  }
  console.log('');
  const auto = results.get('auto')!;
  const at = (aim: CornerAim) => results.get(aim)!;
  const share = (o: Outcome): number => o.starHeaders / Math.max(1, o.headers);
  const side = (o: Outcome): number => o.metSide / Math.max(1, o.metN);
  const depth = (o: Outcome): number => o.metDepth / Math.max(1, o.metN);
  check(side(at('near')) > 1 && depth(at('near')) < 9, `Premier poteau : le centre est repris près du but, du côté du tireur (${mean(at('near').metDepth, at('near').metN).trim()} m du but, ${mean(at('near').metSide, at('near').metN).trim()} m de l’axe)`);
  check(side(at('far')) < -1, `Second poteau : le centre est repris de l’autre côté (${mean(at('far').metSide, at('far').metN).trim()} m de l’axe)`);
  check(depth(at('spot')) > depth(at('near')) + 1.5 && Math.abs(side(at('spot'))) < 3, `Point de penalty : le centre est repris plus loin du but, dans l’axe (${mean(at('spot').metDepth, at('spot').metN).trim()} m du but)`);
  for (const aim of ['near', 'spot', 'far'] as const) {
    check(share(at(aim)) > 0.5, `${CORNER_AIM_LABEL[aim].label} : le meilleur joueur de tête prend la plupart des têtes (${Math.round(100 * share(at(aim)))} %)`);
  }
  const short = at('short');
  check(short.crossFrom / Math.max(1, short.crossN) < auto.crossFrom / Math.max(1, auto.crossN) - 3, `Joué à deux : le centre part de plus près du but (${mean(auto.crossFrom, auto.crossN).trim()} → ${mean(short.crossFrom, short.crossN).trim()} m)`);
}

// --- Le plan des coups de pied arrêtés ---
if (ONLY === '' || ONLY === 'plan') {
  const line = (label: string, o: Outcome): void =>
    console.log(`  ${label.padEnd(22)} buts ${per100(o.goals)}  tirs ${per100(o.shots)}  têtes ${per100(o.headers)}  gardés ${per100(o.kept)}  contres subis ${per100(o.against)}  repris ${per100(o.reach)}`);
  console.log('\nNos corners, sur 100 : combien montent dans la surface');
  const up = new Map(CORNER_UPS.map((u) => [u, bench('corner', { up: u }, 85000)] as const));
  for (const [u, o] of up) line(u, o);
  const [pru, nor, mas] = [up.get('prudent')!, up.get('normal')!, up.get('massif')!];
  check(mas.shots > pru.shots, `Massif : plus de tirs que prudent (${per100(pru.shots).trim()} → ${per100(mas.shots).trim()})`);
  check(mas.reach > pru.reach, `Massif : l’adversaire ramène plus souvent le ballon près de notre but que face à prudent (${per100(pru.reach).trim()} → ${per100(mas.reach).trim()})`);
  check(nor.shots >= pru.shots, `Normal : au moins autant de tirs que prudent (${per100(pru.shots).trim()} → ${per100(nor.shots).trim()})`);

  console.log('\nLes corners adverses, sur 100 : buts et tirs de l’attaque, contres de la défense (« contres subis » par l’attaque)');
  const def = new Map(CORNER_DEFENCES.map((d) => [d, bench('corner', {}, 86000, { defend: d })] as const));
  for (const [d, o] of def) line(`défense ${d}`, o);
  const zone = def.get('zone')!;
  for (const d of ['homme', 'mixte'] as const) {
    const o = def.get(d)!;
    check(o.goals <= zone.goals * 1.6 + 1 && o.goals >= zone.goals * 0.4 - 1, `Défense ${d} : ni passoire ni mur face à la zone (buts ${per100(zone.goals).trim()} → ${per100(o.goals).trim()})`);
  }
  // Contre un attaquant qui monte en masse : la zone, la défense à la culotte, la défense mixte.
  line('massif contre zone', bench('corner', { up: 'massif' }, 86500, { defend: 'zone' }));
  line('massif contre culotte', bench('corner', { up: 'massif' }, 86500, { defend: 'homme' }));
  line('massif contre mixte', bench('corner', { up: 'massif' }, 86500, { defend: 'mixte' }));

  console.log('\nLes corners adverses, sur 100 : combien restent devant');
  const stay = new Map(STAY_UPS.map((n) => [n, bench('corner', {}, 87000, { stay: n })] as const));
  for (const [n, o] of stay) line(`${n} devant`, o);
  const [s0, s2] = [stay.get(0)!, stay.get(2)!];
  // L'effet sur les contres est faible (une quinzaine sur 900 corners) : on vérifie seulement qu'il ne s'inverse pas nettement.
  check(s2.reach > s0.reach - 0.005 * TRIALS, `Deux devant : pas moins de contre-attaques rapides qu’à dix derrière, à un demi-point près (${per100(s0.reach).trim()} → ${per100(s2.reach).trim()})`);
  check(s2.shots >= s0.shots, `Deux devant : l’attaque tire au moins autant qu’à dix derrière (${per100(s0.shots).trim()} → ${per100(s2.shots).trim()})`);

  console.log('\nLes coups francs sur un côté, sur 100 (à 24-28 m de la ligne, 26 m de l’axe)');
  const fkAuto = bench('freekick', {}, 88000, {}, true);
  const fkCross = bench('freekick', { wide: 'centre' }, 88000, {}, true);
  const fkShort = bench('freekick', { wide: 'court' }, 88000, {}, true);
  line('au choix du tireur', fkAuto);
  line('centré', fkCross);
  line('court', fkShort);
  check(fkCross.headers > fkAuto.headers, `Centré : plus de têtes qu’au choix du tireur (${per100(fkAuto.headers).trim()} → ${per100(fkCross.headers).trim()})`);
  check(fkCross.goals > fkShort.goals, `Centré : plus de buts que joué court (${per100(fkShort.goals).trim()} → ${per100(fkCross.goals).trim()})`);
  check(fkCross.headers > fkShort.headers, `Centré : plus de têtes que joué court (${per100(fkShort.headers).trim()} → ${per100(fkCross.headers).trim()})`);
  // Le prix du centré : les défenseurs centraux montés, l'adversaire qui dégage tire plus souvent en contre.
  check(fkShort.against < fkCross.against, `Court : moins de tirs encaissés en contre qu’en centrant (${per100(fkCross.against).trim()} → ${per100(fkShort.against).trim()})`);
  check(fkShort.shots > fkAuto.shots, `Court : le coéquipier sert les attaquants, plus de tirs qu’au choix du tireur (${per100(fkAuto.shots).trim()} → ${per100(fkShort.shots).trim()})`);
}

console.log(`\n${failed === 0 ? 'Chaque réglage tient sa promesse.' : `${failed} vérification(s) sans l'effet attendu.`} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
if (failed > 0) process.exitCode = 1;
