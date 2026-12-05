// Ce que l'on confie à l'adjoint, près de chaque réglage (la page complète des délégations est dans staffScreen.tsx).

import { canDelegate, delegated } from '../core/assistant';
import { nextUserMatch } from '../core/league';
import { MENTALITY_LABEL, STYLE_LABEL } from '../core/ratings';
import type { DelegateKey, Game } from '../core/types';
import { useStore } from '../store';

/** Une case à cocher pour confier une tâche à l'adjoint, là où on la règle d'habitude. Sans adjoint : un mot pour dire comment faire. */
export function DelegateToggle({ game, task, label }: { game: Game; task: DelegateKey; label: string }) {
  const setDelegate = useStore((s) => s.setDelegate);
  // Sans adjoint, rien à confier : la case n'apparaît pas (Staff › Délégations dit à quoi il sert).
  if (!canDelegate(game)) return null;
  return (
    <label className="check delegate">
      <input type="checkbox" checked={delegated(game, task)} onChange={(e) => setDelegate(task, e.target.checked)} />
      {label}
    </label>
  );
}

/** « Pressing · Offensif » : ce que l'adjoint a réglé pour le prochain match, s'il s'occupe de la tactique. */
export function assistantBrief(game: Game): string | null {
  if (!delegated(game, 'tactic') || !nextUserMatch(game)) return null;
  const t = game.clubs[game.userClubId].tactic;
  return `${STYLE_LABEL[t.style]} · ${MENTALITY_LABEL[t.mentality]}`;
}
