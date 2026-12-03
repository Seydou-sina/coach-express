// Les joueurs MakeHuman du jeu (voir tools/makehuman/ et le README, « Les joueurs MakeHuman ») : de quoi fabriquer
// chacun (sa graine, sa peau, sa coiffure, son origine), et les teints du jeu (rangs dans SKIN_TONES, core/looks.ts)
// auxquels il convient. Un joueur du jeu prend toujours le même d'entre eux, parmi ceux qui vont à son teint (voir `variantOf`).
//
// Tous ont la même carrure et la même stature (1,80 m) dans leur fichier : leurs squelettes ne diffèrent que de très peu,
// et un seul fichier de mouvements sert à tous. La taille et la carrure de chaque joueur viennent ensuite du jeu (`build`).
// Deux coiffures du pack n'y sont pas : « afro01 » (ses mèches, très fines, ne donnent qu'une grille sombre une fois
// réduites) et « short03 » (sa mèche cache un œil).
// Rien ici ne dépend du navigateur : les outils de fabrication le lisent aussi.

export interface MakeHumanVariant {
  graine: number;
  /** La peau MakeHuman (pack « makehuman_system_assets », CC0). */
  peau: string;
  /** La coiffure du même pack. */
  cheveux: string;
  /** L'origine des traits du visage (« mixte » : un mélange). */
  origine: 'african' | 'asian' | 'caucasian' | 'mixte';
  /** Les teints du jeu (0 : le plus clair, 4 : le plus foncé) auxquels il convient. */
  teints: number[];
}

export const MAKEHUMAN_VARIANTS: MakeHumanVariant[] = [
  { graine: 1, peau: 'young_african_male', cheveux: 'short04', origine: 'african', teints: [3, 4] },
  { graine: 2, peau: 'young_caucasian_male', cheveux: 'short02', origine: 'caucasian', teints: [0, 1] },
  { graine: 3, peau: 'young_asian_male', cheveux: 'short01', origine: 'asian', teints: [1, 2] },
  { graine: 4, peau: 'young_caucasian_male2', cheveux: 'short01', origine: 'caucasian', teints: [0, 1, 2] },
  { graine: 5, peau: 'young_african_male', cheveux: 'short01', origine: 'african', teints: [3, 4] },
  { graine: 6, peau: 'young_african_male', cheveux: 'short02', origine: 'mixte', teints: [2, 3] },
  { graine: 7, peau: 'young_asian_male', cheveux: 'short04', origine: 'asian', teints: [1, 2] },
  { graine: 8, peau: 'young_caucasian_male', cheveux: 'ponytail01', origine: 'caucasian', teints: [0, 1, 2] },
];

/** Le fichier d'un joueur MakeHuman, dans public/models. */
export const variantFile = (k: number): string => `makehuman-${k + 1}.glb`;

/**
 * Le joueur MakeHuman d'un joueur du jeu, d'après son teint et son tirage de visage (de 0 à 1, voir `Appearance.visage`) :
 * parmi ceux qui vont à son teint, toujours le même.
 */
export function variantOf(tone: number, visage: number): number {
  const fit = MAKEHUMAN_VARIANTS.map((v, k) => (v.teints.includes(tone) ? k : -1)).filter((k) => k >= 0);
  const pool = fit.length > 0 ? fit : MAKEHUMAN_VARIANTS.map((_, k) => k);
  return pool[Math.min(pool.length - 1, Math.floor(visage * pool.length))];
}
