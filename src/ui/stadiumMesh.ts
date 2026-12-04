// Le stade en 3D, pièce par pièce : les gradins en vraies marches, les virages qui ferment les coins, le profil qui ferme
// le côté d'une tribune, le toit et sa charpente. Rien que de la géométrie, calculée une fois : Pitch3D y pose les
// matières et réunit les pièces d'une même matière en un seul maillage (une seule commande de dessin chacune).
//
// Repère d'une tribune droite : x le long du bord du terrain, y la hauteur, z vers le terrain (0 au muret, négatif en
// s'éloignant). La profondeur `d` d'un point est sa distance derrière le muret (d = −z).

import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Matrix4, Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3 } from 'three';
import { MID, W } from '../core/spatial/pitch';
import { AISLE_EVERY, CROWD_ROWS, TREAD, TREAD_SHADE, tierLayout, type RoofForm, type StadiumPlan, type StandPlan, type Tier } from './stands';

/** Un point de l'espace (x, y, z). */
export type V3 = [number, number, number];
/** Une barre droite, d'un point à un autre : un montant, une diagonale, un câble, un mât. */
export type Bar = [V3, V3];

/** La profondeur d'une rangée de gradins le long de la pente (mètres) : une rangée de la texture de foule. */
export const ROW = 9.5 / CROWD_ROWS;
/** Largeur couverte par une répétition de la texture de foule (32 spectateurs), en mètres. */
export const CROWD_SPAN = 30;
/** Une abscisse d'escalier qui n'en croise jamais (les escaliers sont tous les `AISLE_EVERY` mètres, voir `liveCrowd`). */
export const NO_AISLE = AISLE_EVERY / 2;
/**
 * Dans un virage, les escaliers rayonnent : leur abscisse est l'angle mesuré sur ce rayon (trois par virage). Leur
 * largeur, elle, se mesure en vrais mètres, au rayon de chaque marche (voir `Path`).
 */
export const AISLE_RADIUS = (2 * AISLE_EVERY) / (Math.PI / 2);
/** La hauteur du muret au pied des gradins : un peu au-dessus de la première marche. */
export const WALL_H = 1.35;
/** L'inclinaison du toit, qui remonte vers l'arrière (radians). */
export const ROOF_TILT = 0.05;
/** Le toit commence à cette distance derrière le muret, et passe à cette hauteur au-dessus du haut des gradins. */
export const ROOF_FRONT = 5.4;
export const ROOF_RISE = 4.7;
/** Un toit courbe : de combien de morceaux sa tôle suit la courbe, de l'avant à l'arrière. */
export const CURVE_ROWS = 8;
/** La largeur d'un panneau de treillis, le long du bord du toit. */
export const LATTICE_PANEL = 4.5;

/** Le bord avant des tribunes : celles des côtés à `SIDE_FRONT` de l'axe du terrain, celles des buts à `END_FRONT`. */
export const SIDE_FRONT = MID + 7;
export const END_FRONT = W / 2 + 9;
/** Le rayon du bord avant d'un virage. */
export const CORNER_R = 8;

/** Le nombre de rangées d'un étage. */
export function rowsOf(slope: number): number {
  return Math.max(3, Math.round(slope / ROW));
}

/** La hauteur et la profondeur d'une marche d'un étage. */
export function stepOf(t: Tier): { dy: number; dd: number } {
  const n = rowsOf(t.slope);
  return { dy: (t.top - t.y0) / n, dd: (t.z0 - t.back) / n };
}

/** Un morceau du profil des gradins, de l'avant vers l'arrière : sa hauteur et sa profondeur au début et à la fin, la
 *  part de la texture de foule qu'il porte (v), et sa teinte. */
export interface Seg {
  y0: number;
  d0: number;
  y1: number;
  d1: number;
  v0: number;
  v1: number;
  shade: number;
}

/**
 * Les marches d'un étage : pour chaque rangée, le plat puis la contremarche. `row` : le numéro de sa première rangée
 * dans la tribune (la texture continue d'un étage à l'autre, sans répéter les mêmes places vides). Une case de la
 * texture de foule couvre une rangée : sa part `TREAD` sur le plat, le reste sur la contremarche (voir `liveCrowd`).
 */
