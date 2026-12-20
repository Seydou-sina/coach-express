// Un pas de match du noyau spatial (20 ms) : chacun court vers ce qu'il veut, le ballon suit son porteur ou sa course,
// et les rencontres se règlent : contrôle, interception, tacle, arrêt du gardien, sortie.

import { ABILITY_EFFECT, mix } from '../abilities';
import { rnd } from '../rng';
import { DT, stepBall, type Ball } from './ball';
import { act, aims, foresee, shotChance } from './brain';
import { ballOut, deflectBehind, directChance, headAway, headerShot, setRestart, shoot } from './kicks';
import { foul, foulChance, HALF_TIME, referee } from './rules';
import { TUNE } from './tune';
import { crowdEdge } from '../setPieces';
import { H, MID, W } from './pitch';
import { bodyOf, clamp, emit, len, other, type Body, type Ref, type Restart, type RestartKind, type Spatial } from './world';

/** Deux joueurs ne s'approchent pas à moins de cette distance (mètres, de centre à centre). */
const SPACE = 0.9;
/** Marge autour du terrain où un joueur peut encore mettre le pied. */
const APRON = 3;

/** Un joueur va vers un point : il accélère, freine en arrivant, et ne dépasse jamais sa vitesse de pointe. */
function move(p: Body, tx: number, ty: number, k: number, ball: Ball): void {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = len(dx, dy);
  // Il ralentit à l'approche : la vitesse voulue baisse avec la distance qui reste.
  const want = Math.min(p.top * k, d * 2.2);
  const wx = d > 1e-9 ? (dx / d) * want : 0;
  const wy = d > 1e-9 ? (dy / d) * want : 0;
  let ax = wx - p.vx;
  let ay = wy - p.vy;
  const a = len(ax, ay);
  // On freine plus fort qu'on n'accélère.
  const most = (ax * p.vx + ay * p.vy < 0 ? 1.6 : 1) * p.acc * DT;
  if (a > most) {
    ax *= most / a;
    ay *= most / a;
  }
  p.vx += ax;
  p.vy += ay;
  // Jamais plus vite que sa vitesse de pointe du moment (elle baisse avec la fatigue).
  const v = len(p.vx, p.vy);
  if (v > p.top) {
    p.vx *= p.top / v;
    p.vy *= p.top / v;
  }
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  if (p.x < -APRON || p.x > W + APRON) {
    p.x = clamp(p.x, -APRON, W + APRON);
    p.vx = 0;
  }
  if (p.y < -APRON || p.y > H + APRON) {
    p.y = clamp(p.y, -APRON, H + APRON);
    p.vy = 0;
  }
  // Il regarde où il court ; à l'arrêt, il regarde le ballon.
  const speed = len(p.vx, p.vy);
  if (speed > 0.4) {
    p.fx = p.vx / speed;
    p.fy = p.vy / speed;
  } else {
    const bd = len(ball.x - p.x, ball.y - p.y);
    if (bd > 1e-6) {
      p.fx = (ball.x - p.x) / bd;
      p.fy = (ball.y - p.y) / bd;
    }
  }
}

/** Le ballon file vers le but de ce camp, entre les poteaux, et y sera dans moins de deux secondes. */
function headingIn(w: Spatial, s: 0 | 1): boolean {
  const b = w.ball;
  const gx = s === 0 ? 0 : W;
  const vx = b.vx;
  if (s === 0 ? vx >= -0.5 : vx <= 0.5) return false;
  const t = (gx - b.x) / vx;
  return t > 0 && t < 2 && Math.abs(b.y + b.vy * t - H / 2) < 4.7;
}

/** Un ballon gagné dans le dernier tiers adverse, près du but : c'est ce que cherche un pressing haut. */
function recovered(w: Spatial, s: 0 | 1): void {
  if (s === 0 ? w.ball.x > (2 * W) / 3 : w.ball.x < W / 3) w.stats.recoveries[s]++;
}

/** Relève la forme des deux équipes : profondeur de la ligne qui défend, écartement de celle qui attaque, et l'espace
 * que la défense laisse au porteur (distance du défenseur le plus proche, comptée jusqu'à 15 mètres). */
