// L'apparence d'un joueur : son teint, ses cheveux, sa barbe, les traits de son visage, sa taille, sa carrure, ses
// chaussures et ses petites habitudes (bandeau, manches longues). Tout est tiré une fois pour toutes de son identifiant :
// le même joueur a la même tête toute sa carrière, sur le terrain en 3D comme sur son portrait dans les écrans, et les
// sauvegardes n'ont rien à garder. Trois choses seulement suivent sa vie : ses cheveux grisonnent avec l'âge, sa
// carrure suit sa note physique, et certains, rasés de près à vingt ans, se laissent pousser la barbe à vingt-deux.
//
// Chaque caractéristique a son propre tirage (avant, la couleur des cheveux et la barbe découlaient du teint : il n'y
// avait que cinq têtes). Les proportions sont celles qu'on voit sur un terrain : la couleur naturelle des cheveux dépend
// du teint, un gardien est grand, un jeune est plus souvent rasé de près.
//
// Rien ici ne dessine : la vue 3D (src/ui/Pitch3D.tsx) et les portraits (src/ui/portraits.ts) lisent ce module.

import { originOf } from './origin';
import { hashSeed, makeRng, rnd, weighted, type Rng } from './rng';
import type { Player } from './types';

/** Les teints, du plus clair au plus foncé. */
export const SKIN_TONES = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'];
/** Les couleurs naturelles des cheveux : noir, brun foncé, châtain, blond, roux. */
export const HAIR_COLORS = ['#17120e', '#3a2414', '#6b4423', '#b8862f', '#a5502a'];
/** Les cheveux gris, avec l'âge. */
export const GREY_HAIR = '#8d8d8d';
/** Les cheveux décolorés (une mode de footballeur) : blond platine, puis blanc. */
export const DYED_HAIR = ['#e3d6ae', '#eeeeea'];
/** Les chaussures : la moitié sont noires, les autres blanches ou de couleur vive. */
export const BOOT_COLORS = ['#14181c', '#14181c', '#14181c', '#f4f6f5', '#e11d48', '#22d3ee', '#facc15', '#f97316'];

/** Les coiffures. */
export const HAIR_STYLES = ['pleine', 'courte', 'rasee', 'volume', 'brosse', 'crete'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];
/** Les barbes : barbu, barbe de trois jours, rasé de près. */
export const BEARDS = ['barbu', 'trois-jours', 'rase'] as const;
export type Beard = (typeof BEARDS)[number];

/** Les traits du visage (voir `Appearance.face`). */
export interface Face {
  wide: number;
  long: number;
  jaw: number;
  nose: number;
  noseLong: number;
  chin: number;
  cheek: number;
  lips: number;
  ears: number;
}
/** Les traits du visage, dans l'ordre (les trois premiers servent à tous les modèles, les autres aux joueurs MakeHuman). */
export const FACE_TRAITS = ['wide', 'long', 'jaw', 'nose', 'noseLong', 'chin', 'cheek', 'lips', 'ears'] as const;

export interface Appearance {
  /** Le teint (rang dans `SKIN_TONES`) et sa couleur. */
  tone: number;
  skin: string;
  /** La couleur des cheveux aujourd'hui (naturelle, grise avec l'âge, ou décolorée). */
  hair: string;
  /** Ses cheveux sont décolorés ; ils sont devenus gris. */
  dyed: boolean;
  grey: boolean;
  style: HairStyle;
  beard: Beard;
  /**
   * Les traits du visage, chacun de −1 à 1 : étroit ou large, court ou long, menton fin ou mâchoire carrée ; et, pour
   * les joueurs MakeHuman (voir src/ui/playerModel.ts), le nez petit ou fort, court ou long, le menton fuyant ou
   * avancé, les pommettes plates ou saillantes, les lèvres fines ou pleines, les oreilles collées ou décollées.
   */
  face: Face;
  /** Sa taille (centimètres). */
  height: number;
  /** La largeur de ses épaules, rapportée à la moyenne (1), et sa musculature, de −1 (sec) à 1 (massif). */
  wide: number;
  bulk: number;
  /** La couleur de ses chaussures. */
  boots: string;
  /** Il joue avec un bandeau dans les cheveux (sa couleur), ou sans (null). */
  band: string | null;
  /** Il porte toujours des manches longues sous son maillot. */
  sleeves: boolean;
  /** Le tirage de son visage (de 0 à 1), quand le modèle des joueurs en a plusieurs (voir src/ui/makehumanVariants.ts). */
  visage: number;
}

/** Ce qu'il faut savoir d'un joueur pour dire à quoi il ressemble. */
export type Looked = Pick<Player, 'id' | 'pos' | 'age' | 'phy'>;

/** La couleur naturelle des cheveux selon le teint (poids de chaque couleur de `HAIR_COLORS`). */
const HAIR_BY_TONE = [
  [14, 28, 30, 24, 4],
  [34, 40, 20, 5, 1],
  [58, 34, 8, 0, 0],
  [86, 14, 0, 0, 0],
  [92, 8, 0, 0, 0],
];
/** La coiffure (poids de chaque coiffure de `HAIR_STYLES`) : les cheveux en volume sont plus fréquents sur les teints foncés. */
const STYLE_WEIGHTS = [30, 28, 12, 6, 14, 10];
const STYLE_WEIGHTS_DARK = [16, 30, 16, 20, 8, 10];

