// Les formations : pour chacune, ses rangées de postes précis, de la défense vers l'attaque et de la gauche vers la
// droite. Tout le reste s'en déduit : la ligne de chaque place (défenseur, milieu, attaquant), son poste précis, et sa
// place sur le terrain (voir `spotAt`). Une formation a ainsi sa vraie forme : le milieu défensif joue devant la
// défense, le milieu offensif derrière l'attaquant, les ailiers un cran sous l'avant-centre.
//
// L'ordre des places d'une formation ne change jamais : gardien, puis les rangées dans l'ordre. Les compositions
// enregistrées (onze identifiants dans cet ordre) en dépendent.
//
// Il y a dix formations toutes faites, et les formations libres : l'entraîneur pose ses dix joueurs de champ où il veut
// sur un terrain de vingt et une places (voir « Les formations libres », plus bas). Une formation libre n'a pas de nom
// à elle : son identifiant dit combien de joueurs elle met à chaque poste, et tout le jeu la lit par les mêmes
// fonctions que les autres (`placesOf`, `rowsOf`, `formationDef`).

import { SPOT_LINE, type Spot } from './attributes';
import type { FormationId, FreeId, Pos, PresetId } from './types';

export interface FormationDef {
  /** Les rangées de joueurs de champ, de la défense vers l'attaque ; dans chacune, de la gauche vers la droite. */
  rows: readonly (readonly Spot[])[];
  /**
   * Effet de la formation sur l'attaque, la défense et le contrôle du jeu (moteur par temps forts). Chaque ligne y vaut la
   * moyenne de ses joueurs : avec un seul attaquant, c'est le meilleur ; avec trois, souvent un ailier plus faible. Les
   * coefficients le compensent, pour qu'à effectif égal aucune formation ne prenne plus de points que le 4-4-2 en
   * moyenne sur douze effectifs (`npm run formations`) ; chacune garde son caractère (les offensives marquent et
   * encaissent davantage).
   */
  att: number;
  def: number;
  ctl: number;
  label: string;
}

export const FORMATION_DEFS: Record<PresetId, FormationDef> = {
  '4-4-2': { rows: [['DG', 'DC', 'DC', 'DD'], ['MG', 'MC', 'MC', 'MD'], ['BU', 'BU']], att: 1.0, def: 1.0, ctl: 1.0, label: 'Équilibrée' },
  '4-3-3': { rows: [['DG', 'DC', 'DC', 'DD'], ['MC', 'MDC', 'MC'], ['AG', 'BU', 'AD']], att: 1.14, def: 0.96, ctl: 0.96, label: 'Offensive' },
  '3-5-2': { rows: [['DC', 'DC', 'DC'], ['MG', 'MC', 'MDC', 'MC', 'MD'], ['BU', 'BU']], att: 1.04, def: 0.93, ctl: 1.07, label: 'Maîtrise du milieu' },
  '5-3-2': { rows: [['DG', 'DC', 'DC', 'DC', 'DD'], ['MC', 'MDC', 'MC'], ['BU', 'BU']], att: 0.94, def: 1.16, ctl: 0.96, label: 'Défensive' },
  '4-5-1': { rows: [['DG', 'DC', 'DC', 'DD'], ['MG', 'MC', 'MOC', 'MC', 'MD'], ['BU']], att: 0.91, def: 1.04, ctl: 1.07, label: 'Prudente' },
  '4-2-3-1': { rows: [['DG', 'DC', 'DC', 'DD'], ['MDC', 'MDC'], ['MG', 'MOC', 'MD'], ['BU']], att: 0.98, def: 1.01, ctl: 1.03, label: 'Moderne' },
  '4-1-4-1': { rows: [['DG', 'DC', 'DC', 'DD'], ['MDC'], ['MG', 'MC', 'MC', 'MD'], ['BU']], att: 0.92, def: 1.07, ctl: 1.04, label: 'Compacte' },
  '4-3-1-2': { rows: [['DG', 'DC', 'DC', 'DD'], ['MC', 'MDC', 'MC'], ['MOC'], ['BU', 'BU']], att: 1.04, def: 0.97, ctl: 1.03, label: 'En losange' },
  '3-4-3': { rows: [['DC', 'DC', 'DC'], ['MG', 'MC', 'MC', 'MD'], ['AG', 'BU', 'AD']], att: 1.19, def: 0.9, ctl: 0.99, label: 'Très offensive' },
  '5-4-1': { rows: [['DG', 'DC', 'DC', 'DC', 'DD'], ['MG', 'MC', 'MC', 'MD'], ['BU']], att: 0.88, def: 1.15, ctl: 0.99, label: 'Très défensive' },
};

