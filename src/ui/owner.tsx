// Deux cartes : la valeur du club (Gestion › Finances) et son propriétaire (Gestion › Direction).

import { fmtMoney } from '../core/economy';
import { clubValue, fireBelowOf, OWNER, OWNER_LABEL, ownerOf, TAKEOVER_REST, valueGain, VALUE_STEPS } from '../core/owner';
import type { Game } from '../core/types';

/** Ce que vaut le club, de quoi cette valeur est faite, et le chemin parcouru depuis le début de la saison. */
export function ValueCard({ game }: { game: Game }) {
  const v = clubValue(game);
  const gain = valueGain(game);
  const next = VALUE_STEPS.find((x) => x > v.total);
  const parts: { label: string; value: number; note: string }[] = [
    { label: 'Effectif', value: v.squad, note: 'ce que rapporterait la vente de tous les joueurs' },
    { label: 'Installations', value: v.assets, note: 'bâtiments, places VIP et loges' },
    { label: 'Renom', value: v.brand, note: 'division et supporters' },
    { label: 'Caisse', value: v.cash, note: 'moins ce qui reste à rembourser' },
  ];
  const max = Math.max(1, ...parts.map((p) => Math.abs(p.value)));
  return (
    <section className="card">
      <h2>Valeur du club</h2>
      <p className="cash-big">{fmtMoney(v.total)}</p>
      {gain !== null && (
        <p className={gain >= 0 ? 'money-good' : 'money-bad'}>
          {gain >= 0 ? '+' : '−'}
          {fmtMoney(Math.abs(gain))} depuis le début de la saison
        </p>
      )}
      <ul className="flows">
        {parts.map((p) => (
          <li key={p.label} className="flow" title={p.note}>
            <span className="flow-label">{p.label}</span>
            <span className={`flow-bar ${p.value >= 0 ? 'flow-in' : 'flow-out'}`} aria-hidden="true">
              <span style={{ width: `${Math.max(2, (100 * Math.abs(p.value)) / max)}%` }} />
            </span>
            <strong>{fmtMoney(p.value)}</strong>
          </li>
        ))}
      </ul>
      {next && (
        <p className="muted small">
          Prochain palier : {fmtMoney(next)} (encore {fmtMoney(next - v.total)}). C'est sur cette valeur qu'un repreneur fonde son offre.
        </p>
      )}
    </section>
  );
}

/** À qui appartient le club, et ce que ce propriétaire attend de l'entraîneur. */
export function OwnerCard({ game }: { game: Game }) {
  const owner = ownerOf(game);
  return (
    <section className="card">
      <h2>Propriétaire</h2>
      {owner ? (
        <>
          <p className="big-line">
            {owner.name} <span className="tag tag-model">{OWNER_LABEL[owner.kind]}</span>
          </p>
          <p className="muted small">
            Propriétaire depuis la saison {owner.since}. {OWNER[owner.kind].text}
          </p>
          <p>{OWNER[owner.kind].wants}</p>
          {game.season - owner.since < TAKEOVER_REST && <p className="muted small">Aucune autre offre de rachat avant la saison {owner.since + TAKEOVER_REST}.</p>}
        </>
      ) : (
        <>
          <p className="big-line">Les sociétaires du club</p>
          <p className="muted small">
            Le club appartient à ses membres : patients, mais sans moyens. La direction te remercie sous {fireBelowOf(game)} de confiance en fin de
            saison.
          </p>
          <p className="muted small">
            De temps en temps, après la 13e journée, un repreneur se présente (mécène local, fonds d'investissement, magnat) : il apporte de l'argent
            et ses exigences. Tu donnes ton avis, et la direction t'écoute d'autant plus qu'elle te fait confiance.
          </p>
        </>
      )}
    </section>
  );
}