/** La taille (centimètres) : la plus petite, la plus courante, la plus grande, selon le poste. */
const HEIGHTS: Record<Player['pos'], [number, number, number]> = {
  G: [183, 190, 198],
  D: [174, 184, 195],
  M: [166, 178, 190],
  A: [168, 181, 194],
};

/** Un tirage en cloche entre −1 et 1 : les valeurs moyennes sont les plus fréquentes. */
const bell = (r: Rng): number => rnd(r) + rnd(r) - 1;
/** Un tirage en triangle entre `lo` et `hi`, dont `mode` est la valeur la plus courante. */
function triangle(r: Rng, lo: number, mode: number, hi: number): number {
  const u = rnd(r);
  const cut = (mode - lo) / (hi - lo);
  return u < cut ? lo + Math.sqrt(u * (hi - lo) * (mode - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mode));
}

const round2 = (x: number): number => Math.round(x * 100) / 100;

/**
 * L'apparence d'un joueur. Les tirages se font toujours dans le même ordre : pour ajouter une caractéristique sans
 * changer la tête de personne, il faut la tirer en dernier.
 */
export function appearanceOf(p: Looked): Appearance {
  // Un joueur invité (voir origin.ts) garde le visage de son identifiant d'origine.
  const r = makeRng(hashSeed(originOf(p.id), 90210));
  rnd(r);
  const tone = weighted(r, [24, 20, 20, 18, 18]);
  const natural = weighted(r, HAIR_BY_TONE[tone]);
  const style = HAIR_STYLES[weighted(r, tone >= 2 ? STYLE_WEIGHTS_DARK : STYLE_WEIGHTS)];
  // Un jeune est plus souvent rasé de près.
  const beard = BEARDS[weighted(r, p.age <= 21 ? [14, 26, 60] : [32, 30, 38])];
  const wide = round2(bell(r));
  const long = round2(bell(r));
  const jaw = round2(bell(r));
  const [lo, mode, hi] = HEIGHTS[p.pos];
  const height = Math.round(triangle(r, lo, mode, hi));
  const shoulders = bell(r);
  const frame = bell(r);
  const boots = BOOT_COLORS[Math.floor(rnd(r) * BOOT_COLORS.length)];
  const dyeRoll = rnd(r);
  const dye = DYED_HAIR[Math.floor(rnd(r) * DYED_HAIR.length)];
  // Les cheveux grisonnent à un âge propre à chacun, entre 30 et 37 ans (la plupart des joueurs raccrochent avant).
  const greyAt = 30 + Math.floor(rnd(r) * 8);
  const bandRoll = rnd(r);
  const bandColor = rnd(r) < 0.5 ? '#f4f6f5' : '#14181c';
  const sleeves = rnd(r) < 0.12;
  // Tiré en dernier (rien d'autre ne change) : le visage de son modèle, quand le jeu en a plusieurs (le joueur MakeHuman à
  // l'essai, voir src/ui/makehumanVariants.ts).
  const visage = rnd(r);
  // Tirés après lui, pour la même raison : les traits du visage des joueurs MakeHuman. Également répartis de −1 à 1 (et
  // non resserrés vers le milieu comme les trois premiers) : un trait à peine marqué ne se voit pas sur un portrait.
  const even = (): number => round2(rnd(r) * 2 - 1);
  const face: Face = { wide, long, jaw, nose: even(), noseLong: even(), chin: even(), cheek: even(), lips: even(), ears: even() };

  const dyed = dyeRoll < 0.06 && style !== 'rasee';
  const grey = !dyed && p.age >= greyAt;
  // La carrure : les épaules sont de naissance, la musculature suit la note physique (un joueur qui la travaille s'étoffe).
  const bulk = Math.max(-1, Math.min(1, (p.phy - 62) / 26 + frame * 0.35));
  return {
    tone,
    skin: SKIN_TONES[tone],
    hair: dyed ? dye : grey ? GREY_HAIR : HAIR_COLORS[natural],
    dyed,
    grey,
    style,
    beard,
    face,
    height,
    wide: round2(1 + shoulders * 0.06 + bulk * 0.02),
    bulk: round2(bulk),
    boots,
    // Un bandeau ne tient que dans des cheveux assez longs.
    band: bandRoll < 0.07 && (style === 'pleine' || style === 'volume') ? bandColor : null,
    sleeves,
    visage: Math.round(visage * 1000) / 1000,
  };
}

/** La taille d'un joueur, à la française : 1,84 m. */
export const heightText = (cm: number): string => `${Math.floor(cm / 100)},${String(cm % 100).padStart(2, '0')} m`;

/** Une clé qui change dès que l'apparence change : deux joueurs de même clé se dessinent de la même façon. */
export function appearanceKey(a: Appearance): string {
  return [a.tone, a.hair, a.style, a.beard, ...FACE_TRAITS.map((t) => a.face[t]), a.height, a.wide, a.bulk, a.boots, a.band ?? '-', a.sleeves ? 1 : 0].join('|');
}
