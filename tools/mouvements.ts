// Les mouvements captés du jeu : il lit les mouvements Mixamo bruts (dossier « mouvements-mixamo », fichiers FBX sans
// personnage, à 30 images par seconde), les transpose sur le squelette du footballeur (src/ui/retarget.ts) et les
// range dans un seul fichier compact, public/models/mouvements.json, que la vue 3D charge avec le modèle.
//
//   npm run mouvements
//   npm run mouvements -- --cible public/models/makehuman-1.glb --sortie public/models/mouvements-makehuman.json
//
// Les fichiers bruts ne sont pas dans le dépôt (voir .gitignore) : seul le résultat converti l'est.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { AnimationClip, AnimationMixer, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MIXAMO_NAMES, retargetClip } from '../src/ui/retarget';
import { gait, slide, steps, type Gait, type GaitOptions } from './allures';
import { footballer as skeletonOf, Skeleton, type Frames } from './squelette';

const SOURCE = 'mouvements-mixamo';
/** Le joueur sur lequel on transpose (« --cible », le joueur du jeu par défaut), et le fichier écrit (« --sortie »). */
const argOf = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const TARGET = argOf('cible') ?? 'public/models/athlete.glb';
/** L'ancien footballeur (« Footballer » par vinish.dev, CC BY 4.0) : on lui reprend son repos, sa marche et sa course. */
const GAIT = 'tools/assets/footballer.glb';
const OUT = argOf('sortie') ?? 'public/models/mouvements.json';
/** Images par seconde gardées : assez pour un geste vif, sans alourdir le fichier. */
const FPS = 24;

/**
 * Les mouvements : le fichier brut, et ce que le jeu en fait. `at` : l'instant du contact, fixé à l'œil quand le
 * mouvement ne le dit pas de lui-même (le ballon reçu sur la poitrine, le tour d'une feinte). `from` : la seconde où
 * commence le passage gardé (le début, si rien n'est dit) ; `loop` : le mouvement se joue en boucle, et ses dernières
 * images (cette durée, en secondes) glissent vers la première pour qu'il recommence sans à-coup ; `arms` : les bras
 * sont rapprochés du corps de cet angle (degrés), sans jamais le toucher. `after` : ce qu'on garde après le contact
 * (une seconde, si rien n'est dit) ; `mirror` : le nom sous lequel on range aussi le même geste retourné gauche-droite.
 */
const MOVES: Record<string, { file: string; what: string; max?: number; fps?: number; at?: number; before?: number; after?: number; gait?: string; from?: number; loop?: number; arms?: number; mirror?: [string, string] }> = {
  // Le repos, la marche et la course : ceux de l'ancien footballeur, transposés comme les autres.
  repos: { file: GAIT, gait: 'Idle', what: 'la respiration d’un joueur à l’arrêt' },
  marche: { file: GAIT, gait: 'Walk', what: 'la marche' },
  course: { file: GAIT, gait: 'Run', what: 'la course' },
  passe: { file: 'passe.fbx', what: 'une passe, du plat du pied' },
  frappe: { file: 'frappe.fbx', what: 'un tir en pleine course' },
  penalty: { file: 'penalty.fbx', what: 'un penalty, après la course d’élan' },
  tete: { file: 'tete.fbx', what: 'une tête, en sautant' },
  tacle: { file: 'tacle.fbx', what: 'un tacle glissé' },
  chute: { file: 'chute.fbx', what: 'un joueur fauché en pleine course' },
  blesse: { file: 'blesse.fbx', what: 'un joueur blessé, au sol' },
  // Le plongeon : l'instant du contact est celui où le gardien est à l'horizontale, les bras tendus (0,87 s) ; on garde
  // la suite (il retombe, se relève). Le même geste, retourné, fait le plongeon de l'autre côté.
  plongeon: { file: 'plongeon.fbx', what: 'le plongeon du gardien, vers sa droite', at: 0.87, before: 0.87, after: 2.34, mirror: ['plongeon-g', 'le plongeon du gardien, vers sa gauche'] },
  // La prise : les mains se referment sur le ballon devant le visage (0,42 s).
  prise: { file: 'prise.fbx', what: 'le gardien qui capte le ballon', at: 0.42, before: 0.42, after: 0.83 },
  gardien: { file: 'gardien-attente.fbx', what: 'le gardien en attente', max: 4, fps: 12, loop: 0.5 },
  // L'enregistrement dure dix secondes, et le joueur y regarde souvent ses pieds : on en garde le passage où il a la tête
  // haute (de 7,9 s à 10,5 s). Ses bras, tenus loin du corps, sont un peu rapprochés.
  attente: { file: 'attente.fbx', what: 'un joueur arrêté, prêt à jouer', from: 7.9, max: 2.6, fps: 12, loop: 0.5, arms: 10 },
  sprint: { file: 'sprint.fbx', what: 'une course rapide' },
  joie: { file: 'joie.fbx', what: 'la joie d’un but', max: 4.5, fps: 15 },
  deception: { file: 'deception.fbx', what: 'la déception d’un but encaissé', max: 4, fps: 15 },
  poings: { file: 'joie-poings.fbx', what: 'la joie d’un but, les deux poings serrés', max: 4, fps: 15 },
  poing: { file: 'joie-poing.fbx', what: 'la joie d’un but, le poing levé', max: 4, fps: 15 },
  touche: { file: 'touche.fbx', what: 'une touche, à deux mains' },
  relance: { file: 'relance.fbx', what: 'la relance à la main du gardien' },
  degagement: { file: 'degagement.fbx', what: 'le dégagement au pied du gardien' },
  controle: { file: 'controle.fbx', what: 'un contrôle du pied, ballon reçu à l’arrêt', at: 0.3 },
  amorti: { file: 'amorti.fbx', what: 'un amorti de la poitrine', at: 0.15 },
  feinte: { file: 'feinte.fbx', what: 'une feinte : un tour sur soi-même, ballon au pied', at: 0.5 },
  // Le corner : le ballon posé au pied du poteau, le recul, l'élan, puis un long ballon. Il en garde 4,9 s avant la
  // frappe (le temps que le tireur passe au ballon, voir CORNER_SETTLE dans src/core/spatial/step.ts).
  corner: { file: 'corner.fbx', what: 'un corner : le ballon posé, le recul, l’élan, puis un long ballon', before: 4.9 },
};

