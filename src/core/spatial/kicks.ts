// Les gestes qui envoient le ballon : la passe, le long ballon, le tir, et les remises en jeu.
// Aucune frappe n'est parfaite : son écart dépend du toucher de balle du joueur, de la distance, et d'un adversaire sur lui.

import { rnd } from '../rng';
import { newBall, stepBall } from './ball';
import { GOAL_HALF, GOAL_HEIGHT, H, MID, W } from './pitch';
import { ABILITY_EFFECT, mix } from '../abilities';
import { depthOf, isOffside } from './rules';
import { TUNE } from './tune';
import { bodyOf, clamp, dirOf, emit, goalX, len, other, type Ref, type RestartKind, type Spatial } from './world';

/** Un écart tiré au hasard autour de zéro, le plus souvent petit. */
const noise = (w: Spatial): number => rnd(w.rng) + rnd(w.rng) + rnd(w.rng) - 1.5;

/** La distance du joueur à son adversaire le plus proche. */
export function pressureOn(w: Spatial, r: Ref): number {
  const p = bodyOf(w, r);
  let near = Infinity;
  for (const o of w.teams[other(r.s)]) {
    if (o.off) continue;
    const d = len(o.x - p.x, o.y - p.y);
    if (d < near) near = d;
  }
  return near;
}

/**
 * Le ballon quitte le joueur vers un point, à une vitesse et avec une élévation données.
 * `spread` : l'imprécision de la frappe. `to` : le coéquipier visé, s'il y en a un. `shot` : c'est un tir au but.
 */
function strike(w: Spatial, from: Ref, tx: number, ty: number, speed: number, lift: number, spread: number, to: Ref | null, shot: boolean, z0 = 0): void {
  const p = bodyOf(w, from);
  const b = w.ball;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.max(0.5, len(dx, dy));
  const off = noise(w) * spread;
  let ux = dx / d - (dy / d) * off;
  let uy = dy / d + (dx / d) * off;
  const u = len(ux, uy);
  ux /= u;
  uy /= u;
  b.x = p.x + ux * 0.8;
  b.y = p.y + uy * 0.8;
  b.z = z0;
  b.vx = ux * speed;
  b.vy = uy * speed;
  b.vz = lift;
  p.lock = 0.45;
  p.fx = ux;
  p.fy = uy;
  w.owner = null;
  w.plan = null;
  w.held = 0;
  w.mustPass = false;
  w.free = 0.14;
  w.taken = null;
  w.pathAt = -1;
  w.last = from;
  w.kick = { from, to, shot };
}

/**
 * L'imprécision d'une frappe : meilleure avec la qualité du geste (`skill` : sa passe, son centre, sa finition, son jeu
 * de tête), moins bonne de loin ou sous la pression.
 */
const spreadOf = (w: Spatial, from: Ref, base: number, d: number, far: number, skill: number): number =>
  base + 0.09 * (1 - skill) + pressurePenalty(pressureOn(w, from)) + d / far;

/** L'imprécision qu'ajoute un adversaire tout près : collé (moins de 1,2 m), on rate bien plus souvent sa passe. */
export const pressurePenalty = (gap: number): number => (gap < 1.2 ? 0.12 : gap < 2 ? 0.05 : 0);

/** Envoie le ballon vers un point : au sol s'il est proche, par les airs s'il est loin ou si `high` le demande. */
export function kickTo(w: Spatial, from: Ref, tx: number, ty: number, to: Ref | null, high = false, sure = 1): void {
  const p = bodyOf(w, from);
  const d = Math.max(1, len(tx - p.x, ty - p.y));
  // `sure` : la part de l'imprécision qui reste (un spécialiste de la dernière passe, sur une passe en profondeur).
  const spread = spreadOf(w, from, 0.025, d, 700, bodyOf(w, from).pass) * sure;
  if (high || d > 30) {
    // Un long ballon : on règle sa vitesse pour qu'il retombe près de la cible. Il est moins précis qu'une passe au sol,
    // en direction comme en longueur (`TUNE.longMiss`).
    const lift = Math.min(8.5, 3 + d * 0.11);
    const reach = TUNE.longMiss > 0 ? 1 + noise(w) * TUNE.longMiss : 1;
    strike(w, from, tx, ty, Math.min(26, ((d * 0.92 * reach) / (2 * lift)) * 9.81), lift, spread * (1 + 2 * TUNE.longMiss), to, false);
    if (w.kick) w.kick.lofted = true;
  } else strike(w, from, tx, ty, clamp(6.5 + d * 0.62, 8, 22), 0, spread, to, false);
}

