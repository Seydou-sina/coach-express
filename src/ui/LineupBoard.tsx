import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { rowsOf } from '../core/formations';
import { FRESH_LABEL, freshOf, freshState } from '../core/fresh';
import type { PlayerMap } from '../core/match';
import { secondSpotOf, SPOT_LABEL, spotFit, spotOf } from '../core/attributes';
import { levelAt, levelIn, ovr, POS_LABEL, slotsOf, spotsOf } from '../core/ratings';
import type { FormationId, Player, Pos } from '../core/types';
import { shortName } from './bits';
import { PlayerChip } from './ds';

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
  /** Pendant un match : les joueurs remplacés, qui ne peuvent plus revenir (montrés à part, pour ne pas les perdre de vue). */
  gone?: number[];
}

const ROWS: Pos[] = ['A', 'M', 'D', 'G'];

/** Distance (en pixels) à partir de laquelle un appui devient un glisser. */
const DRAG_START = 6;

/**
 * Terrain vu du dessus : on touche un joueur, puis un autre, pour les échanger. À la souris, on peut aussi glisser un joueur
 * sur un autre. Au doigt, le toucher-toucher reste la règle : la page doit pouvoir défiler.
 */
export function LineupBoard({ formation, on, bench, pm, onSwap, energy, benchTitle, benchLocked, sentOff, hurt, reserve, readOnly, gone }: Props) {
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ id: number; dx: number; dy: number; over: number | null } | null>(null);
  const start = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  /** Un glisser vient de se terminer : le clic qui suit ne doit pas sélectionner le joueur. */
  const justDragged = useRef(false);
  const slots = slotsOf(formation);
  const spots = spotsOf(formation);

  const group = (x: number): string => (on.includes(x) ? 'on' : bench.includes(x) ? 'bench' : gone?.includes(x) ? 'gone' : 'reserve');
  /** Deux remplaçants, ou deux joueurs de la réserve : rien à échanger. */
  const swappable = (a: number, b: number): boolean =>
    a !== b && group(a) !== 'gone' && group(b) !== 'gone' && !(group(a) === group(b) && group(a) !== 'on');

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

  /** `at` : sa place sur le terrain (son rang dans la formation), ou null sur le banc et en réserve. */
  const chip = (p: Player, slot: Pos | null, at: number | null = null) => {
    const level = Math.round(at !== null ? levelIn(p, formation, at) : levelAt(p, p.pos));
    const off = slot !== null && slot !== p.pos;
    // Sur sa ligne, mais pas à son poste précis (un défenseur central dans un couloir) : il y perd un peu.
    const place = at !== null ? spots[at] : null;
    const mine = spotOf(p);
    const astray = !off && place !== null && spotFit(p, place) < 1 && secondSpotOf(p) !== place;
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
    const out = gone?.includes(p.id) ?? false;
    const locked = (slot === null && benchLocked && sel === null) || red || !!absent || out;
    // La mention la plus importante : il ne peut pas jouer, il joue hors de son poste, ou il est fatigué.
    const note = out ? 'sorti' : red ? 'expulsé' : hurtNow ? 'blessé' : absent || (off ? 'hors poste' : astray ? `plutôt ${mine}` : worn && state ? FRESH_LABEL[state] : undefined);
    const noteTone = red || hurtNow || absent || off ? 'bad' : 'warn';
    return (
      <PlayerChip
        key={p.id}
        p={p}
        level={level}
        bar={red || absent ? undefined : bar}
        barTone={e !== undefined ? (e < 55 ? 'bad' : undefined) : worn ? 'bad' : state === 'entame' ? 'warn' : undefined}
        barLabel={`${e !== undefined ? 'Énergie' : 'Fraîcheur'} ${Math.round(bar)} %`}
        note={note}
        noteTone={noteTone}
        selected={sel === p.id}
        off={off}
        spot={place ?? mine}
        still={readOnly}
        className={`${red || absent ? 'is-out' : ''}${hurtNow ? ' is-hurt' : ''}${drag?.id === p.id ? ' is-drag' : ''}${drag?.over === p.id ? ' is-target' : ''}`}
        aria-pressed={sel === p.id}
        aria-disabled={readOnly || undefined}
        disabled={locked}
        data-pid={p.id}
        style={drag?.id === p.id ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
        onPointerDown={(ev) => grab(ev, p.id)}
        onClick={() => choose(p.id)}
        title={
          off
            ? `${POS_LABEL[p.pos]} aligné hors de son poste`
            : astray && place
            ? `${SPOT_LABEL[mine]} aligné comme ${SPOT_LABEL[place].toLowerCase()}`
            : SPOT_LABEL[place ?? mine]
        }
      />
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
          ? 'Ton adjoint compose l’équipe avant chaque match.'
          : sel === null
          ? 'Touche deux joueurs pour les échanger.'
          : `${pm.get(sel) ? shortName(pm.get(sel)!) : ''} : touche le joueur à échanger avec lui.`}
      </p>
      <div className="pitch">
        {/* Les rangées de la formation, de l'attaque vers le gardien : le terrain a la forme de l'équipe. */}
        {rowsOf(formation).map((row) => (
          <div className="pitch-row" key={row[0]}>
            {row.map((i) => {
              const p = pm.get(on[i]);
              return p ? chip(p, slots[i], i) : null;
            })}
          </div>
        ))}
      </div>
      <h3 className="bench-title">{benchTitle ?? 'Remplaçants'}</h3>
      <div className="bench">{benchPlayers.map((p) => chip(p, null))}</div>
      {gone && gone.length > 0 && (
        <>
          <h3 className="bench-title">Sortis · ne peuvent plus revenir</h3>
          <div className="bench bench-gone">{sortPlayers(gone).map((p) => chip(p, null))}</div>
        </>
      )}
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