export function tierSteps(t: Tier, row = 0): Seg[] {
  const n = rowsOf(t.slope);
  const { dy, dd } = stepOf(t);
  const out: Seg[] = [];
  for (let k = 0; k < n; k++) {
    const y = t.y0 + k * dy;
    const d = -t.z0 + k * dd;
    const v = (row + k) / CROWD_ROWS;
    const mid = v + TREAD / CROWD_ROWS;
    out.push({ y0: y, d0: d, y1: y, d1: d + dd, v0: v, v1: mid, shade: TREAD_SHADE });
    out.push({ y0: y, d0: d + dd, y1: y + dy, d1: d + dd, v0: mid, v1: (row + k + 1) / CROWD_ROWS, shade: 1 });
  }
  return out;
}

/**
 * Le tracé d'une tribune : pour une position `t` le long de son bord (0 à 1) et une profondeur `d`, le point (x, z), son
 * abscisse pour la texture (mètres), son abscisse d'escalier, et combien de vrais mètres vaut là une unité de cette
 * abscisse (1 sur une tribune droite ; dans un virage, plus au fond qu'au bord) : les escaliers gardent leur largeur.
 */
export type Path = (t: number, d: number) => [x: number, z: number, s: number, a: number, k: number];

/** Une tribune droite de longueur `len`, dans son repère : les escaliers tous les 15 m à partir du milieu. */
export const straightPath =
  (len: number): Path =>
  (t, d) => {
    const x = (t - 0.5) * len;
    return [x, -d, x, x, 1];
  };

/**
 * Un morceau de tribune droite, de l'abscisse `x0` à `x1` : ses escaliers et sa foule tombent exactement comme sur la
 * tribune entière (un bloc de places VIP, une partie fermée par un chantier).
 */
export const spanPath =
  (x0: number, x1: number): Path =>
  (t, d) => {
    const x = x0 + t * (x1 - x0);
    return [x, -d, x, x, 1];
  };

/**
 * Une tribune droite de longueur `len` coupée en morceaux : son centre, de −`half` à `half`, à part (rien si `half` est
 * nul ; toute la tribune s'il l'a couvre), et ses deux bouts. Chaque morceau : son début, sa fin, et s'il est au centre.
 */
export function splitStand(len: number, half: number): [x0: number, x1: number, center: boolean][] {
  if (half <= 0) return [[-len / 2, len / 2, false]];
  if (half >= len / 2) return [[-len / 2, len / 2, true]];
  return [[-len / 2, -half, false], [-half, half, true], [half, len / 2, false]];
}

/** Le quart de tour où passe un virage, de la tribune qu'il prolonge à la suivante (voir `cornerPath`). */
export interface CornerPlace {
  /** L'axe du virage. */
  ax: number;
  az: number;
  /** L'angle de départ : la direction de l'arrière est (sin θ, −cos θ), de θ = t0 à t0 + π/2. */
  t0: number;
  plan: StandPlan;
}

/** Un virage : un quart de tour autour de son axe, le bord avant à `CORNER_R`. Escaliers aux deux bouts et au milieu. */
export const cornerPath =
  (c: CornerPlace): Path =>
  (t, d) => {
    const turn = (t * Math.PI) / 2;
    const th = c.t0 + turn;
    const r = CORNER_R + d;
    return [c.ax + r * Math.sin(th), c.az - r * Math.cos(th), turn * r, turn * AISLE_RADIUS, r / AISLE_RADIUS];
  };

/**
 * Les gradins balayés le long d'un tracé : un quadrilatère par morceau du profil et par pas du tracé. Chaque sommet porte
 * sa place dans la texture de foule (u le long, v en montant), sa teinte (attribut `color`), son abscisse d'escalier et
 * les mètres par unité de cette abscisse (attribut `crowdAisle`), et la direction du terrain, à plat (attribut
 * `crowdFacing`). `aisles` : faux pour une tribune sans escaliers.
 */
