// Le banc d'essai des mouvements : des planches où l'on photographie un joueur à intervalles réguliers pendant qu'il
// marche, court, tourne, conduit le ballon ou plonge. Les joueurs y sont animés par le même code que ceux du match
// (rig.ts), nourris comme eux : des positions gardées dix fois par seconde, reliées par une courbe.
// Ce module n'est chargé qu'en mode capture (« ?capture=mouvement.… », voir capture.ts) : on regarde les planches après
// un changement, comme on regarde les écrans du jeu (« npm run captures -- --seulement=mouvement »).

import {
  DirectionalLight, GridHelper, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoToneMapping, OrthographicCamera, PlaneGeometry,
  Scene, SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { appearanceOf, BEARDS, HAIR_STYLES } from '../core/looks';
import type { MoveName } from './moves';
import { newDribble, stepDribble } from './dribble';
import { runner } from './paths';
import { loadPlayerModel, type PlayerModel } from './playerModel';
import { freshRig, placeRig, rubOf, type Pose, type Rig } from './rig';

/** Où est un joueur à l'instant t (mètres), et ce qu'il fait. */
type Track = (t: number) => { x: number; z: number; pose?: Partial<Pose> };

interface Actor {
  at: Track;
  /** Son équipe (0 : rouge, 1 : bleue), et s'il est gardien. */
  side?: 0 | 1;
  keeper?: boolean;
}

/** D'où l'on regarde : de côté, de face (le joueur vient vers nous), de dos, de trois quarts, de haut (en plongée), ou du dessus. */
type View = 'cote' | 'face' | 'dos' | 'quart' | 'haut' | 'dessus';

interface Row {
  label: string;
  view: View;
  /** Les instants photographiés (secondes). */
  shots: number[];
  actors: Actor[];
  /** Le ballon : x, hauteur, z. Par défaut, loin devant le premier joueur. */
  ball?: (t: number) => [number, number, number];
  /** La largeur de terrain que montre une image (mètres), et la hauteur pour une vue de côté (2,45 m si rien n'est dit). */
  wide?: number;
  seen?: number;
  /** Le temps joué avant le premier instant, pour que le mouvement soit établi (secondes). */
  lead?: number;
  /** La caméra reste au-dessus de ce point au lieu de suivre le premier joueur. */
  fixed?: [number, number];
  /**
   * Le premier joueur a le ballon dans les pieds : le match le tient à 70 cm devant lui, et le banc le dessine comme
   * le terrain (voir dribble.ts). `kickAt` : il le frappe à cet instant, et le ballon file devant lui.
   */
  carry?: boolean;
  kickAt?: number;
  /**
   * Un tir arrive sur le premier joueur (le gardien, tourné vers +x) à l'instant `at` : il passe à `side` mètres sur
   * sa gauche (négatif : sur sa droite), à la hauteur `high`. Il le capte, le détourne, ou plonge sans l'atteindre.
   */
  save?: { at: number; side: number; high: number; kind: 'prise' | 'parade' | 'battu' };
}

export interface Sheet {
  title: string;
  rows: Row[];
}

const times = (n: number, every: number, from = 0): number[] => Array.from({ length: n }, (_, i) => Math.round((from + i * every) * 1000) / 1000);

/** Tout droit, à vitesse constante, le long de l'axe x. */
const straight = (v: number): Track => (t) => ({ x: v * t, z: 0 });

// ---------- Les planches ----------

const GAITS: [string, number, number][] = [
  ['Marche, 1,3 m/s', 1.3, 0.14],
  ['Petit trot, 2,4 m/s', 2.4, 0.11],
  ['Trot, 3,2 m/s', 3.2, 0.1],
  ['Course, 4,2 m/s', 4.2, 0.09],
  ['Course, 5,4 m/s', 5.4, 0.08],
  ['Course rapide, 6,6 m/s', 6.6, 0.07],
  ['Sprint, 8 m/s', 8, 0.06],
];

/** Un aller, puis un retour : il court vers la droite, puis repart d'où il vient. */
const there = runner([0, 0], [{ until: 2.6, to: [30, 0] }, { until: 9, to: [-10, 0] }]);
/** Un crochet : il court vers la droite, puis part à angle droit. */
const hook = runner([0, 0], [{ until: 2.2, to: [30, 0], k: 0.8 }, { until: 9, to: [11, 30], k: 0.8 }]);
/** Un défenseur qui se décale de quatre mètres sur le côté, sans hâte, le ballon devant lui. */
const shift = runner([0, 0], [{ until: 0.6, to: [0, 0] }, { until: 9, to: [4, 0], k: 0.3 }]);
/** Un défenseur qui recule, le ballon devant lui. */
const retreat = runner([0, 0], [{ until: 0.4, to: [0, 0] }, { until: 9, to: [-7, 0], k: 0.4 }]);
/** Un départ arrêté, à fond. */
const start = runner([0, 0], [{ until: 0.1, to: [0, 0] }, { until: 9, to: [60, 0] }]);
/** Un sprint, puis il s'arrête net. */
const stop = runner([0, 0], [{ until: 2.6, to: [40, 0] }, { until: 9, to: [16.5, 0] }]);

/** Un geste capté, joué sur place : huit instants, de son début à sa fin. */
const gesture = (label: string, name: MoveName, seconds: number, view: View = 'quart', keeper = false): Row => ({
  label: `${label} (« ${name} », ${seconds.toLocaleString('fr-FR')} s)`,
  view,
  shots: times(8, seconds / 7.2),
  actors: [{ at: (t) => ({ x: 0, z: 0, pose: { act: { name, t, w: 1 } } }), keeper }],
  ball: () => [12, 0.11, 0],
  lead: 0.5,
  wide: 3,
});

/** Un tir sur le gardien : huit instants autour du contact (une seconde après le début). */
const faceShot = (label: string, save: Omit<NonNullable<Row['save']>, 'at'>): Row => ({
  label,
  view: 'face',
  shots: [0.55, 0.8, 0.95, 1.05, 1.3, 2.2],
  actors: [{ at: () => ({ x: 0, z: 0 }), keeper: true }],
  lead: 2,
  wide: 5.6,
  seen: 3,
  save: { ...save, at: 1 },
});

export const SHEETS: Record<string, Sheet> = {
  gestes: {
    title: 'Les gestes captés du joueur de champ',
    rows: [
      gesture('La passe', 'passe', 1.458),
      gesture('La frappe', 'frappe', 1.292),
      gesture('La tête', 'tete', 2),
      gesture('Le tacle glissé', 'tacle', 1.5),
      gesture('La chute', 'chute', 2.708),
      gesture('Le contrôle', 'controle', 1.333),
      gesture("L'amorti", 'amorti', 1.167),
      gesture('La feinte', 'feinte', 1.25),
    ],
  },
  gardien: {
    title: 'Les gestes captés du gardien',
    rows: [
      gesture('Le plongeon, de face', 'plongeon', 3.208, 'face', true),
      gesture('Le plongeon, de trois quarts', 'plongeon', 3.208, 'quart', true),
      gesture('La prise, de face', 'prise', 1.25, 'face', true),
      gesture('La prise, de trois quarts', 'prise', 1.25, 'quart', true),
      gesture('La relance à la main', 'relance', 2.042, 'quart', true),
      gesture('Le dégagement', 'degagement', 2, 'quart', true),
    ],
  },
  allures: {
    title: 'Les allures : de la marche au sprint, de côté',
    rows: GAITS.map(([label, v, every]) => ({ label, view: 'cote' as const, shots: times(8, every), actors: [{ at: straight(v) }] })),
  },
  appuis: {
    title: 'Face au jeu : pas chassés et recul',
    rows: [
      { label: 'Pas chassés vers sa gauche, 2,3 m/s (de face)', view: 'cote', shots: times(8, 0.055), actors: [{ at: straight(2.3) }], ball: (t) => [2.3 * t, 0.11, 20] },
      { label: 'Pas chassés vers sa droite, 2,3 m/s (de face)', view: 'cote', shots: times(8, 0.055), actors: [{ at: straight(-2.3) }], ball: (t) => [-2.3 * t, 0.11, 20] },
      { label: 'Petits pas chassés, 1,1 m/s (de face)', view: 'cote', shots: times(8, 0.07), actors: [{ at: straight(1.1) }], ball: (t) => [1.1 * t, 0.11, 20] },
      { label: 'Recul, 2,5 m/s (de côté)', view: 'cote', shots: times(8, 0.058), actors: [{ at: straight(2.5) }], ball: (t) => [2.5 * t - 20, 0.11, 0] },
      { label: 'Recul lent, 1,2 m/s (de côté)', view: 'cote', shots: times(8, 0.075), actors: [{ at: straight(1.2) }], ball: (t) => [1.2 * t - 20, 0.11, 0] },
      { label: 'Le gardien se décale vers sa gauche, 2,1 m/s (de face)', view: 'cote', shots: times(8, 0.055), actors: [{ at: straight(2.1), keeper: true }], ball: (t) => [2.1 * t, 0.11, 20] },
      { label: 'Le gardien recule vers sa ligne, 1,8 m/s (de côté)', view: 'cote', shots: times(8, 0.06), actors: [{ at: straight(1.8), keeper: true }], ball: (t) => [1.8 * t - 20, 0.11, 0] },
    ],
  },
  arrets: {
    title: 'Le gardien face à un tir : il va au ballon',
    rows: [
      faceShot('Il plonge à sa gauche et capte un ballon à mi-hauteur, à 1,9 m de lui', { side: 1.9, high: 1, kind: 'prise' }),
      faceShot('Il détourne à sa droite un tir à ras de terre, à 2,1 m', { side: -2.1, high: 0.25, kind: 'parade' }),
      faceShot('Il va chercher une lucarne à sa gauche : 2,1 m de haut, à 2 m', { side: 2, high: 2.1, kind: 'parade' }),
      faceShot('Le ballon lui arrive dessus, à hauteur de poitrine : il le capte debout', { side: 0.2, high: 1.4, kind: 'prise' }),
      faceShot('Un ballon haut sur lui, à 2,35 m : il saute pour le capter', { side: -0.3, high: 2.35, kind: 'prise' }),
      faceShot('Un ballon bas dans ses pieds : il se penche', { side: 0.1, high: 0.2, kind: 'prise' }),
      faceShot('Battu : il plonge à sa droite, le ballon passe à 3 m', { side: -3, high: 1.2, kind: 'battu' }),
    ],
  },
  duels: {
    title: 'Les duels',
    rows: [
      {
        label: 'Épaule contre épaule : deux adversaires côte à côte, à 5 m/s (de face)', view: 'face', shots: times(8, 0.1), wide: 3,
        actors: [{ at: (t) => ({ x: 5 * t, z: 0.45 }) }, { at: (t) => ({ x: 5 * t, z: -0.45 }), side: 1 }], carry: true,
      },
      {
        label: 'Épaule contre épaule (de haut)', view: 'haut', shots: times(8, 0.1), wide: 4.4,
        actors: [{ at: (t) => ({ x: 5 * t, z: 0.45 }) }, { at: (t) => ({ x: 5 * t, z: -0.45 }), side: 1 }], carry: true,
      },
      {
        label: 'Le tacle debout : le défenseur met le pied en opposition (contact à 1 s)', view: 'quart', shots: times(8, 0.1, 0.6), wide: 3.6, lead: 1.2,
        actors: [
          { at: (t) => ({ x: 3 * t - 3, z: 0 }) },
          { at: (t) => ({ x: 1.1, z: 0.2, pose: { act: t > 0.7 && t < 1.45 ? { name: 'passe' as const, t: 0.458 + t - 1, w: 0.85 * Math.min(1, (t - 0.7) / 0.12, (1.45 - t) / 0.15) } : undefined } }), side: 1 },
        ],
        carry: true, ball: undefined,
      },
      {
        label: 'Le duel de la tête : les deux sautent (contact à 1 s)', view: 'quart', shots: times(8, 0.1, 0.6), wide: 3.6, lead: 1.2,
        actors: [
          { at: (t) => ({ x: 0, z: 0.35, pose: { jump: 0.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.7) / 0.6))), act: t > 0.4 && t < 1.6 ? { name: 'tete' as const, t: 1 + t - 1, w: Math.min(1, (t - 0.4) / 0.12, (1.6 - t) / 0.15) } : undefined } }) },
          { at: (t) => ({ x: 0.5, z: -0.35, pose: { jump: 0.42 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.72) / 0.56))), act: t > 0.55 && t < 1.6 ? { name: 'tete' as const, t: 1 + t - 1, w: Math.min(1, (t - 0.55) / 0.12, (1.6 - t) / 0.15) } : undefined } }), side: 1 },
        ],
        ball: (t) => [0.1 + (t < 1 ? (1 - t) * 6 : (t - 1) * -9), 2.1 + (t < 1 ? (1 - t) * 2.5 - (1 - t) * (1 - t) * 1.2 : 0.4 * (t - 1) - 4 * (t - 1) * (t - 1)), 0.3],
      },
    ],
  },
  balle: {
    title: 'La conduite de balle',
    rows: [
      { label: 'En marchant, 1,4 m/s : une touche à chaque pas', view: 'cote', shots: times(8, 0.14), actors: [{ at: straight(1.4) }], carry: true, wide: 3 },
      { label: 'Au trot, 3 m/s : une touche par foulée, du bon pied', view: 'cote', shots: times(8, 0.1), actors: [{ at: straight(3) }], carry: true, wide: 3 },
      { label: 'En course, 5 m/s', view: 'cote', shots: times(8, 0.09), actors: [{ at: straight(5) }], carry: true, wide: 3.6 },
      { label: 'En sprint, 7,5 m/s : il pousse le ballon loin devant', view: 'cote', shots: times(8, 0.13), actors: [{ at: straight(7.5) }], carry: true, wide: 4.6 },
      { label: 'Au trot, vu de haut : le ballon devant le pied qui le pousse', view: 'haut', shots: times(8, 0.1), actors: [{ at: straight(3) }], carry: true, wide: 4.4 },
      { label: 'En course, puis une passe à 0,6 s : le ballon revient dans les pieds à temps', view: 'cote', shots: times(8, 0.1), actors: [{ at: straight(5) }], carry: true, kickAt: 0.6, wide: 3.6 },
      { label: 'Un crochet balle au pied (de haut)', view: 'haut', shots: times(8, 0.2, 1.9), actors: [{ at: hook }], lead: 1.9, carry: true, wide: 4.4 },
    ],
  },
  virages: {
    title: 'Les changements de direction',
    rows: [
      { label: 'Demi-tour en pleine course : il freine, pivote, repart (de côté)', view: 'cote', shots: times(8, 0.22, 2.75), actors: [{ at: there }], lead: 2.75, wide: 3.2, ball: () => [-10, 0.11, 0] },
      { label: 'Demi-tour en pleine course (de haut)', view: 'haut', shots: times(8, 0.22, 2.75), actors: [{ at: there }], lead: 2.75, wide: 4.4, ball: () => [-10, 0.11, 0] },
      { label: 'Crochet à angle droit (de haut)', view: 'haut', shots: times(8, 0.2, 1.9), actors: [{ at: hook }], lead: 1.9, wide: 4.4, ball: () => [11, 0.11, 30] },
      { label: 'Crochet à angle droit (de trois quarts)', view: 'quart', shots: times(8, 0.2, 1.9), actors: [{ at: hook }], lead: 1.9, wide: 3.2, ball: () => [11, 0.11, 30] },
      { label: 'Départ arrêté : il accélère (de côté)', view: 'cote', shots: times(8, 0.2, 0.1), actors: [{ at: start }], lead: 1, wide: 3.2 },
      { label: 'Arrêt après un sprint : il freine (de côté)', view: 'cote', shots: times(8, 0.2, 2.6), actors: [{ at: stop }], lead: 2.6, wide: 3.2 },
    ],
  },
  placements: {
    title: 'Les déplacements face au jeu, comme dans un match',
    rows: [
      { label: 'Il se décale de quatre mètres, le ballon devant lui (de haut)', view: 'haut', shots: times(8, 0.4, 0.5), actors: [{ at: shift }], lead: 0.5, wide: 4.4, ball: () => [2, 0.11, 14] },
      { label: 'Il se décale de quatre mètres, le ballon devant lui (vu du ballon)', view: 'cote', shots: times(8, 0.16, 1.2), actors: [{ at: shift }], lead: 1.2, ball: () => [2, 0.11, 14] },
      { label: 'Il recule de sept mètres, le ballon devant lui (de haut)', view: 'haut', shots: times(8, 0.4, 0.4), actors: [{ at: retreat }], lead: 0.4, wide: 4.4, ball: () => [14, 0.11, 0] },
      { label: 'Il recule de sept mètres, le ballon devant lui (de côté)', view: 'cote', shots: times(8, 0.12, 1.4), actors: [{ at: retreat }], lead: 1.4, ball: () => [14, 0.11, 0] },
      { label: 'Loin du jeu, il se replace en marchant, sans rester face au ballon (de haut)', view: 'haut', shots: times(8, 0.4, 0.5), actors: [{ at: shift }], lead: 0.5, wide: 4.4, ball: () => [2, 0.11, 60] },
    ],
  },
};