function sample(w: Spatial): void {
  if (!w.owner) return;
  const a = w.owner.s;
  const d: 0 | 1 = a === 0 ? 1 : 0;
  const own = d === 0 ? 0 : W;
  let deepest = Infinity;
  for (let i = 1; i < w.teams[d].length; i++) if (!w.teams[d][i].off) deepest = Math.min(deepest, Math.abs(w.teams[d][i].x - own));
  w.stats.lineSum[d] += deepest;
  w.stats.lineN[d]++;
  const o = w.teams[a][w.owner.i];
  let room = 15;
  for (let i = 1; i < w.teams[d].length; i++) {
    const q = w.teams[d][i];
    if (!q.off) room = Math.min(room, Math.hypot(q.x - o.x, q.y - o.y));
  }
  w.stats.roomSum[d] += room;
  w.stats.roomN[d]++;
  const field = w.teams[a].slice(1).filter((p) => !p.off);
  const my = field.reduce((t, p) => t + p.y, 0) / field.length;
  w.stats.spreadSum[a] += Math.sqrt(field.reduce((t, p) => t + (p.y - my) ** 2, 0) / field.length);
  w.stats.spreadN[a]++;
}

/** Un joueur prend le ballon dans les pieds (ou dans les mains, pour le gardien). */
function gain(w: Spatial, r: Ref): void {
  // Une nouvelle possession commence quand le ballon change d'équipe.
  if (w.spellSide !== r.s) {
    w.stats.spells[r.s]++;
    w.spellSide = r.s;
    w.spellStart = w.tick;
    w.spellRestart = false;
  }
  w.owner = r;
  w.plan = null;
  w.held = 0;
  w.mustPass = false;
  w.last = r;
  w.kick = null;
  w.taken = null;
}

/**
 * Le tireur d'un corner reste ce temps-là au ballon avant de le frapper (secondes) : il le pose au pied du poteau, recule,
 * prend son élan. Les vues y jouent le geste capté du corner.
 */
export const CORNER_SETTLE = 4.9;

/**
 * Ce que dure, en tout, l'arrêt de jeu avant chaque sorte de remise en jeu (secondes, en moyenne) : dans le vrai
 * football, le ballon n'est en jeu que 55 à 60 minutes sur 90. Aller chercher le ballon d'une touche, poser un six
 * mètres, placer un mur, fêter un but… L'engagement du début de chaque mi-temps n'en a pas.
 */
export const STOPPAGE: Record<RestartKind, number> = {
  throw: 13, goalkick: 24, corner: 33, freekick: 33, indirect: 25, penalty: 75, kickoff: 65,
};

/**
 * Le temps mort d'une remise en jeu qui va être jouée : l'horloge saute ce qui reste de l'arrêt de jeu, au-delà de ce que
 * le terrain a déjà vécu (le tireur qui va au ballon, les joueurs qui se placent). Le saut se fait par secondes entières
 * (50 pas) pour que les relevés réguliers du match tombent toujours sur les mêmes pas, et ne franchit ni la mi-temps ni la
 * fin du match. Les minuteries du jeu (la durée d'une possession, la dernière réflexion du porteur, la dernière prévision
 * du ballon) sont décalées d'autant : un arrêt de jeu ne compte pas comme du temps passé avec le ballon.
 */
function stoppage(w: Spatial, r: Restart): void {
  const pending = w.pendingDead;
  w.pendingDead = 0;
  if (!w.stoppages) return;
  // Un coup de pied arrêté que l'entraîneur vient d'ordonner (le coup franc à 22 mètres, le dernier corner) se joue
  // tout de suite : avec un temps mort, il partait à la minute suivante, ou jamais en toute fin de match.
  if (w.order && w.order.s === r.s) return;
  // L'engagement du début d'une mi-temps n'est pas un arrêt de jeu ; celui qui suit un but, si (la fête, le retour).
  const t = w.tick * DT;
  const opening = r.kind === 'kickoff' && (t < 30 || Math.abs(t - HALF_TIME) < 30);
  const base = opening ? 0 : STOPPAGE[r.kind] * (0.7 + 0.6 * rnd(w.rng));
  const want = base + pending - r.age;
  const limit = (w.half ? w.end : Math.min(w.end, HALF_TIME)) / DT - 50 - w.tick;
  const n = Math.max(0, Math.min(Math.floor(want), Math.floor(limit / 50))) * 50;
  if (n <= 0) return;
  w.tick += n;
  w.spellStart += n;
  w.thinkAt += n;
  if (w.pathAt >= 0) w.pathAt += n;
  w.stats.dead += n * DT;
}

