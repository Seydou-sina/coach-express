// Le terrain du match joué par le noyau spatial : les vues 2D et 3D montrent les vraies positions des joueurs et du
// ballon, telles que le noyau les a jouées (voir `core/spatialMatch.ts`).
//
// L'horloge du match va bien plus vite que le jeu (une minute toutes les demi-secondes). Le terrain, lui, montre
// toujours du vrai jeu, à vitesse presque naturelle : un extrait de quelques secondes, puis une coupe vers un moment
// plus récent, comme un résumé à la télévision. On voit ainsi le ballon circuler, les passes partir du pied et les
// joueurs courir, au lieu d'un défilement accéléré. Une occasion est rejouée en entier, des secondes qui la préparent
// jusqu'à son issue ; elle reste enregistrée pour le ralenti d'un but. Rien ici ne change le match : tout vient des
// images gardées par le noyau.

import type { MatchEvent, Play } from '../core/match';
import { playedUntil, RATE, STRIDE, type SpatialLive } from '../core/spatialMatch';
import { clamp, H, playTape, RESULT_AT, W, type Driver, type Script, type Sim } from './pitchSim';

/** Durée d'une occasion à l'écran, à vitesse ×1 (millisecondes). */
export const SPATIAL_SCENE_MS = 5600;
/** Le temps de jeu montré avant l'issue d'une occasion (secondes) : sa préparation, puis le tir. */
const BEFORE = 7;
/** Entre deux occasions : la vitesse du jeu montré (1 = temps réel), la durée d'un extrait avant de pouvoir couper
 * (secondes réelles), le retard sur le match qui appelle une coupe, et l'avance prise par l'extrait suivant sur
 * « maintenant » (secondes de jeu). */
const PLAY_RATE = 1.15;
const TAKE_S = 3.4;
const LAG_S = 14;
const LEAD_S = 6;
/** Le geste d'une frappe : il commence avant que le ballon parte (la jambe s'arme), et se prolonge après. */
const KICK_BEFORE = 0.18;
const KICK_AFTER = 0.3;

/** L'instant du match montré à l'avancement u d'une occasion : l'issue tombe à RESULT_AT, comme pour toute scène. */
export const clipTime = (ev: MatchEvent, u: number): number => (ev.t ?? 0) + (u - RESULT_AT) * (BEFORE / RESULT_AT);
/** L'avancement de la scène où part le tir : pour entendre la frappe au bon moment. */
export const shotAtU = (ev: MatchEvent): number =>
  clamp(RESULT_AT - (((ev.t ?? 0) - (ev.shotT ?? ev.t ?? 0)) * RESULT_AT) / BEFORE, 0.05, RESULT_AT);

/**
 * Où le ballon a été posé avant un coup de pied arrêté : sa plus longue immobilité au sol entre deux instants du
 * match, si elle dure au moins 0,8 s. Rien si le coup de pied était déjà tiré.
 */
export function restSpot(live: SpatialLive, from: number, to: number): { x: number; y: number } | undefined {
  const F = live.frames;
  const at = (t: number): number => clamp(Math.round((t - F[0]) * RATE), 0, live.count - 1);
  let best = 0;
  let run = 0;
  let spot: { x: number; y: number } | undefined;
  for (let i = at(from) + 1; i <= at(to); i++) {
    const a = (i - 1) * STRIDE;
    const b = i * STRIDE;
    if (Math.hypot(F[b + 1] - F[a + 1], F[b + 2] - F[a + 2]) < 0.05 && F[b + 3] < 0.3) {
      if (++run > best) {
        best = run;
        spot = { x: F[b + 1], y: F[b + 2] };
      }
    } else run = 0;
  }
  return best >= 0.8 * RATE ? spot : undefined;
}

const CAPTION: Partial<Record<Play, string>> = { penalty: 'Penalty', freekick: 'Coup franc', fkcross: 'Coup franc', corner: 'Corner' };
const CARD_S = 2.6;
const HURT_S = 3.2;
const LEAVE_S = 2.4;

/** Une courbe lisse qui passe par p1 (k = 0) et p2 (k = 1), en tenant compte des points d'avant et d'après. */
const curve = (p0: number, p1: number, p2: number, p3: number, k: number): number =>
  0.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k * k * k);

