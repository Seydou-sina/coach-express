// Moteur de match « par temps forts ».
// Le match avance minute par minute. À chaque minute, chaque équipe peut se créer une occasion
// selon son contrôle du jeu et son attaque face à la défense adverse.
// Aucun accès au navigateur ni à la sauvegarde : on peut le tester et le rejouer à l'identique.

import { hashSeed, makeRng, rint, rnd, weighted, type Rng } from './rng';
import { autoLineup, formationDef, levelAt, levelIn, slotsOf, STYLE_LABEL } from './ratings';
import type { Mentality, Player, Pos, Style, Tactic } from './types';
import { FAST_GAP, orderMods, ordersOf, pressDrain, pressFouls, speedGap } from './orders';
import { matchLoad } from './fresh';
import { dayBonus } from './morale';
import { keeperBoost, playBoost } from './abilities';
import { takerOf } from './setPieces';
import { bigNight, cardFactor, dayNoise, frailty, leaderLift } from './character';
import { playerLines, xgOf, type PlayerLine } from './stats';
import { plural } from './util';
import { moveInTactic } from './roles';
import type { Spot } from './attributes';

export type PlayerMap = Map<number, Player>;

/** Réglages du moteur, ajustés avec l'outil d'équilibrage (npm run balance). */
/**
 * Les buts attendus sont étalonnés sur la moyenne du jeu : les occasions de base, multipliées par ce facteur,
 * donnent en moyenne autant de buts attendus que de vrais buts.
 */
const XG_SCALE = 1.1;

export const TUNE = {
  /** Probabilité de tir par minute et par équipe, à forces égales. */
  shotRate: 0.13,
  /** Poids du contrôle du jeu dans le partage des occasions. */
  ctlExp: 2.0,
  /** Poids du rapport attaque/défense dans le nombre de tirs. */
  shotExp: 0.9,
  /** Poids du rapport attaque/défense dans la qualité des tirs. */
  goalExp: 1.3,
  /** Avantage à domicile sur l'attaque et le contrôle. */
  home: 1.07,
  /** Types de tir : lointain, occasion, grosse occasion, penalty. */
  shotMix: [50, 35, 13, 2],
  shotGoal: [0.0285, 0.102, 0.305, 0.76],
  /** Énergie perdue par minute pour un joueur moyen. */
  drain: 0.6,
  /** Points de niveau perdus par un joueur à bout de forces. */
  fatigue: 16,
  /**
   * Échelle des niveaux : un écart de niveau pèse autant en Division 4 qu'en Division 1.
   * 55 points d'écart multiplient la force par e (environ 2,7).
   */
  scale: 55,
  /**
   * Les gros écarts : au-delà de `gapKnee` (10 points de niveau d'écart, en logarithme du rapport de forces), le
   * surplus ne compte plus que pour `gapSlope`. Un club de deux divisions au-dessus reste grand favori, mais l'exploit
   * existe (une fois sur quinze environ, au lieu d'une fois sur cent).
   */
  gapKnee: 10 / 55,
  gapSlope: 0.4,
  /**
   * Le bloc bas : une équipe défensive que l'adversaire domine (sa part du jeu sous `dominated`) défend d'autant mieux
   * qu'elle est dominée (`lowBlock` par point de part du jeu manquant). À forces égales, rien ne change.
   */
  dominated: 0.45,
  lowBlock: 1.9,
  /**
   * Le contre : une équipe de contre-attaque plus faible attaque d'autant mieux qu'elle est dominée (`counterPunch` par
   * tranche de dix points de retard au-delà de deux, comme dans le noyau ; à forces égales, rien : à dix points, +10 %),
   * et un peu mieux encore face à une équipe offensive, qui laisse des espaces (`counterOpen`).
   */
  counterPunch: 0.12,
  counterOpen: 0.04,
};

/** Un rapport de forces, adouci au-delà d'un gros écart (voir `TUNE.gapKnee`). */
export function soften(ratio: number): number {
  const x = Math.log(ratio);
  const a = Math.abs(x);
  return a <= TUNE.gapKnee ? ratio : Math.exp(Math.sign(x) * (TUNE.gapKnee + (a - TUNE.gapKnee) * TUNE.gapSlope));
}

const MENTALITY_MOD: Record<Mentality, { att: number; def: number }> = {
  defensif: { att: 0.89, def: 1.1 },
  equilibre: { att: 1, def: 1 },
  offensif: { att: 1.1, def: 0.9 },
};

export const MAX_SUBS = 5;
/** Fin du temps réglementaire, et fin de la prolongation en coupe. */
export const FULL_TIME = 90;
export const EXTRA_END = 120;
/** Changements autorisés : un de plus en prolongation. */
export const maxSubs = (m: MatchState): number => MAX_SUBS + (m.aet ? 1 : 0);

export interface TeamInit {
  clubId: number;
  name: string;
  ai: boolean;
  tactic: Tactic;
  on: number[];
  bench: number[];
  /** Vitesse de fatigue (1 = normale). Un ostéopathe la fait baisser. */
  drain?: number;
  /** Fraîcheur de chaque joueur de la feuille de match, de 0 à 100 : c'est son énergie en entrant en jeu (absente : 100). */
  fresh?: Record<number, number>;
  /** Un grand soir (coupe, Coupe d'Europe, rival, un des trois premiers) : les joueurs des grands soirs s'y subliment. */
  big?: boolean;
  /** Équipe médicale : risque de blessure (1 = normal, moins avec un kiné), chance de raccourcir une absence d'un match (médecin chef). */
  medical?: { risk: number; shorter: number };
  /** Centre médical : risque de blessure (1 = normal) et matchs d'absence en moins. */
  care?: { risk: number; cut: number };
  /** Équipe du joueur : l'adjoint remplace lui-même les joueurs épuisés (tâche déléguée). */
  autoSubs?: boolean;
  /** Équipe du joueur : la cohésion du vestiaire, en points de niveau pour tous ses joueurs (voir dressing.ts). */
  spirit?: number;
}

export interface MatchTeam extends TeamInit {
  baseMentality: Mentality;
  /** Joueurs sortis : ils ne peuvent plus rentrer. */
  off: number[];
  /** Énergie de chaque joueur, de 100 (frais) à 0. */
  energy: Record<number, number>;
  /** Minute d'entrée des remplaçants, minute de sortie des joueurs remplacés ou expulsés : pour compter le temps de jeu. */
  entered?: Record<number, number>;
  left?: Record<number, number>;
  /** Le dernier changement, pour l'annuler tant que le jeu n'a pas repris (même minute). */
  lastSub?: { outId: number; inId: number; minute: number; slot: number; bench: number; hurt: boolean; hot: boolean; injured: boolean; hotFlag: boolean; event: number };
  boosts: Boost[];
  /** Coups de pied arrêtés répétés à l'entraînement (voir training.ts) : leurs chances de but, multipliées d'autant. */
  rehearsed?: number;
  subs: number;
  goals: number;
  shots: number;
  onTarget: number;
  /** Joueurs avertis pendant ce match. */
  yellowed: number[];
  /** Joueurs expulsés : l'équipe joue à 10 (ou moins). */
  sentOff: number[];
  /** Joueurs blessés encore sur le terrain : ils jouent diminués. */
  hurt: number[];
  /** Joueurs nerveux : bien plus de risque de carton. */
  hot: number[];
}

export type EventType = 'kickoff' | 'goal' | 'save' | 'miss' | 'post' | 'half' | 'full' | 'sub' | 'info' | 'yellow' | 'red' | 'injury';

/** Type de tir : 0 lointain, 1 occasion, 2 grosse occasion, 3 penalty, 4 coup franc direct. */
export type ShotKind = 0 | 1 | 2 | 3 | 4;

