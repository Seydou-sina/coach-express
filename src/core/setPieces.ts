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
//
// Le plan des coups de pied arrêtés (noyau spatial seulement) : combien montent dans la surface sur nos corners et nos
// coups francs centrés, comment on défend ceux de l'adversaire, combien restent devant pendant ce temps, et ce qu'on fait
// d'un coup franc sur un côté. Un réglage absent garde le comportement d'avant : le calibrage du noyau n'en dépend pas.
// Les clubs de l'ordinateur ont leurs habitudes (`habitsOf`), selon leur style et leurs joueurs de tête.

import { detailOf } from './attributes';
import { squadOf } from './league';
import { autoLineup } from './ratings';
import { hashSeed } from './rng';
import type { Game, Mentality, Player, Style, Tactic } from './types';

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
  /** Combien montent dans la surface sur nos corners et nos coups francs centrés ; absent : « normal ». */
  up?: CornerUp;
  /** La défense des corners et des coups francs centrés adverses ; absente : en zone. */
  defend?: CornerDefence;
  /** Combien restent devant sur un corner adverse ; absent : deux. */
  stay?: StayUp;
  /** Un coup franc sur un côté : centré, ou joué court ; absent : au choix du tireur. */
  wide?: WideKick;
}

/** Combien de joueurs montent dans la surface sur nos corners (et nos coups francs centrés). */
export type CornerUp = 'prudent' | 'normal' | 'massif';
export const CORNER_UPS: CornerUp[] = ['prudent', 'normal', 'massif'];
/**
 * Le nombre de joueurs dans la surface, au plus : prudent, les attaquants et un milieu (les défenseurs restent couvrir) ;
 * normal, comme avant (avec les deux défenseurs centraux) ; massif, tout le monde sauf un défenseur.
 */
export const UP_COUNT: Record<CornerUp, number> = { prudent: 3, normal: 6, massif: 8 };

/** La défense des corners adverses : en zone, à la culotte (chacun son attaquant), ou mixte. */
export type CornerDefence = 'zone' | 'homme' | 'mixte';
export const CORNER_DEFENCES: CornerDefence[] = ['zone', 'homme', 'mixte'];
/** En défense mixte, ceux qui gardent une zone devant le but (les places 2 à 4 de `ZONE_SPOTS`) ; les autres marquent. */
export const MIXED_ZONES = [2, 3, 4] as const;

/** Combien de joueurs restent devant, à mi-terrain, sur un corner adverse. */
export type StayUp = 0 | 1 | 2;
export const STAY_UPS: StayUp[] = [0, 1, 2];

/**
 * Un coup franc sur un côté, près de la surface : centré (les grands montent, défenseurs centraux compris), ou joué court
 * (un coéquipier vient près du ballon, et seuls les attaquants montent : les défenseurs restent couvrir le contre).
 */
export type WideKick = 'centre' | 'court';
export const WIDE_KICKS: WideKick[] = ['centre', 'court'];

/** Les mots de chaque réglage du plan : son nom sur le bouton, et son effet en une ligne. */
export const UP_LABEL: Record<CornerUp, { label: string; text: string }> = {
  prudent: { label: 'Prudent', text: 'Trois dans la surface, les défenseurs restent couvrir.' },
  normal: { label: 'Normal', text: 'Six dans la surface, avec les deux défenseurs centraux.' },
  massif: { label: 'Massif', text: 'Huit dans la surface : plus de duels gagnés, mais gare au contre.' },
};
export const DEFENCE_LABEL: Record<CornerDefence, { label: string; text: string }> = {
  zone: { label: 'En zone', text: 'Chacun garde sa place devant le but.' },
  homme: { label: 'Individuelle', text: 'Chacun son attaquant : fort s’ils montent peu, gêné par les écrans s’ils montent en masse.' },
  mixte: { label: 'Mixte', text: 'Tes trois meilleurs de la tête gardent les six mètres, les autres marquent.' },
};
export const STAY_LABEL: Record<StayUp, { label: string; text: string }> = {
  0: { label: 'Personne', text: 'Tout le monde défend : plus de duels gagnés, mais pas de contre.' },
  1: { label: 'Un', text: 'Un attaquant attend à l’entrée de son camp pour partir en contre.' },
  2: { label: 'Deux', text: 'Deux attaquants devant : ils ramassent les dégagements et lancent le contre.' },
};
export const WIDE_LABEL: Record<WideKick | 'auto', { label: string; text: string }> = {
  auto: { label: 'Au choix', text: 'Le tireur décide : centre ou passe.' },
  centre: { label: 'Centrer', text: 'Tes grands montent comme sur un corner ; le tireur de corners centre.' },
  court: { label: 'Court', text: 'Un coéquipier vient près du ballon ; seuls tes attaquants montent dans la surface.' },
};

