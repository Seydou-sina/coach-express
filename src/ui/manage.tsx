// Marché des transferts (acheter, vendre), offres reçues, bilan de la journée, et petites pièces partagées.

import { fmtMoney, marketWage, quickSalePrice, quickSaleBuyer, quickSalesDone, REVEAL_APPS, sellOnAmount, SQUAD_MAX, SQUAD_MIN, valueOf, wageOf } from '../core/economy';
import { budgetRefusal, reportNet, wageBudget, wageRoom } from '../core/finances';
import { Portrait } from './Portrait';
import { useState } from 'react';
import { squadOf, validBench, validLineup } from '../core/game';
import { levelAt, ovr, POS_LABEL, slotsOf, stars } from '../core/ratings';
import type { Game, Player, Pos, StatKey } from '../core/types';
import { useStore } from '../store';
import { subOpen } from '../core/unlocks';
import { StatBars, Stars, SubTabs } from './bits';
import { ScoutPage } from './scout';
import { FreeAgentsPage, MercatoPage } from './mercato';
import { LoansPage } from './loans';
import { borrowRefusal, CLOSED, isWindowOpen, lendRefusal, loanedIn, loanedOut, splitPlan, windowText } from '../core/transfers';
import { SwapsPage } from './swaps';
import { SELL_ON_DISCOUNT, SELL_ON_PCT } from '../core/mercato';
import { HaggleBox, outcomeText } from './haggle';
import { isElite, live } from '../core/haggle';

const STAT_LABEL: Record<StatKey, string> = { att: 'Attaque', def: 'Défense', phy: 'Physique', men: 'Mental' };
const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];
type SellView = 'reserve' | 'bench' | 'on' | 'all';
type MarketTab = 'acheter' | 'libres' | 'vendre' | 'echanges' | 'prets' | 'scout' | 'mercato' | 'offre';

/** Potentiel d'un joueur : des étoiles sûres, ou une fourchette tant qu'il n'a pas assez joué. */
export function Potential({ p }: { p: Player }) {
  if (p.hidden === undefined) return <Stars n={stars(p.pot)} />;
  const lo = stars(p.pot + p.hidden - 6);
  const hi = stars(p.pot + p.hidden + 6);
  return (
    <span className="stars" role="img" aria-label={`Potentiel estimé : entre ${lo} et ${hi} étoiles sur 5`} title={`Potentiel précis après ${REVEAL_APPS} matchs joués`}>
      <span aria-hidden="true">
        {'★'.repeat(lo)}
        <span className="stars-maybe">{'★'.repeat(hi - lo)}</span>
        <span className="stars-off">{'★'.repeat(5 - hi)}</span> ?
      </span>
    </span>
  );
}

/** L'essentiel d'un joueur ; le détail (notes, valeur, salaire) est dans sa fiche, au clic sur son nom. */
/** La marge sous le budget de salaires, en une ligne : à côté de la caisse sur les écrans du marché. */
export function BudgetRoom({ game }: { game: Game }) {
  const room = wageRoom(game);
  return (
    <span title={`Budget de salaires fixé par la direction : ${fmtMoney(wageBudget(game))} par journée`}>
      Budget salaires : <strong className={room > 0.05 ? 'money-good' : 'money-bad'}>{room > 0.05 ? `${fmtMoney(room)} de marge` : 'aucune marge'}</strong>
    </span>
  );
}

export function PlayerLine({ p, stats }: { p: Player; stats?: boolean }) {
  const openSheet = useStore((s) => s.openSheet);
  return (
    <>
      <div className="pcard-head">
        <Portrait p={p} size={44} />
        <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
          {p.pos}
        </span>
        <button type="button" className="linklike pcard-name" onClick={() => openSheet(p.id)}>
          {p.first} {p.last}
        </button>
        <span className="muted">{p.age} ans</span>
      </div>
      <p className="pcard-sum">
        <span className="pcard-level" title="Niveau général">
          {ovr(p)}
        </span>
        <span>
          Potentiel <Potential p={p} />
        </span>
      </p>
      {stats && <StatBars p={p} />}
    </>
  );
}

/** Niveau du titulaire le plus faible à chaque poste : sert à repérer les vrais renforts. */
function weakestStarters(g: Game): Record<Pos, number> {
  const club = g.clubs[g.userClubId];
  const slots = slotsOf(club.tactic.formation);
  const byId = new Map(squadOf(g, club.id).map((p) => [p.id, p]));
  const out: Record<Pos, number> = { G: 99, D: 99, M: 99, A: 99 };
  validLineup(g, club).forEach((id, i) => {
    const p = byId.get(id);
    if (p) out[slots[i]] = Math.min(out[slots[i]], Math.round(levelAt(p, slots[i])));
  });
  return out;
}

