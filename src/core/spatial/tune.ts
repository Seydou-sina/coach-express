// Les réglages du noyau spatial qui servent au calibrage (étape 6) : on les ajuste pour que le noyau retrouve la
// référence du moteur actuel (tools/reference.json). L'outil « npm run calibrate » mesure l'écart ; ses valeurs
// d'essai se passent avec « -- --set skill=3,home=0.03 ».

export const TUNE = {
  /**
   * Le poids du niveau : à 1, les qualités d'un joueur suivent directement ses notes ; au-dessus, l'écart entre un bon et
   * un moins bon joueur est amplifié (un meilleur effectif gagne plus souvent).
   */
  skill: 2.55,
  /** L'avantage du terrain : ce que l'équipe à domicile gagne sur chacune de ses qualités (de 0 à 1). */
  home: 0.018,
  /** L'imprécision de base d'un tir : plus elle est grande, moins de tirs sont cadrés. */
  shotSpread: 0.82,
  /**
   * La chance qu'un gardien moyen arrête un tir cadré à sa portée (avant la force du tir et sa distance), et ce qu'y
   * changent ses réflexes, d'un gardien faible (qualité 0) à un très bon (1). Avant, la chance d'arrêt butait contre son
   * plafond quel que soit le gardien : sa qualité ne comptait presque pas.
   */
  saveBase: 0.995,
  saveKeep: 0.4,
  /** En dessous de cette chance de marquer, on ne tente pas sa chance (un peu plus loin pour une équipe impatiente, ou face à un bloc regroupé). */
  shotMin: 0.135,
  /** Ce que vaut la passe en profondeur aux yeux du passeur, par rapport à ce qu'il en estime (0 : il n'en joue jamais). */
  through: 1,
  /** Ce que vaut le centre aux yeux du centreur, par rapport à ce qu'il en estime (0 : il n'en joue jamais). */
  cross: 1.9,
  /** La part de l'espace laissé devant la défense adverse que l'équipe qui a le ballon vient occuper (0 : elle ne monte pas). */
  squeeze: 0.7,
  /**
   * L'impatience : après `patience` secondes de possession, l'équipe qui a le ballon craint de moins en moins de le
   * perdre, garde moins le ballon et tente sa chance de plus loin ; au bout du double, au plus fort (`eager` : la part
   * de la crainte qu'elle perd alors).
   */
  patience: 12,
  eager: 0.6,
  /**
   * L'état du score, en fin de match (de la 55e à la 80e minute, de plus en plus) : l'équipe menée monte et prend des
   * risques, celle qui mène ferme le jeu. `urgency` : de combien de mètres l'équipe menée monte quand elle attaque, au
   * plus fort (celle qui mène recule de la moitié).
   */
  urgency: 3,
  /**
   * Une défense haute tient sa ligne quand le porteur est pressé : ses défenseurs ne descendent pas sous une hauteur qui
   * suit le ballon (`hold` : la part de la distance du ballon à son but), plutôt que de suivre les attaquants dans leur dos.
   */
  hold: 0.38,
  /** Face à un bloc regroupé devant son but, on tente sa chance de plus loin : la part du seuil de tir qu'on abandonne alors. */
  longShot: 0.15,
  /** Le goût du risque d'une équipe de possession, par rapport à une équipe sans style (1) : au-dessous, elle craint davantage de perdre le ballon. */
  possRisk: 1.3,
  /** Le temps (secondes) qu'un joueur d'une équipe de possession que personne ne presse prend avant de rejouer. */
  possTempo: 0.7,
  /** De combien de mètres l'équipe impatiente monte en plus, au plus fort de son impatience. */
  surge: 8,
  /** La chance de base qu'un défenseur au contact prenne le ballon au porteur (avant l'écart entre son tacle et le toucher de balle du porteur). */
  duel: 0.3,
  /**
   * Les corners (une dizaine par match dans le vrai football) : la part des tirs contrés qui filent derrière la ligne (`deflect`), des parades près de la ligne
   * détournées au-dessus de la barre (`tipOver`), et des têtes défensives près de son but qui ne font qu'effleurer le
   * ballon (`glance`).
   */
  deflect: 0.75,
  tipOver: 0.85,
  glance: 0.55,
  /** La chance de base de l'attaquant dans un duel aérien sur un centre (avant l'écart entre les joueurs). */
  aerial: 0.36,
  /** La part des centres au ras du sol, interceptés par un défenseur près de son but, qu'il dévie derrière sa ligne. */
  crossBlock: 0.65,
  /** L'imprécision de base d'une tête au but : une tête est moins précise qu'un tir du pied. */
  headSpread: 0.95,
  /** La chance de marquer (selon la position) au-dessous de laquelle un attaquant qui gagne un centre en l'air l'amortit plutôt que de tenter sa tête. */
  headMin: 0.16,
  /**
   * L'écran du receveur : la part du danger d'un marqueur placé dans le dos du receveur que le passeur ne compte plus (0 :
   * il le compte comme s'il pouvait couper la passe aux pieds du receveur, ce qui faisait écarter presque toute passe
   * vers un joueur marqué ; 1 : il ne le compte plus du tout, le contrôle disputé étant déjà dans la chance de contrôler).
   */
  screen: 1,
  /** La prudence d'un défenseur dans sa propre surface, où la faute coûte un penalty : la part de ses fautes qu'il y commet encore. */
  boxFoul: 0.12,
  /** La chance que l'arbitre expulse le dernier défenseur qui fauche un attaquant lancé vers le but, hors de sa surface. */
  lastMan: 0.15,
  /** L'hésitation de l'arbitre à sortir un second carton jaune (donc un rouge) : la part de sa sévérité habituelle. */
  secondYellow: 0.32,
  /** La part des fautes qui blessent leur victime (avant l'effet du centre médical et du kiné). */
  hurt: 0.022,
  /** La part des tirs qu'un tireur moyen place du côté ouvert du but, loin du gardien (un très bon finisseur : 25 points de plus). */
  placed: 0.3,
  /** La force de la transition d'une équipe de contre-attaque (de 0 à 1) : sa passe en profondeur vaut d'autant plus juste après la récupération. */
  counter: 1,
  /** Les secondes qui suivent une récupération du ballon : le moment de la contre-attaque. */
  counterTime: 6,
  /**
   * Ce que vaut, aux yeux du passeur, un coureur lancé seul dans le dos de la défense : la part de la menace d'un ballon à
   * l'entrée de la surface (doublée juste après une récupération, pour une équipe de contre-attaque).
   */
  breakaway: 0.35,
  /** Un pressing bas : à quelle distance (mètres) le joueur qui sort tient le porteur, une fois qu'il est assez près de son but. */
  lowGap: 2.6,
  /** L'avantage de style : ce que gagne sur chacune de ses qualités l'équipe dont le style bat celui de l'adversaire (de 0 à 1). */
  styleEdge: 0.09,
  /** Une défense basse : de combien de mètres le bloc recule, et combien il se resserre (1 : les places de la formation). */
  lowLine: 3,
  lowCompact: 0.8,
  /** Face à une équipe de contre-attaque : la part de sa montée habituelle (`squeeze`) que garde l'équipe qui a le ballon. */
  wary: 0.15,
};

/**
 * Une qualité (de 0 à 1) : la note du joueur comparée à la moyenne des titulaires du match (`centre`), l'écart amplifié
 * selon le poids du niveau, avec un bonus éventuel. Comme dans le moteur actuel, seul l'écart entre les équipes compte :
 * deux clubs de Division 1 jouent comme deux clubs de Division 4, et la meilleure des deux l'emporte plus souvent.
 */
export const ability = (v: number, centre = 0.5, bonus = 0): number =>
  Math.min(0.97, Math.max(0.05, 0.5 + (v - centre) * TUNE.skill + bonus));
