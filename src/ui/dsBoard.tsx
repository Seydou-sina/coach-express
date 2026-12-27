// La planche du système de design : chaque brique, dans tous ses états, sur une seule page. C'est leur documentation,
// et le contrôle de leur apparence : la scène de capture « design » la photographie (npm run captures -- --seulement=design).
// Elle ne s'affiche que dans le mode capture.

import type { CSSProperties } from 'react';
import { squadOf } from '../core/league';
import { levelAt, ovr } from '../core/ratings';
import type { Game, Player } from '../core/types';
import { SubTabs } from './bits';
import { choiceArt, ChoiceBody, rewardArt } from './choiceArt';
import { OrdersControls } from './ordersArt';
import type { IconName } from './ds';
import { Bars, Duel, Fold, freshBar, Gauge, Head, Icon, Info, Level, Meter, Note, PlayerChip, PlayerFull, PlayerRow, PosBadge, Ring, Row, Spark, Stat, Tag, Todo, Versus } from './ds';

const SWATCHES: [string, string][] = [
  ['--c-bg', 'Fond'], ['--c-well', 'Creux'], ['--c-surface', 'Carte'], ['--c-raised', 'Relief'], ['--c-line', 'Trait'],
  ['--c-text', 'Texte'], ['--c-text-2', 'Texte 2'], ['--c-text-3', 'Texte 3'], ['--c-accent', 'Club'],
  ['--c-good', 'Bon'], ['--c-warn', 'Attention'], ['--c-bad', 'Mauvais'], ['--c-info', 'Info'], ['--c-fire', 'En feu'],
  ['--c-pos-g', 'Gardien'], ['--c-pos-d', 'Défenseur'], ['--c-pos-m', 'Milieu'], ['--c-pos-a', 'Attaquant'],
];

const SIZES: [string, string, string?][] = [
  ['--fs-4xl', 'Score', 'display'], ['--fs-3xl', 'Grand chiffre', 'display'], ['--fs-2xl', 'Chiffre clé', 'display'], ['--fs-xl', 'Titre de carte', 'display'],
  ['--fs-lg', 'Nom, titre de ligne'], ['--fs-md', 'Texte courant'], ['--fs-sm', 'Texte secondaire'], ['--fs-xs', 'Étiquette, légende'], ['--fs-2xs', 'Mention sur le terrain'],
];

const noop = (): void => undefined;

/** Un joueur de l'effectif, modifié pour montrer un état (blessé, fatigué, en feu…). */
const variant = (p: Player, over: Partial<Player>): Player => ({ ...p, ...over });

