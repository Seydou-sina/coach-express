// Le stade en 3D, posé dans la scène du match : ses tribunes et ses virages en vraies marches, leurs entrées de
// spectateurs, les toits et leur charpente, les projecteurs, le tunnel des joueurs, et le ciel de nuit avec la ville.
// La géométrie vient de `stadiumMesh.ts` ; ici, on l'habille de ses matières et on réunit les pièces d'une même matière
// (une commande de dessin chacune). La foule et les panneaux, qui vivent pendant le match, restent à Pitch3D, qui les
// prête.

import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, CustomBlending, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, OneFactor, OneMinusSrcColorFactor, PlaneGeometry, Points, PointsMaterial, Sprite, SpriteMaterial,
  type CanvasTexture, type Material, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MID, W } from '../core/spatial/pitch';
import { canvasOf, tile } from './canvas3d';
import {
  band, bowlOf, cornerPath, nightSky, placeOf, ROOF_TILT, roofAt, ROW, rowsOf, sideWall, slab, standShape, stepOf, straightPath, sweepSteps, tierSteps, WALL_H,
  type Path, type StandPlace,
} from './stadiumMesh';
import { AISLE_EVERY, type StadiumPlan, type Tier } from './stands';

/** Combien de fois plus lumineux que le blanc sont les projecteurs. */
const LAMP_GLOW = 22;
/**
 * Le halo d'un projecteur, comme dans l'objectif d'une caméra : un grand éclat peint autour de lui (sa largeur en mètres,
 * sa force). Il remplace un post-traitement de treize passes sur toute l'image, pour le même effet à l'œil.
 */
const HALO = { size: 96, strength: 0.9 };
/**
 * Sous un toit, les projecteurs sont serrés et leurs halos s'additionnent : chacun y est plus petit et plus faible
 * (part de la taille et force d'un halo de pylône), pour ne pas noyer la tribune dans la lumière en vue télé.
 */
const ROOF_HALO = { size: 0.7, strength: 0.55 };
/** La couleur du ciel à l'horizon, la nuit : la lueur de la ville. Le brouillard lointain la prend par temps clair. */
export const HORIZON = '#141d29';

/** La tôle nervurée du dessus des toits : une nervure claire tous les deux mètres (l'image couvre quatre mètres). */
function paintRoof(): HTMLCanvasElement {
  const [c, g] = canvasOf(64, 16);
  g.fillStyle = '#c3c8c5';
  g.fillRect(0, 0, 64, 16);
  for (const x of [0, 32]) {
    g.fillStyle = '#ffffff';
    g.fillRect(x, 0, 4, 16);
    g.fillStyle = '#8f9592';
    g.fillRect(x + 4, 0, 2, 16);
  }
  return c;
}

/**
 * La ville autour du stade, la nuit : une rangée d'arbres et de toits bas, des immeubles sombres aux fenêtres éclairées,
 * le feu rouge d'une tour. Le haut est transparent (le ciel passe derrière) ; rien ne déborde des bords de l'image, qui
 * fait le tour du stade.
 */
function paintSkyline(): HTMLCanvasElement {
  const [c, g] = canvasOf(2048, 256);
  const ground = 236;
  g.fillStyle = '#070c0a';
  g.fillRect(0, ground, 2048, 256 - ground);
  for (let x = 8; x < 2040; x += 6) {
    g.beginPath();
    g.ellipse(x, ground, 7, 6 + Math.random() * 14, 0, Math.PI, 0);
    g.fill();
  }
  let x = 12;
  for (;;) {
    const w = 24 + Math.random() * 90;
    if (x + w > 2036) break;
    // Des immeubles d'une douzaine d'étages au plus : du bord du terrain, seul leur haut dépasse des tribunes, sans voler
    // la vedette au plan serré.
    const tall = Math.random() < 0.12;
    const h = tall ? 70 + Math.random() * 60 : 18 + Math.random() * 55;
    const top = ground - h;
    g.fillStyle = Math.random() < 0.5 ? '#0a1017' : '#0c131b';
    g.fillRect(x, top, w, h);
    // Une fenêtre sur dix éclairée, le plus souvent d'une lumière chaude.
    for (let wy = top + 5; wy < ground - 6; wy += 8) {
      for (let wx = x + 4; wx < x + w - 4; wx += 6) {
        const r = Math.random();
        if (r >= 0.13) continue;
        g.fillStyle = r < 0.1 ? '#e8b866' : '#a9c4e8';
        g.fillRect(wx, wy, 3, 4);
      }
    }
    if (tall) {
      g.fillStyle = '#ff3b30';
      g.fillRect(x + w / 2 - 1, top - 3, 3, 3);
    }
    x += w + Math.random() * 50;
  }
  return c;
}

