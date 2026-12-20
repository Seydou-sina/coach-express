// Le jeu sur le terrain dans le noyau spatial : ce qui fait sortir le ballon (touches, corners, six mètres), les
// centres, les hors-jeu et les possessions, à comparer au football réel.
//
//   npm run terrain                              24 matchs du championnat type
//   npm run terrain -- --n 48 --set cross=2.5    plus de matchs, un réglage du noyau à l'essai (voir spatial/tune.ts)
//
// Les repères du football réel (grands championnats européens, ordres de grandeur, par match) : une quarantaine de
// touches, une dizaine de corners, une quinzaine de six mètres, une vingtaine de coups francs, une trentaine de centres,
// quatre hors-jeu, environ 200 possessions (le ballon change d'équipe), et 55 à 60 minutes de ballon en jeu.
//
// Chaque sortie est rendue à son geste : le dernier geste noté avant que le jeu s'arrête (une passe, un dégagement, un
// tacle qui pousse le ballon, une tête…). Le porteur placé pour centrer (sur un côté, à moins de 32 mètres de la ligne de
// but adverse) : ce qu'il décide, en jeu.

import { crossFrom } from '../src/core/spatial/brain';
import { offsideLine } from '../src/core/spatial/rules';
import { playerMap, squadOf } from '../src/core/league';
import { autoBench, autoLineup } from '../src/core/ratings';
import { stepSpatial } from '../src/core/spatial/step';
import { TUNE } from '../src/core/spatial/tune';
import { createSpatial, type Option, type SpatialEventType } from '../src/core/spatial/world';
import type { Mentality } from '../src/core/types';
import { createWorld } from '../src/core/world';
import { pinReferenceLeague, REFERENCE_SEED } from './league';

const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const N = Number(argOf('n') ?? 24);
for (const pair of (argOf('set') ?? '').split(',').filter(Boolean)) {
  const [key, value] = pair.split('=');
  if (!(key in TUNE)) throw new Error(`Réglage inconnu : ${key}`);
  (TUNE as Record<string, number>)[key] = Number(value);
}

const g = pinReferenceLeague(createWorld(REFERENCE_SEED));
const pm = playerMap(g);
const DT = 0.02;

/** Les gestes qui touchent le ballon : la cause d'une sortie est le dernier d'entre eux. */
const TOUCHES = new Set<string>([
  'kickoff',
  'pass',
  'clear',
  'cross',
  'header',
  'control',
  'miscontrol',
  'interception',
  'tackle',
  'dribble',
  'shot',
  'block',
  'save',
  'parry',
  'post',
  'miss',
  'throw',
  'corner',
  'goalkick',
  'freekick',
  'indirect',
]);
/** Leur nom, en clair. */
const NAME: Record<string, string> = {
  pass: 'passe',
  clear: 'dégagement',
  cross: 'centre',
  header: 'tête',
  control: 'porteur sorti',
  miscontrol: 'contrôle raté',
  interception: 'interception',
  tackle: 'tacle',
  dribble: 'dribble',
  shot: 'tir',
  miss: 'tir',
  block: 'contre',
  save: 'arrêt',
  parry: 'parade',
  post: 'poteau',
  throw: 'touche',
  corner: 'corner',
  goalkick: 'six mètres',
  freekick: 'coup franc',
  indirect: 'coup franc',
  kickoff: 'engagement',
  aucun: 'aucun',
};
const RESTARTS = new Set<string>(['throw', 'goalkick', 'freekick', 'corner', 'kickoff', 'indirect', 'penalty']);

const total = {
  throws: 0,
  corners: 0,
  goalKicks: 0,
  freeKicks: 0,
  offsides: 0,
  crosses: 0,
  setCrosses: 0,
  crossesOk: 0,
  spells: 0,
  goals: 0,
  shots: 0,
  onTarget: 0,
  passes: 0,
  passesOk: 0,
  headers: 0,
};
let inPlay = 0,
  waiting = 0,
  dead = 0;
