// Le noyau spatial : l'état d'un match où 22 joueurs et un ballon se déplacent vraiment sur le terrain.
// Étape 1 : chaque joueur a une position, une vitesse, une vitesse de pointe et une accélération tirées de sa note
// physique ; il ne peut ni démarrer ni s'arrêter d'un coup, et deux joueurs ne se traversent pas.
// Étape 2 : le ballon vit. Un joueur le contrôle, le conduit, le passe ou tire ; un adversaire peut le lui prendre ou
// couper la passe ; le gardien arrête, repousse ou s'incline ; un ballon sorti revient par une touche, un corner, un
// six mètres ou un engagement.
// Étape 3 : les joueurs décident (`brain.ts`). Le porteur pèse ses options une à une ; sans ballon, chacun cherche la
// meilleure place. Étape 4 : la tactique (`tactics.ts`). Étape 5 : les règles (`rules.ts`).
// Même graine, mêmes équipes : même match, au bit près. Aucun accès au navigateur ni à l'horloge.

import type { PlayerMap } from '../match';
import { BEATS, levelAt, slotsOf, spotsOf, trueLevel } from '../ratings';
import { giftsOf, type Gifts } from '../abilities';
import { playOf, roleAt, type PlayerOrders, type PlayRole, type RoleEffect } from '../roles';
import { setPiecesOf, type SetPieces } from '../setPieces';
import { detailsOf, spotFit, type DetailKey, type Spot } from '../attributes';
import { dayBonus } from '../morale';
import { cardFactor, dayNoise, traitLift } from '../character';
import { hashSeed, makeRng, type Rng } from '../rng';
import type { FormationId, Pos, Tactic } from '../types';
import { DT, newBall, type Ball } from './ball';
import { anchorOf, MID, W } from './pitch';
import { planOf, type TeamPlan } from './tactics';
import { ability, TUNE } from './tune';

export interface SpatialTeam {
  /** Les onze joueurs, dans l'ordre de la formation, le gardien d'abord. */
  on: number[];
  formation: FormationId;
  /** La tactique de l'équipe (style, état d'esprit, consignes) ; sans elle, une équipe sans consigne particulière. */
  tactic?: Tactic;
  /** Les remplaçants. */
  bench?: number[];
  /** Le noyau fait lui-même les changements de cette équipe (joueurs à bout de forces, blessés). Vrai par défaut. */
  autoSubs?: boolean;
  /** Risque de blessure (1 = normal) : avec toute l'équipe médicale, et sans le kiné (pour savoir ce qu'il a évité). */
  injuryRisk?: number;
  injuryBase?: number;
  /** Vitesse de fatigue (1 = normale) : un ostéopathe la fait baisser. */
  drain?: number;
  /** La cohésion du vestiaire de l'équipe du joueur, en points de niveau (voir dressing.ts). */
  spirit?: number;
  /** Un grand soir : les joueurs des grands soirs s'y subliment (voir character.ts). */
  big?: boolean;
  /** Coups de pied arrêtés répétés à l'entraînement (voir training.ts) : l'imprécision de leurs centres, multipliée d'autant. */
  rehearsed?: number;
}

export interface Body {
  id: number;
  slot: Pos;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Où il regarde : un vecteur de longueur 1. */
  fx: number;
  fy: number;
  /** Vitesse de pointe (m/s) et accélération (m/s²) du moment, et celles du joueur frais. */
  top: number;
  acc: number;
  topBase: number;
  accBase: number;
  /** Ce qu'il lui reste d'énergie, de 1 (frais) à 0. */
  energy: number;
  /** Son risque de carton (1 = normal) : son caractère (voir character.ts). */
  rash: number;
  /** Averti ; expulsé (il ne joue plus) ; blessé (il joue diminué). */
  yellow: boolean;
  off: boolean;
  hurt: boolean;
  /** Sa place de base dans la formation, ballon au centre. */
  ax: number;
  ay: number;
  /** Secondes avant qu'il puisse retoucher le ballon. */
  lock: number;
  /** Secondes pendant lesquelles il se retourne (un ballon vient de passer derrière lui) : il freine au lieu de courir. */
  react: number;
  /** Là où il a décidé d'aller, quand il n'a pas le ballon. */
  gx: number;
  gy: number;
  /**
   * Ses qualités, de 0 à 1, chacune tirée d'une de ses notes détaillées (attributes.ts) : son tacle, son sang-froid, et
   * pour un gardien ses arrêts (ses réflexes). `tech` reste son toucher de balle en général (attaque et mental).
   */
  tech: number;
  tackle: number;
  calm: number;
  keep: number;
  /** La passe, le contrôle et la conduite de balle (son dribble), la frappe (sa finition), le centre, le jeu de tête. */
  pass: number;
  touch: number;
  finish: number;
  crossing: number;
  heading: number;
  /** Le marquage, le placement (couper les passes, contrer les tirs), la force dans les duels. */
  mark: number;
  place: number;
  power: number;
  /** L'endurance (il se fatigue moins vite), la vision (il choisit mieux), l'activité (il court pour l'équipe). */
  stamina: number;
  vision: number;
  work: number;
  /** Pour un gardien : ses sorties. Son jeu au pied lui tient lieu de passe et de contrôle. */
  rush: number;
  /** L'avantage de style déjà ajouté à ses qualités (voir `setEdges`), et celui du contre. */
  edge: number;
  edgeAtt?: number;
  /** Ses capacités spéciales, chacune avec sa force de 0 à 1 selon son niveau (voir abilities.ts). */
  gifts: Gifts;
  /** Le rôle demandé à sa place (voir roles.ts), ou null : il joue comme le veut son poste. */
  role: PlayRole | null;
  /** Ce que changent son rôle et ses consignes individuelles (voir `playOf`, dans roles.ts). */
  play: RoleEffect;
}

