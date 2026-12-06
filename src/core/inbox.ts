// La boîte de réception : chaque message du club (transfert, blessure, contrat, prime, trophée…) y est rangé.
// C'est le seul endroit où on les lit : il n'y a plus de bulle à l'écran.

import type { Game, InboxItem } from './types';

/** On garde les 120 derniers messages. */
const INBOX_MAX = 120;

// ---------- Les règles des messages ----------

/** L'écran où mène le bouton d'un message (l'interface en tire le libellé et l'écran exact). */
export type MessageTarget =
  | 'offre' | 'medical' | 'compo' | 'direction' | 'finances' | 'libres' | 'scout' | 'echanges' | 'contrats' | 'prets'
  | 'progression' | 'formation' | 'stade' | 'acheter' | 'mercato' | 'classement' | 'coupe' | 'europe' | 'trophees' | 'vitrine'
  | 'identite' | 'sponsors' | 'capacites';

export interface MessageRule {
  test: RegExp;
  /** À traiter : en haut de la boîte, jusqu'à ce qu'on le marque comme lu (2 journées au plus). */
  important?: boolean;
  /** Le bouton du message. */
  target?: MessageTarget;
}

/**
 * Toutes les sortes de messages du club, dans l'ordre : la première règle qui reconnaît le texte décide.
 * Un nouveau message dans le jeu : une ligne ici (et un exemple dans les tests).
 */
