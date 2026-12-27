// La carrière de l'entraîneur : sa réputation (Palmarès), et l'équipe nationale (fin de saison).

import { openDialog } from './dialog';
import { useEffect, useRef, useState } from 'react';
import {
  autoNationalSquad, coachOf, lineupLevel, NATION_ROUND_ONE, NATION_ROUNDS, NATIONAL_REP, NATIONAL_SIZE, nationalOffers, nationalPool, nationalSquad,
  nationalTeamName, nationOf, nationsFixture, nationsRunning, ofNation, picksRefusal, reputation, reputationWord, theNation, type Nation,
} from '../core/coach';
import { formationName, ovr, POS_LABEL, slotsOf, POS_ORDER } from '../core/ratings';
import type { Game, NationsGame, Player, Pos } from '../core/types';
import { useStore } from '../store';
import { Head, Info, Note, Ring } from './ds';

export function CareerCard({ game }: { game: Game }) {
  const r = reputation(game);
  const nat = game.national;
  return (
    <section className="card ds-section">
      <Head title="Ta carrière" />
      <div className="fans-head">
        <Ring value={r} size={64} tone="accent" label={`Réputation : ${r} sur 100, entraîneur ${reputationWord(r)}`} />
        <div>
          <strong className="board-mood">entraîneur {reputationWord(r)}</strong>
          <span className="career-rep">réputation {r}/100</span>
        </div>
      </div>
      <Note icon={nat ? 'star' : 'target'} tone={nat ? 'good' : undefined}>
        {nat
          ? `Sélectionneur ${coachOf(nationOf(game))} depuis la saison ${nat.since}${nat.wins.length ? ` · ${nat.wins.length} Coupe${nat.wins.length > 1 ? 's' : ''} des nations` : ''}.`
          : r >= NATIONAL_REP
            ? 'Des fédérations te proposeront leur sélection en fin de saison.'
            : `À ${NATIONAL_REP} de réputation, des fédérations te proposeront leur sélection.`}
      </Note>
      <Info label="Ce qui construit la réputation">
        <p>
          Les titres (Division 1 : +20, Division 4 : +5), les montées (+6), les Coupes (+8), la Coupe d'Europe (+15) et la Coupe des nations (+12) ; une
          descente (−8) et un licenciement (−10) la font baisser. Une belle réputation attire les grands clubs et fait baisser les demandes de salaire.
        </p>
      </Info>
    </section>
  );
}

/** Fin de saison : la proposition de la fédération, puis la Coupe des nations. */
export function NationsCard({ game }: { game: Game }) {
  const accept = useStore((s) => s.acceptNational);
  const play = useStore((s) => s.playNations);
  const go = useStore((s) => s.go);
  const openSheet = useStore((s) => s.openSheet);
  const [picking, setPicking] = useState(false);
  const nat = game.national;
  const offers = nationalOffers(game);
  if (!nat && offers.length === 0) return null;
  if (!nat) {
    return (
      <section className="card offer">
        <p className="kicker">Des fédérations t'appellent</p>
        <h2>Deviens sélectionneur</h2>
        <p className="muted small">
          Ta réputation ({reputation(game)}/100) a convaincu {offers.length > 1 ? 'deux fédérations' : 'une fédération'}. Tu gardes ton club ; à
          chaque fin de saison, tu mènes ta sélection à la Coupe des nations. Une autre fédération pourra t'appeler plus tard.
        </p>
        <NationOffers offers={offers} accept={accept} />
      </section>
    );
  }
  const nation = nationOf(game);
  const squad = nationalSquad(game);
  const last = nat.last?.season === game.season ? nat.last : null;
  const formation = game.clubs[game.userClubId].tactic.formation;
  // Le prochain match à jouer, et les tours déjà passés si la compétition est commencée.
  const next = nationsFixture(game);
  const played = nationsRunning(game) ? nat.run!.games : [];
  const nextRound = next ? NATION_ROUND_ONE[next.round] : '';
  return (
    <section className="card euro">
      <h2>Coupe des nations · {nation.name}</h2>
      {!last && offers.length > 0 && (
        <div className="nation-switch">
          <p className="small">
            {capitalize(ofNationPhrase(offers[0]))} voudrait te confier sa sélection. Tu garderais tes trophées, mais pas ta sélection actuelle.
          </p>
          <NationOffers offers={offers} accept={accept} verb="Changer pour" />
        </div>
      )}
      {!last && played.length > 0 && next ? (
        <>
          <p className="hype-line">
            {capitalize(theNation(nation))} est en {NATION_ROUNDS[next.round].toLowerCase()} : {nextRound} se joue contre <strong>{next.opp}</strong>.
          </p>
          <NationsResults nation={nation} games={played} />
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => go('nations')}>
              Jouer {nextRound}
            </button>
            <button type="button" className="btn" onClick={play}>
              Simuler la suite
            </button>
          </div>
        </>
      ) : !last ? (
        <>
          <p className="muted small">
            {nat.picks ? 'Ta sélection' : 'La sélection proposée par la fédération (selon le niveau, la forme de la saison et ta formation)'} : onze de
            départ de niveau <strong>{lineupLevel(squad, formation)}</strong> en {formationName(formation)}. Elle joue avec la tactique de ton club, à
            élimination directe : quarts, demies, finale. Tu diriges chaque match depuis le banc, ou tu laisses simuler.
          </p>
          {next && (
            <p className="small">
              Tirage au sort : {nextRound} contre <strong>{next.opp}</strong>.
            </p>
          )}
          <p className="small selection">
            {squad.slice(0, 11).map((p, i) => (
              <span key={p.id}>
                {i > 0 ? ', ' : ''}
                {game.players.some((x) => x.id === p.id) ? (
                  <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                    {p.last}
                  </button>
                ) : (
                  p.last
                )}
              </span>
            ))}
            …
          </p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setPicking(true)}>
              Choisir ma sélection
            </button>
            <button type="button" className="btn btn-primary" onClick={() => go('nations')}>
              Jouer {nextRound || 'la Coupe des nations'}
            </button>
            <button type="button" className="btn btn-quiet" onClick={play}>
              Simuler toute la Coupe
            </button>
          </div>
          {picking && <SelectionDialog game={game} onClose={() => setPicking(false)} />}
        </>
      ) : (
        <>
          <p className="hype-line">
            {last.champion
              ? `${capitalize(theNation(nation))} remporte la Coupe des nations !`
              : `${capitalize(theNation(nation))} s'arrête en ${NATION_ROUNDS[last.games.length - 1].toLowerCase()}.`}
          </p>
          <NationsResults nation={nation} games={last.games} />
        </>
      )}
    </section>
  );
}

