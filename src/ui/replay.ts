// Le match rejouable : un fichier qui contient tout ce qu'il faut pour remontrer un match ailleurs que dans le jeu
// (une autre vue, un autre moteur de rendu) : où sont les 22 joueurs et le ballon dix fois par seconde, les événements,
// les compositions et les occasions mises en scène.
// Le fichier est fabriqué en rejouant le terrain (`pitchSim.ts`) hors de l'écran, avec une horloge et un hasard fixés par
// la graine du match : le même match donne toujours le même fichier, qu'il ait été regardé ou joué en accéléré.
// Rien ici ne touche au navigateur : on peut le lancer dans les tests.

import type { MatchStadium } from '../core/stadium';
import type { MatchEvent, MatchState, PlayerMap } from '../core/match';
import { hashSeed, makeRng, rnd } from '../core/rng';
import { BALL_STRIDE, RATE as SPATIAL_FRAMES, STRIDE, type GestureName, type KickMove, type SpatialLive } from '../core/spatialMatch';
import { DT } from '../core/spatial/ball';
import type { Club, FormationId, Pos } from '../core/types';
import { createSim, H, isStaged, playOf, RESULT_AT, sceneMs, SHOT_AT, shotLift, stepSim, W, type PitchMatch, type PitchProps, type Scene, type Weather } from './pitchSim';

/** Ce que l'écran de match note à chaque minute jouée : qui est sur le terrain, dans quelle formation, et qui tient le jeu. */
export interface LineupStep {
  minute: number;
  on: [number[], number[]];
  formation: [FormationId, FormationId];
  /** Part du jeu contrôlée par l'équipe à domicile (0 à 1). */
  share: number;
}

export const MATCH_FILE = 'coach-express-match';
export const MATCH_FILE_VERSION = 1;
/** Images par seconde dans le fichier ; le terrain, lui, avance cinquante fois par seconde. */
const RATE = 10;
const TICK_MS = 20;
/** Temps d'une minute de match quand rien ne se passe, comme à l'écran à vitesse ×1. */
const MINUTE_MS = 520;
/** Hauteur d'une tête : là où arrive le ballon sur un centre. */
const HEAD = 1.8;

/** Un joueur à un instant : [x, y] en mètres, ou `null` s'il n'est plus sur le terrain (expulsé). */
export type Spot = [number, number] | null;

export interface MatchFile {
  format: typeof MATCH_FILE;
  version: number;
  pitch: { length: number; width: number; unit: 'm'; axes: string };
  /** Images par seconde. */
  rate: number;
  match: {
    title: string;
    weather: Weather;
    /** Le stade : places, part des places occupées et de la tribune des visiteurs (absent des fichiers plus anciens). */
    stadium?: MatchStadium;
    /** Minutes jouées : 90, ou 120 après une prolongation. */
    minutes: number;
    extraTime: boolean;
    score: [number, number];
    penalties: [number, number] | null;
    /** Durée du fichier, en secondes. */
    duration: number;
    /** La part de possession de l'équipe à domicile (%), telle que l'écran de match l'a montrée (absente des fichiers
     * plus anciens). */
    possession?: number;
  };
  /** L'équipe à domicile, puis l'équipe à l'extérieur. */
  teams: { name: string; short: string; colors: [string, string]; players: { id: number; name: string; position: Pos | null }[] }[];
  /** Les compositions, à chaque fois qu'elles changent : les joueurs dans l'ordre de la formation, le gardien d'abord. */
  lineups: { t: number; side: 0 | 1; formation: FormationId; players: number[] }[];
  events: {
    t: number;
    minute: number;
    type: MatchEvent['type'];
    side: 0 | 1 | -1;
    /** 0 = ne compte que dans les statistiques, 1 = notable, 2 = temps fort. */
    weight: 0 | 1 | 2;
    playerId?: number;
    assistId?: number;
    play?: string;
    xg?: number;
    text: string;
  }[];
  /** Les occasions jouées sur le terrain : début, frappe, issue et fin de chaque scène, en secondes. */
  scenes: { t0: number; shot: number; result: number; t1: number; side: 0 | 1; play: string; outcome: MatchEvent['type']; playerId?: number; assistId?: number }[];
  /**
   * Les frappes d'un match joué par le noyau, dans l'ordre du temps (absentes des autres fichiers) : l'instant, le camp,
   * le joueur, un long ballon (centre, tir, dégagement), une tête. La relecture en tire le geste de chaque joueur.
   */
  kicks?: { t: number; side: 0 | 1; playerId: number; long: boolean; head?: boolean; move?: KickMove; lead?: number }[];
  /** Les gestes sans frappe d'un match joué par le noyau, dans l'ordre du temps : le tacle glissé, la chute du joueur fauché, le contrôle du pied, l'amorti de la poitrine, la feinte. */
  gestures?: { t: number; side: 0 | 1; playerId: number; move: GestureName; x?: number; y?: number; z?: number }[];
  /** `home` et `away` suivent l'ordre de la composition en cours (voir `lineups`). */
  frames: { t: number; minute: number; ball: [number, number, number]; home: Spot[]; away: Spot[] }[];
  /**
   * Le ballon, plus finement que dans les images, pour un match joué par le noyau (absent des autres fichiers et des
   * fichiers plus anciens) : `rate` positions par seconde depuis le coup d'envoi, à la suite dans `xyz` (x, y et
   * hauteur, au centimètre). La position d'indice k est prise à k / `rate` secondes.
   */
  ball?: { rate: number; xyz: number[] };
}

