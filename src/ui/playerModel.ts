// Le modèle de joueur animé de la vue 3D : un corps aux proportions humaines, avec un squelette et ses mouvements.
// Deux sortes de modèles sont reconnues :
// - les joueurs (`public/models/makehuman-<n>.glb`, fabriqués avec MakeHuman, ressources CC0 : voir tools/makehuman/ et
//   playerChoice.ts) : ils suivent le contrat du joueur d'avant, décrit ci-dessous (mêmes parties, mêmes dix-sept os),
//   et leur fichier désigne leurs propres mouvements (`mouvements-makehuman.json`), dit la hauteur de leur col, et que
//   leur coiffure leur est propre. Le joueur d'avant (`public/models/athlete.glb`, « ?joueurs=athlete ») : « Man Player » par
//   RiverofCreative
//   (https://sketchfab.com/3d-models/man-player-4c7133dbb06e4136891d59231372d818), licence CC BY 4.0, préparé par
//   « npm run joueur » (voir `tools/joueur.ts`) et recolorisé aux couleurs des équipes. Ses dix parties (tête, cou, bras,
//   jambes, ongles, yeux, maillot, short, chaussures, cheveux) partagent une seule image et sont fondues en un seul
//   corps, peint par une seule matière par tenue (voir `fuse`) ; une version allégée (voir `lighten`) sert à son ombre et
//   quand il est petit à l'écran. Il n'a pas de mouvement à lui : tous viennent du fichier des mouvements.
// - le mannequin de secours (`public/models/joueur.glb`) : Xbot.glb, dépôt three.js (examples/models/gltf), personnage
//   et mouvements Mixamo (Adobe). Il n'a pas de texture : chaque sommet est peint selon l'endroit du corps où il se
//   trouve, aux couleurs de l'équipe.
// - les mouvements du joueur (`public/models/mouvements.json`) : mouvements Mixamo (Adobe), et le repos, la marche et la
//   course du « Footballer » de vinish.dev (CC BY 4.0), transposés sur son squelette par « npm run mouvements » (voir
//   `retarget.ts`) : frappe, tête, plongeon, prise, attente, joie, déception, blessé… Les gestes se jouent par-dessus la
//   foulée, au moment voulu.
// La frappe, les bras écartés (fête d'un but, plongeon du gardien) s'ajoutent par-dessus le mouvement capté.

import {
  AnimationClip, AnimationMixer, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Matrix3, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Quaternion, SkinnedMesh, SRGBColorSpace, Vector2, Vector3, Vector4, type AnimationAction, type Material, type Object3D,
  type Texture,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { gaitMix, newMix, strideStep, type GaitClip, type GaitSet } from './gait';
import { loadMoves, type Move, type MoveName } from './moves';
import type { Face } from '../core/looks';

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
  /** La coupe de cheveux (voir `CUTS`) : pleine si rien n'est dit. */
  cut?: number;
  /** La barbe (voir `BEARDS`) : barbu si rien n'est dit. */
  beard?: number;
  /**
   * Les traits du visage, chacun de −1 à 1 : étroit ou large, court ou long, menton fin ou mâchoire carrée ; et, sur un
   * modèle dont le visage a ses repères (le joueur MakeHuman : voir `faceTraits`), le nez, sa longueur, le menton, les
   * pommettes, les lèvres et les oreilles (voir `Face`, core/looks.ts).
   */
  face?: { wide: number; long: number; jaw: number } & Partial<Omit<Face, 'wide' | 'long' | 'jaw'>>;
  /** La musculature, de −1 (sec) à 1 (massif). */
  bulk?: number;
  /** Un bandeau dans les cheveux : sa couleur. */
  band?: string | null;
  /** Des manches longues sous le maillot (un joueur de champ). */
  sleeves?: boolean;
  /** Le brassard de capitaine, au bras gauche : sa couleur. */
  armband?: string | null;
}

/** Les coupes de cheveux : pleine, courte, crâne rasé, en volume, en brosse, en crête. */
export const CUTS = 6;
/** Les barbes : barbu, barbe de trois jours, rasé de près. */
export const BEARDS = 3;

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
  /** La stature du joueur : sa taille et sa carrure, rapportées à celles du modèle (1 : 1,80 m, carrure moyenne). */
  build: (tall: number, wide: number) => void;
  /**
   * Fait avancer le mouvement de `step` secondes pour un joueur qui va à `speed` mètres par seconde (à sa taille réelle).
   * La foulée suit la distance parcourue : les pieds ne patinent pas. `back` : il recule sans se retourner.
   * `kick` : la jambe droite arme (de 0 à −1) puis fouette le ballon (de 0 à 1). `spread` : les bras s'écartent à
   * l'horizontale (0 à 1). `reach` : les bras se tendent au-dessus de la tête (0 à 1). `look` : la tête se tourne
   * (radians, positif vers la gauche du joueur).
   */
  animate: (step: number, speed: number, pose: { kick: number; spread: number; reach: number; dir?: number; size?: number; look?: number; act?: Act; keeper?: boolean; plain?: boolean }) => void;
  /** Où en est le cycle de ses jambes, de 0 à 1 : le pied gauche passe sous la hanche à 0,5 (voir gait.ts). */
  stride: () => number;
  /** Où sont ses mains, à cet instant, sur le terrain : le point entre les deux (le ballon qu'il tient y est dessiné). */
  hands: (out: Vector3) => Vector3;
  /**
   * Ramène tous ses mouvements à leur première image : la pose est alors toujours la même (pour un portrait). Avec
   * `plain` dans `animate`, il se tient droit, les bras le long du corps, au lieu d'être sur ses appuis.
   */
  freeze: () => void;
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
 * La distance d'un cycle de sprint quand le fichier des mouvements ne la dit pas (un ancien fichier) : 4,3 m. Le
 * fichier d'aujourd'hui donne pour chaque allure la distance mesurée de son cycle (voir tools/allures.ts).
 */
const SPRINT_STRIDE = 4.3;
/** Le temps (secondes de jeu) qu'un geste capté met à s'effacer quand un autre le remplace. */
const FADE = 0.2;

type LegPart = 'walk' | 'trot' | 'run' | 'sprint' | 'back' | 'left' | 'right';
type LegKey = LegPart | 'keeperBack' | 'keeperLeft' | 'keeperRight';
/** Les allures d'un corps : la part du mélange que chacune joue ; celles du gardien remplacent, pour lui, celles du joueur de champ (« twin »). */
const LEG_PARTS: { key: LegKey; part: LegPart; keeper?: boolean; twin?: LegKey }[] = [
  { key: 'walk', part: 'walk' }, { key: 'trot', part: 'trot' }, { key: 'run', part: 'run' }, { key: 'sprint', part: 'sprint' },
  { key: 'back', part: 'back', twin: 'keeperBack' }, { key: 'left', part: 'left', twin: 'keeperLeft' }, { key: 'right', part: 'right', twin: 'keeperRight' },
  { key: 'keeperBack', part: 'back', keeper: true }, { key: 'keeperLeft', part: 'left', keeper: true }, { key: 'keeperRight', part: 'right', keeper: true },
];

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

const loading = new Map<string, Promise<GLTF>>();
/** Chaque fichier n'est téléchargé et lu qu'une fois, puis sert à tous les matchs. */
function fetchModel(url: string): Promise<GLTF> {
  let known = loading.get(url);
  if (!known) {
    known = new GLTFLoader().loadAsync(url).catch((err: unknown) => {
      loading.delete(url);
      throw err;
    });
    loading.set(url, known);
  }
  return known;
}

const handTmp = new Vector3();
const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);
/** Les bras levés : au repos le bras gauche pointe vers la gauche du joueur, le droit vers sa droite ; on les redresse vers le haut. */
const ARM_UP = [new Quaternion().setFromAxisAngle(AXIS_Z, 1.38), new Quaternion(), new Quaternion().setFromAxisAngle(AXIS_Z, -1.38), new Quaternion()];

/**
 * Ce qui distingue les deux modèles : le nom de leurs os et de leurs mouvements, et la façon de les habiller (peindre les
 * sommets, ou teinter les parties de la tenue).
 */