export function sweepSteps(segs: Seg[], path: Path, steps: number, aisles = true): BufferGeometry {
  const quads = segs.length * steps;
  const pos = new Float32Array(quads * 12);
  const uv = new Float32Array(quads * 8);
  const col = new Float32Array(quads * 12);
  const aisle = new Float32Array(quads * 8);
  const facing = new Float32Array(quads * 8);
  const idx: number[] = [];
  let q = 0;
  for (const s of segs) {
    for (let i = 0; i < steps; i++) {
      const corners: [number, number, number, number][] = [
        [i / steps, s.d0, s.y0, s.v0],
        [(i + 1) / steps, s.d0, s.y0, s.v0],
        [(i + 1) / steps, s.d1, s.y1, s.v1],
        [i / steps, s.d1, s.y1, s.v1],
      ];
      corners.forEach(([t, d, y, v], k) => {
        const [x, z, sx, a, k2] = path(t, d);
        const [fx, fz] = path(t, d - 1);
        const fl = Math.hypot(fx - x, fz - z) || 1;
        const n = q * 4 + k;
        facing.set([(fx - x) / fl, (fz - z) / fl], n * 2);
        pos.set([x, y, z], n * 3);
        uv.set([sx / CROWD_SPAN, v], n * 2);
        col.set([s.shade, s.shade, s.shade], n * 3);
        aisle.set(aisles ? [a, k2] : [NO_AISLE, 1], n * 2);
      });
      const b = q * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      q++;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setAttribute('color', new BufferAttribute(col, 3));
  geo.setAttribute('crowdAisle', new BufferAttribute(aisle, 2));
  geo.setAttribute('crowdFacing', new BufferAttribute(facing, 2));
  geo.setIndex(idx);
  return geo;
}

/**
 * Une bande verticale le long d'un tracé, à la profondeur `d`, de `y0` à `y1` : un muret, un bandeau, le mur du fond.
 * Tournée vers le terrain, ou vers l'extérieur si `out`. `uSpan` : les mètres couverts par une répétition de texture.
 */
export function band(path: Path, steps: number, d: number, y0: number, y1: number, out = false, uSpan = 1): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, z, s] = path(t, d);
    // La normale : de ce point vers le terrain (vers un point un peu moins profond), à plat.
    const [fx, fz] = path(t, d - 1);
    let nx = fx - x;
    let nz = fz - z;
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    if (out) {
      nx = -nx;
      nz = -nz;
    }
    pos.push(x, y0, z, x, y1, z);
    nor.push(nx, 0, nz, nx, 0, nz);
    uv.push(s / uSpan, 0, s / uSpan, 1);
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    if (out) idx.push(a, a + 3, a + 2, a, a + 1, a + 3);
    else idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  return geo;
}

/**
 * Une dalle le long d'un tracé, de la profondeur `d0` à `d1`, à la hauteur `y(d)` : le dessus ou le dessous d'un toit.
 * `down` : tournée vers le sol. `uSpan` : les mètres le long couverts par une répétition de texture. `rows` : en combien
 * de bandes elle suit `y` de l'avant à l'arrière (une seule pour un toit plat, plusieurs pour un toit courbe).
 */
