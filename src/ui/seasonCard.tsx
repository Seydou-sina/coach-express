// La carte de fin de saison, dessinée en image (1080 × 1350, le format des réseaux et des téléphones) : on l'enregistre,
// ou on la partage directement depuis le téléphone.

import { useEffect, useMemo, useRef, useState } from 'react';
import { seasonCard, seasonCardFile, seasonCardText, type SeasonCard } from '../core/seasonCard';
import type { Club, Game } from '../core/types';
import { SHIELD } from './bits';

const W = 1080;
const H = 1350;
const FONT = '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif';
const INK = '#f2f5f3';
const MUTED = '#9fb4a9';
const GOLD = '#f5c542';
const BAD = '#ff7a6b';

/** Le blason du club, comme dans le jeu : l'écusson, son motif, son liseré et son sigle. */
function drawCrest(ctx: CanvasRenderingContext2D, club: SeasonCard['club'], x: number, y: number, scale: number): void {
  const [c1, c2] = club.colors;
  const shield = new Path2D(SHIELD);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 24 / scale;
  ctx.shadowOffsetY = 8 / scale;
  ctx.fillStyle = c1;
  ctx.fill(shield);
  ctx.shadowColor = 'transparent';
  const plain = !club.pattern || club.pattern === 'uni';
  if (!plain) {
    ctx.save();
    ctx.clip(shield);
    ctx.fillStyle = c2;
    const p = club.pattern as NonNullable<Club['pattern']>;
    if (p === 'rayures') for (const sx of [8, 16, 24, 32]) ctx.fillRect(sx - 2, 0, 4, 44);
    else if (p === 'moities') ctx.fillRect(20, 0, 20, 44);
    else if (p === 'echarpe') ctx.fill(new Path2D('M-2 9 L9 -2 L42 31 L31 42 Z'));
    else if (p === 'chevron') ctx.fill(new Path2D('M0 13 L20 25 L40 13 L40 21 L20 33 L0 21 Z'));
    ctx.restore();
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = c2;
  ctx.stroke(shield);
  ctx.font = `800 ${club.short.length > 3 ? 9 : 11}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (!plain) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = c1;
    ctx.strokeText(club.short, 20, 25);
  }
  ctx.fillStyle = c2;
  ctx.fillText(club.short, 20, 25);
  ctx.restore();
}

/** Écrit un texte centré, en réduisant la taille s'il le faut pour qu'il tienne dans la largeur donnée. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, weight: number, size: number, max: number, color: string, align: CanvasTextAlign = 'center'): void {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${FONT}`;
    s -= 2;
  } while (ctx.measureText(text).width > max && s > 12);
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Dessine toute la carte. */
export function drawSeasonCard(ctx: CanvasRenderingContext2D, card: SeasonCard, site: string): void {
  const [c1] = card.club.colors;
  ctx.textBaseline = 'alphabetic';
  // Le fond : vert nuit, et la couleur du club qui descend du haut.
  ctx.fillStyle = '#08120d';
  ctx.fillRect(0, 0, W, H);
  const band = ctx.createLinearGradient(0, 0, 0, 640);
  band.addColorStop(0, c1);
  band.addColorStop(1, 'rgba(8, 18, 13, 0)');
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, W, 640);
  ctx.globalAlpha = 1;
  // Le rond central, en filigrane, au pied de la carte.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(W / 2, H + 60, 300, Math.PI, 2 * Math.PI);
  ctx.stroke();

  drawCrest(ctx, card.club, W / 2 - 100, 70, 5);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 14;
  fitText(ctx, card.club.name.toUpperCase(), W / 2, 370, 800, 72, W - 140, INK);
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  fitText(ctx, `SAISON ${card.season} · ${card.division.toUpperCase()}`, W / 2, 422, 700, 34, W - 140, MUTED);

  const verdict = card.outcome === 'relegue' ? BAD : card.outcome === 'maintenu' ? INK : GOLD;
  fitText(ctx, card.title.toUpperCase(), W / 2, 560, 800, 136, W - 120, verdict);
  fitText(ctx, card.place, W / 2, 625, 600, 42, W - 140, INK);

  let y = 700;
  for (const h of card.honours.slice(0, 3)) {
    fitText(ctx, `★  ${h}`, W / 2, y, 700, 36, W - 140, GOLD);
    y += 50;
  }

  // Les chiffres, deux par deux.
  y += 10;
  const boxW = (W - 80 * 2 - 24) / 2;
  card.figures.slice(0, 4).forEach((f, i) => {
    const bx = 80 + (i % 2) * (boxW + 24);
    const by = y + Math.floor(i / 2) * 132;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, 116, 18);
    ctx.fill();
    fitText(ctx, f.label.toUpperCase(), bx + 28, by + 44, 700, 26, boxW - 56, MUTED, 'left');
    fitText(ctx, f.value, bx + 28, by + 92, 800, 40, boxW - 56, INK, 'left');
  });
  y += Math.ceil(Math.min(4, card.figures.length) / 2) * 132 + 30;

  // Les héros de la saison, côte à côte, juste au-dessus du pied.
  const heroes = card.heroes.slice(0, 3);
  if (heroes.length > 0) {
    const top = Math.max(y + 6, H - 300);
    const colW = (W - 160) / heroes.length;
    heroes.forEach((h, i) => {
      const cx = 80 + colW * i + colW / 2;
      fitText(ctx, h.label.toUpperCase(), cx, top, 700, 24, colW - 24, MUTED);
      fitText(ctx, h.name, cx, top + 44, 800, 38, colW - 24, INK);
      fitText(ctx, h.detail, cx, top + 78, 500, 24, colW - 24, MUTED);
    });
  }

  // Le pied : le nom du jeu et son adresse.
  ctx.fillStyle = c1;
  ctx.fillRect(0, H - 14, W, 14);
  fitText(ctx, 'COACH EXPRESS', W / 2, H - 64, 800, 38, W - 140, INK);
  fitText(ctx, site, W / 2, H - 32, 600, 24, W - 140, MUTED);
}

