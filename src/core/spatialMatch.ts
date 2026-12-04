// Le match du joueur joué par le noyau spatial (le moteur par défaut).
//
// L'écran de match garde son état habituel (`MatchState`) : le score, le fil du match, les changements, les notes et le
// résultat final s'en servent comme avec le moteur par temps forts. Mais chaque minute, c'est le noyau qui joue les
// 60 secondes du match, joueur par joueur : ce pont lui transmet d'abord ce que l'entraîneur a décidé pendant la pause
// (changements, échanges de postes, formation, consignes), puis traduit ce qui s'est passé sur le terrain en
// événements du match (tirs, buts, cartons, blessures, changements). Il garde aussi la position de chacun, dix fois par
// seconde, pour que les vues 2D et 3D montrent le vrai match.
//
// Les autres matchs de la journée restent sur le moteur par temps forts : le noyau est des centaines de fois plus lent.

import {
  aiThink, autoSub, EXTRA_END, FULL_TIME, info, injuryLength, markLeft, maxSubs, name, replacementFor, shootout, substitute,
  type MatchEvent, type MatchState, type Play, type PlayerMap,
} from './match';
import { applyChoice, freeKick, type MomentId } from './moments';
import { BEATS, STYLE_LABEL, STYLES } from './ratings';
import { rnd } from './rng';
import { SET_PIECE_SPREAD } from './training';
import type { FormationId } from './types';
import { DT } from './spatial/ball';
import { shotChance } from './spatial/brain';
import { setRestart } from './spatial/kicks';
import { H, MID, W } from './spatial/pitch';
import { reform, substitute as substituteOnPitch } from './spatial/rules';
import { stepSpatial } from './spatial/step';
import { planOf, type TeamPlan } from './spatial/tactics';
import { createSpatial, setEdges, setRoles, timeOf, type Spatial, type SpatialEvent } from './spatial/world';

/** Images gardées par seconde de jeu. */
export const RATE = 10;
/** Une image : l'instant, le ballon (x, y, hauteur), puis x et y de chacun des 22 titulaires du moment (NaN : sorti). */
export const STRIDE = 4 + 22 * 2;
/** Le ballon est gardé plus finement que les joueurs : à chaque pas du noyau (cinquante fois par seconde), x, y et hauteur. */
export const BALL_STRIDE = 3;
const TICKS_PER_FRAME = Math.round(1 / (RATE * DT));

/** Un tir parti, dont on attend l'issue. */
interface PendingShot {
  s: 0 | 1;
  id: number;
  t: number;
  play: Play;
  xg: number;
  header: boolean;
  assistId?: number;
}

/**
 * Les gestes sans frappe : le tacle glissé et la chute du joueur fauché, le contrôle du pied d'un joueur presque arrêté,
 * l'amorti de la poitrine, et la feinte du porteur qui dribble son défenseur. Les duels debout : le tacle sans se
 * jeter (« contre ») et le saut de celui qui perd un duel de la tête (« saut »). Et le gardien face à un tir : il capte
 * le ballon (« prise »), le détourne (« parade »), ou plonge sans l'atteindre (« battu »).
 */
export type GestureName = 'tacle' | 'chute' | 'controle' | 'amorti' | 'feinte' | 'contre' | 'saut' | 'prise' | 'parade' | 'battu';

/** Un geste : son instant, le camp et le joueur ; pour le gardien, où passe le ballon par rapport à lui (mètres : x et y sur le terrain, z la hauteur). */
export interface GestureMark {
  t: number;
  s: 0 | 1;
  id: number;
  name: GestureName;
  x?: number;
  y?: number;
  z?: number;
}

/** Un tir qui passe à moins de cette distance du gardien le fait plonger, même s'il ne l'atteint pas (mètres). */
const DIVE_WITHIN = 4.5;

/** Le geste propre à une frappe : la touche, un coup de pied arrêté (avec la course d'élan), la relance ou le dégagement du gardien. */
export type KickMove = 'touche' | 'penalty' | 'relance' | 'degagement' | 'corner';

export interface SpatialLive {
  w: Spatial;
  /** Les images du match, à la suite : `count` images de `STRIDE` nombres. */
  frames: Float32Array;
  count: number;
  /**
   * Le ballon à chaque pas du noyau, depuis le coup d'envoi : `ballCount` positions de `BALL_STRIDE` nombres, la k-ième à
   * k × DT secondes. Il part ainsi du pied à l'instant exact de la frappe, et rebondit vraiment sur la pelouse.
   */
  balls: Float32Array;
  ballCount: number;
  /** Les frappes de balle (passe, centre, tir, tête) : les vues font faire le geste au joueur. */
  kicks: { t: number; s: 0 | 1; id: number; long: boolean; head?: boolean; move?: KickMove; lead?: number }[];
  /** La minute en cours s'est arrêtée en route, faute de temps de calcul : elle reprend sans rien resynchroniser. */
  sliced: boolean;
  /** La remise en jeu en cours : qui la joue, et laquelle ; sa première frappe a son propre geste. */
  taking: { s: 0 | 1; id: number; kind: string; settled?: number } | null;
  /**
   * Les gestes de duel, dans l'ordre du temps : le tacle glissé (un tacle sur trois, et chaque faute) et la chute du
   * joueur fauché, les duels debout, les arrêts et les plongeons du gardien. La vue 3D en tire le geste de chacun.
   */
  gestures: GestureMark[];
  /** Les événements du noyau déjà traduits. */
  seen: number;
  tactic: [string, string];
  shot: PendingShot | null;
  /** La dernière passe de chaque équipe (pour la passe décisive), le dernier corner, coup franc et centre. */
  lastPass: [{ id: number; t: number } | null, { id: number; t: number } | null];
  lastSet: [{ kind: string; id: number; t: number } | null, { kind: string; id: number; t: number } | null];
  lastCross: [number, number];
  lastThrough: [number, number];
  poss: [number, number];
  /**
   * La minute en cours, si elle a été interrompue (un penalty pour l'équipe du joueur : il choisit son tireur) : l'heure
   * où elle s'achève. `null` : la minute suivante n'a pas commencé.
   */
  until: number | null;
  /** Le penalty sur lequel on a déjà interrogé l'entraîneur. */
  askedPen: object | null;
  /** Les compositions sur le terrain, à chaque fois qu'elles changent (pour la relecture) : l'ordre des images. */
  lineups: { t: number; side: 0 | 1; formation: FormationId; players: number[] }[];
}

