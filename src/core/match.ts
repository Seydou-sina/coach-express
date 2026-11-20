// Moteur de match « par temps forts ».
// Le match avance minute par minute. À chaque minute, chaque équipe peut se créer une occasion
// selon son contrôle du jeu et son attaque face à la défense adverse.
// Aucun accès au navigateur ni à la sauvegarde : on peut le tester et le rejouer à l'identique.

import { hashSeed, makeRng, rint, rnd, weighted, type Rng } from './rng';
import { autoLineup, BEATS, FORMATIONS, levelAt, slotsOf } from './ratings';
import type { Mentality, Player, Pos, Tactic } from './types';

export type PlayerMap = Map<number, Player>;

/** Réglages du moteur, ajustés avec l'outil d'équilibrage (npm run balance). */
export const TUNE = {
  /** Probabilité de tir par minute et par équipe, à forces égales. */
  shotRate: 0.132,
  /** Poids du contrôle du jeu dans le partage des occasions. */
  ctlExp: 2.0,
  /** Poids du rapport attaque/défense dans le nombre de tirs. */
  shotExp: 0.9,
  /** Poids du rapport attaque/défense dans la qualité des tirs. */
  goalExp: 1.3,
  /** Avantage à domicile sur l'attaque et le contrôle. */
  home: 1.055,
  /** Bonus du style qui bat celui de l'adversaire. */
  styleBonus: 1.06,
  /** Types de tir : lointain, occasion, grosse occasion, penalty. */
  shotMix: [50, 35, 13, 2],
  shotGoal: [0.026, 0.094, 0.28, 0.76],
  /** Énergie perdue par minute pour un joueur moyen. */
  drain: 0.6,
  /** Points de niveau perdus par un joueur à bout de forces. */
  fatigue: 16,
  /**
   * Échelle des niveaux : un écart de niveau pèse autant en Division 4 qu'en Division 1.
   * 55 points d'écart multiplient la force par e (environ 2,7).
   */
  scale: 55,
};

const MENTALITY_MOD: Record<Mentality, { att: number; def: number }> = {
  defensif: { att: 0.89, def: 1.1 },
  equilibre: { att: 1, def: 1 },
  offensif: { att: 1.1, def: 0.9 },
};

export const MAX_SUBS = 5;

export interface TeamInit {
  clubId: number;
  name: string;
  ai: boolean;
  tactic: Tactic;
  on: number[];
  bench: number[];
  /** Vitesse de fatigue (1 = normale). Un kiné la fait baisser. */
  drain?: number;
}

export interface MatchTeam extends TeamInit {
  baseMentality: Mentality;
  /** Joueurs sortis : ils ne peuvent plus rentrer. */
  off: number[];
  /** Énergie de chaque joueur, de 100 (frais) à 0. */
  energy: Record<number, number>;
  boosts: Boost[];
  subs: number;
  goals: number;
  shots: number;
  onTarget: number;
}

export type EventType = 'kickoff' | 'goal' | 'save' | 'miss' | 'post' | 'half' | 'full' | 'sub' | 'info';

/** Type de tir : 0 lointain, 1 occasion, 2 grosse occasion, 3 penalty, 4 coup franc direct. */
export type ShotKind = 0 | 1 | 2 | 3 | 4;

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
}

function toMatchTeam(t: TeamInit): MatchTeam {
  const energy: Record<number, number> = {};
  for (const id of t.on) energy[id] = 100;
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
  };
}

export function createMatch(seed: number, home: TeamInit, away: TeamInit, opts: { cup?: boolean } = {}): MatchState {
  // Le coup franc est tiré au sort à part, pour ne pas changer le déroulement du match lui-même.
  const r = makeRng(hashSeed(seed, 31));
  const windows: [number, number][] = [[14, 40], [52, 64], [72, 84]];
  const [from, to] = windows[rint(r, 0, windows.length - 1)];
  const fkMinute = rnd(r) < 0.65 ? rint(r, from, to) : 0;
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
  };
}

/** Points de niveau perdus à cause de la fatigue. */
export const tired = (e: number): number => TUNE.fatigue * (1 - e / 100);

export interface Powers {
  att: number;
  def: number;
  ctl: number;
  gk: number;
}

