// Terrain en 3D : le même match que la vue 2D, filmé depuis la tribune.
// La position des joueurs et du ballon vient de `pitchSim.ts` ; ici, on construit le stade (pelouse, buts, tribunes,
// projecteurs), on anime des joueurs qui courent, plongent et sautent, et on déplace la caméra.
// Le rendu passe par three.js (WebGL). Ce fichier n'est chargé que si le joueur choisit une vue 3D.
// Tout ce qui est ici n'est que de l'affichage : le hasard utilisé ne change jamais le résultat.

import { useEffect, useRef } from 'react';
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, CustomBlending, CylinderGeometry, DepthTexture, DirectionalLight,
  DoubleSide, Fog, Group, HalfFloatType, HemisphereLight, Line, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, NoColorSpace, OneFactor, OneMinusSrcColorFactor, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, RepeatWrapping,
  RingGeometry, Scene as World, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer, WebGLRenderTarget,
  type Material, type Object3D, type Texture,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FocusPass, type FocusFilter } from './focusPass';
import { loadPlayerModel, SHADOW_LAYER, type PlayerModel } from './playerModel';
import { createGoalNet, DEPTH as NET_DEPTH } from './goalNet';
import { createLedBoards, type GoalShow } from './ledBoards';
import { AISLE_EVERY, crowdExcite, GOAL_S, liveCrowd, stadiumPlan, type CrowdUniforms, type Tier } from './stands';
import {
  band, bowlOf, cornerPath, nightSky, placeOf, ROOF_TILT, roofAt, ROW, rowsOf, sideWall, slab, standShape, stepOf, straightPath, sweepSteps, tierSteps, WALL_H,
  type StandPlace,
} from './stadiumMesh';
import { clamp, GESTURE_WINDOW, H, hexToRgb, isHeader, keeperKits, KICK_AFTER, KICK_BEFORE, kits, lerp, MID, MOVE_AFTER, MOVE_BEFORE, patternOf, RESULT_AT, runPitch, shotLift, SHOT_AT, W, type PitchProps, type Script, type Sim, type Weather } from './pitchSim';
import type { MoveName } from './moves';
import { appearanceOf, BEARDS, FACE_TRAITS, HAIR_STYLES, SKIN_TONES as SKIN, type Looked } from '../core/looks';
import { carrierOf, newDribble, stepDribble } from './dribble';
import { armbandOf } from './kit';
import { freshRig, placeRig, rubOf, type Limbs, type Pose, type Rig } from './rig';
import { modelIndexOf, PLAYER_MODEL_URLS } from './playerChoice';

interface Props extends PitchProps {
  /** Le terrain partagé avec la vue 2D : on change de vue sans que le jeu reparte de zéro. */
  simRef: { current: Sim | null };
  /** Caméra fixe en haut de la tribune, qui montre tout le terrain ; sinon la caméra de télévision suit le ballon. */
  wide: boolean;
  /** Le navigateur ne sait pas afficher de 3D : l'écran repasse à la vue 2D. */
  onFail: () => void;
}

/** Du terrain (0 à 105 en long, 0 à 68 en large) au monde 3D, centré sur le rond central. */
const wx = (x: number): number => x - W / 2;
const wz = (y: number): number => y - MID;

/** Les joueurs sont dessinés plus grands que nature : à cette distance, un vrai joueur ne serait qu'un point. */
const SCALE_TV = 1.5;
const SCALE_WIDE = 2;
const SCALE_CLOSE = 1.15;
/** En plein écran, la caméra est assez près pour montrer les joueurs presque à leur taille. */
const SCALE_CINEMA = 1.2;
/** Au-dessus de cette hauteur à l'écran (en pixels de l'image), un joueur est dessiné en entier ; en dessous, allégé. */
const DETAIL_PX = 150;
/** La finesse d'image la plus basse avant de couper les effets : 60 % de la définition de l'écran. */
const RES_MIN = 0.6;
/** Après un but, la caméra reste sur les filets ce temps-là (secondes), puis passe au plan serré sur le buteur. */
const HUG_AFTER = 0.8;
/** Le corner se filme du poteau de corner tant que le ballon n'en est pas parti de plus loin que cela (mètres). */
const FLAG_UNTIL = 12;

const BALL_R = 0.25;
/** Un gardien est dans sa surface (16,50 m de sa ligne, 20,15 m de part et d'autre de l'axe) : il y joue le ballon à la main. */
const inOwnBox = (side: 0 | 1, p: { x: number; y: number } | undefined): boolean =>
  !!p && (side === 0 ? p.x < 16.5 : p.x > W - 16.5) && Math.abs(p.y - H / 2) < 20.15;
/** Un joueur sur cinq est gaucher : c'est de ce pied-là qu'il conduit son ballon. Tiré de son numéro : le même à tous ses matchs. */
const leftFooted = (id: number): boolean => (id * 7 + 3) % 5 === 0;
/** Un joueur dont on ne sait rien (un match revu sans ses joueurs) : une apparence tirée de son seul numéro. */
const anyone = (id: number): Looked => ({ id, pos: 'M', age: 25, phy: 60 });
/** Combien de fois plus lumineux que le blanc sont les projecteurs. */
const LAMP_GLOW = 22;
/**
 * Le halo d'un projecteur, comme dans l'objectif d'une caméra : un grand éclat peint autour de lui (sa largeur en mètres,
 * sa force). Il remplace un post-traitement de treize passes sur toute l'image, pour le même effet à l'œil.
 */
const HALO = { size: 96, strength: 0.9 };
/**
 * Les modèles des joueurs, servis avec le jeu : les huit joueurs MakeHuman (un seul pour le joueur d'avant, « Man
 * Player », gardé pour comparer : voir playerChoice.ts) ; et le mannequin Xbot en secours, si aucun ne se charge.
 */
const PLAYER_MODELS = PLAYER_MODEL_URLS;
const FALLBACK_MODEL = `${import.meta.env.BASE_URL}models/joueur.glb`;
/** La couleur du ciel à l'horizon, la nuit : la lueur de la ville. Le brouillard lointain la prend par temps clair. */
const HORIZON = '#141d29';
/** La puissance de la rampe de projecteurs principale, par temps clair. */
const SUN = 2.1;

/** Les célébrations d'un but. */
const CHEERS: MoveName[] = ['joie', 'poings', 'poing'];

/** Le poids d'un geste calé sur le contact avec le ballon : il monte avant, culmine au contact, et s'efface après. */
const envelope = (from: number, before: number, after: number): number => clamp(Math.min((from + before) / 0.12, (after - from) / 0.15), 0, 1);

/**
 * Le geste d'une frappe, de son début (0) à sa fin (1) : la jambe s'arme vers l'arrière (valeurs négatives), touche le
 * ballon à 0,375, puis accompagne (valeurs positives).
 */
function kickCurve(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  if (p < 0.3) return -Math.sin((Math.PI * p) / 0.3) * 0.85;
  return Math.sin((Math.PI * (p - 0.3)) / 0.7) ** 0.8;
}

/**
 * Le compteur d'images s'affiche si l'adresse de la page le demande (« ?ips » à la fin) : de quoi juger la fluidité sur
 * n'importe quel appareil, sans outil.
 */
const METER = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('ips');

interface Stage {
  fit: () => void;
  /** Lance le test de l'image (voir `benchFrame`). */
  test: () => void;
  /** Ce que dit le compteur d'images : le rythme de la dernière demi-seconde, la part d'images lentes, la finesse tenue. */
  stats: () => string;
  draw: (sim: Sim, L: PitchProps, u: number, time: number, dt: number, step: number, wide: boolean, calm: boolean) => string;
  dispose: () => void;
}

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('Canevas indisponible');
  return [c, g];
}

/** Répète la texture d'une surface : `ru` fois en large, `rv` fois en haut. */
function tile<T extends BufferGeometry>(geo: T, ru: number, rv: number): T {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  return geo;
}

/** La texture de pelouse : couleur, relief et rugosité des brins (Grass001, ambientCG, licence CC0). */
const GRASS_MAPS = {
  color: `${import.meta.env.BASE_URL}textures/pelouse-couleur.jpg`,
  normal: `${import.meta.env.BASE_URL}textures/pelouse-relief.jpg`,
  rough: `${import.meta.env.BASE_URL}textures/pelouse-rugosite.jpg`,
};
/** La largeur couverte par une répétition de la texture de pelouse, en mètres. */
const GRASS_TILE = 2;

/**
 * Pose la vraie herbe sur la pelouse peinte : le relief et la rugosité des brins, et leur couleur, ramenée à sa moyenne
 * pour ne garder que le grain (plus clair, plus sombre, plus jaune) sans changer la teinte des bandes de tonte. Le grain
 * s'efface sur les lignes blanches. Sans les fichiers (hors ligne), la pelouse peinte reste telle quelle.
 */
function grassDetail(mat: MeshStandardMaterial, anisotropy: number, keep: (t: Texture) => Texture, ru: number, rv: number, pad: number): void {
  const loader = new TextureLoader();
  const load = (url: string, srgb: boolean): Promise<Texture> =>
    loader.loadAsync(url).then((t) => {
      keep(t);
      t.wrapS = t.wrapT = RepeatWrapping;
      t.repeat.set(ru, rv);
      t.anisotropy = anisotropy;
      if (srgb) t.colorSpace = SRGBColorSpace;
      return t;
    });
  Promise.all([load(GRASS_MAPS.color, true), load(GRASS_MAPS.normal, false), load(GRASS_MAPS.rough, false)])
    .then(([color, normal, rough]) => {
      // La couleur moyenne de la texture, en lumière linéaire : chaque brin est comparé à elle.
      const [, g] = canvasOf(16, 16);
      g.drawImage(color.image as CanvasImageSource, 0, 0, 16, 16);
      const px = g.getImageData(0, 0, 16, 16).data;
      const mean = [0, 0, 0];
      for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += ((px[i + k] / 255 + 0.055) / 1.055) ** 2.4;
      const gain = new Vector3(...mean.map((v) => (px.length / 4) / Math.max(1e-3, v)));
      mat.normalMap = normal;
      mat.normalScale.set(0.7, 0.7);
      mat.roughnessMap = rough;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.grainMap = { value: color };
        shader.uniforms.grainGain = { value: gain };
        // Les bandes de tonte : leur début et leur largeur dans l'image de la pelouse (douze bandes sur la longueur).
        shader.uniforms.mowFrom = { value: pad / (W + 2 * pad) };
        shader.uniforms.mowWidth = { value: W / 12 / (W + 2 * pad) };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vGrassWorld;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrassWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D grainMap;\nuniform vec3 grainGain;\nuniform float mowFrom;\nuniform float mowWidth;\nvarying vec3 vGrassWorld;')
          .replace(
            '#include <map_fragment>',
            [
              '#include <map_fragment>',
              // Le grain suit la répétition du relief ; il s'efface là où la peinture est claire (les lignes).
              // De près, les brins ; de loin, des plaques plus claires ou plus sombres, la même herbe vue quatre fois plus grand.
              'vec3 grain = texture2D( grainMap, vNormalMapUv ).rgb * grainGain;',
              'vec3 clump = texture2D( grainMap, vNormalMapUv * 0.23 + vec2( 0.37, 0.61 ) ).rgb * grainGain;',
              'grain *= mix( vec3( 1.0 ), clump, 0.55 );',
              'float chalk = smoothstep( 0.35, 0.7, dot( diffuseColor.rgb, vec3( 0.333 ) ) );',
              'diffuseColor.rgb *= mix( vec3( 1.0 ), grain, 0.6 * ( 1.0 - chalk ) );',
              // Le reflet de la tonte : les brins d'une bande sont couchés dans un sens, ceux de la suivante dans l'autre.
              // Vue dans le sens où ils se couchent, une bande paraît claire ; à contresens, sombre : les bandes
              // s'inversent quand la caméra passe d'un but à l'autre.
              'float lane = floor( ( vMapUv.x - mowFrom ) / mowWidth );',
              'float leaning = mod( lane, 2.0 ) < 0.5 ? 1.0 : -1.0;',
              'vec3 toEye = normalize( cameraPosition - vGrassWorld );',
              'float inside = step( mowFrom, vMapUv.x ) * step( vMapUv.x, 1.0 - mowFrom );',
              'diffuseColor.rgb *= 1.0 + 0.14 * leaning * toEye.x * inside * ( 1.0 - chalk );',
            ].join('\n'),
          );
      };
      mat.customProgramCacheKey = () => 'pelouse-grain';
      mat.needsUpdate = true;
    })
    .catch(() => {
      // Pas de texture de pelouse : le terrain peint suffit.
    });
}

/** La pelouse tondue en bandes et ses lignes à la craie, peintes une fois pour toutes. */
function paintPitch(pad: number, px: number): HTMLCanvasElement {
  const [c, g] = canvasOf((W + 2 * pad) * px, (H + 2 * pad) * px);
  g.scale(px, px);
  g.translate(pad, pad);
  g.fillStyle = '#175f37';
  g.fillRect(-pad, -pad, W + 2 * pad, H + 2 * pad);
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i % 2 === 0 ? '#218049' : '#1a6a3c';
    g.fillRect((i * W) / 12, 0, W / 12 + 0.06, H);
  }
  // Tonte croisée : des bandes plus discrètes dans l'autre sens.
  g.fillStyle = 'rgba(255,255,255,0.04)';
  for (let j = 0; j < 8; j += 2) g.fillRect(0, (j * H) / 8, W, H / 8);
  // Le grain de l'herbe vient de la texture de pelouse (voir `grassDetail`) : ici, seulement quelques irrégularités de
  // tonte à grande échelle.
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)';
    g.fillRect(-pad + Math.random() * (W + 2 * pad), -pad + Math.random() * (H + 2 * pad), 0.4 + Math.random() * 1.2, 0.4 + Math.random() * 1.6);
  }
  // L'herbe est usée devant les buts et dans le rond central.
  for (const [x, y, r] of [[4.5, MID, 7], [W - 4.5, MID, 7], [W / 2, MID, 5]]) {
    const worn = g.createRadialGradient(x, y, 0, x, y, r);
    worn.addColorStop(0, 'rgba(132,120,64,0.24)');
    worn.addColorStop(1, 'rgba(132,120,64,0)');
    g.fillStyle = worn;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // Les arbitres assistants usent l'herbe le long de leur moitié de ligne de touche, un peu à l'extérieur du terrain :
  // celui d'en face sur la moitié droite, celui du côté des bancs sur la moitié gauche.
  for (const [x0, y] of [[W / 2, -1.6], [0, H + 1.6]]) {
    const run = g.createLinearGradient(0, y - 0.9, 0, y + 0.9);
    run.addColorStop(0, 'rgba(132,120,64,0)');
    run.addColorStop(0.5, 'rgba(132,120,64,0.22)');
    run.addColorStop(1, 'rgba(132,120,64,0)');
    g.fillStyle = run;
    g.fillRect(x0 + 2, y - 0.9, W / 2 - 4, 1.8);
  }
  // Les lignes sont posées par-dessus, en vraies bandes (voir `chalkLines`).
  return c;
}

