// Les décisions des joueurs (étape 3 du noyau spatial).
//
// Le porteur du ballon pèse ses options une à une : chaque passe possible, conduire le ballon vers l'avant, le
// protéger, tirer, dégager. Pour chacune, il estime sa chance de réussir et ce qu'elle rapporte : la chance qu'elle mène
// à un but, moins celle qu'elle en coûte un si elle rate (le ballon perdu à cet endroit). Il choisit la meilleure, avec
// un peu d'hésitation : un joueur au sang-froid médiocre se trompe plus souvent d'option.
//
// Sans ballon, chacun cherche sa meilleure place : en attaque, un endroit démarqué, devant le porteur, sans trop
// s'éloigner de son poste ; en défense, un joueur presse le porteur, un autre couvre derrière lui, et les autres
// marquent l'attaquant le plus proche de leur zone, côté but.
//
// La tactique (bloc, pressing, consignes) est l'étape 4 ; les fautes et le hors-jeu, l'étape 5.

import { rnd } from '../rng';
import { stepBall } from './ball';
import { crossBall, kickTo, pass, passPoint, penaltyKick, pressurePenalty, pressureOn, shoot, shortSpot, throughPass, wideFreeKick } from './kicks';
import { BOX_SPOTS, defendOf, markLag, MIXED_ZONES, stayOf, UP_COUNT, upOf, ZONE_SPOTS, type CornerUp } from '../setPieces';
import { benchSpot, depthOf, offsideLine } from './rules';
import { ABILITY_EFFECT, mix } from '../abilities';
import type { RoleEffect } from '../roles';
import { TUNE } from './tune';
import { FOLLOW, GOAL_HALF, H, MID, W } from './pitch';
import { bodyOf, clamp, dirOf, emit, goalX, len, other, timeOf, type Body, type Option, type Ref, type Spatial } from './world';

/** Où un joueur veut aller, et à quelle part de sa vitesse de pointe. */
export interface Aim {
  x: number;
  y: number;
  k: number;
}

// ---------------------------------------------------------------------------
// Ce que vaut le terrain
// ---------------------------------------------------------------------------

/**
 * La chance qu'un ballon gardé à cet endroit mène à un but, pour l'équipe qui attaque vers `goalX(s)` : presque rien
 * dans son camp, un peu plus en approchant, et près du but, à peu près ce que rapporterait un tir pris de là.
 */
export function threat(x: number, y: number, s: 0 | 1): number {
  const d = len(goalX(s) - x, MID - y);
  // Le ballon passé plus près du but vaut moins qu'un tir pris de là : il faudra encore le contrôler, se retourner, tirer.
  return 0.004 + 0.05 / (1 + (d / 22) ** 2) + 0.5 * shotChance(x, y, s);
}

/** La chance de marquer d'un tir pris d'ici, avant qu'on sache si un défenseur ou le gardien est sur la trajectoire. */
export function shotChance(x: number, y: number, s: 0 | 1): number {
  const d = len(goalX(s) - x, MID - y);
  const ax = Math.abs(goalX(s) - x);
  const open = clamp(ax / Math.max(1, d), 0.1, 1);
  return clamp(0.55 * open * Math.exp(-d / 8.5), 0, 0.6);
}

// ---------------------------------------------------------------------------
// Ce que le joueur voit autour de lui
// ---------------------------------------------------------------------------

/** La distance de l'adversaire le plus proche d'un point. */
function openness(w: Spatial, s: 0 | 1, x: number, y: number): number {
  let near = Infinity;
  for (const q of w.teams[other(s)]) if (!q.off) near = Math.min(near, len(q.x - x, q.y - y));
  return near;
}

/**
 * La chance qu'un ballon envoyé de (x0, y0) vers (x1, y1) arrive sans être coupé.
 * Pour chaque adversaire, on compare le temps qu'il lui faut pour couper la trajectoire au temps que met le ballon.
 * `duel` : la chance de perdre le ballon quand un adversaire arrive à temps (1 pour une passe, qu'il coupe ;
 * moins pour un dribble, où il y a duel). Chaque adversaire sur le chemin est un duel de plus.
 * `screen` : le ballon va dans les pieds d'un coéquipier, qui fait écran au marqueur placé dans son dos ; ce marqueur ne
 * coupe pas la passe (il dispute le contrôle, ce que compte déjà la chance de contrôler), sinon en partie (`TUNE.screen`).
 */
function laneSafety(w: Spatial, s: 0 | 1, x0: number, y0: number, x1: number, y1: number, speed: number, high: boolean, field = false, duel = 1, screen = false): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.max(0.5, len(dx, dy));
  let safe = 1;
  const foes = w.teams[other(s)];
  // `field` : seuls les joueurs de champ comptent (pour un tir, le gardien est déjà dans la chance de marquer).
  for (let k = field ? 1 : 0; k < foes.length; k++) {
    const q = foes[k];
    if (q.off) continue;
    const raw = ((q.x - x0) * dx + (q.y - y0) * dy) / (d * d);
    const along = clamp(raw, 0, 1);
    const behind = screen && raw > 1 ? 1 - TUNE.screen : 1;
    if (behind <= 0) continue;
    // Un ballon par les airs ne peut être coupé qu'au départ ou à l'arrivée ; au départ, il file trop vite pour être coupé.
    if (high && along > 0.12 && along < 0.85) continue;
    if (d * along < 2.2) continue;
    const gap = len(q.x - (x0 + dx * along), q.y - (y0 + dy * along));
    const ballTime = (d * along) / speed;
    const runTime = Math.max(0, gap - 0.9) / q.top + 0.25;
    const margin = runTime - ballTime;
    if (margin < 0.4) safe *= 1 - (1 - clamp(0.15 + margin * 1.4, 0.03, 1)) * duel * behind;
  }
  return safe;
}

// ---------------------------------------------------------------------------
// Le porteur du ballon : ses options, et son choix
// ---------------------------------------------------------------------------

/**
 * La menace d'une position, compte tenu des défenseurs massés entre elle et le but : devant un bloc regroupé, garder le
 * ballon ou le passer ne mène pas loin, et il faut tenter sa chance autrement.
 */
function openThreat(w: Spatial, x: number, y: number, s: 0 | 1): number {
  const t = threat(x, y, s);
  if (t < 0.02) return t;
  return t * (0.35 + 0.65 * laneSafety(w, s, x, y, goalX(s), MID, 25, false, true));
}

/**
 * L'urgence d'une équipe selon le score, de −0,5 à 1 : nulle avant la 55e minute et tant que le score est nul ; ensuite
 * elle monte jusqu'à la 80e minute, positive pour l'équipe menée (pleine à deux buts d'écart), négative pour celle qui
 * mène (elle ferme le jeu).
 */
export function urgency(w: Spatial, s: 0 | 1): number {
  const diff = w.score[s] - w.score[other(s)];
  if (diff === 0) return 0;
  const late = clamp((timeOf(w) / 60 - 55) / 25, 0, 1);
  return diff < 0 ? late * (diff <= -2 ? 1 : 0.8) : -0.5 * late;
}

/**
 * La transition d'une équipe de contre-attaque, de 0 à sa force (`TUNE.counter`) : pleine au moment où elle récupère le
 * ballon dans le jeu, elle s'éteint en `TUNE.counterTime` secondes. Rien après une remise en jeu.
 */
export function transition(w: Spatial, s: 0 | 1): number {
  const plan = w.plans[s];
  if (plan.counter <= 0 || w.spellSide !== s || w.spellRestart) return 0;
  const t = (w.tick - w.spellStart) * 0.02;
  return t >= TUNE.counterTime ? 0 : plan.counter * (1 - t / TUNE.counterTime);
}

/** Ce que coûte le ballon perdu à cet endroit : la menace que l'adversaire en tire. */
const lossCost = (x: number, y: number, s: 0 | 1): number => threat(x, y, other(s)) * 1.1;
/** Le même coût, vu par une équipe : une équipe offensive le craint moins, une équipe défensive davantage. */
const lossFor = (w: Spatial, x: number, y: number, s: 0 | 1): number =>
  ((lossCost(x, y, s) / w.plans[s].risk) * (1 - TUNE.eager * impatience(w, s))) / (1 + 0.35 * urgency(w, s));

/**
 * L'impatience de l'équipe qui a le ballon, de 0 à 1 : elle monte quand la possession dure sans rien donner. Devant un
 * bloc regroupé, on finit par tenter une passe risquée, un centre ou un tir de loin, plutôt que de tourner sans fin.
 */
export function impatience(w: Spatial, s: 0 | 1): number {
  if (w.spellSide !== s) return 0;
  const t = (w.tick - w.spellStart) * 0.02;
  return clamp((t - TUNE.patience) / TUNE.patience, 0, 1);
}

/** Le porteur est-il placé pour centrer : sur un côté, à moins de 32 mètres de la ligne de but adverse ? */
export const crossFrom = (x: number, y: number, s: 0 | 1): boolean => Math.abs(goalX(s) - x) < 32 && Math.abs(y - MID) > 11;
/**
 * Les points de la surface visés par un centre, en mètres depuis la ligne de but et depuis l'axe (positif : du côté du
 * centreur) : le premier poteau, le point de penalty, le second poteau.
 */
const CROSS_SPOTS: readonly [number, number][] = [[6, 3], [11, 0], [7, -4]];

