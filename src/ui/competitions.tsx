// L'écran Compétitions : le classement, le calendrier, les coupes, les buteurs et les statistiques, réunis.
// (Les pages viennent de classements.tsx et de calendrier.tsx.)

import { useStore } from '../store';
import { SubTabs } from './bits';
import { SECTION_LABEL, sectionItems, type SectionItem } from './sections';
import { FixturesScreen } from './calendrier';
import { TableScreen } from './classements';

export type CompetitionTab = 'classement' | 'calendrier' | 'coupe' | 'europe' | 'buteurs' | 'stats';

export function CompetitionsScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.table) as CompetitionTab | undefined) ?? 'classement';
  const goSub = useStore((s) => s.goSub);
  const go = useStore((s) => s.go);
  return (
    <div className="subpage">
      <SubTabs
        items={sectionItems(game, 'table', tab) as (SectionItem & { id: CompetitionTab })[]}
        value={tab}
        onChange={(id) => goSub('table', id)}
        label="Compétitions"
        back={{ label: SECTION_LABEL.table, onBack: () => go('table') }}
      />
      {(tab === 'classement' || tab === 'buteurs' || tab === 'stats') && <TableScreen tab={tab} />}
      {tab === 'calendrier' && <FixturesScreen tab="championnat" />}
      {(tab === 'coupe' || tab === 'europe') && <FixturesScreen tab={tab} />}
    </div>
  );
}
