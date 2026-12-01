// Le squelette du joueur, hors du navigateur : de quoi le poser image par image, mesurer où sont ses pieds, et lui
// faire faire des mouvements calculés (une jambe posée là où on veut le pied, un mouvement retourné gauche-droite).
// Sert à « npm run mouvements » (tools/mouvements.ts) et aux tests qui mesurent les appuis.

import { readFileSync } from 'node:fs';
import { Bone, Group, Object3D, Quaternion, Vector3 } from 'three';

/** Le squelette d'un modèle, tiré de son fichier : les nœuds, leur place, sans les maillages ni les textures. */
export function footballer(file: string): Object3D {
  const b = readFileSync(file);
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
    nodes: { name?: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[] }[];
    skins: { joints: number[] }[];
    scenes: { nodes: number[] }[];
    scene?: number;
  };
  const joints = new Set(json.skins[0].joints);
  const made = json.nodes.map((n, i) => {
    const o = joints.has(i) ? new Bone() : new Object3D();
    o.name = n.name ?? '';
    if (n.matrix) o.matrix.fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale);
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  json.nodes.forEach((n, i) => n.children?.forEach((c) => made[i].add(made[c])));
  const root = new Group();
  for (const i of json.scenes[json.scene ?? 0].nodes) root.add(made[i]);
  root.updateMatrixWorld(true);
  return root;
}

/** Un mouvement, image par image : la rotation de chaque os (dans l'ordre de `bones`) et la place du bassin. */
export interface Frames {
  fps: number;
  count: number;
  q: Float64Array;
  hips: Float64Array;
}

const X = new Vector3(1, 0, 0);
const tmpA = new Vector3();
const tmpB = new Vector3();
const tmpQ = new Quaternion();
const tmpP = new Quaternion();

/** L'os du côté opposé : UpperLeg_L ↔ UpperLeg_R. Un os du milieu du corps est son propre opposé. */
export const twin = (name: string): string => (name.endsWith('_L') ? `${name.slice(0, -1)}R` : name.endsWith('_R') ? `${name.slice(0, -1)}L` : name);

/**
 * Le squelette qu'on pose : `bones` donne l'ordre des rotations dans une image. Toutes les mesures sont dans le repère
 * du modèle au repos : y vers le haut, le joueur regarde vers +z, sa gauche est vers +x.
 */
export class Skeleton {
  readonly nodes: Object3D[];
  readonly hips: Object3D;
  private readonly restQ: Quaternion[];
  private readonly restP: Vector3;
  /** L'orientation de chaque os au repos, dans le monde. */
  private readonly restWorld: Quaternion[];

  constructor(readonly root: Object3D, readonly bones: string[]) {
    this.nodes = bones.map((n) => {
      const o = root.getObjectByName(n);
      if (!o) throw new Error(`Os absent du squelette : ${n}`);
      return o;
    });
    this.hips = this.node('Hips');
    this.restQ = this.nodes.map((o) => o.quaternion.clone());
    this.restP = this.hips.position.clone();
    root.updateMatrixWorld(true);
    this.restWorld = this.nodes.map((o) => o.getWorldQuaternion(new Quaternion()));
  }

  node(name: string): Object3D {
    const i = this.bones.indexOf(name);
    if (i < 0) throw new Error(`Os inconnu : ${name}`);
    return this.nodes[i];
  }

  /** Remet le squelette au repos. */
  rest(): void {
    this.nodes.forEach((o, i) => o.quaternion.copy(this.restQ[i]));
    this.hips.position.copy(this.restP);
    this.root.updateMatrixWorld(true);
  }

  /** Pose l'image `f` d'un mouvement. */
  pose(m: Frames, f: number): void {
    const n = this.bones.length;
    this.nodes.forEach((o, i) => o.quaternion.fromArray(m.q, (f * n + i) * 4));
    this.hips.position.fromArray(m.hips, f * 3);
    this.root.updateMatrixWorld(true);
  }

  /** Range la pose en cours dans l'image `f` d'un mouvement. */
  keep(m: Frames, f: number): void {
    const n = this.bones.length;
    this.nodes.forEach((o, i) => o.quaternion.toArray(m.q, (f * n + i) * 4));
    this.hips.position.toArray(m.hips, f * 3);
  }

  /** Où est un os dans le monde (mètres du modèle). */
  at(name: string, out = new Vector3()): Vector3 {
    return this.node(name).getWorldPosition(out);
  }

  /** L'orientation d'un os dans le monde. */
  facing(name: string, out = new Quaternion()): Quaternion {
    return this.node(name).getWorldQuaternion(out);
  }

  /** La rotation d'un os depuis son repos, vue dans le monde : ce qui tourne un point attaché à l'os au repos. */
  turned(name: string, out = new Quaternion()): Quaternion {
    const i = this.bones.indexOf(name);
    return this.nodes[i].getWorldQuaternion(out).multiply(tmpQ.copy(this.restWorld[i]).invert());
  }

