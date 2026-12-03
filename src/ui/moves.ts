// Les mouvements du joueur (public/models/mouvements.json, fabriqué par « npm run mouvements » à partir de mouvements
// Mixamo, et du repos, de la marche et de la course de l'ancien footballeur) : ce module les relit et en refait des
// mouvements que three.js sait jouer sur le modèle.

import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';

/**
 * Les mouvements : passe, frappe, penalty, tête, tacle, chute, blessé, plongeon, prise, attente, joie, déception… ; les
 * allures (repos, marche, trot, course, sprint) ; et les petits pas d'un joueur qui reste face au jeu (recul, pas
 * chassés à gauche et à droite), avec ceux du gardien sur sa ligne.
 */
export type MoveName =
  | 'passe' | 'frappe' | 'penalty' | 'tete' | 'tacle' | 'chute' | 'blesse' | 'plongeon' | 'prise' | 'gardien' | 'attente' | 'sprint'
  | 'joie' | 'poings' | 'poing' | 'deception' | 'touche' | 'relance' | 'degagement' | 'controle' | 'amorti' | 'feinte' | 'corner' | 'repos' | 'marche' | 'course'
  | 'trot' | 'recul' | 'pas-g' | 'pas-d' | 'garde-g' | 'garde-d' | 'garde-recul' | 'plongeon-g';

export interface MovesFile {
  source: string;
  fps: number;
  /** Les os animés, dans l'ordre des rotations de chaque image. */
  bones: string[];
  moves: Record<string, { what: string; duration: number; fps: number; hit?: number; stride?: number; mid?: number; q: number[]; hips: number[] }>;
}

/**
 * Un mouvement prêt à jouer, et l'instant où il touche le ballon (secondes depuis son début), s'il le touche. Pour une
 * allure : la distance que couvre son cycle (mètres), et le moment du cycle où le pied gauche passe sous la hanche
 * (de 0 à 1) : c'est ce qui cale les allures les unes sur les autres quand elles se mêlent.
 */
export interface Move {
  clip: AnimationClip;
  hit: number;
  stride?: number;
  mid?: number;
}

/** Le fichier des mouvements, servi avec le jeu. */
export const MOVES_URL = `${import.meta.env.BASE_URL}models/mouvements.json`;

/** Refait chaque mouvement du fichier : une rotation par os et par image, et la place du bassin. */
export function clipsOf(file: MovesFile): Map<MoveName, Move> {
  const out = new Map<MoveName, Move>();
  const n = file.bones.length;
  for (const [name, m] of Object.entries(file.moves)) {
    const frames = m.hips.length / 3;
    if (!Number.isInteger(frames) || frames < 2 || m.q.length !== frames * n * 4) continue;
    const times = Array.from({ length: frames }, (_, f) => f / m.fps);
    const tracks = file.bones.map((bone, b) => {
      const values = new Float32Array(frames * 4);
      for (let f = 0; f < frames; f++) for (let k = 0; k < 4; k++) values[f * 4 + k] = m.q[(f * n + b) * 4 + k];
      return new QuaternionKeyframeTrack(`${bone}.quaternion`, times, values);
    });
    const hips = file.bones[0] === 'Hips' || file.bones.includes('Hips') ? 'Hips' : file.bones[0];
    const all = [...tracks, new VectorKeyframeTrack(`${hips}.position`, times, Float32Array.from(m.hips))];
    out.set(name as MoveName, { clip: new AnimationClip(name, (frames - 1) / m.fps, all), hit: m.hit ?? 0, stride: m.stride, mid: m.mid });
  }
  return out;
}

async function readMoves(url: string): Promise<Map<MoveName, Move>> {
  try {
    const res = await fetch(url);
    if (!res.ok) return new Map();
    return clipsOf((await res.json()) as MovesFile);
  } catch {
    return new Map();
  }
}
/** Les mouvements déjà lus, par fichier : les huit joueurs MakeHuman partagent les leurs (rien ne modifie un mouvement). */
const read = new Map<string, Promise<Map<MoveName, Move>>>();

/** Charge les mouvements ; sans eux (fichier absent, hors connexion), le jeu garde ses gestes faits à la main. */
export function loadMoves(url = MOVES_URL): Promise<Map<MoveName, Move>> {
  let moves = read.get(url);
  if (!moves) {
    moves = readMoves(url);
    read.set(url, moves);
    // Un échec n'est pas gardé : le prochain modèle réessaiera.
    void moves.then((m) => {
      if (m.size === 0) read.delete(url);
    });
  }
  return moves;
}
