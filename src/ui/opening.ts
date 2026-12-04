// Le plan d'ouverture, avant le coup d'envoi : la caméra survole le stade comme à la télévision, puis se pose à la place
// de la caméra habituelle. Ici, la trajectoire seule (testée à part) ; Pitch3D la suit, image par image.

/** La durée du survol (secondes). */
export const INTRO_S = 8;
/** Le bandeau du stade (nom, places, affluence) s'affiche pendant cette part du survol. */
export const INTRO_BANNER: readonly [number, number] = [0.06, 0.72];
/** Le tour de la caméra, en parts de demi-tour : du coin droit derrière la tribune principale jusqu'en face d'elle (144°). */
const TURN: readonly [number, number] = [-0.3, 0.5];
/** Le tour occupe cette part du survol ; la caméra rejoint le plan habituel à partir de `JOIN`. */
const ORBIT = 0.8;
const JOIN = 0.6;

/** Une courbe en S plus douce qu'un simple lissage : la caméra part et arrive sans à-coup, même en vitesse. */
export const smoother = (t: number): number => t * t * t * (t * (6 * t - 15) + 10);

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));

type V3 = [number, number, number];
/** Un plan de caméra : d'où elle regarde, ce qu'elle vise, son angle de champ (degrés, vertical). */
export interface Shot {
  eye: V3;
  aim: V3;
  fov: number;
}

/**
 * Le plan de la caméra à l'instant `p` du survol (0 au début, 1 à la fin). La caméra part haut au-dessus du coin droit,
 * derrière la tribune principale (et la grue de ses travaux), passe au-dessus du virage de droite (le kop, ou la tribune
 * qu'on agrandit), puis descend vers la tribune d'en face. Pendant le dernier tiers, elle rejoint le plan `usual` (la
 * caméra que le joueur a choisie) et l'atteint exactement à la fin : pas de coupe. `reach` rapproche le tour d'un petit
 * stade, pour qu'il remplisse l'image comme un grand. Le terrain est centré sur l'origine, z positif du côté des bancs.
 */
export function openingShot(p: number, reach: number, usual: Shot): Shot {
  const s = smoother(clamp01(p / ORBIT));
  const phi = lerp(TURN[0], TURN[1], s) * Math.PI;
  const eye: V3 = [Math.cos(phi) * lerp(150, 112, s) * reach, lerp(92, 38, s) * reach, Math.sin(phi) * lerp(128, 96, s) * reach];
  const aim: V3 = [0, lerp(6, 2, s), 0];
  const join = smoother(clamp01((p - JOIN) / (1 - JOIN)));
  return {
    eye: eye.map((v, i) => lerp(v, usual.eye[i], join)) as V3,
    aim: aim.map((v, i) => lerp(v, usual.aim[i], join)) as V3,
    fov: lerp(lerp(40, 34, s), usual.fov, join),
  };
}
