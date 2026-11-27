// Équipe › Consignes : les consignes d'équipe, le capitaine et le tireur, et le rapport sur le prochain adversaire.

import { form, nextUserMatch, squadOf, validBench, validLineup } from '../core/game';
import {
  adviceAgainst, FAST_GAP, LINE, ORDER_HELP, ORDER_LABEL, ordersOf, PASSING, PRESS, speedGap, WIDTH,
} from '../core/orders';
import { autoLineup, ovr, POS_LABEL, slotsOf, STYLE_LABEL } from '../core/ratings';
import type { Game, Instructions, Player } from '../core/types';
import { useStore } from '../store';
import { Crest, FormDots, StyleDuel } from './bits';
import { delegated } from '../core/assistant';
import { DelegateToggle } from './assistant';

type Key = 'press' | 'line' | 'width' | 'passing';
const ROWS: { key: Key; legend: string; options: readonly string[] }[] = [
  { key: 'press', legend: 'Pressing', options: PRESS },
  { key: 'line', legend: 'Hauteur de la défense', options: LINE },
  { key: 'width', legend: 'Largeur du jeu', options: WIDTH },
  { key: 'passing', legend: 'Jeu de passes', options: PASSING },
];

/** Les cinq consignes d'équipe. En version compacte (pendant le match), sans les explications. */
export function OrdersControls({ value, onChange, compact, disabled }: { value: Instructions; onChange: (o: Instructions) => void; compact?: boolean; disabled?: boolean }) {
  return (
    <div className={compact ? 'orders orders-compact' : 'orders'}>
      {ROWS.map((r) => (
        <fieldset key={r.key} className="seg" disabled={disabled}>
          <legend>{r.legend}</legend>
          <div className="seg-row">
            {r.options.map((o) => (
              <button
                key={o}
                type="button"
                className={value[r.key] === o ? 'seg-btn is-on' : 'seg-btn'}
                aria-pressed={value[r.key] === o}
                onClick={() => onChange({ ...value, [r.key]: o } as Instructions)}
              >
                {(ORDER_LABEL[r.key] as Record<string, string>)[o]}
              </button>
            ))}
          </div>
          {!compact && <p className="muted small order-help">{(ORDER_HELP[r.key] as Record<string, string>)[value[r.key]]}</p>}
        </fieldset>
      ))}
      <label className="check">
        <input type="checkbox" checked={value.trap} disabled={disabled} onChange={(e) => onChange({ ...value, trap: e.target.checked })} />
        Piège du hors-jeu
      </label>
      {!compact && <p className="muted small order-help">{ORDER_HELP.trap}</p>}
    </div>
  );
}

const name = (p: Player): string => `${p.first[0]}. ${p.last}`;

