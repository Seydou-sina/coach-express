// Les allures du joueur : de quoi nettoyer un cycle de marche ou de course (le pied d'appui ne glisse plus : il recule
// sous le corps à vitesse constante, celle du joueur), en tirer une allure voisine (un trot à partir de la course, un
// sprint à plus longue foulée), et calculer les allures qu'aucun mouvement capté ne donne : les pas de côté et le recul
// d'un joueur qui reste face au jeu. Sert à « npm run mouvements ».

import { Quaternion, Vector3 } from 'three';
import type { Frames, Skeleton } from './squelette';

const SIDES = ['L', 'R'] as const;
type Side = (typeof SIDES)[number];

/** Le talon et l'avant-pied (là où le pied appuie) : leur place par rapport à la cheville, pied à plat au repos (mètres). */
export const HEEL = new Vector3(0, -0.063, -0.06);
export const BALL = new Vector3(0, -0.063, 0.14);
/** De combien l'avant-pied est devant le talon, pied à plat. */
const FOOT = BALL.z - HEEL.z;
/** La hauteur que garde la semelle au-dessus de l'herbe quand le pied est en l'air (mètres). */
const CLEAR = 0.03;
/** De combien le bassin peut descendre, au plus, pour que la jambe d'appui atteigne le sol (mètres). */
const MAX_DROP = 0.05;

/** Une allure : son cycle, la distance qu'il couvre (mètres), et le moment du cycle où le pied gauche passe sous la hanche (de 0 à 1). */
export interface Gait {
  frames: Frames;
  stride: number;
  mid: number;
  /** La vitesse naturelle de l'allure (m/s), et la part du cycle où chaque pied est en appui. */
  speed: number;
  duty: number;
  /** Ce qui a manqué de jambe pour poser le pied où il fallait, au pire (mètres). */
  short: number;
}

export interface GaitOptions {
  /** La vitesse voulue (m/s) : la foulée s'allonge ou se raccourcit d'autant. Sans elle : celle du mouvement d'origine. */
  speed?: number;
  /** La part du cycle où chaque pied est en appui ; sans elle, celle qu'on trouve dans le mouvement d'origine. */
  duty?: number;
  /** La hauteur du pied en l'air et le déroulé du pied, par rapport à l'origine (1 : inchangés). */
  lift?: number;
  /** L'ampleur des mouvements du haut du corps et du bassin autour de leur moyenne (1 : inchangée). */
  sway?: number;
  /** L'ampleur du balancement des bras autour de leur moyenne (sans elle : celle du haut du corps). */
  swing?: number;
  /** Les bras sont abaissés de cet angle (radians) : les coudes reculent, les mains descendent vers la taille. */
  arms?: number;
  /** La durée du cycle (secondes) ; sans elle, celle d'origine. */
  duration?: number;
  /** Au-dessous de cette hauteur au-dessus de son point le plus bas, la semelle est en appui (mètres). */
  margin?: number;
  /** Combien d'images on calcule pour une image d'origine : les appuis en sont plus précis. */
  fine?: number;
  /** Où va le joueur, vu de lui (x vers sa gauche, z devant lui) : devant lui, si rien n'est dit ; sur le côté pour des pas chassés, derrière pour un recul. */
  dir?: [number, number];
}

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** La moyenne de rotations voisines. */
function meanQuat(list: Quaternion[]): Quaternion {
  const out = new Quaternion(0, 0, 0, 0);
  for (const q of list) {
    const s = q.dot(list[0]) < 0 ? -1 : 1;
    out.set(out.x + s * q.x, out.y + s * q.y, out.z + s * q.z, out.w + s * q.w);
  }
  return out.normalize();
}

