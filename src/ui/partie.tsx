// L'écran Partie (le bouton à côté des messages) : ce qui touche à la partie elle-même plutôt qu'au club du jour.
// Identité du club, Éditeur du monde, Sauvegarde (et réglages : difficulté, installation, conseils).

import { DIFFICULTY, DIFFICULTY_LABEL, difficultyOf } from '../core/values';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { SubTabs } from './bits';
import { SECTION_LABEL, sectionItems, type SectionItem } from './sections';
import { CareersCard } from './Careers';
import { Head, Stat } from './ds';
import { WorldEditor } from './editor';
import { IdentityPage } from './identity';
import { InstallCard } from './InstallCard';
import { SaveCard } from './SaveCard';
import { TipsCard } from './tips';

export type PartieTab = 'identite' | 'editeur' | 'sauvegarde';

export function PartieScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.partie) as PartieTab | undefined) ?? 'sauvegarde';
  const goSub = useStore((s) => s.goSub);
  const go = useStore((s) => s.go);
  return (
    <div className="subpage">
      <SubTabs
        items={sectionItems(game, 'partie', tab) as (SectionItem & { id: PartieTab })[]}
        value={tab}
        onChange={(id) => goSub('partie', id)}
        label="Partie"
        back={{ label: SECTION_LABEL.partie, onBack: () => go('partie') }}
      />
      {/* Une page neuve à chaque club (après un changement de club, le formulaire repart de son identité). */}
      {tab === 'identite' && <IdentityPage key={game.userClubId} game={game} />}
      {tab === 'editeur' && <WorldEditor game={game} />}
      {tab === 'sauvegarde' && <SavePage game={game} />}
    </div>
  );
}

function SavePage({ game }: { game: Game }) {
  return (
    <div className="screen screen-save">
      <div className="col">
        <SaveCard />
        <CareersCard />
      </div>
      <div className="col">
        <section className="card ds-section">
          <Head title="Ta partie" />
          <Stat label="Difficulté" icon="bolt" value={DIFFICULTY_LABEL[difficultyOf(game)]} note="se choisit au début d'une carrière" />
          <p className="install-text">{DIFFICULTY[difficultyOf(game)].text}</p>
        </section>
        <InstallCard />
        <TipsCard />
      </div>
    </div>
  );
}
