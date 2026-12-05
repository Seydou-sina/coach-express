// L'entraînement en séances : le programme de la semaine. Trois créneaux, chacun rempli d'une séance (finition, passes,
// défense, physique, préparation de l'adversaire, coups de pied arrêtés, repos…). Le programme reste en place d'une
// journée à l'autre : on le règle quand on veut, rien n'est à refaire sinon.
//
// Une séance fait trois choses, au plus :
// - sa charge : la somme des trois fait l'intensité de la semaine (plus de progrès, mais plus de blessures et de fatigue) ;
// - ses notes détaillées : elle spécialise les joueurs qui la suivent. La note travaillée monte, les autres notes de la
//   même famille se tassent d'autant : le total ne change pas (la famille reste la moyenne de ses notes détaillées, voir
//   attributes.ts), seul le relief change, au plus de 6 points dans un sens ou dans l'autre. Et les points de
//   progression vont un peu plus souvent à la famille travaillée ;
// - sa préparation : un petit plus au prochain match (contre le style de l'adversaire, sur les coups de pied arrêtés).
//
// Par défaut, trois séances de jeu collectif : l'entraînement d'avant les séances, au point près.

import { familiesOf, FAMILY_OF, type DetailKey } from './attributes';
import { growthFactor } from './character';
import { BEATS } from './ratings';
import type { Game, Player, StatKey } from './types';
import { trainingBoost } from './values';

export type SessionKey =
  | 'collectif' | 'finition' | 'passes' | 'technique' | 'defense' | 'physique' | 'puissance' | 'mental' | 'gardiens'
  | 'adversaire' | 'arretes' | 'repos';

export interface Session {
  label: string;
  /** Ce qu'elle fait, en une phrase. */
  text: string;
  /** Sa charge : de 0 (repos) à 2 (physique). Trois séances de jeu collectif font 3, la charge normale. */
  load: number;
  /** Qui la suit : les joueurs de champ, les gardiens, ou tout le monde. */
  who: 'field' | 'keepers' | 'all';
  /** Les notes détaillées travaillées (les autres notes de leur famille se tassent d'autant). */
  details?: DetailKey[];
  /** La préparation du prochain match. */
  prep?: 'adversaire' | 'arretes';
}

export const SESSIONS: Record<SessionKey, Session> = {
  collectif: { label: 'Jeu collectif', text: 'Un peu de tout : la progression habituelle, sans spécialiser personne.', load: 1, who: 'all' },
  finition: { label: 'Finition', text: "La finition et le jeu de tête montent ; la passe, le dribble et le centre se tassent un peu.", load: 1, who: 'field', details: ['fin', 'tet'] },
  passes: { label: 'Passes et vision', text: 'La passe et la vision montent ; les autres notes d’attaque et de mental se tassent un peu.', load: 1, who: 'field', details: ['pas', 'vis'] },
  technique: { label: 'Dribble et centres', text: 'Le dribble et le centre montent ; la finition, la passe et la tête se tassent un peu.', load: 1, who: 'field', details: ['dri', 'cen'] },
  defense: { label: 'Tacle et marquage', text: 'Le tacle et le marquage montent ; le placement se tasse un peu.', load: 1, who: 'field', details: ['tac', 'mar'] },
  physique: { label: 'Vitesse et endurance', text: 'La vitesse et l’endurance montent ; la force se tasse un peu. Une séance chargée.', load: 2, who: 'all', details: ['vit', 'end'] },
  puissance: { label: 'Force et duels', text: 'La force et le jeu de tête montent ; le reste du physique et de l’attaque se tasse un peu. Une séance chargée.', load: 2, who: 'field', details: ['for', 'tet'] },
  mental: { label: 'Sang-froid et activité', text: 'Le sang-froid et l’activité montent ; la vision se tasse un peu. Une séance légère.', load: 0.5, who: 'all', details: ['sfr', 'act'] },
  gardiens: { label: 'Gardiens', text: 'Les gardiens travaillent réflexes et sorties ; leur jeu au pied se tasse un peu. Une séance légère.', load: 0.5, who: 'keepers', details: ['ref', 'sor'] },
  adversaire: { label: "Préparer l'adversaire", text: 'Vidéo et mise en place : +2 % au prochain match, +4 % si son style domine le tien.', load: 1, who: 'all', prep: 'adversaire' },
  arretes: { label: 'Coups de pied arrêtés', text: 'Corners et coups francs répétés : des centres plus précis au prochain match. Une séance légère.', load: 0.5, who: 'all', prep: 'arretes' },
  repos: { label: 'Repos', text: 'Pas d’entraînement : la fraîcheur revient mieux, mais la progression ralentit.', load: 0, who: 'all' },
};
export const SESSION_KEYS = Object.keys(SESSIONS) as SessionKey[];

