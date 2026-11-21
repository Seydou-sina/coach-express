import { useState } from 'react';
import type { PlayerMap } from '../core/match';
import { levelAt, ovr, POS_LABEL, slotsOf } from '../core/ratings';
import type { FormationId, Player, Pos } from '../core/types';
import { shortName } from './bits';

interface Props {
  formation: FormationId;
  /** Les 11 joueurs sur le terrain, dans l'ordre des postes. */
  on: number[];
  bench: number[];
  pm: PlayerMap;
  /** Appelé quand le joueur a choisi deux joueurs à échanger. */
  onSwap: (a: number, b: number) => void;
  /** Énergie des joueurs pendant un match (0 à 100). */
  energy?: Record<number, number>;
  benchTitle?: string;
  /** Empêche de choisir un remplaçant (plus de changement possible). */
  benchLocked?: boolean;
  /** Pendant un match : joueurs expulsés et joueurs blessés encore sur le terrain. */
  sentOff?: number[];
  hurt?: number[];
  /** Joueurs hors de la feuille de match : affichés à la demande, sous les remplaçants. */
  reserve?: number[];
}

const ROWS: Pos[] = ['A', 'M', 'D', 'G'];

/** Terrain vu du dessus : on touche un joueur, puis un autre, pour les échanger. */
export function LineupBoard({ formation, on, bench, pm, onSwap, energy, benchTitle, benchLocked, sentOff, hurt, reserve }: Props) {
  const [sel, setSel] = useState<number | null>(null);
  const slots = slotsOf(formation);

  const choose = (id: number): void => {
    if (sel === null) return setSel(id);
    if (sel === id) return setSel(null);
    // Deux remplaçants, ou deux joueurs de la réserve : rien à échanger, on change simplement de sélection.
    const group = (x: number): string => (on.includes(x) ? 'on' : bench.includes(x) ? 'bench' : 'reserve');
    if (group(sel) === group(id) && group(id) !== 'on') return setSel(id);
    onSwap(sel, id);
    setSel(null);
  };

  const chip = (p: Player, slot: Pos | null) => {
    const level = Math.round(levelAt(p, slot ?? p.pos));
    const off = slot !== null && slot !== p.pos;
    const e = energy?.[p.id];
    const red = sentOff?.includes(p.id) ?? false;
    const hurtNow = hurt?.includes(p.id) ?? false;
    // Hors match : un blessé ou un suspendu ne peut pas être aligné.
    const absent = !energy && ((p.out ?? 0) > 0 ? `blessé ${p.out} m.` : (p.banned ?? 0) > 0 ? 'suspendu' : null);
    const locked = (slot === null && benchLocked && sel === null) || red || !!absent;
    return (
      <button
        key={p.id}
        type="button"
        className={`chip pos-${p.pos}${sel === p.id ? ' is-sel' : ''}${off ? ' is-off' : ''}${p.fire ? ' is-fire' : ''}${red || absent ? ' is-out' : ''}${hurtNow ? ' is-hurt' : ''}`}
        aria-pressed={sel === p.id}
        disabled={locked}
        onClick={() => choose(p.id)}
        title={off ? `${POS_LABEL[p.pos]} aligné hors de son poste` : POS_LABEL[p.pos]}
      >
        <span className="chip-lvl">{level}</span>
        <span className="chip-name">{shortName(p)}</span>
        <span className="chip-meta">
          {p.pos}
          {off ? ' · hors poste' : ''}
          {p.fire ? ' · en feu' : ''}
          {red ? ' · expulsé' : hurtNow ? ' · blessé' : absent ? ` · ${absent}` : ''}
        </span>
        {e !== undefined && (
          <span className="energy" role="img" aria-label={`Énergie ${Math.round(e)} %`}>
            <span style={{ width: `${e}%` }} className={e < 55 ? 'energy-low' : ''} />
          </span>
        )}
      </button>
    );
  };

  const sortPlayers = (ids: number[]): Player[] =>
    ids
      .map((id) => pm.get(id))
      .filter((p): p is Player => !!p)
      .sort((a, b) => ROWS.indexOf(b.pos) - ROWS.indexOf(a.pos) || ovr(b) - ovr(a));
  const benchPlayers = sortPlayers(bench);
  const reservePlayers = reserve ? sortPlayers(reserve) : [];

  return (
    <div className="board">
      <p className="hint" aria-live="polite">
        {sel === null
          ? 'Touche un joueur, puis un autre, pour les échanger.'
          : `${pm.get(sel) ? shortName(pm.get(sel)!) : ''} sélectionné : touche le joueur à échanger avec lui.`}
      </p>
      <div className="pitch">
        {ROWS.map((row) => (
          <div className="pitch-row" key={row}>
            {slots.map((s, i) => {
              if (s !== row) return null;
              const p = pm.get(on[i]);
              return p ? chip(p, s) : null;
            })}
          </div>
        ))}
      </div>
      <h3 className="bench-title">{benchTitle ?? 'Remplaçants'}</h3>
      <div className="bench">{benchPlayers.map((p) => chip(p, null))}</div>
      {reserve && (
        <details className="reserve">
          <summary>
            Réserve ({reservePlayers.length} joueur{reservePlayers.length > 1 ? 's' : ''}) : hors de la feuille de match
          </summary>
          {reservePlayers.length === 0 ? (
            <p className="muted small">Tous tes joueurs sont sur la feuille de match.</p>
          ) : (
            <div className="bench">{reservePlayers.map((p) => chip(p, null))}</div>
          )}
        </details>
      )}
    </div>
  );
}
