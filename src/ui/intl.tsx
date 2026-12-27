// La trêve internationale, sur l'écran du club (voir core/intl.ts) : les convoqués avec leur drapeau, le choix de garder
// un jeune, puis, au retour, leurs deux matchs (score, minutes, buts), leur fatigue et leurs blessures.

import { INTL_MORALE, intlOf, teamName } from '../core/intl';
import type { Game, IntlCall, Player } from '../core/types';
import { plural } from '../core/util';
import { useStore } from '../store';
import { shortName } from './bits';
import { Icon, Tag, useNarrow } from './ds';
import { Flag } from './flags';
import { Portrait } from './Portrait';

/** Les convoqués montrés d'emblée ; les autres se déplient. */
const SHOWN = 6;

export function IntlCard({ game }: { game: Game }) {
  const play = useStore((s) => s.playIntl);
  const b = intlOf(game);
  if (!b || b.calls.length === 0) return null;
  const byId = new Map(game.players.map((p) => [p.id, p]));
  const calls = b.calls.filter((c) => byId.has(c.id));
  if (calls.length === 0) return null;
  // Sur téléphone, deux convoqués en vue : les autres attendent derrière « Les n autres ».
  const narrow = useNarrow();
  const shown = narrow ? Math.min(2, SHOWN) : SHOWN;
  const item = (c: IntlCall) => (b.done ? <IntlBack key={c.id} p={byId.get(c.id)!} c={c} /> : <IntlCallCard key={c.id} p={byId.get(c.id)!} c={c} />);
  return (
    <section className="card intl" aria-labelledby="intl-title">
      <div className="intl-top">
        <span className="intl-flags" aria-hidden="true">
          {[...new Set(calls.map((c) => c.nation))].slice(0, 3).map((n) => (
            <Flag key={n} nation={n} size={36} />
          ))}
        </span>
        <div>
          <p className="kicker">{b.done ? 'Retour de sélection' : `${plural(calls.length, 'convoqué')}`}</p>
          <h2 id="intl-title">Trêve internationale</h2>
        </div>
      </div>
      <ul className="intl-list">{calls.slice(0, shown).map(item)}</ul>
      {calls.length > shown && (
        <details className="intl-more">
          <summary>{calls.length - shown > 1 ? `Les ${calls.length - shown} autres` : 'Un autre'}</summary>
          <ul className="intl-list">{calls.slice(shown).map(item)}</ul>
        </details>
      )}
      {!b.done && (
        <div className="camp-actions">
          <button type="button" className="btn btn-primary btn-big" onClick={play}>
            <Icon name="away" /> Lancer la trêve
          </button>
        </div>
      )}
    </section>
  );
}

/** Un convoqué, avant la trêve : sa sélection, et pour un jeune, le choix de le libérer ou de le garder. */
function IntlCallCard({ p, c }: { p: Player; c: IntlCall }) {
  const keep = useStore((s) => s.intlKeep);
  const openSheet = useStore((s) => s.openSheet);
  return (
    <li className={c.keep ? 'intl-card is-kept' : 'intl-card'}>
      <button type="button" className="intl-who" onClick={() => openSheet(p.id)} aria-label={`${p.first} ${p.last} : voir sa fiche`}>
        <span className="intl-portrait">
          <Portrait p={p} size={52} />
          <Flag nation={c.nation} size={24} />
        </span>
        <span className="intl-name">
          <strong>{shortName(p)}</strong>
          <span className={`intl-team is-${c.squad}`}>{teamName(c)}</span>
        </span>
      </button>
      {c.squad === 'A' ? (
        <Tag tone="info" title="Les clubs doivent libérer leurs internationaux A">
          {p.caps ? `${p.caps} sél.` : '1re sélection ?'}
        </Tag>
      ) : (
        <span className="intl-switch" role="radiogroup" aria-label={`${p.first} ${p.last} : le libérer ou le garder`}>
          <button type="button" role="radio" aria-checked={!c.keep} className={!c.keep ? 'is-on' : undefined} onClick={() => keep(p.id, false)}>
            Libérer
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!!c.keep}
            className={c.keep ? 'is-on' : undefined}
            onClick={() => keep(p.id, true)}
            title={`Il reste frais, mais le vit mal (moral ${INTL_MORALE.kept})`}
          >
            Garder
          </button>
        </span>
      )}
    </li>
  );
}

/** Un convoqué, au retour : ses deux matchs, et ce qu'il en rapporte. */
function IntlBack({ p, c }: { p: Player; c: IntlCall }) {
  const openSheet = useStore((s) => s.openSheet);
  const goals = (c.games ?? []).reduce((s, m) => s + m.goals, 0);
  return (
    <li className={`intl-card is-back${c.hurt ? ' is-hurt' : ''}`}>
      <button type="button" className="intl-who" onClick={() => openSheet(p.id)} aria-label={`${p.first} ${p.last} : voir sa fiche`}>
        <span className="intl-portrait">
          <Portrait p={p} size={52} />
          <Flag nation={c.nation} size={24} />
        </span>
        <span className="intl-name">
          <strong>{shortName(p)}</strong>
          <span className={`intl-team is-${c.squad}`}>{teamName(c)}</span>
        </span>
      </button>
      {c.keep ? (
        <span className="camp-gain is-bad">Gardé au club · moral {INTL_MORALE.kept}</span>
      ) : (
        <>
          <ol className="intl-games">
            {(c.games ?? []).map((m, i) => (
              <li key={i} className={m.gf > m.ga ? 'is-win' : m.gf < m.ga ? 'is-loss' : 'is-draw'}>
                <b>
                  {m.gf}–{m.ga}
                </b>
                <span className="intl-opp">{m.opp}</span>
                <span className="intl-min">{m.min > 0 ? `${m.min}'` : 'banc'}</span>
                {m.goals > 0 && <span className="intl-goals" aria-label={plural(m.goals, 'but')}>{'⚽'.repeat(m.goals)}</span>}
              </li>
            ))}
          </ol>
          <span className="camp-gains">
            {c.first && (
              <span className="camp-gain is-good">
                <Icon name="star" /> 1re sélection
              </span>
            )}
            {goals > 0 && <span className="camp-gain is-good">{plural(goals, 'but')}</span>}
            {c.dfresh !== undefined && c.dfresh < 0 && (
              <span className="camp-gain is-bad">
                <Icon name="bolt" /> {c.dfresh}
              </span>
            )}
            {c.hurt && (
              <span className="camp-gain is-bad">
                <Icon name="medic" /> blessé · {plural(c.hurt, 'journée')}
              </span>
            )}
          </span>
        </>
      )}
    </li>
  );
}
