// Prépare pour le jeu un joueur fabriqué avec MakeHuman (tools/makehuman/fabriquer.py, ressources CC0) : il le rend
// semblable au joueur du jeu (public/models/athlete.glb, voir tools/joueur.ts), que la vue 3D sait habiller et animer.
//
//   npx tsx tools/makehuman/preparer.ts modeles-bruts/makehuman/joueur-1.glb public/models/makehuman-1.glb
//
// Ce qu'il fait :
// - il découpe le corps en parties aux noms de celles du joueur du jeu (Head, Body, Arm, Leg, Shirt, Shorts, Boots), selon
//   l'os qui porte chaque triangle et sa place sur le joueur debout, bras en croix, ramené à 1,80 m : la tête, le cou,
//   les bras au-delà de la manche, le torse et le haut des bras (le maillot), le bassin (le short), les jambes ; les yeux
//   font la partie Eye, les cheveux la partie Hair et les sourcils la partie Brows (de la couleur des cheveux) ; les
//   chaussures font la partie Boots, sauf leur bout de chaussette, rangé avec les jambes (le jeu y peint les chaussettes) ;
// - le maillot, le short et les chaussettes reçoivent un tissu neutre au lieu de la peau : le jeu tire de l'image d'une
//   partie le modelé de sa couleur, et la peau du torse se verrait à travers le maillot ;
// - il regroupe les images en une seule (peau, tissu, chaussures, cheveux, sourcils, yeux) et donne à chaque partie sa
//   couleur moyenne, dont le jeu part pour la reteinter ;
// - il réduit le squelette aux dix-sept os que le jeu anime, renommés comme les siens (voir tools/joueur.ts) ;
// - il écrit dans le fichier d'où vient le joueur, sa licence (CC0), et le fichier de ses mouvements (transposés sur son
//   squelette par « npm run mouvements -- --cible … --sortie … »).

