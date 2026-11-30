// Les mouvements du joueur (public/models/mouvements.json, fabriqué par « npm run mouvements » à partir de mouvements
// Mixamo, et du repos, de la marche et de la course de l'ancien footballeur) : ce module les relit et en refait des
// mouvements que three.js sait jouer sur le modèle.

import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';

/** Les mouvements : passe, frappe, penalty, tête, tacle, chute, blessé, plongeon, prise, attente, sprint, joie, déception… et le repos, la marche et la course. */
export type MoveName =
  | 'passe' | 'frappe' | 'penalty' | 'tete' | 'tacle' | 'chute' | 'blesse' | 'plongeon' | 'prise' | 'gardien' | 'attente' | 'sprint'
  | 'joie' | 'poings' | 'poing' | 'deception' | 'touche' | 'relance' | 'degagement' | 'controle' | 'amorti' | 'feinte' | 'corner' | 'repos' | 'marche' | 'course';

export interface MovesFile {
  source: string;
  fps: number;
  /** Les os animés, dans l'ordre des rotations de chaque image. */
  bones: string[];
  moves: Record<string, { what: string; duration: number; fps: number; hit?: number; q: number[]; hips: number[] }>;
}

/** Un mouvement prêt à jouer, et l'instant où il touche le ballon (secondes depuis son début), s'il le touche. */
export interface Move {
  clip: AnimationClip;
  hit: number;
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
    out.set(name as MoveName, { clip: new AnimationClip(name, (frames - 1) / m.fps, all), hit: m.hit ?? 0 });
  }
  return out;
}

/** Charge les mouvements ; sans eux (fichier absent, hors connexion), le jeu garde ses gestes faits à la main. */
export async function loadMoves(url = MOVES_URL): Promise<Map<MoveName, Move>> {
  try {
    const res = await fetch(url);
    if (!res.ok) return new Map();
    return clipsOf((await res.json()) as MovesFile);
  } catch {
    return new Map();
  }
}