/** Note la composition de chaque équipe sur le terrain si elle a changé depuis la dernière fois. */
function noteLineups(live: SpatialLive): void {
  const w = live.w;
  for (const s of [0, 1] as const) {
    const players = w.teams[s].map((p) => p.id);
    const formation = w.formations[s];
    let last: SpatialLive['lineups'][number] | undefined;
    for (const l of live.lineups) if (l.side === s) last = l;
    if (last && last.formation === formation && last.players.every((id, i) => id === players[i])) continue;
    live.lineups.push({ t: timeOf(w), side: s, formation, players });
  }
}

/** Met le noyau en place pour un match qui n'a pas encore commencé. */
export function attachSpatial(m: MatchState, pm: PlayerMap): SpatialLive {
  const team = (s: 0 | 1) => {
    const t = m.teams[s];
    // Les changements sont décidés hors du noyau (l'entraîneur, l'ordinateur, ou l'adjoint) : il ne les fait pas lui-même.
    // L'équipe médicale compte ici aussi : moins de blessures (centre médical, kiné), moins de fatigue (ostéopathe).
    const care = t.care?.risk ?? 1;
    return {
      on: [...t.on], formation: t.tactic.formation, tactic: t.tactic, bench: [...t.bench], autoSubs: false,
      injuryRisk: care * (t.medical?.risk ?? 1), injuryBase: care, drain: t.drain ?? 1, big: t.big, spirit: t.spirit,
      // Les coups de pied arrêtés répétés à l'entraînement : des centres plus précis (voir training.ts).
      rehearsed: t.rehearsed ? SET_PIECE_SPREAD : 1,
    };
  };
  const w = createSpatial(m.seed, [team(0), team(1)], pm);
  // Chacun commence avec sa fraîcheur du jour, pas forcément à 100.
  for (const s of [0, 1] as const) for (const p of w.teams[s]) p.energy = Math.min(1, (m.teams[s].energy[p.id] ?? 100) / 100);
  // C'est ce pont qui siffle la fin, prolongation comprise.
  w.end = Infinity;
  const frames = new Float32Array(STRIDE * RATE * 60 * (EXTRA_END + 5));
  const balls = new Float32Array(BALL_STRIDE * Math.round(1 / DT) * 60 * (EXTRA_END + 5));
  return {
    w, frames, count: 0, balls, ballCount: 0, kicks: [], gestures: [], taking: null, sliced: false, seen: 0,
    tactic: [JSON.stringify(m.teams[0].tactic), JSON.stringify(m.teams[1].tactic)],
    shot: null, lastPass: [null, null], lastSet: [null, null], lastCross: [-99, -99], lastThrough: [-99, -99], poss: [0, 0],
    until: null, askedPen: null, lineups: [],
  };
}

/**
 * Le plan d'une équipe, avec les élans donnés par l'entraîneur pendant le match (causerie, consigne de fin de match…) :
 * plus d'attaque, c'est monter et oser davantage ; plus de défense, reculer et se resserrer ; plus de contrôle, poser
 * le jeu et garder le ballon.
 */
function planWithBoosts(m: MatchState, s: 0 | 1): TeamPlan {
  const t = m.teams[s];
  const plan = planOf(t.tactic);
  for (const b of t.boosts) {
    if (b.until < m.minute) continue;
    const att = b.att - 1;
    const def = b.def - 1;
    const ctl = b.ctl - 1;
    plan.attack += att * 40;
    plan.risk *= Math.max(0.5, 1 + att * 2 - def - ctl * 1.5);
    plan.line -= def * 40;
    plan.compact = Math.max(0.6, plan.compact * (1 - def * 0.5));
    plan.tempo += ctl * 2;
    plan.direct = Math.max(-1, Math.min(1, plan.direct - ctl * 5));
  }
  return plan;
}

/** Le hasard du pont (les décisions sur un coup de pied arrêté) : celui du moteur par temps forts, pour rester reproductible. */
const chance = (m: MatchState): number => rnd(m.rng2);

