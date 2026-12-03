// Un joueur du terrain 3D : son corps, et ce qui l'anime d'une image à l'autre. `placeRig` le pose à sa place et lui
// fait faire son mouvement : il court, reste face au jeu ou se tourne dans sa course, frappe, plonge.
// Ce module ne connaît ni le stade ni la caméra : le match (Pitch3D.tsx) et le banc d'essai des mouvements
// (moveBench.ts) animent leurs joueurs avec le même code.

import type { CanvasTexture, Group, Mesh, Vector3 } from 'three';
import { newMotion, stepMotion, type Motion } from './locomotion';
import type { MoveName } from './moves';
import { clamp, lerp } from './pitchSim';
import type { Body } from './playerModel';

/** Le corps de secours d'un joueur, dessiné par le code : des volumes arrondis articulés. */
export interface Limbs {
  /** Les articulations, gauche puis droite : hanches et genoux, épaules et coudes. */
  hips: [Group, Group];
  knees: [Group, Group];
  shoulders: [Group, Group];
  elbows: [Group, Group];
  shirt: Mesh[];
  shorts: Mesh;
  socks: Mesh[];
  skin: Mesh[];
  /** Les avant-bras : nus, ou gantés pour le gardien. */
  hands: Mesh[];
  hair: Mesh;
  /** Le numéro dans le dos, et de quoi le réécrire. */
  back: Mesh;
  numberG: CanvasRenderingContext2D;
  numberMap: CanvasTexture;
  numberKey: string;
}

export interface Rig {
  root: Group;
  body: Group;
  /** Le corps du joueur : le modèle animé s'il a pu être chargé, sinon le corps de secours. */
  model: Body | null;
  /** Le rang de son modèle, quand le match en a plusieurs (voir playerChoice.ts). */
  variant?: number;
  limbs: Limbs | null;
  /** Son déplacement : sa vitesse, où regarde son corps, de quel côté il va, comment il penche (voir locomotion.ts). */
  move: Motion;
  phase: number;
  run: number;
  lie: number;
  dive: number;
  diveSign: number;
  /** Les bras écartés : l'équipe fête son but. */
  open: number;
  /** Il s'appuie sur un adversaire, épaule contre épaule (de −1, à sa droite, à 1, à sa gauche). */
  rub: number;
  /** Le geste capté en cours (vide : aucun), où il en est (secondes), son poids, s'il boucle, s'il est joué en miroir. */
  actName: string;
  actT: number;
  actW: number;
  actLoop: boolean;
  actMirror: boolean;
  /**
   * L'arrêt en cours du gardien (son instant ; −1 : aucun) : de quel côté le ballon lui arrive (1 : à sa gauche), à
   * quelle distance de côté (mètres), la direction de ce côté sur le terrain, et s'il plonge ou reste debout.
   */
  saveAt: number;
  saveSide: 1 | -1;
  saveReach: number;
  saveX: number;
  saveZ: number;
  saveDive: boolean;
}

/** Le gardien face à un tir : où le ballon passe par rapport à lui, et quand. */
export interface Save {
  /** L'instant du contact (secondes de match) : il distingue un arrêt du suivant. */
  at: number;
  /** Où passe le ballon par rapport au gardien, sur le terrain 3D (mètres), et à quelle hauteur. */
  dx: number;
  dz: number;
  high: number;
  /** Le temps écoulé depuis le contact (secondes ; négatif avant). */
  from: number;
  /** Il capte le ballon, le détourne, ou plonge sans l'atteindre. */
  kind: 'prise' | 'parade' | 'battu';
}