/** La remise en jeu attend que son joueur soit au ballon, et que chacun ait eu le temps de se placer. */
function stepRestart(w: Spatial): void {
  const r = w.restart;
  if (!r) return;
  r.age += DT;
  const taker = w.teams[r.s][r.taker];
  const there = len(taker.x - r.x, taker.y - r.y) <= 0.9;
  if (there && r.at === undefined) r.at = r.age;
  // Le tireur d'un penalty peut venir de loin (un tireur désigné qui jouait en défense) : il a plus de temps.
  if (r.age > (r.kind === 'penalty' ? 20 : 10) && r.at === undefined) {
    // Il n'arrive pas au ballon : on l'y pose, et on le note. Cela ne doit jamais arriver.
    w.stats.stalls++;
    taker.x = r.x;
    taker.y = r.y;
    taker.vx = taker.vy = 0;
  }
  if (r.age < r.wait || !there) return;
  // Sur un corner, ou un coup franc que l'équipe va centrer, chacun a le temps de monter dans la surface.
  if ((r.kind === 'corner' || r.cross) && r.age - (r.at ?? 0) < CORNER_SETTLE) return;
  // Le corner attend que le gardien monté soit arrivé dans la surface adverse.
  const keeper = w.teams[r.s][0];
  if (w.order?.keeperUp && w.order.s === r.s && Math.abs(keeper.x - (r.s === 0 ? W : 0)) > 20 && r.age < 14) return;
  if (r.kind === 'kickoff' && r.age < 7) {
    // Engagement : chacun dans son camp.
    for (const s of [0, 1] as const) for (const p of w.teams[s]) if (s === 0 ? p.x > W / 2 + 0.5 : p.x < W / 2 - 0.5) return;
  }
  const ref: Ref = { s: r.s, i: r.taker };
  stoppage(w, r);
  emit(w, r.kind, ref);
  w.events[w.events.length - 1].settled = r.age - (r.at ?? r.age);
  w.restart = null;
  gain(w, ref);
  if (w.spellStart === w.tick) w.spellRestart = true;
  w.mustPass = true;
  w.taken = r.kind;
  w.takenMate = r.mate ?? -1;
  // Un coup franc bien placé : le tireur décide une fois pour toutes s'il tente sa chance au but.
  const chance = r.kind === 'freekick' ? directChance(w, ref) : 0;
  w.direct = chance > 0 && rnd(w.rng) < chance;
}

