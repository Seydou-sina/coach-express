// Le modèle de joueur animé de la vue 3D : un corps aux proportions humaines, avec un squelette et trois mouvements
// (immobile, marche, course). Deux modèles sont reconnus :
// - le footballeur (`public/models/footballer.glb`) : « Footballer » par vinish.dev
//   (https://vinish.dev/free-3d-models/), licence CC BY 4.0, recolorisé aux couleurs des équipes. Ses neuf parties
//   (peau, visage, cheveux, maillot, short, chaussettes, chaussures…) sont fondues en un seul corps, peint par une seule
//   matière par tenue (voir `fuse`) ; une version allégée (voir `lighten`) sert à son ombre et quand il est petit à l'écran.
// - le mannequin de secours (`public/models/joueur.glb`) : Xbot.glb, dépôt three.js (examples/models/gltf), personnage
//   et mouvements Mixamo (Adobe). Il n'a pas de texture : chaque sommet est peint selon l'endroit du corps où il se
//   trouve, aux couleurs de l'équipe.
// - les gestes captés du footballeur (`public/models/mouvements.json`) : mouvements Mixamo (Adobe) transposés sur son
//   squelette par « npm run mouvements » (voir `retarget.ts`) : frappe, tête, plongeon, prise, attente, joie, déception,
//   blessé. Ils se jouent par-dessus la foulée, au moment voulu ; sans eux, ces gestes restent faits à la main.
// La frappe, les bras écartés (fête d'un but, plongeon du gardien) s'ajoutent par-dessus le mouvement capté.