/** Le pilote des vues pour un match joué par le noyau. */
export function spatialDriver(live: SpatialLive): Driver {
  let shown = 0;
  let sceneId = -1;
  /** La description de l'action en cours : la même tant que la scène dure, pour que les vues la reconnaissent. */
  let held: Script | null = null;
  let sceneAt = 0;
  let seen = 0;
  let net: Sim['net'] = null;
  /** Le début de l'extrait en cours (heure réelle, ms), et le nombre de coupes faites. */
  let takeAt = -1;
  let cuts = 0;

  /**
   * Met le terrain à l'instant t. Entre deux images gardées (dix par seconde), les joueurs et le ballon suivent une
   * courbe lisse : les changements de direction s'arrondissent et le ballon vole en cloche, sans angles.
   */
  const fill = (sim: Sim, t: number): void => {
    if (live.count === 0) return;
    const F = live.frames;
    const pos = clamp((t - F[0]) * RATE, 0, live.count - 1);
    const i = Math.floor(pos);
    const k = pos - i;
    const at = (n: number): number => clamp(n, 0, live.count - 1) * STRIDE;
    const [a0, a1, a2, a3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const value = (j: number): number => {
      const [p0, p1, p2, p3] = [F[a0 + j], F[a1 + j], F[a2 + j], F[a3 + j]];
      // Un joueur entré, sorti ou expulsé entre ces images : pas de courbe à travers son absence.
      if (Number.isNaN(p1) || Number.isNaN(p2)) return Number.isNaN(p1) ? p2 : p1;
      if (Number.isNaN(p0) || Number.isNaN(p3)) return p1 + (p2 - p1) * k;
      return curve(p0, p1, p2, p3, k);
    };
    sim.ball = { x: value(1), y: value(2) };
    sim.z = Math.max(0, value(3));
    for (const s of [0, 1] as const) {
      for (let n = 0; n < 11; n++) {
        const j = 4 + (s * 11 + n) * 2;
        let x = value(j);
        let y = value(j + 1);
        const p = (sim.pos[s][n] ??= { x: W / 2, y: H / 2 });
        // Un joueur qui n'est plus sur le terrain (expulsé) est rangé le long de la touche, côté bancs.
        if (Number.isNaN(x) || Number.isNaN(y)) [x, y] = [W / 2 + (s === 0 ? -7 : 7), H + 1];
        p.x = x;
        p.y = y;
      }
      sim.pos[s].length = 11;
    }
  };

  /** Le geste du joueur qui frappe le ballon autour de l'instant t : il s'arme avant, il accompagne après. */
  const gesture = (sim: Sim, on: readonly { on: number[] }[], t: number): void => {
    sim.touch = null;
    const kicks = live.kicks;
    // Les frappes sont rangées dans l'ordre du temps : on cherche la première qui n'est pas déjà finie.
    let lo = 0;
    let hi = kicks.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (kicks[mid].t < t - KICK_AFTER) lo = mid + 1;
      else hi = mid;
    }
    let best = -1;
    for (let n = lo; n < kicks.length && kicks[n].t <= t + KICK_BEFORE; n++) {
      if (best < 0 || Math.abs(kicks[n].t - t) < Math.abs(kicks[best].t - t)) best = n;
    }
    if (best < 0) return;
    const kk = kicks[best];
    const idx = on[kk.s].on.indexOf(kk.id);
    if (idx < 0) return;
    const p = clamp((t - (kk.t - KICK_BEFORE)) / (KICK_BEFORE + KICK_AFTER), 0, 1);
    sim.touch = { side: kk.s, idx, life: 1 - p, long: kk.long, p, head: kk.head };
  };

  return (sim, L, now) => {
    const dt = clamp((now - sim.last) / 1000, 0, 0.05);
    sim.last = now;
    sim.replay = true;
    sim.ghosts = [];
    sim.confetti = [];
    if (takeAt < 0) takeAt = now;

    // Le ralenti d'un but : il rejoue l'action enregistrée pendant la scène.
    if (L.rewind && sim.script && sim.tape.length > 1) {
      const out = playTape(sim, L, L.rewind, sim.script, now);
      // La trace ne commence qu'au départ du tir, que le noyau connaît.
      const from = L.scene ? shotAtU(L.scene.ev) : 0;
      sim.trail = sim.tape.filter((x) => x.u >= from && x.u <= Math.min(out.u, RESULT_AT)).map((x) => ({ x: x.ball.x, y: x.ball.y, z: x.z }));
      return out;
    }
    sim.rewinding = false;

    // Les cartons, blessures et expulsions, dès qu'ils sont annoncés au joueur.
    const evs = L.events;
    if (evs.length < seen) seen = evs.length;
    for (; seen < evs.length; seen++) {
      const e = evs[seen];
      if (e.side === -1 || e.playerId === undefined) continue;
      if (e.type === 'yellow') sim.cards.push({ id: e.playerId, side: e.side, life: CARD_S });
      else if (e.type === 'injury') sim.hurt.push({ id: e.playerId, side: e.side, life: HURT_S });
      else if (e.type === 'red') sim.leaving.set(e.playerId, 1);
    }
    for (const c of sim.cards) c.life -= dt;
    sim.cards = sim.cards.filter((c) => c.life > 0);
    for (const h of sim.hurt) h.life -= dt;
    sim.hurt = sim.hurt.filter((h) => h.life > 0);
    for (const [id, v] of sim.leaving) sim.leaving.set(id, Math.max(0, v - dt / LEAVE_S));

    const target = playedUntil(live);
    const sc = L.scene && L.scene.ev.t !== undefined ? L.scene : null;
    if (sc) {
      // --- Une occasion : l'action telle qu'elle s'est jouée ---
      const ev = sc.ev;
      if (sc.id !== sceneId) {
        sceneId = sc.id;
        sceneAt = now;
        sim.tape = [];
        net = null;
        held = null;
        // On coupe vers le début de l'action.
        sim.cut = ++cuts;
      }
      const u = clamp((now - sceneAt) / sc.ms, 0, 1);
      // Une fois l'action finie (la scène dure le temps de fêter un but), le jeu continue à sa vitesse.
      const after = Math.max(0, (now - sceneAt - sc.ms) / 1000);
      const before = shown;
      const t = Math.min(target, clipTime(ev, u) + after);
      fill(sim, t);
      shown = t;
      const side = (ev.side === 1 ? 1 : 0) as 0 | 1;
      const on = L.m.teams[side].on;
      const idx = ev.playerId !== undefined ? on.indexOf(ev.playerId) : -1;
      const F = live.frames;
      const end = clamp(Math.round((ev.t! + 0.1 - F[0]) * RATE), 0, live.count - 1) * STRIDE;
      const script: Script = held ?? {
        side, play: ev.play ?? 'combo', outcome: ev.type, shooter: idx >= 0 ? idx : on.length - 1,
        label: ev.playerId !== undefined ? (L.pm.get(ev.playerId)?.last ?? '') : '',
        caption: CAPTION[ev.play ?? 'combo'] ?? '', rise: 0, ball: [], marks: [],
        spot: CAPTION[ev.play ?? 'combo'] ? restSpot(live, ev.t! - BEFORE, ev.shotT ?? ev.t!) : undefined,
        end: { x: F[end + 1], y: F[end + 2] },
        held: ev.type === 'save',
      };
      held = script;
      sim.script = script;
      // La trace du tir, du moment où il part jusqu'à son issue.
      sim.trail = [];
      const shotT = ev.shotT ?? ev.t!;
      if (t >= shotT) {
        for (let tt = shotT; tt <= Math.min(t, ev.t!); tt += 0.1) {
          const fr = clamp(Math.round((tt - F[0]) * RATE), 0, live.count - 1) * STRIDE;
          sim.trail.push({ x: F[fr + 1], y: F[fr + 2], z: F[fr + 3] });
        }
      }
      // Les filets tremblent après un but.
      if (ev.type === 'goal' && t >= ev.t! && t < ev.t! + 1.4) {
        net ??= { side, y: script.end.y, life: 1 };
        net.life = 1 - (t - ev.t!) / 1.4;
        sim.net = net;
      } else sim.net = null;
      gesture(sim, L.m.teams, t);
      sim.tape.push({ t: now - sceneAt, u, ball: { ...sim.ball }, z: sim.z, pos: sim.pos.map((team) => team.map((p) => ({ ...p }))) });
      // Après la scène, on reviendra au match par une coupe.
      takeAt = -Infinity;
      return { u, time: now / 1000, dt, step: Math.max(0, shown - before) };
    }

    // --- Entre deux occasions : un extrait de vrai jeu, puis une coupe vers un moment plus récent ---
    sim.script = null;
    sim.trail = [];
    sim.net = null;
    const lag = target - shown;
    const stale = now - takeAt > TAKE_S * 1000;
    // Une coupe quand l'extrait a assez duré et que le match a pris de l'avance ; tout de suite après un passage en
    // accéléré (plus de dix minutes de retard).
    if (shown > target || lag > 600 || (lag > LAG_S && stale)) {
      shown = Math.max(0, target - LEAD_S);
      takeAt = now;
      sim.cut = ++cuts;
    }
    const before = shown;
    // En pause, l'image se fige ; sinon le jeu avance, un peu plus vite que nature, sans dépasser le match.
    if (L.active || L.m.finished) shown = Math.min(target, shown + dt * PLAY_RATE);
    fill(sim, shown);
    gesture(sim, L.m.teams, shown);
    return { u: 0, time: now / 1000, dt, step: shown - before };
  };
}