/** Le squelette d'un modèle, tiré de son fichier (voir squelette.ts). */
const footballer = (file = TARGET): Object3D => skeletonOf(file);

/** Les mouvements rangés dans un fichier de modèle (ceux de l'ancien footballeur), relus à la main : une piste par os animé. */
function clipsOf(file: string): AnimationClip[] {
  const b = readFileSync(file);
  const len = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + len).toString()) as {
    nodes: { name?: string }[];
    accessors: { bufferView: number; byteOffset?: number; count: number; type: string }[];
    bufferViews: { byteOffset?: number; byteStride?: number }[];
    animations?: { name: string; channels: { sampler: number; target: { node: number; path: string } }[]; samplers: { input: number; output: number }[] }[];
  };
  const bin = b.subarray(20 + len + 8);
  const read = (i: number): number[] => {
    const a = json.accessors[i];
    const view = json.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type as 'SCALAR' | 'VEC3' | 'VEC4'];
    const stride = view.byteStride ?? n * 4;
    const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const out: number[] = [];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out.push(bin.readFloatLE(from + k * stride + c * 4));
    return out;
  };
  return (json.animations ?? []).map((anim) => {
    const tracks = anim.channels.flatMap((ch) => {
      const s = anim.samplers[ch.sampler];
      const name = json.nodes[ch.target.node].name ?? '';
      if (ch.target.path === 'rotation') return [new QuaternionKeyframeTrack(`${name}.quaternion`, read(s.input), read(s.output))];
      if (ch.target.path === 'translation') return [new VectorKeyframeTrack(`${name}.position`, read(s.input), read(s.output))];
      return [];
    });
    return new AnimationClip(anim.name, -1, tracks);
  });
}

const round = (v: number, d: number): number => Math.round(v * 10 ** d) / 10 ** d;

/**
 * Rapproche les bras du corps de `degrees` au plus, image par image : le bras (de l'épaule au coude) tourne vers la
 * verticale, sans s'en approcher à moins de six degrés ; l'avant-bras et la main suivent. `q` : les rotations de chaque
 * os (dans l'ordre de `bones`) pour chaque image ; le squelette `target` sert à poser l'image, puis retrouve son repos.
 */
