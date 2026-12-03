// Le joueur de la vue 3D et des portraits : celui du jeu (« Man Player », public/models/athlete.glb), ou, à l'essai, les
// joueurs fabriqués avec MakeHuman (« ?joueurs=makehuman » dans l'adresse : public/models/makehuman-<n>.glb, voir
// tools/makehuman/ et makehumanVariants.ts). Avec eux, chaque joueur du jeu prend toujours le même modèle, parmi ceux
// qui vont à son teint ; « ?joueurs=makehuman-3 » les remplace tous par le troisième (pour l'examiner). Le choix vaut pour
// toute la page ; son nom entre dans la clé des portraits gardés.

import type { Appearance } from '../core/looks';
import { MAKEHUMAN_VARIANTS, variantFile, variantOf } from './makehumanVariants';

const BASE = import.meta.env.BASE_URL;
const wanted = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('joueurs');
const one = /^makehuman-(\d+)$/.exec(wanted ?? '');
const only = one ? Math.min(MAKEHUMAN_VARIANTS.length, Math.max(1, Number(one[1]))) - 1 : -1;

/** Les joueurs à l'essai sont-ils choisis ? */
export const MAKEHUMAN = wanted === 'makehuman' || only >= 0;
/** Les fichiers des modèles, dans l'ordre de leur numéro. */
export const PLAYER_MODEL_URLS: string[] = !MAKEHUMAN
  ? [`${BASE}models/athlete.glb`]
  : only >= 0
    ? [`${BASE}models/${variantFile(only)}`]
    : MAKEHUMAN_VARIANTS.map((_, k) => `${BASE}models/${variantFile(k)}`);
/** Le premier : celui des planches du banc d'essai des mouvements. */
export const PLAYER_MODEL_URL = PLAYER_MODEL_URLS[0];
/** Son nom court, pour distinguer les portraits des uns et des autres. */
export const PLAYER_MODEL_NAME = !MAKEHUMAN ? 'athlete' : only >= 0 ? `makehuman-${only + 1}` : 'makehuman';

/** Le modèle d'un joueur (son rang dans `PLAYER_MODEL_URLS`), d'après son apparence. */
export const modelIndexOf = (a: Pick<Appearance, 'tone' | 'visage'>): number =>
  PLAYER_MODEL_URLS.length > 1 ? variantOf(a.tone, a.visage) : 0;