import {
  AnimationClip, AnimationMixer, BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Quaternion, SkinnedMesh, SRGBColorSpace, Vector3, type AnimationAction, type Material, type Object3D,
  type Texture,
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

/**
 * Le calque des ombres des joueurs : leur double allégé n'y est vu que par la lumière qui porte les ombres (elle doit
 * l'activer : `light.shadow.camera.layers.enable(SHADOW_LAYER)`), jamais par la caméra.
 */
export const SHADOW_LAYER = 1;

export interface Body {
  /** À poser dans la scène : le joueur regarde vers les z croissants, les pieds à l'origine. */
  group: Object3D;
  /** Habille le joueur. `key` nomme la tenue ; `look` n'est appelé que la première fois qu'on la voit. */
  wear: (key: string, look: () => Look) => void;
  /** Le numéro dans le dos et sur la poitrine (0 = aucun), et le nom au-dessus du numéro du dos s'il est donné. */
  number: (n: number, ink: string, name?: string) => void;
  /** Le corps complet (le joueur est grand à l'écran) ou sa version allégée (il est petit). */
  detail: (near: boolean) => void;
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
  /** Le reflet du stade sur les tenues et la peau (une image de reflets), et sa force. */
  shine: (env: Texture, intensity: number) => void;
  dispose: () => void;
}

/**
 * Le sprint capté : un cycle de jambes couvre 4,3 m (deux grandes foulées en une demi-seconde, à 8,6 m/s) ; il se mêle
 * à la course de 5,6 à 7,4 m/s. Ses pieds sont en phase avec ceux de la course : on passe de l'une à l'autre sans saut.
 */
const SPRINT_STRIDE = 4.3;
/** Le temps (secondes de jeu) qu'un geste capté met à s'effacer quand un autre le remplace. */
const FADE = 0.2;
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

/**
 * Les parties du footballeur (le nom de leur matière d'origine), dans l'ordre de leur numéro : peau, cheveux, semelles,
 * visage, maillot, short, chaussettes, chaussures, crampons.
 */
export const PARTS = ['Skin_5', 'Hair_Black', 'Sole_White', 'Face_A', 'Kit_Red', 'Kit_White', 'Sock_Red', 'Cleat_Black', 'Stud_Grey'];
const PART = { skin: 0, hair: 1, face: 3, shirt: 4, shorts: 5, socks: 6, cleat: 7 } as const;

/**
 * Fond les parties du footballeur en un seul corps : un seul dessin (et une seule ombre) par joueur au lieu de neuf, et un
 * seul squelette à envoyer à la carte graphique. Chaque point garde le numéro de sa partie (`part`) : la matière unique
 * s'en sert pour le peindre. Les parties sans texture ou sans relief reçoivent des valeurs neutres.
 */
export function fuse(scene: Object3D, meshes: SkinnedMesh[]): SkinnedMesh {
  const parts = meshes.map((m) => PARTS.indexOf((m.material as Material).name));
  if (meshes.length === 0 || parts.some((p) => p < 0)) throw new Error('Parties du footballeur inattendues');
  let verts = 0;
  let count = 0;
  for (const m of meshes) {
    const n = m.geometry.getAttribute('position').count;
    verts += n;
    count += m.geometry.index ? m.geometry.index.count : n;
  }
  const out: Record<string, { array: Float32Array | Uint16Array; size: number; fill: number[] }> = {
    position: { array: new Float32Array(verts * 3), size: 3, fill: [0, 0, 0] },
    normal: { array: new Float32Array(verts * 3), size: 3, fill: [0, 1, 0] },
    uv: { array: new Float32Array(verts * 2), size: 2, fill: [0, 0] },
    tangent: { array: new Float32Array(verts * 4), size: 4, fill: [1, 0, 0, 1] },
    skinIndex: { array: new Uint16Array(verts * 4), size: 4, fill: [0, 0, 0, 0] },
    skinWeight: { array: new Float32Array(verts * 4), size: 4, fill: [1, 0, 0, 0] },
  };
  const part = new Float32Array(verts);
  const index = verts < 65536 ? new Uint16Array(count) : new Uint32Array(count);
  let v0 = 0;
  let i0 = 0;
  meshes.forEach((m, k) => {
    const g = m.geometry;
    const n = g.getAttribute('position').count;
    for (const [name, o] of Object.entries(out)) {
      const a = g.getAttribute(name) as BufferAttribute | undefined;
      for (let i = 0; i < n; i++) for (let c = 0; c < o.size; c++) o.array[(v0 + i) * o.size + c] = a ? a.getComponent(i, c) : o.fill[c];
    }
    part.fill(parts[k], v0, v0 + n);
    if (g.index) for (let i = 0; i < g.index.count; i++) index[i0 + i] = g.index.getX(i) + v0;
    else for (let i = 0; i < n; i++) index[i0 + i] = v0 + i;
    v0 += n;
    i0 += g.index ? g.index.count : n;
  });
  const geo = new BufferGeometry();
  for (const [name, o] of Object.entries(out)) geo.setAttribute(name, new BufferAttribute(o.array, o.size));
  geo.setAttribute('part', new BufferAttribute(part, 1));
  geo.setIndex(new BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  // Le corps fondu prend la place de la première partie, avec son squelette (toutes les parties ont les mêmes os).
  const first = meshes[0];
  const body = new SkinnedMesh(geo, first.material);
  body.name = 'Footballeur';
  body.position.copy(first.position);
  body.quaternion.copy(first.quaternion);
  body.scale.copy(first.scale);
  first.parent?.add(body);
  body.bind(first.skeleton, first.bindMatrix);
  for (const m of meshes) {
    m.parent?.remove(m);
    m.geometry.dispose();
  }
  scene.updateMatrixWorld(true);
  return body;
}

/**
 * La version allégée du corps fondu : 15 % de ses triangles (environ 2 000 au lieu de 14 000), pour moins d'un
 * centimètre d'écart avec la forme complète. Elle partage tous ses points avec elle (seuls les triangles changent) et sert
 * pour l'ombre du joueur, et pour son image quand il est petit à l'écran. Les bords de chaque partie restent en place :
 * aucun jour ne s'ouvre entre le maillot et les bras.
 */
export async function lighten(geo: BufferGeometry): Promise<BufferGeometry | null> {
  const index = geo.getIndex();
  if (!index) return null;
  try {
    const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
    await MeshoptSimplifier.ready;
    const positions = new Float32Array((geo.getAttribute('position') as BufferAttribute).array);
    const indices = new Uint32Array(index.array);
    const target = Math.floor((indices.length * 0.15) / 3) * 3;
    const [kept] = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.02, ['LockBorder']);
    const low = new BufferGeometry();
    for (const name of Object.keys(geo.attributes)) low.setAttribute(name, geo.getAttribute(name));
    low.setIndex(new BufferAttribute(positions.length / 3 < 65536 ? new Uint16Array(kept) : kept, 1));
    low.boundingSphere = geo.boundingSphere;
    return low;
  } catch {
    // Sans simplificateur (navigateur trop ancien), le corps complet sert partout.
    return null;
  }
}

/**
 * Le flocage en un seul morceau : un carré par pièce (`size` de côté, centré sur `at`, tourné vers l'arrière pour le
 * dos), chacun prenant sa moitié de la texture (`u0` : 0 à gauche, 0,5 à droite).
 */
function flocking(pieces: { size: number; at: Vector3; behind: boolean; u0: number }[]): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const p of pieces) {
    const plane = new PlaneGeometry(p.size, p.size);
    if (p.behind) plane.rotateY(Math.PI);
    plane.translate(p.at.x, p.at.y, p.at.z);
    const base = pos.length / 3;
    const P = plane.getAttribute('position');
    const N = plane.getAttribute('normal');
    const U = plane.getAttribute('uv');
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      uv.push(p.u0 + U.getX(i) * 0.5, U.getY(i));
    }
    const I = plane.getIndex();
    if (I) for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + base);
    plane.dispose();
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/**
 * Le dessin d'une partie, selon son numéro : sa texture (le grain du tissu, le visage, les cheveux, la chaussure), son
 * relief, sa couleur (découpée en zones, voir `ZONES`) et sa rugosité. Toutes les tenues partagent ce programme ; seules
 * leurs couleurs changent.
 */
