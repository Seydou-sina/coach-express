// Le joueur en détail : son poste précis (parmi douze) et ses quinze notes détaillées, sur 99 comme ses quatre notes.
//
// Les quatre notes du joueur (attaque, défense, physique, mental) restent celles que le jeu garde et fait évoluer :
// l'entraînement, l'âge, le marché, la valeur, l'équilibre des matchs en dépendent, et rien n'y change. Ce sont
// désormais les notes de quatre familles, et chaque note détaillée s'en écarte un peu, dans un sens qui dépend du poste
// précis du joueur (un avant-centre finit mieux qu'il ne centre, un latéral court plus vite qu'il ne pèse) et de lui
// seul. Les écarts d'une famille s'équilibrent : la moyenne de ses notes détaillées est la note de la famille. Un joueur
// qui progresse en attaque progresse donc dans toutes ses notes d'attaque.
//
// Comme l'apparence (looks.ts), le poste précis et les écarts sont tirés une fois pour toutes de l'identifiant du joueur
// et de sa ligne (gardien, défenseur, milieu, attaquant) : les sauvegardes n'ont rien à garder, et une ancienne partie a
// tout de suite ses joueurs en détail. Un poste précis enregistré (`Player.spot`) l'emporte sur le tirage, tant qu'il est
// sur la ligne du joueur (une reconversion change la ligne : le poste précis suit).

import { hashSeed, makeRng, rnd, weighted, type Rng } from './rng';
import type { Player, Pos, StatKey } from './types';

// ---------------------------------------------------------------------------------------------------------- les postes

/** Les douze postes, de l'arrière vers l'avant et de gauche à droite. */
export const SPOTS = ['GB', 'DG', 'DC', 'DD', 'MDC', 'MG', 'MC', 'MD', 'MOC', 'AG', 'BU', 'AD'] as const;
export type Spot = (typeof SPOTS)[number];

/** La ligne de chaque poste : celle dont le jeu se sert pour composer l'équipe. */
export const SPOT_LINE: Record<Spot, Pos> = {
  GB: 'G', DG: 'D', DC: 'D', DD: 'D', MDC: 'M', MG: 'M', MC: 'M', MD: 'M', MOC: 'M', AG: 'A', BU: 'A', AD: 'A',
};

export const SPOT_LABEL: Record<Spot, string> = {
  GB: 'Gardien de but',
  DG: 'Latéral gauche',
  DC: 'Défenseur central',
  DD: 'Latéral droit',
  MDC: 'Milieu défensif',
  MG: 'Milieu gauche',
  MC: 'Milieu central',
  MD: 'Milieu droit',
  MOC: 'Milieu offensif',
  AG: 'Ailier gauche',
  BU: 'Avant-centre',
  AD: 'Ailier droit',
};

/** Les postes de chaque ligne, avec leur part parmi les joueurs de cette ligne. */
const SPOT_DRAW: Record<Pos, readonly [Spot, number][]> = {
  G: [['GB', 1]],
  D: [['DC', 50], ['DG', 25], ['DD', 25]],
  M: [['MC', 35], ['MDC', 20], ['MOC', 15], ['MG', 15], ['MD', 15]],
  A: [['BU', 55], ['AG', 22], ['AD', 23]],
};

/** Les postes voisins : un second poste se prend parmi eux. Le premier de chaque liste est le plus proche. */
const NEIGHBOURS: Record<Spot, readonly Spot[]> = {
  GB: [],
  DG: ['DD', 'DC', 'MG'],
  DC: ['MDC', 'DG', 'DD'],
  DD: ['DG', 'DC', 'MD'],
  MDC: ['MC', 'DC'],
  MG: ['AG', 'MD', 'DG'],
  MC: ['MDC', 'MOC'],
  MD: ['AD', 'MG', 'DD'],
  MOC: ['MC', 'BU'],
  AG: ['AD', 'MG', 'BU'],
  BU: ['MOC', 'AG', 'AD'],
  AD: ['AG', 'MD', 'BU'],
};

/** La part des joueurs de champ qui ont un second poste. */
const SECOND_SHARE = 0.35;

const spotRng = (p: Pick<Player, 'id' | 'pos' | 'detailSeed'>): Rng => makeRng(hashSeed(p.detailSeed ?? p.id, 'GDMA'.indexOf(p.pos), 31337));

