// Marché › Scout : le scout, les pays qu'il connaît, la mission à lancer, et ses rapports.

import { useState } from 'react';
import { fmtMoney, SQUAD_MAX } from '../core/economy';
import { squadOf } from '../core/game';
import { POS_LABEL } from '../core/ratings';
import {
  BAND_LABEL, COUNTRIES, countryOf, FIND_DAYS, knowledgeOf, knowledgeWord, maxMissions, missionCost, missionRefusal,
} from '../core/scout';
import type { Game, Pos, ScoutBand } from '../core/types';
import { useStore } from '../store';
import { StaffCard } from './gestion';
import { isWindowOpen } from '../core/transfers';
import { PlayerLine } from './manage';

const POS_CHOICES: (Pos | null)[] = [null, 'G', 'D', 'M', 'A'];
const BANDS: ScoutBand[] = ['pepites', 'espoirs', 'confirmes'];
const days = (n: number): string => `${n} journée${n > 1 ? 's' : ''}`;

export function ScoutPage({ game }: { game: Game }) {
  const send = useStore((s) => s.sendScout);
  const sign = useStore((s) => s.signFind);
  const openBuyHaggle = useStore((s) => s.openBuyHaggle);
  const drop = useStore((s) => s.dropFind);
  const sc = game.scouting;
  // Par défaut, le pays que le scout connaît le mieux.
  const [country, setCountry] = useState(() => [...COUNTRIES].sort((a, b) => knowledgeOf(game, b.id) - knowledgeOf(game, a.id))[0].id);
  const [pos, setPos] = useState<Pos | null>(null);
  const [band, setBand] = useState<ScoutBand>('pepites');
  const c = countryOf(country);
  const know = knowledgeOf(game, country);
  const cost = missionCost(game, country);
  const refusal = missionRefusal(game, country);
  const full = squadOf(game, game.userClubId).length >= SQUAD_MAX;
  const why =
    refusal === 'no-scout'
      ? "Recrute d'abord un scout."
      : refusal === 'busy'
        ? `Ton scout est déjà en mission${maxMissions(game) < 2 ? ' : au niveau 3, il peut en mener deux à la fois' : ''}.`
        : refusal === 'cash'
          ? `Il te manque ${fmtMoney(Math.round((cost - game.cash) * 10) / 10)}.`
          : null;

  return (
    <div className="screen screen-scout">
      <div className="col">
        <StaffCard game={game} kind="scout" />
        <section className="card">
          <h2>Missions en cours</h2>
          {sc.missions.length === 0 ? (
            <p className="muted">{game.staff.scout > 0 ? 'Ton scout est au club, prêt à partir.' : 'Pas encore de scout.'}</p>
          ) : (
            <ul className="missions">
              {sc.missions.map((m) => (
                <li key={m.id}>
                  <strong>{countryOf(m.country).name}</strong>
                  <span className="muted small">
                    {m.pos ? POS_LABEL[m.pos].toLowerCase() : 'tous postes'} · {BAND_LABEL[m.band].toLowerCase()}
                  </span>
                  <span className="tag tag-mid">retour dans {days(m.left)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="col">
        <section className="card">
          <h2>Nouvelle mission</h2>
          <fieldset className="seg">
            <legend>Pays</legend>
            <div className="countries">
              {COUNTRIES.map((x) => {
                const k = knowledgeOf(game, x.id);
                return (
                  <button
                    key={x.id}
                    type="button"
                    className={x.id === country ? 'country is-on' : 'country'}
                    aria-pressed={x.id === country}
                    onClick={() => setCountry(x.id)}
                    title={x.profile}
                  >
                    <span className="country-name">{x.name}</span>
                    <span className="know-bar" aria-hidden="true">
                      <span style={{ width: `${k}%` }} />
                    </span>
                    <span className="muted small">
                      connu à {k} % · {days(x.trip)}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <p className="country-line">
            <strong>{c.name}</strong> : {c.profile.toLowerCase()}. Ton scout : {knowledgeWord(know)}.
          </p>
          <fieldset className="seg">
            <legend>Poste</legend>
            <div className="seg-row">
              {POS_CHOICES.map((p) => (
                <button key={p ?? 'tous'} type="button" className={p === pos ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={p === pos} onClick={() => setPos(p)}>
                  {p ? POS_LABEL[p] : 'Peu importe'}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="seg">
            <legend>Âge</legend>
            <div className="seg-row">
              {BANDS.map((b) => (
                <button key={b} type="button" className={b === band ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={b === band} onClick={() => setBand(b)}>
                  {BAND_LABEL[b]}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="actions">
            <button type="button" className="btn btn-primary" disabled={refusal !== null} onClick={() => send(country, pos, band)}>
              Envoyer le scout · {fmtMoney(cost)}
            </button>
            <span className="muted small">{why ?? `Retour dans ${days(c.trip)}.`}</span>
          </div>
        </section>
      </div>

      <div className="col">
        <section className="card fill">
          <div className="card-head">
            <h2>Rapports du scout</h2>
            <p className="muted small">
              Effectif : {squadOf(game, game.userClubId).length}/{SQUAD_MAX}
            </p>
          </div>
          {sc.finds.length === 0 ? (
            <p className="muted">Aucun joueur en vue. Envoie ton scout en mission : il reviendra avec 2 à 4 noms.</p>
          ) : (
            <ul className="pcards">
              {sc.finds.map((f, i) => (
                <li key={f.player.id} className="pcard">
                  <PlayerLine p={f.player} />
                  <div className="find-row">
                  <p className="find-meta">
                    <span className={f.kind === 'pepite' ? 'tag tag-good' : 'tag tag-mid'}>{f.kind === 'pepite' ? 'Pépite à signer' : 'Joueur à recruter'}</span>
                    <span className="muted small">
                      {countryOf(f.country).name} · {f.left} j.
                    </span>
                  </p>
                  <div className="find-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-small"
                      disabled={full || game.cash < f.price || !isWindowOpen(game)}
                      title={isWindowOpen(game) ? undefined : 'Mercato fermé : le joueur attend sa réouverture'}
                      onClick={() => sign(i)}
                      aria-label={`${f.kind === 'pepite' ? 'Signer' : 'Acheter'} ${f.player.first} ${f.player.last} pour ${fmtMoney(f.price)}`}
                    >
                      {f.kind === 'pepite' ? 'Signer' : 'Acheter'} · {fmtMoney(f.price)}
                    </button>
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={full || !isWindowOpen(game)}
                      onClick={() => openBuyHaggle('scout', i)}
                      aria-label={`Négocier le prix de ${f.player.first} ${f.player.last}`}
                    >
                      {f.noDeal ? 'Prix fixé' : 'Négocier'}
                    </button>
                    <button type="button" className="btn btn-quiet btn-small" onClick={() => drop(i)} aria-label={`Laisser filer ${f.player.first} ${f.player.last}`}>
                      Laisser filer
                    </button>
                  </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <details className="more">
            <summary>Comment lire un rapport</summary>
            <p>
              Une pépite se signe contre une prime ; un joueur confirmé s'achète. Chaque joueur attend ta réponse {days(FIND_DAYS)}, puis signe
              ailleurs. Quand ton scout connaît mal un pays, son avis sur le potentiel est flou, et il lui arrive de s'emballer pour une fausse
              pépite : le vrai potentiel se révèle après quelques matchs. Chaque mission lui apprend à mieux connaître le pays.
            </p>
          </details>
        </section>
      </div>
    </div>
  );
}
