// Les derbys : contre le rival du club (voir hooks.ts) et contre les voisins de la même région. Un derby remplit le
// stade, double la prime de résultat et l'humeur des supporters, compte pour la direction, et chaque derby joué reste
// dans le palmarès.
//
// Un club n'a pas de champ « ville » : son nom est un préfixe suivi de sa ville (« Racing Brest »). On retrouve la ville
// à la fin du nom ; un club que l'éditeur a renommé sans ville connue n'a plus de voisins (son rival reste son rival).

import { COUNTRY, countriesOf, slotOf, type CountryId } from './countries';
import type { DerbyGame, Game } from './types';

/** Une région : le nom de son derby (« breton » : le derby breton) et ses villes. */
interface Region {
  derby: string;
  cities: readonly string[];
}

/** Les régions de chaque pays : toutes ses villes y sont, une ville seule dans sa région n'a pas de derby. */
export const REGIONS: Record<CountryId, readonly Region[]> = {
  fr: [
    { derby: 'parisien', cities: ['Paris'] },
    { derby: 'provençal', cities: ['Marseille', 'Nice', 'Toulon', 'Avignon'] },
    { derby: 'rhônalpin', cities: ['Lyon', 'Saint-Étienne', 'Grenoble', 'Clermont-Ferrand'] },
    { derby: 'occitan', cities: ['Toulouse', 'Montpellier', 'Perpignan', 'Nîmes'] },
    { derby: 'du Nord', cities: ['Lille', 'Lens', 'Valenciennes', 'Dunkerque', 'Amiens'] },
    { derby: 'aquitain', cities: ['Bordeaux', 'Pau', 'Bayonne', 'Limoges', 'Poitiers'] },
    { derby: 'breton', cities: ['Rennes', 'Nantes', 'Brest', 'Lorient'] },
    { derby: 'ligérien', cities: ['Angers', 'Le Mans', 'Tours', 'Orléans'] },
    { derby: "de l'Est", cities: ['Strasbourg', 'Nancy', 'Metz', 'Reims', 'Troyes', 'Besançon'] },
    { derby: 'normand', cities: ['Rouen', 'Le Havre', 'Caen'] },
    { derby: 'bourguignon', cities: ['Dijon', 'Auxerre'] },
    { derby: 'corse', cities: ['Ajaccio', 'Bastia'] },
  ],
  es: [
    { derby: 'madrilène', cities: ['Madrid', 'Getafe', 'Leganés'] },
    { derby: 'catalan', cities: ['Barcelona', 'Tarragona', 'Girona'] },
    { derby: 'du Levant', cities: ['Valencia', 'Alicante', 'Elche', 'Castellón', 'Murcia'] },
    { derby: 'andalou', cities: ['Sevilla', 'Málaga', 'Córdoba', 'Granada', 'Almería', 'Cádiz', 'Huelva', 'Jaén'] },
    { derby: "de l'Èbre", cities: ['Zaragoza', 'Huesca', 'Logroño'] },
    { derby: 'castillan', cities: ['Valladolid', 'Salamanca', 'Burgos', 'León', 'Albacete'] },
    { derby: 'canarien', cities: ['Las Palmas', 'Tenerife'] },
    { derby: 'basque', cities: ['Bilbao', 'Vitoria', 'San Sebastián', 'Pamplona'] },
    { derby: 'galicien', cities: ['Vigo', 'A Coruña', 'Ferrol'] },
    { derby: 'cantabrique', cities: ['Gijón', 'Oviedo', 'Santander'] },
    { derby: 'baléare', cities: ['Palma'] },
  ],
  it: [
    { derby: 'lombard', cities: ['Milano', 'Brescia', 'Bergamo', 'Monza', 'Como', 'Cremona'] },
    { derby: 'du Nord-Ouest', cities: ['Torino', 'Genova', 'La Spezia'] },
    { derby: 'vénète', cities: ['Venezia', 'Verona', 'Padova', 'Vicenza'] },
    { derby: 'du Frioul', cities: ['Trieste', 'Udine'] },
    { derby: 'émilien', cities: ['Bologna', 'Parma', 'Modena', 'Ferrara', 'Ravenna'] },
    { derby: 'toscan', cities: ['Firenze', 'Livorno', 'Empoli'] },
    { derby: 'du Centre', cities: ['Roma', 'Frosinone', 'Perugia'] },
    { derby: "de l'Adriatique", cities: ['Pescara', 'Ascoli'] },
    { derby: 'des Pouilles', cities: ['Bari', 'Taranto', 'Lecce', 'Foggia'] },
    { derby: 'de Campanie', cities: ['Napoli', 'Salerno'] },
    { derby: 'de Calabre', cities: ['Reggio Calabria', 'Cosenza'] },
    { derby: 'sicilien', cities: ['Palermo', 'Catania', 'Messina'] },
    { derby: 'sarde', cities: ['Cagliari'] },
  ],
  de: [
    { derby: 'de la Ruhr', cities: ['Dortmund', 'Essen', 'Duisburg', 'Bochum', 'Gelsenkirchen', 'Oberhausen'] },
    { derby: 'rhénan', cities: ['Köln', 'Düsseldorf', 'Bonn', 'Mönchengladbach', 'Aachen', 'Krefeld', 'Wuppertal'] },
    { derby: 'de Westphalie', cities: ['Bielefeld', 'Münster'] },
    { derby: 'du Nord', cities: ['Hamburg', 'Bremen', 'Kiel', 'Lübeck', 'Rostock'] },
    { derby: 'de Basse-Saxe', cities: ['Hannover', 'Braunschweig'] },
    { derby: 'bavarois', cities: ['München', 'Nürnberg', 'Augsburg'] },
    { derby: 'du Bade-Wurtemberg', cities: ['Stuttgart', 'Karlsruhe', 'Freiburg', 'Mannheim'] },
    { derby: 'de Hesse', cities: ['Frankfurt', 'Wiesbaden', 'Kassel', 'Mainz'] },
    { derby: "de l'Est", cities: ['Leipzig', 'Dresden', 'Chemnitz', 'Halle', 'Magdeburg', 'Erfurt'] },
    { derby: 'berlinois', cities: ['Berlin'] },
  ],
};