/** Le point visé par une passe à un coéquipier : là où il sera quand le ballon arrivera. */
export function passPoint(w: Spatial, from: Ref, to: Ref): { x: number; y: number } {
  const p = bodyOf(w, from);
  const m = bodyOf(w, to);
  const lead = (len(m.x - p.x, m.y - p.y) / 14) * 0.7;
  return { x: clamp(m.x + m.vx * lead, 1, W - 1), y: clamp(m.y + m.vy * lead, 1, H - 1) };
}

/** Une passe à un coéquipier. */
export function pass(w: Spatial, from: Ref, to: Ref, high = false): void {
  const at = passPoint(w, from, to);
  const p = bodyOf(w, from);
  // Le hors-jeu se juge quand le ballon part ; il n'y en a pas sur une touche, un corner ni un six mètres.
  const exempt = w.taken === 'throw' || w.taken === 'corner' || w.taken === 'goalkick';
  const offside = !exempt && to.i !== 0 && isOffside(w, from.s, bodyOf(w, to));
  if (len(at.x - p.x, at.y - p.y) > 30) w.stats.longPasses[from.s]++;
  // La relance (un joueur de champ, dans le jeu, à moins de 45 m de son but) : jouée sous la pression, ou non.
  if (from.i !== 0 && !w.mustPass && depthOf(p.x, from.s) < 45) {
    w.stats.buildN[other(from.s)]++;
    if (pressureOn(w, from) < 3) w.stats.buildTight[other(from.s)]++;
  }
  kickTo(w, from, at.x, at.y, to, high);
  if (offside && w.kick) w.kick.offside = true;
  w.stats.passes[from.s]++;
  emit(w, 'pass', from);
}

/**
 * La passe en profondeur : le ballon part au sol dans l'espace, devant le coéquipier qui s'y lance. Le hors-jeu se juge
 * sur sa position au moment où le ballon part, comme pour toute passe.
 */
export function throughPass(w: Spatial, from: Ref, to: Ref, tx: number, ty: number, high = false): void {
  const exempt = w.taken === 'throw' || w.taken === 'corner' || w.taken === 'goalkick';
  const offside = !exempt && isOffside(w, from.s, bodyOf(w, to));
  kickTo(w, from, tx, ty, to, high, mix(1, ABILITY_EFFECT.passeur.spread, bodyOf(w, from).gifts.passeur));
  if (w.kick) {
    w.kick.through = true;
    if (offside) w.kick.offside = true;
  }
  // Les défenseurs qui font face au jeu, devant le point visé, doivent se retourner avant de courir après le ballon :
  // plus longtemps quand la passe vient d'un spécialiste de la dernière passe, qui les prend à contre-pied.
  const turn = mix(0.45, ABILITY_EFFECT.passeur.turn, bodyOf(w, from).gifts.passeur);
  const s = from.s;
  const target = s === 0 ? tx : W - tx;
  w.teams[other(s)].forEach((q, i) => {
    if (i > 0 && !q.off && (s === 0 ? q.x : W - q.x) < target) q.react = turn;
  });
  w.stats.passes[from.s]++;
  w.stats.throughs[from.s]++;
  emit(w, 'pass', from);
}

/**
 * La vitesse d'un centre pour que le ballon, lancé vers le haut à `lift` m/s, redescende à hauteur de tête (1,8 m) à
 * `d` mètres : on la cherche par dichotomie, en faisant voler le ballon (l'air le freine).
 */
function crossSpeed(d: number, lift: number): number {
  let lo = 6;
  let hi = 32;
  for (let k = 0; k < 8; k++) {
    const v = (lo + hi) / 2;
    const b = newBall(0, 0);
    b.vx = v;
    b.vz = lift;
    for (let n = 0; n < 200 && !(b.vz < 0 && b.z < 1.8); n++) stepBall(b);
    if (b.x < d) lo = v;
    else hi = v;
  }
  return (lo + hi) / 2;
}

/**
 * Le ballon dévié par un défenseur garde sa course vers la ligne de but de celui-ci, mais part de côté, assez pour passer
 * hors du cadre : il sort derrière, et c'est corner.
 */
