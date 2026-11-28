// Les réglages du noyau spatial qui servent au calibrage (étape 6) : on les ajuste pour que le noyau retrouve la
// référence du moteur actuel (tools/reference.json). L'outil « npm run calibrate » mesure l'écart ; ses valeurs
// d'essai se passent avec « -- --set skill=3,home=0.03 ».

export const TUNE = {
  /**
   * Le poids du niveau : à 1, les qualités d'un joueur suivent directement ses notes ; au-dessus, l'écart entre un bon et
   * un moins bon joueur est amplifié (un meilleur effectif gagne plus souvent).
   */
  skill: 3,
  /** L'avantage du terrain : ce que l'équipe à domicile gagne sur chacune de ses qualités (de 0 à 1). */
  home: 0.03,
  /** L'imprécision de base d'un tir : plus elle est grande, moins de tirs sont cadrés. */
  shotSpread: 0.4,
  /** La chance de base qu'un gardien arrête un tir cadré à sa portée, et ce qu'y ajoutent ses arrêts (note de 0 à 1). */
  saveBase: 0.68,
  saveKeep: 0.5,
  /** En dessous de cette chance de marquer, on ne tente pas sa chance (25 mètres environ). */
  shotMin: 0.028,
  /** Ce que vaut la passe en profondeur aux yeux du passeur, par rapport à ce qu'il en estime (0 : il n'en joue jamais). */
  through: 1,
};

/**
 * Une qualité (de 0 à 1) : la note du joueur comparée à la moyenne des titulaires du match (`centre`), l'écart amplifié
 * selon le poids du niveau, avec un bonus éventuel. Comme dans le moteur actuel, seul l'écart entre les équipes compte :
 * deux clubs de Division 1 jouent comme deux clubs de Division 4, et la meilleure des deux l'emporte plus souvent.
 */
export const ability = (v: number, centre = 0.5, bonus = 0): number =>
  Math.min(0.97, Math.max(0.05, 0.5 + (v - centre) * TUNE.skill + bonus));