/** Les dix formations toutes faites. */
export const FORMATION_IDS = Object.keys(FORMATION_DEFS) as PresetId[];

/** À quelle distance de son but joue chaque poste, ballon au centre du terrain (mètres). */
export const SPOT_DEPTH: Record<Spot, number> = {
  GB: 5, DC: 22, DG: 25, DD: 25, MDC: 37, MC: 43, MG: 46, MD: 46, MOC: 50, AG: 60, AD: 60, BU: 63,
};
/** La largeur du terrain (mètres) : les places d'une rangée s'y répartissent également. */
const WIDTH = 68;

interface Place { spot: Spot; line: Pos; row: number; x: number; y: number }
const PLACES = new Map<string, readonly Place[]>();
const KEEPER: Place = { spot: 'GB', line: 'G', row: -1, x: SPOT_DEPTH.GB, y: WIDTH / 2 };
const placeAt = (spot: Spot, row: number, k: number, n: number): Place => ({ spot, line: SPOT_LINE[spot], row, x: SPOT_DEPTH[spot], y: (WIDTH * (k + 1)) / (n + 1) });

/** Les onze places d'une formation, dans leur ordre : gardien, puis les rangées de la défense vers l'attaque. */
export function placesOf(f: FormationId): readonly Place[] {
  let places = PLACES.get(f);
  if (!places) {
    const shape = isFree(f) ? parseFree(f) : null;
    // La forme d'une formation toute faite, écrite à la main : c'est elle. Un identifiant illisible (une sauvegarde
    // retouchée) : le 4-4-2, plutôt qu'un jeu qui s'arrête.
    const twin = shape && PRESET_BY_CODE.get(codeOf(shape));
    places = twin ? placesOf(twin) : shape ? freePlaces(shape) : [KEEPER, ...presetOf(f).rows.flatMap((row, r) => row.map((spot, k) => placeAt(spot, r, k, row.length)))];
    PLACES.set(f, places);
  }
  return places;
}

/**
 * Les rangées d'une formation telles qu'on les dessine, de l'attaque vers la défense puis le gardien : pour chacune,
 * le rang de ses places dans la formation, de la gauche vers la droite.
 */
export function rowsOf(f: FormationId): number[][] {
  const places = placesOf(f);
  const rows: number[][] = [];
  places.forEach((p, i) => {
    if (p.row >= 0) (rows[p.row] ??= []).push(i);
  });
  return [...rows.reverse(), [0]];
}

const presetOf = (f: FormationId): FormationDef => FORMATION_DEFS[f as PresetId] ?? FORMATION_DEFS['4-4-2'];

// ------------------------------------------------------------------------------------------- Les formations libres
//
// Le terrain de l'entraîneur a cinq bandes, de la défense vers l'attaque. Trois ont un couloir de chaque côté et un axe
// (la défense, le milieu, l'attaque) ; deux n'ont que l'axe (devant la défense, derrière l'attaque). Un couloir prend
// un joueur, un axe trois au plus : vingt et une places de champ, où poser dix joueurs.
//
// Dans une bande, les joueurs se répartissent sur la largeur comme dans une formation toute faite : les joueurs de l'axe
// à égale distance les uns des autres, ceux des couloirs de part et d'autre. Seul leur nombre à chaque poste compte
// (deux défenseurs centraux se placent toujours l'un à gauche, l'autre à droite), et c'est lui que l'identifiant note :
// « L:121-2-101-1-010 » met un latéral gauche, deux défenseurs centraux, un latéral droit, deux milieux défensifs, un
// milieu gauche, aucun milieu central, un milieu droit, un milieu offensif, et un avant-centre sans ailiers.
//
// Une forme qui est celle d'une formation toute faite porte son nom : poser ses joueurs en 4-4-2, c'est jouer le 4-4-2.

