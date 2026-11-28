// Le modèle de joueur animé de la vue 3D : un corps aux proportions humaines, avec un squelette et trois mouvements
// (immobile, marche, course). Deux modèles sont reconnus :
// - le footballeur (`public/models/footballer.glb`) : « Footballer » par vinish.dev
//   (https://vinish.dev/free-3d-models/), licence CC BY 4.0, recolorisé aux couleurs des équipes. Chaque partie de sa
//   tenue a sa propre matière (maillot, short, chaussettes, peau, visage, cheveux) : on la teinte pour chaque joueur.
// - le mannequin de secours (`public/models/joueur.glb`) : Xbot.glb, dépôt three.js (examples/models/gltf), personnage
//   et mouvements Mixamo (Adobe). Il n'a pas de texture : chaque sommet est peint selon l'endroit du corps où il se
//   trouve, aux couleurs de l'équipe.
// - les gestes captés du footballeur (`public/models/mouvements.json`) : mouvements Mixamo (Adobe) transposés sur son
//   squelette par « npm run mouvements » (voir `retarget.ts`) : frappe, tête, plongeon, prise, attente, joie, déception,
//   blessé. Ils se jouent par-dessus la foulée, au moment voulu ; sans eux, ces gestes restent faits à la main.
// La frappe, les bras écartés (fête d'un but, plongeon du gardien) s'ajoutent par-dessus le mouvement capté.

import {
  AnimationMixer, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion,
  SRGBColorSpace, Vector3, type AnimationAction, type AnimationClip, type BufferAttribute, type Material, type Object3D, type SkinnedMesh,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadMoves, type Move, type MoveName } from './moves';

/** Les couleurs d'un joueur. `gloves` : la couleur des gants, pour un gardien (manches longues). */
export interface Look {
  shirt: string;
  /** La seconde couleur du maillot (rayures, cerceaux, écharpe, manches) et le revers des chaussettes. */
  trim: string;
  shorts: string;
  socks: string;
  skin: string;
  hair: string;
  gloves: string | null;
  /** Le motif du maillot (voir `PATTERNS`) ; uni si rien n'est dit. */
  pattern?: number;
  /** La couleur des chaussures ; noires si rien n'est dit. */
  boots?: string;
}

/** Les motifs de maillot : uni, rayures verticales, cerceaux, mi-parti, écharpe, manches de l'autre couleur, fines rayures. */
export const PATTERNS = 7;

export interface Body {
  /** À poser dans la scène : le joueur regarde vers les z croissants, les pieds à l'origine. */
  group: Object3D;
  /** Habille le joueur. `key` nomme la tenue ; `look` n'est appelé que la première fois qu'on la voit. */
  wear: (key: string, look: () => Look) => void;
  /** Le numéro dans le dos et sur la poitrine (0 = aucun), et le nom au-dessus du numéro du dos s'il est donné. */
  number: (n: number, ink: string, name?: string) => void;
  /**
   * Fait avancer le mouvement de `step` secondes pour un joueur qui va à `speed` mètres par seconde (à sa taille réelle).
   * La foulée suit la distance parcourue : les pieds ne patinent pas. `back` : il recule sans se retourner.
   * `kick` : la jambe droite arme (de 0 à −1) puis fouette le ballon (de 0 à 1). `spread` : les bras s'écartent à
   * l'horizontale (0 à 1). `reach` : les bras se tendent au-dessus de la tête (0 à 1). `look` : la tête se tourne
   * (radians, positif vers la gauche du joueur).
   */
  animate: (step: number, speed: number, pose: { kick: number; spread: number; reach: number; back?: boolean; look?: number; act?: Act; keeper?: boolean }) => void;
}

/**
 * Un geste capté, joué par-dessus la foulée : son nom, l'instant où on en est (secondes depuis son début), son poids
 * (0 : la foulée seule ; 1 : le geste seul), et s'il se joue en boucle (une fête, un blessé au sol). Les gestes faits à la
 * main (la frappe, les bras écartés) s'effacent d'autant.
 */
export interface Act {
  name: MoveName;
  t: number;
  w: number;
  loop?: boolean;
}

export interface PlayerModel {
  create: () => Body;
  /** Un geste capté, s'il est là (le mannequin de secours n'en a pas) : sa durée et l'instant du contact avec le ballon. */
  move: (name: MoveName) => { duration: number; hit: number } | undefined;
  /** Les couleurs des équipes ont changé : les tenues déjà peintes ne valent plus. */
  forget: () => void;
  dispose: () => void;
}