/** Les causes des sorties, par remise en jeu. */
const causes: Record<'throw' | 'corner' | 'goalkick', Record<string, number>> = { throw: {}, corner: {}, goalkick: {} };
/** D'où viennent les possessions : remise en jeu, interception, tacle, arrêt du gardien, ballon libre. */
const won: Record<string, number> = {};
/** Le porteur placé pour centrer, en jeu : son temps de balle, ses décisions, et ce qu'il choisit. */
let owned = 0,
  wideTime = 0,
  wideDecisions = 0,
  wideWithCross = 0;
const wideChosen: Partial<Record<Option['kind'], number>> = {};
/** Chaque passage d'un porteur dans la zone de centre (en jeu), et comment il finit. */
let visit: { id: number; s: 0 | 1; t: number } | null = null;
const visits: Record<string, number> = {};
let visitTime = 0;
/** Le temps de balle par tiers du terrain (vu de l'équipe qui a le ballon), au milieu ou sur un côté. */
const zones = { own: 0, middle: 0, finalWide: 0, finalCentre: 0 };
/** Le temps de balle en largeur : à moins de 10 m d'une ligne de touche, ou dans un couloir (de 10 à 23 m de la ligne). */
const lanes = { touch: 0, flank: 0 };
/** La durée des possessions (en temps de jeu), et celles où l'équipe a réussi au moins une passe. */
const spellLengths = { short: 0, brief: 0, medium: 0, long: 0 };
let spellsWithPass = 0;
let okAtStart = 0;
/** Les touches perdues aussitôt jouées : le temps entre la touche jouée et la sortie, et où se tenait le tireur. */
const rethrown: number[] = [];
let throughs = 0,
  throughsOk = 0;
/** La largeur de l'équipe qui a le ballon (l'écart type de la position de ses joueurs de champ en travers du terrain), et l'espace laissé au porteur. */
let spread = 0,
  room = 0;
/** Les passes réussies : vers l'avant (plus de 5 m gagnés), en arrière (plus de 5 m perdus), en travers ; et où elles arrivent. */
const passDir = { forward: 0, back: 0, across: 0, gain: 0 };
const passTo = { own: 0, middle: 0, final: 0 };
let pending: { s: 0 | 1; depth: number } | null = null;
/** Où l'équipe perd le ballon : dans son tiers, au milieu, dans le dernier tiers. */
const lostAt = { own: 0, middle: 0, final: 0 };
const third = (depth: number): 'own' | 'middle' | 'final' => (depth < 35 ? 'own' : depth < 70 ? 'middle' : 'final');
const depthOf = (x: number, s: 0 | 1): number => (s === 0 ? x : 105 - x);
/** Les dégagements, et les centres contrés au départ. */
let clears = 0,
  crossBlocked = 0;
/** Les tacles gagnés, et ceux près d'une ligne de touche (à moins de 8 m). */
let tackles = 0,
  tacklesWide = 0;
/** Les têtes : au but, ou pour renvoyer le ballon. */
let heads = 0,
  headerGoals = 0;
/** Les passes coupées et gardées (interceptions), et celles déviées. */
let intercepts = 0,
  deflected = 0;
/** Les hors-jeu selon le ballon qui les a donnés, les ballons joués vers un joueur hors jeu (sifflés ou non), et le temps où un joueur de l'équipe qui a le ballon se tient hors jeu. */
const offsideBy: Record<string, number> = {};
let offsidePasses = 0,
  beyondTime = 0;