// ---------- Le dessin ----------

/** La largeur de la planche (points), et celle d'une image quand la ligne en compte huit. */
const SHEET_W = 1344;
const CELL_W = 168;
/** La largeur d'une image de cette ligne : la planche est partagée entre ses instants. */
const cellW = (row: Row): number => Math.floor(SHEET_W / row.shots.length);
/** La hauteur de terrain que montre une image d'une vue de côté (mètres) : de quoi voir le joueur en pied, ou en l'air. */
const SEEN = 2.45;
const HEAD = 26;
const FOOT = 16;
const KITS: [string, string][] = [['#c81e1e', '#ffffff'], ['#1d4ed8', '#facc15']];
const KEEPER = '#16a34a';

/** La direction d'où l'on regarde : l'angle autour du joueur (0 : de côté) et la hauteur de la caméra (degrés). */
const CAMERA: Record<View, { yaw: number; pitch: number }> = {
  cote: { yaw: 0, pitch: 7 },
  face: { yaw: 90, pitch: 7 },
  dos: { yaw: -90, pitch: 7 },
  quart: { yaw: 48, pitch: 16 },
  haut: { yaw: 0, pitch: 52 },
  dessus: { yaw: 0, pitch: 90 },
};

/** Dessine une planche : une ligne par mouvement, une image par instant. */
export async function drawSheet(name: string, modelUrl: string): Promise<HTMLCanvasElement> {
  const sheet = SHEETS[name];
  if (!sheet) throw new Error(`planche inconnue : ${name}`);
  const model = await loadPlayerModel(modelUrl);
  const gl = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(0x2f7d46, 1);

  const cols = Math.max(...sheet.rows.map((r) => r.shots.length));
  // La hauteur d'une image : de quoi voir le joueur en pied (2,45 m) pour une vue de côté ; un carré vu du dessus.
  const cellH = (row: Row): number => Math.round(row.view === 'dessus' ? cellW(row) * 0.62 : row.view === 'haut' ? cellW(row) * 0.78 : (cellW(row) * (row.seen ?? SEEN)) / (row.wide ?? 2.4));
  const out = document.createElement('canvas');
  out.width = Math.max(SHEET_W, cols * CELL_W);
  out.height = 44 + sheet.rows.reduce((s, r) => s + HEAD + cellH(r) + FOOT, 0);
  const g = out.getContext('2d')!;
  g.fillStyle = '#10161b';
  g.fillRect(0, 0, out.width, out.height);
  g.fillStyle = '#f2f5f3';
  g.font = '700 20px system-ui, sans-serif';
  g.textBaseline = 'middle';
  g.fillText(sheet.title, 10, 22);

  let y = 44;
  for (const row of sheet.rows) {
    const h = cellH(row);
    g.fillStyle = '#cfd8d3';
    g.font = '600 14px system-ui, sans-serif';
    g.fillText(row.label, 10, y + HEAD / 2);
    shootRow(renderer, model, row, h, (shot, t) => {
      g.drawImage(gl, shot * cellW(row), y + HEAD, cellW(row), h);
      g.strokeStyle = '#10161b';
      g.lineWidth = 2;
      g.strokeRect(shot * cellW(row) + 1, y + HEAD + 1, cellW(row) - 2, h - 2);
      g.fillStyle = '#8fa39a';
      g.font = '500 11px system-ui, sans-serif';
      g.fillText(`${t.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s`, shot * cellW(row) + 6, y + HEAD + h + FOOT / 2);
    });
    y += HEAD + h + FOOT;
  }
  renderer.dispose();
  renderer.forceContextLoss();
  model.dispose();
  return out;
}

