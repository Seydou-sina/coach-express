// La boîte de réception : un bouton dans l'en-tête (avec le nombre de messages non lus) et une fenêtre
// qui range tous les messages du club, du plus récent au plus ancien, filtrables par sujet.
// Les messages ne s'affichent plus en bulle : c'est ici qu'on les lit.

import { openDialog } from './dialog';
import { useEffect, useRef, useState } from 'react';
import { KIND_LABEL, kindOf, targetOf, toHandle, unread, type InboxKind, type MessageTarget } from '../core/inbox';
import type { InboxItem } from '../core/types';
import { ROUNDS } from '../core/world';
import { useStore, type Screen } from '../store';
import { Icon, Info, Note, type IconName } from './ds';

/** Le pictogramme de chaque sujet de message. */
const KIND_ICON: Record<InboxKind, IconName> = { transferts: 'swap', equipe: 'users', argent: 'euro', competitions: 'trophy' };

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

/** L'écran où l'on règle ce dont parle un message. */
interface MessageAction {
  label: string;
  screen: Screen;
  sub?: string;
}

/** Le libellé et l'écran de chaque bouton de message (les règles sont dans core/inbox.ts). */
const TARGETS: Record<MessageTarget, MessageAction> = {
  offre: { label: "Répondre à l'offre", screen: 'market', sub: 'offre' },
  medical: { label: 'Centre médical', screen: 'staff', sub: 'medical' },
  compo: { label: 'Composition', screen: 'squad', sub: 'compo' },
  direction: { label: 'Direction', screen: 'manage', sub: 'direction' },
  finances: { label: 'Finances', screen: 'manage', sub: 'finances' },
  libres: { label: 'Joueurs libres', screen: 'market', sub: 'libres' },
  scout: { label: 'Scout', screen: 'market', sub: 'scout' },
  echanges: { label: 'Échanges', screen: 'market', sub: 'echanges' },
  contrats: { label: 'Contrats', screen: 'squad', sub: 'contrats' },
  prets: { label: 'Prêts', screen: 'market', sub: 'prets' },
  progression: { label: 'Progression', screen: 'squad', sub: 'progression' },
  capacites: { label: 'Capacités', screen: 'squad', sub: 'capacites' },
  formation: { label: 'Centre de formation', screen: 'staff', sub: 'formation' },
  stade: { label: 'Stade', screen: 'manage', sub: 'stade' },
  acheter: { label: 'Marché', screen: 'market', sub: 'acheter' },
  mercato: { label: 'Mercato', screen: 'market', sub: 'mercato' },
  classement: { label: 'Classement', screen: 'table', sub: 'classement' },
  coupe: { label: 'Coupe', screen: 'table', sub: 'coupe' },
  europe: { label: "Coupe d'Europe", screen: 'table', sub: 'europe' },
  trophees: { label: 'Trophées', screen: 'trophy', sub: 'trophees' },
  vitrine: { label: 'Palmarès', screen: 'trophy', sub: 'vitrine' },
  identite: { label: 'Identité du club', screen: 'partie', sub: 'identite' },
  sponsors: { label: 'Sponsors', screen: 'manage', sub: 'sponsors' },
};

/** Le bouton d'action d'un message (null s'il n'y a rien à faire, ou si l'offre est déjà réglée). */
export function actionOf(m: InboxItem, hasOffer: boolean): MessageAction | null {
  const target = targetOf(m);
  if (!target || (target === 'offre' && !hasOffer)) return null;
  return TARGETS[target];
}

