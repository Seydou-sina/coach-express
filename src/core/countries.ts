// Les pays du monde : quatre championnats de 4 divisions de 10 clubs, aux clubs inventés dans de vraies villes
// (villes de la plus grande à la plus petite, préfixes de club, prénoms et noms propres à chaque pays ; pour chaque
// ville, les préfixes d'un vrai club sont écartés). Le pays du joueur porte les divisions 0 à 3 : toute la logique du championnat
// (classement, montées, coupe, objectifs, direction) ne voit que lui, comme avant. Les trois autres portent des numéros
// à part (10 à 13, 20 à 23, 30 à 33 : le rang du pays, puis la division), ignorés par défaut, comme les clubs étrangers
// inventés pour la Coupe d'Europe (division 9) ; ce qui doit les concerner les cherche exprès : leurs journées, leurs
// montées, la Coupe d'Europe, les transferts, les offres d'emploi.
//
// Changer de pays (une offre d'emploi à l'étranger) échange les numéros : le pays d'arrivée devient celui du joueur.

import { AVOID, CITIES, FIRST_NAMES, LAST_NAMES, PREFIXES } from './data';
import type { Game } from './types';

export type CountryId = 'fr' | 'es' | 'it' | 'de';
export const COUNTRY_IDS: CountryId[] = ['fr', 'es', 'it', 'de'];

export interface CountryData {
  id: CountryId;
  name: string;
  /** « en France », « en Espagne »… */
  in: string;
  /** Ce que le championnat ajoute au niveau de chaque division (un peu plus fort ici, un peu moins là). */
  strength: number;
  /** Ses villes, de la plus grande à la plus petite (autant qu'avant : le tirage du monde n'en dépend pas). */
  cities: readonly string[];
  prefixes: readonly string[];
  /** Pour une ville, les préfixes qu'y porte un vrai club (ou un nom trop proche) : jamais tirés pour elle. */
  avoid: Readonly<Record<string, readonly string[]>>;
  first: readonly string[];
  last: readonly string[];
}

