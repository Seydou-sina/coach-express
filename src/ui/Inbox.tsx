// La boîte de réception : un bouton dans l'en-tête (avec le nombre de messages non lus) et une fenêtre
// qui range tous les messages du club, du plus récent au plus ancien, filtrables par sujet.
// Les messages ne s'affichent plus en bulle : c'est ici qu'on les lit.

import { useEffect, useRef, useState } from 'react';
import { KIND_LABEL, kindOf, unread, type InboxKind } from '../core/inbox';
import type { InboxItem } from '../core/types';
import { ROUNDS } from '../core/world';
import { useStore } from '../store';

export function InboxButton() {
  const game = useStore((s) => s.game);
  const open = useStore((s) => s.openInbox);
  if (!game) return null;
  const n = unread(game);
  return (
    <button type="button" className={n ? 'btn btn-small inbox-btn has-new' : 'btn btn-small inbox-btn'} onClick={open} aria-label={n ? `Messages, ${n} non lu${n > 1 ? 's' : ''}` : 'Messages'}>
      Messages
      {/* La pastille change de clé avec le nombre : elle pulse à chaque nouveau message. */}
      {n > 0 && (
        <span key={n} className="inbox-count">
          {n > 99 ? '99+' : n}
        </span>
      )}
    </button>
  );
}

const when = (m: InboxItem): string => `Saison ${m.season} · ${m.round >= ROUNDS ? 'fin de saison' : `journée ${m.round + 1}`}`;
const FILTERS: ('tous' | InboxKind)[] = ['tous', 'transferts', 'equipe', 'argent', 'competitions'];

export function InboxDialog() {
  const game = useStore((s) => s.game);
  const isOpen = useStore((s) => s.inboxOpen);
  const close = useStore((s) => s.closeInbox);
  const ref = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState<'tous' | InboxKind>('tous');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (isOpen && !d.open) d.showModal();
    if (!isOpen && d.open) d.close();
  }, [isOpen]);

  const all = [...(game?.inbox ?? [])].reverse();
  const shown = filter === 'tous' ? all : all.filter((m) => kindOf(m) === filter);
  // Les messages regroupés par journée.
  const groups: { label: string; items: InboxItem[] }[] = [];
  for (const m of shown) {
    const label = when(m);
    if (groups.length === 0 || groups[groups.length - 1].label !== label) groups.push({ label, items: [] });
    groups[groups.length - 1].items.push(m);
  }

  return (
    <dialog ref={ref} className="sheet inbox" onClose={close} aria-labelledby="inbox-title">
      {isOpen && (
        <div className="sheet-body">
          <div className="card-head">
            <h2 id="inbox-title">Messages du club</h2>
            <button type="button" className="btn btn-small" onClick={close}>
              Fermer
            </button>
          </div>
          <div className="tabs" role="group" aria-label="Sujet des messages">
            {FILTERS.map((f) => (
              <button key={f} type="button" className={f === filter ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={f === filter} onClick={() => setFilter(f)}>
                {f === 'tous' ? `Tous (${all.length})` : KIND_LABEL[f]}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="muted">{all.length === 0 ? 'Aucun message pour l’instant. Ils arrivent après chaque match.' : 'Aucun message sur ce sujet.'}</p>
          ) : (
            <div className="inbox-list">
              {groups.map((grp) => (
                <section key={grp.label}>
                  <h3 className="sub">{grp.label}</h3>
                  <ul>
                    {grp.items.map((m) => (
                      <li key={m.id} className={m.read ? 'inbox-item' : 'inbox-item is-new'}>
                        <span className={`inbox-kind kind-${kindOf(m)}`}>{KIND_LABEL[kindOf(m)]}</span>
                        <span>{m.text}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          <p className="muted small">En fermant cette fenêtre, tous les messages sont marqués comme lus. Les 120 derniers sont gardés.</p>
        </div>
      )}
    </dialog>
  );
}