/** Les habitudes d'un club en quelques mots, pour le rapport sur l'adversaire. */
export function planText(plan: SetPiecePlan): string {
  const up = upOf(plan);
  const parts = [`${UP_COUNT[up]} dans la surface sur ses corners`, `défense ${DEFENCE_LABEL[defendOf(plan)].label.toLowerCase()}`];
  const stay = stayOf(plan);
  parts.push(stay === 0 ? 'personne devant' : `${stay} devant`);
  if (plan.wide) parts.push(plan.wide === 'centre' ? 'coups francs centrés' : 'coups francs joués court');
  return parts.join(' · ');
}

/**
 * Le poids du nombre dans les duels aériens d'un corner (ou d'un coup franc centré) : chaque attaquant de plus que d'habitude
 * dans la surface (six), et chaque défenseur de moins que d'habitude (huit), ajoute cette part de chance à l'attaquant qui
 * saute (les écrans, les blocs, le défenseur qui doit surveiller deux hommes). Les réglages par défaut n'y changent rien.
 */
export const CROWD = 0.025;
/** Le poids de chaque défenseur de plus (ou de moins) que d'habitude dans la surface. */
export const CROWD_DEF = 0.04;
/**
 * Les écrans : un défenseur qui suit son attaquant se fait gêner par les autres, d'autant plus qu'ils sont nombreux dans la
 * surface ; une défense en zone, qui ne suit personne, n'y est pas sensible. Par attaquant monté au-delà de deux, cette
 * part de chance en plus pour l'attaquant, face à une défense individuelle (la moitié face à une défense mixte).
 */
export const SCREEN = 0.02;
/**
 * Ce que le nombre et les écrans ajoutent à l'attaquant qui saute, selon le plan de l'équipe qui tire (`att`) et de celle
 * qui défend (`def`). Avec les réglages par défaut (six montés, défense en zone, deux devant), rien.
 */
export function crowdEdge(att: SetPieces, def: SetPieces): number {
  const up = UP_COUNT[upOf(att)];
  const crowd = CROWD * (up - UP_COUNT.normal) - CROWD_DEF * (Math.min(10 - stayOf(def), ZONE_SPOTS.length) - (10 - PLAN_DEFAULT.stay));
  const how = defendOf(def);
  return crowd + SCREEN * (how === 'homme' ? 1 : how === 'mixte' ? 0.5 : 0) * (up - 2);
}
/**
 * Le retard d'un défenseur qui marque à la culotte sur la course de son attaquant (secondes) : un bon marqueur le suit
 * comme son ombre, un mauvais part après lui. `mark` : sa note de marquage, de 0 à 1.
 */
export const markLag = (mark: number): number => Math.max(0, 0.1 + 0.45 * (1 - mark));

/** Le plan des coups de pied arrêtés, sans les tireurs. */
export type SetPiecePlan = Pick<SetPieces, 'up' | 'defend' | 'stay' | 'wide'>;
/** La valeur de chaque réglage quand il est absent. */
export const PLAN_DEFAULT = { up: 'normal', defend: 'zone', stay: 2 } as const;
export const upOf = (sp: SetPieces): CornerUp => sp.up ?? PLAN_DEFAULT.up;
export const defendOf = (sp: SetPieces): CornerDefence => sp.defend ?? PLAN_DEFAULT.defend;
export const stayOf = (sp: SetPieces): StayUp => sp.stay ?? PLAN_DEFAULT.stay;

/**
 * Les places d'attaque dans la surface, en mètres depuis la ligne de but et depuis l'axe (positif : du côté du centre) :
 * premier poteau, point de penalty, second poteau, puis l'entrée de la surface et les deux côtés du point de penalty ;
 * en montée massive, aussi devant le gardien et à l'entrée de la surface, côté opposé (pour le second ballon).
 */
export const BOX_SPOTS: readonly (readonly [number, number])[] = [[6, 3], [11, -1], [7, -5], [15, 2], [10, 6], [12, -7], [4, -1], [17, -4]];
/**
 * Les places de la défense en zone, en mètres depuis la ligne de but et depuis l'axe : les deux poteaux, le centre des
 * six mètres et ses côtés, le point de penalty, l'entrée de la surface ; à neuf ou dix (un seul ou personne devant), aussi
 * les deux coins de l'entrée de la surface, pour les ballons repoussés (ceux qu'auraient ramassés les attaquants restés
 * devant, qui attendent d'ordinaire à 35 ou 40 mètres de leur but).
 */