/** Le porteur a le ballon dans les pieds : un adversaire au contact peut le lui prendre. */
function carry(w: Spatial, r: Ref): void {
  const o = bodyOf(w, r);
  const b = w.ball;
  // Tant que le porteur est sur le terrain, le ballon y est aussi : il ne sort que si le joueur sort. Le tireur d'une
  // remise en jeu se tient souvent derrière la ligne (une touche, un corner) : le ballon, lui, reste sur le terrain jusqu'à
  // ce qu'il le joue. Avant, il « sortait » avec lui, et l'adversaire obtenait la touche sans que personne l'ait touché.
  const inside = w.mustPass || (o.x >= 0 && o.x <= W && o.y >= 0 && o.y <= H);
  b.x = inside ? clamp(o.x + o.fx * 0.7, 0.1, W - 0.1) : o.x;
  b.y = inside ? clamp(o.y + o.fy * 0.7, 0.1, H - 0.1) : o.y;
  b.z = 0;
  b.vx = o.vx;
  b.vy = o.vy;
  b.vz = 0;
  w.held += DT;
  w.stats.possession[r.s]++;
  if (w.held < 0.3) return;
  const foes = w.teams[r.s === 0 ? 1 : 0];
  let who = -1;
  let near = 1;
  for (let i = 0; i < foes.length; i++) {
    if (foes[i].lock > 0 || foes[i].off) continue;
    const d = len(foes[i].x - b.x, foes[i].y - b.y);
    if (d < near) {
      near = d;
      who = i;
    }
  }
  if (who < 0) return;
  const q = foes[who];
  const ref: Ref = { s: r.s === 0 ? 1 : 0, i: who };
  // La faute : le défenseur accroche au lieu de jouer le ballon.
  if (rnd(w.rng) < foulChance(w, ref)) {
    q.lock = 0.9;
    foul(w, ref, r);
    return;
  }
  // Le duel : le tacle du défenseur contre la conduite de balle du porteur, et la force de l'un contre celle de l'autre.
  // Un récupérateur le gagne plus souvent, un dribbleur le perd moins (leurs capacités spéciales).
  const gift = mix(0, ABILITY_EFFECT.tacleur.duel, q.gifts.tacleur) - mix(0, ABILITY_EFFECT.dribbleur.duel, o.gifts.dribbleur);
  // Le bloc bas d'une équipe défensive dominée : à moins de 35 mètres de son but, elle gagne plus de duels.
  const low = Math.abs((ref.s === 0 ? 0 : W) - o.x) < 35 ? (w.low?.[ref.s] ?? 0) : 0;
  if (rnd(w.rng) < clamp(TUNE.duel + 0.55 * (q.tackle - o.touch) + 0.15 * (q.power - o.power) + gift + low, 0.08, 0.75)) {
    w.stats.tackles[ref.s]++;
    emit(w, 'tackle', ref);
    o.lock = 0.6;
    // Près d'une ligne de touche, le défenseur ne cherche pas à garder le ballon : il le met dehors, sans risque.
    const edge = Math.min(o.y, H - o.y);
    if (edge < 6 && rnd(w.rng) < TUNE.touchOut * (1 - edge / 6)) {
      const side = o.y < MID ? -1 : 1;
      b.vx = (rnd(w.rng) - 0.5) * 6;
      b.vy = side * (4 + rnd(w.rng) * 3);
      w.owner = null;
      w.plan = null;
      w.kick = null;
      w.last = ref;
      w.free = 0.1;
      w.pathAt = -1;
      q.lock = 0.3;
    } else if (rnd(w.rng) < 0.55) {
      recovered(w, ref.s);
      gain(w, ref);
    }
    else {
      // Le ballon est poussé hors de portée des deux : il est à qui le prendra. Il file à l'opposé du pied du tacleur,
      // plus ou moins de côté : près d'une ligne de touche, il sort souvent (le défenseur vient de l'intérieur). Avant, il
      // partait au hasard, toujours à 4,5 m/s.
      const ax = b.x - q.x;
      const ay = b.y - q.y;
      const ad = Math.max(0.3, len(ax, ay));
      const ux = ax / ad + (rnd(w.rng) - 0.5) * TUNE.poke;
      const uy = ay / ad + (rnd(w.rng) - 0.5) * TUNE.poke;
      const u = Math.max(0.05, len(ux, uy));
      const v = 4 + rnd(w.rng) * 4;
      b.vx = (ux / u) * v;
      b.vy = (uy / u) * v;
      w.owner = null;
      w.plan = null;
      w.kick = null;
      w.last = ref;
      w.free = 0.1;
      w.pathAt = -1;
      q.lock = 0.3;
    }
  } else {
    // Le porteur a gardé le ballon face au défenseur : il l'a dribblé (les vues en font une feinte).
    q.lock = 0.9;
    emit(w, 'dribble', r);
  }
}