export const MESSAGE_RULES: MessageRule[] = [
  // À traiter.
  { test: /^Offre reçue/, important: true, target: 'offre' },
  { test: / est blessé|rechute à l'entraînement/, important: true, target: 'medical' },
  { test: /^Ultimatum|direction s'inquiète/, important: true, target: 'direction' },
  { test: /^La direction te remercie/, important: true },
  { test: /^Rachat du club : /, important: true, target: 'direction' },
  { test: /^Caisse dans le rouge/, important: true, target: 'finances' },
  { test: /clause libératoire/, important: true, target: 'compo' },
  { test: /^Promesse non tenue/, important: true, target: 'compo' },
  { test: /^Contrats : /, important: true, target: 'contrats' },
  { test: /^Ton scout .{0,40}rentre/, important: true, target: 'scout' },
  // Avec un bouton. (Une suspension n'est pas à traiter : la composition automatique écarte le joueur suspendu.)
  { test: / est suspendu/, target: 'compo' },
  { test: /^Fin de contrat : .*Marché › Libres/, target: 'libres' },
  { test: /^Fin de contrat : .*quitte(nt)? le club libre/, target: 'libres' },
  { test: /signe aussitôt à/, target: 'mercato' },
  { test: /par (ton scout|tes scouts)/, target: 'scout' },
  { test: /pourcentage à la revente/, target: 'echanges' },
  { test: /^Échange conclu/, target: 'compo' },
  { test: /est prêté à|revient de son prêt|^Fin du prêt|^Option levée/, target: 'prets' },
  { test: /a fini sa reconversion/, target: 'progression' },
  { test: /^Capacités : /, target: 'capacites' },
  { test: /^Pour garder .* prolongé/, target: 'contrats' },
  { test: /^Staff : .*(kiné|médecin chef)/, target: 'medical' },
  { test: /^Étape franchie|^Trophées de la saison|^Prix de la Division/, target: 'vitrine' },
  { test: /^Trophée débloqué/, target: 'trophees' },
  { test: /Coupe d'Europe/, target: 'europe' },
  { test: /^Coupe :|^Tu remportes la Coupe/, target: 'coupe' },
  { test: /Coupe des nations|sélectionneur/, target: 'vitrine' },
  { test: /^Fin des travaux|agrandissement du stade/, target: 'stade' },
  { test: /^Sponsors : /, target: 'sponsors' },
  { test: /banque|[Ee]mprunt|échéance|^Prime de fin de saison/, target: 'finances' },
  { test: /^La direction débloque un budget/, target: 'acheter' },
  { test: /^La direction relève le budget de salaires/, target: 'acheter' },
  { test: /^La direction refuse|^Objectifs de la direction/, target: 'direction' },
  { test: /^Nouveau rival|^Pour te détrôner|recrutent une star|^Actualité :/, target: 'classement' },
  { test: /^Mercato :/, target: 'mercato' },
  { test: /centre de formation/i, target: 'formation' },
  { test: /(Gestion|Partie) › Identité|s'appelle désormais/, target: 'identite' },
];

export const ruleOf = (text: string): MessageRule | undefined => MESSAGE_RULES.find((r) => r.test.test(text));
export const isImportant = (text: string): boolean => !!ruleOf(text)?.important;

/** Le bouton d'un message : son écran, ou celui du résumé de match (classement, coupe, Coupe d'Europe). */
export function targetOf(m: InboxItem): MessageTarget | null {
  if (m.summary) return m.text.startsWith("Coupe d'Europe") ? 'europe' : m.text.startsWith('Coupe,') ? 'coupe' : 'classement';
  return ruleOf(m.text)?.target ?? null;
}

function push(g: Game, text: string, extra: Partial<InboxItem> = {}): void {
  const inbox = (g.inbox ??= []);
  const id = inbox.length ? inbox[inbox.length - 1].id + 1 : 1;
  const item: InboxItem = { id, season: g.season, round: g.round, text, read: false, ...extra };
  if (isImportant(text)) item.important = true;
  inbox.push(item);
  // On garde les 120 derniers messages, sans jamais jeter un message à traiter.
  while (inbox.length > INBOX_MAX) {
    const i = inbox.findIndex((m) => !(m.important && !m.read));
    inbox.splice(i < 0 ? 0 : i, 1);
  }
}

/** Un ou plusieurs messages du club, rangés dans la boîte de réception (et gardés dans g.notice, le dernier message). */
export function tell(g: Game, ...texts: (string | null | undefined)[]): void {
  const list = texts.map((t) => t?.trim()).filter((t): t is string => !!t);
  if (list.length === 0) return;
  g.notice = [g.notice, ...list].filter(Boolean).join(' ');
  if (g.userClubId < 0) return;
  for (const text of list) push(g, text);
}

/** Une actualité : rangée dans la boîte de réception, sans toucher g.notice. */
export function note(g: Game, ...texts: (string | null | undefined)[]): void {
  if (g.userClubId < 0) return;
  for (const t of texts) if (t?.trim()) push(g, t.trim());
}

/** Le résumé d'un match du club : il ouvre la journée dans la boîte de réception. */
export function summarize(g: Game, text: string): void {
  if (g.userClubId < 0) return;
  push(g, text, { summary: true });
}

export const unread = (g: Game): number => (g.inbox ?? []).filter((m) => !m.read).length;

/** Un message reste à traiter 2 journées au plus : une blessure d'un match, par exemple, est vite réglée. */
export const HANDLE_ROUNDS = 2;

/** Encore à traiter : important, pas encore lu, récent ; une offre déjà répondue (ou expirée) ne l'est plus. */
const stillToHandle = (g: Game, m: InboxItem): boolean =>
  !!m.important && !m.read && m.season === g.season && g.round - m.round <= HANDLE_ROUNDS && !(m.text.startsWith('Offre reçue') && !g.offer);

/** Les messages à traiter, du plus récent au plus ancien. */
export const toHandle = (g: Game): InboxItem[] => (g.inbox ?? []).filter((m) => stillToHandle(g, m)).reverse();

/** Marque les messages comme lus ; sans `all`, les messages encore à traiter le restent. */
export function markAllRead(g: Game, all = true): void {
  for (const m of g.inbox ?? []) if (all || !stillToHandle(g, m)) m.read = true;
}

export function markRead(g: Game, id: number): void {
  const m = (g.inbox ?? []).find((x) => x.id === id);
  if (m) m.read = true;
}

export type InboxKind = 'transferts' | 'equipe' | 'argent' | 'competitions';

/** Le sujet d'un message, pour le ranger et le filtrer. */
export function kindOf(m: InboxItem): InboxKind {
  const t = m.text;
  if (m.summary) return 'competitions';
  // Les défis de la période (voir period.ts) : leur annonce, leurs primes et leur bilan.
  if (/^Journées \d+ à \d+ : |^Défi réussi : |^Les trois défis de la période|^Fin de la période/.test(t)) return 'competitions';
  // La vie du staff (stages, candidats) concerne l'équipe, même quand le message parle d'un scout ou de mercato.
  if (/^Staff : /.test(t)) return 'equipe';
  if (/^Nouveau dans ton club/.test(t)) return 'equipe';
  // Le bilan d'un stage (voir camp.ts) concerne l'équipe, même quand il compte les recettes des matchs amicaux.
  if (/^Stage de (présaison|la trêve) terminé/.test(t)) return 'equipe';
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