/** Un joueur sur le terrain : son camp (0 = domicile) et son rang dans la formation. */
export interface Ref {
  s: 0 | 1;
  i: number;
}

/** Une action possible pour le porteur du ballon, avec ce qu'il en attend. */
export interface Option {
  /**
   * `through` : la passe en profondeur, jouée dans l'espace derrière la défense pour un coéquipier qui s'y lance.
   * `cross` : le centre, envoyé d'un côté par les airs vers un point de la surface, pour un coéquipier qui s'y présente.
   */
  kind: 'pass' | 'through' | 'cross' | 'carry' | 'hold' | 'shoot' | 'clear';
  /** Le rang du coéquipier visé (-1 s'il n'y en a pas), et si le ballon part par les airs. */
  to: number;
  high: boolean;
  /** Une conduite au petit trot, pour prendre son temps (voir `stroll` dans brain.ts). */
  slow?: boolean;
  /** Là où va le ballon, ou le joueur. */
  x: number;
  y: number;
  /** Sa chance de réussir, de 0 à 1. */
  p: number;
  /** Ce que vaut l'action : la chance qu'elle mène à un but, moins celle qu'elle en coûte un. */
  u: number;
}

/** Une décision du porteur, gardée pour pouvoir la relire : qui, quand, ses meilleures options, et son choix. */
export interface Trace {
  tick: number;
  s: 0 | 1;
  id: number;
  options: Option[];
  chosen: Option;
}

/**
 * Qui fait quoi dans l'équipe qui défend : le rang de celui qui presse (et du second, sur un pressing à deux), de celui
 * qui couvre, et qui marque qui (-1 : personne).
 */
export interface Roles {
  presser: number;
  presser2: number;
  cover: number;
  marks: number[];
}

/** Les remises en jeu : `freekick` est un coup franc direct, `indirect` un coup franc indirect (après un hors-jeu). */
export type RestartKind = 'kickoff' | 'throw' | 'corner' | 'goalkick' | 'freekick' | 'indirect' | 'penalty';

/** Une remise en jeu en attente : le ballon est posé, le joueur désigné vient le jouer. */
export interface Restart {
  kind: RestartKind;
  s: 0 | 1;
  x: number;
  y: number;
  taker: number;
  /** Attente minimale avant de jouer, et temps déjà écoulé (secondes). */
  wait: number;
  age: number;
  /** Le temps écoulé quand le tireur est arrivé au ballon (absent tant qu'il n'y est pas). */
  at?: number;
  /**
   * Sur un corner joué à deux, ou un coup franc sur un côté joué court (voir setPieces.ts) : le coéquipier qui vient
   * près du ballon le recevoir.
   */
  mate?: number;
  /** Un coup franc sur un côté que l'équipe va centrer (voir setPieces.ts) : ses grands montent comme sur un corner. */
  cross?: boolean;
}

export type SpatialEventType =
  | 'kickoff' | 'pass' | 'clear' | 'cross' | 'header' | 'control' | 'miscontrol' | 'interception' | 'tackle' | 'dribble' | 'shot' | 'block' | 'save' | 'parry' | 'post' | 'miss' | 'goal'
  | 'throw' | 'corner' | 'goalkick' | 'freekick' | 'indirect' | 'penalty' | 'foul' | 'offside' | 'yellow' | 'red' | 'injury' | 'sub'
  | 'half' | 'full'
  /** Le ballon est arrêté (sorti, faute, but, mi-temps) : une remise en jeu se prépare, pour le camp `s`. */
  | 'dead';

export interface SpatialEvent {
  tick: number;
  type: SpatialEventType;
  /** Le camp concerné (-1 : aucun, pour la mi-temps et la fin). */
  s: 0 | 1 | -1;
  /** Le joueur concerné (-1 : aucun) ; pour un changement, celui qui entre. */
  id: number;
  x: number;
  y: number;
  /** Pour un changement : celui qui sort. Pour un carton rouge : direct (et non un second jaune). */
  out?: number;
  straight?: boolean;
  /** Pour une faute : le joueur fauché. */
  victim?: number;
  /** Pour une remise en jeu : le temps que le tireur a passé au ballon avant de le jouer (secondes). */
  settled?: number;
}