/** Ballon libre : le joueur le plus proche, s'il est à portée, tente de le contrôler ; le gardien tente l'arrêt sur un tir. */
function touch(w: Spatial): void {
  if (w.free > 0) return;
  const b = w.ball;
  const kick = w.kick;
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
  // Un tir encore lancé n'est pas à la portée des coéquipiers du tireur : il file vers le but.
  const shotSide = kick?.shot && speed > 8 ? kick.from.s : -1;
  let best: Ref | null = null;
  let near = Infinity;
  let saving = false;
  for (const s of [0, 1] as const) {
    if (s === shotSide) continue;
    const team = w.teams[s];
    for (let i = 0; i < team.length; i++) {
      const p = team[i];
      if (p.lock > 0 || p.off) continue;
      const d = len(b.x - p.x, b.y - p.y);
      // Un gardien plonge sur un tir ou un ballon qui file dans son but, et va chercher les ballons hauts ;
      // un joueur de champ joue ce qui est à sa hauteur.
      const shot = i === 0 && ((!!w.kick?.shot && w.kick.from.s !== s) || headingIn(w, s));
      // Un joueur bien placé coupe une passe adverse d'un peu plus loin : il l'a vue venir.
      const cutting = !shot && i > 0 && !!kick && !kick.shot && kick.from.s !== s;
      const reach = shot ? 2.2 : i === 0 ? 1.1 : cutting ? 0.7 + 0.4 * p.place : 0.9;
      // Sur un centre, on saute : un joueur de champ le joue de la tête, le gardien des mains, bras levés. Un long ballon
      // qui retombe se dispute aussi de la tête (voir plus bas).
      const air = !!kick?.cross || (!!kick?.lofted && b.vz < 0);
      const high = shot ? 2.6 : i === 0 ? (air ? 2.8 : 2.3) : air ? 2.5 : 1.3;
      if (d < reach && b.z < high && d < near) {
        near = d;
        best = { s, i };
        saving = shot;
      }
    }
  }
  if (!best) return;
  const p = bodyOf(w, best);
  // Un centre au ras du sol contré par un défenseur près de son but : il le dévie, souvent derrière sa ligne.
  if (!saving && kick?.cross && best.s !== kick.from.s && best.i !== 0 && b.z < 1.6 && speed > 8 && Math.abs((best.s === 0 ? 0 : W) - b.x) < 20 && rnd(w.rng) < TUNE.crossBlock) {
    emit(w, 'block', best);
    w.stats.blocks[best.s]++;
    p.lock = 0.6;
    deflectBehind(w, best);
    w.last = best;
    w.kick = null;
    w.free = 0.1;
    w.pathAt = -1;
    return;
  }
  if (!saving && shotSide >= 0 && speed > 8) {
    // Un défenseur sur la trajectoire d'un tir : il ne le contrôle pas, il le contre, une fois sur trois (plus souvent
    // s'il est bien placé).
    p.lock = 0.6;
    if (rnd(w.rng) < 0.2 + 0.26 * p.place + (w.low?.[best.s] ?? 0)) {
      emit(w, 'block', best);
      w.stats.blocks[best.s]++;
      if (rnd(w.rng) < TUNE.deflect) deflectBehind(w, best);
      else {
        b.vx = -b.vx * 0.3 + (rnd(w.rng) - 0.5) * 6;
        b.vy = b.vy * 0.3 + (rnd(w.rng) - 0.5) * 6;
        b.vz = Math.min(b.vz, 1.5);
      }
      w.last = best;
      w.kick = null;
      w.free = 0.1;
      w.pathAt = -1;
    }
    return;
  }
  if (saving) {
    // L'arrêt : plus dur si le tir est fort ou loin de lui.
    // Sur un penalty, l'issue est déjà décidée.
    const saved = kick?.penalty ? kick.penalty === 'save' : rnd(w.rng) < clamp(TUNE.saveBase + TUNE.saveKeep * (p.keep - 0.5) - (speed - 20) * 0.015 - (near > 1.2 ? 0.15 : 0) + (w.low?.[best.s] ?? 0), 0.1, 0.98);
    if (saved) {
      if (kick?.shot) {
        w.stats.saves[best.s]++;
        w.stats.onTarget[kick.from.s]++;
      }
      const line = best.s === 0 ? 0 : W;
      const fromLine = Math.abs(line - p.x);
      if (rnd(w.rng) < 0.6) {
        emit(w, 'save', best);
        gain(w, best);
      } else if (fromLine < 6 && rnd(w.rng) < TUNE.tipOver) {
        // Il le détourne au-dessus de sa barre : le ballon passe la ligne en 0,4 s, bien au-dessus : corner.
        emit(w, 'parry', best);
        b.vx = (Math.sign(line - p.x) || 1) * ((fromLine + 0.4) / 0.4);
        b.vy = (rnd(w.rng) - 0.5) * 2;
        b.vz = 9.5;
        w.last = best;
        w.kick = null;
        w.free = 0.1;
        w.pathAt = -1;
        p.lock = 0.5;
      } else {
        // Il repousse : le ballon repart de côté, en l'air.
        emit(w, 'parry', best);
        b.vx = -b.vx * 0.25;
        b.vy = (rnd(w.rng) < 0.5 ? -1 : 1) * (5 + rnd(w.rng) * 4);
        b.vz = 2 + rnd(w.rng) * 2;
        w.last = best;
        w.kick = null;
        w.free = 0.1;
        w.pathAt = -1;
        p.lock = 0.5;
      }
    } else p.lock = 1;
    return;
  }
  // Le gardien dans sa surface prend le ballon à la main, presque à coup sûr.
  if (best.i === 0 && Math.abs(p.x - (best.s === 0 ? 0 : W)) < 16.5 && Math.abs(p.y - H / 2) < 20.15 && b.z < 2.3 && rnd(w.rng) < 0.92) {
    if (kick && kick.from.s !== best.s && kick.to) {
      w.stats.interceptions[best.s]++;
      emit(w, 'interception', best);
    }
    gain(w, best);
    return;
  }
  // Le hors-jeu : le receveur était hors jeu quand le ballon est parti ; il le touche, l'arbitre siffle.
  if (kick?.offside && kick.to && best.s === kick.to.s && best.i === kick.to.i) {
    w.stats.offsides[best.s]++;
    emit(w, 'offside', best);
    setRestart(w, 'indirect', other(best.s), clamp(p.x, 1, W - 1), clamp(p.y, 1, H - 1));
    return;
  }
  // Le centre arrive sur un joueur de champ.
  if (kick?.cross && best.i !== 0) {
    aerial(w, best, kick.from.s);
    return;
  }
  // Un long ballon retombe à hauteur de tête sur un joueur de champ : un adversaire au contact saute avec lui, et le duel
  // se joue de la tête. Seul, il le contrôle de la poitrine ou du pied, comme un autre ballon.
  if (kick?.lofted && best.i !== 0 && b.z > 1.3 && rivalOf(w, best)) {
    aerial(w, best, kick.from.s, false);
    return;
  }
  // Le contrôle : sûr pour un ballon qui arrive doucement, plus dur s'il arrive vite ou en l'air, plus facile avec du
  // toucher de balle ; pour couper une passe adverse, c'est le placement qui compte.
  const rel = Math.sqrt((b.vx - p.vx) ** 2 + (b.vy - p.vy) ** 2 + b.vz * b.vz);
  const deft = kick && kick.to && kick.from.s !== best.s ? p.place : p.touch;
  // Un marqueur collé au receveur gêne son contrôle, d'autant plus qu'il sait marquer (un marqueur moyen ne change
  // rien : jusqu'à 8 points de chance en moins, ou en plus, pour le receveur).
  let marked = 0;
  if (kick && kick.to && kick.from.s === best.s) {
    let near = 2.2;
    for (const q of w.teams[other(best.s)]) {
      if (q.off) continue;
      const d = len(q.x - p.x, q.y - p.y);
      if (d < near) {
        near = d;
        marked = (q.mark - 0.5) * 0.16;
      }
    }
  }
  // Couper une passe adverse, c'est souvent la dévier plutôt que la contrôler : `TUNE.cutKeep` est la part des passes
  // coupées que le défenseur garde. Dans le vrai football, il y a une vingtaine d'interceptions par match ; les autres
  // passes coupées sont des ballons déviés, qui reviennent parfois à l'équipe qui passait, ou sortent.
  const cut = !!kick && !!kick.to && kick.from.s !== best.s && best.i !== 0;
  const keep = clamp(0.97 - Math.max(0, rel - 10) * 0.01 * (1.6 - deft) - (b.z > 0.6 ? 0.1 : 0) - marked, 0.3, 0.98) * (cut ? TUNE.cutKeep : 1);
  if (rnd(w.rng) < keep) {
    if (kick && kick.from.s === best.s && kick.to) {
      w.stats.passesOk[best.s]++;
      if (kick.through && best.i === kick.to.i) w.stats.throughsOk[best.s]++;
      emit(w, 'control', best);
    } else if (kick && kick.from.s !== best.s && kick.to) {
      w.stats.interceptions[best.s]++;
      recovered(w, best.s);
      emit(w, 'interception', best);
    }
    gain(w, best);
  } else if (cut) {
    // La passe déviée : le ballon heurte la jambe tendue du défenseur et part de côté, ralenti, à qui le prendra.
    emit(w, 'block', best);
    b.vx = b.vx * 0.3 + (rnd(w.rng) - 0.5) * 7;
    b.vy = b.vy * 0.3 + (rnd(w.rng) - 0.5) * 7;
    b.vz = Math.min(b.vz, 0.5) + rnd(w.rng) * 1.5;
    w.last = best;
    w.kick = null;
    w.free = 0.1;
    w.pathAt = -1;
    p.lock = 0.35;
  } else {
    // Contrôle manqué : le ballon lui échappe, ralenti et dévié.
    emit(w, 'miscontrol', best);
    b.vx = b.vx * 0.45 + (rnd(w.rng) - 0.5) * 4;
    b.vy = b.vy * 0.45 + (rnd(w.rng) - 0.5) * 4;
    if (b.vz > 1) b.vz = 1;
    w.last = best;
    w.kick = null;
    w.free = 0.1;
    w.pathAt = -1;
    p.lock = 0.35;
  }
}

