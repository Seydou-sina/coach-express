// Les pays du monde : quatre championnats de 4 divisions de 10 clubs, aux noms inventés (villes, préfixes de club,
// prénoms et noms propres à chaque pays). Le pays du joueur porte les divisions 0 à 3 : toute la logique du championnat
// (classement, montées, coupe, objectifs, direction) ne voit que lui, comme avant. Les trois autres portent des numéros
// à part (10 à 13, 20 à 23, 30 à 33 : le rang du pays, puis la division), ignorés par défaut, comme les clubs étrangers
// inventés pour la Coupe d'Europe (division 9) ; ce qui doit les concerner les cherche exprès : leurs journées, leurs
// montées, la Coupe d'Europe, les transferts, les offres d'emploi.
//
// Changer de pays (une offre d'emploi à l'étranger) échange les numéros : le pays d'arrivée devient celui du joueur.

import { CITIES, FIRST_NAMES, LAST_NAMES, PREFIXES } from './data';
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
  cities: readonly string[];
  prefixes: readonly string[];
  first: readonly string[];
  last: readonly string[];
}

export const COUNTRY: Record<CountryId, CountryData> = {
  fr: { id: 'fr', name: 'France', in: 'en France', strength: 0, cities: CITIES, prefixes: PREFIXES, first: FIRST_NAMES, last: LAST_NAMES },
  es: {
    id: 'es', name: 'Espagne', in: 'en Espagne', strength: 1,
    cities: [
      'Valdemora', 'San Lorián', 'Almendral', 'Torreclara', 'Villarosa', 'Puerto Alcázar', 'Montesol', 'Riobravo',
      'Santa Olaya', 'Castrovento', 'Peñaluna', 'Alcarria Alta', 'Fuenterrubia', 'Navalmonte', 'Sierramar', 'Villasol',
      'Campo Dorado', 'Arenablanca', 'Monteluz', 'Valdehierro', 'Robledal', 'Puenteclaro', 'Alhamar', 'Los Pinarejos',
      'Montesalvo', 'Cuevasol', 'Valdecielo', 'Santamar', 'Lomaverde', 'Riosereno', 'Belmonte del Mar', 'Cerroazul',
      'Vallehondo', 'Aguasantas', 'Miravalle', 'Palomarejo', 'Oliveral', 'San Bartolo del Monte', 'Ventisca', 'Altaluz',
    ],
    prefixes: ['Real', 'Atlético', 'Deportivo', 'Club', 'Racing', 'Unión', 'Sporting', 'CD', 'CF', 'UD'],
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
      'Castelvecchio', 'Bellaterra', 'Montefiore', 'Valdarna', 'Roccadoro', 'Porto Lucente', 'San Vitaliano', 'Torrebruna',
      'Villafranca Alta', 'Campobello', 'Monteverde', 'Acquaviva Nuova', 'Pietralunga', 'Santa Coralia', 'Valbrenta',
      'Collealto', 'Fontechiara', 'Rivadoro', 'Castelmare', 'Borgolieto', 'Lagobianco', 'Serravalle Nuova', 'Montemarino',
      'Ponteluna', 'Sassoferro', 'Vallescura', 'Casalverde', 'Rocchetta Blu', 'Poggiorosso', 'Terranova Alta',
      'Marina di Corvo', 'San Leucio Alto', 'Belvento', 'Calascura', 'Fiumerosso', 'Cortenova', 'Pianobello', 'Montesole',
      'Valdolce', 'Isolalba',
    ],
    prefixes: ['AC', 'US', 'SS', 'Inter', 'Juventina', 'Sporting', 'Virtus', 'Atletico', 'Pro', 'Calcio'],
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
      'Kaltenfeld', 'Mühlenbach', 'Steinhagen am See', 'Rosenwald', 'Eichenhorst', 'Lindenhall', 'Waldkronen', 'Grünsee',
      'Hohenstadt', 'Sonnenfeld', 'Birkenheim', 'Falkenau', 'Bergkirchen', 'Tannenbrück', 'Weidenstadt', 'Ostermark',
      'Silberau', 'Kronfeld', 'Ahrental', 'Felsburg', 'Holzbrück', 'Lerchenfeld', 'Moosbach', 'Brunnstadt', 'Rabenhorst',
      'Eisenthal', 'Wolkenberg', 'Seeburg am Rhein', 'Dornbusch', 'Kalkheim', 'Reichenau Nord', 'Blumenhall', 'Nebelstedt',
      'Sturmfeld', 'Hagenbrück', 'Erlenhorst', 'Wiesenau', 'Morgenstadt', 'Schattenfeld', 'Goldwiesen',
    ],
    prefixes: ['FC', 'SV', 'VfB', 'TSV', 'Borussia', 'Eintracht', 'Fortuna', 'Union', 'SpVgg', 'Rot-Weiss'],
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