/** Les matchs de la sélection dans la Coupe des nations de la saison, tour après tour. */
function NationsResults({ nation, games }: { nation: Nation; games: NationsGame[] }) {
  return (
    <ul className="results">
      {games.map((m, i) => (
        <li key={i} className={m.hg > m.ag || (m.pens && m.pens[0] > m.pens[1]) ? 'is-me' : ''}>
          <span className="res-home">
            {NATION_ROUNDS[i]} · {nation.name}
          </span>
          <span className="res-score">
            {m.hg} – {m.ag}
            {m.aet ? ' a.p.' : ''}
            {m.pens ? ` (t.a.b. ${m.pens[0]}-${m.pens[1]})` : ''}
          </span>
          <span className="res-away">{m.opp}</span>
        </li>
      ))}
    </ul>
  );
}

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** « la fédération du Brésil » */
const ofNationPhrase = (n: Nation): string => `la fédération ${ofNation(n)}`;

/** Les fédérations qui t'appellent : un bouton par pays. */
function NationOffers({ offers, accept, verb = 'Accepter' }: { offers: Nation[]; accept: (id: string) => void; verb?: string }) {
  return (
    <div className="actions">
      {offers.map((n, i) => (
        <button key={n.id} type="button" className={i === 0 ? 'btn btn-primary' : 'btn'} onClick={() => accept(n.id)}>
          {verb} {nationalTeamName(n)}
        </button>
      ))}
    </div>
  );
}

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
    if (d && !d.open) openDialog(d);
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
    .sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));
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
          {POS_ORDER.map((pos, i) => (
            <span key={pos} className={count(pos) < need(pos) + (pos === 'G' ? 1 : 0) ? 'money-bad' : undefined}>
              {i > 0 ? ' · ' : ''}
              {PLURAL[pos]} {count(pos)}
              {pos === 'G' ? '' : ` (${need(pos)} titulaires en ${formationName(formation)})`}
            </span>
          ))}
        </p>
        <p className="small">
          Onze de départ : niveau <strong>{level}</strong>
          <span className="muted"> · sélection automatique : {autoLevel}</span>
        </p>
        <div className="tabs" role="group" aria-label="Poste">
          {(['tous', ...POS_ORDER] as const).map((f) => (
            <button key={f} type="button" className={f === filter ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={f === filter} onClick={() => setFilter(f)}>
              {f === 'tous' ? 'Tous' : PLURAL[f]}
            </button>
          ))}
        </div>
        <ul className="picker-list">
          {shown.map((p) => {
            const on = chosenSet.has(p.id);
            const club = game.clubs[p.clubId];
            const known = game.players.some((x) => x.id === p.id);
            return (
              <li key={p.id}>
                {/* Toute la ligne coche le joueur ; son nom, lui, ouvre sa fiche. */}
                <label className={on ? 'pick-row is-on' : 'pick-row'}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!on && draft.length >= NATIONAL_SIZE}
                    onChange={() => toggle(p)}
                    aria-label={`Sélectionner ${p.first} ${p.last}`}
                  />
                  {known ? (
                    <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                      {p.first[0]}. {p.last}
                    </button>
                  ) : (
                    <span title="Joue dans un championnat lointain">
                      {p.first[0]}. {p.last}
                    </span>
                  )}
                  <span className="muted small" title={POS_LABEL[p.pos]}>
                    {p.pos} · {p.age} ans
                  </span>
                  <span className={club?.id === game.userClubId ? 'pick-club is-mine' : 'pick-club muted small'} title={club ? club.name : 'Championnat lointain'}>
                    {club?.short ?? 'ÉTR'}
                  </span>
                  <strong className="pick-level">{ovr(p)}</strong>
                </label>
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
