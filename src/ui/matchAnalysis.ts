// L'analyse d'un match, tirée de son fichier rejouable (replay.ts) : les chiffres des deux équipes, la carte des tirs et
// les buts attendus au fil du match, la place de chaque joueur (cartes de chaleur), le réseau de passes, et les chiffres
// de chaque joueur. Elle sert à la fin du match comme à la relecture d'un match exporté.
//
// Le fichier d'un match joué par le noyau spatial dit tout : la place des 22 joueurs cinq fois par seconde, le ballon
// vingt-cinq fois par seconde, chaque frappe (passe, centre, tir, dégagement : qui, quand) et chaque geste sans frappe
// (contrôle, tacle, arrêt). Une passe est réussie quand le premier à toucher le ballon ensuite (d'une frappe ou d'un
// contrôle) est un coéquipier. Les fichiers des autres matchs (le moteur par temps forts) n'ont ni frappes ni gestes :
// leur analyse s'en tient aux chiffres et aux tirs.
// Rien ici ne touche au navigateur : on peut le lancer dans les tests.

import type { Pos } from '../core/types';
import type { MatchFile, Spot } from './replay';

/** Le terrain, en mètres (voir `MatchFile.pitch`). */
export const PITCH = { length: 105, width: 68 };
/** Les cases des cartes de chaleur : 42 × 28, soit 2,5 m sur 2,4 m. */
export const HEAT = { cols: 42, rows: 28 };
/** Un déplacement plus rapide que cela entre deux images est un saut de la mise en scène, pas une course (m/s). */
const TELEPORT = 12;
/** Une passe dont personne ne touche le ballon dans ce délai ne compte pas (secondes). */
const PASS_WINDOW = 20;

export type ShotOutcome = 'goal' | 'save' | 'miss' | 'post';

/** Un tir : où il est parti (mètres, dans le repère du terrain), quand, par qui, ce qu'il valait et ce qu'il a donné. */
export interface ShotMark {
  side: 0 | 1;
  playerId?: number;
  minute: number;
  x: number;
  y: number;
  xg: number;
  outcome: ShotOutcome;
}

/** Les chiffres d'une équipe. `null` : le fichier ne permet pas de les tirer (un match qui n'a pas été joué par le noyau). */
export interface TeamFigures {
  possession: number;
  shots: number;
  onTarget: number;
  goals: number;
  xg: number;
  passes: number | null;
  passesOk: number | null;
  corners: number | null;
  tackles: number | null;
  saves: number | null;
  yellows: number;
  reds: number;
  /** Mètres parcourus par toute l'équipe. */
  distance: number | null;
}

/** Les chiffres d'un joueur, et sa place moyenne (son équipe attaquant vers la droite). */
export interface PlayerFigures {
  id: number;
  side: 0 | 1;
  name: string;
  pos: Pos | null;
  minutes: number;
  distance: number;
  passes: number;
  passesOk: number;
  shots: number;
  goals: number;
  xg: number;
  tackles: number;
  saves: number;
  /** Sa place moyenne sur le terrain, son équipe attaquant vers la droite ; `null` s'il n'a pas joué. */
  at: [number, number] | null;
}

/** Les passes réussies entre deux joueurs d'une équipe, dans les deux sens. */
export interface PassLink {
  a: number;
  b: number;
  count: number;
}

export interface MatchAnalysis {
  /** Le match a été joué par le noyau : passes, chaleur, distances et gestes sont connus. */
  detailed: boolean;
  minutes: number;
  teams: [TeamFigures, TeamFigures];
  shots: ShotMark[];
  /** Les buts attendus cumulés de chaque équipe, minute après minute (indice 0 : le coup d'envoi). */
  xgByMinute: [number[], number[]];
  players: PlayerFigures[];
  links: [PassLink[], PassLink[]];
  /** La présence de chaque joueur, case par case (`HEAT`), son équipe attaquant vers la droite : des secondes. */
  heat: Map<number, Float32Array>;
}