/** Toutes les options du porteur, chacune avec sa chance de réussir et ce qu'elle vaut. */
export function options(w: Spatial, r: Ref): Option[] {
  const p = bodyOf(w, r);
  const s = r.s;
  const dir = dirOf(s);
  const out: Option[] = [];
  const press = pressureOn(w, r);
  // Un ballon perdu sous la pression coûte plus cher : l'adversaire repart lancé.
  const here = openThreat(w, p.x, p.y, s);
  const lost = lossFor(w, p.x, p.y, s);
  const plan = w.plans[s];
  // La consigne « Passes » : sûres, il craint davantage de perdre le ballon, quoi qu'il fasse (passe, centre, conduite,
  // ballon protégé) ; risquées, moins, et il croit davantage à ses passes difficiles. (La crainte ne jouait que sur les
  // passes : le joueur à qui l'on demandait des passes sûres gardait le ballon plus longtemps, et le perdait plus souvent.)
  const care = roleOf(p).care ?? 1;
  const caution = roleOf(p).caution ?? 1;

  // --- Les passes, au sol ou par les airs, à chaque coéquipier ---
  // On ne sert pas un coéquipier nettement hors jeu (sauf sur une touche, un corner ou un six mètres, où il n'y en a pas) ;
  // à la limite, le passeur se trompe parfois.
  const exempt = w.taken === 'throw' || w.taken === 'corner' || w.taken === 'goalkick';
  const line = offsideLine(w, s);
  w.teams[s].forEach((m, j) => {
    if (j === r.i || m.off) return;
    if (!exempt && j !== 0 && depthOf(m.x, s) > line + 2) return;
    const to = { s, i: j };
    const at = passPoint(w, r, to);
    const d = len(at.x - p.x, at.y - p.y);
    if (d < 3 || d > 60) return;
    for (const high of d > 22 ? [false, true] : [false]) {
      const speed = high ? 17 : clamp(6.5 + d * 0.62, 8, 22);
      const lane = laneSafety(w, s, p.x, p.y, at.x, at.y, speed, high, false, 1, true);
      // Le receveur : démarqué, il contrôle ; serré, il risque de perdre le ballon aussitôt.
      const space = openness(w, s, at.x, at.y);
      const control = clamp(0.95 - (high ? 0.18 : 0) - d * 0.003 - (space < 2 ? 0.18 : 0) - (1 - m.touch) * 0.12, 0.3, 0.97);
      // Collé par un adversaire, il rate plus souvent sa passe, et il le sait.
      const prob = lane * control * clamp(0.98 - (1 - p.pass) * 0.15 - (press < 1.2 ? 0.15 : press < 2 ? 0.06 : 0), 0.5, 1);
      // Un gardien en possession est surtout une sécurité, pas une menace.
      // Un receveur serré de près aura du mal à en faire quelque chose.
      // La consigne de jeu court ou long : les passes de plus de 25 mètres valent plus, ou moins.
      const style = 1 + 0.25 * plan.direct * clamp((d - 25) / 15, -1, 1);
      const value = (j === 0 ? threat(at.x, at.y, s) * 0.5 : openThreat(w, at.x, at.y, s) * (space > 5 ? 1.1 : space > 2.5 ? 0.9 : 0.55)) * style;
      // Une passe ratée est le plus souvent coupée près du passeur quand on le presse : c'est là que le ballon serait perdu.
      const near = press < 2 ? 0.25 : 0.5;
      // Une consigne de passes sûres fait craindre davantage le ballon perdu ; une consigne de passes risquées moins, et le
      // passeur prête alors à sa passe difficile plus de chances qu'elle n'en a (`caution`).
      const pb = prob ** caution;
      const u = pb * value - (1 - pb) * lossFor(w, p.x + (at.x - p.x) * near, p.y + (at.y - p.y) * near, s) * care;
      out.push({ kind: 'pass', to: j, high, x: at.x, y: at.y, p: prob, u });
    }
  });

  // --- La passe en profondeur : dans l'espace derrière la défense, pour un coéquipier près de la ligne qui s'y lance ---
  // Juste après la récupération du ballon, une équipe de contre-attaque la cherche d'abord.
  const rush = transition(w, s);
  // Elle réussit si le coéquipier arrive au ballon avant tout adversaire, gardien compris (il sort).
  const foes = w.teams[other(s)];
  w.teams[s].forEach((m, j) => {
    if (j === 0 || j === r.i || m.off || (m.slot !== 'A' && m.slot !== 'M')) return;
    const md = depthOf(m.x, s);
    // Il doit être près de la ligne, sans être nettement hors jeu (le passeur le verrait). En contre-attaque, le coureur
    // part de plus loin.
    // Un passeur de métier (meneur, meneur reculé) voit aussi le coureur qui part de loin, et lance de plus loin.
    const far = rush > 0 || (roleOf(p).through ?? 1) > 1.2;
    if (md < line - (far ? 20 : 12) || (!exempt && md > line + 2)) return;
    const runTo = Math.min(line + 9, W - 7);
    if (runTo - md < 4) return;
    const tx = s === 0 ? runTo : W - runTo;
    const ty = clamp(m.y + (MID - m.y) * 0.3, 6, H - 6);
    const d = len(tx - p.x, ty - p.y);
    if (d < 8 || d > (far ? 55 : 45)) return;
    // Personne entre le coureur et le but, sinon le gardien : il file vers la surface. L'action vaut alors ce que vaut
    // un ballon à l'entrée de la surface, d'autant moins que la course est longue (les défenseurs reviennent). Sans
    // cela, le passeur ne voyait que ce que vaut l'endroit où arrive le ballon, au milieu du terrain : presque rien.
    let behind = 0;
    for (let k = 1; k < foes.length; k++) if (!foes[k].off && depthOf(foes[k].x, s) > runTo - 1) behind++;
    const end = W - 17;
    const alone = behind === 0 && runTo < end ? clamp(1 - (end - runTo) / 60, 0.3, 1) * TUNE.breakaway * (1 + rush) : 0;
    const gain = Math.max(threat(tx, ty, s), alone * threat(s === 0 ? end : W - end, MID + (ty - MID) * 0.4, s));
    const runTime = len(tx - m.x, ty - m.y) / m.top + 0.3;
    let foeTime = Infinity;
    // Un défenseur qui fait face au jeu, devant le point visé, doit d'abord se retourner.
    for (let k = 0; k < foes.length; k++) {
      const q = foes[k];
      if (q.off) continue;
      const turn = k > 0 && depthOf(q.x, s) < runTo ? mix(0.45, ABILITY_EFFECT.passeur.turn, p.gifts.passeur) : 0;
      foeTime = Math.min(foeTime, Math.max(0, len(q.x - tx, q.y - ty) - 1) / q.top + 0.2 + turn);
    }
    // Au sol, elle doit se faufiler entre les défenseurs ; lobée, elle passe par-dessus mais met plus de temps, et se
    // contrôle moins bien.
    const style = 1 + 0.25 * plan.direct * clamp((d - 25) / 15, -1, 1);
    for (const high of [false, true]) {
      const speed = high ? 17 : clamp(6.5 + d * 0.62, 8, 22);
      const ballTime = high ? d / 15 : d / (speed * 0.8);
      const margin = foeTime - Math.max(ballTime, runTime);
      const lane = laneSafety(w, s, p.x, p.y, tx, ty, speed, high);
      const prob = clamp(0.45 + margin * 0.45, 0.03, 0.85) * lane * clamp(0.98 - (1 - p.pass) * 0.2 - (high ? 0.1 : 0), 0.5, 1);
      // Un coureur lancé vers le but, avec le ballon devant lui : c'est une vraie occasion. Comme toute passe longue, elle
      // plaît davantage à une équipe qui joue long.
      const pb = prob ** caution;
      const u = (pb * gain * 1.15 * style - (1 - pb) * lossFor(w, tx, ty, s) * care) * (TUNE.through > 0 ? 1 : 0) - (TUNE.through > 0 ? 0 : 1);
      // Le goût du joueur pour cette passe la rend plus attirante quand elle vaut la peine, et moins repoussante quand elle
      // ne la vaut pas (multiplier une valeur négative la rendrait encore pire).
      const lean = roleOf(p).through ?? 1;
      if (TUNE.through > 0) out.push({ kind: 'through', to: j, high, x: tx, y: ty, p: prob, u: u * TUNE.through * (0.8 + 0.4 * p.vision) * (1 + 0.6 * rush) * (u > 0 ? lean : 1 / lean) });
    }
  });
  // --- Le centre : d'un côté, près de la surface adverse, par les airs vers un point de la surface ---
  // Il réussit si le ballon arrive, si le gardien ne le capte pas, et si un coéquipier gagne le duel aérien ; il vaut
  // alors une tête, moins dangereuse qu'un tir du pied. Raté, il ne coûte presque rien : le ballon est loin de son but.
  if (r.i !== 0 && crossFrom(p.x, p.y, s)) {
    const side = p.y < MID ? -1 : 1;
    const gx = goalX(s);
    const keeper = foes[0];
    // Sur un corner avec combinaison, un seul point : celui que l'entraîneur a demandé.
    const aim = w.taken === 'corner' && w.mustPass ? w.setPieces[s].aim : undefined;
    for (const [fx, fy] of aim && aim !== 'short' ? [AIM_POINT[aim]] : CROSS_SPOTS) {
      const tx = gx - dir * fx;
      const ty = MID + side * fy;
      const d = len(tx - p.x, ty - p.y);
      if (d < 8) continue;
      const flight = (2 * Math.min(8.5, 3 + d * 0.11)) / 9.81;
      // Le coéquipier qui peut y être le premier (pas un joueur nettement hors jeu, sauf sur un corner).
      let att = Infinity;
      let who = -1;
      w.teams[s].forEach((m, j) => {
        if (j === 0 || j === r.i || m.off) return;
        if (w.taken !== 'corner' && depthOf(m.x, s) > line + 2) return;
        const t = Math.max(0, len(tx - m.x, ty - m.y) - 1) / m.top;
        if (t < att) {
          att = t;
          who = j;
        }
      });
      if (who < 0) continue;
      let def = Infinity;
      let rival = -1;
      for (let k = 1; k < foes.length; k++) {
        const q = foes[k];
        if (q.off) continue;
        const t = Math.max(0, len(tx - q.x, ty - q.y) - 1) / q.top;
        if (t < def) {
          def = t;
          rival = k;
        }
      }
      // Le gardien sort sur un centre qui retombe près de son but, s'il y arrive à temps.
      const kt = keeper.off ? Infinity : Math.max(0, len(tx - keeper.x, ty - keeper.y) - 1.5) / keeper.top;
      const claim = fx < 8 ? (kt < Math.min(att, flight) - 0.3 ? 0.3 : 0.1) : 0.03;
      // Le duel aérien : celui qui est là avant le ballon a l'avantage ; si les deux y sont, le défenseur, qui fait
      // face au jeu, le gagne un peu plus souvent.
      const ta = Math.max(att, flight * 0.9);
      const td = Math.max(def, flight * 0.9);
      const m = w.teams[s][who];
      const q = rival > 0 ? foes[rival] : null;
      const win = clamp(0.4 + (td - ta) * 0.8 + (q ? 0.25 * (m.heading - q.heading) + 0.08 * (m.power - q.power) : 0.3), 0.08, 0.85);
      const deliver = clamp(0.88 - (1 - p.crossing) * 0.25 - pressurePenalty(press) - d * 0.004 + mix(0, ABILITY_EFFECT.centreur.deliver, p.gifts.centreur), 0.35, 0.95);
      // (Un défenseur collé à lui peut contrer le centre, voir `crossBlocker` : la pression qu'il met compte déjà dans
      // la qualité du centre, et le centreur ne renonce pas pour autant, comme dans le vrai football.)
      const prob = deliver * (1 - claim) * win;
      const head = shotChance(tx, ty, s) * 0.5;
      // Raté, il laisse souvent un second ballon ou un corner.
      const u = prob * head + (1 - prob) * 0.004 - (1 - prob) * lossFor(w, tx, ty, s) * care;
      // Une équipe qui joue large, ou long, centre plus volontiers ; une équipe qui joue court préfère construire.
      out.push({ kind: 'cross', to: who, high: true, x: tx, y: ty, p: prob, u: u * TUNE.cross * (0.7 + 0.3 * plan.width) * (1 + 0.25 * plan.direct) * (roleOf(p).cross ?? 1) });
    }
  }

  // --- Conduire le ballon : vers l'avant, ou en repiquant vers l'axe ---
  if (r.i !== 0) {
    for (const turn of [0, 0.5, -0.5]) {
      const ty = clamp(p.y + (MID - p.y) * 0.25 + turn * 12, 3, H - 3);
      const tx = clamp(p.x + dir * 9, 2, W - 2);
      // Un adversaire qui peut couper sa route ne lui prend pas le ballon à coup sûr : il y a duel,
      // d'autant plus souvent perdu que le porteur manque de toucher de balle.
      const keep = clamp(laneSafety(w, s, p.x, p.y, tx, ty, p.top * 0.85, false, false, (0.8 - 0.3 * p.touch) * mix(1, 0.8, p.gifts.dribbleur)), 0.05, 0.95);
      // Une consigne de dribbler plus (ou moins) rend la conduite plus (ou moins) tentante.
      const flair = roleOf(p).carry ?? 1;
      const u = keep * openThreat(w, tx, ty, s) * flair - ((1 - keep) * lost * care) / flair;
      out.push({ kind: 'carry', to: -1, high: false, x: tx, y: ty, p: keep, u });
    }
  }

  // --- Garder le ballon, le protéger : rien à gagner, seulement le risque de le perdre ---
  // Attendre a un prix : pendant ce temps, la défense se replace.
  const shield = clamp(0.35 + press * 0.18 + p.touch * 0.15 + p.power * 0.1, 0.2, 0.98);
  const eager = impatience(w, s);
  out.push({ kind: 'hold', to: -1, high: false, x: p.x, y: p.y, p: shield, u: 0.85 * (1 - 0.4 * eager) * shield * here * (roleOf(p).hold ?? 1) - (1 - shield) * lost * care });

  // --- Tirer ---
  const sc = shotChance(p.x, p.y, s);
  // On ne tente sa chance qu'à moins de 22 mètres environ : de plus loin, le gardien a le temps de voir venir.
  // L'impatience fait tenter sa chance de plus loin.
  // Face à un bloc regroupé devant son but, on tente sa chance de plus loin.
  const packed = clamp((38 - blockOf(w, other(s))) / 10, 0, 1);
  // Les capacités spéciales : la frappe de loin tente sa chance de plus loin ; le tireur de coups francs veut tirer le
  // sien ; le renard des surfaces sait ce qu'il vaut de près.
  const far = len(goalX(s) - p.x, MID - p.y);
  const longer = far > ABILITY_EFFECT.loin.beyond ? mix(1, ABILITY_EFFECT.loin.threshold, p.gifts.loin) : 1;
  const keen =
    (w.taken === 'freekick' ? mix(1, ABILITY_EFFECT.coupfranc.want, p.gifts.coupfranc) : 1) *
    (far < ABILITY_EFFECT.renard.within ? mix(1, 1.15, p.gifts.renard) : 1) *
    (far > ABILITY_EFFECT.loin.beyond ? mix(1, 1.2, p.gifts.loin) : 1);
  if (sc > TUNE.shotMin * (1 - 0.25 * eager) * (1 - TUNE.longShot * packed) * longer * (roleOf(p).shot ?? 1) && r.i !== 0) {
    const block = laneSafety(w, s, p.x, p.y, goalX(s), MID, 25, false, true);
    const prob = sc * (0.4 + 0.6 * block) * (0.75 + 0.2 * p.finish + 0.15 * p.calm) * (press < 1.5 ? 0.75 : 1) * keen;
    // Un tir qui ne rentre pas peut encore rapporter un corner ou un second ballon, et ne coûte presque rien :
    // l'adversaire repart de loin.
    // Une équipe offensive tente plus volontiers sa chance, une équipe défensive moins.
    out.push({ kind: 'shoot', to: -1, high: false, x: goalX(s), y: MID, p: prob, u: (prob + (1 - prob) * 0.006) * plan.risk ** 0.6 });
  }

  // --- Dégager loin devant : on renonce à garder le ballon, mais on l'éloigne de son but ---
  // C'est un geste de défense : le gardien, ou un joueur dans son camp, serré de près ou près de son but.
  // Il vise loin, mais pas dans la surface adverse : un dégagement n'est pas un centre. Un joueur de champ dégage vers le
  // côté où il se trouve, loin de l'axe, quitte à envoyer le ballon en touche ; le gardien, plus au centre.
  const own = (p.x - (s === 0 ? 0 : W)) * dir;
  if (r.i === 0 || (own < W / 2 && (press < 2.5 || own < 25))) {
    const wing = clamp(p.y + (p.y < MID ? -1 : 1) * TUNE.clearWide, 3, H - 3);
    const far = { x: clamp(p.x + dir * 40, 20, W - 20), y: r.i === 0 ? clamp(MID + (p.y - MID) * 0.5, 4, H - 4) : wing };
    out.push({ kind: 'clear', to: -1, high: true, x: far.x, y: far.y, p: 0.25, u: 0.25 * threat(far.x, far.y, s) - 0.75 * lossFor(w, far.x, far.y, s) });
  }

  return out;
}