/** Le même cycle, avec `k` fois plus d'images : chaque rotation glisse de l'une à la suivante. */
function finer(m: Frames, k: number, nb: number): Frames {
  if (k <= 1) return m;
  const N = m.count - 1;
  const out: Frames = { fps: m.fps * k, count: N * k + 1, q: new Float64Array((N * k + 1) * nb * 4), hips: new Float64Array((N * k + 1) * 3) };
  const a = new Quaternion();
  const b = new Quaternion();
  for (let f = 0; f <= N * k; f++) {
    const i = Math.min(N - 1, Math.floor(f / k));
    const t = f / k - i;
    for (let bone = 0; bone < nb; bone++) {
      a.fromArray(m.q, (i * nb + bone) * 4);
      b.fromArray(m.q, ((i + 1) * nb + bone) * 4);
      a.slerp(b, t).toArray(out.q, (f * nb + bone) * 4);
    }
    for (let c = 0; c < 3; c++) out.hips[f * 3 + c] = m.hips[i * 3 + c] + (m.hips[(i + 1) * 3 + c] - m.hips[i * 3 + c]) * t;
  }
  return out;
}

/**
 * Nettoie un cycle de marche ou de course, ou en tire une allure voisine. Tant qu'un pied porte le joueur, le point de
 * sa semelle qui touche la pelouse (le talon quand la pointe est levée, l'avant-pied ensuite) y reste fixe : vu du
 * corps, il recule à vitesse constante, celle du joueur, sans monter ni dériver. Le pied en l'air est décalé d'autant
 * pour partir d'où l'appui finit et arriver où le suivant commence. Les jambes sont reposées par le calcul (cuisse et
 * tibia pliés pour mettre la cheville où il faut) ; le haut du corps garde son mouvement, plus ou moins ample.
 */
