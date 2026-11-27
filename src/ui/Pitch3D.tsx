// Terrain en 3D : le même match que la vue 2D, filmé depuis la tribune.
// La position des joueurs et du ballon vient de `pitchSim.ts` ; ici, on construit le stade (pelouse, buts, tribunes,
// projecteurs), on anime des joueurs qui courent, plongent et sautent, et on déplace la caméra.
// Le rendu passe par three.js (WebGL). Ce fichier n'est chargé que si le joueur choisit une vue 3D.
// Tout ce qui est ici n'est que de l'affichage : le hasard utilisé ne change jamais le résultat.

import { useEffect, useRef } from 'react';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, Fog, Group,
  HemisphereLight, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Points,
  PointsMaterial, RepeatWrapping, RingGeometry, Scene as World, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3,
  WebGLRenderer, type Material,
} from 'three';
import { clamp, H, hexToRgb, kits, lerp, MID, RESULT_AT, runPitch, SHOT_AT, W, type PitchProps, type Script, type Sim } from './pitchSim';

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
const BALL_R = 0.34;
const SKIN = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'];
/** Les actions qui finissent par une tête : le ballon arrive à hauteur de crâne et le buteur saute. */
const HEADERS = ['corner', 'cross', 'fkcross'];

interface Rig {
  root: Group;
  body: Group;
  legs: [Group, Group];
  arms: [Group, Group];
  shirt: Mesh[];
  shorts: Mesh;
  socks: Mesh[];
  skin: Mesh[];
  /** Sa position à l'image d'avant, pour connaître sa vitesse. */
  px: number;
  pz: number;
  fresh: boolean;
  face: number;
  phase: number;
  run: number;
  lie: number;
  dive: number;
  diveSign: number;
}

interface Pose {
  scale: number;
  /** À terre (blessé). */
  down?: boolean;
  /** Le gardien plonge. */
  diving?: boolean;
  /** Les bras en l'air : l'équipe fête son but. */
  party?: boolean;
  /** Hauteur du saut. */
  jump?: number;
}

interface Stage {
  fit: () => void;
  draw: (sim: Sim, L: PitchProps, u: number, time: number, dt: number, wide: boolean, calm: boolean) => string;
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
  const chalk = 'rgba(255,255,255,0.88)';
  g.strokeStyle = chalk;
  g.fillStyle = chalk;
  g.lineWidth = 0.24;
  g.strokeRect(0, 0, W, H);
  g.beginPath();
  g.moveTo(W / 2, 0);
  g.lineTo(W / 2, H);
  g.moveTo(W / 2 + 9.15, MID);
  g.arc(W / 2, MID, 9.15, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(W / 2, MID, 0.45, 0, Math.PI * 2);
  g.fill();
  for (const side of [0, 1] as const) {
    const x0 = side === 0 ? 0 : W;
    const d = side === 0 ? 1 : -1;
    g.strokeRect(Math.min(x0, x0 + d * 16.5), MID - 20.15, 16.5, 40.3);
    g.strokeRect(Math.min(x0, x0 + d * 5.5), MID - 9.16, 5.5, 18.32);
    g.beginPath();
    g.arc(x0 + d * 11, MID, 0.4, 0, Math.PI * 2);
    g.fill();
    const open = Math.acos(5.5 / 9.15);
    g.beginPath();
    g.arc(x0 + d * 11, MID, 9.15, side === 0 ? -open : Math.PI - open, side === 0 ? open : Math.PI + open);
    g.stroke();
    for (const cy of [0, H]) {
      const from = side === 0 ? (cy === 0 ? 0 : -Math.PI / 2) : cy === 0 ? Math.PI / 2 : Math.PI;
      g.beginPath();
      g.arc(x0, cy, 1, from, from + Math.PI / 2);
      g.stroke();
    }
  }
  return c;
}

/** La foule : des rangées de spectateurs, pour beaucoup aux couleurs du club qui reçoit. */
function paintCrowd(home: [string, string]): HTMLCanvasElement {
  const [c, g] = canvasOf(256, 128);
  g.fillStyle = '#1b2a22';
  g.fillRect(0, 0, 256, 128);
  const others = ['#b9bdc1', '#3b4252', '#8b6f5a', '#c9a27e', '#2c3e50', '#7a8a99'];
  // Des couleurs un peu éteintes : de loin, une foule trop contrastée scintille.
  g.globalAlpha = 0.6;
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 64; col++) {
      const r = Math.random();
      if (r < 0.1) continue;
      g.fillStyle = r < 0.5 ? home[0] : r < 0.64 ? home[1] : others[Math.floor(Math.random() * others.length)];
      g.fillRect(col * 4, row * 8 + 3, 4, 5);
      g.fillStyle = SKIN[Math.floor(Math.random() * SKIN.length)];
      g.fillRect(col * 4 + 1, row * 8 + 1, 2, 2);
    }
  }
  return c;
}