/** Les tirs contrés par un joueur de champ. */
let shotBlocks = 0;
/** Au moment d'un tir : l'adversaire le plus près de l'axe du tir, dans les 5 m devant le tireur. */
const inFront: Record<string, number> = {};
let blockC = 0,
  blockLocked = 0,
  footShots = 0;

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
  w.trace = [];
  let seen = 0;
  while (!w.finished) {
    const before = w.tick;
    const restartPass = w.mustPass;
    const spells = w.stats.spells[0] + w.stats.spells[1];
    const startBefore = w.spellStart;
    const sideBefore = w.spellSide;
    const kickBefore = w.kick ? { ...w.kick } : null;
    stepSpatial(w);
    if (w.tick - before === 1) {
      if (w.restart) waiting += DT;
      else inPlay += DT;
    }
    // Les événements de ce pas : les sorties et leur cause, les centres, les possessions gagnées.
    const fresh: SpatialEventType[] = [];
    for (let e = seen; e < w.events.length; e++) {
      const ev = w.events[e];
      fresh.push(ev.type as SpatialEventType);
      if (
        (ev.type as string) === 'dead' &&
        w.restart &&
        (w.restart.kind === 'throw' || w.restart.kind === 'corner' || w.restart.kind === 'goalkick')
      ) {
        let cause = 'aucun';
        for (let j = e - 1; j >= 0; j--) {
          if (TOUCHES.has(w.events[j].type)) {
            cause = NAME[w.events[j].type] ?? w.events[j].type;
            break;
          }
        }
        const tally = causes[w.restart.kind];
        tally[cause] = (tally[cause] ?? 0) + 1;
        if (w.restart.kind === 'throw' && cause === 'touche') {
          for (let j = e - 1; j >= 0; j--) {
            if (w.events[j].type === 'throw') {
              rethrown.push(ev.tick - w.events[j].tick);
              break;
            }
          }
        }
      }
      if (ev.type === 'cross' && (w.kick?.corner || w.kick?.fk)) total.setCrosses++;
      if (ev.type === 'clear') clears++;
      if (ev.type === 'header') heads++;
      if (ev.type === 'block' && (kickBefore?.shot || (e > 0 && w.events[e - 1].type === 'shot'))) shotBlocks++;
      // Devant le tireur, au moment du tir (du pied, en jeu) : l'adversaire le plus près de l'axe du tir, dans ses 5 m.
      if (ev.type === 'shot' && ev.s !== -1 && !RESTARTS.has(w.events[e - 1]?.type ?? '')) {
        const shooter = w.teams[ev.s].find((q) => q.id === ev.id);
        if (shooter) {
          const gx = ev.s === 0 ? 105 : 0;
          const d = Math.max(0.5, Math.hypot(gx - shooter.x, 34 - shooter.y));
          const ux = (gx - shooter.x) / d;
          const uy = (34 - shooter.y) / d;
          let side = Infinity;
          let bestC = 0;
          let bestLocked = false;
          for (const q of w.teams[1 - ev.s]) {
            if (q.off || q === w.teams[1 - ev.s][0]) continue;
            const along = (q.x - shooter.x) * ux + (q.y - shooter.y) * uy;
            if (along < 0 || along > 5) continue;
            const sd = Math.abs((q.x - shooter.x) * uy - (q.y - shooter.y) * ux);
            side = Math.min(side, sd);
            // La chance de contre au départ, comme la calcule `shotBlocker` (sans écarter un joueur encore figé).
            const c = Math.min(1, Math.max(0, (4.5 - along) / 3)) * Math.min(1, Math.max(0, (1.3 - sd) / 0.8)) * (0.7 + 0.6 * q.place);
            if (c > bestC) {
              bestC = c;
              bestLocked = q.lock > 0 && !(w.events[e + 1]?.type === 'block');
            }
          }
          blockC += Math.min(1, TUNE.shotClose * bestC);
          if (bestLocked) blockLocked++;
          footShots++;
          const bucket = side < 0.5 ? 'à moins de 0,5 m' : side < 1 ? '0,5 à 1 m' : side < 2 ? '1 à 2 m' : side < 4 ? '2 à 4 m' : 'personne';
          inFront[bucket] = (inFront[bucket] ?? 0) + 1;
        }
      }
      if ((ev.type === 'pass' || ev.type === 'cross' || ev.type === 'freekick' || ev.type === 'indirect') && w.kick?.offside) offsidePasses++;
      if (ev.type === 'offside') {
        const k = kickBefore;
        const kind = !k
          ? 'inconnu'
          : k.through
            ? 'passe en profondeur'
            : k.cross
              ? 'centre'
              : k.fk
                ? 'coup franc'
                : k.lofted
                  ? 'long ballon'
                  : 'passe au sol';
        offsideBy[kind] = (offsideBy[kind] ?? 0) + 1;
      }
      if (ev.type === 'block' && e > 0 && w.events[e - 1].type === 'pass') deflected++;
      if (ev.type === 'tackle') {
        tackles++;
        if (Math.min(ev.y, 68 - ev.y) < 8) tacklesWide++;
      }
      if (ev.type === 'block' && e > 0 && w.events[e - 1].type === 'cross') crossBlocked++;
      if (ev.type === 'pass' && ev.s !== -1) pending = { s: ev.s, depth: depthOf(ev.x, ev.s) };
      else if (ev.type === 'control' && pending && ev.s === pending.s) {
        const depth = depthOf(ev.x, ev.s);
        const gain = depth - pending.depth;
        if (gain > 5) passDir.forward++;
        else if (gain < -5) passDir.back++;
        else passDir.across++;
        passDir.gain += gain;
        passTo[third(depth)]++;
        pending = null;
      } else if (ev.type !== 'control') pending = null;
    }
    seen = w.events.length;
    if (w.stats.spells[0] + w.stats.spells[1] > spells) {
      const how = fresh.some((t) => RESTARTS.has(t))
        ? 'remise en jeu'
        : fresh.includes('interception')
          ? 'interception'
          : fresh.includes('tackle')
            ? 'tacle'
            : fresh.includes('save')
              ? 'arrêt du gardien'
              : 'ballon libre';
      won[how] = (won[how] ?? 0) + 1;
      // La possession qui vient de finir : sa durée, et si l'équipe y a réussi une passe.
      if (sideBefore === 0 || sideBefore === 1) {
        const length = (w.tick - startBefore) * DT;
        if (length < 2) spellLengths.short++;
        else if (length < 5) spellLengths.brief++;
        else if (length < 15) spellLengths.medium++;
        else spellLengths.long++;
        if (w.stats.passesOk[sideBefore] > okAtStart) spellsWithPass++;
      }
      okAtStart = w.stats.passesOk[w.spellSide as 0 | 1];
      if (sideBefore === 0 || sideBefore === 1) lostAt[third(depthOf(w.ball.x, sideBefore))]++;
    }
    // Le porteur, en jeu (pas le gardien) : est-il placé pour centrer ?
    const holder = w.owner && !w.restart && w.owner.i !== 0 ? w.teams[w.owner.s][w.owner.i] : null;
    const zoneNow = !!holder && !w.mustPass && crossFrom(holder.x, holder.y, w.owner!.s);
    if (holder) {
      owned += DT;
      const s = w.owner!.s;
      const line = offsideLine(w, s);
      if (w.teams[s].some((q, i) => i > 0 && !q.off && depthOf(q.x, s) > line + 0.15)) beyondTime += DT;
      if (crossFrom(holder.x, holder.y, w.owner!.s)) wideTime += DT;
      const fromAxis = Math.abs(holder.y - 34);
      if (fromAxis > 24) lanes.touch += DT;
      else if (fromAxis > 11) lanes.flank += DT;
      const depth = w.owner!.s === 0 ? holder.x : 105 - holder.x;
      if (depth < 35) zones.own += DT;
      else if (depth < 70) zones.middle += DT;
      else if (Math.abs(holder.y - 34) > 11) zones.finalWide += DT;
      else zones.finalCentre += DT;
    }
    if (visit) {
      const same: boolean = !!holder && holder.id === visit.id;
      if (!(same && zoneNow)) {
        const how = fresh.includes('cross')
          ? 'centre'
          : fresh.includes('shot') || fresh.includes('header')
            ? 'tir'
            : fresh.includes('pass')
              ? 'passe'
              : fresh.includes('clear')
                ? 'dégagement'
                : fresh.includes('tackle')
                  ? 'tacle subi'
                  : fresh.includes('foul')
                    ? 'faute subie'
                    : same && holder
                      ? Math.abs(holder.y - 34) <= 11
                        ? "repique dans l'axe"
                        : 'recule'
                      : 'autre';
        visits[how] = (visits[how] ?? 0) + 1;
        visitTime += (w.tick - visit.t) * DT;
        visit = null;
      }
    }
    if (!visit && zoneNow && holder) visit = { id: holder.id, s: w.owner!.s, t: w.tick };
    // Ses décisions (hors remises en jeu) prises de là.
    for (const t of w.trace) {
      if (restartPass) continue;
      const o = w.all.find((p) => p.id === t.id);
      if (!o || !crossFrom(o.x, o.y, t.s)) continue;
      wideDecisions++;
      if (t.options.some((x) => x.kind === 'cross')) wideWithCross++;
      wideChosen[t.chosen.kind] = (wideChosen[t.chosen.kind] ?? 0) + 1;
    }
    w.trace.length = 0;
  }
  const st = w.stats;
  total.throws += st.throws;
  total.corners += st.corners;
  total.goalKicks += st.goalKicks;
  total.freeKicks += st.fouls[0] + st.fouls[1] - st.penalties[0] - st.penalties[1];
  total.offsides += st.offsides[0] + st.offsides[1];
  total.crosses += st.crosses[0] + st.crosses[1];
  total.crossesOk += st.crossesOk[0] + st.crossesOk[1];
  total.spells += st.spells[0] + st.spells[1];
  total.goals += w.score[0] + w.score[1];
  total.shots += st.shots[0] + st.shots[1];
  total.onTarget += st.onTarget[0] + st.onTarget[1];
  total.passes += st.passes[0] + st.passes[1];
  total.passesOk += st.passesOk[0] + st.passesOk[1];
  total.headers += st.headers[0] + st.headers[1];
  headerGoals += st.headerGoals[0] + st.headerGoals[1];
  throughs += st.throughs[0] + st.throughs[1];
  intercepts += st.interceptions[0] + st.interceptions[1];
  spread += (st.spreadSum[0] + st.spreadSum[1]) / Math.max(1, st.spreadN[0] + st.spreadN[1]);
  room += (st.roomSum[0] + st.roomSum[1]) / Math.max(1, st.roomN[0] + st.roomN[1]);
  throughsOk += st.throughsOk[0] + st.throughsOk[1];
  dead += st.dead;
}