/** Forces d'une équipe à cet instant : attaque, défense, contrôle du jeu, gardien. */
export function powers(m: MatchState, side: 0 | 1, pm: PlayerMap): Powers {
  const t = m.teams[side];
  const o = m.teams[side === 0 ? 1 : 0];
  const f = FORMATIONS[t.tactic.formation];
  const slots = slotsOf(t.tactic.formation);
  const sum: Record<Pos, number> = { G: 0, D: 0, M: 0, A: 0 };
  const cnt: Record<Pos, number> = { G: 0, D: 0, M: 0, A: 0 };

  for (let i = 0; i < t.on.length; i++) {
    const p = pm.get(t.on[i]);
    if (!p) continue;
    const s = slots[i];
    sum[s] += levelAt(p, s) - tired(t.energy[p.id] ?? 100);
    cnt[s]++;
  }
  const gk = sum.G / Math.max(1, cnt.G);
  const avgD = sum.D / Math.max(1, cnt.D);
  const avgM = sum.M / Math.max(1, cnt.M);
  const avgA = sum.A / Math.max(1, cnt.A);

  const ment = MENTALITY_MOD[t.tactic.mentality];
  const force = (level: number): number => Math.exp(level / TUNE.scale);
  let att = force(0.7 * avgA + 0.3 * avgM) * f.att * ment.att;
  let def = force(0.55 * avgD + 0.2 * avgM + 0.25 * gk) * f.def * ment.def;
  let ctl = force(0.6 * avgM + 0.2 * avgD + 0.2 * avgA) * f.ctl;

  if (BEATS[t.tactic.style] === o.tactic.style) {
    att *= TUNE.styleBonus;
    ctl *= TUNE.styleBonus;
  }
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
  return { att, def, ctl, gk };
}

const name = (pm: PlayerMap, id: number): string => pm.get(id)?.last ?? '?';

const GOAL_TEXT = [
  'BUT ! {p} conclut une belle action collective{a}.',
  "BUT ! {p} trompe le gardien d'une frappe croisée{a}.",
  'BUT ! {p} surgit au second poteau et marque{a}.',
  'BUT ! {p} ne tremble pas devant le gardien{a}.',
  'BUT ! Tête imparable de {p}{a}.',
];
const FAR_GOAL_TEXT = [
  'BUT ! Quelle frappe de {p}, des 25 mètres, en pleine lucarne !',
  'BUT ! {p} tente sa chance de loin… et ça rentre !',
];
const SAVE_TEXT = [
  "{p} frappe, mais {k} s'interpose.",
  'Belle parade de {k} devant {p}.',
  '{k} capte le ballon sur la tentative de {p}.',
];
const BIG_SAVE_TEXT = [
  'Face-à-face ! {k} sort vainqueur devant {p}.',
  'Arrêt réflexe incroyable de {k} sur la reprise de {p} !',
];
const MISS_TEXT = ['{p} manque le cadre.', 'La frappe de {p} passe au-dessus.', '{p} croise trop sa frappe.'];
const BIG_MISS_TEXT = ["Énorme occasion ! {p} manque l'immanquable.", 'Seul face au but, {p} tire à côté !'];
const POST_TEXT = ['Le poteau repousse la frappe de {p} !', 'La barre transversale sauve le gardien sur le tir de {p} !'];

const fill = (tpl: string[], variant: number, vars: Record<string, string>): string =>
  tpl[variant % tpl.length].replace(/\{(\w)\}/g, (_, k: string) => vars[k] ?? '');

