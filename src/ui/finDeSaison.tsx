// L'écran de fin de saison : le verdict, le bilan de la direction, les récompenses et les offres d'emploi.

import { fmtMoney, seasonPrize } from '../core/values';
import { seasonOutcome, squadOf } from '../core/league';
import { leagueName } from '../core/countries';
import { useStore } from '../store';
import { Crest, ordinal } from './bits';
import { Fold, Head, Note, PlayerRow, Row, Stat, Tag } from './ds';
import { EURO_SPOTS } from '../core/euro';
import { jobOffers } from '../core/jobs';
import { ObjectivesCard } from './hooksUi';
import { LastCallCard } from './contracts';
import { boardMood, boardVerdict } from '../core/board';
import { firedOffer } from '../core/jobs';
import { NationsCard } from './coach';
import { AwardsCard, DivisionAwardsCard } from './milestones';
import { SeasonShareCard } from './seasonCard';
import { Legend, Standings } from './classements';

const OUTCOME_TEXT = {
  champion: { title: 'Champion !', text: 'Tu termines à la première place. Le trophée est à toi.', cls: 'banner-good' },
  promu: { title: 'Montée !', text: 'Tu accèdes à la division supérieure.', cls: 'banner-good' },
  maintenu: { title: 'Saison terminée', text: 'Tu restes dans la même division. La montée sera pour la prochaine.', cls: '' },
  relegue: { title: 'Descente', text: 'Tu descends d’une division. À toi de remonter tout de suite.', cls: 'banner-bad' },
} as const;

export function SeasonEnd() {
  const game = useStore((s) => s.game)!;
  const nextSeason = useStore((s) => s.nextSeason);
  const out = seasonOutcome(game);
  const o = OUTCOME_TEXT[out.outcome];
  const div = game.clubs[game.userClubId].division;
  const best = squadOf(game, game.userClubId).sort((a, b) => b.goals - a.goals)[0];
  const goesUp = out.outcome === 'promu' || (out.outcome === 'champion' && div > 0);
  const verdict = boardVerdict(game, out.outcome);
  const fired = verdict.fired ? firedOffer(game) : undefined;
  const offers = verdict.fired ? (fired ? [fired] : []) : jobOffers(game);
  const accept = (clubId: number): void => {
    const club = game.clubs[clubId];
    if (window.confirm(`Quitter ${game.clubs[game.userClubId].name} pour prendre les rênes de ${club.name} ? Ta caisse, tes installations, ton staff et ton effectif resteront ici ; tes trophées te suivent.`)) {
      nextSeason(clubId);
    }
  };

  return (
    <div className="shell">
    <main className="main">
    <div className="screen screen-season">
      <div className="col">
      <section className={`card ds-hero season-hero is-${out.outcome}`}>
        <p className="ds-hero-kicker">
          <span>Fin de la saison {game.season}</span>
          <span>{leagueName(game, div)}</span>
        </p>
        <div className="season-verdict">
          <Crest club={game.clubs[game.userClubId]} size={64} />
          <h1>{o.title}</h1>
          <p>
            {o.text}
            {out.outcome === 'champion' && goesUp ? ' Tu montes aussi en division supérieure.' : ''}
          </p>
        </div>
        <div className="ds-stats season-stats">
          <Stat label="Place" icon="chart" value={ordinal(out.position)} note={leagueName(game, div)} />
          <Stat label="Points" icon="star" value={out.points} />
          <Stat
            label="Prime"
            icon="euro"
            value={`+${fmtMoney(seasonPrize(game, out.position))}`}
            tone="good"
            note={out.position === 1 ? 'de champion, doublée' : 'de classement'}
          />
          <Stat
            label="Direction"
            icon="users"
            value={`${verdict.trust}/100`}
            tone={verdict.fired ? 'bad' : verdict.trust >= 60 ? 'good' : 'warn'}
            note={verdict.fired ? 'tu es remercié' : boardMood(verdict.trust).word}
          />
        </div>
        {out.division === 0 && out.position <= EURO_SPOTS && (
          <Note tone="good" icon="star">
            Qualifié pour la Coupe d'Europe la saison prochaine !
          </Note>
        )}
        {verdict.fired && (
          <Note tone="bad" icon="alert">
            La direction te remercie : sa confiance tombe à {verdict.trust}/100.
            {fired ? ` Tu rebondis à ${game.clubs[fired.clubId].name}, qui cherche un entraîneur.` : ''}
          </Note>
        )}
        {best && best.goals > 0 && (
          <PlayerRow
            p={best}
            full
            sub={<span>meilleur buteur du club</span>}
            end={
              <span className="rank-value">
                <strong>{best.goals}</strong>
                <small>buts</small>
              </span>
            }
          />
        )}
        <div className="ds-cta">
        <button
          type="button"
          className="btn btn-primary btn-big"
          onClick={() => (verdict.fired && fired ? nextSeason(fired.clubId) : nextSeason())}
        >
          {verdict.fired
            ? fired
              ? `Rejoindre ${game.clubs[fired.clubId].name} pour la saison ${game.season + 1}`
              : `Lancer la saison ${game.season + 1}`
            : offers.length > 0
              ? `Rester et lancer la saison ${game.season + 1}`
              : `Lancer la saison ${game.season + 1}`}
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => document.getElementById('partage')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          Partager ta saison en une image ↓
        </button>
        </div>
      </section>
      {/* Sur téléphone, la cérémonie vient juste sous le bandeau (sur grand écran : colonne du milieu). */}
      <div className="only-phone">
        <AwardsCard game={game} />
      </div>
      <LastCallCard game={game} />
      <SeasonShareCard game={game} />
      </div>
      <div className="col">
      <div className="only-wide">
        <AwardsCard game={game} />
      </div>
      <section className="card">
        <Head title="Classement final">
          <Tag tone={out.outcome === 'relegue' ? 'bad' : out.outcome === 'maintenu' ? undefined : 'good'}>{ordinal(out.position)}</Tag>
        </Head>
        {/* Sur téléphone, la place est dans le bandeau : le classement entier attend dans un volet, comme les objectifs. */}
        <Fold label="Voir le classement final">
          <Standings game={game} div={div} />
          <Legend div={div} />
        </Fold>
      </section>
      <ObjectivesCard title="Bilan des objectifs" fold />
      </div>
      <div className="col">
      <DivisionAwardsCard game={game} />
      <NationsCard game={game} />
      {offers.length > 0 && (
        <section className="card ds-section offers">
          <Head title="Propositions d'emploi">
            <Tag tone="warn">{offers.length}</Tag>
          </Head>
          <ul className="ds-list jobs">
            {offers.map((o) => (
              <li key={o.clubId} className="job">
                <Row
                  className="career-row"
                  lead={<Crest club={game.clubs[o.clubId]} size={40} />}
                  title={game.clubs[o.clubId].name}
                  wrap
                  sub={`${o.title} · ${leagueName(game, o.nextDivision)}${o.country ? ` · ${o.country}` : ''} la saison prochaine · onze de niveau ${Math.round(o.level)}`}
                />
                <p className="job-text">{o.text}</p>
                <button type="button" className="btn btn-small" onClick={() => accept(o.clubId)}>
                  Accepter l'offre de {game.clubs[o.clubId].short}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </div>
    </main>
    </div>
  );
}
