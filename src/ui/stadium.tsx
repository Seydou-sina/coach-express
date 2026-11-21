// Les chantiers du stade (agrandissement, places VIP, loges) et la banque (emprunt).

import { useState } from 'react';
import { fmtMoney, homeGate, MAX_LEVEL } from '../core/economy';
import {
  earlyRepayment, LOAN_PLANS, LOAN_TRUST, loanMax, loanRefusal, loanRemaining, SEAT_MAX, WORKS_CAPACITY, WORKS_LABEL,
  worksCost, worksLevel, worksMax, worksRefusal, worksRounds, type WorksKind,
} from '../core/stadium';
import type { Game } from '../core/types';
import { useStore } from '../store';

const KINDS: WorksKind[] = ['stade', 'vip', 'loges'];
const EFFECT: Record<WorksKind, string> = {
  stade: 'Plus de places : la recette de chaque match à domicile augmente.',
  vip: 'Des places plus chères : +6 % de recette par niveau.',
  loges: 'Des loges pour les entreprises : +10 % de recette par niveau.',
};
const rounds = (n: number): string => `${n} journée${n > 1 ? 's' : ''}`;

function Pips({ level, max }: { level: number; max: number }) {
  return (
    <span className="pips" role="img" aria-label={`Niveau ${level} sur ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < level ? 'pip is-on' : 'pip'} aria-hidden="true" />
      ))}
    </span>
  );
}

export function WorksCard({ game }: { game: Game }) {
  const build = useStore((s) => s.build);
  const goSub = useStore((s) => s.goSub);
  const w = game.works;
  return (
    <section className="card">
      <h2>Travaux</h2>
      {w ? (
        <div className="works-now">
          <p>
            <strong>{WORKS_LABEL[w.kind]}</strong> : encore {rounds(w.left)}. Pendant le chantier, {Math.round(WORKS_CAPACITY[w.kind] * 100)} % du stade est ouvert.
          </p>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((100 * (w.total - w.left)) / w.total)}>
            <span style={{ width: `${(100 * (w.total - w.left)) / w.total}%` }} />
          </div>
        </div>
      ) : (
        <p className="muted small">Un seul chantier à la fois. Il se paie au départ ; il avance d'un cran à chaque journée de championnat.</p>
      )}
      <ul className="works">
        {KINDS.map((k) => {
          const lvl = worksLevel(game, k);
          const max = worksMax(k);
          const refusal = worksRefusal(game, k);
          const cost = worksCost(game, k);
          return (
            <li key={k}>
              <div className="works-head">
                <strong>{WORKS_LABEL[k]}</strong>
                <Pips level={lvl} max={max} />
              </div>
              <p className="muted small">{EFFECT[k]}</p>
              {lvl >= max ? (
                <p className="muted small">Niveau maximum atteint.</p>
              ) : (
                <div className="works-actions">
                  <button type="button" className="btn btn-small btn-primary" disabled={refusal !== null} onClick={() => build(k)}>
                    Lancer · {fmtMoney(cost)} · {rounds(worksRounds(game, k))}
                  </button>
                  {refusal === 'cash' && (
                    <button type="button" className="linklike small" onClick={() => goSub('manage', 'finances')}>
                      Il manque {fmtMoney(Math.round((cost - game.cash) * 10) / 10)} : emprunter ?
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="muted small">
        Prochain match à domicile : <strong className="money-good">+{fmtMoney(homeGate(game))}</strong>
        {game.buildings.stade < MAX_LEVEL || (game.seats?.vip ?? 0) < SEAT_MAX ? '' : ' · stade au complet'}
      </p>
    </section>
  );
}

export function LoanCard({ game }: { game: Game }) {
  const borrow = useStore((s) => s.borrow);
  const repay = useStore((s) => s.repayLoan);
  const max = loanMax(game);
  const amounts = [Math.round(max / 3), Math.round((2 * max) / 3), max];
  const [amount, setAmount] = useState(amounts[1]);
  const [plan, setPlan] = useState(0);
  const l = game.loan;
  const refusal = loanRefusal(game, amount);
  const p = LOAN_PLANS[plan];
  const total = Math.round(amount * (1 + p.rate) * 10) / 10;
  return (
    <section className="card">
      <h2>Banque</h2>
      {l ? (
        <>
          <dl className="ledger">
            <div>
              <dt>Emprunt</dt>
              <dd>{fmtMoney(l.amount)}</dd>
            </div>
            <div>
              <dt>Échéance par journée</dt>
              <dd className="money-bad">−{fmtMoney(l.perRound)}</dd>
            </div>
            <div>
              <dt>Reste à payer</dt>
              <dd>
                {fmtMoney(loanRemaining(game))} · {rounds(l.left)}
              </dd>
            </div>
          </dl>
          <div className="actions">
            <button type="button" className="btn btn-small" disabled={game.cash < earlyRepayment(game)} onClick={repay}>
              Tout rembourser · {fmtMoney(earlyRepayment(game))}
            </button>
          </div>
          <p className="muted small">Rembourser en avance fait économiser 5 % de ce qui reste.</p>
        </>
      ) : (
        <>
          <p className="muted small">Pour financer des travaux ou un renfort tout de suite. Un seul emprunt à la fois ; l'échéance est prélevée à chaque journée.</p>
          <div className="loan-form">
            <label className="field">
              <span>Montant</span>
              <select value={amount} onChange={(e) => setAmount(Number(e.target.value))}>
                {amounts.map((a) => (
                  <option key={a} value={a}>
                    {fmtMoney(a)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Durée</span>
              <select value={plan} onChange={(e) => setPlan(Number(e.target.value))}>
                {LOAN_PLANS.map((x, i) => (
                  <option key={x.rounds} value={i}>
                    {x.label} · +{Math.round(x.rate * 100)} %
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="small">
            Tu rembourses {fmtMoney(total)} : <strong>{fmtMoney(Math.round((total / p.rounds) * 10) / 10)}</strong> par journée pendant {rounds(p.rounds)}.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-small btn-primary" disabled={refusal !== null} onClick={() => borrow(amount, plan)}>
              Emprunter {fmtMoney(amount)}
            </button>
            {refusal === 'trust' && <span className="muted small">La banque attend l'aval de la direction (confiance {LOAN_TRUST} au moins).</span>}
          </div>
        </>
      )}
    </section>
  );
}
