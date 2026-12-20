// Deux cartes : la valeur du club (Gestion › Finances) et son propriétaire (Gestion › Direction).

import { fmtMoney } from '../core/values';
import { clubValue, fireBelowOf, OWNER, OWNER_LABEL, ownerOf, TAKEOVER_REST, valueGain, VALUE_STEPS } from '../core/owner';
import type { OwnerKind, Game } from '../core/types';
import { Fold, Gauge, Head, Icon, Info, Note, Row, Stat, Tag, type IconName } from './ds';

/** Ce que vaut le club, de quoi cette valeur est faite, et le chemin parcouru depuis le début de la saison. */
export function ValueCard({ game }: { game: Game }) {
  const v = clubValue(game);
  const gain = valueGain(game);
  const next = VALUE_STEPS.find((x) => x > v.total);
  const prev = [...VALUE_STEPS].reverse().find((x) => x <= v.total) ?? 0;
  const parts: { label: string; value: number; note: string }[] = [
    { label: 'Effectif', value: v.squad, note: 'ce que rapporterait la vente de tous les joueurs' },
    { label: 'Installations', value: v.assets, note: 'bâtiments, places VIP et loges' },
    { label: 'Renom', value: v.brand, note: 'division et supporters' },
    { label: 'Caisse', value: v.cash, note: 'moins ce qui reste à rembourser' },
  ];
  const max = Math.max(1, ...parts.map((p) => Math.abs(p.value)));
  return (
    <section className="card ds-section">
      <Head title="Valeur du club" />
      <Stat
        label="Le club vaut"
        icon="chart"
        value={fmtMoney(v.total)}
        tone={gain === null ? undefined : gain >= 0 ? 'good' : 'bad'}
        note={gain !== null ? `${gain >= 0 ? '+' : '−'}${fmtMoney(Math.abs(gain))} depuis le début de la saison` : undefined}
      />
      {/* Sur téléphone, de quoi la valeur est faite attend dans un volet : le chiffre suffit d'un coup d'œil. */}
      <Fold label="De quoi elle est faite">
        <div className="value-parts">
          {parts.map((p) => (
            <Gauge key={p.label} label={<span title={p.note}>{p.label}</span>} text={fmtMoney(p.value)} value={Math.abs(p.value)} max={max} tone={p.value < 0 ? 'bad' : undefined} />
          ))}
        </div>
        {next && (
          <Gauge
            label={`Prochain palier : ${fmtMoney(next)}`}
            text={`encore ${fmtMoney(next - v.total)}`}
            value={v.total - prev}
            max={next - prev}
            tone="warn"
            size="thin"
          />
        )}
        <Info label="À quoi sert cette valeur">
          <p>C'est sur elle qu'un repreneur fonde son offre de rachat. Elle monte avec l'effectif, les installations, le renom et la caisse.</p>
        </Info>
      </Fold>
    </section>
  );
}

const OWNER_ICON: Record<OwnerKind, IconName> = { mecene: 'heart', fonds: 'chart', magnat: 'star' };

/** À qui appartient le club, et ce que ce propriétaire attend de l'entraîneur. */
export function OwnerCard({ game }: { game: Game }) {
  const owner = ownerOf(game);
  return (
    <section className="card ds-section">
      <Head title="Propriétaire" />
      {owner ? (
        <>
          <Row
            className="owner-row"
            lead={<Icon name={OWNER_ICON[owner.kind]} />}
            title={owner.name}
            sub={`Propriétaire depuis la saison ${owner.since}`}
            end={<Tag tone="info">{OWNER_LABEL[owner.kind]}</Tag>}
          />
          <Note tone="warn" icon="target">
            {OWNER[owner.kind].wants}
          </Note>
          <Info label="Qui est ce propriétaire">
            <p>{OWNER[owner.kind].text}</p>
            {game.season - owner.since < TAKEOVER_REST && <p>Aucune autre offre de rachat avant la saison {owner.since + TAKEOVER_REST}.</p>}
          </Info>
        </>
      ) : (
        <>
          <Row className="owner-row" lead={<Icon name="users" />} title="Les sociétaires du club" sub="Patients, mais sans moyens" />
          <Note icon="target">La direction te remercie sous {fireBelowOf(game)} de confiance en fin de saison.</Note>
          <Info label="Et si un repreneur se présentait ?">
            <p>
              De temps en temps, après la 13e journée, un repreneur se présente (mécène local, fonds d'investissement, magnat) : il apporte de l'argent et ses
              exigences. Tu donnes ton avis, et la direction t'écoute d'autant plus qu'elle te fait confiance.
            </p>
          </Info>
        </>
      )}
    </section>
  );
}