import { existsSync, statSync } from 'node:fs';
import { NodeIO, type Document, type Node as GNode, type Primitive, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import { Matrix4, Vector3 } from 'three';
import sharp, { type OverlayOptions } from 'sharp';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { MIXAMO_NAMES } from '../../src/ui/retarget';

const [SOURCE, OUT, MOVES = 'mouvements-makehuman.json'] = process.argv.slice(2);
if (!SOURCE || !OUT) {
  console.error('Usage : npx tsx tools/makehuman/preparer.ts <joueur MakeHuman .glb> <sortie .glb> [fichier des mouvements]');
  process.exit(1);
}
if (!existsSync(SOURCE)) {
  console.error(`Fichier absent : ${SOURCE}`);
  process.exit(1);
}

/** La taille du joueur du jeu (voir playerModel.ts) : les seuils ci-dessous sont pris sur un joueur de cette taille. */
const HEIGHT = 1.8;
/** Où finit la manche (distance au milieu du corps, bras en croix), où commence le short, où finit la jambe du short. */
const SLEEVE = 0.4;
const WAIST = 0.97;
const HEM = 0.7;
/** Au-dessus de cette hauteur, le maillage des chaussures est une chaussette. */
const ANKLE = 0.13;
/** Les chaussures du pack sont finement détaillées : on n'en garde que cette part des triangles (écart d'au plus 2 mm). */
const BOOTS_KEEP = 0.25;

/** Les os du jeu, et leur nom dans le squelette « mixamo » de MakeHuman. */
const BONES: Record<string, string> = Object.fromEntries(Object.entries(MIXAMO_NAMES).map(([game, mixamo]) => [mixamo.replace(/^mixamorig/, 'mixamorig:'), game]));
const HEADISH = new Set(['mixamorig:Head', 'mixamorig:HeadTop_End', 'mixamorig:LeftEye', 'mixamorig:RightEye']);

/** L'image commune : la place de chaque image d'origine (pixels), et sa rugosité dans le jeu. */
const ATLAS_W = 2048;
const ATLAS_H = 1024;
const PAD = 8;
const TILES = {
  skin: { x: 0, y: 0, size: 1024 },
  hair: { x: 1024, y: 0, size: 512 },
  brows: { x: 1536, y: 0, size: 256 },
  eye: { x: 1792, y: 0, size: 256 },
  cloth: { x: 1024, y: 512, size: 512 },
  boots: { x: 1536, y: 512, size: 512 },
} as const;
type TileName = keyof typeof TILES;
const ROUGH: Record<string, number> = { Head: 0.62, Body: 0.62, Arm: 0.62, Leg: 0.62, Shirt: 0.85, Shorts: 0.85, Boots: 0.5, Eye: 0.25, Hair: 0.55, Brows: 0.6 };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc: Document = await io.read(SOURCE);
const root = doc.getRoot();
for (const a of root.listAnimations()) a.dispose();
const skin = root.listSkins()[0];
const joints = skin.listJoints();

// ---------- Les maillages, et ce qu'ils sont ----------
type Source = 'body' | 'eye' | 'brows' | 'hair' | 'shoes';
const holders = root.listNodes().filter((n) => n.getMesh());
const sourceOf = (name: string): Source =>
  /eyebrow/i.test(name) ? 'brows' : /low-poly|high-poly/i.test(name) ? 'eye' : /shoes/i.test(name) ? 'shoes' : /male|female|proxy|generic|muscle/i.test(name) ? 'body' : 'hair';
const meshes = holders.map((node) => ({ node, source: sourceOf(node.getName()), prim: node.getMesh()!.listPrimitives()[0], world: new Matrix4().fromArray(node.getWorldMatrix()) }));
const body = meshes.find((m) => m.source === 'body');
if (!body) throw new Error('Pas de corps dans le fichier');

// ---------- La place de chaque point, sur un joueur ramené à 1,80 m ----------
const v = new Vector3();
const dominant = (prim: Primitive, i: number): string => {
  const j4 = prim.getAttribute('JOINTS_0')!.getElement(i, [0, 0, 0, 0]);
  const w4 = prim.getAttribute('WEIGHTS_0')!.getElement(i, [0, 0, 0, 0]);
  let best = 0;
  for (let k = 1; k < 4; k++) if (w4[k] > w4[best]) best = k;
  return joints[j4[best]].getName();
};
let floor = Infinity;
let top = -Infinity;
for (const m of meshes) {
  const pos = m.prim.getAttribute('POSITION')!;
  for (let i = 0; i < pos.getCount(); i++) {
    v.fromArray(pos.getElement(i, [0, 0, 0])).applyMatrix4(m.world);
    floor = Math.min(floor, v.y);
    if (m.source === 'body' && HEADISH.has(dominant(m.prim, i))) top = Math.max(top, v.y);
  }
}
const scale = HEIGHT / (top - floor);
const placeOf = (m: (typeof meshes)[number], i: number, out: Vector3): Vector3 => {
  out.fromArray(m.prim.getAttribute('POSITION')!.getElement(i, [0, 0, 0])).applyMatrix4(m.world);
  return out.set(out.x * scale, (out.y - floor) * scale, out.z * scale);
};
console.log(`Joueur de ${(top - floor).toFixed(3)} m dans le fichier, ramené à ${HEIGHT} m pour le découpage`);
// Le col du maillot : à la base du cou (l'os du cou), un centimètre plus bas. Le jeu le trace au point près sur la partie
// Body, qui prend pour cela le haut de la poitrine autour du cou (voir `kitCollar` dans src/ui/playerModel.ts).
const neck = joints.find((j) => j.getName() === 'mixamorig:Neck');
if (!neck) throw new Error('Pas d’os du cou');
const COLLAR = (new Matrix4().fromArray(neck.getWorldMatrix()).elements[13] - floor) * scale - 0.01;
console.log(`Col à ${COLLAR.toFixed(3)} m`);

// ---------- Le découpage en parties ----------
interface Piece {
  part: string;
  tile: TileName;
  m: (typeof meshes)[number];
  tris: number[];
}
const pieces = new Map<string, Piece>();
const add = (part: string, tile: TileName, m: (typeof meshes)[number], a: number, b: number, c: number): void => {
  const key = `${part}/${tile}/${m.node.getName()}`;
  let p = pieces.get(key);
  if (!p) pieces.set(key, (p = { part, tile, m, tris: [] }));
  p.tris.push(a, b, c);
};
const ca = new Vector3();
const cb = new Vector3();
const cc = new Vector3();
for (const m of meshes) {
  const idx = m.prim.getIndices()!;
  for (let t = 0; t < idx.getCount(); t += 3) {
    const [a, b, c] = [idx.getScalar(t), idx.getScalar(t + 1), idx.getScalar(t + 2)];
    const mid = placeOf(m, a, ca).add(placeOf(m, b, cb)).add(placeOf(m, c, cc)).divideScalar(3);
    if (m.source === 'eye') add('Eye', 'eye', m, a, b, c);
    else if (m.source === 'hair') add('Hair', 'hair', m, a, b, c);
    else if (m.source === 'brows') add('Brows', 'brows', m, a, b, c);
    else if (m.source === 'shoes') {
      if (mid.y < ANKLE) add('Boots', 'boots', m, a, b, c);
      else add('Leg', 'cloth', m, a, b, c);
    } else {
      const bones = [dominant(m.prim, a), dominant(m.prim, b), dominant(m.prim, c)];
      const head = bones.filter((n) => HEADISH.has(n)).length >= 2;
      const neck = bones.filter((n) => n === 'mixamorig:Neck').length >= 2;
      if (head) add('Head', 'skin', m, a, b, c);
      else if (neck || (mid.y > COLLAR - 0.09 && Math.abs(mid.x) < 0.2)) add('Body', 'skin', m, a, b, c);
      else if (Math.abs(mid.x) > SLEEVE) add('Arm', 'skin', m, a, b, c);
      else if (mid.y >= WAIST) add('Shirt', 'cloth', m, a, b, c);
      else if (mid.y >= HEM) add('Shorts', 'cloth', m, a, b, c);
      else add('Leg', 'skin', m, a, b, c);
    }
  }
}

// ---------- L'image commune ----------
const inner = (size: number): number => size - 2 * PAD;
const imageOf = (m: (typeof meshes)[number]): Uint8Array | null => m.prim.getMaterial()?.getBaseColorTexture()?.getImage() ?? null;
const sourceImage: Record<TileName, Uint8Array | null> = {
  skin: imageOf(body),
  hair: imageOf(meshes.find((m) => m.source === 'hair') ?? body),
  brows: imageOf(meshes.find((m) => m.source === 'brows') ?? body),
  eye: imageOf(meshes.find((m) => m.source === 'eye') ?? body),
  boots: imageOf(meshes.find((m) => m.source === 'shoes') ?? body),
  cloth: null,
};
// Le relief et les ombres de la peau, calculés par Blender à côté du joueur brut (voir fabriquer.py, `bake_skin`) : les
// ombres assombrissent la couleur de la peau (jusqu'à `SHADOWS` de leur force), le relief remplit la case de la peau dans
// l'image de relief. Sans eux (un joueur fabriqué avant), la peau reste lisse.
const RAW = SOURCE.replace(/\.glb$/i, '');
const RELIEF = existsSync(`${RAW}-relief.png`) ? `${RAW}-relief.png` : null;
const SHADOWS_FILE = existsSync(`${RAW}-ombres.png`) ? `${RAW}-ombres.png` : null;
/**
 * Les ombres, creusées : elles sont faibles (95 % de la tête reste au-dessus de 0,91), une ombre de 0,9 en vaut donc
 * 0,7 ; jamais en dessous de `SHADOW_FLOOR` (les narines et le creux des oreilles ne deviennent pas noirs).
 */
const SHADOWS = 3;
const SHADOW_FLOOR = 0.35;
/** La force du relief de la peau (celui de Blender, adouci par la version allégée du corps, paraît trop plat). */
const RELIEF_SCALE = 2.5;
const tileImage = async (name: TileName): Promise<Buffer> => {
  const { size } = TILES[name];
  const img = sourceImage[name];
  const alpha = name === 'hair' || name === 'brows';
  // Le tissu : un gris clair au grain fin (le jeu le teint, et n'en garde que le modelé).
  let base = img
    ? sharp(img).resize(inner(size), inner(size), { fit: 'fill' })
    : sharp({ create: { width: inner(size), height: inner(size), channels: 3, background: { r: 200, g: 200, b: 200 }, noise: { type: 'gaussian', mean: 200, sigma: 7 } } });
  if (name === 'skin' && SHADOWS_FILE) {
    const deep = await sharp(SHADOWS_FILE).resize(inner(size), inner(size), { fit: 'fill' }).removeAlpha().linear(SHADOWS, 255 * (1 - SHADOWS)).png().toBuffer();
    const shade = await sharp(deep).linear(1 - SHADOW_FLOOR, 255 * SHADOW_FLOOR).png().toBuffer();
    base = sharp(await base.removeAlpha().composite([{ input: shade, blend: 'multiply' }]).png().toBuffer());
  }
  const out = alpha ? base.ensureAlpha() : base.removeAlpha().ensureAlpha(1);
  return out.extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer();
};
const tiles = new Map<TileName, Buffer>();
for (const name of Object.keys(TILES) as TileName[]) tiles.set(name, await tileImage(name));
const overlays: OverlayOptions[] = (Object.keys(TILES) as TileName[]).map((name) => ({ input: tiles.get(name)!, left: TILES[name].x, top: TILES[name].y }));
const colorImage = await sharp({ create: { width: ATLAS_W, height: ATLAS_H, channels: 4, background: { r: 200, g: 200, b: 200, alpha: 1 } } })
  .composite(overlays)
  .webp({ quality: 84, alphaQuality: 90 })
  .toBuffer();
// Le relief : celui de la peau dans sa case, plat ailleurs. Sans lui, une image unie, minuscule (le jeu en attend une).
const flat = { r: 128, g: 128, b: 255 };
const normalImage = RELIEF
  ? await sharp({ create: { width: ATLAS_W, height: ATLAS_H, channels: 3, background: flat } })
      .composite([{
        input: await sharp(RELIEF).resize(inner(TILES.skin.size), inner(TILES.skin.size), { fit: 'fill' }).removeAlpha()
          .extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer(),
        left: TILES.skin.x,
        top: TILES.skin.y,
      }])
      .webp({ quality: 88 })
      .toBuffer()
  : await sharp({ create: { width: 16, height: 8, channels: 3, background: flat } }).webp({ quality: 90 }).toBuffer();
doc.createExtension(EXTTextureWebP).setRequired(true);
const colorTex: Texture = doc.createTexture('couleurs').setImage(colorImage).setMimeType('image/webp');
const normalTex: Texture = doc.createTexture('relief').setImage(normalImage).setMimeType('image/webp');

// ---------- Les parties : leurs points (coordonnées de texture ramenées à leur case), leur matière ----------
/** La couleur d'une image aux coordonnées de texture des points d'une partie, en lumière linéaire. */
const sampled = new Map<TileName, { data: Buffer; w: number; h: number; ch: number }>();
const sampler = async (name: TileName) => {
  let s = sampled.get(name);
  if (!s) {
    const { data, info } = await sharp(tiles.get(name)!).resize(128, 128, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    sampled.set(name, (s = { data, w: info.width, h: info.height, ch: info.channels }));
  }
  return s;
};
const lin = (c: number): number => ((c / 255 + 0.055) / 1.055) ** 2.4;
const sums = new Map<string, { s: number[]; n: number }>();
const mats = new Map<string, ReturnType<Document['createMaterial']>>();
const mesh = doc.createMesh('Joueur');
await MeshoptSimplifier.ready;
for (const piece of pieces.values()) {
  const { part, tile, m } = piece;
  let tris = piece.tris;
  if (part === 'Boots') {
    // Les chaussures allégées : meshoptimizer garde leur forme, à deux millimètres près.
    const pos = m.prim.getAttribute('POSITION')!;
    const flat = new Float32Array(pos.getCount() * 3);
    for (let i = 0; i < pos.getCount(); i++) flat.set(pos.getElement(i, [0, 0, 0]), i * 3);
    const target = Math.floor((tris.length * BOOTS_KEEP) / 3) * 3;
    const [kept] = MeshoptSimplifier.simplify(new Uint32Array(tris), flat, 3, target, 0.002 / scale, ['LockBorder']);
    piece.tris = tris = Array.from(kept);
  }
  const used = [...new Set(tris)];
  const at = new Map(used.map((old, i) => [old, i]));
  const src = m.prim;
  const out = doc.createPrimitive();
  for (const sem of ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0']) {
    const a = src.getAttribute(sem);
    if (!a) continue;
    const n = a.getElementSize();
    const proto = a.getArray()!;
    const len = used.length * n;
    const arr = proto instanceof Uint8Array ? new Uint8Array(len) : proto instanceof Uint16Array ? new Uint16Array(len) : new Float32Array(len);
    const el: number[] = [];
    used.forEach((old, i) => {
      a.getElement(old, el);
      // Les points du maillage sont posés dans le repère de leur nœud : ramenés à celui du joueur.
      if (sem === 'POSITION') v.fromArray(el).applyMatrix4(m.world).toArray(el);
      for (let k = 0; k < n; k++) arr[i * n + k] = el[k];
    });
    out.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(arr).setNormalized(a.getNormalized()));
  }
  const uv = src.getAttribute('TEXCOORD_0');
  const uvs = new Float32Array(used.length * 2);
  const { x, y, size } = TILES[tile];
  const smp = await sampler(tile);
  const sum = sums.get(part) ?? { s: [0, 0, 0], n: 0 };
  used.forEach((old, i) => {
    const e = uv ? uv.getElement(old, [0, 0]) : [0.5, 0.5];
    const u = Math.min(1, Math.max(0, e[0]));
    const w = Math.min(1, Math.max(0, e[1]));
    uvs[i * 2] = (x + PAD + u * inner(size)) / ATLAS_W;
    uvs[i * 2 + 1] = (y + PAD + w * inner(size)) / ATLAS_H;
    // La couleur sous ce point (les mèches découpées ne comptent pas).
    const px = Math.min(smp.w - 1, Math.floor(((PAD + u * inner(size)) / size) * smp.w));
    const py = Math.min(smp.h - 1, Math.floor(((PAD + w * inner(size)) / size) * smp.h));
    const o = (py * smp.w + px) * smp.ch;
    if (smp.data[o + 3] < 128) return;
    for (let c = 0; c < 3; c++) sum.s[c] += lin(smp.data[o + c]);
    sum.n++;
  });
  sums.set(part, sum);
  out.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uvs));
  const idx = new Uint16Array(tris.map((t) => at.get(t)!));
  out.setIndices(doc.createAccessor().setType('SCALAR').setArray(idx));
  let mat = mats.get(part);
  if (!mat) {
    mat = doc.createMaterial(part).setBaseColorTexture(colorTex).setNormalTexture(normalTex).setNormalScale(RELIEF ? RELIEF_SCALE : 1).setRoughnessFactor(ROUGH[part] ?? 0.6).setMetallicFactor(0);
    if (part === 'Hair' || part === 'Brows') mat.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true);
    mats.set(part, mat);
  }
  out.setMaterial(mat);
  mesh.addPrimitive(out);
}
for (const [part, mat] of mats) {
  const s = sums.get(part)!;
  mat.setExtras({ mean: s.s.map((c) => Math.round((c / Math.max(1, s.n)) * 10000) / 10000) });
}
// Les maillages d'origine s'en vont : un seul maillage, une primitive par partie et par image.
const holder = doc.createNode('Corps').setMesh(mesh).setSkin(skin);
for (const m of meshes) {
  m.node.setMesh(null);
  m.node.setSkin(null);
}

