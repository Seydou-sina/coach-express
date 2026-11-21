// Équipe › Contrats : qui arrive en fin de contrat, ce qu'il demande pour rester, et la négociation.

import { useState } from 'react';
import {
  BONUS_LABEL, bonusAmount, bonusKinds, canHaggle, canRenew, CLAUSES, contractEnd, demandOf, maxYears, RENEW_FROM, wageWith,
  type BonusKind, type RenewOptions,
} from '../core/contracts';
import { fmtMoney, round1, wageBill, wageOf } from '../core/economy';
import { squadOf } from '../core/game';
import { ovr, POS_LABEL } from '../core/ratings';
import type { Game, Player, Pos } from '../core/types';
import { useStore } from '../store';
import { Potential } from './manage';

const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];
const odds = (x: number): string => (x >= 0.6 ? 'bonnes' : x >= 0.35 ? 'moyennes' : 'faibles');
const seasons = (n: number): string => `${n} saison${n > 1 ? 's' : ''}`;

export function ContractsPage({ game }: { game: Game }) {
  const squad = squadOf(game, game.userClubId).sort(
    (a, b) => (a.contract ?? 9) - (b.contract ?? 9) || POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a),
  );
  const [picked, setPicked] = useState<number | null>(null);
  const selected = squad.find((p) => p.id === picked) ?? squad.find(canRenew) ?? squad[0];
  const ending = squad.filter((p) => p.contract === 1).length;

  return (
    <div className="screen screen-contracts">
      <div className="col">{selected && <Negotiation game={game} p={selected} />}</div>
      <div className="col">
        <section className="card fill">
          <div className="card-head">
            <h2>Contrats de l'effectif</h2>
            <p className="muted small">
              {ending} en fin de contrat · salaires {fmtMoney(wageBill(game))} par journée
            </p>
          </div>
          <div className="table-wrap">
            <table className="table contracts">
              <thead>
                <tr>
                  <th scope="col">Poste</th>
                  <th scope="col">Joueur</th>
                  <th scope="col" className="num">Âge</th>
                  <th scope="col" className="num">Niv.</th>
                  <th scope="col" className="num">Salaire</th>
                  <th scope="col">Fin</th>
                  <th scope="col" className="num">Demande</th>
                </tr>
              </thead>
              <tbody>
                {squad.map((p) => {
                  const ask = canRenew(p) ? demandOf(game, p).wage : null;
                  return (
                    <tr key={p.id} className={`${p.id === selected?.id ? 'is-picked' : ''}${p.contract === 1 ? ' is-ending' : ''}`}>
                      <td>
                        <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
                          {p.pos}
                        </span>
                      </td>
                      <td className="name-td">
                        <button type="button" className="linklike" onClick={() => setPicked(p.id)} aria-label={`Négocier avec ${p.first} ${p.last}`}>
                          {p.first[0]}. {p.last}
                        </button>
                      </td>
                      <td className="num">{p.age}</td>
                      <td className="num pts">{ovr(p)}</td>
                      <td className="num">{fmtMoney(wageOf(p))}</td>
                      <td>{p.contract === 1 ? <span className="tag tag-bad">cette saison</span> : `saison ${contractEnd(game, p)}`}</td>
                      <td className="num">{ask === null ? <span className="muted">–</span> : fmtMoney(ask)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function Negotiation({ game, p }: { game: Game; p: Player }) {
  const renew = useStore((s) => s.renew);
  const openSheet = useStore((s) => s.openSheet);
  const max = maxYears(p);
  const [years, setYears] = useState(Math.min(2, max));
  const [promise, setPromise] = useState(false);
  const [bonus, setBonus] = useState<BonusKind | ''>('');
  const [clause, setClause] = useState<number | ''>('');
  const opts: RenewOptions = { promise, bonus: bonus || undefined, clause: clause === '' ? undefined : clause };
  const y = Math.min(years, max);
  const base = demandOf(game, p);
  const d = { ...base, wage: wageWith(base.wage, opts) };
  const lower = round1(d.wage * 0.85);
  const now = wageOf(p);
  const rise = now > 0 ? Math.round((100 * (d.wage - now)) / now) : 0;
  const open = canRenew(p);
  const haggle = canHaggle(game, p);

  return (
    <section className="card nego">
      <p className="kicker">{p.contract === 1 ? 'Dernière année de contrat' : 'Négociation'}</p>
      <h2>
        <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
          {p.first} {p.last}
        </button>
      </h2>
      <p className="muted small">
        {POS_LABEL[p.pos]}, {p.age} ans, niveau {ovr(p)} · potentiel <Potential p={p} />
      </p>
      <dl className="ledger">
        <div>
          <dt>Contrat actuel</dt>
          <dd>jusqu'à la fin de la saison {contractEnd(game, p)}</dd>
        </div>
        <div>
          <dt>Salaire actuel</dt>
          <dd>{fmtMoney(now)} par journée</dd>
        </div>
        {open && (
          <div>
            <dt>Il demande</dt>
            <dd className={rise > 0 ? 'money-bad' : 'money-good'}>
              {fmtMoney(d.wage)} ({rise >= 0 ? '+' : ''}
              {rise} %)
            </dd>
          </div>
        )}
      </dl>
      {!open ? (
        <p className="muted">
          Encore {seasons(p.contract ?? 0)} de contrat : il n'est pas pressé. Vous en reparlerez quand il en restera {RENEW_FROM} ou moins.
        </p>
      ) : (
        <>
          {d.reasons.length > 0 && (
            <ul className="reasons">
              {d.reasons.map((r) => (
                <li key={r.text} className={r.up ? 'reason-up' : 'reason-down'}>
                  <span aria-hidden="true">{r.up ? '▲' : '▼'}</span> {r.text}
                </li>
              ))}
            </ul>
          )}
          <fieldset className="seg">
            <legend>Prolonger de</legend>
            <div className="seg-row">
              {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" className={n === y ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={n === y} onClick={() => setYears(n)}>
                  {seasons(n)}
                </button>
              ))}
            </div>
          </fieldset>
          <p className="muted small">
            Nouveau contrat jusqu'à la fin de la saison {contractEnd(game, p) + y}.{max < 4 ? ` À ${p.age} ans, ${seasons(max)} au plus.` : ''}
          </p>
          <div className="perks">
            <label className="field">
              <span>Prime (−15 % sur le fixe)</span>
              <select value={bonus} onChange={(e) => setBonus(e.target.value as BonusKind | '')}>
                <option value="">Aucune</option>
                {bonusKinds(p).map((k) => (
                  <option key={k} value={k}>
                    {fmtMoney(bonusAmount(d.wage, k))} {BONUS_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Clause libératoire</span>
              <select value={clause} onChange={(e) => setClause(e.target.value === '' ? '' : Number(e.target.value))}>
                <option value="">Aucune</option>
                {CLAUSES.map((c, i) => (
                  <option key={c.factor} value={i}>
                    {c.label} (−{Math.round((1 - c.discount) * 100)} %)
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={promise} onChange={(e) => setPromise(e.target.checked)} />
            Lui promettre du temps de jeu (−10 %)
          </label>
          {(promise || clause !== '') && (
            <p className="muted small">
              {promise ? 'Il devra jouer au moins la moitié des matchs restants, sinon son moral chutera. ' : ''}
              {clause !== '' ? 'Pendant le mercato, un club qui paie la clause pourra l’emmener, même contre ton avis.' : ''}
            </p>
          )}
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => renew(p.id, y, 'accept', opts)}>
              Accepter · {fmtMoney(d.wage)}
            </button>
            <button type="button" className="btn" disabled={!haggle} onClick={() => renew(p.id, y, 'haggle', opts)}>
              Proposer {fmtMoney(lower)}
            </button>
          </div>
          <p className="muted small">
            {haggle
              ? `Chances qu'il accepte ${fmtMoney(lower)} : ${odds(d.haggle)}. S'il refuse, il se vexe et demande davantage.`
              : 'Il vient de refuser ton offre : attends le prochain match pour en refaire une.'}
          </p>
          {p.contract === 1 && <p className="muted small">Sans accord, il quittera le club libre à la fin de la saison.</p>}
        </>
      )}
    </section>
  );
}

/** Fin de saison : dernière chance de garder les joueurs en fin de contrat, au salaire qu'ils demandent. */
export function LastCallCard({ game }: { game: Game }) {
  const renew = useStore((s) => s.renew);
  const ending = squadOf(game, game.userClubId)
    .filter((p) => p.contract === 1)
    .sort((a, b) => ovr(b) - ovr(a));
  if (ending.length === 0) return null;
  return (
    <section className="card">
      <h2>Fins de contrat</h2>
      <p className="muted small">Dernière chance de les garder, au salaire qu'ils demandent. Les autres partiront libres.</p>
      <ul className="lastcall">
        {ending.map((p) => {
          const years = Math.min(2, maxYears(p));
          const ask = demandOf(game, p).wage;
          return (
            <li key={p.id}>
              <span className={`pos-tag pos-${p.pos}`}>{p.pos}</span>
              <span className="lastcall-name">
                {p.first[0]}. {p.last} <span className="muted small">· {p.age} ans, niveau {ovr(p)}</span>
              </span>
              <button type="button" className="btn btn-small" onClick={() => renew(p.id, years, 'accept')}>
                Prolonger {seasons(years)} · {fmtMoney(ask)}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