/** Une bande du terrain : le poste de son couloir gauche, celui de son axe, celui de son couloir droit. */
export interface Band { left: Spot | null; mid: Spot; right: Spot | null }
/** Les cinq bandes, de la défense vers l'attaque. */
export const BANDS: readonly Band[] = [
  { left: 'DG', mid: 'DC', right: 'DD' },
  { left: null, mid: 'MDC', right: null },
  { left: 'MG', mid: 'MC', right: 'MD' },
  { left: null, mid: 'MOC', right: null },
  { left: 'AG', mid: 'BU', right: 'AD' },
];
/** Le plus de joueurs dans l'axe d'une bande. */
export const MID_MAX = 3;
/**
 * Le moins de joueurs sur chaque ligne. En deçà, les deux moteurs ne savent plus jouer (une ligne vide n'a pas de
 * niveau), et aucune équipe ne joue ainsi. S'y ajoute une règle : pas plus d'attaquants que de défenseurs (voir
 * `shapeProblem`).
 */
export const LINE_MIN: Record<Exclude<Pos, 'G'>, number> = { D: 3, M: 2, A: 1 };
const LINE_NEED: Record<Exclude<Pos, 'G'>, string> = { D: 'Il faut au moins 3 défenseurs', M: 'Il faut au moins 2 milieux', A: 'Il faut au moins 1 attaquant' };

/** Combien de joueurs une formation met à chaque poste. */
export type Shape = Readonly<Record<Spot, number>>;
const EMPTY: Shape = { GB: 1, DG: 0, DC: 0, DD: 0, MDC: 0, MG: 0, MC: 0, MD: 0, MOC: 0, AG: 0, BU: 0, AD: 0 };
/** Les postes de champ, dans l'ordre des places d'une formation libre. */
const FIELD: readonly Spot[] = BANDS.flatMap((b) => [b.left, b.mid, b.right].filter((s): s is Spot => s !== null));

export const isFree = (f: string): f is FreeId => f.startsWith('L:');

const codeOf = (shape: Shape): FreeId => `L:${BANDS.map((b) => [b.left, b.mid, b.right].map((s) => (s ? shape[s] : '')).join('')).join('-')}`;
const FREE = /^L:([01])([0-3])([01])-([0-3])-([01])([0-3])([01])-([0-3])-([01])([0-3])([01])$/;

/** La forme que note l'identifiant d'une formation libre ; null s'il est illisible ou ne compte pas dix joueurs de champ. */
function parseFree(f: string): Shape | null {
  const m = FREE.exec(f);
  if (!m) return null;
  const shape: Record<Spot, number> = { ...EMPTY };
  FIELD.forEach((s, k) => (shape[s] = Number(m[k + 1])));
  return FIELD.reduce((t, s) => t + shape[s], 0) === 10 ? shape : null;
}

/** Les places d'une forme : bande par bande, les joueurs de l'axe à égale distance, ceux des couloirs de part et d'autre. */
function freePlaces(shape: Shape): Place[] {
  const out: Place[] = [KEEPER];
  let row = 0;
  for (const b of BANDS) {
    const left = b.left ? shape[b.left] : 0;
    const right = b.right ? shape[b.right] : 0;
    const mid = shape[b.mid];
    if (left + right + mid === 0) continue;
    // Un joueur de couloir garde son couloir, que l'autre couloir et l'axe soient occupés ou non : la bande se compte
    // comme si elle avait ses deux couloirs et au moins un joueur dans l'axe.
    const wings = left + right > 0;
    const n = (wings ? 2 : 0) + Math.max(mid, wings ? 1 : 0);
    if (left) out.push(placeAt(b.left!, row, 0, n));
    for (let k = 0; k < mid; k++) out.push(placeAt(b.mid, row, (wings ? 1 : 0) + k, n));
    if (right) out.push(placeAt(b.right!, row, n - 1, n));
    row++;
  }
  return out;
}

/** Combien de joueurs une formation met à chaque poste. */
export function shapeOf(f: FormationId): Shape {
  const shape: Record<Spot, number> = { ...EMPTY, GB: 0 };
  for (const p of placesOf(f)) shape[p.spot]++;
  return shape;
}

const PRESET_BY_CODE = new Map<string, PresetId>(FORMATION_IDS.map((f) => [codeOf(shapeOf(f)), f]));