interface Kind {
  /** Le repos, la marche et la course : leur nom dans le fichier du modèle (mannequin) ou dans celui des mouvements (joueur). */
  clips: { idle: string; walk: string; run: string };
  bones: { armL: string; foreL: string; armR: string; foreR: string; handL: string; handR: string; leg: string; knee: string; chest: string; neck: string; head: string };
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
  bones: { armL: 'mixamorigLeftArm', foreL: 'mixamorigLeftForeArm', armR: 'mixamorigRightArm', foreR: 'mixamorigRightForeArm', handL: 'mixamorigLeftHand', handR: 'mixamorigRightHand', leg: 'mixamorigRightUpLeg', knee: 'mixamorigRightLeg', chest: 'mixamorigSpine2', neck: 'mixamorigNeck', head: 'mixamorigHead' },
  dress: 'paint',
  pace: { walk: 1.5, run: 4.4, runShift: 0 },
};
const ATHLETE: Kind = {
  clips: { idle: 'repos', walk: 'marche', run: 'course' },
  bones: { armL: 'UpperArm_L', foreL: 'LowerArm_L', armR: 'UpperArm_R', foreR: 'LowerArm_R', handL: 'Hand_L', handR: 'Hand_R', leg: 'UpperLeg_R', knee: 'LowerLeg_R', chest: 'Chest', neck: 'Neck', head: 'Head' },
  dress: 'materials',
  // Mesuré sur les mouvements d'origine : la marche couvre 1,52 m par cycle de 1,1 s, la course a le pied au sol à
  // 4,8 m/s ; le pied gauche est en avant au quart du cycle de marche, un peu plus tard dans celui de course.
  pace: { walk: 1.39, run: 4.8, runShift: 0.03 },
};

/** La taille du joueur, du sol au sommet du crâne (mètres) : le modèle y est ramené à sa lecture. */
const HEIGHT = 1.8;

/**
 * La ligne des cheveux sur la tête au repos (mètres, joueur de 1,80 m) : sa hauteur là où la tête est la plus large
 * (`at`), ce qu'elle gagne par mètre vers l'avant (`slope`), et ses bornes (la nuque, le haut du front). Et la hauteur du
 * dessous du nez (`NOSE`) : la barbe et la moustache sont plus bas.
 */
const HAIRLINE = { at: '1.705', slope: '1.0', low: '1.635', high: '1.765' };
const NOSE = '1.645';

/**
 * Le découpage d'une partie en zones de couleur, selon la place de chaque point sur le corps au repos (debout, les bras
 * en croix, en mètres) : c'est ainsi qu'un maillot porte des rayures, des cerceaux ou une écharpe, que les jambes
 * reçoivent des chaussettes et leur revers, et que les bras d'un gardien deviennent manches longues et gants.
 * `zoneKind` : 0 uni ; 1 rayures ; 2 cerceaux ; 3 mi-parti ; 4 écharpe ; 5 manches ; 6 fines rayures ; 10 gardien
 * (zoneC : les manches, zoneB : les gants au-delà de la distance `zoneY`) ; 11 jambes : chaussettes sous la hauteur
 * `zoneY` (zoneB), avec leur revers (zoneC), et la cuisse cachée par le short peinte à sa couleur (au-dessus de
 * `kitHem`) ; 12 bras nus : le haut du bras caché par la manche peint à sa couleur (zoneC, en deçà de la distance
 * `zoneY`). Ainsi la peau ne perce jamais le tissu, même quand un geste l'y pousse. Les rayures s'arrêtent aux manches,
 * qui restent unies. 13 tête : sous des cheveux courts ou rasés, le cuir chevelu (au-dessus de la ligne des cheveux)
 * tire vers leur couleur (zoneB), de la part `zoneY` ; les oreilles gardent la couleur de la peau.
 */
const ZONES = [
  'float zx = vRest.x;',
  'float zy = vRest.y;',
  'float zf = 0.0;',
  'vec3 zcol = zoneA;',
  'if ( zoneKind > 0.5 && zoneKind < 1.5 ) zf = step( 0.5, fract( zx / 0.17 + 0.25 ) ) * step( abs( zx ), 0.205 );',
  'else if ( zoneKind > 1.5 && zoneKind < 2.5 ) zf = step( 0.5, fract( zy / 0.2 ) );',
  'else if ( zoneKind > 2.5 && zoneKind < 3.5 ) zf = step( 0.0, zx );',
  'else if ( zoneKind > 3.5 && zoneKind < 4.5 ) zf = 1.0 - step( 0.075, abs( zx * 0.85 + ( zy - 1.27 ) ) );',
  'else if ( zoneKind > 4.5 && zoneKind < 5.5 ) zf = step( 0.215, abs( zx ) );',
  'else if ( zoneKind > 5.5 && zoneKind < 6.5 ) zf = step( 0.82, fract( zx / 0.07 ) ) * step( abs( zx ), 0.205 );',
  'else if ( zoneKind > 9.5 && zoneKind < 10.5 ) { zcol = zoneC; zf = step( zoneY, abs( zx ) ); kitCloth = 1.0; }',
  'else if ( zoneKind > 10.5 && zoneKind < 11.5 ) {',
  '  if ( zy < zoneY ) { zcol = zy > zoneY - 0.045 ? zoneC : zoneB; kitCloth = 1.0; }',
  '  else if ( zy > kitHem ) { zcol = kitShorts; kitCloth = 1.0; }',
  '}',
  'else if ( zoneKind > 11.5 && zoneKind < 12.5 ) { if ( abs( zx ) < zoneY ) { zcol = zoneC; kitCloth = 1.0; } }',
  `else if ( zoneKind > 12.5 ) zcol = mix( zoneA, zoneB, zoneY * ( 1.0 - smoothstep( 0.06, 0.07, abs( zx ) ) * ( 1.0 - smoothstep( 1.7, 1.715, zy ) ) ) * smoothstep( -0.012, 0.018, zy - clamp( ${HAIRLINE.at} + ${HAIRLINE.slope} * vRest.z, ${HAIRLINE.low}, ${HAIRLINE.high} ) ) );`,
  'vec3 zone = mix( zcol, zoneB, zf );',
].join('\n');

/** Le bandeau : sa hauteur sur la tête au repos (mètres, joueur de 1,80 m). */
const BAND = { low: '1.722', high: '1.75' };

/**
 * Les parties du joueur (le nom de leur matière dans le fichier), dans l'ordre de leur numéro : tête, cou, bras et mains,
 * jambes, ongles, yeux, maillot, short, chaussures, cheveux, et sourcils (quand le modèle les a à part, comme le joueur
 * MakeHuman : ils prennent la couleur des cheveux, sans suivre leur coupe).
 */
export const PARTS = ['Head', 'Body', 'Arm', 'Leg', 'Nails', 'Eye', 'Shirt', 'Shorts', 'Boots', 'Hair', 'Brows'];
const PART = { head: 0, body: 1, arm: 2, leg: 3, nails: 4, eye: 5, shirt: 6, shorts: 7, boots: 8, hair: 9, brows: 10 } as const;

/** Les triangles d'une partie dans le corps fondu : le rang du premier indice, et leur nombre d'indices. */
export interface PartRange {
  part: number;
  start: number;
  count: number;
}

/**
 * Fond les parties du joueur en un seul corps : un seul dessin (et une seule ombre) par joueur au lieu de onze, et un
 * seul squelette à envoyer à la carte graphique. Chaque point garde le numéro de sa partie (`part`) : la matière unique
 * s'en sert pour le peindre. Une partie sans coordonnées de texture reçoit des valeurs neutres. Le corps garde aussi la
 * place de chaque partie dans la liste des triangles (`userData.ranges`).
 */
