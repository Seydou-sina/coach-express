// Marché › Libres (les joueurs sans club) et Marché › Mercato (le journal des transferts).

import { useState } from 'react';
import { fmtMoney, SQUAD_MAX } from '../core/economy';
import { budgetRefusal } from '../core/finances';
import { squadOf } from '../core/game';
import { ABROAD, budgets, FREE, freeBonus, freeWage, freeYears, movesOf } from '../core/mercato';
import { ovr, POS_LABEL } from '../core/ratings';
import type { Game, MercatoMove } from '../core/types';
import { DIV_NAMES } from '../core/world';
import { useStore } from '../store';
import { Crest } from './bits';
import { MarketFacts } from './manage';
import { PlayerFull, Tag } from './ds';

export function FreeAgentsPage({ game }: { game: Game }) {
  const sign = useStore((s) => s.signFree);
  const openSheet = useStore((s) => s.openSheet);
  const mine = squadOf(game, game.userClubId).length;
  const full = mine >= SQUAD_MAX;
  const list = game.free.map((a, i) => ({ a, i })).sort((x, y) => ovr(y.a.player) - ovr(x.a.player));
  return (
    <div className="screen screen-buy">
      <section className="card">
        <div className="card-head">
          <h2>Joueurs libres</h2>

        </div>
        <MarketFacts game={game} />
        <p className="muted small">Pas d'indemnité : une prime à la signature, et un contrat court. Les autres clubs signent aussi ces joueurs.</p>
        {list.length === 0 ? (
          <p className="muted">Aucun joueur libre pour l'instant. Il en arrive à chaque fin de contrat.</p>
        ) : (
          <ul className="ds-pcs">
            {list.map(({ a, i }) => {
              const bonus = freeBonus(a.player);
              const from = a.from >= 0 ? game.clubs[a.from] : null;
              const exMine = a.from === game.userClubId;
              return (
                <li key={a.player.id}>
                  <PlayerFull
                    p={a.player}
                    onOpen={() => openSheet(a.player.id)}
                    tags={
                      <>
                        {exMine && <Tag tone="warn">ton ancien joueur</Tag>}
                        <Tag>{from ? `ex-${from.name}` : 'sans club'}</Tag>
                        <Tag>
                          {fmtMoney(freeWage(a.player))}/j. · {freeYears(a.player)} saison{freeYears(a.player) > 1 ? 's' : ''}
                        </Tag>
                      </>
                    }
                    why={budgetRefusal(game, freeWage(a.player))}
                  >
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={full || game.cash < bonus || !!budgetRefusal(game, freeWage(a.player))}
                    onClick={() => sign(i)}
                    aria-label={`Signer ${a.player.first} ${a.player.last} pour une prime de ${fmtMoney(bonus)}`}
                  >
                    Signer · prime {fmtMoney(bonus)}
                  </button>
                  </PlayerFull>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

type Filter = 'division' | 'ex' | 'all';

export function MercatoPage({ game }: { game: Game }) {
  const [filter, setFilter] = useState<Filter>('division');
  const div = game.clubs[game.userClubId].division;
  const inDiv = (id: number): boolean => id >= 0 && game.clubs[id]?.division === div;
  const all = movesOf(game, game.season);
  const shown = all.filter((m) =>
    filter === 'all' ? true : filter === 'ex' ? m.ex || m.scout : inDiv(m.from) || inDiv(m.to) || m.ex || m.scout,
  );
  const views: [Filter, string][] = [
    ['division', `${DIV_NAMES[div]} et toi`],
    ['ex', 'Tes anciens joueurs'],
    ['all', `Tout (${all.length})`],
  ];
  const place = (id: number) => {
    if (id === FREE) return <span className="muted">libre</span>;
    if (id === ABROAD) return <span className="muted">étranger</span>;
    const c = game.clubs[id];
    return (
      <span className={`club-cell${id === game.userClubId ? ' is-me' : ''}`}>
        <Crest club={c} size={16} />
        <span className="club-name">{c.name}</span>
        {id === game.rivalId && <span className="tag tag-bad">rival</span>}
      </span>
    );
  };
  const money = budgets(game, div);
  const top = Math.max(1, ...money.map((b) => b.cash));
  return (
    <div className="screen screen-mercato">
      <section className="card fill">
        <div className="card-head">
          <h2>Mercato · saison {game.season}</h2>
          <p className="muted small">{all.length} mouvements depuis le début de la saison</p>
        </div>
        <div className="tabs" role="group" aria-label="Mouvements affichés">
          {views.map(([id, label]) => (
            <button key={id} type="button" className={id === filter ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={id === filter} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="muted">Aucun mouvement pour l'instant. Le marché bouge après chaque journée de championnat.</p>
        ) : (
          <div className="table-wrap">
            <table className="table mercato">
              <thead>
                <tr>
                  <th scope="col" className="num" title="Journée">J</th>
                  <th scope="col">Joueur</th>
                  <th scope="col">De</th>
                  <th scope="col">Vers</th>
                  <th scope="col" className="num">Montant</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m: MercatoMove, i) => (
                  <tr key={`${m.season}-${m.round}-${m.name}-${i}`} className={m.ex || m.scout ? 'is-mine-move' : ''}>
                    <td className="num">{m.round + 1}</td>
                    <td className="name-td">
                      <span className={`pos-tag pos-${m.pos}`} title={POS_LABEL[m.pos]}>
                        {m.pos}
                      </span>{' '}
                      {m.name} <span className="muted small">· {m.level}</span>
                      {m.scout && <span className="tag tag-mid">repéré par ton scout</span>}
                      {m.forced && <span className="tag tag-bad" title="Le club vendeur avait la caisse dans le rouge">vente forcée</span>}
                      {m.loan && <span className="tag tag-mid">prêt</span>}
                      {m.swap && <span className="tag tag-mid">échange</span>}
                    </td>
                    <td>{place(m.from)}</td>
                    <td>{place(m.to)}</td>
                    <td className="num">{m.fee > 0 ? fmtMoney(m.fee) : <span className="muted">{m.swap ? 'échange' : 'libre'}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="card fill">
        <h2>Budgets · {DIV_NAMES[div]}</h2>
        <p className="muted small">L'argent des clubs : les riches achètent, ceux qui finissent dans le rouge doivent vendre.</p>
        <ol className="budgets">
          {money.map((b) => {
            const c = game.clubs[b.clubId];
            return (
              <li key={b.clubId} className={b.clubId === game.userClubId ? 'is-me' : ''}>
                <span className="club-cell">
                  <Crest club={c} size={16} />
                  <span className="club-name">{c.name}</span>
                </span>
                <span className="flow-bar flow-in" aria-hidden="true">
                  <span style={{ width: `${Math.max(2, (100 * Math.max(0, b.cash)) / top)}%` }} />
                </span>
                <strong className={b.cash < 0 ? 'money-bad' : ''}>{fmtMoney(Math.round(b.cash))}</strong>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
