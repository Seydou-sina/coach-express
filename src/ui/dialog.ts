// Les fenêtres ouvertes par-dessus l'écran (fiche d'un joueur, messages, négociations).

/**
 * Ouvre une fenêtre, toujours en haut de son contenu. Sans cela, le navigateur la fait défiler jusqu'à son premier
 * bouton : sur un téléphone, une fiche plus haute que l'écran s'ouvrait sur ses boutons du bas, le nom du joueur caché.
 */
export function openDialog(d: HTMLDialogElement): void {
  d.showModal();
  d.scrollTop = 0;
}
