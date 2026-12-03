// Équipe › Consignes : les consignes d'équipe, le capitaine et le tireur, et le rapport sur le prochain adversaire.

import { form, nextUserMatch, squadOf, validBench, validLineup } from '../core/league';
import {
  adviceAgainst, FAST_GAP, LINE, ORDER_HELP, ORDER_LABEL, ordersOf, PASSING, PRESS, speedGap, WIDTH,
} from '../core/orders';
import { autoLineup, ovr, POS_LABEL, slotsOf, STYLE_LABEL } from '../core/ratings';
import { detailOf } from '../core/attributes';
import { abilityOf } from '../core/abilities';
import {
  CORNER_AIM_LABEL, CORNER_AIMS, CORNER_AUTO_TEXT, TAKER_KINDS, TAKER_LABEL, takerOf, withCornerAim, withTaker, type CornerAim, type TakerKind,
} from '../core/setPieces';
import type { Game, Instructions, Player } from '../core/types';
import { useStore } from '../store';
import { Crest, FormDots, StyleDuel } from './bits';
import { delegated } from '../core/assistant';
import { DelegateToggle } from './assistant';
import { Head, Icon, Info, Note, PlayerRow, Row, Stat, Tag } from './ds';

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

/** Les notes qui comptent pour chaque sorte de coup de pied arrêté, et la capacité spéciale qui va avec. */
function takerNotes(p: Player, k: TakerKind): string {
  const gift = abilityOf(p);
  if (k === 'penalty') return `sang-froid ${detailOf(p, 'sfr')} · finition ${detailOf(p, 'fin')}${gift === 'penalty' ? ' · spécialiste' : ''}`;
  if (k === 'freekick') return `finition ${detailOf(p, 'fin')}${gift === 'coupfranc' ? ' · spécialiste' : ''}`;
  return `centre ${detailOf(p, 'cen')}${gift === 'centreur' ? ' · centreur' : ''}`;
}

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

  const oppLevel = opp ? Math.round(squadOf(game, opp.id).map(ovr).sort((x, y) => y - x).slice(0, 11).reduce((t, x) => t + x, 0) / 11) : 0;
  const captain = tactic.captain !== undefined ? byId.get(tactic.captain) : undefined;
  // Les tireurs désignés (ceux qui ne sont plus sur la feuille de match comptent comme « automatique »).
  const takerAt = (k: TakerKind): number | '' => {
    const id = takerOf(tactic, k);
    return id !== undefined && sheet.some((p) => p.id === id) ? id : '';
  };
  const aim = tactic.setPieces?.aim;

  return (
    <div className="screen screen-orders">
      <div className="col">
        <section className="card fill ds-section">
          <Head title="Consignes d'équipe">{byAssistant && <Tag tone="info">par l'adjoint</Tag>}</Head>
          <DelegateToggle game={game} task="tactic" label="Laisser l'adjoint régler la tactique et les consignes avant chaque match" />
          {byAssistant && <Note icon="users">Ton adjoint a choisi ces consignes pour le prochain adversaire. Décoche la case pour reprendre la main.</Note>}
          <OrdersControls value={orders} onChange={setOrders} disabled={byAssistant} />
        </section>
      </div>

      <div className="col">
        <section className="card ds-section">
          <Head title="Capitaine et coups de pied arrêtés" />
          {captain && (
            <ul className="ds-list">
              <li>
                <PlayerRow p={captain} sub={<span>capitaine · mental {captain.men}</span>} end={<Tag tone="warn">C</Tag>} />
              </li>
            </ul>
          )}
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
          {TAKER_KINDS.map((k) => (
            <label className="field" key={k}>
              <span>{TAKER_LABEL[k].label}</span>
              <select value={takerAt(k)} onChange={(e) => setTactic(withTaker(tactic, k, e.target.value === '' ? null : Number(e.target.value)))}>
                <option value="">{TAKER_LABEL[k].auto}</option>
                {sheet
                  .filter((p) => p.pos !== 'G')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {name(p)} · {takerNotes(p, k)}
                    </option>
                  ))}
              </select>
            </label>
          ))}
          <label className="field">
            <span>Combinaison sur corner</span>
            <select value={aim ?? ''} onChange={(e) => setTactic(withCornerAim(tactic, e.target.value === '' ? null : (e.target.value as CornerAim)))}>
              <option value="">Au choix du tireur</option>
              {CORNER_AIMS.map((a) => (
                <option key={a} value={a}>
                  {CORNER_AIM_LABEL[a].label}
                </option>
              ))}
            </select>
          </label>
          <p className="muted small order-help">{aim ? CORNER_AIM_LABEL[aim].text : CORNER_AUTO_TEXT}</p>
          <Info label="À quoi servent-ils ?">
            <p>Le capitaine donne un peu plus de maîtrise (selon son mental) et calme les esprits : moins de cartons. S'il ne joue pas, l'équipe n'a pas de capitaine.</p>
            <p>
              Chaque tireur désigné frappe ses coups de pied arrêtés s'il est sur le terrain. Sorti, expulsé, ou trop loin du ballon pour un corner ou un coup
              franc, il est remplacé par le choix automatique. Sur un coup franc bien placé (à moins de 28 mètres, dans l'axe), le tireur tente sa chance d'autant
              plus souvent qu'il est adroit, et presque toujours s'il en a fait sa spécialité.
            </p>
            <p>La combinaison sur corner ne compte que dans les matchs joués avec le moteur où chaque joueur est sur le terrain.</p>
          </Info>
        </section>
      </div>

      <div className="col">
        <section className="card fill ds-section">
          <Head title="Face au prochain adversaire" />
          {!opp || !oppOrders ? (
            <Note icon="calendar">Pas de match à venir.</Note>
          ) : (
            <>
              <Row
                className="opp-row"
                lead={<Crest club={opp} size={40} />}
                title={opp.name}
                sub={`${opp.tactic.formation} · ${STYLE_LABEL[opp.tactic.style]} · niveau ${oppLevel}`}
                end={<FormDots letters={form(game, opp.id).slice(-5)} />}
              />
              <StyleDuel mine={tactic.style} theirs={opp.tactic.style} />
              <div className="ds-stats opp-stats">
                <Stat label="Pressing" icon="bolt" value={ORDER_LABEL.press[oppOrders.press]} />
                <Stat label="Défense" icon="medic" value={ORDER_LABEL.line[oppOrders.line]} />
                <Stat label="Son jeu" icon="ball" value={ORDER_LABEL.width[oppOrders.width]} note={ORDER_LABEL.passing[oppOrders.passing]} />
                <Stat
                  label="Vitesse"
                  icon="clock"
                  value={gapTheirs >= FAST_GAP ? 'plus vite' : gapTheirs <= -FAST_GAP ? 'moins vite' : 'égale'}
                  tone={gapTheirs >= FAST_GAP ? 'bad' : gapTheirs <= -FAST_GAP ? 'good' : undefined}
                  note="de ses attaquants"
                />
              </div>
              {danger.length > 0 && (
                <div className="sq-group">
                  <h3>À surveiller</h3>
                  <ul className="ds-list">
                    {danger.map((p) => (
                      <li key={p.id}>
                        <PlayerRow
                          p={p}
                          full
                          sub={<span>{POS_LABEL[p.pos]}</span>}
                          end={
                            <span className="rank-value">
                              <strong>{p.goals}</strong>
                              <small>but{p.goals > 1 ? 's' : ''}</small>
                            </span>
                          }
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="sq-group">
                <h3>Les conseils de ton adjoint</h3>
                <ul className="ds-list">
                  {advice.map((a) => {
                    const done = a.set && Object.entries(a.set).every(([k, v]) => orders[k as keyof Instructions] === v);
                    return (
                      <li key={a.text}>
                        <Row
                          className="advice-row"
                          lead={<Icon name={done ? 'check' : 'users'} />}
                          title={a.text}
                          wrap
                          end={
                            a.set &&
                            (done || byAssistant ? (
                              <Tag tone="good">appliqué</Tag>
                            ) : (
                              <button type="button" className="btn btn-small" onClick={() => setOrders({ ...orders, ...a.set })}>
                                Appliquer
                              </button>
                            ))
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
              {!byAssistant && Object.keys(allAdvice).length > 1 && (
                <button type="button" className="btn btn-primary" onClick={() => setOrders({ ...orders, ...allAdvice })}>
                  Appliquer tous les conseils
                </button>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