export function gait(sk: Skeleton, source: Frames, o: GaitOptions = {}): Gait {
  const nb = sk.bones.length;
  const m = finer(source, o.fine ?? 2, nb);
  const N = m.count - 1;
  const dt = 1 / m.fps;
  const lift = o.lift ?? 1;
  const sway = o.sway ?? 1;
  // Où il va, et la place d'un point le long de sa route.
  const D = new Vector3(o.dir?.[0] ?? 0, 0, o.dir?.[1] ?? 1).normalize();
  const along = (p: Vector3): number => p.x * D.x + p.z * D.z;

  // --- Le mouvement d'origine, pied par pied ---
  const track = SIDES.map((side) => {
    const ankle: Vector3[] = [];
    const rot: Quaternion[] = [];
    const pole: Vector3[] = [];
    const low: number[] = [];
    for (let f = 0; f < N; f++) {
      sk.pose(m, f);
      const a = sk.at(`Foot_${side}`);
      const t = sk.turned(`Foot_${side}`);
      ankle.push(a);
      rot.push(t);
      pole.push(sk.at(`LowerLeg_${side}`).sub(sk.at(`UpperLeg_${side}`)));
      low.push(a.y + Math.min(HEEL.clone().applyQuaternion(t).y, BALL.clone().applyQuaternion(t).y));
    }
    // L'appui : la plus longue suite d'images où la semelle est au sol et où le pied recule.
    const floor = Math.min(...low) + (o.margin ?? 0.045);
    const on = low.map((y, f) => y < floor && along(ankle[mod(f + 1, N)]) < along(ankle[mod(f - 1, N)]));
    let from = 0;
    let len = 0;
    for (let f = 0; f < N; f++) {
      if (!on[f] || on[mod(f - 1, N)]) continue;
      let k = 1;
      while (k < N && on[mod(f + k, N)]) k++;
      if (k > len) {
        len = k;
        from = f;
      }
    }
    if (len < 2) throw new Error("Pas d'appui trouvé dans ce cycle");
    // L'appui voulu : autour du même milieu, plus court ou plus long.
    if (o.duty !== undefined) {
      const want = Math.max(2, Math.round(o.duty * N) + 1);
      from = Math.round(from + (len - 1) / 2 - (want - 1) / 2);
      len = want;
    }
    return { side, ankle, rot, pole, from, len };
  });

  // Le déroulé du pied, plus ou moins marqué : de son orientation à plat (au repos) vers celle du mouvement.
  const FLAT = new Quaternion();
  const turn = track.map((t) => t.rot.map((q) => FLAT.clone().slerp(q, lift)));
  /** Le point de la semelle qui touche le sol, pour une orientation du pied : sa place par rapport à la cheville, et son avance sur le talon à plat. */
  const contact = (q: Quaternion): { off: Vector3; ahead: number } => {
    const heel = HEEL.clone().applyQuaternion(q);
    const ball = BALL.clone().applyQuaternion(q);
    return heel.y < ball.y ? { off: heel, ahead: 0 } : { off: ball, ahead: FOOT };
  };

  // --- La vitesse naturelle : ce que le corps avance pendant qu'un pied le porte, en moyenne sur les deux pieds ---
  /** Où est le talon de ce pied s'il était à plat là où la semelle touche : le point qui doit rester fixe sur la pelouse. */
  const anchor = (t: (typeof track)[number], i: number, f: number): Vector3 => {
    const c = contact(turn[i][mod(f, N)]);
    const a = t.ankle[mod(f, N)];
    return new Vector3(a.x + c.off.x, 0, a.z + c.off.z - c.ahead);
  };
  const where = (t: (typeof track)[number], i: number, f: number): number => along(anchor(t, i, f));
  const natural = track.reduce((s, t, i) => s + (where(t, i, t.from) - where(t, i, t.from + t.len - 1)) / ((t.len - 1) * dt), 0) / track.length;
  const duration = o.duration ?? N * dt;
  // La vitesse voulue, rapportée à la durée d'origine : c'est le cycle entier qui est ralenti ou accéléré ensuite.
  const speed = o.speed ?? natural;
  const v = (speed * duration) / (N * dt);

  // --- Le haut du corps : son mouvement autour de sa moyenne ---
  const legs = new Set(SIDES.flatMap((s) => [`UpperLeg_${s}`, `LowerLeg_${s}`, `Foot_${s}`]));
  const local = sk.bones.map((_, b) => Array.from({ length: N }, (_, f) => new Quaternion().fromArray(m.q, (f * nb + b) * 4)));
  const mean = local.map(meanQuat);
  const hipY = Array.from({ length: N }, (_, f) => m.hips[f * 3 + 1]);
  const hipMean = hipY.reduce((s, y) => s + y, 0) / N;

  // --- Où poser chaque cheville, image par image ---
  sk.rest();
  const want = track.map((t, i) => {
    const last = t.from + t.len - 1;
    const centre = (t.from + last) / 2;
    const frames = Array.from({ length: t.len }, (_, k) => t.from + k);
    // Où le talon se pose, vu du corps au milieu de l'appui : au plus près du mouvement d'origine.
    const spot = new Vector3();
    for (const f of frames) spot.add(anchor(t, i, f).addScaledVector(D, v * (f - centre) * dt));
    spot.divideScalar(t.len);
    const ankle: Vector3[] = [];
    // En appui : le point de contact reste fixe sur la pelouse, donc recule sous le corps à la vitesse du joueur.
    for (const f of frames) {
      const c = contact(turn[i][mod(f, N)]);
      const back = v * (f - centre) * dt;
      ankle[mod(f, N)] = new Vector3(spot.x - D.x * back - c.off.x, -c.off.y, spot.z - D.z * back + c.ahead - c.off.z);
    }
    // En l'air : le mouvement d'origine, ramené entre l'endroit où l'appui finit et celui où le suivant commence (une
    // foulée plus courte raccourcit d'autant le chemin du pied), sa hauteur plus ou moins marquée. Le pied ne rase
    // jamais l'herbe : il la quitte franchement et ne la retrouve qu'en se posant.
    const end = mod(last, N);
    const start = mod(t.from, N);
    const span = along(t.ankle[start]) - along(t.ankle[end]);
    const scale = Math.abs(span) > 0.05 ? (along(ankle[start]) - along(ankle[end])) / span : 1;
    const c1 = ankle[end].clone().sub(t.ankle[end]);
    const c0 = ankle[start].clone().sub(t.ankle[start]);
    const air = N - t.len + 1;
    for (let k = 1; k < air; k++) {
      const f = mod(last + k, N);
      const s = k / air;
      const p = t.ankle[f].clone().add(c1.clone().lerp(c0, s));
      p.addScaledVector(D, along(ankle[end]) + (along(t.ankle[f]) - along(t.ankle[end])) * scale - along(p));
      const base = ankle[end].y + (ankle[start].y - ankle[end].y) * s;
      p.y = base + (p.y - base) * lift;
      const q = turn[i][f];
      const sole = p.y + Math.min(HEEL.clone().applyQuaternion(q).y, BALL.clone().applyQuaternion(q).y);
      const clear = CLEAR * Math.min(1, 5 * s, 5 * (1 - s));
      if (sole < clear) p.y += clear - sole;
      ankle[f] = p;
    }
    const rest = sk.restFacing(`Foot_${t.side}`);
    const planted = new Set(frames.map((f) => mod(f, N)));
    return { side: t.side as Side, ankle, rot: turn[i].map((q) => q.clone().multiply(rest)), pole: t.pole, centre, spot: along(spot), duty: (t.len - 1) / N, planted };
  });

  // --- Le haut du corps de chaque image, et où sont alors les hanches ---
  const q = new Quaternion();
  const swing = o.swing ?? sway;
  const lower = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), o.arms ?? 0);
  const upper = (f: number, drop = 0): void => {
    sk.pose(m, f);
    if (sway !== 1 || swing !== 1) {
      sk.bones.forEach((name, b) => {
        if (legs.has(name)) return;
        const amount = name.includes('Arm') || name.startsWith('Hand') ? swing : sway;
        if (amount !== 1) sk.nodes[b].quaternion.copy(q.copy(mean[b]).slerp(local[b][f], amount));
      });
      sk.hips.position.y = hipMean + (hipY[f] - hipMean) * sway;
    }
    sk.hips.position.y -= drop;
    sk.root.updateMatrixWorld(true);
    if (o.arms) {
      sk.swing('UpperArm_L', lower);
      sk.swing('UpperArm_R', lower);
    }
  };
  const hip = want.map(() => [] as Vector3[]);
  for (let f = 0; f < N; f++) {
    upper(f);
    want.forEach((w, i) => hip[i].push(sk.at(`UpperLeg_${w.side}`)));
  }
  // La longueur d'une jambe presque tendue : au-delà, le pied n'arrive plus où on le veut.
  sk.rest();
  const leg = (sk.at('LowerLeg_L').distanceTo(sk.at('UpperLeg_L')) + sk.at('Foot_L').distanceTo(sk.at('LowerLeg_L'))) * 0.995;
  // Ce qui manque de jambe pendant l'appui, au pire, si on avance l'appui de `shift` sous le corps.
  const lack = (i: number, shift: number): number => {
    let worst = 0;
    for (const f of want[i].planted) {
      const a = want[i].ankle[f];
      worst = Math.max(worst, Math.hypot(a.x + D.x * shift - hip[i][f].x, a.y - hip[i][f].y, a.z + D.z * shift - hip[i][f].z) - leg);
    }
    return worst;
  };
  // L'appui est recentré sous le bassin, là où la jambe peine le moins (le même décalage pour les deux pieds).
  let shift = 0;
  let least = Math.max(lack(0, 0), lack(1, 0));
  for (let s = -0.15; s <= 0.15 + 1e-9; s += 0.005) {
    const l = Math.max(lack(0, s), lack(1, s));
    if (l < least - 1e-4) {
      least = l;
      shift = s;
    }
  }
  for (const w of want) for (const a of w.ankle) a.addScaledVector(D, shift);
  // Là où la jambe reste trop courte, le bassin descend de ce qu'il faut ; la descente est étalée sur les images
  // voisines, pour qu'il ne tressaute pas.
  const need = Array.from({ length: N }, (_, f) => {
    let d = 0;
    want.forEach((w, i) => {
      if (!w.planted.has(f)) return;
      const a = w.ankle[f];
      const r2 = (a.x - hip[i][f].x) ** 2 + (a.z - hip[i][f].z) ** 2;
      if (r2 < leg * leg) d = Math.max(d, hip[i][f].y - a.y - Math.sqrt(leg * leg - r2));
    });
    return Math.min(MAX_DROP, d);
  });
  const SPREAD = 3;
  const widest = need.map((_, f) => Math.max(...Array.from({ length: 2 * SPREAD + 1 }, (_, k) => need[mod(f + k - SPREAD, N)])));
  const drop = widest.map((_, f) => Array.from({ length: 2 * SPREAD + 1 }, (_, k) => widest[mod(f + k - SPREAD, N)]).reduce((s, d) => s + d, 0) / (2 * SPREAD + 1));

  // --- Les images de l'allure ---
  const out: Frames = { fps: N / duration, count: N + 1, q: new Float64Array((N + 1) * nb * 4), hips: new Float64Array((N + 1) * 3) };
  let short = 0;
  for (let f = 0; f < N; f++) {
    upper(f, drop[f]);
    for (const w of want) {
      // Une jambe trop courte ne compte qu'en appui : en l'air, le pied passe simplement un peu moins loin.
      const miss = sk.reach(w.side, w.ankle[f], w.pole[f], w.rot[f]);
      if (w.planted.has(f)) short = Math.max(short, miss);
    }
    sk.keep(out, f);
  }
  // Le cycle se referme : la dernière image est la première.
  out.q.copyWithin(N * nb * 4, 0, nb * 4);
  out.hips.copyWithin(N * 3, 0, 3);
  sk.rest();
  // Le moment où le pied gauche passe sous la hanche : le milieu de sa semelle à l'aplomb de l'articulation.
  const left = want.find((w) => w.side === 'L')!;
  const under = left.centre + (left.spot + shift + (FOOT / 2) * D.z - along(sk.at('UpperLeg_L'))) / (v * dt);
  return { frames: out, stride: speed * duration, mid: mod(under / N, 1), speed, duty: (want[0].duty + want[1].duty) / 2, short };
}