export function fuse(scene: Object3D, meshes: SkinnedMesh[]): SkinnedMesh {
  const parts = meshes.map((m) => PARTS.indexOf((m.material as Material).name));
  if (meshes.length === 0 || parts.some((p) => p < 0)) throw new Error('Parties du joueur inattendues');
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
    skinIndex: { array: new Uint16Array(verts * 4), size: 4, fill: [0, 0, 0, 0] },
    skinWeight: { array: new Float32Array(verts * 4), size: 4, fill: [1, 0, 0, 0] },
  };
  const part = new Float32Array(verts);
  const index = verts < 65536 ? new Uint16Array(count) : new Uint32Array(count);
  const ranges: PartRange[] = [];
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
    const size = g.index ? g.index.count : n;
    ranges.push({ part: parts[k], start: i0, count: size });
    v0 += n;
    i0 += size;
  });
  const geo = new BufferGeometry();
  for (const [name, o] of Object.entries(out)) geo.setAttribute(name, new BufferAttribute(o.array, o.size));
  geo.setAttribute('part', new BufferAttribute(part, 1));
  geo.setIndex(new BufferAttribute(index, 1));
  geo.userData.ranges = ranges;
  geo.computeBoundingSphere();
  // Le corps fondu prend la place de la première partie, avec son squelette (toutes les parties ont les mêmes os).
  const first = meshes[0];
  const body = new SkinnedMesh(geo, first.material);
  body.name = 'Joueur';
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

/** La part des triangles gardée dans le corps allégé. */
const LIGHT = 0.15;

/**
 * La version allégée du corps fondu : une petite part de ses triangles (`ratio`), pour moins d'un centimètre d'écart avec
 * la forme complète. Elle partage tous ses points avec elle (seuls les triangles changent) et sert pour l'ombre du joueur,
 * et pour son image quand il est petit à l'écran. Les bords de chaque partie restent en place : aucun jour ne s'ouvre
 * entre le maillot et les bras. `loose` : des triangles allégés à part, à leur propre mesure et sans tenir leurs bords
 * (les cheveux, faits de mèches qui ne sont que des bords). `error` : l'écart toléré avec la forme complète (part de sa
 * taille).
 */