export const COUNTRY: Record<CountryId, CountryData> = {
  fr: { id: 'fr', name: 'France', in: 'en France', strength: 0, cities: CITIES, prefixes: PREFIXES, avoid: AVOID, first: FIRST_NAMES, last: LAST_NAMES },
  es: {
    id: 'es', name: 'Espagne', in: 'en Espagne', strength: 1,
    cities: [
      'Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Zaragoza', 'Málaga', 'Murcia', 'Palma', 'Las Palmas', 'Bilbao',
      'Alicante', 'Córdoba', 'Valladolid', 'Vigo', 'Gijón', 'Vitoria', 'A Coruña', 'Granada', 'Elche', 'Oviedo',
      'Pamplona', 'Tenerife', 'Almería', 'Santander', 'San Sebastián', 'Cádiz', 'Getafe', 'Huelva', 'Salamanca', 'Albacete',
      'Castellón', 'Burgos', 'León', 'Tarragona', 'Girona', 'Logroño', 'Jaén', 'Leganés', 'Huesca', 'Ferrol',
    ],
    prefixes: ['Real', 'Atlético', 'Deportivo', 'Club', 'Racing', 'Unión', 'Sporting', 'CD', 'CF', 'UD'],
    avoid: {
      Madrid: ['Real', 'Atlético', 'Club', 'Racing', 'CF'],
      Barcelona: ['Real', 'Club', 'Deportivo', 'CF', 'Atlético'],
      Valencia: ['CF', 'UD'],
      Sevilla: ['Real', 'Atlético', 'CF'],
      Zaragoza: ['Real'],
      Málaga: ['CF', 'CD', 'Atlético'],
      Murcia: ['Real'],
      Palma: ['Real', 'Club', 'Deportivo', 'Atlético'],
      'Las Palmas': ['UD'],
      Bilbao: ['Atlético', 'Club'],
      Alicante: ['CF'],
      Córdoba: ['CF'],
      Valladolid: ['Real'],
      Vigo: ['Real', 'Club'],
      Gijón: ['Real', 'Sporting'],
      Vitoria: ['Deportivo'],
      'A Coruña': ['Real', 'Club', 'Deportivo'],
      Granada: ['CF'],
      Elche: ['CF'],
      Oviedo: ['Real'],
      Pamplona: ['Atlético', 'Club'],
      Tenerife: ['CD'],
      Almería: ['UD'],
      Santander: ['Real', 'Racing'],
      'San Sebastián': ['Real'],
      Cádiz: ['CF'],
      Getafe: ['CF'],
      Huelva: ['Real', 'Club'],
      Salamanca: ['UD'],
      Castellón: ['CD'],
      Burgos: ['CF'],
      León: ['Deportivo'],
      Tarragona: ['Club'],
      Girona: ['CF'],
      Logroño: ['CD', 'UD'],
      Jaén: ['Real'],
      Leganés: ['CD'],
      Ferrol: ['Racing'],
    },
    first: [
      'Álvaro', 'Iker', 'Sergio', 'Pablo', 'Javier', 'Diego', 'Raúl', 'Adrián', 'Hugo', 'Daniel', 'Marcos', 'Rubén',
      'Iván', 'Óscar', 'Mario', 'Alejandro', 'David', 'Carlos', 'Jorge', 'Gonzalo', 'Unai', 'Aitor', 'Mikel', 'Borja',
      'Nacho', 'Íñigo', 'Samuel', 'Ismael', 'Youssef', 'Moha',
    ],
    last: [
      'García', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Ruiz', 'Hernández', 'Jiménez', 'Díaz',
      'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Serrano',
      'Blanco', 'Molina', 'Morales', 'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Iglesias',
      'Medina', 'Garrido', 'Cortés', 'Castillo', 'Santos', 'Lozano',
    ],
  },
  it: {
    id: 'it', name: 'Italie', in: 'en Italie', strength: 1,
    cities: [
      'Roma', 'Milano', 'Napoli', 'Torino', 'Palermo', 'Genova', 'Bologna', 'Firenze', 'Bari', 'Catania',
      'Venezia', 'Verona', 'Messina', 'Padova', 'Trieste', 'Brescia', 'Parma', 'Taranto', 'Modena', 'Reggio Calabria',
      'Perugia', 'Livorno', 'Ravenna', 'Cagliari', 'Foggia', 'Salerno', 'Ferrara', 'Bergamo', 'Udine', 'Lecce',
      'Pescara', 'Monza', 'Como', 'Cosenza', 'Ascoli', 'Cremona', 'Frosinone', 'Empoli', 'Vicenza', 'La Spezia',
    ],
    prefixes: ['AC', 'US', 'SS', 'Inter', 'Juventina', 'Sporting', 'Virtus', 'Atletico', 'Pro', 'Calcio'],
    avoid: {
      Roma: ['SS', 'Atletico'],
      Milano: ['AC', 'Inter'],
      Napoli: ['SS', 'Calcio'],
      Torino: ['Juventina', 'Calcio', 'AC'],
      Palermo: ['US'],
      Bologna: ['Calcio'],
      Firenze: ['AC'],
      Bari: ['SS'],
      Catania: ['Calcio'],
      Venezia: ['AC'],
      Verona: ['Virtus'],
      Messina: ['AC'],
      Padova: ['Calcio'],
      Trieste: ['US'],
      Brescia: ['Calcio'],
      Parma: ['Calcio', 'AC'],
      Perugia: ['AC', 'Calcio'],
      Livorno: ['Calcio'],
      Cagliari: ['Calcio'],
      Foggia: ['Calcio', 'US'],
      Salerno: ['US'],
      Bergamo: ['Virtus'],
      Udine: ['Calcio'],
      Lecce: ['US'],
      Monza: ['AC'],
      Como: ['Calcio'],
      Cosenza: ['Calcio'],
      Ascoli: ['Calcio'],
      Cremona: ['US'],
      Frosinone: ['Calcio'],
      Vicenza: ['Calcio'],
      'La Spezia': ['Calcio'],
    },
    first: [
      'Matteo', 'Lorenzo', 'Giorgio', 'Alessandro', 'Francesco', 'Andrea', 'Marco', 'Luca', 'Davide', 'Simone', 'Federico',
      'Riccardo', 'Tommaso', 'Gabriele', 'Emanuele', 'Stefano', 'Nicolò', 'Filippo', 'Pietro', 'Daniele', 'Antonio',
      'Giuseppe', 'Salvatore', 'Fabio', 'Paolo', 'Manuel', 'Samuele', 'Edoardo', 'Kevin', 'Moussa',
    ],
    last: [
      'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo',
      'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro',
      'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone', 'Longo', 'Gentile', 'Martinelli', 'Vitale',
      'Lombardo', 'Serra', 'Coppola', 'De Santis', "D'Angelo", 'Marchetti',
    ],
  },
  de: {
    id: 'de', name: 'Allemagne', in: 'en Allemagne', strength: 0,
    cities: [
      'Berlin', 'Hamburg', 'München', 'Köln', 'Frankfurt', 'Stuttgart', 'Düsseldorf', 'Leipzig', 'Dortmund', 'Essen',
      'Bremen', 'Dresden', 'Hannover', 'Nürnberg', 'Duisburg', 'Bochum', 'Wuppertal', 'Bielefeld', 'Bonn', 'Münster',
      'Mannheim', 'Karlsruhe', 'Augsburg', 'Wiesbaden', 'Mönchengladbach', 'Gelsenkirchen', 'Aachen', 'Braunschweig', 'Kiel', 'Chemnitz',
      'Halle', 'Magdeburg', 'Freiburg', 'Krefeld', 'Mainz', 'Lübeck', 'Erfurt', 'Oberhausen', 'Rostock', 'Kassel',
    ],
    prefixes: ['FC', 'SV', 'VfB', 'TSV', 'Borussia', 'Eintracht', 'Fortuna', 'Union', 'SpVgg', 'Rot-Weiss'],
    avoid: {
      Berlin: ['Union', 'FC', 'Borussia'],
      Hamburg: ['SV', 'FC'],
      München: ['FC', 'TSV'],
      Köln: ['FC', 'Fortuna'],
      Frankfurt: ['Eintracht', 'Rot-Weiss'],
      Stuttgart: ['VfB'],
      Düsseldorf: ['Fortuna'],
      Leipzig: ['FC', 'VfB'],
      Dortmund: ['Borussia'],
      Essen: ['Rot-Weiss'],
      Bremen: ['SV'],
      Hannover: ['SV'],
      Nürnberg: ['FC'],
      Duisburg: ['SV'],
      Wuppertal: ['SV'],
      Mannheim: ['SV'],
      Augsburg: ['FC'],
      Wiesbaden: ['SV'],
      Mönchengladbach: ['Borussia'],
      Gelsenkirchen: ['FC'],
      Braunschweig: ['Eintracht'],
      Chemnitz: ['FC'],
      Halle: ['FC'],
      Magdeburg: ['FC'],
      Freiburg: ['FC'],
      Krefeld: ['FC'],
      Mainz: ['TSV'],
      Lübeck: ['VfB'],
      Erfurt: ['FC', 'Rot-Weiss'],
      Oberhausen: ['Rot-Weiss'],
      Rostock: ['FC'],
      Kassel: ['SV'],
    },
    first: [
      'Lukas', 'Jonas', 'Felix', 'Leon', 'Maximilian', 'Paul', 'Niklas', 'Tim', 'Jan', 'Moritz', 'Florian', 'Tobias', 'Julian',
      'Fabian', 'Kevin', 'Marcel', 'Dennis', 'Sebastian', 'Philipp', 'David', 'Kai', 'Nico', 'Timo', 'Malte', 'Lennart',
      'Emre', 'Kerem', 'Ali', 'Serge', 'Leroy',
    ],
    last: [
      'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Koch',
      'Richter', 'Bauer', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hofmann',
      'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Krause', 'Meier', 'Lehmann', 'Schmid', 'Schulze', 'Maier', 'Köhler',
      'Herrmann', 'König', 'Walter', 'Mayer', 'Huber', 'Kaiser', 'Fuchs',
    ],
  },
};