type Pair = [number, number];

export interface Spatial {
  seed: number;
  rng: Rng;
  /** Nombre de pas joués : un pas dure 20 ms. */
  tick: number;
  ball: Ball;
  teams: [Body[], Body[]];
  /** Le porteur du ballon, et depuis combien de secondes il l'a. */
  owner: Ref | null;
  held: number;
  /** Le porteur vient de recevoir une remise en jeu : il doit la jouer d'une passe. */
  mustPass: boolean;
  /** Là où le porteur a décidé d'emmener le ballon, et le pas de sa dernière décision. */
  plan: { x: number; y: number; k?: number } | null;
  thinkAt: number;
  roles: [Roles, Roles];
  /** Les réglages tactiques de chaque équipe, et le centre (en longueur) de sa formation, autour duquel le bloc se resserre. */
  plans: [TeamPlan, TeamPlan];
  centre: [number, number];
  /** Les décisions du porteur, si on a demandé à les garder (`null` : on ne garde rien). */
  trace: Trace[] | null;
  /** Le dernier joueur à avoir touché le ballon : c'est lui qui dit à qui revient une remise en jeu. */
  last: Ref | null;
  /**
   * Le ballon vient d'être frappé : par qui, vers quel coéquipier, et si c'est un tir. `offside` : le receveur était hors
   * jeu quand le ballon est parti. `penalty` : l'issue décidée d'un penalty. `cross` : c'est un centre ; `header` : un
   * tir de la tête. `corner` : le centre d'un corner ; `fk` : celui d'un coup franc sur un côté joué « centré ».
   */
  kick: { from: Ref; to: Ref | null; shot: boolean; offside?: boolean; penalty?: 'goal' | 'save' | 'miss'; through?: boolean; cross?: boolean; header?: boolean; corner?: boolean; fk?: boolean } | null;
  /** La remise en jeu que le porteur est en train de jouer (null en jeu courant). */
  taken: RestartKind | null;
  /** Sur un corner joué à deux en train d'être joué : le coéquipier venu près du drapeau (-1 sinon). */
  takenMate: number;
  /** Sur un coup franc direct en train d'être joué : le tireur a décidé de tenter sa chance au but. */
  direct: boolean;
  restart: Restart | null;
  /** Secondes pendant lesquelles personne ne peut toucher le ballon qui vient d'être frappé. */
  free: number;
  score: Pair;
  events: SpatialEvent[];
  /** Les chiffres du match, par camp. */
  stats: {
    passes: Pair; passesOk: Pair; shots: Pair; onTarget: Pair; saves: Pair; blocks: Pair; tackles: Pair; interceptions: Pair;
    /** Passes de plus de 30 mètres, et ballons gagnés (duel, interception) dans le dernier tiers adverse. */
    longPasses: Pair; recoveries: Pair;
    /**
     * Somme et nombre des espaces laissés au porteur adverse (distance du défenseur le plus proche, jusqu'à 15 m) ; et la
     * relance adverse : ses passes jouées à moins de 45 m de son but, et celles jouées sous la pression (un défenseur à
     * moins de 3 m).
     */
    roomSum: Pair; roomN: Pair; buildN: Pair; buildTight: Pair;
    /** Passes en profondeur tentées, et celles reprises par le coéquipier visé. */
    throughs: Pair; throughsOk: Pair;
    /** Centres tentés, ceux dont l'équipe qui centre touche le ballon la première, tirs de la tête, et buts de la tête. */
    crosses: Pair; crossesOk: Pair; headers: Pair; headerGoals: Pair;
    /** Possessions : chaque fois que le ballon change d'équipe (pour le nombre de passes par possession). */
    spells: Pair;
    /**
     * Relevés de la forme des équipes, toutes les demi-secondes : distance de son but au défenseur le plus reculé quand on
     * défend, et écartement des joueurs (écart type de leur position en largeur) quand on attaque.
     */
    lineSum: Pair; lineN: Pair; spreadSum: Pair; spreadN: Pair;
    /** Les règles : fautes commises, cartons reçus, hors-jeu signalés, penalties obtenus, blessures, changements. */
    fouls: Pair; yellows: Pair; reds: Pair; offsides: Pair; penalties: Pair; injuries: Pair; subsMade: Pair;
    /** Pas pendant lesquels chaque camp a eu le ballon. */
    possession: Pair;
    throws: number; corners: number; goalKicks: number;
    topSpeed: number; closest: number;
    /** Plus longue durée (secondes) pendant laquelle le ballon est resté immobile et sans maître, hors remise en jeu. */
    idle: number;
    /** Remises en jeu qu'il a fallu débloquer de force : il ne doit pas y en avoir. */
    stalls: number;
    /** Secondes d'arrêt de jeu passées sans calcul (les temps morts, voir `stoppage` dans step.ts). */
    dead: number;
  };
  /** Depuis combien de secondes le ballon traîne, immobile et sans maître. */
  idleNow: number;
  /** Où sera le ballon dans les secondes qui viennent, s'il n'est touché par personne, et le pas où on l'a calculé. */
  path: { x: number; y: number; z: number; t: number }[];
  pathAt: number;
  /** D'après cette prévision : qui va chercher le ballon dans chaque équipe et où, et où il franchirait chaque ligne de but. */
  chase: [{ i: number; x: number; y: number } | null, { i: number; x: number; y: number } | null];
  cross: [number | null, number | null];
  /** Les 22 joueurs à la suite, l'équipe à domicile d'abord. */
  all: Body[];
  /** Les fiches des joueurs (pour faire entrer un remplaçant), les formations, les remplaçants et les changements faits. */
  pm: PlayerMap;
  formations: [FormationId, FormationId];
  /** Les notes moyennes des titulaires du match, qualité par qualité : c'est par rapport à elles que se règlent les joueurs. */
  centres: Centres;
  /**
   * Les mêmes moyennes vues de chaque équipe, une fois les gros écarts adoucis (voir `sideCentresOf`), et l'avance de
   * niveau de l'équipe à domicile sur l'autre, en points (négative si elle est la plus faible).
   */
  sideCentres?: [Centres, Centres];
  gap?: number;
  /**
   * Le bloc bas de chaque équipe (voir `setEdges`) : ce qu'une équipe défensive dominée ajoute à sa chance de contrer
   * un tir, de gagner un duel devant sa surface et d'arrêter un tir ; les tirs adverses sont aussi moins précis.
   */
  low?: [number, number];
  bench: [number[], number[]];
  subs: [number, number];
  /** Les changements que le noyau fait lui-même : s'il les fait, combien sont prévus, combien attendent un arrêt de jeu. */
  autoSubs: [boolean, boolean];
  subsPlanned: [number, number];
  wantSub: [number, number];
  /** L'équipe qui a le ballon dans la possession en cours (-1 avant le premier contact). */
  spellSide: 0 | 1 | -1;
  /** La possession en cours a commencé sur une remise en jeu (pas de contre-attaque possible). */
  spellRestart: boolean;
  /** Le pas où la possession en cours a commencé : une équipe qui tourne longtemps sans avancer s'impatiente. */
  spellStart: number;
  /**
   * L'heure de la fin du match (secondes) : 90 minutes, sauf si celui qui mène le match en décide autrement (il y met
   * fin lui-même, prolongation comprise). Et le nombre de changements permis (un de plus en prolongation).
   */
  end: number;
  maxSubs: number;
  /**
   * La consigne de l'entraîneur pour la prochaine remise en jeu de son équipe (un coup franc, un corner décidés pendant le
   * match) : tirer au but, ou centrer pour un coéquipier vers un point ; `keeperUp` : le gardien monte dans la surface.
   */
  order: { s: 0 | 1; kind: 'shoot' | 'cross'; to?: number; x?: number; y?: number; keeperUp?: boolean } | null;
  /** Les joueurs sur les nerfs : ils accrochent plus souvent, et l'arbitre les avertit plus volontiers. */
  hot: number[];
  /** Le rôle demandé à chaque place de chaque équipe (voir roles.ts). */
  playRoles: [(PlayRole | null)[], (PlayRole | null)[]];
  /** Les consignes individuelles des joueurs de chaque équipe, par identifiant. */
  playerOrders: [Record<number, PlayerOrders>, Record<number, PlayerOrders>];
  /** Les coups de pied arrêtés de chaque équipe : tireurs désignés et combinaison sur corner (voir setPieces.ts). */
  setPieces: [SetPieces, SetPieces];
  /** Un blessé attend la décision de l'entraîneur (le remplacer ou non) au lieu d'être remplacé aussitôt. */
  askInjury: [boolean, boolean];
  /** Risque de blessure de chaque équipe (avec et sans son kiné), sa vitesse de fatigue, et les blessures que le kiné a évitées. */
  injuryRisk: [number, number];
  injuryBase: [number, number];
  drain: [number, number];
  /** Un grand soir pour chaque équipe (les remplaçants qui entrent en profitent aussi). */
  big: [boolean, boolean];
  /** La cohésion du vestiaire de chaque équipe, en points de niveau (voir dressing.ts) : pour ceux qui entrent en jeu. */
  spirit: [number, number];
  /** L'imprécision des centres sur coup de pied arrêté de chaque équipe (1 = normale ; voir training.ts). */
  rehearsed: [number, number];
  spared: number[];
  /** La mi-temps est passée ; le match est terminé. */
  half: boolean;
  finished: boolean;
  /**
   * Les temps morts : à chaque remise en jeu, l'horloge avance de ce que dure vraiment l'arrêt de jeu (aller chercher le
   * ballon, se placer, protester), sans que le terrain soit calculé (voir `stoppage` dans step.ts). Faux : le ballon reste
   * en jeu presque tout le match, comme avant (pour un test qui compte les pas).
   */
  stoppages: boolean;
  /** Les secondes d'arrêt en attente, ajoutées à la prochaine remise en jeu : un carton, une blessure, un changement. */
  pendingDead: number;
}