/**
 * La façon dont une occasion est amenée. Elle ne change rien au résultat : elle choisit le texte du fil du match
 * et la mise en scène sur le terrain 2D.
 * combo : action collective · solo : exploit individuel · cross : centre de l'aile · farpost : centre à ras de terre au
 * second poteau · through : ballon en profondeur, face-à-face · long : frappe de loin · corner · freekick : coup franc
 * direct · fkcross : coup franc centré · penalty.
 */
export type Play = 'combo' | 'solo' | 'cross' | 'farpost' | 'through' | 'long' | 'corner' | 'freekick' | 'fkcross' | 'penalty';

/** Les façons de se créer une occasion, selon sa qualité : lointaine, occasion, grosse occasion. */
const PLAYS: Record<0 | 1 | 2, Play[]> = {
  0: ['long', 'long', 'freekick', 'long'],
  1: ['combo', 'solo', 'cross', 'corner', 'farpost', 'solo', 'combo'],
  2: ['through', 'cross', 'corner', 'farpost', 'through'],
};

/** Effet temporaire d'une décision de l'entraîneur sur les forces de son équipe. */
export interface Boost {
  att: number;
  def: number;
  ctl: number;
  /** Dernière minute où l'effet s'applique. */
  until: number;
}

export interface MatchEvent {
  minute: number;
  /** 0 = domicile, 1 = extérieur, -1 = aucun camp. */
  side: 0 | 1 | -1;
  type: EventType;
  /** 0 = compte seulement dans les statistiques, 1 = affiché, 2 = temps fort. */
  weight: 0 | 1 | 2;
  text: string;
  playerId?: number;
  assistId?: number;
  kind?: ShotKind;
  /** Comment l'occasion est amenée (texte et mise en scène). */
  play?: Play;
  /** Buts attendus de ce tir : la chance de but d'une telle occasion, pour un tireur et un gardien moyens. */
  xg?: number;
  /**
   * Avec le noyau spatial : l'instant de l'événement, et celui où le tir est parti (secondes depuis le coup d'envoi).
   * Les vues rejouent alors l'action telle qu'elle s'est jouée.
   */
  t?: number;
  shotT?: number;
}

export interface MatchState {
  seed: number;
  rng: Rng;
  minute: number;
  finished: boolean;
  teams: [MatchTeam, MatchTeam];
  events: MatchEvent[];
  /** Somme des parts de possession de l'équipe à domicile, minute après minute. */
  poss: number;
  /** Minute d'un coup franc bien placé pour l'équipe du joueur (0 = aucun dans ce match). */
  fkMinute: number;
  /** Décisions déjà proposées au joueur pendant ce match. */
  asked: string[];
  /** Match de coupe : en cas d'égalité, on tire au but. */
  cup: boolean;
  /** Score de la séance de tirs au but, s'il y en a eu une. */
  pens: [number, number] | null;
  /** Match allé en prolongation. */
  aet: boolean;
  /** Minute du coup de sifflet final : 90, ou 120 après une prolongation. */
  end: number;
  /** Sang-froid en plus aux tirs au but, pour chaque camp (décision d'avant prolongation). */
  calm: [number, number];
  /** Tirage au sort à part pour les cartons et les blessures : il ne change pas le déroulement des actions. */
  rng2: Rng;
  /** Minutes des décisions prévues pour ce match (0 = pas cette fois). */
  plan: { half: number; late: number; oppswitch: number; lastcorner: number };
  /** Penalty obtenu par l'équipe du joueur, en attente de son choix de tireur. */
  pendingPenalty: 0 | 1 | null;
  /** Ce qui vient de se passer et appelle une décision. */
  flags: { injured?: number; hot?: number; oppRed?: boolean };
  reds: { playerId: number; straight: boolean }[];
  /** Les blessés du match ; `cut` : le médecin chef a raccourci l'absence d'un match. */
  injuries: { playerId: number; out: number; cut?: boolean }[];
  /** Les joueurs à qui le kiné a évité une blessure. */
  spared: number[];
}

export interface MatchResult {
  hg: number;
  ag: number;
  scorers: { playerId: number; minute: number; side: 0 | 1 }[];
  /** Tous les joueurs entrés en jeu. */
  played: number[];
  shots: [number, number];
  onTarget: [number, number];
  possession: number;
  pens: [number, number] | null;
  /** Match allé en prolongation. */
  aet?: boolean;
  /** Note de chaque joueur entré en jeu, de 3 à 10. */
  ratings?: { playerId: number; rating: number }[];
  /** Buts attendus de chaque équipe. */
  xg?: [number, number];
  /** Les chiffres de chaque joueur : tirs, xG, passes décisives, arrêts. */
  lines?: PlayerLine[];
  /** L'homme du match. */
  motm?: number | null;
  /** Joueurs avertis (sans compter ceux expulsés ensuite). */
  yellows?: number[];
  reds?: { playerId: number; straight: boolean }[];
  injuries?: { playerId: number; out: number; cut?: boolean }[];
  /** Les joueurs à qui le kiné a évité une blessure. */
  spared?: number[];
  /** La charge du match pour chaque joueur entré en jeu (1 = 90 minutes d'un joueur de champ) : elle entame sa fraîcheur. */
  load?: { playerId: number; load: number }[];
  /** Un grand soir pour l'équipe à domicile, pour l'équipe à l'extérieur (voir character.ts). */
  big?: [boolean, boolean];
}

/** L'énergie d'un joueur à son entrée en jeu : sa fraîcheur du jour. */
const entryEnergy = (t: TeamInit, id: number): number => Math.max(0, Math.min(100, t.fresh?.[id] ?? 100));

/** Un joueur quitte le terrain (remplacé ou expulsé) : on retient la minute. */
export function markLeft(t: MatchTeam, id: number, minute: number): void {
  t.left = { ...t.left, [id]: minute };
}

function toMatchTeam(t: TeamInit): MatchTeam {
  const energy: Record<number, number> = {};
  for (const id of t.on) energy[id] = entryEnergy(t, id);
  return {
    ...t,
    tactic: { ...t.tactic },
    on: [...t.on],
    bench: [...t.bench],
    baseMentality: t.tactic.mentality,
    off: [],
    energy,
    boosts: [],
    subs: 0,
    goals: 0,
    shots: 0,
    onTarget: 0,
    yellowed: [],
    sentOff: [],
    hurt: [],
    hot: [],
  };
}

export function createMatch(seed: number, home: TeamInit, away: TeamInit, opts: { cup?: boolean } = {}): MatchState {
  // Le coup franc est tiré au sort à part, pour ne pas changer le déroulement du match lui-même.
  const r = makeRng(hashSeed(seed, 31));
  const windows: [number, number][] = [[14, 40], [52, 64], [72, 84]];
  const [from, to] = windows[rint(r, 0, windows.length - 1)];
  const fkMinute = rnd(r) < 0.45 ? rint(r, from, to) : 0;
  // Les autres décisions possibles : chaque match n'en propose qu'une partie, pour varier.
  const plan = {
    half: rnd(r) < 0.55 ? 45 : 0,
    late: rnd(r) < 0.6 ? 68 : 0,
    oppswitch: rnd(r) < 0.35 ? rint(r, 30, 60) : 0,
    lastcorner: 87,
  };
  return {
    seed,
    rng: makeRng(seed),
    minute: 0,
    finished: false,
    teams: [toMatchTeam(home), toMatchTeam(away)],
    events: [],
    poss: 0,
    fkMinute,
    asked: [],
    cup: opts.cup ?? false,
    pens: null,
    aet: false,
    end: FULL_TIME,
    calm: [0, 0],
    rng2: makeRng(hashSeed(seed, 53)),
    plan,
    pendingPenalty: null,
    flags: {},
    reds: [],
    injuries: [],
    spared: [],
  };
}

