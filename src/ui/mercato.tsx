// Marché › Libres (les joueurs sans club) et Marché › Mercato (le journal des transferts, et les comptes des clubs de
// la division : d'où vient l'argent de chacun, ce qu'il paie en salaires, ce qu'il a en caisse).

import { useState } from 'react';
import { fmtMoney, SQUAD_MAX, wageBill } from '../core/values';
import { budgetRefusal, seasonForecast } from '../core/finances';
import { clubMoney, type ClubMoney } from '../core/rivals';
import { ROUNDS } from '../core/world';
import { squadOf } from '../core/league';
import { ABROAD, FREE, freeBonus, freeWage, freeYears, movesOf } from '../core/mercato';
import { ovr } from '../core/ratings';
import type { Club, Game, MercatoMove, OwnerKind } from '../core/types';
import { useStore } from '../store';
import { Crest } from './bits';
import { MarketFacts } from './marcheCommun';
import { Head, Icon, Info, Note, PlayerFull, PosBadge, Row, Tag } from './ds';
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

/** Les quatre sources de recettes d'un club, dans l'ordre de la barre. */
const SOURCES = [
  ['gate', 'Billetterie'],
  ['sponsors', 'Sponsors'],
  ['tv', 'Télé'],
  ['prize', 'Primes'],
] as const;
const BACKER_TAG: Record<OwnerKind, string> = { mecene: 'Mécène', fonds: 'Fonds', magnat: 'Magnat' };

/**
 * Les comptes des clubs de la division, du plus riche au plus modeste : une barre de recettes par club (billetterie,
 * sponsors, télé, primes), un trait pour ses salaires, et sa caisse. Ton club y figure avec ses propres chiffres.
 */
function ClubAccounts({ game, div }: { game: Game; div: number }) {
  type Line = Pick<ClubMoney, 'income' | 'wages' | 'cash' | 'backer' | 'mood'> & { c: Club; me: boolean };
  const rows: Line[] = [];
  for (const c of game.clubs.filter((x) => x.division === div)) {
    if (c.id === game.userClubId) {
      rows.push({ c, me: true, income: seasonForecast(game), wages: Math.round(wageBill(game) * ROUNDS), cash: Math.round(game.cash), backer: game.owner?.kind ?? null, mood: null });
      continue;
    }
    const m = clubMoney(game, c);
    if (m) rows.push({ c, me: false, ...m });
  }
  rows.sort((a, b) => b.income.total - a.income.total);
  const top = Math.max(1, ...rows.map((r) => r.income.total));
  return (
    <section className="card fill ds-section">
      <Head title={`Comptes des clubs · ${leagueName(game, div)}`} />
      <ul className="acc-legend" aria-hidden="true">
        {SOURCES.map(([key, label]) => (
          <li key={key} className={`is-${key}`}>{label}</li>
        ))}
        <li className="is-wages">Salaires</li>
      </ul>
      <ol className="accounts">
        {rows.map((r) => {
          const share = Math.round((100 * r.wages) / Math.max(1, r.income.total));
          return (
            <li key={r.c.id} className={r.me ? 'is-me' : undefined}>
              <div className="acc-head">
                <span className="move-club">
                  <Crest club={r.c} size={16} />
                  <span>{r.c.name}</span>
                </span>
                {r.backer && <Tag tone="info">{BACKER_TAG[r.backer]}</Tag>}
                {r.mood === 'vend' && <Tag tone="bad">doit vendre</Tag>}
                {r.mood === 'recrute' && <Tag tone="good">recrute</Tag>}
                <strong>{fmtMoney(r.income.total)}</strong>
              </div>
              <div
                className="acc-bar"
                role="img"
                aria-label={`${r.c.name} : recettes de la saison ${fmtMoney(r.income.total)} (${SOURCES.map(([key, label]) => `${label.toLowerCase()} ${fmtMoney(r.income[key])}`).join(', ')}). Salaires : ${fmtMoney(r.wages)}, soit ${share} % des recettes. Caisse : ${fmtMoney(r.cash)}.`}
                style={{ width: `${Math.max(12, (100 * r.income.total) / top)}%` }}
              >
                {SOURCES.map(([key]) => (
                  <span key={key} className={`is-${key}`} style={{ flexGrow: Math.max(0, r.income[key]) }} />
                ))}
                <i style={{ left: `${Math.min(100, share)}%` }} />
              </div>
              <p className="acc-foot">
                Salaires {share} % · caisse <span className={r.cash < 0 ? 'money-bad' : undefined}>{fmtMoney(r.cash)}</span>
              </p>
            </li>
          );
        })}
      </ol>
      <Info label="Comment lire ces comptes">
        <p>
          La barre : les recettes attendues cette saison. Le trait blanc : la part qui part en salaires. Un club qui paie trop vend ses
          meilleurs joueurs ; un club qui a de la marge recrute. Monter, gagner et investir font grandir un club ; un repreneur gonfle son
          budget quelques saisons.
        </p>
      </Info>
    </section>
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
      <ClubAccounts game={game} div={div} />
    </div>
  );
}