export async function lighten(geo: BufferGeometry, ratio = LIGHT, loose?: { start: number; count: number; ratio: number }, error = 0.02): Promise<BufferGeometry | null> {
  const index = geo.getIndex();
  if (!index) return null;
  try {
    const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
    await MeshoptSimplifier.ready;
    const positions = new Float32Array((geo.getAttribute('position') as BufferAttribute).array);
    const all = new Uint32Array(index.array);
    let firm = all;
    let soft = new Uint32Array(0);
    if (loose) {
      soft = all.slice(loose.start, loose.start + loose.count);
      firm = new Uint32Array(all.length - soft.length);
      firm.set(all.subarray(0, loose.start));
      firm.set(all.subarray(loose.start + loose.count), loose.start);
    }
    const [kept] = MeshoptSimplifier.simplify(firm, positions, 3, Math.floor((firm.length * ratio) / 3) * 3, error, ['LockBorder']);
    const [thin] = loose && soft.length > 0 ? MeshoptSimplifier.simplify(soft, positions, 3, Math.floor((soft.length * loose.ratio) / 3) * 3, Math.max(0.05, error)) : [soft];
    const merged = new Uint32Array(kept.length + thin.length);
    merged.set(kept);
    merged.set(thin, kept.length);
    const low = new BufferGeometry();
    for (const name of Object.keys(geo.attributes)) low.setAttribute(name, geo.getAttribute(name));
    low.setIndex(new BufferAttribute(positions.length / 3 < 65536 ? new Uint16Array(merged) : merged, 1));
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
 * Le dessin d'une partie, selon son numéro. L'image du modèle ne donne que le modelé (les plis du tissu, les traits du
 * visage, les mèches) : sa clarté, rapportée à la clarté moyenne de la partie, éclaircit ou assombrit la couleur voulue
 * (découpée en zones, voir `ZONES`). `partKeep` : la part de l'image d'origine qu'on garde telle quelle, reteintée (un
 * peu pour la peau, tout pour les yeux). Toutes les tenues partagent ce programme ; seules leurs couleurs changent.
 */
const KIT_HEAD = [
  'varying float vPart;',
  'varying vec3 vRest;',
  `uniform vec3 partA[${PARTS.length}];`,
  `uniform vec3 partB[${PARTS.length}];`,
  `uniform vec3 partC[${PARTS.length}];`,
  `uniform vec3 partMean[${PARTS.length}];`,
  `uniform float partKind[${PARTS.length}];`,
  `uniform float partY[${PARTS.length}];`,
  `uniform float partRough[${PARTS.length}];`,
  `uniform float partLum[${PARTS.length}];`,
  `uniform float partKeep[${PARTS.length}];`,
  'uniform vec3 kitShorts;',
  'uniform float kitHem;',
  'uniform float kitShave;',
  // La barbe dessinée (voir `kitBeard` plus bas) : sa densité, le bout du nez, et la bouche, le menton, les oreilles.
  'uniform float kitBeard;',
  'uniform float kitPores;',
  'uniform vec3 kitNose;',
  'uniform vec4 kitFace;',
  'uniform float kitBandOn;',
  'uniform vec3 kitBand;',
  'uniform float kitArmOn;',
  'uniform vec3 kitArm;',
  'uniform float kitLeft;',
  'uniform vec2 kitArmAt;',
  // Le col, sur un modèle sans maillot à part (le joueur MakeHuman) : sous sa hauteur, le cou porte le maillot.
  'uniform float kitCollar;',
  'uniform vec3 kitSkin;',
  // Un tissu peint sur la peau (chaussettes, manches et gants du gardien) : ni grain de peau, ni relief.
  'float kitCloth = 0.0;',
].join('\n');
const KIT_MAP = [
  'int fp = int( vPart + 0.5 );',
  'vec4 texel = texture2D( map, vMapUv );',
  // Les cheveux sont des mèches découpées dans leur image ; de loin, où l'image se brouille, on les découpe de moins en
  // moins : ils ne se clairsèment pas, ils deviennent une chevelure pleine.
  'float kitFar = max( fwidth( vMapUv.x ), fwidth( vMapUv.y ) );',
  // Sous le bandeau, les mèches ne sont pas découpées : il fait le tour de la tête d'un seul tenant.
  `bool kitBanded = kitBandOn > 0.5 && ( fp == ${PART.head} || fp == ${PART.hair} ) && vRest.y > ${BAND.low} && vRest.y < ${BAND.high};`,
  `if ( ( fp == ${PART.hair} || fp == ${PART.brows} ) && !kitBanded && texel.a < mix( 0.4, 0.06, smoothstep( 0.004, 0.02, kitFar ) ) ) discard;`,
  'vec3 zoneA = partA[ fp ];',
  'vec3 zoneB = partB[ fp ];',
  'vec3 zoneC = partC[ fp ];',
  'float zoneKind = partKind[ fp ];',
  'float zoneY = partY[ fp ];',
  ZONES,
  // Le bandeau, sur le front et dans les cheveux ; le brassard de capitaine, sur la manche gauche.
  'if ( kitBanded ) { zone = kitBand; kitCloth = 1.0; }',
  // Au-dessus du col, le cou est de la peau : peinte comme celle de la tête (même éclat, même part de l'image), pour que
  // les deux parties se raccordent sans dents de scie le long de leurs triangles.
  'int kitTone = fp;',
  `if ( kitCollar > 0.0 && fp == ${PART.body} ) { if ( vRest.y > kitCollar ) { zone = kitSkin; kitTone = ${PART.head}; } else kitCloth = 1.0; }`,
  `if ( kitArmOn > 0.5 && fp == ${PART.shirt} && zx * kitLeft > kitArmAt.x && zx * kitLeft < kitArmAt.y ) zone = kitArm;`,
  'float kitShade = partLum[ kitTone ] > 0.0 ? clamp( dot( texel.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / partLum[ kitTone ], 0.35, 1.5 ) : 1.0;',
  'if ( kitCloth > 0.5 ) kitShade = clamp( 0.5 + 0.5 * kitShade, 0.6, 1.15 );',
  // La barbe est le sombre de l'image sous le nez : la raser, c'est y relever la clarté (`kitShave` : jusqu'où).
  `float kitChin = fp == ${PART.head} ? step( 0.01, kitShave ) * ( 1.0 - smoothstep( ${NOSE} - 0.008, ${NOSE} + 0.008, vRest.y ) ) : 0.0;`,
  'kitShade = max( kitShade, kitShave * kitChin );',
  'diffuseColor.rgb = mix( zone * kitShade, texel.rgb * zone / partMean[ kitTone ], partKeep[ kitTone ] * ( 1.0 - kitCloth ) * ( 1.0 - kitChin ) );',
  // Sur une peau sans barbe (le joueur MakeHuman), le jeu la dessine, de la couleur des cheveux, plus ou moins drue
  // (`kitBeard`) : sous le nez, sur le menton et les joues, montant en favoris devant les oreilles, un peu sous la
  // mâchoire ; pas sur les lèvres. Le tout au repos, d'après les repères du visage (`kitNose`, `kitFace` : la bouche, le
  // bas du menton, la profondeur et l'écart des oreilles). Un grain fin, poil par poil, la rend vivante.
  // Le grain de la peau (le joueur MakeHuman, dont l'image de peau est lisse) : une clarté qui varie de quelques
  // centièmes d'un millimètre à l'autre ; de loin, rien (il scintillerait).
  `if ( kitPores > 0.0 && fp == ${PART.head} ) {`,
  '  float pore = fract( sin( dot( floor( vRest * 1000.0 ), vec3( 39.346, 11.135, 83.155 ) ) ) * 43758.5453 );',
  '  diffuseColor.rgb *= 1.0 + kitPores * ( pore - 0.5 ) * ( 1.0 - smoothstep( 0.0015, 0.004, fwidth( vRest.y ) ) );',
  '}',
  `if ( kitBeard > 0.0 && fp == ${PART.head} ) {`,
  '  float bx = abs( vRest.x );',
  '  float by = vRest.y - kitNose.y;',
  '  float top = -0.014 + 0.035 * smoothstep( 0.05, 0.08, bx );',
  '  float low = kitFace.y - 0.03 - kitNose.y;',
  '  float beard = ( 1.0 - smoothstep( top - 0.01, top + 0.003, by ) ) * smoothstep( low, low + 0.015, by );',
  '  beard *= smoothstep( kitFace.z - 0.002, kitFace.z + 0.012, vRest.z ) * ( 1.0 - smoothstep( kitFace.w - 0.012, kitFace.w - 0.006, bx ) );',
  '  beard *= smoothstep( 0.85, 1.2, length( vec2( bx / 0.026, ( vRest.y - kitFace.x ) / 0.011 ) ) );',
  // Le grain : un poil par millimètre et demi, plus serré dans une barbe drue. Sur le terrain, quand un point de l'image
  // couvre plus de quelques millimètres du visage, sa teinte moyenne : il ne scintille pas quand le joueur bouge (les
  // portraits, eux, gardent leur grain).
  '  float hair = fract( sin( dot( floor( vRest * 700.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );',
  '  hair = mix( mix( hair, 1.0, 0.75 * kitBeard ), 0.8, smoothstep( 0.003, 0.008, fwidth( vRest.y ) ) );',
  `  diffuseColor.rgb = mix( diffuseColor.rgb, partA[ ${PART.brows} ] * 0.75, kitBeard * beard * ( 0.35 + 0.65 * hair ) );`,
  '}',
].join('\n');
const KIT_VERTEX = [
  '#include <begin_vertex>',
  'vPart = part;',
  'vRest = rest;',
  // Les chaussettes ont une épaisseur : la jambe s'y élargit un peu.
  `if ( part > ${PART.leg - 0.5} && part < ${PART.leg + 0.5} && rest.y < sockTop ) transformed += normalize( normal ) * sockPuff;`,
  // Les cheveux courts se resserrent vers le crâne ; rasés, ils y disparaissent tout entiers. Leur forme (en volume, en
  // brosse, en crête) s'étire autour du centre du crâne, dans le repère du joueur au repos.
  `if ( part > ${PART.hair - 0.5} && part < ${PART.hair + 0.5} ) {`,
  '  transformed = mix( hairCenter, transformed, hairSize );',
  '  transformed += restFrame * ( ( rest - skullRest ) * ( hairShape - 1.0 ) );',
  '}',
  // Les traits du visage, propres à chaque joueur : la tête plus ou moins large, le bas du visage plus ou moins long, la
  // mâchoire plus ou moins carrée. Tout ce qui est sur la tête (peau, yeux, cheveux) bouge ensemble ; le cou raccorde.
  'float faceOn = smoothstep( 1.52, 1.585, rest.y ) * ( 1.0 - smoothstep( 0.1, 0.13, abs( rest.x ) ) );',
  'if ( faceOn > 0.0 ) {',
  '  vec3 fd = rest - faceCenter;',
  '  float faceLow = 1.0 - smoothstep( 1.6, 1.69, rest.y );',
  '  transformed += restFrame * ( vec3( fd.x * ( faceShape.x + faceShape.z * faceLow ), fd.y * faceShape.y * faceLow, 0.0 ) * faceOn );',
  '}',
  // Les traits fins du visage (sur un modèle dont le visage a ses repères, le joueur MakeHuman : `faceTraits`) : le nez
  // plus ou moins fort et long, le menton fuyant ou avancé, les pommettes, les lèvres, les oreilles. Chaque trait déplace
  // les points d'une petite zone autour des repères du visage au repos (`kitNose`, `kitFace` : voir la barbe), de quelques
  // millimètres, en s'effaçant vers son bord.
  `if ( faceTraits > 0.5 && part > ${PART.head - 0.5} && part < ${PART.head + 0.5} ) {`,
  '  vec3 td = vec3( 0.0 );',
  '  float tx = abs( rest.x );',
  '  float ts = rest.x < 0.0 ? -1.0 : 1.0;',
  '  vec3 noseMid = vec3( 0.0, kitNose.y - 0.008, kitNose.z - 0.022 );',
  '  td += ( rest - noseMid ) * 0.4 * faceMore.x * ( 1.0 - smoothstep( 0.012, 0.03, distance( rest, noseMid ) ) );',
  '  td.z += 0.0075 * faceMore.y * ( 1.0 - smoothstep( 0.006, 0.02, distance( rest, kitNose ) ) );',
  '  float onChin = ( 1.0 - smoothstep( 0.018, 0.035, tx ) ) * smoothstep( kitFace.y - 0.012, kitFace.y + 0.004, rest.y )',
  '    * ( 1.0 - smoothstep( kitFace.x - 0.014, kitFace.x - 0.006, rest.y ) ) * smoothstep( kitNose.z - 0.11, kitNose.z - 0.08, rest.z );',
  '  td.z += 0.012 * faceMore.z * onChin;',
  // Les pommettes, loin des favoris : creusées, elles laisseraient voir les mèches qui passent sous la peau.
  '  float onCheek = 1.0 - smoothstep( 0.008, 0.022, distance( vec3( tx, rest.yz ), vec3( 0.046, kitNose.y + 0.01, kitNose.z - 0.055 ) ) );',
  '  td += vec3( ts * 0.006, 0.0, 0.003 ) * max( faceMore.w, -0.4 ) * onCheek;',
  '  float onLips = ( 1.0 - smoothstep( 0.016, 0.028, tx ) ) * ( 1.0 - smoothstep( 0.006, 0.014, abs( rest.y - kitFace.x ) ) )',
  '    * smoothstep( kitNose.z - 0.05, kitNose.z - 0.035, rest.z );',
  '  td.z += 0.0045 * faceMore2.x * onLips;',
  '  float onEar = smoothstep( kitFace.w - 0.025, kitFace.w - 0.012, tx ) * ( 1.0 - smoothstep( 0.02, 0.035, abs( rest.y - kitNose.y - 0.01 ) ) )',
  '    * ( 1.0 - smoothstep( 0.015, 0.03, abs( rest.z - kitFace.z ) ) );',
  '  td.x += ts * 0.009 * faceMore2.y * onEar;',
  '  transformed += restFrame * td;',
  '}',
  // La musculature : le torse, les bras et les cuisses s'étoffent ou s'affinent.
  'if ( rest.y > 0.55 && rest.y < 1.52 ) transformed += normalize( normal ) * bulk;',
].join('\n');

/** La part de l'image de la peau gardée sous la couleur de peau du joueur (les sourcils, la barbe, les lèvres). */
const SKIN_KEEP = 0.2;
/** Les cheveux sont peints plus clairs que leur couleur : leur image est sombre entre les mèches. */
const HAIR_GAIN = 1.1;
/**
 * Les coupes : la taille des cheveux autour du centre du crâne (1 : pleins ; 0 : rasés, ils rentrent dans le crâne), et la
 * part de leur couleur que prend le cuir chevelu. Et les barbes : jusqu'où la clarté du bas du visage est relevée (0 :
 * la barbe de l'image, entière).
 */
const CUT: { size: number; scalp: number; shape: [number, number, number] }[] = [
  { size: 1, scalp: 0, shape: [1, 1, 1] },
  { size: 0.93, scalp: 0.6, shape: [1, 1, 1] },
  { size: 0, scalp: 0.55, shape: [1, 1, 1] },
  // En volume : des cheveux épais, plus larges et plus hauts que la tête.
  { size: 1, scalp: 0, shape: [1.13, 1.18, 1.13] },
  // En brosse : dressés sur le dessus, courts sur les côtés.
  { size: 0.97, scalp: 0.35, shape: [0.99, 1.2, 1] },
  // En crête : une bande de cheveux au milieu du crâne, les côtés rasés.
  { size: 1, scalp: 0.55, shape: [0.6, 1.2, 1] },
];
/** Ce que valent, sur le visage, les traits tirés de −1 à 1 : la largeur, la longueur du bas du visage, la mâchoire. */
const FACE = { wide: 0.1, long: 0.13, jaw: 0.14 };
/** La hauteur des yeux sur la tête au repos (mètres, joueur de 1,80 m) : les traits du visage s'étirent autour d'elle. */
const EYES = 1.69;
/** L'épaisseur de muscle gagnée par un joueur massif, et perdue par un joueur sec (mètres). */
const BULK = { more: 0.011, less: 0.006 };
/** Le brassard de capitaine : où il commence et finit sur la manche, en deçà de son bout (mètres). */
const ARMBAND = { from: 0.1, to: 0.045 };
const BEARD = [0, 0.62, 0.9];
/** Les mêmes barbes dessinées sur une peau qui n'en a pas (voir `kitBeard`) : drue, de trois jours, rasée de près. */
const BEARD_PAINT = [0.85, 0.45, 0];
/** Le grain de la peau du joueur MakeHuman (voir `kitPores`) : l'écart de clarté d'un millimètre à l'autre. */
const PORES = 0.08;
/** Les chaussures, si rien n'est dit. */
const BOOTS = '#14181c';
/**
 * Le corps allégé du joueur petit à l'écran, puis celui de son ombre, plus léger encore : la part des triangles gardée
 * (le corps, puis les cheveux), et pour l'ombre l'écart toléré avec la forme complète.
 */
const SMALL = { body: 0.1, hair: 0.06 };
const SHADOW = { body: 0.04, hair: 0.03, error: 0.06 };

/** Ce qu'on tire du modèle à sa première lecture, avant d'en fondre les parties. */
interface Prepared {
  /** Les matières d'origine du joueur, par nom (leur image, leur relief, leur rugosité, leur couleur moyenne). */
  originals: Map<string, MeshStandardMaterial>;
  /** Le haut du dos et la poitrine (où coudre le flocage), en mètres, le joueur debout au repos. */
  back: Vector3 | null;
  front: Vector3 | null;
  /** La hauteur du haut des chaussettes, et la distance au milieu du corps où commencent les gants (bras en croix). */
  sockTop: number;
  wrist: number;
  /** Le bas du short (sa hauteur) et le bout des manches (leur distance au milieu du corps). */
  hem: number;
  sleeve: number;
  /** Mètres par unité du corps (ses points sont en centimètres). */
  unit: number;
  /** Le centre du crâne, dans l'unité du corps : les cheveux courts s'y resserrent. */
  skull: Vector3;
  /** Le même, dans le repère du joueur au repos (mètres), et ce qui ramène un déplacement de ce repère à l'unité du corps. */
  skullRest: Vector3;
  frame: Matrix3;
  /** De quel côté est le bras gauche du joueur au repos (+1 ou −1 sur l'axe des épaules). */
  left: number;
  /**
   * Les repères du visage au repos (mètres), pour la barbe dessinée (voir `kitBeard`) : le bout du nez, la hauteur de la
   * bouche et du bas du menton, la place des oreilles sur l'axe de la profondeur (`ear`) et leur écart au milieu (`side`).
   */
  face: { nose: Vector3; mouth: number; chin: number; ear: number; side: number };
  /** Le corps fondu, en entier, allégé, et celui de l'ombre (voir `lighten`). */
  high: BufferGeometry | null;
  low: BufferGeometry | null;
  shadow: BufferGeometry | null;
}
const prepared = new WeakMap<GLTF, Promise<Prepared>>();

/**
 * Les repères du visage d'un joueur au repos (voir `Prepared.face`), parmi les points de sa tête : le bout du nez est le
 * plus en avant ; le bas du menton, le plus bas du milieu du visage ; la bouche, aux deux cinquièmes du menton au nez
 * (mesuré sur les huit joueurs MakeHuman : à 5 mm près) ; l'avant des oreilles, le plus écarté à hauteur du nez.
 */
function faceOf(rest: Float32Array, part: { count: number; getX: (i: number) => number }): Prepared['face'] {
  const heads: number[] = [];
  for (let i = 0; i < part.count; i++) if (part.getX(i) === PART.head) heads.push(i);
  const x = (i: number): number => rest[i * 3];
  const y = (i: number): number => rest[i * 3 + 1];
  const z = (i: number): number => rest[i * 3 + 2];
  let nose = -1;
  for (const i of heads) if (y(i) > 1.6 && y(i) < 1.72 && (nose < 0 || z(i) > z(nose))) nose = i;
  if (nose < 0) return { nose: new Vector3(0, 1.645, 0.17), mouth: 1.6, chin: 1.565, ear: 0.035, side: 0.084 };
  let chin = y(nose);
  for (const i of heads) if (Math.abs(x(i)) < 0.006 && z(i) > z(nose) - 0.07 && y(i) < chin) chin = y(i);
  let ear = nose;
  for (const i of heads) if (Math.abs(y(i) - y(nose)) < 0.02 && Math.abs(x(i)) > Math.abs(x(ear))) ear = i;
  return { nose: new Vector3(0, y(nose), z(nose)), mouth: chin + 0.42 * (y(nose) - chin), chin, ear: z(ear), side: Math.abs(x(ear)) };
}

/**
 * Lit le joueur une seule fois par fichier chargé (le fichier sert ensuite à tous les matchs) : ses matières d'origine,
 * la fusion de ses parties en un seul corps, sa mise à la taille, les mesures de son corps au repos (le dos et la poitrine
 * du maillot, le genou, le poignet), et sa version allégée.
 */
function prepare(gltf: GLTF, athlete: boolean, skinned: (root: Object3D) => SkinnedMesh[]): Promise<Prepared> {
  const known = prepared.get(gltf);
  if (known) return known;
  const done = read(gltf, athlete, skinned);
  prepared.set(gltf, done);
  return done;
}

async function read(gltf: GLTF, athlete: boolean, skinned: (root: Object3D) => SkinnedMesh[]): Promise<Prepared> {
  const out: Prepared = {
    originals: new Map(), back: null, front: null, sockTop: 0, wrist: 0, hem: 0, sleeve: 0, unit: 1, skull: new Vector3(), skullRest: new Vector3(), frame: new Matrix3(), left: 1,
    face: { nose: new Vector3(0, 1.645, 0.17), mouth: 1.6, chin: 1.565, ear: 0.035, side: 0.084 },
    high: null, low: null, shadow: null,
  };
  for (const m of skinned(gltf.scene)) {
    const mat = m.material as MeshStandardMaterial;
    if (!Array.isArray(m.material) && mat.name) out.originals.set(mat.name, mat);
  }
  if (!athlete) return out;
  gltf.scene.updateMatrixWorld(true);
  const body = fuse(gltf.scene, skinned(gltf.scene));
  const geo = body.geometry;
  const part = geo.getAttribute('part');
  // La place de chaque point au repos, dans le monde : d'abord telle que dans le fichier, puis à la taille voulue, les
  // semelles au sol.
  const rest = new Float32Array(part.count * 3);
  const v = new Vector3();
  let floor = Infinity;
  let top = -Infinity;
  for (let i = 0; i < part.count; i++) {
    body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld);
    rest[i * 3] = v.x;
    rest[i * 3 + 1] = v.y;
    rest[i * 3 + 2] = v.z;
    floor = Math.min(floor, v.y);
    if (part.getX(i) === PART.head) top = Math.max(top, v.y);
  }
  const scale = HEIGHT / (top - floor);
  let minZ = 0;
  let maxZ = 0;
  let hem = Infinity;
  let sleeve = 0;
  for (let i = 0; i < part.count; i++) {
    const x = (rest[i * 3] *= scale);
    const y = (rest[i * 3 + 1] = (rest[i * 3 + 1] - floor) * scale);
    const z = (rest[i * 3 + 2] *= scale);
    if (part.getX(i) === PART.shorts) hem = Math.min(hem, y);
    if (part.getX(i) !== PART.shirt) continue;
    sleeve = Math.max(sleeve, Math.abs(x));
    if (Math.abs(x) < 0.08 && y > 1.2 && y < 1.45) minZ = Math.min(minZ, z);
    if (Math.abs(x) < 0.06 && y > 1.28 && y < 1.4) maxZ = Math.max(maxZ, z);
  }
  geo.setAttribute('rest', new BufferAttribute(rest, 3));
  // Le centre du crâne : le milieu des cheveux, trois centimètres plus bas (ils couvrent le dessus et l'arrière de la tête).
  let hairs = 0;
  for (let i = 0; i < part.count; i++) {
    if (part.getX(i) !== PART.hair) continue;
    out.skull.add(v.fromArray(rest, i * 3));
    hairs++;
  }
  out.skull.divideScalar(Math.max(1, hairs));
  out.skull.y -= 0.03;
  out.face = faceOf(rest, part);
  for (const child of gltf.scene.children) {
    child.position.multiplyScalar(scale);
    child.position.y -= floor * scale;
    child.scale.multiplyScalar(scale);
  }
  gltf.scene.updateMatrixWorld(true);
  out.back = new Vector3(0, 1.33, minZ - 0.012);
  out.front = new Vector3(0, 1.33, maxZ + 0.012);
  // Les chaussettes montent jusque sous le genou ; les gants commencent un peu avant le poignet.
  const at = (name: string): Vector3 => gltf.scene.getObjectByName(name)?.getWorldPosition(new Vector3()) ?? new Vector3();
  out.sockTop = at(ATHLETE.bones.knee).y - 0.06;
  out.wrist = Math.abs(at('Hand_L').x) - 0.03;
  out.left = Math.sign(at('Hand_L').x) || 1;
  // Le tissu cache la peau à deux centimètres de son bord.
  out.hem = hem + 0.02;
  out.sleeve = sleeve - 0.02;
  out.unit = gltf.scene.getObjectByName(ATHLETE.bones.chest)?.getWorldScale(new Vector3()).x ?? 1;
  // Du monde au repère des points du corps : l'inverse de ce qui pose un point au repos (son os, puis le maillage).
  const pose = new Matrix4().multiplyMatrices(body.skeleton.bones[0].matrixWorld, body.skeleton.boneInverses[0]).multiply(body.bindMatrix);
  out.skullRest.copy(out.skull);
  out.skull.applyMatrix4(pose.invert());
  out.frame.setFromMatrix4(pose);
  out.high = geo;
  const hair = (geo.userData.ranges as PartRange[]).find((r) => r.part === PART.hair);
  const loose = (ratio: number) => (hair ? { start: hair.start, count: hair.count, ratio } : undefined);
  out.low = await lighten(geo, SMALL.body, loose(SMALL.hair));
  out.shadow = await lighten(geo, SHADOW.body, loose(SHADOW.hair), SHADOW.error);
  return out;
}

