// Marché › Vendre › Proposer : choisir un club, fixer son prix, puis négocier (4 propositions au plus) jusqu'à l'accord ou la rupture.

import { openDialog } from './dialog';
import { useEffect, useId, useRef, useState } from 'react';
import { quickSalePrice } from '../core/economy';
import { fmtMoney, valueOf } from '../core/values';
import { SELL_ON_DISCOUNT, SELL_ON_PCT } from '../core/mercato';
import { alreadyTried, clubView, INTEREST_LABEL, MAX_TRIES, pendingCounter, proposalClubs, type ClubView, type Interest, type ProposalResult } from '../core/proposals';
import type { Game } from '../core/types';
import { ovr, POS_LABEL } from '../core/ratings';
import type { Club, Player } from '../core/types';
import { useStore } from '../store';
import { Gauge, Note, PlayerRow, Stat } from './ds';
import { Crest } from './bits';
import { leagueName } from '../core/countries';

const ORDER: Interest[] = ['fort', 'moyen', 'faible', 'aucun'];
const TAG: Record<Interest, string> = { fort: 'tag tag-good', moyen: 'tag tag-mid', faible: 'tag tag-mid', aucun: 'tag tag-bad' };
const pct = Math.round(SELL_ON_PCT * 100);

export function SaleDialog() {
  const game = useStore((s) => s.game);
  const target = useStore((s) => s.saleTarget);
  const close = useStore((s) => s.closeSale);
  const propose = useStore((s) => s.proposeSale);
  const answer = useStore((s) => s.answerCounter);
  const ref = useRef<HTMLDialogElement>(null);
  const priceId = useId();
  const [clubId, setClubId] = useState<number | null>(null);
  const [price, setPrice] = useState<number>(0);
  const [sellOn, setSellOn] = useState(false);
  const [result, setResult] = useState<{ res: ProposalResult; club: string; name: string } | null>(null);
  const player = game && target !== null ? game.players.find((p) => p.id === target && p.clubId === game.userClubId) : undefined;
  // Le joueur a pu partir (vente acceptée) : la fenêtre reste ouverte pour afficher la réponse.
  const open = target !== null && (!!player || !!result);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) openDialog(d);
    if (!open && d.open) d.close();
  }, [open]);

  // Une nouvelle cible : on repart de zéro, au prix de sa valeur.
  useEffect(() => {
    if (player) {
      setClubId(null);
      setPrice(Math.round(valueOf(player)));
      setSellOn(false);
      setResult(null);
    }
  }, [target]);

  const done = (): void => {
    setResult(null);
    close();
  };

  if (!game || !open) return <dialog ref={ref} className="sheet sale" onClose={done} />;
  const counter = pendingCounter(game);
  const clubs = player
    ? proposalClubs(game)
        .map((c) => ({ c, view: clubView(game, player, c, sellOn), tried: alreadyTried(game, player.id, c.id) }))
        .sort(
          (a, b) =>
            ORDER.indexOf(a.view.interest) - ORDER.indexOf(b.view.interest) ||
            Math.abs(a.c.division - game.clubs[game.userClubId].division) - Math.abs(b.c.division - game.clubs[game.userClubId].division) ||
            a.c.name.localeCompare(b.c.name),
        )
    : [];
  const chosen = clubs.find((x) => x.c.id === clubId) ?? null;

  const submit = (): void => {
    if (!player || !chosen) return;
    const res = propose(player.id, chosen.c.id, price, sellOn);
    if (res) setResult({ res, club: chosen.c.name, name: `${player.first} ${player.last}` });
  };

  return (
    <dialog ref={ref} className="sheet sale" onClose={done} aria-labelledby="sale-title">
      <div className="sheet-body">
        <div className="ds-head">
          <h2 id="sale-title">{player ? `Proposer ${player.first} ${player.last}` : 'Proposition de vente'}</h2>
          <button type="button" className="btn btn-small" onClick={done}>
            Fermer
          </button>
        </div>

        {result ? (
          <div className="sale-result" role="status">
            {result.res.kind === 'accepte' && (
              <p className="money-good">
                {result.club} accepte : {result.name} part pour <strong>{fmtMoney(result.res.amount)}</strong>.
              </p>
            )}
            {result.res.kind === 'refuse' && <p className="money-bad">{result.res.reason}</p>}
            {result.res.kind === 'rupture' && <p className="money-bad">{result.res.reason}</p>}
            {result.res.kind === 'contre' &&
              (counter ? (
                <Negotiation
                  key={counter.tries}
                  club={result.club}
                  name={result.name}
                  counter={counter}
                  onPropose={(ask) => {
                    const res = propose(counter.playerId, counter.clubId, ask, counter.sellOn);
                    if (res) setResult({ ...result, res });
                  }}
                  onAccept={() => {
                    answer(true);
                    setResult({ ...result, res: { kind: 'accepte', amount: counter.amount } });
                  }}
                  onBreak={() => {
                    answer(false);
                    setResult({ ...result, res: { kind: 'rupture', reason: `Tu romps les négociations avec ${result.club}.` } });
                  }}
                />
              ) : (
                <p className="muted">La négociation avec {result.club} n’est plus en cours (elle tient jusqu’au prochain match).</p>
              ))}
            {player && result.res.kind !== 'contre' && (
              <button type="button" className="btn btn-small" onClick={() => setResult(null)}>
                Proposer à un autre club
              </button>
            )}
          </div>
        ) : (
          player && (
            <SaleForm
              player={player}
              clubs={clubs}
              clubId={clubId}
              setClubId={setClubId}
              price={price}
              setPrice={setPrice}
              sellOn={sellOn}
              setSellOn={setSellOn}
              priceId={priceId}
              quick={quickSalePrice(player, game)}
              onSubmit={submit}
            />
          )
        )}
      </div>
    </dialog>
  );
}

