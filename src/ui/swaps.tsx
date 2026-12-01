// Les échanges : Marché › Échanges (choisir un club et un de ses joueurs), la fenêtre d'échange (choisir lequel de
// tes joueurs part, et garder ou non un pourcentage à la revente), et la liste de tes pourcentages à la revente.

import { openDialog } from './dialog';
import { useEffect, useRef, useState } from 'react';
import { fmtMoney, valueOf } from '../core/economy';
import { squadOf } from '../core/game';
import { SELL_ON_DISCOUNT, SELL_ON_PCT, sellOnPlayers } from '../core/mercato';
import { ovr, POS_LABEL } from '../core/ratings';
import { askValue, isKeyPlayer, swapBlocked, swapHaggle, swapTargets, swapTerms, wouldPlay } from '../core/swaps';
import { HaggleBox, outcomeText } from './haggle';
import { aiWageBill } from '../core/rivals';
import { contractEnd } from '../core/contracts';
import { isWindowOpen, windowText } from '../core/transfers';
import type { Game, Player, Pos } from '../core/types';
import { DIV_NAMES, DIVISIONS } from '../core/world';
import { useStore } from '../store';
import { Crest } from './bits';

const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];
const byPos = (a: Player, b: Player): number => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a);
const pct = Math.round(SELL_ON_PCT * 100);

/** Le complément d'argent, en mots. */
function cashWords(cash: number, club: string): string {
  if (cash > 0) return `tu ajoutes ${fmtMoney(cash)}`;
  if (cash < 0) return `${club} ajoute ${fmtMoney(-cash)}`;
  return 'joueur contre joueur';
}