export function slab(path: Path, steps: number, d0: number, d1: number, y: (d: number) => number, down = false, uSpan = 1, rows = 1): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    for (let r = 0; r <= rows; r++) {
      const d = d0 + ((d1 - d0) * r) / rows;
      const [x, z, s] = path(t, d);
      pos.push(x, y(d), z);
      uv.push(s / uSpan, r / rows);
    }
  }
  const col = rows + 1;
  for (let i = 0; i < steps; i++) {
    for (let r = 0; r < rows; r++) {
      // a : devant, a + 1 : derrière ; au pas suivant du tracé, b et b + 1.
      const a = i * col + r;
      const b = a + col;
      if (down) idx.push(a, a + 1, b, a + 1, b + 1, b);
      else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Un toit : sa hauteur au milieu de sa profondeur (avant sa courbe), ses profondeurs avant et arrière, sa forme, et de
 * combien il se relève à l'avant s'il est courbe (0 sinon).
 */
export interface Roof {
  y: number;
  d0: number;
  d1: number;
  form: RoofForm;
  lift: number;
}

/** Une tribune : ses étages, le haut de son mur du fond, et son toit, si elle en a un. */
export interface StandShape {
  tiers: Tier[];
  /** La profondeur du dernier rang. */
  back: number;
  /** Le haut du mur du fond. */
  tall: number;
  roof: Roof | null;
}

/** Une valeur ramenée entre deux bornes. */
const within = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

export function standShape(plan: StandPlan, form: RoofForm = 'poutre'): StandShape {
  const tiers = tierLayout(plan.tiers);
  const last = tiers[tiers.length - 1];
  const back = -last.back;
  const tall = last.top + (plan.roof ? 5.1 : 1.4);
  if (!plan.roof) return { tiers, back, tall, roof: null };
  const d1 = back + 1;
  // Un toit courbe se relève d'autant plus qu'il est profond : à peine sur un toit court, nettement sur un grand.
  const lift = form === 'courbe' ? within(0.2 * (d1 - ROOF_FRONT), 1.5, 5) : 0;
  return { tiers, back, tall, roof: { y: last.top + ROOF_RISE, d0: ROOF_FRONT, d1, form, lift } };
}

/**
 * La hauteur du toit à la profondeur `d` : il remonte doucement vers l'arrière, autour de sa hauteur du milieu. Un toit
 * courbe part de la même hauteur à l'arrière, mais monte vers l'avant, de plus en plus vite, comme une aile : `lift`
 * plus haut au bord qu'à l'arrière.
 */
export function roofAt(roof: Roof, d: number): number {
  const half = (roof.d1 - roof.d0) / 2;
  if (roof.lift === 0) return roof.y + (d - roof.d0 - half) * Math.tan(ROOF_TILT);
  const k = (roof.d1 - d) / (roof.d1 - roof.d0);
  return roof.y + half * Math.tan(ROOF_TILT) + roof.lift * k * k;
}

/**
 * Des barres qui suivent le toit de l'avant à l'arrière, au point `t` du tracé, `dy` au-dessus de sa tôle (au-dessous si
 * négatif) : une nervure d'un toit courbe, ou le chant de sa tôle au bout d'une tribune. `margin` : ce qu'elles laissent
 * de toit devant et derrière.
 */
export function alongRoof(path: Path, t: number, roof: Roof, dy: number, pieces: number, margin = 0): Bar[] {
  const at = (k: number): V3 => {
    const d = roof.d0 + margin + ((roof.d1 - roof.d0 - 2 * margin) * k) / pieces;
    const [x, z] = path(t, d);
    return [x, roofAt(roof, d) + dy, z];
  };
  return Array.from({ length: pieces }, (_, k) => [at(k), at(k + 1)]);
}

/** La hauteur d'un treillis dressé sur la poutre du bord : plus haut sur un toit profond. */
export function latticeRise(roof: Roof): number {
  return within(0.1 * (roof.d1 - roof.d0) + 1.4, 1.8, 3.2);
}

/**
 * Un treillis le long d'un tracé, à la profondeur `d`, de la hauteur `y0` à `y1`, en `panels` panneaux égaux : ses
 * montants, une diagonale par panneau (montante puis descendante : des V et des Λ), et sa membrure du haut, d'un
 * montant au suivant (elle suit aussi un virage).
 */
export function lattice(path: Path, d: number, y0: number, y1: number, panels: number): { posts: Bar[]; braces: Bar[]; chord: Bar[] } {
  const at = (i: number, y: number): V3 => {
    const [x, z] = path(i / panels, d);
    return [x, y, z];
  };
  const posts: Bar[] = [];
  const braces: Bar[] = [];
  const chord: Bar[] = [];
  for (let i = 0; i <= panels; i++) posts.push([at(i, y0), at(i, y1)]);
  for (let i = 0; i < panels; i++) {
    braces.push(i % 2 === 0 ? [at(i, y0), at(i + 1, y1)] : [at(i, y1), at(i + 1, y0)]);
    chord.push([at(i, y1), at(i + 1, y1)]);
  }
  return { posts, braces, chord };
}

/**
 * Le toit à haubans d'une tribune droite de longueur `len`, dans son repère : des mâts debout juste derrière le toit, un
 * tous les trente mètres environ ; chacun tient trois câbles, deux vers le bord du toit et un vers son milieu, et un
 * hauban arrière ancré au sol derrière la tribune.
 */
export function stays(len: number, roof: Roof): { masts: Bar[]; cables: Bar[] } {
  const n = Math.max(2, Math.round(len / 32));
  const d = roof.d1 + 0.8;
  const top = roofAt(roof, roof.d1) + within(0.5 * (roof.d1 - roof.d0) + 4, 6, 14);
  const edge = roofAt(roof, roof.d0) + 0.35;
  const mid = (roof.d0 + roof.d1) / 2;
  const spread = (0.3 * len) / n;
  const masts: Bar[] = [];
  const cables: Bar[] = [];
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * len;
    const head: V3 = [x, top, -d];
    masts.push([[x, 0, -d], head]);
    cables.push(
      [head, [x - spread, edge, -(roof.d0 + 0.25)]],
      [head, [x + spread, edge, -(roof.d0 + 0.25)]],
      [head, [x, roofAt(roof, mid) + 0.36, -mid]],
      [head, [x, 0, -(d + 0.45 * top)]],
    );
  }
  return { masts, cables };
}

/**
 * Une barre droite de `a` à `b` : une boîte de section `w` × `h`, sa hauteur `h` dans le plan vertical qui la contient
 * (une nervure reste debout). Les mâts, les câbles et les treillis en sont faits.
 */
export function rod(a: V3, b: V3, w: number, h = w): BufferGeometry {
  const from = new Vector3(...a);
  const to = new Vector3(...b);
  const geo = new BoxGeometry(w, h, from.distanceTo(to));
  // L'axe z de la boîte suit la barre ; son axe y reste dans le plan vertical.
  const turn = new Matrix4().lookAt(to, from, new Vector3(0, 1, 0));
  return geo.applyMatrix4(turn.setPosition(from.add(to).multiplyScalar(0.5)));
}

/**
 * Le profil d'une tribune vue de côté (profondeur, hauteur), dans le sens des aiguilles d'une montre depuis le pied du
 * muret : les marches de chaque étage, le palier entre deux étages, le mur du fond. Il ferme le côté d'une tribune.
 */
export function sideProfile(shape: StandShape): [number, number][] {
  const pts: [number, number][] = [[0, 0]];
  shape.tiers.forEach((t, i) => {
    pts.push([-t.z0, t.y0]);
    const n = rowsOf(t.slope);
    const { dy, dd } = stepOf(t);
    for (let k = 0; k < n; k++) {
      const d = -t.z0 + (k + 1) * dd;
      pts.push([d, t.y0 + k * dy], [d, t.y0 + (k + 1) * dy]);
    }
    const next = shape.tiers[i + 1];
    // Jusqu'au palier de l'étage suivant, à l'aplomb du dernier rang.
    if (next) pts.push([-t.back, next.y0]);
  });
  pts.push([shape.back, shape.tall], [shape.back + 0.6, shape.tall], [shape.back + 0.6, 0]);
  // Les points en double (le pied de l'étage au même endroit que le palier) gênent le découpage en triangles.
  return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-6);
}

