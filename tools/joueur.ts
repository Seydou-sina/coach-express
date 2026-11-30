// Le joueur de la vue 3D : il lit le modèle brut (« Man Player » par RiverofCreative, CC BY 4.0, dossier
// « modeles-bruts/man-player », hors du dépôt), l'allège et le range dans public/models/athlete.glb, que le jeu charge.
//
//   npm run joueur
//
// Ce qu'il fait :
// - il retire ce qu'on ne voit jamais (dents, langue, cornée, cils) et les vingt poses fournies avec le modèle ;
// - il regroupe les textures des dix parties restantes en deux images (les couleurs, le relief), et réécrit en
//   conséquence les coordonnées de texture de chaque partie ; les cheveux gardent leur découpe (transparence) ;
// - il donne à chaque partie une matière à son nom (Head, Arm, Shirt…), avec la couleur moyenne de sa texture : le jeu
//   s'en sert pour reteinter la peau, les cheveux et la tenue ;
// - il réduit le squelette aux dix-sept os que le jeu anime (les points des autres os, figés, sont rattachés à l'os
//   principal qui les porte) : une centaine d'os de moins à placer par joueur, pour la même image ;
// - il retire les nœuds vides du modèle brut et range le bassin et les maillages sous une racine unique : une trentaine
//   d'objets par joueur dans la scène, au lieu de quatre-vingts ;
// - il renomme ces dix-sept os comme ceux de l'ancien footballeur (Hips, Spine, Chest, UpperArm_L…) : les
//   mouvements captés se transposent dessus sans rien changer d'autre (voir src/ui/retarget.ts).
// Le modèle brut n'est pas dans le dépôt : seul le résultat l'est.

import { existsSync, statSync } from 'node:fs';
import { NodeIO, type Material, type Node as GNode, type Primitive, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import { Matrix4 } from 'three';
import sharp, { type OverlayOptions, type Sharp } from 'sharp';

const SOURCE = 'modeles-bruts/man-player/man_player.glb';
const OUT = 'public/models/athlete.glb';
const CREDIT = '"Man Player" by RiverofCreative (https://sketchfab.com/3d-models/man-player-4c7133dbb06e4136891d59231372d818), CC BY 4.0';

/** Une case de l'image commune : sa place (pixels), sa taille, et la marge de sécurité autour de son contenu. */
const TILE = 512;
const PAD = 8;
const ATLAS_W = 2048;
const ATLAS_H = 1024;

/**
 * Les parties gardées : la matière d'origine, le nom de la partie dans le jeu, sa case dans l'image commune, sa rugosité.
 * Les yeux et les ongles, petits, se logent dans la moitié haute de la case du torse, dont la peau n'occupe que le bas.
 */
const PARTS: { from: RegExp; name: string; x: number; y: number; size: number; rough: number }[] = [
  { from: /^Std_Skin_Head$/, name: 'Head', x: 0, y: 0, size: TILE, rough: 0.62 },
  { from: /^embed_hair_male$/, name: 'Hair', x: 512, y: 0, size: TILE, rough: 0.55 },
  { from: /^Std_Skin_Arm$/, name: 'Arm', x: 1024, y: 0, size: TILE, rough: 0.62 },
  { from: /^Std_Skin_Leg$/, name: 'Leg', x: 1536, y: 0, size: TILE, rough: 0.62 },
  { from: /^Std_Skin_Body$/, name: 'Body', x: 0, y: 512, size: TILE, rough: 0.62 },
  { from: /^T_shirt$/, name: 'Shirt', x: 512, y: 512, size: TILE, rough: 0.85 },
  { from: /^Classic_Shorts$/, name: 'Shorts', x: 1024, y: 512, size: TILE, rough: 0.85 },
  { from: /^Boots$/, name: 'Boots', x: 1536, y: 512, size: TILE, rough: 0.5 },
  { from: /^Std_Eye_[LR]$/, name: 'Eye', x: 0, y: 512, size: 256, rough: 0.25 },
  { from: /^Std_Nails$/, name: 'Nails', x: 256, y: 512, size: 256, rough: 0.45 },
];

/** Les os principaux : leur nom dans le modèle brut (sans le numéro ajouté par l'export), et leur nom dans le jeu. */
const BONES: Record<string, string> = {
  CC_Base_Hip: 'Hips',
  CC_Base_Waist: 'Spine',
  CC_Base_Spine02: 'Chest',
  CC_Base_NeckTwist01: 'Neck',
  CC_Base_Head: 'Head',
  CC_Base_L_Upperarm: 'UpperArm_L',
  CC_Base_L_Forearm: 'LowerArm_L',
  CC_Base_L_Hand: 'Hand_L',
  CC_Base_R_Upperarm: 'UpperArm_R',
  CC_Base_R_Forearm: 'LowerArm_R',
  CC_Base_R_Hand: 'Hand_R',
  CC_Base_L_Thigh: 'UpperLeg_L',
  CC_Base_L_Calf: 'LowerLeg_L',
  CC_Base_L_Foot: 'Foot_L',
  CC_Base_R_Thigh: 'UpperLeg_R',
  CC_Base_R_Calf: 'LowerLeg_R',
  CC_Base_R_Foot: 'Foot_R',
};

if (!existsSync(SOURCE)) {
  console.error(`Modèle brut absent : ${SOURCE}`);
  process.exit(1);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(SOURCE);
const root = doc.getRoot();

// --- Ce qu'on ne garde pas ---
for (const a of root.listAnimations()) a.dispose();
const kept: { prim: Primitive; part: (typeof PARTS)[number]; mat: Material }[] = [];
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial();
    const part = mat ? PARTS.find((p) => p.from.test(mat.getName())) : undefined;
    if (!mat || !part) {
      mesh.removePrimitive(prim);
      prim.dispose();
      continue;
    }
    kept.push({ prim, part, mat });
  }
  if (mesh.listPrimitives().length === 0) {
    for (const node of mesh.listParents()) if ('setMesh' in node) (node as { setMesh: (m: null) => void }).setMesh(null);
    mesh.dispose();
  }
}

