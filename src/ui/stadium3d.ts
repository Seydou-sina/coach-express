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
  alongRoof, band, bowlOf, cornerPath, CURVE_ROWS, lattice, LATTICE_PANEL, latticeRise, nightSky, placeOf, rod, ROOF_TILT, roofAt, ROW, rowsOf, sideWall, slab,
  spanPath, splitStand, standShape, stays, stepOf, straightPath, sweepSteps, tierSteps, WALL_H, type Bar, type Path, type Roof, type StandPlace,
} from './stadiumMesh';
import { AISLE_EVERY, type StadiumPlan, type StadiumStyle, type Tier } from './stands';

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

/** La clarté d'une couleur, de 0 (noir) à 1 (blanc), telle que l'œil la perçoit. */
const lightness = (hex: string): number => {
  const c = new Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
};
/** Une couleur rapprochée d'une autre (en lumière : comme deux peintures mêlées). */
const toward = (from: string, to: string, k: number): string => `#${new Color(from).lerp(new Color(to), k).getHexString()}`;

/** Le béton des tribunes et de leurs côtés, selon l'allure du stade. */
const CONCRETE: Record<StadiumStyle['concrete'], [wall: string, side: string]> = {
  vert: ['#10231a', '#13261d'],
  gris: ['#1a1d20', '#1e2124'],
  brique: ['#2a1611', '#2f1a14'],
  bleu: ['#0f1828', '#121c2d'],
};
/** Le dessous du toit, sa tôle et sa poutre : sombres, clairs, ou teintés de la couleur du club. */
const ROOF: Record<Exclude<StadiumStyle['roof'], 'club'>, [under: string, top: string, girder: string]> = {
  sombre: ['#222c28', '#35413d', '#3b4843'],
  clair: ['#7c8482', '#b9bfbd', '#d3d8d6'],
};

/** Le nom du stade : la hauteur de ses lettres sur la poutre du toit (en mètres), et un nom au plus tous les tant de mètres. */
const SIGN_H = 1.4;
const SIGN_EVERY = 32;
/** La part de la tribune principale que couvrent les loges, à chaque niveau (0 à 3), et la largeur d'une loge. */
const LOGES_SPAN = [0, 0.4, 0.7, 1];
const LOGE_W = 5;
/** Pendant des travaux de places VIP ou de loges : la moitié de la largeur fermée au centre de la tribune principale. */
const WORKS_HALF = 22.5;
/** Ce que disent les bâches d'un chantier. */
const WORKS_TEXT = { stade: 'Agrandissement du stade', vip: 'Nouvelles places VIP', loges: 'Nouvelles loges' } as const;

/**
 * Le nom du stade, en capitales, sur un fond à la couleur du club entre deux filets clairs. L'image porte un nom ; elle
 * se répète le long de la poutre, un nom au moins tous les `SIGN_EVERY` mètres.
 */
function paintSign(name: string, back: string): HTMLCanvasElement {
  const h = 64;
  const font = `800 ${Math.round(h * 0.7)}px "Barlow Condensed", system-ui, sans-serif`;
  const [, probe] = canvasOf(4, 4);
  probe.font = font;
  const text = name.toUpperCase();
  const w = Math.min(2048, Math.ceil(Math.max(probe.measureText(text).width + 4 * h, (h * SIGN_EVERY) / SIGN_H)));
  const [c, g] = canvasOf(w, h);
  g.fillStyle = back;
  g.fillRect(0, 0, w, h);
  const ink = lightness(back) > 0.35 ? '#0d1114' : '#ffffff';
  g.fillStyle = ink;
  g.globalAlpha = 0.5;
  g.fillRect(0, 3, w, 2);
  g.fillRect(0, h - 5, w, 2);
  g.globalAlpha = 1;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2, w - 2 * h);
  return c;
}