// ---------- Cartes de l'écran du club ----------

/** Message du club (trophée, vente, prime…) : une bulle en bas de l'écran, qui ne prend pas de place dans la page. */
/**
 * Offre reçue pour un de tes joueurs. En version courte (écran Club), une seule ligne et un bouton vers le Marché,
 * où l'offre est détaillée.
 */
export function OfferCard({ short }: { short?: boolean }) {
  const game = useStore((s) => s.game)!;
  const answer = useStore((s) => s.answerOffer);
  const negotiate = useStore((s) => s.negotiateOffer);
  const [haggling, setHaggling] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const goSub = useStore((s) => s.goSub);
  const o = game.offer;
  const p = o ? game.players.find((x) => x.id === o.playerId) : null;
  if (!o || !p) return null;
  const tooFew = squadOf(game, game.userClubId).length <= SQUAD_MIN;
  const value = valueOf(p);
  if (short) {
    return (
      <section className="card offer offer-short">
        <p>
          <span className="kicker">Offre reçue</span> {game.clubs[o.clubId].name} propose <strong>{fmtMoney(o.amount)}</strong> pour {p.first}{' '}
          {p.last}.
        </p>
        <button type="button" className="btn btn-small" onClick={() => goSub('market', 'offre')}>
          Répondre dans le Marché
        </button>
      </section>
    );
  }
  return (
    <section className="card offer">
      <p className="kicker">Offre reçue</p>
      <h2>
        {game.clubs[o.clubId].name} propose {fmtMoney(o.amount)} pour {p.first} {p.last}
      </h2>
      <p className="muted">
        {POS_LABEL[p.pos]}, {p.age} ans, niveau {ovr(p)}. Sa valeur est estimée à {fmtMoney(value)} :{' '}
        {o.amount >= value ? "l'offre est au-dessus." : "l'offre est en dessous."}
        {isElite(p) ? ' Joueur d’exception : la négociation peut dépasser sa valeur.' : ''}
      </p>
      <div className="actions">
        <button type="button" className="btn btn-primary" disabled={tooFew} onClick={() => answer('accept')}>
          Accepter {fmtMoney(o.amount)}
        </button>
        <button type="button" className="btn" disabled={tooFew} onClick={() => answer('accept', true)} title={`Le club paie ${Math.round(SELL_ON_DISCOUNT * 100)} % de moins, mais tu touches ${Math.round(SELL_ON_PCT * 100)} % du prix s'il le revend`}>
          {fmtMoney(sellOnAmount(o.amount))} + {Math.round(SELL_ON_PCT * 100)} % à la revente
        </button>
        <button type="button" className="btn" disabled={tooFew} onClick={() => setHaggling((h) => !h)} aria-expanded={haggling}>
          Négocier
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => answer('refuse')}>
          Refuser l'offre
        </button>
      </div>
      {said && (
        <p className="small" role="status">
          {said}
        </p>
      )}
      {haggling && !tooFew && (
        <HaggleBox
          key={live(game, o.haggle) ? o.haggle.tries : 0}
          state={live(game, o.haggle) ? o.haggle : null}
          them={game.clubs[o.clubId].name}
          askLabel="Ton prix (k€)"
          defaultAsk={Math.round(live(game, o.haggle) ? (o.haggle.history.at(-1)!.ask + o.amount) / 2 : o.amount * 1.25)}
          onPropose={(ask) => setSaid(outcomeText(negotiate(ask, false), game.clubs[o.clubId].name))}
        />
      )}
      {tooFew ? (
        <p className="muted small">Tu ne peux pas vendre : il te faut au moins {SQUAD_MIN} joueurs.</p>
      ) : (
        <details className="more">
          <summary>Comment marche une offre</summary>
          <p>
            {o.countered
              ? "L'offre disparaît après le prochain match."
              : "Négocier : tu proposes ton prix, le club accepte ou monte son offre ; après 4 propositions sans accord, il la retire. L'offre disparaît après le prochain match."}
          </p>
        </details>
      )}
    </section>
  );
}