export const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
/** Le joueur désigné par une référence. */
export const bodyOf = (w: Spatial, r: Ref): Body => w.teams[r.s][r.i];
/** Le but que vise un camp : l'équipe à domicile attaque vers les x croissants. */
export const goalX = (s: 0 | 1): number => (s === 0 ? W : 0);
export const dirOf = (s: 0 | 1): number => (s === 0 ? 1 : -1);
export const other = (s: 0 | 1): 0 | 1 => (s === 0 ? 1 : 0);

export function emit(w: Spatial, type: SpatialEventType, r: Ref): void {
  w.events.push({ tick: w.tick, type, s: r.s, id: bodyOf(w, r).id, x: w.ball.x, y: w.ball.y });
}

/**
 * Les qualités d'un joueur sur le terrain, chacune tirée de ses notes détaillées (sur 99). Un geste technique doit autant
 * à la tête qu'au pied : la passe à la vision, le centre aussi, le dribble et la frappe au sang-froid, le jeu de tête et
 * le tacle à la force. Ainsi un défenseur lucide relance proprement, même sans grand talent offensif.
 */
const QUALITY = {
  // La vitesse compte double : la course d'un joueur doit aussi à son endurance et à sa force.
  quick: (d) => (2 * d.vit + d.end + d.for) / 4,
  pass: (d) => (d.pas + d.vis) / 2,
  touch: (d) => (d.dri + d.sfr) / 2,
  finish: (d) => (d.fin + d.sfr) / 2,
  crossing: (d) => (d.cen + d.vis) / 2,
  heading: (d) => (d.tet + d.for) / 2,
  tackle: (d) => 0.7 * d.tac + 0.3 * d.for,
  mark: (d) => d.mar,
  place: (d) => d.pla,
  power: (d) => d.for,
  stamina: (d) => d.end,
  calm: (d) => d.sfr,
  vision: (d) => d.vis,
  work: (d) => d.act,
  keep: (d) => d.ref,
  rush: (d) => d.sor,
} satisfies Record<string, (d: Record<DetailKey, number>) => number>;
type QualityKey = keyof typeof QUALITY;
const QUALITY_KEYS = Object.keys(QUALITY) as QualityKey[];
/** Les qualités du gardien : leur moyenne se prend sur les deux gardiens du match, pas sur les joueurs de champ. */
const KEEPER_ONLY: readonly QualityKey[] = ['keep', 'rush'];