function tuck(target: Object3D, bones: string[], q: Float64Array, degrees: number): void {
  const nodes = bones.map((n) => target.getObjectByName(n)!);
  const rest = nodes.map((b) => b.quaternion.clone());
  const frames = q.length / (bones.length * 4);
  const down = new Vector3(0, -1, 0);
  const a = new Vector3();
  const e = new Vector3();
  const axis = new Vector3();
  const turn = new Quaternion();
  const parent = new Quaternion();
  const world = new Quaternion();
  for (let f = 0; f < frames; f++) {
    nodes.forEach((b, i) => b.quaternion.fromArray(q, (f * bones.length + i) * 4));
    target.updateMatrixWorld(true);
    for (const side of ['L', 'R']) {
      const i = bones.indexOf(`UpperArm_${side}`);
      const j = bones.indexOf(`LowerArm_${side}`);
      if (i < 0 || j < 0) continue;
      const arm = nodes[i];
      const dir = nodes[j].getWorldPosition(e).sub(arm.getWorldPosition(a)).normalize();
      const angle = Math.min((degrees * Math.PI) / 180, dir.angleTo(down) - (6 * Math.PI) / 180);
      if (angle <= 0 || axis.crossVectors(dir, down).lengthSq() < 1e-8) continue;
      turn.setFromAxisAngle(axis.normalize(), angle);
      arm.parent!.getWorldQuaternion(parent);
      arm.getWorldQuaternion(world);
      parent.invert().multiply(turn).multiply(world).normalize().toArray(q, (f * bones.length + i) * 4);
    }
  }
  nodes.forEach((b, i) => b.quaternion.copy(rest[i]));
  target.updateMatrixWorld(true);
}

/**
 * Referme une boucle : les `last` dernières images glissent vers la première (la toute dernière lui est égale), les
 * rotations comme la place du bassin. Le mouvement recommence alors sans à-coup.
 */
function close(q: Float64Array, hips: Float64Array, nb: number, last: number): void {
  const frames = hips.length / 3;
  const k = Math.min(last, frames - 1);
  const from = new Quaternion();
  const to = new Quaternion();
  for (let i = 0; i < k; i++) {
    const f = frames - k + i;
    const w = (i + 1) / k;
    for (let b = 0; b < nb; b++) {
      from.fromArray(q, (f * nb + b) * 4);
      to.fromArray(q, b * 4);
      from.slerp(to, w).toArray(q, (f * nb + b) * 4);
    }
    for (let c = 0; c < 3; c++) hips[f * 3 + c] += (hips[c] - hips[f * 3 + c]) * w;
  }
}

/**
 * L'instant du contact avec le ballon dans un geste : pour une frappe, celui où un pied va le plus vite ; pour une tête,
 * celui où la tête est le plus haut. Le jeu cale le geste sur cet instant. Le squelette est remis au repos ensuite.
 */
function hitOf(target: Object3D, clip: AnimationClip, kind: 'pied' | 'tete' | 'chute' | 'glisse' | 'mains', fps: number): number {
  const bones: Object3D[] = [];
  target.traverse((o) => bones.push(o));
  const rest = bones.map((o) => ({ p: o.position.clone(), q: o.quaternion.clone() }));
  const find = (n: string): Object3D => target.getObjectByName(n)!;
  const mixer = new AnimationMixer(target);
  const action = mixer.clipAction(clip);
  action.play();
  let best = -Infinity;
  let at = 0;
  const prev = [new Vector3(), new Vector3()];
  const cur = new Vector3();
  for (let f = 0; f * (1 / fps) <= clip.duration + 1e-6; f++) {
    const t = Math.min(clip.duration, f / fps);
    action.time = t;
    mixer.update(0);
    target.updateMatrixWorld(true);
    let v: number;
    if (kind === 'tete') v = find('Head').getWorldPosition(cur).y;
    else if (kind === 'glisse') v = -find('Hips').getWorldPosition(cur).y;
    else if (kind === 'mains') {
      // Un lancer : l'instant où une main va le plus vite, celui où le ballon part.
      v = 0;
      ['Hand_L', 'Hand_R'].forEach((n, i) => {
        find(n).getWorldPosition(cur);
        if (f > 0) v = Math.max(v, cur.distanceTo(prev[i]));
        prev[i].copy(cur);
      });
    }
    else if (kind === 'chute') {
      // La chute : l'instant où le bassin descend le plus vite ; le contact le précède d'un dixième de seconde.
      find('Hips').getWorldPosition(cur);
      v = f > 0 ? prev[0].y - cur.y : -Infinity;
      prev[0].copy(cur);
    }
    else {
      v = 0;
      ['Foot_L', 'Foot_R'].forEach((n, i) => {
        find(n).getWorldPosition(cur);
        if (f > 0) v = Math.max(v, cur.distanceTo(prev[i]));
        prev[i].copy(cur);
      });
    }
    if (v > best) {
      best = v;
      at = t;
    }
  }
  action.stop();
  mixer.uncacheRoot(target);
  bones.forEach((o, i) => {
    o.position.copy(rest[i].p);
    o.quaternion.copy(rest[i].q as Quaternion);
  });
  target.updateMatrixWorld(true);
  // La glissade et la chute : le contact précède d'un peu le moment le plus bas.
  return kind === 'chute' ? Math.max(0, at - 0.1) : kind === 'glisse' ? Math.max(0, at - 0.15) : at;
}