function SaleForm(props: {
  player: Player;
  clubs: { c: Club; view: ClubView; tried: boolean }[];
  clubId: number | null;
  setClubId: (id: number) => void;
  price: number;
  setPrice: (n: number) => void;
  sellOn: boolean;
  setSellOn: (b: boolean) => void;
  priceId: string;
  quick: number;
  onSubmit: () => void;
}) {
  const { player, clubs, clubId, setClubId, price, setPrice, sellOn, setSellOn, priceId, quick, onSubmit } = props;
  const game = useStore((s) => s.game)!;
  const value = Math.round(valueOf(player));
  const chosen = clubs.find((x) => x.c.id === clubId);
  const blocked = !chosen || chosen.tried || chosen.view.interest === 'aucun' || !(price >= 1);
  return (
    <>
      <PlayerRow p={player} full size={48} sub={<span>{POS_LABEL[player.pos]}, {player.age} ans</span>} level={ovr(player)} />
      <div className="ds-stats">
        <Stat label="Sa valeur" icon="chart" value={fmtMoney(value)} />
        <Stat label="Vente immédiate" icon="euro" value={fmtMoney(quick)} note="sans négocier" />
      </div>
      <h3 className="sub">À quel club le proposer ?</h3>
      <p className="nego-note">Chaque club te dit son intérêt, pas son prix. Une seule proposition par club pour ce joueur pendant ce mercato.</p>
      <ul className="picker-list" role="radiogroup" aria-label="Club à qui proposer le joueur">
        {clubs.map(({ c, view, tried }) => {
          const on = c.id === clubId;
          const off = tried || view.interest === 'aucun';
          return (
            <li key={c.id}>
              {/* Toute la ligne choisit le club : sur téléphone, le petit rond seul était une cible de 18 points. */}
              <label className={['pick-row', 'sale-row', on ? 'is-on' : '', off ? 'is-off' : ''].filter(Boolean).join(' ')}>
                <input type="radio" name="sale-club" checked={on} disabled={off} onChange={() => setClubId(c.id)} aria-label={`${c.name}, ${INTEREST_LABEL[view.interest]}`} />
                <Crest club={c} size={20} />
                <span className="sale-club">
                  <span className="sale-club-name">{c.name}</span>
                  <span className="muted small">
                    {c.country ?? leagueName(game, c.division)} · {tried ? 'déjà sollicité pendant ce mercato' : view.reason}
                  </span>
                </span>
                <span className={TAG[view.interest]}>{INTEREST_LABEL[view.interest]}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="field-row">
        <label className="field" htmlFor={priceId}>
          <span>Ton prix (k€)</span>
          <input id={priceId} type="number" min={1} step={1} value={Number.isFinite(price) ? price : ''} onChange={(e) => setPrice(Number(e.target.value))} className="input-price" />
        </label>
        <button type="button" className="btn btn-small" onClick={() => setPrice(Math.round(value * 0.9))}>
          −10 %
        </button>
        <button type="button" className="btn btn-small" onClick={() => setPrice(value)}>
          Sa valeur
        </button>
        <button type="button" className="btn btn-small" onClick={() => setPrice(Math.round(value * 1.1))}>
          +10 %
        </button>
      </div>
      <label className="small swap-sellon">
        <input type="checkbox" checked={sellOn} onChange={(e) => setSellOn(e.target.checked)} /> Garder {pct} % de sa prochaine revente (le club
        l’estime {Math.round(SELL_ON_DISCOUNT * 100)} % de moins)
      </label>
      <div className="actions">
        <button type="button" className="btn btn-primary" disabled={blocked} onClick={onSubmit}>
          Faire la proposition
        </button>
      </div>
    </>
  );
}

/** La négociation : l'historique des prix, la dernière offre du club, et ta prochaine proposition. */
function Negotiation(props: {
  club: string;
  name: string;
  counter: NonNullable<Game['saleCounter']>;
  onPropose: (ask: number) => void;
  onAccept: () => void;
  onBreak: () => void;
}) {
  const { club, name, counter, onPropose, onAccept, onBreak } = props;
  const askId = useId();
  const history = counter.history ?? [];
  const tries = counter.tries ?? 1;
  const left = MAX_TRIES - tries;
  const lastAsk = history.at(-1)?.ask ?? counter.amount;
  // Un pas vers le club : à mi-chemin entre ton dernier prix et son offre.
  const [ask, setAsk] = useState(Math.round((lastAsk + counter.amount) / 2));
  return (
    <div className="nego">
      <Note tone="warn" icon="euro">
        {club} ne va pas jusque-là pour {name} : son offre est de <strong>{fmtMoney(counter.amount)}</strong>.
      </Note>
      <ol className="nego-history" aria-label="Les tours de la négociation">
        {history.map((h, i) => (
          <li key={i}>
            <span className="nego-turn">{i + 1}</span>
            <span>
              Toi <strong>{fmtMoney(h.ask)}</strong>
            </span>
            <span className="nego-them">
              {club} <strong>{fmtMoney(h.offer)}</strong>
            </span>
          </li>
        ))}
      </ol>
      <Gauge
        label={left === 1 ? 'Dernière chance' : `Encore ${left} propositions`}
        text={`${tries} sur ${MAX_TRIES}`}
        value={tries}
        max={MAX_TRIES}
        tone={left <= 1 ? 'bad' : 'warn'}
        size="thin"
      />
      <p className="nego-note">Sans accord, le club mettra fin aux négociations. Son offre tient jusqu’au prochain match.</p>
      <div className="field-row">
        <label className="field" htmlFor={askId}>
          <span>Ton nouveau prix (k€)</span>
          <input id={askId} type="number" min={1} step={1} value={Number.isFinite(ask) ? ask : ''} onChange={(e) => setAsk(Number(e.target.value))} className="input-price" />
        </label>
        <button type="button" className="btn" disabled={!(ask >= 1)} onClick={() => onPropose(ask)}>
          Proposer {Number.isFinite(ask) && ask >= 1 ? fmtMoney(Math.round(ask)) : ''}
        </button>
      </div>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onAccept}>
          Accepter {fmtMoney(counter.amount)}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onBreak}>
          Rompre les négociations
        </button>
      </div>
    </div>
  );
}