/** Les notes moyennes des titulaires, une par qualité, et celle du toucher de balle en général. */
export type Centres = Record<QualityKey | 'tech', number>;

/**
 * Les notes d'un joueur, ramenées de 0 à 1, telles que les utilisent ses qualités sur le terrain. Un gardien passe et
 * contrôle avec son jeu au pied : ses notes d'attaque, très basses, ne disent rien de ses relances.
 */
function notesOf(pm: PlayerMap, id: number): Centres {
  const p = pm.get(id);
  const out = { tech: ((p?.att ?? 50) + (p?.men ?? 50)) / 198 } as Centres;
  if (!p) {
    for (const k of QUALITY_KEYS) out[k] = 50 / 99;
    return out;
  }
  const d = detailsOf(p);
  for (const k of QUALITY_KEYS) out[k] = QUALITY[k](d) / 99;
  if (p.pos === 'G') out.pass = out.touch = (d.pie + d.sfr) / 198;
  return out;
}

/** La moyenne des notes des 20 joueurs de champ titulaires ; pour les qualités du gardien, celle des deux gardiens. */
export function centresOf(teams: [SpatialTeam, SpatialTeam], pm: PlayerMap): Centres {
  const field = [...teams[0].on.slice(1), ...teams[1].on.slice(1)].map((id) => notesOf(pm, id));
  const keepers = [teams[0].on[0], teams[1].on[0]].map((id) => notesOf(pm, id));
  const avg = (list: Centres[], k: keyof Centres): number => list.reduce((t, n) => t + n[k], 0) / Math.max(1, list.length);
  const out = { tech: avg(field, 'tech') } as Centres;
  for (const k of QUALITY_KEYS) out[k] = avg(KEEPER_ONLY.includes(k) ? keepers : field, k);
  return out;
}

/** L'avance de niveau de l'équipe à domicile sur l'autre, en points : la moyenne des écarts de ses joueurs de champ, qualité par qualité (hors vitesse). */
export function gapOf(teams: [SpatialTeam, SpatialTeam], pm: PlayerMap): number {
  const mean = (s: 0 | 1, k: QualityKey): number => {
    const list = teams[s].on.slice(1).map((id) => notesOf(pm, id)[k]);
    return list.reduce((t, x) => t + x, 0) / Math.max(1, list.length);
  };
  const keys = QUALITY_KEYS.filter((k) => k !== 'quick' && !KEEPER_ONLY.includes(k));
  return (99 * keys.reduce((t, k) => t + mean(0, k) - mean(1, k), 0)) / keys.length;
}