const FUSED_HEAD = [
  'varying float vPart;',
  'varying vec3 vRest;',
  'uniform vec3 partA[9];',
  'uniform vec3 partB[9];',
  'uniform vec3 partC[9];',
  'uniform float partKind[9];',
  'uniform float partY[9];',
  'uniform float partRough[9];',
  'uniform sampler2D mapHair;',
  'uniform sampler2D mapFace;',
  'uniform sampler2D mapCleat;',
  'uniform sampler2D normalHair;',
  'uniform sampler2D normalCleat;',
].join('\n');
const FUSED_MAP = [
  'int fp = int( vPart + 0.5 );',
  // Les dérivées se prennent avant de choisir la texture : elles restent justes d'une partie à l'autre.
  'vec2 fdx = dFdx( vMapUv );',
  'vec2 fdy = dFdy( vMapUv );',
  'vec4 ftex = vec4( 1.0 );',
  'if ( fp == 1 ) ftex = textureGrad( mapHair, vMapUv, fdx, fdy );',
  'else if ( fp == 3 ) ftex = textureGrad( mapFace, vMapUv, fdx, fdy );',
  'else if ( fp >= 4 && fp <= 6 ) ftex = textureGrad( map, vMapUv, fdx, fdy );',
  'else if ( fp == 7 ) ftex = textureGrad( mapCleat, vMapUv, fdx, fdy );',
  'diffuseColor *= ftex;',
  'vec3 zoneA = partA[ fp ];',
  'vec3 zoneB = partB[ fp ];',
  'vec3 zoneC = partC[ fp ];',
  'float zoneKind = partKind[ fp ];',
  'float zoneY = partY[ fp ];',
  ZONES,
].join('\n');
const FUSED_NORMAL = [
  'int np = int( vPart + 0.5 );',
  'vec2 ndx = dFdx( vNormalMapUv );',
  'vec2 ndy = dFdy( vNormalMapUv );',
  // Le relief : les cheveux, le tissu de la tenue et les chaussures en ont un ; la peau et le visage, non.
  'if ( np == 1 || ( np >= 4 && np <= 7 ) ) {',
  '  vec3 mapN = np == 1 ? textureGrad( normalHair, vNormalMapUv, ndx, ndy ).xyz : np == 7 ? textureGrad( normalCleat, vNormalMapUv, ndx, ndy ).xyz : textureGrad( normalMap, vNormalMapUv, ndx, ndy ).xyz;',
  '  mapN = mapN * 2.0 - 1.0;',
  '  mapN.xy *= normalScale;',
  '  normal = normalize( tbn * mapN );',
  '}',
].join('\n');

