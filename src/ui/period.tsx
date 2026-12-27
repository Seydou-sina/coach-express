// Les défis de la période sur l'écran du club : le thème des trois journées, les trois défis et leurs primes, et la
// prime des trois réussis. Et, sur la carte du prochain match, le défi qui se joue ce soir-là (derby, choc de Noël…).

import { challengeNote, currentPeriod, PERIOD_EVENTS, periodSpan } from '../core/period';
import type { Game, PeriodChallenge } from '../core/types';
import { fmtMoney } from '../core/values';
import { Fold, Head, Icon, Row, Tag, type IconName } from './ds';

const LEVEL: Record<PeriodChallenge['level'], { word: string; tone: 'info' | 'warn' | 'fire' }> = {
  1: { word: 'Facile', tone: 'info' },
  2: { word: 'Moyen', tone: 'warn' },
  3: { word: 'Difficile', tone: 'fire' },
};
const STATE: Record<PeriodChallenge['state'], { icon: IconName; word: string; cls: string }> = {
  open: { icon: 'target', word: 'en cours', cls: 'obj-pending' },
  done: { icon: 'check', word: 'réussi', cls: 'obj-ok' },
  failed: { icon: 'alert', word: 'manqué', cls: 'obj-ko' },
};

export function PeriodCard({ game }: { game: Game }) {
  const p = currentPeriod(game);
  if (!p) return null;
  const ev = PERIOD_EVENTS[p.event];
  const [a, b] = periodSpan(p.index);
  const done = p.challenges.filter((c) => c.state === 'done').length;
  return (
    <section className="card period-card" aria-label="Défis de la période">
      <Head title="Défis de la période">
        <span className="muted small">
          Journées {a} à {b}
        </span>
      </Head>
      {/* Sur téléphone, les défis attendent derrière une ligne : le thème de la période, et combien sont réussis. */}
      <Fold label={ev.title} extra={<Tag tone={done > 0 ? 'good' : undefined}>{done} sur {p.challenges.length}</Tag>}>
      <p className={`period-event ev-${p.event}`}>
        <strong>{ev.title}</strong>
        <span>{ev.text}</span>
      </p>
      <ul className="ds-list is-flush">
        {p.challenges.map((c) => (
          <li key={c.kind}>
            <Row
              className={`objective period-challenge ${STATE[c.state].cls}`}
              lead={
                <span className="obj-mark" role="img" aria-label={STATE[c.state].word}>
                  <Icon name={STATE[c.state].icon} />
                </span>
              }
              title={c.text}
              sub={
                <>
                  <Tag tone={LEVEL[c.level].tone}>{LEVEL[c.level].word}</Tag> {challengeNote(game, c)}
                </>
              }
              wrap
              end={<span className="obj-reward">+{fmtMoney(c.reward)}</span>}
            />
          </li>
        ))}
      </ul>
      <p className={p.perfect ? 'period-bonus is-done' : 'period-bonus'}>
        {p.perfect ? (
          <>
            <Icon name="star" /> Sans faute ! La prime de <strong>{fmtMoney(p.bonus)}</strong> est versée.
          </>
        ) : (
          <>
            <Icon name="gift" /> Les trois réussis : <strong>+{fmtMoney(p.bonus)}</strong> en plus
            <span className="period-count">
              {done === 0 ? "Aucun pour l'instant" : `${done} sur ${p.challenges.length} réussi${done > 1 ? 's' : ''}`}
            </span>
          </>
        )}
      </p>
      </Fold>
    </section>
  );
}

/** Le défi qui se joue contre ce club au prochain match (derby, club mieux classé, choc de Noël), s'il y en a un. */
export function challengeAgainst(game: Game, oppId: number): PeriodChallenge | null {
  const p = currentPeriod(game);
  return p?.challenges.find((c) => c.state === 'open' && c.clubId === oppId) ?? null;
}