/** Le numéro de la division `tier` (0 : la première) du pays de rang `slot` (0 : celui du joueur). */
export const divisionCode = (slot: number, tier: number): number => (slot === 0 ? tier : 10 * slot + tier);
/** La division (0 : la première) d'un numéro de division, quel que soit le pays. */
export const tierOf = (division: number): number => (division >= 10 ? division % 10 : division);
/** Le rang du pays d'un numéro de division (0 : celui du joueur ; -1 : un club étranger inventé, hors championnat). */
export const slotOf = (division: number): number => (division >= 10 ? Math.floor(division / 10) : division < 4 ? 0 : -1);
/** Un club d'un championnat étranger (et non le pays du joueur, ni un club inventé pour la Coupe d'Europe). */
export const isAbroadDivision = (division: number): boolean => division >= 10;

/** Les pays de la partie, dans l'ordre de leurs numéros (le premier est celui du joueur). Une vieille partie n'a que la France. */
export const countriesOf = (g: Game): CountryId[] => g.countries ?? ['fr'];
/** Le pays du joueur. */
export const homeCountry = (g: Game): CountryData => COUNTRY[countriesOf(g)[0]];

/** Le nom d'origine d'une division (0 : la première). */
export const defaultLeagueName = (tier: number): string => `Division ${tier + 1}`;

/** Le nom d'une division, celui que lui a donné l'éditeur s'il y en a un (voir editor.ts) : « Division 2 ». */
export function leagueName(g: Game, division: number): string {
  const tier = tierOf(division);
  const slot = slotOf(division);
  const country = slot >= 0 ? countriesOf(g)[slot] : undefined;
  return (country && g.leagueNames?.[country]?.[tier]) || defaultLeagueName(tier);
}

/** Le nom d'une division, avec son pays quand ce n'est pas celui du joueur : « Division 2 · Espagne ». */
export function divisionName(g: Game, division: number): string {
  const slot = slotOf(division);
  const base = leagueName(g, division);
  return slot > 0 ? `${base} · ${COUNTRY[countriesOf(g)[slot]].name}` : base;
}

/**
 * Le joueur part entraîner dans le pays de rang `slot` : ce pays devient le sien (ses clubs prennent les divisions 0 à
 * 3), le sien part à sa place, avec son nom de pays. Les calendriers suivent. Appelé à l'intersaison, avant que les
 * calendriers de la saison suivante soient faits.
 */
export function moveHome(g: Game, slot: number): void {
  const countries = [...countriesOf(g)];
  if (slot <= 0 || slot >= countries.length || !g.abroad) return;
  const before = countries[0];
  for (const club of g.clubs) {
    if (club.division >= 0 && club.division < 4) {
      club.division = divisionCode(slot, club.division);
      club.country = COUNTRY[before].name;
    } else if (slotOf(club.division) === slot) {
      club.division = tierOf(club.division);
      delete club.country;
    }
  }
  [countries[0], countries[slot]] = [countries[slot], countries[0]];
  g.countries = countries;
  const fixtures = g.fixtures;
  g.fixtures = g.abroad[slot - 1].fixtures;
  g.abroad[slot - 1] = { fixtures };
}
