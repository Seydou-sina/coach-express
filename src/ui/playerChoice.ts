// Le joueur de la vue 3D et des portraits : celui du jeu (« Man Player », public/models/athlete.glb), ou, à l'essai, le
// joueur fabriqué avec MakeHuman (« ?joueurs=makehuman » dans l'adresse : public/models/makehuman-1.glb, voir
// tools/makehuman/). Le choix vaut pour toute la page ; son nom entre dans la clé des portraits gardés.

const BASE = import.meta.env.BASE_URL;
const wanted = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('joueurs');

/** Le joueur à l'essai est-il choisi ? */
export const MAKEHUMAN = wanted === 'makehuman';
/** Le fichier du joueur. */
export const PLAYER_MODEL_URL = MAKEHUMAN ? `${BASE}models/makehuman-1.glb` : `${BASE}models/athlete.glb`;
/** Son nom court, pour distinguer ses portraits de ceux de l'autre joueur. */
export const PLAYER_MODEL_NAME = MAKEHUMAN ? 'makehuman' : 'athlete';