/**
 * Une loge, la nuit : une baie vitrée éclairée d'une lumière chaude, des silhouettes à contre-jour, le garde-corps
 * sombre en bas et la cloison qui la sépare de sa voisine. L'image en porte deux, différentes.
 */
function paintLoges(): HTMLCanvasElement {
  const [c, g] = canvasOf(128, 32);
  const glow = g.createLinearGradient(0, 0, 0, 32);
  glow.addColorStop(0, '#fff1cf');
  glow.addColorStop(0.5, '#f2c27e');
  glow.addColorStop(1, '#b97c45');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 32);
  // Les silhouettes, debout ou assises, plus sombres que la lumière derrière elles.
  g.fillStyle = 'rgba(40, 24, 14, 0.75)';
  for (const [x, top] of [[9, 9], [17, 12], [27, 10], [44, 13], [71, 9], [80, 11], [99, 12], [112, 10]]) {
    g.beginPath();
    g.arc(x, top, 2.6, 0, Math.PI * 2);
    g.fill();
    g.fillRect(x - 3.5, top + 2.5, 7, 20 - top);
  }
  // Les montants des vitres, la cloison entre deux loges, le garde-corps.
  g.fillStyle = '#1b2025';
  for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 1, 32);
  g.fillRect(0, 0, 3, 32);
  g.fillRect(62, 0, 4, 32);
  g.fillRect(125, 0, 3, 32);
  g.fillRect(0, 0, 128, 2);
  g.fillRect(0, 22, 128, 10);
  return c;
}

/** La bâche d'un chantier : une toile claire, ce qu'on construit, et un liseré jaune et noir en bas. */
function paintTarp(text: string): HTMLCanvasElement {
  const [c, g] = canvasOf(512, 128);
  g.fillStyle = '#d9dcd6';
  g.fillRect(0, 0, 512, 128);
  g.save();
  g.beginPath();
  g.rect(0, 104, 512, 24);
  g.clip();
  g.fillStyle = '#f2c230';
  g.fillRect(0, 104, 512, 24);
  g.fillStyle = '#16191c';
  for (let x = -24; x < 512; x += 32) {
    g.beginPath();
    g.moveTo(x, 128);
    g.lineTo(x + 16, 128);
    g.lineTo(x + 40, 104);
    g.lineTo(x + 24, 104);
    g.fill();
  }
  g.restore();
  g.fillStyle = '#1d2329';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 44px "Barlow Condensed", system-ui, sans-serif';
  g.fillText('TRAVAUX', 256, 34, 480);
  g.font = '700 30px "Barlow Condensed", system-ui, sans-serif';
  g.fillText(text.toUpperCase(), 256, 76, 480);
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
  /** La foule des places VIP (sièges d'une autre couleur, plus souvent vides), s'il y en a. */
  vip: MeshBasicMaterial | null;
  /** Des gradins sans personne : ce qu'un chantier ferme. */
  closed: MeshBasicMaterial;
  boards: MeshBasicMaterial;
  /** La netteté des images vues de biais que permet la carte graphique (pour le nom du stade). */
  anisotropy: number;
}

/** Les pièces du stade que le match règle ensuite : celles qui ne se voient que par temps clair. */
export interface Stadium {
  nightOnly: Object3D[];
}