export function deflectBehind(w: Spatial, by: Ref): void {
  const b = w.ball;
  const line = by.s === 0 ? 0 : W;
  const toward = Math.sign(line - b.x) || 1;
  const vx = toward * Math.max(4, Math.abs(b.vx) * 0.55);
  const t = Math.max(0.2, Math.abs(line - b.x) / Math.abs(vx));
  const side = b.y === H / 2 ? (rnd(w.rng) < 0.5 ? -1 : 1) : Math.sign(b.y - H / 2);
  const want = GOAL_HALF + 1.5 + rnd(w.rng) * 6 - Math.abs(b.y - H / 2);
  b.vx = vx;
  b.vy = side * Math.max(4, want / t);
  b.vz = 0.5 + rnd(w.rng) * 2.5;
}

/**
 * L'adversaire qui peut contrer un centre au départ : posté devant le centreur, entre lui et le point visé, à moins de
 * trois mètres. Sa chance de le contrer : `TUNE.crossClose` s'il est collé au centreur, dans l'axe du centre, moins s'il
 * est plus loin ou de côté, et moins face à un bon centreur. Dans le vrai football, un centre sur cinq environ est contré.
 * Il n'y a personne à trois mètres d'un corner ou d'un coup franc : l'adversaire doit s'en tenir à 9,15 m.
 */
export function crossBlocker(w: Spatial, from: Ref, tx: number, ty: number): { i: number; chance: number } {
  const p = bodyOf(w, from);
  const { i, c } = blockerAhead(w, from, tx, ty, 3, 0.8, 1.8, 0.6, 0);
  return { i, chance: TUNE.crossClose * c * (1.15 - 0.3 * p.crossing) };
}

/**
 * L'adversaire posté devant le frappeur, sur le chemin du ballon, dans ses premiers mètres (que le ballon parcourt avant
 * que quiconque puisse le toucher) : le mieux placé pour le contrer, et à quel point, de 0 à 1. Pleinement jusqu'à
 * `near` mètres devant le frappeur et `core` mètres du chemin ; plus du tout au-delà de `depth` et de `width`. Un joueur
 * encore figé (qui vient d'être dribblé, par exemple) compte pour `beaten` (0 : pas du tout).
 */
function blockerAhead(w: Spatial, from: Ref, tx: number, ty: number, depth: number, near: number, width: number, core: number, beaten: number): { i: number; c: number } {
  const p = bodyOf(w, from);
  const d = Math.max(0.5, len(tx - p.x, ty - p.y));
  const ux = (tx - p.x) / d;
  const uy = (ty - p.y) / d;
  let pick = -1;
  let best = 0;
  const foes = w.teams[other(from.s)];
  for (let k = 1; k < foes.length; k++) {
    const q = foes[k];
    if (q.off || (q.lock > 0 && beaten <= 0)) continue;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const along = dx * ux + dy * uy;
    const side = Math.abs(dx * uy - dy * ux);
    if (along < 0 || along > depth || side > width) continue;
    const c = clamp((depth - along) / (depth - near), 0, 1) * clamp((width - side) / (width - core), 0, 1) * (q.lock > 0 ? beaten : 1);
    if (c > best) {
      best = c;
      pick = k;
    }
  }
  return { i: pick, c: best };
}

/**
 * Le défenseur qui se jette devant un tir, au départ : à moins de quatre mètres et demi devant le tireur, sur le chemin du
 * ballon. Sa chance de le contrer : `TUNE.shotClose` s'il est collé au tireur et dans l'axe, plus s'il sait se placer ;
 * s'il vient d'être dribblé, il se jette encore, mais en retard (`TUNE.beatenBlock`). Dans le vrai football, près de
 * trois tirs sur dix sont contrés, le plus souvent par le défenseur qui vient au tireur.
 */
function shotBlocker(w: Spatial, from: Ref, tx: number, ty: number): { i: number; chance: number } {
  const { i, c } = blockerAhead(w, from, tx, ty, 4.5, 1.5, 1.3, 0.5, TUNE.beatenBlock);
  return { i, chance: i > 0 ? TUNE.shotClose * c * (0.7 + 0.6 * w.teams[other(from.s)][i].place) : 0 };
}

/**
 * Le centre ou le tir contré : le ballon heurte la jambe du défenseur. Près de sa ligne de but, il file souvent derrière
 * (corner, une fois sur deux : `behind`) ; sinon il rebondit vers le frappeur, ralenti et plus ou moins de côté, et sort
 * parfois en touche.
 */
