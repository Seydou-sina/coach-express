// Les coups de pied arrêtés : les tireurs désignés (penalties, coups francs, corners) et la combinaison jouée sur corner.
//
// Un tireur désigné tire s'il est sur le terrain ; sorti, expulsé, ou trop loin du ballon pour un corner ou un coup franc
// (il ne traverse pas tout le terrain), le choix automatique prend le relais : pour un penalty, le plus calme et le plus
// adroit ; pour un coup franc près du but, le meilleur finisseur ; pour un corner, le plus proche, ou un centreur de
// métier. Le moteur par temps forts ne connaît que le tireur de penalties et celui des coups francs ; la combinaison sur
// corner ne compte que dans le noyau spatial, qui sait où sont les joueurs.
//
// Un ancien réglage (`Tactic.taker`, un seul tireur pour les penalties et les coups francs) reste valable : il vaut pour
// les deux, tant qu'on n'a pas choisi autrement.

import type { Tactic } from './types';

export type TakerKind = 'penalty' | 'freekick' | 'corner';
export const TAKER_KINDS: TakerKind[] = ['penalty', 'freekick', 'corner'];

/** Où va le centre sur un corner : premier poteau, point de penalty, second poteau ; ou joué à deux, court. */
export type CornerAim = 'near' | 'spot' | 'far' | 'short';
export const CORNER_AIMS: CornerAim[] = ['near', 'spot', 'far', 'short'];

export interface SetPieces {
  /** Les tireurs désignés, par identifiant ; absents : le choix automatique. */
  penalty?: number;
  freekick?: number;
  corner?: number;
  /** La combinaison sur corner ; absente : le tireur choisit lui-même où centrer. */
  aim?: CornerAim;
}

export const TAKER_LABEL: Record<TakerKind, { label: string; auto: string }> = {
  penalty: { label: 'Penalties', auto: 'Automatique (le plus calme et le plus adroit)' },
  freekick: { label: 'Coups francs', auto: 'Automatique (le meilleur finisseur)' },
  corner: { label: 'Corners', auto: 'Automatique (le plus proche, ou un centreur de métier)' },
};

export const CORNER_AIM_LABEL: Record<CornerAim, { label: string; text: string }> = {
  near: { label: 'Premier poteau', text: 'Ton meilleur joueur de tête se poste au premier poteau, et le centre va vers lui : un ballon tendu, vite repris, mais le gardien sort parfois le chercher.' },
  spot: { label: 'Point de penalty', text: 'Ton meilleur joueur de tête attaque le ballon au point de penalty : loin du gardien, qui ne sort presque jamais, mais une tête de plus loin.' },
  far: { label: 'Second poteau', text: 'Ton meilleur joueur de tête attend au second poteau : le centre passe par-dessus la défense, mais il est long à arriver.' },
  short: { label: 'Joué à deux', text: 'Un coéquipier vient près du drapeau et le tireur le sert : le centre part de plus près du but, d’un autre angle, mais il amène moins d’occasions qu’un centre direct quand on a de bons joueurs de tête.' },
};
/** Sans combinaison : le tireur choisit, à chaque corner, le point où le centre a le plus de chances. */
export const CORNER_AUTO_TEXT = 'Le tireur choisit, à chaque corner, où son centre a le plus de chances ; chacun va à sa place habituelle dans la surface.';

/** Le tireur désigné pour cette sorte de coup de pied arrêté (l'ancien tireur unique vaut pour les penalties et les coups francs). */
export function takerOf(t: Pick<Tactic, 'setPieces' | 'taker'> | undefined, kind: TakerKind): number | undefined {
  const named = t?.setPieces?.[kind];
  if (named !== undefined) return named;
  return kind === 'corner' ? undefined : t?.taker;
}

/** La tactique avec ce tireur désigné (null : le choix automatique). L'ancien tireur unique est d'abord réparti. */
export function withTaker(t: Tactic, kind: TakerKind, id: number | null): Tactic {
  const sp: SetPieces = { ...t.setPieces };
  if (t.taker !== undefined) {
    sp.penalty ??= t.taker;
    sp.freekick ??= t.taker;
  }
  if (id === null) delete sp[kind];
  else sp[kind] = id;
  const out: Tactic = { ...t, setPieces: sp };
  delete out.taker;
  return out;
}

/** La tactique avec cette combinaison sur corner (null : au choix du tireur). */
export function withCornerAim(t: Tactic, aim: CornerAim | null): Tactic {
  const sp: SetPieces = { ...t.setPieces };
  if (aim === null) delete sp.aim;
  else sp.aim = aim;
  return { ...t, setPieces: sp };
}

/** Les réglages de coups de pied arrêtés que le noyau lit : les tireurs (ancien tireur compris) et la combinaison. */
export function setPiecesOf(t: Pick<Tactic, 'setPieces' | 'taker'> | undefined): SetPieces {
  const out: SetPieces = {};
  for (const k of TAKER_KINDS) {
    const id = takerOf(t, k);
    if (id !== undefined) out[k] = id;
  }
  if (t?.setPieces?.aim) out.aim = t.setPieces.aim;
  return out;
}
