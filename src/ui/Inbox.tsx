// La cloche : un bouton dans l'en-tête, avec le nombre de décisions qui attendent, et une fenêtre en deux temps.
// En haut, « À décider » : tout ce qui attend une réponse de l'entraîneur (un moment remis à plus tard, une offre, des
// contrats, des joueurs fatigués…), chaque ligne menant à l'écran où cela se règle. C'est le seul endroit du jeu où
// vivent les décisions. Dessous, les messages du club, du plus récent au plus ancien, filtrables par sujet.

import { openDialog } from './dialog';
import { useEffect, useRef, useState } from 'react';
import { KIND_LABEL, kindOf, targetOf, toHandle, unread, type InboxKind, type MessageTarget } from '../core/inbox';
import type { InboxItem } from '../core/types';
import { ROUNDS } from '../core/world';
import { useStore, type Screen } from '../store';
import { Icon, Info, Note, Tag, Todo, type IconName } from './ds';
import { momentTask } from './moment';
import { tasksOf } from './today';

/** Le pictogramme de chaque sujet de message. */
const KIND_ICON: Record<InboxKind, IconName> = { transferts: 'swap', equipe: 'users', argent: 'euro', competitions: 'trophy' };

/** Rien à faire de ces deux-là pour compter les décisions : on ne navigue pas. */
const NOWHERE = { goSub: () => undefined, openSheet: () => undefined };
/** Le nombre de décisions qui attendent l'entraîneur : le moment en cours, et tout ce que liste « À décider ». */
export const decisionsOf = (game: NonNullable<ReturnType<typeof useStore.getState>['game']>): number => tasksOf(game, NOWHERE).length + (momentTask(game) ? 1 : 0);