/** Le halo d'un projecteur : une tache de lumière qui s'éteint vers les bords. */
function paintGlow(): HTMLCanvasElement {
  const [c, g] = canvasOf(128, 128);
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,248,225,1)');
  glow.addColorStop(0.25, 'rgba(255,244,210,0.45)');
  glow.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  return c;
}

/**
 * Le halo d'un projecteur : un cœur vif, puis une lueur large qui s'éteint très lentement (la somme de plusieurs flous,
 * du plus serré au plus étalé, comme le ferait l'objectif).
 */
function paintHalo(): HTMLCanvasElement {
  const [c, g] = canvasOf(256, 256);
  const data = g.createImageData(256, 256);
  // Chaque flou : sa largeur (part du rayon de l'image) et son poids.
  const blurs = [[0.05, 0.9], [0.13, 0.5], [0.3, 0.22], [0.55, 0.06]];
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const r = Math.hypot(x - 127.5, y - 127.5) / 127.5;
      let v = 0;
      for (const [w, k] of blurs) v += k * Math.exp(-(r * r) / (2 * w * w));
      // Le bord de l'image s'éteint tout à fait : aucun carré ne se devine.
      v *= Math.max(0, 1 - r * r * r);
      const i = (y * 256 + x) * 4;
      // La force de la lueur est dans sa couleur : elle se mêle à l'image sans jamais dépasser le blanc (voir `haloMat`).
      const k = Math.min(1, v);
      data.data[i] = Math.round(255 * k);
      data.data[i + 1] = Math.round(243 * k);
      data.data[i + 2] = Math.round(212 * k);
      data.data[i + 3] = 255;
    }
  }
  g.putImageData(data, 0, 0);
  return c;
}

/**
 * Ce que Pitch3D prête au stade : la scène, sa façon de garder ce qu'il faudra rendre à la carte graphique, ses aides de
 * matières, le plan du stade, les couleurs du club qui reçoit, et les matières qui vivent pendant le match (la foule du
 * club qui reçoit, celle des visiteurs, les panneaux).
 */
export interface StadiumKit {
  world: Object3D;
  keep: <T extends { dispose: () => void }>(x: T) => T;
  texture: (c: HTMLCanvasElement, repeat?: boolean) => CanvasTexture;
  lambert: (color: string) => MeshLambertMaterial;
  layout: StadiumPlan;
  home: [string, string];
  crowd: MeshBasicMaterial;
  away: MeshBasicMaterial;
  boards: MeshBasicMaterial;
}

/** Les pièces du stade que le match règle ensuite : celles qui ne se voient que par temps clair. */
export interface Stadium {
  nightOnly: Object3D[];
}