/** Le côté d'une tribune : son profil, posé dans le plan x = 0 de son repère (à déplacer au bout de la tribune). */
export function sideWall(shape: StandShape): BufferGeometry {
  const s = new Shape(sideProfile(shape).map(([d, y]) => new Vector2(d, y)));
  const geo = new ShapeGeometry(s);
  // (d, y, 0) → (0, y, −d) : la profondeur part vers l'arrière de la tribune.
  geo.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2));
  return geo;
}

/** Une tribune droite du stade : sa forme, sa longueur, sa place et son orientation. */
export interface StandPlace {
  role: 'main' | 'end' | 'near';
  plan: StandPlan;
  len: number;
  x: number;
  z: number;
  turn: number;
  /** L'étage du bas reçoit les supporters visiteurs. */
  away: boolean;
  /** Ses deux bouts sont à nu (pas de virage à côté, ou un virage moins haut) : on y pose son profil. */
  sides: boolean;
}

export interface Bowl {
  stands: StandPlace[];
  corners: CornerPlace[];
}

/**
 * Le stade autour du terrain. Un petit stade a quatre tribunes séparées (les coins ouverts, les projecteurs sur des
 * pylônes), comme certains stades moyens ; les autres ferment leurs coins par des virages, à la hauteur des tribunes
 * derrière les buts. Côté caméra, une tribune sans toit : la caméra est au-dessus, sur sa passerelle, et le plan large
 * voit ses premiers rangs.
 */
