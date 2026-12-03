// Les joueurs invités : ceux d'une équipe venue de la partie d'un ami (voir challenge.ts), le temps d'un match. Deux
// parties numérotent leurs joueurs de la même façon : un invité reçoit donc un identifiant à part (à partir de
// `GUEST_BASE`), pour ne croiser aucun joueur de ta partie. Mais ce qui se tire de l'identifiant d'un joueur (son
// caractère, ses notes cachées, son visage, son jour) doit rester le sien : ces tirages passent par `originOf`, qui
// rend son identifiant d'origine. Pour tous les autres joueurs, `originOf` rend leur identifiant : rien ne change.

/** Le premier identifiant des joueurs invités (ceux d'une sélection inventée commencent à 2 000 000 000). */
export const GUEST_BASE = 1_800_000_000;

const ORIGIN = new Map<number, number>();

/** Note l'identifiant d'origine d'un joueur invité. */
export function setOrigin(id: number, origin: number): void {
  ORIGIN.set(id, origin);
}

/** L'identifiant dont se tirent le caractère, les notes cachées, le visage et le jour d'un joueur. */
export const originOf = (id: number): number => ORIGIN.get(id) ?? id;
