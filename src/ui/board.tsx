// Gestion › Direction : la confiance de la direction (en anneau), ce que donnerait le bilan aujourd'hui, le propriétaire,
// les objectifs, et les demandes qu'on peut lui faire (une par saison). Les règles sont derrière un « ? ».

import { boardAnswer, boardMood, boardVerdict, budgetGift, canAsk, REQUEST_COST, REQUEST_TRUST, trustOf, wageRaise, type BoardRequest } from '../core/board';
import { fmtMoney, MAX_LEVEL, upgradeCost } from '../core/values';
import { wageBudget } from '../core/finances';
import { seasonOutcome } from '../core/league';
import { fireBelowOf, ultimatumOf } from '../core/owner';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { Head, Icon, Info, Note, Ring, Row, Tag, type IconName } from './ds';
import { ObjectivesCard } from './hooksUi';
import { OwnerCard } from './owner';
import { MeetingCard, PresidentCard } from './president';

/** La couleur de la confiance : bonne, à surveiller, ou mauvaise (sous l'ultimatum). */
export const trustTone = (trust: number, ultimatum: number): 'good' | 'warn' | 'bad' => (trust >= 60 ? 'good' : trust >= ultimatum ? 'warn' : 'bad');

/** La confiance de la direction : l'anneau, son humeur, ses deux seuils, et ce que donnerait le bilan aujourd'hui. */
function TrustCard({ game }: { game: Game }) {
  const trust = trustOf(game);
  const mood = boardMood(trust);
  const fire = fireBelowOf(game);
  const ultimatum = ultimatumOf(game);
  const projected = boardVerdict(game, seasonOutcome(game).outcome);
  const tone = trustTone(trust, ultimatum);
  return (
    <section className="card ds-section">
      <Head title="Confiance de la direction" />
      <div className="board-trust">
        <Ring value={trust} size={96} tone={tone} label={`Confiance de la direction : ${trust} sur 100, ${mood.word}`} />
        <div className="board-trust-text">
          <strong className={`board-mood is-${tone}`}>{mood.word}</strong>
          <div className="ds-tags">
            <Tag tone="bad" title="Sous ce seuil après le bilan de fin de saison, la direction te remercie">
              licencié sous {fire}
            </Tag>
            <Tag tone="warn" title="Sous ce seuil à la trêve, la direction pose un ultimatum">
              ultimatum sous {ultimatum}
            </Tag>
          </div>
        </div>
      </div>
      {game.round > 0 && (
        <Note tone={projected.fired ? 'bad' : projected.trust < ultimatum ? 'warn' : 'good'} icon={projected.fired ? 'alert' : 'chart'}>
          Si la saison s'arrêtait aujourd'hui, avec le bilan des objectifs : <strong>{projected.trust}/100</strong>
          {projected.fired ? ', et tu serais licencié.' : '.'}
        </Note>
      )}
      <Info label="Ce qui fait bouger la confiance">
        <ul className="board-rules">
          <li>Chaque match de championnat : victoire +2, défaite −2 (un point de plus dans un derby).</li>
          <li>Être à la place visée ou mieux : un petit bonus ; loin derrière : un malus, à chaque match.</li>
          <li>En fin de saison : +8 par objectif atteint, −6 par objectif manqué ; titre +12, montée +8, descente −25 (−12 pour un club tout juste monté).</li>
          <li>Sous {fire}/100 après le bilan : la direction te remercie, et tu repars dans un club en difficulté. Ce seuil dépend du propriétaire.</li>
          <li>Chaque nouvelle saison, elle repart d'une confiance plus mesurée : elle attend de nouveaux résultats.</li>
        </ul>
      </Info>
    </section>
  );
}

interface Request {
  what: BoardRequest;
  icon: IconName;
  title: string;
  gives: string;
  /** Pourquoi la demande est impossible (stade au maximum, travaux en cours), sinon null. */
  blocked: string | null;
}

/** Les demandes à la direction : ce que chacune apporte, la confiance qu'il faut, ce qu'elle coûte. Une par saison. */
function RequestsCard({ game }: { game: Game }) {
  const ask = useStore((s) => s.askBoard);
  const trust = trustOf(game);
  const open = canAsk(game);
  const answer = boardAnswer(game);
  const requests: Request[] = [
    { what: 'budget', icon: 'euro', title: 'Un budget de transferts', gives: `+${fmtMoney(budgetGift(game))} en caisse`, blocked: null },
    {
      what: 'salaires', icon: 'users', title: 'Plus de budget de salaires',
      gives: `+${fmtMoney(wageRaise(game))} par journée (sur ${fmtMoney(wageBudget(game))}) jusqu'à la fin de la saison`, blocked: null,
    },
    {
      what: 'stade', icon: 'stadium', title: 'Agrandir le stade',
      gives: `la direction paie le niveau ${game.buildings.stade + 1} (${fmtMoney(upgradeCost(game.buildings.stade))})`,
      blocked: game.buildings.stade >= MAX_LEVEL ? 'Le stade est déjà au niveau maximum.' : game.works ? 'Des travaux sont déjà en cours.' : null,
    },
  ];
  return (
    <section className="card ds-section">
      <Head title="Demander à la direction">{open ? <Tag tone="good">possible</Tag> : <Tag>déjà faite</Tag>}</Head>
      <ul className="ds-list">
        {requests.map((r) => {
          const enough = trust >= REQUEST_TRUST[r.what];
          return (
            <li key={r.what}>
              <Row
                className="board-ask"
                lead={<Icon name={r.icon} />}
                title={r.title}
                wrap
                sub={
                  <>
                    <span>{r.blocked ?? r.gives}</span>
                    {/* Ce qu'il faut et ce que ça coûte, en pastilles : la confiance qu'on a sur celle qu'il faut, et les points dépensés. */}
                    <span className="board-ask-cost ds-tags">
                      <Tag tone={enough ? 'good' : 'bad'} title={`Confiance de la direction : ${trust}, il en faut ${REQUEST_TRUST[r.what]}`}>
                        confiance {trust}/{REQUEST_TRUST[r.what]}
                      </Tag>
                      <Tag title={`La demande coûte ${REQUEST_COST[r.what]} points de confiance`}>−{REQUEST_COST[r.what]} points</Tag>
                    </span>
                  </>
                }
                end={
                  <button type="button" className="btn btn-small" disabled={!open || !!r.blocked} onClick={() => ask(r.what)} aria-label={`Demander : ${r.title}`}>
                    Demander
                  </button>
                }
              />
            </li>
          );
        })}
      </ul>
      {!open && answer && (
        <Note tone={/^La direction refuse/.test(answer) ? 'bad' : 'good'} icon={/^La direction refuse/.test(answer) ? 'alert' : 'check'}>
          {answer}
        </Note>
      )}
      <Info label="Comment la direction répond">
        <p>
          Une seule demande par saison, quelle qu'elle soit. La direction l'accepte si sa confiance atteint le seuil (elle est à {trust}/100), et cela lui en
          coûte quelques points ; sinon elle refuse, et ça l'agace (−3).
        </p>
      </Info>
    </section>
  );
}

export function BoardPage({ game }: { game: Game }) {
  return (
    <div className="screen screen-board">
      <div className="col">
        {game.meeting?.picked === undefined && <MeetingCard game={game} />}
        <PresidentCard game={game} />
        <TrustCard game={game} />
      </div>
      <div className="col">
        <OwnerCard game={game} />
        <ObjectivesCard />
      </div>
      <div className="col">
        <RequestsCard game={game} />
      </div>
    </div>
  );
}