/** La largeur des lignes à la craie (mètres) : un peu plus que les 12 cm du règlement, pour qu'on les voie de loin. */
const CHALK = 0.15;

/**
 * Les lignes du terrain, en un seul maillage posé à plat dans le monde 3D : le contour, la ligne médiane et son rond, les
 * surfaces de réparation et de but, leurs arcs, les points de penalty et le point central, les quarts de cercle des
 * corners. Chaque trait est une bande de `CHALK` de large ; chaque point, un petit disque.
 */
function chalkLines(): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const at = (x: number, y: number): number => {
    pos.push(wx(x), 0, wz(y));
    return pos.length / 3 - 1;
  };
  /** Un trait suivant des points du terrain (x, y), fermé ou non. */
  const strip = (pts: [number, number][], closed = false): void => {
    const n = pts.length;
    const first = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const [x, y] = pts[i];
      const [px, py] = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const [nx, ny] = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      // La normale moyenne des deux segments voisins, pour des angles nets.
      let tx = nx - px;
      let ty = ny - py;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      let ox = -ty;
      let oy = tx;
      // Aux angles d'un rectangle, la bande s'élargit d'autant pour garder sa largeur sur les deux côtés.
      const [ax, ay] = [x - px, y - py];
      const al = Math.hypot(ax, ay) || 1;
      const miter = Math.max(0.5, Math.abs(ox * (-ay / al) + oy * (ax / al)) || 1);
      ox /= miter;
      oy /= miter;
      at(x - (ox * CHALK) / 2, y - (oy * CHALK) / 2);
      at(x + (ox * CHALK) / 2, y + (oy * CHALK) / 2);
    }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = first + i * 2;
      const b = first + ((i + 1) % n) * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  };
  const arc = (cx: number, cy: number, r: number, from: number, to: number, steps = 64): [number, number][] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / steps;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number];
    });
  const dot = (cx: number, cy: number, r: number): void => {
    const c = at(cx, cy);
    const ring = arc(cx, cy, r, 0, Math.PI * 2, 20).map(([x, y]) => at(x, y));
    for (let i = 0; i < 20; i++) idx.push(c, ring[i + 1], ring[i]);
  };
  const rect = (x0: number, y0: number, x1: number, y1: number): void =>
    strip([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], true);
  rect(0, 0, W, H);
  strip([[W / 2, 0], [W / 2, H]]);
  strip(arc(W / 2, MID, 9.15, 0, Math.PI * 2, 96).slice(0, 96), true);
  dot(W / 2, MID, 0.3);
  for (const side of [0, 1] as const) {
    const x0 = side === 0 ? 0 : W;
    const d = side === 0 ? 1 : -1;
    rect(x0, MID - 20.15, x0 + d * 16.5, MID + 20.15);
    rect(x0, MID - 9.16, x0 + d * 5.5, MID + 9.16);
    dot(x0 + d * 11, MID, 0.2);
    const open = Math.acos(5.5 / 9.15);
    strip(side === 0 ? arc(x0 + d * 11, MID, 9.15, -open, open, 32) : arc(x0 + d * 11, MID, 9.15, Math.PI - open, Math.PI + open, 32));
    for (const cy of [0, H]) {
      const from = side === 0 ? (cy === 0 ? 0 : -Math.PI / 2) : cy === 0 ? Math.PI / 2 : Math.PI;
      strip(arc(x0, cy, 1, from, from + Math.PI / 2, 12));
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(idx);
  return geo;
}

/** La foule : des rangées de spectateurs, pour beaucoup aux couleurs du club qui reçoit. */
function paintCrowd(home: [string, string]): HTMLCanvasElement {
  const [c, g] = canvasOf(512, 256);
  g.fillStyle = '#17231d';
  g.fillRect(0, 0, 512, 256);
  const others = ['#b9bdc1', '#3b4252', '#8b6f5a', '#c9a27e', '#2c3e50', '#7a8a99'];
  // Des spectateurs plus gros que nature, comme les joueurs : à leur vraie taille, la tribune ne serait qu'un gris uniforme.
  // Des couleurs un peu éteintes : de loin, une foule trop contrastée scintille.
  g.globalAlpha = 0.9;
  for (let row = 0; row < 8; row++) {
    // Le dossier des sièges, une rangée derrière l'autre.
    g.fillStyle = '#22312a';
    g.fillRect(0, row * 32 + 26, 512, 6);
    for (let col = 0; col < 32; col++) {
      const r = Math.random();
      if (r < 0.1) continue;
      // Chacun un peu décalé : une foule n'est jamais alignée au cordeau.
      const x = col * 16 + 8 + (Math.random() - 0.5) * 3;
      const y = row * 32 + (Math.random() - 0.5) * 3;
      g.fillStyle = r < 0.5 ? home[0] : r < 0.64 ? home[1] : others[Math.floor(Math.random() * others.length)];
      // Les épaules, puis la tête ; un supporter sur cinq lève les bras.
      g.beginPath();
      g.ellipse(x, y + 24, 6.5, 9, 0, Math.PI, 0);
      g.fill();
      if (Math.random() < 0.2) g.fillRect(x - 7, y + 6, 2.4, 12), g.fillRect(x + 4.6, y + 6, 2.4, 12);
      g.fillStyle = SKIN[Math.floor(Math.random() * SKIN.length)];
      g.beginPath();
      g.arc(x, y + 10, 4.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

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
    const tall = Math.random() < 0.08;
    const h = tall ? 120 + Math.random() * 90 : 18 + Math.random() * 70;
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

/** Une maille du filet : quatre cordes fines, et un nœud plus épais à chaque coin. */
function paintNet(): HTMLCanvasElement {
  const [c, g] = canvasOf(128, 128);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.strokeRect(0, 0, 128, 128);
  g.fillStyle = '#ffffff';
  for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128]]) {
    g.beginPath();
    g.arc(x, y, 6, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

/**
 * Le ballon classique : douze pentagones noirs et vingt hexagones blancs, séparés par leurs coutures. Chaque point de
 * l'image est rangé dans le panneau dont le centre est le plus proche sur la sphère (les pentagones, plus petits, sont
 * aux douze sommets d'un icosaèdre ; les hexagones, au centre de ses vingt faces). Avec ses couleurs, son relief : les
 * coutures se creusent entre des panneaux bombés.
 */
function paintBall(): [HTMLCanvasElement, HTMLCanvasElement] {
  const BW = 512;
  const BH = 256;
  const [c, g] = canvasOf(BW, BH);
  const [r, gr] = canvasOf(BW, BH);
  const PHI = (1 + Math.sqrt(5)) / 2;
  const unit = (v: number[]): number[] => {
    const n = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / n, v[1] / n, v[2] / n];
  };
  const signs = [-1, 1];
  const pentagons: number[][] = [];
  const hexagons: number[][] = [];
  for (const a of signs) {
    for (const b of signs) {
      pentagons.push(unit([0, a, b * PHI]), unit([a, b * PHI, 0]), unit([a * PHI, 0, b]));
      hexagons.push(unit([0, a / PHI, b * PHI]), unit([a / PHI, b * PHI, 0]), unit([a * PHI, 0, b / PHI]));
      for (const d of signs) hexagons.push(unit([a, b, d]));
    }
  }
  const img = g.createImageData(BW, BH);
  const relief = gr.createImageData(BW, BH);
  for (let y = 0; y < BH; y++) {
    const theta = ((y + 0.5) / BH) * Math.PI;
    for (let x = 0; x < BW; x++) {
      const phi = ((x + 0.5) / BW) * Math.PI * 2;
      const p = [-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)];
      // L'écart à chaque centre, rapporté à la taille du panneau : le plus petit désigne le panneau, le suivant la couture.
      let best = 9;
      let next = 9;
      let dark = false;
      const see = (centre: number[], size: number, black: boolean): void => {
        const d = Math.acos(Math.max(-1, Math.min(1, p[0] * centre[0] + p[1] * centre[1] + p[2] * centre[2]))) / size;
        if (d < best) {
          next = best;
          best = d;
          dark = black;
        } else if (d < next) next = d;
      };
      for (const v of pentagons) see(v, 0.35, true);
      for (const v of hexagons) see(v, 0.415, false);
      const edge = next - best;
      const seam = edge < 0.045;
      const tone = seam ? 0x9a : dark ? 0x18 : 0xf6;
      const k = (y * BW + x) * 4;
      img.data[k] = tone;
      img.data[k + 1] = tone + (dark || seam ? 4 : 0);
      img.data[k + 2] = tone;
      img.data[k + 3] = 255;
      // Le relief : creux à la couture, il remonte vers le milieu du panneau.
      const h = Math.round(255 * Math.min(1, Math.max(0, (edge - 0.01) / 0.12)) ** 0.6);
      relief.data[k] = relief.data[k + 1] = relief.data[k + 2] = h;
      relief.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  gr.putImageData(relief, 0, 0);
  return [c, r];
}

function paintCross(): HTMLCanvasElement {
  const [c, g] = canvasOf(32, 32);
  g.fillStyle = '#ffffff';
  g.fillRect(12, 2, 8, 28);
  g.fillRect(2, 12, 28, 8);
  return c;
}


function buildStage(canvas: HTMLCanvasElement, first: PitchProps): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  // Les fortes lumières s'écrasent en douceur au lieu de saturer, sans dénaturer les couleurs des maillots.
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;

  /** Tout ce qu'il faudra rendre à la carte graphique en quittant le match. */
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    trash.push(x);
    return x;
  };
  const texture = (c: HTMLCanvasElement, repeat = false): CanvasTexture => {
    const t = keep(new CanvasTexture(c));
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
    return t;
  };
  const lambert = (color: string): MeshLambertMaterial => keep(new MeshLambertMaterial({ color }));

  const world = new World();
  world.background = new Color(HORIZON);
  world.fog = new Fog(HORIZON, 150, 430);
  const cam = new PerspectiveCamera(30, 111 / 72, 1, 600);

  // --- Le post-traitement : il ne sert qu'aux plans serrés, pour leur flou d'arrière-plan. Le plan large se dessine
  // directement : c'est un tiers du temps d'une image de gagné. ---
  // L'image y garde sa profondeur dans une texture : le flou la lit (voir `FocusPass`).
  const composer = new EffectComposer(
    renderer,
    keep(new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(4, 4) })),
  );
  // Le flou d'arrière-plan ne sert que dans les plans serrés (ralenti, buteur, coup de pied arrêté).
  const focus = new FocusPass(cam, { focus: 30, aperture: 0.0003, maxblur: 0.012 });
  focus.enabled = false;
  // Les noms, les cartons et la croix du soigneur se dessinent par-dessus l'image, après le flou : ils restent nets.
  const overlay = new World();
  const above = new RenderPass(overlay, cam);
  above.clear = false;
  const passes = [new RenderPass(world, cam), focus, above, new OutputPass()];
  for (const p of passes) composer.addPass(p);
  /** Qualité du rendu : 1 = tout, 0 = sans ombres et en définition simple. Elle baisse si l'appareil peine. */
  let quality = 1;
  /** Le flou d'arrière-plan est permis : il saute le premier si l'appareil peine pendant un plan serré. */
  let blurOk = true;
  let focusAt = 30;
  /**
   * La finesse de l'image (de RES_MIN à 1, part de la définition de l'écran) : elle baisse par petites marches quand les
   * images tardent, et remonte doucement quand il y a de la marge. `pace` : la durée moyenne d'une image (secondes) ;
   * `slow` et `fast` : depuis combien de temps elle est trop longue, ou assez courte ; `warm` : le temps écoulé depuis
   * le dernier changement ; `since` : depuis la dernière baisse.
   */
  let res = 1;
  let pace = 1 / 60;
  let slow = 0;
  let fast = 0;
  let warm = 0;
  let since = 0;
  let drawnAt = 0;
  /**
   * Le compteur d'images : depuis son dernier relevé, le nombre d'images, leur durée totale (ms), celles qui ont tardé
   * (plus de 20 ms, soit moins de 50 par seconde), et ce qu'il affiche.
   */
  const meter = { frames: 0, time: 0, slow: 0, text: '' };
  /** La finesse la plus haute permise (elle descend si une remontée a échoué), et le temps depuis la dernière remontée. */
  let cap = 1;
  let raised = Infinity;
  /** Le test de l'image est en cours (voir `bench`) : le match continue, mais c'est le test qui dessine. */
  let testing = false;
  /**
   * Le test de l'image impose un plan serré (derrière le ballon, comme pour un coup franc), avec ou sans le flou, pour
   * mesurer le moment le plus coûteux du match sans attendre qu'il arrive.
   */
  let benchTight = false;
  let benchBlur = false;
  const benchSpot = new Vector3();

  // --- La lumière des projecteurs ---
  // Le reflet du stade : une petite scène de lumière (le ciel de nuit, quatre rampes de projecteurs, la pelouse), dont la
  // carte graphique tire une fois pour toutes une image de reflets. Seuls les objets qui brillent la reçoivent (le ballon,
  // les poteaux et les tubes des buts, les tenues et la peau des joueurs) : la pelouse et les tribunes, qui couvrent
  // presque toute l'image, n'en ont pas besoin, et ce calcul y coûterait cher (4 ms par image sur une petite carte
  // graphique).
  const shine = ((): Texture => {
    const room = new World();
    room.background = new Color('#0a1520');
    const pitchGlow = new Mesh(new PlaneGeometry(400, 400), new MeshBasicMaterial({ color: new Color('#1f6a3c').multiplyScalar(0.55) }));
    pitchGlow.rotation.x = -Math.PI / 2;
    pitchGlow.position.y = -6;
    room.add(pitchGlow);
    const lamp = new MeshBasicMaterial({ color: new Color('#fff6e6').multiplyScalar(9) });
    for (const [x, z] of [[70, 50], [-70, 50], [70, -50], [-70, -50]]) {
      const bank = new Mesh(new BoxGeometry(26, 5, 2), lamp);
      bank.position.set(x, 42, z);
      bank.lookAt(0, 0, 0);
      room.add(bank);
    }
    const pmrem = new PMREMGenerator(renderer);
    const made = keep(pmrem.fromScene(room, 0.03).texture);
    pmrem.dispose();
    room.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        (o.material as Material).dispose();
      }
    });
    return made;
  })();
  world.add(new HemisphereLight('#e6f0ff', '#1c3d29', 1.25));
  // Quatre rampes de projecteurs : une seule porte les ombres, les trois autres débouchent les joueurs de tous les côtés.
  for (const [x, z] of [[62, 48], [-62, -48], [62, -48]]) {
    const fill = new DirectionalLight('#eef3ff', 0.75);
    fill.position.set(x, 50, z);
    world.add(fill);
  }
  const sun = new DirectionalLight('#ffffff', SUN);
  sun.position.set(-34, 62, 44);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -66;
  sun.shadow.camera.right = 66;
  sun.shadow.camera.top = 50;
  sun.shadow.camera.bottom = -50;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 190;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  // Les ombres des joueurs viennent de leur double allégé, que seule cette lumière voit.
  sun.shadow.camera.layers.enable(SHADOW_LAYER);
  /**
   * Les ombres suivent le plan : la lumière qui les porte ne couvre que la part du terrain que la caméra voit (plus une
   * marge), et ses 2048 points y sont d'autant plus serrés : nettes dans un plan serré, comme avant dans le plan large.
   * Ses bords et sa taille sont calés sur une grille : les ombres ne scintillent pas quand la caméra bouge.
   */
  const shadowCam = sun.shadow.camera;
  const ray = new Vector3();
  const seen = new Vector3();
  const fitShadow = (): void => {
    cam.updateMatrixWorld();
    sun.updateMatrixWorld();
    shadowCam.position.setFromMatrixPosition(sun.matrixWorld);
    shadowCam.lookAt(sun.target.position);
    shadowCam.updateMatrixWorld();
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    // Là où les coins et le centre de l'image touchent la pelouse (au plus loin, le bout du stade), au sol et à hauteur
    // d'homme : la lumière doit couvrir tout ce qui peut porter une ombre dans le champ.
    for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ray.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
      const d = ray.y < -0.02 ? Math.min(-cam.position.y / ray.y, 160) : 160;
      seen.copy(cam.position).addScaledVector(ray, d);
      seen.x = clamp(seen.x, -W / 2 - 12, W / 2 + 12);
      seen.z = clamp(seen.z, -H / 2 - 12, H / 2 + 12);
      for (const y of [0, 3]) {
        seen.y = y;
        const p = ray.copy(seen).applyMatrix4(shadowCam.matrixWorldInverse);
        x0 = Math.min(x0, p.x);
        x1 = Math.max(x1, p.x);
        y0 = Math.min(y0, p.y);
        y1 = Math.max(y1, p.y);
      }
    }
    // Une marge de 6 m, une taille arrondie à 8 m près, et des bords posés sur la grille des points de l'ombre.
    const size = Math.ceil((Math.max(x1 - x0, y1 - y0) + 12) / 8) * 8;
    const texel = size / sun.shadow.mapSize.x;
    const cx = Math.round((x0 + x1) / 2 / texel) * texel;
    const cy = Math.round((y0 + y1) / 2 / texel) * texel;
    shadowCam.left = cx - size / 2;
    shadowCam.right = cx + size / 2;
    shadowCam.bottom = cy - size / 2;
    shadowCam.top = cy + size / 2;
    shadowCam.updateProjectionMatrix();
  };
  world.add(sun);
  trash.push(sun.shadow);

  // --- La pelouse ---
  const PAD = 9;
  const around = new Mesh(keep(new PlaneGeometry(520, 520)), lambert('#0d2a1b'));
  around.rotation.x = -Math.PI / 2;
  around.position.y = -0.03;
  world.add(around);
  // Les bandes de tonte et les lignes sont peintes ; le grain, le relief et le reflet des brins viennent d'une vraie
  // texture de pelouse (Grass001, ambientCG, CC0), répétée tous les deux mètres. Elle arrive un peu après le terrain.
  const turf = keep(new MeshStandardMaterial({ map: texture(paintPitch(PAD, 16)), roughness: 0.95, metalness: 0 }));
  const grass = new Mesh(keep(new PlaneGeometry(W + 2 * PAD, H + 2 * PAD)), turf);
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  world.add(grass);
  grassDetail(turf, renderer.capabilities.getMaxAnisotropy(), (t) => keep(t), (W + 2 * PAD) / GRASS_TILE, (H + 2 * PAD) / GRASS_TILE, PAD);
  // Les lignes à la craie : de vraies bandes posées sur l'herbe, nettes de près comme de loin, qui reçoivent les ombres.
  const chalk = new Mesh(keep(chalkLines()), keep(new MeshStandardMaterial({ color: '#eef1ee', roughness: 0.9, metalness: 0, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  chalk.position.y = 0.004;
  chalk.receiveShadow = true;
  world.add(chalk);

  // --- Les buts, leurs filets, les poteaux de corner ---
  const white = keep(new MeshStandardMaterial({ color: '#f4f6f5', roughness: 0.35, metalness: 0.1, envMap: shine, envMapIntensity: 0.6 }));
  const netMap = texture(paintNet(), true);
  const postGeo = keep(new CylinderGeometry(0.1, 0.1, 2.44, 10));
  const barGeo = keep(new CylinderGeometry(0.1, 0.1, 7.52, 10));
  const sideNet = keep(tile(new PlaneGeometry(NET_DEPTH, 2.44), 7, 8));
  // L'armature du fond, plus fine et un peu grise : les tubes qui tiennent le filet.
  const frame = keep(new MeshStandardMaterial({ color: '#c9ced1', roughness: 0.45, metalness: 0.3, envMap: shine, envMapIntensity: 0.6 }));
  const tubeAcross = keep(new CylinderGeometry(0.035, 0.035, 7.32, 8));
  const tubeBack = keep(new CylinderGeometry(0.035, 0.035, NET_DEPTH, 8));
  const tubeUp = keep(new CylinderGeometry(0.035, 0.035, 2.44, 8));
  const goals = ([0, 1] as const).map((side) => {
    const gx = side === 0 ? -W / 2 : W / 2;
    const d = side === 0 ? -1 : 1;
    // Un vrai maillage : seules les cordes se dessinent (leurs bords lissés par l'anticrénelage), et elles portent leur
    // ombre sur la pelouse.
    const mat = keep(new MeshBasicMaterial({ map: netMap, color: '#cfd5d8', alphaTest: 0.05, alphaToCoverage: true, side: DoubleSide }));
    for (const z of [-3.66, 3.66]) {
      const post = new Mesh(postGeo, white);
      post.position.set(gx, 1.22, z);
      post.castShadow = true;
      // Les côtés du filet, tendus entre le poteau et le tube du fond.
      const flank = new Mesh(sideNet, mat);
      flank.position.set(gx + (d * NET_DEPTH) / 2, 1.22, z);
      flank.castShadow = true;
      // Le tube du haut, du poteau vers le fond, et le montant du fond.
      const roofTube = new Mesh(tubeBack, frame);
      roofTube.rotation.z = Math.PI / 2;
      roofTube.position.set(gx + (d * NET_DEPTH) / 2, 2.44, z);
      const upright = new Mesh(tubeUp, frame);
      upright.position.set(gx + d * NET_DEPTH, 1.22, z);
      const groundTube = new Mesh(tubeBack, frame);
      groundTube.rotation.z = Math.PI / 2;
      groundTube.position.set(gx + (d * NET_DEPTH) / 2, 0.035, z);
      world.add(post, flank, roofTube, upright, groundTube);
    }
    const bar = new Mesh(barGeo, white);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, 2.44, 0);
    bar.castShadow = true;
    // Les tubes du fond, en haut et au sol.
    for (const y of [2.44, 0.035]) {
      const across = new Mesh(tubeAcross, frame);
      across.rotation.x = Math.PI / 2;
      across.position.set(gx + d * NET_DEPTH, y, 0);
      world.add(across);
    }
    // Le toit et le fond : une toile qui se creuse sous le ballon.
    const net = createGoalNet(gx, d, mat);
    net.mesh.castShadow = true;
    keep(net);
    world.add(bar, net.mesh);
    return { net, mat };
  });
  const poleGeo = keep(new CylinderGeometry(0.05, 0.05, 1.6, 6));
  const flagGeo = keep(new PlaneGeometry(0.6, 0.4));
  const flagMat = keep(new MeshBasicMaterial({ color: '#ffc857', side: DoubleSide }));
  for (const x of [-W / 2, W / 2]) {
    for (const z of [-MID, MID]) {
      const pole = new Mesh(poleGeo, white);
      pole.position.set(x, 0.8, z);
      const flag = new Mesh(flagGeo, flagMat);
      flag.position.set(x - Math.sign(x) * 0.3, 1.4, z);
      world.add(pole, flag);
    }
  }

  /** Le stade et les abords du terrain (tribunes, projecteurs, bancs, photographes) : de cet enfant de la scène au suivant. */
  const stadiumFrom = world.children.length;
  // --- Le stade : des tribunes à la mesure de ses places, la foule, les panneaux et les projecteurs ---
  const home = first.colors[0];
  const arena = first.stadium;
  const num = (x: number | undefined, lo: number, hi: number, dflt: number): number => (Number.isFinite(x) ? clamp(x!, lo, hi) : dflt);
  const capacity = num(arena?.capacity, 500, 120000, 20000);
  const layout = stadiumPlan(capacity);
  // Pas de netteté forcée sur la foule : vue de biais et de loin, elle doit se fondre en une masse de couleurs.
  const crowdTexture = (colors: [string, string]): CanvasTexture => {
    const t = texture(paintCrowd(colors), true);
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return t;
  };
  // La foule vit : places vides selon l'affluence, supporters qui se lèvent sur une occasion et sautent sur un but.
  // Les sièges sont aux couleurs du club qui reçoit ; les visiteurs ont leur tribune, derrière un but.
  const seatColor = new Color(home[0]).multiplyScalar(0.55);
  const crowdTime = { value: 0 };
  const homeCrowd: CrowdUniforms = { crowdTime, crowdExcite: { value: 0 }, crowdFill: { value: num(arena?.fill, 0.05, 1, 0.88) }, crowdSeat: { value: seatColor } };
  const awayCrowd: CrowdUniforms = { crowdTime, crowdExcite: { value: 0 }, crowdFill: { value: num(arena?.away, 0.05, 1, 0.6) }, crowdSeat: { value: seatColor } };
  const crowdMat = keep(new MeshBasicMaterial({ map: crowdTexture(home) }));
  liveCrowd(crowdMat, homeCrowd);
  const awayMat = keep(new MeshBasicMaterial({ map: crowdTexture(first.colors[1]) }));
  liveCrowd(awayMat, awayCrowd);
  /** L'enthousiasme des supporters de chaque équipe après un but : 1 au but, puis il retombe. */
  const cheer = [0, 0];
  // Les panneaux LED : redessinés pendant le match (messages, sponsors, but), un peu plus lumineux que le reste.
  const ledBoards = createLedBoards(home, kits(first.colors));
  const ledMap = texture(ledBoards.canvas, true);
  const boardMat = keep(new MeshBasicMaterial({ map: ledMap }));
  boardMat.color.multiplyScalar(1.25);
  /** Le but que fêtent les panneaux : le même objet tant que la fête dure. */
  let ledGoal: GoalShow | null = null;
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
  const haloOf = (size = HALO.size): Sprite => {
    const halo = new Sprite(haloMat);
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
  /** Un projecteur, tourné vers le terrain (l'axe z de `at`) : son caisson avec les pièces du stade, sa lueur, son halo. */
  const lampAt = (at: Matrix4, halo: boolean): void => {
    put(lampMat, lampGeo.clone().rotateX(0.5), at);
    const glow = new Sprite(glowMat);
    glow.position.set(0, 0, 0.4).applyMatrix4(at);
    glow.scale.setScalar(13);
    world.add(glow);
    if (halo) {
      const h = haloOf();
      h.position.set(0, 0, 0.5).applyMatrix4(at);
      world.add(h);
    }
  };
  const bowl = bowlOf(layout);
  /** L'étage du bas reçoit-il les visiteurs ? Sa foule porte leurs couleurs. */
  const crowdOf = (away: boolean, i: number): MeshBasicMaterial => (away && i === 0 ? awayMat : crowdMat);
  /**
   * Les vomitoires d'un étage assez haut : les entrées des spectateurs, au pied d'un escalier sur deux. Une bouche noire
   * à mi-hauteur des gradins, son linteau, et deux murets qui descendent le long des marches de part et d'autre.
   */
  const vomitories = (len: number, t: Tier, at: Matrix4): void => {
    const n = rowsOf(t.slope);
    if (n < 10) return;
    const r = Math.round(n * 0.4);
    const { dy, dd } = stepOf(t);
    const y = t.y0 + r * dy;
    const d = -t.z0 + r * dd;
    for (let x = AISLE_EVERY; x < len / 2 - 4; x += 2 * AISLE_EVERY) {
      for (const sx of [-1, 1]) {
        const cx = sx * x;
        put(holeMat, new PlaneGeometry(3.2, 2.5).translate(cx, y + 1.25, -d + 0.02), at);
        put(wallMat, boxAt(4, 0.4, 0.6, cx, y + 2.7, -d + 0.1), at);
        for (const side of [-1, 1]) put(wallMat, boxAt(0.35, 1.1, 2 * ROW, cx + side * 1.78, y - 0.25, -d + 1.04, Math.PI / 6), at);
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
      if (i === 0) vomitories(s.len, t, at);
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

  // --- Autour du terrain : les bancs de touche et les photographes ---
  // Ils sont à l'échelle des joueurs (plus grands que nature, comme eux) : on les redimensionne à chaque image.
  const figTorso = keep(new CapsuleGeometry(0.2, 0.42, 4, 8));
  const figHead = keep(new SphereGeometry(0.12, 10, 8));
  const legGeo = keep(new CapsuleGeometry(0.085, 0.6, 3, 6));
  const trousers = lambert('#1d232b');
  const faces = SKIN.map((c) => lambert(c));
  /** Une silhouette, tournée vers -z : debout, assise ou à genoux. */
  const figure = (top: Material, pose: 'stand' | 'sit' | 'kneel'): Group => {
    const f = new Group();
    const torso = new Mesh(figTorso, top);
    const head = new Mesh(figHead, faces[Math.floor(Math.random() * faces.length)]);
    const legs = [new Mesh(legGeo, trousers), new Mesh(legGeo, trousers)];
    const hip = pose === 'stand' ? 0.78 : pose === 'sit' ? 0.47 : 0.42;
    torso.position.y = hip + 0.38;
    head.position.y = hip + 0.86;
    legs.forEach((leg, i) => {
      const lx = i === 0 ? -0.11 : 0.11;
      if (pose === 'stand') leg.position.set(lx, 0.39, 0);
      else if (pose === 'sit') {
        // Les cuisses à plat sur le banc, les jambes ramenées : on ne voit que les cuisses.
        leg.rotation.x = Math.PI / 2;
        leg.position.set(lx, hip, -0.3);
      } else {
        // Un genou à terre, l'autre jambe pliée devant.
        leg.rotation.x = i === 0 ? Math.PI / 2 : 0.2;
        leg.position.set(lx, i === 0 ? 0.1 : 0.3, i === 0 ? 0.2 : -0.25);
      }
    });
    f.add(torso, head, ...legs);
    return f;
  };
  /** Les tenues des remplaçants, aux couleurs de leur équipe (voir `dressTeams`). */
  const benchMat = [lambert('#ffffff'), lambert('#ffffff')];
  const coachMat = lambert('#1f2933');
  const plexi = keep(new MeshStandardMaterial({ color: '#cfe3ea', transparent: true, opacity: 0.32, roughness: 0.1, depthWrite: false }));
  const dugoutWall = lambert('#2b3a33');
  /** Les bancs : celui de l'équipe à domicile à gauche de la ligne médiane, du côté où entrent les remplaçants. */
  const dugouts = ([0, 1] as const).map((s) => {
    const g = new Group();
    const seat = new Mesh(keep(new BoxGeometry(5.6, 0.45, 0.55)), dugoutWall);
    seat.position.set(0, 0.22, 0.25);
    const back = new Mesh(keep(new BoxGeometry(6, 2.1, 0.12)), dugoutWall);
    back.position.set(0, 1.05, 0.75);
    const roof = new Mesh(keep(new BoxGeometry(6, 0.08, 2)), plexi);
    roof.position.set(0, 2.1, -0.15);
    g.add(seat, back, roof);
    for (const sx of [-3, 3]) {
      const side = new Mesh(keep(new PlaneGeometry(2, 2.1)), plexi);
      side.rotation.y = Math.PI / 2;
      side.position.set(sx, 1.05, -0.15);
      g.add(side);
    }
    for (let i = 0; i < 7; i++) {
      const sub = figure(benchMat[s], 'sit');
      sub.position.set(-2.4 + i * 0.8, 0, 0.3);
      g.add(sub);
    }
    // L'entraîneur, debout dans sa zone technique.
    const coach = figure(coachMat, 'stand');
    coach.position.set(s === 0 ? 1.6 : -1.6, 0, -1.7);
    g.add(coach);
    world.add(g);
    return g;
  });
  const vests = [lambert('#f59e0b'), lambert('#facc15'), lambert('#f97316')];
  const lensGeo = keep(new CylinderGeometry(0.06, 0.07, 0.3, 8));
  const bodyGeo = keep(new BoxGeometry(0.16, 0.14, 0.14));
  /** Les photographes, à genoux derrière les buts, l'objectif vers la surface. */
  const snappers = [-1, 1].flatMap((d) =>
    [-12.5, -9.5, -6.5, 6.5, 9.5, 12.5].map((pz, i) => {
      const f = figure(vests[i % vests.length], 'kneel');
      const cam = new Group();
      const box = new Mesh(bodyGeo, trousers);
      const lens = new Mesh(lensGeo, trousers);
      lens.rotation.x = Math.PI / 2;
      lens.position.z = -0.2;
      cam.add(box, lens);
      cam.position.set(0, 1.18, -0.12);
      f.add(cam);
      world.add(f);
      return { f, d, z: pz };
    }),
  );
  const stadiumTo = world.children.length;

  // --- Les joueurs ---
  let kitKey = '';
  const cloth = (color = '#ffffff'): MeshStandardMaterial => keep(new MeshStandardMaterial({ color, roughness: 0.82 }));
  const shirtMat = [cloth(), cloth()];
  const shortsMat = [cloth(), cloth()];
  const socksMat = [cloth(), cloth()];
  const keeperMat = [cloth(), cloth()];
  const keeperShorts = cloth('#1f2937');
  const gloveMat = cloth('#f4f6f5');
  const bootMat = keep(new MeshStandardMaterial({ color: '#14181c', roughness: 0.4 }));
  const skinMat = SKIN.map((c) => keep(new MeshStandardMaterial({ color: c, roughness: 0.62 })));
  const hairMats = new Map<string, MeshStandardMaterial>();
  const hairMatOf = (hex: string): MeshStandardMaterial => {
    let m = hairMats.get(hex);
    if (!m) {
      m = keep(new MeshStandardMaterial({ color: hex, roughness: 0.92 }));
      hairMats.set(hex, m);
    }
    return m;
  };
  /** L'encre des numéros : la seconde couleur du maillot, et pour le gardien du noir ou du blanc selon son maillot. */
  const ink: [string, string] = ['#000000', '#000000'];
  const keeperInk: [string, string] = ['#000000', '#000000'];
  /** Les couleurs des tenues en clair, pour peindre le modèle animé. */
  const kitHex: [[string, string], [string, string]] = [['#ffffff', '#000000'], ['#ffffff', '#000000']];
  const keeperHex: [string, string] = ['#facc15', '#f97316'];
  // Le modèle animé arrive un instant après le début du match : en attendant, ou s'il ne peut pas être chargé
  // (hors connexion avant de l'avoir vu une fois), les joueurs gardent leur corps de secours.
  let players: PlayerModel | null = null;
  /** Tous les modèles, dans l'ordre de leur numéro (`players` est le premier) : chaque joueur prend le sien (voir `dress`). */
  let bodies: PlayerModel[] = [];
  let gone = false;
  const dressTeams = (colors: PitchProps['colors']): void => {
    const key = colors.flat().join();
    if (key === kitKey) return;
    kitKey = key;
    const kit = kits(colors);
    const keepers = keeperKits(kit);
    for (const b of bodies) b.forget();
    for (const s of [0, 1] as const) {
      benchMat[s].color.set(kit[s][0]);
      shirtMat[s].color.set(kit[s][0]);
      socksMat[s].color.set(kit[s][0]);
      shortsMat[s].color.set(kit[s][1]);
      keeperMat[s].color.set(keepers[s]);
      ink[s] = kit[s][1];
      kitHex[s] = [kit[s][0], kit[s][1]];
      keeperHex[s] = keepers[s];
      const [r, g, b] = hexToRgb(keepers[s]);
      keeperInk[s] = r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#0b1712' : '#ffffff';
    }
  };

  // Un corps en volumes arrondis : la cuisse et le tibia s'articulent au genou, le bras et l'avant-bras au coude.
  /** Un membre qui pend sous son articulation. */
  const limb = (r: number, len: number): BufferGeometry => keep(new CapsuleGeometry(r, len, 4, 10).translate(0, -(len / 2 + r), 0));
  const thighGeo = limb(0.085, 0.27);
  const shinGeo = limb(0.062, 0.3);
  const upperArmGeo = limb(0.055, 0.2);
  const forearmGeo = limb(0.046, 0.2);
  const bootGeo = keep(new BoxGeometry(0.1, 0.09, 0.26).translate(0, -0.43, 0.06));
  const torsoGeo = keep(new CapsuleGeometry(0.17, 0.3, 5, 14).scale(1.12, 1, 0.74));
  const shortsGeo = keep(new CylinderGeometry(0.185, 0.2, 0.26, 14).scale(1, 1, 0.76));
  const headGeo = keep(new SphereGeometry(0.118, 16, 12).scale(0.92, 1.08, 1));
  const hairGeo = keep(new SphereGeometry(0.125, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.94, 1.08, 1.03));
  const numberGeo = keep(new PlaneGeometry(0.25, 0.25));

  /** Le corps de secours, dessiné par le code : il sert tant que le modèle animé n'est pas chargé, ou s'il ne peut pas l'être. */
  const makeLimbs = (body: Group): Limbs => {
    const part = (geo: BufferGeometry, into: Group, y = 0): Mesh => {
      const mesh = new Mesh(geo, skinMat[0]);
      mesh.position.y = y;
      mesh.castShadow = true;
      into.add(mesh);
      return mesh;
    };
    const joint = (into: Group, x: number, y: number): Group => {
      const g = new Group();
      g.position.set(x, y, 0);
      into.add(g);
      return g;
    };
    const hips: [Group, Group] = [joint(body, -0.1, 0.9), joint(body, 0.1, 0.9)];
    const knees: [Group, Group] = [joint(hips[0], 0, -0.42), joint(hips[1], 0, -0.42)];
    const shoulders: [Group, Group] = [joint(body, -0.25, 1.53), joint(body, 0.25, 1.53)];
    const elbows: [Group, Group] = [joint(shoulders[0], 0, -0.29), joint(shoulders[1], 0, -0.29)];
    // Le numéro dans le dos : chaque joueur a sa petite étiquette.
    const [numberCanvas, numberG] = canvasOf(64, 64);
    const numberMap = texture(numberCanvas);
    const back = new Mesh(
      numberGeo,
      keep(new MeshStandardMaterial({ map: numberMap, transparent: true, roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -2 })),
    );
    back.position.set(0, 1.38, -0.136);
    back.rotation.y = Math.PI;
    body.add(back);
    for (const k of knees) part(bootGeo, k).material = bootMat;
    return {
      hips, knees, shoulders, elbows,
      shirt: [part(torsoGeo, body, 1.3), part(upperArmGeo, shoulders[0]), part(upperArmGeo, shoulders[1])],
      shorts: part(shortsGeo, body, 0.93),
      socks: [part(shinGeo, knees[0]), part(shinGeo, knees[1])],
      skin: [part(headGeo, body, 1.73), part(thighGeo, hips[0]), part(thighGeo, hips[1])],
      hands: [part(forearmGeo, elbows[0]), part(forearmGeo, elbows[1])],
      hair: part(hairGeo, body, 1.745),
      back, numberG, numberMap, numberKey: '',
    };
  };

  const makeRig = (): Rig => {
    const root = new Group();
    const body = new Group();
    root.add(body);
    const model = players ? players.create() : null;
    if (model) body.add(model.group);
    const rig: Rig = {
      root, body, model, limbs: model ? null : makeLimbs(body), variant: 0,
      ...freshRig(),
    };
    root.visible = false;
    world.add(root);
    return rig;
  };

  /**
   * Habille un joueur : couleurs de son équipe, gants du gardien, numéro (0 = aucun), brassard du capitaine, et tout ce
   * qui lui est propre (voir core/looks.ts) : teint, cheveux, barbe, traits du visage, taille, carrure, chaussures,
   * bandeau, manches longues. Le même joueur a la même tête à tous ses matchs.
   */
  const dress = (rig: Rig, s: 0 | 1, keeper: boolean, who: Looked, number: number, name = '', captain = false): void => {
    const a = appearanceOf(who);
    // Le motif du maillot est celui du club : il se déduit de ses deux couleurs.
    const pattern = patternOf(kitHex[s]);
    const color = keeper ? keeperInk[s] : ink[s];
    // Son modèle, quand il y en a plusieurs : toujours le même pour un joueur. Un remplaçant qui n'a pas le modèle du
    // joueur qu'il remplace reçoit un nouveau corps.
    const wanted = modelIndexOf(a);
    if (rig.model && bodies.length > 1 && rig.variant !== wanted && bodies[wanted]) {
      rig.body.remove(rig.model.group);
      rig.model = bodies[wanted].create();
      rig.body.add(rig.model.group);
      rig.variant = wanted;
    }
    if (rig.model) {
      // Sa stature : sa taille rapportée à celle du modèle (1,80 m), et la largeur de ses épaules.
      rig.model.build(a.height / 180, a.wide);
      const sleeves = a.sleeves && !keeper;
      const key = [s, keeper ? 'g' : 'j', captain ? 'c' : '', pattern, a.tone, a.hair, a.style, a.beard, ...FACE_TRAITS.map((t) => a.face[t]), a.bulk, a.boots, a.band ?? '', sleeves ? 'm' : ''].join('|');
      rig.model.wear(key, () => ({
        shirt: keeper ? keeperHex[s] : kitHex[s][0],
        trim: keeper ? '#1f2937' : kitHex[s][1],
        shorts: keeper ? '#1f2937' : kitHex[s][1],
        socks: keeper ? keeperHex[s] : kitHex[s][0],
        skin: a.skin,
        hair: a.hair,
        cut: HAIR_STYLES.indexOf(a.style),
        beard: BEARDS.indexOf(a.beard),
        gloves: keeper ? '#f4f6f5' : null,
        pattern,
        boots: a.boots,
        face: a.face,
        bulk: a.bulk,
        band: a.band,
        sleeves,
        armband: captain ? armbandOf(keeper ? keeperHex[s] : kitHex[s][0]) : null,
      }));
      rig.model.number(number, color, name);
      return;
    }
    const limbs = rig.limbs;
    if (!limbs) return;
    const shirt = keeper ? keeperMat[s] : shirtMat[s];
    const socks = keeper ? keeperMat[s] : socksMat[s];
    const skin = skinMat[a.tone];
    for (const m of limbs.shirt) m.material = shirt;
    for (const m of limbs.socks) m.material = socks;
    for (const m of limbs.skin) m.material = skin;
    for (const m of limbs.hands) m.material = keeper ? gloveMat : skin;
    limbs.shorts.material = keeper ? keeperShorts : shortsMat[s];
    limbs.hair.visible = a.style !== 'rasee';
    if (limbs.hair.visible) limbs.hair.material = hairMatOf(a.hair);
    limbs.back.visible = number > 0;
    const key = `${number}${color}`;
    if (number > 0 && key !== limbs.numberKey) {
      limbs.numberKey = key;
      const g = limbs.numberG;
      g.clearRect(0, 0, 64, 64);
      g.font = '800 54px "Barlow Condensed", system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = color;
      g.fillText(String(number), 32, 36);
      limbs.numberMap.needsUpdate = true;
    }
  };

  /** Pose un joueur à sa place et l'anime (voir rig.ts). */
  const place = (rig: Rig, x: number, z: number, dt: number, time: number, ball: Vector3, pose: Pose): void =>
    placeRig(rig, x, z, dt, time, ball, pose, (name) => players?.move(name));

  const rigs: [Rig[], Rig[]] = [[], []];
  const ghosts: Rig[] = [];
  Promise.all(PLAYER_MODELS.map((url) => loadPlayerModel(url)))
    .catch(() => loadPlayerModel(FALLBACK_MODEL).then((model) => [model]))
    .then((models) => {
      if (gone) {
        for (const model of models) model.dispose();
        return;
      }
      bodies = models;
      players = models[0];
      // Les tenues et la peau prennent un léger lustre sous les projecteurs.
      for (const model of models) model.shine(shine, 0.45);
      // Les corps de secours quittent la scène : à l'image suivante, chaque joueur reçoit son corps animé.
      for (const rig of [...rigs[0], ...rigs[1], ...ghosts]) world.remove(rig.root);
      rigs[0].length = rigs[1].length = ghosts.length = 0;
    })
    .catch(() => {
      // Pas de modèle : le match se regarde avec les corps de secours.
    });

  // --- Le ballon, la trace du tir, les repères au-dessus des joueurs ---
  // Le ballon : ses panneaux, ses coutures en creux, et un vernis brillant qui reflète les projecteurs.
  const [ballColors, ballRelief] = paintBall();
  const reliefMap = texture(ballRelief);
  reliefMap.colorSpace = NoColorSpace;
  const ball = new Mesh(
    keep(new SphereGeometry(BALL_R, 40, 28)),
    keep(new MeshPhysicalMaterial({ map: texture(ballColors), bumpMap: reliefMap, bumpScale: 1.2, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.18, envMap: shine, envMapIntensity: 0.8 })),
  );
  ball.castShadow = true;
  world.add(ball);
  // L'ombre du ballon sur la pelouse, toujours là : elle dit s'il roule ou s'il vole, et à quelle hauteur.
  const ballShade = new Mesh(
    keep(new CircleGeometry(BALL_R * 1.15, 20)),
    keep(new MeshBasicMaterial({ color: '#04120a', transparent: true, opacity: 0.4, depthWrite: false })),
  );
  ballShade.rotation.x = -Math.PI / 2;
  world.add(ballShade);
  const lastBall = new Vector3();
  const spin = new Vector3();
  /**
   * La traînée d'un ballon frappé fort : un voile clair étiré entre sa place à l'image d'avant et sa place actuelle, comme
   * sur une image de télévision. Elle apparaît au-delà de 18 m/s (une frappe, un long ballon) et s'efface quand il ralentit.
   */
  const streak = new Mesh(keep(new SphereGeometry(1, 12, 8)), keep(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })));
  streak.visible = false;
  world.add(streak);
  const along = new Vector3();
  const AXIS_Z = new Vector3(0, 0, 1);
  /** La dernière coupe vue, et le fondu qui l'accompagne (de 1 à 0). */
  let lastCut: number | undefined;
  // La conduite de balle : qui a le ballon dans les pieds, et où on le dessine devant lui (voir dribble.ts).
  const dribble = newDribble();
  const dribbled = { x: 0, z: 0 };
  let holder: { side: 0 | 1; idx: number } | null = null;
  // Le gardien qui a le ballon dans sa surface le tient dans les mains : le ballon y est dessiné (de 0 à 1).
  let handW = 0;
  let handRig: Rig | null = null;
  const handAt = new Vector3();
  let cutDip = 0;

  const TRAIL = 200;
  const trailGeo = keep(new BufferGeometry());
  const trailPos = new BufferAttribute(new Float32Array(TRAIL * 3), 3);
  trailGeo.setAttribute('position', trailPos);
  const trail = new Line(trailGeo, keep(new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false })));
  trail.frustumCulled = false;
  world.add(trail);
  let trailLen = 0;

  const ring = new Mesh(
    keep(new RingGeometry(0.62, 0.8, 36).rotateX(-Math.PI / 2)),
    keep(new MeshBasicMaterial({ color: '#ffc857', transparent: true, opacity: 0.9, depthWrite: false })),
  );
  ring.position.y = 0.04;
  world.add(ring);

  const [labelCanvas, labelG] = canvasOf(512, 96);
  const labelMap = texture(labelCanvas);
  const label = new Sprite(keep(new SpriteMaterial({ map: labelMap, transparent: true, depthTest: false })));
  label.renderOrder = 5;
  overlay.add(label);
  let labelText = '';
  /** Le joueur dont on affiche le nom en plein écran, ce nom, et le temps qu'il reste affiché. */
  let tagRig: Rig | undefined;
  let tagName = '';
  let tagLife = 0;
  const writeLabel = (text: string): void => {
    labelText = text;
    labelG.clearRect(0, 0, 512, 96);
    labelG.font = '800 60px "Barlow Condensed", system-ui, sans-serif';
    labelG.textAlign = 'center';
    labelG.textBaseline = 'middle';
    labelG.lineJoin = 'round';
    labelG.lineWidth = 12;
    labelG.strokeStyle = 'rgba(6,20,13,0.9)';
    labelG.strokeText(text, 256, 50, 490);
    labelG.fillStyle = '#ffffff';
    labelG.fillText(text, 256, 50, 490);
    labelMap.needsUpdate = true;
  };

  const flat = (opts: ConstructorParameters<typeof SpriteMaterial>[0]): Sprite => {
    const s = new Sprite(keep(new SpriteMaterial({ transparent: true, depthTest: false, ...opts })));
    s.renderOrder = 4;
    s.visible = false;
    overlay.add(s);
    return s;
  };
  const cards = Array.from({ length: 8 }, () => flat({ color: '#facc15' }));
  const crossMap = texture(paintCross());
  const crosses = Array.from({ length: 3 }, () => flat({ map: crossMap }));

  // --- Les confettis ---
  const BITS = 110;
  const bitsGeo = keep(new BufferGeometry());
  const bitsPos = new BufferAttribute(new Float32Array(BITS * 3).fill(-99), 3);
  const bitsCol = new BufferAttribute(new Float32Array(BITS * 3), 3);
  bitsGeo.setAttribute('position', bitsPos);
  bitsGeo.setAttribute('color', bitsCol);
  const bits = new Points(bitsGeo, keep(new PointsMaterial({ size: 0.62, vertexColors: true, transparent: true })));
  bits.frustumCulled = false;
  bits.visible = false;
  world.add(bits);
  const bitsVel = new Float32Array(BITS * 3);
  let bitsLife = 0;
  let lastNet: Sim['net'] = null;
  const tint = new Color();

  // --- La météo : la pluie et la neige tombent autour de ce que regarde la caméra ---
  const DROPS = 1400;
  /** La place de chaque goutte ou flocon dans un volume qui suit la caméra : de −0,5 à 0,5 sur chaque axe. */
  const cell = new Float32Array(DROPS * 3).map(() => Math.random() - 0.5);
  const rainPos = new BufferAttribute(new Float32Array(DROPS * 6), 3);
  const rainGeo = keep(new BufferGeometry());
  rainGeo.setAttribute('position', rainPos);
  const rain = new LineSegments(rainGeo, keep(new LineBasicMaterial({ color: '#dfe9ff', transparent: true, opacity: 0.34, depthWrite: false })));
  const FLAKES = 700;
  const snowPos = new BufferAttribute(new Float32Array(FLAKES * 3), 3);
  const snowGeo = keep(new BufferGeometry());
  snowGeo.setAttribute('position', snowPos);
  const snow = new Points(snowGeo, keep(new PointsMaterial({ color: '#ffffff', size: 0.42, transparent: true, opacity: 0.9, depthWrite: false })));
  // La neige tient un peu sur la pelouse.
  const frost = new Mesh(
    keep(new PlaneGeometry(W + 2 * PAD, H + 2 * PAD)),
    keep(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.13, depthWrite: false })),
  );
  frost.rotation.x = -Math.PI / 2;
  frost.position.y = 0.012;
  for (const o of [rain, snow, frost]) {
    o.frustumCulled = false;
    o.visible = false;
    world.add(o);
  }
  const SKY: Record<Weather, { color: string; near: number; far: number; light: number }> = {
    clear: { color: HORIZON, near: 150, far: 430, light: 1 },
    rain: { color: '#0a1512', near: 70, far: 300, light: 0.82 },
    snow: { color: '#27332e', near: 60, far: 260, light: 0.95 },
    fog: { color: '#56625c', near: 18, far: 135, light: 0.9 },
  };
  let sky = '';
  const setSky = (w: Weather, wide: boolean): void => {
    if (`${w}${wide}` === sky) return;
    sky = `${w}${wide}`;
    const s = SKY[w];
    (world.background as Color).set(s.color);
    const fog = world.fog as Fog;
    fog.color.set(s.color);
    // La caméra de la vue large est bien plus loin : le voile recule d'autant, sinon on ne verrait plus le terrain.
    const back = wide && w !== 'clear' ? 75 : 0;
    fog.near = s.near + back;
    fog.far = s.far + back * 2;
    sun.intensity = SUN * s.light;
    frost.visible = w === 'snow';
    // Le ciel étoilé et la ville ne se voient que par temps clair ; sinon, le voile de la météo les cache.
    for (const o of nightOnly) o.visible = w === 'clear';
  };
  const fall = (w: Weather, dt: number, time: number, wide: boolean, calm: boolean): void => {
    rain.visible = w === 'rain' && !calm;
    snow.visible = w === 'snow' && !calm;
    if (!rain.visible && !snow.visible) return;
    // Le volume où ça tombe : autour du point visé, plus grand quand la caméra voit tout le terrain.
    const sx = wide ? 150 : 100;
    const sy = wide ? 46 : 30;
    const sz = wide ? 110 : 80;
    const wrap = (v: number): number => v - Math.floor(v + 0.5);
    if (rain.visible) {
      for (let i = 0; i < DROPS; i++) {
        cell[i * 3 + 1] = wrap(cell[i * 3 + 1] - (34 * dt) / sy);
        const x = aim.x + cell[i * 3] * sx;
        const y = (cell[i * 3 + 1] + 0.5) * sy;
        const z = aim.z + cell[i * 3 + 2] * sz;
        rainPos.setXYZ(i * 2, x, y, z);
        rainPos.setXYZ(i * 2 + 1, x + 0.3, y + (wide ? 2.6 : 1.5), z);
      }
      rainPos.needsUpdate = true;
    } else {
      for (let i = 0; i < FLAKES; i++) {
        cell[i * 3 + 1] = wrap(cell[i * 3 + 1] - ((2.6 + (i % 5) * 0.35) * dt) / sy);
        const sway = Math.sin(time * 0.9 + i) * 1.1;
        snowPos.setXYZ(i, aim.x + cell[i * 3] * sx + sway, (cell[i * 3 + 1] + 0.5) * sy, aim.z + cell[i * 3 + 2] * sz);
      }
      snowPos.needsUpdate = true;
      snow.material.size = wide ? 0.62 : 0.42;
    }
  };

  // --- Les secousses : la tribune tremble sur un but, un peu sur un poteau ---
  let quake = 0;
  let rattled: Script | null = null;

  // --- Le tir en cours : sa trace repart de zéro à chaque nouvelle scène ---
  let shot: Script | null = null;

  // --- La caméra ---
  const eye = new Vector3();
  const aim = new Vector3();
  let wasClose = false;
  const wantEye = new Vector3();
  const wantAim = new Vector3();
  let fov = 30;
  let snap = true;
  let wasWide = false;
  let wasRewind = false;
  let camSide = 1;
  // --- La réalisation : le plan choisi pour l'action en cours ---
  /** L'action pour laquelle le plan a été choisi, et l'heure à laquelle on a commencé à fêter son but. */
  let directed: Script | null = null;
  let partyAt = -1;
  /** Le coup de pied arrêté de l'action : d'où il est tiré, et comment on le filme (derrière le ballon, ou du poteau de corner). */
  const setFrom = new Vector3();
  let setKind: 'spot' | 'flag' | null = null;
  /** Le ballon a été vu posé à cet endroit. */
  let setSeen = false;
  let lastView = 0;

  /** La définition de l'image : celle de l'écran (deux pixels par point au plus), réduite selon la finesse `res`. */
  const sharpen = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const top = quality === 0 ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const ratio = Math.max(Math.min(top, 0.75), top * res);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
  };
  const fit = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    sharpen();
    cam.aspect = w / h;
    snap = true;
  };
  fit();

  const draw: Stage['draw'] = (sim, L, u, time, dt, step, wide, calm) => {
    const sc = sim.script;
    // Le ralenti d'un but se regarde de près, derrière le but : les joueurs y retrouvent presque leur vraie taille.
    const rewind = !!L.rewind && sim.rewinding && !!sc;
    const angle = rewind ? (L.rewind?.angle ?? 0) : 0;
    const close = !!L.cinema && !wide;
    // --- La réalisation : comme à la télévision, certaines actions ont leur plan ---
    const party = !!sc && sc.outcome === 'goal' && u >= RESULT_AT && !calm;
    if (sc !== directed) {
      directed = sc;
      partyAt = -1;
      setKind = null;
      setSeen = false;
      // Où le ballon sera posé : le match joué par le noyau le sait, une occasion mise en scène le dit par le premier
      // trajet de son ballon. Sans cela (le coup de pied est déjà tiré quand l'action commence), pas de plan particulier.
      const told = sc ? (sim.replay ? sc.spot : sc.ball[0]?.b) : undefined;
      if (sc && told) {
        setFrom.set(wx(told.x), 0, wz(told.y));
        if (sc.play === 'penalty' || sc.play === 'freekick' || sc.play === 'fkcross') setKind = 'spot';
        else if (sc.play === 'corner' && Math.abs(setFrom.x) > W / 2 - 4 && Math.abs(setFrom.z) > H / 2 - 4) setKind = 'flag';
      }
    }
    if (party && partyAt < 0) partyAt = time;
    const partyFor = party && partyAt >= 0 ? time - partyAt : 0;
    if (setKind) {
      const away = Math.hypot(wx(sim.ball.x) - setFrom.x, wz(sim.ball.y) - setFrom.z);
      if (away < 3) setSeen = true;
      // Le ballon est parti du poteau de corner, ou n'y est jamais venu : retour au plan habituel.
      if (setKind === 'flag' && (setSeen ? away > FLAG_UNTIL : u > 0.5)) setKind = null;
    }
    /** Le plan : 0, la caméra habituelle ; 1, derrière le ballon arrêté ; 2, du poteau de corner ; 3, serré sur le buteur. */
    const plan = benchTight ? 1 : !sc || wide || rewind || calm ? 0 : partyFor > HUG_AFTER ? 3 : setKind === 'spot' ? 1 : setKind === 'flag' ? 2 : 0;
    const tight = rewind || plan > 0;
    const scale = tight ? SCALE_CLOSE : wide ? SCALE_WIDE : close ? SCALE_CINEMA : SCALE_TV;
    dressTeams(L.colors);

    // --- Le ballon : à la hauteur du terrain s'ajoute celle du tir (et de la tête qui le précède) ---
    if (sc !== shot) {
      shot = sc;
      trailLen = 0;
    }
    const header = !!sc && isHeader(sc);
    const extra = sc && !sim.replay ? shotLift(sc, u, 1.72 * scale) : 0;
    const size = wide ? 1.5 : close || tight ? 0.85 : 1;
    ball.scale.setScalar(size);
    ball.position.set(wx(sim.ball.x), BALL_R * size + sim.z + extra, wz(sim.ball.y));
    // Le porteur conduit son ballon : il le pousse du pied et le retouche, au lieu de le garder collé à lui. Une
    // occasion mise en scène, un arrêt sur image ou une coupe montrent le ballon du match tel quel.
    const staged = !!sc && !sim.replay;
    holder = staged || calm ? null : sim.held !== undefined ? sim.held : carrierOf(sim.pos, sim.ball, sim.z + extra, holder);
    // Le gardien dans sa surface le prend à la main : pas de conduite de balle pour lui.
    const keeps = !!holder && holder.idx === 0 && inOwnBox(holder.side, sim.pos[holder.side][0]);
    if (sim.cut !== lastCut) {
      dribble.w = 0;
      handW = keeps ? 1 : 0;
    }
    const mover = holder && !keeps ? rigs[holder.side][holder.idx] : undefined;
    const kicking = !!holder && !!sim.touch && sim.touch.side === holder.side && sim.touch.idx === holder.idx;
    if (
      stepDribble(dribble, {
        dt: step, who: holder && !keeps && mover && !mover.move.fresh ? holder : null,
        px: holder ? wx(sim.pos[holder.side][holder.idx].x) : 0, pz: holder ? wz(sim.pos[holder.side][holder.idx].y) : 0,
        bx: ball.position.x, bz: ball.position.z,
        speed: mover?.move.speed ?? 0, stride: mover?.model?.stride() ?? 0, scale,
        leftFooted: holder ? leftFooted(L.m.teams[holder.side].on[holder.idx] ?? 0) : false,
        nextKick: sim.nextKick ?? Infinity, kicking,
      }, dribbled)
    ) {
      ball.position.x = dribbled.x;
      ball.position.z = dribbled.z;
    }
    const high = Math.max(0, ball.position.y - BALL_R * size);
    spin.set(ball.position.z - lastBall.z, 0, lastBall.x - ball.position.x);
    const rolled = spin.length();
    if (rolled > 1e-4 && rolled < 6) {
      // Au sol, il roule ; en l'air, il tourne à l'envers de sa course, moins vite (l'effet rétro d'un ballon frappé
      // sous lui), et passe de l'un à l'autre en douceur à chaque rebond.
      const air = clamp((high - 0.15) / 0.3, 0, 1);
      ball.rotateOnWorldAxis(spin.divideScalar(rolled), (rolled / (BALL_R * size)) * (1 - 1.35 * air));
    }
    // La traînée : la vitesse du ballon en jeu (mètres par seconde de match), et son chemin depuis l'image d'avant.
    along.subVectors(ball.position, lastBall);
    const moved = along.length();
    const speed = step > 1e-4 ? moved / step : 0;
    const blur = moved < 6 && !calm ? clamp((speed - 18) / 14, 0, 1) * 0.3 : 0;
    streak.visible = blur > 0.01 && moved > BALL_R * size;
    if (streak.visible) {
      const mat = streak.material as MeshBasicMaterial;
      mat.opacity = blur;
      streak.position.copy(ball.position).addScaledVector(along, -0.5);
      streak.quaternion.setFromUnitVectors(AXIS_Z, along.divideScalar(moved));
      streak.scale.set(BALL_R * size * 0.85, BALL_R * size * 0.85, moved / 2 + BALL_R * size);
    }
    lastBall.copy(ball.position);
    // Son ombre : nette et sombre quand il roule, plus large et plus pâle quand il monte.
    ballShade.position.set(ball.position.x - high * 0.18, 0.03, ball.position.z + high * 0.22);
    ballShade.scale.setScalar(size * (1 + high * 0.12));
    (ballShade.material as MeshBasicMaterial).opacity = 0.42 / (1 + high * 0.35);

    if (sim.replay) {
      // Un match joué par le noyau, ou relu : le terrain connaît déjà la trace du tir, du départ du ballon à son issue.
      trailLen = sc ? Math.min(sim.trail.length, TRAIL) : 0;
      for (let i = 0; i < trailLen; i++) {
        const p = sim.trail[sim.trail.length - trailLen + i];
        trailPos.setXYZ(i, wx(p.x), BALL_R * size + p.z, wz(p.y));
      }
      trailPos.needsUpdate = true;
    } else if (sc && u >= SHOT_AT && u < RESULT_AT && trailLen < TRAIL) {
      trailPos.setXYZ(trailLen++, ball.position.x, ball.position.y, ball.position.z);
      trailPos.needsUpdate = true;
    }
    trailGeo.setDrawRange(0, trailLen);
    trail.visible = trailLen > 1;

    // --- Les joueurs ---
    const where = new Map<number, Vector3>();
    // Les gestes du jeu courant ; dans un match joué par le noyau, on les connaît aussi pendant une occasion.
    const touch = calm || (sc && !sim.replay) ? null : sim.touch;
    // Une coupe : le terrain a sauté à un autre moment du match. Personne ne court d'un point à l'autre.
    if (sim.cut !== lastCut) {
      lastCut = sim.cut;
      for (const rig of [...rigs[0], ...rigs[1]]) rig.move.fresh = true;
      lastBall.set(wx(sim.ball.x), ball.position.y, wz(sim.ball.y));
      snap = true;
      cutDip = 1;
    }
    for (const s of [0, 1] as const) {
      const team = L.m.teams[s];
      const count = Math.min(team.on.length, sim.pos[s].length);
      // Le capitaine sur le terrain (il porte le brassard) : celui qu'on a choisi, sinon le joueur au meilleur mental.
      let captain = team.tactic.captain;
      if (captain !== undefined) {
        if (!team.on.includes(captain) || L.off[s].includes(captain)) captain = undefined;
      } else {
        let top = -1;
        for (const id of team.on) {
          const men = L.off[s].includes(id) ? undefined : L.pm.get(id)?.men;
          if (men !== undefined && men > top) {
            top = men;
            captain = id;
          }
        }
      }
      while (rigs[s].length < count) rigs[s].push(makeRig());
      rigs[s].forEach((rig, i) => {
        if (i >= count) {
          rig.root.visible = false;
          rig.move.fresh = true;
          return;
        }
        const id = team.on[i];
        const sent = L.off[s].includes(id);
        const left = sent ? (sim.leaving.get(id) ?? 1) : 1;
        // Un expulsé sorti du terrain n'est plus là : on ne voit plus que ses coéquipiers.
        if (left <= 0) {
          rig.root.visible = false;
          rig.move.fresh = true;
          return;
        }
        const p = sim.pos[s][i];
        // Le tireur d'une occasion mise en scène fait son geste au moment prévu ; dans un match joué par le noyau, les
        // gestes viennent du terrain lui-même.
        const hero = !!sc && !sim.replay && sc.side === s && i === sc.shooter;
        const mine = touch && touch.side === s && touch.idx === i ? touch : null;
        const swing = mine && !mine.head ? kickCurve(mine.p ?? 0.375 + 0.625 * (1 - mine.life)) * (mine.long ? 1 : 0.65) : 0;
        dress(rig, s, i === 0, L.pm.get(id) ?? anyone(id), i + 1, L.pm.get(id)?.last ?? '', id === captain);
        const down = sim.hurt.some((h) => h.id === id);
        // Le plongeon d'une occasion mise en scène. Dans un match joué par le noyau, le gardien ne plonge que si le tir
        // passe près de lui : c'est le match qui le dit (voir `stop`, plus bas), du bon côté et au bon moment.
        const diving = !!sc && !sim.replay && s !== sc.side && i === 0 && u > SHOT_AT + 0.04 && u < 0.99 && sc.play !== 'through';
        // Le geste capté : frappe ou tête calée sur le contact avec le ballon, plongeon ou prise du gardien, blessé au
        // sol, joie de l'équipe qui marque, déception de celle qui encaisse.
        let act: Pose['act'];
        const hitOf = (n: MoveName): number => players?.move(n)?.hit ?? 0;
        // Un duel en cours pour ce joueur : il tacle en glissant, ou il tombe, fauché.
        const duel = sim.acts.find((g) => g.side === s && g.idx === i);
        // Le duel à l'épaule, près du ballon : l'adversaire le plus proche court contre lui.
        let rub: Pose['rub'];
        if (!calm && i > 0 && Math.hypot(wx(p.x) - ball.position.x, wz(p.y) - ball.position.z) < 6) {
          const foes = sim.pos[s === 0 ? 1 : 0];
          let near = -1;
          let least = 1.5;
          for (let j = 1; j < foes.length; j++) {
            const d = Math.hypot(foes[j].x - p.x, foes[j].y - p.y);
            if (d < least) {
              least = d;
              near = j;
            }
          }
          const foe = near > 0 ? rigs[s === 0 ? 1 : 0][near] : undefined;
          if (foe?.root.visible) rub = rubOf(rig.move, wx(p.x), wz(p.y), foe.move, wx(foes[near].x), wz(foes[near].y));
        }
        // Le gardien face à un tir du match : où le ballon lui arrive (voir rig.ts).
        const stop = duel && (duel.name === 'prise' || duel.name === 'parade' || duel.name === 'battu') ? duel : undefined;
        const save: Pose['save'] = stop && !calm ? { at: stop.at ?? 0, dx: stop.x ?? 0, dz: stop.y ?? 0, high: stop.z ?? 0, from: stop.from, kind: stop.name as 'prise' | 'parade' | 'battu' } : undefined;
        // Le perdant d'un duel de la tête saute lui aussi.
        const leap = duel?.name === 'saut' && !calm ? 0.42 * scale * Math.sin(Math.PI * clamp((duel.from + 0.28) / 0.56, 0, 1)) : 0;
        if (!calm) {
          if (mine) {
            const name: MoveName = mine.move ?? (mine.head ? 'tete' : mine.long ? 'frappe' : 'passe');
            const from = mine.from ?? (mine.p ?? 0.375 + 0.625 * (1 - mine.life)) * (KICK_BEFORE + KICK_AFTER) - KICK_BEFORE;
            act = mine.move
              ? { name, t: hitOf(name) + from, w: envelope(from, mine.before ?? MOVE_BEFORE, MOVE_AFTER) }
              : { name, t: hitOf(name) + from, w: envelope(from, KICK_BEFORE, KICK_AFTER) };
          } else if (hero && sc && L.scene) {
            const name: MoveName = sc.play === 'penalty' ? 'penalty' : header ? 'tete' : 'frappe';
            const from = ((u - SHOT_AT) * L.scene.ms) / 1000;
            if (from > -0.6 && from < 0.7) act = { name, t: hitOf(name) + from, w: envelope(from, 0.6, 0.7) };
          } else if (duel && !stop) {
            // Le tacle debout se fait le pied en opposition : le geste de la passe, sans l'ampleur ; le duel de la
            // tête perdu : le saut de la tête. Les autres gestes ont leur mouvement capté.
            const name: MoveName = duel.name === 'contre' ? 'passe' : duel.name === 'saut' ? 'tete' : (duel.name as MoveName);
            const [before, after] = GESTURE_WINDOW[duel.name];
            act = { name, t: hitOf(name) + duel.from, w: envelope(duel.from, before, after) * (duel.name === 'contre' ? 0.85 : 1) };
          } else if (diving && !stop) act = { name: sc?.held ? 'prise' : 'plongeon' };
          else if (down) act = { name: 'blesse', loop: true };
          // Chacun fête à sa façon : trois célébrations, réparties selon le joueur.
          else if (party && sc && i > 0) act = { name: sc.side === s ? CHEERS[id % CHEERS.length] : 'deception', loop: true };
        }
        place(rig, wx(p.x), wz(p.y), step, time, ball.position, {
          scale: scale * Math.min(1, left * 2.5),
          down,
          // Un arrêt du match a son propre geste, calé sur le ballon : l'ancien plongeon de mise en scène s'efface.
          diving: diving && !stop,
          save,
          keeper: i === 0,
          carrier: !!holder && holder.side === s && holder.idx === i,
          rub,
          act,
          party: party && !!sc && sc.side === s && i > 0,
          jump:
            hero && header && !calm
              ? 0.55 * scale * Math.sin(Math.PI * clamp((u - SHOT_AT + 0.1) / 0.2, 0, 1))
              : mine?.head
                ? 0.5 * scale * Math.sin(Math.PI * clamp(mine.p ?? 1 - mine.life, 0, 1))
                : leap,
          // La frappe : la jambe s'arme, touche le ballon, accompagne ; plus ample sur un tir ou un long ballon.
          kick: hero && !header && !calm ? kickCurve(clamp((u - SHOT_AT + 0.06) / 0.16, 0, 1)) : swing,
        });
        where.set(id, rig.root.position);
      });
    }
    // Les remplacés qui regagnent le banc.
    while (ghosts.length < sim.ghosts.length) ghosts.push(makeRig());
    ghosts.forEach((rig, i) => {
      const q = sim.ghosts[i];
      if (!q) {
        rig.root.visible = false;
        rig.move.fresh = true;
        return;
      }
      dress(rig, q.side, q.keeper, L.pm.get(q.id) ?? anyone(q.id), 0);
      place(rig, wx(q.x), wz(q.y), step, time, ball.position, { scale: scale * clamp(q.life * 2, 0, 1) });
    });

    // --- Le ballon dans les mains du gardien : de sa prise jusqu'à sa relance ---
    if (keeps && holder) handRig = rigs[holder.side][0];
    handW = lerp(handW, keeps ? 1 : 0, 1 - Math.exp(-step * (keeps ? 14 : 7)));
    if (handW > 0.01 && handRig?.model && handRig.root.visible) {
      ball.position.lerp(handRig.model.hands(handAt), handW);
      lastBall.copy(ball.position);
      const up = Math.max(0, ball.position.y - BALL_R * size);
      ballShade.position.set(ball.position.x - up * 0.18, 0.03, ball.position.z + up * 0.22);
      ballShade.scale.setScalar(size * (1 + up * 0.12));
      (ballShade.material as MeshBasicMaterial).opacity = 0.42 / (1 + up * 0.35);
    }

    // --- Les repères : le tireur, les cartons, la croix du soigneur ---
    const star = sc ? rigs[sc.side][sc.shooter] : undefined;
    ring.visible = !!star && star.root.visible;
    label.visible = ring.visible && !!sc && !!sc.label;
    // En plein écran, hors des occasions : le nom du joueur qui a le ballon dans les pieds, comme à la télévision.
    if (close && !sc && !rewind && sim.z < 1.2) {
      let best: Rig | undefined;
      let bestId = -1;
      let bd = 1.7;
      // Le porteur garde son nom même quand il pousse le ballon loin devant lui.
      const carrying = holder ? rigs[holder.side][holder.idx] : undefined;
      if (holder && carrying?.root.visible) {
        best = carrying;
        bestId = L.m.teams[holder.side].on[holder.idx] ?? -1;
      } else {
        for (const s of [0, 1] as const) {
          rigs[s].forEach((rig, i) => {
            if (!rig.root.visible) return;
            const d = Math.hypot(rig.root.position.x - ball.position.x, rig.root.position.z - ball.position.z);
            if (d < bd) {
              bd = d;
              best = rig;
              bestId = L.m.teams[s].on[i] ?? -1;
            }
          });
        }
      }
      const name = best ? (L.pm.get(bestId)?.last ?? '') : '';
      // Le nom ne change pas à chaque contact : il reste un instant, le temps de le lire.
      if (best && name) {
        tagRig = best;
        tagName = name;
        tagLife = 0.6;
      } else tagLife -= dt;
      if (tagRig && tagLife > 0 && tagRig.root.visible) {
        if (tagName !== labelText) writeLabel(tagName);
        const tall = 4.4 * scale;
        label.visible = true;
        label.scale.set(tall, tall * (96 / 512), 1);
        label.position.set(tagRig.root.position.x, tagRig.root.position.y + 2.05 * scale + 0.5, tagRig.root.position.z);
      }
    }
    if (sc && star && ring.visible) {
      ring.position.set(star.root.position.x, 0.04, star.root.position.z);
      ring.scale.setScalar(scale * (1 + Math.sin(u * 40) * 0.06));
      if (label.visible) {
        if (sc.label !== labelText) writeLabel(sc.label);
        // De près, le nom se lit sans avoir besoin d'être aussi grand.
        const tall = (plan === 3 ? 2.6 : plan > 0 ? 4 : 6.2) * scale;
        label.scale.set(tall, tall * (96 / 512), 1);
        label.position.set(clamp(star.root.position.x, -W / 2 + 6, W / 2 - 6), star.root.position.y + 2.05 * scale + (plan === 3 ? 0.35 : 0.8), star.root.position.z);
      }
    }
    let used = 0;
    const show = (sprite: Sprite | undefined, at: Vector3 | undefined, up: number, w: number, h: number, alpha: number): void => {
      if (!sprite || !at) return;
      sprite.visible = true;
      sprite.position.set(at.x + 0.35 * scale, at.y + up * scale, at.z);
      sprite.scale.set(w * scale, h * scale, 1);
      sprite.material.opacity = alpha;
    };
    for (const c of cards) c.visible = false;
    for (const c of sim.cards) {
      // Carton jaune brandi au-dessus du joueur averti.
      const sprite = cards[used++];
      sprite?.material.color.set('#facc15');
      show(sprite, where.get(c.id), 2.08 + Math.min(1, 2.6 - c.life) * 0.2, 0.42, 0.6, clamp(c.life * 2, 0, 1));
    }
    for (const s of [0, 1] as const) {
      for (const id of L.off[s]) {
        // Le carton rouge accompagne l'expulsé jusqu'à la sortie.
        if (!where.has(id)) continue;
        const sprite = cards[used++];
        sprite?.material.color.set('#e11d48');
        show(sprite, where.get(id), 2.15, 0.42, 0.6, 1);
      }
    }
    crosses.forEach((sprite, i) => {
      const h = sim.hurt[i];
      sprite.visible = false;
      if (h) show(sprite, where.get(h.id), 1.5, 0.75, 0.75, 0.55 + 0.45 * Math.sin(time * 9));
    });

    // --- Le but : les filets tremblent, la tribune s'illumine, les confettis volent ---
    goals.forEach((goal, side) => {
      const shake = sim.net && sim.net.side !== side ? sim.net.life : 0;
      // Le ballon vient d'entrer dans ce but : la toile se creuse là où il est arrivé, d'autant plus qu'il arrivait fort.
      if (sim.net && sim.net !== lastNet && sim.net.side !== side) goal.net.hit(wz(sim.net.y), sim.z > 0.05 ? sim.z : 0.6 + Math.random() * 1.2, 0.8 + Math.random() * 0.2);
      goal.net.update(step);
      // Il s'éclaire en tremblant, sous les projecteurs.
      goal.mat.color.setRGB(0.62 + 0.3 * shake, 0.66 + 0.28 * shake, 0.68 + 0.27 * shake);
    });
    crowdMat.color.setScalar(0.82 + 0.18 * (sim.net ? sim.net.life : 0));
    awayMat.color.copy(crowdMat.color);
    // Les supporters de l'équipe qui marque sautent ; tout le stade se lève quand une occasion se dessine.
    if (sim.net && sim.net !== lastNet && !rewind) cheer[sim.net.side] = 1;
    for (const s of [0, 1]) cheer[s] = Math.max(0, cheer[s] - dt / GOAL_S);
    const chance = !!sc && !rewind && u > SHOT_AT - 0.25 && u < RESULT_AT + 0.03;
    homeCrowd.crowdExcite.value = calm ? 0 : crowdExcite(cheer[0], chance);
    awayCrowd.crowdExcite.value = calm ? 0 : crowdExcite(cheer[1], chance);
    if (!calm) crowdTime.value = time % 1000;
    // Les bancs et les photographes, à l'échelle des joueurs et sans empiéter sur le terrain.
    dugouts.forEach((g, s) => {
      g.scale.setScalar(scale);
      g.position.set(s === 0 ? -9 : 9, 0, MID + 0.6 + 1.9 * scale);
    });
    for (const p of snappers) {
      const x = p.d * (W / 2 + 0.8 + 0.9 * scale);
      p.f.scale.setScalar(scale);
      p.f.position.set(x, 0, p.z * (0.7 + 0.2 * scale));
      // L'objectif vers le point de penalty.
      p.f.rotation.y = Math.atan2(x - p.d * (W / 2 - 11), p.f.position.z);
    }
    if (sim.net && sim.net !== lastNet && sim.net.side === L.me && !calm && !rewind) {
      const gx = sim.net.side === 0 ? W / 2 : -W / 2;
      const palette = [L.colors[L.me][0], L.colors[L.me][1], '#ffffff', '#ffc857'];
      for (let i = 0; i < BITS; i++) {
        bitsPos.setXYZ(i, gx, 0.5 + Math.random() * 2, wz(sim.net.y) + (Math.random() - 0.5) * 6);
        bitsVel[i * 3] = -Math.sign(gx) * (2 + Math.random() * 11);
        bitsVel[i * 3 + 1] = 7 + Math.random() * 11;
        bitsVel[i * 3 + 2] = (Math.random() - 0.5) * 16;
        tint.set(palette[i % palette.length]);
        bitsCol.setXYZ(i, tint.r, tint.g, tint.b);
      }
      bitsCol.needsUpdate = true;
      bitsLife = 2.8;
    }
    const fx = L.fx && !calm;
    if (fx && sim.net && sim.net !== lastNet && !rewind) quake = sim.net.side === L.me ? 1 : 0.55;
    if (fx && sc && sc.outcome === 'post' && u >= RESULT_AT && rattled !== sc) quake = Math.max(quake, 0.3);
    if (sc && u >= RESULT_AT) rattled = sc;
    // Les panneaux LED : après un but, « BUT ! », le buteur et le score, dès que le fil du match les connaît.
    if (sim.net && sim.net !== lastNet && !rewind) ledGoal = { side: sim.net.side, scorer: '', score: null };
    if (ledGoal) {
      const goals = L.events.filter((e) => e.type === 'goal');
      const mine = goals.filter((e) => e.side === ledGoal!.side);
      const last = mine[mine.length - 1];
      if (last?.playerId !== undefined) ledGoal.scorer = L.pm.get(last.playerId)?.last ?? '';
      if (goals.length > 0) ledGoal.score = [goals.filter((e) => e.side === 0).length, goals.filter((e) => e.side === 1).length];
    }
    if (ledBoards.draw(time, ledGoal, calm)) ledMap.needsUpdate = true;
    lastNet = sim.net;
    if (bitsLife > 0) {
      bitsLife -= dt;
      for (let i = 0; i < BITS; i++) {
        bitsVel[i * 3 + 1] -= 13 * dt;
        const y = Math.max(0.05, bitsPos.getY(i) + bitsVel[i * 3 + 1] * dt);
        // Un confetti retombé reste sur la pelouse.
        const slide = y > 0.05 ? dt : 0;
        bitsPos.setXYZ(i, bitsPos.getX(i) + bitsVel[i * 3] * slide, y, bitsPos.getZ(i) + bitsVel[i * 3 + 2] * slide);
      }
      bitsPos.needsUpdate = true;
      (bits.material as Material).opacity = clamp(bitsLife, 0, 1);
    }
    bits.visible = bitsLife > 0;

    // --- La caméra ---
    let wantFov: number;
    const dir = sc && sc.side === 1 ? -1 : 1;
    if (rewind && sc) {
      const d = dir;
      const shooter = star ? star.root.position : ball.position;
      if (!wasRewind) camSide = shooter.z >= 0 ? -1 : 1;
      if (angle === 1) {
        // Au ras de la pelouse, de côté, du côté opposé au tireur : on voit la frappe partir et finir au fond des filets.
        wantEye.set(d * (W / 2 - 9), 1.4, camSide * 22);
        wantAim.set(lerp(ball.position.x, d * (W / 2), 0.45), 1.1, lerp(ball.position.z, 0, 0.5));
        wantFov = 28;
      } else if (angle === 2) {
        // En plongée, au-dessus de l'entrée de la surface : on voit le tir partir et le gardien battu.
        wantEye.set(d * (W / 2 - 20), 13, shooter.z * 0.4 - camSide * 3);
        wantAim.set(d * (W / 2 - 3), 1, clamp(ball.position.z * 0.5, -7, 7));
        wantFov = 30;
      } else {
        // Derrière le but, un peu en hauteur et de côté : le tir arrive vers la caméra et finit dans les filets devant elle.
        wantEye.set(d * (W / 2 + 8.5), 5.2, camSide * 8);
        wantAim.set(lerp(ball.position.x, shooter.x, 0.3), 1, lerp(ball.position.z, shooter.z, 0.3));
        wantFov = 36;
      }
    } else if (plan === 3 && star) {
      // Le buteur fête son but : un plan serré, à hauteur d'homme, qui se resserre encore doucement.
      const p = star.root.position;
      const ez = Math.min(p.z + 8.5, H / 2 + 2.5);
      const dz = ez - p.z;
      // Un peu au-dessus des têtes : ses coéquipiers l'entourent sans le cacher.
      wantEye.set(p.x - dir * Math.sqrt(Math.max(0, 8.5 * 8.5 - dz * dz)), 3.4, ez);
      wantAim.set(p.x, 1.5 * scale, p.z);
      wantFov = lerp(26, 21, clamp((partyFor - HUG_AFTER) / 2, 0, 1));
    } else if (plan === 1) {
      // Penalty, coup franc : derrière le ballon, dans l'axe du but, un peu décalée pour que le tireur ne cache rien. (Le
      // test de l'image s'y place aussi, derrière le ballon où qu'il soit.)
      const spot = benchTight ? benchSpot.copy(ball.position).setY(0) : setFrom;
      const gx = (dir * W) / 2;
      const ax = spot.x - gx;
      const az = spot.z;
      const al = Math.hypot(ax, az) || 1;
      const off = spot.z >= 0 ? -1.8 : 1.8;
      wantEye.set(
        clamp(spot.x + (ax / al) * 9 - (az / al) * off, -W / 2 - 3, W / 2 + 3),
        2.6,
        clamp(spot.z + (az / al) * 9 + (ax / al) * off, -H / 2 - 3, H / 2 + 3),
      );
      const from = setSeen && !benchTight ? ball.position : spot;
      wantAim.set(lerp(from.x, gx, 0.5), 1.3, lerp(from.z, 0, 0.5));
      wantFov = 28;
    } else if (plan === 2) {
      // Le corner : du poteau de corner, le tireur au premier plan et la surface derrière lui.
      const sz = setFrom.z >= 0 ? 1 : -1;
      wantEye.set(setFrom.x + dir * 3.5, 4.2, setFrom.z + sz * 7);
      const from = setSeen ? ball.position : setFrom;
      wantAim.set(lerp(from.x, dir * (W / 2 - 8), 0.22), 1, lerp(from.z, 0, 0.22));
      wantFov = 40;
    } else if (wide) {
      // Tout le terrain, d'en haut : l'angle s'ouvre jusqu'à ce que les deux buts tiennent dans l'image.
      wantEye.set(0, 88, 66);
      wantAim.set(0, 0, 3);
      wantFov = (2 * Math.atan(Math.max(0.64 / cam.aspect, 0.31)) * 180) / Math.PI;
    } else if (close) {
      // Le plein écran : une caméra de télévision basse et proche, au bord du terrain, qui accompagne le ballon et
      // serre encore le plan sur les occasions.
      const focus = party && star ? star.root.position : ball.position;
      wantEye.set(clamp(focus.x * 0.74, -38, 38), sc ? 11 : 13.5, MID + (sc ? 17 : 21));
      wantAim.set(clamp(focus.x * 0.97, -49, 49), 1.2, clamp(focus.z * 0.7, -22, 18));
      wantFov = sc ? 21 : 25;
    } else {
      // La caméra de télévision : dans la tribune, elle suit le ballon et serre le plan sur les occasions.
      const focus = party && star ? star.root.position : ball.position;
      wantEye.set(clamp(focus.x * 0.55, -26, 26), sc ? 21 : 25, MID + (sc ? 27 : 31));
      wantAim.set(clamp(focus.x * 0.94, -46, 46), 1, clamp(focus.z * 0.5, -14, 12));
      wantFov = sc ? 25 : 30;
    }
    // On coupe d'un plan à l'autre, sans glisser : au début du ralenti, à chaque changement d'angle, au retour au direct.
    const view = rewind ? 10 + angle : plan;
    if (view !== lastView) snap = true;
    lastView = view;
    wasRewind = rewind;
    if (close !== wasClose) snap = true;
    wasClose = close;
    const jumped = snap || calm || wide !== wasWide;
    if (jumped) {
      eye.copy(wantEye);
      aim.copy(wantAim);
      fov = wantFov;
      snap = false;
    } else {
      // De près, le moindre retard se voit : la caméra colle au buteur.
      const k = 1 - Math.exp(-dt * (plan === 3 ? 18 : 2.6));
      eye.lerp(wantEye, k);
      aim.lerp(wantAim, k);
      fov = lerp(fov, wantFov, k);
    }
    wasWide = wide;
    cam.position.copy(eye);
    if (quake > 0.01) {
      // La caméra est plus loin en vue large : il faut la secouer plus fort pour que cela se voie autant.
      const a = quake * quake * (wide ? 1.5 : 0.6);
      cam.position.x += Math.sin(time * 53) * a;
      cam.position.y += Math.sin(time * 67 + 1.3) * a * 0.8;
      quake *= Math.exp(-dt * 2.6);
    } else quake = 0;
    cam.lookAt(aim);
    cam.fov = fov;
    cam.updateProjectionMatrix();
    // La mise au point des plans serrés : sur le buteur qui fête son but, sinon sur le ballon.
    focus.enabled = tight && (benchTight ? benchBlur : blurOk && quality > 0);
    if (focus.enabled) {
      const far = cam.position.distanceTo(plan === 3 && star ? star.root.position : ball.position);
      focusAt = jumped ? far : lerp(focusAt, far, 1 - Math.exp(-dt * 6));
      focus.uniforms.focus.value = focusAt;
    }

    const weather = L.fx ? L.weather : 'clear';
    setSky(weather, wide);
    fall(weather, dt, time, wide, calm);

    // Une coupe se voit : l'image s'assombrit un court instant, comme un fondu entre deux plans.
    if (cutDip > 0) cutDip = Math.max(0, cutDip - dt / 0.4);
    renderer.toneMappingExposure = 1.05 * (1 - 0.6 * cutDip * cutDip);

    if (sun.castShadow) fitShadow();

    // Le détail des joueurs : leur corps complet quand ils sont grands à l'écran, sa version allégée quand ils sont petits
    // (le plan large, le plus courant). `tall` : la hauteur à l'écran (en pixels) d'un joueur placé à un mètre.
    const tall = ((canvas.height / (2 * Math.tan((cam.fov * Math.PI) / 360))) * 1.8 * scale) / Math.max(0.01, cam.zoom);
    for (const team of [...rigs, ghosts]) {
      for (const rig of team) if (rig.model && rig.root.visible) rig.model.detail(tall / cam.position.distanceTo(rig.root.position) > DETAIL_PX);
    }

    if (testing && canvas.clientWidth > 0) benchFrame(dt);
    // L'écran est caché (tunnel, pause tactique) : le terrain continue de vivre, sans être dessiné.
    if (canvas.clientWidth > 0 && !testing) {
      // Le post-traitement ne sert qu'au flou des plans serrés ; sinon l'image se dessine directement.
      if (focus.enabled) composer.render(dt);
      else {
        renderer.render(world, cam);
        renderer.autoClear = false;
        renderer.render(overlay, cam);
        renderer.autoClear = true;
      }
      // Si l'appareil peine (moins de 45 images par seconde pendant une seconde), on allège : d'abord la finesse de
      // l'image, par petites marches, puis le flou des plans serrés, le halo, et enfin les ombres. Quand il y a de la
      // marge (plus de 55 images par seconde pendant cinq secondes), la finesse remonte doucement, mais jamais tout de
      // suite après une baisse : l'image ne fait pas le yoyo.
      warm += dt;
      since += dt;
      // Un écart de plus d'un dixième de seconde entre deux images n'est pas l'appareil qui peine : c'est l'affichage
      // suspendu (onglet ou fenêtre en arrière-plan). On n'en tient pas compte.
      const now = performance.now();
      const gap = now - drawnAt;
      drawnAt = now;
      // Le compteur d'images : relevé deux fois par seconde. Un écart de plus de deux secondes et demie est une pause
      // de l'affichage, pas une image.
      if (gap <= 2500) {
        meter.frames++;
        meter.time += gap;
        if (gap > 20) meter.slow++;
        if (meter.time >= 500) {
          const size = `${Math.round(res * 100)} % (${canvas.width} × ${canvas.height})`;
          const notes = `${tight ? ' · plan serré' : ''}${blurOk ? '' : ' · sans flou'}${quality === 0 ? ' · sans ombres' : ''}`;
          const rate = Math.round((meter.frames * 1000) / meter.time);
          meter.text = `${rate} image${rate > 1 ? 's' : ''}/s · ${Math.round((100 * meter.slow) / meter.frames)} % lentes · finesse ${size}${notes}`;
          meter.frames = meter.time = meter.slow = 0;
        }
      }
      if (gap > 100) warm = 0;
      const seen = warm > 1.5 && document.visibilityState === 'visible';
      pace = seen ? lerp(pace, dt, 0.06) : 1 / 60;
      slow = seen && pace > 1 / 45 ? slow + dt : 0;
      fast = seen && pace < 1 / 55 ? fast + dt : 0;
      raised += dt;
      if (slow > 1) {
        // Une baisse juste après une remontée : la finesse d'avant était trop haute, elle ne sera plus tentée.
        if (raised < 10) cap = Math.max(RES_MIN, res - 0.05);
        if (res > RES_MIN) {
          res = Math.max(RES_MIN, res - 0.1);
          sharpen();
        } else if (focus.enabled) blurOk = false;
        else if (quality > 0) {
          quality--;
          if (quality === 0) {
            renderer.shadowMap.enabled = false;
            sun.castShadow = false;
            sharpen();
          }
        }
        slow = 0;
        warm = 0;
        since = 0;
      } else if (fast > 5 && res < cap && since > 15) {
        res = Math.min(cap, res + 0.05);
        sharpen();
        fast = 0;
        warm = 0;
        raised = 0;
      }
    }
    return sc && sc.caption && u < RESULT_AT ? sc.caption : '';
  };

  /**
   * Le test de l'image, pour savoir ce qui coûte sur un appareil donné (un téléphone, surtout) : la même scène dessinée
   * avec chaque réglage pendant deux secondes, après une demi-seconde de mise en route qui ne compte pas (la carte
   * graphique s'installe, les programmes de dessin se compilent). Pour chacun : les images par seconde (plafonnées par
   * l'écran, souvent à 60) et le temps de calcul du dessin côté processeur (ce que le téléphone passe à préparer l'image,
   * avant que la carte graphique la peigne). Le match continue pendant le test : la caméra peut changer de plan d'un
   * réglage à l'autre, sauf pour les cinq derniers, qui imposent un plan serré derrière le ballon (les joueurs en grand
   * et détaillés) : sans flou, puis avec les trois versions du flou (voir focusPass.ts), dans les mêmes conditions.
   */
  const BENCH: {
    name: string;
    stadium: boolean;
    players: boolean;
    shadows: boolean;
    res: number;
    tight?: boolean;
    blur?: boolean;
    /** La version du flou (celle du jeu si rien n'est dit). */
    filter?: FocusFilter;
  }[] = [
    { name: 'Tout', stadium: true, players: true, shadows: true, res: 1 },
    { name: 'Sans le stade', stadium: false, players: true, shadows: true, res: 1 },
    { name: 'Sans les joueurs', stadium: true, players: false, shadows: true, res: 1 },
    { name: 'Sans les ombres', stadium: true, players: true, shadows: false, res: 1 },
    { name: 'Finesse 60 %', stadium: true, players: true, shadows: true, res: 0.6 },
    { name: 'Plan serré', stadium: true, players: true, shadows: true, res: 1, tight: true },
    { name: 'Plan serré avec flou', stadium: true, players: true, shadows: true, res: 1, tight: true, blur: true },
    { name: 'Flou sans tri', stadium: true, players: true, shadows: true, res: 1, tight: true, blur: true, filter: 'leger' },
    { name: "Flou d'origine", stadium: true, players: true, shadows: true, res: 1, tight: true, blur: true, filter: 'origine' },
  ];
  /**
   * `t` : le temps passé sur le réglage depuis que la mesure peut commencer (`ready`) ; `waited` : le temps passé à
   * attendre ce moment.
   */
  const bench = { step: 0, t: 0, at: 0, frames: 0, time: 0, cpu: 0, slow: 0, lines: [] as string[], res: 1, ready: false, waited: 0 };
  /** Le résultat du dernier test, gardé sous le compteur jusqu'au suivant. */
  let report = '';
  const shadowsOn = (on: boolean): void => {
    renderer.shadowMap.enabled = on;
    sun.castShadow = on;
  };
  const benchFrame = (dt: number): void => {
    const set = BENCH[bench.step];
    const now = performance.now();
    /** Cette image compte : la mesure a commencé, et la mise en route était finie avant elle. */
    let counted = false;
    if (bench.at === 0) {
      // Un nouveau réglage : la finesse, les ombres et le plan changent ici, le stade et les joueurs à chaque image.
      res = set.res;
      sharpen();
      shadowsOn(set.shadows && quality > 0);
      benchTight = !!set.tight;
      benchBlur = !!set.blur;
      focus.filter = set.filter ?? 'tri';
      bench.frames = bench.time = bench.cpu = bench.slow = bench.t = bench.waited = 0;
      // Couper ou rendre les ombres change le programme de dessin de chaque matière : three.js les recompile tous, ce
      // qui prend jusqu'à une seconde sur un téléphone. On les prépare d'avance, et la mesure attend qu'ils soient prêts
      // (trois secondes au plus). Avant, l'image de la recompilation comptait : « sans les ombres » paraissait plus lent
      // que « tout ».
      bench.ready = false;
      const step = bench.step;
      renderer
        .compileAsync(world, cam)
        .catch(() => undefined)
        .then(() => {
          if (testing && bench.step === step) bench.ready = true;
        });
    } else {
      const gap = now - bench.at;
      if (!bench.ready) {
        bench.waited += gap;
        if (bench.waited > 3000) bench.ready = true;
      } else {
        // La première demi-seconde ne compte pas, ni l'image qui la termine : une image très longue (un programme de
        // dessin compilé au premier plan serré, par exemple) ne peut pas entrer dans la mesure en finissant l'attente.
        counted = bench.t > 500 && gap < 1000;
        bench.t += gap;
        if (counted) {
          bench.frames++;
          bench.time += gap;
          if (gap > 20) bench.slow++;
        }
      }
    }
    bench.at = now;
    const hidden: Object3D[] = [];
    const hide = (o: Object3D): void => {
      if (o.visible) {
        o.visible = false;
        hidden.push(o);
      }
    };
    if (!set.stadium) for (let i = stadiumFrom; i < stadiumTo; i++) hide(world.children[i]);
    if (!set.players) for (const rig of [...rigs[0], ...rigs[1], ...ghosts]) hide(rig.root);
    const t0 = performance.now();
    // Dessinée comme le jeu la dessine : avec le flou si le plan est serré et le flou permis.
    if (focus.enabled) composer.render(dt);
    else {
      renderer.render(world, cam);
      renderer.autoClear = false;
      renderer.render(overlay, cam);
      renderer.autoClear = true;
    }
    if (counted) bench.cpu += performance.now() - t0;
    for (const o of hidden) o.visible = true;
    meter.text = `Test de l'image : ${set.name} (${bench.step + 1}/${BENCH.length})…`;
    // Deux secondes d'images comptées (huit au plus en tout) : une très longue image de mise en route (le flou, compilé
    // à sa première image) ne termine pas le réglage avant qu'il ait été mesuré.
    if (bench.time < 2000 && bench.t < 8000) return;
    const n = Math.max(1, bench.frames);
    const rate = Math.round((bench.frames * 1000) / Math.max(1, bench.time));
    bench.lines.push(
      `${set.name} : ${rate} images/s · ${Math.round((100 * bench.slow) / n)} % lentes · dessin ${(bench.cpu / n).toFixed(1).replace('.', ',')} ms`,
    );
    bench.step++;
    bench.at = 0;
    if (bench.step < BENCH.length) return;
    // Fini : le terrain reprend ses réglages d'avant, et l'allègement automatique repart de zéro.
    const dpr = String(Math.round((window.devicePixelRatio || 1) * 100) / 100).replace('.', ',');
    report = `Terrain de ${canvas.clientWidth} × ${canvas.clientHeight} points · ${dpr} pixels par point\n${bench.lines.join('\n')}`;
    console.info(`Test de l'image\n${report}`);
    res = bench.res;
    sharpen();
    shadowsOn(quality > 0);
    benchTight = benchBlur = false;
    focus.filter = 'tri';
    testing = false;
    warm = slow = fast = 0;
    meter.text = '';
  };
  const test = (): void => {
    if (testing) return;
    bench.step = 0;
    bench.at = 0;
    bench.lines = [];
    bench.res = res;
    report = '';
    testing = true;
  };

  return {
    fit,
    test,
    stats: () => (report ? `${meter.text}\n${report}` : meter.text),
    draw,
    dispose: () => {
      gone = true;
      for (const b of bodies) b.dispose();
      for (const x of trash) x.dispose();
      for (const p of passes) p.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}

export default function Pitch3D({ simRef, wide, onFail, ...props }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const meterRef = useRef<HTMLParagraphElement>(null);
  const testRef = useRef<() => void>(() => {});
  // Les valeurs lues par la boucle d'animation, toujours à jour sans relancer la boucle.
  const live = useRef<PitchProps>(props);
  live.current = props;
  const view = useRef({ wide, onFail });
  view.current = { wide, onFail };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stage: Stage;
    try {
      stage = buildStage(canvas, live.current);
    } catch {
      view.current.onFail();
      return;
    }
    // La carte graphique a lâché (onglet resté longtemps en arrière-plan, pilote) : la vue 2D prend le relais.
    const lost = (): void => view.current.onFail();
    canvas.addEventListener('webglcontextlost', lost);
    testRef.current = stage.test;
    const ro = new ResizeObserver(stage.fit);
    ro.observe(canvas);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let shown = '';
    let counted = '';
    const stop = runPitch(simRef, live, (sim, L, u, time, dt, step) => {
      // Si le système demande de réduire les animations, la caméra ne bouge pas : vue large.
      const caption = stage.draw(sim, L, u, time, dt, step, view.current.wide || calm, calm);
      const el = captionRef.current;
      if (el && caption !== shown) {
        shown = caption;
        el.textContent = caption;
        el.hidden = !caption;
      }
      const meter = meterRef.current;
      if (meter) {
        const stats = stage.stats();
        if (stats !== counted) {
          counted = stats;
          meter.textContent = stats;
        }
      }
    });
    return () => {
      stop();
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      stage.dispose();
    };
  }, [simRef]);

  return (
    <div className="pitch3d">
      <canvas ref={canvasRef} role="img" aria-label="Terrain en 3D : animation du match. Les actions sont décrites dans le fil du match." />
      {/* Le nom du coup de pied arrêté, en haut du terrain. */}
      <p ref={captionRef} className="pitch-caption" aria-hidden="true" hidden />
      {/* Le compteur d'images, si l'adresse le demande (« ?ips »). */}
      {METER && (
        <div className="pitch-meter-box">
          <p ref={meterRef} className="pitch-meter" aria-hidden="true" />
          {/* Le test de l'image : ce que coûtent le stade, les joueurs, les ombres et la finesse sur cet appareil. */}
          <button type="button" className="pitch-meter-test" onClick={() => testRef.current()}>Tester l'image</button>
        </div>
      )}
    </div>
  );
}
