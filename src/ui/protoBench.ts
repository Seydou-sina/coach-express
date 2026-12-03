// Le prototype MakeHuman, en développement seulement (« ?prototype=makehuman » dans l'adresse du serveur de dev) : le
// joueur actuel et les joueurs fabriqués avec MakeHuman (tools/makehuman/fabriquer.py ; leurs fichiers sont dans
// modeles-bruts/makehuman, hors du dépôt), côte à côte, sous l'éclairage du match (Pitch3D.tsx), animés par les mêmes
// mouvements : ceux du jeu pour le joueur actuel, les mêmes transposés sur le squelette MakeHuman (retarget.ts).
//
// Avec « &envoyer=5199 », la planche est aussi envoyée (en PNG) à un petit serveur de cette machine, qui l'enregistre :
// de quoi la regarder en pleine taille, hors du navigateur.

import {
  AnimationMixer, Box3, DirectionalLight, DoubleSide, HemisphereLight, Mesh, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, Scene,
  SRGBColorSpace, Vector3, WebGLRenderer, type AnimationClip, type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadMoves, type MoveName } from './moves';
import { MIXAMO_NAMES, retargetClip } from './retarget';

const BASE = import.meta.env.BASE_URL;

interface Model {
  label: string;
  url: string;
  /** Le joueur actuel joue les mouvements tels quels ; un joueur MakeHuman les reçoit transposés. */
  makehuman: boolean;
}

const MODELS: Model[] = [
  { label: 'Joueur actuel (Man Player)', url: `${BASE}models/athlete.glb`, makehuman: false },
  { label: 'MakeHuman · graine 1', url: '/modeles-bruts/makehuman/joueur-1.glb', makehuman: true },
  { label: 'MakeHuman · graine 2', url: '/modeles-bruts/makehuman/joueur-2.glb', makehuman: true },
];

/** Une case de la planche : quel mouvement, à quel instant, et d'où l'on regarde. */
interface Shot {
  label: string;
  /** Sans mouvement : la pose de repos du modèle, tel qu'il sort de son fichier. */
  move: MoveName | null;
  /** L'instant, en part de la durée du mouvement. */
  at: number;
  view: 'face' | 'quart' | 'pied' | 'cote';
}

const SHOTS: Shot[] = [
  { label: 'Au repos, sans mouvement', move: null, at: 0, view: 'face' },
  { label: 'Le visage, de face', move: 'repos', at: 0.3, view: 'face' },
  { label: 'De trois quarts', move: 'repos', at: 0.3, view: 'quart' },
  { label: 'En pied', move: 'repos', at: 0.3, view: 'pied' },
  { label: 'La course', move: 'course', at: 0.25, view: 'cote' },
  { label: 'La course', move: 'course', at: 0.7, view: 'cote' },
  { label: 'La frappe', move: 'frappe', at: 0.45, view: 'pied' },
];

const CELL_W = 300;
const CELL_H = 380;
const HEAD = 34;

/** Les os du jeu, et leur nom dans le squelette « mixamo » de MakeHuman (tel que three.js le lit : sans les deux-points). */
const RENAME: Record<string, string> = Object.fromEntries(Object.entries(MIXAMO_NAMES).map(([game, mixamo]) => [mixamo, game]));
const SAME: Record<string, string> = Object.fromEntries(Object.keys(MIXAMO_NAMES).map((n) => [n, n]));

const stats = (root: Object3D): { tris: number; bones: number } => {
  let tris = 0;
  let bones = 0;
  root.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
    if ((o as { isBone?: boolean }).isBone) bones++;
  });
  return { tris: Math.round(tris), bones };
};

