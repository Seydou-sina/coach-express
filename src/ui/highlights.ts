// Le résumé d'un match : ses temps forts mis bout à bout (tous les buts, puis les plus grosses occasions), pour revoir
// un match en une demi-minute. Rien ici ne touche au navigateur : on peut le lancer dans les tests.

import type { MatchFile } from './replay';

export interface Clip {
  /** Début et fin de l'extrait, en secondes depuis le début du fichier. */
  start: number;
  end: number;
  minute: number;
  type: MatchFile['events'][number]['type'];
  side: 0 | 1 | -1;
  text: string;
}

/** Au plus tant d'extraits : un résumé reste court. */
export const MAX_CLIPS = 8;
/** S'il y a peu de buts, on complète avec les plus grosses occasions jusqu'à ce nombre d'extraits. */
export const MIN_CLIPS = 5;
/** Une occasion ne mérite le résumé qu'à partir de ces buts attendus (xG). */
export const CHANCE_XG = 0.15;
/** Sans occasion jouée sur le terrain, l'extrait commence quelques secondes avant l'action et finit un peu après. */
const BEFORE = 7;
const AFTER = 3;

const SHOTS = new Set(['goal', 'save', 'post', 'miss']);

/**
 * Les temps forts d'un match, dans l'ordre du temps : tous les buts (ceux de ton équipe d'abord s'il y en a trop),
 * les cartons rouges, puis les plus grosses occasions jusqu'à cinq extraits. Deux extraits qui se chevauchent n'en
 * font qu'un.
 */
export function highlightsOf(file: MatchFile, me?: 0 | 1): Clip[] {
  const duration = file.match.duration;
  const sceneOf = (ev: MatchFile['events'][number]) => file.scenes.find((s) => ev.t >= s.t0 && ev.t <= s.t1 && s.outcome === ev.type);
  const clipOf = (ev: MatchFile['events'][number]): Clip => {
    const sc = sceneOf(ev);
    const start = Math.max(0, sc ? sc.t0 : ev.t - BEFORE);
    const end = Math.min(duration, Math.max(sc ? sc.t1 : ev.t + AFTER, ev.t + 1.5));
    return { start, end, minute: ev.minute, type: ev.type, side: ev.side, text: ev.text };
  };

  const goals = file.events.filter((e) => e.type === 'goal');
  const reds = file.events.filter((e) => e.type === 'red');
  const chances = file.events
    .filter((e) => SHOTS.has(e.type) && e.type !== 'goal' && (e.xg ?? 0) >= CHANCE_XG)
    .sort((a, b) => (b.xg ?? 0) - (a.xg ?? 0) || a.t - b.t);

  // Les buts d'abord (ceux de ton équipe en premier s'il y en a plus que le résumé n'en contient), puis les rouges.
  const mine = (e: MatchFile['events'][number]): number => (me !== undefined && e.side === me ? 0 : 1);
  const picked = [...goals].sort((a, b) => mine(a) - mine(b) || a.t - b.t).slice(0, MAX_CLIPS);
  for (const r of reds) if (picked.length < MAX_CLIPS) picked.push(r);
  for (const c of chances) {
    if (picked.length >= Math.max(MIN_CLIPS, Math.min(MAX_CLIPS, goals.length))) break;
    picked.push(c);
  }

  // Dans l'ordre du temps, et sans se chevaucher : deux actions qui se suivent forment un seul extrait.
  const clips = picked
    .sort((a, b) => a.t - b.t)
    .map(clipOf)
    .filter((c) => c.end > c.start);
  const out: Clip[] = [];
  for (const c of clips) {
    const last = out[out.length - 1];
    if (last && c.start <= last.end + 0.5) {
      last.end = Math.max(last.end, c.end);
      // Un but l'emporte sur l'occasion qui le précède : c'est lui qu'on annonce.
      if (c.type === 'goal' || last.type !== 'goal') Object.assign(last, { minute: c.minute, type: c.type, side: c.side, text: c.text });
    } else out.push({ ...c });
  }
  return out;
}

/** La durée du résumé, en secondes, à vitesse normale. */
export const reelLength = (clips: Clip[]): number => clips.reduce((s, c) => s + (c.end - c.start), 0);
