// Les formations : pour chacune, ses rangées de postes précis, de la défense vers l'attaque et de la gauche vers la
// droite. Tout le reste s'en déduit : la ligne de chaque place (défenseur, milieu, attaquant), son poste précis, et sa
// place sur le terrain (voir `spotAt`). Une formation a ainsi sa vraie forme : le milieu défensif joue devant la
// défense, le milieu offensif derrière l'attaquant, les ailiers un cran sous l'avant-centre.
//
// L'ordre des places d'une formation ne change jamais : gardien, puis les rangées dans l'ordre. Les compositions
// enregistrées (onze identifiants dans cet ordre) en dépendent.

import { SPOT_LINE, type Spot } from './attributes';
import type { FormationId, Pos } from './types';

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

export const FORMATION_DEFS: Record<FormationId, FormationDef> = {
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

export const FORMATION_IDS = Object.keys(FORMATION_DEFS) as FormationId[];

/** À quelle distance de son but joue chaque poste, ballon au centre du terrain (mètres). */
export const SPOT_DEPTH: Record<Spot, number> = {
  GB: 5, DC: 22, DG: 25, DD: 25, MDC: 37, MC: 43, MG: 46, MD: 46, MOC: 50, AG: 60, AD: 60, BU: 63,
};
/** La largeur du terrain (mètres) : les places d'une rangée s'y répartissent également. */
const WIDTH = 68;

interface Place { spot: Spot; line: Pos; row: number; x: number; y: number }
const PLACES: Partial<Record<FormationId, readonly Place[]>> = {};

/** Les onze places d'une formation, dans leur ordre : gardien, puis les rangées de la défense vers l'attaque. */
export function placesOf(f: FormationId): readonly Place[] {
  return (PLACES[f] ??= [
    { spot: 'GB', line: 'G', row: -1, x: SPOT_DEPTH.GB, y: WIDTH / 2 },
    ...FORMATION_DEFS[f].rows.flatMap((row, r) =>
      row.map((spot, k): Place => ({ spot, line: SPOT_LINE[spot], row: r, x: SPOT_DEPTH[spot], y: (WIDTH * (k + 1)) / (row.length + 1) })),
    ),
  ]);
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