/** Ce qu'on tire du modèle à sa première lecture, avant d'en fondre les parties. */
interface Prepared {
  /** Les matières d'origine du footballeur, par nom (leurs couleurs, textures, reliefs et rugosités). */
  originals: Map<string, MeshStandardMaterial>;
  /** Le haut du dos et la poitrine (où coudre le flocage), et le haut des chaussettes (leur revers). */
  back: Vector3 | null;
  front: Vector3 | null;
  sockTop: number;
  /** Le corps fondu, en entier et allégé (voir `lighten`). */
  high: BufferGeometry | null;
  low: BufferGeometry | null;
}
const prepared = new WeakMap<GLTF, Promise<Prepared>>();

/**
 * Lit le footballeur une seule fois par fichier chargé (le fichier sert ensuite à tous les matchs) : ses matières
 * d'origine, les mesures de son maillot au repos (les points le plus en arrière et le plus en avant, à hauteur de
 * poitrine, et le haut de ses chaussettes), puis la fusion de ses parties en un seul corps, et sa version allégée.
 */
function prepare(gltf: GLTF, footballer: boolean, skinned: (root: Object3D) => SkinnedMesh[]): Promise<Prepared> {
  const known = prepared.get(gltf);
  if (known) return known;
  const done = read(gltf, footballer, skinned);
  prepared.set(gltf, done);
  return done;
}