export interface StepOptions {
  /** Où il va, vu de lui : x vers sa gauche, z devant lui (un vecteur de longueur 1). */
  dir: [number, number];
  /** Sa vitesse naturelle (m/s) et la durée du cycle (secondes). */
  speed: number;
  cycle: number;
  /** La part du cycle où chaque pied est en appui : sous une moitié, il y a un temps de vol entre deux appuis. */
  duty: number;
  /** La hauteur du pied en l'air (mètres). */
  lift: number;
  /** L'écart des pieds : la distance de chaque cheville à l'axe du corps (mètres). */
  wide: number;
  /** Il se tient plus bas que dans sa pose de départ (mètres), et rebondit de cette hauteur à chaque pas. */
  crouch: number;
  bob: number;
  /** Le buste penche vers là où il va (radians), et les bras battent de cet angle. */
  lean: number;
  arms: number;
  /** Il se tient sur ses appuis : le buste penché vers l'avant de cet angle (radians), le bassin un peu en arrière, la tête droite. */
  stoop?: number;
  fps?: number;
}

const UP = new Vector3(0, 1, 0);
/** L'axe autour duquel le buste penche vers l'avant (le joueur regarde vers +z). */
const FORWARD_TILT = new Vector3(1, 0, 0);

/**
 * Calcule les petits pas d'un joueur qui se déplace sans se retourner : pas chassés sur le côté, recul. On part d'une
 * pose d'attente (genoux fléchis), on déplace les pieds l'un après l'autre dans la direction voulue, et les jambes
 * suivent. Le pied gauche se pose au début du cycle, le droit une moitié de cycle plus tard.
 */
