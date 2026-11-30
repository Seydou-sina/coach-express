// La transposition d'un mouvement capté (Mixamo, squelette « mixamorig » d'environ 65 os) sur le squelette du
// footballeur (17 os). Les deux squelettes n'ont ni la même pose de repos (bras à l'horizontale ou le long du corps),
// ni les mêmes axes propres à chaque os : copier les rotations telles quelles tordrait les membres. On transpose donc
// le mouvement dans l'espace du monde, image par image :
// - chaque os suit la rotation que l'os correspondant a prise depuis sa pose de repos (le bassin, le buste, la tête, les
//   mains, les pieds) ;
// - un membre (bras, avant-bras, cuisse, jambe, colonne, cou) est en plus redressé pour pointer exactement dans la même
//   direction que dans le mouvement capté : c'est ce qui rattrape l'écart entre les poses de repos.
// - une main suit le poignet tel qu'il plie dans le mouvement capté, par rapport à l'avant-bras : sa rotation depuis le
//   repos ne vaudrait rien quand les bras ne sont pas au repos dans la même pose (le long du corps, ou en croix).
// Le bassin garde sa hauteur, mise à l'échelle de la taille du footballeur. Rien ici ne dessine : on peut le lancer
// hors de l'écran.

import { AnimationClip, AnimationMixer, Matrix4, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack, type Bone } from 'three';

/** Les os du footballeur, et l'os Mixamo correspondant. */
export const MIXAMO_NAMES: Record<string, string> = {
  Hips: 'mixamorigHips',
  Spine: 'mixamorigSpine',
  Chest: 'mixamorigSpine2',
  Neck: 'mixamorigNeck',
  Head: 'mixamorigHead',
  UpperArm_L: 'mixamorigLeftArm',
  LowerArm_L: 'mixamorigLeftForeArm',
  Hand_L: 'mixamorigLeftHand',
  UpperArm_R: 'mixamorigRightArm',
  LowerArm_R: 'mixamorigRightForeArm',
  Hand_R: 'mixamorigRightHand',
  UpperLeg_L: 'mixamorigLeftUpLeg',
  LowerLeg_L: 'mixamorigLeftLeg',
  Foot_L: 'mixamorigLeftFoot',
  UpperLeg_R: 'mixamorigRightUpLeg',
  LowerLeg_R: 'mixamorigRightLeg',
  Foot_R: 'mixamorigRightFoot',
};

/** Un membre et l'os où il finit : c'est la direction de l'un vers l'autre qu'on fait suivre. */
const LIMBS: Record<string, string> = {
  Spine: 'Chest',
  Chest: 'Neck',
  Neck: 'Head',
  UpperArm_L: 'LowerArm_L',
  LowerArm_L: 'Hand_L',
  UpperArm_R: 'LowerArm_R',
  LowerArm_R: 'Hand_R',
  UpperLeg_L: 'LowerLeg_L',
  LowerLeg_L: 'Foot_L',
  UpperLeg_R: 'LowerLeg_R',
  LowerLeg_R: 'Foot_R',
};

/** Une main et l'avant-bras qui la porte : c'est le pli du poignet qu'on fait suivre. */
const WRISTS: Record<string, string> = { Hand_L: 'LowerArm_L', Hand_R: 'LowerArm_R' };

const bonesOf = (root: Object3D): Map<string, Bone> => {
  const out = new Map<string, Bone>();
  root.traverse((o) => {
    if ((o as Bone).isBone) out.set(o.name, o as Bone);
  });
  return out;
};

const worldQuat = (o: Object3D, out: Quaternion): Quaternion => o.getWorldQuaternion(out);
const worldPos = (o: Object3D, out: Vector3): Vector3 => o.getWorldPosition(out);

