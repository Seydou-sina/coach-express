import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { formationName, gridOf, isFree, moveProblem, rowsOf, shapeNotes, type Cell } from '../core/formations';
import { FRESH_LABEL, freshOf, freshState } from '../core/fresh';
import type { PlayerMap } from '../core/match';
import { secondSpotOf, SPOT_LABEL, SPOT_LINE, spotFit, spotOf, type Spot } from '../core/attributes';
import { levelAt, levelIn, ovr, POS_LABEL, slotsOf, spotsOf } from '../core/ratings';
import type { FormationId, Player, Pos } from '../core/types';
import { shortName } from './bits';
import { Icon, PlayerChip, Tag } from './ds';
import { haptics } from './haptics';

interface Props {
  formation: FormationId;
  /** Les 11 joueurs sur le terrain, dans l'ordre des postes. */
  on: number[];
  bench: number[];
  pm: PlayerMap;
  /** Appelé quand le joueur a choisi deux joueurs à échanger. */
  onSwap: (a: number, b: number) => void;
  /**
   * Appelé quand un titulaire est posé sur une place libre : sa place dans la formation, le poste de la place libre, et
   * son rang parmi les joueurs de ce poste. Avec lui, le terrain montre toutes ses places, occupées ou non : l'entraîneur
   * décide du poste de chacun, et la formation prend la forme qu'il lui donne.
   */
  onMove?: (i: number, spot: Spot, rank: number) => void;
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

/** Distance (en pixels) à partir de laquelle un appui devient un glisser, à la souris. */
const DRAG_START = 6;
/** Au doigt : le temps d'appui qui soulève un joueur (millisecondes), et le déplacement qui dit qu'on fait défiler la page. */
const HOLD = 220;
const SLOP = 9;

/** Ce sur quoi on lâche un joueur : un autre joueur, ou une place libre du terrain (son poste, son rang, sa case). */
type Target = { pid: number } | { spot: Spot; rank: number; cell: string };
/** Le cadre d'un joueur à l'écran, au moment où on le prend. */
interface Box { left: number; top: number; width: number; height: number }
interface Drag { id: number; dx: number; dy: number; over: Target | null; box: Box }

/**
 * Terrain vu du dessus. On glisse un joueur sur un autre pour les échanger, ou sur une place libre pour changer son
 * poste ; on peut aussi toucher l'un, puis l'autre. À la souris, le glisser part tout de suite ; au doigt, un appui
 * de deux dixièmes de seconde soulève le joueur, pour que la page défile encore quand on la pousse.
 */
export function LineupBoard({ formation, on, bench, pm, onSwap, onMove, energy, benchTitle, benchLocked, sentOff, hurt, reserve, readOnly, gone }: Props) {
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** Pourquoi le dernier geste n'a rien donné (une ligne serait trop vide…), jusqu'au geste suivant. */
  const [why, setWhy] = useState<string | null>(null);
  const start = useRef<{ id: number; x: number; y: number; moved: boolean; box: Box } | null>(null);
  const touch = useRef<{ id: number; tid: number; x: number; y: number; timer: number; held: boolean; box: Box } | null>(null);
  /** Un glisser vient de se terminer : le clic qui suit ne doit pas sélectionner le joueur. */
  const justDragged = useRef(false);
  const slots = slotsOf(formation);
  const spots = spotsOf(formation);
  /** Le terrain montre ses places libres : l'entraîneur décide des postes. */
  const free = !!onMove && !readOnly;

  const group = (x: number): string => (on.includes(x) ? 'on' : bench.includes(x) ? 'bench' : gone?.includes(x) ? 'gone' : 'reserve');
  /** Deux remplaçants, ou deux joueurs de la réserve : rien à échanger. */
  const swappable = (a: number, b: number): boolean =>
    a !== b && group(a) !== 'gone' && group(b) !== 'gone' && !(group(a) === group(b) && group(a) !== 'on');

  /**
   * Ce qui empêche de poser ce joueur à ce poste (une phrase), '' s'il n'y a rien à lui dire (il y joue déjà, il n'est
   * pas sur le terrain), ou null si la place l'attend.
   */
  const blocked = (id: number | null, spot: Spot): string | null => {
    const i = id === null ? -1 : on.indexOf(id);
    if (i < 0 || spots[i] === spot) return '';
    if (i === 0) return 'Le gardien garde sa place';
    if (sentOff?.includes(id!)) return '';
    return moveProblem(formation, i, spot);
  };
  const accepts = (id: number, t: Target): boolean => ('pid' in t ? swappable(id, t.pid) : free && blocked(id, t.spot) === null);
  const drop = (id: number, t: Target): void => {
    setSel(null);
    setWhy(null);
    if ('pid' in t) onSwap(id, t.pid);
    else onMove?.(on.indexOf(id), t.spot, t.rank);
  };

  const choose = (id: number): void => {
    if (readOnly) return;
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    setWhy(null);
    if (sel === null) return setSel(id);
    if (sel === id) return setSel(null);
    if (!swappable(sel, id)) return setSel(id);
    onSwap(sel, id);
    setSel(null);
  };

  /** Une place libre touchée : le joueur choisi s'y pose, ou l'on dit pourquoi il ne le peut pas. */
  const put = (cell: Cell, key: string): void => {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    const no = blocked(sel, cell.spot);
    if (sel === null || no === '') return setWhy(sel === null || !on.includes(sel) ? 'Choisis d’abord un titulaire.' : null);
    if (no !== null) return setWhy(`${no}.`);
    drop(sel, { spot: cell.spot, rank: cell.rank, cell: key });
  };

  /** Le joueur (activable) ou la place libre sous le pointeur, en ignorant le joueur qu'on glisse. */
  const targetAt = (x: number, y: number): Target | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLButtonElement>('[data-pid],[data-slot]');
    if (!el || el.disabled) return null;
    if (el.dataset.pid) return { pid: Number(el.dataset.pid) };
    const [spot, rank] = el.dataset.slot!.split(':');
    return { spot: spot as Spot, rank: Number(rank), cell: el.dataset.cell! };
  };
  const overAt = (id: number, x: number, y: number): Target | null => {
    const t = targetAt(x, y);
    return t && accepts(id, t) ? t : null;
  };
  /** Le glisser est fini : le clic qui suit (tout de suite à la souris, un peu plus tard au doigt) ne choisit personne. */
  const settle = (ms: number): void => {
    justDragged.current = true;
    setDrag(null);
    setTimeout(() => (justDragged.current = false), ms);
  };

