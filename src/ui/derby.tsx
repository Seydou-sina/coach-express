// Les derbys à l'écran (voir core/derby.ts) : le bandeau du prochain derby, aux couleurs des deux clubs, avec le bilan
// des confrontations ; et, au Palmarès, les derbys du club et leur plus beau souvenir.

import type { CSSProperties } from 'react';
import { derbyHistory, derbyLower, derbyName, derbyRecord, neighboursOf } from '../core/derby';
import type { DerbyGame, Game } from '../core/types';
import { Crest } from './bits';
import { Head, Icon, Note, Row, Tag } from './ds';

/** Le bilan d'une confrontation : victoires, nuls, défaites. */
export function DerbyScore({ w, d, l }: { w: number; d: number; l: number }) {
  return (
    <span className="derby-score" aria-label={`${w} victoire${w > 1 ? 's' : ''}, ${d} nul${d > 1 ? 's' : ''}, ${l} défaite${l > 1 ? 's' : ''}`}>
      <b className="is-win">{w}V</b>
      <b className="is-draw">{d}N</b>
      <b className="is-loss">{l}D</b>
    </span>
  );
}

/** Le bandeau d'un derby avant le match : son nom, les couleurs des deux clubs, le bilan. Rien si ce n'est pas un derby. */
export function DerbyBand({ game, oppId }: { game: Game; oppId: number }) {
  const name = derbyName(game, oppId);
  if (!name) return null;
  const me = game.clubs[game.userClubId];
  const opp = game.clubs[oppId];
  const r = derbyRecord(game, oppId);
  const style = { '--derby-a': me.colors[0], '--derby-b': opp.colors[0] } as CSSProperties;
  return (
    <div className="derby-band" style={style}>
      <span className="derby-flame" aria-hidden="true">
        <Icon name="bolt" />
      </span>
      <strong className="derby-name">{name}</strong>
      {r.games.length > 0 ? <DerbyScore {...r} /> : <span className="derby-first">1er derby</span>}
      <span className="derby-x2" title="Stade plein, supporters et prime de résultat comptent double">
        <Icon name="fans" /> ×2
      </span>
    </div>
  );
}

const score = (x: DerbyGame): string => `${x.gf}–${x.ga}`;

/** Au Palmarès : le rival et les voisins du club, avec le bilan de chaque derby, et le plus beau souvenir. */
export function DerbiesCard({ game }: { game: Game }) {
  const history = derbyHistory(game);
  const mine = history.filter((h) => h.club === game.userClubId);
  const played = new Set(mine.map((h) => h.opp));
  const div = game.clubs[game.userClubId].division;
  // Le rival, les voisins de la division, puis ceux qu'on a croisés en coupe.
  const opps = [
    ...(game.rivalId >= 0 ? [game.rivalId] : []),
    ...neighboursOf(game).filter((id) => id !== game.rivalId && (game.clubs[id].division === div || played.has(id))),
  ];
  const best = history
    .filter((h) => h.best)
    .map((h) => ({ ...h, best: h.best! }))
    .sort((a, b) => b.best.gf - b.best.ga - (a.best.gf - a.best.ga) || b.best.gf - a.best.gf)[0];
  const total = (game.derbies ?? []).length;
  if (opps.length === 0 && total === 0) return null;
  return (
    <section className="card ds-section derbies">
      <Head title="Tes derbys">
        {total > 0 && (
          <Tag tone="fire">
            {total} joué{total > 1 ? 's' : ''}
          </Tag>
        )}
      </Head>
      <ul className="ds-list">
        {opps.map((id) => {
          const r = derbyRecord(game, id);
          return (
            <li key={id}>
              <Row
                className="rival-row"
                lead={<Crest club={game.clubs[id]} size={36} />}
                title={game.clubs[id].name}
                sub={id === game.rivalId ? `Ton rival${derbyName(game, id) !== 'Derby' ? ` · ${derbyLower(derbyName(game, id)!)}` : ''}` : derbyName(game, id)}
                wrap
                end={r.games.length > 0 ? <DerbyScore {...r} /> : <Tag>à jouer</Tag>}
              />
            </li>
          );
        })}
      </ul>
      {best && (
        <p className="derby-memory">
          <Icon name="star" /> Plus beau souvenir : <strong>{score(best.best)}</strong> {best.best.home ? 'contre' : 'chez'} {game.clubs[best.opp].name}
          {best.best.cup ? ' en coupe' : ''}, saison {best.best.season}
          {best.club !== game.userClubId ? ` (avec ${game.clubs[best.club].name})` : ''}.
        </p>
      )}
      <Note icon="fans">Un derby : stade plein, supporters et prime de résultat ×2.</Note>
    </section>
  );
}