/**
 * Transpose le mouvement \`clip\`, joué sur le squelette \`source\` (dans sa pose de repos au moment de l'appel), sur le
 * squelette \`target\` (dans sa pose de repos lui aussi). \`fps\` : images par seconde du mouvement obtenu. \`inPlace\` :
 * le bassin ne se déplace pas à l'horizontale (une course sur place, que le jeu fait avancer lui-même). `map` : pour
 * chaque os de la cible, le nom de l'os correspondant dans la source (ceux de Mixamo si rien n'est dit).
 * Les deux objets sont remis dans leur pose de repos à la fin.
 */
export function retargetClip(target: Object3D, source: Object3D, clip: AnimationClip, fps = 30, inPlace = true, map: Record<string, string> = MIXAMO_NAMES): AnimationClip {
  const MIXAMO_NAMES = map;
  const tb = bonesOf(target);
  const sb = bonesOf(source);
  const names = Object.keys(MIXAMO_NAMES).filter((n) => tb.has(n) && sb.has(MIXAMO_NAMES[n]));
  // Les os du footballeur dans l'ordre de la hiérarchie : un parent avant ses enfants.
  const order: Bone[] = [];
  target.traverse((o) => {
    if ((o as Bone).isBone && names.includes(o.name)) order.push(o as Bone);
  });

  // --- Les poses de repos ---
  target.updateMatrixWorld(true);
  source.updateMatrixWorld(true);
  const tRestLocal = new Map(order.map((b) => [b.name, b.quaternion.clone()]));
  const tRestPos = new Map(order.map((b) => [b.name, b.position.clone()]));
  const tRest = new Map(order.map((b) => [b.name, worldQuat(b, new Quaternion())]));
  const sRest = new Map(names.map((n) => [n, worldQuat(sb.get(MIXAMO_NAMES[n])!, new Quaternion())]));
  const sRestLocal = new Map([...sb.values()].map((b) => [b.name, { q: b.quaternion.clone(), p: b.position.clone(), s: b.scale.clone() }]));
  const tRestDir = new Map<string, Vector3>();
  for (const [a, b] of Object.entries(LIMBS)) {
    if (!tb.has(a) || !tb.has(b)) continue;
    tRestDir.set(a, worldPos(tb.get(b)!, new Vector3()).sub(worldPos(tb.get(a)!, new Vector3())).normalize());
  }
  // Les poignets : ce qui tourne l'avant-bras au repos de la source vers celui de la cible (rien, si les deux squelettes
  // sont au repos dans la même pose).
  const wristTurn = new Map<string, Quaternion>();
  for (const [hand, fore] of Object.entries(WRISTS)) {
    if (!names.includes(hand) || !names.includes(fore) || !tRestDir.has(fore)) continue;
    const from = worldPos(sb.get(MIXAMO_NAMES[hand])!, new Vector3()).sub(worldPos(sb.get(MIXAMO_NAMES[fore])!, new Vector3())).normalize();
    wristTurn.set(hand, new Quaternion().setFromUnitVectors(from, tRestDir.get(fore)!));
  }
  // La hauteur du bassin au repos, de part et d'autre : le mouvement du bassin est mis à l'échelle du footballeur.
  const hipsT = tb.get('Hips')!;
  const hipsS = sb.get(MIXAMO_NAMES.Hips)!;
  const tHipY = worldPos(hipsT, new Vector3()).y - worldPos(tb.get('Foot_L') ?? hipsT, new Vector3()).y;
  const sHipY = worldPos(hipsS, new Vector3()).y - worldPos(sb.get(MIXAMO_NAMES.Foot_L) ?? hipsS, new Vector3()).y;
  const ratio = sHipY > 1e-6 ? tHipY / sHipY : 1;
  const sHipRest = worldPos(hipsS, new Vector3());
  const tHipRest = worldPos(hipsT, new Vector3());

  const mixer = new AnimationMixer(source);
  const action = mixer.clipAction(clip);
  action.play();

  const frames = Math.max(2, Math.round(clip.duration * fps) + 1);
  const times: number[] = [];
  const quats = new Map(order.map((b) => [b.name, [] as number[]]));
  const hipPos: number[] = [];
  const delta = new Quaternion();
  const want = new Quaternion();
  const parentQ = new Quaternion();
  const swing = new Quaternion();
  const bend = new Quaternion();
  const fore = new Quaternion();
  const dir = new Vector3();
  const cur = new Vector3();
  const a = new Vector3();
  const b = new Vector3();
  const inv = new Matrix4();
  const p = new Vector3();

  for (let f = 0; f < frames; f++) {
    const t = Math.min(clip.duration, f / fps);
    times.push(t);
    action.time = t;
    mixer.update(0);
    source.updateMatrixWorld(true);
    for (const bone of order) {
      const n = bone.name;
      const s = sb.get(MIXAMO_NAMES[n])!;
      // La rotation prise depuis le repos, dans l'espace du monde, appliquée à la pose de repos du footballeur.
      worldQuat(s, delta).multiply(sRest.get(n)!.clone().invert());
      want.copy(delta).multiply(tRest.get(n)!);
      // Un membre : on le redresse pour qu'il pointe là où pointe le membre capté.
      const end = LIMBS[n];
      if (end && tRestDir.has(n)) {
        worldPos(sb.get(MIXAMO_NAMES[end])!, a).sub(worldPos(s, b)).normalize();
        dir.copy(tRestDir.get(n)!).applyQuaternion(delta);
        swing.setFromUnitVectors(dir, a);
        want.premultiply(swing);
      }
      // Une main : le pli du poignet capté (la main par rapport à l'avant-bras, depuis le repos), tourné dans la pose de
      // repos de la cible, puis posé sur son avant-bras tel qu'il vient d'être placé.
      const turn = wristTurn.get(n);
      if (turn) {
        const arm = WRISTS[n];
        worldQuat(sb.get(MIXAMO_NAMES[arm])!, fore).invert();
        bend.copy(sRest.get(arm)!).multiply(fore).multiply(worldQuat(s, delta)).multiply(sRest.get(n)!.clone().invert());
        bend.premultiply(turn).multiply(turn.clone().invert());
        worldQuat(tb.get(arm)!, want).multiply(tRest.get(arm)!.clone().invert()).multiply(bend).multiply(tRest.get(n)!);
      }
      // En local, par rapport au parent tel qu'il vient d'être posé.
      bone.parent!.updateMatrixWorld(true);
      bone.parent!.getWorldQuaternion(parentQ);
      bone.quaternion.copy(parentQ.invert().multiply(want));
      bone.updateMatrixWorld(true);
      quats.get(n)!.push(bone.quaternion.x, bone.quaternion.y, bone.quaternion.z, bone.quaternion.w);
    }
    // Le bassin : son déplacement depuis le repos, à l'échelle du footballeur, ramené dans l'espace de son parent.
    worldPos(hipsS, cur).sub(sHipRest).multiplyScalar(ratio);
    if (inPlace) cur.x = cur.z = 0;
    p.copy(tHipRest).add(cur);
    hipsT.parent!.updateMatrixWorld(true);
    inv.copy(hipsT.parent!.matrixWorld).invert();
    p.applyMatrix4(inv);
    hipPos.push(p.x, p.y, p.z);
  }

  // Remise au repos des deux squelettes.
  action.stop();
  mixer.uncacheRoot(source);
  for (const bone of order) {
    bone.quaternion.copy(tRestLocal.get(bone.name)!);
    bone.position.copy(tRestPos.get(bone.name)!);
  }
  for (const [n, r] of sRestLocal) {
    const bone = sb.get(n)!;
    bone.quaternion.copy(r.q);
    bone.position.copy(r.p);
    bone.scale.copy(r.s);
  }
  target.updateMatrixWorld(true);
  source.updateMatrixWorld(true);

  const tracks = order.map((bone) => new QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, quats.get(bone.name)!));
  tracks.push(new VectorKeyframeTrack(`${hipsT.name}.position`, times, hipPos));
  return new AnimationClip(clip.name, clip.duration, tracks);
}
