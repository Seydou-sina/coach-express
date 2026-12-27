// La carte du jeu : chaque section (Équipe, Marché, Staff, Gestion, Compétitions, Palmarès, Partie) et ses pages. C'est la
// seule liste : les onglets d'un grand écran et les tuiles d'un téléphone en sortent tous deux.
//
// Sur un grand écran, les pages d'une section tiennent en onglets, tous visibles. Sur un téléphone, huit onglets ne
// tiennent pas dans la largeur : la section s'ouvre sur ses tuiles (un pictogramme, un nom, ce qu'il y a à y voir), et
// chaque page a en tête un bouton de retour vers elles. Le bouton de la section, dans la barre du bas, y ramène toujours.

import { trustOf } from '../core/board';
import { expiring } from '../core/contracts';
import { inEuro } from '../core/euro';
import { formationName } from '../core/formations';
import { BADGES, WINTER_ROUND } from '../core/hooks';
import { standings } from '../core/league';
import { ultimatumOf } from '../core/owner';
import { STYLE_LABEL } from '../core/ratings';
import { sponsorsWaiting } from '../core/sponsors';
import { capacityOf } from '../core/stadium';
import { isWindowOpen, loanedIn, loanedOut } from '../core/transfers';
import type { Game } from '../core/types';
import { subOpen } from '../core/unlocks';
import { fmtMoney } from '../core/values';
import { useStore, type Screen } from '../store';
import { ordinal } from './bits';
import { Icon, useNarrow, type IconName } from './ds';
import { canTreat } from './gestion';

export type SectionScreen = 'squad' | 'market' | 'staff' | 'manage' | 'table' | 'trophy' | 'partie';
export const SECTION_LABEL: Record<SectionScreen, string> = {
  squad: 'Équipe', market: 'Marché', staff: 'Staff', manage: 'Gestion', table: 'Compétitions', trophy: 'Palmarès', partie: 'Partie',
};
export const isSection = (s: Screen): s is SectionScreen => s in SECTION_LABEL;

export interface SectionItem {
  id: string;
  /** Le nom de l'onglet (avec son compte, s'il en a un). */
  label: string;
  /** Le nom de la tuile, quand celui de l'onglet est trop long pour elle. */
  short?: string;
  icon: IconName;
  /** Ce qu'il y a à voir sur la page, en trois mots, sous le nom de la tuile. */
  note?: string;
  /** Quelque chose y attend l'entraîneur. */
  dot?: boolean;
}

