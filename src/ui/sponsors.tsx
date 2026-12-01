// Gestion › Sponsors : ce que rapportent les sponsors (en chiffres clés), puis les trois emplacements, chacun avec son
// contrat en cours (et l'avancement de ses primes) et les offres concurrentes à signer ou à négocier.

import { useState } from 'react';
import { fmtMoney } from '../core/economy';
import {
  awaiting, bonusTotal, clauseState, clauseText, dealOf, fixedSeason, LOCAL_SHARE, offersFor, PROFILE_LABEL, SLOT_LABEL, slotLock, slotOpen, SLOTS,
  sponsorPerRound, type SponsorHaggle,
} from '../core/sponsors';
import type { Game, SponsorClause, SponsorDeal, SponsorOffer, SponsorSlot } from '../core/types';
import { ROUNDS } from '../core/world';
import { useStore } from '../store';
import { Head, Icon, Info, Note, Row, Stat, Tag, type IconName } from './ds';

const seasons = (n: number): string => `${n} saison${n > 1 ? 's' : ''}`;

const SLOT_ICON: Record<SponsorSlot, IconName> = { maillot: 'shirt', equipementier: 'ball', stade: 'stadium' };
const PROFILE_TONE: Record<SponsorOffer['profile'], 'good' | 'info' | 'fire'> = { sur: 'good', equilibre: 'info', ambitieux: 'fire' };