const SHOT_TYPES = new Set(['goal', 'save', 'miss', 'post']);
/** Les gestes qui disent qui a le ballon : un contrôle, une feinte, un arrêt du gardien, un tacle gagné. */
const TOUCHES = new Set(['controle', 'amorti', 'feinte', 'prise', 'parade', 'tacle', 'contre']);

/** Ramène une place du terrain au repère d'une équipe qui attaque vers la droite (l'équipe à l'extérieur est retournée). */
export const facing = (side: 0 | 1, x: number, y: number): [number, number] => (side === 0 ? [x, y] : [PITCH.length - x, PITCH.width - y]);

/** Analyse un match à partir de son fichier. */
export function analyzeMatch(file: MatchFile): MatchAnalysis {
  const minutes = file.match.minutes;
  const kicks = file.kicks ?? [];
  const gestures = file.gestures ?? [];
  const detailed = kicks.length > 0;
  const sides = [0, 1] as const;

  // ---- Les joueurs ----
  const players = new Map<number, PlayerFigures>();
  for (const s of sides) {
    for (const p of file.teams[s].players) {
      players.set(p.id, { id: p.id, side: s, name: p.name, pos: p.position, minutes: 0, distance: 0, passes: 0, passesOk: 0, shots: 0, goals: 0, xg: 0, tackles: 0, saves: 0, at: null });
    }
  }
  const figure = (id: number | undefined): PlayerFigures | undefined => (id === undefined ? undefined : players.get(id));

  // ---- Le ballon à un instant : la piste fine, ou à défaut l'image la plus proche ----
  const ballAt = (t: number): [number, number] => {
    const fine = file.ball;
    if (fine) {
      const k = Math.max(0, Math.min(fine.xyz.length / 3 - 1, Math.round(t * fine.rate)));
      return [fine.xyz[k * 3], fine.xyz[k * 3 + 1]];
    }
    const j = Math.max(0, Math.min(file.frames.length - 1, Math.round(t * file.rate) - 1));
    const f = file.frames[j];
    return f ? [f.ball[0], f.ball[1]] : [PITCH.length / 2, PITCH.width / 2];
  };

  // ---- Les tirs : le dernier coup de pied du tireur avant l'issue dit d'où il est parti ----
  const shotKick = new Set<number>();
  const shots: ShotMark[] = [];
  for (const e of file.events) {
    if (!SHOT_TYPES.has(e.type) || e.side === -1 || e.xg === undefined) continue;
    let k = -1;
    for (let i = 0; i < kicks.length && kicks[i].t <= e.t + 0.1; i++) if (kicks[i].playerId === e.playerId && e.t - kicks[i].t < 4) k = i;
    if (k >= 0) shotKick.add(k);
    const scene = file.scenes.find((sc) => sc.side === e.side && sc.playerId === e.playerId && Math.abs(sc.result - e.t) < 1.5);
    const [x, y] = ballAt(k >= 0 ? kicks[k].t : (scene?.shot ?? e.t));
    shots.push({ side: e.side, playerId: e.playerId, minute: e.minute, x, y, xg: e.xg, outcome: e.type as ShotOutcome });
    const who = figure(e.playerId);
    if (who) {
      who.shots++;
      who.xg += e.xg;
      if (e.type === 'goal') who.goals++;
    }
  }

  // ---- Les buts attendus au fil du match ----
  const xgByMinute: [number[], number[]] = [new Array<number>(minutes + 1).fill(0), new Array<number>(minutes + 1).fill(0)];
  for (const sh of shots) xgByMinute[sh.side][Math.min(minutes, Math.max(1, sh.minute))] += sh.xg;
  for (const s of sides) for (let m = 1; m <= minutes; m++) xgByMinute[s][m] += xgByMinute[s][m - 1];

  // ---- Les passes : réussie si le premier à toucher le ballon ensuite est un coéquipier ----
  const links: [Map<string, PassLink>, Map<string, PassLink>] = [new Map(), new Map()];
  const corners: [number, number] = [0, 0];
  let g = 0;
  for (let i = 0; i < kicks.length; i++) {
    const k = kicks[i];
    if (k.move === 'corner') corners[k.side]++;
    if (shotKick.has(i) || k.move === 'penalty') continue;
    const from = figure(k.playerId);
    if (from) from.passes++;
    // Le premier contact suivant : la frappe d'après, ou un geste qui dit qui a le ballon, s'il vient avant.
    const next = kicks[i + 1];
    while (g < gestures.length && gestures[g].t <= k.t) g++;
    let touch: { side: 0 | 1; playerId: number; t: number; restart: boolean } | null = next ? { side: next.side, playerId: next.playerId, t: next.t, restart: !!next.move } : null;
    for (let j = g; j < gestures.length && (!touch || gestures[j].t < touch.t); j++) {
      const ge = gestures[j];
      if (TOUCHES.has(ge.move) && ge.playerId !== k.playerId) {
        touch = { side: ge.side, playerId: ge.playerId, t: ge.t, restart: false };
        break;
      }
    }
    // Ballon sorti (la frappe d'après est une remise en jeu), perdu, ou resté sans personne : manquée.
    if (!touch || touch.restart || touch.side !== k.side || touch.playerId === k.playerId || touch.t - k.t > PASS_WINDOW) continue;
    if (from) from.passesOk++;
    const [a, b] = k.playerId < touch.playerId ? [k.playerId, touch.playerId] : [touch.playerId, k.playerId];
    const key = `${a}-${b}`;
    const link = links[k.side].get(key) ?? { a, b, count: 0 };
    link.count++;
    links[k.side].set(key, link);
  }

  // ---- Les gestes : les tacles ; et les arrêts, des tirs seulement (le gardien capte aussi des centres) : le geste du
  // gardien qui suit de près un tir arrêté ----
  for (const ge of gestures) {
    const who = figure(ge.playerId);
    if (who && (ge.move === 'tacle' || ge.move === 'contre')) who.tackles++;
  }
  for (const e of file.events) {
    if (e.type !== 'save' || e.side === -1) continue;
    const keeper = gestures.find((ge) => ge.side !== e.side && (ge.move === 'prise' || ge.move === 'parade') && ge.t >= e.t - 3 && ge.t <= e.t + 1);
    const who = figure(keeper?.playerId);
    if (who) who.saves++;
  }

  // ---- Les images : temps de jeu, distance, place moyenne et chaleur. (Pas de sprints : les joueurs du noyau courent
  // à pleine vitesse deux fois plus souvent que de vrais joueurs, et leur compte tromperait.) ----
  const heat = new Map<number, Float32Array>();
  const sum = new Map<number, { x: number; y: number; n: number }>();
  const last = new Map<number, { x: number; y: number; t: number }>();
  const dt = 1 / file.rate;
  const lineups = sides.map((s) => file.lineups.filter((l) => l.side === s).sort((p, q) => p.t - q.t));
  const cursor = [0, 0];
  if (detailed) {
    for (const f of file.frames) {
      for (const s of sides) {
        const ls = lineups[s];
        while (cursor[s] + 1 < ls.length && ls[cursor[s] + 1].t <= f.t) cursor[s]++;
        const ids = ls[cursor[s]]?.players ?? [];
        const spots: Spot[] = s === 0 ? f.home : f.away;
        spots.forEach((spot, i) => {
          const id = ids[i];
          const who = figure(id);
          if (!spot || !who) return;
          who.minutes += dt / 60;
          const [x, y] = facing(s, spot[0], spot[1]);
          const avg = sum.get(id) ?? { x: 0, y: 0, n: 0 };
          avg.x += x;
          avg.y += y;
          avg.n++;
          sum.set(id, avg);
          let grid = heat.get(id);
          if (!grid) heat.set(id, (grid = new Float32Array(HEAT.cols * HEAT.rows)));
          const c = Math.max(0, Math.min(HEAT.cols - 1, Math.floor((x / PITCH.length) * HEAT.cols)));
          const r = Math.max(0, Math.min(HEAT.rows - 1, Math.floor((y / PITCH.width) * HEAT.rows)));
          grid[r * HEAT.cols + c] += dt;
          const before = last.get(id);
          if (before && f.t - before.t <= dt * 1.5) {
            const step = Math.hypot(spot[0] - before.x, spot[1] - before.y);
            if (step / (f.t - before.t) < TELEPORT) who.distance += step;
          }
          last.set(id, { x: spot[0], y: spot[1], t: f.t });
        });
      }
    }
  }
  for (const [id, avg] of sum) {
    const who = players.get(id);
    if (who && avg.n > 0) who.at = [avg.x / avg.n, avg.y / avg.n];
  }
  for (const who of players.values()) {
    who.minutes = Math.round(who.minutes);
    who.distance = Math.round(who.distance);
    who.xg = Math.round(who.xg * 100) / 100;
  }

  // ---- Les chiffres des équipes ----
  const list = [...players.values()];
  const possession = file.match.possession ?? 50;
  const teams = sides.map((s): TeamFigures => {
    const mine = list.filter((p) => p.side === s);
    const total = (k: 'passes' | 'passesOk' | 'tackles' | 'saves' | 'distance'): number | null => (detailed ? mine.reduce((n, p) => n + p[k], 0) : null);
    const sh = shots.filter((x) => x.side === s);
    const cards = (type: string): number => file.events.filter((e) => e.side === s && e.type === type).length;
    return {
      possession: s === 0 ? possession : 100 - possession,
      shots: sh.length,
      onTarget: sh.filter((x) => x.outcome === 'goal' || x.outcome === 'save').length,
      goals: sh.filter((x) => x.outcome === 'goal').length,
      xg: Math.round(sh.reduce((n, x) => n + x.xg, 0) * 100) / 100,
      passes: total('passes'),
      passesOk: total('passesOk'),
      corners: detailed ? corners[s] : null,
      tackles: total('tackles'),
      saves: total('saves'),
      yellows: cards('yellow'),
      reds: cards('red'),
      distance: total('distance'),
    };
  }) as [TeamFigures, TeamFigures];

  return {
    detailed,
    minutes,
    teams,
    shots,
    xgByMinute: [xgByMinute[0].map((v) => Math.round(v * 100) / 100), xgByMinute[1].map((v) => Math.round(v * 100) / 100)],
    players: list.filter((p) => p.minutes > 0 || !detailed),
    links: [[...links[0].values()].sort((p, q) => q.count - p.count), [...links[1].values()].sort((p, q) => q.count - p.count)],
    heat,
  };
}