/** La formation qui a cette forme : une formation toute faite si c'est la sienne, sinon une formation libre. */
export function formationOf(shape: Shape): FormationId {
  const code = codeOf(shape);
  return PRESET_BY_CODE.get(code) ?? code;
}

/** Vrai pour une formation que le jeu sait lire : une des dix, ou une formation libre qui tient debout. */
export function isFormation(f: unknown): f is FormationId {
  if (typeof f !== 'string') return false;
  if (!isFree(f)) return f in FORMATION_DEFS;
  const shape = parseFree(f);
  return shape !== null && shapeProblem(shape) === null;
}

/** Combien de joueurs une forme met sur chaque ligne. */
export function linesOf(shape: Shape): Record<Exclude<Pos, 'G'>, number> {
  const n = { D: 0, M: 0, A: 0 };
  for (const s of FIELD) n[SPOT_LINE[s] as 'D' | 'M' | 'A'] += shape[s];
  return n;
}

/** Ce qui empêche une forme d'être jouée (une phrase pour l'entraîneur), ou null si elle tient debout. */
export function shapeProblem(shape: Shape): string | null {
  for (const b of BANDS) {
    if ((b.left && shape[b.left] > 1) || (b.right && shape[b.right] > 1)) return 'Un seul joueur par couloir';
    if (shape[b.mid] > MID_MAX) return 'Trois joueurs au plus dans l’axe';
  }
  if (FIELD.reduce((t, s) => t + shape[s], 0) !== 10) return 'Il faut dix joueurs de champ';
  const n = linesOf(shape);
  for (const line of ['D', 'M', 'A'] as const) if (n[line] < LINE_MIN[line]) return LINE_NEED[line];
  // Le surnombre devant : dans le noyau, quatre ou cinq attaquants devant trois défenseurs gagnaient d'office (jusqu'à
  // +0,72 point par match contre le 4-4-2, `npm run formations -- --moteur noyau`) ; à égalité, plus rien (le 4-2-4 tient).
  if (n.A > n.D) return 'Pas plus d’attaquants que de défenseurs';
  return null;
}

/**
 * Ce qu'un adjoint dirait de la forme d'une formation, en deux mots chacun : un couloir où personne ne joue, un milieu
 * réduit à deux joueurs. Des constats, pas des interdits : l'entraîneur fait ce qu'il veut, il le sait.
 */
export function shapeNotes(f: FormationId): string[] {
  const shape = shapeOf(f);
  const out: string[] = [];
  const left = shape.DG + shape.MG + shape.AG;
  const right = shape.DD + shape.MD + shape.AD;
  if (left === 0 && right === 0) out.push('Couloirs vides');
  else if (left === 0) out.push('Couloir gauche vide');
  else if (right === 0) out.push('Couloir droit vide');
  // Un seul joueur dans tout un couloir, et c'est un défenseur : personne ne l'accompagne devant.
  else if (shape.MG + shape.AG + shape.MD + shape.AD === 0) out.push('Personne devant tes latéraux');
  if (linesOf(shape).M === 2) out.push('Deux milieux seulement');
  return out;
}

/**
 * Le nom d'une formation, tel qu'on l'écrit : celui d'une formation toute faite, ou, pour une formation libre, le nombre
 * de joueurs de chaque bande occupée, de la défense vers l'attaque (« 4-1-3-2 »).
 */
export function formationName(f: FormationId): string {
  if (!isFree(f)) return f;
  const shape = shapeOf(f);
  const twin = PRESET_BY_CODE.get(codeOf(shape));
  if (twin) return twin;
  return BANDS.map((b) => (b.left ? shape[b.left] : 0) + shape[b.mid] + (b.right ? shape[b.right] : 0)).filter((n) => n > 0).join('-');
}