/** Le poste tiré d'un joueur et son second poste (null s'il n'en a pas), selon sa ligne. */
function drawSpots(p: Pick<Player, 'id' | 'pos' | 'detailSeed'>): [Spot, Spot | null] {
  // Demandé des milliers de fois par composition : le tirage est gardé.
  const key = (p.detailSeed ?? p.id) * 4 + 'GDMA'.indexOf(p.pos);
  let known = drawnSpots.get(key);
  if (!known) drawnSpots.set(key, (known = rollSpots(p)));
  return known;
}
const drawnSpots = new Map<number, [Spot, Spot | null]>();
function rollSpots(p: Pick<Player, 'id' | 'pos' | 'detailSeed'>): [Spot, Spot | null] {
  const r = spotRng(p);
  const table = SPOT_DRAW[p.pos];
  const first = table[weighted(r, table.map(([, w]) => w))][0];
  const near = NEIGHBOURS[first];
  if (near.length === 0 || rnd(r) >= SECOND_SHARE) return [first, null];
  // Le voisin le plus proche deux fois sur trois.
  return [first, rnd(r) < 0.67 ? near[0] : near[1 + Math.floor(rnd(r) * (near.length - 1))]];
}

/** Le poste précis d'un joueur : celui qu'on lui a donné, s'il est sur sa ligne, sinon celui qu'il a tiré. */
export function spotOf(p: Pick<Player, 'id' | 'pos' | 'spot' | 'detailSeed'>): Spot {
  if (p.spot && SPOT_LINE[p.spot] === p.pos) return p.spot;
  return drawSpots(p)[0];
}

/** Son second poste, s'il en a un (jamais le même que le premier). */
export function secondSpotOf(p: Pick<Player, 'id' | 'pos' | 'spot' | 'detailSeed'>): Spot | null {
  const main = spotOf(p);
  // Un poste précis donné à la main n'a pas de second poste : celui du tirage allait avec le poste tiré.
  const [first, second] = drawSpots(p);
  return first === main ? second : null;
}

/**
 * À quel point un joueur est à l'aise à un poste précis de sa ligne : chez lui à son poste (1), presque autant à son
 * second poste, un peu moins à un poste voisin (l'autre couloir, le cran d'à côté dans l'axe), moins encore ailleurs sur
 * sa ligne (un défenseur central dans un couloir). Hors de sa ligne, c'est l'aisance entre lignes qui compte (ratings.ts) :
 * ici, 1.
 */
export const SPOT_FIT = { second: 0.985, near: 0.96, far: 0.93 } as const;
export function spotFit(p: Pick<Player, 'id' | 'pos' | 'spot' | 'detailSeed'>, spot: Spot): number {
  if (SPOT_LINE[spot] !== p.pos) return 1;
  const main = spotOf(p);
  if (main === spot) return 1;
  if (secondSpotOf(p) === spot) return SPOT_FIT.second;
  return NEIGHBOURS[main].includes(spot) ? SPOT_FIT.near : SPOT_FIT.far;
}

// -------------------------------------------------------------------------------------------------- les notes détaillées

/** Les quinze notes détaillées des joueurs de champ, et les trois du gardien. */
export const DETAILS = ['fin', 'pas', 'dri', 'cen', 'tet', 'tac', 'mar', 'pla', 'vit', 'end', 'for', 'sfr', 'vis', 'act', 'ref', 'sor', 'pie'] as const;
export type DetailKey = (typeof DETAILS)[number];

export const DETAIL_LABEL: Record<DetailKey, string> = {
  fin: 'Finition',
  pas: 'Passe',
  dri: 'Dribble',
  cen: 'Centre',
  tet: 'Jeu de tête',
  tac: 'Tacle',
  mar: 'Marquage',
  pla: 'Placement',
  vit: 'Vitesse',
  end: 'Endurance',
  for: 'Force',
  sfr: 'Sang-froid',
  vis: 'Vision',
  act: 'Activité',
  ref: 'Réflexes',
  sor: 'Sorties',
  pie: 'Jeu au pied',
};

