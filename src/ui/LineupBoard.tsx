import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { FRESH_LABEL, freshOf, freshState } from '../core/fresh';
import type { PlayerMap } from '../core/match';
import { levelAt, ovr, POS_LABEL, slotsOf } from '../core/ratings';
import type { FormationId, Player, Pos } from '../core/types';
import { shortName } from './bits';
import { FormMark } from './formMark';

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
  /** L'adjoint compose l'équipe : on regarde, on n'échange pas. */
  readOnly?: boolean;
}

const ROWS: Pos[] = ['A', 'M', 'D', 'G'];

/** Distance (en pixels) à partir de laquelle un appui devient un glisser. */
const DRAG_START = 6;

/**
 * Terrain vu du dessus : on touche un joueur, puis un autre, pour les échanger. À la souris, on peut aussi glisser un joueur
 * sur un autre. Au doigt, le toucher-toucher reste la règle : la page doit pouvoir défiler.
 */
export function LineupBoard({ formation, on, bench, pm, onSwap, energy, benchTitle, benchLocked, sentOff, hurt, reserve, readOnly }: Props) {
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ id: number; dx: number; dy: number; over: number | null } | null>(null);
  const start = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  /** Un glisser vient de se terminer : le clic qui suit ne doit pas sélectionner le joueur. */
  const justDragged = useRef(false);
  const slots = slotsOf(formation);

  const group = (x: number): string => (on.includes(x) ? 'on' : bench.includes(x) ? 'bench' : 'reserve');
  /** Deux remplaçants, ou deux joueurs de la réserve : rien à échanger. */
  const swappable = (a: number, b: number): boolean => a !== b && !(group(a) === group(b) && group(a) !== 'on');

  const choose = (id: number): void => {
    if (readOnly) return;
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    if (sel === null) return setSel(id);
    if (sel === id) return setSel(null);
    if (!swappable(sel, id)) return setSel(id);
    onSwap(sel, id);
    setSel(null);
  };

  /** Le joueur (activable) sous le pointeur, en ignorant celui qu'on glisse. */
  const targetAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLButtonElement>('[data-pid]');
    if (!el || el.disabled) return null;
    return Number(el.dataset.pid);
  };

  // Le glisser se suit sur toute la fenêtre : le pointeur peut quitter le joueur.
  useEffect(() => {
    const move = (e: PointerEvent): void => {
      const st = start.current;
      if (!st) return;
      const dx = e.clientX - st.x;
      const dy = e.clientY - st.y;
      if (!st.moved && Math.hypot(dx, dy) < DRAG_START) return;
      st.moved = true;
      const over = targetAt(e.clientX, e.clientY);
      setDrag({ id: st.id, dx, dy, over: over !== null && swappable(st.id, over) ? over : null });
    };
    const up = (e: PointerEvent): void => {
      const st = start.current;
      start.current = null;
      if (!st || !st.moved) return;
      justDragged.current = true;
      setDrag(null);
      const over = targetAt(e.clientX, e.clientY);
      if (over !== null && swappable(st.id, over)) {
        setSel(null);
        onSwap(st.id, over);
      }
      // Le clic qui suit un glisser arrive tout de suite ; s'il n'arrive pas (relâché hors d'un joueur), on oublie.
      setTimeout(() => (justDragged.current = false), 0);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  });

  const grab = (e: ReactPointerEvent<HTMLButtonElement>, id: number): void => {
    // Au doigt, pas de glisser : le toucher-toucher suffit, et la page reste libre de défiler.
    if (readOnly || e.pointerType === 'touch' || e.button !== 0) return;
    start.current = { id, x: e.clientX, y: e.clientY, moved: false };
  };

  const chip = (p: Player, slot: Pos | null) => {
    const level = Math.round(levelAt(p, slot ?? p.pos));
    const off = slot !== null && slot !== p.pos;
    const e = energy?.[p.id];
    // Hors du terrain (composition, banc) : la barre montre la fraîcheur du joueur, son énergie s'il entrait en jeu.
    const fresh = freshOf(p);
    const state = e === undefined ? freshState(fresh) : null;
    const worn = state === 'fatigue' || state === 'epuise';
    const bar = e ?? fresh;
    const red = sentOff?.includes(p.id) ?? false;
    const hurtNow = hurt?.includes(p.id) ?? false;
    // Hors match : un blessé ou un suspendu ne peut pas être aligné.
    const absent = !energy && ((p.out ?? 0) > 0 ? `blessé ${p.out} m.` : (p.banned ?? 0) > 0 ? 'suspendu' : null);
    const locked = (slot === null && benchLocked && sel === null) || red || !!absent;
    return (
      <button
        key={p.id}
        type="button"
        className={`chip pos-${p.pos}${sel === p.id ? ' is-sel' : ''}${off ? ' is-off' : ''}${p.fire ? ' is-fire' : ''}${red || absent ? ' is-out' : ''}${hurtNow ? ' is-hurt' : ''}${drag?.id === p.id ? ' is-drag' : ''}${drag?.over === p.id ? ' is-target' : ''}`}
        aria-pressed={sel === p.id}
        aria-disabled={readOnly || undefined}
        disabled={locked}
        data-pid={p.id}
        style={drag?.id === p.id ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
        onPointerDown={(e) => grab(e, p.id)}
        onClick={() => choose(p.id)}
        title={off ? `${POS_LABEL[p.pos]} aligné hors de son poste` : POS_LABEL[p.pos]}
      >
        <span className="chip-lvl">
          {level}
          <FormMark p={p} />
        </span>
        <span className="chip-name">{shortName(p)}</span>
        <span className="chip-meta">
          {p.pos}
          {off ? ' · hors poste' : ''}
          {p.fire ? ' · en feu' : ''}
          {red ? ' · expulsé' : hurtNow ? ' · blessé' : absent ? ` · ${absent}` : worn && state ? ` · ${FRESH_LABEL[state]}` : ''}
        </span>
        {!red && !absent && (
          <span className="energy" role="img" aria-label={`${e !== undefined ? 'Énergie' : 'Fraîcheur'} ${Math.round(bar)} %`}>
            <span style={{ width: `${bar}%` }} className={e !== undefined ? (e < 55 ? 'energy-low' : '') : worn ? 'energy-low' : state === 'entame' ? 'energy-mid' : ''} />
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
    <div className={readOnly ? 'board is-readonly' : 'board'}>
      <p className="hint" aria-live="polite">
        {readOnly
          ? 'Ton adjoint compose l’équipe avant chaque match : le meilleur onze disponible et le meilleur banc.'
          : sel === null
          ? 'Touche un joueur, puis un autre, pour les échanger (ou glisse-le sur l’autre à la souris).'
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