/** Les gestes calés sur le contact avec le ballon. */
const HIT: Record<string, 'pied' | 'tete' | 'chute' | 'glisse' | 'mains'> = {
  passe: 'pied', frappe: 'pied', penalty: 'pied', corner: 'pied', tete: 'tete', tacle: 'glisse', chute: 'chute', touche: 'mains', relance: 'mains', degagement: 'pied',
};

/** Un mouvement transposé, image par image : les rotations des os dans l'ordre du fichier, et la place du bassin. */
function framesOf(clip: AnimationClip, fps: number): Frames {
  const rot = clip.tracks.filter((t) => t.name.endsWith('.quaternion')) as QuaternionKeyframeTrack[];
  const count = rot[0].times.length;
  const q = new Float64Array(count * rot.length * 4);
  for (let f = 0; f < count; f++) rot.forEach((t, b) => q.set(t.values.subarray(f * 4, f * 4 + 4), (f * rot.length + b) * 4));
  const hips = Float64Array.from(clip.tracks.find((t) => t.name.endsWith('.position'))!.values);
  return { fps, count, q, hips };
}

const target = footballer();
const out: { source: string; fps: number; bones: string[]; moves: Record<string, { what: string; duration: number; fps: number; hit?: number; stride?: number; mid?: number; q: number[]; hips: number[] }> } = {
  source: 'Mouvements Mixamo (Adobe), et repos, marche et course du « Footballer » de vinish.dev (CC BY 4.0), transposés sur le joueur ; trot, pas de côté et recul calculés',
  fps: FPS,
  bones: [],
  moves: {},
};
let missing = 0;
/** Chaque mouvement converti, au plus précis : les allures en sont tirées ensuite. */
const made = new Map<string, Frames>();
for (const [key, move] of Object.entries(MOVES)) {
  const path = move.gait ? move.file : `${SOURCE}/${move.file}`;
  if (!existsSync(path)) {
    console.log(`  absent : ${path}`);
    missing++;
    continue;
  }
  // Une attente ou une fête se joue en boucle : quelques secondes suffisent, à une cadence plus lente.
  const fps = move.fps ?? FPS;
  let clip: AnimationClip;
  if (move.gait) {
    // Un mouvement de l'ancien footballeur : mêmes noms d'os de part et d'autre.
    const old = footballer(move.file);
    const source = clipsOf(move.file).find((c) => c.name === move.gait);
    if (!source) throw new Error(`Mouvement « ${move.gait} » absent de ${move.file}`);
    const same = Object.fromEntries(Object.keys(MIXAMO_NAMES).map((n) => [n, n]));
    clip = retargetClip(target, old, source, fps, true, same);
  } else {
    const buf = readFileSync(path);
    const fbx = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
    clip = retargetClip(target, fbx, fbx.animations[0], fps, true);
  }
  const start = Math.round((move.from ?? 0) * fps);
  const keep = move.max ? Math.min(clip.duration - start / fps, move.max) : clip.duration - start / fps;
  // Les pistes de rotation, toujours dans le même ordre d'os ; puis la place du bassin.
  const rot = clip.tracks.filter((t) => t.name.endsWith('.quaternion')) as QuaternionKeyframeTrack[];
  const bones = rot.map((t) => t.name.slice(0, -'.quaternion'.length));
  if (out.bones.length === 0) out.bones = bones;
  if (bones.join() !== out.bones.join()) throw new Error(`Os différents pour ${key}`);
  let frames = Math.min(rot[0].times.length, start + Math.floor(keep * fps + 1e-6) + 1);
  // Un geste calé sur le contact ne se voit qu'autour de lui : on garde une seconde avant (deux pour une chute ou un
  // tacle, qui commencent plus tôt) et une après, le reste ne servirait jamais.
  let first = start;
  let hit = move.at ?? (HIT[key] ? hitOf(target, clip, HIT[key], fps) : undefined);
  if (hit !== undefined) {
    first = Math.max(0, Math.floor((hit - (move.before ?? 1)) * fps));
    const after = move.after ?? (key === 'chute' ? 1.9 : 1);
    frames = Math.min(frames, Math.ceil((hit + after) * fps) + 1);
    hit -= first / fps;
  }
  const count = frames - first;
  const exact = new Float64Array(count * rot.length * 4);
  for (let f = first; f < frames; f++) rot.forEach((t, b) => exact.set(t.values.subarray(f * 4, f * 4 + 4), ((f - first) * rot.length + b) * 4));
  const hipsTrack = clip.tracks.find((t) => t.name.endsWith('.position'))!;
  const place = Float64Array.from(hipsTrack.values.slice(first * 3, frames * 3));
  if (move.arms) tuck(target, bones, exact, move.arms);
  if (move.loop) close(exact, place, rot.length, Math.round(move.loop * fps));
  made.set(key, { fps, count, q: exact, hips: place });
  const q = Array.from(exact, (v) => round(v, 3));
  const hips = Array.from(place, (v) => round(v, 3));
  const duration = (count - 1) / fps;
  if (hit !== undefined) hit = round(hit, 3);
  out.moves[key] = { what: move.what, duration: round(duration, 3), fps, ...(hit !== undefined && { hit }), q, hips };
  console.log(`  ${key.padEnd(10)} ${duration.toFixed(2)} s, ${count} images${hit !== undefined ? `, contact à ${hit.toFixed(2)} s` : ''} — ${move.what}`);
}
// ---------- Les allures ----------
// La marche, la course et le sprint sont nettoyés (le pied d'appui ne glisse plus) ; le trot est tiré de la course, à
// plus petite foulée ; le sprint gagne en foulée ce que la jambe permet ; les pas de côté et le recul d'un joueur qui
// reste face au jeu sont calculés à partir de sa pose d'attente (celle du gardien pour le gardien).
const sk = new Skeleton(target, out.bones);
const from = (key: string): Frames => {
  const m = made.get(key);
  if (!m) throw new Error(`Le mouvement « ${key} » manque : les allures ne peuvent pas être calculées.`);
  return m;
};
console.log('\nLes allures :');
const put = (key: string, what: string, g: Gait, dir: [number, number] = [0, 1]): void => {
  const m = g.frames;
  out.moves[key] = {
    what, duration: round((m.count - 1) / m.fps, 3), fps: round(m.fps, 3), stride: round(g.stride, 3), mid: round(g.mid, 3),
    q: Array.from(m.q, (v) => round(v, 3)), hips: Array.from(m.hips, (v) => round(v, 3)),
  };
  made.set(key, m);
  console.log(
    `  ${key.padEnd(10)} ${g.speed.toFixed(2)} m/s, cycle de ${((m.count - 1) / m.fps).toFixed(2)} s et ${g.stride.toFixed(2)} m, appui ${Math.round(g.duty * 100)} % du cycle, ` +
      `glissement ${(slide(sk, g, dir) * 100).toFixed(1)} cm/s${g.short > 0.002 ? `, jambe trop courte de ${(g.short * 100).toFixed(1)} cm` : ''} — ${what}`,
  );
};
put('marche', MOVES.marche.what, gait(sk, from('marche'), { duty: 0.5, speed: 1.45 }));
put('trot', 'le trot : une course à petite foulée, le buste droit', gait(sk, from('course'), { speed: 3, duty: 0.34, lift: 0.5, sway: 0.7, swing: 0.9, arms: 0.45, duration: 0.72 }));
put('course', MOVES.course.what, gait(sk, from('course'), { duty: 0.25, swing: 1.25, arms: 0.28 }));
put('sprint', MOVES.sprint.what, gait(sk, from('sprint'), { speed: 7.4, duty: 0.25 }));
/** Les petits pas d'un joueur de champ, à partir de sa pose d'attente ; ceux du gardien, à partir de la sienne. */
const FIELD = { speed: 2.3, cycle: 0.44, duty: 0.42, lift: 0.07, wide: 0.24, crouch: 0.07, bob: 0.012, lean: 0.05, arms: 0.05, stoop: 0.3 };
const KEEPER = { speed: 2.1, cycle: 0.44, duty: 0.44, lift: 0.06, wide: 0.3, crouch: 0.03, bob: 0.012, lean: 0.03, arms: 0.03 };
put('recul', 'le recul face au jeu, à petits pas', steps(sk, from('attente'), 0, { ...FIELD, dir: [0, -1], speed: 2.5, cycle: 0.46, wide: 0.13, lean: 0, stoop: 0.34, crouch: 0.1 }), [0, -1]);
put('pas-g', 'les pas chassés vers la gauche', steps(sk, from('attente'), 0, { ...FIELD, dir: [1, 0] }), [1, 0]);
put('pas-d', 'les pas chassés vers la droite', steps(sk, from('attente'), 0, { ...FIELD, dir: [-1, 0] }), [-1, 0]);
put('garde-g', 'le gardien se décale vers sa gauche', steps(sk, from('gardien'), 0, { ...KEEPER, dir: [1, 0] }), [1, 0]);
put('garde-d', 'le gardien se décale vers sa droite', steps(sk, from('gardien'), 0, { ...KEEPER, dir: [-1, 0] }), [-1, 0]);
put('garde-recul', 'le gardien recule vers sa ligne', steps(sk, from('gardien'), 0, { ...KEEPER, dir: [0, -1], wide: 0.2, lean: -0.04 }), [0, -1]);