/** Points de niveau perdus à cause de la fatigue. */
export const tired = (e: number): number => TUNE.fatigue * (1 - e / 100);

export interface Powers {
  att: number;
  def: number;
  ctl: number;
  gk: number;
  /** Le niveau moyen de ses joueurs de champ à cet instant (fatigue comprise), sans tactique : pour savoir qui domine. */
  lvl: number;
}

/** Forces d'une équipe à cet instant : attaque, défense, contrôle du jeu, gardien. */
export function powers(m: MatchState, side: 0 | 1, pm: PlayerMap): Powers {
  const t = m.teams[side];
  const o = m.teams[side === 0 ? 1 : 0];
  const f = formationDef(t.tactic.formation);
  const slots = slotsOf(t.tactic.formation);
  const sum: Record<Pos, number> = { G: 0, D: 0, M: 0, A: 0 };
  const cnt: Record<Pos, number> = { G: 0, D: 0, M: 0, A: 0 };
  // Le caractère : un meneur sur le terrain élève toute l'équipe (voir character.ts).
  const lift = leaderLift(t) + (t.spirit ?? 0);

  for (let i = 0; i < t.on.length; i++) {
    const p = pm.get(t.on[i]);
    if (!p || t.sentOff.includes(p.id)) continue;
    const s = slots[i];
    let level = levelIn(p, t.tactic.formation, i) - tired(t.energy[p.id] ?? 100) + dayBonus(p) + lift + bigNight(p, t) + dayNoise(p.id, m.seed);
    // Un joueur blessé reste sur le terrain mais ne vaut plus grand-chose.
    if (t.hurt.includes(p.id)) level *= 0.65;
    sum[s] += level;
    cnt[s]++;
  }
  const gk = sum.G / Math.max(1, cnt.G);
  const avgD = sum.D / Math.max(1, cnt.D);
  const avgM = sum.M / Math.max(1, cnt.M);
  const avgA = sum.A / Math.max(1, cnt.A);

  // Les consignes, face à celles de l'adversaire : ses attaquants sont-ils plus rapides que nos défenseurs ?
  const oSlots = slotsOf(o.tactic.formation);
  const phyOf = (team: MatchTeam, s: readonly Pos[]) =>
    team.on.map((id, k) => ({ phy: team.sentOff.includes(id) ? 0 : (pm.get(id)?.phy ?? 50), slot: s[k] })).filter((x) => x.phy > 0);
  const oppFaster = speedGap(phyOf(o, oSlots), phyOf(t, slots)) >= FAST_GAP;
  const mods = orderMods(ordersOf(t.tactic), oppFaster);
  // Le capitaine, s'il est sur le terrain, tient l'équipe : un peu plus de maîtrise selon son mental.
  const cap = pm.get(captainOf(t, pm) ?? -1);
  const leader = cap ? 1 + Math.max(0, Math.min(0.02, (cap.men - 60) / 1500)) : 1;

  const ment = MENTALITY_MOD[t.tactic.mentality];
  const force = (level: number): number => Math.exp(level / TUNE.scale);
  let att = force(0.7 * avgA + 0.3 * avgM) * f.att * ment.att * mods.att;
  let def = force(0.55 * avgD + 0.2 * avgM + 0.25 * gk) * f.def * ment.def * mods.def;
  let ctl = force(0.6 * avgM + 0.2 * avgD + 0.2 * avgA) * f.ctl * mods.ctl * leader;

  if (side === 0) {
    att *= TUNE.home;
    ctl *= TUNE.home;
  }
  for (const b of t.boosts) {
    if (m.minute > b.until) continue;
    att *= b.att;
    def *= b.def;
    ctl *= b.ctl;
  }
  // Chaque expulsion affaiblit l'équipe jusqu'au coup de sifflet final.
  const reds = t.sentOff.length;
  if (reds > 0) {
    att *= Math.pow(0.9, reds);
    def *= Math.pow(0.88, reds);
    ctl *= Math.pow(0.88, reds);
  }
  return { att, def, ctl, gk, lvl: (sum.D + sum.M + sum.A) / Math.max(1, cnt.D + cnt.M + cnt.A) };
}

export const name = (pm: PlayerMap, id: number): string => pm.get(id)?.last ?? '?';

/** Ce que raconte le fil du match, selon la façon dont l'occasion est amenée. {p} tireur, {k} gardien, {a} passeur. */
const PLAY_TEXT: Record<Exclude<Play, 'penalty' | 'fkcross'>, { goal: string[]; save: string[]; miss: string[]; post: string[]; assist: string }> = {
  combo: {
    goal: ['BUT ! {p} conclut une belle action collective{a}.', 'BUT ! Une-deux à l’entrée de la surface, et {p} marque{a}.'],
    save: ["{p} frappe, mais {k} s'interpose.", 'Belle parade de {k} devant {p}, au bout d’une belle action.'],
    miss: ['{p} manque le cadre.', 'Belle combinaison, mais la frappe de {p} passe au-dessus.'],
    post: ['Le poteau repousse la frappe de {p} !'],
    assist: ', sur une passe de {n}',
  },
  solo: {
    goal: ["BUT ! {p} trompe le gardien d'une frappe croisée{a}.", 'BUT ! {p} élimine son défenseur et ajuste {k}{a}.'],
    save: ['{k} capte le ballon sur la tentative de {p}.', '{p} repique dans l’axe et frappe : {k} repousse.'],
    miss: ['{p} croise trop sa frappe.', '{p} élimine son défenseur mais manque le cadre.'],
    post: ['La frappe enroulée de {p} s’écrase sur le poteau !'],
    assist: ', lancé par {n}',
  },
  cross: {
    goal: ['BUT ! Tête imparable de {p}{a}.', 'BUT ! {p} reprend le centre de volée{a} !'],
    save: ['Tête de {p} : {k} est sur la trajectoire.', 'Arrêt réflexe incroyable de {k} sur la reprise de {p} !'],
    miss: ['La tête de {p} passe à côté.', '{p} reprend le centre de volée… au-dessus.'],
    post: ['La tête de {p} heurte la barre transversale !'],
    assist: ', sur un centre de {n}',
  },
  farpost: {
    goal: ['BUT ! {p} surgit au second poteau et marque{a}.', 'BUT ! Centre à ras de terre, {p} n’a plus qu’à pousser le ballon{a}.'],
    save: ['Au second poteau, {p} bute sur {k} !', '{k} se couche sur la reprise de {p} au second poteau.'],
    miss: ["Énorme occasion ! {p} manque l'immanquable au second poteau.", 'Le centre traverse la surface : {p} est trop court.'],
    post: ['Au second poteau, {p} trouve le montant !'],
    assist: ', sur un centre de {n}',
  },
  through: {
    goal: ['BUT ! {p} ne tremble pas devant le gardien{a}.', 'BUT ! {p} part dans le dos de la défense et bat {k}{a}.'],
    save: ['Face-à-face ! {k} sort vainqueur devant {p}.', '{k} sort à la rencontre de {p} et ferme l’angle.'],
    miss: ['Seul face au but, {p} tire à côté !', "Énorme occasion ! {p} manque l'immanquable."],
    post: ['Face-à-face : {p} trouve le poteau !'],
    assist: ', lancé en profondeur par {n}',
  },
  long: {
    goal: ['BUT ! Quelle frappe de {p}, des 25 mètres, en pleine lucarne !', 'BUT ! {p} tente sa chance de loin… et ça rentre !'],
    save: ['{k} capte la frappe lointaine de {p}.', 'Frappe de loin de {p} : {k} détourne du bout des gants.'],
    miss: ['La frappe lointaine de {p} s’envole au-dessus.', '{p} tente sa chance de loin : à côté.'],
    post: ['La barre transversale sauve le gardien sur le tir de {p} !'],
    assist: ', décalé par {n}',
  },
  corner: {
    goal: ['BUT sur corner ! {p} s’élève plus haut que tout le monde{a}.', 'BUT ! Corner, et {p} place sa tête au premier poteau{a}.'],
    save: ['Corner : {k} repousse la tête de {p}.', 'Sur le corner, {p} reprend de la tête, {k} capte.'],
    miss: ['Corner : la tête de {p} passe au-dessus.', 'Sur le corner, {p} place sa tête à côté.'],
    post: ['Corner : la tête de {p} s’écrase sur la barre !'],
    assist: ', servi par {n}',
  },
  freekick: {
    goal: ['BUT ! Coup franc direct de {p}, par-dessus le mur !', 'BUT ! Le coup franc de {p} se loge en pleine lucarne !'],
    save: ['Coup franc de {p} : {k} détourne en corner.', '{k} s’envole et repousse le coup franc de {p}.'],
    miss: ['Le coup franc de {p} frôle la lucarne.', 'Le coup franc de {p} s’envole au-dessus de la barre.'],
    post: ['Coup franc de {p}… sur la barre !'],
    assist: '',
  },
};