export function SwapsPage({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const openSwap = useStore((s) => s.openSwap);
  const myDiv = game.clubs[game.userClubId].division;
  const clubs = game.clubs.filter((c) => c.division < DIVISIONS && c.id !== game.userClubId).sort((a, b) => a.division - b.division || a.name.localeCompare(b.name));
  const [clubId, setClubId] = useState<number>(() => clubs.find((c) => c.division === myDiv)?.id ?? clubs[0].id);
  const club = game.clubs[clubId];
  const squad = [...swapTargets(game, clubId)].sort(byPos);
  const open = isWindowOpen(game);
  const sold = sellOnPlayers(game);

  return (
    <div className="screen screen-two">
      <div className="col">
        <section className="card fill">
          <div className="card-head">
            <h2>Les joueurs d'un club</h2>
            <label className="small swap-club">
              Club{' '}
              <select value={clubId} onChange={(e) => setClubId(Number(e.target.value))}>
                {Array.from({ length: DIVISIONS }, (_, d) => (
                  <optgroup key={d} label={DIV_NAMES[d]}>
                    {clubs
                      .filter((c) => c.division === d)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
          <p className="muted small">
            <Crest club={club} size={16} /> {club.name} · {DIV_NAMES[club.division]} · caisse {fmtMoney(club.cash ?? 0)} · salaires{' '}
            {fmtMoney(aiWageBill(game, club.id))} par journée
          </p>
          <div className="table-wrap">
          <table className="table swap-table">
            <thead>
              <tr>
                <th scope="col">Joueur</th>
                <th scope="col" className="num">Niv.</th>
                <th scope="col" className="num">Valeur</th>
                <th scope="col">Contrat</th>
                <th scope="col" className="num">Échange</th>
              </tr>
            </thead>
            <tbody>
              {squad.map((p) => (
                <tr key={p.id}>
                  <td className="name-td">
                    <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
                      {p.pos}
                    </span>{' '}
                    <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                      {p.first[0]}. {p.last}
                    </button>{' '}
                    <span className="muted small">{p.age} ans</span>
                    {isKeyPlayer(game, p) && <span className="tag tag-mid" title="L'un des 3 meilleurs du club : il coûte plus cher">joueur clé</span>}
                  </td>
                  <td className="num">{ovr(p)}</td>
                  <td className="num">{fmtMoney(valueOf(p))}</td>
                  <td>
                    {p.contract === 1 ? (
                      <span className="tag tag-mid" title="Dernière année : il vaut moins cher, et peut partir libre en fin de saison">
                        fin de saison
                      </span>
                    ) : p.contract ? (
                      <span className="muted small">saison {contractEnd(game, p)}</span>
                    ) : null}
                  </td>
                  <td className="num">
                    <button type="button" className="btn btn-small btn-row" disabled={!open} onClick={() => openSwap(p.id)} aria-label={`Proposer un échange pour ${p.first} ${p.last}`}>
                      Échanger
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      </div>
      <div className="col">
        <section className="card">
          <h2>Comment marche un échange</h2>
          <p className="muted small">
            {open ? '' : `${windowText(game)} : les échanges se font pendant le mercato. `}
            Tu proposes un de tes joueurs contre celui d'un club du pays. Le club demande 10 % de plus que la valeur de son joueur (35 % pour
            l'un de ses 3 meilleurs). Ton joueur compte à sa valeur s'il jouerait chez lui, à 60 % sinon, et à 70 % s'il a 31 ans ou plus.
            S'il manque de la valeur, tu ajoutes de l'argent ; s'il y en a trop, le club ajoute 80 % de la différence, dans la limite de sa
            caisse.
          </p>
          <p className="muted small">
            Tu peux garder {pct} % de la prochaine revente de ton joueur : le club l'estime alors {Math.round(SELL_ON_DISCOUNT * 100)} % de
            moins. Même chose quand tu acceptes une offre.
          </p>
          <p className="muted small">
            Les clubs paient des salaires, que couvrent leurs recettes (selon leur taille et leur classement). En fin de contrat, ils
            prolongent leurs joueurs utiles ; les autres, et parfois un bon joueur ambitieux, partent libres : Marché › Libres.
          </p>
        </section>
        <section className="card fill">
          <h2>Tes pourcentages à la revente</h2>
          {sold.length === 0 ? (
            <p className="muted small">Aucun pour l'instant. Tu touches ta part quand le club revend le joueur.</p>
          ) : (
            <ul className="loans">
              {sold.map((p) => (
                <li key={p.id}>
                  <span className="loan-text">
                    <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                      {p.first[0]}. {p.last}
                    </button>
                    <span className="muted small">
                      {' '}
                      · {game.clubs[p.clubId]?.name ?? "à l'étranger"} · valeur {fmtMoney(valueOf(p))}
                    </span>
                  </span>
                  <span className="tag tag-good">{Math.round((p.sellOn?.pct ?? 0) * 100)} % à la revente</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/** La fenêtre d'échange : quel joueur part, avec ou sans pourcentage à la revente, et les conditions du club. */
export function SwapDialog() {
  const game = useStore((s) => s.game);
  const target = useStore((s) => s.swapTarget);
  const close = useStore((s) => s.closeSwap);
  const swap = useStore((s) => s.swap);
  const openSheet = useStore((s) => s.openSheet);
  const ref = useRef<HTMLDialogElement>(null);
  const [mineId, setMineId] = useState<number | null>(null);
  const [sellOn, setSellOn] = useState(false);
  const [haggling, setHaggling] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const negotiateSwap = useStore((s) => s.negotiateSwap);
  const theirs = game && target !== null ? game.players.find((p) => p.id === target) : undefined;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (theirs && !d.open) openDialog(d);
    if (!theirs && d.open) d.close();
  }, [theirs]);

  const done = (): void => {
    setMineId(null);
    setSellOn(false);
    setHaggling(false);
    setSaid(null);
    close();
  };

  if (!game || !theirs) return <dialog ref={ref} className="sheet swap" onClose={done} />;
  const club = game.clubs[theirs.clubId];
  const mine = squadOf(game, game.userClubId)
    .filter((p) => !p.loanIn && !p.loanOut)
    .sort(byPos);
  const chosen = mine.find((p) => p.id === mineId) ?? null;
  const terms = chosen ? swapTerms(game, theirs.id, chosen.id, sellOn) : null;
  const haggle = chosen ? swapHaggle(game, theirs.id, chosen.id) : null;
  const blocked = chosen ? swapBlocked(game, theirs.id, chosen.id) : false;

  return (
    <dialog ref={ref} className="sheet swap" onClose={done} aria-labelledby="swap-title">
      <div className="sheet-body">
        <div className="card-head">
          <h2 id="swap-title">Échange avec {club.name}</h2>
          <button type="button" className="btn btn-small" onClick={done}>
            Fermer
          </button>
        </div>
        <p className="small">
          Tu veux{' '}
          <button type="button" className="linklike" onClick={() => openSheet(theirs.id)}>
            <strong>
              {theirs.first} {theirs.last}
            </strong>
          </button>{' '}
          ({POS_LABEL[theirs.pos].toLowerCase()}, {theirs.age} ans, niveau {ovr(theirs)}). Valeur {fmtMoney(valueOf(theirs))} ; le club en
          demande <strong>{fmtMoney(askValue(game, theirs))}</strong>
          {isKeyPlayer(game, theirs) ? ', car c’est l’un de ses 3 meilleurs joueurs' : ''}.
        </p>
        <p className="muted small">Lequel de tes joueurs part ? Le montant indique le complément d'argent demandé (+) ou offert (−).</p>
        <ul className="picker-list" role="radiogroup" aria-label="Ton joueur qui part">
          {mine.map((p) => {
            const t = swapTerms(game, theirs.id, p.id, sellOn);
            const on = p.id === mineId;
            return (
              <li key={p.id} className={on ? 'pick-row swap-row is-on' : 'pick-row swap-row'}>
                <input type="radio" name="swap-mine" checked={on} onChange={() => {
                    setMineId(p.id);
                    setSaid(null);
                  }} aria-label={`Proposer ${p.first} ${p.last}`} />
                <span className="swap-name">
                  {p.first[0]}. {p.last}
                </span>
                <span className="muted small">
                  {p.pos} · {p.age} ans{wouldPlay(game, p, theirs) ? '' : ' · ne jouerait pas'}
                </span>
                <strong className="pick-level">{ovr(p)}</strong>
                <span className={t.cash > 0 ? 'swap-cash money-bad' : t.cash < 0 ? 'swap-cash money-good' : 'swap-cash'}>
                  {t.cash > 0 ? `+${fmtMoney(t.cash)}` : t.cash < 0 ? `−${fmtMoney(-t.cash)}` : '='}
                </span>
              </li>
            );
          })}
        </ul>
        <label className="small swap-sellon">
          <input type="checkbox" checked={sellOn} onChange={(e) => setSellOn(e.target.checked)} /> Garder {pct} % de sa prochaine revente (le club
          l'estime {Math.round(SELL_ON_DISCOUNT * 100)} % de moins)
        </label>
        <p className={terms?.refusal ? 'small money-bad' : 'small'}>
          {!chosen
            ? 'Choisis le joueur que tu proposes.'
            : (terms!.refusal ??
              `${club.name} accepte : ${theirs.first} ${theirs.last} contre ${chosen.first} ${chosen.last}, ${cashWords(terms!.cash, club.short)}.`)}
        </p>
        <div className="actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!chosen || !!terms?.refusal}
            onClick={() => {
              swap(theirs.id, chosen!.id, sellOn);
              done();
            }}
          >
            Conclure l'échange
          </button>
          {chosen && terms && (!terms.refusal || terms.refusal.includes('caisse')) && !blocked && (
            <button type="button" className="btn" onClick={() => setHaggling((h) => !h)} aria-expanded={haggling}>
              Négocier le complément
            </button>
          )}
        </div>
        {chosen && blocked && <p className="small money-bad">{club.name} ne négocie plus cet échange pendant ce mercato : ses conditions tiennent toujours.</p>}
        {said && (
          <p className="small" role="status">
            {said}
          </p>
        )}
        {chosen && terms && haggling && !blocked && (
          <HaggleBox
            key={`${chosen.id}-${haggle?.tries ?? 0}`}
            state={haggle}
            them={club.name}
            askLabel="Complément (k€) : positif, tu ajoutes ; négatif, le club ajoute"
            show={(n) => cashWords(n, club.short)}
            defaultAsk={Math.round(haggle ? (haggle.history.at(-1)!.ask + haggle.offer) / 2 : terms.cash > 0 ? terms.cash * 0.75 : terms.cash * 1.3 - 5)}
            onPropose={(ask) => {
              const res = negotiateSwap(theirs.id, chosen.id, sellOn, ask);
              setSaid(outcomeText(res, club.name, (n) => cashWords(n, club.short)));
              if (res?.kind === 'accord') done();
            }}
            onAccept={
              haggle
                ? () => {
                    swap(theirs.id, chosen.id, sellOn, haggle.offer);
                    done();
                  }
                : undefined
            }
            acceptLabel={haggle ? `Conclure : ${cashWords(haggle.offer, club.short)}` : undefined}
          />
        )}
      </div>
    </dialog>
  );
}