export function InboxButton() {
  const game = useStore((s) => s.game);
  const open = useStore((s) => s.openInbox);
  if (!game) return null;
  const n = decisionsOf(game);
  const news = unread(game);
  const label = `À décider : ${n === 0 ? 'rien' : `${n} décision${n > 1 ? 's' : ''}`}${news ? `, ${news} message${news > 1 ? 's' : ''} non lu${news > 1 ? 's' : ''}` : ''}`;
  return (
    <button type="button" className={`btn btn-small inbox-btn${n ? ' has-new' : ''}${!n && news ? ' has-mail' : ''}`} onClick={open} aria-label={label} title={label}>
      <Icon name="bell" />
      <span className="inbox-word">À décider</span>
      {/* La pastille change de clé avec le nombre : elle pulse à chaque nouvelle décision. Sans décision, un point dit qu'un message attend. */}
      {n > 0 ? (
        <span key={n} className="inbox-count">
          {n > 99 ? '99+' : n}
        </span>
      ) : (
        news > 0 && <span className="inbox-dot" />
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
  const openSheet = useStore((s) => s.openSheet);
  const openMoment = useStore((s) => s.openMoment);
  const ref = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState<'tous' | InboxKind>('tous');
  /** Les messages dépliés (lus en entier). */
  const [wide, setWide] = useState<Set<number>>(new Set());
  // Les décisions : chacune referme la cloche et mène à l'écran où elle se règle.
  const moment = game ? momentTask(game) : null;
  const tasks = game
    ? tasksOf(game, {
        goSub: (screen, sub) => {
          close();
          goSub(screen, sub);
        },
        openSheet: (id) => {
          close();
          openSheet(id);
        },
      })
    : [];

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
  // Les messages qui demandent une réponse restent à leur place dans le fil, marqués : la décision, elle, est en haut.
  const shown = filter === 'tous' ? all : all.filter((m) => kindOf(m) === filter);
  // Les messages regroupés par journée, le résumé du match en tête.
  const groups: { label: string; items: InboxItem[] }[] = [];
  for (const m of shown) {
    const label = when(m);
    if (groups.length === 0 || groups[groups.length - 1].label !== label) groups.push({ label, items: [] });
    groups[groups.length - 1].items.push(m);
  }
  for (const grp of groups) grp.items.sort((a, b) => Number(!!b.summary) - Number(!!a.summary));
  // La dernière journée et les journées qui ont du nouveau restent en vue ; les autres se rangent.
  const isFresh = (grp: { items: InboxItem[] }, i: number): boolean => i === 0 || grp.items.some((m) => urgentIds.has(m.id));
  const unseen = (list: { items: InboxItem[] }[]): number => list.reduce((s, grp) => s + grp.items.filter((m) => !m.read).length, 0);
  const fresh = groups.filter(isFresh);
  const older = groups.filter((grp, i) => !isFresh(grp, i));

  /** Va sur l'écran dont parle le message, et le marque comme lu. */
  const act = (m: InboxItem, a: MessageAction): void => {
    readMessage(m.id);
    close();
    if (a.sub) goSub(a.screen, a.sub);
    else go(a.screen);
  };

  const item = (m: InboxItem, pinned = false) => {
    const a = actionOf(m, hasOffer);
    const cls = ['inbox-item', m.read ? '' : 'is-new', m.summary ? 'is-summary' : '', pinned ? 'is-urgent' : '', wide.has(m.id) ? 'is-wide' : ''].filter(Boolean).join(' ');
    const word = m.summary ? 'Match' : KIND_LABEL[kindOf(m)];
    return (
      <li key={m.id} className={cls}>
        {/* Le sujet du message, en image : un pictogramme dans sa couleur (son nom reste dit aux lecteurs d'écran). */}
        <span className={`inbox-kind kind-${m.summary ? 'match' : kindOf(m)}`} title={word}>
          <Icon name={m.summary ? 'whistle' : pinned ? 'alert' : KIND_ICON[kindOf(m)]} />
          <span className="inbox-kind-word">{word}</span>
        </span>
        {/* Un long message tient en trois lignes ; on le touche pour le lire en entier. */}
        <span className="inbox-text" onClick={() => setWide((w) => new Set(w.has(m.id) ? [...w].filter((x) => x !== m.id) : [...w, m.id]))}>
          {m.text}
        </span>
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
            <h2 id="inbox-title">
              À décider {tasks.length + (moment ? 1 : 0) > 0 && <span className="ds-count">{tasks.length + (moment ? 1 : 0)}</span>}
            </h2>
            <span className="inbox-head-actions">
              <button type="button" className="btn btn-small" onClick={close}>
                Fermer
              </button>
            </span>
          </div>
          {tasks.length === 0 && !moment ? (
            <Note tone="good" icon="check">
              Rien n’attend ta décision.
            </Note>
          ) : (
            <ul className="ds-list inbox-tasks">
              {moment && (
                <li>
                  <Todo
                    icon={moment.icon}
                    title={moment.title}
                    sub={moment.sub}
                    tone={moment.blocks ? 'urgent' : undefined}
                    onClick={() => {
                      close();
                      openMoment();
                    }}
                  />
                </li>
              )}
              {tasks.map((t) => (
                <li key={t.key}>
                  <Todo icon={t.icon} title={t.title} sub={t.sub} count={t.count && t.count > 1 ? t.count : undefined} tone={t.tone} onClick={t.go} />
                </li>
              ))}
            </ul>
          )}
          <div className="ds-head inbox-mail-head">
            <h3 className="inbox-mail-title">Messages du club</h3>
            {game && game.inbox?.some((m) => !m.read) && (
              <button type="button" className="btn btn-small btn-quiet" onClick={readAll}>
                Tout marquer comme lu
              </button>
            )}
          </div>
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
              {/* En vue : la dernière journée, et ce qui n'est pas lu. Le reste attend dans un volet : on n'a pas tout à relire. */}
              {fresh.map((grp) => (
                <section key={grp.label}>
                  <h3 className="sub">{grp.label}</h3>
                  <ul>{grp.items.map((m) => item(m, urgentIds.has(m.id)))}</ul>
                </section>
              ))}
              {older.length > 0 && (
                <details className="inbox-older">
                  <summary>
                    Journées précédentes <span className="ds-count">{older.reduce((s, grp) => s + grp.items.length, 0)}</span>
                    {unseen(older) > 0 && <Tag tone="warn">{unseen(older)} à lire</Tag>}
                  </summary>
                  {older.map((grp) => (
                    <section key={grp.label}>
                      <h3 className="sub">{grp.label}</h3>
                      <ul>{grp.items.map((m) => item(m, urgentIds.has(m.id)))}</ul>
                    </section>
                  ))}
                </details>
              )}
            </div>
          )}
          <Info label="Décisions, messages : comment ça marche">
            <p>
              Tout ce qui attend ta réponse est en haut, dans « À décider », et nulle part ailleurs : chaque ligne mène à l'écran où cela se règle. Dessous, les
              messages du club. En fermant cette fenêtre, ils sont marqués comme lus, sauf ceux qui demandent une réponse : ils le restent jusqu'à ce que tu
              cliques sur « Vu » ou sur leur bouton. Les 120 derniers messages sont gardés.
            </p>
          </Info>
        </div>
      )}
    </dialog>
  );
}