export async function showProto(): Promise<void> {
  const root = document.getElementById('root');
  if (root) root.style.display = 'none';
  document.body.style.margin = '0';
  document.body.style.background = '#10161b';
  const note = document.body.appendChild(document.createElement('p'));
  note.style.cssText = 'color:#cfd8d3;font:14px system-ui;padding:8px';
  note.textContent = 'Prototype MakeHuman : préparation…';

  const loader = new GLTFLoader();
  const moves = await loadMoves();
  // La source des mouvements transposés : un joueur actuel, au repos.
  const source = (await loader.loadAsync(`${BASE}models/athlete.glb`)).scene;
  const loaded: { model: Model; scene: Object3D; clips: Map<MoveName, AnimationClip>; info: string }[] = [];
  for (const model of MODELS) {
    let scene: Object3D;
    try {
      scene = (await loader.loadAsync(model.url)).scene;
    } catch {
      continue; // un joueur pas encore fabriqué
    }
    const s = stats(scene);
    if (model.makehuman) scene.traverse((o) => {
      if ((o as { isBone?: boolean }).isBone && RENAME[o.name]) o.name = RENAME[o.name];
      // MakeHuman se dessine des deux côtés (paupières, lèvres, mèches) ; ses mèches et ses sourcils sont découpés par la
      // transparence de leur image.
      const mesh = o as Mesh;
      if (mesh.isMesh) for (const mat of [mesh.material].flat() as MeshStandardMaterial[]) {
        mat.side = DoubleSide;
        if (mat.transparent || mat.alphaTest > 0) {
          mat.transparent = false;
          mat.alphaTest = 0.5;
          mat.depthWrite = true;
        }
      }
    });
    const clips = new Map<MoveName, AnimationClip>();
    for (const shot of SHOTS) {
      if (!shot.move || clips.has(shot.move)) continue;
      const clip = moves.get(shot.move)?.clip;
      if (!clip) continue;
      clips.set(shot.move, model.makehuman ? retargetClip(scene, source, clip, 30, true, SAME) : clip);
    }
    loaded.push({ model, scene, clips, info: `${s.tris.toLocaleString('fr-FR')} triangles · ${s.bones} os` });
  }

  const gl = document.createElement('canvas');
  gl.width = CELL_W;
  gl.height = CELL_H;
  const renderer = new WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(CELL_W, CELL_H, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x1d4a2e, 1);

  const out = document.createElement('canvas');
  out.width = SHOTS.length * CELL_W;
  out.height = loaded.length * (HEAD + CELL_H) + 40;
  const g = out.getContext('2d')!;
  g.fillStyle = '#10161b';
  g.fillRect(0, 0, out.width, out.height);
  g.fillStyle = '#f2f5f3';
  g.font = '700 20px system-ui, sans-serif';
  g.textBaseline = 'middle';
  g.fillText('Le prototype MakeHuman, à côté du joueur actuel (même éclairage que le match, mêmes mouvements)', 10, 20);

  let y = 40;
  for (const { model, scene, clips, info } of loaded) {
    g.fillStyle = '#cfd8d3';
    g.font = '600 15px system-ui, sans-serif';
    g.fillText(`${model.label} — ${info}`, 10, y + HEAD / 2);
    const world = new Scene();
    world.add(new HemisphereLight('#e6f0ff', '#1c3d29', 1.25));
    for (const [x, z] of [[62, 48], [-62, -48], [62, -48]]) {
      const fill = new DirectionalLight('#eef3ff', 0.75);
      fill.position.set(x, 50, z);
      world.add(fill);
    }
    const sun = new DirectionalLight('#ffffff', 2.1);
    sun.position.set(-34, 62, 44);
    world.add(sun);
    const grass = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: '#2f7d46', roughness: 0.9 }));
    grass.rotation.x = -Math.PI / 2;
    world.add(grass);
    world.add(scene);
    const mixer = new AnimationMixer(scene);
    const camera = new PerspectiveCamera(30, CELL_W / CELL_H, 0.05, 100);
    SHOTS.forEach((shot, i) => {
      // Le joueur actuel n'a pas de pose de liaison montrable (son squelette y est à une autre échelle) : son repos est
      // celui du mouvement « repos ».
      const move = shot.move ?? (model.makehuman ? null : 'repos');
      const clip = move ? clips.get(move) : undefined;
      mixer.stopAllAction();
      if (!move) scene.traverse((o) => (o as { isSkinnedMesh?: boolean }).isSkinnedMesh && (o as unknown as { skeleton: { pose: () => void } }).skeleton.pose());
      if (clip) {
        const action = mixer.clipAction(clip);
        action.reset().play();
        mixer.setTime(clip.duration * shot.at);
      }
      scene.updateMatrixWorld(true);
      const box = new Box3().setFromObject(scene);
      const head = scene.getObjectByName('Head');
      const top = head ? head.getWorldPosition(new Vector3()) : new Vector3(0, box.max.y - 0.12, 0);
      if (shot.view === 'face' || shot.view === 'quart') {
        const a = shot.view === 'face' ? 0 : 0.65;
        const at = top.clone().add(new Vector3(0, 0.06, 0));
        camera.fov = 16;
        camera.position.set(at.x + Math.sin(a) * 1.4, at.y + 0.02, at.z + Math.cos(a) * 1.4);
        camera.lookAt(at);
      } else {
        const a = shot.view === 'cote' ? Math.PI / 2 : 0.5;
        const mid = box.getCenter(new Vector3());
        camera.fov = 30;
        camera.position.set(mid.x + Math.sin(a) * 4.6, mid.y + 0.2, mid.z + Math.cos(a) * 4.6);
        camera.lookAt(mid);
      }
      camera.updateProjectionMatrix();
      renderer.render(world, camera);
      g.drawImage(gl, i * CELL_W, y + HEAD, CELL_W, CELL_H);
      g.strokeStyle = '#10161b';
      g.lineWidth = 2;
      g.strokeRect(i * CELL_W + 1, y + HEAD + 1, CELL_W - 2, CELL_H - 2);
      g.fillStyle = '#e8eeea';
      g.font = '500 12px system-ui, sans-serif';
      g.fillText(shot.label, i * CELL_W + 8, y + HEAD + 14);
    });
    world.remove(scene);
    y += HEAD + CELL_H;
  }
  renderer.dispose();
  note.textContent = `Prototype MakeHuman : ${loaded.length} joueurs.`;
  out.style.maxWidth = '100%';
  document.body.appendChild(out);

  const port = new URLSearchParams(location.search).get('envoyer');
  if (port) {
    const blob = await new Promise<Blob | null>((ok) => out.toBlob(ok, 'image/png'));
    if (blob) await fetch(`http://localhost:${Number(port)}/`, { method: 'POST', body: blob }).catch(() => undefined);
  }
}
