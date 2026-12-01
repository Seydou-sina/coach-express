// Le mode capture : quand l'adresse porte « ?capture=<scène> », le jeu affiche un écran dans un état fixe (toujours le
// même, au pixel près), pour le photographier et le comparer d'une version à l'autre (« npm run captures »).
// Dans ce mode, le jeu ne lit ni n'écrit la vraie sauvegarde, et n'installe pas le service hors connexion.

/** La scène demandée dans l'adresse (« » : la liste des scènes) ; null hors du mode capture. */
export const CAPTURE: string | null = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('capture');
