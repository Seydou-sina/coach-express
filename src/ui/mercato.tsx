// Marché › Libres (les joueurs sans club) et Marché › Mercato (le journal des transferts).

import { useState } from 'react';
import { fmtMoney, SQUAD_MAX } from '../core/values';
import { budgetRefusal } from '../core/finances';
import { squadOf } from '../core/league';
import { ABROAD, budgets, FREE, freeBonus, freeWage, freeYears, movesOf } from '../core/mercato';
import { ovr } from '../core/ratings';
import type { Game, MercatoMove } from '../core/types';
import { useStore } from '../store';
import { Crest } from './bits';
import { MarketFacts } from './marcheCommun';
import { Gauge, Head, Icon, Info, Note, PlayerFull, PosBadge, Row, Tag } from './ds';
import { leagueName } from '../core/countries';

export function FreeAgentsPage({ game }: { game: Game }) {
  const sign = useStore((s) => s.signFree);
  const openSheet = useStore((s) => s.openSheet);
  const mine = squadOf(game, game.userClubId).length;
  const full = mine >= SQUAD_MAX;
  const list = game.free.map((a, i) => ({ a, i })).sort((x, y) => ovr(y.a.player) - ovr(x.a.player));
  return (
    <div className="screen screen-buy">
      <section className="card">
        <Head title="Joueurs libres">{list.length > 0 && <Tag tone="good">{list.length}</Tag>}</Head>
        <MarketFacts game={game} />
        <Info label="Comment signer un joueur libre">
          <p>Pas d'indemnité : une prime à la signature, et un contrat court. Les autres clubs signent aussi ces joueurs.</p>
        </Info>
        {list.length === 0 ? (
          <Note icon="users">Aucun joueur libre pour l'instant. Il en arrive à chaque fin de contrat.</Note>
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
    ['division', `${leagueName(game, div)} et toi`],
    ['ex', 'Tes anciens joueurs'],
    ['all', `Tout (${all.length})`],
  ];
  const place = (id: number) => {
    if (id === FREE) return <span className="move-club is-muted">libre</span>;
    if (id === ABROAD) return <span className="move-club is-muted">étranger</span>;
    const c = game.clubs[id];
    return (
      <span className={`move-club${id === game.userClubId ? ' is-me' : ''}${id === game.rivalId ? ' is-rival' : ''}`}>
        <Crest club={c} size={16} />
        <span>{c.short}</span>
      </span>
    );
  };
  const money = budgets(game, div);
  const top = Math.max(1, ...money.map((b) => Math.abs(b.cash)));
  return (
    <div className="screen screen-mercato">
      <section className="card fill ds-section">
        <Head title={`Mercato · saison ${game.season}`}>
          <Tag>{all.length} mouvements</Tag>
        </Head>
        <div className="sort-picker" role="group" aria-label="Mouvements affichés">
          {views.map(([id, label]) => (
            <button key={id} type="button" className={id === filter ? 'is-on' : undefined} aria-pressed={id === filter} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <Note icon="swap">Aucun mouvement pour l'instant. Le marché bouge après chaque journée de championnat.</Note>
        ) : (
          <ol className="ds-list is-flush moves">
            {shown.map((m: MercatoMove, i) => (
              <li key={`${m.season}-${m.round}-${m.name}-${i}`} className={m.ex || m.scout ? 'is-mine' : undefined}>
                <Row
                  lead={<PosBadge pos={m.pos} />}
                  title={
                    <>
                      {m.name} <span className="move-level">{m.level}</span>
                    </>
                  }
                  sub={
                    <span className="move-path">
                      <span className="move-round">J{m.round + 1}</span>
                      {place(m.from)}
                      <Icon name="chevron" />
                      {place(m.to)}
                      {m.scout && <Tag tone="good">ton scout</Tag>}
                      {m.forced && <Tag tone="bad">vente forcée</Tag>}
                      {m.loan && <Tag tone="info">prêt</Tag>}
                      {m.swap && <Tag tone="info">échange</Tag>}
                    </span>
                  }
                  end={m.fee > 0 ? <strong className="move-fee">{fmtMoney(m.fee)}</strong> : <span className="move-free">{m.swap ? 'échange' : 'libre'}</span>}
                />
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="card fill ds-section">
        <Head title={`Budgets · ${leagueName(game, div)}`} />
        <ol className="budgets">
          {money.map((b) => {
            const c = game.clubs[b.clubId];
            return (
              <li key={b.clubId} className={b.clubId === game.userClubId ? 'is-me' : undefined}>
                <Gauge
                  label={
                    <span className="move-club">
                      <Crest club={c} size={16} />
                      <span>{c.name}</span>
                    </span>
                  }
                  text={<span className={b.cash < 0 ? 'money-bad' : undefined}>{fmtMoney(Math.round(b.cash))}</span>}
                  value={Math.abs(b.cash)}
                  max={top}
                  tone={b.cash < 0 ? 'bad' : b.clubId === game.userClubId ? 'accent' : undefined}
                  size="thin"
                />
              </li>
            );
          })}
        </ol>
        <Info label="À quoi sert ce classement">
          <p>L'argent des clubs : les riches achètent, ceux qui finissent dans le rouge doivent vendre.</p>
        </Info>
      </section>
    </div>
  );
}