function blockKick(w: Spatial, by: Ref, behind = 0.5): void {
  const b = w.ball;
  const q = bodyOf(w, by);
  // Le ballon est arrivé sur lui : il repart de son pied, côté frappeur (et non du pied du frappeur, quelques mètres plus tôt).
  const k = w.kick ? bodyOf(w, w.kick.from) : null;
  if (k) {
    const d = Math.max(0.5, len(k.x - q.x, k.y - q.y));
    b.x = q.x + ((k.x - q.x) / d) * 0.5;
    b.y = q.y + ((k.y - q.y) / d) * 0.5;
  }
  emit(w, 'block', by);
  w.stats.blocks[by.s]++;
  q.lock = 0.5;
  const line = by.s === 0 ? 0 : W;
  if (Math.abs(line - q.x) < 22 && rnd(w.rng) < behind) deflectBehind(w, by);
  else {
    const keep = 0.25 + rnd(w.rng) * 0.2;
    b.vx = -b.vx * keep + noise(w) * 4;
    b.vy = -b.vy * keep + noise(w) * 4;
    b.z = Math.min(b.z, 0.4);
    b.vz = 0.5 + rnd(w.rng) * 2;
  }
  w.last = by;
  w.kick = null;
  w.free = 0.1;
  w.pathAt = -1;
}

/**
 * Le centre : un ballon aérien envoyé d'un côté vers un point de la surface, pour un coéquipier qui s'y présente. Il est
 * un peu moins précis qu'une passe, et le hors-jeu se juge comme pour toute passe (pas sur un corner). Un défenseur collé
 * au centreur peut le contrer au départ (voir `crossBlocker`).
 */
export function crossBall(w: Spatial, from: Ref, to: Ref, tx: number, ty: number): void {
  const exempt = w.taken === 'corner';
  const offside = !exempt && isOffside(w, from.s, bodyOf(w, to));
  const block = w.mustPass ? null : crossBlocker(w, from, tx, ty);
  const p = bodyOf(w, from);
  const d = Math.max(1, len(tx - p.x, ty - p.y));
  // Un ballon en cloche, qui monte à trois ou quatre mètres et redescend à hauteur de tête sur le point visé. Sur un coup
  // franc près du but, le centreur le lève par-dessus le mur, à 9,15 m : il monte à quatre ou cinq mètres et vole plus
  // longtemps, ce qui laisse au gardien et aux défenseurs le temps de se placer. (Avant, il partait aussi tendu qu'un
  // centre en jeu, à deux mètres de haut au passage du mur, qui le renvoyait de la tête neuf fois sur dix.)
  const overWall = w.taken === 'freekick' && Math.abs(goalX(from.s) - p.x) < 32;
  const lift = overWall ? clamp(7 + d * 0.12, 9.5, 11.5) : clamp(6 + d * 0.09, 7.5, 9.5);
  // Un centreur met le ballon là où il le veut.
  const spread =
    spreadOf(w, from, 0.04, d, 450, bodyOf(w, from).crossing) *
    mix(1, ABILITY_EFFECT.centreur.spread, bodyOf(w, from).gifts.centreur) *
    // Un coup de pied arrêté répété à l'entraînement (voir training.ts) : le centre part plus juste.
    (w.taken === 'corner' || w.taken === 'freekick' || w.taken === 'indirect' ? w.rehearsed[from.s] : 1);
  // Le coup franc sur un côté que l'équipe a choisi de centrer : ses grands sont montés comme sur un corner.
  const fk = w.taken === 'freekick' && w.setPieces[from.s].wide === 'centre';
  strike(w, from, tx, ty, crossSpeed(d, lift), lift, spread, to, false);
  if (w.kick) {
    w.kick.cross = true;
    if (offside) w.kick.offside = true;
    if (exempt) w.kick.corner = true;
    if (fk) w.kick.fk = true;
  }
  w.stats.passes[from.s]++;
  w.stats.crosses[from.s]++;
  emit(w, 'cross', from);
  if (block && block.chance > 0 && rnd(w.rng) < block.chance) blockKick(w, { s: other(from.s), i: block.i });
}