// ---------- Le squelette réduit aux os du jeu (comme tools/joueur.ts) ----------
let renamed = 0;
for (const node of root.listNodes()) {
  const to = BONES[node.getName()];
  if (to) {
    node.setName(to);
    renamed++;
  }
}
if (renamed !== Object.keys(BONES).length) throw new Error(`Os renommés : ${renamed} sur ${Object.keys(BONES).length}`);
const main = new Set(Object.keys(MIXAMO_NAMES));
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
const prims = mesh.listPrimitives();
const usedJoints = new Set<GNode>();
for (const p of prims) {
  const J = p.getAttribute('JOINTS_0')!;
  const W = p.getAttribute('WEIGHTS_0')!;
  for (let i = 0; i < J.getCount(); i++) {
    const j4 = J.getElement(i, [0, 0, 0, 0]);
    const w4 = W.getElement(i, [0, 0, 0, 0]);
    for (let k = 0; k < 4; k++) if (w4[k] > 0) usedJoints.add(joints[j4[k]]);
  }
}
let rest: Matrix4 | null = null;
let worst = 0;
for (const j of usedJoints) {
  const here = worldOf.get(j)!.clone().multiply(bindOf.get(j)!);
  rest ??= here;
  const gaps = here.elements.map((x, k) => Math.abs(x - rest!.elements[k]));
  const move = Math.max(...gaps.slice(12, 15));
  worst = Math.max(worst, move, Math.max(...gaps.slice(0, 12)));
}
if (!rest) throw new Error('Aucun os ne tient de point');
if (worst > 0.003) throw new Error(`Pose de repos incohérente (écart ${worst.toFixed(4)})`);
const keptJoints = joints.filter((j) => main.has(j.getName()));
const slot = new Map<GNode, number>(keptJoints.map((j, i) => [j, i]));
for (const p of prims) {
  const J = p.getAttribute('JOINTS_0')!;
  const W = p.getAttribute('WEIGHTS_0')!;
  const n = J.getCount();
  const outJ = new Uint8Array(n * 4);
  const outW = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const j4 = J.getElement(i, [0, 0, 0, 0]);
    const w4 = W.getElement(i, [0, 0, 0, 0]);
    const sum = new Map<number, number>();
    for (let k = 0; k < 4; k++) {
      if (w4[k] <= 0) continue;
      const c = carrier(joints[j4[k]]);
      if (!c) continue;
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
  p.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(outJ));
  p.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(outW));
}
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
const hips = keptJoints.find((j) => j.getName() === 'Hips')!;
const base = doc.createNode('Joueur');
const scene = root.listScenes()[0];
for (const child of scene.listChildren()) scene.removeChild(child);
scene.addChild(base);
base.addChild(hips);
hips.setMatrix(worldOf.get(hips)!.toArray() as unknown as Parameters<GNode['setMatrix']>[0]);
base.addChild(holder);
const stay = new Set<GNode>([base, holder, ...keptJoints]);
for (const n of root.listNodes()) if (!stay.has(n)) n.dispose();