export interface Pose {
  scale: number;
  /** À terre (blessé). */
  down?: boolean;
  /** Le gardien plonge (une occasion mise en scène, sans que l'on sache où passe le ballon). */
  diving?: boolean;
  /** Le gardien face à un tir du match : il plonge du bon côté, à la bonne hauteur, au bon moment. */
  save?: Save;
  /** Les bras en l'air : l'équipe fête son but. */
  party?: boolean;
  /** Hauteur du saut. */
  jump?: number;
  /** La frappe : de 0 (rien) à 1 (la jambe droite fouette le ballon). */
  kick?: number;
  /** C'est le gardien : il attend sur ses appuis, et reste face au ballon. */
  keeper?: boolean;
  /** Il a le ballon dans les pieds : il court où il l'emmène. */
  carrier?: boolean;
  /** Un adversaire court contre lui, épaule contre épaule : de quel côté (1 : à sa gauche), et avec quelle force (de 0 à 1). */
  rub?: { side: 1 | -1; w: number };
  /**
   * Un geste capté à jouer : son nom ; l'instant voulu `t` (secondes depuis son début) et son poids `w` quand il est calé
   * sur le contact avec le ballon, sinon il avance avec le temps du match depuis qu'il a commencé ; `loop` : il boucle.
   */
  act?: { name: MoveName; t?: number; w?: number; loop?: boolean };
}

/** Ce qui anime un joueur, au moment où il entre : rien ne bouge encore. */
export const freshRig = (): Omit<Rig, 'root' | 'body' | 'model' | 'limbs'> => ({
  move: newMotion(), phase: Math.random() * 6, run: 0, lie: 0, dive: 0, diveSign: 1, open: 0, rub: 0,
  actName: '', actT: 0, actW: 0, actLoop: false, actMirror: false,
  saveAt: -1, saveSide: 1, saveReach: 0, saveX: 0, saveZ: 0, saveDive: false,
});

const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Deux adversaires à moins de cela l'un de l'autre se touchent (mètres) ; ils s'appuient l'un sur l'autre à partir de cette vitesse (m/s). */
const RUB_WITHIN = 1.3;
const RUB_FROM = 2.2;

/**
 * Le duel à l'épaule : deux adversaires qui courent côte à côte, dans le même sens, tout près l'un de l'autre. Rend,
 * pour le premier, de quel côté est l'autre et avec quelle force ils s'appuient ; rien s'ils ne se touchent pas.
 * Les positions sont celles du terrain 3D (mètres).
 */
export function rubOf(a: Motion, ax: number, az: number, b: Motion, bx: number, bz: number): { side: 1 | -1; w: number } | undefined {
  const d = Math.hypot(bx - ax, bz - az);
  if (d > RUB_WITHIN || a.speed < RUB_FROM || b.speed < RUB_FROM) return undefined;
  // Ils vont dans le même sens : sinon ils se croisent, ils ne luttent pas.
  const same = (a.vx * b.vx + a.vz * b.vz) / (a.speed * b.speed);
  if (same < 0.55) return undefined;
  // L'autre est sur le côté, pas devant ni derrière.
  const lat = ((bx - ax) * Math.cos(a.face) - (bz - az) * Math.sin(a.face)) / Math.max(d, 1e-6);
  if (Math.abs(lat) < 0.5) return undefined;
  const w = smooth(RUB_WITHIN, 0.85, d) * smooth(0.55, 0.85, same) * smooth(RUB_FROM, RUB_FROM + 1.2, Math.min(a.speed, b.speed));
  return w > 0.02 ? { side: lat > 0 ? 1 : -1, w } : undefined;
}

/** Un ballon qui passe à moins de cela du gardien, de côté, se prend debout ; au-delà, il plonge (mètres). */
export const STAND_REACH = 0.75;
/** Jusqu'où vont les mains du gardien au plus fort du plongeon capté, de côté, et à quelle hauteur (mètres, à taille réelle). */
export const DIVE_SPAN = 1.25;
export const DIVE_HEIGHT = 1;
/** La hauteur des mains dans la prise captée, debout (mètres, à taille réelle). */
export const CATCH_HEIGHT = 1.55;
/** Un gardien battu arrive trop court de cela (mètres). */
const BEATEN_SHORT = 0.45;
/** Quand le plongeon quitte le sol (secondes avant le contact), quand il retombe, et quand le gardien se relève. */
const TAKE_OFF = -0.42;
const LANDED = 0.5;
const UP_FROM = 1.25;
const UP_AT = 2.25;