export const ZONE_SPOTS: readonly (readonly [number, number])[] = [[1.5, 3.5], [1.5, -3.5], [5, 0], [6, 4.5], [6, -4.5], [10, 2.5], [10, -2.5], [15, 0], [17, 9], [17, -9]];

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

/** La tactique avec ce réglage du plan (null, ou la valeur par défaut : le réglage est effacé). */
export function withPlan<K extends keyof SetPiecePlan>(t: Tactic, key: K, v: SetPiecePlan[K] | null): Tactic {
  const sp: SetPieces = { ...t.setPieces };
  if (v === null || v === undefined || (PLAN_DEFAULT as Partial<SetPiecePlan>)[key] === v) delete sp[key];
  else sp[key] = v;
  return { ...t, setPieces: sp };
}

/** Les réglages de coups de pied arrêtés que le noyau lit : les tireurs (ancien tireur compris), la combinaison, le plan. */
export function setPiecesOf(t: Pick<Tactic, 'setPieces' | 'taker'> | undefined): SetPieces {
  const out: SetPieces = {};
  for (const k of TAKER_KINDS) {
    const id = takerOf(t, k);
    if (id !== undefined) out[k] = id;
  }
  const sp = t?.setPieces;
  if (sp?.aim) out.aim = sp.aim;
  if (sp?.up) out.up = sp.up;
  if (sp?.defend) out.defend = sp.defend;
  if (sp?.stay !== undefined) out.stay = sp.stay;
  if (sp?.wide) out.wide = sp.wide;
  return out;
}

/** Le jeu de tête d'un joueur, comme le noyau le compte : sa tête et sa force. */
export const aerialOf = (p: Player): number => (detailOf(p, 'tet') + detailOf(p, 'for')) / 2;

/**
 * Les habitudes d'un club de l'ordinateur sur coups de pied arrêtés, selon son style, son état d'esprit et ses joueurs de
 * tête (`eleven` : son onze probable). Une équipe de grands monte en masse et centre ses coups francs ; une équipe de
 * contre-attaque reste prudente et laisse deux joueurs devant ; une équipe défensive défend à dix. Un peu de hasard
 * (fixe pour chaque club) fait varier les autres.
 */
export function habitsOf(clubId: number, style: Style, mentality: Mentality, eleven: Player[]): SetPiecePlan {
  const field = eleven.filter((p) => p.pos !== 'G');
  if (field.length === 0) return {};
  const level = field.reduce((t, p) => t + (p.att + p.def + p.phy + p.men) / 4, 0) / field.length;
  const top = field.map(aerialOf).sort((a, b) => b - a);
  // Ses quatre meilleurs joueurs de tête, comparés à son niveau d'ensemble : des « grands » au-dessus de +4.
  const tall = top.slice(0, 4).reduce((t, x) => t + x, 0) / Math.min(4, top.length) - level;
  const roll = (k: number): number => (hashSeed(clubId, 7300 + k) % 1000) / 1000;
  const out: SetPiecePlan = {};
  out.up = mentality === 'defensif' || style === 'contre' ? 'prudent' : tall > 4 || (mentality === 'offensif' && roll(0) < 0.5) ? 'massif' : 'normal';
  out.defend = tall > 4 ? 'homme' : tall < -2 ? 'zone' : roll(1) < 0.5 ? 'mixte' : 'zone';
  out.stay = style === 'contre' ? 2 : mentality === 'defensif' ? 0 : roll(2) < 0.5 ? 1 : 2;
  out.wide = tall > 2 ? 'centre' : style === 'possession' ? 'court' : undefined;
  for (const k of Object.keys(out) as (keyof SetPiecePlan)[]) if (out[k] === undefined || (PLAN_DEFAULT as Partial<SetPiecePlan>)[k] === out[k]) delete out[k];
  return out;
}

/** Les habitudes d'un club de l'ordinateur, avec son onze probable : celles qu'il suit en match et que montre le rapport. */
export function clubHabits(g: Game, clubId: number): SetPiecePlan {
  const club = g.clubs[clubId];
  const squad = squadOf(g, clubId);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const eleven = autoLineup(squad, club.tactic.formation)
    .map((id) => byId.get(id))
    .filter((p): p is Player => !!p);
  return habitsOf(clubId, club.tactic.style, club.tactic.mentality, eleven);
}
