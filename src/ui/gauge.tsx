// La jauge de progression d'un joueur du club, et le réglage de l'intensité de l'entraînement.

import { GAUGE, nextPointIn, STREAK_FULL, stuck, YOUNG, youthBoost } from '../core/progress';
import type { Game, Player } from '../core/types';

const matches = (n: number): string => `${n} match${n > 1 ? 's' : ''}`;

/** Ce que dit la jauge, en une phrase : le prochain point, ou pourquoi le joueur ne progresse plus. */
export function gaugeText(game: Game, p: Player): string {
  const why = stuck(p);
  if (why === 'age') return 'À plus de 28 ans, il ne progresse plus.';
  if (why === 'pot') return 'Il a atteint son potentiel.';
  const n = nextPointIn(game, p);
  return n === null ? 'Progression très lente.' : n === 1 ? 'Prochain point au prochain match, s’il le joue.' : `Prochain point dans environ ${matches(n)}, s’il les joue.`;
}

/** La barre seule (pour un tableau) : remplie selon la jauge, grisée si le joueur ne progresse plus. */
export function GaugeBar({ game, p }: { game: Game; p: Player }) {
  const done = stuck(p) !== null;
  const value = Math.round(p.prog ?? 0);
  return (
    <span className={done ? 'gauge is-done' : 'gauge'} role="img" aria-label={done ? gaugeText(game, p) : `Jauge de progression : ${value} sur ${GAUGE}. ${gaugeText(game, p)}`} title={gaugeText(game, p)}>
      <span style={{ width: `${done ? 0 : Math.max(3, Math.min(100, value))}%` }} />
    </span>
  );
}

/** La jauge commentée (fiche du joueur, plan de progression) : la barre, le prochain point, et l'élan d'un jeune qui joue. */
export function ProgressGauge({ game, p }: { game: Game; p: Player }) {
  const streak = p.streak ?? 0;
  const young = p.age <= YOUNG && stuck(p) === null && youthBoost(p, STREAK_FULL) > 1;
  const elan = Math.round((youthBoost(p, Math.max(1, streak)) - 1) * 100);
  return (
    <div className="gauge-block">
      <p className="gauge-head">
        <strong>Progression</strong>
        {stuck(p) === null && <span className="muted small">{Math.round(p.prog ?? 0)} / {GAUGE}</span>}
      </p>
      <GaugeBar game={game} p={p} />
      <p className="muted small">{gaugeText(game, p)}</p>
      {young && (
        <p className="small">
          {streak >= 2 ? (
            <span className="money-good">
              {streak >= STREAK_FULL ? `En plein élan : ${matches(streak)} d’affilée` : `${matches(streak)} d’affilée`}, ses matchs comptent +{elan} %.
            </span>
          ) : (
            <span className="muted">
              Jeune à potentiel : chaque match joué d’affilée le fait progresser plus vite (jusqu’à +{Math.round((youthBoost(p, STREAK_FULL) - 1) * 100)} % au {STREAK_FULL}e).
            </span>
          )}
        </p>
      )}
    </div>
  );
}

