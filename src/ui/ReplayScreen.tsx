// Revoir un match : le fichier de match rejouable est relu sur le terrain, en 2D ou en 3D, avec pause, ralenti,
// curseur dans le temps et saut d'une occasion à l'autre. Tout ce qu'on voit vient du fichier.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerMap } from '../core/match';
import { useStore, type PitchView } from '../store';
import { EventIcon } from './bits';
import { Pitch } from './Pitch';
import type { MatchFile } from './replay';
import { createReplayPlayer, replayDriver, type ReplayClock } from './replayPlayer';

const SPEEDS: { value: number; label: string; hint: string }[] = [
  { value: 0.25, label: '×¼', hint: 'Ralenti, quatre fois plus lent' },
  { value: 0.5, label: '×½', hint: 'Ralenti, deux fois plus lent' },
  { value: 1, label: '×1', hint: 'Vitesse du match' },
  { value: 2, label: '×2', hint: 'Deux fois plus vite' },
];
/** Pour un match joué en entier (par le noyau spatial, 90 vraies minutes) : de quoi le parcourir vite. */
const FAST: { value: number; label: string; hint: string }[] = [
  { value: 8, label: '×8', hint: 'Huit fois plus vite' },
  { value: 30, label: '×30', hint: 'Trente fois plus vite : le match en trois minutes' },
];
const VIEWS: { id: PitchView; label: string }[] = [
  { id: '2d', label: '2D' },
  { id: '3d', label: '3D' },
  { id: '3d-wide', label: '3D large' },
];
/** Les vues ne lisent ni les fiches des joueurs ni les événements : tout vient du fichier. */
const NO_PLAYERS: PlayerMap = new Map();
const NO_EVENTS: never[] = [];

export function ReplayScreen({ file, onClose, closeLabel }: { file: MatchFile; onClose: () => void; closeLabel: string }) {
  const pitchView = useStore((s) => s.pitchView);
  const setPitchView = useStore((s) => s.setPitchView);
  const fx = useStore((s) => s.fx);
  const player = useMemo(() => createReplayPlayer(file), [file]);
  const clock = useRef<ReplayClock>({ t: 0, playing: true, speed: 1 }).current;
  const drive = useMemo(() => replayDriver(player, clock), [player, clock]);
  // Le terrain avance à chaque image ; le reste de l'écran (score, curseur, minute) se met à jour dix fois par seconde.
  const [, setTick] = useState(0);
  const refresh = (): void => setTick((n) => n + 1);
  useEffect(() => {
    const id = setInterval(refresh, 100);
    return () => clearInterval(id);
  }, []);

  const t = clock.t;
  const view = player.viewAt(t);
  const [home, away] = file.teams;
  const ended = t >= player.duration - 0.05;
  const shown = file.events.filter((e) => e.weight >= 1);

  const seek = (to: number, play = clock.playing): void => {
    clock.t = Math.max(0, Math.min(player.duration, to));
    clock.playing = play;
    refresh();
  };
  const toggle = (): void => {
    if (ended) seek(0, true);
    else seek(clock.t, !clock.playing);
  };
  const hop = (dir: 1 | -1): void => {
    const to = player.jump(clock.t, dir);
    if (to !== null) seek(to, true);
  };

  return (
    <div className="shell shell-match">
      <main className="main">
        <div className="screen screen-match">
          <div className="col">
            <section className="card score fill" aria-label="Relecture du match">
              <p className="kicker center">
                Relecture · {file.match.title} · <span aria-live="off">{ended ? 'Terminé' : `${view.match.minute}'`}</span>
              </p>
              <div className="score-row">
                <div className="score-team">
                  <span className="replay-kit" style={{ background: home.colors[0], borderColor: home.colors[1] }} aria-hidden="true" />
                  <strong>{home.name}</strong>
                </div>
                <div className="score-num" aria-label={`${view.score[0]} à ${view.score[1]}`}>
                  <span>{view.score[0]}</span>
                  <span className="score-sep">–</span>
                  <span>{view.score[1]}</span>
                </div>
                <div className="score-team">
                  <span className="replay-kit" style={{ background: away.colors[0], borderColor: away.colors[1] }} aria-hidden="true" />
                  <strong>{away.name}</strong>
                </div>
              </div>
              <div className="stage">
                <Pitch
                  view={pitchView}
                  m={view.match}
                  pm={NO_PLAYERS}
                  colors={[home.colors, away.colors]}
                  scene={null}
                  active={clock.playing}
                  speed={clock.speed}
                  share={0.5}
                  me={view.scorer}
                  off={view.off}
                  events={NO_EVENTS}
                  weather={file.match.weather}
                  stadium={file.match.stadium}
                  fx={fx}
                  drive={drive}
                />
              </div>
              <div className="replay-bar">
                <button type="button" className="btn btn-primary" onClick={toggle}>
                  {ended ? 'Revoir depuis le début' : clock.playing ? 'Pause' : 'Lecture'}
                </button>
                <input
                  type="range"
                  min={0}
                  max={player.duration}
                  step={0.1}
                  value={t}
                  aria-label="Position dans le match"
                  aria-valuetext={`${view.match.minute}e minute`}
                  onChange={(e) => seek(Number(e.target.value))}
                />
                <span className="replay-time">{view.match.minute}'</span>
              </div>
              <p className="live-line">
                {view.last ? (
                  <>
                    {view.last.minute}' — <EventIcon type={view.last.type} />
                    {view.last.text}
                  </>
                ) : (
                  'Les deux équipes entrent sur le terrain.'
                )}
              </p>
            </section>
          </div>

          <div className="col">
            <section className="card controls">
              <div className="actions">
                <button type="button" className="btn" onClick={() => hop(-1)}>
                  Occasion précédente
                </button>
                <button type="button" className="btn" onClick={() => hop(1)}>
                  Occasion suivante
                </button>
              </div>
              <div className="actions">
                <div className="seg-row" role="group" aria-label="Vitesse de la relecture">
                  {(player.duration > 600 ? [...SPEEDS, ...FAST] : SPEEDS).map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      className={s.value === clock.speed ? 'seg-btn is-on' : 'seg-btn'}
                      aria-pressed={s.value === clock.speed}
                      aria-label={s.hint}
                      title={s.hint}
                      onClick={() => {
                        clock.speed = s.value;
                        refresh();
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="seg-row" role="group" aria-label="Vue du terrain">
                  {VIEWS.map((v) => (
                    <button key={v.id} type="button" className={v.id === pitchView ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={v.id === pitchView} onClick={() => setPitchView(v.id)}>
                      {v.label}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-quiet" onClick={onClose}>
                  {closeLabel}
                </button>
              </div>
            </section>

            <section className="card fill">
              <h2>Les temps forts</h2>
              <p className="muted small">Clique sur un temps fort pour le revoir.</p>
              {shown.length === 0 ? (
                <p className="muted">Aucun temps fort dans ce match.</p>
              ) : (
                <ol className="feed">
                  {shown.map((e, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        className={`feed-item replay-jump type-${e.type}${e.weight === 2 ? ' is-big' : ''}${e.t <= t ? '' : ' is-ahead'}`}
                        onClick={() => seek(player.cueOf(e), true)}
                      >
                        <span className="feed-min">{e.minute}'</span>
                        <span className="muted small">{e.side === -1 ? '' : file.teams[e.side].short}</span>
                        <span>
                          <EventIcon type={e.type} />
                          {e.text}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
