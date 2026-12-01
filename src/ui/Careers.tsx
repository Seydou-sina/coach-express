// Mes carrières : les carrières mises de côté, à reprendre ou à supprimer.

import { useState } from 'react';
import { DIFFICULTY_LABEL } from '../core/economy';
import type { Club } from '../core/types';
import { DIV_NAMES, ROUNDS } from '../core/world';
import { useStore } from '../store';
import { Crest } from './bits';

const date = (iso: string): string => {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
};

export function CareersCard({ title = 'Mes carrières', hideEmpty = false }: { title?: string; hideEmpty?: boolean }) {
  const careers = useStore((s) => s.careers);
  const game = useStore((s) => s.game);
  const switchCareer = useStore((s) => s.switchCareer);
  const deleteCareer = useStore((s) => s.deleteCareer);
  const newCareer = useStore((s) => s.newCareer);
  const [error, setError] = useState<string | null>(null);
  if (hideEmpty && careers.length === 0) return null;
  const current = game && game.userClubId >= 0 ? game.clubs[game.userClubId].name : null;

  return (
    <section className="card">
      <h2>{title}</h2>
      {careers.length === 0 ? (
        <p className="muted small">
          Aucune autre carrière. « Nouvelle carrière », ci-dessous, range celle-ci ici avant d'en commencer une autre : tu pourras la reprendre quand
          tu veux.
        </p>
      ) : (
        <>
          {current && <p className="muted small">Reprendre une autre carrière range {current} ici, sans rien perdre.</p>}
          <ul className="careers">
            {careers.map((c) => (
              <li key={c.id}>
                <Crest club={{ name: c.club, short: c.short, colors: c.colors } as Club} size={28} />
                <span className="career-text">
                  <strong>{c.club}</strong>
                  <span className="muted small">
                    Saison {c.season} · {DIV_NAMES[c.division]} · {c.round >= ROUNDS ? 'fin de saison' : `journée ${c.round + 1}`} ·{' '}
                    {DIFFICULTY_LABEL[c.difficulty]}
                    {c.titles > 0 ? ` · ${c.titles} titre${c.titles > 1 ? 's' : ''}` : ''}
                  </span>
                  <span className="muted small">Rangée le {date(c.savedAt)}</span>
                </span>
                <span className="career-actions">
                  <button type="button" className="btn btn-small btn-primary" onClick={() => setError(switchCareer(c.id))}>
                    Reprendre
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-quiet"
                    onClick={() => {
                      if (window.confirm(`Supprimer définitivement la carrière avec ${c.club} (saison ${c.season}) ? Elle ne pourra pas être récupérée.`)) deleteCareer(c.id);
                    }}
                  >
                    Supprimer
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && (
        <p className="save-msg money-bad" role="alert">
          {error}
        </p>
      )}
      {current && (
        <div className="actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (!window.confirm(`Commencer une nouvelle carrière ? Celle avec ${current} est rangée dans « Mes carrières » : tu pourras la reprendre.`)) return;
              setError(newCareer());
            }}
          >
            Nouvelle carrière
          </button>
        </div>
      )}
    </section>
  );
}