  // Le glisser se suit sur toute la fenêtre : le pointeur ou le doigt peut quitter le joueur.
  useEffect(() => {
    const move = (e: PointerEvent): void => {
      const st = start.current;
      if (!st) return;
      const dx = e.clientX - st.x;
      const dy = e.clientY - st.y;
      if (!st.moved && Math.hypot(dx, dy) < DRAG_START) return;
      st.moved = true;
      setDrag({ id: st.id, dx, dy, over: overAt(st.id, e.clientX, e.clientY), box: st.box });
    };
    const up = (e: PointerEvent): void => {
      const st = start.current;
      start.current = null;
      if (!st || !st.moved) return;
      settle(0);
      const over = overAt(st.id, e.clientX, e.clientY);
      if (over) drop(st.id, over);
    };
    const mine = (list: TouchList): Touch | undefined => Array.from(list).find((t) => t.identifier === touch.current?.tid);
    const touchMove = (e: TouchEvent): void => {
      const st = touch.current;
      const t = st && mine(e.touches);
      if (!st || !t) return;
      const dx = t.clientX - st.x;
      const dy = t.clientY - st.y;
      if (!st.held) {
        // Le doigt part avant que le joueur soit soulevé : c'est la page qu'on fait défiler.
        if (Math.hypot(dx, dy) > SLOP) {
          clearTimeout(st.timer);
          touch.current = null;
        }
        return;
      }
      // Le joueur est en main : la page ne défile plus sous lui.
      if (e.cancelable) e.preventDefault();
      setDrag({ id: st.id, dx, dy, over: overAt(st.id, t.clientX, t.clientY), box: st.box });
    };
    const touchEnd = (e: TouchEvent): void => {
      const st = touch.current;
      const t = st && mine(e.changedTouches);
      if (!st || !t) return;
      clearTimeout(st.timer);
      touch.current = null;
      if (!st.held) return;
      if (e.cancelable) e.preventDefault();
      settle(400);
      const over = e.type === 'touchend' ? overAt(st.id, t.clientX, t.clientY) : null;
      if (over) drop(st.id, over);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('touchmove', touchMove, { passive: false });
    window.addEventListener('touchend', touchEnd, { passive: false });
    window.addEventListener('touchcancel', touchEnd);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('touchmove', touchMove);
      window.removeEventListener('touchend', touchEnd);
      window.removeEventListener('touchcancel', touchEnd);
    };
  });
  // Le terrain disparaît pendant un appui : le joueur ne se soulève plus.
  useEffect(() => () => clearTimeout(touch.current?.timer), []);

