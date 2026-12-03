// La carte de fin de saison, à enregistrer ou à partager : le club, le verdict de la saison, ses chiffres et ses héros.
// Ici, seulement ce qu'elle dit ; le dessin est dans ui/seasonCard.tsx.

import { divisionAwards, seasonAwards } from './awards';
import { seasonOutcome, standings } from './game';
import { clubValue, valueGain } from './owner';
import type { Club, Game, SeasonSummary } from './types';
import { leagueName } from './countries';

export interface SeasonCard {
  club: Pick<Club, 'name' | 'short' | 'colors' | 'pattern'>;
  season: number;
  division: string;
  /** Le verdict en deux ou trois mots : « Champion ! », « Montée ! », « Maintien », « Descente ». */
  title: string;
  outcome: SeasonSummary['outcome'];
  /** « 2e sur 10 · 32 points ». */
  place: string;
  /** Les trophées gagnés cette saison (titre, Coupe, Coupe d'Europe, prix de la division). */
  honours: string[];
  /** Les chiffres, deux par deux. */
  figures: { label: string; value: string }[];
  /** Les héros de la saison : rôle et nom. */
  heroes: { label: string; name: string; detail: string }[];
}

const TITLE: Record<SeasonSummary['outcome'], string> = { champion: 'Champion !', promu: 'Montée !', maintenu: 'Maintien', relegue: 'Descente' };
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n > 1 ? many : one}`;
const money = (k: number): string => (Math.abs(k) >= 1000 ? `${(k / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M€` : `${Math.round(k).toLocaleString('fr-FR')} k€`);

/** Ce que dit la carte de la saison qui se termine (à appeler sur l'écran de fin de saison, avant la saison suivante). */
export function seasonCard(g: Game): SeasonCard {
  const me = g.userClubId;
  const club = g.clubs[me];
  const out = seasonOutcome(g);
  const table = standings(g, club.division);
  const row = table.find((r) => r.clubId === me)!;
  const { awards } = seasonAwards(g);
  const division = divisionAwards(g);

  const honours: string[] = [];
  if (out.outcome === 'champion') honours.push(`Champion de ${leagueName(g, club.division)}`);
  if (g.cupWins.includes(g.season)) honours.push('Vainqueur de la Coupe');
  if (g.euroWins.includes(g.season)) honours.push("Vainqueur de la Coupe d'Europe");
  const elected = division.awards.find((a) => a.id === 'best' && a.mine);
  if (elected) honours.push(`${elected.name}, joueur de la saison de la division`);
  const inEleven = division.eleven.filter((x) => x.mine).length;
  if (inEleven >= 2) honours.push(`${inEleven} joueurs dans le onze type de la division`);

  const value = clubValue(g).total;
  const gain = valueGain(g);
  const figures = [
    { label: 'Bilan', value: `${row.w} V · ${row.d} N · ${row.l} D` },
    { label: 'Buts', value: `${row.gf} pour · ${row.ga} contre` },
    { label: 'Supporters', value: `${g.fans}/100` },
    { label: 'Valeur du club', value: gain !== null && gain !== 0 ? `${money(value)} (${gain > 0 ? '+' : '−'}${money(Math.abs(gain))})` : money(value) },
  ];

  const heroes: SeasonCard['heroes'] = [];
  const pick = (id: string, label: string): void => {
    const a = awards.find((x) => x.id === id);
    if (a && !heroes.some((h) => h.name === a.name)) heroes.push({ label, name: a.name, detail: a.detail });
  };
  pick('best', 'Joueur de la saison');
  pick('scorer', 'Meilleur buteur');
  pick('young', 'Révélation');

  return {
    club: { name: club.name, short: club.short, colors: club.colors, pattern: club.pattern },
    season: g.season,
    division: leagueName(g, club.division),
    title: TITLE[out.outcome],
    outcome: out.outcome,
    place: `${out.position === 1 ? '1er' : `${out.position}e`} sur ${table.length} · ${plural(out.points, 'point')}`,
    honours,
    figures,
    heroes: heroes.slice(0, 3),
  };
}

/** Le nom du fichier de l'image : « coach-express-fc-sainte-orvane-saison-1.png ». */
export function seasonCardFile(card: SeasonCard): string {
  const club = card.club.name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `coach-express-${club}-saison-${card.season}.png`;
}

/** Le texte qui accompagne l'image quand on la partage. */
export const seasonCardText = (card: SeasonCard): string =>
  `${card.club.name}, saison ${card.season} : ${card.title.replace(/ !$/, '').toLowerCase()} en ${card.division} (${card.place}).`;
