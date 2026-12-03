// Équipe › Contrats : qui arrive en fin de contrat, ce qu'il demande pour rester, et la négociation. L'effectif est
// rangé en trois groupes (fin de contrat cette saison, peut prolonger, sous contrat) ; toucher un joueur ouvre la
// négociation avec lui.

import { useState } from 'react';
import {
  askOf, BONUS_LABEL, bonusAmount, bonusKinds, canHaggle, canRenew, CLAUSES, contractEnd, demandOf, maxYears, RENEW_FROM,
  type BonusKind, type RenewOptions,
} from '../core/contracts';
import { agentFee, agentOf, agentText, AGENT_STYLE } from '../core/agents';
import { fmtMoney, round1, wageBill, wageOf } from '../core/economy';
import { squadOf } from '../core/game';
import { ovr, POS_LABEL } from '../core/ratings';
import type { Game, Player, Pos } from '../core/types';
import { useStore } from '../store';
import { Head, Icon, Info, Level, Note, PlayerRow, Potential, Stat, Tag } from './ds';

const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];
const odds = (x: number): string => (x >= 0.6 ? 'bonnes' : x >= 0.35 ? 'moyennes' : 'faibles');
const seasons = (n: number): string => `${n} saison${n > 1 ? 's' : ''}`;

export function ContractsPage({ game }: { game: Game }) {
  const squad = squadOf(game, game.userClubId).sort(
    (a, b) => (a.contract ?? 9) - (b.contract ?? 9) || POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a),
  );
  const [picked, setPicked] = useState<number | null>(null);
  const selected = squad.find((p) => p.id === picked) ?? squad.find(canRenew) ?? squad[0];
  const groups: { title: string; players: Player[] }[] = [
    { title: 'Fin de contrat cette saison', players: squad.filter((p) => p.contract === 1) },
    { title: 'Peuvent prolonger', players: squad.filter((p) => p.contract !== 1 && canRenew(p)) },
    { title: 'Sous contrat', players: squad.filter((p) => !canRenew(p)) },
  ];
  const ending = groups[0].players.length;

  return (
    <div className="screen screen-contracts">
      <div className="col">{selected && <Negotiation key={selected.id} game={game} p={selected} />}</div>
      <div className="col">
        <section className="card fill">
          <Head title="Contrats de l'effectif">
            {ending > 0 ? <Tag tone="bad">{ending} en fin de contrat</Tag> : <Tag tone="good">aucune fin de contrat</Tag>}
          </Head>
          <p className="contracts-bill">
            <Icon name="euro" /> Salaires : <strong>{fmtMoney(wageBill(game))}</strong> par journée
          </p>
          {groups
            .filter((g) => g.players.length > 0)
            .map((g) => (
              <div key={g.title} className="sq-group">
                <h3>
                  {g.title} <span>{g.players.length}</span>
                </h3>
                <ul className="ds-list">
                  {g.players.map((p) => {
                    const ask = canRenew(p) ? askOf(demandOf(game, p)) : null;
                    return (
                      <li key={p.id} className={p.id === selected?.id ? 'contract-picked' : undefined}>
                        <PlayerRow
                          p={p}
                          onOpen={() => setPicked(p.id)}
                          sub={
                            <>
                              <span>{p.age} ans</span>
                              <span>{fmtMoney(wageOf(p))}/j.</span>
                              {p.contract !== 1 && <span>fin saison {contractEnd(game, p)}</span>}
                            </>
                          }
                          end={
                            <>
                              {ask !== null && (
                                <span className="contract-ask" title="Ce qu'il demande pour prolonger, par journée">
                                  <small>demande</small>
                                  <strong className={ask > wageOf(p) ? 'money-bad' : 'money-good'}>{fmtMoney(ask)}</strong>
                                </span>
                              )}
                              <Level value={ovr(p)} small />
                            </>
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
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
  const d = { ...base, wage: askOf(base, opts) };
  const agent = agentOf(p);
  const fee = agentFee(p, d.wage);
  const lower = round1(d.wage * 0.85);
  const now = wageOf(p);
  const rise = now > 0 ? Math.round((100 * (d.wage - now)) / now) : 0;
  const open = canRenew(p);
  const haggle = canHaggle(game, p);

  return (
    <section className="card ds-section nego">
      <Head title={p.contract === 1 ? 'Dernière année de contrat' : 'Négociation'}>
        <Tag tone={p.contract === 1 ? 'bad' : open ? 'warn' : undefined}>{p.contract === 1 ? 'fin cette saison' : `jusqu'à la saison ${contractEnd(game, p)}`}</Tag>
      </Head>
      <PlayerRow
        p={p}
        full
        size={56}
        onOpen={() => openSheet(p.id)}
        sub={
          <>
            <span>
              {POS_LABEL[p.pos]}, {p.age} ans
            </span>
            <Potential p={p} />
          </>
        }
      />
      <div className="ds-stats">
        <Stat label="Salaire actuel" icon="euro" value={fmtMoney(now)} note="par journée" />
        {open && (
          <Stat
            label="Il demande"
            icon="doc"
            value={fmtMoney(d.wage)}
            tone={rise > 0 ? 'bad' : 'good'}
            note={`${rise >= 0 ? '+' : ''}${rise} %`}
          />
        )}
      </div>
      {!open ? (
        <Note icon="clock">
          Encore {seasons(p.contract ?? 0)} de contrat : il n'est pas pressé. Vous en reparlerez quand il en restera {RENEW_FROM} ou moins.
        </Note>
      ) : (
        <>
          <p className="nego-note">
            {agent.style === 'famille' ? AGENT_STYLE.famille.text : `Son agent : ${agentText(agent)}. ${AGENT_STYLE[agent.style].text}`}
            {fee > 0 ? ` Sa commission : ${fmtMoney(fee)} à la signature (${fmtMoney(agentFee(p, lower))} si ton offre plus basse passe).` : ''}
          </p>
          {d.reasons.length > 0 && (
            <ul className="nego-reasons">
              {d.reasons.map((r) => (
                <li key={r.text} className={r.up ? 'is-up' : 'is-down'}>
                  <Icon name={r.up ? 'up' : 'down'} />
                  <span>{r.text}</span>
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
          <p className="nego-note">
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
            <Note tone="warn" icon="alert">
              {promise ? 'Il devra jouer au moins la moitié des matchs restants, sinon son moral chutera. ' : ''}
              {clause !== '' ? 'Pendant le mercato, un club qui paie la clause pourra l’emmener, même contre ton avis.' : ''}
            </Note>
          )}
          <div className="ds-pc-actions">
            <button type="button" className="btn btn-primary" onClick={() => renew(p.id, y, 'accept', opts)}>
              Accepter · {fmtMoney(d.wage)}
            </button>
            <button type="button" className="btn" disabled={!haggle} onClick={() => renew(p.id, y, 'haggle', opts)}>
              Proposer {fmtMoney(lower)}
            </button>
          </div>
          <p className="nego-note">
            {haggle
              ? `Chances qu'il accepte ${fmtMoney(lower)} : ${odds(d.haggle)}. S'il refuse, il se vexe et demande davantage.`
              : 'Il vient de refuser ton offre : attends le prochain match pour en refaire une.'}
          </p>
          {p.contract === 1 && <Note tone="bad">Sans accord, il quittera le club libre à la fin de la saison.</Note>}
          <Info label="Prime, clause, promesse : que changent-elles ?">
            <p>
              Chacune fait baisser le salaire fixe qu'il demande : une prime (−15 %) le paie quand il atteint un objectif, une clause libératoire lui
              permet de partir si un club la paie, une promesse de temps de jeu (−10 %) l'engage à le faire jouer.
            </p>
          </Info>
        </>
      )}
    </section>
  );
}

/** Fin de saison : dernière chance de garder les joueurs en fin de contrat, au salaire qu'ils demandent. */
export function LastCallCard({ game }: { game: Game }) {
  const renew = useStore((s) => s.renew);
  const openSheet = useStore((s) => s.openSheet);
  const ending = squadOf(game, game.userClubId)
    .filter((p) => p.contract === 1)
    .sort((a, b) => ovr(b) - ovr(a));
  if (ending.length === 0) return null;
  return (
    <section className="card ds-section">
      <Head title="Fins de contrat">
        <Tag tone="bad">{ending.length}</Tag>
      </Head>
      <Note tone="warn" icon="clock">
        Dernière chance de les garder, au salaire qu'ils demandent. Les autres partiront libres.
      </Note>
      <ul className="ds-list">
        {ending.map((p) => {
          const years = Math.min(2, maxYears(p));
          const ask = askOf(demandOf(game, p));
          return (
            <li key={p.id} className="lastcall">
              <PlayerRow p={p} onOpen={() => openSheet(p.id)} sub={<span>{p.age} ans · niveau {ovr(p)}</span>} end={<span className="fin-wage">{fmtMoney(ask)}/j.</span>} />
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
