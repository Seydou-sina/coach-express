# Ce que contient le jeu

Ce document vient du README (décembre 2026) : la liste complète de ce que le jeu sait faire, règle par règle, avec
ses chiffres. Le résumé est dans le [README](../README.md#ce-que-contient-le-jeu).

- 3 niveaux de difficulté, choisis au début de la carrière : facile (caisse 80 k€, recettes +20 %, adversaires −4 %),
  normal, difficile (caisse 35 k€, recettes −10 %, adversaires +4 %). Rappelés dans Partie › Sauvegarde.
- 4 pays (France, Espagne, Italie, Allemagne) de 4 divisions de 10 clubs inventés, 18 joueurs par club au départ. Ton effectif peut monter à 30.
- Chaque joueur a un poste précis parmi douze (gardien ; latéral gauche, défenseur central, latéral droit ; milieu
  défensif, milieu gauche, central, droit, offensif ; ailier gauche, avant-centre, ailier droit), parfois un second,
  quatre notes de famille (attaque, défense, physique, mental) et quinze notes détaillées qui en découlent (finition,
  passe, dribble, centre, jeu de tête ; tacle, marquage, placement ; vitesse, endurance, force ; sang-froid, vision,
  activité ; pour le gardien : réflexes, sorties, jeu au pied).
- Dix formations (`src/core/formations.ts`), chacune décrite par ses rangées de postes précis, de la défense vers
  l'attaque : les cinq d'origine (4-4-2, 4-3-3, 3-5-2, 5-3-2, 4-5-1) et cinq nouvelles, le 4-2-3-1 (« moderne » : deux
  milieux défensifs, trois offensifs, une pointe), le 4-1-4-1 (« compacte »), le 4-3-1-2 (« en losange »), le 3-4-3
  (« très offensive ») et le 5-4-1 (« très défensive »). Une formation a sa vraie forme sur le terrain : chaque poste
  joue à sa profondeur (le milieu défensif à 37 m de son but, le milieu central à 43 m, le milieu offensif à 50 m, les
  ailiers à 60 m, l'avant-centre à 63 m), et les places d'une rangée se répartissent dans la largeur. Avant, toute une
  ligne jouait à la même hauteur : un 4-2-3-1 aurait été un 4-5-1. Le 4-4-2 n'a pas bougé d'un mètre ; l'ordre des
  places des cinq formations d'origine non plus (les compositions enregistrées restent justes). Le terrain de
  composition et le onze de l'écran Club se dessinent rangée par rangée, à la forme de l'équipe. Dans le moteur par
  temps forts, chacune a son effet sur l'attaque, la défense et le contrôle du jeu, comme les cinq premières. Aucune ne
  gagne ni ne perd d'office contre le 4-4-2, à effectif égal, dans l'un ou l'autre moteur : `npm run formations` le
  vérifie (voir le treizième tour du noyau).
- Formations libres (`src/core/formations.ts`, `src/ui/LineupBoard.tsx`, Équipe › Composition et le panneau « Tactique
  et changements » d'un match) : comme dans Football Manager, l'entraîneur décide du poste de chacun. Le terrain a cinq
  bandes, de la défense vers l'attaque : la défense (un latéral de chaque côté, trois défenseurs centraux au plus),
  devant la défense (trois milieux défensifs au plus), le milieu (un milieu de chaque côté, trois milieux centraux au
  plus), derrière l'attaque (trois milieux offensifs au plus) et l'attaque (un ailier de chaque côté, trois
  avant-centres au plus) : vingt et une places de champ, et le gardien.
  - On glisse un titulaire sur une place libre : il y joue, et la formation prend la forme que dessinent les onze
    joueurs. Les dix autres ne bougent pas, et chacun garde son rôle ; le joueur déplacé perd le sien s'il change de
    poste. À la souris, le glisser part tout de suite ; au doigt, un appui de deux dixièmes de seconde soulève le
    joueur (le téléphone vibre), pour que la page défile encore quand on la pousse. On peut aussi toucher le joueur,
    puis la place.
  - Le joueur en main allume les places où il peut aller, avec le niveau qu'il y aurait : on voit d'un coup d'œil où
    il est le meilleur. Sur le terrain, une flèche (« → MDC ») dit à quel poste un joueur serait mieux. Le joueur
    qu'on glisse flotte au-dessus de tout l'écran, même hors du terrain (vers le banc) ; sa place d'origine reste
    visible, pâlie.
  - L'adjoint donne son avis sur la forme, en deux mots au-dessus du terrain : « Couloir gauche vide », « Couloirs
    vides », « Personne devant tes latéraux », « Deux milieux seulement », « 3 joueurs loin de leur poste ». Il
    constate, il n'interdit rien.
  - Les garde-fous : un gardien, trois défenseurs, deux milieux et un attaquant au moins, et pas plus d'attaquants que
    de défenseurs. Une place qui les ferait tomber s'éteint, et la toucher dit pourquoi (« Il faut au moins 3
    défenseurs »).
  - Les dix formations restent, en raccourcis : un bouton replace les onze joueurs. Une forme qui est celle d'une
    formation toute faite porte son nom ; les autres s'écrivent par bande (« 4-1-3-2 sur mesure »). Cela fait 3 449
    formes en tout. Les clubs de l'ordinateur gardent les dix formations.
  - Une formation libre s'écrit dans la sauvegarde comme les autres, par le nombre de joueurs à chaque poste
    (« L:121-1-020-1-110 ») : aucune nouvelle version de sauvegarde, et un défi ou un match exporté la transporte
    tel quel.
  - Aucune forme ne gagne d'office : voir le quatorzième tour du noyau.
- Rôles (`src/core/roles.ts`, Équipe › Composition, carte « Rôles ») : à chaque place de sa formation, l'entraîneur
  peut demander une façon de jouer. Sans rôle, le joueur joue comme le veut son poste (dans un 5-3-2, les latéraux sont
  des pistons : ils montent comme des latéraux offensifs, et la carte l'affiche, « Selon son poste : piston »).

  | Poste | Rôles | Ce qu'ils changent dans le noyau |
  |---|---|---|
  | Latéraux | latéral défensif, latéral offensif | quand l'équipe attaque : 10 m en retrait, ou 12 m plus haut et plus large ; centres moins, ou plus volontiers |
  | Défenseur central | stoppeur, défenseur de couverture | le stoppeur sort presser plus volontiers et serre son attaquant de plus près ; la couverture reste 3 m en retrait et ne sort jamais presser |
  | Milieu défensif, central | sentinelle, relayeur, meneur reculé | la sentinelle reste devant la défense (9 m en retrait quand l'équipe attaque) ; le relayeur monte de 8 m et file dans la surface à chaque centre ; le meneur reculé décroche de 3 m et cherche la passe en profondeur, de plus loin |
  | Milieux de couloir, ailiers | ailier débordant, ailier intérieur | le débordant reste collé à la touche et centre 50 % plus volontiers ; l'intérieur repique dans l'axe, centre moitié moins et tire plus volontiers |
  | Milieu offensif | meneur de jeu, second attaquant | le meneur cherche la dernière passe, de plus loin ; le second attaquant monte de 7 m et file dans la surface |
  | Avant-centre | point d'appui, attaquant de profondeur | le point d'appui décroche de 5 m, garde le ballon et ne prend jamais la profondeur ; l'attaquant de profondeur prend le dos de la défense dès que le porteur lève la tête, même pressé |

  Le rôle appartient à la place : un remplaçant qui entre le reprend. Chaque formation garde ses rôles (revenir à une
  formation rend les siens). Seul le noyau en tient compte, le moteur par temps forts ne connaissant pas les positions.
  Les clubs de l'ordinateur n'en choisissent pas : sans rôle, un match est identique, au bit près, à ce qu'il était (sauf
  un 5-3-2, dont les latéraux montent en pistons depuis le treizième tour du noyau).
  `npm run roles` (`tools/roles.ts`) vérifie que chaque rôle change ce qu'il promet, entre deux équipes jumelles (8
  matchs de 30 minutes par rôle) : un latéral offensif joue à 35,8 m de son but quand l'équipe a le ballon (20,2 m
  pour un défensif) ; un ailier débordant à 21,8 m de l'axe (11,8 m pour un intérieur), et deux débordants centrent
  6,4 fois par match dans le jeu (1,9 pour deux intérieurs) ; un relayeur à 46,9 m (34,8 m pour une sentinelle) ; un
  attaquant de profondeur à 66,7 m (58,3 m pour un point d'appui), et 1,5 hors-jeu par match (aucun) ; deux stoppeurs
  prennent 26,6 ballons par match et jouent 4,4 m plus haut (18,8 pour deux défenseurs de couverture) ; un meneur de
  jeu, qui reste entre les lignes, joue 134 passes par match (113 pour un second attaquant, monté au contact de
  l'avant-centre) ; un meneur reculé joue 4,5 passes en profondeur par match (aucune pour une sentinelle). Le meneur
  reculé a demandé un réglage : décroché de 6 m, il ne trouvait plus aucun coureur ; il décroche maintenant de 3 m et
  voit les appels lancés de plus loin. Deux mesures départageaient mal leurs rôles, et ont changé. Le meneur de jeu se
  mesurait à ses passes en profondeur, comme le meneur reculé : une par match environ, trop peu pour départager deux
  rôles sur quelques matchs (sur les mêmes graines, 8 matchs le donnaient perdant, 12 gagnant, 24 à égalité) ; on
  compte maintenant ses passes. Les ailiers se mesuraient aux centres de toute l'équipe, corners compris : les ailiers,
  quel que soit leur rôle, tirent beaucoup de corners (sur 24 matchs, 9,5 centres contre 9,9) ; on compte maintenant
  les centres des ailiers eux-mêmes, dans le jeu.
- Consignes individuelles (`src/core/roles.ts`, sur la fiche d'un joueur de son onze, bloc « Consignes en match ») : au
  delà du rôle de sa place, l'entraîneur peut demander quatre choses à chacun de ses joueurs de champ, chacune à trois
  crans (moins, comme d'habitude, plus).

  | Consigne | Crans | Ce qu'elle change dans le noyau |
  |---|---|---|
  | Tirer | moins, plus | son seuil de tir : 30 % plus exigeant, ou 22 % plus bas (il tente sa chance de moins bonnes positions) |
  | Dribbler | moins, plus | son goût de la conduite de balle face à sa crainte de la perdre (× 0,7 ou × 1,35) |
  | Passes | sûres, risquées | sa crainte du ballon perdu, quoi qu'il fasse (× 1,3 ou × 0,75), et son goût de la passe en profondeur (× 0,8 ou × 1,25 ; à × 1,25, il voit aussi les appels lancés de loin) ; sûres, il ne tente pas une passe à moins de 55 % de chances s'il en a une plus sûre qui ne le fait pas reculer ; risquées, il croit davantage à ses passes difficiles |
  | Presser | moins, plus | il sort presser moins ou plus volontiers ; il attend que le porteur soit 10 m plus près de son but que ne le veut son équipe, ou va le chercher 12 m plus haut ; il se fatigue 4 % moins vite, ou 8 % plus vite |

  Les consignes suivent le joueur, pas la place : elles restent quand on change de formation, et un remplaçant qui
  entre apporte les siennes (et prend le rôle de la place). Elles se combinent au rôle : les penchants se multiplient,
  les écarts s'ajoutent (un ailier intérieur à qui l'on demande de tirer plus souvent tire encore plus volontiers).
  Seul le noyau en tient compte ; sans consigne, un match est identique, au bit près, à ce qu'il était. `npm run roles`
  les vérifie avec les rôles, au cran « moins » puis au cran « plus » (8 matchs de 30 minutes) : deux avant-centres
  tirent 7,9 fois par match au lieu de 3,8 ; deux milieux de couloir dribblent 11,6 défenseurs par match au lieu de
  4,1 ; deux milieux centraux aux passes risquées jouent 1,31 passe en profondeur par match au lieu de 0,09, et l'équipe
  perd 25,4 % de leurs passes au lieu de 12,3 % (depuis le treizième tour ; avant, la consigne ne changeait presque
  rien : 17,2 % au lieu de 16,6 %) ; avec deux avant-centres qui pressent plus, l'équipe reprend le ballon
  à 44,7 m de son but au lieu de 43,6, et eux perdent 14,9 % de leur énergie en 30 minutes au lieu de 11,4 %.
  Deux corrections en chemin. La consigne de pressing ne décidait d'abord que qui sort presser, pas jusqu'où : les deux
  avant-centres pressaient 39 % du temps où l'adversaire avait le ballon au lieu de 7 %, sans que l'équipe récupère le
  ballon plus haut ni qu'ils s'usent davantage ; elle a maintenant sa portée et son coût, comme le pressing haut d'une
  équipe. Et le goût d'un joueur pour la passe en profondeur multipliait aussi la valeur d'une passe qui n'en valait
  pas la peine, la rendant plus repoussante encore : il ne joue plus que dans le bon sens.
- Coups de pied arrêtés (`src/core/setPieces.ts`, onglet Équipe › Coups de pied arrêtés) :
  un tireur pour les penalties, un pour les coups francs, un pour les corners, et une combinaison sur corner. Chaque
  tireur désigné frappe s'il est sur le terrain ; sorti, expulsé, ou à plus de 50 m du ballon pour un corner ou un coup
  franc, le choix automatique prend le relais (le plus calme et le plus adroit pour un penalty, le meilleur finisseur
  pour un coup franc, le plus proche ou un centreur de métier pour un corner). L'ancien tireur unique (penalties et
  coups francs) vaut encore pour les deux tant qu'on n'en a pas choisi d'autres. Le moteur spatial ignorait ce tireur
  désigné : il prenait toujours le plus adroit.

  | Combinaison sur corner | Ce qu'elle change dans le noyau |
  |---|---|
  | Au choix du tireur | comme avant : le tireur choisit à chaque corner où son centre a le plus de chances, chacun va à sa place habituelle |
  | Premier poteau, point de penalty, second poteau | le meilleur joueur de tête de ceux qui montent se poste sur ce point, et le centre ne va que là (le point de penalty vise 10 m : de 11 m, une tête n'a pas assez de chances pour être tentée, et le joueur l'amortissait) |
  | Joué à deux | un milieu ou un défenseur vient à une dizaine de mètres du drapeau, et le tireur le sert |

  Seul le noyau joue la combinaison ; les clubs de l'ordinateur n'en choisissent pas, ni de tireurs (mais ils ont un
  plan : voir plus bas). `npm run
  coups-de-pied` (`tools/setpieces.ts`) rejoue directement des centaines de coups de pied arrêtés entre deux équipes
  jumelles placées comme sur une attaque (sur un match, il n'y a qu'une dizaine de corners : trop peu pour juger). Sur
  400 essais par réglage : le meilleur tireur marque 71 penalties sur 100, le moins bon 64 ; le meilleur centreur fait
  reprendre 54 corners sur 100, le moins bon 52. Les combinaisons, sur 100 corners (1 500 essais, au douzième tour) :

  | Combinaison | Buts | Tirs | Têtes au but (du meilleur joueur de tête) | Centre repris à |
  |---|---|---|---|---|
  | Au choix du tireur | 5,9 | 46 | 39 (aucune) | 6,0 m du but |
  | Premier poteau | 4,9 | 49 | 39 (39) | 5,6 m du but, du côté du tireur |
  | Point de penalty | 2,4 | 33 | 20 (12) | 9,3 m du but, dans l'axe |
  | Second poteau | 4,5 | 36 | 31 (31) | 7,1 m du but, de l'autre côté |
  | Joué à deux | 3,5 | 35 | 22 | 6,6 m du but (centre parti de 26 m au lieu de 33) |

  Laissé à lui-même, le tireur ne cherche presque jamais le meilleur joueur de tête, qui monte d'ordinaire en dernier
  (un défenseur central, à l'entrée de la surface) : une combinaison vers un point le met au bon endroit. Pour cette
  équipe, le premier poteau donne le plus de tirs ; une autre, avec d'autres joueurs, face à une autre défense, peut
  préférer autre chose. Le centre en l'air, chacun garde maintenant la place de la combinaison (avant, les places
  habituelles revenaient pendant le vol du ballon).
  Les coups francs directs : le noyau ne frappait jamais un coup franc de lui-même (sur 300 coups francs à 22 m, 300
  passes ; seul l'entraîneur pouvait le demander, pendant le match). Bien placé, le tireur décide maintenant une fois
  pour toutes s'il tente sa chance, d'autant plus souvent qu'il est adroit et proche, et presque toujours s'il en a fait
  sa spécialité (`directChance`, dans kicks.ts) : sur 100 coups francs à 22 m, le moins bon finisseur frappe 6 fois, le
  meilleur 64 (15 tirs cadrés au lieu de 3). Il y en a environ quatre par match, toutes équipes confondues. Une frappe
  directe finit au fond deux à trois fois sur cent : c'est peu (cinq à sept dans le vrai football), mais le noyau tient
  la référence (2,47 buts par match pour 2,37, dans la marge d'erreur).
  Le plan des coups de pied arrêtés (2026-12-06, onglet Équipe › Coups de pied arrêtés) : combien montent dans la
  surface sur nos corners et nos coups francs centrés (prudent 3, normal 6, massif 8 : tous sauf le défenseur le plus
  rapide), la défense des corners adverses (en zone ; individuelle, le meilleur joueur de tête sur le leur et ainsi de
  suite ; mixte, les trois meilleurs de la tête aux six mètres et les autres qui marquent), combien restent devant
  (deux, un, personne : à dix, les deux attaquants gardent les coins de l'entrée de la surface), et le coup franc sur un
  côté (à moins de 32 m de la ligne, à plus de 11 m de l'axe : au choix du tireur, centré — le tireur de corners le
  frappe et les grands montent, hors jeu compris — ou joué court vers un coéquipier qui vient près du ballon, les
  attaquants montant seuls dans la surface). Réglages
  absents = comportement d'avant : le calibrage du noyau ne bouge pas. Trois règles leur donnent un prix
  (`crowdEdge`, `markLag`, dans setPieces.ts) : dans un duel aérien sur corner ou coup franc centré, chaque attaquant
  monté au-delà de six donne +2,5 points de chance à l'attaquant, chaque défenseur au-delà de huit −4 ; face à une
  défense individuelle, les écrans des attaquants montés gênent les marqueurs (+2 points par attaquant au-delà de deux,
  la moitié face à une défense mixte) ; et un marqueur suit la course de son attaquant avec un retard qui dépend de sa
  note de marquage (0,1 s pour le meilleur, 0,55 s pour le pire). Les clubs de l'ordinateur ont leurs habitudes
  (`habitsOf`) : une équipe de grands monte en masse, marque à la culotte et centre ses coups francs ; une équipe de
  contre-attaque reste prudente et laisse deux joueurs devant ; une équipe défensive défend à dix ; un peu de hasard,
  fixe pour chaque club, fait varier les autres. Le rapport sur le prochain adversaire (Consignes) les donne, et les
  petits terrains de l'onglet les dessinent en face des tiennes. `npm run coups-de-pied -- --seulement plan`, sur 900
  essais par réglage (pour 100 coups de pied arrêtés ; « contres » : l'adversaire ramène le ballon à moins de 35 m de
  notre but dans les 15 secondes) :

  | Réglage | Buts | Tirs | Contres |
  |---|---|---|---|
  | Nos corners : prudent / normal / massif | 3,7 / 3,1 / 6,3 | 43 / 50 / 55 | 1,7 / 1,1 / 3,1 |
  | Leurs corners (attaque normale) : zone / individuelle / mixte | 6,7 / 4,4 / 5,2 | 53 / 45 / 45 | — |
  | Leurs corners (attaque massive) : zone / individuelle / mixte | 5,2 / 4,1 / 3,9 | 57 / 60 / 55 | — |
  | Leurs corners : personne / un / deux devant (nos contres) | 4,2 / 4,7 / 4,6 | 45 / 48 / 51 | 1,7 / 1,4 / 2,2 |
  | Coup franc sur un côté : au choix / centré / court | 0,1 / 0,9 / 0,7 | 4 / 11 / 8 | 1,9 / 3,4 / 1,2 |

  Les buts restent du bruit à cette échelle (un écart de 1,5 sur 100 n'est pas sûr) ; les tirs ne le sont pas. Monter
  en masse rapporte des tirs et coûte des contres ; la défense individuelle vaut mieux que la zone face à une attaque
  normale, plus face à une montée massive (les écrans) ; défendre à dix enlève des tirs à l'adversaire, laisser deux
  joueurs devant donne un peu plus de contres. Le coup franc centré tire le plus, le court expose le moins.

  Depuis les scores réalistes (le dixième tour du noyau), ces chiffres ont bougé : les corners marquent un peu plus (5 à
  7 buts pour 100), le coup franc joué court amène le plus de tirs (27 pour 100, contre 14 centré) et de buts (2,3
  contre 1,4) en exposant le moins aux contres (0,6 contre 1,8), le centré garde les têtes (9 pour 100), et l'effet de
  « deux devant » sur les contres n'est plus mesurable (1,6 pour 100 contre 1,8 à dix derrière) : il reste que défendre
  à dix enlève des tirs à l'adversaire (34 contre 42). Le treizième tour a repris le coup franc sur un côté : centré,
  7,8 buts et 22 têtes pour 100 ; joué court, 4,1 buts et 37 tirs, et 0,5 tir encaissé en contre (1,4 centré) ; au
  choix du tireur, 0,5 but. Le banc vérifie ce que promettent les textes du jeu : le centré amène plus de têtes et de buts
  que le court, le court expose moins aux contres et amène plus de tirs que le choix du tireur.
- Défier un ami (`src/core/challenge.ts`, Palmarès › Défis entre amis), sans serveur ni compte : un défi en
  aller-retour qui voyage dans des liens à envoyer (par message). Celui qui le lance envoie un lien avec son équipe
  (son onze, son banc, toute sa tactique : rôles, consignes, coups de pied arrêtés) ; son ami l'ouvre et joue l'aller
  chez lui, en direct, contre cette équipe menée par l'ordinateur avec sa tactique ; il renvoie un lien avec sa propre
  équipe et le score ; le premier joue le retour chez lui, et les deux scores s'additionnent ; un dernier lien porte le
  score du retour à l'ami. Celui qui lance le défi choisit le niveau : les équipes telles quelles, ou à niveau égal
  (dans chaque match, l'équipe invitée est ramenée au niveau moyen du onze qui la reçoit). Un défi est un match
  amical : il ne compte pas pour la carrière (ni fatigue, ni blessure, ni carton, ni argent), et chacun y joue à ses
  notes (ni fraîcheur, ni forme, ni moral, ni « en feu ») ; il reste dans l'historique des défis (30 au plus).
  - Chaque match se joue sur un seul appareil, et seul son résultat voyage : le même match, rejoué sur un autre
    navigateur (Safari et Chrome, par exemple), pourrait finir autrement, car le calcul n'y est pas identique au bit
    près et le moindre écart grossit en 270 000 pas.
  - Le lien porte ses données après le « # » (le navigateur ne les envoie à aucun serveur), compressées : un peu moins
    de 1 000 caractères pour un défi. Une empreinte reconnaît un lien abîmé ou retouché (ce n'est pas une protection,
    seulement une vérification), et un lien d'une version plus récente du jeu demande de le mettre à jour. Ouvert sans
    carrière en cours, le défi attend qu'on en reprenne ou en lance une. Le lien mène à la page du jeu d'où il est
    parti : pour un ami, la version en ligne, qui doit donc contenir les défis.
  - Deux parties numérotent leurs joueurs de la même façon : les joueurs de l'ami reçoivent un identifiant d'invité
    (`src/core/origin.ts`), et tout ce qui se tire de l'identifiant (caractère, notes cachées, visage, jour du
    joueur) passe par leur identifiant d'origine : chez l'ami, ce sont les mêmes joueurs. Sans invité, rien ne change
    (les empreintes des matchs du banc d'essai sont identiques).
  - Le match se joue dans l'écran habituel, chez soi, avec un bandeau « Défi entre amis · match aller » (ou retour),
    le score de l'aller et le niveau dans l'avant-match ; les échanges avec le banc y sont libres. À la fin, le lien à
    renvoyer s'affiche, avec les boutons « Envoyer » (le partage du téléphone) et « Copier le lien ».
  - Les sous-onglets ramènent maintenant en vue l'onglet ouvert quand il est caché au bout de la barre (sur téléphone,
    la barre défile) : « Défis entre amis », dernier du Palmarès, n'était pas visible ; « Mercato », « Sauvegarde » ou
    « Progression » non plus.
- Conférences de presse (`src/core/press.ts`, écran Club) : avant les matchs qui comptent (le derby, une coupe, un choc
  entre équipes de tête, le leader face à un outsider, la zone de descente à partir de la 6e journée, trois victoires ou
  trois défaites de suite), deux questions au plus ; au plus une conférence toutes les trois journées, sauf pour un
  derby (`PRESS_GAP`). Sur huit saisons jouées : 5,8 conférences par saison, un match sur 3,6 (8,6 et un match sur 2,4
  quand seules deux conférences de suite étaient interdites, sauf derby ou coupe). La première question
  porte sur le match (le derby, la crise, la série, l'outsider, le favori), la seconde sur un joueur : celui qu'on dit sur
  le départ, une star en méforme, ou une star en feu. Chaque réponse annonce ses effets en clair : le moral du groupe ou
  du joueur, les supporters, la confiance de la direction, l'équipe au prochain match ; certaines sont des paris
  (« On va les battre »), réglés après le match. Les caractères comptent : celui qui veut partir n'aime pas entendre qu'il
  n'est pas à vendre, un fidèle si ; un professionnel critiqué en public répond sur le terrain (en feu au prochain
  match), un autre boude ; critiquer un cadre froisse tout le groupe. Facultative : on peut laisser l'adjoint répondre
  (sans effet), ou jouer le match sans y répondre.
- Le vestiaire (`src/core/dressing.ts`, Équipe › Vestiaire) : une hiérarchie et une cohésion.
  - Les cadres : les trois joueurs les plus influents (meneur, expérience, matchs au club, brassard, statut de star).
    Leur humeur déteint sur les autres : des cadres heureux font monter le moral de chacun d'un point par journée, des
    cadres mécontents le font baisser.
  - La cohésion (de 0 à 100) va chaque journée d'un cinquième vers sa cible, qui dépend de l'humeur des cadres et de la
    forme des cinq derniers matchs (une équipe qui gagne, aux cadres heureux, vers 70 ; une équipe en crise vers 30).
    Par-dessus, des chocs : les arrivées (−2 chacune, −8 au plus), les départs (−1), un cadre qui s'en va (−8, et le moral
    de tous −3), un capitaine pris parmi les cadres (+2) ou hors d'eux (−3, et les cadres froissés), une bagarre
    sanctionnée (+3) ou impunie (−5). À l'intersaison, elle se garde aux trois cinquièmes ; un nouveau club repart de 50.
  - En match, elle vaut de −1 à +1 point de niveau pour chaque joueur de l'équipe (dans les deux moteurs, remplaçants
    compris) ; les clubs de l'ordinateur n'en ont pas, comme ils n'ont pas de moral : leurs matchs sont identiques au bit
    près. Sur six saisons jouées sans rien gérer, elle est restée entre 41 et 64 (de −0,2 à +0,5 point en fin de saison).
    Une première version la faisait monter de 1,5 par journée « passée ensemble » : presque toutes les équipes auraient
    dépassé 80, un point de niveau offert quoi qu'on fasse.
- Les agents (`src/core/agents.ts`) : chaque joueur a le sien, tiré de son identifiant d'origine (le même d'une partie à
  l'autre, et chez un ami) ; jusqu'à 19 ans, c'est sa famille qui le conseille. Un agent a un nom et un profil, qui
  pèsent sur les prolongations : requin (un quart des agents : +8 % sur la demande, une offre plus basse passe 15 points
  moins souvent, commission de 4 journées du nouveau salaire), classique (deux sur cinq : commission de 2 journées),
  conciliant (une offre plus basse passe 15 points plus souvent, commission d'une journée), carriériste (sans clause
  libératoire, la demande monte de 10 % ; commission de 2 journées) ; la famille ne prend rien. La commission se paie à
  la signature ; la négociation la montre, avec le profil de l'agent parmi les raisons de la demande. Pendant le
  mercato, un agent propose parfois un client (une petite histoire) : un joueur au poste où l'équipe est la plus faible,
  un peu au-dessus du niveau de la division, à 92 % de sa valeur, plus la commission de l'agent (5 % ; 10 % pour un
  requin, 3 % pour un conciliant) ; il ne vient que si l'effectif a de la place, la caisse de quoi payer et le budget de
  salaires de quoi l'accueillir. L'histoire de l'agent gourmand a maintenant un vrai agent (de préférence un requin ou un
  carriériste), avec son nom. Les achats ordinaires (marché, scout, joueurs libres, échanges, prêts) restent sans
  commission : l'équilibre des finances ne bouge pas.
- La causerie d'avant-match (`src/core/moments.ts`) : avant le coup d'envoi, rester calmes (contrôle du jeu +6 %
  jusqu'à la 30e), exiger beaucoup (attaque +10 % jusqu'à la mi-temps pour un favori ; +7 % sinon, avec le risque, une
  fois sur trois pour un outsider, une fois sur cinq à égalité, de crisper l'équipe : défense −6 %), ou libérer les
  joueurs (pour un outsider, attaque et défense +5 % jusqu'à la mi-temps ; sinon contrôle du jeu +3 % jusqu'à la fin,
  avec pour un favori le risque, une fois sur quatre, de se relâcher : défense −5 % jusqu'à la 30e). Favori ou outsider :
  3 points de niveau moyen d'écart entre les deux onze. Un meneur titulaire relaie le message : 2 points de plus à ce que
  la causerie apporte. Toujours proposée, elle ne compte pas parmi les trois décisions du match ; « Ne rien dire » la
  passe d'un clic, sans effet.

- Les clubs de l'ordinateur, dans une nouvelle partie, tirent leur formation parmi les dix, puis l'adaptent à leur
  effectif (`fittingFormation`, dans `world.ts`) : l'entraîneur garde son idée, sauf si une formation voisine (trois par
  formation : le 4-2-3-1, le 4-1-4-1 et le 4-3-3 pour un 4-5-1, par exemple) donne un onze meilleur de plus de 0,6
  point de niveau (il a des ailiers, deux milieux défensifs de métier…). Sans cela, un club tombait sur une formation
  sans avoir les joueurs pour, et le jeu devenait plus facile. Sur 320 clubs : 4-3-3 plus d'un sur trois, 4-4-2 plus
  d'un sur quatre, puis 4-3-1-2, 4-2-3-1, 5-3-2, 4-5-1, 3-4-3, 4-1-4-1, 3-5-2 et 5-4-1. Un monde se crée en 19 ms
  (essayer les dix formations pour chaque club en demandait 100).
- Le championnat type des outils de mesure garde ses formations d'origine (`tools/league.ts`) : l'étalon ne doit pas
  bouger quand le monde change. Tirées parmi dix, elles donnaient trois 5-4-1 et un 4-1-4-1 sur dix clubs, et 2,1
  buts par match dans les deux moteurs.
- Dans le noyau, la nouvelle forme des formations fermait un peu le jeu (2,07 buts par match : un milieu défensif plus
  bas, des ailiers un cran sous l'avant-centre). Recalé : tirs plus précis et gardiens plus sûrs (`shotSpread` 0,82,
  `saveBase` 0,995), second jaune un peu plus fréquent (`secondYellow` 0,32). Sur 420 matchs, le championnat tient la
  référence (2,41 buts, 23,4 tirs, 8,9 cadrés, 41 / 29 / 29 % de victoires à domicile, nuls et à l'extérieur) ; avec
  10 points de niveau en plus, 2,55 points par match (2,44 dans la référence), et l'équipe de possession relevée de 10
  points marque 1,9 but (2,4 dans la référence, 1,4 il y a trois tours). Sur douze carrières d'essai de dix saisons,
  dix finissent en Division 1, comme avant les nouvelles formations.
- Chaque place d'une formation a son poste précis (`spotsOf`, dans `ratings.ts` ; en 4-4-2 : latéral gauche, deux
  défenseurs centraux, latéral droit, milieu gauche, deux milieux centraux, milieu droit, deux avant-centres ; le 4-3-3
  a ses ailiers et un milieu défensif, le 3-5-2 et le 5-3-2 leur milieu défensif, le 4-5-1 son milieu offensif). Un
  joueur vaut tout son niveau à son poste, 98,5 % à son second poste, 96 % à un poste voisin (l'autre couloir, le cran
  d'à côté dans l'axe), 93 % ailleurs sur sa ligne (`spotFit`, dans `attributes.ts`) ; hors de sa ligne, rien ne change
  (88 % ou 75 %). Cela compte dans les deux moteurs de match, dans le niveau affiché d'une équipe et dans les
  changements. L'ordinateur, l'adjoint et la composition automatique rangent chaque ligne au mieux de ses postes : le
  vrai latéral dans son couloir, quitte à le préférer à un troisième défenseur central un peu meilleur. Sur le terrain
  de composition, chaque carte porte le sigle de sa place (sur le banc, celui du joueur), et un joueur aligné ailleurs
  qu'à son poste le dit (« plutôt MDC »).
- Dans le match joué par le noyau, chaque geste dépend de la note détaillée qui lui correspond : un avant-centre
  adroit devant le but cadre plus souvent, un ailier rapide prend son défenseur de vitesse, un bon gardien arrête
  davantage (voir « Le huitième tour » dans noyau-spatial.md). Le moteur par temps forts, lui, ne connaît que le niveau du joueur à sa place.
- Feuille de match : 11 titulaires et 7 remplaçants au plus ; les autres joueurs sont en réserve.
- Navigation rangée par métier : Club · Équipe (Effectif, Composition, Tactique, Entraînement…) · Marché (Acheter, Libres,
  Vendre, Scout, Mercato, Offre reçue) · Staff (Le staff, Délégations, Centre médical, Centre de formation) · Gestion
  (Direction, Finances, Sponsors, Stade) · Compétitions (Classement, Calendrier, Coupe, Coupe d'Europe, Buteurs et notes,
  Statistiques) · Palmarès (Vitrine, Trophées, Records). Ce qui touche à la partie elle-même est derrière le bouton
  **Partie**, à côté des messages : Sauvegarde, Identité, Éditeur. L'écran Club résume le reste et renvoie à la bonne page.
  - Staff › Le staff : les quatre services en tuiles (qui occupe chaque poste, sa note en points, les postes libres) ; le
    service choisi en détail à côté (personnes, stages, candidats).
  - Staff › Délégations : l'adjoint, le négociateur, le médecin chef, le chef scout et les missions permanentes des
    scouts, leurs tâches en interrupteurs (chacune avec son pictogramme), et ce
    qu'ils font en ce moment (le plan contre le prochain adversaire, les joueurs à vendre et leur prix, les besoins de
    l'effectif ligne par ligne).
- Ambiance stade : pelouse tondue en bandes sous les projecteurs, ligne médiane et rond central à la craie, en-tête en
  tableau d'affichage, titres et chiffres en police condensée (Barlow Condensed, livrée avec le jeu : elle marche sans
  connexion). Sur ordinateur, chaque colonne descend jusqu'en bas de l'écran : ton onze sur un terrain (écran Club),
  le onze probable de l'adversaire (Composition), les notes des joueurs à vendre (Marché), la forme des 5 derniers
  matchs (Classement), le classement à côté du calendrier, le parcours du club saison après saison (Palmarès).
- Tes couleurs partout : onglet actif, boutons principaux, liseré de l'en-tête et col des maillots sur le terrain
  prennent les couleurs choisies dans Partie › Identité (éclaircies si besoin pour rester lisibles).
- Sur téléphone, les 7 onglets sont dans une barre fixe en bas de l'écran, avec un pictogramme chacun.
- Avant-match : la sortie du tunnel, les deux onze face à face (numéro, poste, niveau), l'affluence et l'enjeu ;
  « Entrer sur le terrain » laisse place au coup d'envoi. Places du stade selon son niveau (2 500 à 30 000).
- Stade : la foule remplit les tribunes selon l'humeur des supporters, sous les projecteurs ; places et affluence.
  Entraînement : le terrain des ateliers (Attaque, Défense, Physique, Mental, Selon le poste), chacun avec les séances
  de la semaine qui le renforcent. Centre médical : les
  disponibles poste par poste. Scout : la carte des voyages (un clic choisit le pays).
- Composition : à la souris, on glisse un joueur sur un autre pour les échanger (au doigt, on touche l'un puis
  l'autre) ; un joueur hors de son poste est entouré de rouge.
- Petites animations (coupées si le système demande de réduire les animations) : la caisse défile jusqu'au nouveau
  montant, une étoile s'allume pour chaque joueur qui progresse, le dernier trophée descend dans la vitrine.
- Guide des premiers pas : une bulle de conseil explique chaque écran la première fois qu'on y vient (19 conseils ;
  ceux des bases seulement pendant la première saison). On peut les masquer ou les revoir dans Partie › Sauvegarde.
- Boîte de réception (bouton Messages de l'en-tête, avec le nombre de messages non lus) : chaque message du club
  (transferts, blessures, contrats, primes, coupes, trophées) y est gardé, rangé par journée et filtrable par sujet.
- Identité du club (Partie › Identité) : nom (3 à 24 caractères), abréviation (2 à 4), deux couleurs (palette ou
  couleur libre) et motif du blason (uni, rayures, moitiés, écharpe, chevron), avec un aperçu en direct. Nom et
  abréviation uniques, et deux couleurs assez contrastées pour que le sigle reste lisible. Gratuit ; un nouveau nom est
  annoncé dans la boîte de réception. Un message de bienvenue y mène dès le début de la carrière.
- Pas de bulle à l'écran : tous les messages du club arrivent dans la boîte de réception. Tant qu'il y en a de non
  lus, le bouton Messages prend la couleur des messages et sa pastille pulse à chaque nouveau message.
- Messages à traiter (blessure d'un de tes joueurs, direction inquiète, ultimatum, licenciement, caisse dans le rouge,
  clause payée, promesse non tenue, offre reçue, retour du scout, et à la trêve le rappel des contrats qui se terminent) : en haut de la boîte, en couleur, jusqu'au clic sur « Vu » ou sur leur bouton ; ils
  redeviennent ordinaires après 2 journées (une offre, dès qu'elle est réglée). Un résumé ouvre chaque journée (résultat,
  classement, argent de la journée ; aussi en Coupe et en Coupe d'Europe). Les messages ont un bouton vers l'écran qui
  les concerne (Centre médical, Composition, Direction, Finances, Joueurs libres, Scout, Contrats…), et la boîte un
  bouton « Tout marquer comme lu ». Toutes les sortes de messages sont décrites dans une seule table,
  `MESSAGE_RULES` (`src/core/inbox.ts`) : un nouveau message, c'est une ligne de plus (et un exemple dans les tests).
- Informations à la demande : fiche joueur complète au clic sur un nom, détails repliables (recettes, règles),
  tableaux filtrés (feuille de match, réserve, tous).
- Analyse : buts attendus (xG) de chaque tir, étalonnés sur les vrais buts (affichés en direct pendant le match) ;
  Compétitions › Statistiques avec les chiffres de l'équipe sur la saison (buts et xG pour et contre, tirs, possession,
  avec ce que dit l'écart), ceux des joueurs (buts, passes décisives, tirs, xG, arrêts, note) et les meilleurs passeurs.
  Le rapport sur l'adversaire montre aussi sa forme et ses buteurs.
- Notes de match de 3 à 10 pour chaque joueur et homme du match (résultat, buts, passes, buts encaissés, arrêts,
  cartons) : affichées en fin de match, en moyenne de saison dans l'effectif et la fiche joueur, classées dans
  Compétitions › Buteurs et notes. Une excellente saison fait monter la demande de salaire, une saison ratée la baisse.
- Match minute par minute avec commentaires, pause à la mi-temps, vitesses ×1, ×2 et ×4.
- Trois vues du terrain, au choix pendant le match (boutons 2D, 3D, 3D large ; le choix est gardé d'un match à l'autre) :
  en 3D, un stade sous les projecteurs (gradins en marches coupés d'escaliers, virages aux coins, tribunes à deux
  étages aux couleurs du club qui reçoit, ruban lumineux, toits à charpente, tunnel des joueurs, ciel de nuit,
  panneaux, buts et filets, pelouse tondue en damier et usée devant les buts), des joueurs aux proportions humaines,
  animés par des mouvements captés sur de vraies personnes (ils respirent à l'arrêt, marchent, courent), habillés aux
  couleurs de leur équipe (maillot, short, chaussettes, cheveux, couleur de peau, numéro dans le dos, manches longues et
  gants du gardien), qui frappent le ballon sur chaque passe (plus fort sur un long ballon) et sur chaque tir, sautent
  pour une tête en ouvrant les bras, plongent bras tendus au-dessus de la tête, fêtent un but bras en croix ou restent
  à terre ; tant que ce modèle n'est pas
  chargé (ou s'il ne peut pas l'être), un corps de secours dessiné par le code le remplace ; leurs ombres douces sur la
  pelouse, le halo des projecteurs, et une caméra de
  télévision qui suit le ballon et serre le plan sur les occasions. Si l'appareil peine (moins de 45 images par
  seconde), le rendu s'allège tout seul : d'abord la finesse de l'image, par petites marches (jusqu'à 60 % de la
  définition de l'écran), puis le flou des plans serrés et enfin les ombres ; quand il y a de la marge, la
  finesse remonte doucement (voir « Un rendu fluide » dans le README) ; « 3D large » montre tout le terrain du haut de la
  tribune (c'est aussi la vue utilisée si le système demande de réduire les animations). La 3D n'est téléchargée que si
  on la choisit ; si elle ne peut pas s'afficher (pas de carte graphique, ou hors connexion avant de l'avoir vue une
  fois), le match continue en 2D.
- Effets « 4D » (bouton « Couper les effets 4D » pendant le match ; le choix est gardé) : la météo du match, tirée à
  l'entrée des joueurs et annoncée dans le tunnel (ciel dégagé, pluie, brouillard ou neige, ces deux derniers plus
  fréquents autour de la trêve hivernale), se voit dans les trois vues ; en 3D, chaque but est rejoué au ralenti sous
  deux angles : de derrière le but, de la préparation du tir jusqu'au ballon au fond des filets, puis la frappe seule,
  au ras de la pelouse ou en plongée au-dessus de la surface, un but sur deux (bouton « Passer » ; le bandeau dit
  l'angle ; le terrain garde l'action image par image pendant qu'elle se joue, c'est donc exactement celle qu'on vient
  de voir), puis le match reprend par l'engagement ; la caméra tremble sur un but et un peu sur un poteau ; le téléphone vibre sur un but, un poteau, une occasion ou un carton rouge (là où l'appareil sait
  vibrer). Avec le son : la rumeur de la foule en continu, qui enfle sur une occasion et retombe pendant les pauses, et
  le bruit de la pluie. La météo ne change que l'image et le son, jamais le match. Si le système demande de réduire les
  animations : ni gouttes, ni flocons, ni secousses.
- Terrain 2D vu du dessus : les occasions sont jouées à l'écran, le score ne change qu'une fois l'action finie.
  Un joueur expulsé quitte la pelouse avec son carton rouge : son équipe n'a plus que 10 joueurs à l'écran (9 de champ).
- Dix façons de se créer une occasion, chacune avec son texte et sa mise en scène : action collective (une-deux), exploit
  individuel et frappe croisée, débordement et centre pour une tête, centre à ras de terre au second poteau, ballon en
  profondeur et face-à-face (le gardien sort), frappe de loin, corner, coup franc direct par-dessus le mur, coup franc
  centré, penalty. Le moteur choisit la façon de jouer sans tirage au sort : le résultat des matchs ne change pas.
- Le terrain vit entre les actions : ballon qui monte sur les centres et les longs dégagements (avec son ombre), gardien
  qui plonge, filets qui tremblent, équipe qui fête son buteur puis engagement au centre, carton jaune brandi, joueur
  blessé à terre, remplacé qui regagne le banc pendant que le remplaçant entre, sortie de but après un tir manqué.
- Jusqu'à 3 décisions par match, tirées d'un éventail de 10 situations : causerie, coup franc, consigne de fin de match,
  match en main, adversaire qui change de plan, dernier corner, penalty (choix du tireur), blessure, joueur sur les nerfs,
  expulsion adverse.
- Cartons et blessures : environ 4 cartons et une blessure tous les deux matchs. 3 jaunes = 1 match de suspension,
  rouge direct = 2. Les blessés et suspendus ne peuvent pas être alignés ; le kiné réduit les blessures, le médecin chef les absences.
- Sons fabriqués par le navigateur (sifflet, frappe, foule), avec un bouton pour les couper.
- 10 formations, 3 styles de jeu (chacun joue à sa façon, aucun n'en bat un autre), 3 états d'esprit.
- Consignes d'équipe (Équipe › Consignes, et pendant le match) : pressing, hauteur de la défense, largeur, jeu court ou
  long, piège du hors-jeu. Chaque consigne a un prix ; aucune ne contre celles de l'adversaire, seule la vitesse
  compte (prudence face à des attaquants plus rapides). Capitaine (maîtrise, moins de cartons), tireurs désignés et
  combinaison sur corner (voir « Coups de pied arrêtés »).
  Rapport sur le prochain adversaire avec les conseils de l'adjoint, à appliquer d'un clic. Les clubs de l'ordinateur
  ont des consignes qui suivent leur style.
- 5 changements par match ; les joueurs se fatiguent.
- Saison de 18 journées, 2 montées et 2 descentes, vieillissement des joueurs entre deux saisons.
- Progression par jauge : chaque joueur du club de 28 ans ou moins, encore sous son potentiel, a une jauge de 0 à 100
  (fiche du joueur, Équipe › Progression). L'entraînement de chaque journée en donne 40 % d'une journée pleine, le match
  joué les 60 % restants (championnat et coupes), avec la note du match (+3 par point au-dessus de 6,5). Pleine, la jauge
  donne un point, affiché dans le bilan de la journée, et repart avec le surplus. Une journée pleine vaut 33 points pour
  un joueur de 23 ans ou moins et 10 ensuite, de moins en moins à mesure qu'il est fort.
  - Un jeune à potentiel (23 ans ou moins, 3 points de marge au moins) qui enchaîne les matchs progresse plus vite : sa
    part de match grossit de 10 % par match d'affilée, jusqu'à +50 % au 6e, et de sa marge (jusqu'à +25 %). Un match
    manqué en championnat remet la série à zéro.
  - Un joueur ordinaire qui joue progresse en moyenne comme avant ; un remplaçant qui ne joue pas, un peu moins vite.
    Les joueurs des autres clubs gardent le tirage au sort, au rythme d'un vrai centre d'entraînement (`aiTraining`,
    `src/core/economy.ts`) : celui d'un club de leur division (niveau 3 en Division 1, 2 en Divisions 2 et 3, 1 en
    Division 4), un niveau de plus pour un grand club, deux pour un très grand, et des préparateurs moyens. Avant, ils
    progressaient comme dans le plus petit des centres, sans préparateur : le club du joueur, une fois équipé, les
    distançait saison après saison.
  - Programme de la semaine (`src/core/training.ts`, Équipe › Entraînement) : trois créneaux, une séance dans chacun,
    qui restent en place d'une journée à l'autre. Douze séances : jeu collectif (la séance de base), huit séances de
    spécialisation (finition et jeu de tête, passes et vision, dribble et centres, tacle et marquage, physique : vitesse
    et endurance, puissance : force et jeu de tête, mental : sang-froid et activité, gardiens : réflexes et sorties),
    deux de préparation du prochain match (étude de l'adversaire, coups de pied arrêtés) et le repos.
  - La charge : chaque séance a la sienne (repos 0, mental, gardiens et coups de pied arrêtés 0,5, physique et
    puissance 2, les autres 1), et leur somme fait l'intensité de la semaine, de 0 à 6. 3 (trois jeux collectifs, le
    programme de départ) est la normale : rien ne change. 2 vaut l'ancien « léger » (jauges à l'entraînement −25 %,
    blessures −15 %, fatigue en match −4 %, récupération entre les matchs +12 %), 4 l'ancien « intense » (+30 %,
    blessures +30 %, fatigue +7 %, récupération −12 %), et la charge passe en ligne droite entre ces repères, jusqu'à
    6 (jauges +55 %, blessures +70 %). Une ancienne sauvegarde garde son intensité tant qu'on ne touche pas au programme.
  - La spécialisation : après chaque journée de championnat, chaque joueur disponible (pas les blessés) suit les
    séances qui le concernent (les gardiens la leur, les joueurs de champ les autres ; physique et mental pour tous).
    Chaque note travaillée monte, et les autres notes de la même famille se tassent d'autant : la note de famille, donc
    le niveau du joueur, ne bouge pas ; son profil, si, jusqu'à 6 points dans un sens ou dans l'autre (`Player.drill`).
    Par séance et par journée : 0,3 point jusqu'à 21 ans, 0,2 jusqu'à 25, 0,12 jusqu'à 29, 0,06 ensuite, fois le
    centre d'entraînement et le caractère. Deux fois la même séance, deux fois plus de travail. Les comptes se font en
    centièmes pour que la famille reste exactement à l'équilibre. Les notes détaillées servent dans le cœur du match
    (la qualité de chaque geste) ; la fiche du joueur affiche l'apport de l'entraînement à côté de chacune (+2, −1).
    Les points de progression vont aussi un peu plus souvent à une famille travaillée (+40 % de chances par séance).
  - La préparation du prochain match vaut pour chaque match tant qu'elle est au programme. L'étude de l'adversaire
    donne +2 % au collectif, quel que soit son style. Les coups de pied arrêtés répétés
    rendent les corners et coups francs plus dangereux, dans les deux moteurs : centres 25 % plus précis dans le
    cœur du match, occasions +15 % dans les temps forts. La carte du prochain match le rappelle (« Séances de la
    semaine : … »).
- Entraînement individuel (`src/core/individual.ts`, `src/ui/individual.tsx`, Équipe › Entraînement), à la Top Eleven :
  - Les séances particulières : trois par semaine pour tout le club (une de plus avec un centre d'entraînement de
    niveau 3, une autre avec un bon adjoint), à donner une à une, toutes au même joueur si l'on veut, à un joueur qui
    progresse encore (28 ans ou moins, sous son potentiel, pas blessé). On choisit l'exercice parmi les spécialités du
    programme de la semaine : la séance remplit tout de suite sa jauge (0,4 journée pleine par point de charge) et fait
    monter ses notes détaillées une fois et demie autant qu'une séance de la semaine. Le prix : sa fraîcheur (8 points
    par point de charge, pesés comme un match) et, sous 70 de fraîcheur, un risque de blessure (3 % par point de charge
    à 50 de fraîcheur, le double à 30). Aucun exercice ne gagne d'office : la jauge et la fatigue suivent toutes deux
    la charge. Les tuiles montrent d'avance ce que la séance donne et coûte, et le risque.
  - L'entraîneur particulier : engagé pour six journées de championnat auprès d'un joueur, il fait aller tous ses
    progrès 1,5 fois plus vite (entraînement, matchs, stage, séances particulières). Son salaire des six journées se
    paie d'avance : 12 k€ en Division 4, 72 k€ en Division 1. Un seul à la fois ; il s'en va si le joueur quitte le club.
  - Les clubs de l'ordinateur font de même : chaque semaine, leurs trois meilleurs jeunes ont une séance particulière,
    au rythme de leur centre.
- Stage (`src/core/camp.ts`, carte sur l'écran du club à la place du prochain match) : à chaque intersaison, un stage de
  présaison de 6 séances avant la première journée (pas au premier match d'une carrière). C'est le seul : le stage de la
  trêve (« Stage au soleil ») et les joueurs à l'essai ont été retirés ; dans une vieille partie, un stage de la trêve
  commencé s'arrête, son prix remboursé. Les séances se jouent une à une : on choisit l'exercice
  (l'adjoint en conseille un), on la lance, et un compte rendu montre ce que chacun y a gagné et laissé.
  - Dix exercices : travail de fond (0,8 journée de jauge, charge 1), match amical (0,5 journée, charge 1,5, et +2 % au
    collectif du premier match, deux au plus), les sept spécialités du programme de la semaine (finition, passes,
    dribble et centres, tacle et marquage : 0,5 journée, charge 1 ; physique et puissance : 0,6 journée, charge 2 ;
    mental : 0,4 journée, charge 0,5) et la récupération (un tiers de la fraîcheur qui manque, pas de progrès).
  - Une spécialité fait monter ses notes détaillées une fois et demie autant qu'une séance de la semaine (à somme
    nulle, ±6 au plus) ; pendant un exercice de joueurs de champ, les gardiens travaillent réflexes et sorties.
  - À chaque séance, un joueur qui progresse encore se distingue : sa séance compte double. Les blessés ne
    s'entraînent pas.
  - Le prix : 6 points de fraîcheur par point de charge (pesés comme un match : bon physique, gardien), et aux séances
    chargées un risque de blessure de 0,6 % par point de charge au-delà de 1, plus grand pour un joueur entamé, réduit
    par le centre médical et le kiné (absences de 1 à 3 journées).
  - « Laisser l'adjoint finir » joue les séances restantes (du fond, du physique, un amical, du repos sous 72 de
    fraîcheur moyenne) ; si le match commence avant la fin, l'adjoint termine le stage de lui-même. À la fin, une
    semaine de repos rend une partie de la fraîcheur, et le bilan part dans les messages.
  - Le stage de présaison fait beaucoup progresser : chaque séance y compte triple (jauge de progression et notes
    détaillées, `CAMP_GROWTH` dans camp.ts). Mesuré en Division 4 : +0,56 de niveau moyen par
    joueur, presque autant qu'une saison de 18 journées (+0,61), contre +0,19 avant.
  - Sur 24 clubs (6 mondes), avant ce triplement : un stage de présaison de fond donnait environ 8 points de note à
    l'effectif et laissait 83 de fraîcheur à la reprise ; six séances de physique en blessent environ un ; celui de
    l'adjoint, prudent, rapportait environ 4,4 points et laisse 87 de fraîcheur.
  - L'écran se lit d'un coup d'œil (`src/ui/camp.tsx`, images dessinées en code dans `src/ui/campArt.tsx`) : le fil
    des séances en vignettes, les exercices en tuiles illustrées (la charge en éclairs, le sifflet de l'adjoint sur son
    conseil), puis après chaque séance les cartes des joueurs qui se retournent, leur jauge qui se remplit, et le joueur
    de la séance sous les projecteurs, avec des confettis. Animations coupées en « mouvements réduits » et en captures.
  - Trois objectifs, une étoile chacun, suivis séance après séance (`campGoals`) : le progrès (la jauge gagnée par tous
    atteint 76 % de ce qu'autant de séances de fond auraient donné, `campYield` ; une récupération compte comme une
    séance sans progrès), la forme (fraîcheur moyenne d'au moins 70, aucun blessé) et la variété (quatre exercices
    différents dont un amical). Mesuré sur 12 stages (4 mondes × 3 clubs) : trois séances de fond,
    une technique, une récupération et un amical font 3 étoiles 11 fois sur 12 ; l'adjoint 1 ou 2 ; six séances de fond
    une seule (l'équipe finit à 61–68 de fraîcheur) ; six de physique une au plus.
  - À la fin, un podium montre les trois qui ont le plus progressé pendant le stage (points de note, puis jauge) ;
    « Laisser l'adjoint finir » y mène tout de suite.
  - La destination (avant la première séance ; trois paysages dessinés) : au centre du club
    (gratuit), en altitude (12 k€ × l'échelle de la division : progrès +20 % à chaque séance, fatigue +10 %) ou au bord
    de la mer (8 k€ × l'échelle : fatigue −15 %, la récupération rend 1,6 fois plus, cohésion +4). L'adjoint, ou une
    séance lancée sans choix, reste au club. Mesuré sur 12 stages dosés : au club 3 étoiles 11 fois sur 12 ; en altitude
    le progrès monte (rendement 0,95 au lieu de 0,79) mais la fraîcheur tombe à 68–75, donc il faut plus de récupération ;
    à la mer la fraîcheur finit 7 points plus haut.
  - Le match amical : trois affiches à choisir, toujours les mêmes pour une séance et sans un club déjà affronté — le
    club du coin (division du dessous ; en dernière division, l'un des quatre plus faibles de la tienne), un club de ta
    division, un grand club (première division d'un autre pays, sinon de la tienne). Recette 2, 4 ou 10 k€ × l'échelle
    × l'humeur des supporters ; supporters +0, +1 ou +3 (+3 de plus en battant un grand club) ; une victoire soude le
    groupe (+1,5), une défaite de trois buts ou plus le secoue (−1,5). Le score se tire d'un coup, selon l'écart de
    niveau des deux onze. Sur 40 mondes, en Division 4 : 19 victoires sur 40 contre le club du coin, 14 contre un club
    de son niveau, 1 contre un grand club ; en Division 1, 15 contre un grand club étranger.
  - Les tests physiques du premier jour (présaison, une fois la destination choisie et avant la première séance ;
    gratuits, sans fatigue) : 30 mètres (3,70 à 4,60 s, de la vitesse), VMA (14 à 21 km/h, de l'endurance), force (50
    à 130 kg) ; le podium de chaque épreuve, la moyenne du groupe, et un bilan médical qui apprend au club la
    robustesse de chacun (fragiles en rouge, « jamais blessé » en vert). L'adjoint les fait passer s'il finit le stage.
  - Les imprévus (`src/core/campEvents.ts`) : après la 2e et la 4e séance, une carte illustrée tombe — retard au
    rassemblement, chanson du nouveau, coup de chaleur, soirée libre, sponsor, supporters au bord du terrain,
    accrochage, le jeune qui en redemande. Deux choix, leurs effets en pastilles (cohésion, fraîcheur du groupe, caisse,
    supporters, moral, progrès ou fraîcheur du joueur de la carte) ; aucun n'est gratuit, et les effets restent
    petits (quelques points). Il faut trancher avant la séance suivante ; sinon, comme quand l'adjoint finit le stage,
    l'adjoint prend le choix sage (son sifflet sur la carte). Jamais deux fois le même imprévu dans un stage.
- Fraîcheur physique entre les matchs : chaque joueur a une fraîcheur de 0 à 100, qui sert d'énergie au coup d'envoi
  (dans les deux moteurs de match, et pour un remplaçant qui entre). Elle vaut pour tous les clubs.
  - Un match la fait baisser selon le temps joué : 21 points pour 90 minutes d'un joueur de champ au physique moyen,
    moins avec un bon physique ou un ostéopathe, plus avec un pressing haut ; un gardien quatre fois moins.
  - Après chaque journée de championnat, une semaine de repos rend 55 % de ce qui manque ; après un match de coupe en
    semaine, ceux qui l'ont joué ne récupèrent que 25 %. Passé 28 ans, on récupère 4 % moins vite par année (jusqu'à
    −30 %). L'ostéopathe (+5 % par point) et la charge du programme de la semaine jouent aussi. L'intersaison remet tout le
    monde à 100.
  - Un titulaire de 25 ans qui joue tout se stabilise vers 83 ; avec un match de coupe en plus, ou à 33 ans, il passe
    sous 70 : il commence le match entamé, le finit à bout de forces, et c'est lui que les blessures visent d'abord.
  - L'ordinateur fait tourner : il aligne le onze le plus fort du jour, fatigue comprise (un point de fraîcheur
    manquant vaut 0,22 point de niveau). L'adjoint fait de même quand on lui confie la composition. Le joueur, lui,
    garde sa composition : une alerte (écran Équipe et message avant le match) nomme ses titulaires fatigués, et le
    bouton « Faire tourner » propose le onze le plus en forme. La fraîcheur s'affiche sous chaque joueur de la
    composition, dans le tableau de l'effectif et sur la fiche du joueur.
- Plan de progression (Équipe › Progression) : un axe de travail par joueur (attaque, défense, physique ou mental :
  70 % de ses progrès y vont), et la reconversion à un autre poste en 2 à 10 journées selon l'âge, le centre
  d'entraînement et l'adjoint, avec le niveau qu'il aurait à chaque poste. Un gardien reste gardien.
  L'axe s'ajoute au programme de la semaine : l'axe dit où vont les points du joueur, le programme façonne son profil
  (notes détaillées) et donne un peu plus de points aux familles qu'il travaille. Sur le terrain d'entraînement
  (Équipe › Entraînement), chaque atelier (Attaque, Défense, Physique, Mental, Selon le poste) dit quelles séances de
  la semaine le renforcent.
- Une caisse : billetterie, sponsors, primes de résultat et de classement ; salaires et entretien.
- Sponsors (Gestion › Sponsors) : trois emplacements, le maillot (toujours), l'équipementier (à partir de la Division 3)
  et le nom du stade (stade de niveau 3), ces deux derniers valant chacun un dixième du maillot. Pour un emplacement
  sans contrat ferme, trois offres concurrentes : sûre (tout en fixe, un peu plus que le sponsor local), équilibrée
  (moins de fixe, une prime), ambitieuse (petit fixe, deux grosses primes), pour 1 à 3 saisons. Les primes (place,
  montée, buts, tour de Coupe, supporters) tombent en fin de saison, à chaque saison du contrat, si l'objectif est rempli.
  Le montant est fixé à la signature, selon la division et les supporters (de −8 % à +8 %) : un contrat long paie 3 % de
  plus par saison d'engagement, mais ne grandit pas avec le club. On peut demander mieux une fois par offre (+8 %, refus,
  ou retrait). Une carrière commence avec un sponsor local sans engagement, au montant habituel ; sans contrat de
  maillot ensuite, il dépanne à 85 %.
- Valeur du club (Gestion › Finances) : effectif (prix de vente immédiate), installations, renom (division et
  supporters) et caisse, moins les dettes ; avec le chemin parcouru depuis le début de la saison et le prochain palier.
- Rachat du club (Gestion › Direction) : le club appartient d'abord à ses sociétaires. À partir de la 2e saison, après
  la 13e journée, un repreneur se présente environ une saison sur cinq (plus souvent quand la caisse est basse ou après
  une montée). Tu soutiens, tu t'opposes ou tu te tais ; la direction décide, et ton avis pèse de 15 à 45 points selon sa
  confiance. Trois profils, dont l'apport grandit avec la division : le mécène local (60 k€ en Division 4, licenciement
  sous 20 de confiance), le fonds d'investissement (150 k€, une place de mieux visée, +5 ou −8 de confiance en fin de
  saison selon que la caisse a grossi ou non), le magnat (350 k€, deux places de mieux, licenciement sous 40). Un
  propriétaire tout juste arrivé ne reçoit pas d'autre offre pendant trois saisons, et reste au club si tu en changes.
- Contrats (Équipe › Contrats) : chaque joueur du club a un contrat de 1 à 4 saisons et un salaire fixé à la
  signature. Quand il reste 2 saisons ou moins, il dit ce qu'il demande pour prolonger, et pourquoi (pépite, buteur,
  manque de temps de jeu, vétéran…). On accepte, ou on propose 15 % de moins au risque de le vexer. Sans accord, il
  part libre en fin de saison ; un joueur en dernière année vaut 20 % de moins. L'écran de fin de saison offre une
  dernière chance de prolonger.
- Primes et clauses (à la prolongation) : une prime par but, par match sans but encaissé ou par victoire fait baisser
  le salaire fixe de 15 % (payée après chaque match de championnat) ; une clause libératoire (2 ou 1,5 fois la valeur)
  le fait baisser de 4 ou 8 %, mais pendant le mercato un club riche qui ferait du joueur un titulaire peut la payer et
  l'emmener.
- Périodes de transfert : mercato d'été (journées 1 à 4) et d'hiver (journées 9 à 11). Hors de ces périodes, pas
  d'achat, de vente, de prêt ni d'offre (les joueurs repérés par le scout attendent) ; joueurs libres, jeunes et
  prolongations restent possibles toute l'année. L'état du mercato s'affiche dans la barre du Marché.
  - Le dernier jour du mercato (`src/core/deadline.ts`, un moment qui s'ouvre en grand comme la conférence de presse,
    et qui attend dans la cloche si on le remet à plus tard ; chaque affaire y est une carte à pastilles : le joueur en
    image, son rabais, ce qu'elle coûte en caisse et en salaires, ce qu'il vaut face à ton onze) : avant la 4e et la 11e journée, la
    journée se vit heure par heure, de 9 h à 23 h 59, avec une horloge. À chaque heure, un ou deux transferts entre
    clubs de l'ordinateur s'affichent dans le fil « Officiel », et une affaire tombe : à 13 h la bonne affaire (un
    joueur un peu au-dessus du onze, 40 % sous sa valeur, jusqu'à 21 h), à 17 h l'offre panique (un club paie l'un de
    tes joueurs 35 % au-dessus de sa valeur, une heure seulement, sans contre-proposition), à 21 h le prêt de la
    dernière heure (un espoir de 19-21 ans), à 23 h 59 le coup de poker (un joueur 7 points au-dessus du onze, à son
    prix). Les affaires sont des annonces du marché, achetées ou prêtées comme les autres. Rien n'oblige à vivre la
    journée : jouer le match ferme le mercato.
- Trêve internationale (`src/core/intl.ts`, carte de l'écran du club) : après la 5e et la 14e journée, les sélections
  convoquent les joueurs du club — en A les 25 meilleurs du pays (ou la sélection du sélectionneur, si c'est toi), en
  Espoirs les meilleurs de 21 ans et moins (niveau, et un peu de marge), en U19 les plus prometteurs de 19 ans et moins ;
  un joueur venu de l'étranger par son pays s'il en a le niveau ; un joueur du pays sur cinq environ a une double
  nationalité (Maroc, Sénégal, Algérie… jusqu'aux Comores) et sa petite sélection l'appelle dès qu'il a le niveau
  qu'elle demande (de 66 à 46) : c'est ainsi que des joueurs de Division 3 ou 4 deviennent internationaux. Mesuré au
  début d'une carrière (4 mondes, un club sur deux) : 5 à 15 convoqués dans un club de Division 1, 0 à 7 en Division
  2, 0 à 4 en Division 3, 0 à 2 en Division 4. Le club libère ses internationaux A ; il peut garder un jeune (moral
  −8). Chaque convoqué joue deux matchs (score, minutes, buts) : il en revient un peu fatigué (le voyage, puis 35 % de
  la charge d'un match par match joué : une première version à 80 % ramenait les titulaires à −30), fier (moral +4
  par match joué, +3 par but, +8 pour une première sélection en A), parfois blessé (2,5 % par match). Les sélections
  en A se comptent (`caps`). On lance la trêve depuis la carte ; sinon elle a lieu au coup d'envoi du match suivant
  du club (jamais avant un tour de coupe où il n'est plus).
- Prêts (Marché › Prêts) : prêter un joueur jusqu'à la fin de la saison à un club qui le fera jouer (il y progresse,
  l'autre club paie son salaire) ; emprunter un joueur du marché « prêt possible » (indemnité de 15 % de sa valeur),
  avec une option d'achat à 90 % à lever quand on veut, sinon il repart.
- Achat en plusieurs fois : 40 % tout de suite, le reste (+5 %) sur 9 journées.
- Échanges (Marché › Échanges, ou « Proposer un échange » sur la fiche d'un joueur d'un autre club) : un de tes
  joueurs contre celui d'un club du pays, pendant le mercato. Le club demande 10 % de plus que la valeur de son joueur
  (35 % pour l'un de ses 3 meilleurs) ; ton joueur compte à 60 % s'il ne jouerait pas chez lui, à 70 % à 31 ans ou plus.
  Il manque de la valeur : tu ajoutes de l'argent ; il y en a trop : le club ajoute 80 % de la différence, dans la
  limite de sa caisse.
- Négociation partout où il y a une vente (`src/core/haggle.ts`) : une offre reçue (bouton « Négocier »), un achat sur le
  marché ou chez le scout (« Négocier », puis le prix fixé s'affiche), le complément d'un échange, et la proposition à un
  club. Tu proposes ton prix ; si l'autre partie peut l'accepter, c'est l'accord, sinon elle fait un pas vers toi (35 %,
  65 %, puis 85 % du chemin vers sa limite), sans recul. Après 4 propositions sans accord, elle rompt (l'offre reçue est
  retirée ; le prix d'un achat et les conditions d'un échange tiennent toujours). Une proposition démesurée compte double.
  Limites : un club qui t'a fait une offre monte de 20 % au plus ; un vendeur baisse de 15 % au plus ; un club cède 20 %
  du complément d'un échange. Joueurs d'exception (niveau 91 et plus) : la négociation peut dépasser leur valeur (offre
  jusqu'à 135 % de la valeur, proposition à un club jusqu'à 125 %, vendeur qui ne lâche que 5 %, clubs du bout du monde +10 %). La vente immédiate
  reste instantanée, sans négociation.
- Proposer un joueur à un club (Marché › Vendre › « À un club », pendant le mercato) : chaque club du pays dit son
  intérêt (très intéressé s'il serait titulaire chez lui, intéressé pour sa rotation, peu intéressé si sa caisse est
  juste, pas intéressé s'il serait remplaçant), sans dire son prix. Il paie au plus la valeur du joueur (85 % pour un
  joueur de rotation, 20 % de moins à 31 ans ou plus), dans la limite de la moitié de sa caisse. Ton prix est en dessous :
  vente. Au-dessus, on négocie : le club fait une offre qui monte à chaque tour (80 %, 88 %, puis 95 % de ce qu'il peut
  payer), que l'on peut accepter, ou l'on propose un nouveau prix ; un prix plus de deux fois trop haut compte double.
  Après 4 propositions sans accord, le club met fin aux négociations. Une seule négociation par club et par joueur à chaque
  mercato ; elle tient jusqu'au prochain match.
  Acheteurs : les clubs du pays, ceux de ta division dans les autres pays (en Division 1 et 2), les grands clubs étrangers (seulement pour des joueurs à leur
  niveau ; créés à la première ouverture de la fenêtre) et 5 clubs du bout du monde (toujours
  preneurs tant qu'il leur reste du budget ; leur appétit va de 85 % à 135 % de la valeur, +10 % pour un joueur d'exception, et change d'un club et
  d'un mercato à l'autre : « très intéressé » quand il dépasse la valeur). Un joueur vendu à l'étranger quitte le championnat. Les ventes à ton initiative
  (immédiates ou proposées) saturent le marché : au-delà de 2 par mercato, chacune fait baisser le prix de 20 %, sans descendre sous 60 % du prix normal ; les joueurs
  d'exception (niveau 91 et plus) y échappent : les clubs se les arrachent quel que soit le nombre de ventes.
- Pourcentage à la revente : en acceptant une offre, en vendant tout de suite (case dans Marché › Vendre) ou en
  échangeant, tu peux garder 20 % de la prochaine revente du joueur (le club paie ou l'estime 10 % de moins). Ta part
  arrive dans la caisse quand il est revendu.
- Les jeunes qui percent : en fin de saison, un joueur de 24 ans ou moins, parmi les 3 meilleurs de son club et au
  niveau de la division du dessus, est acheté une fois sur deux par un club de cette division qui en a besoin (15 % au-dessus
  de sa valeur ; son titulaire le plus faible fait le chemin inverse). En Division 1, un jeune de niveau 78 ou plus
  part parfois dans un grand club étranger (30 % au-dessus de sa valeur) ; le club recrute un remplaçant presque aussi
  fort. 10 mouvements par saison au plus.
- Marché vivant : à chaque journée, les clubs de l'ordinateur se transfèrent des joueurs (le plus faible titulaire
  de l'acheteur part en échange) et signent des joueurs libres. Quand un club recrute (un joueur libre, ou un joueur que tu
  lui vends), le nouveau prend la place d'un titulaire et c'est le plus faible joueur du poste qui part libre. En fin de
  saison, 3 fois sur 5 un joueur libéré par un club rival signe aussitôt ailleurs. Tes joueurs vendus rejoignent un club, tes fins de
  contrat deviennent joueurs libres (ton rival saute dessus), et un club peut souffler une cible à ton scout.
  Marché › Libres pour signer un joueur sans club (prime et contrat court), Marché › Mercato pour le journal.
- Chaque club de l'ordinateur a sa caisse : il ne peut acheter, signer un joueur libre ou te faire une offre que s'il
  peut payer (un club très riche surpaie). Comptes des clubs de ta division dans Marché › Mercato : pour chacun, une
  barre de recettes (billetterie, sponsors, télé, primes), un trait à la hauteur de ses salaires, sa caisse, son
  repreneur s'il en a un, et ce qu'il fera au mercato (« doit vendre », « recrute »). Ton club y figure avec ses
  propres chiffres.
- Les clubs de l'ordinateur vivent comme de vrais clubs (`src/core/rivals.ts`, mesuré par `npm run monde`) :
  - **Leurs recettes** sont celles du joueur, à la même échelle de division : billetterie (9 matchs à domicile, selon
    la taille du club, ±10 % selon sa place), sponsors (selon sa taille), droits télé (part fixe, et matchs à l'affiche
    plus nombreux pour les trois premiers), primes (part au classement, doublée pour le champion, victoires, nuls). Un club de Division 1 gagne
    environ six fois plus qu'un club de Division 4 ; dans une division, un grand club gagne jusqu'au double d'un petit.
  - **Leurs dépenses** : les salaires (chaque joueur a un contrat de 1 à 4 saisons, au prix du marché) et le
    fonctionnement (46 % des recettes). Le reste va en caisse ; au-delà de 45 % d'une saison de recettes, la moitié du
    surplus part dans les installations. Les comptes de la dernière saison de chaque club sont gardés (`Club.books`).
  - **Leur budget de salaires** : 48 % des recettes attendues. Un club ne recrute (transfert, joueur libre, jeune qui
    perce) que s'il peut payer l'indemnité et le salaire ; plus il a de marge et d'argent, plus il cherche (de 4 % à
    50 % de chances par journée de mercato et par club). Au-dessus de 112 % du budget, ou endetté de plus de 10 % de ses
    salaires annuels, il doit vendre son joueur le plus cher : à un club du pays qui peut se l'offrir, sinon à
    l'étranger, bradé ; et il ne prolonge plus ses joueurs de 29 ans ou plus. Les jeunes qu'il fait monter sont à la
    mesure de ses moyens (jusqu'à 5 points de mieux ou de moins que son effectif).
  - **Leur taille** (0,65 à 1,5 ; au départ 0,75 à 1,3, celle qui paie tout juste l'effectif : un monde neuf est à
    l'équilibre) bouge chaque saison : +0,04 pour un titre, +0,02 pour un podium, −0,02 pour les trois derniers,
    jusqu'à +0,03 pour ses investissements, et un lent retour vers la moyenne. Une montée fait du club un petit de sa
    nouvelle division (taille ×0,82, mais des recettes en hausse de moitié) : il a de la marge et se renforce. Une
    descente en fait un gros (×1,18) aux recettes en chute d'un tiers : il paie trop et perd ses meilleurs joueurs.
  - **Les repreneurs** : une saison sur deux environ, un club du pays (plutôt un grand des trois premières divisions)
    est racheté par un mécène (budget +10 %), un fonds (+25 %) ou un magnat (+50 %, Divisions 1 et 2 seulement). Il met
    de l'argent en caisse, remet la main à la poche chaque saison, puis se retire au bout de 4 à 7 saisons : le club
    doit alors réduire son train de vie. Annoncé dans les actualités.
  - **Ta domination attire les repreneurs chez tes rivaux** (`rivalBackers`, `src/core/rivals.ts`) : à chaque
    intersaison et à l'ouverture du mercato d'hiver, chacun des trois meilleurs clubs de ta division que ton onze
    dépasse peut être racheté, d'autant plus que l'écart est grand (un tiers de chance par point d'écart, à coup sûr à
    partir de 3) : par un mécène, un fonds à 3 points d'écart, un magnat à 6 (Divisions 1 et 2). Son apport arrive tout
    de suite en caisse (« … rachète X pour te détrôner »). Un club racheté recrute sans plafond de niveau tant que
    l'argent suit (sa caisse et son budget de salaires) : chez les clubs de sa division ou du dessous, et dans les
    championnats étrangers jusqu'à la division du dessus, jamais chez les grands clubs de la Coupe d'Europe. Mesuré
    (monde 4242, ton onze remis à 6 points au-dessus du meilleur rival à chaque saison) : en Division 1, les trois
    premiers rivaux passent de 76, 73 et 73 à 80 environ en six saisons, et tu gagnes encore 4 titres sur 6.
  - **Aucun acheteur n'a un budget sans limite** (`src/core/mercato.ts`, `src/core/proposals.ts`). Un club du pays ne
    t'achète un joueur (proposition, offre reçue, dernier jour du mercato, clause, vente immédiate) que s'il peut payer
    l'indemnité et son salaire, une fois parti son joueur le plus faible au même poste : sinon « Son salaire dépasse
    leur budget ». Un club étranger (autre pays, Coupe d'Europe) a une vraie caisse : au départ 5 % à 25 % de la valeur
    de son effectif, plafonnée à 30 % d'une saison de recettes d'un club de son rang ; il en engage la moitié au plus
    par achat, la paie quand il t'achète un joueur, et remet de côté 4 % de ses recettes à chaque saison. Un club du
    bout du monde dépense au plus, par saison, 12 % des recettes d'un club moyen de Division 1 (186 k€) : au-delà, il
    n'est plus preneur jusqu'à la saison suivante.
  - **Aucun joueur ne tombe du ciel** : il n'y a plus de stars « payées par des investisseurs » offertes aux grands
    clubs quand tu domines. Un rival ne se renforce qu'avec son argent.
  - En fin de contrat, un club prolonge ses 14 meilleurs et ses jeunes prometteurs ; les autres (et 1 fois sur 3 un
    joueur bien meilleur que son équipe) partent libres, remplacés par un jeune. Les meilleurs joueurs libérés arrivent
    dans la boîte de réception. Un joueur en dernière année vaut 20 % de moins.
  - Ce que cela donne sur 14 saisons (`npm run monde`) : le niveau des divisions reste stable (+1 à +2 points ; avant,
    les trois divisions du bas gagnaient 3 à 4 points), les salaires restent autour de la moitié des recettes, 6 clubs
    différents sont champions, 6 à 8 des 10 clubs de Division 1 du départ y sont encore, et un relégué perd environ
    3 points de niveau.
- Marché de 6 joueurs renouvelé à chaque journée, offres des autres clubs, vente immédiate.
- 3 jeunes par saison, au potentiel d'abord estimé puis révélé après 5 matchs.
  Un jeune de 16 à 18 ans est loin de l'équipe première : son niveau va de 12 points (centre de niveau 1) à 4 points
  (niveau 5) sous celui de la division ; pour un club bien au-dessus de sa division, de 20 points sous ses 16 meilleurs
  joueurs (niveau 1) à 12 points sous (niveau 5). Sa marge de progression va de 3 à 8 points (niveau 1) à 7 à 16
  points (niveau 5), et son potentiel ne dépasse pas l'effectif de plus de 3 points (99 au plus). Avant, un grand club
  sortait chaque saison trois jeunes presque au niveau de son équipe première, qu'il revendait cher.
- Travaux au stade (Gestion › Stade) : agrandir le stade, des places VIP (+6 % de recette par niveau) et des loges
  (+10 %), 3 niveaux chacune. Chaque chantier se paie au départ et dure de 2 à 6 journées, pendant lesquelles une partie
  du stade est fermée (75 % ouvert pour un agrandissement, 90 % pour des places). Un chantier à la fois.
- Banque (Gestion › Finances) : un emprunt jusqu'à 60 k€ × l'échelle de la division, remboursé à chaque journée sur
  une saison (+10 %) ou deux (+18 %), ou en avance (5 % de réduction). Il faut l'aval de la direction (confiance 30).
- 5 bâtiments à 5 niveaux : stade (recettes), centre d'entraînement (progression), centre de formation (jeunes),
  centre médical (moins de blessures, absences plus courtes, et jusqu'à 3 soins payants entre deux matchs :
  chaque soin retire un match d'absence à un blessé), centre de recrutement (un poste de plus dans la cellule de
  recrutement à chaque niveau).
- Après chaque match, une carte de récompense à choisir parmi 3, tirées de 11 (argent, joueur en feu, soins express,
  travail spécifique…), sans revoir les mêmes d'un match à l'autre. Plus aucune n'offre de joueur : les anciennes
  cartes « Prêt d'un club ami » et « Pépite repérée » ont disparu (déjà tirées dans une vieille partie, elles se jouent
  encore). Un joueur ne tombe pas du ciel : il se forme, se repère ou s'achète.
- 12 petites histoires à 2 choix (la star veut partir, clash dans le vestiaire, retour précipité…), qui pèsent sur le
  match suivant, et la trêve hivernale après la 9e journée (2 choix : un tournoi lucratif ou le repos complet ; le stage
  au soleil a été retiré).
- Les trois histoires de départ (la star veut partir, un ambitieux veut partir, un grand club étranger veut ton meilleur
  jeune) n'ont lieu que si un vrai club peut payer (`suitorFor`, `src/core/proposals.ts`) : le joueur ferait partie de
  ses 14 meilleurs (un jeune de 21 ans ou moins compte presque pour son potentiel), le club peut payer son salaire et
  au moins sa valeur. Il monte jusqu'à 15 % (star), 25 % (ambitieux) ou 30 % (grand club étranger ; 50 % avant) de
  plus que sa valeur, dans la limite de sa caisse : un club du pays en garde la moitié, un club étranger y met tout ce
  qu'il garde pour recruter chez toi. L'histoire nomme le club, qui paie de sa caisse, et le joueur le rejoint. Avant,
  un « géant européen » sans nom payait n'importe quelle somme : un seul jeune pouvait rapporter 1,5 M€.
- Carrière de l'entraîneur (Palmarès) : une réputation de 0 à 100 tirée du palmarès (titres, montées, coupes, Europe,
  descentes, licenciements). Elle attire les grands clubs et fait baisser les demandes de salaire (à partir de 70). À 60,
  deux fédérations proposent leur sélection : la France et un autre pays, qui change chaque saison (une fois
  sélectionneur, une autre fédération peut te débaucher, une saison sur trois). Chaque fin de saison, la Coupe des nations
  (8 sélections, élimination directe, adversaires tirés parmi une trentaine de pays), jouée avec la tactique du club : tu diriges
  chaque match depuis le banc (quart, demie, finale ; avant le coup d'envoi, le onze se compose librement), ou tu laisses simuler
  tout ou partie de la compétition. Le sélectionneur choisit ses 18 joueurs (au moins 2 gardiens) parmi les
  meilleurs de chaque poste, ou garde la sélection proposée par la fédération (niveau, forme de la saison, un peu de hasard, et
  des postes selon ta formation : elle change d'une saison à l'autre) ; un joueur choisi blessé est remplacé à son poste. Les adversaires se calent sur les meilleurs joueurs du pays,
  et les joueurs du club sélectionnés reviennent avec le moral en hausse.
- Actualités dans la boîte de réception, sans bulle : les transferts de ta division, les champions et le vainqueur de
  la Coupe.
- Offres d'emploi en fin de saison : un club plus ambitieux après une bonne saison, ou un défi plus bas ; la carrière
  (trophées, palmarès) suit l'entraîneur.
- Un rival : contre lui, l'humeur des supporters et la prime de résultat comptent double.
- Derbys (`src/core/derby.ts`, `src/ui/derby.tsx`) : contre le rival, et contre les voisins de la même région. Les villes
  de chaque pays sont rangées par région (12 en France, 11 en Espagne, 13 en Italie, 10 en Allemagne : le derby breton,
  du Nord, de la Ruhr, andalou, sicilien…) ; un club n'a pas de champ ville, on la lit à la fin de son nom (un club que
  l'éditeur renomme sans ville connue n'a plus de voisin). Mesuré sur 8 mondes : un club sur deux a au moins un voisin
  dans sa division (31 % un, 20 % deux), soit 2 à 4 derbys de championnat par saison en plus de ceux contre le rival ;
  un voisin d'une autre division peut tomber en coupe. Un derby remplit le stade, double la prime de résultat et
  l'humeur des supporters, compte pour la direction (un point de confiance de plus ou de moins), passe à l'affiche
  (droits télé) et fait venir la presse (« Le derby breton contre… »). Avant le match, un bandeau aux couleurs des deux
  clubs donne le nom du derby et le bilan des confrontations ; chaque derby joué reste au Palmarès (carte « Tes
  derbys » : bilan contre chaque voisin, plus beau souvenir). Le trophée « Maître du derby » reste réservé au rival.
- Humeur des supporters, de 0 à 100, qui fait varier la billetterie de −25 % à +25 %.
- Onglet Palmarès : vitrine des titres, 26 trophées à débloquer, records du club, meilleurs buteurs de l'histoire.
- Une Coupe à élimination directe entre les 40 clubs, intercalée entre les journées. En cas de nul en coupe (et en
  Coupe d'Europe) : 30 minutes de prolongation, avec un 6e changement et une décision (attaquer, tenir pour les tirs
  au but, ou remobiliser les jambes), puis les tirs au but. Environ la moitié des prolongations se décide avant.
- Un staff de personnes, en quatre services et 16 postes. Chaque personne a un nom, un modèle (stagiaire, diplômé,
  confirmé, expert) et une seule spécialité notée de 1 à 5 : un poste vide ne donne rien. Le prix d'embauche et le salaire
  montent avec la note.
  - Équipe médicale (Staff › Centre médical) : médecin chef (absences plus courtes, soins moins chers, un soin de plus
    quand il est très bon), kiné (moins de blessures), ostéopathe (moins de fatigue en match, récupération plus
    rapide entre les matchs).
  - Staff d'entraînement (Équipe › Entraînement) : adjoint (contrôle du jeu, tâches déléguées, reconversions plus
    courtes) et quatre préparateurs, un par note : attaque, défense, physique, mental. Chacun fait progresser sa note
    plus vite (jusqu'à +20 % environ).
  - Encadrement des jeunes (Staff › Centre de formation) : directeur du centre (potentiel des jeunes), éducateur
    (leur niveau à la sortie), observateur (potentiel exact des jeunes).
  - Cellule de recrutement (Staff › Le staff, centre de recrutement) : chef scout et deux scouts de terrain (une mission chacun), analyste
    (potentiel exact du marché, rapports plus fiables), négociateur (prix du marché et des recrues en baisse).
  - Le chef de service s'engage en premier. Sa note de direction ajoute 3 % par point à l'effet de tout son service.
  - Postes ouverts : 1, 2 puis 3 aux niveaux 1, 3 et 5 du centre médical et du centre de formation ; un par niveau du
    centre d'entraînement et du centre de recrutement (un bâtiment comme les autres, de 1 à 5, qui s'améliore dans
    Staff › Le staff). Une nouvelle carrière le reçoit au niveau qui ouvre autant de postes que la division en ouvrait
    avant lui (1 en Division 4, 2 en D3, 3 en D2, 5 en D1) ; une partie d'avant lui aussi (sauvegarde version 17).
  - Candidats : pour chaque métier un stagiaire toujours disponible, et trois autres candidats par service, renouvelés
    au début de la saison et à la trêve (journée 9). Les meilleurs modèles se présentent dans les divisions du haut.
  - Remplacer quelqu'un coûte, en plus de la prime du nouveau, quatre journées de salaire de l'ancien. Un chef ne part
    pas tant qu'il a une équipe, un scout en mission non plus.
  - Stage de qualification : un point de plus sur la spécialité (ou sur la direction, pour un chef) après 3 ou 4
    journées, deux stages au plus par personne. Pendant le stage, la personne ne donne que la moitié de son effet, et un
    scout ne part pas en mission.
  - Chaque scout a ses pays : il arrive avec les siens, apprend à chaque mission, et repart avec ce qu'il sait.
  - Une ancienne sauvegarde garde ses effets : chaque ancien niveau de staff devient les personnes équivalentes, et le
    chef scout reprend la connaissance des pays du club.
  - Traits de caractère : un candidat sur deux en a un (un stagiaire de base sur quatre), écrit sous son nom. Pédagogue
    (stages −30 % et une journée de moins), ambitieux (trois stages au lieu de deux), modeste (un quart de salaire en
    moins), gourmand (petite prime, mais +0,1 k€ de salaire à chaque saison), meneur (chef dont la direction compte une
    fois et demie), et pour les scouts : globe-trotter (missions plus courtes d'une journée), œil de lynx (jamais de
    fausse pépite), polyglotte (apprend les pays deux fois plus vite).
  - Anciens du club : un joueur qui prend sa retraite après 30 matchs ou plus sous tes couleurs se présente comme
    candidat à moitié prix, au métier de son poste (gardien : éducateur, défenseur : entraîneur défensif, milieu :
    préparateur mental, attaquant : entraîneur offensif). Sa note va de 2 à 4 selon ses matchs au club (60, 120), et son
    effet vaut 20 % de plus que sa note.
  - Ce que le staff apporte se voit : dans le bilan de la journée (« ton kiné évite une blessure à… », « ton médecin
    chef raccourcit d'un match l'absence de… », les points gagnés « grâce au préparateur »), sur la carte de chaque
    service (« Cette saison : … ») et dans un message de bilan en fin de saison (blessures évitées, absences
    raccourcies, points de progression, argent économisé à l'achat et sur les soins, joueurs ramenés et signés).
  - L'équipe médicale agit dans les deux moteurs de match : dans le noyau spatial aussi, le centre médical et le kiné
    réduisent le risque de blessure, et l'ostéopathe la fatigue.
- Premiers pas : une carrière commence par son premier match, tout de suite après le choix du club ; la gestion vient
  après. Pendant la première saison, le club se dévoile match après match : au départ le match, l'équipe (composition
  et consignes), le classement et le calendrier ; après 1 match le marché et la gestion (finances, direction) ; après 2
  la progression des joueurs et le staff (entraînement, centre médical, centre de formation) ; après 3 les sponsors, le
  stade et le palmarès ; après 4 le scout et les contrats ; après 5 les échanges, les prêts et le journal du mercato.
  Chaque ouverture est annoncée sur l'écran du club (« Nouveau dans ton club », avec un bouton « Découvrir ») et dans la
  boîte de réception, avec ce qui s'ouvrira ensuite. Un lien « Tout ouvrir maintenant » ouvre tout d'un coup ; tout est
  ouvert dès la deuxième saison, et dans les parties commencées avant cette version. Un écran fermé reste joignable
  depuis la boîte de réception.
- Résumé du match (« Voir le résumé », en fin de match, et dans toute relecture) : les temps forts mis bout à bout,
  avec un court fondu au noir entre deux extraits. Tous les buts (ceux de ton équipe d'abord s'il y en a plus de 8),
  les cartons rouges, puis les plus grosses occasions (0,15 xG ou plus) jusqu'à 5 extraits, 8 au plus ; deux actions
  qui se suivent n'en font qu'une. Une pastille par temps fort (cliquer dessus y saute), « Temps fort suivant »,
  « Revoir le résumé », et « Voir tout le match » pour passer à la relecture entière.
- Écran d'accueil vivant : derrière le titre, les temps forts d'un match de démonstration tournent en boucle (deux
  clubs de Division 1 tirés au sort, un match différent chaque jour). En 3D sur un grand écran, en 2D sur un téléphone,
  et rien du tout pour qui a réduit les animations ou économise ses données. Le fond n'arrive qu'une fois l'accueil
  affiché et le navigateur au repos : ce que la page télécharge d'emblée ne change pas (75,7 Ko compressés pour le
  script principal, contre 75,6). Il est dessiné une fois et demie plus petit puis agrandi, derrière un voile sombre.
- Ta saison en une image (écran de fin de saison) : une carte de 1080 × 1350 aux couleurs du club, avec son blason,
  le verdict (champion, montée, maintien, descente), la place et les points, les trophées de la saison (titre, Coupe,
  Coupe d'Europe, joueur élu dans la division, joueurs dans le onze type), le bilan, les buts, les supporters, la valeur
  du club, et les trois héros de la saison. On l'enregistre en PNG, ou on la partage directement depuis un téléphone
  (le bouton « Partager » n'apparaît que là où le navigateur sait partager une image).
- Prochaines étapes (écran Club) : ce qui est à portée de main, quatre lignes au plus, les plus proches d'abord et pas
  plus de deux du même genre. Un record à battre (série de victoires, invincibilité), un trophée tout proche, le
  nombre rond d'un joueur (10e, 25e, 50e but… 50e, 100e match sous tes couleurs), le record de buts du club, un
  potentiel qui va se révéler, ton 50e ou 100e match à la tête du club, l'écart avec la montée, le titre ou le
  maintien, et ce qui arrive bientôt (retour d'un scout, d'un stagiaire, d'un blessé, fin de travaux, ouverture ou
  dernière journée du mercato).
- Étapes franchies : après le match, chaque étape franchie est fêtée en tête du panneau (« Franchi ! »), annoncée dans
  la boîte de réception (« Étape franchie : … ») et fait plaisir aux supporters (+1 par étape, +2 au plus par match).
- Cérémonie de fin de saison (écran de fin de saison) : joueur de la saison (meilleure note moyenne parmi ceux qui ont
  assez joué), meilleur buteur, meilleur passeur, révélation (21 ans ou moins), homme des grands soirs, dernier
  rempart, plus beau match de championnat, staff de la saison (le service qui a le plus apporté), le onze type et la
  saison en chiffres. Le palmarès arrive aussi dans la boîte de réception, et le joueur de la saison reste dans
  l'historique des saisons (Palmarès).
- Prix de la division (écran de fin de saison) : tes joueurs concourent avec ceux des autres clubs de ta division
  pour le joueur de la saison, le meilleur buteur, le meilleur jeune et le onze type (en 4-4-2). Un joueur du club élu
  joueur de la saison gagne 15 de moral et les supporters 3 points ; chaque joueur du club dans le onze type gagne 8 de
  moral, et les supporters 1 point (3 au plus). Deux trophées : « Élu par ses pairs » et « Trois dans le onze ». Le
  palmarès arrive dans la boîte de réception et reste dans l'historique des saisons.
- La cérémonie se joue une fois : les prix du club arrivent un par un, chacun avec sa clochette, le joueur de la saison
  en dernier avec une fanfare et la foule. Un bouton « Tout afficher » la passe ; elle s'affiche d'un coup pour qui
  préfère moins d'animations. Une étape franchie sonne aussi une fanfare, une seule fois, avec un reflet doré sur le
  bandeau « Franchi ! ». Le réglage du son du jeu s'applique.
- Déléguer à l'adjoint (Staff › Délégations, ou la case à cocher dans Équipe) : la tactique match après match (le style
  du club, l'état d'esprit selon le rapport de force, les consignes conseillées ; la formation reste la
  tienne), la composition (meilleur onze et meilleur banc disponibles) et les changements pendant le match (joueurs épuisés).
  Il faut un entraîneur adjoint ; chaque tâche se reprend en décochant.
- Confier les ventes au négociateur (Staff › Délégations, `src/core/cellule.ts`) : tu marques des joueurs « À vendre »
  (Marché › Vendre, colonne Négociateur : impossible sans négociateur au club, et marquer un joueur lui confie les
  ventes du même coup ; chaque joueur marqué dit dans Délégations s'il a un acheteur à sa valeur ou s'il attend) ; pendant le mercato, après chaque journée, il les vend au club qui paie le plus,
  jamais sous leur valeur, et demande 5 % de plus par point de négociation (une offre reçue pour un de ces joueurs est
  négociée de même). La saturation du marché (−20 % par vente au-delà de 2) s'applique : un joueur sans acheteur à sa
  valeur attend la journée suivante. Ce qu'il gagne au-dessus de la valeur s'affiche dans son bilan de saison.
- Confier les pépites au chef scout (Staff › Délégations) : pendant le mercato, il signe les pépites des rapports qui
  comblent un manque (une ligne de l'effectif trop courte, deux joueurs par place et deux gardiens, ou sans aucun joueur
  de 21 ans ou moins) et dont le potentiel estimé atteint le niveau de l'équipe. Les besoins sont recalculés après
  chaque signature ; la caisse doit suffire. Il ne lance pas de mission lui-même.
- Les autres tâches qui se font toutes seules (Staff › Délégations, `src/core/assistant.ts`, `staffRoutine`) :
  - les conférences de presse, confiées à l'adjoint : il répond sans faire de vagues (aucun effet, aucun pari), et la
    conférence ne s'affiche plus ;
  - les séances individuelles, confiées à l'adjoint : chaque semaine, une séance par joueur, aux plus jeunes et aux
    plus prometteurs de ceux qui progressent encore, sur l'exercice de leur axe de travail ou de leur poste ; seulement
    à ceux qui ont 85 de fraîcheur au moins (aucun risque de blessure), et pas pendant un stage ;
  - les soins, confiés au médecin chef : entre deux matchs, il soigne le blessé le plus fort d'abord, tant qu'il reste
    des soins et que la caisse garde de quoi payer une journée de salaires ;
  - la mission permanente d'un scout (Marché › Scout, « Il repart tout seul », ou la boucle d'une mission en cours ;
    `standingMissions` dans `src/core/scout.ts`) : à chaque retour, il repart pour la même mission (pays, poste, âge,
    critères), tant que la caisse garde une journée de salaires après le voyage. Faute d'argent, il reste à quai, le
    dit une fois, et repart quand la caisse revient. La boucle s'arrête d'un toucher, là ou dans Staff › Délégations.
- Recherche ciblée du scout : en plus du pays, du poste et de l'âge, tu lui donnes tes critères (qualité recherchée,
  niveau minimum, potentiel minimum, budget maximum). Il observe plus de joueurs et ne propose que ceux qui les
  remplissent tous, les plus forts sur la qualité demandée d'abord (frais de mission +30 %) ; trop exigeant, il revient
  avec le seul profil le plus proche. Il conseille aussi le pays qui convient le mieux à la recherche.
- Le scout (Marché › Scout) part en mission dans 13 pays : tu choisis le pays, le poste et l'âge (pépites, espoirs,
  confirmés). Il revient au bout de 2 à 4 journées avec 1 à 3 joueurs : des pépites à signer contre une prime, des
  joueurs à acheter. Plus il connaît le pays (et plus son flair est grand), meilleurs et moins chers sont les joueurs,
  et plus son avis sur leur potentiel est juste (sinon, gare aux fausses pépites). Un joueur repéré reste à faire : une
  pépite de 16 à 19 ans est de 15 à 11 points sous ton onze, un espoir de 9 à 5 points, un confirmé de 5 à 1 point.
  Une vraie pépite (potentiel de 4 à 10 points au-dessus de ton onze) est rare : de 1 joueur repéré sur 15 pour un
  débutant qui découvre le pays à 1 sur 4 pour un expert qui le connaît par cœur ; les autres ont le potentiel d'un
  joueur de ton effectif. Une pépite se signe pour 55 % à 70 % de sa valeur au prix du pays (30 % à 40 % avant), un
  joueur à recruter s'achète de 90 % à 105 %. Chaque mission lui apprend le pays. Un joueur du rapport
  signe ailleurs au bout de 3 journées.
- Coupe d'Europe : les 2 premiers de Division 1 affrontent la saison suivante les 5 premiers de chaque Division 1
  étrangère (4 tours ; une prime pour chaque tour passé : 50, 90 et 150 k€, puis 560 k€ pour la victoire finale, le
  double d'avant).
- Direction (Gestion › Direction) : sa confiance (0 à 100) bouge à chaque match et avec le bilan de fin de saison
  (objectifs, titre, montée, descente). Ultimatum à la trêve sous 35 ; sous 25 après le bilan, l'entraîneur est remercié
  et repart dans un club en difficulté de la même division. Une demande par saison : budget de transferts ou
  agrandissement du stade, acceptée si la confiance est assez haute.
- Le président (`src/core/president.ts`, `src/ui/president.tsx`) : il a un nom (le propriétaire lui-même, mécène ou
  magnat ; sinon un nom tiré pour le club) et un visage dessiné en code, qui sourit ou fronce les sourcils selon la
  confiance de la direction. Il convoque l'entraîneur dans trois cas, une réunion à la fois : après trois défaites de
  suite en championnat (au plus une fois toutes les 6 journées) ; quand l'un des trois meilleurs joueurs n'a plus qu'un
  an de contrat (journées 3 à 14, une fois par joueur) ; à chaque reprise, pour le budget de salaires. Chaque réponse
  annonce ses effets : promettre une victoire (+6 si elle vient au match suivant, −8 sinon), demander du temps (−3),
  secouer les joueurs (direction +2, moral du groupe −5) ; promettre une prolongation (+5 dès qu'il signe, −6 en fin de
  saison s'il ne l'a pas fait, rien s'il est vendu entre-temps) ou le laisser partir (−3). Pour le budget, comptes
  dans le rouge (caisse négative ou saison perdue) : il veut le baisser de 10 % ; le défendre demande 55 de confiance
  (sinon la baisse tombe quand même), l'accepter rapporte +4. Comptes sains : demander 10 % de plus (60 de confiance),
  s'en contenter (+2) ou faire avec moins (−10 %, +5). La réunion reste ouverte jusqu'au match suivant : sans réponse,
  la direction le note (−2). Tant qu'il attend une réponse, la réunion prend la place du prochain match (ou du stage, à
  la reprise) sur l'écran du club, comme une histoire ; une fois répondu, une petite carte en donne l'effet jusqu'au
  match. Gestion › Direction montre le président, sa dernière réunion et les promesses en cours.
- Le fil des supporters (`src/core/feed.ts`, `src/ui/feed.tsx`) : comme un réseau social. Six supporters types, dont
  les noms suivent le club (les ultras de la ville, Josette abonnée depuis 1971, le tacticien du dimanche, Gégé qui
  râle, Lucas 12 ans, le compte mercato du club), chacun avec son avatar dessiné. Après chaque match, deux ou trois
  messages courts : les ultras et le score (blasons et couleurs des deux clubs), Lucas et le visage du buteur ou de
  l'homme du match (sinon les chiffres du tacticien), et parfois une banderole (un derby, trois victoires ou trois
  défaites de suite) ou Gégé qui râle. Après chaque arrivée ou départ, l'annonce « officiel » avec le visage du joueur
  et le blason de son nouveau club, puis une réaction (une recrue de haut niveau ravit les ultras, la vente d'un des
  meilleurs fâche Gégé). Les arrivées et les départs se repèrent en comparant l'effectif à celui que le fil a vu la
  dernière fois : achats, ventes, fins de contrat et retraites passent par des chemins différents, et tous ne sont pas
  au journal des transferts. Les « j'aime » suivent la division et l'humeur des supporters. Le dernier message
  (avec son image) est sur l'écran du club ; tout le fil, en colonnes, dans Gestion › Supporters (les 12 derniers
  messages, puis les plus anciens sur demande, 40 au plus). Un nouveau club a de nouveaux supporters : le fil repart
  de zéro.
- Moral des joueurs (0 à 100) : victoires, temps de jeu et homme du match le font monter, la tribune pour un bon joueur
  le fait baisser. En match, il vaut jusqu'à +2 ou −3 points de niveau. Entretien individuel depuis la fiche joueur
  (toutes les 3 journées) ; promesse de temps de jeu lors d'une prolongation (−10 % sur la demande), à tenir.
- Promesses aux joueurs (`src/core/promises.ts`, `src/ui/promises.tsx`) : à un joueur qui réclame du temps de jeu ou
  veut partir, sa fiche propose deux promesses. Du temps de jeu : jouer la moitié des matchs qui restent. Une place de
  titulaire : titulaire 4 fois sur les 6 prochains matchs de championnat (2 sur 3 en fin de saison, rien à moins de 3
  journées de la fin) ; plus engageante, elle relève davantage le moral (+12 au lieu de +8). Elles se suivent match après
  match : tenue dès que le compte y est (moral +10, cohésion +1 si c'est un cadre), rompue dès qu'elle devient
  impossible : il exige son départ et part tout de suite, vendu à 80 % de sa valeur à un club autour de ta division qui
  peut payer l'indemnité et son salaire, même hors mercato (cohésion −3 si c'est un cadre). Si aucun club ne le peut
  (ou si l'effectif est au plus juste, ou s'il est prêté), il reste : moral −30, il demande son transfert, ne croit plus
  aux promesses jusqu'à l'intersaison, et son agent lui cherche un club (pendant le mercato, les offres arrivent deux
  fois plus souvent, pour lui). Un match où il est blessé ou suspendu ne compte pas ; si la saison finit avant, la
  promesse tombe sans rancune. Sur l'écran du club, une carte montre chaque promesse en cours avec le visage du joueur (une
  case par match pour une place de titulaire, une jauge pour du temps de jeu), en rouge quand il n'y a plus de marge ;
  dans l'effectif, la mention « promis titulaire 2/4 » rappelle la promesse au moment de composer l'équipe.
  Le moral et la carte « Joueur en feu » comptent dans les deux moteurs de match (le noyau spatial les ignorait).
- Forme du moment, pour tous les joueurs de tous les clubs : elle suit les notes des 5 derniers matchs joués, les plus
  récents comptant le plus, et deux ou trois matchs pèsent moins qu'une vraie série. Chaque note est comparée pour 70 % à
  la note moyenne de l'équipe ce jour-là (briller dans une équipe qui perd compte plus), avec une petite correction par
  poste. En match, elle vaut de −2 à +2 points de niveau, dans les deux moteurs. Cinq états : au sommet (▲▲), en
  confiance (▲), normale, en doute (▼), en plein doute (▼▼) ; sur une saison, environ 18 % des joueurs sont au-dessus,
  18 % en dessous. L'ordinateur, l'adjoint qui compose l'équipe et le bouton « Faire tourner » préfèrent, à niveau
  proche, le joueur en forme. La flèche s'affiche à côté du niveau dans la composition, du nom dans l'effectif, dans le
  tunnel d'avant-match (pour les deux équipes, avec la fraîcheur d'un joueur fatigué) ; la fiche du joueur montre son
  état et ses dernières notes. L'intersaison remet la forme à zéro.
- Caractère des joueurs, pour tous les clubs : un joueur sur deux environ a un trait marqué, tiré une fois pour toutes
  de son identifiant (les anciennes sauvegardes n'ont rien à convertir).
  - Meneur (7 %) : sur le terrain, toute son équipe gagne un demi-point de niveau ; quand il joue, une défaite pèse
    moitié moins sur le moral du groupe.
  - Professionnel (10 %) : progresse 15 % plus vite, récupère 10 % plus vite, prend 35 % de cartons en moins.
  - Tête brûlée (8 %) : 80 % de cartons en plus ; c'est souvent lui qu'on retrouve dans les bagarres de vestiaire.
  - Ambitieux (9 %) : progresse 10 % plus vite, supporte mal la tribune ; s'il est parmi les cinq joueurs les plus
    chers, un club d'une division supérieure (ou un grand club étranger) l'appelle : le vendre (jusqu'à +25 % sur sa valeur),
    le retenir par une prime et une promesse de temps de jeu, ou refuser net (moral −25, forme en chute, il demande
    son transfert).
  - Joueur des grands soirs (7 %) : +2 de niveau en coupe, en Coupe d'Europe, contre ton rival et contre les trois
    premiers de la division.
  - Irrégulier (7 %) : sa forme du moment pèse 60 % de plus, dans un sens comme dans l'autre.
  - Fidèle (6 %) : ne se plaint jamais de la tribune et ne demande jamais à partir.
  - Les deux moteurs de match en tiennent compte (cartons, meneur, grands soirs). Le trait s'affiche sur la fiche de
    chaque joueur (le tien, ceux du marché et des autres clubs) et dans le tableau de l'effectif.
- Capacités spéciales (`src/core/abilities.ts`) : trois joueurs sur dix ont un geste qu'ils font mieux que les autres,
  quel que soit leur niveau. La capacité est tirée une fois pour toutes de l'identifiant du joueur, parmi celles de son
  poste précis ; elle se voit sur sa fiche et, en étiquette, sur les grandes cartes du marché.

  | Capacité | Postes | Dans le match joué par le noyau | Dans le moteur par temps forts |
  |---|---|---|---|
  | Tireur de coups francs | milieux, sauf le milieu défensif | coup franc direct : 45 % d'imprécision en moins, plus de tirs placés ; il tire à la place des autres | coup franc : chance de marquer × 1,5 |
  | Tireur de penalties | milieu offensif, avant-centre | +8 points de chance de marquer ; il tire à la place des autres | penalty : chance × 1,08 |
  | Centreur | latéraux, milieux de couloir, ailiers | centres et corners : 40 % d'imprécision en moins ; il tire les corners | coup franc centré : chance × 1,2 |
  | Renard des surfaces | avant-centre | à moins de 12 m : 28 % d'imprécision en moins, plus de tirs placés | action collective, passe en profondeur : chance × 1,15 |
  | Frappe de loin | milieu central et offensif, attaquants | il tire jusqu'à 20 m environ (les autres, guère au-delà de 12) ; au-delà de 14 m, 32 % d'imprécision en moins | frappe de loin : chance × 1,3 |
  | Dribbleur | milieux de couloir, milieu offensif, ailiers | on lui prend le ballon moins souvent (10 points de chance en moins par duel) | action individuelle : chance × 1,2 |
  | Dernière passe | défenseur central, milieux de l'axe | passe en profondeur : les défenseurs pris à contre-pied mettent 0,8 s à se retourner (0,45 s d'ordinaire), 40 % d'imprécision en moins | — |
  | Récupérateur | défenseurs, milieu défensif et central | +10 points de chance de prendre le ballon dans un duel, 30 % de fautes en moins | — |
  | Roi des airs | défenseur central, avant-centre | +12 points de chance dans un duel aérien, en attaque comme en défense ; têtes 22 % plus précises | centre, corner : chance × 1,2 |
  | Infatigable | latéraux, milieux | 30 % de fatigue en moins | — |
  | Pare-penalties | gardien | −10 points de chance de marquer pour le tireur | penalty : chance × 0,88 |
  | Gardien libéro | gardien | il sort 6 m plus loin au-devant des ballons en profondeur | — |

  Le moteur par temps forts ne connaît pas les positions : les capacités qui ne tiennent pas à la frappe n'y comptent
  pas. `npm run notes -- --capacites` mesure sur des matchs entiers celles qui s'y prêtent (toute l'équipe à domicile
  la reçoit, puis personne) : dribbleur, 34,5 → 25,9 ballons perdus dans les pieds par match ; récupérateur, 36,8 →
  46,1 ballons pris et 15,8 → 12,0 fautes ; infatigable, 90 % → 93 % d'énergie à la 30e minute ; centreur, 2,8 → 3,0
  centres repris ; dernière passe, 0,38 → 0,72 passe en profondeur reprise ; frappe de loin, 10,5 → 21 tirs. Les
  autres tiennent à un geste trop rare pour se lire sur un match : les tests les vérifient sur des gestes isolés (300
  coups francs à 21 m : 85 cadrés au lieu de 41 ; 300 tirs à 9 m : 50 buts au lieu de 39 ; 400 duels aériens ; 500
  penalties). Avec les capacités, le championnat du noyau tient la référence (420 matchs : 2,30 buts, 24,4 tirs, 8,2
  cadrés, 2,53 points par match avec 10 points de niveau en plus), et cinq carrières d'essai sur six sont en Division 1
  après dix saisons (la sixième est première de Division 2).

  Les capacités à entraîner (2026-12-06, `src/core/study.ts`, onglet Équipe › Capacités) : un joueur peut aussi
  apprendre une capacité de son poste, deux au plus en comptant celle de naissance. Une, deux ou trois places d'élève
  selon l'entraîneur adjoint (une note de 2 environ ouvre la deuxième, de 3 la troisième). Chaque journée de
  championnat donne des points à l'élève : 100 pour le bronze, 150 de plus pour l'argent, 200 de plus pour l'or. Le
  bronze donne 40 % de l'effet, l'argent 70 %, l'or tout l'effet, comme une capacité de naissance (`GRADE_SHARE`, et
  `mix` qui rend les deux bouts tels quels : sans capacité apprise, les matchs sont identiques au bit près). Le rythme :
  30 points par journée, fois l'âge (×1,5 à 18 ans, ×0,45 au-delà de 36), le talent (ses notes détaillées liées au geste,
  ×0,78 à 30, ×1,4 à 80), le préparateur qui l'enseigne (+15 % par niveau) et les séances de la semaine qui travaillent
  les mêmes notes (+15 % chacune). Sur les effectifs de départ (16 clubs) : le bronze en 3 journées (2 à 5), l'or en 12
  (9 à 19 ; 9 avant 22 ans, 18 après 30), sur une saison de 18 journées. Le prix : 3 points de fraîcheur par semaine
  de travail ; un blessé s'arrête sans rien perdre ; un joueur qui part garde ses niveaux, pas son travail en cours.
  Les clubs de l'ordinateur en entraînent aussi (7 décembre 2026, `pickStudents` et `seedLearned` dans study.ts) :
  trois élèves en première division, deux dans les deux suivantes, un en quatrième (`AI_PLACES`), choisis d'office parmi
  les joueurs de 29 ans au plus qui apprendraient le plus vite, au rythme d'un staff moyen (`AI_COACH_LEVEL`) et sans
  séance qui les aide. Un club ne prend plus de nouvel élève quand assez de ses joueurs ont déjà appris une capacité
  (`AI_TARGET` : 35, 28, 22 et 16 % de l'effectif) : sans ce plafond, 91 % des joueurs de première division en avaient
  une au bout de quatre saisons. Au départ d'une carrière, des joueurs adverses de 22 ans et plus en ont déjà appris une,
  en bronze ou en argent, d'autant plus souvent qu'ils sont expérimentés et jouent haut (`SEED_SHARE`, tiré de
  l'identifiant). Mesuré sur quatre saisons (monde 4242, avec l'étranger) : la part des joueurs qui ont une capacité, de
  naissance ou apprise, passe de 47 % au départ à 60 % environ en première division, et de 39 % à 46 % en quatrième, puis
  ne bouge plus. Le travail en cours garde le club où il a commencé (`study.club`, `studyOf`) : un joueur recruté ne
  l'emporte pas, et ne prend pas de place d'élève chez toi. Le rapport « Face au prochain adversaire » (Équipe ›
  Consignes) montre les joueurs de son onze probable qui ont une capacité, en pastilles à la couleur de leur niveau.

  Deux défauts plus anciens ont été corrigés en chemin, révélés par des matchs de test qui avaient changé : un tir
  qu'un joueur de champ récupérait sans que le noyau le signale (une tête trop molle) restait sans issue jusqu'au
  prochain arrêt de jeu, et sa scène du match rejouable commençait après la frappe ; il est maintenant manqué dès
  que quelqu'un contrôle ou rejoue le ballon. Et un coup de pied arrêté ordonné par l'entraîneur (le coup franc à
  22 mètres, le dernier corner) se joue sans temps mort : avec lui, il partait à la minute suivante, ou jamais en
  toute fin de match.
- Notes cachées (`src/core/character.ts`) : trois choses qu'on ne lit sur aucune fiche avant d'avoir vu jouer le
  joueur, chacune sur cinq degrés, tirées une fois pour toutes de son identifiant et accordées à son trait.
  - Régularité, de « très irrégulier » à « un métronome » : à chaque match, le joueur est au-dessus ou en dessous de
    son niveau, de 2,4 points au plus pour le plus irrégulier, de 0,2 pour le plus régulier (`dayNoise` : son jour,
    tiré de la graine du match). Un irrégulier (le trait) l'est toujours, un professionnel est toujours régulier.
  - Grands matchs, de « se cache dans les grands matchs » à « se sublime dans les grands matchs » : de −2 à +2 points
    de niveau en coupe, en Coupe d'Europe, contre ton rival et contre les trois premiers. Le joueur des grands soirs
    (le trait) y garde ses 2 points ; avant, les autres joueurs n'y changeaient pas.
  - Robustesse, de « très fragile » à « jamais blessé » : le risque de blessure en match, de 1,7 fois celui d'un joueur
    ordinaire à 0,55 fois. Un professionnel n'est jamais fragile.
  - En moyenne, ces notes ne changent rien : le jour et les grands matchs s'annulent d'un joueur à l'autre, et le
    risque de blessure moyen reste celui d'avant. Elles comptent dans les deux moteurs de match.
  - Ce que le club en sait : il découvre la régularité d'un joueur après 8 matchs joués sous tes ordres, son goût des
    grands matchs après 3 grands matchs, sa robustesse après 12 matchs. Le rapport d'un scout qui connaît bien le pays
    dit la régularité du joueur repéré ; un bon analyste, sa robustesse. La fiche du joueur le montre (« Régularité —
    À découvrir : encore 5 matchs sous tes ordres », puis « Régularité — Régulier », avec son degré, 4/5) ; pour un
    joueur d'un autre club, seules les notes connues s'affichent.
  - Mesuré après ces notes : le championnat du noyau tient la référence (420 matchs : 2,34 buts, 22,5 tirs, 7,5
    cadrés, 2,46 points par match avec 10 points de niveau en plus), et cinq carrières d'essai sur six atteignent la
    Division 1 en dix saisons (la sixième est troisième de Division 2 ; elles y arrivaient toutes les six avant).
  - La référence du moteur par temps forts (`npm run reference`) a une mesure juste hors de sa tolérance : les buts de
    l'équipe relevée de 10 points (2,28 pour 2,40, tolérance 0,12). Cela ne vient pas des notes cachées (2,29 sans
    elles) mais des équipes jumelles de cette mesure, vraiment jumelles depuis `Player.detailSeed` : elles ne
    l'étaient plus depuis les postes précis. La référence enregistrée n'a pas été refaite.
