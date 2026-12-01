// Le fond de l'écran d'accueil : les temps forts d'un match de démonstration, en boucle, derrière le titre.
// Il n'arrive qu'une fois la page affichée et le navigateur au repos : il ne retarde jamais l'accueil. En 3D sur un
// grand écran, en 2D sur un téléphone ; rien du tout pour qui préfère moins d'animations ou économise ses données.
// (Le modèle des joueurs et la pelouse sont de toute façon mis en cache dès la première visite : voir public/sw.js.)

import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerMap } from '../core/match';
import { demoMatchFile } from './demoMatch';
import { highlightsOf, type Clip } from './highlights';
import { Pitch } from './Pitch';
import type { MatchFile } from './replay';
import { createReplayPlayer, replayDriver, type ReplayClock } from './replayPlayer';

const NO_PLAYERS: PlayerMap = new Map();
const NO_EVENTS: never[] = [];
/** Attente avant de fabriquer le match, une fois la page au repos. */
const WAIT_MS = 900;

/** L'appareil peut-il se permettre un fond animé, et en 3D ? */
function capacity(): 'none' | '2d' | '3d' {
  if (typeof window === 'undefined') return 'none';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'none';
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData) return 'none';
  const wide = window.innerWidth >= 900 && window.innerHeight >= 560;
  return wide && (nav.deviceMemory ?? 8) >= 4 ? '3d' : '2d';
}

function Backdrop({ file, view }: { file: MatchFile; view: '2d' | '3d-wide' }) {
  const player = useMemo(() => createReplayPlayer(file), [file]);
  const clips = useMemo<Clip[]>(() => {
    const c = highlightsOf(file);
    return c.length > 0 ? c : [{ start: 0, end: player.duration, minute: 0, type: 'kickoff', side: -1, text: '' }];
  }, [file, player]);
  const clock = useRef<ReplayClock>({ t: clips[0].start, playing: true, speed: 1 }).current;
  const drive = useMemo(() => replayDriver(player, clock), [player, clock]);
  const at = useRef(0);
  const [, setTick] = useState(0);
  // Dix fois par seconde : le score et la minute suivent, et à la fin d'un extrait on passe au suivant (en boucle).
  useEffect(() => {
    const id = setInterval(() => {
      if (clock.t >= clips[at.current].end) {
        at.current = (at.current + 1) % clips.length;
        clock.t = clips[at.current].start;
      }
      setTick((n) => n + 1);
    }, 100);
    return () => clearInterval(id);
  }, [clips, clock]);
  const v = player.viewAt(clock.t);
  const [home, away] = file.teams;
  return (
    <div className="start-backdrop-stage">
      <Pitch
        view={view}
        m={v.match}
        pm={NO_PLAYERS}
        colors={[home.colors, away.colors]}
        scene={null}
        active
        speed={1}
        share={0.5}
        me={v.scorer}
        off={v.off}
        events={NO_EVENTS}
        weather={file.match.weather}
        stadium={file.match.stadium}
        fx={false}
        drive={drive}
      />
    </div>
  );
}

/** Le fond animé de l'accueil (chargé à part : l'accueil s'affiche sans l'attendre). */
export default function StartBackdrop() {
  const [file, setFile] = useState<MatchFile | null>(null);
  const [mode] = useState(capacity);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (mode === 'none') return;
    let live = true;
    const go = (): void => {
      if (!live) return;
      // Un match différent chaque jour, le même toute la journée.
      const day = Math.floor(Date.now() / 86_400_000);
      setFile(demoMatchFile(day));
    };
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const timer = window.setTimeout(() => (idle ? idle(go, { timeout: 2000 }) : go()), WAIT_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [mode]);
  // Le fondu d'apparition, une fois le terrain dessiné.
  useEffect(() => {
    if (!file) return;
    const t = window.setTimeout(() => setShown(true), 400);
    return () => window.clearTimeout(t);
  }, [file]);
  if (mode === 'none' || !file) return null;
  return (
    <div className={shown ? 'start-backdrop is-on' : 'start-backdrop'} aria-hidden="true">
      <Backdrop file={file} view={mode === '3d' ? '3d-wide' : '2d'} />
    </div>
  );
}