export interface MatchSource {
  m: MatchState;
  pm: PlayerMap;
  clubs: readonly [Pick<Club, 'name' | 'short' | 'colors'>, Pick<Club, 'name' | 'short' | 'colors'>];
  title: string;
  weather: Weather;
  stadium?: MatchStadium;
  steps: LineupStep[];
}

const cm = (v: number): number => Math.round(v * 100) / 100;
/** La part de possession de l'équipe à domicile (%), comme l'écran de match la calcule. */
const possessionOf = (m: MatchState): number => (m.minute > 0 ? Math.round((100 * m.poss) / m.minute) : 50);
const sec = (ms: number): number => Math.round(ms) / 1000;

/** Rejoue le match hors de l'écran et en tire le fichier. Le match lui-même n'est pas modifié. */
export function recordMatch(src: MatchSource): MatchFile {
  const { m, pm, clubs } = src;
  const sides = [0, 1] as const;
  // Sans relevé minute par minute (match non suivi par l'écran), on rejoue avec les compositions de fin de match.
  const timeline: LineupStep[] =
    src.steps.length > 1
      ? src.steps
      : Array.from({ length: m.minute + 1 }, (_, minute) => ({
          minute,
          on: [[...m.teams[0].on], [...m.teams[1].on]] as [number[], number[]],
          formation: [m.teams[0].tactic.formation, m.teams[1].tactic.formation] as [FormationId, FormationId],
          share: 0.5,
        }));

  const gen = makeRng(hashSeed(m.seed, 4099));
  const view: PitchMatch = {
    minute: timeline[0].minute,
    finished: false,
    teams: sides.map((s) => ({ on: [...timeline[0].on[s]], tactic: { formation: timeline[0].formation[s] } })),
  };
  const seen: MatchEvent[] = [];
  const off: [number[], number[]] = [[], []];
  const props: PitchProps = {
    m: view, pm, colors: [clubs[0].colors, clubs[1].colors], scene: null, active: false, speed: 1, share: 0.5, me: 0, off, events: seen,
    weather: src.weather, fx: false,
  };
  const sim = createSim(props, () => rnd(gen), 0);

  const file: MatchFile = {
    format: MATCH_FILE,
    version: MATCH_FILE_VERSION,
    pitch: {
      length: W,
      width: H,
      unit: 'm',
      axes:
        "x : de 0 (but de l'équipe à domicile) à 105 (but de l'équipe à l'extérieur) ; y : de 0 à 68, les bancs sont du côté y = 68 ; " +
        "z : hauteur du ballon. L'équipe à domicile attaque vers les x croissants pendant tout le match.",
    },
    rate: RATE,
    match: {
      title: src.title, weather: src.weather, ...(src.stadium && { stadium: src.stadium }), minutes: m.minute, extraTime: m.aet,
      score: [m.teams[0].goals, m.teams[1].goals], penalties: m.pens ? [m.pens[0], m.pens[1]] : null, duration: 0,
      possession: possessionOf(m),
    },
    teams: sides.map((s) => {
      const ids = [...new Set(timeline.flatMap((step) => step.on[s]))];
      return {
        name: clubs[s].name,
        short: clubs[s].short,
        colors: [clubs[s].colors[0], clubs[s].colors[1]],
        players: ids.map((id) => {
          const p = pm.get(id);
          return { id, name: p ? `${p.first} ${p.last}` : `Joueur ${id}`, position: p?.pos ?? null };
        }),
      };
    }),
    lineups: [],
    events: [],
    scenes: [],
    frames: [],
  };

  // --- L'horloge : le terrain avance par pas fixes, et une image sur cinq est gardée ---
  let now = 0;
  let ticks = 0;
  let u = 0;
  const every = 1000 / RATE / TICK_MS;
  const spots = (s: 0 | 1): Spot[] =>
    view.teams[s].on.map((id, i) => {
      const p = sim.pos[s][i];
      if (!p || (off[s].includes(id) && (sim.leaving.get(id) ?? 1) <= 0)) return null;
      return [cm(p.x), cm(p.y)];
    });
  const run = (ms: number): void => {
    for (let n = Math.round(ms / TICK_MS); n > 0; n--) {
      now += TICK_MS;
      u = stepSim(sim, props, now, false).u;
      if (++ticks % every !== 0) continue;
      const sc = sim.script;
      file.frames.push({
        t: sec(now),
        minute: view.minute,
        ball: [cm(sim.ball.x), cm(sim.ball.y), cm(sim.z + (sc && props.scene ? shotLift(sc, u, HEAD) : 0))],
        home: spots(0),
        away: spots(1),
      });
    }
  };

  // --- Les compositions : notées au départ, puis à chaque changement ---
  const known = ['', ''];
  const setLineups = (step: LineupStep): void => {
    for (const s of sides) {
      view.teams[s].on = [...step.on[s]];
      view.teams[s].tactic = { formation: step.formation[s] };
      const key = `${step.formation[s]}:${step.on[s].join()}`;
      if (key === known[s]) continue;
      known[s] = key;
      file.lineups.push({ t: sec(now), side: s, formation: step.formation[s], players: [...step.on[s]] });
    }
  };

  // --- Les événements : une occasion importante est jouée sur le terrain, les autres tombent aussitôt ---
  let cursor = 0;
  let sceneId = 0;
  const reveal = (ev: MatchEvent): void => {
    seen.push(ev);
    if (ev.type === 'red' && ev.side !== -1 && ev.playerId !== undefined) off[ev.side].push(ev.playerId);
    file.events.push({
      t: sec(now), minute: ev.minute, type: ev.type, side: ev.side, weight: ev.weight,
      ...(ev.playerId !== undefined && { playerId: ev.playerId }),
      ...(ev.assistId !== undefined && { assistId: ev.assistId }),
      ...(ev.play !== undefined && { play: ev.play }),
      ...(ev.xg !== undefined && { xg: cm(ev.xg) }),
      text: ev.text,
    });
  };
  const playEvents = (upTo: number, all: boolean): void => {
    while (cursor < m.events.length && (all || m.events[cursor].minute <= upTo)) {
      const ev = m.events[cursor++];
      if (!isStaged(ev) || ev.side === -1) {
        reveal(ev);
        // La mi-temps : les deux équipes regagnent leur camp avant l'engagement.
        if (ev.type === 'half') {
          props.active = false;
          run(1800);
          props.active = true;
        }
        continue;
      }
      const scene: Scene = { id: ++sceneId, ev, ms: sceneMs(ev) };
      const t0 = now;
      props.scene = scene;
      props.active = true;
      // L'issue du tir tombe aux 85 % de la scène ; après un but, l'équipe fête son buteur.
      run(scene.ms * RESULT_AT);
      reveal(ev);
      run(scene.ms * (1 - RESULT_AT) + (ev.type === 'goal' ? 1500 : 0));
      props.scene = null;
      file.scenes.push({
        t0: sec(t0), shot: sec(t0 + scene.ms * SHOT_AT), result: sec(t0 + scene.ms * RESULT_AT), t1: sec(now),
        side: ev.side, play: playOf(ev), outcome: ev.type,
        ...(ev.playerId !== undefined && { playerId: ev.playerId }),
        ...(ev.assistId !== undefined && { assistId: ev.assistId }),
      });
    }
  };

  // --- Le match, minute après minute ---
  setLineups(timeline[0]);
  run(1000);
  playEvents(timeline[0].minute, false);
  for (let i = 1; i < timeline.length; i++) {
    const step = timeline[i];
    setLineups(step);
    view.minute = step.minute;
    props.share = step.share;
    props.active = true;
    run(MINUTE_MS);
    playEvents(step.minute, i === timeline.length - 1);
  }
  view.finished = true;
  props.active = false;
  run(1500);

  file.match.duration = sec(now);
  return file;
}

