// La carrière de l'entraîneur : sa réputation (Palmarès), et l'équipe nationale (fin de saison).

import { useEffect, useRef, useState } from 'react';
import {
  autoNationalSquad, lineupLevel, NATION_ROUNDS, NATIONAL_REP, NATIONAL_SIZE, nationalOffer, nationalPool, nationalSquad, picksRefusal,
  reputation, reputationWord,
} from '../core/coach';
import { ovr, POS_LABEL, slotsOf } from '../core/ratings';
import type { Game, Player, Pos } from '../core/types';
import { useStore } from '../store';

export function CareerCard({ game }: { game: Game }) {
  const r = reputation(game);
  const nat = game.national;
  return (
    <section className="card">
      <h2>Ta carrière</h2>
      <div className="trust-bar" role="img" aria-label={`Réputation : ${r} sur 100`}>
        <span className="trust-fill rep-fill" style={{ width: `${r}%` }} />
      </div>
      <p>
        Réputation <strong>{r}/100</strong> · entraîneur {reputationWord(r)}
      </p>
      <p className="muted small">
        {nat
          ? `Sélectionneur de l'équipe de France depuis la saison ${nat.since}${nat.wins.length ? ` · ${nat.wins.length} Coupe${nat.wins.length > 1 ? 's' : ''} des nations` : ''}.`
          : r >= NATIONAL_REP
            ? 'La fédération te proposera la sélection nationale en fin de saison.'
            : `À ${NATIONAL_REP}, la fédération te proposera la sélection nationale.`}
      </p>
      <details className="more">
        <summary>Ce qui construit la réputation</summary>
        <p>
          Les titres (Division 1 : +20, Division 4 : +5), les montées (+6), les Coupes (+8), la Coupe d'Europe (+15) et la Coupe des nations
          (+12) ; une descente (−8) et un licenciement (−10) la font baisser. Une belle réputation attire les grands clubs et fait baisser
          les demandes de salaire.
        </p>
      </details>
    </section>
  );
}