function pickShooter(m: MatchState, t: MatchTeam, pm: PlayerMap, exclude = -1): number {
  const slots = slotsOf(t.tactic.formation);
  const w = t.on.map((id, i) => {
    if (id === exclude) return 0;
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
    id === shooter ? 0 : slots[i] === 'M' ? 3 : slots[i] === 'A' ? 2 : slots[i] === 'D' ? 1 : 0.1,
  );
  return t.on[weighted(m.rng, w)];
}

function shot(m: MatchState, side: 0 | 1, ratio: number, gkLevel: number, pm: PlayerMap, forced?: 0 | 1 | 2 | 3): MatchEvent {
  const kind = forced ?? (weighted(m.rng, TUNE.shotMix) as 0 | 1 | 2 | 3);
  return { ...shotCore(m, side, ratio, gkLevel, pm, kind), kind };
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
  p = Math.max(0.005, Math.min(0.92, p));

  const variant = m.minute * 7 + shooterId;
  const vars: Record<string, string> = { p: name(pm, shooterId), k: name(pm, keeperId) };
  const big = kind >= 2;
  t.shots++;

  if (rnd(m.rng) < p) {
    t.goals++;
    t.onTarget++;
    let assistId: number | undefined;
    let text: string;
    if (kind === 3) {
      text = `BUT ! ${vars.p} transforme le penalty avec sang-froid.`;
    } else if (kind === 0) {
      text = fill(FAR_GOAL_TEXT, variant, vars);
    } else {
      if (rnd(m.rng) < 0.7) {
        assistId = pickAssist(m, t, shooterId);
        vars.a = `, sur une passe de ${name(pm, assistId)}`;
      }
      text = fill(GOAL_TEXT, variant, vars);
    }
    return { minute: m.minute, side, type: 'goal', weight: 2, text, playerId: shooterId, assistId };
  }

  const r = rnd(m.rng);
  if (kind === 3) {
    t.onTarget++;
    return {
      minute: m.minute, side, type: 'save', weight: 2, playerId: shooterId,
      text: `Penalty manqué ! ${vars.k} repousse la tentative de ${vars.p}.`,
    };
  }
  if (r < 0.28) {
    t.onTarget++;
    return {
      minute: m.minute, side, type: 'save', weight: big ? 2 : kind === 1 ? 1 : 0, playerId: shooterId,
      text: fill(big ? BIG_SAVE_TEXT : SAVE_TEXT, variant, vars),
    };
  }
  if (r < 0.33) {
    return {
      minute: m.minute, side, type: 'post', weight: big ? 2 : 1, playerId: shooterId,
      text: fill(POST_TEXT, variant, vars),
    };
  }
  return {
    minute: m.minute, side, type: 'miss', weight: big ? 2 : kind === 1 ? 1 : 0, playerId: shooterId,
    text: fill(big ? BIG_MISS_TEXT : MISS_TEXT, variant, vars),
  };
}

/** Part du jeu contrôlée par l'équipe à domicile à cet instant (entre 0 et 1). */
export function controlShare(m: MatchState, pm: PlayerMap): number {
  const c0 = Math.pow(powers(m, 0, pm).ctl, TUNE.ctlExp);
  const c1 = Math.pow(powers(m, 1, pm).ctl, TUNE.ctlExp);
  return c0 / (c0 + c1);
}

/** Une occasion provoquée, par exemple une contre-attaque après un coup franc raté. */
export function forceShot(m: MatchState, side: 0 | 1, kind: 0 | 1 | 2 | 3, pm: PlayerMap): MatchEvent {
  const other = side === 0 ? 1 : 0;
  const A = powers(m, side, pm);
  const D = powers(m, other, pm);
  const ev = shot(m, side, A.att / D.def, D.gk, pm, kind);
  m.events.push(ev);
  return ev;
}

/** Un coup de pied arrêté : le tireur est choisi par l'entraîneur, la chance de but est donnée. */
export function setPiece(
  m: MatchState,
  side: 0 | 1,
  shooterId: number,
  chance: number,
  o: { kind: ShotKind; assistId?: number; goal: string; saved: string; missed: string },
): MatchEvent {
  const t = m.teams[side];
  const base = { minute: Math.max(1, m.minute), side, weight: 2 as const, playerId: shooterId, kind: o.kind };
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
  if (m.finished || t.subs >= MAX_SUBS || slot < 0 || b < 0) return false;
  t.on[slot] = inId;
  t.bench.splice(b, 1);
  t.off.push(outId);
  t.energy[inId] = 100;
  t.subs++;
  m.events.push({
    minute: Math.max(1, m.minute), side, type: 'sub', weight: 1, playerId: inId,
    text: `Changement pour ${t.name} : ${name(pm, inId)} remplace ${name(pm, outId)}.`,
  });
  return true;
}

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

/** L'ordinateur dirige son équipe : il attaque s'il est mené et remplace les joueurs épuisés. */
function aiThink(m: MatchState, side: 0 | 1, pm: PlayerMap): void {
  const t = m.teams[side];
  const o = m.teams[side === 0 ? 1 : 0];
  const min = m.minute;
  const diff = t.goals - o.goals;

  if (min >= 65 && diff < 0) t.tactic.mentality = 'offensif';
  else if (min >= 75 && diff > 0) t.tactic.mentality = 'defensif';
  else t.tactic.mentality = t.baseMentality;

  if ((min === 60 || min === 68 || min === 76) && t.subs < MAX_SUBS) {
    const slots = slotsOf(t.tactic.formation);
    let worst = -1;
    for (let i = 1; i < t.on.length; i++) {
      if (worst < 0 || t.energy[t.on[i]] < t.energy[t.on[worst]]) worst = i;
    }
    if (worst < 0) return;
    const cur = pm.get(t.on[worst])!;
    const curLevel = levelAt(cur, slots[worst]) - tired(t.energy[cur.id]);
    let best: Player | undefined;
    for (const id of t.bench) {
      const p = pm.get(id);
      if (!p || p.pos === 'G') continue;
      if (!best || levelAt(p, slots[worst]) > levelAt(best, slots[worst])) best = p;
    }
    if (best && levelAt(best, slots[worst]) > curLevel + 1) substitute(m, side, cur.id, best.id, pm);
  }
}

/**
 * Séance de tirs au but : cinq tirs chacun, puis la mort subite.
 * Le sang-froid des tireurs (note mentale) pèse face au niveau du gardien adverse.
 */
function shootout(m: MatchState, pm: PlayerMap): void {
  const chance = (side: 0 | 1): number => {
    const t = m.teams[side];
    const takers = t.on.slice(1).map((id) => pm.get(id)?.men ?? 50);
    const calm = takers.reduce((s, x) => s + x, 0) / Math.max(1, takers.length);
    const keeper = powers(m, side === 0 ? 1 : 0, pm).gk;
    return Math.max(0.6, Math.min(0.88, 0.75 + (calm - keeper) * 0.003));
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
  m.events.push({ minute: 90, side: -1, type: 'info', weight: 1, text: 'Égalité : place à la séance de tirs au but !' });
  m.events.push({
    minute: 90, side: winner, type: 'info', weight: 1,
    text: `Tirs au but : ${score[0]} à ${score[1]}. ${m.teams[winner].name} se qualifie !`,
  });
}

/** Fait avancer le match d'une minute et renvoie ce qui s'est passé. */
export function stepMinute(m: MatchState, pm: PlayerMap): MatchEvent[] {
  if (m.finished) return [];
  const before = m.events.length;
  m.minute++;
  const min = m.minute;

  if (min === 1) {
    m.events.push({ minute: 1, side: -1, type: 'kickoff', weight: 1, text: "Coup d'envoi !" });
  }
  for (const side of [0, 1] as const) {
    if (m.teams[side].ai) aiThink(m, side, pm);
  }

  const P = [powers(m, 0, pm), powers(m, 1, pm)];
  const c0 = Math.pow(P[0].ctl, TUNE.ctlExp);
  const c1 = Math.pow(P[1].ctl, TUNE.ctlExp);
  const share = c0 / (c0 + c1);
  m.poss += share;

  for (const side of [0, 1] as const) {
    const other = side === 0 ? 1 : 0;
    const sh = side === 0 ? share : 1 - share;
    const ratio = P[side].att / P[other].def;
    const pShot = TUNE.shotRate * 2 * sh * Math.pow(ratio, TUNE.shotExp);
    if (rnd(m.rng) < pShot) m.events.push(shot(m, side, ratio, P[other].gk, pm));
  }

  for (const t of m.teams) {
    for (let i = 0; i < t.on.length; i++) {
      const p = pm.get(t.on[i]);
      if (!p) continue;
      const d = TUNE.drain * (1.3 - p.phy / 160) * (i === 0 ? 0.25 : 1) * (t.drain ?? 1);
      t.energy[p.id] = Math.max(0, (t.energy[p.id] ?? 100) - d);
    }
  }

  if (min === 45) {
    m.events.push({ minute: 45, side: -1, type: 'half', weight: 1, text: 'Mi-temps.' });
  }
  if (min >= 90) {
    m.finished = true;
    m.events.push({ minute: 90, side: -1, type: 'full', weight: 1, text: 'Coup de sifflet final !' });
    if (m.cup && m.teams[0].goals === m.teams[1].goals) shootout(m, pm);
  }
  return m.events.slice(before);
}

export function resultOf(m: MatchState): MatchResult {
  const [h, a] = m.teams;
  return {
    hg: h.goals,
    ag: a.goals,
    scorers: m.events
      .filter((e) => e.type === 'goal' && e.playerId !== undefined && e.side !== -1)
      .map((e) => ({ playerId: e.playerId!, minute: e.minute, side: e.side as 0 | 1 })),
    played: [...h.on, ...h.off, ...a.on, ...a.off],
    shots: [h.shots, a.shots],
    onTarget: [h.onTarget, a.onTarget],
    possession: m.minute > 0 ? m.poss / m.minute : 0.5,
    pens: m.pens,
  };
}

/** Joue le match jusqu'au bout, sans affichage. */
export function simulate(m: MatchState, pm: PlayerMap): MatchResult {
  while (!m.finished) stepMinute(m, pm);
  return resultOf(m);
}