/** Le porteur choisit : la meilleure option, avec une hésitation qui dépend de son sang-froid et de sa vision du jeu. */
export function choose(w: Spatial, r: Ref, opts: Option[]): Option {
  const p = bodyOf(w, r);
  // L'hésitation : un bruit ajouté à chaque valeur, à la mesure de ce qui est en jeu (au milieu du terrain, les options
  // ne valent que quelques millièmes ; près du but, quelques dixièmes). Un joueur calme se trompe de 10 % au plus, un
  // joueur nerveux de 40 %.
  let top = 0;
  for (const o of opts) top = Math.max(top, Math.abs(o.u));
  const doubt = (0.1 + 0.15 * (1 - p.calm) + 0.15 * (1 - p.vision)) * Math.max(0.002, top);
  let best = opts[0];
  let bestV = -Infinity;
  for (const o of opts) {
    const v = o.u + (rnd(w.rng) - 0.5) * 2 * doubt;
    if (v > bestV) {
      bestV = v;
      best = o;
    }
  }
  return best;
}

/**
 * Le porteur prend-il son temps plutôt que de jouer cette passe ? Oui s'il est libre de ses mouvements (personne à moins
 * de 2,5 mètres) et s'il n'a pas le ballon depuis longtemps (`TUNE.dwell` secondes, plus ou moins selon le rythme de son
 * équipe). Une passe en profondeur, un centre ou un tir se jouent sans attendre ; une remise en jeu, la relance du gardien
 * et la contre-attaque qui suit une récupération aussi. Et près du but adverse (`TUNE.dwellEnd` mètres), le jeu s'accélère :
 * on n'y prend plus son temps.
 */
function settles(w: Spatial, r: Ref, press: number): boolean {
  if (TUNE.dwell <= 0 || w.mustPass || r.i === 0 || press < 2.5 || transition(w, r.s) > 0) return false;
  if (depthOf(bodyOf(w, r).x, r.s) > W - TUNE.dwellEnd) return false;
  return w.held < (TUNE.dwell * w.plans[r.s].tempo) / 0.65;
}

/**
 * La conduite tranquille : quelques mètres au pas (`TUNE.stroll`, la part de sa vitesse de pointe), vers l'avant
 * ou en biais, du côté où il a le plus d'espace. Sans cinq mètres libres devant lui, il reste où il est et protège son
 * ballon : il n'entre pas balle au pied dans un bloc qui l'attend.
 */
function stroll(w: Spatial, r: Ref): Option {
  const p = bodyOf(w, r);
  const dir = dirOf(r.s);
  let best: Option = { kind: 'hold', to: -1, high: false, x: p.x, y: p.y, p: 1, u: 0 };
  let room = 5;
  for (const [fx, fy, liking] of [[5, 0, 1.15], [3.5, 3.5, 1], [3.5, -3.5, 1]] as const) {
    const x = clamp(p.x + dir * fx, 2, W - 2);
    const y = clamp(p.y + fy, 3, H - 3);
    const space = Math.min(12, openness(w, r.s, x, y)) * liking;
    if (space > room) {
      room = space;
      best = { kind: 'carry', to: -1, high: false, slow: true, x, y, p: 1, u: 0 };
    }
  }
  return best;
}