/** Construit le stade dans la scène (voir `bowlOf` pour sa forme) et rend ce que le match en règle ensuite. */
export function buildStadium(kit: StadiumKit): Stadium {
  const { world, keep, texture, lambert, layout, home } = kit;
  const crowdMat = kit.crowd;
  const awayMat = kit.away;
  const boardMat = kit.boards;
  /** Le béton des tribunes, et leurs côtés (vus d'un côté comme de l'autre). */
  const wallMat = lambert('#10231a');
  const sideMat = keep(new MeshLambertMaterial({ color: '#13261d', side: DoubleSide }));
  const roofMat = lambert('#222c28');
  /** La poutre au bord du toit, qui porte les projecteurs, et les nervures dessous : de l'acier peint, plus clair. */
  const girderMat = lambert('#3b4843');
  /** Le dessus du toit, en tôle nervurée : on le voit d'en haut dans le plan large. */
  const roofTop = keep(new MeshLambertMaterial({ color: '#35413d', map: texture(paintRoof(), true) }));
  /** Le noir d'une bouche de tunnel. */
  const holeMat = keep(new MeshBasicMaterial({ color: '#020403' }));
  // Des sources bien plus lumineuses que le blanc.
  const lampMat = keep(new MeshBasicMaterial({ color: '#fff6d8', fog: false }));
  lampMat.color.multiplyScalar(LAMP_GLOW);
  const ledMat = keep(new MeshBasicMaterial({ color: '#ffffff' }));
  ledMat.color.multiplyScalar(2.2);
  const lampGeo = keep(new BoxGeometry(3.4, 1, 0.5));
  const glowMat = keep(new SpriteMaterial({ map: texture(paintGlow()), blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.55 }));
  // Le halo de chaque projecteur : il déborde sur les tribunes et le toit, mais passe derrière ce qui est devant lui. Il
  // éclaircit l'image comme une lumière qui s'y ajoute dans l'objectif : beaucoup sur le sombre, peu sur ce qui est
  // déjà clair (un ciel de brouillard), jamais au-delà du blanc.
  const haloMat = keep(new SpriteMaterial({ map: texture(paintHalo()), blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcColorFactor, transparent: true, depthWrite: false, fog: false }));
  haloMat.color.setScalar(HALO.strength);
  const roofHaloMat = keep(haloMat.clone());
  roofHaloMat.color.setScalar(HALO.strength * ROOF_HALO.strength);
  const haloOf = (size = HALO.size, mat = haloMat): Sprite => {
    const halo = new Sprite(mat);
    halo.scale.setScalar(size);
    return halo;
  };

  /**
   * Les pièces du stade, rangées par matière et déjà posées à leur place : chaque matière devient un seul maillage à la
   * fin (une seule commande de dessin), quel que soit le nombre de tribunes, de marches et de poutres.
   */
  const parts = new Map<Material, BufferGeometry[]>();
  const put = (mat: Material, geo: BufferGeometry, at?: Matrix4): void => {
    if (at) geo.applyMatrix4(at);
    const list = parts.get(mat);
    if (list) list.push(geo);
    else parts.set(mat, [geo]);
  };
  /** Une boîte dans le repère d'une tribune : sa taille, son centre, et son inclinaison autour de l'axe x. */
  const boxAt = (sx: number, sy: number, sz: number, x: number, y: number, z: number, tilt = 0): BufferGeometry => {
    const g = new BoxGeometry(sx, sy, sz);
    if (tilt) g.rotateX(tilt);
    return g.translate(x, y, z);
  };
  /**
   * Un projecteur sous un toit, tourné vers le terrain (l'axe z de `at`) : son caisson avec les pièces du stade, sa
   * lueur, son halo (celui d'un projecteur serré parmi d'autres, voir `ROOF_HALO`).
   */
  const lampAt = (at: Matrix4, halo: boolean): void => {
    put(lampMat, lampGeo.clone().rotateX(0.5), at);
    const glow = new Sprite(glowMat);
    glow.position.set(0, 0, 0.4).applyMatrix4(at);
    glow.scale.setScalar(13);
    world.add(glow);
    if (halo) {
      const h = haloOf(HALO.size * ROOF_HALO.size, roofHaloMat);
      h.position.set(0, 0, 0.5).applyMatrix4(at);
      world.add(h);
    }
  };
  const bowl = bowlOf(layout);
  /** L'étage du bas reçoit-il les visiteurs ? Sa foule porte leurs couleurs. */
  const crowdOf = (away: boolean, i: number): MeshBasicMaterial => (away && i === 0 ? awayMat : crowdMat);
  /**
   * Les vomitoires d'un étage assez haut : les entrées des spectateurs, au pied d'un escalier sur deux. Une bouche noire
   * à mi-hauteur des gradins, son linteau, et deux murets qui descendent le long des marches de part et d'autre ; entre
   * eux, les deux rangées devant la bouche sont un palier de béton, sans spectateurs (la foule de l'étage, `mat`, y peint
   * le béton de ses escaliers : aucune matière ni commande de dessin de plus).
   */
  const vomitories = (len: number, t: Tier, at: Matrix4, mat: MeshBasicMaterial): void => {
    const n = rowsOf(t.slope);
    if (n < 10) return;
    const r = Math.round(n * 0.4);
    const { dy, dd } = stepOf(t);
    const y = t.y0 + r * dy;
    const d = -t.z0 + r * dd;
    const landing = tierSteps(t).slice(2 * (r - 2), 2 * r);
    const across = straightPath(3.2);
    const solid: Path = (u, depth) => {
      const [px, pz, ps] = across(u, depth);
      return [px, pz, ps, 0, 1];
    };
    for (let x = AISLE_EVERY; x < len / 2 - 4; x += 2 * AISLE_EVERY) {
      for (const sx of [-1, 1]) {
        const cx = sx * x;
        put(holeMat, new PlaneGeometry(3.2, 2.5).translate(cx, y + 1.25, -d + 0.02), at);
        put(wallMat, boxAt(4, 0.4, 0.6, cx, y + 2.7, -d + 0.1), at);
        for (const side of [-1, 1]) put(wallMat, boxAt(0.35, 1.1, 2 * ROW, cx + side * 1.78, y - 0.25, -d + 1.04, Math.PI / 6), at);
        // Le palier, posé un rien devant les marches (il les couvre sans scintiller).
        put(mat, sweepSteps(landing, solid, 1).translate(cx, 0.01, 0.01), at);
      }
    }
  };
  /**
   * Une tribune droite : ses étages en vraies marches (escaliers et vomitoires), le bandeau lumineux entre deux étages,
   * le muret et ses panneaux, le mur du fond, ses côtés s'ils sont à nu et, si elle en a un, son toit : la poutre du bord
   * et ses projecteurs, les nervures dessous, la tôle dessus.
   */
  const stand = (s: StandPlace): void => {
    const at = placeOf(s);
    const shape = standShape(s.plan);
    const path = straightPath(s.len);
    let row = 0;
    shape.tiers.forEach((t, i) => {
      put(crowdOf(s.away, i), sweepSteps(tierSteps(t, row), path, 1), at);
      row += rowsOf(t.slope);
      if (i === 0) vomitories(s.len, t, at, crowdOf(s.away, i));
      else {
        put(wallMat, boxAt(s.len, 2.7, 0.9, 0, t.y0 - 1.3, t.z0 + 0.6), at);
        put(ledMat, new PlaneGeometry(s.len, 0.35).translate(0, t.y0 - 1.7, t.z0 + 1.08), at);
      }
    });
    put(wallMat, boxAt(s.len, WALL_H, 0.4, 0, WALL_H / 2, 0), at);
    put(boardMat, tile(new PlaneGeometry(s.len, 1.1), s.len / 40, 1).translate(0, 0.66, 0.22), at);
    put(wallMat, boxAt(s.len, shape.tall, 0.6, 0, shape.tall / 2, -shape.back - 0.3), at);
    if (s.sides) for (const sx of [-1, 1]) put(sideMat, sideWall(shape).translate((sx * s.len) / 2, 0, 0), at);
    const roof = shape.roof;
    if (!roof) return;
    const depth = roof.d1 - roof.d0;
    const mid = roofAt(roof, roof.d0 + depth / 2);
    put(roofMat, boxAt(s.len, 0.7, depth, 0, mid, -roof.d0 - depth / 2, ROOF_TILT), at);
    put(roofTop, slab(path, 1, roof.d0, roof.d1, (d) => roofAt(roof, d) + 0.36, false, 4), at);
    const edge = roofAt(roof, roof.d0);
    put(girderMat, boxAt(s.len, 1.5, 0.5, 0, edge - 0.4, -roof.d0 - 0.25), at);
    for (let x = -s.len / 2 + 4.5; x < s.len / 2; x += 9) put(girderMat, boxAt(0.3, 0.8, depth - 0.6, x, mid - 0.75, -roof.d0 - depth / 2, ROOF_TILT), at);
    const lamps = Math.max(2, Math.round(s.len / 16));
    for (let i = 0; i < lamps; i++) {
      const lx = ((i + 0.5) / lamps - 0.5) * s.len;
      lampAt(at.clone().multiply(new Matrix4().makeTranslation(lx, edge - 1, -roof.d0 + 0.45)), true);
    }
  };
  /**
   * Un virage : les mêmes pièces qu'une tribune, balayées sur un quart de tour (escaliers rayonnants), pour fermer le
   * coin entre la tribune d'un côté et celle d'un but. Ses projecteurs n'ont pas de halo : ceux des tribunes suffisent.
   */
  const corner = (c: (typeof bowl.corners)[number]): void => {
    const shape = standShape(c.plan);
    const path = cornerPath(c);
    const N = 16;
    let row = 0;
    shape.tiers.forEach((t, i) => {
      put(crowdMat, sweepSteps(tierSteps(t, row), path, N));
      row += rowsOf(t.slope);
      if (i > 0) {
        const front = -(t.z0 + 1.05);
        put(wallMat, band(path, N, front, t.y0 - 2.65, t.y0 + 0.05));
        put(wallMat, slab(path, N, front, front + 0.9, () => t.y0 + 0.05));
        put(ledMat, band(path, N, front - 0.03, t.y0 - 1.875, t.y0 - 1.525));
      }
    });
    put(wallMat, band(path, N, -0.2, 0, WALL_H));
    put(wallMat, slab(path, N, -0.2, 0.2, () => WALL_H));
    put(boardMat, band(path, N, -0.22, 0.11, 1.21, false, 40));
    put(wallMat, band(path, N, shape.back, 0, shape.tall));
    const roof = shape.roof;
    if (!roof) return;
    put(roofMat, slab(path, N, roof.d0, roof.d1, (d) => roofAt(roof, d) - 0.35, true));
    put(roofTop, slab(path, N, roof.d0, roof.d1, (d) => roofAt(roof, d) + 0.36, false, 4));
    const edge = roofAt(roof, roof.d0);
    put(girderMat, band(path, N, roof.d0, edge - 1.15, edge + 0.35));
    put(girderMat, slab(path, N, roof.d0, roof.d0 + 0.5, () => edge - 1.15, true));
    // Les nervures sous le toit et les projecteurs : tournés vers l'axe du virage, comme ses marches.
    const facing = (t: number, d: number, y: number): Matrix4 => {
      const [x, z] = path(t, d);
      return new Matrix4().makeRotationY(-(c.t0 + (t * Math.PI) / 2)).setPosition(x, y, z);
    };
    const depth = roof.d1 - roof.d0;
    const mid = roofAt(roof, roof.d0 + depth / 2);
    for (const t of [1 / 3, 2 / 3]) put(girderMat, boxAt(0.3, 0.8, depth - 0.6, 0, 0, 0, ROOF_TILT), facing(t, roof.d0 + depth / 2, mid - 0.75));
    for (const t of [0.3, 0.7]) lampAt(facing(t, roof.d0 - 0.45, edge - 1), false);
  };
  for (const s of bowl.stands) stand(s);
  for (const c of bowl.corners) corner(c);
  // Le tunnel des joueurs, entre les deux bancs, dans le muret de la tribune côté caméra : sa bouche et sa toile.
  const near = bowl.stands.find((s) => s.role === 'near');
  if (near) {
    const at = placeOf(near);
    put(holeMat, new PlaneGeometry(4.6, 2.7).translate(0, 1.35, 0.26), at);
    put(wallMat, boxAt(5.4, 0.5, 0.6, 0, 2.95, 0.1), at);
    const canopy = keep(new MeshLambertMaterial({ color: new Color(home[0]).lerp(new Color('#2b3431'), 0.55), side: DoubleSide }));
    put(canopy, new CylinderGeometry(2.4, 2.4, 5.5, 18, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, 0, 3.01), at);
  }
  for (const [mat, geos] of parts) {
    // Les attributs que toutes les pièces partagent (les marches n'ont pas de normales, les boîtes pas d'escaliers…).
    const names = Object.keys(geos[0].attributes).filter((n) => geos.every((g) => g.getAttribute(n)));
    for (const g of geos) for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n);
    const merged = mergeGeometries(geos);
    if (merged) world.add(new Mesh(keep(merged), mat));
    else for (const g of geos) world.add(new Mesh(keep(g.clone()), mat));
    for (const g of geos) g.dispose();
  }
  if (layout.masts) {
    // Un petit stade n'a pas de toit partout pour porter les projecteurs : ils sont sur quatre pylônes aux coins.
    const mastGeo = keep(new CylinderGeometry(0.3, 0.45, 34, 8));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const mast = new Mesh(mastGeo, roofMat);
        mast.position.set(sx * (W / 2 + 15), 17, sz * (MID + 13));
        const head = new Group();
        head.position.set(sx * (W / 2 + 15), 34.5, sz * (MID + 13));
        head.lookAt(0, 0, 0);
        for (const [lx, ly] of [[-1.8, 0.6], [1.8, 0.6], [-1.8, -0.6], [1.8, -0.6]]) {
          const lamp = new Mesh(lampGeo, lampMat);
          lamp.scale.set(0.5, 1, 1);
          lamp.position.set(lx, ly, 0.3);
          head.add(lamp);
        }
        const glow = new Sprite(glowMat);
        glow.position.set(0, 0, 1);
        glow.scale.setScalar(15);
        const halo = haloOf(HALO.size * 1.15);
        halo.position.set(0, 0, 1.1);
        head.add(glow, halo);
        world.add(mast, head);
      }
    }
  }

  // --- Le ciel de nuit : un dégradé vers la lueur de la ville, quelques étoiles, et la ville tout autour ---
  // Dessinés après le reste : seuls les points que rien ne cache sont calculés.
  const skyDome = new Mesh(keep(nightSky(470, HORIZON)), keep(new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false })));
  skyDome.renderOrder = 2;
  const starGeo = keep(new BufferGeometry());
  const starAt: number[] = [];
  for (let i = 0; i < 260; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = 0.2 + Math.random() * 1.3;
    starAt.push(Math.cos(a) * Math.cos(up) * 460, Math.sin(up) * 460, Math.sin(a) * Math.cos(up) * 460);
  }
  starGeo.setAttribute('position', new BufferAttribute(new Float32Array(starAt), 3));
  const stars = new Points(starGeo, keep(new PointsMaterial({ color: '#c9d6ec', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.5, fog: false, depthWrite: false })));
  stars.renderOrder = 3;
  const cityMap = texture(paintSkyline(), true);
  cityMap.repeat.set(3, 1);
  const city = new Mesh(keep(new CylinderGeometry(330, 330, 70, 48, 1, true)), keep(new MeshBasicMaterial({ map: cityMap, alphaTest: 0.5, side: BackSide })));
  city.position.y = 27;
  city.renderOrder = 1;
  const nightOnly = [skyDome, stars, city];
  world.add(...nightOnly);

  return { nightOnly };
}
