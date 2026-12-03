// Ce que l'on confie à l'adjoint : la carte complète (Gestion › Entraînement), et l'interrupteur placé près de chaque réglage.

import { Info } from './ds';
import { canDelegate, DELEGATE_HELP, DELEGATE_KEYS, DELEGATE_LABEL, delegated } from '../core/assistant';
import { nextUserMatch } from '../core/league';
import { MENTALITY_LABEL, STYLE_LABEL } from '../core/ratings';
import type { DelegateKey, Game } from '../core/types';
import { useStore } from '../store';

/** Une case à cocher pour confier une tâche à l'adjoint, là où on la règle d'habitude. Sans adjoint : un mot pour dire comment faire. */
export function DelegateToggle({ game, task, label }: { game: Game; task: DelegateKey; label: string }) {
  const setDelegate = useStore((s) => s.setDelegate);
  // Sans adjoint, rien à confier : la case n'apparaît pas (Gestion › Entraînement dit à quoi il sert).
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

/** Gestion › Entraînement : tout ce que l'adjoint peut prendre en charge. */
export function DelegateCard({ game }: { game: Game }) {
  const setDelegate = useStore((s) => s.setDelegate);
  const can = canDelegate(game);
  const uf = nextUserMatch(game);
  const opp = uf ? game.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home] : null;
  const brief = assistantBrief(game);
  return (
    <section className="card">
      <h2>Déléguer à l'adjoint</h2>
      {!can ? (
        <p className="muted">
          Recrute un entraîneur adjoint : tu pourras lui confier la tactique d'avant-match, la composition d'équipe et les changements pendant
          le match.
        </p>
      ) : (
        <>
          <ul className="delegate-list">
            {DELEGATE_KEYS.map((k) => (
              <li key={k}>
                <label className="check">
                  <input type="checkbox" checked={delegated(game, k)} onChange={(e) => setDelegate(k, e.target.checked)} />
                  {DELEGATE_LABEL[k]}
                </label>
              </li>
            ))}
          </ul>
          <Info label="Ce que fait l'adjoint">
            {DELEGATE_KEYS.map((k) => (
              <p key={k}>
                <strong>{DELEGATE_LABEL[k]}</strong> : {DELEGATE_HELP[k]}
              </p>
            ))}
            <p>Tu reprends la main quand tu veux, en décochant.</p>
          </Info>
          {brief && opp && (
            <p className="small">
              Son plan contre <strong>{opp.name}</strong> : {brief}. Le détail est dans Équipe › Consignes.
            </p>
          )}
        </>
      )}
    </section>
  );
}