/** Ce que fait le porteur du ballon à cet instant. */
export function act(w: Spatial): void {
  const r = w.owner;
  if (!r) return;
  const p = bodyOf(w, r);
  // Une remise en jeu se joue d'une passe, après un court instant. En jeu, il faut d'abord contrôler et lever la tête :
  // plus longtemps si personne ne le presse, le temps de voir le jeu.
  const press = pressureOn(w, r);
  if (w.held < (w.mustPass ? 0.3 : r.i === 0 ? 0.9 : press < 2.5 ? 0.3 : w.plans[r.s].tempo)) return;
  // Il réfléchit cinq fois par seconde, et aussitôt si un adversaire arrive sur lui.
  if (w.tick - w.thinkAt < (press < 2 ? 3 : 10) && w.plan) return;
  w.thinkAt = w.tick;

  // Le penalty se tire, sans réfléchir davantage.
  if (w.taken === 'penalty') {
    penaltyKick(w, r);
    return;
  }
  // Un coup de pied arrêté joué selon la consigne de l'entraîneur.
  const order = w.order;
  if (order && w.mustPass && order.s === r.s) {
    w.order = null;
    if (order.kind === 'shoot') {
      shoot(w, r);
      return;
    }
    if (order.to !== undefined && order.x !== undefined && order.y !== undefined && order.to !== r.i && !w.teams[r.s][order.to]?.off) {
      crossBall(w, r, { s: r.s, i: order.to }, order.x, order.y);
      return;
    }
  }
  // Un coup franc bien placé que le tireur a décidé de frapper (voir `directChance`).
  if (w.taken === 'freekick' && w.mustPass && w.direct && r.i !== 0) {
    shoot(w, r);
    return;
  }
  let opts = options(w, r);
  // Une remise en jeu se joue d'une passe, sauf un coup franc direct, qu'on peut aussi tirer au but.
  // Un corner ou un coup franc sur un côté peut aussi se centrer.
  if (w.mustPass) opts = opts.filter((o) => o.kind === 'pass' || o.kind === 'clear' || (o.kind === 'shoot' && w.taken === 'freekick') || (o.kind === 'cross' && (w.taken === 'corner' || w.taken === 'freekick')));
  if (r.i === 0) opts = opts.filter((o) => o.kind !== 'carry' && o.kind !== 'shoot');
  // La combinaison sur corner : le centre va où l'entraîneur l'a demandé, ou le tireur sert le coéquipier venu près de lui.
  if (w.taken === 'corner' && w.mustPass) opts = cornerRoutine(w, r, opts);
  // Le coup franc sur un côté : centré, ou joué court vers le coéquipier venu près du ballon.
  if (w.taken === 'freekick' && w.mustPass) opts = wideRoutine(w, r, opts);
  // Des passes sûres : s'il a une passe assez sûre qui ne le fait pas reculer (voir `RoleEffect.sure`), il ne tente pas
  // les plus risquées. Sans cela, il ne les craignait guère : loin de son but, un ballon perdu ne coûte presque rien, et
  // la passe vers l'avant valait toujours mieux que la passe sûre. Une passe sûre en retrait ne compte pas : le milieu qui
  // rendait sans cesse le ballon à ses défenseurs leur laissait le risque, et l'équipe tirait moins sans encaisser moins.
  const sure = roleOf(p).sure;
  const back = (o: Option): boolean => (o.x - p.x) * dirOf(r.s) < -3;
  if (sure && !w.mustPass && opts.some((o) => o.kind === 'pass' && o.p >= sure && !back(o))) opts = opts.filter((o) => (o.kind !== 'pass' && o.kind !== 'through') || o.p >= sure);
  let pick = choose(w, r, opts);
  // Rien ne presse : il garde le ballon et avance au pas, le temps de voir le jeu.
  if (pick.kind === 'pass' && settles(w, r, press)) pick = stroll(w, r);
  if (w.trace) {
    const top = [...opts].sort((a, b) => b.u - a.u).slice(0, 5);
    w.trace.push({ tick: w.tick, s: r.s, id: p.id, options: top, chosen: pick });
  }

  switch (pick.kind) {
    case 'pass':
      pass(w, r, { s: r.s, i: pick.to }, pick.high);
      return;
    case 'through':
      throughPass(w, r, { s: r.s, i: pick.to }, pick.x, pick.y, pick.high);
      return;
    case 'cross':
      crossBall(w, r, { s: r.s, i: pick.to }, pick.x, pick.y);
      return;
    case 'shoot':
      shoot(w, r);
      return;
    case 'clear':
      kickTo(w, r, pick.x, pick.y, null, true);
      emit(w, 'clear', r);
      return;
    case 'carry':
      w.plan = pick.slow ? { x: pick.x, y: pick.y, k: TUNE.stroll } : { x: pick.x, y: pick.y };
      return;
    default:
      // Il protège le ballon : il ralentit, face à son adversaire.
      w.plan = { x: p.x - dirOf(r.s) * 0.5, y: p.y };
  }
}

// ---------------------------------------------------------------------------
// Sans le ballon : où chacun va
// ---------------------------------------------------------------------------

/** La phase de jeu d'une équipe : elle a le ballon, elle défend, ou le ballon est libre ou arrêté. */
type Phase = 'attack' | 'defend' | 'other';

/**
 * Écrit dans `a` la place d'un joueur de champ : celle de sa formation, qui coulisse avec le ballon, selon la tactique.
 * En défense, le bloc se resserre autour de son centre ; en attaque, il s'écarte ; toujours, il se tient à la hauteur
 * voulue. `push` : ce que la phase ajoute (on monte quand on a le ballon, on recule quand on défend).
 */
function postInto(a: Aim, w: Spatial, s: 0 | 1, p: Body, phase: Phase, push: number): Aim {
  const plan = w.plans[s];
  let x = p.ax;
  let y = p.ay;
  if (phase === 'defend') {
    const mx = w.centre[s];
    x = mx + (p.ax - mx) * plan.compact;
    y = MID + (p.ay - MID) * (0.6 + 0.4 * plan.compact);
  } else if (phase === 'attack') y = MID + (p.ay - MID) * plan.width * (1 + 0.2 * impatience(w, s)) * (roleOf(p).width ?? 1);
  // La hauteur de la défense ne concerne que l'équipe qui défend : quand elle a le ballon, ses attaquants ne s'en
  // trouvent pas plus près du but adverse.
  // Face à un bloc qui attend devant son but, l'équipe qui a le ballon monte dans l'espace qu'on lui laisse : ses
  // attaquants vont jusqu'à la ligne des défenseurs adverses, au lieu d'attendre loin derrière. Un adversaire qui sort
  // presser, lui, ne laisse pas cet espace.
  let squeeze = 0;
  // Une possession qui ne mène à rien finit par faire monter tout le monde : l'équipe s'écarte et pousse vers le but.
  const surge = (phase === 'attack' ? TUNE.surge * impatience(w, s) : 0) + TUNE.urgency * urgency(w, s) * (phase === 'attack' ? 1 : 0.5);
  if (phase === 'attack') {
    const deep = clamp((38 - blockOf(w, other(s))) / 10, 0, 1);
    if (deep > 0) {
      const front = 63 + (depthOf(w.ball.x, s) - W / 2) * FOLLOW.A + push + plan.attack;
      // Face à une équipe de contre-attaque, qui laisse un attaquant devant, on monte moins : on garde du monde derrière.
      const wary = w.plans[other(s)].stayUp ? TUNE.wary : 1;
      squeeze = Math.max(0, offsideLine(w, s) - 3 - front) * TUNE.squeeze * deep * wary;
    }
  }
  // Son rôle : il monte ou reste en retrait quand l'équipe attaque, il recule d'un cran quand elle défend.
  const R = roleOf(p);
  const lean = phase === 'attack' ? (R.attack ?? 0) : phase === 'defend' ? (R.defend ?? 0) : 0;
  a.x = x + (w.ball.x - W / 2) * FOLLOW[p.slot] + dirOf(s) * (push + squeeze + surge + lean + (phase === 'attack' ? plan.attack : plan.line));
  a.y = clamp(y + (w.ball.y - MID) * (p.slot === 'G' ? 0.08 : 0.22), 1.5, H - 1.5);
  // Son allure : il trottine vers une place proche, et ne court à fond que vers une place lointaine.
  a.k = paceTo(p, a.x, a.y, 1, TUNE.jogFar * (phase === 'defend' ? 0.6 : 1));
  return a;
}

/**
 * L'allure d'un joueur vers un point qui ne presse pas : le trot (`TUNE.jog`, la part de sa vitesse de pointe) s'il est à
 * trois mètres, jusqu'à `most` s'il est à `reach` mètres ou plus. Avec `TUNE.jog` à 1, toujours `most`.
 */
function paceTo(p: Body, x: number, y: number, most: number, reach: number): number {
  if (TUNE.jog >= most) return most;
  return clamp(TUNE.jog + ((most - TUNE.jog) * (len(x - p.x, y - p.y) - 3)) / Math.max(1, reach - 3), TUNE.jog, most);
}
/** Ce que le rôle d'un joueur et ses consignes individuelles changent à son jeu (voir roles.ts) ; sans eux, rien. */
const roleOf = (p: Body): RoleEffect => p.play;

/**
 * Le joueur qui reste devant quand une équipe de contre-attaque défend : son attaquant le plus avancé dans la formation
 * (le dernier, celui qui donne le coup d'envoi), s'il est encore sur le terrain. Les autres reviennent défendre.
 */
function isOutlet(w: Spatial, s: 0 | 1, i: number): boolean {
  if (!w.plans[s].stayUp) return false;
  // Le plus avancé dans la formation (l'avant-centre plutôt qu'un ailier) ; à égalité, le dernier de la formation.
  const team = w.teams[s];
  let pick = -1;
  let top = -Infinity;
  for (let k = 1; k < team.length; k++) {
    if (team[k].off || team[k].slot !== 'A') continue;
    const depth = depthOf(team[k].ax, s);
    if (depth >= top) {
      top = depth;
      pick = k;
    }
  }
  return pick === i;
}

/**
 * L'attaquant d'une équipe de contre-attaque, quand elle défend : il reste devant, à la hauteur de la dernière ligne
 * adverse (sans se mettre hors jeu), jamais plus bas que cinq mètres dans le camp adverse, dans son couloir, prêt à
 * partir dès que le ballon est récupéré.
 */
function outletInto(a: Aim, w: Spatial, s: 0 | 1, p: Body): Aim {
  const depth = clamp(offsideLine(w, s) - 1, W / 2 + 5, W - 20);
  a.x = s === 0 ? depth : W - depth;
  a.y = clamp(MID + (p.ay - MID) * 0.8 + (w.ball.y - MID) * 0.25, 4, H - 4);
  a.k = 0.75;
  return a;
}

/** La hauteur d'un bloc : la distance moyenne de son but à ses joueurs de champ (un bloc bas : 25 à 30 m). */
function blockOf(w: Spatial, s: 0 | 1): number {
  const own = s === 0 ? 0 : W;
  let sum = 0;
  let n = 0;
  for (let i = 1; i < w.teams[s].length; i++) {
    const q = w.teams[s][i];
    if (q.off) continue;
    sum += Math.abs(q.x - own);
    n++;
  }
  return n > 0 ? sum / n : W / 2;
}

/** Sa place dans la formation, dans un nouvel objet (pour les calculs faits de temps en temps). */
const post = (w: Spatial, s: 0 | 1, p: Body, phase: Phase, push: number): Aim => postInto({ x: 0, y: 0, k: 1 }, w, s, p, phase, push);