// ---------- Les allures captées, si on les a ----------
/**
 * Le trot, le recul et les pas de côté ci-dessus sont calculés, faute de mouvement capté. Si un vrai mouvement est
 * déposé dans « mouvements-mixamo » sous l'un de ces noms (un cycle qui boucle, joué sur place ou non), il prend la
 * place du mouvement calculé : il est transposé puis nettoyé comme les autres allures (le pied d'appui ne glisse pas),
 * et sa vitesse naturelle est mesurée. `mirror` : le même mouvement, retourné gauche-droite, sert pour l'autre côté.
 */
const CAPTURED: Record<string, { file: string; dir: [number, number]; what: string; mirror?: [string, string]; options?: GaitOptions }> = {
  trot: { file: 'trot.fbx', dir: [0, 1], what: 'le trot (capté)' },
  recul: { file: 'recul.fbx', dir: [0, -1], what: 'le recul face au jeu (capté)' },
  'pas-g': { file: 'pas-gauche.fbx', dir: [1, 0], what: 'les pas chassés vers la gauche (captés)', mirror: ['pas-d', 'les pas chassés vers la droite (captés)'] },
  'garde-g': { file: 'gardien-pas-gauche.fbx', dir: [1, 0], what: 'le gardien se décale vers sa gauche (capté)', mirror: ['garde-d', 'le gardien se décale vers sa droite (capté)'] },
  'garde-recul': { file: 'gardien-recul.fbx', dir: [0, -1], what: 'le gardien recule vers sa ligne (capté)' },
};
for (const [key, c] of Object.entries(CAPTURED)) {
  const path = `${SOURCE}/${c.file}`;
  if (!existsSync(path)) continue;
  const buf = readFileSync(path);
  const fbx = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  // Le cycle est repris en entier, à une cadence qui tombe juste sur sa dernière image.
  const clip = fbx.animations[0];
  const fps = Math.max(8, Math.round(clip.duration * FPS)) / clip.duration;
  const g = gait(sk, framesOf(retargetClip(target, fbx, clip, fps, true), fps), { dir: c.dir, ...c.options });
  put(key, c.what, g, c.dir);
  if (c.mirror) put(c.mirror[0], c.mirror[1], { ...g, frames: sk.mirror(g.frames), mid: (g.mid + 0.5) % 1 }, [-c.dir[0], c.dir[1]]);
}

// ---------- Les gestes retournés gauche-droite ----------
for (const [key, move] of Object.entries(MOVES)) {
  const m = made.get(key);
  const base = out.moves[key];
  if (!move.mirror || !m || !base) continue;
  const [name, what] = move.mirror;
  const flipped = sk.mirror(m);
  out.moves[name] = { ...base, what, q: Array.from(flipped.q, (v) => round(v, 3)), hips: Array.from(flipped.hips, (v) => round(v, 3)) };
  console.log(`  ${name.padEnd(10)} le geste « ${key} », retourné — ${what}`);
}

const text = JSON.stringify(out);
writeFileSync(OUT, text);
console.log(`\n${Object.keys(out.moves).length} mouvements, ${out.bones.length} os, ${(text.length / 1024).toFixed(0)} Ko → ${OUT}${missing ? ` (${missing} absents)` : ''}`);