export function steps(sk: Skeleton, base: Frames, baseFrame: number, o: StepOptions): Gait {
  const fps = o.fps ?? 24;
  const N = Math.max(6, Math.round(o.cycle * fps));
  const nb = sk.bones.length;
  const out: Frames = { fps: N / o.cycle, count: N + 1, q: new Float64Array((N + 1) * nb * 4), hips: new Float64Array((N + 1) * 3) };
  const dir = new Vector3(o.dir[0], 0, o.dir[1]).normalize();
  // La longueur d'un appui : ce que le corps parcourt pendant que le pied est au sol.
  const S = o.speed * o.duty * o.cycle;
  sk.pose(base, baseFrame);
  const hips0 = sk.at('Hips');
  const feet = SIDES.map((side, i) => {
    const a = sk.at(`Foot_${side}`);
    const sign = i === 0 ? 1 : -1;
    return { side, sign, off: i * 0.5, rest: new Vector3(sign * o.wide, a.y, a.z), rot: sk.facing(`Foot_${side}`) };
  });
  // Le buste penche vers là où il va : il tourne autour de l'axe horizontal perpendiculaire à sa route.
  const tilt = new Quaternion().setFromAxisAngle(new Vector3().crossVectors(UP, dir).normalize(), o.lean);
  let short = 0;
  const mid = o.duty / 2;
  for (let f = 0; f < N; f++) {
    const p = f / N;
    sk.pose(base, baseFrame);
    // Le bassin : plus bas, et au plus bas quand un pied est en plein appui.
    sk.moveHips(hips0.clone().add(new Vector3(0, -o.crouch - o.bob * Math.cos(4 * Math.PI * (p - mid)), 0)));
    if (o.lean) sk.swing('Hips', tilt);
    if (o.stoop) {
      sk.moveHips(sk.at('Hips').add(new Vector3(0, 0, -0.12 * o.stoop)));
      sk.swing('Hips', new Quaternion().setFromAxisAngle(FORWARD_TILT, 0.4 * o.stoop));
      sk.swing('Spine', new Quaternion().setFromAxisAngle(FORWARD_TILT, 0.6 * o.stoop));
      sk.swing('Neck', new Quaternion().setFromAxisAngle(FORWARD_TILT, -0.6 * o.stoop));
    }
    for (const foot of feet) {
      const ps = mod(p - foot.off, 1);
      let u: number;
      let y = 0;
      if (ps < o.duty) u = S / 2 - (S * ps) / o.duty;
      else {
        const q = (ps - o.duty) / (1 - o.duty);
        u = -S / 2 + (S * (1 - Math.cos(Math.PI * q))) / 2;
        y = o.lift * Math.sin(Math.PI * q);
      }
      const ankle = foot.rest.clone().addScaledVector(dir, u);
      ankle.y += y;
      // Les genoux plient vers l'avant, un peu ouverts.
      short = Math.max(short, sk.reach(foot.side, ankle, new Vector3(foot.sign * 0.3, 0, 1), foot.rot));
    }
    // Les bras accompagnent : ils s'écartent un peu à chaque appui.
    if (o.arms) {
      const beat = o.arms * Math.cos(4 * Math.PI * (p - mid));
      sk.swing('UpperArm_L', new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), beat));
      sk.swing('UpperArm_R', new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -beat));
    }
    sk.keep(out, f);
  }
  out.q.copyWithin(N * nb * 4, 0, nb * 4);
  out.hips.copyWithin(N * 3, 0, 3);
  sk.rest();
  return { frames: out, stride: o.speed * o.cycle, mid, speed: o.speed, duty: o.duty, short };
}