/** La tête au but : moins forte et moins précise qu'un tir du pied, vers le bas le plus souvent. */
export function headerShot(w: Spatial, from: Ref): void {
  const p = bodyOf(w, from);
  const b = w.ball;
  const gx = goalX(from.s);
  const d = Math.max(1, len(gx - p.x, MID - p.y));
  const ty = MID + (rnd(w.rng) - 0.5) * 2 * (GOAL_HALF - 0.5);
  const speed = 12 + rnd(w.rng) * 4 + p.heading * 3;
  // Un bon joueur de tête cadre nettement plus souvent (de −30 % à +30 % d'imprécision autour du joueur moyen).
  const spread = spreadOf(w, from, TUNE.headSpread * (1.3 - 0.6 * p.heading), d, 120, p.heading) * mix(1, ABILITY_EFFECT.aerien.spread, p.gifts.aerien);
  const z0 = clamp(b.z, 0.5, 2.6);
  const t = d / speed;
  // La hauteur visée, entre le sol et la barre ; l'erreur du joueur l'envoie parfois au-dessus.
  const aim = 0.2 + rnd(w.rng) * 1.8;
  const lift = (aim - z0 + 4.905 * t * t) / t + noise(w) * spread * 10;
  strike(w, from, gx, ty, speed, lift, spread, null, true, z0);
  if (w.kick) w.kick.header = true;
  w.stats.shots[from.s]++;
  w.stats.headers[from.s]++;
  emit(w, 'header', from);
}

/**
 * Le défenseur gagne le duel aérien : il renvoie le ballon de la tête, loin de son but et vers un côté. Près de sa
 * ligne, il ne fait parfois que l'effleurer, et le ballon file derrière, de côté : corner.
 */
export function headAway(w: Spatial, from: Ref): void {
  const p = bodyOf(w, from);
  const b = w.ball;
  const line = from.s === 0 ? 0 : W;
  if (Math.abs(p.x - line) < 14 && rnd(w.rng) < TUNE.glance) {
    const side = p.y >= MID ? 1 : -1;
    const tx = line - dirOf(from.s) * 3;
    const ty = MID + side * (GOAL_HALF + 5 + rnd(w.rng) * 9);
    strike(w, from, tx, ty, 9 + rnd(w.rng) * 4, 2.5 + rnd(w.rng) * 2, 0.05, null, false, clamp(b.z, 0.5, 2.6));
    emit(w, 'header', from);
    return;
  }
  // Il renvoie de côté, au jugé : près d'une ligne de touche, le ballon y file parfois (avant, il visait toujours
  // l'intérieur du terrain).
  const tx = clamp(p.x + dirOf(from.s) * (12 + rnd(w.rng) * 12), 1, W - 1);
  const ty = p.y + (rnd(w.rng) - 0.5) * 30;
  strike(w, from, tx, ty, 11 + rnd(w.rng) * 5, 3.5 + rnd(w.rng) * 2, 0.2, null, false, clamp(b.z, 0.5, 2.6));
  emit(w, 'header', from);
}