const fill = (tpl: string[], variant: number, vars: Record<string, string>): string =>
  tpl[variant % tpl.length].replace(/\{(\w)\}/g, (_, k: string) => vars[k] ?? '');

function pickShooter(m: MatchState, t: MatchTeam, pm: PlayerMap, exclude = -1): number {
  const slots = slotsOf(t.tactic.formation);
  const w = t.on.map((id, i) => {
    if (id === exclude || t.sentOff.includes(id)) return 0;
    const p = pm.get(id);
    if (!p) return 0;
    const base = slots[i] === 'A' ? 5 : slots[i] === 'M' ? 2 : slots[i] === 'D' ? 0.6 : 0;
    return base * (p.att / 50);
  });
  return t.on[weighted(m.rng, w)];
}

function pickAssist(m: MatchState, t: MatchTeam, shooter: number): number {
  const slots = slotsOf(t.tactic.formation);
  const w = t.on.map((id, i) =>
    id === shooter || t.sentOff.includes(id) ? 0 : slots[i] === 'M' ? 3 : slots[i] === 'A' ? 2 : slots[i] === 'D' ? 1 : 0.1,
  );
  return t.on[weighted(m.rng, w)];
}

function shot(m: MatchState, side: 0 | 1, ratio: number, gkLevel: number, pm: PlayerMap, forced?: 0 | 1 | 2 | 3): MatchEvent | null {
  const kind = forced ?? (weighted(m.rng, TUNE.shotMix) as 0 | 1 | 2 | 3);
  // Penalty pour l'équipe du joueur : il choisira lui-même le tireur (dans la limite de 3 décisions par match).
  if (kind === 3 && forced === undefined && !m.teams[side].ai && m.asked.length < 3 && !m.asked.includes('penalty')) {
    m.pendingPenalty = side;
    return null;
  }
  return { ...shotCore(m, side, ratio, gkLevel, pm, kind), kind, xg: Math.round(TUNE.shotGoal[kind] * XG_SCALE * 1000) / 1000 };
}

/** Les meilleurs tireurs de penalty sur le terrain, avec leur chance de marquer. */
/** Le capitaine sur le terrain : celui choisi, sinon le joueur au meilleur mental. Absent s'il est sorti ou expulsé. */
export function captainOf(t: MatchTeam, pm: PlayerMap): number | undefined {
  const live = t.on.filter((id) => !t.sentOff.includes(id));
  if (t.tactic.captain !== undefined) return live.includes(t.tactic.captain) ? t.tactic.captain : undefined;
  return [...live].sort((a, b) => (pm.get(b)?.men ?? 0) - (pm.get(a)?.men ?? 0))[0];
}

export function penaltyTakers(m: MatchState, side: 0 | 1, pm: PlayerMap): { player: Player; chance: number }[] {
  const t = m.teams[side];
  const keeper = powers(m, side === 0 ? 1 : 0, pm).gk;
  const taker = takerOf(t.tactic, 'penalty');
  return t.on
    .slice(1)
    .filter((id) => !t.sentOff.includes(id))
    .map((id) => pm.get(id)!)
    .filter(Boolean)
    .map((p) => {
      const skill = 0.5 * p.att + 0.5 * p.men;
      // Le tireur de penalties, et le gardien pare-penalties d'en face (leurs capacités spéciales).
      const gift = playBoost(p, 'penalty') * keeperBoost(pm.get(m.teams[side === 0 ? 1 : 0].on[0]), 'penalty');
      return { player: p, chance: Math.max(0.5, Math.min(0.93, (0.7 + (skill - keeper) * 0.004) * gift)) };
    })
    // Le tireur désigné passe en premier ; les autres suivent du plus sûr au moins sûr.
    .sort((a, b) => Number(b.player.id === taker) - Number(a.player.id === taker) || b.chance - a.chance)
    .slice(0, 3);
}

/** Tire le penalty en attente avec le joueur choisi (ou le meilleur, si personne ne choisit). */
export function takePenalty(m: MatchState, pm: PlayerMap, playerId?: number): MatchEvent | null {
  const side = m.pendingPenalty;
  if (side === null) return null;
  m.pendingPenalty = null;
  const takers = penaltyTakers(m, side, pm);
  const pick = takers.find((x) => x.player.id === playerId) ?? takers[0];
  if (!pick) return null;
  const k = name(pm, m.teams[side === 0 ? 1 : 0].on[0]);
  const p = pick.player.last;
  return setPiece(m, side, pick.player.id, pick.chance, {
    kind: 3,
    play: 'penalty',
    goal: `BUT ! ${p} transforme le penalty avec sang-froid.`,
    saved: `Penalty arrêté ! ${k} repousse la tentative de ${p}.`,
    missed: `${p} envoie son penalty à côté !`,
  });
}

function shotCore(m: MatchState, side: 0 | 1, ratio: number, gkLevel: number, pm: PlayerMap, kind: number): MatchEvent {
  const t = m.teams[side];
  const o = m.teams[side === 0 ? 1 : 0];
  const shooterId = pickShooter(m, t, pm);
  const shooter = pm.get(shooterId)!;
  const keeperId = o.on[0];
  const S = Math.max(1, shooter.att - tired(t.energy[shooterId] ?? 100));
  const duel = (2 * S) / (S + Math.max(1, gkLevel));

  let p =
    kind === 3
      ? TUNE.shotGoal[3] * Math.pow(duel, 0.3)
      : TUNE.shotGoal[kind] * Math.pow(ratio, TUNE.goalExp) * Math.pow(duel, 0.8);
  // La façon dont l'occasion est amenée se déduit de la minute et du tireur : aucun tirage au sort, le match ne change pas.
  const variant = m.minute * 7 + shooterId;
  const pool = PLAYS[kind as 0 | 1 | 2];
  const play: Play = kind === 3 ? 'penalty' : pool[variant % pool.length];
  // Les capacités spéciales : le tireur dans son geste favori (une frappe de loin, une tête sur un centre…), et le
  // gardien pare-penalties (voir abilities.ts).
  p *= playBoost(shooter, play) * keeperBoost(pm.get(keeperId), play);
  if (t.rehearsed && (play === 'corner' || play === 'freekick' || play === 'fkcross')) p *= t.rehearsed;
  p = Math.max(0.005, Math.min(0.92, p));
  const vars: Record<string, string> = { p: name(pm, shooterId), k: name(pm, keeperId) };
  const big = kind >= 2;
  const words = play === 'penalty' || play === 'fkcross' ? null : PLAY_TEXT[play];
  const pickText = (list: string[]): string => fill(list, Math.floor(variant / 7), vars);
  t.shots++;

  if (rnd(m.rng) < p) {
    t.goals++;
    t.onTarget++;
    let assistId: number | undefined;
    if (kind !== 3 && kind !== 0 && rnd(m.rng) < 0.7) {
      assistId = pickAssist(m, t, shooterId);
      if (words) vars.a = words.assist.replace('{n}', name(pm, assistId));
    }
    const text = words ? pickText(words.goal) : `BUT ! ${vars.p} transforme le penalty avec sang-froid.`;
    return { minute: m.minute, side, type: 'goal', weight: 2, text, playerId: shooterId, assistId, play };
  }

  const r = rnd(m.rng);
  if (!words) {
    t.onTarget++;
    return {
      minute: m.minute, side, type: 'save', weight: 2, playerId: shooterId, play,
      text: `Penalty manqué ! ${vars.k} repousse la tentative de ${vars.p}.`,
    };
  }
  if (r < 0.28) {
    t.onTarget++;
    return { minute: m.minute, side, type: 'save', weight: big ? 2 : kind === 1 ? 1 : 0, playerId: shooterId, play, text: pickText(words.save) };
  }
  if (r < 0.33) {
    return { minute: m.minute, side, type: 'post', weight: big ? 2 : 1, playerId: shooterId, play, text: pickText(words.post) };
  }
  return { minute: m.minute, side, type: 'miss', weight: big ? 2 : kind === 1 ? 1 : 0, playerId: shooterId, play, text: pickText(words.miss) };
}