/**
 * La carte de chaleur de joueurs (toute une équipe, ou un seul), adoucie : chaque case prend un peu de ses voisines, pour
 * qu'elle se lise comme une tache et non comme un damier. De 0 à 1 (la case la plus fréquentée).
 */
export function heatOf(analysis: MatchAnalysis, ids: number[]): Float32Array {
  const { cols, rows } = HEAT;
  const raw = new Float32Array(cols * rows);
  for (const id of ids) {
    const grid = analysis.heat.get(id);
    if (grid) for (let i = 0; i < raw.length; i++) raw[i] += grid[i];
  }
  // Un flou gaussien en deux passes (lignes puis colonnes), d'un rayon de deux cases.
  const kernel = [0.06, 0.24, 0.4, 0.24, 0.06];
  const pass = (src: Float32Array, dx: number, dy: number): Float32Array => {
    const out = new Float32Array(src.length);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let v = 0;
        for (let k = -2; k <= 2; k++) {
          const cc = Math.max(0, Math.min(cols - 1, c + k * dx));
          const rr = Math.max(0, Math.min(rows - 1, r + k * dy));
          v += src[rr * cols + cc] * kernel[k + 2];
        }
        out[r * cols + c] = v;
      }
    }
    return out;
  };
  const soft = pass(pass(raw, 1, 0), 0, 1);
  // L'échelle se règle sur les cases les plus fréquentées, sans laisser une seule d'entre elles (le point du penalty, la
  // place d'un défenseur qui n'a pas bougé) éteindre toutes les autres.
  const sorted = [...soft].filter((v) => v > 0).sort((p, q) => p - q);
  const top = sorted.length > 0 ? sorted[Math.floor(0.97 * (sorted.length - 1))] : 0;
  if (top > 0) for (let i = 0; i < soft.length; i++) soft[i] = Math.min(1, soft[i] / top);
  return soft;
}