/** Un tir : il vise un point du but, à une hauteur choisie, fort. */
export function shoot(w: Spatial, from: Ref): void {
  const p = bodyOf(w, from);
  const gx = goalX(from.s);
  const d = Math.max(1, len(gx - p.x, MID - p.y));
  const finish = p.finish;
  // Un tir se place : plus le tireur est adroit devant le but, plus souvent il vise le côté que le gardien laisse ouvert,
  // entre le milieu de ce côté et le poteau (`TUNE.placed` : pour un tireur moyen). Sinon, il frappe où il peut.
  const keeper = w.teams[other(from.s)][0];
  const open = keeper.y > MID ? -1 : 1;
  // Les capacités spéciales : le tireur de coups francs sur un coup franc direct, le renard des surfaces de près, la
  // frappe de loin de loin. Chacune rend le tir plus précis, les deux premières le placent aussi plus souvent.
  const E = ABILITY_EFFECT;
  const g = p.gifts;
  const gift =
    w.taken === 'freekick' && g.coupfranc
      ? { spread: E.coupfranc.spread, placed: E.coupfranc.placed, t: g.coupfranc }
      : d < E.renard.within && g.renard
        ? { spread: E.renard.spread, placed: E.renard.placed, t: g.renard }
        : d > E.loin.beyond && g.loin
          ? { spread: E.loin.spread, placed: 0, t: g.loin }
          : null;
  const placed = rnd(w.rng) < TUNE.placed + 0.5 * (finish - 0.5) + (gift ? mix(0, gift.placed, gift.t) : 0);
  const across = rnd(w.rng);
  const ty = placed ? MID + open * (GOAL_HALF - 0.6) * (0.45 + 0.55 * across) : MID + (across - 0.5) * 2 * (GOAL_HALF - 0.6);
  const speed = 23 + rnd(w.rng) * 6;
  // Le défenseur qui vient au tireur peut contrer le tir au départ (pas sur un coup franc : le mur est à 9,15 m).
  const block = w.taken ? null : shotBlocker(w, from, gx, ty);
  // Un bon finisseur cadre aussi nettement plus souvent (de −30 % à +30 % d'imprécision autour du joueur moyen).
  // Face au bloc bas d'une équipe défensive dominée (voir `setEdges`), la surface est encombrée : on cadre moins.
  const crowded = 1 + 2 * (w.low?.[other(from.s)] ?? 0);
  const spread = spreadOf(w, from, TUNE.shotSpread * (1.3 - 0.6 * finish), d, 160, finish) * (gift ? mix(1, gift.spread, gift.t) : 1) * crowded;
  // L'élévation qu'il faut pour arriver à la hauteur voulue, plus l'erreur du tireur : c'est elle qui envoie le ballon au-dessus.
  const t = d / speed;
  const lift = (rnd(w.rng) * 2.1 + 4.905 * t * t) / t + noise(w) * spread * 14;
  strike(w, from, gx, ty, speed, Math.max(0, lift), spread, null, true);
  w.stats.shots[from.s]++;
  emit(w, 'shot', from);
  // Contré près du but, le tir file derrière quatre fois sur dix : un corner sur trois environ vient d'un tir contré.
  if (block && block.chance > 0 && rnd(w.rng) < block.chance) blockKick(w, { s: other(from.s), i: block.i }, 0.4);
}

/**
 * Le penalty : son issue se décide au moment de la frappe (but trois fois sur quatre environ, un peu plus pour un tireur
 * calme), puis le ballon part là où elle le mène : dans un coin, gardien parti du mauvais côté ; sur le gardien ; ou à côté.
 */
export function penaltyKick(w: Spatial, from: Ref): void {
  const p = bodyOf(w, from);
  const gx = goalX(from.s);
  // Le tireur de penalties marque plus souvent ; face à un pare-penalties, tout le monde marque moins.
  const keeper = w.teams[other(from.s)][0];
  const scoreP = clamp(
    0.68 + 0.1 * p.calm + 0.06 * p.finish + mix(0, ABILITY_EFFECT.penalty.score, p.gifts.penalty) - mix(0, ABILITY_EFFECT.parepenalty.score, keeper?.gifts.parepenalty),
    0.5, 0.93,
  );
  const u = rnd(w.rng);
  const outcome = u < scoreP ? 'goal' : u < scoreP + 0.07 ? 'miss' : 'save';
  const side = rnd(w.rng) < 0.5 ? -1 : 1;
  const ty = outcome === 'miss' ? MID + side * (GOAL_HALF + 0.8) : outcome === 'save' ? MID + side * 1.2 : MID + side * (2.4 + rnd(w.rng) * 0.8);
  const d = Math.max(1, len(gx - p.x, ty - p.y));
  const t = d / 24;
  strike(w, from, gx, ty, 24, (0.6 + 4.905 * t * t) / t, 0, null, true);
  if (w.kick) w.kick.penalty = outcome;
  // Sur un penalty réussi, le gardien est parti de l'autre côté : il ne peut plus rien.
  if (outcome === 'goal') w.teams[other(from.s)][0].lock = 1.5;
  w.stats.shots[from.s]++;
  emit(w, 'shot', from);
}