/** Les pages d'une section, dans l'ordre. `keep` : la page ouverte, gardée même si le jeu ne l'a pas encore dévoilée. */
export function sectionItems(game: Game, screen: SectionScreen, keep?: string): SectionItem[] {
  const club = game.clubs[game.userClubId];
  const all = ((): SectionItem[] => {
    switch (screen) {
      case 'squad': {
        const ending = expiring(game).length;
        return [
          { id: 'compo', label: 'Composition', icon: 'pitch', note: formationName(club.tactic.formation) },
          { id: 'consignes', label: 'Consignes', icon: 'board', note: STYLE_LABEL[club.tactic.style] },
          { id: 'arretes', label: 'Coups de pied arrêtés', short: 'Coups arrêtés', icon: 'flag' },
          { id: 'vestiaire', label: 'Vestiaire', icon: 'heart' },
          { id: 'contrats', label: ending ? `Contrats (${ending} en fin)` : 'Contrats', short: 'Contrats', icon: 'doc', note: ending ? `${ending} en fin` : undefined, dot: ending > 0 && game.round >= WINTER_ROUND },
          { id: 'progression', label: 'Progression', icon: 'up' },
          { id: 'entrainement', label: 'Entraînement', icon: 'dumbbell' },
          { id: 'capacites', label: 'Capacités', icon: 'star' },
        ];
      }
      case 'market': {
        const loans = loanedOut(game).length + loanedIn(game).length;
        const finds = game.scouting.finds.length;
        const items: SectionItem[] = [
          { id: 'acheter', label: `Acheter (${game.market.length})`, short: 'Acheter', icon: 'cart', note: `${game.market.length} à vendre` },
          { id: 'libres', label: `Libres (${game.free.length})`, short: 'Joueurs libres', icon: 'users', note: `${game.free.length} sans club` },
          { id: 'vendre', label: 'Vendre', icon: 'euro' },
          { id: 'echanges', label: 'Échanges', icon: 'swap' },
          { id: 'prets', label: loans ? `Prêts (${loans})` : 'Prêts', short: 'Prêts', icon: 'clock', note: loans ? `${loans} en cours` : undefined },
          { id: 'scout', label: finds ? `Scout (${finds})` : 'Scout', short: 'Scout', icon: 'eye', note: finds ? `${finds} trouvé${finds > 1 ? 's' : ''}` : undefined, dot: finds > 0 },
          { id: 'mercato', label: 'Mercato', icon: 'calendar', note: isWindowOpen(game) ? 'ouvert' : 'fermé' },
        ];
        if (game.offer) items.push({ id: 'offre', label: 'Offre reçue', icon: 'mail', note: fmtMoney(game.offer.amount), dot: true });
        return items;
      }
      case 'manage': {
        const trust = trustOf(game);
        return [
          { id: 'direction', label: 'Direction', icon: 'target', note: `confiance ${trust}`, dot: trust < ultimatumOf(game) },
          { id: 'finances', label: 'Finances', icon: 'euro', note: fmtMoney(game.cash) },
          { id: 'sponsors', label: 'Sponsors', icon: 'gift', dot: sponsorsWaiting(game) },
          { id: 'stade', label: 'Stade', icon: 'stadium', note: `${capacityOf(game).toLocaleString('fr-FR')} places` },
          { id: 'supporters', label: 'Supporters', icon: 'fans', note: `humeur ${game.fans}` },
        ];
      }
      case 'staff': {
        const hurt = game.players.filter((p) => p.clubId === club.id && (p.out ?? 0) > 0).length;
        return [
          { id: 'staff', label: 'Le staff', icon: 'users' },
          { id: 'delegations', label: 'Délégations', icon: 'check' },
          { id: 'medical', label: 'Centre médical', icon: 'medic', note: hurt ? `${hurt} blessé${hurt > 1 ? 's' : ''}` : undefined, dot: canTreat(game) },
          { id: 'formation', label: 'Centre de formation', icon: 'cap', note: game.youth.length ? `${game.youth.length} à signer` : undefined, dot: game.youth.length > 0 },
        ];
      }
      case 'table': {
        const place = standings(game, club.division).findIndex((r) => r.clubId === club.id) + 1;
        return [
          { id: 'classement', label: 'Classement', icon: 'chart', note: ordinal(place) },
          { id: 'calendrier', label: 'Calendrier', icon: 'calendar' },
          { id: 'coupe', label: 'Coupe', icon: 'trophy' },
          { id: 'europe', label: "Coupe d'Europe", icon: 'globe', dot: inEuro(game) },
          { id: 'buteurs', label: 'Buteurs et notes', icon: 'ball' },
          { id: 'stats', label: 'Statistiques', icon: 'target' },
        ];
      }
      case 'trophy':
        return [
          { id: 'vitrine', label: 'Vitrine et saisons', short: 'Vitrine', icon: 'trophy' },
          { id: 'trophees', label: `Trophées (${game.badges.length}/${BADGES.length})`, short: 'Trophées', icon: 'star', note: `${game.badges.length} sur ${BADGES.length}` },
          { id: 'records', label: 'Records et légendes', short: 'Records', icon: 'chart' },
          { id: 'defis', label: 'Défis entre amis', short: 'Défis', icon: 'swap' },
        ];
      case 'partie':
        return [
          { id: 'sauvegarde', label: 'Sauvegarde', icon: 'doc' },
          { id: 'identite', label: 'Identité', icon: 'shirt' },
          { id: 'editeur', label: 'Éditeur', icon: 'globe' },
        ];
    }
  })();
  return all.filter((x) => x.id === keep || screen === 'trophy' || screen === 'partie' || screen === 'table' || subOpen(game, screen, x.id));
}

/**
 * Vrai quand la section s'ouvre sur ses tuiles : sur téléphone, tant qu'on n'a pas choisi une page (le bouton de la
 * section, dans la barre du bas, y ramène ; un lien vers une page précise l'ouvre directement).
 */
export function useHub(screen: Screen): boolean {
  const narrow = useNarrow();
  const hub = useStore((s) => s.hub[screen]);
  const sub = useStore((s) => s.sub[screen]);
  return narrow && isSection(screen) && (hub ?? sub === undefined);
}

/** Les tuiles d'une section : une par page, avec ce qu'il y a à y voir. */
export function SectionHub({ screen }: { screen: SectionScreen }) {
  const game = useStore((s) => s.game)!;
  const goSub = useStore((s) => s.goSub);
  const items = sectionItems(game, screen);
  return (
    <nav className="hub" aria-label={SECTION_LABEL[screen]}>
      <h2 className="hub-title">{SECTION_LABEL[screen]}</h2>
      <ul className="hub-grid">
        {items.map((t) => (
          <li key={t.id}>
            <button type="button" className={t.dot ? 'hub-tile has-dot' : 'hub-tile'} onClick={() => goSub(screen, t.id)}>
              <span className="hub-icon">
                <Icon name={t.icon} />
              </span>
              <strong>{t.short ?? t.label}</strong>
              {t.note && <span className="hub-note">{t.note}</span>}
              {t.dot && <span className="nav-dot" role="img" aria-label="à voir" />}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