/** Joue une ligne de la planche, et rend la main à chaque instant photographié, l'image prête dans le canevas 3D. */
function shootRow(renderer: WebGLRenderer, model: PlayerModel, row: Row, h: number, shot: (n: number, t: number) => void): void {
  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0x6f8f78, 2.2));
  const sun = new DirectionalLight(0xffffff, 1.6);
  sun.position.set(-3, 8, 6);
  scene.add(sun);
  // La pelouse, et un trait tous les mètres (plus marqué tous les cinq) : on y lit la longueur des foulées.
  const grass = new Mesh(new PlaneGeometry(400, 400), new MeshBasicMaterial({ color: 0x2f7d46 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.01;
  scene.add(grass);
  const fine = new GridHelper(400, 400, 0x5fae74, 0x5fae74);
  const coarse = new GridHelper(400, 80, 0xd8f0dc, 0xd8f0dc);
  coarse.position.y = 0.002;
  scene.add(fine, coarse);
  const ballMesh = new Mesh(new SphereGeometry(0.11, 20, 14), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
  scene.add(ballMesh);

  const rigs: Rig[] = row.actors.map((actor, i) => {
    const root = new Group();
    const body = new Group();
    root.add(body);
    const m = model.create();
    body.add(m.group);
    scene.add(root);
    const a = appearanceOf({ id: 7 + i * 13, pos: actor.keeper ? 'G' : 'M', age: 25, phy: 66 });
    const [shirt, trim] = KITS[actor.side ?? 0];
    m.build(a.height / 180, a.wide);
    m.wear(`banc${i}`, () => ({
      shirt: actor.keeper ? KEEPER : shirt, trim: actor.keeper ? '#1f2937' : trim, shorts: actor.keeper ? '#1f2937' : trim, socks: actor.keeper ? KEEPER : shirt,
      skin: a.skin, hair: a.hair, cut: HAIR_STYLES.indexOf(a.style), beard: BEARDS.indexOf(a.beard), gloves: actor.keeper ? '#f4f6f5' : null,
      pattern: 0, boots: a.boots, face: a.face, bulk: a.bulk, band: a.band, sleeves: false, armband: null,
    }));
    m.number(actor.keeper ? 1 : 8 + i, '#ffffff');
    m.detail(true);
    m.freeze();
    return { root, body, model: m, limbs: null, ...freshRig(), phase: 0 };
  });

  const wide = row.wide ?? 2.4;
  const tall = (wide * h) / cellW(row);
  const cam = new OrthographicCamera(-wide / 2, wide / 2, tall / 2, -tall / 2, 0.1, 60);
  const { yaw, pitch } = CAMERA[row.view];
  const top = row.view === 'dessus';
  if (top) cam.up.set(0, 0, -1);
  const dir = new Vector3(Math.sin((yaw * Math.PI) / 180) * Math.cos((pitch * Math.PI) / 180), Math.sin((pitch * Math.PI) / 180), Math.cos((yaw * Math.PI) / 180) * Math.cos((pitch * Math.PI) / 180));
  renderer.setSize(cellW(row), h, false);

  const ball = new Vector3();
  const has = (n: Parameters<PlayerModel['move']>[0]): ReturnType<PlayerModel['move']> => model.move(n);
  const dribble = newDribble();
  const shown = { x: 0, z: 0 };
  // Face à un tir, le gardien regarde d'où vient le ballon.
  const aim = new Vector3(14, 0, 0);
  const DT = 1 / 60;
  let t = row.shots[0] - (row.lead ?? 1.5);
  const stepTo = (target: number): void => {
    while (t < target - 1e-9) {
      const step = Math.min(DT, target - t);
      t += step;
      const first = row.actors[0].at(t);
      const b = row.ball ? row.ball(t) : ([first.x + 40, 0.11, first.z] as [number, number, number]);
      ball.set(b[0], b[1], b[2]);
      let carrying = false;
      let kick = 0;
      let save: Pose['save'];
      if (row.save) {
        // Le gardien est tourné vers +x : sa gauche est vers −z. Le ballon arrive en ligne droite, de quatorze mètres.
        const from = t - row.save.at;
        const [dx, dz] = [0.3, -row.save.side];
        const u = Math.min(1, Math.max(0, 1 + from / 0.7));
        if (from <= 0) ball.set(14 + (dx - 14) * u, 0.4 + (row.save.high - 0.4) * u, dz * u);
        // Après : dans ses mains s'il l'a capté ; détourné, il repart de côté ; battu, il file derrière lui.
        else if (row.save.kind === 'prise') rigs[0].model?.hands(ball);
        else if (row.save.kind === 'parade') ball.set(dx - 2 * from, row.save.high + 3 * from - 4.9 * from * from, dz - Math.sign(row.save.side) * 6 * from);
        else ball.set(dx - 18 * from, row.save.high, dz * (1 + from));
        // Comme dans un match : le geste n'est connu qu'autour du contact.
        if (from > -0.6 && from < 2.3) save = { at: row.save.at, dx, dz, high: row.save.high, from, kind: row.save.kind };
      }
      if (row.carry) {
        // Le ballon du match : à 70 cm devant le porteur, dans sa course ; frappé, il file devant lui.
        const before = row.actors[0].at(t - 0.02);
        const far = Math.hypot(first.x - before.x, first.z - before.z) || 1;
        const [hx, hz] = [(first.x - before.x) / far, (first.z - before.z) / far];
        const since = row.kickAt === undefined ? -1 : t - row.kickAt;
        carrying = since < 0;
        if (carrying) ball.set(first.x + hx * 0.7, 0.11, first.z + hz * 0.7);
        else {
          const from = row.actors[0].at(row.kickAt!);
          ball.set(from.x + hx * (0.7 + 18 * since), 0.11, from.z + hz * (0.7 + 18 * since));
        }
        // Le geste de la passe, autour du contact.
        if (since > -0.18 && since < 0.3) kick = Math.sin((Math.PI * (since + 0.18)) / 0.48);
        const mover = rigs[0];
        if (stepDribble(dribble, {
          dt: step, who: carrying ? { side: 0, idx: 0 } : null, px: first.x, pz: first.z, bx: ball.x, bz: ball.z,
          speed: mover.move.speed, stride: mover.model?.stride() ?? 0, scale: 1, leftFooted: false,
          nextKick: row.kickAt === undefined ? Infinity : Math.max(0, -since), kicking: since > -0.18 && since <= 0,
        }, shown)) {
          ball.x = shown.x;
          ball.z = shown.z;
        }
      }
      row.actors.forEach((actor, i) => {
        const p = actor.at(t);
        const looked = row.save ? aim : ball;
        // Deux joueurs côte à côte : le duel à l'épaule, comme sur le terrain.
        const foe = row.actors.length === 2 && actor.side !== row.actors[1 - i].side ? row.actors[1 - i].at(t) : undefined;
        const rub = foe ? rubOf(rigs[i].move, p.x, p.z, rigs[1 - i].move, foe.x, foe.z) : undefined;
        placeRig(rigs[i], p.x, p.z, step, t, looked, { scale: 1, keeper: actor.keeper, carrier: i === 0 && carrying, kick: i === 0 ? kick : 0, save: i === 0 ? save : undefined, rub, ...p.pose }, has);
      });
      ballMesh.position.copy(ball);
    }
  };
  row.shots.forEach((at, n) => {
    stepTo(at);
    const first = rigs[0].root.position;
    const cx = row.fixed ? row.fixed[0] : first.x;
    const cz = row.fixed ? row.fixed[1] : first.z;
    const cy = top ? 0 : row.view === 'haut' ? 0.8 : tall / 2 - 0.2;
    cam.position.set(cx + dir.x * 20, cy + dir.y * 20, cz + dir.z * 20);
    cam.lookAt(cx, cy, cz);
    renderer.render(scene, cam);
    shot(n, at);
  });
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (mesh.geometry && (mesh === grass || mesh === ballMesh || o === fine || o === coarse)) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
  });
}
