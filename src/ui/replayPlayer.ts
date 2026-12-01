// Le lecteur de match : il relit un fichier de match rejouable (`replay.ts`) et remet le terrain dans l'état où il était
// à n'importe quel instant. Les vues 2D et 3D dessinent alors ce terrain comme en direct, sans rien recalculer :
// tout ce qu'on voit vient du fichier. Rien ici ne touche au navigateur : on peut le lancer dans les tests.

import type { MatchEvent, Play } from '../core/match';
import { clamp, gesturesAt, H, lerp, nextKickIn, RESULT_AT, touchAt, W, type Driver, type Gesture, type Kick, type PitchMatch, type Script, type Sim } from './pitchSim';
import type { MatchFile } from './replay';

/** L'horloge de la relecture : l'instant montré, en secondes depuis le début du fichier. */
export interface ReplayClock {
  t: number;
  playing: boolean;
  /** 1 = vitesse du fichier, 0,25 = ralenti. */
  speed: number;
}

/** Ce que l'écran affiche autour du terrain à un instant donné. */
export interface ReplayView {
  match: PitchMatch;
  score: [number, number];
  /** Les joueurs expulsés de chaque camp. */
  off: [number[], number[]];
  /** Le camp du dernier buteur. */
  scorer: 0 | 1;
  /** Le dernier événement notable. */
  last: MatchFile['events'][number] | null;
}

type FileScene = MatchFile['scenes'][number];

const CAPTION: Partial<Record<string, string>> = { penalty: 'Penalty', freekick: 'Coup franc', fkcross: 'Coup franc', corner: 'Corner' };
/** Durées des effets, comme en direct : filets qui tremblent, carton brandi, joueur à terre, expulsé qui sort. */
const NET_S = 1.4;
const CARD_S = 2.6;
const HURT_S = 3.2;
const LEAVE_S = 2.4;

export interface ReplayPlayer {
  duration: number;
  /** Remet le terrain dans l'état du fichier à l'instant t. Renvoie l'avancement de la scène en cours (0 à 1). */
  fill: (sim: Sim, t: number) => number;
  viewAt: (t: number) => ReplayView;
  /** L'instant où revoir un événement : le début de son action s'il a été joué sur le terrain, deux secondes avant sinon. */
  cueOf: (ev: MatchFile['events'][number]) => number;
  /** Le début de l'occasion suivante (dir = 1) ou précédente (dir = -1), ou `null` s'il n'y en a pas. */
  jump: (t: number, dir: 1 | -1) => number | null;
}