/**
 * Le sprint capté : un cycle de jambes couvre 4,3 m (deux grandes foulées en une demi-seconde, à 8,6 m/s) ; il se mêle
 * à la course de 5,6 à 7,4 m/s. Ses pieds sont en phase avec ceux de la course : on passe de l'une à l'autre sans saut.
 */
const SPRINT_STRIDE = 4.3;
const SPRINT_FROM = 5.6;
const SPRINT_FULL = 7.4;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Peint chaque sommet selon sa place sur le corps au repos : debout, bras tendus à l'horizontale, les pieds à y = 0 et le
 * sommet du crâne à 1,80 m.
 */
function paint(pos: BufferAttribute, look: Look): Float32BufferAttribute {
  const c = {
    shirt: new Color(look.shirt), trim: new Color(look.trim), shorts: new Color(look.shorts), socks: new Color(look.socks),
    skin: new Color(look.skin), hair: new Color(look.hair), boots: new Color('#14181c'), gloves: new Color(look.gloves ?? look.skin),
  };
  // Manches courtes pour les joueurs de champ, longues pour le gardien.
  const sleeve = look.gloves ? 0.66 : 0.4;
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i));
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let col: Color;
    if (x > 0.2 && y > 1.2) col = x < sleeve - 0.035 ? c.shirt : x < sleeve ? c.trim : c.gloves;
    else if (y > 1.5) col = y > 1.74 || (y > 1.6 && z < -0.03) ? c.hair : c.skin;
    else if (y > 0.97) col = c.shirt;
    else if (y > 0.7) col = c.shorts;
    else if (y > 0.5) col = c.skin;
    else if (y > 0.455) col = c.trim;
    else if (y > 0.115) col = c.socks;
    else col = c.boots;
    out[i * 3] = col.r;
    out[i * 3 + 1] = col.g;
    out[i * 3 + 2] = col.b;
  }
  return new Float32BufferAttribute(out, 3);
}

let loading: Promise<GLTF> | null = null;
/** Le fichier n'est téléchargé et lu qu'une fois, puis sert à tous les matchs. */
const fetchModel = (url: string): Promise<GLTF> => (loading ??= new GLTFLoader().loadAsync(url).catch((err: unknown) => {
  loading = null;
  throw err;
}));

const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);
/** Les bras levés : au repos le bras gauche pointe vers la gauche du joueur, le droit vers sa droite ; on les redresse vers le haut. */
const ARM_UP = [new Quaternion().setFromAxisAngle(AXIS_Z, 1.38), new Quaternion(), new Quaternion().setFromAxisAngle(AXIS_Z, -1.38), new Quaternion()];

/**
 * Ce qui distingue les deux modèles : le nom de leurs os et de leurs mouvements, l'unité de leurs os, et la façon de les
 * habiller (peindre les sommets, ou teinter les matières de la tenue).
 */
interface Kind {
  clips: { idle: string; walk: string; run: string };
  bones: { armL: string; foreL: string; armR: string; foreR: string; leg: string; knee: string; chest: string; neck: string; head: string };
  /** Mètres par unité des os (le mannequin compte en centimètres). */
  unit: number;
  dress: 'paint' | 'materials';
  /**
   * La vitesse naturelle de la marche et de la course du modèle (m/s) : la distance d'un cycle est cette vitesse
   * multipliée par sa durée. `runShift` : l'avance du cycle de course sur celui de marche (part de cycle), pour que
   * les deux posent le même pied au même moment quand ils se mélangent.
   */
  pace: { walk: number; run: number; runShift: number };
}
const XBOT: Kind = {
  clips: { idle: 'idle', walk: 'walk', run: 'run' },
  bones: { armL: 'mixamorigLeftArm', foreL: 'mixamorigLeftForeArm', armR: 'mixamorigRightArm', foreR: 'mixamorigRightForeArm', leg: 'mixamorigRightUpLeg', knee: 'mixamorigRightLeg', chest: 'mixamorigSpine2', neck: 'mixamorigNeck', head: 'mixamorigHead' },
  unit: 0.01,
  dress: 'paint',
  pace: { walk: 1.5, run: 4.4, runShift: 0 },
};
const FOOTBALLER: Kind = {
  clips: { idle: 'Idle', walk: 'Walk', run: 'Run' },
  bones: { armL: 'UpperArm_L', foreL: 'LowerArm_L', armR: 'UpperArm_R', foreR: 'LowerArm_R', leg: 'UpperLeg_R', knee: 'LowerLeg_R', chest: 'Chest', neck: 'Neck', head: 'Head' },
  unit: 1,
  dress: 'materials',
  // Mesuré sur le fichier : la marche couvre 1,52 m par cycle de 1,1 s, la course a le pied au sol à 4,8 m/s ; le pied
  // gauche est en avant au quart du cycle de marche, un peu plus tard dans celui de course.
  pace: { walk: 1.39, run: 4.8, runShift: 0.03 },
};