/** Fin de saison : la proposition de la fédération, puis la Coupe des nations. */
export function NationsCard({ game }: { game: Game }) {
  const accept = useStore((s) => s.acceptNational);
  const play = useStore((s) => s.playNations);
  const openSheet = useStore((s) => s.openSheet);
  const [picking, setPicking] = useState(false);
  const nat = game.national;
  if (!nat && !nationalOffer(game)) return null;
  if (!nat) {
    return (
      <section className="card offer">
        <p className="kicker">La fédération t'appelle</p>
        <h2>Deviens sélectionneur de l'équipe de France</h2>
        <p className="muted small">
          Ta réputation ({reputation(game)}/100) a convaincu la fédération. Tu gardes ton club ; à chaque fin de saison, tu mènes la France à la
          Coupe des nations.
        </p>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={accept}>
            Accepter la sélection
          </button>
        </div>
      </section>
    );
  }
  const squad = nationalSquad(game);
  const last = nat.last?.season === game.season ? nat.last : null;
  const formation = game.clubs[game.userClubId].tactic.formation;
  return (
    <section className="card euro">
      <h2>Coupe des nations</h2>
      {!last ? (
        <>
          <p className="muted small">
            {nat.picks ? 'Ta sélection' : 'La sélection automatique de la fédération (les 18 meilleurs, sans regarder les postes)'} : onze de
            départ de niveau <strong>{lineupLevel(squad, formation)}</strong> en {formation}. Elle joue avec la tactique de ton club, à
            élimination directe : quarts, demies, finale.
          </p>
          <p className="small selection">
            {squad.slice(0, 11).map((p, i) => (
              <span key={p.id}>
                {i > 0 ? ', ' : ''}
                <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                  {p.last}
                </button>
              </span>
            ))}
            …
          </p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setPicking(true)}>
              Choisir ma sélection
            </button>
            <button type="button" className="btn btn-primary" onClick={play}>
              Jouer la Coupe des nations
            </button>
          </div>
          {picking && <SelectionDialog game={game} onClose={() => setPicking(false)} />}
        </>
      ) : (
        <>
          <p className="hype-line">{last.champion ? 'La France est championne !' : `Éliminée en ${NATION_ROUNDS[last.games.length - 1].toLowerCase()}.`}</p>
          <ul className="results">
            {last.games.map((m, i) => (
              <li key={i} className={m.hg > m.ag || (m.pens && m.pens[0] > m.pens[1]) ? 'is-me' : ''}>
                <span className="res-home">{NATION_ROUNDS[i]} · France</span>
                <span className="res-score">
                  {m.hg} – {m.ag}
                  {m.aet ? ' a.p.' : ''}
                  {m.pens ? ` (t.a.b. ${m.pens[0]}-${m.pens[1]})` : ''}
                </span>
                <span className="res-away">{m.opp}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

const POSITIONS: Pos[] = ['G', 'D', 'M', 'A'];
const PLURAL: Record<Pos, string> = { G: 'Gardiens', D: 'Défenseurs', M: 'Milieux', A: 'Attaquants' };

/** Le sélectionneur choisit ses 18 joueurs parmi les meilleurs de chaque poste. */
function SelectionDialog({ game, onClose }: { game: Game; onClose: () => void }) {
  const pick = useStore((s) => s.pickNational);
  const openSheet = useStore((s) => s.openSheet);
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<number[]>(() => nationalSquad(game).map((p) => p.id));
  const [filter, setFilter] = useState<'tous' | Pos>('tous');

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const formation = game.clubs[game.userClubId].tactic.formation;
  const pool = nationalPool(game);
  const byId = new Map(pool.map((p) => [p.id, p]));
  const chosen = draft.map((id) => byId.get(id)).filter((p): p is Player => !!p);
  const chosenSet = new Set(draft);
  const need = (pos: Pos): number => slotsOf(formation).filter((x) => x === pos).length;
  const count = (pos: Pos): number => chosen.filter((p) => p.pos === pos).length;
  const refusal = picksRefusal(game, draft);
  const level = chosen.length ? lineupLevel(chosen, formation) : 0;
  const autoLevel = lineupLevel(autoNationalSquad(game), formation);
  const shown = pool
    .filter((p) => filter === 'tous' || p.pos === filter)
    .sort((a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || ovr(b) - ovr(a));
  const toggle = (p: Player): void =>
    setDraft((d) => (d.includes(p.id) ? d.filter((id) => id !== p.id) : d.length < NATIONAL_SIZE ? [...d, p.id] : d));

  return (
    <dialog ref={ref} className="sheet picker" onClose={onClose} aria-labelledby="picker-title">
      <div className="sheet-body">
        <div className="card-head">
          <h2 id="picker-title">Ta sélection</h2>
          <button type="button" className="btn btn-small" onClick={onClose}>
            Fermer
          </button>
        </div>
        <p className="small">
          <strong>
            {draft.length}/{NATIONAL_SIZE}
          </strong>{' '}
          joueurs ·{' '}
          {POSITIONS.map((pos, i) => (
            <span key={pos} className={count(pos) < need(pos) + (pos === 'G' ? 1 : 0) ? 'money-bad' : undefined}>
              {i > 0 ? ' · ' : ''}
              {PLURAL[pos]} {count(pos)}
              {pos === 'G' ? '' : ` (${need(pos)} titulaires en ${formation})`}
            </span>
          ))}
        </p>
        <p className="small">
          Onze de départ : niveau <strong>{level}</strong>
          <span className="muted"> · sélection automatique : {autoLevel}</span>
        </p>
        <div className="tabs" role="group" aria-label="Poste">
          {(['tous', ...POSITIONS] as const).map((f) => (
            <button key={f} type="button" className={f === filter ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={f === filter} onClick={() => setFilter(f)}>
              {f === 'tous' ? 'Tous' : PLURAL[f]}
            </button>
          ))}
        </div>
        <ul className="picker-list">
          {shown.map((p) => {
            const on = chosenSet.has(p.id);
            const club = game.clubs[p.clubId];
            return (
              <li key={p.id} className={on ? 'pick-row is-on' : 'pick-row'}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && draft.length >= NATIONAL_SIZE}
                  onChange={() => toggle(p)}
                  aria-label={`Sélectionner ${p.first} ${p.last}`}
                />
                <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                  {p.first[0]}. {p.last}
                </button>
                <span className="muted small" title={POS_LABEL[p.pos]}>
                  {p.pos} · {p.age} ans
                </span>
                <span className={club.id === game.userClubId ? 'pick-club is-mine' : 'pick-club muted small'}>{club.short}</span>
                <strong className="pick-level">{ovr(p)}</strong>
              </li>
            );
          })}
        </ul>
        <p className={refusal ? 'small money-bad' : 'small'}>
          {refusal ?? 'Sélection prête. Tes joueurs sélectionnés reviendront fiers de la Coupe des nations (moral en hausse).'}
        </p>
        <div className="actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!!refusal}
            onClick={() => {
              pick(draft);
              onClose();
            }}
          >
            Valider ma sélection
          </button>
          <button type="button" className="btn" onClick={() => setDraft(autoNationalSquad(game).map((p) => p.id))}>
            Sélection automatique
          </button>
        </div>
      </div>
    </dialog>
  );
}