export function ReportCard() {
  const game = useStore((s) => s.game)!;
  const r = game.report;
  if (!r || r.season !== game.season) return null;
  const net = reportNet(r);
  const name = (id: number): string => {
    const p = game.players.find((x) => x.id === id);
    return p ? `${p.first[0]}. ${p.last}` : 'Joueur parti';
  };
  return (
    <section className="card">
      <h2>Bilan de la journée {r.round + 1}</h2>
      <p className={net >= 0 ? 'money-good' : 'money-bad'}>
        <strong>
          {net >= 0 ? '+' : ''}
          {fmtMoney(Math.round(net * 10) / 10)}
        </strong>{' '}
        dans la caisse
        {r.gains.length > 0 && <span className="muted"> · {r.gains.length} joueur{r.gains.length > 1 ? 's ont' : ' a'} progressé</span>}
      </p>
      {r.staff && r.staff.length > 0 && (
        <ul className="staff-day">
          {r.staff.map((line, i) => (
            <li key={i}>
              <span aria-hidden="true">✚</span> {line[0].toUpperCase() + line.slice(1)}
            </li>
          ))}
        </ul>
      )}
      <details className="more">
        <summary>Détail des recettes et des progrès</summary>
        <p>
          {r.tickets > 0 ? `Billetterie +${fmtMoney(r.tickets)} · ` : ''}
          Sponsors +{fmtMoney(r.sponsor)}
          {r.bonus > 0 ? ` · Prime de résultat +${fmtMoney(r.bonus)}` : ''}
          {r.tv ? ` · Droits télé +${fmtMoney(r.tv)}${r.showcase ? " (match à l'affiche)" : ''}` : ''}
          {r.jerseys ? ` · Maillots +${fmtMoney(r.jerseys)}` : ''} · Salaires −{fmtMoney(r.wages)}
          {r.upkeep > 0 ? ` · Bâtiments et staff −${fmtMoney(r.upkeep)}` : ''}
          {r.loan ? ` · Emprunt −${fmtMoney(r.loan)}` : ''}
          {r.primes ? ` · Primes des joueurs −${fmtMoney(r.primes)}` : ''}
        </p>
        {r.gains.length === 0 ? (
          <p>Aucun joueur n'a progressé cette journée.</p>
        ) : (
          <ul className="gains">
            {r.gains.map((x) => (
              <li key={x.playerId}>
                <span aria-hidden="true" className="gain-star">★</span> {name(x.playerId)} <span className="muted">· {STAT_LABEL[x.stat]}</span> <strong>+1</strong>
                {x.coach && <span className="tag tag-good">grâce au préparateur</span>}
              </li>
            ))}
          </ul>
        )}
      </details>
      {r.revealed.map((id) => {
        const p = game.players.find((x) => x.id === id);
        return p ? (
          <p key={id} className="reveal">
            Potentiel révélé : {name(id)} <Stars n={stars(p.pot)} />
          </p>
        ) : null;
      })}
    </section>
  );
}

// ---------- Marché ----------