/** Construit le stade dans la scène (voir `bowlOf` pour sa forme) et rend ce que le match en règle ensuite. */
export function buildStadium(kit: StadiumKit): Stadium {
  const { world, keep, texture, lambert, layout, home } = kit;
  const style = layout.style;
  const crowdMat = kit.crowd;
  const awayMat = kit.away;
  const vipMat = kit.vip;
  const closedMat = kit.closed;
  const boardMat = kit.boards;
  /** Le béton des tribunes, et leurs côtés (vus d'un côté comme de l'autre). */
  const [wall, side] = CONCRETE[style.concrete];
  const wallMat = lambert(wall);
  const sideMat = keep(new MeshLambertMaterial({ color: side, side: DoubleSide }));
  const [under, top, girder] =
    style.roof === 'club' ? [toward(home[0], ROOF.sombre[0], 0.55), toward(home[0], ROOF.sombre[1], 0.45), toward(home[0], ROOF.sombre[2], 0.25)] : ROOF[style.roof];
  const roofMat = lambert(under);
  /** La poutre au bord du toit, qui porte les projecteurs, et les nervures dessous : de l'acier peint, plus clair. */
  const girderMat = lambert(girder);
  /** Le dessus du toit, en tôle nervurée : on le voit d'en haut dans le plan large. */
  const roofTop = keep(new MeshLambertMaterial({ color: top, map: texture(paintRoof(), true) }));
  /** Le noir d'une bouche de tunnel. */
  const holeMat = keep(new MeshBasicMaterial({ color: '#020403' }));
  // Des sources bien plus lumineuses que le blanc.
  const lampMat = keep(new MeshBasicMaterial({ color: '#fff6d8', fog: false }));
  lampMat.color.multiplyScalar(LAMP_GLOW);
  // Le bandeau lumineux entre deux étages : blanc, ou de la plus claire des deux couleurs du club.
  const bright = lightness(home[0]) >= lightness(home[1]) ? home[0] : home[1];
  const ledMat = keep(new MeshBasicMaterial({ color: style.band === 'club' ? bright : '#ffffff' }));
  ledMat.color.multiplyScalar(style.band === 'club' ? 1.6 : 2.2);
  /** Les loges, la nuit : leurs baies éclairées se voient de loin. */
  const logeMat = layout.loges > 0 ? keep(new MeshBasicMaterial({ map: texture(paintLoges(), true) })) : null;
  logeMat?.color.multiplyScalar(1.15);
  /** Le nom du stade sur la poutre du toit de la tribune principale (une enseigne éclairée, comme les panneaux). */
  const signCanvas = layout.name ? paintSign(layout.name, toward(home[0], '#000000', 0.25)) : null;
  const signMat = signCanvas ? keep(new MeshBasicMaterial({ map: texture(signCanvas, true) })) : null;
  if (signMat?.map) signMat.map.anisotropy = kit.anisotropy;
  /** La longueur d'un nom et de ce qui l'entoure, sur la poutre. */
  const signLen = signCanvas ? (signCanvas.width / signCanvas.height) * SIGN_H : 0;
  const works = layout.works;
  const tarpMat = works ? keep(new MeshLambertMaterial({ map: texture(paintTarp(WORKS_TEXT[works]), true), side: DoubleSide })) : null;
  const craneMat = works ? lambert('#d9a520') : null;
  const weightMat = works ? lambert('#5c605d') : null;
  const beaconMat = works ? keep(new MeshBasicMaterial({ color: '#ff2a1a', fog: false })) : null;
  beaconMat?.color.multiplyScalar(4);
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
  /** Des barres d'une même matière, section `w` × `h` (voir `rod`) : mâts, câbles, treillis, nervures courbes. */
  const bars = (mat: Material, list: Bar[], w: number, h: number, at?: Matrix4): void => {
    for (const [a, b] of list) put(mat, rod(a, b, w, h), at);
  };
  /** Le treillis dressé sur la poutre du bord d'un toit (s'il en a un), le long d'un tracé, en `panels` panneaux. */
  const truss = (path: Path, roof: Roof, edge: number, panels: number, at?: Matrix4): void => {
    if (roof.form !== 'treillis') return;
    const { posts, braces, chord } = lattice(path, roof.d0 + 0.25, edge + 0.35, edge + 0.35 + latticeRise(roof), panels);
    bars(girderMat, [...posts, ...braces], 0.28, 0.28, at);
    bars(girderMat, chord, 0.5, 0.45, at);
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
   * Une grue à tour, dans le repère d'une tribune en travaux : debout derrière elle, sa flèche passe au-dessus du toit
   * vers le terrain. Une tour, sa cabine, la flèche et sa contre-flèche lestée, un câble, deux feux rouges.
   */
  const crane = (at: Matrix4, x: number, z: number, height: number, reach: number): void => {
    if (!craneMat || !weightMat || !beaconMat) return;
    const turn = new Matrix4().makeTranslation(x, 0, z).multiply(new Matrix4().makeRotationY(0.35));
    const on = at.clone().multiply(turn);
    const jib = height + 2.4;
    put(craneMat, boxAt(1.7, height, 1.7, 0, height / 2, 0), on);
    put(craneMat, boxAt(2.8, 2.2, 2.8, 0, height + 1.1, 0), on);
    put(craneMat, boxAt(1.4, 1.8, 1.6, 1.9, height + 0.9, 1), on);
    put(craneMat, boxAt(1.1, 1.3, reach, 0, jib, reach / 2), on);
    put(craneMat, boxAt(1.1, 1, 13, 0, jib, -6.5), on);
    put(craneMat, boxAt(0.8, 6, 0.8, 0, jib + 3.6, 0), on);
    put(weightMat, boxAt(2.6, 2.6, 3, 0, jib - 1.6, -11.2), on);
    put(weightMat, boxAt(0.12, 16, 0.12, 0, jib - 8.6, reach * 0.62), on);
    put(beaconMat, boxAt(0.6, 0.6, 0.6, 0, jib + 6.9, 0), on);
    put(beaconMat, boxAt(0.6, 0.6, 0.6, 0, jib + 0.9, reach - 0.4), on);
  };
  /** La tribune qu'on agrandit pendant un chantier : celle derrière le but de droite, côté supporters du club. */
  const built = works === 'stade' ? bowl.stands.find((s) => s.role === 'end' && !s.away) ?? null : null;
  /**
   * Une tribune droite : ses étages en vraies marches (escaliers et vomitoires), le bandeau lumineux entre deux étages,
   * le muret et ses panneaux, le mur du fond, ses côtés s'ils sont à nu et, si elle en a un, son toit : la poutre du bord
   * et ses projecteurs, les nervures dessous, la tôle dessus. La tribune principale porte en plus le nom du stade, ses
   * places VIP (un bloc au centre de l'étage du bas) et ses loges (une galerie vitrée entre ses deux premiers étages). Un
   * chantier ferme toute une tribune, ou le centre de la tribune principale : des gradins vides, des bâches, une grue.
   */
  const stand = (s: StandPlace): void => {
    const at = placeOf(s);
    const shape = standShape(s.plan, layout.roofForm);
    const path = straightPath(s.len);
    const main = s.role === 'main';
    const shut = s === built ? s.len / 2 : main && (works === 'vip' || works === 'loges') ? WORKS_HALF : 0;
    const vipHalf = main && vipMat && layout.vip > 0 ? Math.min(AISLE_EVERY * layout.vip, s.len / 2 - 8) : 0;
    let row = 0;
    shape.tiers.forEach((t, i) => {
      const steps = tierSteps(t, row);
      const mat = crowdOf(s.away, i);
      const half = shut > 0 ? shut : i === 0 ? vipHalf : 0;
      const center = shut > 0 ? closedMat : (vipMat ?? mat);
      for (const [x0, x1, mid] of splitStand(s.len, half)) put(mid ? center : mat, sweepSteps(steps, spanPath(x0, x1), 1), at);
      row += rowsOf(t.slope);
      if (i === 0) vomitories(s.len, t, at, mat);
      else {
        put(wallMat, boxAt(s.len, 2.7, 0.9, 0, t.y0 - 1.3, t.z0 + 0.6), at);
        // Les loges : leur galerie vitrée, plus longue à chaque niveau ; le bandeau lumineux monte au-dessus d'elle.
        const glass = main && i === 1 && logeMat ? LOGES_SPAN[Math.min(layout.loges, 3)] * s.len : 0;
        put(ledMat, new PlaneGeometry(s.len, 0.35).translate(0, glass ? t.y0 - 0.42 : t.y0 - 1.7, t.z0 + 1.08), at);
        if (glass && logeMat) put(logeMat, tile(new PlaneGeometry(glass, 1.55), Math.max(1, Math.round(glass / (2 * LOGE_W))), 1).translate(0, t.y0 - 1.6, t.z0 + 1.08), at);
      }
    });
    put(wallMat, boxAt(s.len, WALL_H, 0.4, 0, WALL_H / 2, 0), at);
    put(boardMat, tile(new PlaneGeometry(s.len, 1.1), s.len / 40, 1).translate(0, 0.66, 0.22), at);
    put(wallMat, boxAt(s.len, shape.tall, 0.6, 0, shape.tall / 2, -shape.back - 0.3), at);
    if (s.sides) for (const sx of [-1, 1]) put(sideMat, sideWall(shape).translate((sx * s.len) / 2, 0, 0), at);
    // Le chantier : une bâche sur les panneaux de la tribune fermée, une grue derrière elle.
    if (shut > 0 && tarpMat) {
      const wide = Math.min(2 * shut, s.len);
      put(tarpMat, tile(new PlaneGeometry(wide, 1.2), Math.max(1, Math.round(wide / 10)), 1).translate(0, 0.66, 0.25), at);
      crane(at, s === built ? s.len * 0.18 : -14, -shape.back - 9, shape.tall + 24, shape.back + 13);
    }
    const roof = shape.roof;
    if (!roof) return;
    const depth = roof.d1 - roof.d0;
    const mid = roofAt(roof, roof.d0 + depth / 2);
    const curved = roof.lift > 0;
    const rows = curved ? CURVE_ROWS : 1;
    if (curved) {
      // Un toit courbe : sa tôle, par-dessous, suit la courbe ; son chant ferme ses deux bouts et son arrière.
      put(roofMat, slab(path, 1, roof.d0, roof.d1, (d) => roofAt(roof, d) - 0.35, true, 1, rows), at);
      for (const t of [0, 1]) bars(roofMat, alongRoof(path, t, roof, 0, rows), 0.12, 0.72, at);
      put(roofMat, boxAt(s.len, 0.72, 0.12, 0, roofAt(roof, roof.d1), -roof.d1), at);
    } else put(roofMat, boxAt(s.len, 0.7, depth, 0, mid, -roof.d0 - depth / 2, ROOF_TILT), at);
    put(roofTop, slab(path, 1, roof.d0, roof.d1, (d) => roofAt(roof, d) + 0.36, false, 4, rows), at);
    const edge = roofAt(roof, roof.d0);
    put(girderMat, boxAt(s.len, 1.5, 0.5, 0, edge - 0.4, -roof.d0 - 0.25), at);
    // Le nom du stade, sur toute la poutre de la tribune principale ; ses projecteurs pendent dessous.
    const named = main && signMat !== null;
    if (named && signMat) put(signMat, tile(new PlaneGeometry(s.len, SIGN_H), Math.max(1, Math.round(s.len / signLen)), 1).translate(0, edge - 0.4, -roof.d0 + 0.02), at);
    // Une grande bâche pend du toit devant la partie fermée.
    if (shut > 0 && tarpMat) {
      const wide = Math.min(2 * shut, s.len) * 0.8;
      put(tarpMat, tile(new PlaneGeometry(wide, wide / 4), Math.max(1, Math.round(wide / 32)), 1).translate(0, edge - 1.3 - wide / 8, -roof.d0 + 1.2), at);
    }
    // Les nervures, tous les neuf mètres : droites sous un toit plat ; sous un toit courbe, elles suivent sa courbe, et
    // d'autres la soulignent par-dessus (on les voit d'en haut).
    for (let x = -s.len / 2 + 4.5; x < s.len / 2; x += 9) {
      if (!curved) put(girderMat, boxAt(0.3, 0.8, depth - 0.6, x, mid - 0.75, -roof.d0 - depth / 2, ROOF_TILT), at);
      else {
        bars(girderMat, alongRoof(path, x / s.len + 0.5, roof, -0.75, 4, 0.3), 0.3, 0.8, at);
        bars(girderMat, alongRoof(path, x / s.len + 0.5, roof, 0.56, 6, 0.3), 0.35, 0.4, at);
      }
    }
    truss(path, roof, edge, Math.max(2, Math.round(s.len / LATTICE_PANEL)), at);
    if (roof.form === 'haubans') {
      const { masts, cables } = stays(s.len, roof);
      bars(girderMat, masts, 1.1, 1.1, at);
      bars(girderMat, cables, 0.22, 0.22, at);
    }
    const lamps = Math.max(2, Math.round(s.len / 16));
    for (let i = 0; i < lamps; i++) {
      const lx = ((i + 0.5) / lamps - 0.5) * s.len;
      lampAt(at.clone().multiply(new Matrix4().makeTranslation(lx, named ? edge - 1.75 : edge - 1, -roof.d0 + 0.45)), true);
    }
  };
  /**
   * Un virage : les mêmes pièces qu'une tribune, balayées sur un quart de tour (escaliers rayonnants), pour fermer le
   * coin entre la tribune d'un côté et celle d'un but. Ses projecteurs n'ont pas de halo : ceux des tribunes suffisent.
   */
  const corner = (c: (typeof bowl.corners)[number]): void => {
    const shape = standShape(c.plan, layout.roofForm);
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
    // Le mur du fond, vu du terrain comme du dehors (le survol en fait le tour).
    put(wallMat, band(path, N, shape.back, 0, shape.tall));
    put(wallMat, band(path, N, shape.back, 0, shape.tall, true));
    const roof = shape.roof;
    if (!roof) return;
    const rows = roof.lift > 0 ? CURVE_ROWS : 1;
    put(roofMat, slab(path, N, roof.d0, roof.d1, (d) => roofAt(roof, d) - 0.35, true, 1, rows));
    put(roofTop, slab(path, N, roof.d0, roof.d1, (d) => roofAt(roof, d) + 0.36, false, 4, rows));
    // Le chant de la tôle, à l'arrière : vue de dehors, elle a son épaisseur.
    const rear = roofAt(roof, roof.d1);
    put(roofMat, band(path, N, roof.d1, rear - 0.35, rear + 0.36, true));
    const edge = roofAt(roof, roof.d0);
    put(girderMat, band(path, N, roof.d0, edge - 1.15, edge + 0.35));
    put(girderMat, slab(path, N, roof.d0, roof.d0 + 0.5, () => edge - 1.15, true));
    truss(path, roof, edge, 5);
    // Les nervures sous le toit et les projecteurs : tournés vers l'axe du virage, comme ses marches.
    const facing = (t: number, d: number, y: number): Matrix4 => {
      const [x, z] = path(t, d);
      return new Matrix4().makeRotationY(-(c.t0 + (t * Math.PI) / 2)).setPosition(x, y, z);
    };
    const depth = roof.d1 - roof.d0;
    const mid = roofAt(roof, roof.d0 + depth / 2);
    for (const t of [1 / 3, 2 / 3]) {
      if (roof.lift > 0) {
        bars(girderMat, alongRoof(path, t, roof, -0.75, 4, 0.3), 0.3, 0.8);
        bars(girderMat, alongRoof(path, t, roof, 0.56, 6, 0.3), 0.35, 0.4);
      } else put(girderMat, boxAt(0.3, 0.8, depth - 0.6, 0, 0, 0, ROOF_TILT), facing(t, roof.d0 + depth / 2, mid - 0.75));
    }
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