  /** L'orientation d'un os au repos, dans le monde. */
  restFacing(name: string): Quaternion {
    return this.restWorld[this.bones.indexOf(name)];
  }

  /** Donne à un os cette orientation dans le monde (ses parents ne bougent pas). */
  turnTo(name: string, world: Quaternion): void {
    const o = this.node(name);
    o.parent!.updateWorldMatrix(true, false);
    o.parent!.getWorldQuaternion(tmpP);
    o.quaternion.copy(tmpP.invert().multiply(world));
    o.updateMatrixWorld(true);
  }

  /** Tourne un os, dans le monde, de la rotation `by` (ses enfants suivent). */
  swing(name: string, by: Quaternion): void {
    this.turnTo(name, tmpQ.copy(by).multiply(this.facing(name, new Quaternion())));
  }

  /** Déplace le bassin dans le monde. */
  moveHips(world: Vector3): void {
    const h = this.hips;
    h.parent!.updateWorldMatrix(true, false);
    h.position.copy(h.parent!.worldToLocal(tmpA.copy(world)));
    h.updateMatrixWorld(true);
  }

  /**
   * Pose le pied d'une jambe (sa cheville) en `ankle`, dans le monde : la cuisse et le tibia se plient ce qu'il faut,
   * le genou pointant du côté de `pole` (une direction, pas un point). Le pied garde l'orientation `foot` dans le
   * monde (à plat, s'il l'était). Une cible trop lointaine est ramenée à portée de jambe : la fonction rend ce qui
   * manque alors (mètres ; 0 si le pied est bien où on le voulait).
   */
  reach(side: 'L' | 'R', ankle: Vector3, pole: Vector3, foot?: Quaternion): number {
    const up = `UpperLeg_${side}`;
    const low = `LowerLeg_${side}`;
    const end = `Foot_${side}`;
    const a = this.at(up, new Vector3());
    const l1 = this.at(low, tmpA).distanceTo(a);
    const l2 = this.at(end, tmpB).distanceTo(this.at(low, tmpA));
    const to = ankle.clone().sub(a);
    const far = to.length();
    const d = Math.min(far, (l1 + l2) * 0.999);
    to.normalize();
    // Le genou : sur le cercle des points à l1 de la hanche et l2 de la cheville, du côté voulu.
    const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
    const side2 = pole.clone().addScaledVector(to, -pole.dot(to));
    if (side2.lengthSq() < 1e-8) side2.set(0, 0, 1).addScaledVector(to, -to.z);
    side2.normalize();
    const knee = a.clone().addScaledVector(to, l1 * cos).addScaledVector(side2, l1 * Math.sqrt(Math.max(0, 1 - cos * cos)));
    const target = a.clone().addScaledVector(to, d);
    // La cuisse pointe vers le genou, puis le tibia vers la cheville.
    const cur = this.at(low, new Vector3()).sub(a).normalize();
    this.swing(up, new Quaternion().setFromUnitVectors(cur, knee.clone().sub(a).normalize()));
    const k = this.at(low, new Vector3());
    const shin = this.at(end, new Vector3()).sub(k).normalize();
    this.swing(low, new Quaternion().setFromUnitVectors(shin, target.clone().sub(k).normalize()));
    if (foot) this.turnTo(end, foot);
    return far - d;
  }

  /**
   * Le même mouvement, retourné gauche-droite : ce que fait le bras gauche, le bras droit le fait en miroir. On passe
   * par le monde : la rotation de chaque os depuis son repos, vue dans un miroir, est donnée à l'os opposé.
   */
  mirror(m: Frames): Frames {
    const out: Frames = { fps: m.fps, count: m.count, q: new Float64Array(m.q.length), hips: new Float64Array(m.hips.length) };
    const other = this.bones.map((n) => this.bones.indexOf(twin(n)));
    const world: Quaternion[] = this.bones.map(() => new Quaternion());
    const rest = new Vector3();
    this.rest();
    this.hips.getWorldPosition(rest);
    const p = new Vector3();
    for (let f = 0; f < m.count; f++) {
      this.pose(m, f);
      this.nodes.forEach((o, i) => {
        // Sa rotation depuis le repos, dans le monde…
        o.getWorldQuaternion(world[i]).multiply(tmpQ.copy(this.restWorld[i]).invert());
        // … vue dans un miroir (le plan qui coupe le corps en deux).
        world[i].set(world[i].x, -world[i].y, -world[i].z, world[i].w);
      });
      this.hips.getWorldPosition(p).sub(rest);
      p.x = -p.x;
      this.rest();
      this.moveHips(p.add(rest));
      // Dans l'ordre de la hiérarchie : un parent avant ses enfants (c'est l'ordre du fichier).
      this.nodes.forEach((_, i) => {
        const j = other[i];
        this.turnTo(this.bones[i], tmpQ.copy(world[j]).multiply(this.restWorld[i]));
      });
      this.keep(out, f);
    }
    this.rest();
    return out;
  }
}

/** L'axe de gauche du joueur au repos : sert de repère aux mesures. */
export const LEFT = X;