- Finances de vrai club (voir `src/core/finances.ts`) :
  - Droits télé : une part fixe à chaque journée (1 × l'échelle de la division : 1 k€ en Division 4, 6 k€ en Division 1),
    autant de plus quand le match est à l'affiche (contre le rival, contre un des trois premiers, ou quand on y est
    soi-même), et la part au classement en fin de saison (l'ancienne prime de fin de saison ; doublée pour le
    champion, chez les clubs de l'ordinateur aussi).
  - Maillots : les trois vedettes du club, les joueurs les plus au-dessus du niveau de leur division (de 4 points et plus),
    font vendre des maillots à chaque journée, d'autant plus qu'elles marquent et sont homme du match, et que les
    supporters sont nombreux. Vendre sa star, c'est perdre ces ventes. Gestion › Finances montre qui les fait vendre.
  - Budget de salaires : fixé par la direction à chaque reprise (et à l'arrivée dans un club, ou d'un propriétaire) :
    78 % des recettes attendues (sponsors, la moitié d'une billetterie, droits télé, maillots, primes, part au classement
    pour une 5e place), un peu des réserves de la caisse (un quart, étalé sur la saison, au plus un quart du budget), et
    plus avec un propriétaire (mécène +8 %, fonds +15 %, magnat +30 %). Il monte en cours de saison si l'on signe un
    meilleur sponsor, jamais il ne baisse. Toute arrivée qui le ferait dépasser est refusée : achat (comptant, en
    plusieurs fois, négocié), recrue du scout, joueur libre, prêt, échange (le salaire du joueur qui part est déduit).
    Si la masse salariale le dépasse déjà à la reprise, la direction la gèle à ce niveau. La marge restante s'affiche
    sur les écrans du marché, du scout et des joueurs libres ; le bilan de la journée détaille télé et maillots.
  - Sur 4 carrières automatiques de 10 saisons, le budget freine surtout en Divisions 4 et 3 ; les mêmes clubs
    atteignent la Division 1, un peu plus riches à la fin (télé et maillots : environ 450 k€ par saison en Division 1).
- Temps de jeu : un des 18 meilleurs joueurs du club, disponible mais laissé en tribune 5 matchs de championnat
  d'affilée (3 pour un ambitieux, jamais pour un fidèle), réclame du temps de jeu (moral −5, étiquette « veut jouer ») ;
  4 matchs de plus, il demande son transfert (moral −10, puis −3 par match, étiquette « veut partir »). Le faire jouer
  arrange tout ; depuis sa fiche, « Lui promettre du temps de jeu » le fait patienter (la moitié des matchs restants,
  à tenir comme toute promesse).
- Objectifs de la direction : 3 ou 4 par saison (place visée, parcours en coupe, défi du club), chacun récompensé.
- Défis de la période (`src/core/period.ts`) : la saison se joue en six périodes de trois journées de championnat. Le
  rythme suit le temps du jeu, pas l'horloge : une période dure trois matchs, qu'on les joue en une soirée ou en un
  mois, et rien ne se perd quand on ne joue pas. Chaque période a trois défis, un facile, un moyen et un difficile,
  tirés selon son calendrier (pas de « gagner à l'extérieur » sans match à l'extérieur, pas de « faire marquer un
  jeune » sans jeune dans l'effectif), sans reprendre ceux de la période d'avant : faciles (ouvrir le score, garder sa
  cage inviolée, marquer 3 buts sur la période, avoir le ballon plus souvent que l'adversaire), moyens (gagner à
  domicile, à l'extérieur, marquer dans le dernier quart d'heure, faire marquer un joueur de 21 ans ou moins, marquer
  3 buts dans un match), difficiles (gagner 2 matchs, rester invaincu, un doublé, gagner avec 2 buts d'écart, battre
  le mieux classé des adversaires de la période, gagner le derby). Primes : 1,5, 2,5 et 4 fois l'échelle de la
  division (de 1,5 k€ en Division 4 à 9 k€ en Division 1 pour un défi facile), 3 fois de plus si les trois sont
  réussis, et les supporters suivent (+1 par défi, +2 pour les trois). Chaque période a son thème : la rentrée
  (journées 1 à 3 : chaque victoire fait monter les supporters un peu plus), le choc de Noël (journées 7 à 9 : le
  dernier match avant la trêve est un défi à part, primes +25 %) et le sprint final (journées 16 à 18 : rester
  invaincu, primes +50 %) ont leur place ; ailleurs, la semaine du derby quand le rival est au calendrier (le derby est
  le grand défi, primes +50 %), sinon la fièvre du stade (un quart de recette en plus à chaque victoire à domicile),
  la vitrine des jeunes (chaque but d'un jeune fait monter les supporters, primes +25 %) ou les gros morceaux (battre
  un club mieux classé, primes +25 %). La carte « Défis de la période » est sur l'écran du club, sous « À décider » ;
  le prochain match rappelle le défi qui s'y joue (derby, club mieux classé, choc de Noël) ; la boîte de réception
  annonce chaque période, chaque défi réussi et le bilan de la période. Deux trophées : « Sans faute » (les trois défis
  d'une période) et « Toujours partant » (25 défis réussis). Sur 48 saisons simulées (4 clubs, 6 mondes, 2 saisons
  chacun), un défi facile réussit environ 7 fois sur 10, un moyen 4 fois sur 10, un difficile 3 fois sur 10 ; une
  période sur cinq est réussie en entier, et les défis rapportent environ 30 fois l'échelle de la division par
  saison (les cartes de récompense, environ 85). Une partie d'avant les défis reçoit les siens à la journée suivante.
- Plus de riposte artificielle des grands clubs (ils recevaient des stars de ton niveau dès que tu dominais la
  Division 1) : un rival se renforce avec son argent, ou grâce à un repreneur. Tout le monde veut toujours battre le
  champion : en championnat, l'adversaire joue à +4 % contre le champion en titre (+2 % par titre de plus d'affilée,
  jusqu'à +8 %) et +2 % contre le leader.
- La vente immédiate exige un club capable de payer : l'argent des transferts vient des caisses des clubs. Un club de l'ordinateur garde la moitié de sa caisse quand il t'achète un joueur, et au-delà de 2 ventes immédiates par mercato, chaque vente fait baisser de 20 % le prix des suivantes (sinon, en Division 1, revendre ses jeunes en série ruinait les rivaux et faisait exploser la caisse).
