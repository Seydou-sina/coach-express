// Le championnat type des outils de mesure (la référence, le calibrage, les affiches) : les dix clubs de la dernière
// division du monde 4242. Leur formation est fixée ici, pour que l'étalon ne bouge pas quand le jeu gagne des
// formations : ce sont celles qu'ils tiraient quand le jeu n'en avait que cinq, et sur lesquelles la référence
// (tools/reference.json) a été enregistrée.

import type { FormationId, Game } from '../src/core/types';

export const REFERENCE_SEED = 4242;
const REFERENCE_FORMATIONS: readonly FormationId[] = ['5-3-2', '3-5-2', '4-4-2', '4-3-3', '4-5-1', '4-4-2', '4-4-2', '4-3-3', '4-5-1', '4-5-1'];

/** Rend aux dix clubs du championnat type (les clubs 30 à 39) leur formation de référence. */
export function pinReferenceLeague(g: Game): Game {
  REFERENCE_FORMATIONS.forEach((formation, k) => {
    g.clubs[30 + k].tactic = { ...g.clubs[30 + k].tactic, formation };
  });
  return g;
}