/** Part du jeu contrôlée par l'équipe à domicile à cet instant (entre 0 et 1). */
export function controlShare(m: MatchState, pm: PlayerMap): number {
  return shareOf(powers(m, 0, pm), powers(m, 1, pm));
}
const shareOf = (home: Powers, away: Powers): number => {
  const c = Math.pow(soften(home.ctl / away.ctl), TUNE.ctlExp);
  return c / (1 + c);
};

/**
 * Le rapport attaque / défense d'une équipe face à l'autre, à cet instant : les forces, adoucies au-delà d'un gros
 * écart, puis ce que les réglages d'une équipe dominée y changent (le bloc bas de l'adversaire, son propre contre).
 * `share` : la part du jeu de l'équipe qui attaque.
 */
function attackRatio(m: MatchState, side: 0 | 1, A: Powers, D: Powers, share: number): number {
  const t = m.teams[side].tactic;
  const o = m.teams[side === 0 ? 1 : 0].tactic;
  let ratio = soften(A.att / D.def);
  if (o.mentality === 'defensif') ratio /= 1 + TUNE.lowBlock * Math.max(0, TUNE.dominated - (1 - share));
  // Le contre se mesure au retard de niveau, comme dans le noyau (voir `dominance` dans spatial/world.ts) : la
  // contre-attaque laisse le ballon par nature, et à forces égales elle n'en tire rien.
  const behind = D.lvl - A.lvl;
  if (t.style === 'contre') ratio *= 1 + TUNE.counterPunch * Math.min(1.5, Math.max(0, (behind - 2) / 10)) + (o.mentality === 'offensif' ? TUNE.counterOpen : 0);
  return ratio;
}

/** Une occasion provoquée, par exemple une contre-attaque après un coup franc raté. */
export function forceShot(m: MatchState, side: 0 | 1, kind: 0 | 1 | 2 | 3, pm: PlayerMap): MatchEvent {
  const other = side === 0 ? 1 : 0;
  const A = powers(m, side, pm);
  const D = powers(m, other, pm);
  // Un tir forcé n'attend jamais de décision : il est toujours résolu.
  const home = side === 0 ? shareOf(A, D) : shareOf(D, A);
  const ev = shot(m, side, attackRatio(m, side, A, D, side === 0 ? home : 1 - home), D.gk, pm, kind)!;
  m.events.push(ev);
  return ev;
}

/** Un coup de pied arrêté : le tireur est choisi par l'entraîneur, la chance de but est donnée. */
export function setPiece(
  m: MatchState,
  side: 0 | 1,
  shooterId: number,
  chance: number,
  o: { kind: ShotKind; play?: Play; assistId?: number; goal: string; saved: string; missed: string },
): MatchEvent {
  const t = m.teams[side];
  const base = { minute: Math.max(1, m.minute), side, weight: 2 as const, playerId: shooterId, kind: o.kind, play: o.play, xg: Math.round(chance * 1000) / 1000 };
  t.shots++;
  let ev: MatchEvent;
  if (rnd(m.rng) < chance) {
    t.goals++;
    t.onTarget++;
    ev = { ...base, type: 'goal', text: o.goal, assistId: o.assistId };
  } else if (rnd(m.rng) < 0.45) {
    t.onTarget++;
    ev = { ...base, type: 'save', text: o.saved };
  } else {
    ev = { ...base, type: 'miss', text: o.missed };
  }
  m.events.push(ev);
  return ev;
}

/** Ajoute une ligne au fil du match. */
export function info(m: MatchState, side: 0 | 1 | -1, text: string): void {
  m.events.push({ minute: Math.max(1, m.minute), side, type: 'info', weight: 1, text });
}

/** Remplace un joueur. Renvoie false si le changement est interdit. */
export function substitute(m: MatchState, side: 0 | 1, outId: number, inId: number, pm: PlayerMap): boolean {
  const t = m.teams[side];
  const slot = t.on.indexOf(outId);
  const b = t.bench.indexOf(inId);
  if (m.finished || t.subs >= maxSubs(m) || slot < 0 || b < 0 || t.sentOff.includes(outId)) return false;
  t.lastSub = {
    outId, inId, minute: m.minute, slot, bench: b, hurt: t.hurt.includes(outId), hot: t.hot.includes(outId),
    injured: m.flags.injured === outId, hotFlag: m.flags.hot === outId, event: m.events.length,
  };
  t.hurt = t.hurt.filter((id) => id !== outId);
  t.hot = t.hot.filter((id) => id !== outId);
  if (m.flags.injured === outId) delete m.flags.injured;
  if (m.flags.hot === outId) delete m.flags.hot;
  t.on[slot] = inId;
  t.bench.splice(b, 1);
  t.off.push(outId);
  t.energy[inId] = entryEnergy(t, inId);
  t.entered = { ...t.entered, [inId]: m.minute };
  markLeft(t, outId, m.minute);
  t.subs++;
  m.events.push({
    minute: Math.max(1, m.minute), side, type: 'sub', weight: 1, playerId: inId,
    text: `Changement pour ${t.name} : ${name(pm, inId)} remplace ${name(pm, outId)}.`,
  });
  return true;
}

/**
 * Avant le coup d'envoi, un remplaçant prend la place d'un titulaire sans compter comme un changement :
 * c'est encore la composition d'équipe. Renvoie false une fois le match commencé.
 */
export function swapBeforeKickoff(m: MatchState, side: 0 | 1, outId: number, inId: number): boolean {
  const t = m.teams[side];
  const slot = t.on.indexOf(outId);
  const b = t.bench.indexOf(inId);
  if (m.minute !== 0 || slot < 0 || b < 0) return false;
  t.on[slot] = inId;
  t.bench[b] = outId;
  delete t.energy[outId];
  t.energy[inId] = entryEnergy(t, inId);
  return true;
}

/**
 * Annule le dernier changement tant que le jeu n'a pas repris (même minute) : le joueur sorti revient à sa place, le
 * remplaçant retourne sur le banc, et le changement n'est plus compté.
 */
