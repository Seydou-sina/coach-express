// Le programme de la semaine (Gestion › Entraînement) : trois créneaux, une séance dans chacun, et la charge qui en
// découle. Et, sur la carte du prochain match, ce que le programme a préparé pour ce match-là.

import { factorsAt, loadOf, loadWord, MAX_LOAD, prepFor, programOf, SESSIONS, type LoadFactors, type SessionKey } from '../core/training';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { Head, Icon, Info, Meter } from './ds';

/** Les séances, rangées par ce qu'elles font. */
const GROUPS: { label: string; keys: SessionKey[] }[] = [
  { label: 'Spécialiser les joueurs', keys: ['finition', 'passes', 'technique', 'defense', 'physique', 'puissance', 'mental', 'gardiens'] },
  { label: 'Préparer le prochain match', keys: ['adversaire', 'arretes'] },
  { label: 'Sans spécialiser', keys: ['collectif', 'repos'] },
];

const num = (x: number): string => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
/** Un écart à la normale, en pour cent : « +30 % », « −12 % », « comme d'habitude » (l'espace avant « % » ne se coupe pas). */
const gap = (x: number): string => {
  const p = Math.round((x - 1) * 100);
  return p === 0 ? "comme d'habitude" : `${p > 0 ? '+' : '−'}${Math.abs(p)} %`;
};
const effects = (f: LoadFactors): string =>
  [f.gauge, f.risk, f.drain, f.rest].every((x) => Math.round((x - 1) * 100) === 0)
    ? 'Rien ne change : progression, blessures, fatigue et récupération habituelles.'
    : `Progression à l'entraînement ${gap(f.gauge)}, blessures ${gap(f.risk)}, fatigue en match ${gap(f.drain)}, récupération ${gap(f.rest)}.`;

export function ProgramCard({ game }: { game: Game }) {
  const setSession = useStore((s) => s.setSession);
  const program = programOf(game);
  const load = loadOf(game);
  const f = factorsAt(load);
  return (
    <section className="card program-card">
      <Head title="Programme de la semaine">
        <span className="muted small">3 séances</span>
      </Head>
      <ol className="program-slots">
        {program.map((k, i) => (
          <li key={i} className="program-slot">
            <p className="program-slot-head">
              <span className="program-num">Séance {i + 1}</span>
              <span className="program-charge">{SESSIONS[k].load === 0 ? 'sans charge' : `charge ${num(SESSIONS[k].load)}`}</span>
            </p>
            <select aria-label={`Séance ${i + 1}`} value={k} onChange={(e) => setSession(i, e.target.value as SessionKey)}>
              {GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.keys.map((key) => (
                    <option key={key} value={key}>
                      {SESSIONS[key].label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="program-text">{SESSIONS[k].text}</p>
          </li>
        ))}
      </ol>
      <div className="program-load">
        <p className="program-load-head">
          <span>
            Charge <strong>{loadWord(load).toLowerCase()}</strong>
          </span>
          <span className="muted">
            {num(load)} sur {MAX_LOAD}
          </span>
        </p>
        <Meter value={load} max={MAX_LOAD} tone={load > 4.5 ? 'bad' : load > 3.5 ? 'warn' : load < 2.5 ? 'info' : 'good'} size="thick" label={`Charge de la semaine : ${num(load)} sur ${MAX_LOAD}`} />
        <p className="program-effects">{effects(f)}</p>
      </div>
      <Info label="Comment marchent les séances">
        <p>
          Le programme reste en place d'une journée à l'autre : tu le changes quand tu veux. Une séance de spécialisation fait monter ses notes
          détaillées chez tous ceux qui la suivent (plus vite chez les jeunes), et les autres notes de la même famille se tassent d'autant : le niveau
          du joueur ne change pas, son profil oui, jusqu'à 6 points dans un sens ou dans l'autre. Les points de progression vont aussi un peu plus
          souvent à la famille travaillée. Deux fois la même séance, c'est deux fois plus de travail.
        </p>
        <p>
          La charge des trois séances fait l'intensité de la semaine : 3, c'est la normale. Un blessé ne s'entraîne pas. Les séances de préparation
          comptent pour chaque match tant qu'elles sont au programme.
        </p>
        <p>
          Le programme s'ajoute à l'atelier de chaque joueur (son axe de travail, voir le terrain d'entraînement) : l'atelier dit où vont ses
          points de progression, le programme façonne son profil. Un joueur de l'atelier Attaque qui suit une séance de finition gagne ses points en
          attaque, et sa finition prend du relief.
        </p>
      </Info>
    </section>
  );
}

/** Ce que les séances ont préparé pour le match contre ce club, en une ligne (rien si rien). */
export function PrepLine({ game, oppId }: { game: Game; oppId: number }) {
  const prep = prepFor(game, oppId);
  const parts: string[] = [];
  if (prep.boost !== 1) parts.push(`adversaire préparé (+${Math.round((prep.boost - 1) * 100)} %${prep.counter ? ', contre son style' : ''})`);
  if (prep.setPieces) parts.push('coups de pied arrêtés répétés');
  if (parts.length === 0) return null;
  return (
    <p className="today-prep">
      <Icon name="whistle" /> Séances de la semaine : {parts.join(', ')}.
    </p>
  );
}
