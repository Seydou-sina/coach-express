// Les promesses aux joueurs à l'écran (voir core/promises.ts) : sur l'écran du club, une carte avec le visage de chaque
// joueur à qui l'on a promis quelque chose et où il en est (des cases match après match pour une place de titulaire,
// une jauge pour du temps de jeu), en rouge quand elle est en danger ; et ceux qu'on a trahis, qui veulent partir.

import { promisesOf, type PromiseView } from '../core/promises';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { shortName } from './bits';
import { Icon, Tag } from './ds';
import { Portrait } from './Portrait';

/** Où en est une promesse : une case par match (titulaire, pas titulaire, à venir), ou une jauge de matchs joués. */
export function PromiseTrack({ v }: { v: PromiseView }) {
  if (v.kind === 'xi') {
    const log = v.log ?? [];
    return (
      <span className="promise-track" aria-label={`Titulaire ${v.done} fois sur ${log.length} ; il en faut ${v.need} sur ${v.games}`}>
        {Array.from({ length: v.games ?? 0 }, (_, i) => (
          <i key={i} className={log[i] === undefined ? 'is-next' : log[i] ? 'is-yes' : 'is-no'} />
        ))}
      </span>
    );
  }
  return (
    <span className="promise-bar" aria-label={`${v.done} matchs joués sur ${v.need}`}>
      <i style={{ width: `${Math.min(100, (v.done / v.need) * 100)}%` }} />
    </span>
  );
}

export const promiseLabel = (v: PromiseView): string => `${v.kind === 'xi' ? 'Titulaire' : 'Temps de jeu'} · ${v.done}/${v.need}`;

export function PromisesCard({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const list = promisesOf(game);
  const betrayed = game.players.filter((p) => p.clubId === game.userClubId && p.betrayed !== undefined && p.wantsOut);
  if (list.length === 0 && betrayed.length === 0) return null;
  const danger = list.filter((v) => v.danger).length;
  return (
    <section className="card promises" aria-labelledby="promises-title">
      <div className="promises-head">
        <h2 id="promises-title">Promesses</h2>
        {danger > 0 && <Tag tone="bad">{danger > 1 ? `${danger} en danger` : 'en danger'}</Tag>}
      </div>
      <ul className="promise-list">
        {list.map((v) => (
          <li key={v.p.id} className={v.danger ? 'promise is-danger' : 'promise'}>
            <button type="button" className="promise-who" onClick={() => openSheet(v.p.id)} aria-label={`${v.p.first} ${v.p.last} : voir sa fiche`}>
              <Portrait p={v.p} size={44} />
              <span className="promise-name">
                <strong>{shortName(v.p)}</strong>
                <span className="promise-kind">{promiseLabel(v)}</span>
              </span>
            </button>
            <PromiseTrack v={v} />
          </li>
        ))}
        {betrayed.map((p) => (
          <li key={p.id} className="promise is-broken">
            <button type="button" className="promise-who" onClick={() => openSheet(p.id)} aria-label={`${p.first} ${p.last} : voir sa fiche`}>
              <Portrait p={p} size={44} />
              <span className="promise-name">
                <strong>{shortName(p)}</strong>
                <span className="promise-kind">Promesse rompue</span>
              </span>
            </button>
            <span className="promise-out">
              <Icon name="away" /> veut partir
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
