// Écrans de gestion : marché des transferts, offres reçues, caisse, bâtiments, jeunes.

import {
  BUILDING_KEYS, BUILDING_LABEL, buildingEffect, fmtMoney, MAX_LEVEL, quickSalePrice, REVEAL_APPS, SQUAD_MAX, SQUAD_MIN,
  STAFF_KEYS, STAFF_LABEL, STAFF_MAX, staffCost, staffEffect, staffWage, upgradeCost, upkeep, valueOf, wageBill, wageOf,
} from '../core/economy';
import { useState } from 'react';
import { squadOf, validBench, validLineup } from '../core/game';
import { levelAt, ovr, POS_LABEL, slotsOf, stars } from '../core/ratings';
import type { Game, Player, Pos, StatKey } from '../core/types';
import { useStore } from '../store';
import { Stars } from './bits';
import { SaveCard } from './SaveCard';

const STAT_LABEL: Record<StatKey, string> = { att: 'Attaque', def: 'Défense', phy: 'Physique', men: 'Mental' };
const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];
type SellView = 'reserve' | 'bench' | 'on' | 'all';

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
function PlayerLine({ p }: { p: Player }) {
  const openSheet = useStore((s) => s.openSheet);
  return (
    <>
      <div className="pcard-head">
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
export function NoticeToast() {
  const notice = useStore((s) => s.game?.notice);
  const dismiss = useStore((s) => s.dismissNotice);
  if (!notice) return null;
  return (
    <section className="toast" role="status">
      <p>{notice}</p>
      <button type="button" className="btn btn-small" onClick={dismiss}>
        Fermer le message
      </button>
    </section>
  );
}

/**
 * Offre reçue pour un de tes joueurs. En version courte (écran Club), une seule ligne et un bouton vers le Marché,
 * où l'offre est détaillée.
 */
export function OfferCard({ short }: { short?: boolean }) {
  const game = useStore((s) => s.game)!;
  const answer = useStore((s) => s.answerOffer);
  const go = useStore((s) => s.go);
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
        <button type="button" className="btn btn-small" onClick={() => go('market')}>
          Répondre dans le Marché
        </button>
      </section>
    );
  }
  return (
    <section className="card offer span-2">
      <p className="kicker">Offre reçue</p>
      <h2>
        {game.clubs[o.clubId].name} propose {fmtMoney(o.amount)} pour {p.first} {p.last}
      </h2>
      <p className="muted">
        {POS_LABEL[p.pos]}, {p.age} ans, niveau {ovr(p)}. Sa valeur est estimée à {fmtMoney(value)} :{' '}
        {o.amount >= value ? "l'offre est au-dessus." : "l'offre est en dessous."}
        {o.countered ? " Le club a déjà amélioré son offre : il n'ira pas plus haut." : ''}
      </p>
      <div className="actions">
        <button type="button" className="btn btn-primary" disabled={tooFew} onClick={() => answer('accept')}>
          Accepter {fmtMoney(o.amount)}
        </button>
        {!o.countered && (
          <button type="button" className="btn" onClick={() => answer('counter')}>
            Demander 20 % de plus
          </button>
        )}
        <button type="button" className="btn btn-quiet" onClick={() => answer('refuse')}>
          Refuser l'offre
        </button>
      </div>
      {tooFew ? (
        <p className="muted small">Tu ne peux pas vendre : il te faut au moins {SQUAD_MIN} joueurs.</p>
      ) : (
        <details className="more">
          <summary>Comment marche une offre</summary>
          <p>
            {o.countered
              ? "L'offre disparaît après le prochain match."
              : "Demander plus : une fois sur deux le club accepte, sinon il retire son offre. L'offre disparaît après le prochain match."}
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
  const net = r.tickets + r.sponsor + r.bonus - r.wages - r.upkeep;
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
      <details className="more">
        <summary>Détail des recettes et des progrès</summary>
        <p>
          {r.tickets > 0 ? `Billetterie +${fmtMoney(r.tickets)} · ` : ''}
          Sponsors +{fmtMoney(r.sponsor)}
          {r.bonus > 0 ? ` · Prime de résultat +${fmtMoney(r.bonus)}` : ''} · Salaires −{fmtMoney(r.wages)}
          {r.upkeep > 0 ? ` · Bâtiments et staff −${fmtMoney(r.upkeep)}` : ''}
        </p>
        {r.gains.length === 0 ? (
          <p>Aucun joueur n'a progressé cette journée.</p>
        ) : (
          <ul className="gains">
            {r.gains.map((x) => (
              <li key={x.playerId}>
                <span aria-hidden="true">▲</span> {name(x.playerId)} <span className="muted">· {STAT_LABEL[x.stat]}</span> <strong>+1</strong>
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
  const sorted = squad
    .filter((p) => view === 'all' || roleOf(p.id) === view)
    .sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));
  const views: [SellView, string][] = [
    ['reserve', `Réserve (${counts.reserve})`],
    ['bench', `Remplaçants (${counts.bench})`],
    ['on', `Titulaires (${counts.on})`],
    ['all', `Tous (${counts.all})`],
  ];

  const confirmSale = (p: Player): void => {
    if (window.confirm(`Vendre ${p.first} ${p.last} tout de suite pour ${fmtMoney(quickSalePrice(p))} ? Il quittera le club définitivement.`)) sell(p.id);
  };

  return (
    <div className="screen screen-market">
      <div className="col">
      <OfferCard />
      <section className="card">
        <div className="card-head">
          <h2>Joueurs à vendre</h2>
          <p className="muted">
            Caisse : <strong className="cash">{fmtMoney(game.cash)}</strong> · Effectif : {squad.length}/{SQUAD_MAX}
          </p>
        </div>
        <p className="muted small">Le marché change après chaque match : un joueur qui te plaît ne sera plus là à la prochaine journée.</p>
        {game.market.length === 0 ? (
          <p className="muted">Tu as acheté tous les joueurs proposés. De nouveaux arrivent après le prochain match.</p>
        ) : (
          <ul className="pcards">
            {game.market.map((l, i) => {
              const tooDear = game.cash < l.price;
              const boost = ovr(l.player) > weakest[l.player.pos];
              return (
                <li key={l.player.id} className="pcard">
                  <PlayerLine p={l.player} />
                  {boost && (
                    <p className="tag tag-good pcard-tag" title="Meilleur que ton titulaire le plus faible à ce poste">
                      Renfort pour ton onze
                    </p>
                  )}
                  <button type="button" className="btn btn-primary" disabled={tooDear || full} onClick={() => buy(i)} aria-label={`Acheter ${l.player.first} ${l.player.last} pour ${fmtMoney(l.price)}`}>
                    Acheter · {fmtMoney(l.price)}
                  </button>
                  {(tooDear || full) && <p className="muted small">{full ? 'Effectif complet : vends un joueur avant.' : `Il te manque ${fmtMoney(Math.round((l.price - game.cash) * 10) / 10)}.`}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </div>

      <div className="col">
      <section className="card fill">
        <h2>Vendre un de tes joueurs</h2>
        <div className="tabs" role="group" aria-label="Joueurs affichés">
          {views.map(([id, label]) => (
            <button key={id} type="button" className={id === view ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={id === view} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
        <p className="muted small">
          Vente immédiate à 60 % de la valeur. Les offres des autres clubs paient mieux. Minimum {SQUAD_MIN} joueurs.
        </p>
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
                    <button type="button" className="btn btn-small btn-row" disabled={squad.length <= SQUAD_MIN} onClick={() => confirmSale(p)} aria-label={`Vendre ${p.first} ${p.last} pour ${fmtMoney(quickSalePrice(p))}`}>
                      {fmtMoney(quickSalePrice(p))}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      </div>
    </div>
  );
}

// ---------- Gestion : caisse, bâtiments, jeunes ----------

export function ManageScreen() {
  const game = useStore((s) => s.game)!;
  const upgrade = useStore((s) => s.upgrade);
  const sign = useStore((s) => s.signYouth);
  const hire = useStore((s) => s.hire);
  const squadSize = squadOf(game, game.userClubId).length;
  const full = squadSize >= SQUAD_MAX;

  return (
    <div className="screen screen-manage">
      <div className="col">
      <section className="card">
        <h2>Caisse</h2>
        <p className={`cash-big ${game.cash < 0 ? 'money-bad' : ''}`}>{fmtMoney(game.cash)}</p>
        <dl className="ledger">
          <div>
            <dt>Salaires par journée</dt>
            <dd>−{fmtMoney(wageBill(game))}</dd>
          </div>
          <div>
            <dt>Bâtiments et staff par journée</dt>
            <dd>{upkeep(game) > 0 ? `−${fmtMoney(upkeep(game))}` : 'Aucun pour le moment'}</dd>
          </div>
          <div>
            <dt>Recette d'un match à domicile</dt>
            <dd>+{buildingEffect(game, 'stade', game.buildings.stade).split(' par ')[0]}</dd>
          </div>
        </dl>
        <details className="more">
          <summary>Comment la caisse évolue</summary>
          <p>
            S'y ajoutent les sponsors à chaque journée, une prime pour chaque victoire ou match nul, et une prime de classement en fin de saison. Si
            la caisse est dans le rouge à la fin de la saison, la direction vend ton joueur le plus cher.
          </p>
        </details>
      </section>
      <SaveCard />
      </div>

      <div className="col">
      <section className="card">
        <h2>Bâtiments</h2>
        <ul className="buildings">
          {BUILDING_KEYS.map((key) => {
            const level = game.buildings[key];
            const cost = upgradeCost(level);
            const maxed = level >= MAX_LEVEL;
            return (
              <li key={key} className="building">
                <div className="building-head">
                  <strong>{BUILDING_LABEL[key]}</strong>
                  <span className="pips" role="img" aria-label={`Niveau ${level} sur ${MAX_LEVEL}`}>
                    {Array.from({ length: MAX_LEVEL }, (_, i) => (
                      <span key={i} className={i < level ? 'pip is-on' : 'pip'} aria-hidden="true" />
                    ))}
                  </span>
                </div>
                <p>{buildingEffect(game, key, level)}</p>
                {maxed ? (
                  <p className="muted small">Niveau maximum atteint.</p>
                ) : (
                  <>
                    <p className="muted small">Niveau {level + 1} : {buildingEffect(game, key, level + 1)}</p>
                    <button type="button" className="btn" disabled={game.cash < cost} onClick={() => upgrade(key)} aria-label={`Améliorer : ${BUILDING_LABEL[key]}, pour ${fmtMoney(cost)}`}>
                      Améliorer · {fmtMoney(cost)}
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      </div>

      <div className="col">
      <section className="card">
        <h2>Staff</h2>
        <ul className="buildings staff">
          {STAFF_KEYS.map((key) => {
            const level = game.staff[key];
            const cost = staffCost(level);
            const maxed = level >= STAFF_MAX;
            return (
              <li key={key} className="building">
                <div className="building-head">
                  <strong>{STAFF_LABEL[key]}</strong>
                  <span className="pips" role="img" aria-label={`Niveau ${level} sur ${STAFF_MAX}`}>
                    {Array.from({ length: STAFF_MAX }, (_, i) => (
                      <span key={i} className={i < level ? 'pip is-on' : 'pip'} aria-hidden="true" />
                    ))}
                  </span>
                </div>
                <p>{staffEffect(key, level)}</p>
                {maxed ? (
                  <p className="muted small">Niveau maximum atteint.</p>
                ) : (
                  <>
                    <p className="muted small">
                      Niveau {level + 1} : {staffEffect(key, level + 1)} Salaire : {fmtMoney(staffWage(level + 1))} par journée.
                    </p>
                    <button
                      type="button"
                      className="btn"
                      disabled={game.cash < cost}
                      onClick={() => hire(key)}
                      aria-label={`${level === 0 ? 'Recruter' : 'Promouvoir'} : ${STAFF_LABEL[key]}, pour ${fmtMoney(cost)}`}
                    >
                      {level === 0 ? 'Recruter' : 'Promouvoir'} · {fmtMoney(cost)}
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      </div>

      <div className="col">
      <section className="card">
        <div className="card-head">
          <h2>Jeunes du centre</h2>
          <p className="muted small">Effectif : {squadSize}/{SQUAD_MAX}</p>
        </div>
        <p className="muted small">
          Trois jeunes par saison. Les signer ne coûte que leur salaire. Leur potentiel se précise après {REVEAL_APPS} matchs joués.
        </p>
        {game.youth.length === 0 ? (
          <p className="muted">Plus aucun jeune à signer cette saison. Les prochains arrivent à la saison suivante.</p>
        ) : (
          <ul className="pcards">
            {game.youth.map((p, i) => (
              <li key={p.id} className="pcard">
                <PlayerLine p={p} />
                <button type="button" className="btn btn-primary" disabled={full} onClick={() => sign(i)} aria-label={`Signer ${p.first} ${p.last}`}>
                  Signer ce jeune
                </button>
                {full && <p className="muted small">Effectif complet : vends un joueur avant.</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}