export function DesignBoard({ game }: { game: Game }) {
  const squad = [...squadOf(game, game.userClubId)].sort((a, b) => 'GDMA'.indexOf(a.pos) - 'GDMA'.indexOf(b.pos) || ovr(b) - ovr(a));
  const keeper = squad.find((p) => p.pos === 'G')!;
  const defender = squad.find((p) => p.pos === 'D')!;
  const mid = squad.find((p) => p.pos === 'M')!;
  const forward = squad.find((p) => p.pos === 'A')!;
  const me = game.clubs[game.userClubId];
  const other = game.clubs.find((c) => c.division === me.division && c.id !== me.id)!;
  return (
    <main className="ds-board">
      <div>
        <h1>Le système de design</h1>
        <p className="muted">Les jetons et les briques de l'interface, dans tous leurs états (src/design.css, src/ui/ds.tsx).</p>
      </div>

      <div className="ds-board-grid">
        <section className="card">
          <Head title="Couleurs" />
          <div className="ds-board-swatches">
            {SWATCHES.map(([v, name]) => (
              <div key={v} className="ds-swatch">
                <span style={{ background: `var(${v})` } as CSSProperties} />
                {name}
              </div>
            ))}
          </div>
        </section>

        <section className="card ds-board-type">
          <Head title="Texte" />
          {SIZES.map(([v, name, font]) => (
            <p key={v}>
              <small>{v.replace('--fs-', '')}</small>
              <span style={{ fontSize: `var(${v})`, fontFamily: font ? 'var(--font-display)' : undefined, fontWeight: font ? 800 : undefined, lineHeight: 1.1 } as CSSProperties}>{name}</span>
            </p>
          ))}
        </section>

        <section className="card ds-section">
          <Head title="Boutons et onglets" />
          <div className="actions">
            <button type="button" className="btn btn-primary">Principal</button>
            <button type="button" className="btn">Secondaire</button>
            <button type="button" className="btn btn-quiet">Discret</button>
          </div>
          <div className="actions">
            <button type="button" className="btn btn-small">Petit</button>
            <button type="button" className="btn btn-primary" disabled>Désactivé</button>
          </div>
          <SubTabs items={[{ id: 'cartes', label: 'Cartes' }, { id: 'lignes', label: 'Lignes', dot: true }, { id: 'graphes', label: 'Graphiques' }]} value="cartes" onChange={noop} label="Exemple d'onglets" />
          <div className="seg-row">
            <button type="button" className="seg-btn is-on" aria-pressed="true">4-4-2</button>
            <button type="button" className="seg-btn" aria-pressed="false">4-3-3</button>
            <button type="button" className="seg-btn" aria-pressed="false">3-5-2</button>
          </div>
        </section>

        <section className="card ds-section">
          <Head title="Étiquettes" />
          <div className="ds-tags">
            <Tag>neutre</Tag>
            <Tag tone="good">titulaire</Tag>
            <Tag tone="warn">fin de contrat</Tag>
            <Tag tone="bad">blessé · 2 m.</Tag>
            <Tag tone="info">prêté</Tag>
            <Tag tone="fire">en feu</Tag>
            <Tag solid>nouveau</Tag>
          </div>
          <div className="ds-tags">
            <PosBadge pos="G" />
            <PosBadge pos="D" />
            <PosBadge pos="M" />
            <PosBadge pos="A" />
            <Level value={54} />
            <Level value={83} />
            <Level value={61} small />
          </div>
        </section>

        <section className="card ds-section">
          <Head title="Jauges et duels" />
          <Gauge label="Fraîcheur" text="92 %" value={92} />
          <Gauge label="Moral" text="58/100 · moyen" value={58} tone="warn" />
          <Gauge label="Confiance de la direction" text="21/100" value={21} tone="bad" size="thick" />
          <Duel label="Possession" left={57} right={43} format={(n) => `${n} %`} colors={[me.colors[0], other.colors[0]]} />
          <Duel label="Tirs" left={6} right={11} colors={[me.colors[0], other.colors[0]]} />
          <div className="ds-tags">
            <Meter value={30} tone="accent" />
          </div>
        </section>

        <section className="card ds-section">
          <Head title="Chiffres clés" />
          <div className="ds-stats is-four">
            <Stat label="Caisse" value="127 k€" note="+5,3 k€ cette journée" tone="good" icon="euro">
              <Spark values={[88, 95, 91, 102, 110, 104, 118, 127]} label="La caisse sur les huit dernières journées" />
            </Stat>
            <Stat label="Classement" value="4e" note="à 1 point de la montée" icon="chart" onClick={noop} />
            <Stat label="Moral" value="68" note="bon" icon="heart" />
            <Stat label="Blessés" value="2" note="retour dans 3 j." tone="bad" icon="medic" onClick={noop} />
          </div>
        </section>

        <section className="card ds-section">
          <Head title="Graphiques" />
          <Spark values={[12, 9, 7, 7, 5, 4, 4, 3]} tone="warn" label="Le classement au fil des journées" />
          <Spark values={[-20, -8, 4, -2, 12, 30, 18, 26]} zero label="Le solde de chaque journée" />
          <Bars
            label="Les recettes des six dernières journées"
            items={[
              { label: 'J4', value: 22 }, { label: 'J5', value: -6, tone: 'bad' }, { label: 'J6', value: 31 },
              { label: 'J7', value: 12 }, { label: 'J8', value: 18, tone: 'muted' }, { label: 'J9', value: 27, tone: 'now' },
            ]}
          />
          <div className="ds-tags">
            <Ring value={82} label="Note 82 sur 100" />
            <Ring value={54} tone="warn" label="Note 54 sur 100" />
            <Ring value={23} tone="bad" label="Note 23 sur 100" />
            <Ring value={7.5} max={10} size={44} tone="accent" label="Note 7,5 sur 10">7,5</Ring>
          </div>
        </section>

        <section className="card ds-section">
          <Head title="Lignes et décisions">
            <button type="button" className="linklike">Tout voir</button>
          </Head>
          <ul className="ds-list">
            <li>
              <Todo icon="doc" title="3 contrats arrivent à leur fin" sub="À prolonger avant l'été" count={3} tone="urgent" onClick={noop} />
            </li>
            <li>
              <Todo icon="eye" title="Le scout a trouvé 2 joueurs" sub="Rapport du Portugal" count={2} tone="good" onClick={noop} />
            </li>
            <li>
              <Todo icon="cap" title="Un jeune attend ta décision" sub="Centre de formation" tone="warn" onClick={noop} />
            </li>
            <li>
              <Row lead={<Icon name="stadium" />} title="Stade" sub="8 400 places · 71 % rempli" end={<strong>+16 k€</strong>} />
            </li>
          </ul>
          <Note tone="warn" icon="alert">Deux titulaires sont fatigués : ils joueront moins bien.</Note>
          <Info label="Comment marche la fraîcheur ?">
            <p>Un match l'entame d'environ 20 points ; une semaine de repos en rend la moitié.</p>
          </Info>
          <Fold label="Voir la liste" extra={<Tag tone="warn">2 à surveiller</Tag>} always>
            <p className="muted small">Le volet : sur téléphone, le détail d'une carte attend ici ; sur un écran plus large, il s'affiche tel quel.</p>
          </Fold>
        </section>

        <section className="card ds-section">
          <Head title="Affiche de match" />
          <Versus home={me} away={other} homeNote="4e" awayNote="7e" />
          <Versus home={me} away={other} score="2 – 1" size={40} />
        </section>
      </div>

      <div className="ds-board-grid">
        <section className="card ds-section">
          <Head title="Choix en image" />
          <div className="choices">
            <button type="button" className="choice has-art">
              <ChoiceBody label="Exiger beaucoup" detail="Attaque +10 % jusqu’à la 45e. Aucun risque." art={choiceArt('Exiger beaucoup')} />
            </button>
            <button type="button" className="choice has-art">
              <ChoiceBody label="Les joueurs vont m’entendre" detail="Direction +2, moral du groupe −5." art={choiceArt('Les joueurs vont m’entendre')} />
            </button>
            <button type="button" className="choice has-art reward">
              <ChoiceBody label="Joueur en feu" detail="Niveau +4 pendant 3 matchs." art={rewardArt('fire')} />
            </button>
          </div>
        </section>
        <section className="card ds-section">
          <Head title="Tuiles d’une section" />
          <ul className="hub-grid">
            {[
              { icon: 'pitch', label: 'Composition', note: '4-4-2' },
              { icon: 'doc', label: 'Contrats', note: '4 en fin', dot: true },
              { icon: 'dumbbell', label: 'Entraînement' },
              { icon: 'star', label: 'Capacités' },
            ].map((t) => (
              <li key={t.label}>
                <button type="button" className={t.dot ? 'hub-tile has-dot' : 'hub-tile'}>
                  <span className="hub-icon">
                    <Icon name={t.icon as IconName} />
                  </span>
                  <strong>{t.label}</strong>
                  {t.note && <span className="hub-note">{t.note}</span>}
                  {t.dot && <span className="nav-dot" role="img" aria-label="à voir" />}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card ds-section">
          <Head title="Réglages dessinés" />
          <OrdersControls value={{ press: 'haut', line: 'haute', width: 'large', passing: 'long', trap: true }} onChange={noop} fast />
        </section>
      </div>

      <section className="card ds-section">
        <Head title="Carte de joueur" />
        <div className="ds-board-grid">
          <ul className="ds-list">
            <li>
              <PlayerRow p={keeper} onOpen={noop} />
            </li>
            <li>
              <PlayerRow p={variant(defender, { out: 2 })} sub={<Tag tone="bad">blessé · 2 m.</Tag>} onOpen={noop} dim />
            </li>
            <li>
              <PlayerRow p={mid} sub={<span>Milieu · 8 matchs · note 6,8</span>} end={<Ring value={6.8} max={10} size={40} tone="accent" label="Note 6,8">6,8</Ring>} />
            </li>
            <li>
              <PlayerRow p={forward} full onOpen={noop} />
            </li>
          </ul>
          <div className="pitch ds-board-pitch">
            <PlayerChip p={keeper} level={Math.round(levelAt(keeper, 'G'))} {...freshBar(keeper)} />
            <PlayerChip p={defender} level={Math.round(levelAt(defender, 'D'))} selected {...freshBar(defender)} />
            <PlayerChip p={variant(mid, { fresh: 52 })} level={Math.round(levelAt(mid, 'M'))} note="fatigué" noteTone="warn" {...freshBar(variant(mid, { fresh: 52 }))} />
            <PlayerChip p={variant(forward, { fire: 1 })} level={Math.round(levelAt(forward, 'D'))} off note="hors poste" noteTone="bad" {...freshBar(forward)} />
          </div>
          <PlayerFull p={mid} onOpen={noop} tags={<Tag tone="good">renfort pour ton onze</Tag>} why="Il te manque 12 k€.">
            <button type="button" className="btn btn-primary">Acheter · 48 k€</button>
            <button type="button" className="btn btn-small">Négocier</button>
          </PlayerFull>
        </div>
      </section>
    </main>
  );
}
