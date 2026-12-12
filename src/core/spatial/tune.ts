// Les réglages du noyau spatial qui servent au calibrage (étape 6) : on les ajuste pour que le noyau retrouve la
// référence du moteur actuel (tools/reference.json). L'outil « npm run calibrate » mesure l'écart ; ses valeurs
// d'essai se passent avec « -- --set skill=3,home=0.03 ».

export const TUNE = {
  /**
   * Le poids du niveau : à 1, les qualités d'un joueur suivent directement ses notes ; au-dessus, l'écart entre un bon et
   * un moins bon joueur est amplifié (un meilleur effectif gagne plus souvent).
   */
  skill: 1.1,
  /**
   * Le poids du niveau pour la vitesse de course seule. Il se règle à part de `skill` : la vitesse pèse
   * lourd dans un match joué sur le terrain.
   */
  pace: 1.1,
  /**
   * L'allure vers sa place : un joueur trottine (`jog` : la part de sa vitesse de pointe) quand sa place est à trois
   * mètres, et n'atteint sa pleine vitesse que si elle est à `jogFar` mètres (aux six dixièmes de cette distance quand
   * son équipe défend : on revient plus vite qu'on ne monte). À 1, il fonce toujours, comme avant. À 0,2, il marche vers
   * une place toute proche : dans le vrai football, un joueur marche un tiers du temps.
   */
  jog: 0.2,
  jogFar: 19,
  /**
   * Les gros écarts : au-delà de `gapKnee` points de niveau entre les deux onze, le surplus ne compte plus que pour
   * `gapSlope` (comme dans le moteur par temps forts). Un club de deux divisions au-dessus reste grand favori, mais
   * l'exploit existe.
   */
  gapKnee: 10,
  gapSlope: 0.4,
  /**
   * L'état d'esprit défensif : de combien de mètres le bloc recule (`shyLine`), de combien l'équipe monte en moins
   * quand elle attaque (`shyAttack`), et son goût du risque (`shyRisk`, 1 pour une équipe équilibrée).
   */
  shyLine: 3,
  shyAttack: 2,
  shyRisk: 0.9,
  /**
   * Le bloc bas : ce qu'une équipe défensive dominée (voir `dominance` dans world.ts) ajoute à sa chance de contrer un
   * tir, de l'arrêter et de gagner un duel à moins de 35 mètres de son but, pour dix points de niveau de retard (les tirs
   * adverses, dans une surface encombrée, sont aussi moins précis). À forces égales, rien.
   */
  lowBlock: 0.12,
  /**
   * Le contre : ce qu'une équipe de contre-attaque dominée gagne sur ses qualités d'attaque, pour dix points de niveau
   * de retard ; et ce qu'elle gagne en plus face à une équipe offensive, qui laisse des espaces.
   */
  counterPunch: 0.03,
  counterOpen: 0.01,
  /** L'avantage du terrain : ce que l'équipe à domicile gagne sur chacune de ses qualités (de 0 à 1). */
  home: 0.02,
  /** L'imprécision de base d'un tir : plus elle est grande, moins de tirs sont cadrés. */
  shotSpread: 0.72,
  /**
   * La chance qu'un gardien moyen arrête un tir cadré à sa portée (avant la force du tir et sa distance), et ce qu'y
   * changent ses réflexes, d'un gardien faible (qualité 0) à un très bon (1). Avant, la chance d'arrêt butait contre son
   * plafond quel que soit le gardien : sa qualité ne comptait presque pas.
   */
  saveBase: 0.925,
  saveKeep: 0.4,
  /** En dessous de cette chance de marquer, on ne tente pas sa chance (un peu plus loin pour une équipe impatiente, ou face à un bloc regroupé). */
  shotMin: 0.125,
  /** Ce que vaut la passe en profondeur aux yeux du passeur, par rapport à ce qu'il en estime (0 : il n'en joue jamais). */
  through: 1,
  /** Ce que vaut le centre aux yeux du centreur, par rapport à ce qu'il en estime (0 : il n'en joue jamais). */
  cross: 1.9,
  /** La part de l'espace laissé devant la défense adverse que l'équipe qui a le ballon vient occuper (0 : elle ne monte pas). */
  squeeze: 0.7,
  /**
   * L'impatience : après `patience` secondes de possession, l'équipe qui a le ballon craint de moins en moins de le
   * perdre, garde moins le ballon et tente sa chance de plus loin ; au bout du double, au plus fort (`eager` : la part
   * de la crainte qu'elle perd alors). Une possession de 14 secondes, c'est quatre passes environ.
   */
  patience: 14,
  eager: 0.75,
  /**
   * L'état du score, en fin de match (de la 55e à la 80e minute, de plus en plus) : l'équipe menée monte et prend des
   * risques, celle qui mène ferme le jeu. `urgency` : de combien de mètres l'équipe menée monte quand elle attaque, au
   * plus fort (celle qui mène recule de la moitié).
   */
  urgency: 1.2,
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
  /**
   * Prendre son temps : un joueur que personne ne presse garde le ballon jusqu'à `dwell` secondes avant de le passer (une
   * équipe de contre-attaque moins, une équipe de possession un peu plus), en avançant au pas (`stroll` : la part
   * de sa vitesse de pointe). À moins de `dwellEnd` mètres du but adverse, il joue sans attendre. À 0, il rejoue
   * aussitôt partout, comme avant : 1 350 passes par match au lieu de 900 dans le vrai football.
   */
  dwell: 2.8,
  dwellEnd: 35,
  stroll: 0.22,
  /** De combien de mètres l'équipe impatiente monte en plus, au plus fort de son impatience. */
  surge: 8,
  /** La chance de base qu'un défenseur au contact prenne le ballon au porteur (avant l'écart entre son tacle et le toucher de balle du porteur). */
  duel: 0.27,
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
  styleEdge: 0.04,
  /**
   * … réglé duel par duel, car sur le terrain les styles ne partent pas à égalité : la contre-attaque gêne d'elle-même
   * la possession (il faut un gros avantage pour que la possession l'use), et punit d'elle-même le pressing (presque
   * aucun avantage à ajouter). `styleEdge` vaut pour le pressing face à la possession.
   */
  edgePossession: 0.1,
  edgeContre: 0,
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
export const ability = (v: number, centre = 0.5, bonus = 0, weight = TUNE.skill): number =>
  Math.min(0.97, Math.max(0.05, 0.5 + (v - centre) * weight + bonus));