// ---------- D'où il vient, sa licence, ses mouvements ----------
// Et ce que le jeu doit savoir pour l'habiller : la hauteur du col, une coiffure à lui (les coupes du jeu n'en changent
// pas la forme), une peau sans barbe (le jeu la dessine : voir `kitBeard` dans src/ui/playerModel.ts).
const CREDIT = 'Joueur fabriqué avec MakeHuman (MPFB 2.0.18), ressources « makehuman_system_assets » (CC0)';
root.getAsset().copyright = CREDIT;
root.setExtras({
  title: 'Joueur MakeHuman', license: 'CC0 1.0', source: 'https://static.makehumancommunity.org/mpfb.html', credit: CREDIT, moves: MOVES,
  collar: Math.round(COLLAR * 1000) / 1000, ownHair: true, paintBeard: true,
});

await doc.transform(prune(), dedup());
await io.write(OUT, doc);

let tris = 0;
for (const p of mesh.listPrimitives()) tris += p.getIndices()!.getCount() / 3;
const parts = [...new Set([...pieces.values()].map((p) => p.part))];
console.log(`Parties : ${parts.map((p) => `${p} (${[...pieces.values()].filter((x) => x.part === p).reduce((s, x) => s + x.tris.length / 3, 0)})`).join(', ')}`);
console.log(`${tris} triangles, ${keptJoints.length} os ; image ${(colorImage.length / 1024).toFixed(0)} Ko`);
console.log(`${(statSync(OUT).size / 1024).toFixed(0)} Ko → ${OUT}`);