// Les coefficients d'une formation libre (moteur par temps forts). Les dix formations toutes faites ont les leurs,
// réglés un à un pour qu'aucune ne gagne d'office ; il y a 3 439 formes libres, et il leur faut une règle. Elle tient en
// trois temps, tous mesurés (`npm run formes` refait les deux premiers, `npm run formations -- --libres` vérifie le tout) :
//
// 1. Ce que la forme fait d'elle-même au jeu, avant tout coefficient. Chaque ligne vaut la moyenne de ses joueurs, et un
//    attaquant tire cinq fois plus souvent qu'un défenseur : selon le nombre de joueurs à chaque poste, les moyennes et
//    les tireurs changent. `lines` le donne en points par match, poste par poste (ajusté sur les 3 449 formes, pour douze
//    effectifs : l'erreur reste sous 0,06 point).
// 2. Le handicap de toute formation qui n'est pas le 4-4-2 : un dixième de point par match, mesuré sur vingt-sept
//    formations (les neuf autres toutes faites le portent aussi : leurs coefficients le rattrapent) ; un peu plus pour
//    une pointe seule, un peu moins à partir de trois attaquants.
// 3. Le caractère : plus d'attaquants, plus d'attaque et moins de défense ; plus de défenseurs, l'inverse ; plus de
//    milieux, plus de contrôle. Les pentes sont celles qui séparent les dix formations toutes faites.
//
// Les trois coefficients prennent leur caractère, puis montent ou descendent ensemble de ce qu'il faut pour que le
// tout s'annule : `worth` dit ce que vaut un pour cent de chacun, en points par match.
export const FREE_TUNE = {
  /** Ce que vaut, en points par match, une unité de logarithme de chaque coefficient (1 % ≈ un centième de cela). */
  worth: { att: 3.0, def: 3.3, ctl: 3.7 },
  /** Le handicap de toute formation autre que le 4-4-2, en points par match. */
  handicap: 0.1,
  /** Ce qu'un attaquant seul devant coûte de plus (mesuré sur huit formes à une pointe) : personne à qui donner le ballon. */
  lone: 0.08,
  /** Ce que trois attaquants ou plus rapportent de trop (mesuré sur onze formes) : à retirer. */
  trio: 0.04,
  /**
   * Ce que chaque joueur à un poste ajoute à l'avance de la forme sur le 4-4-2, en points par match ; dans l'axe, un
   * second nombre compte avec le carré du nombre de joueurs (trois avant-centres se marchent sur les pieds).
   */
  lines: {
    DG: [0.0251, 0], DD: [0.0251, 0], DC: [-0.0061, 0.0015], MDC: [0.008, -0.007], MG: [0.0119, 0], MD: [0.0119, 0], MC: [-0.0003, -0.0044],
    MOC: [-0.0002, -0.0062], AG: [-0.0178, 0], AD: [-0.0178, 0], BU: [-0.0039, -0.0095], GB: [0, 0],
  } as Record<Spot, readonly [number, number]>,
  /** Le caractère, en logarithme : par défenseur au-delà de quatre, par attaquant au-delà de deux, par milieu défensif, par milieu offensif. */
  char: {
    att: { back: -0.05, front: 0.1, low: -0.01, high: 0.02 },
    def: { back: 0.1, front: -0.04, low: 0.02, high: -0.02 },
    ctl: { back: -0.045, front: -0.04, low: 0, high: 0 },
  },
};

const DEFS = new Map<string, FormationDef>();

/** Ce que le jeu sait d'une formation : ses rangées, ses coefficients, son étiquette. */
export function formationDef(f: FormationId): FormationDef {
  if (!isFree(f)) return presetOf(f);
  let def = DEFS.get(f);
  if (!def) {
    const places = placesOf(f);
    const shape = shapeOf(f);
    const twin = PRESET_BY_CODE.get(codeOf(shape));
    if (twin) return presetOf(twin);
    const n = linesOf(shape);
    const rows: Spot[][] = [];
    for (const p of places) if (p.row >= 0) (rows[p.row] ??= []).push(p.spot);
    const T = FREE_TUNE;
    const char = (c: (typeof T.char)['att']): number => c.back * (n.D - 4) + c.front * (n.A - 2) + c.low * shape.MDC + c.high * shape.MOC;
    const c = { att: char(T.char.att), def: char(T.char.def), ctl: char(T.char.ctl) };
    // Ce qu'il reste à rattraper, une fois le caractère compté : la forme elle-même, et le handicap.
    const own = FIELD.reduce((t, s) => t + T.lines[s][0] * shape[s] + T.lines[s][1] * shape[s] ** 2, 0);
    const lift = (T.handicap + (n.A === 1 ? T.lone : 0) - (n.A >= 3 ? T.trio : 0) - own - (T.worth.att * c.att + T.worth.def * c.def + T.worth.ctl * c.ctl)) / (T.worth.att + T.worth.def + T.worth.ctl);
    const coef = (x: number): number => Math.round(1000 * Math.exp(x + lift)) / 1000;
    def = { rows, att: coef(c.att), def: coef(c.def), ctl: coef(c.ctl), label: 'Sur mesure' };
    DEFS.set(f, def);
  }
  return def;
}

