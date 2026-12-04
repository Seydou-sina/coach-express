// Revoir un match : le fichier de match rejouable est relu sur le terrain, en 2D ou en 3D, avec pause, ralenti,
// curseur dans le temps et saut d'une occasion à l'autre. Tout ce qu'on voit vient du fichier.
// Ou seulement son résumé : les temps forts mis bout à bout (voir highlights.ts).

import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerMap } from '../core/match';
import { useStore, type PitchView } from '../store';
import { EventIcon } from './bits';
import { Pitch } from './Pitch';
import type { MatchFile } from './replay';
import { createReplayPlayer, replayDriver, type ReplayClock } from './replayPlayer';
import { highlightsOf, reelLength } from './highlights';
import { AnalysisScreen } from './AnalysisScreen';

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

export function ReplayScreen({
  file,
  onClose,
  closeLabel,
  reelFirst = false,
  me,
}: {
  file: MatchFile;
  onClose: () => void;
  closeLabel: string;
  /** Commencer par le résumé (les temps forts bout à bout) plutôt que par le match entier. */
  reelFirst?: boolean;
  /** Le camp du joueur : ses buts passent en premier dans le résumé s'il y en a trop. */
  me?: 0 | 1;
}) {
  const pitchView = useStore((s) => s.pitchView);
  const setPitchView = useStore((s) => s.setPitchView);
  const fx = useStore((s) => s.fx);
  const player = useMemo(() => createReplayPlayer(file), [file]);
  const clips = useMemo(() => highlightsOf(file, me), [file, me]);
  const clock = useRef<ReplayClock>({ t: reelFirst && clips.length > 0 ? clips[0].start : 0, playing: true, speed: 1 }).current;
  const drive = useMemo(() => replayDriver(player, clock), [player, clock]);
  // Le résumé : est-il en cours, quel extrait, et est-il fini ? (Des références, que lit l'horloge de l'écran.)
  const [reel, setReel] = useState(reelFirst && clips.length > 0);
  const reelOn = useRef(reel);
  const at = useRef(0);
  const [reelDone, setReelDone] = useState(false);
  const [analysis, setAnalysis] = useState(false);
  // Le terrain avance à chaque image ; le reste de l'écran (score, curseur, minute) se met à jour dix fois par seconde.
  // Pendant le résumé, c'est aussi là qu'on passe d'un extrait au suivant.
  const [, setTick] = useState(0);
  const refresh = (): void => setTick((n) => n + 1);
  useEffect(() => {
    const id = setInterval(() => {
      if (reelOn.current && clock.playing) {
        const c = clips[at.current];
        if (c && clock.t >= c.end) {
          if (at.current + 1 < clips.length) {
            at.current++;
            clock.t = clips[at.current].start;
          } else {
            clock.playing = false;
            setReelDone(true);
          }
        }
      }
      refresh();
    }, 100);
    return () => clearInterval(id);
  }, [clips, clock]);

  /** Lance le résumé à l'extrait voulu (le premier par défaut). */
  const playReel = (i = 0): void => {
    if (clips.length === 0) return;
    at.current = Math.max(0, Math.min(clips.length - 1, i));
    reelOn.current = true;
    setReel(true);
    setReelDone(false);
    clock.t = clips[at.current].start;
    clock.playing = true;
    refresh();
  };
  /** Quitte le résumé : le match entier, là où on en était. */
  const leaveReel = (): void => {
    reelOn.current = false;
    setReel(false);
    setReelDone(false);
    clock.playing = true;
    refresh();
  };

  const t = clock.t;
  const view = player.viewAt(t);
  const [home, away] = file.teams;
  const ended = t >= player.duration - 0.05;
  const shown = file.events.filter((e) => e.weight >= 1);

  const seek = (to: number, play = clock.playing): void => {
    // Se déplacer dans le temps à la main, c'est quitter le résumé.
    if (reelOn.current) leaveReel();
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
  // L'analyse du match se lit à l'arrêt : la relecture attend qu'on y revienne.
  const openAnalysis = (): void => {
    clock.playing = false;
    setAnalysis(true);
  };

  if (analysis) return <AnalysisScreen file={file} me={me} onClose={() => setAnalysis(false)} closeLabel="Revenir à la relecture" />;

  return (
    <div className="shell shell-match">
      <main className="main">
        <div className="screen screen-match">
          <div className="col">
            <section className="card score fill" aria-label="Relecture du match">
              <p className="kicker center">
                {reel ? (
                  <>
                    Résumé · {file.match.title} · temps fort {at.current + 1} sur {clips.length}
                  </>
                ) : (
                  <>
                    Relecture · {file.match.title} · <span aria-live="off">{ended ? 'Terminé' : `${view.match.minute}'`}</span>
                  </>
                )}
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
                {/* Entre deux extraits du résumé, un court fondu au noir. */}
                {reel && <span key={at.current} className="reel-cut" aria-hidden="true" />}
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
              {reel ? (
                <div className="replay-bar reel-bar">
                  <ol className="reel-dots" aria-label="Les temps forts du résumé">
                    {clips.map((c, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          className={i === at.current ? 'reel-dot is-on' : i < at.current ? 'reel-dot is-seen' : 'reel-dot'}
                          aria-label={`Temps fort ${i + 1} : ${c.minute}e minute, ${c.text}`}
                          aria-current={i === at.current ? 'step' : undefined}
                          onClick={() => playReel(i)}
                        >
                          {c.type === 'goal' ? '⚽' : c.minute}
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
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
              )}
              <p className="live-line">
                {reel && clips[at.current] ? (
                  <>
                    {clips[at.current].minute}' — <EventIcon type={clips[at.current].type} />
                    {clips[at.current].text}
                  </>
                ) : view.last ? (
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
              {reel ? (
                <>
                  <p className="big-line">
                    {reelDone ? 'Fin du résumé' : `Résumé du match : ${clips.length} temps fort${clips.length > 1 ? 's' : ''}`}{' '}
                    <span className="muted small">· {Math.round(reelLength(clips) / clock.speed)} secondes</span>
                  </p>
                  <div className="actions">
                    {reelDone ? (
                      <button type="button" className="btn btn-primary" onClick={() => playReel(0)}>
                        Revoir le résumé
                      </button>
                    ) : (
                      <>
                        <button type="button" className="btn" disabled={at.current === 0} onClick={() => playReel(at.current - 1)}>
                          Temps fort précédent
                        </button>
                        <button type="button" className="btn" onClick={() => (at.current + 1 < clips.length ? playReel(at.current + 1) : (clock.playing = false, setReelDone(true)))}>
                          Temps fort suivant
                        </button>
                      </>
                    )}
                    <button type="button" className="btn" onClick={leaveReel}>
                      Voir tout le match
                    </button>
                  </div>
                </>
              ) : (
                <div className="actions">
                  {clips.length > 0 && (
                    <button type="button" className="btn btn-primary" onClick={() => playReel(0)}>
                      Voir le résumé
                    </button>
                  )}
                  <button type="button" className="btn" onClick={() => hop(-1)}>
                    Occasion précédente
                  </button>
                  <button type="button" className="btn" onClick={() => hop(1)}>
                    Occasion suivante
                  </button>
                </div>
              )}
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
                <button type="button" className="btn" onClick={openAnalysis}>
                  Analyse du match
                </button>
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