/** Écrit dans `a` la place du gardien : sur la ligne qui va du ballon au centre de son but, d'autant plus avancé que le ballon est loin. */
function keeperInto(a: Aim, w: Spatial, s: 0 | 1): Aim {
  const gx = s === 0 ? 0 : W;
  const dx = w.ball.x - gx;
  const dy = w.ball.y - MID;
  const d = Math.max(1, len(dx, dy));
  const out = clamp(d * 0.12, 1.2, 6);
  a.x = gx + (dx / d) * out;
  a.y = MID + (dy / d) * out;
  a.k = 1;
  return a;
}

/** Le premier point de la course du ballon où ce joueur peut arriver à temps, et quand. */
function meet(w: Spatial, p: Body): { x: number; y: number; t: number } {
  // Sur un centre ou un long ballon, on va le chercher de la tête.
  const top = w.kick?.cross || w.kick?.lofted ? 2.4 : 1.3;
  for (const q of w.path) {
    if (q.z >= top) continue;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    // Comparer les carrés évite une racine carrée par point.
    const reach = (q.t + 0.15) * p.top;
    if (dx * dx + dy * dy <= reach * reach) return q;
  }
  const end = w.path.length > 0 ? w.path[w.path.length - 1] : { x: w.ball.x, y: w.ball.y, t: 0 };
  return { x: end.x, y: end.y, t: end.t + len(end.x - p.x, end.y - p.y) / p.top };
}

/**
 * Recalcule où sera le ballon dans les trois secondes qui viennent, si personne ne le touche ; puis, pour chaque équipe,
 * qui va le chercher et où, et où il franchirait la ligne de but. Fait dès que la course du ballon change, et sinon
 * cinq fois par seconde.
 */
export function foresee(w: Spatial): void {
  const b = { ...w.ball };
  w.path = [];
  for (let k = 1; k <= 30; k++) {
    for (let i = 0; i < 5; i++) stepBall(b);
    if (b.x < 0 || b.x > W || b.y < 0 || b.y > H) break;
    w.path.push({ x: b.x, y: b.y, z: b.z, t: k * 0.1 });
  }
  w.pathAt = w.tick;
  for (const s of [0, 1] as const) {
    const team = w.teams[s];
    // Celui à qui la passe est destinée va la chercher ; sinon, le joueur de champ qui peut y être le premier.
    let chaser = w.kick && w.kick.to && w.kick.to.s === s ? w.kick.to.i : -1;
    let spot = chaser > 0 ? meet(w, team[chaser]) : null;
    if (chaser <= 0) {
      let best = Infinity;
      for (let i = 1; i < team.length; i++) {
        if (team[i].off) continue;
        const m = meet(w, team[i]);
        if (m.t < best) {
          best = m.t;
          chaser = i;
          spot = m;
        }
      }
    }
    // Le gardien sort au-devant d'un ballon d'adversaire qui file vers sa zone (une passe en profondeur, un long ballon)
    // s'il y arrive au moins aussi tôt que ses défenseurs.
    const keeper = team[0];
    if (!keeper.off && w.last && w.last.s !== s) {
      const km = meet(w, keeper);
      const own = s === 0 ? 0 : W;
      // Sur un centre, il ne sort que dans sa petite surface ou presque. Un gardien sûr de ses sorties va plus loin.
      const zone = w.kick?.cross ? 5 + 4 * keeper.rush : 16 + 12 * keeper.rush + mix(0, ABILITY_EFFECT.libero.reach, keeper.gifts.libero);
      if (Math.abs(km.x - own) < zone && Math.abs(km.y - MID) < 24 && (!spot || km.t <= (chaser > 0 ? meet(w, team[chaser]).t : Infinity) + 0.2)) {
        chaser = 0;
        spot = km;
      }
    }
    w.chase[s] = spot && chaser >= 0 ? { i: chaser, x: spot.x, y: spot.y } : null;
    const mine = s === 0 ? 0 : W;
    const cross = w.path.find((q) => Math.abs(q.x - mine) < 2.5 && Math.abs(q.y - MID) < GOAL_HALF + 2);
    w.cross[s] = cross ? cross.y : null;
  }
}

/**
 * Un attaquant sans ballon cherche sa place : parmi quelques points autour de son poste, celui qui est le plus
 * menaçant, démarqué, et qu'on peut lui servir sans que la passe soit coupée.
 */
function findSpace(w: Spatial, s: 0 | 1, i: number, from: Body): void {
  const p = w.teams[s][i];
  const base = post(w, s, p, 'attack', 6);
  const dir = dirOf(s);
  let best = -Infinity;
  // On ne se place pas hors jeu : pas au-delà de la ligne des défenseurs. Un attaquant tente parfois un appel à la
  // limite, quitte à être signalé hors jeu.
  const line = offsideLine(w, s) + (p.slot === 'A' && rnd(w.rng) < 0.3 ? 1.2 : -0.6);
  // L'avant-centre essaie aussi de se placer à la limite, à l'épaule du dernier défenseur.
  const shoulder = p.slot === 'A' ? (s === 0 ? line : W - line) - base.x : -Infinity;
  const spots = p.slot === 'A' ? [...SPOTS, [shoulder * dir, 0], [shoulder * dir, 5], [shoulder * dir, -5]] : SPOTS;
  for (const [fx, fy] of spots) {
    let x = clamp(base.x + dir * fx, 2, W - 2);
    if (depthOf(x, s) > line) x = s === 0 ? line : W - line;
    const y = clamp(base.y + fy, 2, H - 2);
    const space = openness(w, s, x, y);
    const lane = laneSafety(w, s, from.x, from.y, x, y, 16, false);
    // On ne s'éloigne pas trop de son poste : l'équipe doit garder sa forme.
    // (Son poste, tel que son rôle le veut : plus haut ou plus bas, plus large ou plus dans l'axe. L'écart se compte
    // depuis sa place de formation, sans la montée de l'équipe ni la consigne d'attaque : compté depuis sa place
    // d'attaque, chacun se plaçait plus haut, et l'équipe qui a le ballon écrasait la contre-attaque et le bloc bas,
    // voir le douzième tour dans docs/noyau-spatial.md.)
    const drift = len(x - p.ax - (w.ball.x - W / 2) * FOLLOW[p.slot] - dir * (roleOf(p).attack ?? 0), y - MID - (p.ay - MID) * (roleOf(p).width ?? 1)) * 0.003;
    const v = threat(x, y, s) * (0.4 + 0.6 * lane) + Math.min(space, 8) * 0.004 - drift;
    if (v > best) {
      best = v;
      p.gx = x;
      p.gy = y;
    }
  }
}
/** Les places essayées par un attaquant autour de son poste : en mètres, vers l'avant puis en largeur. */
const SPOTS: readonly [number, number][] = [[0, 0], [7, 0], [12, 0], [4, 7], [4, -7], [-5, 0], [8, 10], [8, -10]];

/**
 * L'équipe qui défend se répartit les rôles : le plus rapide à atteindre le porteur presse, le suivant couvre, et les
 * autres marquent chacun l'attaquant le plus menaçant de leur zone.
 */
function assignDefence(w: Spatial, s: 0 | 1, o: Body): void {
  const team = w.teams[s];
  const foes = w.teams[other(s)];
  const roles = w.roles[s];
  let presser = -1;
  let cover = -1;
  let best = Infinity;
  let next = Infinity;
  for (let i = 1; i < team.length; i++) {
    // Un défenseur de couverture ne sort jamais presser ; un stoppeur y va plus volontiers.
    if (team[i].off || isOutlet(w, s, i) || roleOf(team[i]).noPress) continue;
    const t = (len(o.x - team[i].x, o.y - team[i].y) / team[i].top) * (roleOf(team[i]).pressEager ?? 1);
    if (t < best) {
      next = best;
      cover = presser;
      best = t;
      presser = i;
    } else if (t < next) {
      next = t;
      cover = i;
    }
  }
  // Le pressing : on ne va chercher le porteur que s'il est assez près de son but (pressing bas : seulement près du
  // sien) ; sur un pressing à deux, le second joueur le plus proche y va aussi, et un troisième couvre.
  const plan = w.plans[s];
  const ownGoal = s === 0 ? 0 : W;
  // Un joueur à qui l'on demande de presser plus sort le chercher plus haut ; moins, il attend qu'il approche.
  const reach = presser > 0 ? (roleOf(team[presser]).pressReach ?? 0) : 0;
  const engage = Math.abs(o.x - ownGoal) <= plan.pressFrom + reach;
  roles.presser = engage ? presser : -1;
  roles.presser2 = -1;
  roles.cover = cover;
  // Le second presseur ne sort que pour harceler la relance adverse, près du but de l'adversaire.
  if (engage && plan.pressers > 1 && Math.abs(o.x - (s === 0 ? W : 0)) < 45) {
    let third = -1;
    let t3 = Infinity;
    for (let i = 1; i < team.length; i++) {
      if (team[i].off) continue;
      if (i === presser || i === cover) continue;
      const t = len(o.x - team[i].x, o.y - team[i].y) / team[i].top;
      if (t < t3) {
        t3 = t;
        third = i;
      }
    }
    roles.presser2 = cover;
    roles.cover = third;
  }
  // Chacun prend l'attaquant libre le plus menaçant près de sa zone ; un attaquant n'est marqué qu'une fois.
  roles.marks.length = team.length;
  roles.marks.fill(-1);
  let taken = 0;
  for (let i = 1; i < team.length; i++) {
    if (team[i].off) continue;
    if (i === roles.presser || i === roles.presser2 || i === roles.cover) continue;
    // L'avant-centre d'une équipe de contre-attaque ne marque personne : il reste devant.
    if (isOutlet(w, s, i)) continue;
    const home = post(w, s, team[i], 'defend', -3);
    let pick = -1;
    let top = 0.002;
    for (let j = 1; j < foes.length; j++) {
      const f = foes[j];
      if (f.off || taken & (1 << j) || (f.x === o.x && f.y === o.y)) continue;
      const d = len(f.x - home.x, f.y - home.y);
      if (d > 16) continue;
      const v = threat(f.x, f.y, other(s)) / (1 + d / 6);
      if (v > top) {
        top = v;
        pick = j;
      }
    }
    if (pick >= 0) taken |= 1 << pick;
    roles.marks[i] = pick;
  }
}