export function OrdersPage({ game }: { game: Game }) {
  const setTactic = useStore((s) => s.setTactic);
  const club = game.clubs[game.userClubId];
  const tactic = club.tactic;
  const orders = ordersOf(tactic);
  const squad = squadOf(game, club.id);
  const on = validLineup(game, club);
  const bench = validBench(game, club, on);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const sheet = [...on, ...bench].map((id) => byId.get(id)!).filter(Boolean);
  const setOrders = (o: Instructions): void => setTactic({ ...tactic, orders: o });
  // L'adjoint règle les consignes avant chaque match : on les voit, on ne les change pas.
  const byAssistant = delegated(game, 'tactic');

  // Le prochain adversaire : ses consignes, et la vitesse de ses attaquants face à tes défenseurs (et l'inverse).
  const uf = nextUserMatch(game);
  const opp = uf ? game.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home] : null;
  let advice: ReturnType<typeof adviceAgainst> = [];
  let gapTheirs = 0;
  if (opp) {
    const oppSquad = squadOf(game, opp.id);
    const oppById = new Map(oppSquad.map((p) => [p.id, p]));
    const oppSlots = slotsOf(opp.tactic.formation);
    const theirs = autoLineup(oppSquad, opp.tactic.formation).map((id, i) => ({ phy: oppById.get(id)?.phy ?? 50, slot: oppSlots[i] }));
    const mySlots = slotsOf(tactic.formation);
    const ours = on.map((id, i) => ({ phy: byId.get(id)?.phy ?? 50, slot: mySlots[i] }));
    gapTheirs = speedGap(theirs, ours);
    advice = adviceAgainst(ordersOf(opp.tactic), gapTheirs >= FAST_GAP, speedGap(ours, theirs) >= FAST_GAP);
  }
  const allAdvice = advice.reduce<Partial<Instructions>>((acc, a) => ({ ...acc, ...a.set }), {});
  // Ses joueurs dangereux : ceux qui ont déjà marqué cette saison.
  const danger = opp && !opp.country ? squadOf(game, opp.id).filter((p) => p.goals > 0).sort((a, b) => b.goals - a.goals).slice(0, 2) : [];
  const oppOrders = opp ? ordersOf(opp.tactic) : null;

  return (
    <div className="screen screen-orders">
      <div className="col">
        <section className="card fill">
          <h2>Consignes d'équipe</h2>
          <DelegateToggle game={game} task="tactic" label="Laisser l'adjoint régler la tactique et les consignes avant chaque match" />
          {byAssistant && <p className="muted small">Ton adjoint a choisi ces consignes pour le prochain adversaire. Décoche la case pour reprendre la main.</p>}
          <OrdersControls value={orders} onChange={setOrders} disabled={byAssistant} />
        </section>
      </div>

      <div className="col">
        <section className="card">
          <h2>Capitaine et tireur</h2>
          <label className="field">
            <span>Capitaine</span>
            <select
              value={tactic.captain ?? ''}
              onChange={(e) => setTactic({ ...tactic, captain: e.target.value === '' ? undefined : Number(e.target.value) })}
            >
              <option value="">Automatique (le meilleur mental sur le terrain)</option>
              {sheet.map((p) => (
                <option key={p.id} value={p.id}>
                  {name(p)} · {POS_LABEL[p.pos].toLowerCase()} · mental {p.men}
                </option>
              ))}
            </select>
          </label>
          <p className="muted small">Sur le terrain, il donne un peu plus de maîtrise (selon son mental) et calme les esprits : moins de cartons. S'il ne joue pas, l'équipe n'a pas de capitaine.</p>
          <label className="field">
            <span>Tireur (penaltys et coups francs)</span>
            <select
              value={tactic.taker ?? ''}
              onChange={(e) => setTactic({ ...tactic, taker: e.target.value === '' ? undefined : Number(e.target.value) })}
            >
              <option value="">Automatique (le plus sûr)</option>
              {sheet
                .filter((p) => p.pos !== 'G')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {name(p)} · attaque {p.att} · mental {p.men}
                  </option>
                ))}
            </select>
          </label>
          <p className="muted small">Il est proposé en premier quand tu choisis un tireur de penalty, et il frappe les coups francs directs.</p>
        </section>
      </div>

      <div className="col">
        <section className="card fill">
          <h2>Face au prochain adversaire</h2>
          {!opp || !oppOrders ? (
            <p className="muted">Pas de match à venir.</p>
          ) : (
            <>
              <p className="opp-line">
                <Crest club={opp} size={24} /> <strong>{opp.name}</strong>
                <span className="muted small">
                  {' '}
                  · {opp.tactic.formation} · {STYLE_LABEL[opp.tactic.style]}
                </span>
              </p>
              <StyleDuel mine={tactic.style} theirs={opp.tactic.style} />
              <p className="opp-form">
                <span className="muted small">Forme :</span> <FormDots letters={form(game, opp.id)} />
                {danger.length > 0 && (
                  <span className="muted small">
                    {' '}
                    · À surveiller : {danger.map((p) => `${p.last} (${p.goals} but${p.goals > 1 ? 's' : ''})`).join(', ')}
                  </span>
                )}
              </p>
              <dl className="ledger">
                <div>
                  <dt>Son pressing</dt>
                  <dd>{ORDER_LABEL.press[oppOrders.press]}</dd>
                </div>
                <div>
                  <dt>Sa défense</dt>
                  <dd>{ORDER_LABEL.line[oppOrders.line]}</dd>
                </div>
                <div>
                  <dt>Son jeu</dt>
                  <dd>
                    {ORDER_LABEL.width[oppOrders.width]} · {ORDER_LABEL.passing[oppOrders.passing]}
                  </dd>
                </div>
                <div>
                  <dt>Ses attaquants face à tes défenseurs</dt>
                  <dd className={gapTheirs >= FAST_GAP ? 'money-bad' : gapTheirs <= -FAST_GAP ? 'money-good' : ''}>
                    {gapTheirs >= FAST_GAP ? 'plus rapides' : gapTheirs <= -FAST_GAP ? 'moins rapides' : 'aussi rapides'}
                  </dd>
                </div>
              </dl>
              <h3 className="sub">Les conseils de ton adjoint</h3>
              <ul className="advice">
                {advice.map((a) => {
                  const done = a.set && Object.entries(a.set).every(([k, v]) => orders[k as keyof Instructions] === v);
                  return (
                    <li key={a.text}>
                      <span>{a.text}</span>
                      {a.set &&
                        (done || byAssistant ? (
                          <span className="tag tag-good">appliqué</span>
                        ) : (
                          <button type="button" className="btn btn-small" onClick={() => setOrders({ ...orders, ...a.set })}>
                            Appliquer
                          </button>
                        ))}
                    </li>
                  );
                })}
              </ul>
              {!byAssistant && Object.keys(allAdvice).length > 1 && (
                <div className="actions">
                  <button type="button" className="btn btn-primary btn-small" onClick={() => setOrders({ ...orders, ...allAdvice })}>
                    Appliquer tous les conseils
                  </button>
                </div>
              )}
              <p className="muted small">Le niveau de ses joueurs : environ {Math.round(squadOf(game, opp.id).map(ovr).sort((a, b) => b - a).slice(0, 11).reduce((s, x) => s + x, 0) / 11)}.</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