export function bowlOf(plan: StadiumPlan): Bowl {
  const near: StandPlan = { tiers: plan.size === 'petit' ? [6] : plan.ends.tiers, roof: false };
  const sideLen = 2 * (END_FRONT - CORNER_R);
  const endLen = 2 * (SIDE_FRONT - CORNER_R);
  if (!plan.corners) {
    // Des tribunes séparées : un petit stade, plus court, a des tribunes derrière les buts sur toute la largeur ; un
    // stade moyen aux coins ouverts garde la place de ses virages vide. Derrière le but de droite, le kop s'il y en a un.
    const small = plan.size === 'petit';
    const len = small ? (W + 34) * plan.span : sideLen;
    const across = small ? 2 * SIDE_FRONT : endLen;
    return {
      stands: [
        { role: 'main', plan: plan.main, len, x: 0, z: -SIDE_FRONT, turn: 0, away: false, sides: true },
        { role: 'end', plan: plan.kop ?? plan.ends, len: across, x: END_FRONT, z: 0, turn: -Math.PI / 2, away: false, sides: true },
        { role: 'end', plan: plan.ends, len: across, x: -END_FRONT, z: 0, turn: Math.PI / 2, away: true, sides: true },
        { role: 'near', plan: near, len, x: 0, z: SIDE_FRONT, turn: Math.PI, away: false, sides: true },
      ],
      corners: [],
    };
  }
  const ax = END_FRONT - CORNER_R;
  const az = SIDE_FRONT - CORNER_R;
  // Les virages prolongent les tribunes des buts ; la tribune principale, plus haute en stade moyen, montre ses côtés.
  const far: StandPlan = { tiers: plan.ends.tiers, roof: plan.ends.roof };
  const same = (a: StandPlan, b: StandPlan): boolean => a.tiers.join() === b.tiers.join() && a.roof === b.roof;
  return {
    stands: [
      { role: 'main', plan: plan.main, len: sideLen, x: 0, z: -SIDE_FRONT, turn: 0, away: false, sides: !same(plan.main, far) },
      { role: 'end', plan: plan.ends, len: endLen, x: END_FRONT, z: 0, turn: -Math.PI / 2, away: false, sides: false },
      { role: 'end', plan: plan.ends, len: endLen, x: -END_FRONT, z: 0, turn: Math.PI / 2, away: true, sides: false },
      { role: 'near', plan: near, len: sideLen, x: 0, z: SIDE_FRONT, turn: Math.PI, away: false, sides: false },
    ],
    // Dans l'ordre où on fait le tour du stade vu du terrain : au fond à droite, devant à droite, devant à gauche, au fond à gauche.
    corners: [
      { ax, az: -az, t0: 0, plan: far },
      { ax, az, t0: Math.PI / 2, plan: near },
      { ax: -ax, az, t0: Math.PI, plan: near },
      { ax: -ax, az: -az, t0: (3 * Math.PI) / 2, plan: far },
    ],
  };
}

/**
 * Le ciel de nuit : une sphère vue de l'intérieur, dont chaque sommet porte sa couleur (attribut `color`) : la lueur de
 * la ville à l'horizon, un bleu nuit vers 15°, presque noir au zénith ; sous l'horizon, un sol sombre.
 */
export function nightSky(radius: number, horizon: string): BufferGeometry {
  const geo = new SphereGeometry(radius, 32, 24);
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const low = new Color(horizon);
  const mid = new Color('#08101b');
  const top = new Color('#03060b');
  const ground = new Color('#090e12');
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    // Le sinus de la hauteur du point au-dessus de l'horizon.
    const e = pos.getY(i) / radius;
    if (e < 0) c.copy(low).lerp(ground, Math.min(1, -e * 8));
    else if (e < 0.26) c.copy(low).lerp(mid, Math.sqrt(e / 0.26));
    else c.copy(mid).lerp(top, Math.min(1, (e - 0.26) / 0.6));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
  return geo;
}

/** La matrice qui pose une tribune droite à sa place dans le stade. */
export function placeOf(s: StandPlace): Matrix4 {
  return new Matrix4().makeRotationY(s.turn).setPosition(s.x, 0, s.z);
}
