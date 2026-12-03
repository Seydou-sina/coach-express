// Le joueur dessiné d'un seul tenant : ses parties fondues en un seul corps, et sa version allégée.

import { readFileSync } from 'node:fs';
import { Bone, BufferAttribute, Group, MeshStandardMaterial, Skeleton, SkinnedMesh, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { fuse, lighten, PARTS, type PartRange } from './playerModel';

/** Une partie de corps factice : une petite sphère liée au squelette, avec sa matière nommée. */
function part(name: string, skeleton: Skeleton, opts: { uv?: boolean; packed?: boolean } = {}): SkinnedMesh {
  const geo = new SphereGeometry(0.1, 8, 6);
  const n = geo.getAttribute('position').count;
  if (opts.uv === false) geo.deleteAttribute('uv');
  geo.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(n * 4).fill(0), 4));
  // Des poids rangés comme le fait parfois un fichier : en entiers de 0 à 255, à relire entre 0 et 1.
  const weights = opts.packed ? new BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 === 0 ? 255 : 0)), 4, true) : new BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4);
  geo.setAttribute('skinWeight', weights);
  const mesh = new SkinnedMesh(geo, new MeshStandardMaterial({ name }));
  mesh.bind(skeleton);
  return mesh;
}

describe('le joueur d\'un seul tenant', () => {
  it('reconnaît chaque partie du modèle du jeu, qui dit sa couleur moyenne', () => {
    const glb = readFileSync('public/models/athlete.glb');
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { materials: { name: string; extras?: { mean?: number[] } }[]; skins: { joints: number[] }[] };
    // Toutes, sauf les sourcils à part (ceux du joueur MakeHuman) : les siens sont peints sur sa tête.
    expect(json.materials.map((m) => m.name).sort()).toEqual(PARTS.filter((p) => p !== 'Brows').sort());
    for (const m of json.materials) expect(m.extras?.mean).toHaveLength(3);
    // Le squelette est réduit aux os que le jeu anime.
    expect(json.skins).toHaveLength(1);
    expect(json.skins[0].joints).toHaveLength(17);
  });

  it('fond les parties en un seul corps, chaque point gardant le numéro de sa partie', () => {
    const root = new Bone();
    const skeleton = new Skeleton([root]);
    const scene = new Group();
    const holder = new Group();
    scene.add(root, holder);
    const skin = part('Arm', skeleton, { uv: false });
    const shirt = part('Shirt', skeleton, { packed: true });
    holder.add(skin, shirt);
    const n = skin.geometry.getAttribute('position').count;
    const body = fuse(scene, [skin, shirt]);

    // Il ne reste qu'un corps, à la place des parties, sur le même squelette.
    const left: SkinnedMesh[] = [];
    scene.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) left.push(o as SkinnedMesh);
    });
    expect(left).toEqual([body]);
    expect(body.skeleton.bones).toEqual([root]);

    const geo = body.geometry;
    const parts = geo.getAttribute('part');
    expect(parts.count).toBe(2 * n);
    expect(parts.getX(0)).toBe(PARTS.indexOf('Arm'));
    expect(parts.getX(n)).toBe(PARTS.indexOf('Shirt'));
    // La peau n'avait pas de coordonnées de texture : elles valent zéro.
    expect(geo.getAttribute('uv').getX(0)).toBe(0);
    // Les poids rangés en entiers sont relus entre 0 et 1.
    expect(geo.getAttribute('skinWeight').getX(n)).toBeCloseTo(1, 5);
    // Les triangles de la seconde partie pointent vers ses propres points.
    const index = geo.getIndex()!;
    const half = skin.geometry.getIndex()!.count;
    expect(index.count).toBe(2 * half);
    for (let i = half; i < index.count; i++) expect(index.getX(i)).toBeGreaterThanOrEqual(n);
    // Le corps sait où sont les triangles de chaque partie.
    expect(geo.userData.ranges as PartRange[]).toEqual([
      { part: PARTS.indexOf('Arm'), start: 0, count: half },
      { part: PARTS.indexOf('Shirt'), start: half, count: half },
    ]);
  });

  it('refuse une partie inconnue au lieu de mal peindre le joueur', () => {
    const skeleton = new Skeleton([new Bone()]);
    const scene = new Group();
    const odd = part('Inconnue', skeleton);
    scene.add(odd);
    expect(() => fuse(scene, [odd])).toThrow();
  });

  it('allège le corps à 15 % de ses triangles, en partageant ses points', async () => {
    const geo = new SphereGeometry(1, 64, 48);
    const low = await lighten(geo);
    expect(low).not.toBeNull();
    const full = geo.getIndex()!.count / 3;
    const kept = low!.getIndex()!.count / 3;
    expect(kept).toBeLessThanOrEqual(full * 0.16);
    expect(kept).toBeGreaterThan(full * 0.05);
    // Les mêmes points : seuls les triangles changent.
    expect(low!.getAttribute('position')).toBe(geo.getAttribute('position'));
    expect(low!.getAttribute('normal')).toBe(geo.getAttribute('normal'));
  });

  it('allège à part les triangles « souples » (les cheveux), à leur propre mesure', async () => {
    const geo = new SphereGeometry(1, 64, 48);
    const all = geo.getIndex()!.count;
    const half = Math.floor(all / 6) * 3;
    const low = await lighten(geo, 0.5, { start: half, count: all - half, ratio: 0.1 });
    expect(low).not.toBeNull();
    const kept = low!.getIndex()!.count;
    // La première moitié garde à peu près la moitié de ses triangles, la seconde un dixième.
    expect(kept).toBeLessThan(all * 0.36);
    expect(kept).toBeGreaterThan(all * 0.2);
  });
});
