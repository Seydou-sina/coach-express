// La boîte de réception : chaque message du club (transfert, blessure, contrat, prime, trophée…) y est rangé.
// C'est le seul endroit où on les lit : il n'y a plus de bulle à l'écran.

import type { Game, InboxItem } from './types';

/** On garde les 120 derniers messages. */
const INBOX_MAX = 120;

/** Un ou plusieurs messages du club, rangés dans la boîte de réception (et gardés dans g.notice, le dernier message). */
export function tell(g: Game, ...texts: (string | null | undefined)[]): void {
  const list = texts.map((t) => t?.trim()).filter((t): t is string => !!t);
  if (list.length === 0) return;
  g.notice = [g.notice, ...list].filter(Boolean).join(' ');
  if (g.userClubId < 0) return;
  const inbox = (g.inbox ??= []);
  let id = inbox.length ? inbox[inbox.length - 1].id : 0;
  for (const text of list) inbox.push({ id: ++id, season: g.season, round: g.round, text, read: false });
  if (inbox.length > INBOX_MAX) inbox.splice(0, inbox.length - INBOX_MAX);
}

/** Une actualité : rangée dans la boîte de réception, sans toucher g.notice. */
export function note(g: Game, ...texts: (string | null | undefined)[]): void {
  if (g.userClubId < 0) return;
  const inbox = (g.inbox ??= []);
  let id = inbox.length ? inbox[inbox.length - 1].id : 0;
  for (const t of texts) if (t?.trim()) inbox.push({ id: ++id, season: g.season, round: g.round, text: t.trim(), read: false });
  if (inbox.length > INBOX_MAX) inbox.splice(0, inbox.length - INBOX_MAX);
}

export const unread = (g: Game): number => (g.inbox ?? []).filter((m) => !m.read).length;

export function markAllRead(g: Game): void {
  for (const m of g.inbox ?? []) m.read = true;
}

export type InboxKind = 'transferts' | 'equipe' | 'argent' | 'competitions';

/** Le sujet d'un message, pour le ranger et le filtrer. */
export function kindOf(m: InboxItem): InboxKind {
  const t = m.text;
  if (/Coupe|champion|Trophée|trophée|qualifié|élimin|rival|objectif|Objectifs/i.test(t) && !/signe|rejoint|recrut/i.test(t)) return 'competitions';
  if (/signe|rejoint|vend|offre|transfert|recrut|souffle|scout|quitte le club|libre|prête|Mercato/i.test(t)) return 'transferts';
  if (/Actualité/i.test(t)) return 'competitions';
  if (/prime|caisse|k€|M€|sponsor/i.test(t)) return 'argent';
  return 'equipe';
}

export const KIND_LABEL: Record<InboxKind, string> = {
  transferts: 'Transferts',
  equipe: 'Équipe',
  argent: 'Argent',
  competitions: 'Compétitions',
};