/**
 * Le glissement des appuis d'une allure jouée à sa vitesse naturelle : la vitesse moyenne (m/s) du point de la semelle
 * qui touche la pelouse (talon ou avant-pied), tant qu'il la touche. Zéro : le pied ne bouge pas tant qu'il porte le
 * joueur. `dir` : où va le joueur (x vers sa gauche, z devant lui).
 */
export function slide(sk: Skeleton, g: Gait, dir: [number, number] = [0, 1]): number {
  const m = g.frames;
  const N = m.count - 1;
  const dt = 1 / m.fps;
  let sum = 0;
  let n = 0;
  for (const side of SIDES) {
    const spot: { p: Vector3; heel: boolean }[] = [];
    for (let f = 0; f < N; f++) {
      sk.pose(m, f);
      const a = sk.at(`Foot_${side}`);
      const t = sk.turned(`Foot_${side}`);
      const heel = HEEL.clone().applyQuaternion(t).add(a);
      const ball = BALL.clone().applyQuaternion(t).add(a);
      spot.push(heel.y < ball.y ? { p: heel, heel: true } : { p: ball, heel: false });
    }
    // Au sol : au plus bas de ce que la semelle atteint dans le cycle, à quelques millimètres près.
    const floor = Math.min(...spot.map((c) => c.p.y)) + 0.004;
    for (let f = 0; f < N; f++) {
      const a = spot[f];
      const b = spot[mod(f + 1, N)];
      if (a.heel !== b.heel || a.p.y > floor || b.p.y > floor) continue;
      // Sur la pelouse : le déplacement du pied par rapport au corps, plus celui du corps.
      const dx = b.p.x - a.p.x + dir[0] * g.speed * dt;
      const dz = b.p.z - a.p.z + dir[1] * g.speed * dt;
      sum += Math.hypot(dx, dz) / dt;
      n++;
    }
  }
  sk.rest();
  return n ? sum / n : 0;
}