/** Les primes d'un contrat ou d'une offre ; pour un contrat en cours, avec l'avancement de chacune. */
function Clauses({ game, clauses, live }: { game: Game; clauses: SponsorClause[]; live?: boolean }) {
  if (clauses.length === 0) return <p className="sponsor-none">Aucune prime : tout est dans la somme fixe.</p>;
  return (
    <ul className="ds-list is-flush">
      {clauses.map((c) => {
        const st = live ? clauseState(game, c) : null;
        return (
          <li key={c.kind}>
            <Row
              className={`clause${st?.met ? ' is-met' : ''}`}
              lead={<Icon name={st?.met ? 'check' : 'target'} />}
              title={clauseText(c)}
              sub={st?.progress}
              wrap
              end={<span className="clause-bonus">+{fmtMoney(c.bonus)}</span>}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** Le contrat en cours d'un emplacement : le sponsor, sa durée, ce qu'il verse, et ses primes. */
function DealBlock({ game, deal, slot }: { game: Game; deal: SponsorDeal; slot: SponsorSlot }) {
  return (
    <div className="ds-section">
      <Row
        className="sponsor-deal"
        lead={<Icon name={SLOT_ICON[slot]} />}
        title={deal.name}
        sub={deal.open ? 'sans engagement' : `encore ${seasons(deal.seasons)} · ${fmtMoney(fixedSeason(deal))} par saison`}
        end={
          <strong>
            {fmtMoney(deal.perRound)}
            <small>/j.</small>
          </strong>
        }
      />
      <Clauses game={game} clauses={deal.clauses} live />
    </div>
  );
}

const HAGGLE_TEXT: Record<Exclude<SponsorHaggle, null>, string> = {
  better: 'Il accepte de monter son offre.',
  same: 'Il ne bouge pas : son offre tient toujours.',
  gone: 'Vexé, il retire son offre.',
};

/** Une offre : son profil, ce qu'elle verse à coup sûr et au mieux, ses primes, et les deux réponses possibles. */
function OfferBlock({ game, offer, onAnswer }: { game: Game; offer: SponsorOffer; onAnswer: (text: string, tone: 'good' | 'bad' | undefined) => void }) {
  const sign = useStore((s) => s.signSponsor);
  const negotiate = useStore((s) => s.negotiateSponsor);
  const best = fixedSeason(offer) + bonusTotal(offer);
  return (
    <li className={`sponsor-offer is-${offer.profile}`}>
      <div className="sponsor-offer-top">
        <div className="sponsor-offer-name">
          <Tag tone={PROFILE_TONE[offer.profile]}>Offre {PROFILE_LABEL[offer.profile].toLowerCase()}</Tag>
          <strong>{offer.name}</strong>
          <span>{seasons(offer.seasons)}</span>
        </div>
        <strong className="sponsor-offer-money">
          {fmtMoney(offer.perRound)}
          <small>/j.</small>
        </strong>
      </div>
      <p className="sponsor-offer-sum">
        {fmtMoney(fixedSeason(offer))} sûrs par saison{offer.clauses.length > 0 ? `, ${fmtMoney(best)} au mieux` : ''}
      </p>
      <Clauses game={game} clauses={offer.clauses} />
      <div className="ds-pc-actions">
        <button type="button" className="btn btn-primary" onClick={() => sign(offer.id)} aria-label={`Signer avec ${offer.name} pour ${seasons(offer.seasons)}`}>
          Signer · {seasons(offer.seasons)}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!!offer.asked}
          title={offer.asked ? 'Tu as déjà demandé mieux à ce sponsor.' : 'Une seule demande par offre : il peut monter de 8 %, ne pas bouger, ou se retirer.'}
          onClick={() => {
            const res = negotiate(offer.id);
            if (res) onAnswer(`${offer.name} : ${HAGGLE_TEXT[res]}`, res === 'better' ? 'good' : res === 'gone' ? 'bad' : undefined);
          }}
        >
          {offer.asked ? 'Déjà négocié' : 'Demander mieux'}
        </button>
      </div>
    </li>
  );
}

function SlotCard({ game, slot }: { game: Game; slot: SponsorSlot }) {
  const [answer, setAnswer] = useState<{ text: string; tone: 'good' | 'bad' | undefined } | null>(null);
  const open = slotOpen(game, slot);
  const deal = dealOf(game, slot);
  const offers = offersFor(game, slot);
  const waiting = awaiting(game, slot);
  return (
    <section className="card ds-section">
      <Head title={SLOT_LABEL[slot]}>{waiting && <Tag tone="warn">{offers.length} offres à étudier</Tag>}</Head>
      {!open ? (
        <Row className="sponsor-deal is-locked" lead={<Icon name={SLOT_ICON[slot]} />} title="Pas encore ouvert" sub={slotLock(slot)} wrap />
      ) : deal ? (
        <DealBlock game={game} deal={deal} slot={slot} />
      ) : slot === 'maillot' ? (
        <Note tone="warn">
          Pas de contrat : un sponsor local dépanne, à {Math.round(LOCAL_SHARE * 100)} % du montant habituel. Signe une offre pour toucher davantage.
        </Note>
      ) : (
        <Note tone="warn">Pas de contrat : cet emplacement ne rapporte rien tant que tu n'as pas signé.</Note>
      )}
      {answer && (
        <div role="status">
          <Note tone={answer.tone}>{answer.text}</Note>
        </div>
      )}
      {waiting && (
        <>
          <h3 className="sub">{deal?.open ? 'Offres pour le remplacer' : 'Offres'}</h3>
          <ul className="sponsor-offers">
            {offers.map((o) => (
              <OfferBlock key={o.id} game={game} offer={o} onAnswer={(text, tone) => setAnswer({ text, tone })} />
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
        <section className="card ds-section">
          <Head title="Tes sponsors" />
          <div className="ds-stats">
            <Stat label="Par journée" icon="calendar" value={fmtMoney(perRound)} tone="good" />
            <Stat label="Par saison" icon="euro" value={fmtMoney(Math.round(perRound * ROUNDS))} />
            {bonus > 0 && <Stat label="Primes" icon="target" value={`${fmtMoney(bonus)}`} note="au mieux, en fin de saison" tone="warn" />}
          </div>
          <Info label="Comment marchent les sponsors">
            <p>
              Chaque emplacement reçoit trois offres : une sûre (tout en fixe), une équilibrée (un peu moins de fixe, une prime) et une ambitieuse (petit fixe,
              deux grosses primes). Les primes tombent en fin de saison, à chaque saison du contrat, si l'objectif est rempli.
            </p>
            <p>
              Le montant est fixé à la signature, selon ta division et tes supporters : un contrat long paie un peu mieux, mais il ne grandit pas avec le club.
              Tu peux demander mieux une fois par offre.
            </p>
          </Info>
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
