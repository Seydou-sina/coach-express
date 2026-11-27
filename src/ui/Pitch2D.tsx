// Terrain 2D vu du dessus.
// Le moteur ne calcule pas la position des joueurs : cet écran les place d'après la formation
// et le ballon, puis met en scène chaque occasion (passe, tir, but ou arrêt).
// Tout ce qui est ici n'est que de l'affichage : le hasard utilisé ne change jamais le résultat.

import { useEffect, useRef } from 'react';
import type { MatchEvent, MatchState, PlayerMap } from '../core/match';
import { slotsOf } from '../core/ratings';
import type { Pos } from '../core/types';

export interface Scene {
  id: number;
  ev: MatchEvent;
  /** Durée de la scène, en millisecondes. */
  ms: number;
}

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
}

interface Pt {
  x: number;
  y: number;
}

const W = 105;
const H = 68;
const MARGIN_X = 3;
const MARGIN_Y = 2;
const LINE_X: Record<Pos, number> = { G: 5, D: 22, M: 43, A: 63 };
const FOLLOW: Record<Pos, number> = { G: 0.07, D: 0.42, M: 0.52, A: 0.5 };

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
const ease = (t: number): number => t * t * (3 - 2 * t);
const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

interface Script {
  side: 0 | 1;
  shooter: number;
  passer: number;
  direct: boolean;
  start: Pt;
  passSpot: Pt;
  spot: Pt;
  end: Pt;
  rebound: Pt | null;
  keeperTo: Pt;
  label: string;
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
  from: Pt;
  pass: number;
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
  const y = pos === 'G' ? H / 2 : (H * (k + 1)) / (n + 1);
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

function buildScript(ev: MatchEvent, m: MatchState, pm: PlayerMap, ball: Pt, off: readonly number[]): Script {
  const side = (ev.side === 1 ? 1 : 0) as 0 | 1;
  const dir = side === 0 ? 1 : -1;
  const gx = side === 0 ? W : 0;
  const t = m.teams[side];
  const r = Math.random;
  // Un expulsé ne participe plus aux actions : ni tireur, ni passeur.
  const field = fieldLive(t.on, off);
  let shooter = ev.playerId !== undefined ? t.on.indexOf(ev.playerId) : -1;
  if (shooter < 1 || off.includes(t.on[shooter])) shooter = liveIdx(t.on, off, t.on.length - 1);
  const kind = ev.kind ?? 1;
  const direct = kind === 3 || kind === 4;
  let passer = ev.assistId !== undefined ? t.on.indexOf(ev.assistId) : -1;
  if (passer < 1 || passer === shooter || off.includes(t.on[passer])) {
    const others = field.filter((i) => i !== shooter);
    passer = others.length > 0 ? others[Math.floor(r() * others.length)] : shooter;
  }

  const reach = kind === 0 ? 25 + r() * 5 : kind === 2 ? 6 + r() * 5 : kind === 3 ? 11 : kind === 4 ? 21 + r() * 3 : 14 + r() * 6;
  const spread = kind === 3 ? 0 : kind === 2 ? 12 : kind === 4 ? 16 : 26;
  const spot = { x: gx - dir * reach, y: H / 2 + (r() - 0.5) * spread };
  const passSpot = {
    x: gx - dir * (reach + 12 + r() * 10),
    y: clamp(spot.y + (r() < 0.5 ? -1 : 1) * (10 + r() * 14), 4, H - 4),
  };

  const sign = r() < 0.5 ? -1 : 1;
  let end: Pt;
  let rebound: Pt | null = null;
  let keeperTo: Pt;
  if (ev.type === 'goal') {
    end = { x: gx + dir * 1.8, y: H / 2 + sign * (0.6 + r() * 2.4) };
    keeperTo = { x: gx - dir * 2, y: H / 2 - sign * (0.5 + r() * 1.5) };
  } else if (ev.type === 'save') {
    end = { x: gx - dir * 1.6, y: H / 2 + sign * r() * 2.8 };
    keeperTo = { ...end };
  } else if (ev.type === 'post') {
    end = { x: gx, y: H / 2 + sign * 3.66 };
    rebound = { x: gx - dir * (6 + r() * 6), y: end.y + sign * (3 + r() * 6) };
    keeperTo = { x: gx - dir * 2, y: H / 2 + sign * 1.5 };
  } else {
    end = { x: gx + dir * 3.5, y: H / 2 + sign * (5 + r() * 6) };
    keeperTo = { x: gx - dir * 2, y: H / 2 + sign * 2 };
  }

  return {
    side, shooter, passer, direct,
    start: { ...ball },
    passSpot, spot, end, rebound, keeperTo,
    label: ev.playerId !== undefined ? (pm.get(ev.playerId)?.last ?? '') : '',
  };
}

export function Pitch2D({ m, pm, colors, scene, active, speed, share, me, off }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  // Les valeurs lues par la boucle d'animation, toujours à jour sans relancer la boucle.
  const live = useRef({ m, pm, colors, scene, active, speed, share, me, off });
  live.current = { m, pm, colors, scene, active, speed, share, me, off };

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
    const sim: Sim = (simRef.current ??= {
      pos: start.teams.map((t, s) => t.on.map((_, i) => basePos(s as 0 | 1, slotsOf(t.tactic.formation), i))),
      ball: { x: W / 2, y: H / 2 },
      from: { x: W / 2, y: H / 2 },
      pass: 1,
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
    });

    let raf = 0;
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      const L = live.current;
      const dt = Math.min(0.05, (now - sim.last) / 1000);
      sim.last = now;
      const time = now / 1000;

      // --- Début ou fin d'une scène ---
      if (L.scene && L.scene.id !== sim.sceneId) {
        sim.sceneId = L.scene.id;
        sim.sceneAt = now;
        sim.script = buildScript(L.scene.ev, L.m, L.pm, sim.ball, L.off[L.scene.ev.side === 1 ? 1 : 0]);
        sim.trail = [];
        sim.burst = false;
      } else if (!L.scene && sim.script) {
        const sc = sim.script;
        const goal = sim.burst;
        sim.script = null;
        sim.trail = [];
        const other = (sc.side === 0 ? 1 : 0) as 0 | 1;
        // Après un but : engagement au centre. Sinon : le gardien relance.
        const theirs = L.m.teams[other].on;
        sim.carrier = { side: other, idx: liveIdx(theirs, L.off[other], goal ? theirs.length - 1 : 0) };
        if (goal) sim.ball = { x: W / 2, y: H / 2 };
        sim.from = { ...sim.ball };
        sim.pass = 0;
        sim.nextPass = 0.7;
      }

      const sc = sim.script;
      const u = sc && L.scene ? clamp((now - sim.sceneAt) / L.scene.ms, 0, 1) : 0;

      // --- Le ballon ---
      if (sc) {
        const a = sc.direct ? 0.5 : 0.35;
        if (u < a) {
          const target = sc.direct ? sc.spot : sc.passSpot;
          sim.ball = { x: lerp(sc.start.x, target.x, ease(u / a)), y: lerp(sc.start.y, target.y, ease(u / a)) };
        } else if (u < 0.65) {
          if (sc.direct) sim.ball = { ...sc.spot };
          else {
            const k = ease((u - a) / (0.65 - a));
            sim.ball = { x: lerp(sc.passSpot.x, sc.spot.x, k), y: lerp(sc.passSpot.y, sc.spot.y, k) };
          }
        } else if (u < 0.85) {
          const k = (u - 0.65) / 0.2;
          sim.ball = { x: lerp(sc.spot.x, sc.end.x, k), y: lerp(sc.spot.y, sc.end.y, k) };
          sim.trail.push({ ...sim.ball });
        } else {
          const k = (u - 0.85) / 0.15;
          sim.ball = sc.rebound
            ? { x: lerp(sc.end.x, sc.rebound.x, ease(k)), y: lerp(sc.end.y, sc.rebound.y, ease(k)) }
            : { ...sc.end };
          if (!sim.burst && L.scene?.ev.type === 'goal') {
            sim.burst = true;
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
      } else if (L.m.minute === 0) {
        sim.ball = { x: W / 2, y: H / 2 };
      } else {
        const team = L.m.teams[sim.carrier.side];
        // Le porteur du ballon vient d'être expulsé (ou de sortir) : un coéquipier reprend le ballon.
        sim.carrier.idx = liveIdx(team.on, L.off[sim.carrier.side], sim.carrier.idx);
        const holder = sim.pos[sim.carrier.side][sim.carrier.idx];
        const dir = sim.carrier.side === 0 ? 1 : -1;
        const target = { x: holder.x + dir * 1.3, y: holder.y };
        if (sim.pass < 1) {
          sim.pass = Math.min(1, sim.pass + dt / (0.38 / Math.sqrt(L.speed)));
          sim.ball = { x: lerp(sim.from.x, target.x, ease(sim.pass)), y: lerp(sim.from.y, target.y, ease(sim.pass)) };
        } else {
          sim.ball = target;
        }
        if (L.active && !L.m.finished) {
          sim.nextPass -= dt * Math.sqrt(L.speed);
          if (sim.nextPass <= 0) {
            // Nouvelle passe : le ballon change parfois de camp, selon qui contrôle le jeu.
            let side = sim.carrier.side;
            if (Math.random() < 0.3) side = Math.random() < L.share ? 0 : 1;
            const d2 = side === 0 ? 1 : -1;
            const depth = side === 0 ? sim.ball.x / W : 1 - sim.ball.x / W;
            let best = 1;
            let bestScore = -Infinity;
            sim.pos[side].forEach((p, i) => {
              if (i === 0 || (side === sim.carrier.side && i === sim.carrier.idx)) return;
              const mates = L.m.teams[side].on;
              if (i >= mates.length || L.off[side].includes(mates[i])) return;
              const near = side === sim.carrier.side ? 1 / (1 + dist(p, sim.ball) / 18) : 1 / (1 + dist(p, sim.ball) / 6);
              // Plus l'équipe est haut sur le terrain, plus elle ressort le ballon vers l'arrière.
              const forward = (p.x - sim.ball.x) * d2 * (depth > 0.72 ? -0.02 : 0.012);
              const score = near + forward + Math.random() * 0.5;
              if (score > bestScore) {
                bestScore = score;
                best = i;
              }
            });
            sim.carrier = { side, idx: best };
            sim.from = { ...sim.ball };
            sim.pass = 0;
            sim.nextPass = 0.7 + Math.random() * 0.7;
          }
        }
      }

      // --- Les joueurs ---
      const rate = 1 - Math.exp(-dt * (sc ? 7 : 3.2));
      for (const s of [0, 1] as const) {
        const team = L.m.teams[s];
        const slots = slotsOf(team.tactic.formation);
        while (sim.pos[s].length < team.on.length) sim.pos[s].push(basePos(s, slots, sim.pos[s].length));
        let presser = -1;
        let pressDist = Infinity;
        const hasBall = sc ? sc.side === s : sim.carrier.side === s;
        team.on.forEach((id, i) => {
          if (L.off[s].includes(id)) {
            // Expulsé : il regagne la ligne de touche, côté bancs, puis disparaît. Son équipe joue avec un joueur de moins.
            const left = calm ? 0 : Math.max(0, (sim.leaving.get(id) ?? 1) - dt / LEAVE_S);
            sim.leaving.set(id, left);
            const q = sim.pos[s][i];
            const out = 1 - Math.exp(-dt * 1.6);
            q.x = lerp(q.x, W / 2 + (s === 0 ? -7 : 7), out);
            q.y = lerp(q.y, H + 1, out);
            return;
          }
          const base = basePos(s, slots, i);
          const f = FOLLOW[slots[i]];
          let tx = base.x + (sim.ball.x - W / 2) * f + (hasBall ? (s === 0 ? 4 : -4) * (slots[i] === 'G' ? 0 : 1) : 0);
          let ty = base.y + (sim.ball.y - H / 2) * (slots[i] === 'G' ? 0.08 : 0.22);
          if (!calm && L.active) {
            tx += Math.sin(time * 0.9 + i * 1.7 + s) * 0.9;
            ty += Math.cos(time * 0.7 + i * 2.3 + s) * 0.9;
          }
          if (!sc && !hasBall && i > 0) {
            const d = dist(sim.pos[s][i], sim.ball);
            if (d < pressDist) {
              pressDist = d;
              presser = i;
            }
          }
          if (!sc && hasBall && i === sim.carrier.idx) tx += s === 0 ? 2.5 : -2.5;
          if (sc && s === sc.side) {
            if (i === sc.shooter) {
              tx = sc.spot.x - (s === 0 ? 1.2 : -1.2);
              ty = sc.spot.y;
            } else if (i === sc.passer && !sc.direct) {
              tx = sc.passSpot.x;
              ty = sc.passSpot.y;
            }
          }
          if (sc && s !== sc.side && i === 0 && u > 0.6) {
            tx = sc.keeperTo.x;
            ty = sc.keeperTo.y;
          }
          const p = sim.pos[s][i];
          p.x = lerp(p.x, clamp(tx, 1, W - 1), rate);
          p.y = lerp(p.y, clamp(ty, 1.5, H - 1.5), rate);
        });
        // Le défenseur le plus proche va presser le porteur du ballon.
        if (presser > 0 && L.active) {
          const p = sim.pos[s][presser];
          p.x = lerp(p.x, sim.ball.x, rate * 0.7);
          p.y = lerp(p.y, sim.ball.y, rate * 0.7);
        }
      }

      for (const c of sim.confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vx *= 0.96;
        c.vy = c.vy * 0.96 + 12 * dt;
        c.life -= dt;
      }
      sim.confetti = sim.confetti.filter((c) => c.life > 0);

      draw(g, canvas, sim, L, u);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="pitch2d" role="img" aria-label="Terrain vu du dessus : animation du match. Les actions sont décrites dans le fil du match." />;
}

function draw(g: CanvasRenderingContext2D, canvas: HTMLCanvasElement, sim: Sim, L: Props, u: number): void {
  const k = canvas.width / (W + 2 * MARGIN_X);
  g.setTransform(k, 0, 0, k, MARGIN_X * k, MARGIN_Y * k);
  g.clearRect(-MARGIN_X, -MARGIN_Y, W + 2 * MARGIN_X, H + 2 * MARGIN_Y);
  const px = 1 / k;

  // Pelouse en bandes
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i % 2 === 0 ? '#1f7a45' : '#1b6e3e';
    g.fillRect((i * W) / 10, 0, W / 10 + px, H);
  }

  // Lignes
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = Math.max(0.25, 1.5 * px);
  g.strokeRect(0, 0, W, H);
  g.beginPath();
  g.moveTo(W / 2, 0);
  g.lineTo(W / 2, H);
  g.moveTo(W / 2 + 9.15, H / 2);
  g.arc(W / 2, H / 2, 9.15, 0, Math.PI * 2);
  g.stroke();
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : W;
    const d = side === 0 ? 1 : -1;
    g.strokeRect(Math.min(x0, x0 + d * 16.5), H / 2 - 20.15, 16.5, 40.3);
    g.strokeRect(Math.min(x0, x0 + d * 5.5), H / 2 - 9.16, 5.5, 18.32);
    g.beginPath();
    g.arc(x0 + d * 11, H / 2, 0.4, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fill();
    // Le but
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fillRect(Math.min(x0, x0 + d * -2.2), H / 2 - 3.66, 2.2, 7.32);
    g.strokeRect(Math.min(x0, x0 + d * -2.2), H / 2 - 3.66, 2.2, 7.32);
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

  // Joueurs
  const kit = kits(L.colors);
  const radius = Math.max(1.5, 5.5 * px);
  const sc = sim.script;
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
      g.beginPath();
      g.arc(p.x, p.y, radius, 0, Math.PI * 2);
      g.fillStyle = i === 0 ? '#111827' : kit[s][0];
      g.fill();
      g.lineWidth = Math.max(0.35, 2 * px);
      g.strokeStyle = i === 0 ? kit[s][0] : kit[s][1];
      g.stroke();
      if (sent) {
        // Le carton rouge l'accompagne jusqu'à la sortie.
        g.fillStyle = '#e11d48';
        g.fillRect(p.x + radius * 0.5, p.y - radius * 2.1, radius * 0.9, radius * 1.3);
      }
      g.globalAlpha = 1;
    });
  }

  // Nom du tireur
  if (sc && sc.label) {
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

  // Ballon
  g.beginPath();
  g.arc(sim.ball.x + 0.25, sim.ball.y + 0.35, Math.max(0.8, 3.2 * px), 0, Math.PI * 2);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fill();
  g.beginPath();
  g.arc(sim.ball.x, sim.ball.y, Math.max(0.8, 3.2 * px), 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  g.lineWidth = Math.max(0.2, px);
  g.strokeStyle = '#0b1712';
  g.stroke();

  // Confettis
  for (const c of sim.confetti) {
    g.globalAlpha = clamp(c.life, 0, 1);
    g.fillStyle = c.color;
    g.fillRect(c.x, c.y, 1.1, 0.7);
  }
  g.globalAlpha = 1;
}