/** Les places voulues, gardées d'un pas à l'autre : on les réécrit au lieu d'en créer de nouvelles. */
const scratch: [Aim[], Aim[]] = [[], []];
const slot = (out: Aim[], i: number): Aim => (out[i] ??= { x: 0, y: 0, k: 1 });
const put = (out: Aim[], i: number, x: number, y: number, k: number): void => {
  const a = slot(out, i);
  a.x = x;
  a.y = y;
  a.k = k;
};

/** Où chacun veut aller à cet instant. */
export function aims(w: Spatial): [Aim[], Aim[]] {
  const r = w.restart;
  // Les places se cherchent cinq fois par seconde ; entre deux, chacun garde son idée.
  const rethink = w.tick % 10 === 0;
  for (const s of [0, 1] as const) {
    const team = w.teams[s];
    const out = scratch[s];
    if (out.length > team.length) out.length = team.length;
    const dir = dirOf(s);

    if (r) {
      // Remise en jeu : celui qui la joue va au ballon, les autres se placent ; l'adversaire reste à distance.
      const goal = goalX(r.s);
      // Sur un coup franc proche du but, les trois défenseurs les plus proches font le mur.
      const wall = s !== r.s && r.kind === 'freekick' && Math.abs(goal - r.x) < 32 ? wallOf(w, s, r.x, r.y, goal) : null;
      let cornerBox: number[] | null = null;
      let guard: Guard | null = null;
      // Un corner, ou un coup franc sur un côté que l'équipe va centrer : ses grands montent dans la surface. L'adversaire
      // défend la sienne (en zone, à la culotte ou mixte, avec un, deux ou aucun joueur laissé devant) sur tout corner et
      // tout coup franc sur un côté, centré ou non : il ne sait pas ce que l'équipe va en faire. (Avant, il ne la défendait
      // que si elle allait centrer, et le coup franc joué court trouvait un attaquant seul près du point de penalty.)
      const setPiece = r.kind === 'corner' || r.cross === true;
      const guarded = setPiece || (r.kind === 'freekick' && wideFreeKick(r.s, r.x, r.y));
      const fk = r.kind !== 'corner';
      for (let i = 0; i < team.length; i++) {
        if (s === r.s && i === r.taker) {
          put(out, i, r.x, r.y, 1);
          continue;
        }
        // Sur un penalty, le gardien attend sur sa ligne.
        if (r.kind === 'penalty' && s !== r.s && i === 0) {
          put(out, i, goal - dirOf(r.s) * 0.3, MID, 1);
          continue;
        }
        const brick = wall?.get(i);
        if (brick) {
          put(out, i, brick.x, brick.y, 1);
          continue;
        }
        // Le coéquipier d'un corner joué à deux, ou d'un coup franc joué court, vient près du ballon.
        if (s === r.s && i === r.mate) {
          const [mx, my] = shortSpot(s, r.x, r.y);
          put(out, i, mx, my, 1);
          continue;
        }
        // Sur un corner, l'équipe qui le tire envoie ses attaquants, deux défenseurs et un milieu dans la surface (plus ou
        // moins selon sa consigne) ; l'autre défend devant son but.
        // Un coup franc sur un côté joué court : un coéquipier vient près du ballon, les attaquants et le milieu le plus
        // avancé montent dans la surface, mais pas les défenseurs centraux, qui restent couvrir. (Avant, personne ne
        // montait : le coéquipier n'avait personne à servir, et l'équipe gardait le ballon sans menacer.)
        const shortWide = s === r.s && r.kind === 'freekick' && r.mate !== undefined;
        if (s === r.s ? setPiece || shortWide : guarded) {
          // Le gardien monté pour le dernier corner se poste au point de penalty.
          if (!fk && s === r.s && i === 0 && w.order?.keeperUp && w.order.s === s) {
            put(out, i, goal - dirOf(r.s) * 9, MID + (r.y < MID ? 2 : -2), 1);
            continue;
          }
          if (s === r.s) {
            const k = (cornerBox ??= shortWide ? runners(w, s, false, r.taker, r.mate ?? -1) : cornerRunners(w, s, r.taker, r.mate ?? -1, fk)).indexOf(i);
            if (k >= 0) {
              // Sur un coup franc, le hors-jeu compte : chacun se poste à la hauteur du dernier défenseur, pas plus loin.
              boxInto(slot(out, i), s, k, r.y, fk ? offsideLine(w, s) : Infinity, true, fk ? undefined : aimedAt(w, s, k));
              continue;
            }
          } else if (i > 0) {
            guard ??= cornerGuard(w, s, cornerRunners(w, r.s, r.taker, r.mate ?? -1, fk), wall);
            if (guardInto(slot(out, i), w, i, guard, r.s, r)) continue;
          }
        }
        const a = i === 0 ? keeperInto(slot(out, i), w, s) : postInto(slot(out, i), w, s, team[i], 'other', 0);
        if (r.kind === 'kickoff') a.x = s === 0 ? Math.min(a.x, W / 2 - 1) : Math.max(a.x, W / 2 + 1);
        // Sur un penalty, tous les autres attendent hors de la surface.
        if (r.kind === 'penalty' && i !== 0 && Math.abs(a.x - goal) < 18) a.x = goal - dirOf(r.s) * 18;
        if (s !== r.s) {
          const d = len(a.x - r.x, a.y - r.y);
          if (d < 9.15) {
            const ux = d > 1e-6 ? (a.x - r.x) / d : -dir;
            const uy = d > 1e-6 ? (a.y - r.y) / d : 0;
            a.x = r.x + ux * 9.15;
            a.y = r.y + uy * 9.15;
          }
        }
      }
      continue;
    }

    if (w.owner) {
      const o = bodyOf(w, w.owner);
      if (w.owner.s === s) {
        // Son équipe a le ballon : le porteur suit son plan, les autres cherchent à se démarquer. Quand le porteur a du
        // temps au milieu du terrain et qu'il y a de l'espace derrière la défense, l'avant-centre lance son appel :
        // il file jusqu'à la ligne des défenseurs, prêt à recevoir la passe en profondeur.
        const lineD = offsideLine(w, s);
        // En contre-attaque, juste après la récupération, les attaquants plongent même si le porteur est pressé.
        const rush = transition(w, s) > 0;
        const run = w.owner.i !== 0 && (rush ? depthOf(o.x, s) < lineD - 5 && W - lineD > 12 : depthOf(o.x, s) < lineD - 12 && W - lineD > 22 && pressureOn(w, w.owner) > 3);
        const deep = w.owner.i !== 0 && depthOf(o.x, s) < lineD - 5 && W - lineD > 14 && pressureOn(w, w.owner) > 1.2;
        // Un coéquipier a le ballon sur un côté, dans le camp adverse : il pourra centrer, et les attaquants, avec un
        // milieu, filent dans la surface.
        const box = w.owner.i !== 0 && Math.abs(goalX(s) - o.x) < 45 && Math.abs(o.y - MID) > 9 ? runners(w, s, false, w.owner.i) : null;
        for (let i = 0; i < team.length; i++) {
          if (i === w.owner.i) {
            if (i === 0) keeperInto(slot(out, i), w, s).k = 0.4;
            else if (w.plan) put(out, i, w.plan.x, w.plan.y, w.plan.k ?? 0.88);
            else put(out, i, o.x, o.y, 0.5);
          } else if (i === 0) keeperInto(slot(out, i), w, s);
          else {
            if (rethink) findSpace(w, s, i, o);
            const k = box ? box.indexOf(i) : -1;
            if (k >= 0) boxInto(slot(out, i), s, k, o.y, lineD, false);
            // L'appel en profondeur : l'attaquant quand le porteur a du temps (jamais un point d'appui), et l'attaquant de
            // profondeur dès que le porteur peut lever la tête, même pressé.
            else if ((run && team[i].slot === 'A' && !roleOf(team[i]).noRuns) || (deep && roleOf(team[i]).runs)) {
              // Il règle sa course sur la ligne des défenseurs. Un attaquant au placement moyen part parfois trop tôt, et se
              // retrouve hors jeu si la passe part à ce moment-là (`TUNE.runEarly` : de combien de mètres au plus, pour un
              // placement nul ; son avance va et vient, en quelques secondes).
              const early = TUNE.runEarly * (1 - team[i].place) * Math.max(0, Math.sin(team[i].id * 2.3 + w.tick * 0.03));
              const runD = lineD - 0.5 + early;
              put(out, i, s === 0 ? runD : W - runD, team[i].gy, 1);
            }
            // En contre-attaque, les milieux de couloir se projettent aussi, chacun dans son couloir, jusqu'à la ligne
            // adverse : la contre-attaque se joue à plusieurs.
            else if (rush && run && team[i].slot === 'M' && Math.abs(team[i].ay - MID) > 12) {
              put(out, i, s === 0 ? lineD - 1.5 : W - lineD + 1.5, clamp(MID + (team[i].ay - MID) * 0.85, 5, H - 5), 1);
            }
            // Il se propose plus ou moins vite : son activité.
            else put(out, i, team[i].gx, team[i].gy, paceTo(team[i], team[i].gx, team[i].gy, 0.82 + 0.16 * team[i].work, TUNE.jogFar));
          }
        }
      } else {
        // L'adversaire a le ballon : on presse, on couvre, on marque.
        if (rethink || w.roles[s].marks.length !== team.length) assignDefence(w, s, o);
        const roles = w.roles[s];
        const own = s === 0 ? 0 : W;
        const foes = w.teams[other(s)];
        const gap = w.plans[s].pressGap;
        for (let i = 0; i < team.length; i++) {
          if (i === 0) keeperInto(slot(out, i), w, s);
          else if (i === roles.presser) put(out, i, o.x + o.vx * 0.3 - dir * gap, o.y + o.vy * 0.3, 1);
          // Le second presseur ferme le côté où le porteur voudrait aller : vers l'axe.
          else if (i === roles.presser2) put(out, i, o.x + o.vx * 0.3 - dir * 0.5, o.y + (o.y < MID ? 1.8 : -1.8), 1);
          else if (i === roles.cover) {
            const cx = o.x + (own - o.x) * 0.22;
            const cy = o.y + (MID - o.y) * 0.22;
            put(out, i, cx, cy, paceTo(team[i], cx, cy, 1, TUNE.jogFar * 0.6));
          }
          else if (roles.marks[i] >= 0) {
            // Il marque côté but, entre son attaquant et le but, à un mètre et demi : de plus près s'il sait marquer.
            const f = foes[roles.marks[i]];
            const dx = own - f.x;
            const dy = MID - f.y;
            const d = Math.max(1, len(dx, dy));
            const gap = Math.max(0.9, 1.3 + 0.6 * (1 - team[i].mark) + (roleOf(team[i]).markGap ?? 0));
            const mx = f.x + (dx / d) * gap;
            const my = f.y + (dy / d) * gap;
            // Le marquage : il ne sprinte que si son attaquant lui a pris du champ.
            put(out, i, mx, my, paceTo(team[i], mx, my, 1, TUNE.jogFar * 0.45));
          } else if (isOutlet(w, s, i)) outletInto(slot(out, i), w, s, team[i]);
          else postInto(slot(out, i), w, s, team[i], 'defend', -3);
        }
        // Ballon découvert : le porteur a du temps et peut jouer dans le dos de la défense. La ligne recule alors pour
        // protéger cet espace : pas plus haut qu'à 25 mètres du ballon (ni à moins de 16 mètres de son but), et chacun
        // reste à au moins 8 mètres du ballon, côté but. Une défense haute recule moins, une défense basse davantage.
        // Pressé, le porteur ne voit pas le jeu : la ligne peut rester haute.
        const open = pressureOn(w, w.owner) > 2.5;
        const ball = Math.abs(o.x - own);
        // Une défense haute tient sa ligne : ses défenseurs ne descendent pas plus bas qu'une hauteur qui suit le ballon,
        // quitte à laisser les attaquants hors jeu derrière eux. Face à un porteur libre, elle recule un peu, sans jamais
        // passer au-dessus de la hauteur où la ligne protège son dos (voir plus bas).
        if (w.plans[s].line > 0) {
          const cap = open ? Math.max(16, ball - 25 + w.plans[s].line * 2.5) : Infinity;
          const hold = Math.min(cap, Math.max(14, (open ? TUNE.hold - 0.1 : TUNE.hold) * ball + 4 * w.plans[s].line));
          for (let i = 1; i < team.length; i++) {
            if (team[i].off || team[i].slot !== 'D' || i === roles.presser || i === roles.presser2) continue;
            if (Math.abs(out[i].x - own) < hold) out[i].x = own + dir * hold;
          }
        }
        if (open) {
          const lineCap = Math.max(16, ball - 25 + w.plans[s].line * 2.5);
          for (let i = 1; i < team.length; i++) {
            if (team[i].off || i === roles.presser || i === roles.presser2) continue;
            // L'avant-centre d'une équipe de contre-attaque reste devant, prêt à partir.
            if (isOutlet(w, s, i)) continue;
            const cap = team[i].slot === 'D' ? lineCap : Math.max(lineCap, ball - 8);
            if (Math.abs(out[i].x - own) > cap) out[i].x = own + dir * cap;
          }
        }
        // Le piège du hors-jeu : quand le porteur est loin de son but et pressé, la ligne de défense monte d'un bloc,
        // à plat, un peu au-dessus de son défenseur le plus haut.
        if (w.plans[s].trap && !open && Math.abs(o.x - own) > 30) {
          let top = 0;
          for (let i = 1; i < team.length; i++) {
            if (team[i].slot !== 'D' || team[i].off || i === roles.presser || i === roles.presser2) continue;
            top = Math.max(top, Math.abs(out[i].x - own));
          }
          for (let i = 1; i < team.length; i++) {
            if (team[i].slot !== 'D' || team[i].off || i === roles.presser || i === roles.presser2) continue;
            out[i].x = own + dir * (top + 1.5);
          }
        }
      }
      continue;
    }

    // Ballon libre : celui qui a été désigné à la dernière prévision va le chercher, les autres reprennent leur place.
    const chase = w.chase[s];
    const cross = w.cross[s];
    // Ceux qui viennent de passer le ballon prennent leur place d'attaque, les autres celle de défense.
    const attacking = w.last?.s === s;
    // Le centre est en l'air : ceux qui sont dans la surface y restent, et chaque défenseur tient son attaquant.
    const kick = w.kick;
    // Le centre d'un corner, ou d'un coup franc centré : ceux qui sont montés attaquent leur place.
    const setCross = !!kick?.cross && (!!kick.corner || !!kick.fk);
    const box = kick?.cross && attacking ? (setCross ? cornerRunners(w, s, kick.from.i, -1, !kick.corner) : runners(w, s, true, kick.from.i)) : null;
    // En face, à la culotte ou en défense mixte, chacun garde son attaquant ou sa zone pendant le vol du ballon. (En zone,
    // les défenseurs suivent l'attaquant qu'ils marquaient avant le coup de pied arrêté, comme avant ces consignes.)
    const guard =
      setCross && !attacking && kick && defendOf(w.setPieces[s]) !== 'zone' ? cornerGuard(w, s, cornerRunners(w, kick.from.s, kick.from.i, -1, !kick.corner), null) : null;
    const foes = w.teams[other(s)];
    const own = s === 0 ? 0 : W;
    for (let i = 0; i < team.length; i++) {
      if (chase && i === chase.i) put(out, i, chase.x, chase.y, 1);
      else if (box && box.includes(i)) boxInto(slot(out, i), s, box.indexOf(i), bodyOf(w, kick!.from).y, Infinity, true, kick!.corner ? aimedAt(w, s, box.indexOf(i)) : undefined);
      else if (guard && i > 0 && guardInto(slot(out, i), w, i, guard, kick!.from.s, null)) continue;
      else if (kick?.cross && !attacking && i > 0 && (w.roles[s].marks[i] ?? -1) >= 0) {
        const f = foes[w.roles[s].marks[i]];
        const dx = own - f.x;
        const dy = MID - f.y;
        const d = Math.max(1, len(dx, dy));
        put(out, i, f.x + dx / d, f.y + dy / d, 1);
      }
      else if (i === 0) {
        // Sur un tir, ou un ballon qui file vers son but, le gardien va là où le ballon va franchir sa ligne.
        if (cross !== null) put(out, i, (s === 0 ? 0 : W) + dir * 1.2, clamp(cross, MID - GOAL_HALF - 0.5, MID + GOAL_HALF + 0.5), 1);
        else keeperInto(slot(out, i), w, s);
      } else postInto(slot(out, i), w, s, team[i], attacking ? 'attack' : 'defend', attacking ? 4 : -2);
    }
  }
  // Personne ne se place hors du terrain : un défenseur qui marque « côté but » un attaquant collé à la ligne reste sur la
  // pelouse, un pas devant elle. Seul celui qui court après un ballon qui sort peut franchir la ligne.
  for (const s of [0, 1] as const) {
    const out = scratch[s];
    const chase = !w.owner && !w.restart ? w.chase[s] : null;
    for (let i = 0; i < out.length; i++) {
      if (chase && i === chase.i) continue;
      // Celui qui joue une remise en jeu se tient sur la ligne ; le gardien, sur la sienne.
      const edge = (w.restart && w.restart.s === s && w.restart.taker === i) || i === 0 ? 0.2 : 0.9;
      const a = out[i];
      a.x = clamp(a.x, edge, W - edge);
      a.y = clamp(a.y, edge, H - edge);
    }
  }
  // Ceux qui se retournent freinent sur place avant de repartir.
  for (const s of [0, 1] as const) {
    w.teams[s].forEach((p, i) => {
      if (p.react > 0 && !p.off) put(scratch[s], i, p.x, p.y, 1);
    });
  }
  // Les joueurs expulsés restent le long de la touche.
  for (const s of [0, 1] as const) {
    w.teams[s].forEach((p, i) => {
      if (!p.off) return;
      const b = benchSpot(s);
      put(scratch[s], i, b.x, b.y, 1);
    });
  }
  return scratch;
}

