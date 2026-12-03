// Gestion › Identité : le nom, l'abréviation, les couleurs et le motif du blason du club, avec un aperçu en direct.

import { useId, useState } from 'react';
import {
  cleanIdentity, contrast, identityOf, identityRefusal, MIN_CONTRAST, NAME_MAX, PATTERNS, SHORT_MAX, suggestShort, SWATCHES, type Identity,
} from '../core/identity';
import type { Club, Game } from '../core/types';
import { useStore } from '../store';
import { Crest, TeamTag } from './bits';
import { Head, Info, Note, Tag } from './ds';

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

/** Le brouillon de l'identité d'un club, le temps de la retoucher : ce qu'il deviendrait, et s'il peut le devenir. */
function useIdentityDraft(game: Game, club: Club) {
  const [draft, setDraft] = useState<Identity>(() => identityOf(club));
  const set = (patch: Partial<Identity>): void => setDraft((d) => ({ ...d, ...patch }));
  const clean = cleanIdentity(draft);
  const refusal = identityRefusal(game, club.id, draft);
  const changed = JSON.stringify(clean) !== JSON.stringify(cleanIdentity(identityOf(club)));
  const preview: Club = { ...club, name: clean.name || club.name, short: clean.short || '?', colors: clean.colors, pattern: clean.pattern };
  const ratio = contrast(clean.colors[0], clean.colors[1]);
  return { draft, setDraft, set, clean, refusal, changed, preview, ratio };
}

/** Le formulaire de l'identité d'un club : celle du sien (Gestion › Identité), ou de n'importe lequel (l'éditeur). */
function IdentityFields({ club, state, onSave, title }: { club: Club; state: ReturnType<typeof useIdentityDraft>; onSave: (id: Identity) => void; title: string }) {
  const nameId = useId();
  const shortId = useId();
  const { draft, setDraft, set, clean, refusal, changed, preview, ratio } = state;
  return (
    <section className="card fill ds-section identity-form">
      <Head title={title}>{changed && <Tag tone="warn">modifiée</Tag>}</Head>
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
        <Tag tone={ratio < MIN_CONTRAST ? 'bad' : 'good'} title={`Le contraste entre les deux couleurs doit atteindre ${MIN_CONTRAST}`}>
          contraste {ratio.toFixed(1)}
        </Tag>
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
      <div role="status">
        <Note tone={refusal ? 'bad' : changed ? 'good' : undefined} icon={refusal ? 'alert' : changed ? 'check' : 'info'}>
          {refusal ?? (changed ? 'Prêt à enregistrer.' : 'Aucun changement pour l’instant.')}
        </Note>
      </div>
      <div className="ds-pc-actions">
        <button type="button" className="btn btn-primary" disabled={!changed || !!refusal} onClick={() => onSave(clean)}>
          Enregistrer
        </button>
        <button type="button" className="btn btn-quiet" disabled={!changed} onClick={() => setDraft(identityOf(club))}>
          Annuler les changements
        </button>
      </div>
    </section>
  );
}

/** Le formulaire de l'identité de n'importe quel club, pour l'éditeur du monde (voir editor.tsx). */
export function ClubIdentityForm({ game, club, onSave }: { game: Game; club: Club; onSave: (id: Identity) => void }) {
  const state = useIdentityDraft(game, club);
  return <IdentityFields club={club} state={state} onSave={onSave} title="Le club" />;
}

export function IdentityPage({ game }: { game: Game }) {
  const save = useStore((s) => s.setIdentity);
  const club = game.clubs[game.userClubId];
  const state = useIdentityDraft(game, club);
  const { preview } = state;
  // Un adversaire pour l'aperçu du tableau de match.
  const rival = game.clubs.find((c) => c.id !== club.id && c.division === club.division) ?? club;

  return (
    <div className="screen screen-two">
      <div className="col">
        <IdentityFields club={club} state={state} onSave={save} title="Identité du club" />
      </div>
      <div className="col">
        <section className="card ds-section identity-preview">
          <Head title="Aperçu" />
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
          <Info label="Où apparaît l'identité du club">
            <p>
              Le blason et les couleurs apparaissent partout : classements, calendrier, tableau de match, cartons et buts. Le changement est gratuit ; un
              nouveau nom est annoncé dans la boîte de réception.
            </p>
          </Info>
        </section>
      </div>
    </div>
  );
}
