// L'écran Calendrier : le championnat, la Coupe et la Coupe d'Europe.

import { standings } from '../core/league';
import { ROUNDS } from '../core/world';
import { leagueName } from '../core/countries';
import { useStore } from '../store';
import { Crest, ordinal, SubTabs } from './bits';
import { Head, Icon, Row, Spark, Stat, Tag } from './ds';
import { pointsSeries } from './today';
import { inEuro } from '../core/euro';
import { CupCard, EuroCard } from './hooksUi';
import { Legend, Standings } from './classements';

export function FixturesScreen() {
  const game = useStore((s) => s.game)!;
  const me = game.userClubId;
  const div = game.clubs[me].division;
  const mine = game.fixtures[div].filter((f) => f.home === me || f.away === me).sort((a, b) => a.round - b.round);
  const tab = (useStore((s) => s.sub.fixtures) as 'championnat' | 'coupe' | 'europe' | undefined) ?? 'championnat';
  const goSub = useStore((s) => s.goSub);
  const items: { id: 'championnat' | 'coupe' | 'europe'; label: string; dot?: boolean }[] = [
    { id: 'championnat', label: 'Championnat' },
    { id: 'coupe', label: 'Coupe' },
    { id: 'europe', label: "Coupe d'Europe", dot: inEuro(game) },
  ];
  const table = standings(game, div);
  const pos = table.findIndex((r) => r.clubId === me) + 1;
  const row = table[pos - 1];
  const points = pointsSeries(game, me);

  return (
    <div className="subpage">
    <SubTabs items={items} value={tab} onChange={(id) => goSub('fixtures', id)} label="Calendrier" />
    {tab === 'coupe' && (
      <div className="screen screen-one">
        <CupCard />
      </div>
    )}
    {tab === 'europe' && (
      <div className="screen screen-one">
        <EuroCard />
      </div>
    )}
    {tab === 'championnat' && (
    <div className="screen screen-fixtures">
    <div className="col">
    <section className="card fill">
      <Head title={`Championnat · saison ${game.season}`}>
        <Tag>{ROUNDS - row.p} à jouer</Tag>
      </Head>
      <ol className="ds-list fixture-list">
        {mine.map((f) => {
          const home = f.home === me;
          const opp = game.clubs[home ? f.away : f.home];
          const played = f.hg !== null && f.ag !== null;
          const gf = home ? f.hg : f.ag;
          const ga = home ? f.ag : f.hg;
          const res = !played ? '' : gf! > ga! ? 'V' : gf! < ga! ? 'D' : 'N';
          const next = f.round === game.round;
          return (
            <li key={f.round} className={next ? 'is-next' : played ? 'is-played' : undefined}>
              <Row
                lead={<Crest club={opp} size={30} />}
                title={opp.name}
                sub={
                  <>
                    Journée {f.round + 1} · {home ? 'à domicile' : "à l'extérieur"}
                    {opp.id === game.rivalId ? ' · derby' : ''}
                  </>
                }
                end={
                  played ? (
                    <span className="fx-result">
                      <strong>
                        {gf} – {ga}
                      </strong>
                      <span className={`form-dot form-${res}`}>{res}</span>
                    </span>
                  ) : next ? (
                    <Tag tone="warn" solid>
                      prochain match
                    </Tag>
                  ) : (
                    <Icon name={home ? 'home' : 'away'} className="fx-where-icon" />
                  )
                }
              />
            </li>
          );
        })}
      </ol>
    </section>
    </div>
    <div className="col">
      <section className="card ds-section">
        <Head title="Ta saison" />
        <div className="ds-stats">
          <Stat label="Place" icon="chart" value={ordinal(pos)} note={leagueName(game, div)}>
            {points.length > 2 && <Spark values={points} label={`Les points du club, journée après journée : ${row.pts} aujourd'hui`} />}
          </Stat>
          <Stat label="Points" icon="star" value={row.pts} note={`en ${row.p} match${row.p > 1 ? 's' : ''}`} />
          <Stat label="Bilan" icon="whistle" value={`${row.w}-${row.d}-${row.l}`} note="victoires, nuls, défaites" />
          <Stat label="Buts" icon="ball" value={`${row.gf}-${row.ga}`} note="marqués, encaissés" />
        </div>
      </section>
      <section className="card">
        <Head title={leagueName(game, div)} />
        <Standings game={game} div={div} compact />
        <Legend div={div} />
      </section>
    </div>
    </div>
    )}
    </div>
  );
}