/**
 * Les moyennes du match vues de chaque équipe. Tant que l'écart de niveau entre les deux onze ne dépasse pas
 * `TUNE.gapKnee` points, ce sont les mêmes. Au-delà, l'écart est adouci : chaque équipe est comparée à une moyenne
 * décalée, comme si le plus fort l'était un peu moins et le plus faible un peu plus.
 */
export function sideCentresOf(centres: Centres, gap: number): [Centres, Centres] {
  const size = Math.abs(gap);
  if (size <= TUNE.gapKnee) return [centres, centres];
  // Ce que chaque équipe perd (la plus forte) ou gagne (la plus faible), en notes de 0 à 1.
  const shift = ((size - TUNE.gapKnee) * (1 - TUNE.gapSlope)) / 2 / 99;
  const side = (stronger: boolean): Centres => {
    const out = { ...centres };
    for (const k of Object.keys(out) as (keyof Centres)[]) out[k] += stronger ? shift : -shift;
    return out;
  };
  return [side(gap > 0), side(gap < 0)];
}

const MIDDLE = Object.fromEntries([...QUALITY_KEYS, 'tech'].map((k) => [k, 0.5])) as Centres;

/**
 * Ce qu'un joueur vaut ce jour-là de plus (ou de moins) que ses notes : « en feu », son moral, sa forme. Comme dans le
 * moteur par temps forts, ces points de niveau s'ajoutent à toutes ses notes.
 */
function dayNotes(n: Centres, pm: PlayerMap, id: number, slot: Pos, lift = 0, spot?: Spot): Centres {
  const p = pm.get(id);
  if (!p) return n;
  // Loin de son poste précis sur sa ligne (un défenseur central dans un couloir), il perd la même part de son niveau que
  // dans le moteur par temps forts.
  const k = (levelAt(p, slot) - trueLevel(p, slot) + (spot ? (spotFit(p, spot) - 1) * trueLevel(p, slot) : 0) + dayBonus(p) + lift) / 99;
  if (k === 0) return n;
  const out = { ...n };
  for (const q of Object.keys(out) as (keyof Centres)[]) out[q] += k;
  return out;
}

/**
 * Un joueur prêt à jouer au rang `i` de la formation : ses qualités sont tirées de ses notes comparées à celles des
 * titulaires du match (`centres`), l'écart amplifié selon le poids du niveau (`TUNE.skill`), avec l'avantage du
 * terrain pour l'équipe à domicile.
 */
export function makeBody(
  s: 0 | 1, formation: FormationId, i: number, id: number, pm: PlayerMap, centres: Centres = MIDDLE, lift = 0, spot?: Spot,
): Body {
  const slots = slotsOf(formation);
  const bonus = s === 0 ? TUNE.home : 0;
  const gifted = pm.get(id);
  const a = anchorOf(s, formation, i);
  const n = dayNotes(notesOf(pm, id), pm, id, slots[i], lift, spot);
  const c = centres;
  // D'un joueur lent (6 m/s) à un sprinteur (8,6 m/s) ; l'accélération suit.
  const quick = ability(n.quick, c.quick, bonus, TUNE.pace);
  const top = 6 + 2.6 * quick;
  const acc = 3.2 + 2.3 * quick;
  // Il démarre dans son camp, tourné vers le but adverse.
  const x = s === 0 ? Math.min(a.x, W / 2 - 1.5) : Math.max(a.x, W / 2 + 1.5);
  return {
    id, slot: slots[i], x, y: a.y, vx: 0, vy: 0, fx: s === 0 ? 1 : -1, fy: 0,
    top, acc, topBase: top, accBase: acc, energy: 1, yellow: false, off: false, hurt: false, rash: cardFactor({ id }),
    ax: a.x, ay: a.y, lock: 0, react: 0, gx: a.x, gy: a.y,
    tech: ability(n.tech, c.tech, bonus),
    tackle: ability(n.tackle, c.tackle, bonus),
    calm: ability(n.calm, c.calm, bonus),
    keep: ability(n.keep, c.keep, bonus),
    pass: ability(n.pass, c.pass, bonus),
    touch: ability(n.touch, c.touch, bonus),
    finish: ability(n.finish, c.finish, bonus),
    crossing: ability(n.crossing, c.crossing, bonus),
    heading: ability(n.heading, c.heading, bonus),
    mark: ability(n.mark, c.mark, bonus),
    place: ability(n.place, c.place, bonus),
    power: ability(n.power, c.power, bonus),
    stamina: ability(n.stamina, c.stamina, bonus),
    vision: ability(n.vision, c.vision, bonus),
    work: ability(n.work, c.work, bonus),
    rush: ability(n.rush, c.rush, bonus),
    edge: 0,
    gifts: gifted ? giftsOf(gifted) : {},
    role: null,
    play: {},
  };
}

