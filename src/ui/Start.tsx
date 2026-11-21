import { squadOf } from '../core/game';
import { autoLineup, levelAt, slotsOf, STYLE_LABEL } from '../core/ratings';
import type { Game } from '../core/types';
import { DIVISIONS } from '../core/world';
import { useStore } from '../store';
import { useState } from 'react';
import { Crest } from './bits';
import { ImportButton } from './SaveCard';
import { InstallButton } from './InstallCard';

/** Niveau moyen du meilleur onze d'un club. */
function clubLevel(g: Game, clubId: number): number {
  const club = g.clubs[clubId];
  const squad = squadOf(g, clubId);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const slots = slotsOf(club.tactic.formation);
  const l = autoLineup(squad, club.tactic.formation);
  return l.reduce((s, id, i) => s + levelAt(byId.get(id)!, slots[i]), 0) / l.length;
}

export function Start() {
  const game = useStore((s) => s.game);
  const startCareer = useStore((s) => s.startCareer);
  const chooseClub = useStore((s) => s.chooseClub);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  if (!game) {
    return (
      <main className="start">
        <div className="start-hero">
          <p className="kicker">Jeu de manager de football</p>
          <h1>Coach Express</h1>
          <p className="lead">
            Prends un petit club de Division 4 et mène-le jusqu'au sommet. Un match dure deux minutes, une saison une
            petite heure.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary btn-big" onClick={startCareer}>
              Commencer une carrière
            </button>
            <ImportButton label="Reprendre une sauvegarde" onDone={(text, ok) => setImportMsg(ok ? null : text)} />
            <InstallButton className="btn" />
          </div>
          {importMsg && (
            <p className="save-msg money-bad" role="alert">
              {importMsg}
            </p>
          )}
        </div>
      </main>
    );
  }

  const clubs = game.clubs
    .filter((c) => c.division === DIVISIONS - 1)
    .map((c) => ({ club: c, level: clubLevel(game, c.id) }))
    .sort((a, b) => b.level - a.level);

  const difficulty = (rank: number): { label: string; cls: string } =>
    rank < 3 ? { label: 'Facile', cls: 'tag-good' } : rank < 7 ? { label: 'Moyen', cls: 'tag-mid' } : { label: 'Difficile', cls: 'tag-bad' };

  return (
    <main className="start">
      <div className="start-head">
        <p className="kicker">Division 4 · Saison 1</p>
        <h1>Choisis ton club</h1>
        <p className="lead">Les clubs sont classés du plus fort au plus faible. Plus le club est faible, plus le défi est grand.</p>
      </div>
      <ul className="club-grid">
        {clubs.map(({ club, level }, rank) => {
          const d = difficulty(rank);
          return (
            <li key={club.id} className="club-card">
              <Crest club={club} size={44} />
              <div className="club-card-body">
                <h2>{club.name}</h2>
                <p className="muted">
                  {club.tactic.formation} · {STYLE_LABEL[club.tactic.style]}
                </p>
                <p>
                  Niveau <strong>{Math.round(level)}</strong> <span className={`tag ${d.cls}`}>{d.label}</span>
                </p>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => chooseClub(club.id)} aria-label={`Diriger ${club.name}`}>
                Diriger
              </button>
            </li>
          );
        })}
      </ul>
      <p className="center">
        <button type="button" className="btn" onClick={startCareer}>
          Générer d'autres clubs
        </button>
      </p>
    </main>
  );
}