export function undoSubstitute(m: MatchState, side: 0 | 1): boolean {
  const t = m.teams[side];
  const u = t.lastSub;
  if (!u || m.finished || u.minute !== m.minute || t.on[u.slot] !== u.inId) return false;
  t.on[u.slot] = u.outId;
  t.bench.splice(Math.min(u.bench, t.bench.length), 0, u.inId);
  t.off = t.off.filter((id) => id !== u.outId);
  if (u.hurt) t.hurt = [...t.hurt, u.outId];
  if (u.hot) t.hot = [...t.hot, u.outId];
  if (u.injured) m.flags.injured = u.outId;
  if (u.hotFlag) m.flags.hot = u.outId;
  const entered = { ...t.entered };
  delete entered[u.inId];
  t.entered = entered;
  const left = { ...t.left };
  delete left[u.outId];
  t.left = left;
  delete t.energy[u.inId];
  t.subs--;
  if (m.events[u.event]?.type === 'sub' && m.events[u.event].playerId === u.inId) m.events.splice(u.event, 1);
  delete t.lastSub;
  return true;
}

/** Le changement qu'on peut encore annuler (le jeu n'a pas repris), ou null. */
export const undoableSub = (m: MatchState, side: 0 | 1): { outId: number; inId: number } | null => {
  const u = m.teams[side].lastSub;
  return u && !m.finished && u.minute === m.minute && m.teams[side].on[u.slot] === u.inId ? { outId: u.outId, inId: u.inId } : null;
};

/** Change la tactique en cours de match. Si la formation change, les 11 joueurs sont replacés. */
export function setTactic(m: MatchState, side: 0 | 1, tactic: Tactic, pm: PlayerMap): void {
  const t = m.teams[side];
  if (tactic.formation !== t.tactic.formation) {
    const eleven = t.on.map((id) => pm.get(id)!).filter(Boolean);
    t.on = autoLineup(eleven, tactic.formation);
  }
  t.tactic = { ...tactic };
  t.baseMentality = tactic.mentality;
}

/** Échange deux joueurs de poste sur le terrain. */
export function swapSlots(m: MatchState, side: 0 | 1, i: number, j: number): void {
  const on = m.teams[side].on;
  [on[i], on[j]] = [on[j], on[i]];
}

/**
 * L'entraîneur pose le joueur de la place `i` sur une place libre du poste `spot` : la formation change de forme, les
 * autres gardent leur place et leur rôle (voir `moveInTactic`). Renvoie la raison du refus, ou null si c'est fait.
 */
export function moveOnPitch(m: MatchState, side: 0 | 1, i: number, spot: Spot, rank?: number): string | null {
  const t = m.teams[side];
  if (m.finished || t.sentOff.includes(t.on[i])) return 'Ce joueur ne peut plus bouger';
  const r = moveInTactic(t.tactic, t.on, i, spot, rank);
  if (typeof r === 'string') return r;
  t.tactic = r.tactic;
  t.on = r.on;
  return null;
}

/** L'ordinateur dirige son équipe : il attaque s'il est mené et remplace les joueurs épuisés. */
export function aiThink(m: MatchState, side: 0 | 1, pm: PlayerMap): void {
  const t = m.teams[side];
  const o = m.teams[side === 0 ? 1 : 0];
  const min = m.minute;
  const diff = t.goals - o.goals;

  if (min >= 65 && diff < 0) t.tactic.mentality = 'offensif';
  else if (min >= 75 && diff > 0) t.tactic.mentality = 'defensif';
  else t.tactic.mentality = t.baseMentality;
  autoSub(m, side, pm);
}

/**
 * Les changements faits sans l'entraîneur (l'ordinateur, ou l'adjoint à qui on les a délégués) : à heures fixes,
 * le joueur de champ le plus fatigué sort si un remplaçant ferait mieux que lui à son poste.
 */
export function autoSub(m: MatchState, side: 0 | 1, pm: PlayerMap): void {
  const t = m.teams[side];
  const min = m.minute;
  if ((min === 60 || min === 68 || min === 76 || min === 95 || min === 106) && t.subs < maxSubs(m)) {
    let worst = -1;
    for (let i = 1; i < t.on.length; i++) {
      if (t.sentOff.includes(t.on[i])) continue;
      if (worst < 0 || t.energy[t.on[i]] < t.energy[t.on[worst]]) worst = i;
    }
    if (worst < 0) return;
    const cur = pm.get(t.on[worst])!;
    const curLevel = levelIn(cur, t.tactic.formation, worst) - tired(t.energy[cur.id]);
    // Un remplaçant entre avec sa fraîcheur du jour : entamé, il vaut moins que sa note.
    const entering = (p: Player): number => levelIn(p, t.tactic.formation, worst) - tired(entryEnergy(t, p.id));
    let best: Player | undefined;
    for (const id of t.bench) {
      const p = pm.get(id);
      if (!p || p.pos === 'G') continue;
      if (!best || entering(p) > entering(best)) best = p;
    }
    if (best && entering(best) > curLevel + 1) substitute(m, side, cur.id, best.id, pm);
  }
}

/**
 * Séance de tirs au but : cinq tirs chacun, puis la mort subite.
 * Le sang-froid des tireurs (note mentale) pèse face au niveau du gardien adverse.
 */
export function shootout(m: MatchState, pm: PlayerMap): void {
  const chance = (side: 0 | 1): number => {
    const t = m.teams[side];
    const takers = t.on.slice(1).map((id) => pm.get(id)?.men ?? 50);
    const calm = takers.reduce((s, x) => s + x, 0) / Math.max(1, takers.length);
    const keeper = powers(m, side === 0 ? 1 : 0, pm).gk;
    return Math.max(0.6, Math.min(0.92, 0.75 + (calm - keeper) * 0.003 + m.calm[side]));
  };
  const p: [number, number] = [chance(0), chance(1)];
  const score: [number, number] = [0, 0];
  for (let i = 0; i < 5; i++) {
    for (const side of [0, 1] as const) if (rnd(m.rng) < p[side]) score[side]++;
  }
  for (let i = 0; i < 40 && score[0] === score[1]; i++) {
    for (const side of [0, 1] as const) if (rnd(m.rng) < p[side]) score[side]++;
  }
  if (score[0] === score[1]) score[0]++;
  m.pens = score;
  const winner = score[0] > score[1] ? 0 : 1;
  m.events.push({ minute: m.minute, side: -1, type: 'info', weight: 1, text: 'Égalité : place à la séance de tirs au but !' });
  m.events.push({
    minute: m.minute, side: winner, type: 'info', weight: 1,
    text: `Tirs au but : ${score[0]} à ${score[1]}. ${m.teams[winner].name} se qualifie !`,
  });
}

// ---------- Cartons et blessures ----------

/** Par minute et par équipe. Cibles : environ 4 cartons par match, un rouge tous les 8 matchs, une blessure tous les 2 matchs. */
const DISCIPLINE = { yellow: 1.9 / 90, red: 0.0004, injury: 0.27 / 90 };
const STYLE_FOULS: Record<Style, number> = { pressing: 1.25, possession: 0.85, contre: 0.95 };
const INJURY_LENGTH = [1, 2, 3, 4, 6];
const INJURY_ODDS = [40, 30, 18, 8, 4];

/** Le meilleur remplaçant de champ pour un poste donné. */
function bestBench(t: MatchTeam, slot: Pos, pm: PlayerMap): Player | undefined {
  let best: Player | undefined;
  for (const id of t.bench) {
    const p = pm.get(id);
    if (!p || (p.pos === 'G') !== (slot === 'G')) continue;
    if (!best || levelAt(p, slot) > levelAt(best, slot)) best = p;
  }
  return best;
}

/** Le meilleur remplaçant pour un joueur donné, ou rien s'il n'y a plus de changement possible. */
export function replacementFor(m: MatchState, side: 0 | 1, outId: number, pm: PlayerMap): Player | undefined {
  const t = m.teams[side];
  const i = t.on.indexOf(outId);
  if (i < 0 || t.subs >= maxSubs(m)) return undefined;
  return bestBench(t, slotsOf(t.tactic.formation)[i], pm);
}

