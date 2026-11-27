// Terrain 2D vu du dessus.
// Le moteur ne calcule pas la position des joueurs : cet écran les place d'après la formation
// et le ballon, puis met en scène chaque occasion selon la façon dont elle est amenée (corner, coup franc,
// centre, frappe de loin, face-à-face…), ainsi que les cartons, les changements et les blessures.
// Tout ce qui est ici n'est que de l'affichage : le hasard utilisé ne change jamais le résultat.

import { useEffect, useRef } from 'react';
import type { MatchEvent, MatchState, Play, PlayerMap } from '../core/match';
import { slotsOf } from '../core/ratings';
import type { Pos } from '../core/types';

export interface Scene {
  id: number;
  ev: MatchEvent;
  /** Durée de la scène, en millisecondes. */
  ms: number;
}

/** Les moments clés d'une scène (part de sa durée) : le tir part, puis son issue tombe. */
export const SHOT_AT = 0.65;
export const RESULT_AT = 0.85;

/** Durée de chaque mise en scène à vitesse ×1, en millisecondes : un corner se prépare plus longtemps qu'une frappe de loin. */
const PLAY_MS: Record<Play, number> = {
  combo: 2900, solo: 2700, cross: 2900, farpost: 2900, through: 2700, long: 2400, corner: 3400, freekick: 3200, fkcross: 3300, penalty: 3000,
};

/** La façon dont une occasion est amenée ; un événement sans précision est rangé selon le type de tir. */
export function playOf(ev: MatchEvent): Play {
  if (ev.play) return ev.play;
  const kind = ev.kind ?? 1;
  return kind === 3 ? 'penalty' : kind === 4 ? 'freekick' : kind === 0 ? 'long' : kind === 2 ? 'through' : 'combo';
}
export const sceneMs = (ev: MatchEvent): number => PLAY_MS[playOf(ev)];
/** Les actions où un centre part avant la reprise : deux frappes de balle à entendre. */
export const hasCross = (ev: MatchEvent): boolean => ['corner', 'cross', 'farpost', 'fkcross'].includes(playOf(ev));

interface Props {
  m: MatchState;
  pm: PlayerMap;
  colors: [[string, string], [string, string]];
  scene: Scene | null;
  /** Le match tourne (sinon les joueurs restent en place). */
  active: boolean;
  speed: number;
  /** Part du jeu contrôlée par l'équipe à domicile (0 à 1). */
  share: number;
  /** Camp du joueur : ses buts déclenchent les confettis. */
  me: 0 | 1;
  /** Les joueurs expulsés de chaque camp (une fois le carton montré) : ils quittent le terrain. */
  off: [number[], number[]];
  /** Les événements déjà montrés au joueur : cartons, blessures et changements s'animent quand ils arrivent. */
  events: MatchEvent[];
}

interface Pt {
  x: number;
  y: number;
}

const W = 105;
const H = 68;
const MID = H / 2;
const MARGIN_X = 3;
const MARGIN_Y = 2;
const LINE_X: Record<Pos, number> = { G: 5, D: 22, M: 43, A: 63 };
const FOLLOW: Record<Pos, number> = { G: 0.07, D: 0.42, M: 0.52, A: 0.5 };

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
const ease = (t: number): number => t * t * (3 - 2 * t);
const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Un trajet du ballon pendant une scène, entre deux instants (parts de la durée). */
interface Leg {
  from: number;
  to: number;
  /** Départ : là où est le ballon quand le trajet commence, si rien n'est précisé. */
  a?: Pt;
  b?: Pt;
  /** Hauteur maximale du ballon (un centre, un lob). */
  lift?: number;
  /** Effet : écart maximal par rapport à la ligne droite. */
  curve?: number;
  smooth?: boolean;
  /** Le ballon reste dans les pieds de ce joueur de l'équipe qui attaque. */
  carry?: number;
}

/** Les positions imposées à un joueur pendant la scène : des points de passage datés. */
type Path = [number, Pt][];
interface Mark {
  side: 0 | 1;
  idx: number;
  path: Path;
}

