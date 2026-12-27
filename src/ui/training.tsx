// Le programme de la semaine (Équipe › Entraînement) : trois créneaux en tuiles, chacun avec la vignette de sa séance ;
// toucher un créneau ouvre la palette des douze séances. Dessous, la charge de la semaine et ce qu'elle change, en
// pastilles. Et, sur la carte du prochain match, ce que le programme a préparé pour ce match-là.

import { factorsAt, loadOf, loadWord, MAX_LOAD, prepFor, programOf, SESSIONS, type LoadFactors, type SessionKey } from '../core/training';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { useState } from 'react';
import { SoloArt } from './campArt';
import { Head, Icon, Info, Meter, Tag } from './ds';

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
/** Ce que la charge de la semaine change, en pastilles : vert ce qu'elle donne, rouge ce qu'elle coûte. */
function LoadEffects({ f }: { f: LoadFactors }) {
  const items = [
    { label: 'Progression', v: f.gauge, good: f.gauge > 1 },
    { label: 'Blessures', v: f.risk, good: f.risk < 1 },
    { label: 'Fatigue', v: f.drain, good: f.drain < 1 },
    { label: 'Récupération', v: f.rest, good: f.rest > 1 },
  ].filter((x) => Math.round((x.v - 1) * 100) !== 0);
  return (
    <p className="week-effects">
      {items.length === 0 ? <Tag>Une semaine normale</Tag> : items.map((x) => <Tag key={x.label} tone={x.good ? 'good' : 'bad'}>{x.label} {gap(x.v)}</Tag>)}
    </p>
  );
}

/** La charge d'une séance, en points : aucun pour le repos, un demi pour une séance légère, deux pour une séance chargée. */
function Pips({ load }: { load: number }) {
  return (
    <span className="pips" role="img" aria-label={load === 0 ? 'sans charge' : `charge ${num(load)}`}>
      {[1, 2].map((n) => (
        <span key={n} className={load >= n ? 'pip is-on' : load >= n - 0.5 ? 'pip is-half' : 'pip'} />
      ))}
    </span>
  );
}

export function ProgramCard({ game }: { game: Game }) {
  const setSession = useStore((s) => s.setSession);
  /** Le créneau dont on choisit la séance : sa palette est ouverte. */
  const [open, setOpen] = useState<number | null>(null);
  const program = programOf(game);
  const load = loadOf(game);
  const f = factorsAt(load);
  return (
    <section className="card program-card">
      <Head title="Programme de la semaine">
        <span className="muted small">3 séances</span>
      </Head>
      <ol className="week-slots">
        {program.map((k, i) => (
          <li key={i}>
            <button
              type="button"
              className={open === i ? 'week-slot is-open' : 'week-slot'}
              aria-expanded={open === i}
              aria-label={`Séance ${i + 1} : ${SESSIONS[k].label}. Toucher pour la changer.`}
              onClick={() => setOpen(open === i ? null : i)}
            >
              <span className="week-num">{i + 1}</span>
              <SoloArt k={k} size={56} />
              <strong>{SESSIONS[k].label}</strong>
              <Pips load={SESSIONS[k].load} />
            </button>
          </li>
        ))}
      </ol>
      {open !== null && (
        <div className="week-pick" role="group" aria-label={`Séance ${open + 1} : choisis l'exercice`}>
          <p className="program-text">
            <strong>{SESSIONS[program[open]].label}.</strong> {SESSIONS[program[open]].text}
          </p>
          {GROUPS.map((group) => (
            <div key={group.label} className="week-group">
              <p className="week-group-name">{group.label}</p>
              <div className="week-options">
                {group.keys.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={program[open] === key ? 'week-option is-on' : 'week-option'}
                    aria-pressed={program[open] === key}
                    title={SESSIONS[key].text}
                    onClick={() => {
                      setSession(open, key);
                      setOpen(null);
                    }}
                  >
                    <SoloArt k={key} size={40} />
                    <span>{SESSIONS[key].label}</span>
                    <Pips load={SESSIONS[key].load} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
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
        <LoadEffects f={f} />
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
  if (prep.boost !== 1) parts.push(`adversaire préparé (+${Math.round((prep.boost - 1) * 100)} %)`);
  if (prep.setPieces) parts.push('coups de pied arrêtés répétés');
  if (parts.length === 0) return null;
  return (
    <p className="today-prep">
      <Icon name="whistle" /> Séances de la semaine : {parts.join(', ')}.
    </p>
  );
}