export function MarketScreen() {
  const game = useStore((s) => s.game)!;
  const buy = useStore((s) => s.buy);
  const sell = useStore((s) => s.sell);
  const openSheet = useStore((s) => s.openSheet);
  const squad = squadOf(game, game.userClubId);
  const full = squad.length >= SQUAD_MAX;
  const weakest = weakestStarters(game);
  const club = game.clubs[game.userClubId];
  const on = validLineup(game, club);
  const bench = validBench(game, club, on);
  const roleOf = (id: number): SellView => (on.includes(id) ? 'on' : bench.includes(id) ? 'bench' : 'reserve');
  const counts = { reserve: 0, bench: 0, on: 0, all: squad.length };
  for (const p of squad) counts[roleOf(p.id)]++;
  const [view, setView] = useState<SellView>(counts.reserve > 0 ? 'reserve' : 'all');
  /** Garder 20 % de la prochaine revente sur les ventes immédiates (le club paie 10 % de moins). */
  const [keepPct, setKeepPct] = useState(false);
  const salePrice = (p: Player): number => (keepPct ? sellOnAmount(quickSalePrice(p, game)) : quickSalePrice(p, game));
  const sorted = squad
    .filter((p) => view === 'all' || roleOf(p.id) === view)
    .sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));
  const views: [SellView, string][] = [
    ['reserve', `Réserve (${counts.reserve})`],
    ['bench', `Remplaçants (${counts.bench})`],
    ['on', `Titulaires (${counts.on})`],
    ['all', `Tous (${counts.all})`],
  ];

  const tab = (useStore((s) => s.sub.market) as MarketTab | undefined) ?? 'acheter';
  const goSub = useStore((s) => s.goSub);
  const shown: MarketTab = tab === 'offre' && !game.offer ? 'acheter' : tab;
  const items: { id: MarketTab; label: string; dot?: boolean }[] = [
    { id: 'acheter', label: `Acheter (${game.market.length})` },
    { id: 'libres', label: `Libres (${game.free.length})` },
    { id: 'vendre', label: 'Vendre' },
    { id: 'echanges', label: 'Échanges' },
    { id: 'prets', label: loanedOut(game).length + loanedIn(game).length ? `Prêts (${loanedOut(game).length + loanedIn(game).length})` : 'Prêts' },
    { id: 'scout', label: game.scouting.finds.length ? `Scout (${game.scouting.finds.length})` : 'Scout', dot: game.scouting.finds.length > 0 },
  ];
  items.push({ id: 'mercato', label: 'Mercato' });
  if (game.offer) items.push({ id: 'offre', label: 'Offre reçue', dot: true });

  const open = isWindowOpen(game);
  const lend = useStore((s) => s.lend);
  const openSale = useStore((s) => s.openSale);
  const openBuyHaggle = useStore((s) => s.openBuyHaggle);
  const borrowPlayer = useStore((s) => s.borrowPlayer);
  const confirmSale = (p: Player): void => {
    const done = quickSalesDone(game);
    const glut = done >= 2 && !isElite(p) ? ` Le marché sature : ${done} ventes immédiates déjà pendant ce mercato, le prix baisse de 20 % à chaque nouvelle vente (jusqu’à 60 % du prix normal).` : '';
    const pctText = keepPct ? ` Tu gardes ${Math.round(SELL_ON_PCT * 100)} % de sa prochaine revente.` : '';
    if (window.confirm(`Vendre ${p.first} ${p.last} tout de suite pour ${fmtMoney(salePrice(p))} ? Il quittera le club définitivement.${pctText}${glut}`)) sell(p.id, keepPct);
  };

  return (
    <div className="subpage">
      <SubTabs
        items={items.filter((x) => subOpen(game, 'market', x.id) || x.id === tab)}
        value={shown}
        onChange={(id) => goSub('market', id)}
        label="Marché des transferts"
        extra={<span className={open ? 'tag tag-good' : 'tag tag-mid'}>{windowText(game)}</span>}
      />
      {shown === 'offre' && (
        <div className="screen screen-offer">
          <div className="col">
            <OfferCard />
          </div>
        </div>
      )}
      {shown === 'scout' && <ScoutPage game={game} />}
      {shown === 'libres' && <FreeAgentsPage game={game} />}
      {shown === 'mercato' && <MercatoPage game={game} />}
      {shown === 'prets' && <LoansPage game={game} />}
      {shown === 'echanges' && <SwapsPage game={game} />}
      {shown === 'acheter' && (
      <div className="screen screen-buy">
      <section className="card">
        <div className="card-head">
          <h2>Joueurs à vendre</h2>
          <p className="muted">
            Caisse : <strong className="cash">{fmtMoney(game.cash)}</strong> · Effectif : {squad.length}/{SQUAD_MAX} · <BudgetRoom game={game} />
          </p>
        </div>
        <p className="muted small">
          {open
            ? 'Le marché change après chaque match : un joueur qui te plaît ne sera plus là à la prochaine journée.'
            : `${CLOSED} Tu peux déjà repérer les joueurs qui te plaisent.`}
        </p>
        {game.market.length === 0 ? (
          <p className="muted">Tu as acheté tous les joueurs proposés. De nouveaux arrivent après le prochain match.</p>
        ) : (
          <ul className="pcards pcards-wide">
            {game.market.map((l, i) => {
              const tooDear = game.cash < l.price;
              const overBudget = budgetRefusal(game, marketWage(l.player));
              const boost = ovr(l.player) > weakest[l.player.pos];
              return (
                <li key={l.player.id} className="pcard">
                  <PlayerLine p={l.player} stats />
                  {boost && (
                    <p className="tag tag-good pcard-tag" title="Meilleur que ton titulaire le plus faible à ce poste">
                      Renfort pour ton onze
                    </p>
                  )}
                  <button type="button" className="btn btn-primary" disabled={tooDear || full || !open || !!overBudget} onClick={() => buy(i)} aria-label={`Acheter ${l.player.first} ${l.player.last} pour ${fmtMoney(l.price)}`}>
                    Acheter · {fmtMoney(l.price)}
                  </button>
                  <div className="buy-more">
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={full || !open || game.cash < splitPlan(l.price).now || !!overBudget}
                      onClick={() => buy(i, true)}
                      title={`${fmtMoney(splitPlan(l.price).now)} tout de suite, puis ${fmtMoney(splitPlan(l.price).perRound)} par journée pendant 9 journées (${fmtMoney(splitPlan(l.price).total)} au total)`}
                    >
                      En plusieurs fois
                    </button>
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={full || !open || !!overBudget}
                      onClick={() => openBuyHaggle('market', i)}
                      title={l.noDeal ? 'Prix déjà négocié (ou négociation rompue)' : 'Proposer ton prix au vendeur'}
                    >
                      {l.noDeal ? 'Prix fixé' : 'Négocier'}
                    </button>
                    {l.loan && (
                      <button
                        type="button"
                        className="btn btn-small"
                        disabled={borrowRefusal(game, i) !== null}
                        onClick={() => borrowPlayer(i)}
                        title={`Prêt jusqu'à la fin de la saison (${fmtMoney(l.loan.fee)}), option d'achat ${fmtMoney(l.loan.option)}`}
                      >
                        Prêt · {fmtMoney(l.loan.fee)}
                      </button>
                    )}
                  </div>
                  {(tooDear || full || overBudget) && (
                    <p className="muted small">
                      {full ? 'Effectif complet : vends un joueur avant.' : overBudget ?? `Il te manque ${fmtMoney(Math.round((l.price - game.cash) * 10) / 10)}.`}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </div>
      )}

      {shown === 'vendre' && (
      <div className="screen screen-sell">
      <section className="card fill">
        <div className="card-head">
          <h2>Vendre un de tes joueurs</h2>
          <p className="muted">
            Caisse : <strong className="cash">{fmtMoney(game.cash)}</strong> · Effectif : {squad.length}/{SQUAD_MAX}
          </p>
        </div>
        <div className="tabs" role="group" aria-label="Joueurs affichés">
          {views.map(([id, label]) => (
            <button key={id} type="button" className={id === view ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={id === view} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
        <p className="muted small">
          Vente immédiate à 60 % de la valeur, à un club qui peut payer (bouton grisé sinon) ; au-delà de 2 par mercato, le prix baisse de 20 % à chaque vente (60 % du prix normal au plus bas ; les joueurs de niveau 91 et plus y échappent). Pour mieux vendre : propose le joueur à un club qui en a besoin, à ton prix. Minimum {SQUAD_MIN} joueurs.
        </p>
        <label className="small swap-sellon">
          <input type="checkbox" checked={keepPct} onChange={(e) => setKeepPct(e.target.checked)} /> Garder {Math.round(SELL_ON_PCT * 100)} % de leur prochaine revente
          (prix −{Math.round(SELL_ON_DISCOUNT * 100)} %) : utile pour un jeune qui va percer
        </label>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Poste</th>
                <th scope="col">Joueur</th>
                <th scope="col" className="num">Âge</th>
                <th scope="col" className="num">Niv.</th>
                <th scope="col" className="num">Valeur</th>
                <th scope="col" className="num">Salaire</th>
                <th scope="col">Vendre</th>
                <th scope="col">Proposer</th>
                <th scope="col">Prêter</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
                      {p.pos}
                    </span>
                  </td>
                  <td className="name-td">
                    <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                      {p.first[0]}. {p.last}
                    </button>
                  </td>
                  <td className="num">{p.age}</td>
                  <td className="num pts">{ovr(p)}</td>
                  <td className="num">{fmtMoney(valueOf(p))}</td>
                  <td className="num">{fmtMoney(wageOf(p))}</td>
                  <td>
                    <button type="button" className="btn btn-small btn-row" disabled={!open || squad.length <= SQUAD_MIN || quickSaleBuyer(game, p) < 0} title={quickSaleBuyer(game, p) < 0 ? "Aucun club ne peut payer ce joueur pour l'instant" : undefined} onClick={() => confirmSale(p)} aria-label={`Vendre ${p.first} ${p.last} pour ${fmtMoney(salePrice(p))}`}>
                      {fmtMoney(salePrice(p))}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-small btn-row"
                      disabled={!open || squad.length <= SQUAD_MIN || !!p.loanIn}
                      title={!open ? 'Mercato fermé' : undefined}
                      onClick={() => openSale(p.id)}
                      aria-label={`Proposer ${p.first} ${p.last} à un club`}
                    >
                      À un club
                    </button>
                  </td>
                  <td>
                    {(() => {
                      const why = lendRefusal(game, p);
                      return (
                        <button
                          type="button"
                          className="btn btn-small btn-row"
                          disabled={why !== null}
                          title={why === 'nobody' ? 'Aucun club ne le ferait jouer' : why === 'age' ? 'Plus de 30 ans ou déjà emprunté' : why === 'closed' ? 'Mercato fermé' : undefined}
                          onClick={() => {
                            if (window.confirm(`Prêter ${p.first} ${p.last} jusqu'à la fin de la saison ? Il jouera dans un autre club, qui paiera son salaire.`)) lend(p.id);
                          }}
                        >
                          Prêter
                        </button>
                      );
                    })()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      </div>
      )}
    </div>
  );
}

