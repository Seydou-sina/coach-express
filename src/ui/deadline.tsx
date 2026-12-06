// Le dernier jour du mercato, sur l'écran du club (voir core/deadline.ts) : une horloge qui avance d'heure en heure,
// l'affaire de l'heure en grand (à saisir avant qu'elle parte), et le fil « Officiel » des transferts des autres clubs.

import {
  DEADLINE_DROP, DEADLINE_HOURS, DEADLINE_LABEL, deadlineDeals, deadlineHour, deadlineOf, isDeadlineDay, LAST_HOUR, type DeadlineKind,
} from '../core/deadline';
import { budgetRefusal } from '../core/finances';
import { userSquad } from '../core/league';
import { ovr } from '../core/ratings';
import type { Game, Listing, MercatoMove } from '../core/types';
import { fmtMoney, marketWage, SQUAD_MAX, valueOf } from '../core/values';
import { useStore } from '../store';
import { Crest, shortName } from './bits';
import { Icon, PosBadge } from './ds';
import { Portrait } from './Portrait';

const KIND_COLOR: Record<DeadlineKind | 'offre', string> = { affaire: '#2f9e62', offre: '#d64545', pret: '#2f7fd1', poker: '#d9a521' };

/** Les heures sur le cadran : 9 h, 13 h, 17 h, 21 h, 23 h 59. */
const HOUR_OF = [9, 13, 17, 21, 23.98];

/** Une horloge de gare : l'aiguille des heures et celle des minutes. */
function Clock({ hour, size = 76 }: { hour: number; size?: number }) {
  const h = HOUR_OF[hour];
  const ha = ((h % 12) / 12) * 360;
  const ma = (h % 1) * 360;
  return (
    <svg className="deadline-clock" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <circle cx={32} cy={32} r={29} fill="#fff" stroke="#1b2a22" strokeWidth={3} />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M32 6v5" stroke="#1b2a22" strokeWidth={i % 3 === 0 ? 3 : 1.5} transform={`rotate(${i * 30} 32 32)`} />
      ))}
      <path d="M32 32V16" stroke="#1b2a22" strokeWidth={4} strokeLinecap="round" transform={`rotate(${ha} 32 32)`} className="deadline-hand-h" />
      <path d="M32 32V9" stroke="#d64545" strokeWidth={2} strokeLinecap="round" transform={`rotate(${ma} 32 32)`} className="deadline-hand-m" />
      <circle cx={32} cy={32} r={3} fill="#d64545" />
    </svg>
  );
}

export function DeadlineCard({ game }: { game: Game }) {
  const tick = useStore((s) => s.deadlineTick);
  if (!isDeadlineDay(game)) return null;
  const day = deadlineOf(game);
  const hour = deadlineHour(game);
  const deals = deadlineDeals(game);
  const offer = game.offer?.deadline ? game.offer : null;
  const feed = [...(day?.feed ?? [])].reverse();
  const last = hour >= LAST_HOUR;
  return (
    <section className="card deadline" aria-labelledby="deadline-title">
      <div className="deadline-top">
        <Clock hour={hour} />
        <div className="deadline-title">
          <p className="deadline-kicker">
            <span className="deadline-live" aria-hidden="true" /> En direct · fermeture à minuit
          </p>
          <h2 id="deadline-title">Dernier jour du mercato</h2>
          <ol className="deadline-hours" aria-label="Les heures de la journée">
            {DEADLINE_HOURS.map((h, i) => (
              <li key={h} className={i < hour ? 'is-past' : i === hour ? 'is-now' : undefined} style={{ ['--kind' as string]: DEADLINE_DROP[i] ? KIND_COLOR[DEADLINE_DROP[i]!] : undefined }}>
                {h}
              </li>
            ))}
          </ol>
        </div>
      </div>

      {hour === 0 && <p className="deadline-intro">Les téléphones vont sonner : une affaire par heure, qui ne dure pas.</p>}
      {offer && <OfferDeal game={game} />}
      {deals
        .slice()
        .reverse()
        .map(({ l, index }) => (
          <ListingDeal key={l.player.id} game={game} l={l} index={index} />
        ))}

      {feed.length > 0 && (
        <div className="deadline-feed">
          <p className="deadline-feed-head">
            <Icon name="swap" /> Officiel
          </p>
          <ul>
            {feed.slice(0, 6).map((m, i) => (
              <FeedItem key={`${m.name}-${i}`} game={game} m={m} fresh={i === 0} />
            ))}
          </ul>
        </div>
      )}

      <div className="camp-actions">
        {last ? (
          <p className="deadline-end">
            <Icon name="clock" /> Dernière minute : le match fermera le mercato.
          </p>
        ) : (
          <button type="button" className="btn btn-primary btn-big" onClick={tick}>
            <Icon name="clock" /> {hour === 0 ? 'Décrocher' : 'Heure suivante'} · {DEADLINE_HOURS[hour + 1]}
          </button>
        )}
      </div>
    </section>
  );
}