const per = (x: number, digits = 1): string => (x / N).toFixed(digits);
const share = (tally: Record<string, number>): string => {
  const sum = Object.values(tally).reduce((s, x) => s + x, 0);
  return Object.entries(tally)
    .sort((x, y) => y[1] - x[1])
    .map(([key, n]) => `${key} ${Math.round((100 * n) / Math.max(1, sum))} %`)
    .join(', ');
};
console.log(
  `\n${N} matchs : ${per(total.goals, 2)} buts (${per(headerGoals, 2)} de la tête), ${per(total.shots)} tirs (${per(total.onTarget)} cadrés, ${per(shotBlocks)} contrés, ${per(total.headers)} de la tête), ${per(total.passes, 0)} passes (${Math.round((100 * total.passesOk) / Math.max(1, total.passes))} % réussies)`,
);
console.log(
  `Le temps : ${per(inPlay / 60)} min de ballon en jeu, ${per(waiting / 60)} min à attendre une remise en jeu, ${per(dead / 60)} min d'arrêts de jeu sautés`,
);
console.log(
  `Par match : ${per(total.throws)} touches, ${per(total.corners)} corners, ${per(total.goalKicks)} six mètres, ${per(total.freeKicks)} coups francs, ${per(total.offsides)} hors-jeu`,
);
console.log(
  `Les centres : ${per(total.crosses)} par match, dont ${per(total.setCrosses)} sur coup de pied arrêté ; ${per(total.crossesOk)} gagnés par un coéquipier, ${per(crossBlocked)} contrés au départ`,
);
console.log(
  `Les hors-jeu : ${per(offsidePasses)} ballons joués vers un joueur hors jeu par match ; sifflés après ${share(offsideBy)} ; un joueur hors jeu ${((100 * beyondTime) / Math.max(1, owned)).toFixed(1)} % du temps de balle`,
);
console.log(`Devant le tireur, dans ses 5 m, l'adversaire le plus près de l'axe du tir : ${share(inFront)}`);
console.log(
  `  ${per(footShots)} tirs du pied en jeu par match ; contre au départ attendu ${per(blockC)} par match ; le mieux placé encore figé ${per(blockLocked)} fois`,
);
console.log(`Les passes coupées : ${per(intercepts)} interceptions par match, ${per(deflected)} passes déviées`);
console.log(
  `Les dégagements : ${per(clears)} par match ; les tacles gagnés : ${per(tackles)}, dont ${per(tacklesWide)} à moins de 8 m d'une ligne de touche ; ${per(heads)} têtes`,
);
console.log(
  `Les possessions : ${per(total.spells, 0)} par match, ${(inPlay / Math.max(1, total.spells)).toFixed(1)} s de ballon en jeu chacune ; gagnées par ${share(won)}`,
);
console.log('Ce qui fait sortir le ballon :');
console.log(`  touches : ${share(causes.throw)}`);
console.log(`  corners : ${share(causes.corner)}`);
console.log(`  six mètres : ${share(causes.goalkick)}`);
console.log(
  `Le porteur placé pour centrer : ${((100 * wideTime) / Math.max(1, owned)).toFixed(1)} % de son temps de balle, ${per(wideDecisions)} décisions par match (le centre possible dans ${Math.round((100 * wideWithCross) / Math.max(1, wideDecisions))} %)`,
);
console.log(`  il choisit : ${share(wideChosen as Record<string, number>)}`);
const visitN = Object.values(visits).reduce((s, x) => s + x, 0);
console.log(`  ${per(visitN)} passages par match, ${(visitTime / Math.max(1, visitN)).toFixed(1)} s chacun ; ils finissent par : ${share(visits)}`);
const pct = (x: number): string => `${Math.round((100 * x) / Math.max(1e-9, owned))} %`;
console.log(
  `Le temps de balle (joueurs de champ) : son tiers ${pct(zones.own)}, milieu ${pct(zones.middle)}, dernier tiers ${pct(zones.finalWide + zones.finalCentre)} (côtés ${pct(zones.finalWide)}, axe ${pct(zones.finalCentre)})`,
);
console.log(
  `En largeur : ${pct(lanes.touch)} à moins de 10 m d'une ligne de touche, ${pct(lanes.flank)} dans les couloirs, ${pct(owned - lanes.touch - lanes.flank)} dans l'axe`,
);
console.log(
  `L'équipe qui a le ballon s'étale sur ${(spread / N).toFixed(1)} m d'écart type en largeur ; le porteur a ${(room / N).toFixed(1)} m devant le défenseur le plus proche`,
);
const lengths = spellLengths.short + spellLengths.brief + spellLengths.medium + spellLengths.long;
const part = (x: number): string => `${Math.round((100 * x) / Math.max(1, lengths))} %`;
console.log(
  `La durée des possessions : moins de 2 s ${part(spellLengths.short)}, 2 à 5 s ${part(spellLengths.brief)}, 5 à 15 s ${part(spellLengths.medium)}, plus ${part(spellLengths.long)} ; ${per(spellsWithPass, 0)} par match avec une passe réussie`,
);
console.log(`Les passes en profondeur : ${per(throughs)} par match, ${Math.round((100 * throughsOk) / Math.max(1, throughs))} % réussies`);
const ok = passDir.forward + passDir.back + passDir.across;
const of = (x: number, sum: number): string => `${Math.round((100 * x) / Math.max(1, sum))} %`;
console.log(
  `Les passes réussies : vers l'avant ${of(passDir.forward, ok)}, en travers ${of(passDir.across, ok)}, en arrière ${of(passDir.back, ok)} ; ${(passDir.gain / Math.max(1, ok)).toFixed(1)} m gagnés en moyenne`,
);
const toSum = passTo.own + passTo.middle + passTo.final;
console.log(
  `  reçues dans son tiers ${of(passTo.own, toSum)}, au milieu ${of(passTo.middle, toSum)}, dans le dernier tiers ${of(passTo.final, toSum)}`,
);
const lostSum = lostAt.own + lostAt.middle + lostAt.final;
console.log(
  `Le ballon perdu : dans son tiers ${of(lostAt.own, lostSum)}, au milieu ${of(lostAt.middle, lostSum)}, dans le dernier tiers ${of(lostAt.final, lostSum)}`,
);
if (rethrown.length > 0)
  console.log(
    `Touches perdues aussitôt jouées : ${rethrown.length}, sorties ${Math.min(...rethrown)} à ${Math.max(...rethrown)} pas après la touche`,
  );