/**
 * Le geste du gardien face à un tir : le plongeon capté (du bon côté) ou la prise debout, calés sur l'instant où le
 * ballon arrive ; et ce qu'il faut y ajouter pour que les mains aillent vraiment au ballon : un pas de côté, une
 * hauteur, un saut.
 */
function saveOf(rig: Rig, sv: Save, scale: number, info: (name: MoveName) => { duration: number; hit: number } | undefined): {
  act?: { name: MoveName; t: number; w: number };
  shift: number;
  lift: number;
  jump: number;
  bend: number;
  air: boolean;
} {
  const m = rig.move;
  if (rig.saveAt !== sv.at) {
    // Un nouveau tir : de quel côté il passe, vu du gardien tel qu'il est tourné à cet instant.
    rig.saveAt = sv.at;
    const lx = Math.cos(m.face);
    const lz = -Math.sin(m.face);
    const lat = sv.dx * lx + sv.dz * lz;
    rig.saveSide = lat >= 0 ? 1 : -1;
    rig.saveReach = Math.abs(lat);
    rig.saveX = lx * rig.saveSide;
    rig.saveZ = lz * rig.saveSide;
    // Il plonge sur un ballon loin de lui ; sur un ballon bas un peu décalé, il se couche dessus ; et un gardien
    // battu s'est toujours jeté, même si le ballon lui passe tout près.
    rig.saveDive = rig.saveReach > STAND_REACH || (sv.high < 0.6 && rig.saveReach > 0.3) || sv.kind === 'battu';
  }
  const from = sv.from;
  if (rig.saveDive) {
    const name: MoveName = rig.saveSide > 0 && info('plongeon-g') ? 'plongeon-g' : 'plongeon';
    const clip = info(name);
    // Le pas de côté : ce qui manque (ou ce qu'il y a en trop) entre l'envergure du plongeon et le ballon ; battu, il
    // arrive trop court.
    const span = DIVE_SPAN * scale;
    const want = clamp(rig.saveReach - span - (sv.kind === 'battu' ? BEATEN_SHORT : 0), -0.6 * scale, 1.6);
    const flown = smooth(TAKE_OFF, -0.03, from) * (1 - smooth(UP_FROM, UP_AT, from));
    // La hauteur : au ras du sol pour un ballon bas, plus haut pour une lucarne ; seulement en l'air.
    const air = smooth(TAKE_OFF, -0.05, from) * (1 - smooth(0.1, LANDED, from));
    const lift = clamp(sv.high - DIVE_HEIGHT * scale, -0.72 * scale, 0.9) * air;
    return {
      act: clip ? { name, t: clip.hit + from, w: Math.min(clamp((from + 0.6) / 0.15, 0, 1), clamp((2.3 - from) / 0.3, 0, 1)) } : undefined,
      shift: want * flown, lift, jump: 0, bend: 0, air: from > TAKE_OFF && from < UP_AT,
    };
  }
  const clip = info('prise');
  // Debout : il se met dans l'axe du ballon, saute s'il est haut, se penche s'il est bas.
  const near = smooth(-0.45, -0.05, from) * (1 - smooth(0.6, 1.3, from));
  const up = clamp(sv.high - CATCH_HEIGHT * scale, 0, 0.8) * Math.sin(Math.PI * clamp((from + 0.3) / 0.6, 0, 1));
  const low = clamp((0.95 * scale - sv.high) / (0.95 * scale), 0, 1) * smooth(-0.4, -0.05, from) * (1 - smooth(0.35, 0.8, from));
  return {
    act: clip ? { name: 'prise', t: clip.hit + from, w: Math.min(clamp((from + 0.5) / 0.15, 0, 1), clamp((0.8 - from) / 0.2, 0, 1)) } : undefined,
    shift: rig.saveReach * near, lift: 0, jump: up, bend: 0.7 * low, air: false,
  };
}

