// L'écran Compétitions : le classement, le calendrier, les coupes, les buteurs et les statistiques, réunis.
// (Les pages viennent de classements.tsx et de calendrier.tsx.)

import { inEuro } from '../core/euro';
import { useStore } from '../store';
import { SubTabs } from './bits';
import { FixturesScreen } from './calendrier';
import { TableScreen } from './classements';

export type CompetitionTab = 'classement' | 'calendrier' | 'coupe' | 'europe' | 'buteurs' | 'stats';

export function CompetitionsScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.table) as CompetitionTab | undefined) ?? 'classement';
  const goSub = useStore((s) => s.goSub);
  const items: { id: CompetitionTab; label: string; dot?: boolean }[] = [
    { id: 'classement', label: 'Classement' },
    { id: 'calendrier', label: 'Calendrier' },
    { id: 'coupe', label: 'Coupe' },
    { id: 'europe', label: "Coupe d'Europe", dot: inEuro(game) },
    { id: 'buteurs', label: 'Buteurs et notes' },
    { id: 'stats', label: 'Statistiques' },
  ];
  return (
    <div className="subpage">
      <SubTabs items={items} value={tab} onChange={(id) => goSub('table', id)} label="Compétitions" />
      {(tab === 'classement' || tab === 'buteurs' || tab === 'stats') && <TableScreen tab={tab} />}
      {tab === 'calendrier' && <FixturesScreen tab="championnat" />}
      {(tab === 'coupe' || tab === 'europe') && <FixturesScreen tab={tab} />}
    </div>
  );
}