function sendOff(m: MatchState, side: 0 | 1, id: number, straight: boolean, pm: PlayerMap): void {
  const t = m.teams[side];
  t.sentOff.push(id);
  markLeft(t, id, m.minute);
  t.hurt = t.hurt.filter((x) => x !== id);
  m.reds.push({ playerId: id, straight });
  m.events.push({
    minute: m.minute, side, type: 'red', weight: 2, playerId: id,
    text: straight ? `Carton rouge direct pour ${name(pm, id)} ! ${t.name} à 10.` : `Second carton jaune pour ${name(pm, id)} : expulsé !`,
  });
  const other = m.teams[side === 0 ? 1 : 0];
  if (t.ai && !other.ai) m.flags.oppRed = true;
}

function incidents(m: MatchState, pm: PlayerMap): void {
  for (const side of [0, 1] as const) {
    const t = m.teams[side];
    const slots = slotsOf(t.tactic.formation);
    const live = t.on.map((id, i) => ({ id, i })).filter((x) => !t.sentOff.includes(x.id));
    if (live.length === 0) continue;

    // Cartons : un jaune de temps en temps, un rouge direct plus rarement.
    // Le caractère des joueurs sur le terrain : une tête brûlée fait monter le nombre de cartons, un professionnel le baisse.
    const temper = live.reduce((sum, x) => sum + cardFactor({ id: x.id }), 0) / live.length;
    const fouls =
      STYLE_FOULS[t.tactic.style] * (t.tactic.mentality === 'offensif' ? 1.05 : 1) * pressFouls(ordersOf(t.tactic)) * (captainOf(t, pm) !== undefined ? 0.95 : 1) * temper;
    if (rnd(m.rng2) < DISCIPLINE.yellow * fouls) {
      // Un joueur averti se calme et risque moins un second carton… sauf s'il est sur les nerfs.
      const caution = (id: number): number => (t.hot.includes(id) ? 8 : t.yellowed.includes(id) ? 0.35 : 1) * cardFactor({ id });
      const w = live.map((x) => (slots[x.i] === 'G' ? 0.2 : slots[x.i] === 'D' ? 3 : slots[x.i] === 'M' ? 2.5 : 1) * caution(x.id));
      const { id, i } = live[weighted(m.rng2, w)];
      if (t.yellowed.includes(id)) {
        sendOff(m, side, id, false, pm);
      } else {
        t.yellowed.push(id);
        m.events.push({ minute: m.minute, side, type: 'yellow', weight: 1, playerId: id, text: `Carton jaune pour ${name(pm, id)}.` });
        // Un défenseur ou un milieu averti tôt peut s'énerver : l'entraîneur décidera s'il le garde.
        if (!t.ai && m.minute < 60 && (slots[i] === 'D' || slots[i] === 'M') && rnd(m.rng2) < 0.5) m.flags.hot = id;
      }
    } else if (rnd(m.rng2) < DISCIPLINE.red) {
      const w = live.map((x) => (slots[x.i] === 'D' ? 3 : slots[x.i] === 'M' ? 2 : slots[x.i] === 'A' ? 1 : 0.2));
      sendOff(m, side, live[weighted(m.rng2, w)].id, true, pm);
    }

    // Blessures : plus probables pour un joueur fatigué, moins fréquentes avec un bon kiné, plus courtes avec un bon médecin.
    const injuryRoll = rnd(m.rng2);
    const injuryBase = DISCIPLINE.injury * (t.care?.risk ?? 1);
    if (injuryRoll >= injuryBase * (t.medical?.risk ?? 1)) {
      // Sans le kiné, ce joueur se blessait : on retient son nom pour le bilan du staff.
      if (injuryRoll < injuryBase) {
        const cands = live.filter((x) => !t.hurt.includes(x.id));
        if (cands.length > 0) m.spared.push(cands[weighted(m.rng2, cands.map((x) => (x.i === 0 ? 0.3 : 1.5 - (t.energy[x.id] ?? 100) / 100) * frailty({ id: x.id })))].id);
      }
    } else {
      const cands = live.filter((x) => !t.hurt.includes(x.id));
      if (cands.length === 0) continue;
      // Un joueur fragile se blesse plus souvent qu'un autre (sa robustesse, une note cachée : voir character.ts).
      const w = cands.map((x) => (x.i === 0 ? 0.3 : 1.5 - (t.energy[x.id] ?? 100) / 100) * frailty({ id: x.id }));
      const { id, i } = cands[weighted(m.rng2, w)];
      const { out, cut } = injuryLength(m, side);
      t.hurt.push(id);
      m.injuries.push(cut ? { playerId: id, out, cut } : { playerId: id, out });
      m.events.push({
        minute: m.minute, side, type: 'injury', weight: 1, playerId: id,
        text: `${name(pm, id)} se blesse : ${plural(out, 'match')} d'absence.`,
      });
      if (t.ai) {
        const sub = bestBench(t, slots[i], pm);
        if (sub && t.subs < maxSubs(m)) substitute(m, side, id, sub.id, pm);
      } else {
        m.flags.injured = id;
      }
    }
  }
}

/**
 * La durée d'absence d'un joueur blessé, en matchs : plus courte avec un bon médecin chef et un bon centre médical.
 * `cut` dit si le médecin chef a vraiment fait gagner un match.
 */
export function injuryLength(m: MatchState, side: 0 | 1): { out: number; cut: boolean } {
  const t = m.teams[side];
  const length = INJURY_LENGTH[weighted(m.rng2, INJURY_ODDS)];
  // Le médecin chef : une chance (une certitude, s'il est bon) de gagner un match sur la durée de l'absence.
  const chance = t.medical?.shorter ?? 0;
  const shorter = chance >= 1 || (chance > 0 && rnd(m.rng2) < chance) ? 1 : 0;
  const without = Math.max(1, length - (t.care?.cut ?? 0));
  const out = Math.max(1, length - shorter - (t.care?.cut ?? 0));
  return { out, cut: out < without };
}

/**
 * Le style que prend l'ordinateur quand il change de plan en cours de match (une fois sur trois environ, entre la 30e et
 * la 60e minute) : devant au score, il recule et joue la contre-attaque ; mené ou à égalité, il presse pour aller
 * chercher le match. Ce n'est pas pour contrer le style du joueur : aucun style n'en bat un autre.
 */
export function switchStyleOf(m: MatchState, side: 0 | 1): Style {
  return m.teams[side].goals > m.teams[side === 0 ? 1 : 0].goals ? 'contre' : 'pressing';
}

/** Un joueur blessé reste sur le terrain malgré tout : son absence s'allonge. */
export function playThroughInjury(m: MatchState, playerId: number): void {
  const inj = m.injuries.find((x) => x.playerId === playerId);
  if (inj) inj.out += 2;
}