/**
 * Ceux qui vont dans la surface quand on peut centrer : les attaquants et le milieu le plus avancé ; sur un corner (et
 * pendant le vol d'un centre), aussi les deux défenseurs les plus axiaux s'ils sont montés. Le centreur n'y va pas.
 */
/**
 * Les joueurs qui montent dans la surface sur un corner, rangés par place (voir `BOX`). Avec une combinaison vers un
 * point (premier poteau, point de penalty, second poteau), le meilleur joueur de tête prend la place de ce point.
 */
export function cornerRunners(w: Spatial, s: 0 | 1, taker: number, mate: number, fk = false): number[] {
  const list = runners(w, s, true, taker, mate, upOf(w.setPieces[s]));
  // Sur un coup franc centré, pas de combinaison : chacun prend sa place habituelle.
  const aim = fk ? undefined : w.setPieces[s].aim;
  if (!aim || aim === 'short' || list.length === 0) return list;
  const team = w.teams[s];
  const aerial = (i: number): number => team[i].heading + 0.3 * team[i].power;
  const star = list.reduce((a, b) => (aerial(b) > aerial(a) ? b : a), list[0]);
  const at = AIM_SPOT[aim];
  // Les places, dans l'ordre de `BOX` : la sienne d'abord, puis les autres dans l'ordre habituel.
  const slots: number[] = Array<number>(Math.max(list.length, at + 1)).fill(-1);
  slots[at] = star;
  let k = 0;
  for (const i of list) {
    if (i === star) continue;
    while (slots[k] !== -1) k++;
    slots[k] = i;
  }
  return slots;
}

/** La place de `BOX` que prend le meilleur joueur de tête, selon la combinaison : premier poteau, point de penalty, second poteau. */
const AIM_SPOT = { near: 0, spot: 1, far: 2 } as const;
/**
 * Le point que vise le centre de chaque combinaison, en mètres depuis la ligne de but et depuis l'axe (positif : du côté
 * du tireur). « Point de penalty » vise un peu devant (10 m) : de 11 m, une tête n'a pas assez de chances pour être
 * tentée (`TUNE.headMin`), et le joueur l'amortissait.
 */
const AIM_POINT = { near: [6, 3], spot: [10, 0], far: [7, -4] } as const;

/** Sur un corner avec combinaison vers un point : celui de la place `k` s'il est le meilleur joueur de tête, posté sur ce point. */
function aimedAt(w: Spatial, s: 0 | 1, k: number): readonly [number, number] | undefined {
  const aim = w.setPieces[s].aim;
  return aim && aim !== 'short' && k === AIM_SPOT[aim] ? AIM_POINT[aim] : undefined;
}