/** Trois créneaux par semaine. */
export const SLOTS = 3;
export const DEFAULT_PROGRAM: SessionKey[] = ['collectif', 'collectif', 'collectif'];
/** Les intensités d'avant les séances, retrouvées dans le programme d'une vieille sauvegarde. */
const OLD_PROGRAM: Record<'leger' | 'intense', SessionKey[]> = {
  leger: ['collectif', 'collectif', 'repos'],
  intense: ['collectif', 'collectif', 'physique'],
};

/** Le programme de la semaine (une vieille sauvegarde : son intensité d'avant, traduite en séances). */
export function programOf(g: Game): SessionKey[] {
  const p = g.program;
  if (p && p.length === SLOTS && p.every((k) => SESSIONS[k])) return p;
  return g.intensity ? OLD_PROGRAM[g.intensity] : DEFAULT_PROGRAM;
}

/** Met une séance dans un créneau. */
export function setSession(g: Game, slot: number, key: SessionKey): boolean {
  if (!SESSIONS[key] || slot < 0 || slot >= SLOTS || !Number.isInteger(slot)) return false;
  const next = [...programOf(g)];
  next[slot] = key;
  g.program = next;
  delete g.intensity;
  return true;
}

// ---------- La charge de la semaine ----------

/** Ce que change la charge : la part d'entraînement de la jauge, les blessures, la fatigue en match, la récupération. */
export interface LoadFactors {
  gauge: number;
  risk: number;
  drain: number;
  rest: number;
}

/** Les repères : 2 était l'ancien « léger », 3 le « normal », 4 l'« intense ». Entre deux, on passe en ligne droite. */
const LOAD_POINTS: [number, LoadFactors][] = [
  [0, { gauge: 0.5, risk: 0.75, drain: 0.94, rest: 1.2 }],
  [2, { gauge: 0.75, risk: 0.85, drain: 0.96, rest: 1.12 }],
  [3, { gauge: 1, risk: 1, drain: 1, rest: 1 }],
  [4, { gauge: 1.3, risk: 1.3, drain: 1.07, rest: 0.88 }],
  [6, { gauge: 1.55, risk: 1.7, drain: 1.13, rest: 0.76 }],
];
export const MAX_LOAD = 6;

export const loadOf = (g: Game): number => programOf(g).reduce((s, k) => s + SESSIONS[k].load, 0);

export function factorsAt(load: number): LoadFactors {
  const x = Math.max(0, Math.min(MAX_LOAD, load));
  for (let i = 1; i < LOAD_POINTS.length; i++) {
    const [x1, b] = LOAD_POINTS[i];
    if (x > x1) continue;
    const [x0, a] = LOAD_POINTS[i - 1];
    const t = (x - x0) / (x1 - x0);
    const mixed = (k: keyof LoadFactors) => Math.round((a[k] + (b[k] - a[k]) * t) * 1000) / 1000;
    return { gauge: mixed('gauge'), risk: mixed('risk'), drain: mixed('drain'), rest: mixed('rest') };
  }
  return LOAD_POINTS[LOAD_POINTS.length - 1][1];
}
export const loadFactors = (g: Game): LoadFactors => factorsAt(loadOf(g));

/** Le mot de la charge. */
export function loadWord(load: number): string {
  if (load < 1.5) return 'Très légère';
  if (load < 2.5) return 'Légère';
  if (load < 3.5) return 'Normale';
  if (load < 4.5) return 'Intense';
  return 'Très intense';
}

// ---------- Les notes détaillées ----------

/** Écart le plus grand qu'une note peut prendre à l'entraînement, dans un sens ou dans l'autre. */
export const DRILL_CAP = 6;
/** Ce qu'une séance déplace par journée, selon l'âge : un jeune apprend vite, un ancien a ses habitudes. */
export function learnRate(p: Pick<Player, 'age'>): number {
  return p.age <= 21 ? 0.3 : p.age <= 25 ? 0.2 : p.age <= 29 ? 0.12 : 0.06;
}

const follows = (s: Session, p: Pick<Player, 'pos'>): boolean => s.who === 'all' || (s.who === 'keepers') === (p.pos === 'G');

/**
 * Une séance suivie par ce joueur : chaque note travaillée monte de `amount`, et les autres notes de sa famille se
 * tassent d'autant au total (rien ne se perd, rien ne se crée). Rien ne bouge au-delà de ±DRILL_CAP. Les comptes se font
 * en centièmes entiers, pour que la somme de la famille reste exactement nulle, séance après séance.
 */