/** Fait avancer le match d'une minute et renvoie ce qui s'est passé. */
export function stepMinute(m: MatchState, pm: PlayerMap): MatchEvent[] {
  if (m.finished) return [];
  const before = m.events.length;
  // Un penalty resté sans décision (match passé en accéléré) est tiré par le meilleur tireur.
  if (m.pendingPenalty !== null) takePenalty(m, pm);
  m.minute++;
  const min = m.minute;

  if (min === 1) {
    m.events.push({ minute: 1, side: -1, type: 'kickoff', weight: 1, text: "Coup d'envoi !" });
  }
  for (const side of [0, 1] as const) {
    if (m.teams[side].ai) aiThink(m, side, pm);
    else if (m.teams[side].autoSubs) autoSub(m, side, pm);
  }
  // Décision prévue : l'adversaire change de plan selon le score (voir `switchStyleOf`).
  if (m.plan.oppswitch === min) {
    const human = m.teams.findIndex((t) => !t.ai);
    const side = human === 0 ? 1 : 0;
    const ai = m.teams[side];
    const style = switchStyleOf(m, side);
    if (human >= 0 && ai.ai && ai.tactic.style !== style) {
      ai.tactic.style = style;
      info(m, side, `${ai.name} change de plan et passe en ${STYLE_LABEL[style]} !`);
    } else {
      m.plan.oppswitch = 0;
    }
  }

  const P = [powers(m, 0, pm), powers(m, 1, pm)];
  const share = shareOf(P[0], P[1]);
  m.poss += share;

  for (const side of [0, 1] as const) {
    const other = side === 0 ? 1 : 0;
    const sh = side === 0 ? share : 1 - share;
    const ratio = attackRatio(m, side, P[side], P[other], sh);
    const pShot = TUNE.shotRate * 2 * sh * Math.pow(ratio, TUNE.shotExp);
    if (rnd(m.rng) < pShot) {
      const ev = shot(m, side, ratio, P[other].gk, pm);
      if (ev) m.events.push(ev);
    }
  }
  incidents(m, pm);

  for (const t of m.teams) {
    for (let i = 0; i < t.on.length; i++) {
      const p = pm.get(t.on[i]);
      if (!p) continue;
      const d = TUNE.drain * (1.3 - p.phy / 160) * (i === 0 ? 0.25 : 1) * (t.drain ?? 1) * pressDrain(ordersOf(t.tactic));
      t.energy[p.id] = Math.max(0, (t.energy[p.id] ?? 100) - d);
    }
  }

  if (min === 45) {
    m.events.push({ minute: 45, side: -1, type: 'half', weight: 1, text: 'Mi-temps.' });
  }
  if (min === 105 && m.aet) {
    m.events.push({ minute: 105, side: -1, type: 'info', weight: 1, text: 'Mi-temps de la prolongation : on change de côté.' });
  }
  if (min >= m.end) {
    const level = m.teams[0].goals === m.teams[1].goals;
    if (m.cup && level && !m.aet) {
      // Égalité en coupe : 30 minutes de plus. Les consignes données « jusqu'à la fin du match » valent aussi pour elles.
      m.aet = true;
      m.end = EXTRA_END;
      for (const t of m.teams) for (const b of t.boosts) if (b.until >= FULL_TIME) b.until = EXTRA_END;
      m.events.push({ minute: min, side: -1, type: 'half', weight: 2, text: 'Fin du temps réglementaire, toujours à égalité : prolongation de 30 minutes !' });
    } else {
      m.finished = true;
      m.events.push({ minute: min, side: -1, type: 'full', weight: 1, text: m.aet ? 'Fin de la prolongation !' : 'Coup de sifflet final !' });
      if (m.cup && level) shootout(m, pm);
    }
  }
  return m.events.slice(before);
}

/**
 * Les notes du match, de 3 à 10 par demi-point : 6 de base, puis le résultat, les buts et passes décisives,
 * les buts encaissés (gardien, défenseurs), les arrêts du gardien, le jeu au milieu, les cartons, et un peu de forme.
 * Un joueur entré en cours de match a une note plus proche de 6. L'homme du match a la meilleure note.
 */
export function rateMatch(m: MatchState, pm: PlayerMap): { ratings: { playerId: number; rating: number }[]; motm: number | null } {
  const ratings: { playerId: number; rating: number; goals: number; won: boolean }[] = [];
  for (const side of [0, 1] as const) {
    const t = m.teams[side];
    const o = m.teams[side === 0 ? 1 : 0];
    const slots = slotsOf(t.tactic.formation);
    const cameOn = new Set(m.events.filter((e) => e.type === 'sub' && e.side === side).map((e) => e.playerId));
    const diff = t.goals - o.goals;
    for (const id of [...t.on, ...t.off]) {
      const p = pm.get(id);
      if (!p) continue;
      const i = t.on.indexOf(id);
      const pos = i >= 0 ? slots[i] : p.pos;
      const goals = m.events.filter((e) => e.type === 'goal' && e.side === side && e.playerId === id).length;
      const assists = m.events.filter((e) => e.type === 'goal' && e.side === side && e.assistId === id).length;
      let r = 6 + (diff > 0 ? 0.4 : diff < 0 ? -0.4 : 0) + goals + 0.6 * assists;
      const conceded = o.goals;
      if (pos === 'G') {
        r += conceded === 0 ? 0.5 : -0.4 * (conceded - 1);
        r += Math.min(0.7, 0.1 * Math.max(0, o.onTarget - o.goals));
      } else if (pos === 'D') {
        r += conceded === 0 ? 0.8 : -0.3 * (conceded - 1);
      } else if (pos === 'M') {
        r += Math.max(-0.4, Math.min(0.4, 0.05 * (t.shots - o.shots)));
      } else if (goals === 0) {
        r -= 0.3;
      }
      if (m.events.some((e) => e.type === 'yellow' && e.playerId === id)) r -= 0.3;
      if (t.sentOff.includes(id)) r -= 1.5;
      r += rnd(makeRng(hashSeed(m.seed, id, 77))) - 0.5;
      if (cameOn.has(id)) r = 6 + (r - 6) * 0.6;
      ratings.push({ playerId: id, rating: Math.max(3, Math.min(10, Math.round(r * 2) / 2)), goals, won: diff > 0 });
    }
  }
  const best = [...ratings].sort((a, b) => b.rating - a.rating || b.goals - a.goals || Number(b.won) - Number(a.won))[0];
  return { ratings: ratings.map(({ playerId, rating }) => ({ playerId, rating })), motm: best?.playerId ?? null };
}

/** La charge du match pour chacun : son temps de jeu, son physique, son poste, le pressing demandé et l'ostéopathe. */
function loadsOf(m: MatchState, pm?: PlayerMap): { playerId: number; load: number }[] {
  const out: { playerId: number; load: number }[] = [];
  for (const t of m.teams) {
    const drain = (t.drain ?? 1) * pressDrain(ordersOf(t.tactic));
    for (const id of [...t.on, ...t.off]) {
      const minutes = Math.max(0, (t.left?.[id] ?? m.minute) - (t.entered?.[id] ?? 0));
      const p = pm?.get(id);
      const load = matchLoad(minutes, p?.phy ?? 70, p ? p.pos === 'G' : id === t.on[0], drain);
      out.push({ playerId: id, load: Math.round(load * 1000) / 1000 });
    }
  }
  return out;
}

export function resultOf(m: MatchState, pm?: PlayerMap): MatchResult {
  const [h, a] = m.teams;
  const rated = pm ? rateMatch(m, pm) : null;
  return {
    hg: h.goals,
    ag: a.goals,
    scorers: m.events
      .filter((e) => e.type === 'goal' && e.playerId !== undefined && e.side !== -1)
      .map((e) => ({ playerId: e.playerId!, minute: e.minute, side: e.side as 0 | 1 })),
    played: [...h.on, ...h.off, ...a.on, ...a.off],
    load: loadsOf(m, pm),
    shots: [h.shots, a.shots],
    onTarget: [h.onTarget, a.onTarget],
    possession: m.minute > 0 ? m.poss / m.minute : 0.5,
    pens: m.pens,
    aet: m.aet,
    ratings: rated?.ratings,
    motm: rated?.motm,
    xg: [xgOf(m.events, 0), xgOf(m.events, 1)],
    lines: playerLines(m.events, [h.on[0], a.on[0]]),
    yellows: m.events
      .filter((e) => e.type === 'yellow' && !m.reds.some((r) => r.playerId === e.playerId))
      .map((e) => e.playerId!),
    reds: [...m.reds],
    injuries: [...m.injuries],
    spared: [...m.spared],
    big: [!!h.big, !!a.big],
  };
}

/** Joue le match jusqu'au bout, sans affichage. */
export function simulate(m: MatchState, pm: PlayerMap): MatchResult {
  while (!m.finished) stepMinute(m, pm);
  return resultOf(m, pm);
}
