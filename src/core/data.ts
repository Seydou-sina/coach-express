// De vraies villes, des clubs inventés : aucun vrai club, aucun vrai joueur. Le nom d'un club est un préfixe suivi de
// sa ville (« Racing Marseille ») ; pour chaque ville, les préfixes que porte un vrai club (« Olympique » à Marseille)
// sont écartés, si bien qu'aucun nom n'est celui d'un vrai club.

/** Les villes de France, de la plus grande à la plus petite : les grandes commencent dans les premières divisions. */
export const CITIES = [
  'Paris', 'Marseille', 'Lyon', 'Toulouse', 'Lille', 'Bordeaux', 'Nice', 'Nantes', 'Strasbourg', 'Montpellier',
  'Rennes', 'Grenoble', 'Rouen', 'Toulon', 'Saint-Étienne', 'Tours', 'Nancy', 'Metz', 'Clermont-Ferrand', 'Reims',
  'Le Havre', 'Orléans', 'Dijon', 'Angers', 'Brest', 'Caen', 'Le Mans', 'Lens', 'Avignon', 'Limoges',
  'Amiens', 'Perpignan', 'Besançon', 'Valenciennes', 'Nîmes', 'Poitiers', 'Pau', 'Lorient', 'Bayonne', 'Dunkerque',
  'Troyes', 'Ajaccio', 'Auxerre', 'Bastia',
];

export const PREFIXES = ['FC', 'AS', 'US', 'Olympique', 'Racing', 'Stade', 'Étoile', 'Sporting', 'Union', 'Avenir'];

/** Les préfixes qu'un vrai club de la ville porte déjà (ou un nom trop proche) : jamais tirés pour elle. */
export const AVOID: Readonly<Record<string, readonly string[]>> = {
  Paris: ['FC', 'Racing', 'Stade', 'Étoile', 'Olympique'],
  Marseille: ['Olympique', 'US'],
  Lyon: ['Olympique', 'FC', 'AS'],
  Toulouse: ['FC', 'Stade'],
  Lille: ['Olympique', 'Sporting'],
  Bordeaux: ['FC', 'Union', 'Stade'],
  Nice: ['Olympique', 'Racing'],
  Nantes: ['FC'],
  Strasbourg: ['Racing', 'AS'],
  Rennes: ['Stade'],
  Grenoble: ['FC'],
  Rouen: ['FC', 'US'],
  Toulon: ['Sporting', 'Racing'],
  'Saint-Étienne': ['AS'],
  Tours: ['FC'],
  Nancy: ['AS'],
  Metz: ['FC'],
  'Clermont-Ferrand': ['AS'],
  Reims: ['Stade'],
  Orléans: ['US'],
  Dijon: ['FC'],
  Angers: ['Sporting'],
  Brest: ['Stade'],
  Caen: ['Stade'],
  'Le Mans': ['FC', 'US'],
  Lens: ['Racing'],
  Limoges: ['FC'],
  Amiens: ['Sporting'],
  Perpignan: ['US'],
  Besançon: ['Racing'],
  Valenciennes: ['FC', 'US'],
  Nîmes: ['Olympique'],
  Poitiers: ['Stade'],
  Pau: ['FC'],
  Lorient: ['FC'],
  Dunkerque: ['US'],
  Troyes: ['AS'],
  Ajaccio: ['FC'],
  Bastia: ['Sporting'],
};

export const COLORS: [string, string][] = [
  ['#e63946', '#ffffff'], ['#1d4ed8', '#ffffff'], ['#f59e0b', '#1f2937'], ['#10b981', '#ffffff'],
  ['#7c3aed', '#ffffff'], ['#111827', '#f59e0b'], ['#ffffff', '#1d4ed8'], ['#0ea5e9', '#0b1f33'],
  ['#be123c', '#fde68a'], ['#065f46', '#fbbf24'], ['#f97316', '#111827'], ['#ffffff', '#b91c1c'],
  ['#1e3a8a', '#f87171'], ['#facc15', '#1e3a8a'], ['#db2777', '#ffffff'], ['#334155', '#7dd3fc'],
  ['#7f1d1d', '#93c5fd'], ['#14b8a6', '#042f2e'], ['#a3e635', '#14532d'], ['#ffffff', '#111827'],
];

export const FIRST_NAMES = [
  'Lucas', 'Hugo', 'Enzo', 'Mathis', 'Nolan', 'Théo', 'Malik', 'Yanis', 'Ibrahim', 'Moussa',
  'Karim', 'Sofiane', 'Amadou', 'Ousmane', 'Mamadou', 'Cheikh', 'Idriss', 'Rayan', 'Nabil', 'Samir',
  'Bilal', 'Youssef', 'Antoine', 'Julien', 'Maxime', 'Baptiste', 'Clément', 'Romain', 'Florian', 'Kévin',
  'Dylan', 'Jordan', 'Loïc', 'Gaël', 'Yann', 'Erwan', 'Tiago', 'Diego', 'Mateo', 'Luca',
  'Marco', 'Rafael', 'Pablo', 'Léo', 'Noah', 'Adam', 'Gabriel', 'Arthur', 'Jules', 'Sacha',
  'Evan', 'Tom', 'Axel', 'Abdoulaye', 'Seydou', 'Lassana', 'Issa', 'Aliou', 'Quentin', 'Valentin',
];

export const LAST_NAMES = [
  'Martin', 'Bernard', 'Dubois', 'Moreau', 'Laurent', 'Girard', 'Roux', 'Fournier', 'Morel', 'Lambert',
  'Fontaine', 'Chevalier', 'Robin', 'Masson', 'Garnier', 'Faure', 'Blanchard', 'Guérin', 'Boyer', 'Perrin',
  'Diallo', 'Traoré', 'Koné', 'Camara', 'Sylla', 'Touré', 'Keita', 'Bamba', 'Sow', 'Ndiaye',
  'Diop', 'Fofana', 'Sangaré', 'Coulibaly', 'Benali', 'Haddad', 'Mansouri', 'Belkacem', 'Bouzid', 'Amrani',
  'Cherif', 'Ferreira', 'Da Costa', 'Lopes', 'Mendes', 'Garcia', 'Navarro', 'Romano', 'Moretti', 'Vidal',
  'Le Gall', 'Kerbrat', 'Guillou', 'Marchand', 'Renard', 'Leclerc', 'Picard', 'Barbier', 'Carpentier', 'Aubert',
  'Collet', 'Delmas', 'Vasseur', 'Pradel', 'Lacombe', 'Tessier', 'Bonnet', 'Rivière', 'Charpentier', 'Maillard',
  'Doumbia', 'Sissoko', 'Dembaga', 'Kanouté', 'Baldé', 'Saïdi', 'Ziani', 'Oliveira', 'Santos', 'Ruiz',
];