export function learn(p: Player, keys: readonly DetailKey[], amount: number): void {
  const fams = familiesOf(p);
  const byFamily = new Map<StatKey, DetailKey[]>();
  for (const k of keys) {
    const fam = FAMILY_OF[k];
    // Une note qui n'est pas de son métier (le tacle d'un gardien) ne se travaille pas.
    if (!fams[fam].includes(k)) continue;
    byFamily.set(fam, [...(byFamily.get(fam) ?? []), k]);
  }
  const cap = DRILL_CAP * 100;
  for (const [fam, up] of byFamily) {
    const down = fams[fam].filter((k) => !up.includes(k));
    if (down.length === 0) continue;
    const d = (p.drill ??= {});
    const at = (k: DetailKey): number => Math.round((d[k] ?? 0) * 100);
    // Ce que chaque note travaillée peut encore gagner, et ce que les autres peuvent encore céder, toutes ensemble.
    let gain = Math.round(amount * 100);
    for (const k of up) gain = Math.min(gain, cap - at(k));
    const room = down.reduce((sum, k) => sum + cap + at(k), 0);
    gain = Math.min(gain, Math.floor(room / up.length));
    if (gain <= 0) continue;
    for (const k of up) d[k] = (at(k) + gain) / 100;
    // Les autres cèdent à parts égales, en commençant par celles qui ont le moins de marge : une note déjà au plancher
    // donne ce qu'il lui reste, les suivantes le complètent.
    let left = gain * up.length;
    const order = [...down].sort((a, b) => at(a) - at(b));
    order.forEach((k, i) => {
      const take = Math.min(cap + at(k), Math.ceil(left / (order.length - i)));
      d[k] = (at(k) - take) / 100;
      left -= take;
    });
  }
}

/** Après une journée de championnat : chaque joueur disponible suit les séances de la semaine qui le concernent. */
export function drillAfterRound(g: Game, squad: Player[]): void {
  const program = programOf(g);
  if (program.every((k) => !SESSIONS[k].details)) return;
  const boost = trainingBoost(g);
  for (const p of squad) {
    // Blessé : il ne s'entraîne pas.
    if (p.out) continue;
    const rate = learnRate(p) * boost * growthFactor(p);
    for (const k of program) {
      const s = SESSIONS[k];
      if (s.details && follows(s, p)) learn(p, s.details, rate);
    }
  }
}

/**
 * Les séances de la semaine qui travaillent une famille de notes (« Finition » pour l'attaque…), chacune avec ses
 * créneaux (de 1 à 3) : ce que le terrain d'entraînement montre au-dessus de chaque atelier.
 */
export function sessionsOn(g: Game, family: StatKey): { key: SessionKey; slots: number[] }[] {
  const out: { key: SessionKey; slots: number[] }[] = [];
  programOf(g).forEach((key, i) => {
    if (!SESSIONS[key].details?.some((d) => FAMILY_OF[d] === family)) return;
    const seen = out.find((x) => x.key === key);
    if (seen) seen.slots.push(i + 1);
    else out.push({ key, slots: [i + 1] });
  });
  return out;
}

/**
 * Le penchant du programme pour chaque famille : les points de progression d'un joueur vont un peu plus souvent à une
 * famille qu'il travaille (+40 % par séance). 1 partout sans séance spécialisée.
 */
export function familyTilt(g: Game, p: Pick<Player, 'pos'>): Record<StatKey, number> {
  const out: Record<StatKey, number> = { att: 1, def: 1, phy: 1, men: 1 };
  const fams = familiesOf(p);
  for (const k of programOf(g)) {
    const s = SESSIONS[k];
    if (!s.details || !follows(s, p)) continue;
    const touched = new Set(s.details.filter((d) => fams[FAMILY_OF[d]].includes(d)).map((d) => FAMILY_OF[d]));
    for (const fam of touched) out[fam] += 0.4;
  }
  return out;
}

// ---------- La préparation du prochain match ----------

/** Le plus d'une préparation de l'adversaire, et quand son style domine le tien. */
export const PREP_BOOST = 1.02;
export const PREP_BOOST_COUNTER = 1.04;
/** Les centres sur coup de pied arrêté répétés : leur imprécision, multipliée d'autant (noyau spatial). */
export const SET_PIECE_SPREAD = 0.75;
/** Dans le moteur par temps forts : les chances de but sur corner et coup franc. */
export const SET_PIECE_GOAL = 1.15;

/** Ce que le programme prépare pour un match contre ce club : le plus (1 = rien) et les coups de pied arrêtés. */
export function prepFor(g: Game, oppId: number): { boost: number; counter: boolean; setPieces: boolean } {
  const program = programOf(g);
  const setPieces = program.includes('arretes');
  if (!program.includes('adversaire') || g.userClubId < 0 || !g.clubs[oppId]) return { boost: 1, counter: false, setPieces };
  const counter = BEATS[g.clubs[oppId].tactic.style] === g.clubs[g.userClubId].tactic.style;
  return { boost: counter ? PREP_BOOST_COUNTER : PREP_BOOST, counter, setPieces };
}
