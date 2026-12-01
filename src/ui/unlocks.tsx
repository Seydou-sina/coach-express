// L'écran du club annonce ce qui vient de s'ouvrir (pendant la première saison), et dit ce qui s'ouvrira ensuite.

import { justOpened, nextOpening } from '../core/unlocks';
import type { Game } from '../core/types';
import { useStore } from '../store';

const matches = (n: number): string => `${n} match${n > 1 ? 's' : ''}`;

/** Ce qui vient de s'ouvrir, avec un bouton pour y aller ; et la suite, dans combien de matchs. Rien quand tout est ouvert. */
export function OpeningCard({ game }: { game: Game }) {
  const goSub = useStore((s) => s.goSub);
  const go = useStore((s) => s.go);
  const openAll = useStore((s) => s.openAll);
  const opened = justOpened(game);
  const next = nextOpening(game);
  if (opened.length === 0 && !next) return null;
  return (
    <section className={opened.length > 0 ? 'card opening is-new' : 'card opening'}>
      {opened.length > 0 && (
        <>
          <p className="kicker">Nouveau dans ton club</p>
          <ul className="opening-list">
            {opened.map((f) => (
              <li key={f.key}>
                <span>
                  <strong>{f.title}</strong>
                  <span className="muted small"> · {f.text}</span>
                </span>
                <button type="button" className="btn btn-small btn-primary" onClick={() => (f.sub ? goSub(f.screen, f.sub) : go(f.screen))}>
                  Découvrir
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {next && (
        <p className="muted small opening-next">
          {next.in === 1 ? 'Au prochain match' : `Dans ${matches(next.in)}`}, ton club s'ouvre encore :{' '}
          {next.features.map((f) => f.title.toLowerCase()).join(', ')}.{' '}
          <button type="button" className="linklike small" onClick={openAll}>
            Tout ouvrir maintenant
          </button>
        </p>
      )}
    </section>
  );
}