/** Images par seconde d'un match joué par le noyau spatial : 90 vraies minutes, d'où moins d'images que pour un match mis en scène. */
const SPATIAL_RATE = 5;
/** Positions du ballon par seconde dans le fichier d'un match joué par le noyau : une sur deux de celles du noyau. */
const BALL_RATE = 25;
/** Ce qu'on montre d'une occasion jouée par le noyau : sa préparation avant l'issue, et un peu après. */
const SCENE_BEFORE = 7;
const SCENE_AFTER = 1.3;

/**
 * Le fichier d'un match joué par le noyau spatial : les vraies positions des joueurs et du ballon pendant tout le match,
 * cinq fois par seconde, au décimètre près, avec ses événements et ses compositions. Chaque occasion jouée sur le terrain
 * y devient une scène : les sept secondes qui la préparent, puis son issue.
 */
export function recordSpatialMatch(src: Omit<MatchSource, 'steps'> & { live: SpatialLive }): MatchFile {
  const { m, pm, clubs, live } = src;
  const sides = [0, 1] as const;
  const dm = (v: number): number => Math.round(v * 10) / 10;
  const step = Math.round(SPATIAL_FRAMES / SPATIAL_RATE);
  const F = live.frames;
  const frames: MatchFile['frames'] = [];
  // L'image k du noyau est prise à k dixièmes de seconde ; celle d'indice j du fichier, à (j + 1) / SPATIAL_RATE secondes.
  for (let k = step; k < live.count; k += step) {
    const a = k * STRIDE;
    const t = F[a];
    const spots = (s: 0 | 1): Spot[] =>
      Array.from({ length: 11 }, (_, i) => {
        const x = F[a + 4 + (s * 11 + i) * 2];
        const y = F[a + 5 + (s * 11 + i) * 2];
        return Number.isNaN(x) || Number.isNaN(y) ? null : [dm(x), dm(y)];
      });
    frames.push({ t: Math.round(t * 1000) / 1000, minute: Math.max(1, Math.min(m.minute, Math.floor(t / 60) + 1)), ball: [dm(F[a + 1]), dm(F[a + 2]), dm(F[a + 3])], home: spots(0), away: spots(1) });
  }
  const duration = frames.length > 0 ? frames[frames.length - 1].t : 0;
  // Le ballon, finement : il part du pied et rebondit comme dans le match joué.
  const every = Math.max(1, Math.round(1 / (DT * BALL_RATE)));
  const xyz: number[] = [];
  for (let k = 0; k < live.ballCount && k * DT <= duration + 1e-6; k += every) {
    const a = k * BALL_STRIDE;
    xyz.push(cm(live.balls[a]), cm(live.balls[a + 1]), cm(live.balls[a + 2]));
  }

  // Les événements, dans l'ordre du temps : ceux que le pont a datés gardent leur instant, les autres (une consigne, un
  // changement décidé à la pause) prennent celui de l'événement d'avant.
  let prev = 0;
  const events: MatchFile['events'] = m.events.map((ev) => {
    const t = Math.min(duration, Math.max(prev, ev.t ?? prev));
    prev = t;
    return {
      t: Math.round(t * 1000) / 1000, minute: ev.minute, type: ev.type, side: ev.side, weight: ev.weight,
      ...(ev.playerId !== undefined && { playerId: ev.playerId }),
      ...(ev.assistId !== undefined && { assistId: ev.assistId }),
      ...(ev.play !== undefined && { play: ev.play }),
      ...(ev.xg !== undefined && { xg: cm(ev.xg) }),
      text: ev.text,
    };
  });
  const scenes: MatchFile['scenes'] = m.events
    .filter((ev) => isStaged(ev) && ev.t !== undefined && ev.side !== -1)
    .map((ev) => ({
      t0: Math.max(0, ev.t! - SCENE_BEFORE), shot: ev.shotT ?? ev.t!, result: ev.t!, t1: Math.min(duration, ev.t! + SCENE_AFTER),
      side: ev.side as 0 | 1, play: playOf(ev), outcome: ev.type,
      ...(ev.playerId !== undefined && { playerId: ev.playerId }),
      ...(ev.assistId !== undefined && { assistId: ev.assistId }),
    }));

  const ids = (s: 0 | 1): number[] => [...new Set(live.lineups.filter((l) => l.side === s).flatMap((l) => l.players))];
  return {
    format: MATCH_FILE,
    version: MATCH_FILE_VERSION,
    pitch: {
      length: W,
      width: H,
      unit: 'm',
      axes:
        "x : de 0 (but de l'équipe à domicile) à 105 (but de l'équipe à l'extérieur) ; y : de 0 à 68, les bancs sont du côté y = 68 ; " +
        "z : hauteur du ballon. L'équipe à domicile attaque vers les x croissants pendant tout le match.",
    },
    rate: SPATIAL_RATE,
    ...(xyz.length > 0 && { ball: { rate: Math.round(1 / (DT * every)), xyz } }),
    match: {
      title: src.title, weather: src.weather, ...(src.stadium && { stadium: src.stadium }), minutes: m.minute, extraTime: m.aet,
      score: [m.teams[0].goals, m.teams[1].goals], penalties: m.pens ? [m.pens[0], m.pens[1]] : null, duration,
      possession: possessionOf(m),
    },
    teams: sides.map((s) => ({
      name: clubs[s].name,
      short: clubs[s].short,
      colors: [clubs[s].colors[0], clubs[s].colors[1]],
      players: ids(s).map((id) => {
        const p = pm.get(id);
        return { id, name: p ? `${p.first} ${p.last}` : `Joueur ${id}`, position: p?.pos ?? null };
      }),
    })),
    lineups: live.lineups.map((l) => ({ ...l, t: Math.round(l.t * 1000) / 1000, players: [...l.players] })),
    events,
    scenes,
    kicks: live.kicks
      .filter((k) => k.t <= duration)
      .map((k) => ({ t: Math.round(k.t * 1000) / 1000, side: k.s, playerId: k.id, long: k.long, ...(k.head && { head: true }), ...(k.move && { move: k.move }), ...(k.lead !== undefined && { lead: k.lead }) })),
    gestures: live.gestures
      .filter((g) => g.t <= duration)
      .map((g) => ({ t: Math.round(g.t * 1000) / 1000, side: g.s, playerId: g.id, move: g.name, ...(g.x !== undefined && { x: g.x, y: g.y, z: g.z }) })),
    frames,
  };
}