// --- Les deux images communes : les couleurs (avec la découpe des cheveux), et le relief ---
const inner = (size: number): number => size - 2 * PAD;
/** Une texture ramenée à sa case : redimensionnée, puis ses bords prolongés de la marge de sécurité. */
const tile = async (tex: Texture | null, size: number, flat: { r: number; g: number; b: number }, alpha: boolean): Promise<Buffer> => {
  const base = tex?.getImage()
    ? sharp(tex.getImage()!).resize(inner(size), inner(size), { fit: 'fill' })
    : sharp({ create: { width: inner(size), height: inner(size), channels: 4, background: { ...flat, alpha: 1 } } });
  const img = alpha ? base.ensureAlpha() : base.removeAlpha().ensureAlpha(1);
  return img.extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer();
};
const colors: OverlayOptions[] = [];
const normals: OverlayOptions[] = [];
const means = new Map<string, number[]>();
const done = new Set<string>();
for (const { part, mat } of kept) {
  if (done.has(part.name)) continue;
  done.add(part.name);
  const tex = mat.getBaseColorTexture();
  colors.push({ input: await tile(tex, part.size, { r: 200, g: 200, b: 200 }, part.name === 'Hair'), left: part.x, top: part.y });
  normals.push({ input: await tile(mat.getNormalTexture(), part.size, { r: 128, g: 128, b: 255 }, false), left: part.x, top: part.y });
  // La couleur moyenne de la partie, en lumière linéaire (là où elle n'est pas découpée) : le jeu reteinte à partir d'elle.
  if (tex?.getImage()) {
    const { data, info } = await sharp(tex.getImage()!).resize(64, 64, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < data.length; i += info.channels) {
      if (part.name === 'Hair' && data[i + 3] < 128) continue;
      for (let c = 0; c < 3; c++) sum[c] += ((data[i + c] / 255 + 0.055) / 1.055) ** 2.4;
      n++;
    }
    means.set(part.name, sum.map((v) => Math.round((v / Math.max(1, n)) * 10000) / 10000));
  }
}
const blank = (bg: { r: number; g: number; b: number }): Sharp => sharp({ create: { width: ATLAS_W, height: ATLAS_H, channels: 4, background: { ...bg, alpha: 1 } } });
/** Les grandes cases d'abord : les petites (yeux, ongles) se posent ensuite par-dessus la moitié haute de celle du torse. */
const stack = (list: OverlayOptions[]): OverlayOptions[] => {
  const names = [...done];
  const sizeOf = new Map(list.map((o, i) => [o, PARTS.find((p) => p.name === names[i])!.size]));
  return [...list].sort((a, b) => sizeOf.get(b)! - sizeOf.get(a)!);
};
const colorImage = await blank({ r: 200, g: 200, b: 200 }).composite(stack(colors)).webp({ quality: 84, alphaQuality: 90 }).toBuffer();
const normalImage = await blank({ r: 128, g: 128, b: 255 }).composite(stack(normals)).removeAlpha().webp({ quality: 86 }).toBuffer();

doc.createExtension(EXTTextureWebP).setRequired(true);
const colorTex = doc.createTexture('couleurs').setImage(colorImage).setMimeType('image/webp');
const normalTex = doc.createTexture('relief').setImage(normalImage).setMimeType('image/webp');