/** Le plus proche adversaire de celui qui arrive au ballon, s'il est assez près (2,2 m) pour sauter avec lui. */
function rivalOf(w: Spatial, first: Ref): Ref | null {
  const b = w.ball;
  const foes = w.teams[other(first.s)];
  let rival: Ref | null = null;
  let near = 2.2;
  for (let i = 1; i < foes.length; i++) {
    const q = foes[i];
    if (q.off || q.lock > 0) continue;
    const d = len(q.x - b.x, q.y - b.y);
    if (d < near) {
      near = d;
      rival = { s: other(first.s), i };
    }
  }
  return rival;
}

/**
 * Le centre arrive : si un adversaire est au contact, les deux sautent, et l'attaquant gagne le duel un peu moins souvent
 * que le défenseur. Gagné en l'air par l'équipe qui centre, c'est une tête au but (de près) ; au sol, une reprise du
 * pied, une fois sur deux, ou un contrôle. Gagné par la défense, le ballon est renvoyé loin de la tête, ou contrôlé s'il
 * arrive au sol. `cross` faux : un long ballon disputé de la tête, où personne n'a l'avantage d'avance.
 */
export function aerial(w: Spatial, first: Ref, from: 0 | 1, cross = true): void {
  const b = w.ball;
  const rival = rivalOf(w, first);
  let win = first;
  if (rival) {
    const att = first.s === from ? first : rival;
    const def = first.s === from ? rival : first;
    // Sur un centre, le défenseur fait face au jeu et saute le premier : il gagne le plus souvent le duel (`aerial` : la
    // chance de base de l'attaquant). Sur un long ballon, les deux partent à égalité.
    const pa = clamp((cross ? TUNE.aerial : 0.5) + 0.3 * (bodyOf(w, att).heading - bodyOf(w, def).heading) + 0.1 * (bodyOf(w, att).power - bodyOf(w, def).power) + (first.s === from ? 0.05 : -0.05)
      // Le roi des airs, en attaque comme en défense.
      + mix(0, ABILITY_EFFECT.aerien.duel, bodyOf(w, att).gifts.aerien) - mix(0, ABILITY_EFFECT.aerien.duel, bodyOf(w, def).gifts.aerien)
      // Sur un corner ou un coup franc centré, le nombre compte (voir setPieces.ts) : plus d'attaquants ou moins de défenseurs
      // que d'habitude, et l'attaquant gagne plus souvent.
      + (w.kick?.corner || w.kick?.fk ? crowdEdge(w.setPieces[from], w.setPieces[other(from)]) : 0), 0.15, 0.7);
    win = rnd(w.rng) < pa ? att : def;
    bodyOf(w, win === att ? def : att).lock = 0.5;
  }
  const q = bodyOf(w, win);
  const inAir = b.z > 1.1;
  // Le long ballon gagné par un coéquipier du passeur, puis contrôlé : une passe réussie.
  const aimed = !cross && !!w.kick?.to;
  if (win.s === from) {
    if (cross) w.stats.crossesOk[from]++;
    const sc = shotChance(q.x, q.y, from);
    if (inAir && sc > TUNE.headMin) {
      headerShot(w, win);
      return;
    }
    if (!inAir && sc > 0.05 && rnd(w.rng) < 0.5) {
      // La reprise du pied, sans contrôle.
      gain(w, win);
      shoot(w, win);
      return;
    }
  } else if (inAir) {
    headAway(w, win);
    return;
  }
  // Le ballon est amorti, et joué ensuite comme un autre : un contrôle aérien se rate plus souvent.
  if (rnd(w.rng) < (inAir ? 0.7 : 0.85) - (1 - q.touch) * 0.2) {
    if (win.s !== from) {
      w.stats.interceptions[win.s]++;
      emit(w, 'interception', win);
    } else {
      if (aimed) w.stats.passesOk[from]++;
      emit(w, 'control', win);
    }
    gain(w, win);
  } else {
    emit(w, 'miscontrol', win);
    b.vx = b.vx * 0.4 + (rnd(w.rng) - 0.5) * 4;
    b.vy = b.vy * 0.4 + (rnd(w.rng) - 0.5) * 4;
    if (b.vz > 1) b.vz = 1;
    w.last = win;
    w.kick = null;
    w.free = 0.1;
    w.pathAt = -1;
    q.lock = 0.35;
  }
}