async function read(gltf: GLTF, footballer: boolean, skinned: (root: Object3D) => SkinnedMesh[]): Promise<Prepared> {
  const out: Prepared = { originals: new Map(), back: null, front: null, sockTop: 0, high: null, low: null };
  for (const m of skinned(gltf.scene)) {
    const mat = m.material as MeshStandardMaterial;
    if (!Array.isArray(m.material) && mat.name) out.originals.set(mat.name, mat);
  }
  if (footballer) {
    gltf.scene.updateMatrixWorld(true);
    let minZ = 0;
    let maxZ = 0;
    let sockTop = 0;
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
    out.back = new Vector3(0, 1.34, minZ - 0.012);
    out.front = new Vector3(0, 1.33, maxZ + 0.012);
    // Le revers des chaussettes : leurs cinq centimètres du haut.
    out.sockTop = sockTop - 0.05;
    out.high = fuse(gltf.scene, skinned(gltf.scene)).geometry;
    out.low = await lighten(out.high);
  }
  return out;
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
  // Le double de chaque mouvement capté, partagé par tous les joueurs : les mêmes pistes, sous un autre nom (voir `actionOf`).
  const twins = new Map<MoveName, AnimationClip>();
  const twinOf = (name: MoveName, clip: AnimationClip): AnimationClip => {
    let twin = twins.get(name);
    if (!twin) {
      twin = new AnimationClip(`${clip.name}-bis`, clip.duration, clip.tracks);
      twins.set(name, twin);
    }
    return twin;
  };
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
  const { originals, back, front, sockTop, high, low } = await prepare(gltf, kind.dress === 'materials', skinned);
  // L'ombre des joueurs se dessine avec leur corps allégé : une ombre n'a pas besoin du détail des doigts ou du visage.
  const shade = new MeshBasicMaterial();
  trash.push(shade);
  const baseSkin = originals.get('Skin_5')?.color.clone() ?? new Color(1, 1, 1);
  // Les textures et le relief des parties : ceux du modèle, ou une valeur neutre s'il n'en a pas.
  const white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const flat = new DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  white.needsUpdate = flat.needsUpdate = true;
  trash.push(white, flat);
  const mapOf = (name: string): Texture => originals.get(name)?.map ?? white;
  const normalOf = (name: string): Texture => originals.get(name)?.normalMap ?? flat;
  /**
   * Une tenue du footballeur : une seule matière pour tout le corps, partagée par tous les joueurs qui la portent. Chaque
   * partie y a sa couleur (découpée en zones), sa texture, son relief et sa rugosité.
   */
  let kits = new Map<string, MeshStandardMaterial>();
  let gloss: { env: Texture; intensity: number } | null = null;
  const kit = (key: string, look: () => Look): MeshStandardMaterial => {
    let mat = kits.get(key);
    if (!mat) {
      const colors = look();
      const skin = new Color(colors.skin);
      const shirt = new Color(colors.shirt);
      const trim = new Color(colors.trim);
      // Sans consigne, une partie garde la couleur du modèle (les semelles, les crampons, les chaussures noires).
      const A = PARTS.map((n) => originals.get(n)?.color.clone() ?? new Color(1, 1, 1));
      const B = PARTS.map(() => trim);
      const C = PARTS.map(() => trim);
      const kinds = PARTS.map(() => 0);
      const levels = PARTS.map(() => 0);
      // La peau ; pour un gardien, ses bras deviennent des manches longues et ses mains des gants.
      A[PART.skin] = skin;
      if (colors.gloves) {
        B[PART.skin] = new Color(colors.gloves);
        C[PART.skin] = shirt;
        kinds[PART.skin] = 10;
      }
      // Le visage est dessiné sur une peau foncée : on le teinte dans la même proportion que le reste de la peau.
      A[PART.face] = new Color(skin.r / Math.max(0.01, baseSkin.r), skin.g / Math.max(0.01, baseSkin.g), skin.b / Math.max(0.01, baseSkin.b));
      A[PART.hair] = new Color(colors.hair);
      // Le maillot et son motif ; le short, uni ; les chaussettes et leur revers.
      A[PART.shirt] = shirt;
      kinds[PART.shirt] = colors.gloves ? 0 : (colors.pattern ?? 0) % PATTERNS;
      A[PART.shorts] = new Color(colors.shorts);
      A[PART.socks] = new Color(colors.socks);
      kinds[PART.socks] = 11;
      levels[PART.socks] = sockTop;
      if (colors.boots) A[PART.cleat] = new Color(colors.boots);
      const rough = PARTS.map((n) => originals.get(n)?.roughness ?? 0.8);
      const made = new MeshStandardMaterial({ map: mapOf('Kit_Red'), normalMap: normalOf('Kit_Red'), roughness: 1, metalness: 0 });
      made.normalScale.copy(originals.get('Kit_Red')?.normalScale ?? made.normalScale);
      made.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, {
          partA: { value: A }, partB: { value: B }, partC: { value: C }, partKind: { value: kinds }, partY: { value: levels }, partRough: { value: rough },
          mapHair: { value: mapOf('Hair_Black') }, mapFace: { value: mapOf('Face_A') }, mapCleat: { value: mapOf('Cleat_Black') },
          normalHair: { value: normalOf('Hair_Black') }, normalCleat: { value: normalOf('Cleat_Black') },
        });
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float part;\nvarying float vPart;\nvarying vec3 vRest;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = part;\nvRest = position;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${FUSED_HEAD}`)
          .replace('#include <map_fragment>', FUSED_MAP)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = partRough[ int( vPart + 0.5 ) ];')
          .replace('#include <normal_fragment_maps>', FUSED_NORMAL);
      };
      made.customProgramCacheKey = () => 'footballeur-d-un-seul-tenant';
      if (gloss) {
        made.envMap = gloss.env;
        made.envMapIntensity = gloss.intensity;
      }
      mat = made;
      kits.set(key, mat);
    }
    return mat;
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
  // Le flocage, cousu sur la poitrine du squelette (il suit la colonne), en un seul dessin : le dos (le nom, puis le
  // numéro, 30 cm) et la poitrine (le numéro, 11 cm, le footballeur seulement). Sa texture a deux moitiés : le dos à
  // gauche, la poitrine à droite. Dans l'unité des os (le mannequin compte en centimètres).
  const chestBone = gltf.scene.getObjectByName(kind.bones.chest);
  if (!chestBone) throw new Error(`Os « ${kind.bones.chest} » absent du modèle`);
  gltf.scene.updateMatrixWorld(true);
  const flockGeo = flocking([
    { size: 0.3 / kind.unit, at: back ? chestBone.worldToLocal(back.clone()) : new Vector3(0, 4, -13.2), behind: true, u0: 0 },
    ...(front ? [{ size: 0.11 / kind.unit, at: chestBone.worldToLocal(front.clone()), behind: false, u0: 0.5 }] : []),
  ]);
  trash.push(flockGeo);

  const create = (): Body => {
    const group = cloneSkinned(gltf.scene);
    const meshes = skinned(group);
    for (const m of meshes) {
      if (kind.dress === 'paint') m.material = material;
      m.castShadow = true;
      // Le mouvement déplace le corps bien au-delà de sa forme au repos : on ne le fait jamais disparaître du champ.
      m.frustumCulled = false;
    }
    // L'ombre, portée par un double allégé du corps, sur le même squelette : la caméra ne le voit pas (il n'est que sur
    // le calque des ombres, `SHADOW_LAYER`).
    const body = meshes[0];
    if (low && high && body.geometry === high) {
      const shadow = new SkinnedMesh(low, shade);
      shadow.position.copy(body.position);
      shadow.quaternion.copy(body.quaternion);
      shadow.scale.copy(body.scale);
      body.parent?.add(shadow);
      shadow.bind(body.skeleton, body.bindMatrix);
      shadow.layers.set(SHADOW_LAYER);
      shadow.castShadow = true;
      shadow.frustumCulled = false;
      body.castShadow = false;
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

    // Le flocage : sa texture, le dos à gauche, la poitrine à droite.
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const g = canvas.getContext('2d');
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    const label = new Mesh(flockGeo, new MeshStandardMaterial({ map, transparent: true, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -2 }));
    label.visible = false;
    bone(B.chest).add(label);
    trash.push(map, label.material);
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
    const acts = new Map<MoveName, [AnimationAction, AnimationAction]>();
    /** Le geste en cours (son nom, son exemplaire, où il en est, son poids), et celui qui s'efface. */
    let current: { name: MoveName; action: AnimationAction; t: number; w: number; loop: boolean } | null = null;
    let fading: { action: AnimationAction; w: number; loop: boolean } | null = null;
    /**
     * Un exemplaire d'un geste, prêt à jouer : chaque geste en a deux (le second sur le double partagé de son mouvement,
     * voir `twinOf`), pour qu'un même geste qui recommence puisse se fondre dans celui qui s'efface.
     */
    const actionOf = (name: MoveName, busy?: AnimationAction): AnimationAction => {
      let pair = acts.get(name);
      if (!pair) {
        const clip = moves.get(name)!.clip;
        pair = [mixer.clipAction(clip), mixer.clipAction(twinOf(name, clip))];
        acts.set(name, pair);
      }
      return pair[0] === busy ? pair[1] : pair[0];
    };
    const q = new Quaternion();
    let dressed = '';

    return {
      group,
      detail: (near) => {
        if (low && high && body.geometry !== (near ? high : low)) body.geometry = near ? high : low;
      },
      wear: (key, look) => {
        if (key === dressed) return;
        dressed = key;
        if (kind.dress === 'materials') {
          const mat = kit(key, look);
          for (const m of meshes) m.material = mat;
          return;
        }
        const geos = outfit(key, look);
        meshes.forEach((m, i) => {
          m.geometry = geos[i];
        });
      },
      number: (n, ink, name = '') => {
        label.visible = n > 0;
        const key = `${n}${ink}${name}`;
        if (n <= 0 || key === shown || !g) return;
        shown = key;
        g.clearRect(0, 0, 256, 128);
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
        if (front) {
          g.font = '800 108px "Barlow Condensed", system-ui, sans-serif';
          g.fillText(String(n), 192, 72);
        }
        map.needsUpdate = true;
      },
      animate: (step, speed, pose) => {
        // À l'arrêt il respire, puis il marche, puis il court : les trois mouvements se fondent selon sa vitesse.
        const still = 1 - smooth(0.15, 0.9, speed);
        // On ne court pas à reculons : en reculant, on trottine à petits pas.
        const fast = pose.back ? 0 : smooth(1.9, 3.6, speed);
        const stroll = Math.max(0, 1 - still - fast);
        // Un geste capté prend la place de la foulée, selon son poids. Quand un autre geste le remplace (ou que le même
        // recommence), il ne s'arrête pas net : il s'efface en FADE secondes, d'où il en était, pendant que le suivant monte.
        const act = pose.act && moves.has(pose.act.name) ? pose.act : undefined;
        let aw = act ? Math.max(0, Math.min(1, act.w)) : 0;
        const again = !!act && !!current && current.name === act.name && !act.loop && act.t < current.t - 0.15;
        if (current && (!act || current.name !== act.name || again)) {
          fading?.action.stop();
          fading = current.w > 0.02 ? { action: current.action, w: current.w, loop: current.loop } : null;
          if (!fading) current.action.stop();
          current = null;
        }
        if (act && !current) {
          current = { name: act.name, action: actionOf(act.name, fading?.action), t: act.t, w: aw, loop: !!act.loop };
          current.action.play();
        }
        let fw = 0;
        if (fading) {
          fading.w = Math.max(0, fading.w - step / FADE);
          const f = fading.action;
          const d = f.getClip().duration;
          // Il continue son mouvement en s'effaçant : en boucle pour une fête, sinon jusqu'à sa dernière pose.
          f.time = fading.loop ? (f.time + step) % d : Math.min(d - 1e-3, f.time + step);
          if (fading.w <= 0) {
            f.stop();
            fading = null;
          } else fw = fading.w;
        }
        // Les deux gestes ensemble ne dépassent pas le corps entier.
        if (aw + fw > 1) {
          const n = aw + fw;
          aw /= n;
          fw /= n;
        }
        fading?.action.setEffectiveWeight(fw);
        const left = Math.max(0, 1 - aw - fw);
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
        if (act && current) {
          const a = current.action;
          const d = a.getClip().duration;
          a.time = act.loop ? ((act.t % d) + d) % d : Math.max(0, Math.min(d, act.t));
          a.setEffectiveWeight(aw);
          current.loop = !!act.loop;
          current.t = act.t;
          current.w = aw;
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
    shine: (env, intensity) => {
      gloss = { env, intensity };
      for (const mat of kits.values()) {
        mat.envMap = env;
        mat.envMapIntensity = intensity;
        mat.needsUpdate = true;
      }
    },
    forget: () => {
      for (const geos of outfits.values()) for (const geo of geos) geo.dispose();
      outfits = new Map();
      for (const mat of kits.values()) mat.dispose();
      kits = new Map();
    },
    dispose: () => {
      for (const geos of outfits.values()) for (const geo of geos) geo.dispose();
      for (const mat of kits.values()) mat.dispose();
      for (const x of trash) x.dispose();
    },
  };
}