/** L'heure où une affaire part. */
const expires = (l: Listing): string => (l.deadline!.until >= LAST_HOUR ? 'jusqu’à minuit' : `part à ${DEADLINE_HOURS[l.deadline!.until + 1]}`);

/** Une affaire du marché : le joueur, son niveau, son prix (et sa valeur barrée), le bouton pour la saisir. */
function ListingDeal({ game, l, index }: { game: Game; l: Listing; index: number }) {
  const buy = useStore((s) => s.buy);
  const borrow = useStore((s) => s.borrowPlayer);
  const openSheet = useStore((s) => s.openSheet);
  const kind = l.deadline!.kind;
  const p = l.player;
  const value = Math.round(valueOf(p));
  const full = userSquad(game).length >= SQUAD_MAX;
  const budget = budgetRefusal(game, marketWage(p));
  const loan = kind === 'pret' && l.loan;
  const cost = loan ? l.loan!.fee : l.price;
  const refusal = full ? 'Effectif complet' : game.cash < cost ? 'Caisse insuffisante' : budget ? 'Budget de salaires' : null;
  return (
    <div className="deadline-deal" style={{ ['--kind' as string]: KIND_COLOR[kind] }}>
      <span className="deadline-deal-tag">{DEADLINE_LABEL[kind]}</span>
      <button type="button" className="deadline-deal-who" onClick={() => openSheet(p.id)} aria-label={`${p.first} ${p.last} : voir sa fiche`}>
        <Portrait p={p} size={64} />
        <span className="deadline-deal-name">
          <PosBadge pos={p.pos} small /> {shortName(p)} <small>{p.age} ans</small>
        </span>
        <span className="deadline-deal-lvl">
          niv. <b>{ovr(p)}</b>
          {loan && <small> pot. {p.pot}</small>}
        </span>
      </button>
      <span className="deadline-deal-price">
        {loan ? (
          <>
            <b>{fmtMoney(l.loan!.fee)}</b>
            <small>prêt jusqu’à la fin de saison</small>
          </>
        ) : (
          <>
            {l.price < value && <s>{fmtMoney(value)}</s>}
            <b>{fmtMoney(l.price)}</b>
          </>
        )}
        <small className="deadline-deal-time">
          <Icon name="clock" /> {expires(l)}
        </small>
      </span>
      <button type="button" className="btn btn-primary" disabled={refusal !== null} onClick={() => (loan ? borrow(index) : buy(index))}>
        {refusal ?? (loan ? 'Le prêter' : 'Signer')}
      </button>
    </div>
  );
}

/** L'offre panique : le club, ton joueur, la somme, et une heure pour répondre. */
function OfferDeal({ game }: { game: Game }) {
  const answer = useStore((s) => s.answerOffer);
  const o = game.offer!;
  const p = game.players.find((x) => x.id === o.playerId);
  if (!p) return null;
  const value = Math.round(valueOf(p));
  return (
    <div className="deadline-deal is-offer" style={{ ['--kind' as string]: KIND_COLOR.offre }}>
      <span className="deadline-deal-tag">{DEADLINE_LABEL.offre}</span>
      <span className="deadline-deal-who">
        <Crest club={game.clubs[o.clubId]} size={44} />
        <Icon name="chevron" className="deadline-arrow" />
        <Portrait p={p} size={56} />
        <span className="deadline-deal-name">
          {game.clubs[o.clubId].name} veut {shortName(p)}
        </span>
      </span>
      <span className="deadline-deal-price">
        <s>{fmtMoney(value)}</s>
        <b>{fmtMoney(o.amount)}</b>
        <small className="deadline-deal-time">
          <Icon name="clock" /> une heure
        </small>
      </span>
      <span className="deadline-deal-btns">
        <button type="button" className="btn btn-primary" onClick={() => answer('accept')}>
          Vendre
        </button>
        <button type="button" className="btn" onClick={() => answer('refuse')}>
          Refuser
        </button>
      </span>
    </div>
  );
}

/** Un transfert officialisé : le club de départ, celui d'arrivée, le joueur et la somme. */
function FeedItem({ game, m, fresh }: { game: Game; m: MercatoMove; fresh: boolean }) {
  const from = game.clubs[m.from];
  const to = game.clubs[m.to];
  return (
    <li className={fresh ? 'deadline-move is-fresh' : 'deadline-move'}>
      {from && <Crest club={from} size={26} />}
      <Icon name="chevron" className="deadline-arrow" />
      {to && <Crest club={to} size={26} />}
      <span className="deadline-move-name">
        <PosBadge pos={m.pos} small /> {m.name} <small>niv. {m.level}</small>
      </span>
      <b>{fmtMoney(m.fee)}</b>
    </li>
  );
}
