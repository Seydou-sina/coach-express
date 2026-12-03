// La négociation à l'écran : un bloc commun (historique, propositions restantes, ton prix, accepter, rompre), et la
// fenêtre de négociation d'un achat (marché ou rapport du scout).

import { openDialog } from './dialog';
import { useEffect, useId, useRef, useState } from 'react';
import { sellerFloor } from '../core/economy';
import { fmtMoney } from '../core/values';
import { isElite, live, MAX_TRIES, type HaggleOutcome } from '../core/haggle';
import { splitPlan } from '../core/transfers';
import type { Haggle } from '../core/types';
import { useStore } from '../store';
import { PlayerLine } from './marcheCommun';
import { Gauge, Note, Stat } from './ds';

/** Le bloc de négociation : les tours passés, ce qu'il reste, et la prochaine proposition. */
export function HaggleBox(props: {
  /** La négociation en cours (null : pas encore commencée). */
  state: Haggle | null;
  /** Le nom de l'autre partie : « Avenir Montsérac », « Le vendeur »… */
  them: string;
  /** L'étiquette du champ : « Ton prix (k€) »… */
  askLabel: string;
  /** Le prix proposé par défaut. */
  defaultAsk: number;
  /** Comment écrire une position (par défaut, un montant). */
  show?: (n: number) => string;
  onPropose: (ask: number) => void;
  /** Accepter la dernière position de l'autre partie. */
  onAccept?: () => void;
  acceptLabel?: string;
  onBreak?: () => void;
}) {
  const { state, them, askLabel, defaultAsk, onPropose, onAccept, acceptLabel, onBreak } = props;
  const show = props.show ?? fmtMoney;
  const askId = useId();
  const [ask, setAsk] = useState(defaultAsk);
  useEffect(() => setAsk(defaultAsk), [defaultAsk]);
  const tries = state?.tries ?? 0;
  const left = MAX_TRIES - tries;
  return (
    <div className="nego">
      {state && state.history.length > 0 && (
        <ol className="nego-history" aria-label="Les tours de la négociation">
          {state.history.map((h, i) => (
            <li key={i}>
              <span className="nego-turn">{i + 1}</span>
              <span>
                Toi <strong>{show(h.ask)}</strong>
              </span>
              <span className="nego-them">
                {them} <strong>{show(h.offer)}</strong>
              </span>
            </li>
          ))}
        </ol>
      )}
      <Gauge
        label={tries === 0 ? 'Propositions' : left === 1 ? 'Dernière chance' : `Encore ${left} propositions`}
        text={`${tries} sur ${MAX_TRIES}`}
        value={tries}
        max={MAX_TRIES}
        tone={left <= 1 ? 'bad' : 'warn'}
        size="thin"
      />
      <p className="nego-note">
        {tries === 0
          ? `Sans accord après ${MAX_TRIES} propositions, ${them.toLowerCase().startsWith('le ') ? them.toLowerCase() : them} met fin aux négociations.`
          : 'Les propositions restantes tiennent jusqu’au prochain match.'}
      </p>
      <div className="field-row">
        <label className="field" htmlFor={askId}>
          <span>{askLabel}</span>
          <input id={askId} type="number" min={0} step={1} value={Number.isFinite(ask) ? ask : ''} onChange={(e) => setAsk(Number(e.target.value))} className="input-price" />
        </label>
        <button type="button" className="btn" disabled={!Number.isFinite(ask) || ask < 0} onClick={() => onPropose(Math.round(ask))}>
          Proposer{Number.isFinite(ask) && ask >= 0 ? ` · ${show(Math.round(ask))}` : ''}
        </button>
      </div>
      {(onAccept || onBreak) && (
        <div className="actions">
          {onAccept && (
            <button type="button" className="btn btn-primary" onClick={onAccept}>
              {acceptLabel}
            </button>
          )}
          {onBreak && (
            <button type="button" className="btn btn-quiet" onClick={onBreak}>
              Rompre les négociations
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Une réponse en une phrase, après une proposition. */
export function outcomeText(o: HaggleOutcome | null, them: string, show: (n: number) => string = fmtMoney): string {
  if (!o) return 'Proposition impossible pour l’instant.';
  if (o.kind === 'accord') return `${them} accepte : ${show(o.price)}.`;
  if (o.kind === 'contre') return `${them} ne va pas jusque-là : ${show(o.offer)}.`;
  return `${them} met fin aux négociations : aucun accord après ${MAX_TRIES} propositions.`;
}

/** La fenêtre de négociation d'un achat : sur le marché, ou un joueur du rapport du scout. */
export function BuyHaggleDialog() {
  const game = useStore((s) => s.game);
  const target = useStore((s) => s.buyHaggle);
  const close = useStore((s) => s.closeBuyHaggle);
  const negotiate = useStore((s) => s.negotiateBuy);
  const acceptPrice = useStore((s) => s.acceptSellerPrice);
  const buy = useStore((s) => s.buy);
  const sign = useStore((s) => s.signFind);
  const ref = useRef<HTMLDialogElement>(null);
  const [last, setLast] = useState<string | null>(null);
  const item = game && target ? (target.source === 'market' ? game.market[target.index] : game.scouting.finds[target.index]) : undefined;
  const open = !!target && (!!item || !!last);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) openDialog(d);
    if (!open && d.open) d.close();
  }, [open]);

  const done = (): void => {
    setLast(null);
    close();
  };
  if (!game || !target || !open) return <dialog ref={ref} className="sheet sale" onClose={done} />;
  const state = item && live(game, item.haggle) ? item.haggle : null;
  const agreed = !!item && item.noDeal && !state;
  const doBuy = (split = false): void => {
    if (!item) return;
    const name = `${item.player.first} ${item.player.last}`;
    if (target.source === 'market') buy(target.index, split);
    else sign(target.index);
    setLast(`${name} signe pour ${fmtMoney(item.price)}.`);
  };

  return (
    <dialog ref={ref} className="sheet sale" onClose={done} aria-labelledby="buy-haggle-title">
      <div className="sheet-body">
        <div className="ds-head">
          <h2 id="buy-haggle-title">Négocier l’achat</h2>
          <button type="button" className="btn btn-small" onClick={done}>
            Fermer
          </button>
        </div>
        {!item ? (
          <div role="status">
            <Note tone="good" icon="check">
              {last}
            </Note>
          </div>
        ) : (
          <>
            <PlayerLine p={item.player} />
            <div className="ds-stats">
              <Stat label="Prix demandé" icon="euro" value={fmtMoney(item.price)} note={isElite(item.player) ? 'joueur d’exception : le vendeur lâche peu' : undefined} tone="warn" />
              <Stat label="Ta caisse" icon="euro" value={fmtMoney(game.cash)} tone={game.cash < item.price ? 'bad' : undefined} />
            </div>
            {last && (
              <div role="status">
                <Note tone={/accepte/.test(last) ? 'good' : /met fin/.test(last) ? 'bad' : undefined}>{last}</Note>
              </div>
            )}
            {agreed ? (
              <>
                <Note icon="check">Le prix est fixé : tu peux l’acheter à {fmtMoney(item.price)}.</Note>
                <div className="ds-pc-actions">
                  <button type="button" className="btn btn-primary" disabled={game.cash < item.price} onClick={() => doBuy()}>
                    {target.source === 'scout' && 'kind' in item && item.kind === 'pepite' ? 'Signer' : 'Acheter'} · {fmtMoney(item.price)}
                  </button>
                  {target.source === 'market' && (
                    <button type="button" className="btn" disabled={game.cash < splitPlan(item.price).now} onClick={() => doBuy(true)}>
                      En plusieurs fois
                    </button>
                  )}
                </div>
              </>
            ) : (
              <HaggleBox
                key={state?.tries ?? 0}
                state={state}
                them="Le vendeur"
                askLabel="Ton prix (k€)"
                defaultAsk={Math.round(state ? (state.history.at(-1)!.ask + state.offer) / 2 : sellerFloor(item.player, item.price) * 0.9)}
                onPropose={(ask) => setLast(outcomeText(negotiate(target.source, target.index, ask), 'Le vendeur'))}
                onAccept={state ? () => acceptPrice(target.source, target.index) : undefined}
                acceptLabel={state ? `Accepter ${fmtMoney(state.offer)}` : undefined}
              />
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