export async function loadPlayerModel(url: string): Promise<PlayerModel> {
  const gltf = await fetchModel(url);
  const kind = gltf.scene.getObjectByName('mixamorigHips') ? XBOT : ATHLETE;
  // Les mouvements captés, transposés sur le joueur : il n'en a pas d'autres (son repos, sa marche et sa course en sont).
  // Un joueur peut avoir les siens, transposés sur son squelette (le joueur MakeHuman : voir tools/makehuman/) : son
  // fichier le dit, à côté de lui.
  const extras = (gltf.parser.json as { extras?: { moves?: string; collar?: number; ownHair?: boolean; paintBeard?: boolean } }).extras;
  const own = extras?.moves;
  /** La hauteur du col (joueur de 1,80 m), si le modèle n'a pas de maillot à part : voir `kitCollar`. */
  const collar = extras?.collar ?? 0;
  /**
   * Le modèle a sa propre coiffure (le joueur MakeHuman) : les coupes du jeu en gardent la longueur (rasés, courts) mais
   * pas la forme (en volume, en brosse, en crête), qui la pousserait sur le visage.
   */
  const ownHair = extras?.ownHair === true;
  /** La peau du modèle n'a pas de barbe (le joueur MakeHuman) : le jeu la dessine (voir `kitBeard`). */
  const paintBeard = extras?.paintBeard === true;
  /**
   * Les traits fins du visage (nez, menton, pommettes, lèvres, oreilles) ne déforment que les joueurs MakeHuman : leurs
   * repères du visage ont été mesurés sur eux. Le joueur d'avant garde ses trois traits.
   */
  const faceTraits = paintBeard;
  const movesUrl = own ? new URL(own, new URL(url, location.href)).href : undefined;
  const moves = kind === ATHLETE ? await loadMoves(movesUrl) : new Map<MoveName, Move>();
  const clipOf = (name: string): AnimationClip => {
    const clip = kind === ATHLETE ? moves.get(name as MoveName)?.clip : gltf.animations.find((a) => a.name === name);
    if (!clip) throw new Error(`Mouvement « ${name} » absent du modèle`);
    return clip;
  };
  const clips = { idle: clipOf(kind.clips.idle), walk: clipOf(kind.clips.walk), run: clipOf(kind.clips.run) };
  /** Une allure prête à jouer : son mouvement, la distance et la durée de son cycle, le moment où le pied gauche passe sous la hanche. */
  interface Leg extends GaitClip {
    clip: AnimationClip;
    mid: number;
  }
  const legOf = (name: MoveName, stride?: number): Leg | undefined => {
    const m = moves.get(name);
    const d = m?.stride ?? stride;
    return m && d ? { clip: m.clip, stride: d, duration: m.clip.duration, mid: m.mid ?? 0.5 } : undefined;
  };
  // La marche et la course : celles du fichier des mouvements, avec leurs mesures ; sinon celles du modèle (le mannequin
  // de secours), à sa vitesse naturelle.
  const gaits = {
    walk: legOf('marche') ?? { clip: clips.walk, stride: kind.pace.walk * clips.walk.duration, duration: clips.walk.duration, mid: 0.5 },
    run: legOf('course') ?? { clip: clips.run, stride: kind.pace.run * clips.run.duration, duration: clips.run.duration, mid: 0.5 + kind.pace.runShift },
    trot: legOf('trot'),
    sprint: legOf('sprint', SPRINT_STRIDE),
    back: legOf('recul'),
    left: legOf('pas-g'),
    right: legOf('pas-d'),
    // Le gardien a ses propres petits pas, les bras prêts.
    keeperBack: legOf('garde-recul'),
    keeperLeft: legOf('garde-g'),
    keeperRight: legOf('garde-d'),
  };
  const fieldSet: GaitSet = { walk: gaits.walk, run: gaits.run, trot: gaits.trot, sprint: gaits.sprint, back: gaits.back, left: gaits.left, right: gaits.right };
  const keeperSet: GaitSet = { ...fieldSet, back: gaits.keeperBack ?? gaits.back, left: gaits.keeperLeft ?? gaits.left, right: gaits.keeperRight ?? gaits.right };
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
  const { originals, back, front, sockTop, wrist, hem, sleeve, unit, skull, skullRest, frame, left, face: faceAt, high, low, shadow: dark } = await prepare(gltf, kind.dress === 'materials', skinned);
  const nose = faceAt.nose;
  const facePoints = new Vector4(faceAt.mouth, faceAt.chin, faceAt.ear, faceAt.side);
  const bases = skinned(gltf.scene).map((m) => m.geometry);
  if (bases.length === 0) throw new Error('Modèle sans corps');

  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const trash: { dispose: () => void }[] = [material];
  // L'ombre des joueurs se dessine avec leur corps allégé : une ombre n'a pas besoin du détail des doigts ou du visage.
  const shade = new MeshBasicMaterial();
  trash.push(shade);
  // L'image du joueur (toutes ses parties y sont rangées), son relief, et ce qu'on sait de chaque partie : sa couleur
  // moyenne dans l'image (notée dans le fichier), la clarté de cette moyenne, sa rugosité.
  const sheet = originals.get(PARTS[PART.shirt]);
  const means = PARTS.map((n) => {
    const m = originals.get(n)?.userData.mean as number[] | undefined;
    return m ? new Color(Math.max(0.02, m[0]), Math.max(0.02, m[1]), Math.max(0.02, m[2])) : new Color(1, 1, 1);
  });
  const lums = PARTS.map((n) => {
    const m = originals.get(n)?.userData.mean as number[] | undefined;
    const lum = m ? 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2] : 0;
    // Une image presque noire (le short, les chaussures) ne dit rien du modelé : la couleur reste unie.
    return lum < 0.02 ? 0 : lum;
  });
  const rough = PARTS.map((n) => originals.get(n)?.roughness ?? 0.8);
  /**
   * Une tenue du joueur : une seule matière pour tout le corps, partagée par tous les joueurs qui la portent. Chaque
   * partie y a sa couleur (découpée en zones) et sa rugosité.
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
      // Sans consigne, une partie garde les couleurs de son image (les yeux).
      const A = means.map((c) => c.clone());
      const B = PARTS.map(() => trim);
      const C = PARTS.map(() => trim);
      const kinds = PARTS.map(() => 0);
      const levels = PARTS.map(() => 0);
      const keep = PARTS.map(() => 0);
      // Les yeux : on garde le dessin de leur image (l'iris, la pupille) sur un blanc d'œil assombri, comme au fond d'une
      // orbite : trop clair, il donnait à tous un regard fixe.
      A[PART.eye] = new Color(0.34, 0.29, 0.26);
      keep[PART.eye] = 0.5;
      // La peau, à la couleur du joueur.
      for (const p of [PART.head, PART.body, PART.arm, PART.leg, PART.nails]) {
        A[p] = skin;
        keep[p] = SKIN_KEEP;
      }
      // Pour un gardien, les bras deviennent des manches longues, et les mains des gants.
      const pattern = colors.gloves ? 0 : (colors.pattern ?? 0) % PATTERNS;
      // Le haut des bras, sous les manches, prend leur couleur.
      C[PART.arm] = pattern === 5 ? trim : shirt;
      kinds[PART.arm] = 12;
      levels[PART.arm] = sleeve;
      if (colors.gloves) {
        const gloves = new Color(colors.gloves);
        B[PART.arm] = gloves;
        C[PART.arm] = shirt;
        kinds[PART.arm] = 10;
        levels[PART.arm] = wrist;
        A[PART.nails] = gloves;
        keep[PART.nails] = 0;
      } else if (colors.sleeves) {
        // Des manches longues sous le maillot : le bras est couvert jusqu'au poignet, la main reste nue.
        B[PART.arm] = skin;
        C[PART.arm] = pattern === 5 ? trim : shirt;
        kinds[PART.arm] = 10;
        levels[PART.arm] = wrist;
      }
      const hair = new Color(colors.hair);
      A[PART.hair] = hair.clone().multiplyScalar(HAIR_GAIN);
      A[PART.brows] = hair;
      // La coupe et la barbe : sous des cheveux courts ou rasés, le cuir chevelu tire vers leur couleur.
      const cut = CUT[(colors.cut ?? 0) % CUTS];
      B[PART.head] = hair;
      kinds[PART.head] = 13;
      levels[PART.head] = cut.scalp;
      const shave = paintBeard ? 0 : BEARD[(colors.beard ?? 0) % BEARDS];
      const beard = paintBeard ? BEARD_PAINT[(colors.beard ?? 0) % BEARDS] : 0;
      // Le maillot et son motif ; le short, uni ; les chaussettes et leur revers, peints sur les jambes.
      A[PART.shirt] = shirt;
      kinds[PART.shirt] = pattern;
      if (collar > 0) {
        A[PART.body] = shirt;
        kinds[PART.body] = pattern;
      }
      const shorts = new Color(colors.shorts);
      A[PART.shorts] = shorts;
      B[PART.leg] = new Color(colors.socks);
      kinds[PART.leg] = 11;
      levels[PART.leg] = sockTop;
      A[PART.boots] = new Color(colors.boots ?? BOOTS);
      keep[PART.boots] = 0.1;
      // Les traits du visage, la musculature, le bandeau et le brassard.
      const f = colors.face ?? { wide: 0, long: 0, jaw: 0 };
      const face = new Vector3(f.wide * FACE.wide, f.long * FACE.long, f.jaw * FACE.jaw);
      const faceMore = new Vector4(f.nose ?? 0, f.noseLong ?? 0, f.chin ?? 0, f.cheek ?? 0);
      const faceMore2 = new Vector2(f.lips ?? 0, f.ears ?? 0);
      const muscle = colors.bulk ?? 0;
      const bulk = (muscle > 0 ? muscle * BULK.more : muscle * BULK.less) / unit;
      const band = new Color(colors.band ?? '#ffffff');
      const armband = new Color(colors.armband ?? '#ffffff');
      const made = new MeshStandardMaterial({ map: sheet?.map ?? null, normalMap: sheet?.normalMap ?? null, roughness: 1, metalness: 0, side: DoubleSide });
      if (sheet) made.normalScale.copy(sheet.normalScale);
      made.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, {
          partA: { value: A }, partB: { value: B }, partC: { value: C }, partMean: { value: means }, partKind: { value: kinds }, partY: { value: levels },
          partRough: { value: rough }, partLum: { value: lums }, partKeep: { value: keep },
          sockTop: { value: sockTop }, sockPuff: { value: 0.004 / unit }, kitShorts: { value: shorts }, kitHem: { value: hem },
          kitShave: { value: shave }, kitBeard: { value: beard }, kitPores: { value: paintBeard ? PORES : 0 }, kitNose: { value: nose }, kitFace: { value: facePoints },
          hairCenter: { value: skull }, hairSize: { value: cut.size },
          hairShape: { value: ownHair ? new Vector3(1, 1, 1) : new Vector3(...cut.shape) }, skullRest: { value: skullRest }, restFrame: { value: frame },
          faceCenter: { value: new Vector3(0, EYES, 0) }, faceShape: { value: face }, bulk: { value: bulk },
          faceTraits: { value: faceTraits ? 1 : 0 }, faceMore: { value: faceMore }, faceMore2: { value: faceMore2 },
          kitBandOn: { value: colors.band ? 1 : 0 }, kitBand: { value: band },
          kitArmOn: { value: colors.armband ? 1 : 0 }, kitArm: { value: armband }, kitLeft: { value: left },
          kitArmAt: { value: new Vector2(sleeve - ARMBAND.from, sleeve - ARMBAND.to) },
          kitCollar: { value: collar }, kitSkin: { value: skin },
        });
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nattribute float part;\nattribute vec3 rest;\nvarying float vPart;\nvarying vec3 vRest;\nuniform float sockTop;\nuniform float sockPuff;\nuniform vec3 hairCenter;\nuniform float hairSize;' +
              '\nuniform vec3 hairShape;\nuniform vec3 skullRest;\nuniform mat3 restFrame;\nuniform vec3 faceCenter;\nuniform vec3 faceShape;\nuniform float bulk;' +
              '\nuniform float faceTraits;\nuniform vec4 faceMore;\nuniform vec2 faceMore2;\nuniform vec3 kitNose;\nuniform vec4 kitFace;',
          )
          .replace('#include <begin_vertex>', KIT_VERTEX);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${KIT_HEAD}`)
          .replace('#include <map_fragment>', KIT_MAP)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = partRough[ int( vPart + 0.5 ) ];')
          .replace('#include <normal_fragment_maps>', 'if ( kitCloth < 0.5 ) {\n#include <normal_fragment_maps>\n}');
      };
      made.customProgramCacheKey = () => 'joueur-d-un-seul-tenant';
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
  // numéro, 30 cm) et la poitrine (le numéro, 11 cm, le joueur seulement). Sa texture a deux moitiés : le dos à gauche, la
  // poitrine à droite. Pour le joueur, il est dessiné debout dans le monde, puis ramené dans le repère de l'os ; pour
  // le mannequin, directement dans l'unité de ses os (des centimètres).
  const chestBone = gltf.scene.getObjectByName(kind.bones.chest);
  if (!chestBone) throw new Error(`Os « ${kind.bones.chest} » absent du modèle`);
  gltf.scene.updateMatrixWorld(true);
  let flockGeo: BufferGeometry;
  if (back) {
    flockGeo = flocking([{ size: 0.3, at: back, behind: true, u0: 0 }, ...(front ? [{ size: 0.11, at: front, behind: false, u0: 0.5 }] : [])]);
    flockGeo.applyMatrix4(chestBone.matrixWorld.clone().invert());
  } else flockGeo = flocking([{ size: 30, at: new Vector3(0, 4, -13.2), behind: true, u0: 0 }]);
  trash.push(flockGeo);

  const create = (): Body => {
    const group = cloneSkinned(gltf.scene);
    group.updateMatrixWorld(true);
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
    if (dark && high && body.geometry === high) {
      const shadow = new SkinnedMesh(dark, shade);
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
    // Les poses des bras : écartés à l'horizontale (fête, plongeon) ou levés (gardien). Pour le joueur, on part du bras
    // au repos vu du monde (sa direction, de l'épaule au coude) et on calcule la rotation qui le tourne vers la direction
    // voulue, l'avant-bras restant dans le prolongement ; ses os n'ont pas leurs axes alignés sur ceux du monde.
    const worldQ = (o: Object3D): Quaternion => o.getWorldQuaternion(new Quaternion());
    const aim = (i: number, to: Vector3): Quaternion => {
      if (kind.dress === 'paint') return to.y > 0.5 ? ARM_UP[i] : rest[i];
      if (i % 2 === 1) return rest[i];
      const now = arms[i + 1].getWorldPosition(new Vector3()).sub(arms[i].getWorldPosition(new Vector3())).normalize();
      const side = Math.sign(now.x) || 1;
      const turn = new Quaternion().setFromUnitVectors(now, new Vector3(to.x * side, to.y, to.z).normalize());
      const parent = arms[i].parent ? worldQ(arms[i].parent).invert() : new Quaternion();
      return parent.multiply(turn).multiply(worldQ(arms[i]));
    };
    const spreadPose = arms.map((_, i) => aim(i, new Vector3(1, 0, 0)));
    const reachPose = arms.map((_, i) => aim(i, new Vector3(0.25, 1, 0)));
    const leg = bone(B.leg);
    const knee = bone(B.knee);
    const neck = bone(B.neck);
    const head = bone(B.head);
    // Les axes autour desquels tournent les gestes faits à la main (la jambe qui frappe, la tête qui se tourne) : ceux du
    // monde, le joueur debout au repos, vus de chaque os ; le mannequin a ses os alignés sur eux.
    const axis = (b: Object3D, a: Vector3): Vector3 => (kind.dress === 'paint' ? a : a.clone().applyQuaternion(worldQ(b).invert()).normalize());
    const legX = axis(leg, AXIS_X);
    const kneeX = axis(knee, AXIS_X);
    const neckY = axis(neck, AXIS_Y);
    const headY = axis(head, AXIS_Y);
    const straight = kind.dress === 'paint' ? new Quaternion() : knee.quaternion.clone();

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
    const mix = newMix();
    // Les os qu'on bouge par-dessus le mouvement : leur pose propre (celle du mouvement), et celle qu'on y a écrite.
    const extras = [...arms, leg, knee, neck, head];
    const clean = extras.map((b) => b.quaternion.clone());
    const written = extras.map((b) => b.quaternion.clone());
    const idle = play(clips.idle);
    // Les allures : chacune avec son mouvement, calé sur le cycle commun.
    const legs = LEG_PARTS.flatMap((part) => {
      const leg = gaits[part.key];
      return leg ? [{ ...part, leg, action: play(leg.clip) }] : [];
    });
    // L'attente captée : prêt à jouer pour un joueur de champ, sur ses appuis pour le gardien.
    const ready = moves.get('attente');
    const guard = moves.get('gardien');
    const restField = ready ? play(ready.clip) : null;
    const restKeeper = guard ? play(guard.clip) : null;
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
    // La taille du joueur, rapportée à celle du modèle : ses pas s'allongent d'autant.
    let tall = 1;

    return {
      group,
      detail: (near) => {
        if (low && high && body.geometry !== (near ? high : low)) body.geometry = near ? high : low;
      },
      build: (height, wide) => {
        tall = height;
        group.scale.set(wide, height, wide);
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
      freeze: () => {
        stride = 0;
        for (const a of [idle, restField, restKeeper, ...legs.map((l) => l.action)]) if (a) a.time = 0;
      },
      stride: () => stride,
      hands: (out) => {
        // Les deux mains, là où le mouvement vient de les mettre : on recalcule leur place sans attendre le dessin.
        const l = group.getObjectByName(B.handL);
        const r = group.getObjectByName(B.handR);
        if (!l || !r) return group.getWorldPosition(out);
        group.updateWorldMatrix(true, true);
        return l.getWorldPosition(out).add(r.getWorldPosition(handTmp)).multiplyScalar(0.5);
      },
      animate: (step, speed, pose) => {
        // À l'arrêt il respire, puis il marche, trotte, court, sprinte ; face au jeu, il recule ou fait des pas de
        // côté : les mouvements se fondent selon sa vitesse et la direction où il va (voir gait.ts).
        gaitMix(speed, pose.dir ?? 0, pose.keeper ? keeperSet : fieldSet, mix, pose.size ?? 1);
        const still = mix.still;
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
        if (restField && restKeeper && pose.plain) {
          idle.setEffectiveWeight(still * left);
          restField.setEffectiveWeight(0);
          restKeeper.setEffectiveWeight(0);
        } else if (restField && restKeeper) {
          idle.setEffectiveWeight(0);
          restField.setEffectiveWeight(pose.keeper ? 0 : still * left);
          restKeeper.setEffectiveWeight(pose.keeper ? still * left : 0);
          restField.time = (restField.time + step) % restField.getClip().duration;
          restKeeper.time = (restKeeper.time + step) % restKeeper.getClip().duration;
        } else idle.setEffectiveWeight(still * left);
        // Le cycle des jambes avance de la distance parcourue : un joueur qui ralentit raccourcit ses pas au lieu de
        // patiner. Chaque allure y est calée sur le même repère : le pied gauche sous la hanche à la moitié du cycle.
        stride = (((stride + strideStep(mix, step * speed, tall)) % 1) + 1) % 1;
        for (const l of legs) {
          // Le gardien a ses propres petits pas ; un joueur de champ ne les fait jamais.
          const mine = l.keeper ? !!pose.keeper : !(pose.keeper && l.twin && gaits[l.twin]);
          const w = mine ? mix[l.part] : 0;
          l.action.setEffectiveWeight(w * left);
          l.action.time = ((((stride + l.leg.mid - 0.5) % 1) + 1) % 1) * l.leg.duration;
        }
        if (act && current) {
          const a = current.action;
          const d = a.getClip().duration;
          a.time = act.loop ? ((act.t % d) + d) % d : Math.max(0, Math.min(d, act.t));
          a.setEffectiveWeight(aw);
          current.loop = !!act.loop;
          current.t = act.t;
          current.w = aw;
        }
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
          leg.quaternion.multiply(q.setFromAxisAngle(legX, -1.25 * kick));
          knee.quaternion.slerp(straight, kick * 0.8);
        } else if (kick < -0.01) {
          // L'armé : la cuisse part en arrière, le genou plié.
          leg.quaternion.multiply(q.setFromAxisAngle(legX, 0.75 * swing));
          knee.quaternion.multiply(q.setFromAxisAngle(kneeX, 1.2 * swing));
        }
        // La tête suit le ballon, le cou l'accompagne.
        const look = Math.max(-1.1, Math.min(1.1, pose.look ?? 0));
        if (Math.abs(look) > 0.02) {
          neck.quaternion.multiply(q.setFromAxisAngle(neckY, look * 0.35));
          head.quaternion.multiply(q.setFromAxisAngle(headY, look * 0.45));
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
