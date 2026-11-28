// Le terrain du match joué par le noyau spatial : les vues 2D et 3D montrent les vraies positions des joueurs et du
// ballon, telles que le noyau les a jouées (voir `core/spatialMatch.ts`).
//
// Entre deux occasions, le match défile vite (une minute de jeu toutes les quelques dixièmes de seconde) : les joueurs
// glissent en douceur vers leurs positions. Pendant une occasion, l'action est rejouée telle qu'elle s'est passée,
// presque en temps réel, des secondes qui la préparent jusqu'à son issue ; et elle reste enregistrée pour le ralenti
// d'un but. Rien ici ne change le match : tout vient des images gardées par le noyau.

import type { MatchEvent, Play } from '../core/match';
import { framesAround, playedUntil, type SpatialLive } from '../core/spatialMatch';
import { clamp, H, lerp, playTape, RESULT_AT, W, type Driver, type Script, type Sim } from './pitchSim';

/** Durée d'une occasion à l'écran, à vitesse ×1 (millisecondes). */
export const SPATIAL_SCENE_MS = 5600;
/** Le temps de jeu montré avant l'issue d'une occasion (secondes) : sa préparation, puis le tir. */
const BEFORE = 7;
/** La durée réelle d'une minute de jeu entre deux occasions, à vitesse ×1 (millisecondes) : celle de l'écran de match. */
const MINUTE_MS = 520;

/** L'instant du match montré à l'avancement u d'une occasion : l'issue tombe à RESULT_AT, comme pour toute scène. */
export const clipTime = (ev: MatchEvent, u: number): number => (ev.t ?? 0) + (u - RESULT_AT) * (BEFORE / RESULT_AT);
/** L'avancement de la scène où part le tir : pour entendre la frappe au bon moment. */
export const shotAtU = (ev: MatchEvent): number =>
  clamp(RESULT_AT - (((ev.t ?? 0) - (ev.shotT ?? ev.t ?? 0)) * RESULT_AT) / BEFORE, 0.05, RESULT_AT);

const CAPTION: Partial<Record<Play, string>> = { penalty: 'Penalty', freekick: 'Coup franc', corner: 'Corner' };
const CARD_S = 2.6;
const HURT_S = 3.2;
const LEAVE_S = 2.4;