export function createReplayPlayer(file: MatchFile): ReplayPlayer {
  const { frames, rate } = file;
  const duration = file.match.duration;
  const lastName = new Map<number, string>();
  for (const team of file.teams) for (const p of team.players) lastName.set(p.id, p.name.slice(p.name.indexOf(' ') + 1));

  /** La composition d'un camp à l'instant t : la dernière notée avant lui. */
  const lineupAt = (side: 0 | 1, t: number): MatchFile['lineups'][number] => {
    let cur = file.lineups.find((l) => l.side === side)!;
    for (const l of file.lineups) if (l.side === side && l.t < t) cur = l;
    return cur;
  };
  const frameAt = (t: number): MatchFile['frames'][number] => frames[clamp(Math.round(t * rate) - 1, 0, frames.length - 1)];
  // Les frappes, s'il y en a (un match joué par le noyau) : chacune redonne son geste au joueur qui frappe.
  const kicks: Kick[] = (file.kicks ?? []).map((k) => ({ t: k.t, s: k.side, id: k.playerId, long: k.long, head: k.head, move: k.move, lead: k.lead }));
  const gestures: Gesture[] = (file.gestures ?? []).map((g) => ({ t: g.t, s: g.side, id: g.playerId, name: g.move, ...(g.x !== undefined && { x: g.x, y: g.y, z: g.z }) }));

  // Chaque scène du fichier redevient une mise en scène pour les vues : qui frappe, quel coup de pied arrêté, quelle issue.
  const scripts = new Map<FileScene, Script>();
  const scriptOf = (sc: FileScene): Script => {
    let script = scripts.get(sc);
    if (!script) {
      const players = lineupAt(sc.side, sc.shot).players;
      const idx = sc.playerId !== undefined ? players.indexOf(sc.playerId) : -1;
      const end = frameAt(sc.result + 0.1).ball;
      script = {
        side: sc.side,
        play: sc.play as Play,
        outcome: sc.outcome,
        shooter: idx >= 0 ? idx : players.length - 1,
        label: sc.playerId !== undefined ? (lastName.get(sc.playerId) ?? '') : '',
        caption: CAPTION[sc.play] ?? '',
        // La hauteur du tir est déjà dans le fichier.
        rise: 0,
        ball: [],
        marks: [],
        end: { x: end[0], y: end[1] },
        held: false,
      };
      scripts.set(sc, script);
    }
    return script;
  };
  // Les filets : un même objet tant qu'ils tremblent, pour que la vue ne fête chaque but qu'une fois.
  const nets = new Map<FileScene, NonNullable<Sim['net']>>();

  /** Le ballon fin à l'instant t, s'il est dans le fichier : entre les deux positions qui l'encadrent. */
  const ballOf = (t: number): [number, number, number] | null => {
    const b = file.ball;
    const n = b ? Math.floor(b.xyz.length / 3) : 0;
    if (!b || n === 0) return null;
    const pos = clamp(t * b.rate, 0, n - 1);
    const i = Math.floor(pos);
    const j = Math.min(n - 1, i + 1);
    const k = pos - i;
    const x = b.xyz;
    return [lerp(x[i * 3], x[j * 3], k), lerp(x[i * 3 + 1], x[j * 3 + 1], k), lerp(x[i * 3 + 2], x[j * 3 + 2], k)];
  };

  const fill = (sim: Sim, t: number): number => {
    sim.replay = true;
    // --- Positions : entre deux images du fichier, on glisse de l'une à l'autre ---
    const f = clamp(t * rate - 1, 0, frames.length - 1);
    const i = Math.floor(f);
    const k = f - i;
    const a = frames[i];
    const b = frames[Math.min(i + 1, frames.length - 1)];
    const fine = ballOf(t);
    sim.ball = fine ? { x: fine[0], y: fine[1] } : { x: lerp(a.ball[0], b.ball[0], k), y: lerp(a.ball[1], b.ball[1], k) };
    sim.z = fine ? fine[2] : lerp(a.ball[2], b.ball[2], k);
    ([a.home, a.away] as const).forEach((from, s) => {
      const to = s === 0 ? b.home : b.away;
      sim.pos[s].length = from.length;
      from.forEach((p, j) => {
        const q = to[j] ?? p;
        const start = p ?? q;
        // Un joueur sorti du terrain n'a plus de position : il reste là où on l'a vu pour la dernière fois, sans être dessiné.
        if (start && q) sim.pos[s][j] = { x: lerp(start[0], q[0], k), y: lerp(start[1], q[1], k) };
        else sim.pos[s][j] ??= { x: W / 2, y: H + 2 };
      });
    });

    // --- La scène en cours : tireur, coup de pied arrêté, trace du tir ---
    const sc = file.scenes.find((x) => t >= x.t0 && t < x.t1) ?? null;
    sim.script = sc ? scriptOf(sc) : null;
    const u = sc ? clamp(((t - sc.t0) / Math.max(0.01, sc.result - sc.t0)) * RESULT_AT, 0, 1) : 0;
    sim.trail = [];
    if (sc && t >= sc.shot) {
      const fineBall = file.ball;
      if (fineBall) {
        // La trace du tir suit le ballon fin, de la frappe jusqu'à l'instant montré (ou l'issue).
        const last = Math.min(Math.floor(Math.min(t, sc.result) * fineBall.rate), fineBall.xyz.length / 3 - 1);
        for (let i = Math.ceil(sc.shot * fineBall.rate); i <= last; i++) sim.trail.push({ x: fineBall.xyz[i * 3], y: fineBall.xyz[i * 3 + 1], z: fineBall.xyz[i * 3 + 2] });
      } else {
        for (const fr of frames) {
          if (fr.t > Math.min(t, sc.result)) break;
          if (fr.t >= sc.shot) sim.trail.push({ x: fr.ball[0], y: fr.ball[1], z: fr.ball[2] });
        }
      }
    }

    // --- Les effets, déduits des événements : filets, cartons, blessés, expulsés ---
    sim.net = null;
    for (const goal of file.scenes) {
      const since = t - goal.result;
      if (goal.outcome !== 'goal' || since < 0 || since >= NET_S) {
        nets.delete(goal);
        continue;
      }
      let net = nets.get(goal);
      if (!net) nets.set(goal, (net = { side: goal.side, y: frameAt(goal.result + 0.1).ball[1], life: 1 }));
      net.life = 1 - since / NET_S;
      sim.net = net;
    }
    sim.cards = [];
    sim.hurt = [];
    sim.leaving.clear();
    for (const e of file.events) {
      const since = t - e.t;
      if (since < 0 || e.side === -1 || e.playerId === undefined) continue;
      if (e.type === 'yellow' && since < CARD_S) sim.cards.push({ id: e.playerId, side: e.side, life: CARD_S - since });
      else if (e.type === 'injury' && since < HURT_S) sim.hurt.push({ id: e.playerId, side: e.side, life: HURT_S - since });
      else if (e.type === 'red') sim.leaving.set(e.playerId, Math.max(0, 1 - since / LEAVE_S));
    }
    sim.ghosts = [];
    sim.confetti = [];
    sim.touch = touchAt(kicks, t, (s, id) => lineupAt(s, t).players.indexOf(id));
    sim.nextKick = nextKickIn(kicks, t);
    sim.held = undefined;
    sim.acts = gesturesAt(gestures, t, (s, id) => lineupAt(s, t).players.indexOf(id));
    return u;
  };

  const viewAt = (t: number): ReplayView => {
    const score: [number, number] = [0, 0];
    const off: [number[], number[]] = [[], []];
    let scorer: 0 | 1 = 0;
    let last: ReplayView['last'] = null;
    for (const e of file.events) {
      if (e.t > t) break;
      if (e.weight >= 1) last = e;
      if (e.side === -1) continue;
      if (e.type === 'goal') {
        score[e.side]++;
        scorer = e.side;
      } else if (e.type === 'red' && e.playerId !== undefined) off[e.side].push(e.playerId);
    }
    const lineups = [lineupAt(0, t), lineupAt(1, t)];
    return {
      match: {
        minute: frameAt(t).minute,
        finished: t >= duration - 0.05,
        teams: lineups.map((l) => ({ on: l.players, tactic: { formation: l.formation } })),
      },
      score,
      off,
      scorer,
      last,
    };
  };

  const sceneOf = (ev: { t: number; type: MatchEvent['type'] }): FileScene | undefined =>
    file.scenes.find((s) => ev.t >= s.t0 && ev.t <= s.t1 && s.outcome === ev.type);

  return {
    duration,
    fill,
    viewAt,
    cueOf: (ev) => sceneOf(ev)?.t0 ?? Math.max(0, ev.t - 2),
    jump: (t, dir) => {
      const starts = file.scenes.map((s) => s.t0);
      // En arrière : le début de l'occasion en cours si elle est bien entamée, sinon la précédente.
      const hit = dir === 1 ? starts.find((s) => s > t + 0.05) : [...starts].reverse().find((s) => s < t - 1);
      return hit ?? null;
    },
  };
}

/** Fait avancer l'horloge de la relecture au rythme de l'écran, puis remet le terrain à l'instant voulu. */
export function replayDriver(player: ReplayPlayer, clock: ReplayClock): Driver {
  return (sim, _L, now) => {
    const dt = clamp((now - sim.last) / 1000, 0, 0.1);
    sim.last = now;
    const before = clock.t;
    if (clock.playing) {
      clock.t += dt * clock.speed;
      if (clock.t >= player.duration) {
        clock.t = player.duration;
        clock.playing = false;
      }
    }
    return { u: player.fill(sim, clock.t), time: now / 1000, dt, step: clock.t - before };
  };
}