/** Transmet au noyau ce que l'entraîneur (ou l'ordinateur) a décidé : changements, postes, formation, consignes. */
function syncIn(m: MatchState, live: SpatialLive): void {
  const w = live.w;
  for (const s of [0, 1] as const) {
    const mt = m.teams[s];
    const team = w.teams[s];
    // Les changements : ceux qui sont entrés sur la feuille de match prennent la place de ceux qui en sont sortis.
    const onPitch = new Set(team.map((p) => p.id));
    const out = team.map((p, i) => ({ id: p.id, i })).filter((x) => !mt.on.includes(x.id));
    mt.on.forEach((id, i) => {
      if (onPitch.has(id) || out.length === 0) return;
      const k = Math.max(0, out.findIndex((x) => x.i === i));
      const [leaving] = out.splice(k, 1);
      // L'entrant arrive avec sa fraîcheur du jour.
      if (substituteOnPitch(w, s, leaving.i, id)) w.teams[s][leaving.i].energy = Math.min(1, (mt.energy[id] ?? 100) / 100);
    });
    // Les postes et la formation.
    const order = w.teams[s].map((p) => p.id);
    if (mt.tactic.formation !== w.formations[s] || order.some((id, i) => id !== mt.on[i])) {
      reform(w, s, mt.tactic.formation, mt.on);
      setRoles(w, s, mt.tactic);
    }
    // Les consignes et les élans donnés par l'entraîneur : le noyau les relit à chaque pas.
    const boosts = mt.boosts.filter((b) => b.until >= m.minute);
    const sig = JSON.stringify([mt.tactic, boosts]);
    if (sig !== live.tactic[s]) {
      live.tactic[s] = sig;
      w.plans[s] = planWithBoosts(m, s);
      setEdges(w);
      setRoles(w, s, mt.tactic);
    }
    // Un repos accordé par l'entraîneur (causerie, prolongation) : l'énergie remonte.
    for (const p of w.teams[s]) {
      const e = mt.energy[p.id];
      if (e !== undefined && e > p.energy * 100 + 0.5) p.energy = Math.min(1, e / 100);
    }
    // L'entraîneur décide lui-même pour ses blessés, sauf s'il a confié les changements à son adjoint.
    w.askInjury[s] = !mt.ai && !mt.autoSubs;
  }
  w.hot = [...m.teams[0].hot, ...m.teams[1].hot];
  w.maxSubs = maxSubs(m);
}

/** Garde la position du ballon, à chaque pas du noyau. */
function keepBall(live: SpatialLive): void {
  if (live.ballCount * BALL_STRIDE + BALL_STRIDE > live.balls.length) return;
  const b = live.w.ball;
  const k = live.ballCount * BALL_STRIDE;
  live.balls[k] = b.x;
  live.balls[k + 1] = b.y;
  live.balls[k + 2] = b.z;
  live.ballCount++;
}

/**
 * Le ballon à l'instant t (secondes de match) : entre les deux pas du noyau qui l'encadrent, là où le noyau l'a vu.
 * Rien avant le coup d'envoi.
 */
export function ballAt(live: SpatialLive, t: number): { x: number; y: number; z: number } | null {
  if (live.ballCount === 0) return null;
  const pos = Math.max(0, Math.min(live.ballCount - 1, t / DT));
  const i = Math.floor(pos);
  const j = Math.min(live.ballCount - 1, i + 1);
  const k = pos - i;
  const B = live.balls;
  const a = i * BALL_STRIDE;
  const b = j * BALL_STRIDE;
  return { x: B[a] + (B[b] - B[a]) * k, y: B[a + 1] + (B[b + 1] - B[a + 1]) * k, z: B[a + 2] + (B[b + 2] - B[a + 2]) * k };
}

/** La plus grande hauteur du ballon pendant les quatre pas qui précèdent le pas `tick` (un ballon reçu y arrive). */
function highBall(live: SpatialLive, tick: number): number {
  let z = 0;
  for (let k = Math.max(0, tick - 4); k <= Math.min(live.ballCount - 1, tick); k++) z = Math.max(z, live.balls[k * BALL_STRIDE + 2]);
  return z;
}