/** Fait avancer le match d'un pas de 20 ms. */
export function stepSpatial(w: Spatial): void {
  // L'horloge : mi-temps, fin du match, fatigue, changements. Le match terminé, plus rien ne bouge.
  if (!referee(w)) return;
  const b = w.ball;
  if (w.free > 0) w.free -= DT;
  // Ballon libre : on revoit de temps en temps où il va, pour savoir qui peut y être le premier.
  if (!w.owner && !w.restart && (w.pathAt < 0 || w.tick - w.pathAt >= 5)) foresee(w);

  // --- 1. Chacun court vers ce qu'il veut ---
  const want = aims(w);
  for (const s of [0, 1] as const) {
    const team = w.teams[s];
    for (let i = 0; i < team.length; i++) {
      const p = team[i];
      if (p.lock > 0) p.lock -= DT;
      if (p.react > 0) p.react -= DT;
      move(p, want[s][i].x, want[s][i].y, want[s][i].k, b);
    }
  }

  // --- 2. Deux joueurs ne se traversent pas : trop proches, ils s'écartent l'un de l'autre ---
  const all = w.all;
  let closest = Infinity;
  let top = 0;
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    const speed2 = p.vx * p.vx + p.vy * p.vy;
    if (speed2 > top) top = speed2;
    for (let j = i + 1; j < all.length; j++) {
      const q = all[j];
      let dx = q.x - p.x;
      let dy = q.y - p.y;
      // On compare les carrés des distances : la racine carrée n'est calculée que pour deux joueurs trop proches.
      const d2 = dx * dx + dy * dy;
      if (d2 < closest) closest = d2;
      if (d2 < SPACE * SPACE) {
        let d = Math.sqrt(d2);
        if (d < 1e-6) {
          // Exactement au même endroit : on les sépare dans le sens de la longueur, toujours de la même façon.
          dx = 1;
          dy = 0;
          d = 1;
        }
        const push = (SPACE - d) / 2;
        p.x -= (dx / d) * push;
        p.y -= (dy / d) * push;
        q.x += (dx / d) * push;
        q.y += (dy / d) * push;
        closest = Math.min(closest, SPACE * SPACE);
      }
    }
  }
  top = Math.sqrt(top);
  closest = Math.sqrt(closest);
  if (top > w.stats.topSpeed) w.stats.topSpeed = top;
  if (closest < w.stats.closest) w.stats.closest = closest;

  // --- 3. Le ballon : il attend une remise en jeu, suit son porteur, ou suit sa course ---
  if (w.restart) stepRestart(w);
  else if (w.owner) {
    const owner = w.owner;
    carry(w, owner);
    if (w.owner === owner) act(w);
  } else {
    stepBall(b);
    touch(w);
  }

  // --- 4. Le ballon est sorti : but, montant, ou remise en jeu ---
  if (!w.restart && (b.x < 0 || b.x > W || b.y < 0 || b.y > H)) ballOut(w);

  if (w.tick % 25 === 0) sample(w);

  // Un ballon qui traîne, immobile et sans maître, est le signe d'un blocage : on mesure combien de temps cela dure.
  if (!w.owner && !w.restart && b.vx * b.vx + b.vy * b.vy < 0.09 && b.z === 0) {
    w.idleNow += DT;
    if (w.idleNow > w.stats.idle) w.stats.idle = w.idleNow;
  } else w.idleNow = 0;
  w.tick++;
}

/** Fait avancer le match de `seconds` secondes. */
export function runSpatial(w: Spatial, seconds: number): void {
  // Jusqu'à l'instant voulu : un temps mort fait avancer l'horloge de plusieurs pas d'un coup.
  const end = w.tick + Math.round(seconds / DT);
  while (w.tick < end && !w.finished) stepSpatial(w);
}