/** Ce que mesure chaque note, en une phrase. */
export const DETAIL_TEXT: Record<DetailKey, string> = {
  fin: 'Cadrer et marquer ses tirs.',
  pas: 'Trouver un coéquipier, court ou long.',
  dri: 'Garder le ballon et passer son adversaire.',
  cen: 'Servir la surface depuis un côté.',
  tet: 'Gagner les ballons aériens et les mettre au fond.',
  tac: 'Prendre le ballon au porteur sans faute.',
  mar: "Coller à l'attaquant qu'on surveille.",
  pla: "Être au bon endroit pour couper les passes.",
  vit: 'Sa vitesse de pointe et son démarrage.',
  end: 'Courir tout le match sans faiblir.',
  for: 'Tenir les duels au contact.',
  sfr: 'Rester lucide sous la pression.',
  vis: 'Voir la passe qui fait mal.',
  act: 'Courir pour l’équipe, avec et sans ballon.',
  ref: 'Arrêter les tirs.',
  sor: 'Sortir au-devant des centres et des ballons en profondeur.',
  pie: 'Relancer proprement du pied.',
};

/** Les notes détaillées de chaque famille, pour un joueur de champ. */
const FIELD_FAMILIES: Record<StatKey, readonly DetailKey[]> = {
  att: ['fin', 'pas', 'dri', 'cen', 'tet'],
  def: ['tac', 'mar', 'pla'],
  phy: ['vit', 'end', 'for'],
  men: ['sfr', 'vis', 'act'],
};
/** Pour un gardien, la défense, c'est son métier : réflexes, sorties et jeu au pied. */
const KEEPER_FAMILIES: Record<StatKey, readonly DetailKey[]> = { ...FIELD_FAMILIES, def: ['ref', 'sor', 'pie'] };

/** Les notes détaillées qui comptent pour ce joueur, famille par famille (dans l'ordre de l'affichage). */
export const familiesOf = (p: Pick<Player, 'pos'>): Record<StatKey, readonly DetailKey[]> => (p.pos === 'G' ? KEEPER_FAMILIES : FIELD_FAMILIES);

/**
 * Le profil de chaque poste : de combien chaque note détaillée s'écarte de sa famille, en moyenne, pour un joueur de ce
 * poste (les notes absentes : 0). Les écarts d'une famille sont recentrés ensuite : seul compte le relief.
 */
const PROFILE: Record<Spot, Partial<Record<DetailKey, number>>> = {
  GB: { ref: 4, sor: 0, pie: -4, pas: 10, fin: -6, dri: -4, tet: 0, vit: -6, for: 6, sfr: 3, vis: -3 },
  DC: { tet: 10, pas: 1, fin: -5, dri: -6, cen: -7, mar: 3, tac: 2, pla: 1, for: 7, vit: -4, end: -3, sfr: 3, vis: -4, act: 1 },
  DG: { cen: 8, dri: 2, pas: 2, fin: -7, tet: -5, tac: 2, mar: 0, pla: -2, vit: 5, end: 4, for: -9, act: 4, vis: -2, sfr: -2 },
  DD: { cen: 8, dri: 2, pas: 2, fin: -7, tet: -5, tac: 2, mar: 0, pla: -2, vit: 5, end: 4, for: -9, act: 4, vis: -2, sfr: -2 },
  MDC: { pas: 7, tet: 3, fin: -6, cen: -5, dri: -2, pla: 4, tac: 2, mar: -2, end: 4, for: 3, vit: -7, act: 4, sfr: 2, vis: -2 },
  MC: { pas: 9, dri: 2, fin: -2, tet: -4, cen: -5, pla: 2, tac: 0, mar: -2, end: 6, vit: -2, for: -4, vis: 6, act: 2, sfr: -2 },
  MG: { cen: 8, dri: 5, pas: 1, fin: -4, tet: -10, tac: 0, pla: 0, mar: 0, vit: 6, end: 3, for: -9, act: 3, vis: 0, sfr: -3 },
  MD: { cen: 8, dri: 5, pas: 1, fin: -4, tet: -10, tac: 0, pla: 0, mar: 0, vit: 6, end: 3, for: -9, act: 3, vis: 0, sfr: -3 },
  MOC: { pas: 5, dri: 6, fin: 3, cen: -4, tet: -10, pla: 2, tac: -2, mar: 0, vit: 2, end: -2, for: 0, vis: 8, sfr: 2, act: -10 },
  AG: { dri: 9, cen: 3, fin: 2, pas: -3, tet: -11, tac: 0, mar: 0, pla: 0, vit: 9, end: 0, for: -9, sfr: 2, vis: 0, act: -2 },
  AD: { dri: 9, cen: 3, fin: 2, pas: -3, tet: -11, tac: 0, mar: 0, pla: 0, vit: 9, end: 0, for: -9, sfr: 2, vis: 0, act: -2 },
  BU: { fin: 10, tet: 4, dri: 0, pas: -6, cen: -8, pla: 2, tac: -1, mar: -1, for: 4, vit: 2, end: -6, sfr: 5, vis: -3, act: -2 },
};