interface Script {
  side: 0 | 1;
  play: Play;
  outcome: MatchEvent['type'];
  shooter: number;
  label: string;
  /** Le nom du coup de pied arrêté, affiché en haut du terrain. */
  caption: string;
  ball: Leg[];
  marks: Mark[];
  end: Pt;
  /** Le gardien a gardé le ballon dans les mains. */
  held: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface Sim {
  pos: Pt[][];
  ball: Pt;
  /** Hauteur du ballon au-dessus de la pelouse. */
  z: number;
  from: Pt;
  pass: number;
  /** La passe en cours dans le jeu courant : sa durée (secondes) et sa hauteur. */
  passDur: number;
  passLift: number;
  /** La prochaine passe est un long dégagement du gardien. */
  longNext: boolean;
  carrier: { side: 0 | 1; idx: number };
  nextPass: number;
  sceneId: number;
  sceneAt: number;
  script: Script | null;
  trail: Pt[];
  confetti: Particle[];
  burst: boolean;
  last: number;
  /** Les expulsés en train de sortir : de 1 (encore sur la pelouse) à 0 (sorti, il n'est plus dessiné). */
  leaving: Map<number, number>;
  /** Nombre d'événements du match déjà pris en compte. */
  seen: number;
  /** Cartons jaunes brandis et joueurs à terre, le temps de l'animation. */
  cards: { id: number; side: 0 | 1; life: number }[];
  hurt: { id: number; side: 0 | 1; life: number }[];
  /** Les joueurs remplacés qui regagnent le banc. */
  ghosts: { x: number; y: number; side: 0 | 1; keeper: boolean; life: number }[];
  /** Retour de chaque équipe dans son camp avant un engagement : secondes restantes. */
  reset: number;
  /** Les filets qui tremblent après un but : le camp du buteur, la hauteur du tir et le temps restant. */
  net: { side: 0 | 1; y: number; life: number } | null;
}

/** Temps que met un expulsé à regagner la ligne de touche, en secondes. */
const LEAVE_S = 2.4;

/** Les rangs (dans la formation) des joueurs de champ encore sur le terrain. */
const fieldLive = (on: readonly number[], off: readonly number[]): number[] =>
  on.map((_, i) => i).filter((i) => i > 0 && !off.includes(on[i]));

/** Le rang voulu s'il est encore sur le terrain ; sinon le dernier joueur de champ présent. */
function liveIdx(on: readonly number[], off: readonly number[], want: number): number {
  if (want >= 0 && want < on.length && !off.includes(on[want])) return want;
  const live = fieldLive(on, off);
  return live.length > 0 ? live[live.length - 1] : Math.max(0, Math.min(want, on.length - 1));
}

/** Position de base d'un joueur dans sa formation (l'équipe à domicile attaque vers la droite). */
function basePos(side: 0 | 1, slots: readonly Pos[], idx: number): Pt {
  const pos = slots[idx];
  const line = slots.map((s, i) => (s === pos ? i : -1)).filter((i) => i >= 0);
  const k = line.indexOf(idx);
  const n = line.length;
  let x = LINE_X[pos];
  // Les joueurs de couloir montent un peu plus haut que ceux de l'axe.
  if (pos !== 'G' && n >= 4 && (k === 0 || k === n - 1)) x += 3;
  const y = pos === 'G' ? MID : (H * (k + 1)) / (n + 1);
  return side === 0 ? { x, y } : { x: W - x, y: H - y };
}

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Si les deux maillots se ressemblent trop, l'équipe visiteuse joue avec sa seconde couleur. */
function kits(colors: Props['colors']): [[string, string], [string, string]] {
  const a = hexToRgb(colors[0][0]);
  const b = hexToRgb(colors[1][0]);
  const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  return d < 110 ? [colors[0], [colors[1][1], colors[1][0]]] : colors;
}

/** Où se trouve un joueur à l'instant u, le long de ses points de passage. */
function along(path: Path, u: number): Pt {
  if (u <= path[0][0]) return path[0][1];
  for (let i = 1; i < path.length; i++) {
    if (u <= path[i][0]) {
      const [u0, a] = path[i - 1];
      const [u1, b] = path[i];
      const k = (u - u0) / Math.max(1e-6, u1 - u0);
      return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
    }
  }
  return path[path.length - 1][1];
}

/**
 * Écrit la mise en scène d'une occasion : les trajets du ballon et les déplacements des joueurs concernés, selon la
 * façon dont elle est amenée. Le tir part toujours à SHOT_AT et son issue tombe à RESULT_AT.
 */
function buildScript(ev: MatchEvent, m: MatchState, pm: PlayerMap, sim: Sim, off: [number[], number[]]): Script {
  const side = (ev.side === 1 ? 1 : 0) as 0 | 1;
  const other = (side === 0 ? 1 : 0) as 0 | 1;
  const dir = side === 0 ? 1 : -1;
  const gx = side === 0 ? W : 0;
  const t = m.teams[side];
  const o = m.teams[other];
  const r = Math.random;
  /** Le côté du terrain où l'action se développe. */
  const sg = r() < 0.5 ? -1 : 1;
  const play = playOf(ev);
  const outcome = ev.type;

  /** Un point à d mètres de la ligne de but adverse. */
  const raw = (d: number, y: number): Pt => ({ x: gx - dir * d, y });
  const at = (d: number, y: number): Pt => raw(d, clamp(y, 2.5, H - 2.5));
  /** Le ballon dans les pieds d'un joueur placé là. */
  const feet = (p: Pt): Pt => ({ x: p.x + dir * 1.1, y: p.y });
  const behind = (p: Pt, d: number, dy = 0): Pt => ({ x: p.x - dir * d, y: p.y + dy });

  // Un expulsé ne participe plus aux actions : ni tireur, ni passeur.
  const mates = fieldLive(t.on, off[side]);
  const foes = fieldLive(o.on, off[other]);
  let shooter = ev.playerId !== undefined ? t.on.indexOf(ev.playerId) : -1;
  if (shooter < 1 || off[side].includes(t.on[shooter])) shooter = liveIdx(t.on, off[side], t.on.length - 1);
  const assist = ev.assistId !== undefined ? t.on.indexOf(ev.assistId) : -1;

  const marks: Mark[] = [];
  const mark = (s: 0 | 1, idx: number, path: Path): void => {
    if (idx >= 0) marks.push({ side: s, idx, path });
  };
  const used = new Set<number>([shooter]);
  /** Un coéquipier libre : celui demandé (le passeur décisif) s'il est disponible, sinon le plus proche du point voulu. */
  const mate = (near: Pt, want = -1): number => {
    let best = want >= 1 && !used.has(want) && mates.includes(want) ? want : -1;
    if (best < 0) {
      let bd = Infinity;
      for (const i of mates) {
        const d = used.has(i) ? Infinity : dist(sim.pos[side][i] ?? near, near);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    }
    if (best < 0) return -1;
    used.add(best);
    return best;
  };
  const usedFoes = new Set<number>();
  /** L'adversaire libre le plus proche d'un point. */
  const foe = (near: Pt): number => {
    let best = -1;
    let bd = Infinity;
    for (const i of foes) {
      const d = usedFoes.has(i) ? Infinity : dist(sim.pos[other][i] ?? near, near);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) usedFoes.add(best);
    return best;
  };
  /** Du monde dans la surface : des attaquants qui plongent, chacun suivi par un défenseur. */
  const crowd = (n: number, sy: number): void => {
    // Des places bien réparties : premier poteau, point de penalty, second poteau, entrée de la surface.
    const places: [number, number][] = [[5.5, 4.5], [10.5, -1.5], [7, -7.5], [14, 5.5], [12.5, -9]];
    for (let j = 0; j < Math.min(n, places.length); j++) {
      const d = places[j][0] + r() * 1.2;
      const y = MID + sy * places[j][1] + (r() - 0.5) * 1.5;
      const back = y > MID ? 1.4 : -1.4;
      mark(side, mate(at(d + 5, y)), [[0, at(d + 6.5, y + back * 2)], [0.42, at(d + 5, y + back)], [SHOT_AT, at(d, y)]]);
      // Le défenseur se tient entre son attaquant et le but.
      mark(other, foe(at(d, y)), [[0, at(d + 4, y - back * 0.6)], [0.42, at(d + 3, y - back * 0.6)], [SHOT_AT, at(d - 1.6, y - back * 0.7)]]);
    }
  };

  // --- L'issue du tir : où finit le ballon, et ce que fait le gardien ---
  /** Le côté du but visé : une frappe croisée part à l'opposé du côté où l'action se joue. */
  const es = play === 'solo' ? -sg : r() < 0.5 ? -1 : 1;
  const over = outcome === 'miss' && /au-dessus|envole/.test(ev.text);
  let end: Pt;
  let keeperTo: Pt;
  let after: Leg | null = null;
  let held = false;
  let extraLift = 0;
  if (outcome === 'goal') {
    end = raw(-1.7, MID + es * (0.7 + r() * 2.4));
    // Le gardien part du mauvais côté, ou du bon mais trop tard.
    keeperTo = r() < 0.5 ? raw(1.5, MID - es * (0.4 + r() * 1.6)) : raw(1.3, MID + es * (0.2 + r() * 1.1));
    after = { from: RESULT_AT, to: 1, b: raw(-2.1, end.y) };
  } else if (outcome === 'save') {
    end = raw(1.5, MID + es * r() * 2.8);
    keeperTo = { ...end };
    // Une parade : le ballon est repoussé sur le côté. Sinon le gardien le garde.
    if (r() < 0.6) after = { from: RESULT_AT, to: 1, b: at(2.5 + r() * 5, end.y + es * (8 + r() * 8)), lift: 1.2 };
    else held = true;
  } else if (outcome === 'post') {
    end = raw(0, MID + es * 3.66);
    keeperTo = raw(1.6, MID + es * 1.6);
    after = { from: RESULT_AT, to: 1, b: at(6 + r() * 6, end.y + es * (3 + r() * 6)), smooth: true };
  } else {
    end = over ? raw(-3.4, MID + es * r() * 3) : raw(-3.4, MID + es * (5 + r() * 6));
    keeperTo = raw(1.6, MID + es * 2);
    if (over) extraLift = 3.2;
  }

  const legs: Leg[] = [];
  let spot: Pt;
  let lift = 0;
  let curve = 0;
  let caption = '';
  let keeperPath: Path | null = null;

  switch (play) {
    case 'penalty': {
      caption = 'Penalty';
      spot = raw(11, MID);
      legs.push({ from: 0, to: 0.16, b: spot, smooth: true });
      const start = raw(15.5, MID + sg * 1.6);
      mark(side, shooter, [[0, start], [0.42, start], [SHOT_AT, raw(12, MID + sg * 0.3)], [1, raw(10.5, MID)]]);
      // Tous les autres attendent à l'entrée de la surface.
      const others: [0 | 1, number][] = [...mates.filter((i) => i !== shooter).map((i): [0 | 1, number] => [side, i]), ...foes.map((i): [0 | 1, number] => [other, i])];
      others.forEach(([s, i], k) => mark(s, i, [[0, raw(18 + (k % 3) * 1.7, MID - 17 + (34 * k) / Math.max(1, others.length - 1))]]));
      if (outcome !== 'save') keeperTo = raw(0.9, MID + (outcome === 'goal' ? -es : es) * 2.7);
      keeperPath = [[0, raw(0.7, MID)], [SHOT_AT, raw(0.7, MID)], [RESULT_AT, keeperTo]];
      break;
    }
    case 'freekick': {
      caption = 'Coup franc';
      spot = at(20 + r() * 5, MID + sg * (3 + r() * 9));
      legs.push({ from: 0, to: 0.15, b: spot, smooth: true });
      // Le mur : quatre défenseurs à 9,15 m, entre le ballon et le but.
      const goal = raw(0, MID);
      const d = dist(spot, goal);
      const ux = (goal.x - spot.x) / d;
      const uy = (goal.y - spot.y) / d;
      for (let j = 0; j < 4; j++) {
        const q = { x: spot.x + ux * 9.15 - uy * (j - 1.5) * 1.3, y: spot.y + uy * 9.15 + ux * (j - 1.5) * 1.3 };
        mark(other, foe(q), [[0, q]]);
      }
      const run = behind(spot, 3.6, sg * 1.3);
      mark(side, shooter, [[0, run], [0.44, run], [SHOT_AT, behind(spot, 0.9, sg * 0.2)]]);
      mark(side, mate(spot, assist), [[0, behind(spot, 1.3, -sg * 2.5)]]);
      crowd(3, -sg);
      lift = 2.8;
      curve = (r() < 0.5 ? -1 : 1) * 2.3;
      break;
    }
    case 'fkcross': {
      caption = 'Coup franc';
      const origin = at(27 + r() * 5, MID + sg * (17 + r() * 6));
      spot = at(6 + r() * 3, MID - sg * r() * 4);
      legs.push({ from: 0, to: 0.15, b: origin, smooth: true }, { from: 0.38, to: SHOT_AT, b: spot, lift: 4.6, curve: sg * 1.6 });
      const run = behind(origin, 2.8, sg * 1.1);
      mark(side, mate(origin, assist), [[0, run], [0.28, run], [0.38, behind(origin, 0.8)]]);
      mark(side, shooter, [[0, at(15, MID - sg * 5)], [0.4, at(14, MID - sg * 4)], [SHOT_AT, behind(spot, 0.7)]]);
      crowd(3, sg);
      lift = 0.9;
      break;
    }
    case 'corner': {
      caption = 'Corner';
      const cy = sg > 0 ? H - 0.3 : 0.3;
      const flag = raw(0.3, cy);
      spot = at(4.5 + r() * 4, MID + sg * (-1.5 + r() * 5));
      legs.push({ from: 0, to: 0.18, b: flag, smooth: true }, { from: 0.4, to: SHOT_AT, b: spot, lift: 5.5, curve: (r() < 0.5 ? -1 : 1) * 2 });
      const wait = raw(-1.3, cy + sg * 0.7);
      mark(side, mate(flag, assist), [[0, wait], [0.3, wait], [0.4, raw(-0.2, cy + sg * 0.2)]]);
      mark(side, shooter, [[0, at(14, MID - sg * 5)], [0.42, at(13, MID - sg * 4)], [SHOT_AT, behind(spot, 0.7)]]);
      // Un défenseur sur le poteau, les autres au marquage dans la surface.
      mark(other, foe(raw(1, MID + sg * 3.3)), [[0, raw(0.9, MID + sg * 3.3)]]);
      crowd(4, -sg);
      lift = 1;
      break;
    }
    case 'cross': {
      const fy = sg > 0 ? H - 5 : 5;
      const w0 = at(33, fy);
      const w1 = at(8 + r() * 6, fy - sg * r() * 2);
      const winger = mate(w0, assist);
      spot = at(6 + r() * 4, MID - sg * r() * 5);
      legs.push({ from: 0, to: 0.14, b: feet(w0), smooth: true }, { from: 0.14, to: 0.4, carry: winger }, { from: 0.42, to: SHOT_AT, b: spot, lift: 3.6, curve: sg * 1.4 });
      mark(side, winger, [[0, w0], [0.14, w0], [0.4, w1]]);
      mark(side, shooter, [[0, at(22, MID - sg * 4)], [0.4, at(15, MID - sg * 3)], [SHOT_AT, behind(spot, 0.7)]]);
      // Le latéral adverse court après l'ailier, sans le rattraper.
      mark(other, foe(w0), [[0.1, at(30, fy - sg * 3.5)], [0.4, behind(w1, -2.6, -sg * 2.6)]]);
      crowd(2, sg);
      lift = 0.9;
      break;
    }
    case 'farpost': {
      const fy = MID + sg * 17;
      const w0 = at(30, fy + sg * 8);
      const w1 = at(5.5 + r() * 2.5, fy);
      const winger = mate(w0, assist);
      spot = at(3 + r() * 2, MID - sg * (3.5 + r() * 2.5));
      legs.push({ from: 0, to: 0.14, b: feet(w0), smooth: true }, { from: 0.14, to: 0.41, carry: winger }, { from: 0.44, to: SHOT_AT, b: spot });
      mark(side, winger, [[0, w0], [0.14, w0], [0.41, w1]]);
      mark(side, shooter, [[0, at(20, MID - sg * 10)], [0.4, at(11, MID - sg * 8)], [SHOT_AT, behind(spot, 0.8)]]);
      mark(other, foe(w0), [[0.1, at(27, fy + sg * 4)], [0.41, behind(w1, -2.4, -sg * 2.2)]]);
      // Un appel au premier poteau emmène la défense : le ballon passe devant tout le monde.
      mark(side, mate(at(14, MID + sg * 4)), [[0, at(16, MID + sg * 5)], [0.4, at(11, MID + sg * 4)], [SHOT_AT, at(4.5, MID + sg * 3.5)]]);
      mark(other, foe(at(8, MID + sg * 3)), [[0, at(10, MID + sg * 3)], [SHOT_AT, at(3.6, MID + sg * 2.6)]]);
      break;
    }
    case 'through': {
      const p0 = at(40, MID + sg * (3 + r() * 10));
      const lead = at(20, MID - sg * (1 + r() * 6));
      spot = at(8.5 + r() * 3, MID - sg * (0.5 + r() * 3));
      legs.push({ from: 0, to: 0.15, b: feet(p0), smooth: true }, { from: 0.2, to: 0.44, b: lead }, { from: 0.44, to: SHOT_AT, carry: shooter });
      mark(side, mate(p0, assist), [[0, p0]]);
      mark(side, shooter, [[0, at(31, lead.y + sg * 2)], [0.2, at(29, lead.y + sg * 1.5)], [0.44, behind(lead, 1.1)], [SHOT_AT, behind(spot, 1.1)]]);
      // Un défenseur à ses trousses, et le gardien qui sort à sa rencontre.
      mark(other, foe(lead), [[0.2, at(27, lead.y - sg * 2)], [0.44, at(23.5, lead.y - sg * 1.5)], [SHOT_AT, behind(spot, 3.2, -sg * 1.5)]]);
      const out = raw(5, MID + (spot.y - MID) * 0.6);
      if (outcome === 'save') {
        end = behind(out, 0.7);
        if (after) after = { from: RESULT_AT, to: 1, b: at(9 + r() * 5, end.y + es * (8 + r() * 6)), lift: 1 };
      }
      keeperTo = outcome === 'save' ? out : { x: out.x, y: out.y - es * 1.2 };
      keeperPath = [[0, raw(1.6, MID)], [0.44, raw(2, MID)], [SHOT_AT, out], [RESULT_AT, keeperTo]];
      break;
    }
    case 'solo': {
      const start = at(33, MID + sg * (15 + r() * 8));
      spot = at(14 + r() * 4, MID + sg * (4 + r() * 5));
      legs.push({ from: 0, to: 0.16, b: feet(start), smooth: true }, { from: 0.16, to: SHOT_AT, carry: shooter });
      if (assist >= 1) mark(side, mate(at(42, start.y - sg * 6), assist), [[0, at(42, start.y - sg * 6)]]);
      mark(side, shooter, [[0, start], [0.16, start], [0.34, at(26, start.y - sg * 4)], [0.48, at(21, start.y - sg * 1.5)], [SHOT_AT, behind(spot, 1)]]);
      // Le défenseur recule, se fait prendre à contre-pied, et regarde le tir partir.
      mark(other, foe(at(25, start.y - sg * 5)), [[0.1, at(26, start.y - sg * 6)], [0.34, at(23.5, start.y - sg * 4.5)], [0.48, at(22, start.y - sg * 7.5)], [SHOT_AT, at(17, start.y - sg * 9)]]);
      lift = 0.3;
      curve = sg * 1.3;
      break;
    }
    case 'long': {
      const p0 = at(35, MID + sg * (6 + r() * 8));
      spot = at(28 + r() * 4, MID - sg * r() * 8);
      legs.push({ from: 0, to: 0.16, b: feet(p0), smooth: true }, { from: 0.22, to: 0.4, b: feet(spot) }, { from: 0.4, to: SHOT_AT, carry: shooter });
      mark(side, mate(p0, assist), [[0, p0]]);
      mark(side, shooter, [[0, behind(spot, 3)], [0.4, spot], [SHOT_AT, behind(spot, -2.2)]]);
      lift = 1.8;
      curve = (r() < 0.5 ? -1 : 1) * 2;
      break;
    }
    default: {
      // Action collective : un une-deux, puis la passe décisive.
      const p1 = at(37, MID + sg * (8 + r() * 5));
      const p2 = at(28, MID + sg * r() * 3);
      const p3 = at(19.5, MID + sg * (9 + r() * 4));
      spot = at(12 + r() * 4, MID + sg * r() * 5);
      legs.push(
        { from: 0, to: 0.15, b: feet(p1), smooth: true },
        { from: 0.19, to: 0.34, b: feet(p2) },
        { from: 0.37, to: 0.5, b: feet(p3) },
        { from: 0.53, to: SHOT_AT, b: spot },
      );
      mark(side, mate(p1, assist), [[0, p1], [0.2, p1], [0.48, p3]]);
      mark(side, mate(p2), [[0, p2], [0.38, p2], [SHOT_AT, at(20, p2.y - sg * 4)]]);
      mark(side, shooter, [[0, at(22, MID - sg * 7)], [0.45, at(19, MID - sg * 4)], [SHOT_AT, behind(spot, 1)]]);
      break;
    }
  }

  legs.push({ from: SHOT_AT, to: RESULT_AT, b: end, lift: lift + extraLift, curve });
  if (after) legs.push(after);
  mark(other, 0, keeperPath ?? [[0, raw(1.6, MID)], [SHOT_AT, raw(1.8, MID + (spot.y - MID) * 0.12)], [RESULT_AT, keeperTo]]);

  return {
    side, play, outcome, shooter, caption, ball: legs, marks, end, held,
    label: ev.playerId !== undefined ? (pm.get(ev.playerId)?.last ?? '') : '',
  };
}

/** Où est le ballon à l'instant u de la scène, et à quelle hauteur. */
function ballAt(sc: Script, u: number, sim: Sim): { p: Pt; z: number } {
  let cur: Leg | null = null;
  for (const leg of sc.ball) {
    if (u >= leg.from) cur = leg;
    else break;
  }
  if (!cur) return { p: sim.ball, z: 0 };
  if (cur.carry !== undefined) {
    if (u > cur.to) return { p: sim.ball, z: 0 };
    const q = sim.pos[sc.side][cur.carry];
    return q ? { p: { x: q.x + (sc.side === 0 ? 1.2 : -1.2), y: q.y }, z: 0 } : { p: sim.ball, z: 0 };
  }
  if (!cur.b) return { p: sim.ball, z: 0 };
  cur.a ??= { ...sim.ball };
  const t = clamp((u - cur.from) / Math.max(1e-6, cur.to - cur.from), 0, 1);
  const k = cur.smooth ? ease(t) : t;
  let x = lerp(cur.a.x, cur.b.x, k);
  let y = lerp(cur.a.y, cur.b.y, k);
  if (cur.curve) {
    const d = Math.max(1, dist(cur.a, cur.b));
    const bend = cur.curve * Math.sin(Math.PI * t);
    x += (-(cur.b.y - cur.a.y) / d) * bend;
    y += ((cur.b.x - cur.a.x) / d) * bend;
  }
  return { p: { x, y }, z: (cur.lift ?? 0) * 4 * t * (1 - t) };
}

export function Pitch2D({ m, pm, colors, scene, active, speed, share, me, off, events }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  // Les valeurs lues par la boucle d'animation, toujours à jour sans relancer la boucle.
  const live = useRef({ m, pm, colors, scene, active, speed, share, me, off, events });
  live.current = { m, pm, colors, scene, active, speed, share, me, off, events };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fit = (): void => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    const start = live.current.m;
    const centre = (): Pt => ({ x: W / 2, y: MID });
    const sim: Sim = (simRef.current ??= {
      pos: start.teams.map((t, s) => t.on.map((_, i) => basePos(s as 0 | 1, slotsOf(t.tactic.formation), i))),
      ball: centre(),
      z: 0,
      from: centre(),
      pass: 1,
      passDur: 0.38,
      passLift: 0,
      longNext: false,
      carrier: { side: 0, idx: liveIdx(start.teams[0].on, live.current.off[0], start.teams[0].on.length - 1) },
      nextPass: 0.6,
      sceneId: -1,
      sceneAt: 0,
      script: null,
      trail: [],
      confetti: [],
      burst: false,
      last: performance.now(),
      // Un joueur déjà expulsé quand le terrain s'affiche n'y est plus.
      leaving: new Map(live.current.off.flat().map((id) => [id, 0])),
      seen: live.current.events.length,
      cards: [],
      hurt: [],
      ghosts: [],
      reset: 0,
      net: null,
    });

    /** Chaque équipe retourne dans son camp, puis `side` donne l'engagement au centre. */
    const kickOff = (side: 0 | 1, seconds: number): void => {
      const on = live.current.m.teams[side].on;
      sim.reset = calm ? 0.01 : seconds;
      sim.carrier = { side, idx: liveIdx(on, live.current.off[side], on.length - 1) };
      sim.ball = centre();
      sim.from = centre();
      sim.z = 0;
      sim.pass = 1;
      sim.nextPass = 0.5;
      sim.longNext = false;
    };

    /** Les nouveaux événements du match : cartons, blessures, changements, mi-temps. */
    const readEvents = (): void => {
      const L = live.current;
      const evs = L.events;
      if (evs.length < sim.seen) sim.seen = evs.length;
      // Le match vient d'être joué en accéléré : rien à animer, on se met à jour.
      if (evs.length - sim.seen > 4) sim.seen = evs.length;
      while (sim.seen < evs.length) {
        const e = evs[sim.seen++];
        if (e.side === -1) {
          if (e.type === 'half') kickOff(1, 1.6);
          continue;
        }
        const s = e.side;
        const id = e.playerId;
        if (id === undefined || calm) continue;
        if (e.type === 'yellow') sim.cards.push({ id, side: s, life: 2.6 });
        else if (e.type === 'injury') sim.hurt.push({ id, side: s, life: 3.2 });
        else if (e.type === 'sub') {
          // Le remplacé regagne le banc ; le remplaçant entre depuis la ligne de touche et court à son poste.
          const idx = L.m.teams[s].on.indexOf(id);
          const q = sim.pos[s][idx];
          if (idx >= 0 && q) {
            sim.ghosts.push({ x: q.x, y: q.y, side: s, keeper: idx === 0, life: 1 });
            sim.pos[s][idx] = { x: W / 2 + (s === 0 ? -9 : 9), y: H + 1.2 };
          }
        }
      }
    };

    /** Fin d'une scène : engagement après un but, sinon le gardien ou un défenseur relance. */
    const endScene = (sc: Script): void => {
      const L = live.current;
      const other = (sc.side === 0 ? 1 : 0) as 0 | 1;
      const theirs = L.m.teams[other].on;
      sim.script = null;
      sim.trail = [];
      sim.z = 0;
      if (sc.outcome === 'goal') {
        kickOff(other, 1.5);
        return;
      }
      const keeper = liveIdx(theirs, L.off[other], 0);
      if (sc.outcome === 'miss') {
        // Sortie de but : le ballon est posé dans la surface, et le gardien dégage loin devant.
        sim.ball = { x: sc.side === 0 ? W - 5.5 : 5.5, y: MID + (sc.end.y > MID ? 4 : -4) };
        sim.carrier = { side: other, idx: keeper };
        sim.longNext = true;
      } else if (sc.held) {
        sim.carrier = { side: other, idx: keeper };
        sim.longNext = true;
      } else {
        // Ballon repoussé : le défenseur le plus proche s'en empare.
        let best = keeper;
        let bd = Infinity;
        for (const i of fieldLive(theirs, L.off[other])) {
          const d = dist(sim.pos[other][i] ?? sim.ball, sim.ball);
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
        sim.carrier = { side: other, idx: best };
        sim.longNext = false;
      }
      sim.from = { ...sim.ball };
      sim.pass = 0;
      sim.passDur = 0.3;
      sim.passLift = 0;
      sim.nextPass = 0.9;
    };

    let raf = 0;
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      const L = live.current;
      const dt = clamp((now - sim.last) / 1000, 0, 0.05);
      sim.last = now;
      const time = now / 1000;
      const pace = Math.sqrt(L.speed);

      readEvents();

      // --- Début ou fin d'une scène ---
      if (L.scene && L.scene.id !== sim.sceneId) {
        sim.sceneId = L.scene.id;
        sim.sceneAt = now;
        sim.reset = 0;
        sim.script = buildScript(L.scene.ev, L.m, L.pm, sim, L.off);
        sim.trail = [];
        sim.burst = false;
      } else if (!L.scene && sim.script) {
        endScene(sim.script);
      }

      const sc = sim.script;
      const u = sc && L.scene ? clamp((now - sim.sceneAt) / L.scene.ms, 0, 1) : 0;
      /** Après un but, toute l'équipe fête son buteur jusqu'à la fin de la scène. */
      const party = !!sc && sc.outcome === 'goal' && u >= RESULT_AT && !calm;

      // --- Le ballon ---
      if (sc) {
        const b = ballAt(sc, u, sim);
        sim.ball = b.p;
        sim.z = b.z;
        if (u >= SHOT_AT && u < RESULT_AT) sim.trail.push({ x: b.p.x, y: b.p.y - b.z * 0.55 });
        if (u >= RESULT_AT && !sim.burst) {
          sim.burst = true;
          if (sc.outcome === 'goal') {
            sim.net = { side: sc.side, y: sc.end.y, life: 1 };
            if (!calm && sc.side === L.me) {
              const palette = [L.colors[sc.side][0], L.colors[sc.side][1], '#ffffff', '#ffc857'];
              for (let i = 0; i < 70; i++) {
                const ang = Math.random() * Math.PI * 2;
                const v = 8 + Math.random() * 26;
                sim.confetti.push({
                  x: sc.end.x, y: sc.end.y,
                  vx: Math.cos(ang) * v - (sc.side === 0 ? 14 : -14),
                  vy: Math.sin(ang) * v,
                  life: 1.2 + Math.random() * 0.8,
                  color: palette[i % palette.length],
                });
              }
            }
          }
        }
      } else if (L.m.minute === 0 || sim.reset > 0) {
        // Avant le coup d'envoi ou un engagement : le ballon attend au centre.
        // L'engagement partira du rond central, vers le joueur qui le donne.
        sim.ball = centre();
        sim.z = 0;
        sim.from = centre();
        sim.pass = 0;
        sim.passDur = 0.45;
        sim.passLift = 0;
        if (sim.reset > 0) sim.reset = Math.max(0, sim.reset - dt * pace);
      } else {
        const team = L.m.teams[sim.carrier.side];
        // Le porteur du ballon vient d'être expulsé (ou de sortir) : un coéquipier reprend le ballon.
        sim.carrier.idx = liveIdx(team.on, L.off[sim.carrier.side], sim.carrier.idx);
        const holder = sim.pos[sim.carrier.side][sim.carrier.idx];
        const dir = sim.carrier.side === 0 ? 1 : -1;
        const target = { x: holder.x + dir * 1.3, y: holder.y };
        if (sim.pass < 1) {
          sim.pass = Math.min(1, sim.pass + dt / (sim.passDur / pace));
          sim.ball = { x: lerp(sim.from.x, target.x, ease(sim.pass)), y: lerp(sim.from.y, target.y, ease(sim.pass)) };
          sim.z = sim.passLift * 4 * sim.pass * (1 - sim.pass);
        } else {
          sim.ball = target;
          sim.z = 0;
        }
        if (L.active && !L.m.finished) {
          sim.nextPass -= dt * pace;
          if (sim.nextPass <= 0) {
            // Nouvelle passe : le ballon change parfois de camp, selon qui contrôle le jeu.
            let side = sim.carrier.side;
            const long = sim.longNext;
            sim.longNext = false;
            if (!long && Math.random() < 0.3) side = Math.random() < L.share ? 0 : 1;
            const d2 = side === 0 ? 1 : -1;
            const depth = side === 0 ? sim.ball.x / W : 1 - sim.ball.x / W;
            const mates = L.m.teams[side].on;
            let best = 1;
            let bestScore = -Infinity;
            sim.pos[side].forEach((p, i) => {
              if (i === 0 || (side === sim.carrier.side && i === sim.carrier.idx)) return;
              if (i >= mates.length || L.off[side].includes(mates[i])) return;
              const gap = dist(p, sim.ball);
              let score: number;
              if (long) {
                // Dégagement du gardien : loin devant, vers un milieu ou un attaquant.
                score = (p.x - sim.ball.x) * d2 * 0.05 + Math.random() * 1.2 - Math.abs(gap - 42) * 0.02;
              } else {
                const near = side === sim.carrier.side ? 1 / (1 + gap / 18) : 1 / (1 + gap / 6);
                // Plus l'équipe est haut sur le terrain, plus elle ressort le ballon vers l'arrière.
                const forward = (p.x - sim.ball.x) * d2 * (depth > 0.72 ? -0.02 : 0.012);
                // De temps en temps, un changement d'aile vers un joueur démarqué.
                const sw = side === sim.carrier.side && Math.abs(p.y - sim.ball.y) > 30 ? Math.random() * 0.35 : 0;
                score = near + forward + sw + Math.random() * 0.5;
              }
              if (score > bestScore) {
                bestScore = score;
                best = i;
              }
            });
            const reach = dist(sim.pos[side][best] ?? sim.ball, sim.ball);
            sim.carrier = { side, idx: best };
            sim.from = { ...sim.ball };
            sim.pass = 0;
            // Une longue passe monte en l'air et met plus de temps à arriver.
            sim.passLift = long ? 6 : reach > 26 ? reach * 0.13 : 0;
            sim.passDur = 0.38 + Math.max(0, reach - 14) * 0.016;
            sim.nextPass = 0.7 + Math.random() * 0.7 + (sim.passDur - 0.38);
          }
        }
      }

      // --- Les joueurs ---
      const rate = 1 - Math.exp(-dt * (sc ? 5 : 3.2));
      const fast = 1 - Math.exp(-dt * 9 * pace);
      const still = L.m.minute === 0 || sim.reset > 0;
      for (const s of [0, 1] as const) {
        const team = L.m.teams[s];
        const slots = slotsOf(team.tactic.formation);
        while (sim.pos[s].length < team.on.length) sim.pos[s].push(basePos(s, slots, sim.pos[s].length));
        let presser = -1;
        let pressDist = Infinity;
        const hasBall = sc ? sc.side === s : sim.carrier.side === s;
        const scripted = new Map<number, Path>();
        if (sc) for (const mk of sc.marks) if (mk.side === s) scripted.set(mk.idx, mk.path);
        team.on.forEach((id, i) => {
          const p = sim.pos[s][i];
          if (L.off[s].includes(id)) {
            // Expulsé : il regagne la ligne de touche, côté bancs, puis disparaît. Son équipe joue avec un joueur de moins.
            const left = calm ? 0 : Math.max(0, (sim.leaving.get(id) ?? 1) - dt / LEAVE_S);
            sim.leaving.set(id, left);
            const out = 1 - Math.exp(-dt * 1.6);
            p.x = lerp(p.x, W / 2 + (s === 0 ? -7 : 7), out);
            p.y = lerp(p.y, H + 1, out);
            return;
          }
          const base = basePos(s, slots, i);
          const path = scripted.get(i);
          let tx: number;
          let ty: number;
          let k = rate;
          let loose = false;
          if (party && sc) {
            // Le buteur file vers le poteau de corner, ses coéquipiers lui courent après ; les autres restent sur place.
            const mine = sc.side === s;
            const corner = { x: s === 0 ? W - 7 : 7, y: sc.end.y > MID ? H - 6 : 6 };
            const hero = sim.pos[sc.side][sc.shooter] ?? corner;
            if (mine && i === sc.shooter) [tx, ty] = [corner.x, corner.y];
            else if (mine && i > 0) [tx, ty] = [hero.x + Math.cos(i * 2.1) * 2.6, hero.y + Math.sin(i * 2.1) * 2.6];
            else [tx, ty] = [p.x, p.y];
            k = 1 - Math.exp(-dt * 2.4 * pace);
          } else if (path) {
            const q = along(path, u);
            [tx, ty] = [q.x, q.y];
            k = fast;
            loose = true;
          } else if (still) {
            // Chacun dans son camp, à son poste.
            tx = s === 0 ? Math.min(base.x, W / 2 - 1.5) : Math.max(base.x, W / 2 + 1.5);
            ty = base.y;
          } else {
            const f = FOLLOW[slots[i]];
            tx = base.x + (sim.ball.x - W / 2) * f + (hasBall ? (s === 0 ? 4 : -4) * (slots[i] === 'G' ? 0 : 1) : 0);
            ty = base.y + (sim.ball.y - MID) * (slots[i] === 'G' ? 0.08 : 0.22);
            if (!calm && L.active) {
              tx += Math.sin(time * 0.9 + i * 1.7 + s) * 0.9;
              ty += Math.cos(time * 0.7 + i * 2.3 + s) * 0.9;
            }
            if (!sc && !hasBall && i > 0) {
              const d = dist(p, sim.ball);
              if (d < pressDist) {
                pressDist = d;
                presser = i;
              }
            }
            if (!sc && hasBall && i === sim.carrier.idx) tx += s === 0 ? 2.5 : -2.5;
          }
          // Un joueur mis en scène peut sortir un peu du terrain (le tireur de corner) ; les autres restent dedans.
          p.x = lerp(p.x, loose ? clamp(tx, -2.4, W + 2.4) : clamp(tx, 1, W - 1), k);
          p.y = lerp(p.y, loose ? clamp(ty, -1.4, H + 1.4) : clamp(ty, 1.5, H - 1.5), k);
        });
        // Le défenseur le plus proche va presser le porteur du ballon.
        if (presser > 0 && L.active) {
          const p = sim.pos[s][presser];
          p.x = lerp(p.x, sim.ball.x, rate * 0.7);
          p.y = lerp(p.y, sim.ball.y, rate * 0.7);
        }
      }

      // --- Les effets : confettis, filets, cartons, blessés, remplacés ---
      for (const c of sim.confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vx *= 0.96;
        c.vy = c.vy * 0.96 + 12 * dt;
        c.life -= dt;
      }
      sim.confetti = sim.confetti.filter((c) => c.life > 0);
      if (sim.net) {
        sim.net.life -= dt / 1.4;
        if (sim.net.life <= 0) sim.net = null;
      }
      for (const c of sim.cards) c.life -= dt;
      sim.cards = sim.cards.filter((c) => c.life > 0);
      for (const h of sim.hurt) h.life -= dt;
      sim.hurt = sim.hurt.filter((h) => h.life > 0);
      for (const q of sim.ghosts) {
        const out = 1 - Math.exp(-dt * 1.8);
        q.x = lerp(q.x, W / 2 + (q.side === 0 ? -6 : 6), out);
        q.y = lerp(q.y, H + 1.2, out);
        q.life -= dt / 2.2;
      }
      sim.ghosts = sim.ghosts.filter((q) => q.life > 0);

      draw(g, canvas, sim, L, u, time);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="pitch2d" role="img" aria-label="Terrain vu du dessus : animation du match. Les actions sont décrites dans le fil du match." />;
}

function draw(g: CanvasRenderingContext2D, canvas: HTMLCanvasElement, sim: Sim, L: Props, u: number, time: number): void {
  const k = canvas.width / (W + 2 * MARGIN_X);
  g.setTransform(k, 0, 0, k, MARGIN_X * k, MARGIN_Y * k);
  g.clearRect(-MARGIN_X, -MARGIN_Y, W + 2 * MARGIN_X, H + 2 * MARGIN_Y);
  const px = 1 / k;
  const chalk = 'rgba(255,255,255,0.55)';
  const line = Math.max(0.25, 1.5 * px);

  // Pelouse en bandes
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i % 2 === 0 ? '#1f7a45' : '#1b6e3e';
    g.fillRect((i * W) / 10, 0, W / 10 + px, H);
  }

  // Lignes
  g.strokeStyle = chalk;
  g.lineWidth = line;
  g.strokeRect(0, 0, W, H);
  g.beginPath();
  g.moveTo(W / 2, 0);
  g.lineTo(W / 2, H);
  g.moveTo(W / 2 + 9.15, MID);
  g.arc(W / 2, MID, 9.15, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(W / 2, MID, 0.45, 0, Math.PI * 2);
  g.fillStyle = chalk;
  g.fill();
  for (const side of [0, 1] as const) {
    const x0 = side === 0 ? 0 : W;
    const d = side === 0 ? 1 : -1;
    g.strokeStyle = chalk;
    g.lineWidth = line;
    g.strokeRect(Math.min(x0, x0 + d * 16.5), MID - 20.15, 16.5, 40.3);
    g.strokeRect(Math.min(x0, x0 + d * 5.5), MID - 9.16, 5.5, 18.32);
    g.beginPath();
    g.arc(x0 + d * 11, MID, 0.4, 0, Math.PI * 2);
    g.fillStyle = chalk;
    g.fill();
    // L'arc de cercle de la surface, et les arcs de corner.
    const open = Math.acos(5.5 / 9.15);
    g.beginPath();
    g.arc(x0 + d * 11, MID, 9.15, side === 0 ? -open : Math.PI - open, side === 0 ? open : Math.PI + open);
    g.stroke();
    for (const cy of [0, H]) {
      const from = side === 0 ? (cy === 0 ? 0 : -Math.PI / 2) : cy === 0 ? Math.PI / 2 : Math.PI;
      g.beginPath();
      g.arc(x0, cy, 1, from, from + Math.PI / 2);
      g.stroke();
      // Le fanion du poteau de corner.
      const up = cy === 0 ? -1 : 1;
      g.fillStyle = '#ffc857';
      g.beginPath();
      g.moveTo(x0, cy);
      g.lineTo(x0 - d * 1.2, cy + up * 0.4);
      g.lineTo(x0, cy + up * 0.9);
      g.fill();
    }
    // Le but et ses filets ; ils blanchissent un instant quand le ballon y entre.
    const gx0 = Math.min(x0, x0 - d * 2.2);
    const shake = sim.net && sim.net.side !== side ? sim.net.life : 0;
    g.fillStyle = `rgba(255,255,255,${0.14 + 0.5 * shake})`;
    g.fillRect(gx0, MID - 3.66, 2.2, 7.32);
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = Math.max(0.1, px);
    g.beginPath();
    for (let j = 1; j < 3; j++) {
      g.moveTo(gx0 + (2.2 * j) / 3, MID - 3.66);
      g.lineTo(gx0 + (2.2 * j) / 3, MID + 3.66);
    }
    for (let j = 1; j < 6; j++) {
      g.moveTo(gx0, MID - 3.66 + (7.32 * j) / 6);
      g.lineTo(gx0 + 2.2, MID - 3.66 + (7.32 * j) / 6);
    }
    g.stroke();
    g.strokeStyle = chalk;
    g.lineWidth = line;
    g.strokeRect(gx0, MID - 3.66, 2.2, 7.32);
    if (shake > 0 && sim.net) {
      // Le filet se creuse là où le ballon a frappé.
      g.beginPath();
      g.arc(x0 - d * 2.2, sim.net.y, 0.4 + 1.1 * shake, 0, Math.PI * 2);
      g.fillStyle = `rgba(255,255,255,${0.6 * shake})`;
      g.fill();
    }
  }

  // Traînée du tir
  if (sim.trail.length > 1) {
    g.beginPath();
    g.moveTo(sim.trail[0].x, sim.trail[0].y);
    for (const p of sim.trail) g.lineTo(p.x, p.y);
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = 0.5;
    g.stroke();
  }

  const kit = kits(L.colors);
  const radius = Math.max(1.5, 5.5 * px);
  const sc = sim.script;
  const dot = (x: number, y: number, s: 0 | 1, keeper: boolean, rx = radius, ry = radius): void => {
    // L'ombre du joueur, puis son maillot.
    g.beginPath();
    g.ellipse(x + 0.3, y + 0.45, rx, ry * 0.9, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fill();
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = keeper ? '#111827' : kit[s][0];
    g.fill();
    g.lineWidth = Math.max(0.35, 2 * px);
    g.strokeStyle = keeper ? kit[s][0] : kit[s][1];
    g.stroke();
  };

  // Les remplacés qui regagnent le banc
  for (const q of sim.ghosts) {
    g.globalAlpha = clamp(q.life * 2, 0, 1);
    dot(q.x, q.y, q.side, q.keeper);
  }
  g.globalAlpha = 1;

  // Joueurs
  for (const s of [0, 1] as const) {
    sim.pos[s].forEach((p, i) => {
      if (i >= L.m.teams[s].on.length) return;
      const id = L.m.teams[s].on[i];
      const sent = L.off[s].includes(id);
      const left = sent ? (sim.leaving.get(id) ?? 1) : 1;
      // Un expulsé sorti du terrain n'est plus dessiné : on ne voit plus que ses coéquipiers.
      if (left <= 0) return;
      g.globalAlpha = Math.min(1, left * 2.5);
      const star = !sent && sc && sc.side === s && i === sc.shooter;
      if (star) {
        g.beginPath();
        g.arc(p.x, p.y, radius + 1.1 + Math.sin(u * 20) * 0.25, 0, Math.PI * 2);
        g.strokeStyle = '#ffc857';
        g.lineWidth = 0.5;
        g.stroke();
      }
      // Le gardien qui plonge s'allonge de tout son long ; un joueur blessé est à terre.
      const diving = !!sc && s !== sc.side && i === 0 && u > SHOT_AT + 0.06 && sc.play !== 'through';
      const down = sim.hurt.some((h) => h.id === id);
      if (diving) dot(p.x, p.y, s, true, radius * 0.8, radius * 1.75);
      else if (down) dot(p.x, p.y, s, i === 0, radius * 1.45, radius * 0.75);
      else dot(p.x, p.y, s, i === 0);
      if (sent) {
        // Le carton rouge l'accompagne jusqu'à la sortie.
        g.fillStyle = '#e11d48';
        g.fillRect(p.x + radius * 0.5, p.y - radius * 2.1, radius * 0.9, radius * 1.3);
      }
      g.globalAlpha = 1;
      const card = sim.cards.find((c) => c.id === id);
      if (card) {
        // Carton jaune brandi au-dessus du joueur averti.
        g.globalAlpha = clamp(card.life * 2, 0, 1);
        g.fillStyle = '#facc15';
        g.fillRect(p.x + radius * 0.5, p.y - radius * 2.2 - Math.min(1, 2.6 - card.life) * 0.6, radius * 0.9, radius * 1.3);
        g.globalAlpha = 1;
      }
      if (down) {
        // Une croix de soigneur clignote au-dessus du blessé.
        const c = radius * 0.9;
        g.globalAlpha = 0.55 + 0.45 * Math.sin(time * 9);
        g.fillStyle = '#ffffff';
        g.fillRect(p.x - c * 0.25, p.y - radius * 2.6, c * 0.5, c * 1.4);
        g.fillRect(p.x - c * 0.7, p.y - radius * 2.6 + c * 0.45, c * 1.4, c * 0.5);
        g.globalAlpha = 1;
      }
    });
  }

  // Nom du tireur
  if (sc && sc.label && sim.pos[sc.side][sc.shooter]) {
    const p = sim.pos[sc.side][sc.shooter];
    const size = Math.max(2.4, 12 * px);
    g.font = `700 ${size}px system-ui, sans-serif`;
    g.textAlign = 'center';
    const tx = clamp(p.x, 12, W - 12);
    const ty = p.y < 8 ? p.y + radius + size + 0.6 : p.y - radius - 1.2;
    g.lineWidth = size * 0.28;
    g.strokeStyle = 'rgba(6,20,13,0.85)';
    g.strokeText(sc.label, tx, ty);
    g.fillStyle = '#ffffff';
    g.fillText(sc.label, tx, ty);
  }

  // Ballon : son ombre reste au sol, lui monte et grossit quand il est en l'air.
  const br = Math.max(0.8, 3.2 * px);
  g.beginPath();
  g.ellipse(sim.ball.x + 0.25 + sim.z * 0.12, sim.ball.y + 0.35, br * (1 + sim.z * 0.04), br * 0.85, 0, 0, Math.PI * 2);
  g.fillStyle = `rgba(0,0,0,${Math.max(0.14, 0.35 - sim.z * 0.03)})`;
  g.fill();
  g.beginPath();
  g.arc(sim.ball.x, sim.ball.y - sim.z * 0.55, br * (1 + sim.z * 0.09), 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  g.lineWidth = Math.max(0.2, px);
  g.strokeStyle = '#0b1712';
  g.stroke();

  // Le nom du coup de pied arrêté, en haut du terrain
  if (sc && sc.caption && u < RESULT_AT) {
    const size = Math.max(2.8, 13 * px);
    g.font = `800 ${size}px system-ui, sans-serif`;
    g.textAlign = 'center';
    const text = sc.caption.toUpperCase();
    const w = g.measureText(text).width + size * 1.4;
    g.globalAlpha = clamp(u * 8, 0, 1) * 0.92;
    g.fillStyle = 'rgba(6,20,13,0.82)';
    g.fillRect(W / 2 - w / 2, 1.6, w, size * 1.7);
    g.fillStyle = '#ffc857';
    g.fillText(text, W / 2, 1.6 + size * 1.22);
    g.globalAlpha = 1;
  }

  // Confettis
  for (const c of sim.confetti) {
    g.globalAlpha = clamp(c.life, 0, 1);
    g.fillStyle = c.color;
    g.fillRect(c.x, c.y, 1.1, 0.7);
  }
  g.globalAlpha = 1;
}