/** Pose le ballon pour une remise en jeu et désigne celui qui vient la jouer. */
export function setRestart(w: Spatial, kind: RestartKind, s: 0 | 1, x: number, y: number): void {
  // Le jeu s'arrête ici : un tir encore en l'air (dévié en corner, par exemple) a trouvé son issue.
  w.events.push({ tick: w.tick, type: 'dead', s, id: -1, x, y });
  const b = w.ball;
  b.x = x;
  b.y = y;
  b.z = 0;
  b.vx = b.vy = b.vz = 0;
  w.owner = null;
  w.plan = null;
  w.kick = null;
  w.taken = null;
  w.held = 0;
  w.mustPass = false;
  const team = w.teams[s];
  /** Le joueur de champ encore sur le terrain qui a la meilleure note donnée. */
  const best = (score: (i: number) => number): number => {
    let pick = 0;
    let top = -Infinity;
    for (let i = 1; i < team.length; i++) {
      if (team[i].off) continue;
      const v = score(i);
      if (v > top) {
        top = v;
        pick = i;
      }
    }
    return pick;
  };
  /**
   * Le tireur désigné par l'entraîneur (voir setPieces.ts), s'il est sur le terrain et à moins de `reach` mètres du
   * ballon : il ne traverse pas tout le terrain pour un corner ou un coup franc. Sinon -1.
   */
  const named = (id: number | undefined, reach: number): number => {
    if (id === undefined) return -1;
    for (let i = 1; i < team.length; i++) if (team[i].id === id) return !team[i].off && len(team[i].x - x, team[i].y - y) <= reach ? i : -1;
    return -1;
  };
  const sp = w.setPieces[s];
  const near = kind === 'freekick' && Math.abs(goalX(s) - x) < 32;
  // Un coup franc sur un côté que l'équipe centre : c'est le tireur de corners qui le frappe (voir setPieces.ts).
  const wide = kind === 'freekick' && wideFreeKick(s, x, y) ? sp.wide : undefined;
  const chosen =
    kind === 'penalty' ? named(sp.penalty, Infinity) : wide === 'centre' ? named(sp.corner, TAKER_REACH) : near ? named(sp.freekick, TAKER_REACH) : kind === 'corner' ? named(sp.corner, TAKER_REACH) : -1;
  let taker = 0;
  // L'engagement : l'avant-centre (le dernier de la formation) ; le penalty : le plus calme et le plus adroit ; un coup
  // franc près du but : le plus adroit ; la touche, le corner et les autres coups francs : le plus proche. Le tireur
  // désigné passe avant tout cela.
  if (chosen > 0) taker = chosen;
  else if (kind === 'kickoff') taker = best((i) => i);
  // Un spécialiste passe devant les autres : le tireur de penalties, le tireur de coups francs, le centreur au corner.
  else if (kind === 'penalty') taker = best((i) => team[i].calm + team[i].finish + mix(0, 2, team[i].gifts.penalty));
  // Le coup franc centré : le meilleur centreur à moins de quarante mètres, sinon le plus proche.
  else if (wide === 'centre') {
    taker = best((i) => {
      const d = len(team[i].x - x, team[i].y - y);
      return (d < 40 ? 100 * team[i].crossing + mix(0, 1000, team[i].gifts.centreur) : 0) - d;
    });
  }
  else if (near) taker = best((i) => team[i].finish + mix(0, 2, team[i].gifts.coupfranc));
  // (Le centreur ne traverse pas tout le terrain pour un corner : il le tire s'il est à moins de quarante mètres.)
  else if (kind === 'corner') {
    taker = best((i) => {
      const d = len(team[i].x - x, team[i].y - y);
      return (d < 40 ? mix(0, 1000, team[i].gifts.centreur) : 0) - d;
    });
  }
  else if (kind !== 'goalkick') taker = best((i) => -len(team[i].x - x, team[i].y - y));
  if (kind === 'throw') w.stats.throws++;
  else if (kind === 'corner') w.stats.corners++;
  else if (kind === 'goalkick') w.stats.goalKicks++;
  w.restart = { kind, s, x, y, taker, wait: kind === 'kickoff' || kind === 'penalty' ? 2.5 : kind === 'freekick' ? 1.8 : 1.6, age: 0 };
  if (wide === 'centre') w.restart.cross = true;
  // Un corner joué à deux, ou un coup franc sur un côté joué court : le joueur de champ le plus proche de la place près du
  // ballon (ni le tireur, ni un attaquant, qui va dans la surface) vient l'y recevoir.
  if ((kind === 'corner' && sp.aim === 'short') || wide === 'court') {
    const [mx, my] = shortSpot(s, x, y);
    const mate = best((i) => (i === taker || team[i].slot === 'A' ? -1000 : 0) - len(team[i].x - mx, team[i].y - my));
    if (mate > 0 && mate !== taker) w.restart.mate = mate;
  }
}

/**
 * Où vient se placer le coéquipier d'un corner joué à deux (ou d'un coup franc joué court) : à une dizaine de mètres du
 * ballon, un peu en retrait et vers l'axe, hors des 9,15 mètres que l'adversaire doit laisser.
 */