/** La ville d'un club de championnat, retrouvée à la fin de son nom ; null pour un club inventé ou renommé. */
export function cityOf(g: Game, clubId: number): { country: CountryId; city: string } | null {
  const c = g.clubs[clubId];
  if (!c) return null;
  const slot = slotOf(c.division);
  const country = slot >= 0 ? countriesOf(g)[slot] : undefined;
  if (!country) return null;
  const city = COUNTRY[country].cities.filter((x) => c.name === x || c.name.endsWith(` ${x}`)).sort((a, b) => b.length - a.length)[0];
  return city ? { country, city } : null;
}

/** La région d'un club, s'il en a une. */
export function regionOf(g: Game, clubId: number): Region | null {
  const at = cityOf(g, clubId);
  return at ? (REGIONS[at.country].find((r) => r.cities.includes(at.city)) ?? null) : null;
}

/** Deux clubs voisins : même pays, même région, deux villes différentes. */
export function neighbours(g: Game, a: number, b: number): boolean {
  if (a === b) return false;
  const [ca, cb] = [cityOf(g, a), cityOf(g, b)];
  if (!ca || !cb || ca.country !== cb.country || ca.city === cb.city) return false;
  return REGIONS[ca.country].some((r) => r.cities.includes(ca.city) && r.cities.includes(cb.city));
}

/** Le match du club contre ce club est un derby : c'est son rival, ou son voisin. */
export const isDerby = (g: Game, oppId: number): boolean =>
  g.userClubId >= 0 && oppId >= 0 && oppId !== g.userClubId && (oppId === g.rivalId || neighbours(g, g.userClubId, oppId));

/** Le nom du derby contre ce club : « Derby breton » entre voisins, « Derby » contre le rival d'ailleurs ; null sinon. */
export function derbyName(g: Game, oppId: number): string | null {
  if (!isDerby(g, oppId)) return null;
  const region = neighbours(g, g.userClubId, oppId) ? regionOf(g, oppId) : null;
  return region ? `Derby ${region.derby}` : 'Derby';
}

/** « derby du Nord », au milieu d'une phrase. */
export const derbyLower = (name: string): string => `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
/** « le derby breton », dans une phrase. */
export const derbyPhrase = (name: string): string => `le ${derbyLower(name)}`;

/** Les voisins du club du joueur, dans tous les championnats de son pays (pour les coupes aussi). */
export const neighboursOf = (g: Game): number[] => (g.userClubId < 0 ? [] : g.clubs.filter((c) => neighbours(g, g.userClubId, c.id)).map((c) => c.id));

/** Garde la trace d'un derby joué par le club, pour le palmarès. */
export function recordDerby(g: Game, oppId: number, gf: number, ga: number, home: boolean, cup?: boolean): void {
  if (!isDerby(g, oppId)) return;
  g.derbies = [...(g.derbies ?? []), { season: g.season, club: g.userClubId, opp: oppId, gf, ga, home, ...(cup ? { cup: true } : {}) }];
}

/** Le bilan des derbys du club du joueur contre ce club (victoires, nuls, défaites). */
export function derbyRecord(g: Game, oppId: number, club = g.userClubId): { w: number; d: number; l: number; games: DerbyGame[] } {
  const games = (g.derbies ?? []).filter((x) => x.club === club && x.opp === oppId);
  return {
    w: games.filter((x) => x.gf > x.ga).length,
    d: games.filter((x) => x.gf === x.ga).length,
    l: games.filter((x) => x.gf < x.ga).length,
    games,
  };
}

/** Les derbys du palmarès, regroupés par adversaire (clubs que le joueur a dirigés compris), du plus joué au moins joué. */
export function derbyHistory(g: Game): { club: number; opp: number; w: number; d: number; l: number; best: DerbyGame | null; games: DerbyGame[] }[] {
  const keys = [...new Set((g.derbies ?? []).map((x) => `${x.club}:${x.opp}`))];
  return keys
    .map((k) => {
      const [club, opp] = k.split(':').map(Number);
      const r = derbyRecord(g, opp, club);
      const wins = r.games.filter((x) => x.gf > x.ga);
      const best = wins.sort((a, b) => b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || b.season - a.season)[0] ?? null;
      return { club, opp, ...r, best };
    })
    .sort((a, b) => b.games.length - a.games.length || a.opp - b.opp);
}