/**
 * Le découpage d'une matière en zones de couleur, selon la place de chaque point sur le corps au repos (debout, bras
 * écartés vers le bas) : c'est ainsi qu'un maillot d'une seule matière porte des rayures, des cerceaux ou une écharpe,
 * que les chaussettes ont un revers, et que la peau des bras d'un gardien devient manches longues et gants.
 * `zoneKind` : 0 uni ; 1 rayures ; 2 cerceaux ; 3 mi-parti ; 4 écharpe ; 5 manches ; 6 fines rayures ; 10 gardien
 * (zoneC : les manches, zoneB : les gants) ; 11 revers au-dessus de la hauteur `zoneY`.
 */
const ZONES = [
  'float zx = vRest.x;',
  'float zy = vRest.y;',
  'float zf = 0.0;',
  'vec3 zcol = zoneA;',
  'if ( zoneKind > 0.5 && zoneKind < 1.5 ) zf = step( 0.5, fract( zx / 0.17 + 0.25 ) );',
  'else if ( zoneKind > 1.5 && zoneKind < 2.5 ) zf = step( 0.5, fract( zy / 0.2 ) );',
  'else if ( zoneKind > 2.5 && zoneKind < 3.5 ) zf = step( 0.0, zx );',
  'else if ( zoneKind > 3.5 && zoneKind < 4.5 ) zf = 1.0 - step( 0.075, abs( zx * 0.85 + ( zy - 1.27 ) ) );',
  'else if ( zoneKind > 4.5 && zoneKind < 5.5 ) zf = step( 0.215, abs( zx ) );',
  'else if ( zoneKind > 5.5 && zoneKind < 6.5 ) zf = step( 0.82, fract( zx / 0.07 ) );',
  'else if ( zoneKind > 9.5 && zoneKind < 10.5 ) { zcol = mix( zoneA, zoneC, step( 0.25, abs( zx ) ) ); zf = step( 0.52, abs( zx ) ); }',
  'else if ( zoneKind > 10.5 ) zf = step( zoneY, zy );',
  'diffuseColor.rgb *= mix( zcol, zoneB, zf );',
].join('\n');

