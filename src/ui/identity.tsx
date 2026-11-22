// Gestion › Identité : le nom, l'abréviation, les couleurs et le motif du blason du club, avec un aperçu en direct.

import { useId, useState } from 'react';
import {
  cleanIdentity, contrast, identityOf, identityRefusal, MIN_CONTRAST, NAME_MAX, PATTERNS, SHORT_MAX, suggestShort, SWATCHES, type Identity,
} from '../core/identity';
import type { Club, Game } from '../core/types';
import { useStore } from '../store';
import { Crest, TeamTag } from './bits';

/** Le choix d'une couleur : des couleurs classiques, ou n'importe laquelle avec le sélecteur. */
function ColorPicker({ legend, value, onChange }: { legend: string; value: string; onChange: (c: string) => void }) {
  return (
    <fieldset className="color-picker">
      <legend>{legend}</legend>
      <div className="swatches">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            className={c === value.toLowerCase() ? 'swatch is-on' : 'swatch'}
            style={{ background: c }}
            aria-pressed={c === value.toLowerCase()}
            aria-label={`${legend} : ${c}`}
            onClick={() => onChange(c)}
          />
        ))}
        <label className="swatch-custom" title="Une autre couleur">
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${legend} : autre couleur`} />
        </label>
      </div>
    </fieldset>
  );
}

export function IdentityPage({ game }: { game: Game }) {
  const save = useStore((s) => s.setIdentity);
  const nameId = useId();
  const shortId = useId();
  const club = game.clubs[game.userClubId];
  const [draft, setDraft] = useState<Identity>(() => identityOf(club));
  const set = (patch: Partial<Identity>): void => setDraft((d) => ({ ...d, ...patch }));

  const clean = cleanIdentity(draft);
  const refusal = identityRefusal(game, club.id, draft);
  const changed = JSON.stringify(clean) !== JSON.stringify(cleanIdentity(identityOf(club)));
  const preview: Club = { ...club, name: clean.name || club.name, short: clean.short || '?', colors: clean.colors, pattern: clean.pattern };
  // Un adversaire pour l'aperçu du tableau de match.
  const rival = game.clubs.find((c) => c.id !== club.id && c.division === club.division) ?? club;
  const ratio = contrast(clean.colors[0], clean.colors[1]);

  return (
    <div className="screen screen-two">
      <div className="col">
        <section className="card fill identity-form">
          <h2>Identité du club</h2>
          <label className="field" htmlFor={nameId}>
            <span>Nom</span>
            <input id={nameId} type="text" autoComplete="off" value={draft.name} maxLength={NAME_MAX} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <div className="field-row">
            <label className="field" htmlFor={shortId}>
              <span>Abréviation</span>
              <input
                id={shortId}
                type="text"
                autoComplete="off"
                value={draft.short}
                maxLength={SHORT_MAX}
                onChange={(e) => set({ short: e.target.value.toUpperCase() })}
                className="input-short"
              />
            </label>
            <button type="button" className="btn btn-small" onClick={() => set({ short: suggestShort(clean.name) })}>
              Proposer d'après le nom
            </button>
          </div>
          <ColorPicker legend="Couleur principale" value={draft.colors[0]} onChange={(c) => set({ colors: [c, draft.colors[1]] })} />
          <ColorPicker legend="Couleur secondaire" value={draft.colors[1]} onChange={(c) => set({ colors: [draft.colors[0], c] })} />
          <div className="field-row">
            <button type="button" className="btn btn-small" onClick={() => set({ colors: [draft.colors[1], draft.colors[0]] })}>
              Inverser les couleurs
            </button>
            <span className={ratio < MIN_CONTRAST ? 'small money-bad' : 'muted small'}>Contraste {ratio.toFixed(1)} (au moins {MIN_CONTRAST})</span>
          </div>
          <fieldset className="pattern-picker">
            <legend>Motif du blason</legend>
            <div className="patterns">
              {PATTERNS.map((p) => (
                <button key={p.id} type="button" className={p.id === draft.pattern ? 'pattern is-on' : 'pattern'} aria-pressed={p.id === draft.pattern} aria-label={`Motif ${p.label.toLowerCase()}`} onClick={() => set({ pattern: p.id })}>
                  <Crest club={{ ...preview, pattern: p.id }} size={30} />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <p className={refusal ? 'small money-bad' : 'muted small'} role="status">
            {refusal ?? (changed ? 'Prêt à enregistrer.' : 'Aucun changement pour l’instant.')}
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" disabled={!changed || !!refusal} onClick={() => save(clean)}>
              Enregistrer
            </button>
            <button type="button" className="btn btn-quiet" disabled={!changed} onClick={() => setDraft(identityOf(club))}>
              Annuler les changements
            </button>
          </div>
        </section>
      </div>
      <div className="col">
        <section className="card identity-preview">
          <h2>Aperçu</h2>
          <div className="identity-hero">
            <Crest club={preview} size={110} />
            <div>
              <p className="identity-name">{preview.name}</p>
              <p className="muted small">{game.clubs[game.userClubId].name !== preview.name ? `Aujourd'hui : ${club.name}` : 'Ton club'}</p>
            </div>
          </div>
          <p className="identity-scoreline">
            <TeamTag club={preview} mine /> <strong>2 – 1</strong> <TeamTag club={rival} />
          </p>
          <p className="muted small">
            Le blason et les couleurs apparaissent partout : classements, calendrier, tableau de match, cartons et buts. Le changement est
            gratuit ; un nouveau nom est annoncé dans la boîte de réception.
          </p>
        </section>
      </div>
    </div>
  );
}