/** Une case du terrain de l'entraîneur : son poste, le joueur qui l'occupe (son rang dans la formation), ou personne. */
export interface Cell {
  spot: Spot;
  /** Le rang de la place qui occupe la case, ou null si elle est libre. */
  place: number | null;
  /** Pour une case libre : le rang que prendrait un joueur posé là parmi ceux de son poste, de la gauche vers la droite. */
  rank: number;
}

/**
 * Le terrain de l'entraîneur pour cette formation : les cinq bandes, de la défense vers l'attaque, chacune avec ses cinq
 * colonnes (couloir gauche, trois places d'axe, couloir droit ; null là où la bande n'a pas de couloir). Les joueurs de
 * l'axe s'y rangent comme ils jouent : seul, au milieu ; à deux, de part et d'autre ; à trois, partout.
 */
export function gridOf(f: FormationId): (Cell | null)[][] {
  const places = placesOf(f);
  const at = (spot: Spot): number[] => places.flatMap((p, i) => (p.spot === spot ? [i] : []));
  return BANDS.map((b) => {
    const mids = at(b.mid);
    const cols: (number | null)[] = mids.length === 1 ? [null, mids[0], null] : mids.length === 2 ? [mids[0], null, mids[1]] : mids.length >= 3 ? mids.slice(0, 3) : [null, null, null];
    const wing = (spot: Spot | null): Cell | null => (spot ? { spot, place: at(spot)[0] ?? null, rank: 0 } : null);
    return [
      wing(b.left),
      ...cols.map((place, k): Cell => ({ spot: b.mid, place, rank: cols.slice(0, k).filter((c) => c !== null).length })),
      wing(b.right),
    ];
  });
}

/** Un déplacement : la nouvelle formation, ses onze joueurs dans l'ordre, et pour chaque place son ancienne place. */
export interface Move { formation: FormationId; on: number[]; from: number[] }

/**
 * Pose le joueur de la place `i` sur une place libre du poste `spot` : la formation change de forme, les dix autres
 * gardent leur poste. `rank` : son rang parmi les joueurs de ce poste, de la gauche vers la droite (à la fin, sans lui).
 * Renvoie une phrase pour l'entraîneur si ce n'est pas possible (le gardien ne bouge pas, une ligne serait trop vide).
 */
export function moveTo(f: FormationId, on: readonly number[], i: number, spot: Spot, rank = Infinity): Move | string {
  const places = placesOf(f);
  if (i <= 0 || i >= places.length || spot === 'GB') return 'Le gardien garde sa place';
  const shape: Record<Spot, number> = { ...shapeOf(f) };
  shape[places[i].spot]--;
  shape[spot]++;
  const problem = shapeProblem(shape);
  if (problem) return problem;
  // Les joueurs de chaque poste, de la gauche vers la droite, sans celui qui bouge ; puis lui, à son nouveau rang.
  const lists = new Map<Spot, number[]>();
  places.forEach((p, k) => {
    if (k !== i) lists.set(p.spot, [...(lists.get(p.spot) ?? []), k]);
  });
  const mates = lists.get(spot) ?? [];
  mates.splice(Math.max(0, Math.min(rank, mates.length)), 0, i);
  lists.set(spot, mates);
  const formation = formationOf(shape);
  const from = placesOf(formation).map((p) => lists.get(p.spot)!.shift()!);
  return { formation, on: from.map((k) => on[k]), from };
}

/** Ce qui empêche de poser le joueur de la place `i` au poste `spot`, ou null si c'est possible. */
export function moveProblem(f: FormationId, i: number, spot: Spot): string | null {
  const r = moveTo(f, placesOf(f).map((_, k) => k), i, spot);
  return typeof r === 'string' ? r : null;
}