// --- Une matière par partie, et les coordonnées de texture ramenées à la case de la partie ---
const mats = new Map<string, Material>();
for (const { prim, part } of kept) {
  let mat = mats.get(part.name);
  if (!mat) {
    mat = doc
      .createMaterial(part.name)
      .setBaseColorTexture(colorTex)
      .setNormalTexture(normalTex)
      .setRoughnessFactor(part.rough)
      .setMetallicFactor(0)
      .setExtras({ mean: means.get(part.name) ?? [0.5, 0.5, 0.5] });
    if (part.name === 'Hair') mat.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true);
    mats.set(part.name, mat);
  }
  prim.setMaterial(mat);
  const uv = prim.getAttribute('TEXCOORD_0')!;

  const out = new Float32Array(uv.getCount() * 2);
  const el = [0, 0];
  for (let i = 0; i < uv.getCount(); i++) {
    uv.getElement(i, el);
    const u = Math.min(1, Math.max(0, el[0]));
    const v = Math.min(1, Math.max(0, el[1]));
    out[i * 2] = (part.x + PAD + u * inner(part.size)) / ATLAS_W;
    out[i * 2 + 1] = (part.y + PAD + v * inner(part.size)) / ATLAS_H;
  }

  prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(out));
  for (const name of prim.listSemantics()) {
    if (!['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].includes(name)) prim.setAttribute(name, null);
  }
}

// --- Les os principaux prennent le nom que le jeu leur connaît ---
let renamed = 0;
for (const node of root.listNodes()) {
  const bare = node.getName().replace(/_0*\d+$/, '');
  const to = BONES[bare];
  if (to) {
    node.setName(to);
    renamed++;
  }
}
if (renamed !== Object.keys(BONES).length) throw new Error(`Os renommés : ${renamed} sur ${Object.keys(BONES).length}`);

// --- Le squelette réduit aux os principaux ---
// Le modèle brut a une centaine d'os (doigts, visage, orteils, os de torsion) que le jeu n'anime jamais : chacun reste
// figé par rapport à l'os principal qui le porte. On rattache donc ses points à cet os principal (leurs poids s'ajoutent),
// puis on le retire : l'image est la même, et le jeu n'a plus que dix-sept os à placer par joueur au lieu de cent.
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const main = new Set(Object.values(BONES));
/** L'os principal qui porte un os (lui-même s'il en est un) ; aucun pour ceux d'au-dessus du bassin. */
const carrier = (node: GNode): GNode | null => {
  let n: GNode | null = node;
  while (n && !main.has(n.getName())) n = n.getParentNode();
  return n;
};
const worldOf = new Map<GNode, Matrix4>(joints.map((j) => [j, new Matrix4().fromArray(j.getWorldMatrix())]));
const bindOf = new Map<GNode, Matrix4>();
{
  const inverse = skin.getInverseBindMatrices()!;
  const el: number[] = [];
  joints.forEach((j, i) => bindOf.set(j, new Matrix4().fromArray(inverse.getElement(i, el))));
}
// Les os qui tiennent vraiment des points (les autres n'ont pas de place de repos utilisable dans le fichier : dans ce
// modèle, les cuisses, les jambes et les bras ne tiennent rien eux-mêmes, leurs os de torsion le font à leur place).
const used = new Set<GNode>();
for (const { prim } of kept) {
  const J = prim.getAttribute('JOINTS_0')!;
  const W = prim.getAttribute('WEIGHTS_0')!;
  const j4 = [0, 0, 0, 0];
  const w4 = [0, 0, 0, 0];
  for (let i = 0; i < J.getCount(); i++) {
    J.getElement(i, j4);
    W.getElement(i, w4);
    for (let k = 0; k < 4; k++) if (w4[k] > 0) used.add(joints[j4[k]]);
  }
}
// Un os figé se rattache sans rien déformer si, au repos, tous les os sont bien là où le maillage les attend : la place
// de l'os multipliée par l'inverse de sa place attendue donne alors la même chose pour tous (`rest`).
// On tolère l'arrondi du fichier : trois millimètres de place, un centième d'orientation.
let rest: Matrix4 | null = null;
let worst = 0;
for (const j of used) {
  const here = worldOf.get(j)!.clone().multiply(bindOf.get(j)!);
  rest ??= here;
  const size = Math.hypot(rest.elements[0], rest.elements[1], rest.elements[2]);
  const gaps = here.elements.map((v, k) => Math.abs(v - rest!.elements[k]));
  const turn = Math.max(...gaps.slice(0, 12)) / size;
  const move = Math.max(...gaps.slice(12, 15));
  worst = Math.max(worst, move);
  if (turn > 0.01 || move > 0.003) throw new Error(`Os « ${j.getName()} » : pose de repos incohérente (orientation ${turn.toFixed(4)}, place ${move.toFixed(4)} m)`);
}
if (!rest) throw new Error('Aucun os ne tient de point');
console.log(`Squelette : ${joints.length} os, ${used.size} tiennent des points ; écart de repos le plus grand ${(worst * 1000).toFixed(1)} mm`);
const keptJoints = joints.filter((j) => main.has(j.getName()));
const slot = new Map<GNode, number>(keptJoints.map((j, i) => [j, i]));
let stray = 0;
for (const { prim } of kept) {
  const J = prim.getAttribute('JOINTS_0')!;
  const W = prim.getAttribute('WEIGHTS_0')!;
  const n = J.getCount();
  const outJ = new Uint8Array(n * 4);
  const outW = new Float32Array(n * 4);
  const j4 = [0, 0, 0, 0];
  const w4 = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    J.getElement(i, j4);
    W.getElement(i, w4);
    const sum = new Map<number, number>();
    for (let k = 0; k < 4; k++) {
      if (w4[k] <= 0) continue;
      const c = carrier(joints[j4[k]]);
      if (!c) {
        stray += w4[k];
        continue;
      }
      sum.set(slot.get(c)!, (sum.get(slot.get(c)!) ?? 0) + w4[k]);
    }
    const best = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = best.reduce((s, [, w]) => s + w, 0) || 1;
    best.forEach(([b, w], k) => {
      outJ[i * 4 + k] = b;
      outW[i * 4 + k] = w / total;
    });
    if (best.length === 0) outW[i * 4] = 1;
  }
  prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(outJ));
  prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(outW));
}
if (stray > 0.5) throw new Error(`Des points tiennent à un os d'au-dessus du bassin (poids ${stray.toFixed(1)})`);
// Chaque os principal se range sous l'os principal qui le portait, à la même place ; les autres os s'en vont.
for (const j of keptJoints) {
  const parent = j.getParentNode();
  const c = parent ? carrier(parent) : null;
  if (!c || c === parent) continue;
  const local = worldOf.get(c)!.clone().invert().multiply(worldOf.get(j)!);
  c.addChild(j);
  j.setMatrix(local.toArray() as unknown as Parameters<GNode['setMatrix']>[0]);
}
for (const j of joints) skin.removeJoint(j);
for (const j of keptJoints) skin.addJoint(j);
skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(new Float32Array(keptJoints.flatMap((j) => worldOf.get(j)!.clone().invert().multiply(rest!).elements))));
// Tout le reste s'en va aussi : les nœuds vides du modèle brut (une cinquantaine de nœuds de compensation entre les os,
// sept nœuds empilés au-dessus du bassin), que le jeu replacerait à chaque image pour rien. Le bassin et les maillages
// se rangent directement sous une racine unique, à la même place dans le monde.
const hips = keptJoints.find((j) => j.getName() === 'Hips')!;
const holders = root.listNodes().filter((n) => n.getMesh());
const place = new Map<GNode, Matrix4>([[hips, worldOf.get(hips)!]]);
for (const n of holders) place.set(n, new Matrix4().fromArray(n.getWorldMatrix()));
const base = doc.createNode('Joueur');
const scene = root.listScenes()[0];
for (const child of scene.listChildren()) scene.removeChild(child);
scene.addChild(base);
for (const [node, m] of place) {
  base.addChild(node);
  node.setMatrix(m.toArray() as unknown as Parameters<GNode['setMatrix']>[0]);
}
const stay = new Set<GNode>([base, ...keptJoints, ...holders]);
let gone = 0;
for (const n of root.listNodes()) {
  if (stay.has(n)) continue;
  n.dispose();
  gone++;
}
console.log(`Nœuds : ${stay.size} gardés (une racine, ${keptJoints.length} os, ${holders.length} maillages), ${gone} retirés`);

root.getAsset().copyright = CREDIT;
root.setExtras({ title: 'Man Player', author: 'RiverofCreative', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', source: 'https://sketchfab.com/3d-models/man-player-4c7133dbb06e4136891d59231372d818', credit: CREDIT });

await doc.transform(prune(), dedup());
await io.write(OUT, doc);

let tris = 0;
let verts = 0;
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
  tris += p.getIndices()!.getCount() / 3;
  verts += p.getAttribute('POSITION')!.getCount();
}
console.log(`${[...mats.keys()].join(', ')}`);
console.log(`${tris} triangles, ${verts} points, ${root.listSkins()[0].listJoints().length} os ; couleurs ${(colorImage.length / 1024).toFixed(0)} Ko, relief ${(normalImage.length / 1024).toFixed(0)} Ko`);
console.log(`${(statSync(OUT).size / 1024).toFixed(0)} Ko → ${OUT}`);