/** Met deux équipes en place pour le coup d'envoi. */
export function createSpatial(seed: number, teams: [SpatialTeam, SpatialTeam], pm: PlayerMap): Spatial {
  const centres = centresOf(teams, pm);
  const gap = gapOf(teams, pm);
  const sideCentres = sideCentresOf(centres, gap);
  const side = (s: 0 | 1): Body[] => {
    // Le caractère : le meneur sur le terrain et les grands soirs (le meneur compte tant qu'il est là au coup d'envoi),
    // et le jour de chacun (sa régularité).
    return teams[s].on.map((id, i) => makeBody(s, teams[s].formation, i, id, pm, sideCentres[s], traitLift({ id }, teams[s]) + dayNoise(id, seed), spotsOf(teams[s].formation)[i]));
  };
  const home = side(0);
  const away = side(1);
  const w: Spatial = {
    seed,
    rng: makeRng(hashSeed(seed, 20261)),
    tick: 0,
    ball: newBall(W / 2, MID),
    teams: [home, away],
    owner: null,
    held: 0,
    mustPass: false,
    plan: null,
    thinkAt: 0,
    roles: [{ presser: -1, presser2: -1, cover: -1, marks: [] }, { presser: -1, presser2: -1, cover: -1, marks: [] }],
    trace: null,
    last: null,
    kick: null,
    taken: null,
    takenMate: -1,
    direct: false,
    // L'équipe à domicile donne le coup d'envoi.
    restart: { kind: 'kickoff', s: 0, x: W / 2, y: MID, taker: home.length - 1, wait: 1.5, age: 0 },
    free: 0,
    score: [0, 0],
    events: [],
    stats: {
      passes: [0, 0], passesOk: [0, 0], shots: [0, 0], onTarget: [0, 0], saves: [0, 0], blocks: [0, 0], tackles: [0, 0],
      longPasses: [0, 0], recoveries: [0, 0], roomSum: [0, 0], roomN: [0, 0], buildN: [0, 0], buildTight: [0, 0], throughs: [0, 0], throughsOk: [0, 0], crosses: [0, 0], crossesOk: [0, 0], headers: [0, 0], headerGoals: [0, 0], spells: [0, 0], lineSum: [0, 0], lineN: [0, 0], spreadSum: [0, 0], spreadN: [0, 0], interceptions: [0, 0], possession: [0, 0],
      fouls: [0, 0], yellows: [0, 0], reds: [0, 0], offsides: [0, 0], penalties: [0, 0], injuries: [0, 0], subsMade: [0, 0],
      throws: 0, corners: 0, goalKicks: 0, topSpeed: 0, closest: Infinity, idle: 0, stalls: 0, dead: 0,
    },
    idleNow: 0,
    path: [],
    pathAt: -1,
    chase: [null, null],
    cross: [null, null],
    all: [],
    plans: [planOf(teams[0].tactic), planOf(teams[1].tactic)],
    centre: [0, 0],
    pm,
    formations: [teams[0].formation, teams[1].formation],
    centres,
    sideCentres,
    gap,
    bench: [[...(teams[0].bench ?? [])], [...(teams[1].bench ?? [])]],
    subs: [0, 0],
    autoSubs: [teams[0].autoSubs ?? true, teams[1].autoSubs ?? true],
    subsPlanned: [0, 0],
    wantSub: [0, 0],
    spellSide: -1,
    spellRestart: true,
    spellStart: 0,
    end: 90 * 60,
    maxSubs: 5,
    order: null,
    hot: [],
    playRoles: [[], []],
    playerOrders: [{}, {}],
    setPieces: [{}, {}],
    askInjury: [false, false],
    injuryRisk: [teams[0].injuryRisk ?? 1, teams[1].injuryRisk ?? 1],
    injuryBase: [teams[0].injuryBase ?? 1, teams[1].injuryBase ?? 1],
    drain: [teams[0].drain ?? 1, teams[1].drain ?? 1],
    big: [!!teams[0].big, !!teams[1].big],
    spirit: [teams[0].spirit ?? 0, teams[1].spirit ?? 0],
    rehearsed: [teams[0].rehearsed ?? 1, teams[1].rehearsed ?? 1],
    spared: [],
    half: false,
    finished: false,
    stoppages: true,
    pendingDead: 0,
  };
  w.all = [...home, ...away];
  for (const s of [0, 1] as const) {
    const field = w.teams[s].slice(1);
    w.centre[s] = field.reduce((t, p) => t + p.ax, 0) / Math.max(1, field.length);
  }
  setEdges(w);
  for (const s of [0, 1] as const) setRoles(w, s, teams[s].tactic);
  return w;
}

/**
 * Les rôles demandés à chaque place (voir roles.ts) : chaque joueur prend celui de la place qu'il occupe, avec ses
 * consignes individuelles ; et les coups de pied arrêtés de l'équipe. À rappeler quand la tactique change, ou quand un
 * joueur change de place.
 */
