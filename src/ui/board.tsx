// Gestion › Direction : la confiance de la direction, ce qui la fait bouger, les objectifs, et les demandes.

import {
  boardAnswer, boardMood, boardVerdict, budgetGift, canAsk, FIRE_BELOW, REQUEST_COST, REQUEST_TRUST, trustOf, wageRaise,
} from '../core/board';
import { wageBudget } from '../core/finances';
import { fireBelowOf, ultimatumOf } from '../core/owner';
import { OwnerCard } from './owner';
import { fmtMoney, MAX_LEVEL, upgradeCost } from '../core/economy';
import { seasonOutcome } from '../core/game';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { ObjectivesCard } from './hooksUi';

/** Une jauge de 0 à 100, avec le seuil du licenciement. */
export function TrustMeter({ trust, fireBelow = FIRE_BELOW }: { trust: number; fireBelow?: number }) {
  const mood = boardMood(trust);
  return (
    <div className="trust">
      <div className="trust-bar" role="img" aria-label={`Confiance de la direction : ${trust} sur 100, ${mood.word}`}>
        <span className="trust-fill" style={{ width: `${trust}%` }} />
        <span className="trust-mark" style={{ left: `${fireBelow}%` }} title="Sous ce seuil en fin de saison : licenciement" />
      </div>
      <p>
        <strong className={mood.cls}>{trust}/100</strong> · {mood.word}
      </p>
    </div>
  );
}

export function BoardPage({ game }: { game: Game }) {
  const ask = useStore((s) => s.askBoard);
  const trust = trustOf(game);
  const projected = boardVerdict(game, seasonOutcome(game).outcome);
  const open = canAsk(game);
  const stadeMax = game.buildings.stade >= MAX_LEVEL;
  return (
    <div className="screen screen-board">
      <div className="col">
        <section className="card">
          <h2>Confiance de la direction</h2>
          <TrustMeter trust={trust} fireBelow={fireBelowOf(game)} />
          {game.round > 0 && (
            <p className={projected.fired ? 'money-bad' : 'muted small'}>
              Si la saison s'arrêtait aujourd'hui, avec le bilan des objectifs : {projected.trust}/100
              {projected.fired ? ' — tu serais licencié.' : '.'}
            </p>
          )}
          <details className="more" open={trust < ultimatumOf(game)}>
            <summary>Ce qui fait bouger la confiance</summary>
            <ul className="rules">
              <li>Chaque match de championnat : victoire +2, défaite −2 (un point de plus dans un derby).</li>
              <li>Être à la place visée ou mieux : un petit bonus ; loin derrière : un malus, à chaque match.</li>
              <li>En fin de saison : +8 par objectif atteint, −6 par objectif manqué ; titre +12, montée +8, descente −25 (−12 pour un club tout juste monté).</li>
              <li>Sous {fireBelowOf(game)}/100 après le bilan : la direction te remercie, et tu repars dans un club en difficulté. Ce seuil dépend du propriétaire.</li>
              <li>Chaque nouvelle saison, elle repart d'une confiance plus mesurée : elle attend de nouveaux résultats.</li>
            </ul>
          </details>
        </section>
      </div>
      <div className="col">
        <OwnerCard game={game} />
        <ObjectivesCard />
      </div>
      <div className="col">
        <section className="card">
          <h2>Demander à la direction</h2>
          <p className="muted small">
            Une demande par saison. Acceptée si la confiance est assez haute (elle en coûte un peu) ; refusée sinon, et ça agace (−3).
          </p>
          <ul className="requests">
            <li>
              <span>
                <strong>Un budget de transferts</strong>
                <span className="muted small"> · +{budgetGift(game)} k€ · confiance {REQUEST_TRUST.budget} au moins · coûte {REQUEST_COST.budget} points</span>
              </span>
              <button type="button" className="btn btn-small" disabled={!open} onClick={() => ask('budget')}>
                Demander
              </button>
            </li>
            <li>
              <span>
                <strong>Plus de budget de salaires</strong>
                <span className="muted small">
                  {' '}
                  · +{fmtMoney(wageRaise(game))} par journée (sur {fmtMoney(wageBudget(game))}), jusqu'à la fin de la saison · confiance {REQUEST_TRUST.salaires} au
                  moins · coûte {REQUEST_COST.salaires} points
                </span>
              </span>
              <button type="button" className="btn btn-small" disabled={!open} onClick={() => ask('salaires')}>
                Demander
              </button>
            </li>
            <li>
              <span>
                <strong>Agrandir le stade</strong>
                <span className="muted small">
                  {' '}
                  · {stadeMax ? 'déjà au niveau maximum' : `la direction paie le niveau ${game.buildings.stade + 1} (${upgradeCost(game.buildings.stade)} k€)`} · confiance{' '}
                  {REQUEST_TRUST.stade} au moins · coûte {REQUEST_COST.stade} points
                </span>
              </span>
              <button type="button" className="btn btn-small" disabled={!open || stadeMax} onClick={() => ask('stade')}>
                Demander
              </button>
            </li>
          </ul>
          {!open && <p className="muted small">{boardAnswer(game) ?? 'Tu as déjà fait ta demande cette saison.'}</p>}
        </section>
      </div>
    </div>
  );
}