/**
 * Pose un joueur à sa place et l'anime : il court, reste face au jeu ou se tourne dans sa course, frappe, plonge.
 * `dt` est le temps du match écoulé depuis l'image d'avant : nul à l'arrêt sur image, réduit au ralenti. `info` : la
 * durée d'un geste capté et l'instant de son contact (rien si le corps ne l'a pas : le corps de secours n'en a aucun).
 */
export function placeRig(
  rig: Rig, x: number, z: number, dt: number, time: number, ball: Vector3, pose: Pose,
  info: (name: MoveName) => { duration: number; hit: number } | undefined,
): void {
  const k = (rate: number): number => 1 - Math.exp(-dt * rate);
  // Le gardien face à un tir du match : son geste, et ce qui l'amène au ballon.
  const save = pose.save && rig.model ? saveOf(rig, pose.save, pose.scale, info) : null;
  if (!pose.save) rig.saveAt = -1;
  // Son déplacement : sa vitesse, comment il se tient par rapport à sa course, où regarde son corps, comment il penche.
  const m = stepMotion(rig.move, {
    x, z, dt, ballX: ball.x, ballZ: ball.z, frozen: pose.down || pose.diving || !!save?.air, keeper: pose.keeper, carrier: pose.carrier,
  });
  const v = m.speed;
  rig.run = lerp(rig.run, clamp(v / 5.5, 0, 1), k(8));
  rig.phase += v * dt * (2.5 / pose.scale);
  rig.lie = lerp(rig.lie, pose.down ? 1 : 0, k(6));
  if (pose.diving && rig.dive < 0.05) {
    // Il plonge du côté où il partait : à droite ou à gauche de son regard.
    const side = m.vx * Math.cos(m.face) - m.vz * Math.sin(m.face);
    rig.diveSign = side >= 0 ? 1 : -1;
  }
  rig.dive = lerp(rig.dive, pose.diving ? 1 : 0, k(pose.diving ? 9 : 4));
  rig.open = lerp(rig.open, pose.party ? 1 : 0, k(7));
  // Le duel à l'épaule : il s'appuie sur son adversaire, le bras un peu écarté.
  rig.rub = lerp(rig.rub, pose.rub ? pose.rub.side * pose.rub.w : 0, k(8));
  const kick = pose.kick ?? 0;

  // --- Le geste capté : il commence, avance, puis s'efface en douceur ---
  let wanted: Pose['act'] = save ? save.act : pose.act;
  // Le plongeon capté part vers la droite du gardien : pour un plongeon à gauche, on joue le même geste retourné
  // (ou, sans lui, le corps vu dans un miroir).
  const flipped = !save && wanted?.name === 'plongeon' && rig.diveSign > 0;
  if (flipped && wanted && info('plongeon-g')) wanted = { ...wanted, name: 'plongeon-g' };
  const a = wanted && rig.model && info(wanted.name) ? wanted : undefined;
  if (a) {
    if (rig.actName !== a.name) {
      rig.actName = a.name;
      // Une fête ou une attente ne commence pas au même instant pour tout le monde.
      rig.actT = a.loop ? Math.random() * 2 : 0;
      rig.actW = 0;
      rig.actMirror = flipped && a.name === 'plongeon';
    } else rig.actT += dt;
    rig.actLoop = !!a.loop;
    if (a.t !== undefined) {
      rig.actT = a.t;
      rig.actW = a.w ?? 1;
    } else rig.actW = lerp(rig.actW, a.w ?? 1, k(10));
  } else if (rig.actName) {
    if (rig.actLoop) rig.actT += dt;
    rig.actW = lerp(rig.actW, 0, k(8));
    if (rig.actW < 0.02) {
      rig.actName = '';
      rig.actMirror = false;
    }
  }
  // Un geste capté qui met le joueur à terre (plongeon, blessé, chute) remplace le basculement fait à la main.
  const grounded = ['plongeon', 'plongeon-g', 'prise', 'blesse', 'chute', 'tacle'].includes(rig.actName) ? rig.actW : 0;

  const limbs = rig.limbs;
  const jump = (pose.jump ?? 0) + (save?.jump ?? 0);
  if (rig.model) {
    // Le modèle animé : le mouvement capté fait la foulée, au rythme du joueur.
    // Bras en croix pour fêter un but, ouverts à demi pour s'équilibrer sur une tête, tendus au-dessus de la tête pour plonger.
    const air = clamp((pose.jump ?? 0) / (0.55 * pose.scale), 0, 1);
    // Pour fêter un but, les bras montent en V et s'agitent : entre les bras en croix et les bras tendus au-dessus de la tête.
    const cheer = rig.open * (0.5 + 0.14 * Math.sin(time * 9 + rig.phase));
    const act = rig.actName ? { name: rig.actName as MoveName, t: rig.actT, w: rig.actW, loop: rig.actLoop } : undefined;
    rig.model.animate(dt, v, {
      kick, spread: Math.max(rig.open, air * 0.5, Math.abs(rig.rub) * 0.22), reach: Math.max(rig.dive, cheer), dir: m.dir, size: pose.scale,
      look: rig.lie > 0.3 || rig.dive > 0.3 || rig.actW > 0.5 ? 0 : m.look, act, keeper: pose.keeper,
    });
    const lie = rig.lie * (1 - grounded);
    const dive = rig.dive * (1 - grounded);
    // Un geste qui couche le joueur se joue à plat : ses appuis penchés s'effacent.
    const upright = 1 - Math.max(lie, grounded);
    rig.body.rotation.set(m.lean * upright - lie * (Math.PI / 2) + (save?.bend ?? 0), 0, (m.bank - rig.rub * 0.15) * upright * (1 - dive) - rig.diveSign * dive * 1.3);
    rig.body.position.y = lie * 0.14 + dive * 0.3 + (save?.lift ?? 0) / pose.scale;
    rig.body.scale.x = rig.actMirror ? -1 : 1;
  } else if (limbs) {
    // La foulée : la cuisse balance, et le genou plie quand la jambe revient vers l'avant.
    const swing = Math.sin(rig.phase) * rig.run * 0.95;
    const fold = Math.cos(rig.phase);
    limbs.hips[0].rotation.x = swing;
    limbs.hips[1].rotation.x = -swing * (1 - kick) - kick * 1.3;
    limbs.knees[0].rotation.x = rig.run * (0.18 + 1.1 * Math.max(0, -fold));
    limbs.knees[1].rotation.x = rig.run * (0.18 + 1.1 * Math.max(0, fold)) * (1 - kick);
    if (pose.party) {
      limbs.shoulders[0].rotation.x = -2.7 + Math.sin(time * 11) * 0.25;
      limbs.shoulders[1].rotation.x = -2.7 + Math.cos(time * 11) * 0.25;
      limbs.elbows[0].rotation.x = limbs.elbows[1].rotation.x = -0.25;
    } else {
      const reach = rig.dive * -2.6;
      limbs.shoulders[0].rotation.x = -swing * 0.75 + reach + kick * 0.5;
      limbs.shoulders[1].rotation.x = swing * 0.75 + reach - kick * 0.4;
      // Les coudes se plient d'autant plus que le joueur court ; un gardien qui plonge tend les bras.
      limbs.elbows[0].rotation.x = limbs.elbows[1].rotation.x = -(0.22 + rig.run * 1.15) * (1 - rig.dive);
    }
    limbs.shoulders[0].rotation.z = -0.09;
    limbs.shoulders[1].rotation.z = 0.09;
    rig.body.rotation.set(rig.run * 0.16 - rig.lie * (Math.PI / 2), 0, -rig.diveSign * rig.dive * 1.3);
    rig.body.position.y = rig.lie * 0.14 + rig.dive * 0.3 + Math.abs(Math.sin(rig.phase)) * 0.035 * rig.run;
  }
  // Le pas de côté du gardien vers le ballon s'ajoute à sa place du match.
  const shift = save?.shift ?? 0;
  rig.root.position.set(x + rig.saveX * shift, jump, z + rig.saveZ * shift);
  rig.root.rotation.y = m.face;
  rig.root.scale.setScalar(pose.scale);
  rig.root.visible = true;
}
