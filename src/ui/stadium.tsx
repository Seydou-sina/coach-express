// Les chantiers du stade (agrandissement, places VIP, loges) et la banque (emprunt).

import { useState } from 'react';
import { fmtMoney } from '../core/values';
import {
  earlyRepayment, LOAN_PLANS, LOAN_TRUST, loanMax, loanRefusal, loanRemaining, WORKS_CAPACITY, WORKS_LABEL,
  worksCost, worksLevel, worksMax, worksRefusal, worksRounds, type WorksKind,
} from '../core/stadium';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { Fold, Gauge, Head, Icon, Info, Meter, Note, Row, Stat, Tag, type IconName } from './ds';

const KINDS: WorksKind[] = ['stade', 'vip', 'loges'];
const EFFECT: Record<WorksKind, string> = {
  stade: 'Plus de places : la recette de chaque match à domicile augmente.',
  vip: 'Des places plus chères : +6 % de recette par niveau.',
  loges: 'Des loges pour les entreprises : +10 % de recette par niveau.',
};
const ICON: Record<WorksKind, IconName> = { stade: 'stadium', vip: 'star', loges: 'users' };
const rounds = (n: number): string => `${n} journée${n > 1 ? 's' : ''}`;

/** Les chantiers du stade : celui en cours (et son avancement), puis chacun des trois, avec son niveau et son prix. */
export function WorksCard({ game }: { game: Game }) {
  const build = useStore((s) => s.build);
  const goSub = useStore((s) => s.goSub);
  const w = game.works;
  return (
    <section className="card ds-section">
      <Head title="Travaux">{w ? <Tag tone="warn">en cours</Tag> : <Tag tone="good">aucun chantier</Tag>}</Head>
      {w && (
        <div className="works-now">
          <Gauge label={WORKS_LABEL[w.kind]} text={`encore ${rounds(w.left)}`} value={w.total - w.left} max={w.total} tone="warn" size="thick" />
          <p>Pendant le chantier, {Math.round(WORKS_CAPACITY[w.kind] * 100)} % du stade est ouvert.</p>
        </div>
      )}
      <ul className="ds-list">
        {KINDS.map((k) => {
          const lvl = worksLevel(game, k);
          const max = worksMax(k);
          const refusal = worksRefusal(game, k);
          const cost = worksCost(game, k);
          return (
            <li key={k} className="works-item">
              <Row
                className="works-row"
                lead={<Icon name={ICON[k]} />}
                title={WORKS_LABEL[k]}
                sub={EFFECT[k]}
                wrap
                end={
                  <span className="works-level">
                    <strong>
                      {lvl}
                      <small>/{max}</small>
                    </strong>
                    <Meter value={lvl} max={max} size="thin" label={`Niveau ${lvl} sur ${max}`} />
                  </span>
                }
              />
              {lvl >= max ? (
                <p className="works-done">
                  <Icon name="check" /> Niveau maximum atteint.
                </p>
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
      <Info label="Comment se font les travaux">
        <p>Un seul chantier à la fois. Il se paie au départ ; il avance d'un cran à chaque journée de championnat.</p>
      </Info>
    </section>
  );
}

/** La banque : l'emprunt en cours (et son remboursement anticipé), ou le formulaire pour en faire un. */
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
    <section className="card ds-section">
      <Head title="Banque">{l ? <Tag tone="bad">emprunt en cours</Tag> : undefined}</Head>
      {l ? (
        <>
          <div className="ds-stats">
            <Stat label="Échéance" icon="calendar" value={`−${fmtMoney(l.perRound)}`} tone="bad" note="à chaque journée" />
            <Stat label="Reste à payer" icon="euro" value={fmtMoney(loanRemaining(game))} note={`encore ${rounds(l.left)}`} />
          </div>
          <Gauge
            label={`Emprunt de ${fmtMoney(l.amount)}`}
            text={`${fmtMoney(Math.max(0, Math.round((l.total - loanRemaining(game)) * 10) / 10))} remboursés sur ${fmtMoney(l.total)}`}
            value={l.total - loanRemaining(game)}
            max={l.total}
            size="thin"
          />
          <button type="button" className="btn" disabled={game.cash < earlyRepayment(game)} onClick={repay}>
            Tout rembourser · {fmtMoney(earlyRepayment(game))}
          </button>
          <Info label="Rembourser en avance">
            <p>Rembourser en avance fait économiser 5 % de ce qui reste.</p>
          </Info>
        </>
      ) : (
        // Sans emprunt en cours, le formulaire attend dans un volet sur téléphone ; le refus de la banque se voit fermé.
        // L'espace insécable garde le montant avec son unité quand la ligne se coupe.
        <Fold
          label={`Emprunter jusqu'à ${fmtMoney(max).replace(' ', ' ')}`}
          extra={refusal === 'trust' ? <Tag tone="warn">confiance {LOAN_TRUST} requise</Tag> : undefined}
        >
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
          <Row
            className="loan-sum"
            lead={<Icon name="calendar" />}
            title={
              <>
                <strong className="money-bad">{fmtMoney(Math.round((total / p.rounds) * 10) / 10)}</strong> par journée pendant {rounds(p.rounds)}
              </>
            }
            sub={`Tu rembourses ${fmtMoney(total)} en tout.`}
          />
          <button type="button" className="btn btn-primary" disabled={refusal !== null} onClick={() => borrow(amount, plan)}>
            Emprunter {fmtMoney(amount)}
          </button>
          {refusal === 'trust' && <Note tone="warn">La banque attend l'aval de la direction (confiance {LOAN_TRUST} au moins).</Note>}
          <Info label="À quoi sert un emprunt">
            <p>Pour financer des travaux ou un renfort tout de suite. Un seul emprunt à la fois ; l'échéance est prélevée à chaque journée.</p>
          </Info>
        </Fold>
      )}
    </section>
  );
}