/** Ce que chaque joueur a de propre, au-delà de son poste : de −5 à +5 environ sur chaque note détaillée. */
const OWN = 5;

/** Les écarts des notes détaillées d'un joueur à leur famille, recentrés famille par famille (tirés une fois). */
const offsets = new Map<string, Record<DetailKey, number>>();

function offsetsOf(p: Pick<Player, 'id' | 'pos' | 'spot' | 'detailSeed'>): Record<DetailKey, number> {
  const spot = spotOf(p);
  const key = `${p.detailSeed ?? p.id}:${spot}`;
  const known = offsets.get(key);
  if (known) return known;
  const r = makeRng(hashSeed(p.detailSeed ?? p.id, 2718));
  const profile = PROFILE[spot];
  const out = {} as Record<DetailKey, number>;
  // Le tirage se fait dans l'ordre de DETAILS, toujours le même : changer de poste ne change pas ce qui est propre au joueur.
  for (const k of DETAILS) out[k] = (profile[k] ?? 0) + (rnd(r) * 2 - 1) * OWN;
  for (const keys of Object.values(familiesOf(p))) {
    const mean = keys.reduce((t, k) => t + out[k], 0) / keys.length;
    for (const k of keys) out[k] -= mean;
  }
  // Les notes du métier de l'autre (le gardien pour un joueur de champ, et l'inverse) : bien en dessous de la famille.
  const foreign: readonly DetailKey[] = p.pos === 'G' ? ['tac', 'mar', 'pla'] : ['ref', 'sor', 'pie'];
  for (const k of foreign) out[k] = -35 + out[k];
  offsets.set(key, out);
  return out;
}

/** La famille d'une note détaillée. */
export const FAMILY_OF: Record<DetailKey, StatKey> = {
  fin: 'att', pas: 'att', dri: 'att', cen: 'att', tet: 'att',
  tac: 'def', mar: 'def', pla: 'def', ref: 'def', sor: 'def', pie: 'def',
  vit: 'phy', end: 'phy', for: 'phy',
  sfr: 'men', vis: 'men', act: 'men',
};

const clampNote = (v: number): number => Math.max(1, Math.min(99, Math.round(v)));

/**
 * Une note détaillée d'un joueur, de 1 à 99 : la note de sa famille, plus l'écart propre à son poste et à lui, plus ce
 * que les séances d'entraînement y ont changé (voir training.ts).
 */
export function detailOf(p: Pick<Player, 'id' | 'pos' | 'spot' | 'detailSeed' | 'drill' | StatKey>, k: DetailKey): number {
  return clampNote(p[FAMILY_OF[k]] + offsetsOf(p)[k] + (p.drill?.[k] ?? 0));
}

/** Toutes ses notes détaillées. */
export function detailsOf(p: Pick<Player, 'id' | 'pos' | 'spot' | 'detailSeed' | 'drill' | StatKey>): Record<DetailKey, number> {
  const o = offsetsOf(p);
  const out = {} as Record<DetailKey, number>;
  for (const k of DETAILS) out[k] = clampNote(p[FAMILY_OF[k]] + o[k] + (p.drill?.[k] ?? 0));
  return out;
}

/** L'ordre des familles à l'écran : pour un gardien, son métier d'abord, et l'attaque, qui ne compte guère, à la fin. */
export const familyOrder = (p: Pick<Player, 'pos'>): StatKey[] => (p.pos === 'G' ? ['def', 'phy', 'men', 'att'] : ['att', 'def', 'phy', 'men']);

/**
 * Ses deux points forts : les notes détaillées qui dépassent le plus leur famille (pour une étiquette, une carte). Pour
 * un gardien, l'attaque n'en est pas : savoir passer mieux qu'il ne frappe n'en fait pas un atout.
 */
export function strengthsOf(p: Pick<Player, 'id' | 'pos' | 'spot' | 'detailSeed' | StatKey>, n = 2): DetailKey[] {
  const o = offsetsOf(p);
  const fams = familiesOf(p);
  const mine = (p.pos === 'G' ? (['def', 'phy', 'men'] as const) : (['att', 'def', 'phy', 'men'] as const)).flatMap((f) => fams[f]);
  return [...mine].sort((a, b) => o[b] - o[a] || DETAILS.indexOf(a) - DETAILS.indexOf(b)).slice(0, n);
}