/** Une copie d'une matière du modèle, découpée en zones de couleur. */
function zoned(base: MeshStandardMaterial, a: Color, b: Color, c: Color, kindOf: number, level = 0): MeshStandardMaterial {
  const mat = base.clone();
  // La couleur vient des zones : la matière elle-même reste blanche (sa texture, s'il y en a une, garde son grain).
  mat.color = new Color(1, 1, 1);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.zoneA = { value: a };
    shader.uniforms.zoneB = { value: b };
    shader.uniforms.zoneC = { value: c };
    shader.uniforms.zoneKind = { value: kindOf };
    shader.uniforms.zoneY = { value: level };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform vec3 zoneA;\nuniform vec3 zoneB;\nuniform vec3 zoneC;\nuniform float zoneKind;\nuniform float zoneY;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n${ZONES}`);
  };
  mat.customProgramCacheKey = () => 'tenue-en-zones';
  return mat;
}

export async function loadPlayerModel(url: string): Promise<PlayerModel> {
  const gltf = await fetchModel(url);
  const kind = gltf.scene.getObjectByName('mixamorigHips') ? XBOT : FOOTBALLER;
  const clipOf = (name: string): AnimationClip => {
    const clip = gltf.animations.find((a) => a.name === name);
    if (!clip) throw new Error(`Mouvement « ${name} » absent du modèle`);
    return clip;
  };
  const clips = { idle: clipOf(kind.clips.idle), walk: clipOf(kind.clips.walk), run: clipOf(kind.clips.run) };
  // Les gestes captés (Mixamo), transposés sur le footballeur : sans eux, les gestes restent faits à la main.
  const moves = kind === FOOTBALLER ? await loadMoves() : new Map<MoveName, Move>();
  const skinned = (root: Object3D): SkinnedMesh[] => {
    const out: SkinnedMesh[] = [];
    root.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh);
    });
    return out;
  };
  const bases = skinned(gltf.scene).map((m) => m.geometry);
  if (bases.length === 0) throw new Error('Modèle sans corps');

  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const trash: { dispose: () => void }[] = [material];
  // Le footballeur : ses matières d'origine, par nom, et la couleur de sa peau (pour teinter le visage).
  const originals = new Map<string, MeshStandardMaterial>();
  for (const m of skinned(gltf.scene)) {
    const mat = m.material as MeshStandardMaterial;
    if (!Array.isArray(m.material) && mat.name) originals.set(mat.name, mat);
  }
  const baseSkin = originals.get('Skin_5')?.color.clone() ?? new Color(1, 1, 1);
  /** Une tenue du footballeur : une matière par partie teintée, partagée par tous les joueurs qui la portent. */
  let kits = new Map<string, Map<string, Material>>();
  const kit = (key: string, look: () => Look): Map<string, Material> => {
    let mats = kits.get(key);
    if (!mats) {
      const colors = look();
      const skin = new Color(colors.skin);
      const ratio = new Color(skin.r / Math.max(0.01, baseSkin.r), skin.g / Math.max(0.01, baseSkin.g), skin.b / Math.max(0.01, baseSkin.b));
      mats = new Map();
      const made = mats;
      const shirt = new Color(colors.shirt);
      const trim = new Color(colors.trim);
      const part = (name: string, make: (base: MeshStandardMaterial) => MeshStandardMaterial): void => {
        const base = originals.get(name);
        if (base) made.set(name, make(base));
      };
      const tint = (color: Color) => (base: MeshStandardMaterial): MeshStandardMaterial => {
        const mat = base.clone();
        mat.color = color;
        return mat;
      };
      // Le maillot et son motif ; le short, uni ; les chaussettes et leur revers.
      part('Kit_Red', (base) => zoned(base, shirt, trim, trim, colors.gloves ? 0 : (colors.pattern ?? 0) % PATTERNS));
      part('Kit_White', tint(new Color(colors.shorts)));
      part('Sock_Red', (base) => zoned(base, new Color(colors.socks), trim, trim, 11, sockTop));
      // La peau ; pour un gardien, ses bras deviennent des manches longues et ses mains des gants.
      part('Skin_5', (base) => (colors.gloves ? zoned(base, skin, new Color(colors.gloves), shirt, 10) : tint(skin)(base)));
      // Le visage est dessiné sur une peau foncée : on le teinte dans la même proportion que le reste de la peau.
      part('Face_A', tint(ratio));
      part('Hair_Black', tint(new Color(colors.hair)));
      if (colors.boots) part('Cleat_Black', tint(new Color(colors.boots)));
      kits.set(key, mats);
    }
    return mats;
  };
  // Une tenue = les mêmes corps, avec leurs propres couleurs : tout le reste (forme, squelette) est partagé.
  let outfits = new Map<string, BufferGeometry[]>();
  const outfit = (key: string, look: () => Look): BufferGeometry[] => {
    let geos = outfits.get(key);
    if (!geos) {
      const colors = look();
      geos = bases.map((base) => {
        const geo = new BufferGeometry();
        for (const name of Object.keys(base.attributes)) geo.setAttribute(name, base.getAttribute(name));
        geo.setIndex(base.index);
        geo.boundingSphere = base.boundingSphere;
        geo.boundingBox = base.boundingBox;
        geo.setAttribute('color', paint(base.getAttribute('position') as BufferAttribute, colors));
        return geo;
      });
      outfits.set(key, geos);
    }
    return geos;
  };
  // Le flocage du dos (le nom, puis le numéro) mesure 30 cm ; le numéro de la poitrine, 11 cm. Dans l'unité des os.
  const numberGeo = new PlaneGeometry(0.3 / kind.unit, 0.3 / kind.unit);
  const chestGeo = new PlaneGeometry(0.11 / kind.unit, 0.11 / kind.unit);
  trash.push(numberGeo, chestGeo);
  // Le footballeur : le haut du dos et la poitrine, mesurés sur son maillot au repos (les points le plus en arrière et le
  // plus en avant, à hauteur de poitrine), et le haut de ses chaussettes.
  let back: Vector3 | null = null;
  let front: Vector3 | null = null;
  let sockTop = 0;
  if (kind.dress === 'materials') {
    gltf.scene.updateMatrixWorld(true);
    let minZ = 0;
    let maxZ = 0;
    for (const m of skinned(gltf.scene)) {
      const name = (m.material as Material).name;
      const pos = m.geometry.getAttribute('position') as BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (name === 'Sock_Red') sockTop = Math.max(sockTop, y);
        if (name !== 'Kit_Red') continue;
        if (Math.abs(pos.getX(i)) < 0.08 && y > 1.25 && y < 1.45) minZ = Math.min(minZ, pos.getZ(i));
        if (Math.abs(pos.getX(i)) < 0.06 && y > 1.28 && y < 1.4) maxZ = Math.max(maxZ, pos.getZ(i));
      }
    }
    back = new Vector3(0, 1.34, minZ - 0.012);
    front = new Vector3(0, 1.33, maxZ + 0.012);
    // Le revers des chaussettes : leurs cinq centimètres du haut.
    sockTop -= 0.05;
  }

  const create = (): Body => {
    const group = cloneSkinned(gltf.scene);
    const meshes = skinned(group);
    // Le nom de la matière d'origine de chaque partie du corps : c'est elle qu'une tenue remplace.
    const names = meshes.map((m) => (m.material as Material).name);
    for (const m of meshes) {
      if (kind.dress === 'paint') m.material = material;
      m.castShadow = true;
      // Le mouvement déplace le corps bien au-delà de sa forme au repos : on ne le fait jamais disparaître du champ.
      m.frustumCulled = false;
    }
    const bone = (name: string): Object3D => {
      const b = group.getObjectByName(name);
      if (!b) throw new Error(`Os « ${name} » absent du modèle`);
      return b;
    };
    const B = kind.bones;
    const arms = [B.armL, B.foreL, B.armR, B.foreR].map(bone);
    const rest = arms.map((b) => b.quaternion.clone());
    // Les poses des bras : écartés à l'horizontale (fête, plongeon) ou levés (gardien). Le mannequin est au repos les bras
    // déjà à l'horizontale ; le footballeur les a le long du corps : on calcule la rotation qui les relève, l'avant-bras
    // restant dans le prolongement.
    const aim = (i: number, to: Vector3): Quaternion => {
      if (kind.dress === 'paint') return to.y > 0.5 ? ARM_UP[i] : rest[i];
      if (i % 2 === 1) return rest[i];
      const child = arms[i + 1].position.clone().normalize();
      const now = child.applyQuaternion(rest[i]);
      const side = Math.sign(now.x) || 1;
      return new Quaternion().setFromUnitVectors(now, new Vector3(to.x * side, to.y, to.z).normalize()).multiply(rest[i]);
    };
    const spreadPose = arms.map((_, i) => aim(i, new Vector3(1, 0, 0)));
    const reachPose = arms.map((_, i) => aim(i, new Vector3(0.25, 1, 0)));
    const leg = bone(B.leg);
    const knee = bone(B.knee);
    const neck = bone(B.neck);
    const head = bone(B.head);

    // Le flocage, cousu sur le haut du dos : le nom, puis le numéro. Il suit la colonne. (Le mannequin compte en centimètres.)
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d');
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    const label = new Mesh(numberGeo, new MeshStandardMaterial({ map, transparent: true, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -2 }));
    label.rotation.y = Math.PI;
    label.visible = false;
    const chest = bone(B.chest);
    if (back) {
      group.updateMatrixWorld(true);
      label.position.copy(chest.worldToLocal(back.clone()));
    } else label.position.set(0, 4, -13.2);
    chest.add(label);
    trash.push(map, label.material);
    // Le petit numéro de la poitrine (le footballeur seulement).
    const canvas2 = document.createElement('canvas');
    canvas2.width = canvas2.height = 64;
    const g2 = canvas2.getContext('2d');
    const map2 = new CanvasTexture(canvas2);
    map2.colorSpace = SRGBColorSpace;
    const small = new Mesh(chestGeo, new MeshStandardMaterial({ map: map2, transparent: true, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -2 }));
    small.visible = false;
    if (front) {
      small.position.copy(chest.worldToLocal(front.clone()));
      chest.add(small);
    }
    trash.push(map2, small.material);
    let shown = '';

    const mixer = new AnimationMixer(group);
    const play = (clip: AnimationClip): AnimationAction => {
      const a = mixer.clipAction(clip);
      a.play();
      // Chacun démarre à un moment différent de son mouvement : onze joueurs au garde-à-vous ne respirent pas ensemble.
      a.time = Math.random() * clip.duration;
      return a;
    };
    // La foulée : où en est le cycle des jambes (de 0 à 1), commun à la marche et à la course. Il avance avec la distance
    // parcourue, et non avec le temps : un joueur qui ralentit raccourcit ses pas au lieu de patiner.
    let stride = Math.random();
    const strideWalk = kind.pace.walk * clips.walk.duration;
    const strideRun = kind.pace.run * clips.run.duration;
    // Les os qu'on bouge par-dessus le mouvement : leur pose propre (celle du mouvement), et celle qu'on y a écrite.
    const extras = [...arms, leg, knee, neck, head];
    const clean = extras.map((b) => b.quaternion.clone());
    const written = extras.map((b) => b.quaternion.clone());
    const idle = play(clips.idle);
    const walk = play(clips.walk);
    const run = play(clips.run);
    // L'attente captée : prêt à jouer pour un joueur de champ, sur ses appuis pour le gardien.
    const ready = moves.get('attente');
    const guard = moves.get('gardien');
    const restField = ready ? play(ready.clip) : null;
    const restKeeper = guard ? play(guard.clip) : null;
    const dash = moves.get('sprint');
    const sprint = dash ? play(dash.clip) : null;
    // Le geste en cours, et les gestes déjà préparés.
    const acts = new Map<MoveName, AnimationAction>();
    let current: AnimationAction | null = null;
    const q = new Quaternion();
    let dressed = '';

    return {
      group,
      wear: (key, look) => {
        if (key === dressed) return;
        dressed = key;
        if (kind.dress === 'materials') {
          const mats = kit(key, look);
          meshes.forEach((m, i) => {
            const own = mats.get(names[i]);
            if (own) m.material = own;
          });
          return;
        }
        const geos = outfit(key, look);
        meshes.forEach((m, i) => {
          m.geometry = geos[i];
        });
      },
      number: (n, ink, name = '') => {
        label.visible = n > 0;
        small.visible = n > 0 && !!front;
        const key = `${n}${ink}${name}`;
        if (n <= 0 || key === shown || !g) return;
        shown = key;
        g.clearRect(0, 0, 128, 128);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = ink;
        // Le nom, en capitales, resserré s'il est long ; dessous, le numéro.
        if (name) {
          g.font = '800 24px "Barlow Condensed", system-ui, sans-serif';
          g.fillText(name.toUpperCase(), 64, 20, 118);
        }
        g.font = '800 84px "Barlow Condensed", system-ui, sans-serif';
        g.fillText(String(n), 64, name ? 82 : 68);
        map.needsUpdate = true;
        if (g2) {
          g2.clearRect(0, 0, 64, 64);
          g2.textAlign = 'center';
          g2.textBaseline = 'middle';
          g2.fillStyle = ink;
          g2.font = '800 54px "Barlow Condensed", system-ui, sans-serif';
          g2.fillText(String(n), 32, 36);
          map2.needsUpdate = true;
        }
      },
      animate: (step, speed, pose) => {
        // À l'arrêt il respire, puis il marche, puis il court : les trois mouvements se fondent selon sa vitesse.
        const still = 1 - smooth(0.15, 0.9, speed);
        // On ne court pas à reculons : en reculant, on trottine à petits pas.
        const fast = pose.back ? 0 : smooth(1.9, 3.6, speed);
        const stroll = Math.max(0, 1 - still - fast);
        // Un geste capté prend la place de la foulée, selon son poids.
        const act = pose.act && moves.has(pose.act.name) ? pose.act : undefined;
        const aw = act ? Math.max(0, Math.min(1, act.w)) : 0;
        const left = 1 - aw;
        if (restField && restKeeper) {
          idle.setEffectiveWeight(0);
          restField.setEffectiveWeight(pose.keeper ? 0 : still * left);
          restKeeper.setEffectiveWeight(pose.keeper ? still * left : 0);
          restField.time = (restField.time + step) % restField.getClip().duration;
          restKeeper.time = (restKeeper.time + step) % restKeeper.getClip().duration;
        } else idle.setEffectiveWeight(still * left);
        // À pleine vitesse, la course devient sprint.
        const sp = sprint && !pose.back ? smooth(SPRINT_FROM, SPRINT_FULL, speed) : 0;
        run.setEffectiveWeight(fast * (1 - sp) * left);
        sprint?.setEffectiveWeight(fast * sp * left);
        walk.setEffectiveWeight(stroll * left);
        if (act) {
          let a = acts.get(act.name);
          if (!a) {
            a = mixer.clipAction(moves.get(act.name)!.clip);
            acts.set(act.name, a);
          }
          if (current !== a) {
            current?.stop();
            a.play();
            current = a;
          }
          const d = a.getClip().duration;
          a.time = act.loop ? ((act.t % d) + d) % d : Math.max(0, Math.min(d, act.t));
          a.setEffectiveWeight(aw);
        } else if (current) {
          current.stop();
          current = null;
        }
        // La longueur d'un cycle de jambes à cette allure : celle de la marche et de la course, mêlées comme les mouvements
        // (à petite vitesse, le repos qui s'y mêle raccourcit le pas). Le cycle avance de la distance parcourue.
        const cycle = Math.max(0.5, stroll * strideWalk + fast * ((1 - sp) * strideRun + sp * SPRINT_STRIDE));
        stride = (((stride + ((pose.back ? -1 : 1) * step * speed) / cycle) % 1) + 1) % 1;
        walk.time = stride * clips.walk.duration;
        run.time = ((stride + kind.pace.runShift) % 1) * clips.run.duration;
        if (sprint) sprint.time = stride * sprint.getClip().duration;
        idle.time = (idle.time + step) % clips.idle.duration;
        mixer.update(0);
        // Les gestes ajoutés par-dessus le mouvement partent toujours de la pose du mouvement : un os que le mouvement
        // n'a pas réécrit à cette image (il n'a pas bougé) est d'abord remis dans cette pose.
        extras.forEach((b, i) => {
          if (b.quaternion.equals(written[i])) b.quaternion.copy(clean[i]);
          else clean[i].copy(b.quaternion);
        });
        // Les gestes faits à la main s'effacent devant un geste capté.
        const kick = pose.kick * left;
        const swing = Math.abs(kick);
        // Les bras s'écartent pour fêter un but, plonger, ou s'équilibrer sur une frappe.
        const open = Math.max(pose.spread, swing * 0.28) * left;
        if (open > 0.01) arms.forEach((b, i) => b.quaternion.slerp(spreadPose[i], open));
        if (pose.reach * left > 0.01) arms.forEach((b, i) => b.quaternion.slerp(reachPose[i], pose.reach * left));
        if (kick > 0.01) {
          // La jambe fouette vers l'avant, tendue.
          leg.quaternion.multiply(q.setFromAxisAngle(AXIS_X, -1.25 * kick));
          knee.quaternion.slerp(q.identity(), kick * 0.8);
        } else if (kick < -0.01) {
          // L'armé : la cuisse part en arrière, le genou plié.
          leg.quaternion.multiply(q.setFromAxisAngle(AXIS_X, 0.75 * swing));
          knee.quaternion.multiply(q.setFromAxisAngle(AXIS_X, 1.2 * swing));
        }
        // La tête suit le ballon, le cou l'accompagne.
        const look = Math.max(-1.1, Math.min(1.1, pose.look ?? 0));
        if (Math.abs(look) > 0.02) {
          neck.quaternion.multiply(q.setFromAxisAngle(AXIS_Y, look * 0.35));
          head.quaternion.multiply(q.setFromAxisAngle(AXIS_Y, look * 0.45));
        }
        extras.forEach((b, i) => written[i].copy(b.quaternion));
      },
    };
  };

  return {
    create,
    move: (name) => {
      const m = moves.get(name);
      return m ? { duration: m.clip.duration, hit: m.hit } : undefined;
    },
    forget: () => {
      for (const geos of outfits.values()) for (const geo of geos) geo.dispose();
      outfits = new Map();
      for (const mats of kits.values()) for (const mat of mats.values()) mat.dispose();
      kits = new Map();
    },
    dispose: () => {
      for (const geos of outfits.values()) for (const geo of geos) geo.dispose();
      for (const mats of kits.values()) for (const mat of mats.values()) mat.dispose();
      for (const x of trash) x.dispose();
    },
  };
}