/** Le pilote des vues pour un match joué par le noyau. */
export function spatialDriver(live: SpatialLive): Driver {
  let shown = 0;
  let sceneId = -1;
  let sceneAt = 0;
  let seen = 0;
  let net: Sim['net'] = null;

  /** Met le terrain à l'instant t ; `k` : la part du chemin faite vers ces positions (1 : on y est). */
  const fill = (sim: Sim, t: number, k: number, kBall: number): void => {
    const { a, b, k: f } = framesAround(live, t);
    if (a < 0) return;
    const F = live.frames;
    const bx = lerp(F[a + 1], F[b + 1], f);
    const by = lerp(F[a + 2], F[b + 2], f);
    sim.ball = { x: lerp(sim.ball.x, bx, kBall), y: lerp(sim.ball.y, by, kBall) };
    sim.z = lerp(sim.z, lerp(F[a + 3], F[b + 3], f), kBall);
    for (const s of [0, 1] as const) {
      for (let i = 0; i < 11; i++) {
        const j = 4 + (s * 11 + i) * 2;
        let x = lerp(F[a + j], F[b + j], f);
        let y = lerp(F[a + j + 1], F[b + j + 1], f);
        const p = (sim.pos[s][i] ??= { x: W / 2, y: H / 2 });
        // Un joueur qui n'est plus sur le terrain (expulsé) regagne la touche, côté bancs.
        if (Number.isNaN(x) || Number.isNaN(y)) [x, y] = [W / 2 + (s === 0 ? -7 : 7), H + 1];
        p.x = lerp(p.x, x, k);
        p.y = lerp(p.y, y, k);
      }
      sim.pos[s].length = 11;
    }
  };

  return (sim, L, now) => {
    const dt = clamp((now - sim.last) / 1000, 0, 0.05);
    sim.last = now;
    sim.replay = true;
    sim.ghosts = [];
    sim.confetti = [];

    // Le ralenti d'un but : il rejoue l'action enregistrée pendant la scène.
    if (L.rewind && sim.script && sim.tape.length > 1) return playTape(sim, L, L.rewind, sim.script, now);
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

    const sc = L.scene && L.scene.ev.t !== undefined ? L.scene : null;
    if (sc) {
      // --- Une occasion : l'action telle qu'elle s'est jouée ---
      const ev = sc.ev;
      if (sc.id !== sceneId) {
        sceneId = sc.id;
        sceneAt = now;
        sim.tape = [];
        net = null;
      }
      const u = clamp((now - sceneAt) / sc.ms, 0, 1);
      const t = clipTime(ev, u);
      // Les premiers instants, chacun glisse de là où il était vers le début de l'action.
      const blend = clamp((now - sceneAt) / 280, 0, 1);
      fill(sim, t, blend, blend);
      shown = Math.max(shown, t);
      const side = (ev.side === 1 ? 1 : 0) as 0 | 1;
      const on = L.m.teams[side].on;
      const idx = ev.playerId !== undefined ? on.indexOf(ev.playerId) : -1;
      const end = framesAround(live, ev.t! + 0.1);
      const script: Script = {
        side, play: ev.play ?? 'combo', outcome: ev.type, shooter: idx >= 0 ? idx : on.length - 1,
        label: ev.playerId !== undefined ? (L.pm.get(ev.playerId)?.last ?? '') : '',
        caption: CAPTION[ev.play ?? 'combo'] ?? '', rise: 0, ball: [], marks: [],
        end: end.a >= 0 ? { x: live.frames[end.a + 1], y: live.frames[end.a + 2] } : { ...sim.ball },
        held: ev.type === 'save',
      };
      sim.script = script;
      // La trace du tir, du moment où il part jusqu'à son issue.
      sim.trail = [];
      const shotT = ev.shotT ?? ev.t!;
      if (t >= shotT) {
        for (let tt = shotT; tt <= Math.min(t, ev.t!); tt += 0.1) {
          const fr = framesAround(live, tt);
          sim.trail.push({ x: live.frames[fr.a + 1], y: live.frames[fr.a + 2], z: live.frames[fr.a + 3] });
        }
      }
      // Les filets tremblent après un but.
      if (ev.type === 'goal' && t >= ev.t! && t < ev.t! + 1.4) {
        net ??= { side, y: script.end.y, life: 1 };
        net.life = 1 - (t - ev.t!) / 1.4;
        sim.net = net;
      } else sim.net = null;
      // Le geste du joueur qui vient de frapper le ballon.
      sim.touch = null;
      for (let i = live.kicks.length - 1; i >= 0; i--) {
        const kk = live.kicks[i];
        if (kk.t > t) continue;
        if (t - kk.t < 0.42) {
          const j = L.m.teams[kk.s].on.indexOf(kk.id);
          if (j >= 0) sim.touch = { side: kk.s, idx: j, life: 1 - (t - kk.t) / 0.42, long: kk.long };
        }
        break;
      }
      sim.tape.push({ t: now - sceneAt, u, ball: { ...sim.ball }, z: sim.z, pos: sim.pos.map((team) => team.map((p) => ({ ...p }))) });
      return { u, time: now / 1000, dt, step: dt * 1.25 };
    }

    // --- Entre deux occasions : le match défile, les joueurs glissent vers leurs positions ---
    sim.script = null;
    sim.trail = [];
    sim.net = null;
    sim.touch = null;
    const target = playedUntil(live);
    // Après un passage en accéléré, on rattrape le match d'un coup.
    if (target - shown > 75) shown = target - 1;
    if (L.active && !L.m.finished) shown = Math.min(target, shown + (dt * 60 * L.speed * 1000) / MINUTE_MS);
    else shown += (target - shown) * (1 - Math.exp(-dt * 3));
    fill(sim, shown, 1 - Math.exp(-dt * 6), 1 - Math.exp(-dt * 10));
    return { u: 0, time: now / 1000, dt, step: dt };
  };
}
