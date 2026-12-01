// Le portrait d'un joueur dans les écrans : son visage, dessiné avec le modèle 3D du match (voir portraits.ts). Tant que
// ce dessin n'est pas prêt (ou si l'appareil n'a pas de 3D), le joueur a une silhouette à ses couleurs : son teint, ses
// cheveux, le maillot de son club.

import { useSyncExternalStore, type CSSProperties } from 'react';
import { appearanceOf, type Appearance, type Looked } from '../core/looks';
import type { Game, Player } from '../core/types';
import { useStore } from '../store';
import { armbandOf, keeperKits, patternOf } from './kit';
import { portraitOf, portraitVersion, subscribe } from './portraits';

/** Le maillot d'un joueur sans club (ou d'un club que le jeu ne connaît pas). */
const NEUTRAL: [string, string] = ['#66756d', '#2b3832'];

/** Les couleurs du club d'un joueur. */
const colorsOf = (g: Game | null, clubId: number): [string, string] => (g && clubId >= 0 ? g.clubs[clubId]?.colors : undefined) ?? NEUTRAL;

/** La silhouette d'attente : la tête au teint du joueur, ses cheveux, le maillot de son club. */
function Silhouette({ look, shirt }: { look: Appearance; shirt: string }) {
  return (
    <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
      <path d="M5 48c0-9.500 8-14 19-14s19 4.500 19 14z" fill={shirt} />
      <rect x="20.5" y="27" width="7" height="9" rx="3" fill={look.skin} />
      <ellipse cx="24" cy="20" rx="8.2" ry="10.2" fill={look.skin} />
      {look.style !== 'rasee' && <path d="M15.500 19.500C14.800 12 18.500 8.600 24 8.600s9.200 3.400 8.500 10.900c-1.100-3.400-3.300-4.900-8.500-4.900s-7.400 1.500-8.500 4.900z" fill={look.hair} />}
    </svg>
  );
}

/**
 * Le portrait d'un joueur, rond, de `size` points de côté. `full` : le joueur en pied, dans un cadre carré, avec le
 * brassard de capitaine si `captain` (pour la planche de contrôle).
 */
export function Portrait({ p, size = 44, className, full, captain }: { p: Looked & Pick<Player, 'clubId'>; size?: number; className?: string; full?: boolean; captain?: boolean }) {
  const colors = useStore((s) => colorsOf(s.game, p.clubId));
  useSyncExternalStore(subscribe, portraitVersion, portraitVersion);
  const look = appearanceOf(p);
  const keeper = p.pos === 'G';
  const shirt = keeper ? keeperKits([colors, colors])[0] : colors[0];
  const url = portraitOf({ look, shirt, trim: colors[1], pattern: patternOf(colors), keeper, full, armband: captain ? armbandOf(shirt) : null });
  const cls = `portrait${full ? ' portrait-full' : ''}${className ? ` ${className}` : ''}`;
  return (
    <span className={cls} style={{ width: size, height: size, '--kit': shirt } as CSSProperties}>
      {url ? <img src={url} alt="" width={size} height={size} draggable={false} /> : <Silhouette look={look} shirt={shirt} />}
    </span>
  );
}

/**
 * La planche des joueurs : tous les portraits d'un club, en grand, avec ce qui fait l'apparence de chacun. Elle ne
 * s'affiche que dans le mode capture (scène « portraits ») : c'est le contrôle de la variété des visages.
 */
export function PortraitWall({ game, clubIds }: { game: Game; clubIds: number[] }) {
  return (
    <main className="page portrait-wall">
      {clubIds.map((id, n) => (
        <section key={id} className="card">
          <h2>{game.clubs[id].name}</h2>
          {n === 0 && (
            <ul>
              {/* En pied : le brassard de capitaine (les trois premiers), les manches longues, la carrure, les chaussures. */}
              {[...game.players.filter((p) => p.clubId === id)]
                .sort((a, b) => Number(appearanceOf(b).sleeves) - Number(appearanceOf(a).sleeves) || a.id - b.id)
                .slice(0, 6)
                .map((p, i) => (
                  <li key={p.id}>
                    <Portrait p={p} size={170} full captain={i < 3} />
                    <span className="muted small">
                      {p.last} · {appearanceOf(p).height} cm{appearanceOf(p).sleeves ? ' · manches' : ''}
                      {i < 3 ? ' · brassard' : ''}
                    </span>
                  </li>
                ))}
            </ul>
          )}
          <ul>
            {game.players
              .filter((p) => p.clubId === id)
              .sort((a, b) => 'GDMA'.indexOf(a.pos) - 'GDMA'.indexOf(b.pos) || a.id - b.id)
              .map((p) => {
                const a = appearanceOf(p);
                return (
                  <li key={p.id}>
                    <Portrait p={p} size={96} />
                    <strong>
                      {p.first[0]}. {p.last}
                    </strong>
                    <span className="muted small">
                      {p.pos} · {p.age} ans · {a.height} cm
                    </span>
                    <span className="muted small">
                      {a.style} · {a.beard}
                      {a.band ? ' · bandeau' : ''}
                    </span>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </main>
  );
}