export function setRoles(w: Spatial, s: 0 | 1, tactic: Tactic | undefined): void {
  w.playRoles[s] = w.teams[s].map((_, i) => roleAt(tactic, i));
  w.playerOrders[s] = tactic?.playerOrders ?? {};
  w.setPieces[s] = setPiecesOf(tactic);
  w.teams[s].forEach((p, i) => {
    p.role = w.playRoles[s][i];
    p.play = playOf(p.role, w.playerOrders[s][p.id]);
  });
}

/** Les qualités qu'élève l'avantage de style (pas la vitesse : courir ne dépend pas du plan de jeu). */
const EDGED = ['tech', 'tackle', 'calm', 'keep', 'pass', 'touch', 'finish', 'crossing', 'heading', 'mark', 'place', 'power', 'stamina', 'vision', 'work', 'rush'] as const;

/**
 * L'avantage de style, comme dans le moteur par temps forts : les styles se battent comme pierre-feuille-ciseaux (la
 * possession bat la contre-attaque, qui bat le pressing, qui bat la possession), et l'équipe dont le style bat celui de
 * l'adversaire gagne `TUNE.styleEdge` sur ses qualités. Recalculé à chaque changement de tactique : un écart déjà ajouté
 * est retiré avant d'ajouter le nouveau.
 */
export function setEdges(w: Spatial): void {
  const clampQ = (v: number): number => Math.min(0.97, Math.max(0.05, v));
  for (const s of [0, 1] as const) {
    const o = s === 0 ? 1 : 0;
    const mine = w.plans[s].style;
    const theirs = w.plans[o].style;
    const want = mine && theirs && BEATS[mine] === theirs ? (mine === 'possession' ? TUNE.edgePossession : mine === 'contre' ? TUNE.edgeContre : TUNE.styleEdge) : 0;
    // Le bloc bas et le contre d'une équipe dominée (voir `dominance`).
    const d = dominance(w, s);
    (w.low ??= [0, 0])[s] = w.plans[s].mentality === 'defensif' ? TUNE.lowBlock * d : 0;
    const wantAtt = mine === 'contre' ? TUNE.counterPunch * d + (w.plans[o].mentality === 'offensif' ? TUNE.counterOpen : 0) : 0;
    for (const p of w.teams[s]) {
      const delta = want - p.edge;
      if (delta !== 0) {
        for (const k of EDGED) p[k] = clampQ(p[k] + delta);
        p.edge = want;
      }
      const dAtt = wantAtt - (p.edgeAtt ?? 0);
      if (dAtt !== 0) {
        for (const k of COUNTER) p[k] = clampQ(p[k] + dAtt);
        p.edgeAtt = wantAtt;
      }
    }
  }
}

/** Les qualités d'attaque qu'élève le contre d'une équipe dominée. */
const COUNTER = ['finish', 'pass', 'touch', 'vision', 'calm'] as const;

/**
 * À quel point une équipe est dominée, de 0 (pas du tout) à 1,5 : son retard de niveau en dizaines de points, compté
 * au-delà de deux points, l'avantage de style de l'adversaire valant trois points de plus. À forces égales : 0.
 */
export function dominance(w: Spatial, s: 0 | 1): number {
  const o = s === 0 ? 1 : 0;
  const behind = (s === 0 ? -1 : 1) * (w.gap ?? 0);
  const mine = w.plans[s].style;
  const theirs = w.plans[o].style;
  const beaten = mine && theirs && BEATS[theirs] === mine ? 3 : 0;
  return Math.min(1.5, Math.max(0, (behind + beaten - 2) / 10));
}

/** Le temps écoulé depuis le coup d'envoi, en secondes. */
export const timeOf = (w: Spatial): number => w.tick * DT;

/**
 * L'empreinte de l'état du match : deux matchs dans le même état, au bit près, ont la même empreinte.
 * C'est elle qui prouve qu'une graine redonne le même match.
 */
export function hashSpatial(w: Spatial): string {
  const v: number[] = [w.tick, w.rng.s, w.free, w.held, w.ball.x, w.ball.y, w.ball.z, w.ball.vx, w.ball.vy, w.ball.vz, w.score[0], w.score[1]];
  v.push(w.owner ? w.owner.s * 100 + w.owner.i : -1, w.restart ? w.restart.age : -1, w.events.length);
  for (const team of w.teams) for (const p of team) v.push(p.id, p.x, p.y, p.vx, p.vy, p.fx, p.fy, p.lock, p.gx, p.gy, p.energy, p.off ? 1 : 0);
  const s = w.stats;
  v.push(s.passes[0], s.passes[1], s.passesOk[0], s.passesOk[1], s.shots[0], s.shots[1], s.possession[0], s.possession[1]);
  const bytes = new Uint8Array(new Float64Array(v).buffer);
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const byte of bytes) {
    a = Math.imul(a ^ byte, 0x01000193);
    b = Math.imul(b + byte, 0x85ebca6b) ^ (b >>> 13);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