export function InboxDialog() {
  const game = useStore((s) => s.game);
  const isOpen = useStore((s) => s.inboxOpen);
  const close = useStore((s) => s.closeInbox);
  const readMessage = useStore((s) => s.readMessage);
  const readAll = useStore((s) => s.readAll);
  const go = useStore((s) => s.go);
  const goSub = useStore((s) => s.goSub);
  const ref = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState<'tous' | InboxKind>('tous');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (isOpen && !d.open) openDialog(d);
    if (!isOpen && d.open) d.close();
  }, [isOpen]);

  const hasOffer = !!game?.offer;
  const urgent = game ? toHandle(game) : [];
  const urgentIds = new Set(urgent.map((m) => m.id));
  const all = [...(game?.inbox ?? [])].reverse();
  const shown = (filter === 'tous' ? all : all.filter((m) => kindOf(m) === filter)).filter((m) => !urgentIds.has(m.id));
  // Les messages regroupés par journée, le résumé du match en tête.
  const groups: { label: string; items: InboxItem[] }[] = [];
  for (const m of shown) {
    const label = when(m);
    if (groups.length === 0 || groups[groups.length - 1].label !== label) groups.push({ label, items: [] });
    groups[groups.length - 1].items.push(m);
  }
  for (const grp of groups) grp.items.sort((a, b) => Number(!!b.summary) - Number(!!a.summary));

  /** Va sur l'écran dont parle le message, et le marque comme lu. */
  const act = (m: InboxItem, a: MessageAction): void => {
    readMessage(m.id);
    close();
    if (a.sub) goSub(a.screen, a.sub);
    else go(a.screen);
  };

  const item = (m: InboxItem, pinned = false) => {
    const a = actionOf(m, hasOffer);
    const cls = ['inbox-item', m.read ? '' : 'is-new', m.summary ? 'is-summary' : '', pinned ? 'is-urgent' : ''].filter(Boolean).join(' ');
    return (
      <li key={m.id} className={cls}>
        <span className={`inbox-kind kind-${kindOf(m)}`}>
          <Icon name={m.summary ? 'whistle' : pinned ? 'alert' : KIND_ICON[kindOf(m)]} />
          {pinned ? when(m).replace('Saison ', 'S') : m.summary ? 'Match' : KIND_LABEL[kindOf(m)]}
        </span>
        <span className="inbox-text">{m.text}</span>
        {(a || pinned) && (
          <span className="inbox-actions">
            {a && (
              <button type="button" className="btn btn-small" onClick={() => act(m, a)}>
                {a.label}
              </button>
            )}
            {pinned && (
              <button type="button" className="btn btn-small btn-quiet" onClick={() => readMessage(m.id)} aria-label={`Marquer comme lu : ${m.text}`}>
                Vu
              </button>
            )}
          </span>
        )}
      </li>
    );
  };

  return (
    <dialog ref={ref} className="sheet inbox" onClose={close} aria-labelledby="inbox-title">
      {isOpen && (
        <div className="sheet-body">
          <div className="ds-head">
            <h2 id="inbox-title">Messages du club</h2>
            <span className="inbox-head-actions">
              {game && game.inbox?.some((m) => !m.read) && (
                <button type="button" className="btn btn-small btn-quiet" onClick={readAll}>
                  Tout marquer comme lu
                </button>
              )}
              <button type="button" className="btn btn-small" onClick={close}>
                Fermer
              </button>
            </span>
          </div>
          {urgent.length > 0 && (
            <section className="inbox-urgent" aria-labelledby="inbox-urgent-title">
              <h3 id="inbox-urgent-title" className="sub">
                À traiter <span className="ds-count">{urgent.length}</span>
              </h3>
              <ul>{urgent.map((m) => item(m, true))}</ul>
            </section>
          )}
          <div className="sort-picker inbox-filters" role="group" aria-label="Sujet des messages">
            {FILTERS.map((f) => (
              <button key={f} type="button" className={f === filter ? 'is-on' : undefined} aria-pressed={f === filter} onClick={() => setFilter(f)}>
                {f === 'tous' ? `Tous (${all.length})` : KIND_LABEL[f]}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <Note icon="mail">{all.length === 0 ? 'Aucun message pour l’instant. Ils arrivent après chaque match.' : 'Aucun autre message sur ce sujet.'}</Note>
          ) : (
            <div className="inbox-list">
              {groups.map((grp) => (
                <section key={grp.label}>
                  <h3 className="sub">{grp.label}</h3>
                  <ul>{grp.items.map((m) => item(m))}</ul>
                </section>
              ))}
            </div>
          )}
          <Info label="Lus, à traiter : comment ça marche">
            <p>
              En fermant cette fenêtre, les messages sont marqués comme lus, sauf ceux à traiter : ils restent en haut jusqu'à ce que tu cliques sur « Vu » ou
              sur leur bouton. Les 120 derniers messages sont gardés.
            </p>
          </Info>
        </div>
      )}
    </dialog>
  );
}