/** Le nom du fichier : les deux équipes, sans accent ni espace. */
export function matchFileName(file: MatchFile): string {
  const slug = (name: string): string =>
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
  return `${MATCH_FILE}-${slug(file.teams[0].name)}-${slug(file.teams[1].name)}.json`;
}

/** Relit un fichier de match. Un fichier d'une autre sorte, ou d'une version inconnue, est refusé avec un message clair. */
export function parseMatchFile(text: string): MatchFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Ce fichier n'est pas un fichier de match : il est illisible.");
  }
  const file = data as Partial<MatchFile> | null;
  if (!file || file.format !== MATCH_FILE) throw new Error("Ce fichier n'est pas un match de Coach Express.");
  if (file.version !== MATCH_FILE_VERSION) throw new Error(`Ce fichier de match est d'une version inconnue (${String(file.version)}).`);
  if (!Array.isArray(file.frames) || !Array.isArray(file.events) || !Array.isArray(file.teams) || file.teams.length !== 2) {
    throw new Error('Ce fichier de match est incomplet.');
  }
  // Une piste fine du ballon abîmée : on s'en passe, les images suffisent à rejouer le match.
  const fine = file.ball;
  if (fine && !(typeof fine.rate === 'number' && fine.rate > 0 && Array.isArray(fine.xyz) && fine.xyz.length % 3 === 0 && fine.xyz.every((v) => typeof v === 'number'))) delete file.ball;
  return file as MatchFile;
}