export function shortSpot(s: 0 | 1, x: number, y: number): [number, number] {
  return [x - dirOf(s) * 6, y + (y < MID ? 7 : -7)];
}

/**
 * Un coup franc sur un côté, près de la surface adverse : d'où l'on peut centrer (à moins de 32 mètres de la ligne de
 * but, à plus de 11 mètres de l'axe, comme un centre en jeu).
 */
export const wideFreeKick = (s: 0 | 1, x: number, y: number): boolean => Math.abs(goalX(s) - x) < 32 && Math.abs(y - MID) > 11;

/**
 * La chance qu'un tireur tente sa chance au but sur un coup franc : à moins de 28 mètres du but et dans l'axe (à moins de
 * 12 mètres de lui), d'autant plus qu'il est adroit et proche, et presque toujours s'il en a fait sa spécialité. Sinon 0 :
 * le coup franc se joue comme une remise en jeu. Une frappe directe finit au fond deux à trois fois sur cent pour un
 * tireur moyen. Avant, le noyau ne frappait jamais un coup franc de lui-même : seul l'entraîneur pouvait le demander.
 */
export function directChance(w: Spatial, r: Ref): number {
  const p = bodyOf(w, r);
  const d = len(goalX(r.s) - p.x, MID - p.y);
  if (r.i === 0 || d > 28 || Math.abs(p.y - MID) > 12) return 0;
  return clamp(0.1 + 0.9 * (p.finish - 0.45) + (28 - d) * 0.015 + mix(0, 0.45, p.gifts.coupfranc), 0.03, 0.9);
}

/** La distance (mètres) au-delà de laquelle un tireur désigné laisse un corner ou un coup franc au choix automatique. */
export const TAKER_REACH = 50;

/**
 * Le ballon a franchi une ligne. Entre les poteaux et sous la barre : but. Sur un montant : il revient en jeu.
 * Sinon, la remise en jeu revient à l'équipe qui ne l'a pas touché en dernier.
 */
export function ballOut(w: Spatial): void {
  const b = w.ball;
  const lastSide: 0 | 1 = w.last ? w.last.s : 0;
  if (b.x >= 0 && b.x <= W) {
    // Ligne de touche : une touche.
    setRestart(w, 'throw', other(lastSide), clamp(b.x, 1, W - 1), b.y < 0 ? 0.3 : H - 0.3);
    return;
  }
  const right = b.x > W;
  /** L'équipe qui défend ce but, et celle qui l'attaque. */
  const defender: 0 | 1 = right ? 1 : 0;
  const attacker = other(defender);
  const wide = Math.abs(b.y - MID);
  const onPost = b.z < GOAL_HEIGHT + 0.12 && Math.abs(wide - GOAL_HALF) < 0.12;
  const onBar = wide < GOAL_HALF && Math.abs(b.z - GOAL_HEIGHT) < 0.12;
  if (onPost || onBar) {
    // Poteau ou barre : le ballon revient dans le terrain, moins vite, un peu de côté.
    b.x = right ? W - 0.05 : 0.05;
    b.vx = -b.vx * 0.45;
    b.vy = b.vy * 0.6 + noise(w) * 3;
    if (w.last) emit(w, 'post', w.last);
    w.kick = null;
    w.pathAt = -1;
    return;
  }
  if (wide < GOAL_HALF && b.z < GOAL_HEIGHT) {
    w.score[attacker]++;
    if (w.kick?.shot && w.kick.from.s === attacker) w.stats.onTarget[attacker]++;
    if (w.kick?.header && w.kick.from.s === attacker) w.stats.headerGoals[attacker]++;
    emit(w, 'goal', w.last ?? { s: attacker, i: 0 });
    setRestart(w, 'kickoff', defender, W / 2, MID);
    return;
  }
  if (w.kick?.shot) emit(w, 'miss', w.kick.from);
  // Sortie de but : corner si un défenseur l'a touché en dernier, six mètres sinon.
  if (lastSide === defender) setRestart(w, 'corner', attacker, right ? W - 0.5 : 0.5, b.y < MID ? 0.5 : H - 0.5);
  else setRestart(w, 'goalkick', defender, right ? W - 5.5 : 5.5, MID + (b.y < MID ? -5 : 5));
}