/**
 * La dérive des appuis d'une allure jouée à sa vitesse naturelle : de combien, au pire, le point de la semelle qui
 * touche la pelouse s'y déplace pendant qu'il la touche (mètres). Contrairement au glissement (une vitesse moyenne,
 * sensible au moindre arrondi), c'est la distance qui se verrait à l'écran. `cycle` : la distance du cycle (mètres).
 */
export function drift(sk: Skeleton, m: Frames, cycle: number, dir: [number, number] = [0, 1]): number {
  const N = m.count - 1;
  const dt = 1 / m.fps;
  const v = cycle / (N * dt);
  let worst = 0;
  for (const side of SIDES) {
    const spot: { p: Vector3; heel: boolean }[] = [];
    for (let f = 0; f < N; f++) {
      sk.pose(m, f);
      const a = sk.at(`Foot_${side}`);
      const t = sk.turned(`Foot_${side}`);
      const heel = HEEL.clone().applyQuaternion(t).add(a);
      const ball = BALL.clone().applyQuaternion(t).add(a);
      spot.push(heel.y < ball.y ? { p: heel, heel: true } : { p: ball, heel: false });
    }
    const floor = Math.min(...spot.map((c) => c.p.y)) + 0.004;
    // Où est le point de contact sur la pelouse : sa place vue du corps, plus le chemin du corps depuis le début.
    const ground = (f: number, k: number): [number, number] => [spot[f].p.x + dir[0] * v * k * dt, spot[f].p.z + dir[1] * v * k * dt];
    for (let f = 0; f < N; f++) {
      // Le début d'un appui sur ce point de la semelle : on le suit tant qu'il touche.
      const prev = spot[mod(f - 1, N)];
      if (spot[f].p.y > floor || (prev.p.y <= floor && prev.heel === spot[f].heel)) continue;
      const [x0, z0] = ground(f, 0);
      for (let k = 1; k < N; k++) {
        const c = spot[mod(f + k, N)];
        if (c.p.y > floor || c.heel !== spot[f].heel) break;
        const [x, z] = ground(mod(f + k, N), k);
        worst = Math.max(worst, Math.hypot(x - x0, z - z0));
      }
    }
  }
  sk.rest();
  return worst;
}