/** L'adresse du jeu, telle qu'elle s'écrit sur la carte. */
const siteOf = (): string => `${window.location.host}${window.location.pathname.replace(/\/(index\.html)?$/, '')}`;

/** La carte de la saison : son aperçu, et de quoi l'enregistrer ou la partager. */
export function SeasonShareCard({ game }: { game: Game }) {
  const card = useMemo(() => seasonCard(game), [game]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    let live = true;
    const draw = (): void => {
      const ctx = canvas.current?.getContext('2d');
      if (!ctx || !live) return;
      drawSeasonCard(ctx, card, siteOf());
      setReady(true);
    };
    // La police du jeu d'abord, pour que la carte lui ressemble (sans elle, on dessine quand même).
    const fonts = document.fonts;
    if (fonts?.load) {
      Promise.all(['600', '700', '800'].map((w) => fonts.load(`${w} 40px "Barlow Condensed"`))).then(draw, draw);
    } else draw();
    return () => {
      live = false;
    };
  }, [card]);

  useEffect(() => {
    try {
      const probe = new File([new Blob()], 'carte.png', { type: 'image/png' });
      setCanShare(typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [probe] }));
    } catch {
      setCanShare(false);
    }
  }, []);

  const blob = (): Promise<Blob | null> => new Promise((done) => canvas.current?.toBlob(done, 'image/png') ?? done(null));

  const save = async (): Promise<void> => {
    const b = await blob();
    if (!b) return setNote("L'image n'a pas pu être fabriquée.");
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    a.download = seasonCardFile(card);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    setNote(`Image enregistrée : ${seasonCardFile(card)}.`);
  };

  const share = async (): Promise<void> => {
    const b = await blob();
    if (!b) return setNote("L'image n'a pas pu être fabriquée.");
    const file = new File([b], seasonCardFile(card), { type: 'image/png' });
    try {
      await navigator.share({ files: [file], title: `${card.club.name}, saison ${card.season}`, text: seasonCardText(card) });
      setNote(null);
    } catch (e) {
      // Partage annulé par le joueur : rien à dire.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setNote("Le partage n'a pas abouti : enregistre l'image à la place.");
    }
  };

  return (
    <section className="card share-card" id="partage">
      <h2>Ta saison en une image</h2>
      <canvas ref={canvas} width={W} height={H} className="share-canvas" role="img" aria-label={`Carte de la saison ${card.season} de ${card.club.name} : ${card.title} ${card.place}`} />
      <div className="actions">
        {canShare && (
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => void share()}>
            Partager
          </button>
        )}
        <button type="button" className={canShare ? 'btn' : 'btn btn-primary'} disabled={!ready} onClick={() => void save()}>
          Enregistrer l'image
        </button>
      </div>
      {note && (
        <p className="muted small" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
