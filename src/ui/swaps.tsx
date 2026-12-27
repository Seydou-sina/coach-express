// Les échanges : Marché › Échanges (choisir un club et un de ses joueurs), la fenêtre d'échange (choisir lequel de
// tes joueurs part, et garder ou non un pourcentage à la revente), et la liste de tes pourcentages à la revente.

import { openDialog } from './dialog';
import { useEffect, useRef, useState } from 'react';
import { fmtMoney, valueOf } from '../core/values';
import { squadOf } from '../core/league';
import { SELL_ON_DISCOUNT, SELL_ON_PCT, sellOnPlayers } from '../core/mercato';
import { ovr, POS_LABEL, POS_ORDER } from '../core/ratings';
import { askValue, isKeyPlayer, swapBlocked, swapHaggle, swapTargets, swapTerms, wouldPlay } from '../core/swaps';
import { HaggleBox, outcomeText } from './haggle';
import { aiWageBill } from '../core/rivals';
import { isWindowOpen, windowText } from '../core/transfers';
import type { Game, Player } from '../core/types';
import { DIVISIONS } from '../core/world';
import { useStore } from '../store';
import { Crest } from './bits';
import { Head, Icon, Info, Note, PlayerRow, Row, Tag } from './ds';
import { Portrait } from './Portrait';
import { leagueName } from '../core/countries';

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
        <section className="card fill ds-section">
          <Head title="Les joueurs d'un club">
            <label className="swap-club">
              <span className="sr-only">Club</span>
              <select value={clubId} onChange={(e) => setClubId(Number(e.target.value))}>
                {Array.from({ length: DIVISIONS }, (_, d) => (
                  <optgroup key={d} label={leagueName(game, d)}>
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
          </Head>
          <Row
            className="opp-row"
            lead={<Crest club={club} size={40} />}
            title={club.name}
            sub={`${leagueName(game, club.division)} · caisse ${fmtMoney(club.cash ?? 0)} · salaires ${fmtMoney(aiWageBill(game, club.id))}/j.`}
          />
          {!open && <Note tone="warn" icon="clock">{windowText(game)} : les échanges se font pendant le mercato.</Note>}
          <ul className="ds-list">
            {squad.map((p) => (
              <li key={p.id} className="swap-item">
                <PlayerRow
                  p={p}
                  onOpen={() => openSheet(p.id)}
                  sub={
                    <>
                      <span>{p.age} ans</span>
                      <span>{fmtMoney(valueOf(p))}</span>
                      {isKeyPlayer(game, p) && <Tag tone="warn">clé</Tag>}
                      {p.contract === 1 ? <Tag tone="info">fin</Tag> : null}
                    </>
                  }
                />
                <button type="button" className="btn btn-small" disabled={!open} onClick={() => openSwap(p.id)} aria-label={`Proposer un échange pour ${p.first} ${p.last}`}>
                  <Icon name="swap" /> <span className="swap-label">Échanger</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="col">
        <section className="card ds-section">
          <Head title="Tes pourcentages à la revente">{sold.length > 0 && <Tag tone="good">{sold.length}</Tag>}</Head>
          {sold.length === 0 ? (
            <Note icon="euro">Aucun pour l'instant : ta part arrive quand le club revend.</Note>
          ) : (
            <ul className="ds-list">
              {sold.map((p) => (
                <li key={p.id}>
                  <PlayerRow
                    p={p}
                    full
                    onOpen={() => openSheet(p.id)}
                    sub={
                      <span>
                        {game.clubs[p.clubId]?.name ?? "à l'étranger"} · valeur {fmtMoney(valueOf(p))}
                      </span>
                    }
                    end={<Tag tone="good">{Math.round((p.sellOn?.pct ?? 0) * 100)} %</Tag>}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card ds-section">
          <Head title="Comment marche un échange" />
          <p className="ds-tags">
            <Tag>joueur contre joueur</Tag>
            <Tag>+ un complément d’argent</Tag>
            <Tag>{pct} % de la revente, si tu veux</Tag>
          </p>
          <Info label="Le détail du calcul">
          <ul className="ds-list">
            <li>
              <Row className="advice-row" lead={<Icon name="swap" />} title="Un de tes joueurs contre celui d'un club du pays." sub={`Le club demande 10 % de plus que la valeur de son joueur, 35 % pour l'un de ses 3 meilleurs.`} wrap />
            </li>
            <li>
              <Row className="advice-row" lead={<Icon name="euro" />} title="Le complément d'argent équilibre l'échange." sub="Ton joueur compte à sa valeur s'il jouerait chez lui, à 60 % sinon, et à 70 % s'il a 31 ans ou plus. S'il manque de la valeur, tu ajoutes de l'argent ; s'il y en a trop, le club ajoute 80 % de la différence, dans la limite de sa caisse." wrap />
            </li>
            <li>
              <Row className="advice-row" lead={<Icon name="chart" />} title={`Garde ${pct} % de la prochaine revente.`} sub={`Le club estime alors ton joueur ${Math.round(SELL_ON_DISCOUNT * 100)} % de moins. Même chose quand tu acceptes une offre.`} wrap />
            </li>
          </ul>
          </Info>
          <Info label="Les salaires et les fins de contrat des autres clubs">
            <p>
              Les clubs paient des salaires, que couvrent leurs recettes (selon leur taille et leur classement). En fin de contrat, ils prolongent leurs joueurs
              utiles ; les autres, et parfois un bon joueur ambitieux, partent libres : Marché › Libres.
            </p>
          </Info>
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
        <div className="ds-head">
          <h2 id="swap-title">Échange avec {club.name}</h2>
          <button type="button" className="btn btn-small" onClick={done}>
            Fermer
          </button>
        </div>
        <PlayerRow
          p={theirs}
          full
          size={56}
          onOpen={() => openSheet(theirs.id)}
          sub={
            <span>
              {POS_LABEL[theirs.pos]}, {theirs.age} ans · valeur {fmtMoney(valueOf(theirs))}
            </span>
          }
        />
        <Note icon="euro">
          {club.name} en demande <strong>{fmtMoney(askValue(game, theirs))}</strong>
          {isKeyPlayer(game, theirs) ? ', car c’est l’un de ses 3 meilleurs joueurs' : ''}.
        </Note>
        <h3 className="sub">Lequel de tes joueurs part ?</h3>
        <p className="swap-hint">Le montant indique le complément d'argent demandé (+) ou offert (−).</p>
        <ul className="picker-list" role="radiogroup" aria-label="Ton joueur qui part">
          {mine.map((p) => {
            const t = swapTerms(game, theirs.id, p.id, sellOn);
            const on = p.id === mineId;
            return (
              <li key={p.id}>
                {/* Toute la ligne choisit le joueur, pas seulement le petit rond. */}
                <label className={on ? 'pick-row swap-row is-on' : 'pick-row swap-row'}>
                  <input type="radio" name="swap-mine" checked={on} onChange={() => {
                      setMineId(p.id);
                      setSaid(null);
                    }} aria-label={`Proposer ${p.first} ${p.last}`} />
                  <Portrait p={p} size={28} />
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
                </label>
              </li>
            );
          })}
        </ul>
        <label className="small swap-sellon">
          <input type="checkbox" checked={sellOn} onChange={(e) => setSellOn(e.target.checked)} /> Garder {pct} % de sa prochaine revente (le club
          l'estime {Math.round(SELL_ON_DISCOUNT * 100)} % de moins)
        </label>
        <Note tone={!chosen ? undefined : terms?.refusal ? 'bad' : 'good'} icon={!chosen ? 'info' : terms?.refusal ? 'alert' : 'check'}>
          {!chosen
            ? 'Choisis le joueur que tu proposes.'
            : (terms!.refusal ??
              `${club.name} accepte : ${theirs.first} ${theirs.last} contre ${chosen.first} ${chosen.last}, ${cashWords(terms!.cash, club.short)}.`)}
        </Note>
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
        {chosen && blocked && (
          <Note tone="bad" icon="alert">
            {club.name} ne négocie plus cet échange pendant ce mercato : ses conditions tiennent toujours.
          </Note>
        )}
        {said && (
          <div role="status">
            <Note>{said}</Note>
          </div>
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