/** Garde une image du terrain, à l'instant `t` (secondes de match). */
function record(live: SpatialLive, t: number): void {
  const w = live.w;
  if (live.count * STRIDE + STRIDE > live.frames.length) return;
  const f = live.frames;
  let k = live.count * STRIDE;
  f[k++] = t;
  f[k++] = w.ball.x;
  f[k++] = w.ball.y;
  f[k++] = w.ball.z;
  for (const team of w.teams) {
    for (let i = 0; i < 11; i++) {
      const p = team[i];
      f[k++] = p && !p.off ? p.x : NaN;
      f[k++] = p && !p.off ? p.y : NaN;
    }
  }
  live.count++;
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;
const round2 = (v: number): number => Math.round(v * 100) / 100;

/** Range un geste à sa place dans le temps (il peut dater d'un peu avant le dernier noté). */
function noteGesture(live: SpatialLive, g: GestureMark): void {
  let i = live.gestures.length;
  while (i > 0 && live.gestures[i - 1].t > g.t) i--;
  live.gestures.splice(i, 0, g);
}

/**
 * Le gardien battu : le tir n'a pas été arrêté. S'il est passé assez près de lui, il a plongé : on note où et quand le
 * ballon est passé au plus près, pour que la vue le fasse plonger de ce côté, à cette hauteur. Rien si le gardien a
 * déjà un geste pour ce tir (un arrêt, une parade).
 */
function noteBeaten(live: SpatialLive, shooter: 0 | 1, from: number, until: number): void {
  const w = live.w;
  const s: 0 | 1 = shooter === 0 ? 1 : 0;
  const keeper = w.teams[s][0];
  if (!keeper || keeper.off) return;
  if (live.gestures.some((g) => g.s === s && g.id === keeper.id && g.t >= from - 0.01 && (g.name === 'prise' || g.name === 'parade' || g.name === 'battu'))) return;
  let best = -1;
  let near = DIVE_WITHIN;
  const last = Math.min(live.ballCount - 1, Math.round(until / DT));
  for (let k = Math.max(0, Math.round(from / DT)); k <= last; k++) {
    if (live.balls[k * BALL_STRIDE + 2] > 3) continue;
    const d = Math.hypot(live.balls[k * BALL_STRIDE] - keeper.x, live.balls[k * BALL_STRIDE + 1] - keeper.y);
    if (d < near) {
      near = d;
      best = k;
    }
  }
  if (best < 0) return;
  noteGesture(live, {
    t: best * DT, s, id: keeper.id, name: 'battu',
    x: round2(live.balls[best * BALL_STRIDE] - keeper.x), y: round2(live.balls[best * BALL_STRIDE + 1] - keeper.y), z: round2(live.balls[best * BALL_STRIDE + 2]),
  });
}

/** Le fil du match, selon l'occasion. {p} tireur, {k} gardien adverse, {a} passeur. */
function shotText(type: 'goal' | 'save' | 'miss' | 'post' | 'block', play: Play, p: string, k: string, a?: string): string {
  const head = play === 'cross' || play === 'corner';
  if (type === 'goal') {
    if (play === 'penalty') return `BUT ! ${p} transforme le penalty.`;
    if (play === 'freekick') return `BUT ! Coup franc direct de ${p}, au fond des filets !`;
    if (play === 'corner') return `BUT ! Sur le corner${a ? ` de ${a}` : ''}, ${p} s'élève plus haut que tout le monde !`;
    if (head) return `BUT ! ${p} surgit de la tête${a ? ` sur le centre de ${a}` : ''} !`;
    if (play === 'through') return `BUT ! ${p} file dans le dos de la défense et conclut${a ? `, servi par ${a}` : ''}.`;
    if (play === 'long') return `BUT ! Frappe lointaine de ${p}, imparable pour ${k} !`;
    if (play === 'solo') return `BUT ! ${p} s'en va seul et trompe ${k}.`;
    return `BUT ! ${p} conclut l'action${a ? ` sur une passe de ${a}` : ''}.`;
  }
  if (type === 'save') {
    if (play === 'penalty') return `Penalty manqué ! ${k} repousse la tentative de ${p}.`;
    return head ? `Tête de ${p}, ${k} s'interpose.` : `Frappe de ${p}, ${k} s'interpose.`;
  }
  if (type === 'post') return `${p} trouve le montant !`;
  if (type === 'block') return `La frappe de ${p} est contrée par la défense.`;
  return head ? `Tête de ${p}, à côté du but.` : play === 'penalty' ? `${p} manque le cadre sur son penalty !` : `${p} tente sa chance, à côté.`;
}

/** Traduit un événement du noyau en événements du match, et tient à jour l'état du match. */
function translate(m: MatchState, pm: PlayerMap, live: SpatialLive, e: SpatialEvent): void {
  const w = live.w;
  const t = e.tick * DT;
  const minute = Math.max(1, m.minute);
  const push = (ev: Omit<MatchEvent, 'minute'>): void => {
    m.events.push({ minute, ...ev });
  };
  if (e.s === -1) return;
  const s = e.s;
  const other: 0 | 1 = s === 0 ? 1 : 0;
  const mt = m.teams[s];

  /** L'issue du tir en attente. */
  const resolve = (type: 'goal' | 'save' | 'miss' | 'post' | 'block'): void => {
    const sh = live.shot!;
    live.shot = null;
    const team = m.teams[sh.s];
    const keeper = m.teams[sh.s === 0 ? 1 : 0].on[0];
    const p = name(pm, sh.id);
    const k = name(pm, keeper);
    const a = sh.assistId !== undefined ? name(pm, sh.assistId) : undefined;
    team.shots++;
    if (type === 'goal' || type === 'save') team.onTarget++;
    // Un tir que le gardien n'a pas arrêté : s'il est passé près de lui, il a plongé pour rien.
    if (type === 'goal' || type === 'miss' || type === 'post') noteBeaten(live, sh.s, sh.t, t);
    const big = sh.play === 'penalty' || sh.xg >= 0.2;
    const weight = type === 'goal' ? 2 : big ? 2 : sh.xg >= 0.05 || type === 'post' ? 1 : 0;
    push({
      side: sh.s, type: type === 'block' ? 'miss' : type, weight, text: shotText(type, sh.play, p, k, a),
      playerId: sh.id, assistId: type === 'goal' ? sh.assistId : undefined, play: sh.play, xg: sh.xg, t, shotT: sh.t,
    });
  };

  /**
   * Le geste d'une frappe : la touche à la main ; un coup de pied arrêté (corner, coup franc, six mètres, penalty) avec la
   * course d'élan du penalty ; pour le gardien dans sa surface, la relance à la main, ou le dégagement s'il frappe loin.
   */
  /** Le temps que le tireur d'un corner a passé au ballon : les vues y jouent la pose du ballon, puis l'élan. */
  let lead: number | undefined;
  const moveOf = (kind: 'pass' | 'cross' | 'shot' | 'clear'): KickMove | undefined => {
    const tk = live.taking;
    if (tk && tk.s === s && tk.id === e.id) {
      live.taking = null;
      if (tk.kind === 'corner') {
        lead = tk.settled;
        return 'corner';
      }
      return tk.kind === 'throw' ? 'touche' : tk.kind === 'kickoff' ? undefined : 'penalty';
    }
    live.taking = null;
    const keeper = w.teams[s][0]?.id === e.id && Math.abs(e.x - (s === 0 ? 0 : W)) < 16.5;
    if (!keeper) return undefined;
    return kind === 'clear' ? 'degagement' : kind === 'pass' ? 'relance' : undefined;
  };

  switch (e.type) {
    case 'throw':
    case 'goalkick':
    case 'indirect':
    case 'kickoff':
      live.taking = { s, id: e.id, kind: e.type };
      return;
    case 'clear': {
      if (live.shot && live.shot.s === other) resolve('miss');
      const move = moveOf('clear');
      live.kicks.push({ t, s, id: e.id, long: true, ...(move && { move }) });
      return;
    }
    case 'pass':
    case 'cross': {
      // Quelqu'un rejoue le ballon : un tir encore sans issue (une tête trop molle qu'un défenseur a récupérée sans que
      // le noyau le signale) est manqué à cet instant, quel que soit le camp qui rejoue.
      if (live.shot) resolve('miss');
      live.lastPass[s] = { id: e.id, t };
      if (e.type === 'cross') live.lastCross[s] = t;
      else if (w.kick?.through) live.lastThrough[s] = t;
      const move = moveOf(e.type);
      live.kicks.push({ t, s, id: e.id, long: e.type === 'cross', ...(move && { move }), ...(lead !== undefined && { lead: Math.round(lead * 100) / 100 }) });
      return;
    }
    case 'foul':
      // La faute : le fautif tacle, l'autre tombe.
      live.gestures.push({ t, s, id: e.id, name: 'tacle' });
      if (e.victim !== undefined) live.gestures.push({ t, s: other, id: e.victim, name: 'chute' });
      return;
    case 'control': {
      // Un ballon contrôlé n'est plus un tir.
      if (live.shot) resolve('miss');
      // Un ballon reçu : à la poitrine s'il arrive à sa hauteur ; du pied pour un joueur presque arrêté (un joueur lancé
      // le prend dans sa course, sans geste à lui).
      const p = w.teams[s].find((q) => q.id === e.id);
      const z = highBall(live, e.tick);
      if (z > 1 && z < 1.7) live.gestures.push({ t, s, id: e.id, name: 'amorti' });
      else if (z < 0.5 && p && Math.hypot(p.vx, p.vy) < 2) live.gestures.push({ t, s, id: e.id, name: 'controle' });
      return;
    }
    case 'dribble': {
      // Le porteur garde le ballon face à son défenseur : une fois sur deux, il le passe d'une feinte, s'il court et
      // n'en a pas fait depuis quatre secondes.
      const p = w.teams[s].find((q) => q.id === e.id);
      const recent = live.gestures.some((g) => g.name === 'feinte' && g.s === s && g.id === e.id && t - g.t < 4);
      if (p && Math.hypot(p.vx, p.vy) > 2 && !recent && e.tick % 2 === 0) live.gestures.push({ t, s, id: e.id, name: 'feinte' });
      return;
    }
    case 'interception':
    case 'tackle':
      // Un tacle sur trois se fait en glissant ; les autres debout, le pied en opposition.
      if (e.type === 'tackle') live.gestures.push({ t, s, id: e.id, name: e.tick % 3 === 0 ? 'tacle' : 'contre' });
      // Le ballon change de camp : la passe en cours ne compte plus pour une passe décisive.
      live.lastPass[other] = null;
      if (live.shot && live.shot.s === other) resolve('miss');
      return;
    case 'corner':
    case 'freekick':
    case 'penalty':
      live.taking = { s, id: e.id, kind: e.type, ...(e.settled !== undefined && { settled: e.settled }) };
      live.lastSet[s] = { kind: e.type, id: e.id, t };
      if (e.type === 'penalty') push({ side: s, type: 'info', weight: 1, text: `Penalty pour ${mt.name} ! ${name(pm, e.id)} s'élance.` });
      return;
    case 'shot':
    case 'header': {
      // Un duel de la tête : l'adversaire au contact a sauté lui aussi (le noyau vient de le figer une demi-seconde).
      if (e.type === 'header') {
        let rival: { id: number; d: number } | null = null;
        for (const q of w.teams[other].slice(1)) {
          const d = Math.hypot(q.x - e.x, q.y - e.y);
          if (!q.off && q.lock > 0.4 && q.lock <= 0.5 && d < 2.4 && (!rival || d < rival.d)) rival = { id: q.id, d };
        }
        if (rival) live.gestures.push({ t, s: other, id: rival.id, name: 'saut' });
      }
      // Une tête de défenseur n'est pas un tir : c'est un dégagement.
      if (e.type === 'header' && !(w.kick?.header && w.kick.from.s === s)) {
        if (live.shot && live.shot.s === other) resolve('miss');
        live.kicks.push({ t, s, id: e.id, long: false, head: true });
        return;
      }
      if (live.shot) resolve('miss');
      const header = e.type === 'header';
      const set = live.lastSet[s];
      const recent = (since: number, secs: number): boolean => t - since < secs;
      const pass = live.lastPass[s];
      const assistId = pass && pass.id !== e.id && recent(pass.t, 10) ? pass.id : undefined;
      const gx = s === 0 ? W : 0;
      const dist = Math.hypot(gx - e.x, 34 - e.y);
      const play: Play = w.kick?.penalty
        ? 'penalty'
        : set && set.kind === 'freekick' && set.id === e.id && recent(set.t, 3)
          ? 'freekick'
          : set && set.kind === 'freekick' && header && recent(set.t, 5)
            ? 'fkcross'
          : set && set.kind === 'corner' && recent(set.t, 8) && (header || recent(live.lastCross[s], 4))
            ? 'corner'
            : header || recent(live.lastCross[s], 4)
              ? 'cross'
              : recent(live.lastThrough[s], 6)
                ? 'through'
                : dist > 20
                  ? 'long'
                  : !pass || !recent(pass.t, 8)
                    ? 'solo'
                    : 'combo';
      const xg = play === 'penalty' ? 0.76 : round3(Math.max(0.01, shotChance(e.x, e.y, s) * (header ? 0.5 : 1)));
      live.shot = { s, id: e.id, t, play, xg, header, assistId };
      const move = header ? undefined : moveOf('shot');
      live.kicks.push({ t, s, id: e.id, long: true, head: header, ...(move && { move }) });
      return;
    }
    case 'dead':
      // Le ballon est arrêté : un tir qui n'a pas encore d'issue est manqué, à cet instant (et non quand la remise en
      // jeu est jouée, quelques secondes plus tard, après la pose du ballon au corner).
      if (live.shot) resolve('miss');
      return;
    case 'save':
    case 'parry': {
      // Le gardien (camp s) arrête le tir de l'autre camp : il le capte, ou le détourne. Où le ballon lui arrive, par
      // rapport à lui : la vue en tire le côté et la hauteur de son geste.
      const p = w.teams[s].find((q) => q.id === e.id);
      if (p) live.gestures.push({ t, s, id: e.id, name: e.type === 'save' ? 'prise' : 'parade', x: round2(e.x - p.x), y: round2(e.y - p.y), z: round2(highBall(live, e.tick)) });
      if (live.shot && live.shot.s === other) resolve('save');
      return;
    }
    case 'block':
      if (live.shot && live.shot.s === other) resolve('block');
      return;
    case 'post':
      if (live.shot && live.shot.s === s) resolve('post');
      return;
    case 'miss':
      if (live.shot && live.shot.s === s) resolve('miss');
      return;
    case 'goal': {
      // Le camp qui marque : celui qui attaque le but où le ballon est entré (le camp à domicile attaque vers x = W).
      const scorer: 0 | 1 = e.x > W / 2 ? 0 : 1;
      m.teams[scorer].goals++;
      if (live.shot && live.shot.s === scorer) {
        resolve('goal');
        return;
      }
      if (live.shot) resolve('miss');
      // Un but sans tir de l'équipe qui marque : un défenseur a trompé son propre gardien.
      m.teams[scorer].shots++;
      m.teams[scorer].onTarget++;
      push({ side: scorer, type: 'goal', weight: 2, text: `BUT ! ${name(pm, e.id)} trompe son propre gardien.`, xg: 0, t, shotT: Math.max(0, t - 1) });
      return;
    }
    case 'yellow': {
      mt.yellowed.push(e.id);
      push({ side: s, type: 'yellow', weight: 1, playerId: e.id, text: `Carton jaune pour ${name(pm, e.id)}.`, t });
      // Un défenseur ou un milieu averti tôt peut s'énerver : l'entraîneur décidera s'il le garde.
      const slot = w.teams[s].find((p) => p.id === e.id)?.slot;
      if (!mt.ai && m.minute < 60 && (slot === 'D' || slot === 'M') && chance(m) < 0.5) m.flags.hot = e.id;
      return;
    }
    case 'red':
      mt.sentOff.push(e.id);
      markLeft(mt, e.id, m.minute);
      mt.hurt = mt.hurt.filter((x) => x !== e.id);
      mt.hot = mt.hot.filter((x) => x !== e.id);
      m.reds.push({ playerId: e.id, straight: !!e.straight });
      if (mt.ai && !m.teams[other].ai) m.flags.oppRed = true;
      push({
        side: s, type: 'red', weight: 2, playerId: e.id, t,
        text: e.straight ? `Carton rouge direct pour ${name(pm, e.id)} ! ${mt.name} à 10.` : `Second carton jaune pour ${name(pm, e.id)} : expulsé !`,
      });
      return;
    case 'injury': {
      const { out, cut } = injuryLength(m, s);
      mt.hurt.push(e.id);
      m.injuries.push(cut ? { playerId: e.id, out, cut } : { playerId: e.id, out });
      push({ side: s, type: 'injury', weight: 1, playerId: e.id, t, text: `${name(pm, e.id)} se blesse : ${out} match${out > 1 ? 's' : ''} d'absence.` });
      // Resté sur le terrain (le noyau attend la décision) : l'ordinateur le remplace, l'entraîneur choisira.
      if (w.teams[s].some((p) => p.id === e.id)) {
        if (mt.ai || mt.autoSubs) {
          const sub = replacementFor(m, s, e.id, pm);
          if (sub) substitute(m, s, e.id, sub.id, pm);
        } else m.flags.injured = e.id;
      }
      return;
    }
    case 'sub':
      // Un changement décidé hors du noyau est déjà sur la feuille de match ; celui du noyau (un blessé) y est reporté.
      if (mt.on.includes(e.id) || e.out === undefined) return;
      if (substitute(m, s, e.out, e.id, pm)) {
        const body = w.teams[s].find((p) => p.id === e.id);
        if (body) body.energy = Math.min(1, (mt.energy[e.id] ?? 100) / 100);
      }
      if (m.events.length > 0) m.events[m.events.length - 1].t = t;
      return;
    default:
  }
}

/** Fait jouer au noyau une minute du match, et renvoie ce qui s'est passé. Remplace `stepMinute` du moteur par temps forts. */
/**
 * La minute en cours est-elle finie ? Elle peut s'être arrêtée en route : le temps de calcul accordé était écoulé, ou un
 * penalty attend son tireur. L'appel suivant à `stepMinuteSpatial` la reprend exactement là où elle s'était arrêtée.
 */
export const minuteDone = (live: SpatialLive): boolean => live.until === null;

/**
 * `budget` : le temps de calcul accordé (millisecondes). Une fois écoulé, la minute s'arrête en route et l'écran garde
 * la main : sur un appareil lent, le jeu reste fluide. Le match joué est exactement le même, découpé ou non.
 */
export function stepMinuteSpatial(m: MatchState, pm: PlayerMap, live: SpatialLive, budget = Infinity): MatchEvent[] {
  if (m.finished) return [];
  const startedAt = budget < Infinity ? performance.now() : 0;
  // Une minute qui reprend après une tranche : rien n'a changé entre-temps, elle continue telle quelle.
  const resumed = live.sliced;
  live.sliced = false;
  const before = m.events.length;
  const w = live.w;
  if (live.until === null) {
    m.minute++;
    const start = m.minute;
    if (start === 1) {
      m.events.push({ minute: 1, side: -1, type: 'kickoff', weight: 1, text: "Coup d'envoi !", t: 0 });
      record(live, timeOf(w));
      keepBall(live);
    }
    // L'ordinateur dirige son équipe, l'adjoint fait les changements qu'on lui a confiés.
    for (const side of [0, 1] as const) {
      if (m.teams[side].ai) aiThink(m, side, pm);
      else if (m.teams[side].autoSubs) autoSub(m, side, pm);
    }
    // Décision prévue : l'adversaire change de style pour contrer celui du joueur.
    if (m.plan.oppswitch === start) {
      const human = m.teams.findIndex((t) => !t.ai);
      const ai = m.teams[human === 0 ? 1 : 0];
      const counter = human >= 0 ? STYLES.find((st) => BEATS[st] === m.teams[human].tactic.style) : undefined;
      if (human >= 0 && ai.ai && counter && ai.tactic.style !== counter) {
        ai.tactic.style = counter;
        info(m, human === 0 ? 1 : 0, `${ai.name} change de plan et passe en ${STYLE_LABEL[counter]} !`);
      } else m.plan.oppswitch = 0;
    }
    live.until = start * 60;
    live.poss = [w.stats.possession[0], w.stats.possession[1]];
  } else if (!resumed && m.pendingPenalty !== null) {
    // Le penalty n'attendait plus que son tireur, et personne ne l'a choisi (match passé en accéléré) : celui du noyau le tire.
    m.pendingPenalty = null;
  }
  // Le noyau apprend ce que l'entraîneur et l'ordinateur ont décidé (au début d'une minute, ou après le choix d'un
  // tireur de penalty). Pas au milieu d'une minute découpée en tranches : l'énergie y remonterait à sa valeur arrondie.
  if (!resumed) {
    syncIn(m, live);
    noteLineups(live);
  }
  const min = m.minute;

  while (timeOf(w) < live.until - 1e-9) {
    const from = w.tick;
    stepSpatial(w);
    // D'ordinaire un pas ; après un temps mort, l'horloge en a sauté plusieurs, pendant lesquels le terrain attendait la
    // remise en jeu, immobile : il est gardé à chacun, pour que le ballon et les images restent réguliers dans le temps.
    for (let t = from + 1; t <= w.tick; t++) {
      keepBall(live);
      if (t % TICKS_PER_FRAME === 0) record(live, t * DT);
    }
    for (; live.seen < w.events.length; live.seen++) {
      const e = w.events[live.seen];
      translate(m, pm, live, e);
      // Un changement fait par le noyau lui-même (un blessé de l'ordinateur) : la composition a changé.
      if (e.type === 'sub') noteLineups(live);
    }
    // Un penalty pour l'équipe du joueur : la minute s'interrompt, le temps qu'il choisisse son tireur.
    const r = w.restart;
    if (r && r.kind === 'penalty' && r !== live.askedPen && !m.teams[r.s].ai) {
      live.askedPen = r;
      m.pendingPenalty = r.s;
      return m.events.slice(before);
    }
    // Le temps accordé est écoulé (vérifié tous les 25 pas, soit une demi-seconde de jeu) : la suite au prochain appel.
    if (budget < Infinity && w.tick % 25 === 0 && performance.now() - startedAt > budget) {
      live.sliced = true;
      return m.events.slice(before);
    }
  }
  live.until = null;
  // La possession de la minute.
  const h = w.stats.possession[0] - live.poss[0];
  const a = w.stats.possession[1] - live.poss[1];
  m.poss += h + a > 0 ? h / (h + a) : 0.5;
  // L'énergie de chacun, de 0 à 100 comme dans le moteur par temps forts.
  for (const s of [0, 1] as const) for (const p of w.teams[s]) m.teams[s].energy[p.id] = Math.round(p.energy * 100);
  // Les blessures que le kiné a évitées, pour le bilan du staff.
  m.spared = [...w.spared];

  if (min === 45) m.events.push({ minute: 45, side: -1, type: 'half', weight: 1, text: 'Mi-temps.', t: timeOf(w) });
  if (min === 105 && m.aet) m.events.push({ minute: 105, side: -1, type: 'info', weight: 1, text: 'Mi-temps de la prolongation.' });
  if (min >= m.end) {
    if (live.shot) {
      const sh = live.shot;
      live.shot = null;
      m.teams[sh.s].shots++;
    }
    const level = m.teams[0].goals === m.teams[1].goals;
    if (m.cup && level && !m.aet) {
      m.aet = true;
      m.end = EXTRA_END;
      m.events.push({ minute: min, side: -1, type: 'half', weight: 2, text: 'Fin du temps réglementaire, toujours à égalité : prolongation de 30 minutes !' });
    } else {
      m.finished = true;
      w.finished = true;
      m.events.push({ minute: min, side: -1, type: 'full', weight: 1, text: m.aet ? 'Fin de la prolongation !' : 'Coup de sifflet final !', t: timeOf(w) });
      if (m.cup && level) shootout(m, pm);
    }
  }
  return m.events.slice(before);
}

/** L'image la plus proche avant l'instant t (en secondes), et la suivante : de quoi glisser de l'une à l'autre. */
export function framesAround(live: SpatialLive, t: number): { a: number; b: number; k: number } {
  if (live.count === 0) return { a: -1, b: -1, k: 0 };
  const f = live.frames;
  const first = f[0];
  // Les images sont espacées régulièrement (un dixième de seconde) depuis la première.
  const pos = Math.max(0, Math.min(live.count - 1, (t - first) * RATE));
  const i = Math.floor(pos);
  const j = Math.min(live.count - 1, i + 1);
  return { a: i * STRIDE, b: j * STRIDE, k: pos - i };
}

/** Le temps du match (secondes) que le noyau a déjà joué. */
export const playedUntil = (live: SpatialLive): number => timeOf(live.w);

/**
 * Applique une décision de l'entraîneur à un match joué par le noyau. La plupart se règlent comme avec le moteur par temps
 * forts (élan, repos, changement, style), le pont les transmettant ensuite au noyau ; celles qui donnent une occasion la
 * font jouer sur le terrain : le tireur du penalty, le coup franc à 22 mètres (frappe directe ou centre pour la tête
 * choisie), le dernier corner (gardien monté ou non).
 */
export function applyChoiceSpatial(m: MatchState, side: 0 | 1, momentId: MomentId, choiceId: string, pm: PlayerMap, live: SpatialLive): void {
  if (m.asked.includes(momentId)) return;
  const w = live.w;
  const t = m.teams[side];
  const idxOf = (id: number): number => w.teams[side].findIndex((p) => p.id === id && !p.off);
  const gx = side === 0 ? W : 0;
  const dir = side === 0 ? 1 : -1;

  if (momentId === 'penalty') {
    m.asked.push('penalty');
    m.pendingPenalty = null;
    const id = Number(choiceId.split(':')[1]);
    const r = w.restart;
    const i = idxOf(id);
    if (r && r.kind === 'penalty' && r.s === side && i > 0) {
      r.taker = i;
      info(m, side, `${name(pm, id)} prend le ballon et le pose au point de penalty.`);
    }
    return;
  }

  if (momentId === 'freekick') {
    const fk = freeKick(m, side, pm);
    m.asked.push('freekick');
    // La faute est sifflée à 22 mètres du but adverse : dans l'axe pour une frappe, sur le côté pour un centre.
    const wide = choiceId === 'cross';
    const y = wide ? MID + (chance(m) < 0.5 ? -1 : 1) * 17 : MID + (chance(m) - 0.5) * 10;
    setRestart(w, 'freekick', side, gx - dir * (wide ? 25 : 22), y);
    const r = w.restart!;
    if (choiceId === 'direct') {
      const i = idxOf(fk.striker.id);
      if (i > 0) r.taker = i;
      w.order = { s: side, kind: 'shoot' };
      info(m, side, `Coup franc à 22 mètres : ${fk.striker.last} pose le ballon et prend son élan.`);
    } else if (choiceId === 'cross') {
      const i = idxOf(fk.crosser.id);
      if (i > 0) r.taker = i;
      w.order = { s: side, kind: 'cross', to: idxOf(fk.target.id), x: gx - dir * 8, y: MID };
      info(m, side, `Coup franc sur le côté : ${fk.crosser.last} va chercher la tête de ${fk.target.last}.`);
    } else {
      t.boosts.push({ att: 1.1, def: 1, ctl: 1.1, until: m.minute + 15 });
      info(m, side, 'Coup franc joué court : ton équipe installe le jeu dans le camp adverse.');
    }
    return;
  }

  if (momentId === 'lastcorner') {
    m.asked.push('lastcorner');
    // Le joueur le plus puissant de la surface, au second poteau.
    const field = t.on.slice(1).filter((id) => !t.sentOff.includes(id));
    const target = field.reduce((a, b) => ((pm.get(b)?.phy ?? 0) > (pm.get(a)?.phy ?? 0) ? b : a), field[0]);
    const top = chance(m) < 0.5;
    setRestart(w, 'corner', side, side === 0 ? W - 0.5 : 0.5, top ? 0.5 : H - 0.5);
    const r = w.restart!;
    const to = idxOf(target);
    // Le tireur du corner n'est pas celui qu'on cherche de la tête.
    if (r.taker === to) r.taker = w.teams[side].findIndex((p, i) => i > 0 && i !== to && !p.off);
    const far = { x: gx - dir * 7, y: MID + (top ? 4 : -4) };
    if (choiceId === 'lc_keeper') {
      w.order = { s: side, kind: 'cross', to, ...far, keeperUp: true };
      info(m, side, 'Dernier corner : ton gardien monte dans la surface adverse !');
    } else if (choiceId === 'lc_cross') {
      w.order = { s: side, kind: 'cross', to, ...far };
      info(m, side, `Dernier corner : centre au second poteau pour ${name(pm, target)}.`);
    } else {
      t.boosts.push({ att: 1.1, def: 1, ctl: 1, until: FULL_TIME });
      info(m, side, 'Corner joué court : ton équipe garde le ballon dans le camp adverse.');
    }
    return;
  }

  applyChoice(m, side, momentId, choiceId, pm);
}

/** Pour les tests : un match entier joué par le noyau, minute après minute. */
export function simulateSpatial(m: MatchState, pm: PlayerMap): SpatialLive {
  const live = attachSpatial(m, pm);
  while (!m.finished) stepMinuteSpatial(m, pm, live);
  return live;
}

export { FULL_TIME };