/** Les panneaux au bord du terrain, aux couleurs du club qui reçoit. */
function paintBoards(home: [string, string]): HTMLCanvasElement {
  const [c, g] = canvasOf(1024, 64);
  const panels = [home[0], '#0b1712', home[1], '#0b1712'];
  g.font = '800 34px "Barlow Condensed", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  panels.forEach((bg, i) => {
    g.fillStyle = bg;
    g.fillRect(i * 256, 0, 256, 64);
    const [r, gr, b] = hexToRgb(bg);
    g.fillStyle = r * 0.3 + gr * 0.59 + b * 0.11 > 140 ? '#0b1712' : '#ffffff';
    g.fillText(i % 2 === 0 ? 'COACH EXPRESS' : 'ALLEZ ! ALLEZ !', i * 256 + 128, 34);
  });
  return c;
}

function paintNet(): HTMLCanvasElement {
  const [c, g] = canvasOf(64, 64);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 5;
  g.strokeRect(0, 0, 64, 64);
  return c;
}

function paintBall(): HTMLCanvasElement {
  const [c, g] = canvasOf(128, 64);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#16211b';
  for (const [x, y] of [[16, 14], [48, 34], [80, 12], [112, 36], [32, 54], [96, 56], [64, 4]]) {
    g.beginPath();
    g.arc(x, y, 7, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function paintCross(): HTMLCanvasElement {
  const [c, g] = canvasOf(32, 32);
  g.fillStyle = '#ffffff';
  g.fillRect(12, 2, 8, 28);
  g.fillRect(2, 12, 28, 8);
  return c;
}

/** Deux maillots de gardien qu'on ne confond ni avec les deux équipes, ni avec la pelouse, ni entre eux. */
function keeperKits(kit: [[string, string], [string, string]]): [string, string] {
  const taken = [hexToRgb(kit[0][0]), hexToRgb(kit[1][0]), hexToRgb('#1f7a45')];
  const options = ['#facc15', '#f97316', '#22d3ee', '#e879f9', '#f8fafc', '#111827'];
  const pick = (): string => {
    let best = options[0];
    let bd = -1;
    for (const o of options) {
      const c = hexToRgb(o);
      const d = Math.min(...taken.map((t) => Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2])));
      if (d > bd) {
        bd = d;
        best = o;
      }
    }
    taken.push(hexToRgb(best));
    return best;
  };
  return [pick(), pick()];
}

function buildStage(canvas: HTMLCanvasElement, first: PitchProps): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;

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
  world.background = new Color('#07120c');
  world.fog = new Fog('#07120c', 150, 430);
  const cam = new PerspectiveCamera(30, 111 / 72, 1, 600);

  // --- La lumière des projecteurs ---
  world.add(new HemisphereLight('#e6f0ff', '#1c3d29', 1.7));
  const sun = new DirectionalLight('#ffffff', 2.3);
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
  world.add(sun);
  trash.push(sun.shadow);

  // --- La pelouse ---
  const PAD = 9;
  const around = new Mesh(keep(new PlaneGeometry(520, 520)), lambert('#0d2a1b'));
  around.rotation.x = -Math.PI / 2;
  around.position.y = -0.03;
  world.add(around);
  const grass = new Mesh(
    keep(new PlaneGeometry(W + 2 * PAD, H + 2 * PAD)),
    keep(new MeshLambertMaterial({ map: texture(paintPitch(PAD, 16)) })),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  world.add(grass);

  // --- Les buts, leurs filets, les poteaux de corner ---
  const white = lambert('#f4f6f5');
  const netMap = texture(paintNet(), true);
  const postGeo = keep(new CylinderGeometry(0.1, 0.1, 2.44, 10));
  const barGeo = keep(new CylinderGeometry(0.1, 0.1, 7.52, 10));
  const netGeos = {
    back: keep(tile(new PlaneGeometry(7.32, 2.44), 24, 8)),
    top: keep(tile(new PlaneGeometry(2, 7.32), 7, 24)),
    side: keep(tile(new PlaneGeometry(2, 2.44), 7, 8)),
  };
  const goals = ([0, 1] as const).map((side) => {
    const gx = side === 0 ? -W / 2 : W / 2;
    const d = side === 0 ? -1 : 1;
    const mat = keep(new MeshBasicMaterial({ map: netMap, transparent: true, opacity: 0.5, side: DoubleSide, depthWrite: false }));
    for (const z of [-3.66, 3.66]) {
      const post = new Mesh(postGeo, white);
      post.position.set(gx, 1.22, z);
      post.castShadow = true;
      const flank = new Mesh(netGeos.side, mat);
      flank.position.set(gx + d, 1.22, z);
      world.add(post, flank);
    }
    const bar = new Mesh(barGeo, white);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, 2.44, 0);
    bar.castShadow = true;
    const back = new Mesh(netGeos.back, mat);
    back.rotation.y = Math.PI / 2;
    back.position.set(gx + d * 2, 1.22, 0);
    const top = new Mesh(netGeos.top, mat);
    top.rotation.x = -Math.PI / 2;
    top.position.set(gx + d, 2.44, 0);
    world.add(bar, back, top);
    return { back, mat, x: gx + d * 2, d };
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

  // --- Les tribunes, les panneaux et les projecteurs ---
  const home = first.colors[0];
  const crowdMap = texture(paintCrowd(home), true);
  // Pas de netteté forcée sur la foule : vue de biais et de loin, elle doit se fondre en une masse de couleurs.
  crowdMap.anisotropy = 1;
  const crowdMat = keep(new MeshBasicMaterial({ map: crowdMap }));
  const boardMat = keep(new MeshBasicMaterial({ map: texture(paintBoards(home), true) }));
  const wallMat = lambert('#10231a');
  const SLOPE = 24;
  const stand = (len: number, x: number, z: number, turn: number): void => {
    const g = new Group();
    const seats = new Mesh(keep(tile(new PlaneGeometry(len, SLOPE), len / 44, 1.5)), crowdMat);
    seats.rotation.x = -Math.PI / 3;
    seats.position.set(0, 1.3 + SLOPE * 0.25, -SLOPE * 0.433);
    const wall = new Mesh(keep(new BoxGeometry(len, 1.3, 0.4)), wallMat);
    wall.position.set(0, 0.65, 0);
    const boards = new Mesh(keep(tile(new PlaneGeometry(len, 1.1), len / 40, 1)), boardMat);
    boards.position.set(0, 0.66, 0.22);
    const rim = new Mesh(keep(new BoxGeometry(len, 3, 0.6)), wallMat);
    rim.position.set(0, 1.3 + SLOPE * 0.5 + 1.2, -SLOPE * 0.866 - 0.3);
    g.add(seats, wall, boards, rim);
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    world.add(g);
  };
  stand(W + 34, 0, -MID - 7, 0);
  stand(H + 14, W / 2 + 9, 0, -Math.PI / 2);
  stand(H + 14, -W / 2 - 9, 0, Math.PI / 2);
  const mastGeo = keep(new CylinderGeometry(0.5, 0.7, 40, 8));
  const lampGeo = keep(new BoxGeometry(9, 5, 0.6));
  const lampMat = keep(new MeshBasicMaterial({ color: '#fff8dc', fog: false }));
  for (const x of [-W / 2 - 24, W / 2 + 24]) {
    const mast = new Mesh(mastGeo, wallMat);
    mast.position.set(x, 20, -MID - 34);
    const lamp = new Mesh(lampGeo, lampMat);
    lamp.position.set(x, 41, -MID - 33.5);
    lamp.lookAt(0, 0, 0);
    world.add(mast, lamp);
  }

  // --- Les joueurs ---
  let kitKey = '';
  const shirtMat = [lambert('#ffffff'), lambert('#ffffff')];
  const shortsMat = [lambert('#ffffff'), lambert('#ffffff')];
  const socksMat = [lambert('#ffffff'), lambert('#ffffff')];
  const keeperMat = [lambert('#ffffff'), lambert('#ffffff')];
  const keeperShorts = lambert('#1f2937');
  const skinMat = SKIN.map(lambert);
  const dressTeams = (colors: PitchProps['colors']): void => {
    const key = colors.flat().join();
    if (key === kitKey) return;
    kitKey = key;
    const kit = kits(colors);
    const keepers = keeperKits(kit);
    for (const s of [0, 1] as const) {
      shirtMat[s].color.set(kit[s][0]);
      socksMat[s].color.set(kit[s][0]);
      shortsMat[s].color.set(kit[s][1]);
      keeperMat[s].color.set(keepers[s]);
    }
  };

  const hip = (g: BufferGeometry, h: number): BufferGeometry => keep(g.translate(0, -h / 2, 0));
  const thighGeo = hip(new BoxGeometry(0.17, 0.42, 0.19), 0.42);
  const shinGeo = keep(new BoxGeometry(0.15, 0.46, 0.17).translate(0, -0.42 - 0.23, 0));
  const armGeo = hip(new BoxGeometry(0.12, 0.56, 0.13), 0.56);
  const shortsGeo = keep(new BoxGeometry(0.44, 0.3, 0.28));
  const torsoGeo = keep(new BoxGeometry(0.48, 0.56, 0.27));
  const headGeo = keep(new SphereGeometry(0.155, 12, 9));

  const makeRig = (): Rig => {
    const root = new Group();
    const body = new Group();
    root.add(body);
    const part = (geo: BufferGeometry, into: Group, x = 0, y = 0): Mesh => {
      const mesh = new Mesh(geo, skinMat[0]);
      mesh.position.set(x, y, 0);
      mesh.castShadow = true;
      into.add(mesh);
      return mesh;
    };
    const limb = (x: number, y: number): Group => {
      const g = new Group();
      g.position.set(x, y, 0);
      body.add(g);
      return g;
    };
    const legs: [Group, Group] = [limb(-0.12, 0.88), limb(0.12, 0.88)];
    const arms: [Group, Group] = [limb(-0.31, 1.6), limb(0.31, 1.6)];
    const torso = part(torsoGeo, body, 0, 1.36);
    const shorts = part(shortsGeo, body, 0, 0.95);
    const head = part(headGeo, body, 0, 1.82);
    const rig: Rig = {
      root, body, legs, arms,
      shirt: [torso, part(armGeo, arms[0]), part(armGeo, arms[1])],
      shorts,
      socks: [part(shinGeo, legs[0]), part(shinGeo, legs[1])],
      skin: [head, part(thighGeo, legs[0]), part(thighGeo, legs[1])],
      px: 0, pz: 0, fresh: true, face: 0, phase: Math.random() * 6, run: 0, lie: 0, dive: 0, diveSign: 1,
    };
    root.visible = false;
    world.add(root);
    return rig;
  };

  const dress = (rig: Rig, s: 0 | 1, keeper: boolean, id: number): void => {
    const shirt = keeper ? keeperMat[s] : shirtMat[s];
    const socks = keeper ? keeperMat[s] : socksMat[s];
    const skin = skinMat[Math.abs(id) % skinMat.length];
    for (const m of rig.shirt) m.material = shirt;
    for (const m of rig.socks) m.material = socks;
    for (const m of rig.skin) m.material = skin;
    rig.shorts.material = keeper ? keeperShorts : shortsMat[s];
  };

  /** Pose un joueur à sa place et l'anime : il se tourne vers sa course (ou vers le ballon), balance bras et jambes. */
  const place = (rig: Rig, x: number, z: number, dt: number, time: number, ball: Vector3, pose: Pose): void => {
    const k = (rate: number): number => 1 - Math.exp(-dt * rate);
    let vx = 0;
    let vz = 0;
    if (!rig.fresh && dt > 0) {
      vx = (x - rig.px) / dt;
      vz = (z - rig.pz) / dt;
    }
    rig.fresh = false;
    rig.px = x;
    rig.pz = z;
    const v = Math.min(9, Math.hypot(vx, vz));
    const want = v > 0.7 ? Math.atan2(vx, vz) : Math.atan2(ball.x - x, ball.z - z);
    let turn = want - rig.face;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (!pose.down && !pose.diving) rig.face += turn * k(v > 0.7 ? 10 : 4);
    rig.run = lerp(rig.run, clamp(v / 5.5, 0, 1), k(8));
    rig.phase += v * dt * (2.5 / pose.scale);
    rig.lie = lerp(rig.lie, pose.down ? 1 : 0, k(6));
    if (pose.diving && rig.dive < 0.05) {
      // Il plonge du côté où il partait : à droite ou à gauche de son regard.
      const side = vx * Math.cos(rig.face) - vz * Math.sin(rig.face);
      rig.diveSign = side >= 0 ? 1 : -1;
    }
    rig.dive = lerp(rig.dive, pose.diving ? 1 : 0, k(pose.diving ? 9 : 4));

    const swing = Math.sin(rig.phase) * rig.run * 0.95;
    rig.legs[0].rotation.x = swing;
    rig.legs[1].rotation.x = -swing;
    if (pose.party) {
      rig.arms[0].rotation.x = -2.7 + Math.sin(time * 11) * 0.25;
      rig.arms[1].rotation.x = -2.7 + Math.cos(time * 11) * 0.25;
    } else {
      const reach = rig.dive * -2.6;
      rig.arms[0].rotation.x = -swing * 0.8 + reach;
      rig.arms[1].rotation.x = swing * 0.8 + reach;
    }
    rig.body.rotation.set(rig.run * 0.16 - rig.lie * (Math.PI / 2), 0, -rig.diveSign * rig.dive * 1.3);
    rig.body.position.y = rig.lie * 0.14 + rig.dive * 0.3;
    rig.root.position.set(x, pose.jump ?? 0, z);
    rig.root.rotation.y = rig.face;
    rig.root.scale.setScalar(pose.scale);
    rig.root.visible = true;
  };

  const rigs: [Rig[], Rig[]] = [[], []];
  const ghosts: Rig[] = [];

  // --- Le ballon, la trace du tir, les repères au-dessus des joueurs ---
  const ball = new Mesh(keep(new SphereGeometry(BALL_R, 18, 12)), keep(new MeshLambertMaterial({ map: texture(paintBall()) })));
  ball.castShadow = true;
  world.add(ball);
  const lastBall = new Vector3();
  const spin = new Vector3();

  const TRAIL = 200;
  const trailGeo = keep(new BufferGeometry());
  const trailPos = new BufferAttribute(new Float32Array(TRAIL * 3), 3);
  trailGeo.setAttribute('position', trailPos);
  const trail = new Line(trailGeo, keep(new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 })));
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
  world.add(label);
  let labelText = '';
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
    world.add(s);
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

  // --- Le tir : sa hauteur à l'arrivée ne dépend que de son issue ---
  let shot: Script | null = null;
  let endH = 0;
  const shotHeight = (sc: Script): number => {
    const r = Math.random();
    if (sc.play === 'through' && sc.outcome === 'save') return 0.3;
    if (sc.outcome === 'goal') return 0.25 + r * 1.7;
    if (sc.outcome === 'save') return 0.5 + r * 1.3;
    if (sc.outcome === 'post') return 0.4 + r * 1.8;
    // Un tir « au-dessus » passe nettement au-dessus de la barre ; un tir à côté reste bas.
    return Math.abs(sc.end.y - MID) < 3.66 ? 3.8 + r : 0.4 + r * 1.6;
  };

  // --- La caméra ---
  const eye = new Vector3();
  const aim = new Vector3();
  const wantEye = new Vector3();
  const wantAim = new Vector3();
  let fov = 30;
  let snap = true;
  let wasWide = false;

  const fit = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    snap = true;
  };
  fit();

  const draw: Stage['draw'] = (sim, L, u, time, dt, wide, calm) => {
    const sc = sim.script;
    const scale = wide ? SCALE_WIDE : SCALE_TV;
    dressTeams(L.colors);

    // --- Le ballon : à la hauteur du terrain s'ajoute celle du tir (et de la tête qui le précède) ---
    if (sc !== shot) {
      shot = sc;
      endH = sc ? shotHeight(sc) : 0;
      trailLen = 0;
    }
    const header = !!sc && HEADERS.includes(sc.play);
    const headH = header ? 1.72 * scale : 0;
    let extra = 0;
    if (sc && u < SHOT_AT) extra = headH * clamp((u - 0.44) / (SHOT_AT - 0.44), 0, 1) ** 2;
    else if (sc && u < RESULT_AT) extra = lerp(headH, endH, (u - SHOT_AT) / (RESULT_AT - SHOT_AT));
    else if (sc) {
      const v = clamp((u - RESULT_AT) / (1 - RESULT_AT), 0, 1);
      if (sc.outcome === 'miss') extra = endH;
      else if (sc.outcome === 'save' && sc.held) extra = lerp(endH, 1.1, v);
      else extra = endH * (1 - v) ** 2;
    }
    const size = wide ? 1.5 : 1;
    ball.scale.setScalar(size);
    ball.position.set(wx(sim.ball.x), BALL_R * size + sim.z + extra, wz(sim.ball.y));
    spin.set(ball.position.z - lastBall.z, 0, lastBall.x - ball.position.x);
    const rolled = spin.length();
    if (rolled > 1e-4 && rolled < 6) ball.rotateOnWorldAxis(spin.divideScalar(rolled), rolled / (BALL_R * size));
    lastBall.copy(ball.position);

    if (sc && u >= SHOT_AT && u < RESULT_AT && trailLen < TRAIL) {
      trailPos.setXYZ(trailLen++, ball.position.x, ball.position.y, ball.position.z);
      trailPos.needsUpdate = true;
    }
    trailGeo.setDrawRange(0, trailLen);
    trail.visible = trailLen > 1;

    // --- Les joueurs ---
    const party = !!sc && sc.outcome === 'goal' && u >= RESULT_AT && !calm;
    const where = new Map<number, Vector3>();
    for (const s of [0, 1] as const) {
      const team = L.m.teams[s];
      const count = Math.min(team.on.length, sim.pos[s].length);
      while (rigs[s].length < count) rigs[s].push(makeRig());
      rigs[s].forEach((rig, i) => {
        if (i >= count) {
          rig.root.visible = false;
          rig.fresh = true;
          return;
        }
        const id = team.on[i];
        const sent = L.off[s].includes(id);
        const left = sent ? (sim.leaving.get(id) ?? 1) : 1;
        // Un expulsé sorti du terrain n'est plus là : on ne voit plus que ses coéquipiers.
        if (left <= 0) {
          rig.root.visible = false;
          rig.fresh = true;
          return;
        }
        const p = sim.pos[s][i];
        const hero = !!sc && sc.side === s && i === sc.shooter;
        dress(rig, s, i === 0, id);
        place(rig, wx(p.x), wz(p.y), dt, time, ball.position, {
          scale: scale * Math.min(1, left * 2.5),
          down: sim.hurt.some((h) => h.id === id),
          diving: !!sc && s !== sc.side && i === 0 && u > SHOT_AT + 0.04 && u < 0.99 && sc.play !== 'through',
          party: party && !!sc && sc.side === s && i > 0,
          jump: hero && header && !calm ? 0.55 * scale * Math.sin(Math.PI * clamp((u - SHOT_AT + 0.1) / 0.2, 0, 1)) : 0,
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
        rig.fresh = true;
        return;
      }
      dress(rig, q.side, q.keeper, i);
      place(rig, wx(q.x), wz(q.y), dt, time, ball.position, { scale: scale * clamp(q.life * 2, 0, 1) });
    });

    // --- Les repères : le tireur, les cartons, la croix du soigneur ---
    const star = sc ? rigs[sc.side][sc.shooter] : undefined;
    ring.visible = !!star && star.root.visible;
    label.visible = ring.visible && !!sc && !!sc.label;
    if (sc && star && ring.visible) {
      ring.position.set(star.root.position.x, 0.04, star.root.position.z);
      ring.scale.setScalar(scale * (1 + Math.sin(u * 40) * 0.06));
      if (label.visible) {
        if (sc.label !== labelText) writeLabel(sc.label);
        const tall = 6.2 * scale;
        label.scale.set(tall, tall * (96 / 512), 1);
        label.position.set(clamp(star.root.position.x, -W / 2 + 6, W / 2 - 6), star.root.position.y + 2.05 * scale + 0.8, star.root.position.z);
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
      show(sprite, where.get(c.id), 2.35 + Math.min(1, 2.6 - c.life) * 0.25, 0.42, 0.6, clamp(c.life * 2, 0, 1));
    }
    for (const s of [0, 1] as const) {
      for (const id of L.off[s]) {
        // Le carton rouge accompagne l'expulsé jusqu'à la sortie.
        if (!where.has(id)) continue;
        const sprite = cards[used++];
        sprite?.material.color.set('#e11d48');
        show(sprite, where.get(id), 2.4, 0.42, 0.6, 1);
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
      goal.back.position.x = goal.x + goal.d * shake * (0.45 + 0.25 * Math.sin(time * 34));
      goal.mat.opacity = 0.5 + 0.45 * shake;
    });
    crowdMat.color.setScalar(0.74 + 0.26 * (sim.net ? sim.net.life : 0));
    if (sim.net && sim.net !== lastNet && sim.net.side === L.me && !calm) {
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
    if (wide) {
      // Tout le terrain, d'en haut : l'angle s'ouvre jusqu'à ce que les deux buts tiennent dans l'image.
      wantEye.set(0, 88, 66);
      wantAim.set(0, 0, 3);
      wantFov = (2 * Math.atan(Math.max(0.64 / cam.aspect, 0.31)) * 180) / Math.PI;
    } else {
      // La caméra de télévision : dans la tribune, elle suit le ballon et serre le plan sur les occasions.
      const focus = party && star ? star.root.position : ball.position;
      wantEye.set(clamp(focus.x * 0.55, -26, 26), sc ? 21 : 25, MID + (sc ? 27 : 31));
      wantAim.set(clamp(focus.x * 0.94, -46, 46), 1, clamp(focus.z * 0.5, -14, 12));
      wantFov = sc ? 25 : 30;
    }
    if (snap || calm || wide !== wasWide) {
      eye.copy(wantEye);
      aim.copy(wantAim);
      fov = wantFov;
      snap = false;
    } else {
      const k = 1 - Math.exp(-dt * 2.6);
      eye.lerp(wantEye, k);
      aim.lerp(wantAim, k);
      fov = lerp(fov, wantFov, k);
    }
    wasWide = wide;
    cam.position.copy(eye);
    cam.lookAt(aim);
    cam.fov = fov;
    cam.updateProjectionMatrix();

    // L'écran est caché (tunnel, pause tactique) : le terrain continue de vivre, sans être dessiné.
    if (canvas.clientWidth > 0) renderer.render(world, cam);
    return sc && sc.caption && u < RESULT_AT ? sc.caption : '';
  };

  return {
    fit,
    draw,
    dispose: () => {
      for (const x of trash) x.dispose();
      renderer.dispose();
    },
  };
}

export default function Pitch3D({ simRef, wide, onFail, ...props }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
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
    const ro = new ResizeObserver(stage.fit);
    ro.observe(canvas);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let shown = '';
    const stop = runPitch(simRef, live, (sim, L, u, time, dt) => {
      // Si le système demande de réduire les animations, la caméra ne bouge pas : vue large.
      const caption = stage.draw(sim, L, u, time, dt, view.current.wide || calm, calm);
      const el = captionRef.current;
      if (el && caption !== shown) {
        shown = caption;
        el.textContent = caption;
        el.hidden = !caption;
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
    </div>
  );
}
