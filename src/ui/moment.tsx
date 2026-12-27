// Les moments : ce qui arrive au club et demande une réponse sur-le-champ — la carte de récompense d'après-match, une
// histoire des coulisses, une réunion avec le président, une conférence de presse, le dernier jour du mercato. Chacun
// s'ouvre en grand, par-dessus
// l'écran du club, puis disparaît une fois réglé. On peut le remettre à plus tard : il attend alors dans la cloche
// (« À décider »), et nulle part ailleurs. Tant qu'un moment qui engage le club attend (tous, sauf la conférence de
// presse et le dernier jour du mercato, facultatifs), le prochain match ne se joue pas.

import { useEffect, useRef } from 'react';
import { DEADLINE_HOURS, deadlineDeals, deadlineHour, deadlinePending } from '../core/deadline';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { DeadlineCard } from './deadline';
import { openDialog } from './dialog';
import type { IconName } from './ds';
import { PressCard, RewardCard, StoryCard } from './hooksUi';
import { MeetingCard } from './president';

export type MomentKind = 'reward' | 'story' | 'meeting' | 'said' | 'press' | 'deadline';

/** Le moment en cours, du plus pressant au moins pressant ; « said » : la réponse du président, à lire une fois. */
export function momentOf(game: Game): MomentKind | null {
  if (game.rewards) return 'reward';
  if (game.story) return 'story';
  if (game.meeting) return game.meeting.picked === undefined ? 'meeting' : 'said';
  if (!game.camp && game.press) return 'press';
  if (!game.camp && deadlinePending(game)) return 'deadline';
  return null;
}

/** De quoi reconnaître un moment déjà vu : sa nature, et la journée où il est arrivé. */
export function momentKey(game: Game): string | null {
  const kind = momentOf(game);
  return kind ? `${kind}:${game.season}:${game.round}` : null;
}

/** Le moment qui attend une décision (la réponse du président n'en est plus une), tel qu'on l'écrit dans la cloche. */
export function momentTask(game: Game): { icon: IconName; title: string; sub: string; blocks: boolean } | null {
  switch (momentOf(game)) {
    case 'reward':
      return { icon: 'gift', title: 'Ta récompense', sub: 'Après le match : une carte à choisir', blocks: true };
    case 'story':
      return { icon: 'mail', title: game.story!.title, sub: 'Dans les coulisses : à toi de trancher', blocks: true };
    case 'meeting':
      return { icon: 'users', title: 'Le président t’attend', sub: 'Une réunion, une réponse', blocks: true };
    case 'press':
      return { icon: 'fans', title: 'Conférence de presse', sub: 'Avant le match · facultative', blocks: false };
    case 'deadline': {
      const deals = deadlineDeals(game).length + (game.offer?.deadline ? 1 : 0);
      const sub = deals > 0 ? `${DEADLINE_HOURS[deadlineHour(game)]} · ${deals} affaire${deals > 1 ? 's' : ''} sur la table` : `${DEADLINE_HOURS[deadlineHour(game)]} · une affaire par heure, jusqu’à minuit`;
      return { icon: 'clock', title: 'Dernier jour du mercato', sub, blocks: false };
    }
    default:
      return null;
  }
}

/**
 * La fenêtre des moments : elle s'ouvre d'elle-même sur l'écran du club dès qu'un moment arrive, et se referme quand il
 * est réglé ou remis à plus tard.
 */
export function MomentDialog() {
  const game = useStore((s) => s.game);
  const screen = useStore((s) => s.screen);
  const later = useStore((s) => s.momentLater);
  const setLater = useStore((s) => s.laterMoment);
  const ref = useRef<HTMLDialogElement>(null);
  const kind = game ? momentOf(game) : null;
  const key = game ? momentKey(game) : null;
  // La réponse du président ne se montre qu'à celui qui vient de lui répondre : pas à chaque retour dans le jeu.
  const seen = useRef<{ kind: MomentKind | null; fresh: boolean }>({ kind: null, fresh: false });
  if (seen.current.kind !== kind) seen.current = { kind, fresh: seen.current.kind === 'meeting' && kind === 'said' };
  const isOpen = kind !== null && key !== later && screen === 'club' && (kind !== 'said' || seen.current.fresh);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (isOpen && !d.open) openDialog(d);
    if (!isOpen && d.open) d.close();
  }, [isOpen, key]);

  return (
    // Fermée par Échap : le moment est remis à plus tard, il attend dans la cloche.
    <dialog ref={ref} className="sheet moment-sheet" onClose={() => isOpen && key && setLater(key)} aria-label="Un moment du club">
      {isOpen && game && (
        <div className="sheet-body">
          {kind === 'reward' && <RewardCard />}
          {kind === 'story' && <StoryCard />}
          {(kind === 'meeting' || kind === 'said') && <MeetingCard game={game} />}
          {kind === 'press' && <PressCard />}
          {kind === 'deadline' && <DeadlineCard game={game} />}
          <div className="moment-end">
            <button type="button" className={kind === 'said' ? 'btn btn-primary' : 'btn btn-quiet'} onClick={() => key && setLater(key)}>
              {kind === 'said' ? 'Continuer' : 'Plus tard'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
