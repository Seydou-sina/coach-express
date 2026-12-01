// Gestion › Sponsors : les trois emplacements, le contrat en cours de chacun (avec l'avancement de ses primes), et les
// offres concurrentes à signer ou à négocier.

import { useState } from 'react';
import { fmtMoney } from '../core/economy';
import {
  awaiting, bonusTotal, clauseState, clauseText, dealOf, fixedSeason, LOCAL_SHARE, offersFor, PROFILE_LABEL, SLOT_LABEL, slotLock, slotOpen, SLOTS,
  sponsorPerRound, type SponsorHaggle,
} from '../core/sponsors';
import type { Game, SponsorClause, SponsorDeal, SponsorOffer, SponsorSlot } from '../core/types';
import { ROUNDS } from '../core/world';
import { useStore } from '../store';

const seasons = (n: number): string => `${n} saison${n > 1 ? 's' : ''}`;

/** Les primes d'un contrat ou d'une offre ; pour un contrat en cours, avec l'avancement de chacune. */
function Clauses({ game, clauses, live }: { game: Game; clauses: SponsorClause[]; live?: boolean }) {
  if (clauses.length === 0) return <p className="muted small">Aucune prime : tout est dans la somme fixe.</p>;
  return (
    <ul className="clauses">
      {clauses.map((c) => {
        const st = live ? clauseState(game, c) : null;
        return (
          <li key={c.kind} className={st?.met ? 'is-met' : ''}>
            <span>
              {clauseText(c)}
              {st && <span className="muted small"> · {st.progress}</span>}
            </span>
            <strong>+{fmtMoney(c.bonus)}</strong>
          </li>
        );
      })}
    </ul>
  );
}

function DealBlock({ game, deal }: { game: Game; deal: SponsorDeal }) {
  return (
    <div className="deal">
      <p className="deal-name">
        <strong>{deal.name}</strong>
        <span className="tag tag-model">{deal.open ? 'sans engagement' : `encore ${seasons(deal.seasons)}`}</span>
      </p>
      <p className="big-line">
        {fmtMoney(deal.perRound)} par journée <span className="muted small">· {fmtMoney(fixedSeason(deal))} par saison</span>
      </p>
      <Clauses game={game} clauses={deal.clauses} live />
    </div>
  );
}

const HAGGLE_TEXT: Record<Exclude<SponsorHaggle, null>, string> = {
  better: 'Il accepte de monter son offre.',
  same: 'Il ne bouge pas : son offre tient toujours.',
  gone: 'Vexé, il retire son offre.',
};

function OfferBlock({ game, offer, onAnswer }: { game: Game; offer: SponsorOffer; onAnswer: (text: string) => void }) {
  const sign = useStore((s) => s.signSponsor);
  const negotiate = useStore((s) => s.negotiateSponsor);
  const best = fixedSeason(offer) + bonusTotal(offer);
  return (
    <li className={`offer-sponsor offer-${offer.profile}`}>
      <p className="deal-name">
        <strong>{offer.name}</strong>
        <span className="tag tag-model">Offre {PROFILE_LABEL[offer.profile].toLowerCase()}</span>
        <span className="muted small">{seasons(offer.seasons)}</span>
      </p>
      <p className="big-line">
        {fmtMoney(offer.perRound)} par journée{' '}
        <span className="muted small">
          · {fmtMoney(fixedSeason(offer))} sûrs par saison{offer.clauses.length > 0 ? `, ${fmtMoney(best)} au mieux` : ''}
        </span>
      </p>
      <Clauses game={game} clauses={offer.clauses} />
      <div className="staff-actions">
        <button type="button" className="btn btn-primary btn-small" onClick={() => sign(offer.id)} aria-label={`Signer avec ${offer.name} pour ${seasons(offer.seasons)}`}>
          Signer · {seasons(offer.seasons)}
        </button>
        <button
          type="button"
          className="btn btn-small"
          disabled={!!offer.asked}
          title={offer.asked ? 'Tu as déjà demandé mieux à ce sponsor.' : 'Une seule demande par offre : il peut monter de 8 %, ne pas bouger, ou se retirer.'}
          onClick={() => {
            const res = negotiate(offer.id);
            if (res) onAnswer(`${offer.name} : ${HAGGLE_TEXT[res]}`);
          }}
        >
          {offer.asked ? 'Déjà négocié' : 'Demander mieux'}
        </button>
      </div>
    </li>
  );
}

function SlotCard({ game, slot }: { game: Game; slot: SponsorSlot }) {
  const [answer, setAnswer] = useState<string | null>(null);
  const open = slotOpen(game, slot);
  const deal = dealOf(game, slot);
  const offers = offersFor(game, slot);
  const waiting = awaiting(game, slot);
  return (
    <section className="card">
      <div className="card-head">
        <h2>{SLOT_LABEL[slot]}</h2>
        {waiting && <span className="tag tag-mid">{offers.length} offres à étudier</span>}
      </div>
      {!open ? (
        <p className="muted">{slotLock(slot)}</p>
      ) : deal ? (
        <DealBlock game={game} deal={deal} />
      ) : slot === 'maillot' ? (
        <p className="muted">
          Pas de contrat : un sponsor local dépanne, à {Math.round(LOCAL_SHARE * 100)} % du montant habituel. Signe une offre pour toucher davantage.
        </p>
      ) : (
        <p className="muted">Pas de contrat : cet emplacement ne rapporte rien tant que tu n'as pas signé.</p>
      )}
      {answer && (
        <p className="small sponsor-answer" role="status">
          {answer}
        </p>
      )}
      {waiting && (
        <>
          <h3 className="sub">{deal?.open ? 'Offres pour le remplacer' : 'Offres'}</h3>
          <ul className="offers-sponsor">
            {offers.map((o) => (
              <OfferBlock key={o.id} game={game} offer={o} onAnswer={setAnswer} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function SponsorsPage({ game }: { game: Game }) {
  const perRound = sponsorPerRound(game);
  const bonus = SLOTS.reduce((s, slot) => s + (dealOf(game, slot) ? bonusTotal(dealOf(game, slot)!) : 0), 0);
  return (
    <div className="screen screen-sponsors">
      <div className="col">
        <section className="card">
          <h2>Tes sponsors</h2>
          <p className="big-line">
            {fmtMoney(perRound)} par journée <span className="muted small">· {fmtMoney(Math.round(perRound * ROUNDS))} par saison</span>
          </p>
          {bonus > 0 && <p>Jusqu'à {fmtMoney(bonus)} de primes en fin de saison, si les objectifs sont remplis.</p>}
          <details className="more">
            <summary>Comment marchent les sponsors</summary>
            <p>
              Chaque emplacement reçoit trois offres : une sûre (tout en fixe), une équilibrée (un peu moins de fixe, une prime) et une
              ambitieuse (petit fixe, deux grosses primes). Les primes tombent en fin de saison, à chaque saison du contrat, si l'objectif est
              rempli. Le montant est fixé à la signature, selon ta division et tes supporters : un contrat long paie un peu mieux, mais il ne
              grandit pas avec le club. Tu peux demander mieux une fois par offre.
            </p>
          </details>
        </section>
        <SlotCard game={game} slot="maillot" />
      </div>
      <div className="col">
        <SlotCard game={game} slot="equipementier" />
      </div>
      <div className="col">
        <SlotCard game={game} slot="stade" />
      </div>
    </div>
  );
}
