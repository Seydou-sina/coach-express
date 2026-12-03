// Mes carrières : les carrières mises de côté, à reprendre ou à supprimer.

import { useState } from 'react';
import { DIFFICULTY_LABEL } from '../core/economy';
import type { Club } from '../core/types';
import { DIV_NAMES, ROUNDS } from '../core/world';
import { useStore } from '../store';
import { Crest } from './bits';
import { Head, Note, Row, Tag } from './ds';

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
    <section className="card ds-section">
      <Head title={title}>{careers.length > 0 && <Tag>{careers.length}</Tag>}</Head>
      {careers.length === 0 ? (
        <Note icon="doc">
          Aucune autre carrière. « Nouvelle carrière », ci-dessous, range celle-ci ici avant d'en commencer une autre : tu pourras la reprendre quand tu veux.
        </Note>
      ) : (
        <>
          {current && <p className="career-hint">Reprendre une autre carrière range {current} ici, sans rien perdre.</p>}
          <ul className="ds-list careers">
            {careers.map((c) => (
              <li key={c.id}>
                <Row
                  className="career-row"
                  lead={<Crest club={{ name: c.club, short: c.short, colors: c.colors } as Club} size={32} />}
                  title={c.club}
                  wrap
                  sub={
                    <>
                      Saison {c.season} · {c.league ?? DIV_NAMES[c.division]} · {c.round >= ROUNDS ? 'fin de saison' : `journée ${c.round + 1}`} ·{' '}
                      {DIFFICULTY_LABEL[c.difficulty]}
                      {c.titles > 0 ? ` · ${c.titles} titre${c.titles > 1 ? 's' : ''}` : ''}
                      {c.edited ? ' · monde modifié' : ''} · rangée le {date(c.savedAt)}
                    </>
                  }
                />
                <span className="career-actions">
                  <button type="button" className="btn btn-small btn-primary" onClick={() => void switchCareer(c.id).then(setError)}>
                    Reprendre
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-quiet"
                    onClick={() => {
                      if (window.confirm(`Supprimer définitivement la carrière avec ${c.club} (saison ${c.season}) ? Elle ne pourra pas être récupérée.`)) void deleteCareer(c.id);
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
        <div role="alert">
          <Note tone="bad" icon="alert">
            {error}
          </Note>
        </div>
      )}
      {current && (
        <div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (!window.confirm(`Commencer une nouvelle carrière ? Celle avec ${current} est rangée dans « Mes carrières » : tu pourras la reprendre.`)) return;
              void newCareer().then(setError);
            }}
          >
            Nouvelle carrière
          </button>
        </div>
      )}
    </section>
  );
}