/**
 * La combinaison sur corner (voir setPieces.ts) : ne garder que le centre vers le point demandé, ou la passe au
 * coéquipier venu près du drapeau. Si l'option manque (personne pour reprendre ce centre), le tireur choisit lui-même.
 */
function wideRoutine(w: Spatial, r: Ref, opts: Option[]): Option[] {
  const p = bodyOf(w, r);
  const wide = w.setPieces[r.s].wide;
  if (!wide || !wideFreeKick(r.s, p.x, p.y)) return opts;
  const kept = wide === 'centre' ? opts.filter((o) => o.kind === 'cross') : opts.filter((o) => o.kind === 'pass' && o.to === w.takenMate);
  return kept.length > 0 ? kept : opts;
}

function cornerRoutine(w: Spatial, r: Ref, opts: Option[]): Option[] {
  const aim = w.setPieces[r.s].aim;
  if (!aim) return opts;
  let kept: Option[];
  if (aim === 'short') {
    const mate = w.takenMate;
    kept = opts.filter((o) => o.kind === 'pass' && o.to === mate);
  } else {
    const p = bodyOf(w, r);
    const [fx, fy] = AIM_POINT[aim];
    const tx = goalX(r.s) - dirOf(r.s) * fx;
    const ty = MID + (p.y < MID ? -1 : 1) * fy;
    kept = opts.filter((o) => o.kind === 'cross' && Math.abs(o.x - tx) < 0.01 && Math.abs(o.y - ty) < 0.01);
  }
  return kept.length > 0 ? kept : opts;
}

/**
 * Ceux qui vont dans la surface, rangés par place (voir `BOX_SPOTS`). `corner` : sur un coup de pied arrêté (ou pendant le
 * vol d'un centre), les défenseurs montés y vont aussi, selon la consigne `up` : aucun (prudent), les deux plus axiaux
 * (normal), ou tous sauf le plus rapide, qui reste couvrir (massif, avec tous les milieux).
 */
function runners(w: Spatial, s: 0 | 1, corner: boolean, except: number, also = -1, up: CornerUp = 'normal'): number[] {
  const team = w.teams[s];
  const out: number[] = [];
  let mid = -1;
  // Les rôles : celui qui file toujours dans la surface (relayeur, second attaquant) passe devant le milieu le plus
  // avancé ; celui qui n'y va jamais (sentinelle, meneur) n'y va pas.
  const keen: number[] = [];
  for (let i = 1; i < team.length; i++) {
    if (team[i].off || i === except || i === also || roleOf(team[i]).box === false) continue;
    if (team[i].slot === 'A') out.push(i);
    else if (roleOf(team[i]).box) keen.push(i);
    else if (team[i].slot === 'M' && (mid < 0 || depthOf(team[i].x, s) > depthOf(team[mid].x, s))) mid = i;
  }
  out.push(...keen);
  if (mid >= 0 && keen.length === 0) out.push(mid);
  if (corner && up !== 'prudent') {
    const backs = team
      .map((p, i) => ({ i, c: p.off || p.slot !== 'D' || i === except || i === also || depthOf(p.x, s) < W / 2 ? Infinity : Math.abs(p.ay - MID) }))
      .filter((b) => b.c < Infinity)
      .sort((a, b) => a.c - b.c || a.i - b.i)
      .slice(0, 2);
    for (const b of backs) out.push(b.i);
    if (up === 'massif') {
      // Tout le monde monte, les milieux d'abord, sauf un défenseur (le plus rapide) qui reste couvrir la contre-attaque.
      const left: number[] = [];
      for (let i = 1; i < team.length; i++) if (!team[i].off && i !== except && i !== also && !out.includes(i)) left.push(i);
      const rank = (i: number): number => (team[i].slot === 'D' ? 0 : team[i].slot === 'M' ? 1 : 2);
      const cover = [...left].sort((a, b) => rank(a) - rank(b) || team[b].top - team[a].top || a - b)[0];
      out.push(...left.filter((i) => i !== cover).sort((a, b) => rank(b) - rank(a) || a - b));
    }
  }
  return out.slice(0, corner ? UP_COUNT[up] : UP_COUNT.normal);
}


/** Écrit dans `a` la `k`-ième place d'attaque dans la surface, sans se mettre hors jeu (`line` : la ligne du hors-jeu). */
function boxInto(a: Aim, s: 0 | 1, k: number, fromY: number, line: number, now: boolean, at?: readonly [number, number]): Aim {
  const side = fromY < MID ? -1 : 1;
  const [fx, fy] = at ?? BOX_SPOTS[k];
  let x = goalX(s) - dirOf(s) * fx;
  if (depthOf(x, s) > line - 0.4) x = s === 0 ? line - 0.4 : W - line + 0.4;
  a.x = x;
  a.y = MID + side * fy;
  // Il attaque le ballon à pleine vitesse quand il est en l'air ; avant, il ajuste sa course.
  a.k = now ? 1 : 0.85;
  return a;
}

/**
 * Ceux qui défendent un corner : les `n` joueurs de champ les plus défensifs (huit si deux restent devant), hors du mur
 * d'un coup franc.
 */
function zonal(w: Spatial, s: 0 | 1, n: number, skip: Map<number, unknown> | null): number[] {
  const rank = { G: 3, D: 0, M: 1, A: 2 } as const;
  return w.teams[s]
    .map((p, i) => ({ i, r: i === 0 || p.off || skip?.has(i) ? Infinity : rank[p.slot] }))
    .filter((p) => p.r < Infinity)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, n)
    .map((p) => p.i);
}

/** La défense d'un corner : pour chaque joueur, sa place de `ZONE_SPOTS` ou l'attaquant qu'il marque (-1 : ni l'un ni l'autre). */
export interface Guard {
  zone: number[];
  mark: number[];
}

/**
 * Qui défend quoi sur un corner (ou un coup franc centré) adverse, selon la consigne (voir setPieces.ts). En zone, chacun
 * sa place devant le but. À la culotte, le meilleur joueur de tête prend le meilleur des attaquants montés (`foes`), et
 * ainsi de suite ; ceux qui restent sans attaquant gardent une zone, les poteaux d'abord. En défense mixte, les trois
 * meilleurs joueurs de tête gardent le cœur des six mètres et les autres marquent. Ceux qui restent devant n'en sont pas.
 */
export function cornerGuard(w: Spatial, s: 0 | 1, foes: number[], wall: Map<number, unknown> | null): Guard {
  const team = w.teams[s];
  const sp = w.setPieces[s];
  const zone = new Array<number>(team.length).fill(-1);
  const mark = new Array<number>(team.length).fill(-1);
  const list = zonal(w, s, Math.min(10 - stayOf(sp), ZONE_SPOTS.length), wall);
  const how = defendOf(sp);
  if (how === 'zone') {
    list.forEach((i, k) => (zone[i] = k));
    return { zone, mark };
  }
  const theirs = w.teams[other(s)];
  const aerial = (p: Body): number => p.heading + 0.3 * p.power;
  const ours = [...list].sort((a, b) => aerial(team[b]) - aerial(team[a]) || a - b);
  const used = new Set<number>();
  let markers = ours;
  if (how === 'mixte') {
    ours.slice(0, MIXED_ZONES.length).forEach((i, k) => {
      zone[i] = MIXED_ZONES[k];
      used.add(MIXED_ZONES[k]);
    });
    markers = ours.slice(MIXED_ZONES.length);
  }
  const targets = foes.filter((j) => j > 0 && !theirs[j].off).sort((a, b) => aerial(theirs[b]) - aerial(theirs[a]) || a - b);
  markers.forEach((i, k) => {
    if (k < targets.length) mark[i] = targets[k];
    else {
      let z = 0;
      while (used.has(z)) z++;
      used.add(z);
      zone[i] = z;
    }
  });
  return { zone, mark };
}

/**
 * Écrit dans `a` la place d'un défenseur sur un corner de l'équipe `att` : sa zone, ou un mètre côté but de son
 * attaquant, là où celui-ci était il y a un instant (`markLag` : un mauvais marqueur suit la course avec retard). `r` : la
 * remise en jeu pas encore jouée (il reste alors à 9,15 mètres du ballon). Faux s'il n'a ni l'une ni l'autre : il garde sa
 * place habituelle.
 */
function guardInto(a: Aim, w: Spatial, i: number, g: Guard, att: 0 | 1, r: { x: number; y: number } | null): boolean {
  const goal = goalX(att);
  const z = g.zone[i];
  const m = g.mark[i];
  if (z >= 0) {
    const [zx, zy] = ZONE_SPOTS[z];
    a.x = goal - dirOf(att) * zx;
    a.y = MID + zy;
  } else if (m >= 0) {
    const f = w.teams[att][m];
    const lag = markLag(w.teams[other(att)][i].mark);
    const fx = f.x - f.vx * lag;
    const fy = f.y - f.vy * lag;
    const dx = goal - fx;
    const dy = MID - fy;
    const d = Math.max(1, len(dx, dy));
    a.x = fx + dx / d;
    a.y = fy + dy / d;
  } else return false;
  a.k = 1;
  if (r) {
    const d = len(a.x - r.x, a.y - r.y);
    if (d < 9.15 && d > 1e-6) {
      a.x = r.x + ((a.x - r.x) / d) * 9.15;
      a.y = r.y + ((a.y - r.y) / d) * 9.15;
    }
  }
  return true;
}
/** Le mur : les trois défenseurs les plus proches, à 9,15 mètres du ballon, sur la ligne qui va du ballon au but. */
function wallOf(w: Spatial, s: 0 | 1, bx: number, by: number, goal: number): Map<number, { x: number; y: number }> {
  const dx = goal - bx;
  const dy = MID - by;
  const d = Math.max(1, len(dx, dy));
  const ux = dx / d;
  const uy = dy / d;
  const cx = bx + ux * 9.15;
  const cy = by + uy * 9.15;
  const near = w.teams[s]
    .map((p, i) => ({ i, d: p.off || i === 0 ? Infinity : len(p.x - cx, p.y - cy) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, 3);
  const m = new Map<number, { x: number; y: number }>();
  near.forEach((n, k) => m.set(n.i, { x: cx - uy * (k - 1) * 0.7, y: cy + ux * (k - 1) * 0.7 }));
  return m;
}