  const boxOf = (el: HTMLElement): Box => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  };
  const grab = (e: ReactPointerEvent<HTMLButtonElement>, id: number): void => {
    // Au doigt, c'est l'appui prolongé qui soulève le joueur (voir `press`).
    if (readOnly || e.pointerType === 'touch' || e.button !== 0) return;
    start.current = { id, x: e.clientX, y: e.clientY, moved: false, box: boxOf(e.currentTarget) };
  };
  const press = (e: ReactTouchEvent<HTMLButtonElement>, id: number): void => {
    if (readOnly || e.touches.length !== 1 || e.currentTarget.disabled) return;
    clearTimeout(touch.current?.timer);
    const t = e.touches[0];
    const timer = window.setTimeout(() => {
      const st = touch.current;
      if (!st || st.id !== id) return;
      st.held = true;
      haptics.tick();
      setWhy(null);
      setDrag({ id, dx: 0, dy: 0, over: null, box: st.box });
    }, HOLD);
    touch.current = { id, tid: t.identifier, x: t.clientX, y: t.clientY, timer, held: false, box: boxOf(e.currentTarget) };
  };

  /** Le joueur en main ou choisi, s'il peut changer de poste : c'est pour lui que les places libres s'allument. */
  const mover = free ? (drag?.id ?? sel) : null;
  const moverPlayer = mover !== null && on.indexOf(mover) > 0 ? pm.get(mover) : undefined;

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
    // Sur le terrain à cinq colonnes, la place manque : une flèche vers son poste dit la même chose en moins de lettres.
    const tight = free && at !== null;
    const away = off ? (tight ? `→ ${mine}` : 'hors poste') : astray ? (tight ? `→ ${mine}` : `plutôt ${mine}`) : null;
    const note = out ? 'sorti' : red ? 'expulsé' : hurtNow ? 'blessé' : absent || away || (worn && state ? FRESH_LABEL[state] : undefined);
    const noteTone = red || hurtNow || absent || off ? 'bad' : 'warn';
    const target = drag?.over && 'pid' in drag.over && drag.over.pid === p.id;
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
        name={tight ? p.last : undefined}
        still={readOnly}
        className={`${red || absent ? 'is-out' : ''}${hurtNow ? ' is-hurt' : ''}${drag?.id === p.id ? ' is-drag' : ''}${target ? ' is-target' : ''}`}
        aria-pressed={sel === p.id}
        aria-disabled={readOnly || undefined}
        disabled={locked}
        data-pid={p.id}
        onPointerDown={(ev) => grab(ev, p.id)}
        onTouchStart={(ev) => press(ev, p.id)}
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

  /** Une place libre du terrain : son poste, et ce que le joueur en main y vaudrait. */
  const slot = (cell: Cell, key: string) => {
    const no = blocked(mover, cell.spot);
    const open = moverPlayer !== undefined && no === null;
    const shut = moverPlayer !== undefined && !!no;
    const target = drag?.over && 'cell' in drag.over && drag.over.cell === key;
    return (
      <button
        key={key}
        type="button"
        className={`slot${open ? ' is-open' : ''}${shut ? ' is-shut' : ''}${target ? ' is-target' : ''}`}
        data-slot={`${cell.spot}:${cell.rank}`}
        data-cell={key}
        aria-label={`Place libre : ${SPOT_LABEL[cell.spot].toLowerCase()}${shut ? ` (${no})` : ''}`}
        title={shut ? `${no}` : SPOT_LABEL[cell.spot]}
        onClick={() => put(cell, key)}
      >
        <b>{cell.spot}</b>
        {open && <span className="slot-lvl">{Math.round(levelAt(moverPlayer, SPOT_LINE[cell.spot], cell.spot))}</span>}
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
  const starter = (i: number) => {
    const p = pm.get(on[i]);
    return p ? chip(p, slots[i], i) : free ? <span key={`vide-${i}`} /> : null;
  };
  const selected = sel !== null ? pm.get(sel) : undefined;
  // Le joueur en main : son double flotte au-dessus de tout l'écran (le terrain coupe ce qui dépasse de son cadre).
  const dragged = drag ? pm.get(drag.id) : undefined;
  const draggedAt = drag ? on.indexOf(drag.id) : -1;
  // L'avis de l'adjoint sur la forme de l'équipe : un couloir vide, trop peu de milieux, des joueurs loin de leur poste.
  const astrayCount = on.filter((id, i) => {
    const p = pm.get(id);
    return !!p && i > 0 && (slots[i] !== p.pos || (spotFit(p, spots[i]) < 1 && secondSpotOf(p) !== spots[i]));
  }).length;
  const notes = free ? [...shapeNotes(formation), ...(astrayCount >= 3 ? [`${astrayCount} joueurs loin de leur poste`] : [])] : [];

  return (
    // Un appui prolongé soulève un joueur : il ne doit pas ouvrir le menu du navigateur.
    <div className={`board${readOnly ? ' is-readonly' : ''}${drag ? ' is-dragging' : ''}`} onContextMenu={(e) => (touch.current || drag) && e.preventDefault()}>
      <div className="board-top">
        <p className={why ? 'hint is-why' : 'hint'} aria-live="polite">
          {readOnly
            ? 'Ton adjoint compose l’équipe avant chaque match.'
            : why
            ? why
            : !selected
            ? free
              ? 'Glisse un joueur où tu veux.'
              : 'Touche deux joueurs pour les échanger.'
            : `${shortName(selected)} : touche ${moverPlayer ? 'sa nouvelle place' : 'un autre joueur'}.`}
        </p>
        {free && (
          <span className="board-shape" title="La formation que dessinent tes joueurs">
            <b>{formationName(formation)}</b>
            {isFree(formation) && ' sur mesure'}
          </span>
        )}
      </div>
      {notes.length > 0 && (
        <p className="board-notes" role="status">
          <Icon name="users" />
          <span className="sr-only">L’avis de l’adjoint :</span>
          {notes.map((n) => (
            <Tag key={n} tone="warn">
              {n}
            </Tag>
          ))}
        </p>
      )}
      {free ? (
        <div className="pitch pitch-free">
          {/* Les cinq bandes du terrain, de l'attaque vers la défense, puis le gardien : chaque place attend un joueur. */}
          {[...gridOf(formation)].reverse().map((band, r) => (
            <div className={band.some((c) => c && c.place !== null) ? 'pitch-band' : 'pitch-band is-bare'} key={r}>
              {band.map((cell, c) => (cell === null ? <span key={c} /> : cell.place !== null ? starter(cell.place) : slot(cell, `${r}-${c}`)))}
            </div>
          ))}
          <div className="pitch-row">{starter(0)}</div>
        </div>
      ) : (
        <div className="pitch">
          {/* Les rangées de la formation, de l'attaque vers le gardien : le terrain a la forme de l'équipe. */}
          {rowsOf(formation).map((row) => (
            <div className="pitch-row" key={row[0]}>
              {row.map((i) => starter(i))}
            </div>
          ))}
        </div>
      )}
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
      {drag &&
        dragged &&
        createPortal(
          <div className="drag-ghost" style={{ left: drag.box.left + drag.dx, top: drag.box.top + drag.dy, width: drag.box.width, height: drag.box.height }} aria-hidden="true">
            <PlayerChip
              p={dragged}
              level={Math.round(draggedAt >= 0 ? levelIn(dragged, formation, draggedAt) : levelAt(dragged, dragged.pos))}
              spot={draggedAt >= 0 ? spots[draggedAt] : spotOf(dragged)}
              name={free && draggedAt >= 0 ? dragged.last : undefined}
              tabIndex={-1}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
