// Terrain 2D vu du dessus : le dessin, sur un canevas. La position des joueurs et du ballon vient de `pitchSim.ts`.

import { useEffect, useRef } from 'react';
import { clamp, H, kits, MID, RESULT_AT, runPitch, SHOT_AT, W, type PitchProps, type Sim, type Weather } from './pitchSim';

const MARGIN_X = 3;
const MARGIN_Y = 2;

interface Props extends PitchProps {
  /** Le terrain partagé avec la vue 3D ; sans lui, la vue garde le sien. */
  simRef?: { current: Sim | null };
}

export function Pitch2D({ simRef, ...props }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ownSim = useRef<Sim | null>(null);
  const sims = simRef ?? ownSim;
  // Les valeurs lues par la boucle d'animation, toujours à jour sans relancer la boucle.
  const live = useRef<PitchProps>(props);
  live.current = props;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;

    // La dernière image dessinée : un changement de taille vide le canevas, on la redessine aussitôt (sinon, match
    // fini ou en pause, le terrain resterait vide jusqu'à la prochaine image).
    let redraw: (() => void) | null = null;
    const fit = (): void => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      redraw?.();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stop = runPitch(sims, live, (sim, L, u, time) => {
      redraw = () => draw(g, canvas, sim, L, u, time, calm);
      redraw();
    });
    return () => {
      stop();
      ro.disconnect();
    };
  }, [sims]);

  return <canvas ref={canvasRef} className="pitch2d" role="img" aria-label="Terrain vu du dessus : animation du match. Les actions sont décrites dans le fil du match." />;
}

function draw(g: CanvasRenderingContext2D, canvas: HTMLCanvasElement, sim: Sim, L: PitchProps, u: number, time: number, calm: boolean): void {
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
    g.moveTo(sim.trail[0].x, sim.trail[0].y - sim.trail[0].z * 0.55);
    for (const p of sim.trail) g.lineTo(p.x, p.y - p.z * 0.55);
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

  if (L.fx) sky(g, L.weather, time, calm, px);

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

/** Un nombre entre 0 et 1, toujours le même pour un même rang : de quoi semer gouttes et flocons sans rien retenir. */
const seed = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** La météo par-dessus le terrain : la pluie en traits obliques, la neige en flocons, le brouillard en voile. */
function sky(g: CanvasRenderingContext2D, weather: Weather, time: number, calm: boolean, px: number): void {
  const x0 = -MARGIN_X;
  const y0 = -MARGIN_Y;
  const w = W + 2 * MARGIN_X;
  const h = H + 2 * MARGIN_Y;
  if (weather === 'fog') {
    g.fillStyle = `rgba(196,206,200,${calm ? 0.24 : 0.22 + 0.05 * Math.sin(time * 0.4)})`;
    g.fillRect(x0, y0, w, h);
    return;
  }
  if (weather === 'rain') {
    // La pelouse s'assombrit sous la pluie.
    g.fillStyle = 'rgba(8,20,30,0.16)';
    g.fillRect(x0, y0, w, h);
    if (calm) return;
    g.strokeStyle = 'rgba(207,224,255,0.42)';
    g.lineWidth = Math.max(0.12, px);
    g.beginPath();
    for (let i = 0; i < 110; i++) {
      const x = x0 + ((seed(i, 1) * w + time * 9) % w);
      const y = y0 + ((seed(i, 2) * h + time * (52 + seed(i, 3) * 26)) % h);
      g.moveTo(x, y);
      g.lineTo(x + 0.45, y + 1.9);
    }
    g.stroke();
    return;
  }
  if (weather === 'snow') {
    g.fillStyle = 'rgba(255,255,255,0.1)';
    g.fillRect(x0, y0, w, h);
    if (calm) return;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 90; i++) {
      const x = x0 + ((seed(i, 4) * w + Math.sin(time * 0.8 + i) * 1.6 + w) % w);
      const y = y0 + ((seed(i, 5) * h + time * (5 + seed(i, 6) * 5)) % h);
      g.beginPath();
      g.arc(x, y, 0.28 + seed(i, 7) * 0.28, 0, Math.PI * 2);
      g.fill();
    }
  }
}
