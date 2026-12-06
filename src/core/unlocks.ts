// Le jeu se dévoile petit à petit pendant la première saison : au début, le match, l'équipe, le classement et le
// calendrier ; puis, match après match, le marché, la gestion, le staff, les sponsors, le scout… Chaque partie qui
// s'ouvre est annoncée sur l'écran du club. Rien n'est perdu : tout reste joignable par la boîte de réception, et un
// bouton ouvre tout d'un coup. Dès la deuxième saison (et dans les parties commencées avant), tout est ouvert.

import type { Game } from './types';

export type FeatureKey =
  | 'market' | 'manage' | 'trophy'
  | 'progression' | 'contrats' | 'vestiaire'
  | 'echanges' | 'prets' | 'scout' | 'mercato'
  | 'staff' | 'stade' | 'sponsors';

export interface Feature {
  key: FeatureKey;
  /** Matchs joués à la tête du club à partir desquels la partie s'ouvre. */
  at: number;
  title: string;
  /** Ce qu'on y fait, en une phrase. */
  text: string;
  /** L'écran (et le sous-onglet) où elle mène. */
  screen: 'market' | 'manage' | 'squad' | 'staff' | 'trophy';
  sub?: string;
}

/** Dans l'ordre où elles s'ouvrent. */
export const FEATURES: Feature[] = [
  { key: 'market', at: 1, title: 'Le marché', text: 'Achète des renforts, signe des joueurs libres, vends ceux qui ne jouent pas.', screen: 'market', sub: 'acheter' },
  { key: 'manage', at: 1, title: 'La gestion du club', text: 'Ta caisse, ce qu’elle rapporte et ce qu’elle coûte, la direction et ses objectifs.', screen: 'manage', sub: 'finances' },
  { key: 'progression', at: 2, title: 'La progression des joueurs', text: 'La jauge de chaque joueur, son axe de travail, les reconversions de poste, et les capacités à apprendre.', screen: 'squad', sub: 'progression' },
  { key: 'staff', at: 2, title: 'Le staff et les bâtiments', text: 'Engage ton staff, confie-lui des tâches, et agrandis le centre médical et le centre de formation.', screen: 'staff', sub: 'staff' },
  { key: 'sponsors', at: 3, title: 'Les sponsors', text: 'Trois offres pour ton maillot : un fixe sûr, ou des primes si tu vises haut.', screen: 'manage', sub: 'sponsors' },
  { key: 'stade', at: 3, title: 'Le stade', text: 'Agrandis ton stade, ajoute des places VIP et des loges : plus de recettes à chaque match à domicile.', screen: 'manage', sub: 'stade' },
  { key: 'vestiaire', at: 3, title: 'Le vestiaire', text: 'Ses cadres, son ambiance et sa cohésion, qui compte en match.', screen: 'squad', sub: 'vestiaire' },
  { key: 'trophy', at: 3, title: 'Le palmarès', text: 'Tes trophées, tes records, l’histoire de tes saisons, et les défis entre amis.', screen: 'trophy' },
  { key: 'scout', at: 4, title: 'Le scout', text: 'Envoie un scout à l’étranger : il revient avec des pépites et des joueurs à recruter.', screen: 'market', sub: 'scout' },
  { key: 'contrats', at: 4, title: 'Les contrats', text: 'Prolonge tes joueurs avant qu’ils ne partent libres, avec primes et clauses.', screen: 'squad', sub: 'contrats' },
  { key: 'echanges', at: 5, title: 'Les échanges', text: 'Échange un de tes joueurs contre celui d’un autre club, avec un complément si besoin.', screen: 'market', sub: 'echanges' },
  { key: 'prets', at: 5, title: 'Les prêts', text: 'Prête un jeune pour qu’il joue ailleurs, ou emprunte un joueur avec option d’achat.', screen: 'market', sub: 'prets' },
  { key: 'mercato', at: 5, title: 'Le journal du mercato', text: 'Tous les transferts de la saison, ceux de ton rival compris.', screen: 'market', sub: 'mercato' },
];

/** Matchs joués à partir desquels tout est ouvert. */
export const ALL_OPEN = Math.max(...FEATURES.map((f) => f.at));

/** Les sous-onglets de chaque écran qui ne s'ouvrent qu'en chemin, et la partie dont ils dépendent. */
export const SUB_FEATURE: Partial<Record<string, Partial<Record<string, FeatureKey>>>> = {
  market: { echanges: 'echanges', prets: 'prets', scout: 'scout', mercato: 'mercato' },
  squad: { progression: 'progression', contrats: 'contrats', vestiaire: 'vestiaire', entrainement: 'staff', capacites: 'progression' },
  manage: { stade: 'stade', sponsors: 'sponsors' },
};
/** Les écrans principaux qui ne s'ouvrent qu'en chemin. */
export const SCREEN_FEATURE: Partial<Record<string, FeatureKey>> = { market: 'market', manage: 'manage', staff: 'staff', trophy: 'trophy' };

/** Tout est-il ouvert ? Oui dès la deuxième saison, une fois le dévoilement passé, ou si le joueur l'a demandé. */
export const allOpen = (g: Game): boolean => !!g.unlockAll || g.history.length > 0 || g.season > 1 || g.records.played >= ALL_OPEN;

export function isOpen(g: Game, key: FeatureKey): boolean {
  if (allOpen(g)) return true;
  const f = FEATURES.find((x) => x.key === key);
  return !f || g.records.played >= f.at;
}

/** Un écran principal est-il ouvert ? */
export const screenOpen = (g: Game, screen: string): boolean => {
  const key = SCREEN_FEATURE[screen];
  return !key || isOpen(g, key);
};
/** Un sous-onglet est-il ouvert ? (Ce qui n'est pas dans la liste l'est toujours.) */
export const subOpen = (g: Game, screen: string, sub: string): boolean => {
  const key = SUB_FEATURE[screen]?.[sub];
  return !key || isOpen(g, key);
};

/** Ce qui s'est ouvert au dernier match joué : à annoncer sur l'écran du club. Vide si rien, ou si tout est ouvert d'avance. */
export function justOpened(g: Game): Feature[] {
  if (g.unlockAll || g.history.length > 0 || g.season > 1) return [];
  return FEATURES.filter((f) => f.at === g.records.played);
}

/** Ce qui reste à découvrir, et dans combien de matchs la prochaine partie s'ouvre. */
export function nextOpening(g: Game): { in: number; features: Feature[] } | null {
  if (allOpen(g)) return null;
  const next = FEATURES.filter((f) => f.at > g.records.played);
  if (next.length === 0) return null;
  const at = Math.min(...next.map((f) => f.at));
  return { in: at - g.records.played, features: next.filter((f) => f.at === at) };
}

/** Le message de la boîte de réception, quand une partie s'ouvre. */
export function openingNote(g: Game): string | null {
  const opened = justOpened(g);
  return opened.length > 0 ? `Nouveau dans ton club : ${opened.map((f) => f.title.toLowerCase()).join(', ')}.` : null;
}

/** Ouvre tout d'un coup. */
export function openAll(g: Game): void {
  g.unlockAll = true;
}
