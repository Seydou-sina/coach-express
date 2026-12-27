# Le noyau spatial

Ce document vient du README (décembre 2026) : le moteur de match qui calcule vraiment où sont les joueurs et le ballon,
son calibrage, et le journal de ses quatorze tours de réglage. Le résumé est dans le [README](../README.md#noyau-spatial).

`src/core/spatial/` est le début d'un moteur qui calcule vraiment où sont les joueurs et le ballon. Il vit à côté du
moteur actuel et ne change rien au jeu tant qu'il ne tient pas la référence du moteur (voir le README, « Référence du moteur de match »).

Étapes 1 à 5, faites : les déplacements, le ballon vivant, les décisions des joueurs, la tactique, puis les règles.

- `pitch.ts` — le terrain, ses buts, la place de base de chaque joueur dans sa formation (l'affichage s'en sert aussi).
- `ball.ts` — la physique du ballon : il roule en ralentissant (une passe à 15 m/s fait une trentaine de mètres), vole
  sous la pesanteur et le freinage de l'air, rebondit de moins en moins haut, puis roule.
- `world.ts` — l'état du match : les 22 joueurs (vitesse de pointe de 6 à 8,6 m/s et accélération tirées de la note
  physique ; toucher de balle, récupération, sang-froid et arrêts tirés des autres notes), le porteur du ballon, la
  remise en jeu en attente, le score, les événements et les chiffres du match.
- `step.ts` — un pas de match : chacun court (freinage à l'approche, pas de démarrage ni d'arrêt instantané, deux
  joueurs ne se traversent pas), puis les rencontres se règlent. Un joueur à portée d'un ballon libre tente de le
  contrôler, plus difficilement s'il arrive vite ou en l'air : réussi par un coéquipier du passeur, c'est une passe
  réussie ; par un adversaire, une interception. Un adversaire au contact du porteur tente de lui prendre le ballon
  (sa récupération contre le toucher de balle du porteur). Sur un tir, le gardien plonge : il capte, repousse ou
  s'incline, selon ses arrêts, la force du tir et la distance.
- `kicks.ts` — la passe (au sol, ou par les airs au-delà de 30 mètres), le tir, et les sorties : touche, corner ou six
  mètres selon le dernier joueur à avoir touché le ballon, engagement après un but, poteaux et barre qui renvoient le
  ballon en jeu. Aucune frappe n'est parfaite : son écart dépend du joueur, de la distance et de la pression.
- `brain.ts` — les décisions des joueurs. Chaque endroit du terrain a une valeur : la chance qu'un ballon gardé là mène
  à un but (presque rien dans son camp, à peu près la moitié de la chance de marquer d'un tir pris de là près du but).
  Le porteur pèse ses options une à une : chaque passe possible (au sol ou par les airs), conduire le ballon (droit
  devant ou en repiquant), le protéger, tirer (à moins de 25 mètres environ), dégager (seulement le gardien, ou dans son
  camp sous la pression). Pour chacune il estime sa chance de réussir (un adversaire peut-il couper la trajectoire à
  temps ? le receveur est-il démarqué ? sur un dribble, chaque défenseur sur le chemin est un duel) et ce qu'elle vaut :
  ce qu'elle rapporte si elle réussit, moins ce que coûte le ballon perdu à cet endroit. Il prend la meilleure, avec
  une hésitation à la mesure de son sang-froid : un joueur calme ne choisit jamais une option nettement moins bonne, un
  joueur nerveux parfois. Sans le ballon, chaque attaquant cherche la place la plus dangereuse et la plus facile à
  servir près de son poste ; en défense, le plus rapide presse le porteur, le suivant couvre derrière lui, les autres
  marquent l'attaquant le plus dangereux de leur zone, côté but. Le gardien se place sur la ligne ballon-but et va là
  où un tir, ou un ballon qui file vers son but, va franchir sa ligne. Un défenseur sur la trajectoire d'un tir le
  contre une fois sur trois. La passe en profondeur : quand le porteur a du temps au milieu du terrain et qu'il y a de
  l'espace derrière la défense, l'avant-centre lance son appel jusqu'à la ligne des défenseurs ; le porteur peut alors
  jouer le ballon dans l'espace derrière eux, au sol (entre les défenseurs) ou lobé (par-dessus), et elle réussit si le
  coureur y arrive avant tout adversaire, gardien compris. Les défenseurs dépassés doivent d'abord se retourner (un
  demi-temps), le gardien non.
- `tactics.ts` — la tactique du jeu (formation, style, état d'esprit, consignes) traduite en réglages du terrain :
  hauteur du bloc (défense basse, normale, haute, et l'état d'esprit qui l'avance ou la recule encore), bloc qui se
  resserre en défense (d'autant plus qu'il est bas), largeur en attaque, zone de pressing (bas : seulement près de son
  but, en tenant le porteur à distance ; normal : jusqu'au milieu de terrain adverse ; haut : partout, à deux), jeu court
  ou long (les passes de plus de 25 mètres valent moins ou plus), goût du risque (une équipe offensive craint moins de
  perdre le ballon et tire plus volontiers), rythme (la contre-attaque rejoue vite, la possession pose le jeu), piège du
  hors-jeu (la ligne de défense monte d'un bloc, à plat, quand le porteur est loin de son but).
- `rules.ts` — les règles. Un défenseur qui va au contact commet parfois une faute (plus souvent s'il est peu adroit,
  fatigué, ou si son équipe presse haut ; deux fois moins s'il est averti, et deux fois moins dans sa propre surface) :
  coup franc direct à l'endroit de la faute, ou penalty dans la surface. Carton jaune selon le danger de l'action et le
  sang-froid du fautif ; second jaune (l'arbitre hésite davantage) ou dernier défenseur qui fauche un attaquant lancé
  vers le but : rouge, et l'expulsé va se ranger le long de la touche, son équipe joue à dix. Sur un coup franc proche du
  but, trois défenseurs font le mur à 9,15 m ; bien placé (à moins de 28 m, dans l'axe), le tireur tente sa chance
  directement, d'autant plus souvent qu'il est adroit (voir « Coups de pied arrêtés » dans contenu-du-jeu.md). Le penalty : tout le monde hors de la
  surface, le gardien sur sa ligne, but environ trois fois sur quatre (un peu plus pour un tireur calme). Le hors-jeu se
  juge quand le ballon part (pas sur une touche, un corner ni un six mètres) et se siffle quand le joueur hors jeu touche
  le ballon : coup franc indirect. Mi-temps à la 45e minute (chacun récupère un peu, l'équipe à l'extérieur engage), fin à
  la 90e. Chacun se fatigue en courant, d'autant plus qu'il sprinte et que son équipe presse haut ; sa vitesse de pointe
  et son accélération suivent son énergie. Un joueur fauché se blesse parfois : il est remplacé s'il reste un changement,
  sinon il joue diminué. Le noyau fait les changements d'une équipe qui les lui laisse : à la 60e, 70e et 80e minute, le
  joueur le plus fatigué sort, cinq changements au plus.
- **Tes changements** : avant le coup d'envoi, titulaires et remplaçants s'échangent librement, sans compter de
  changement. Pendant le match, un changement fait pendant la pause s'annule (« Annuler ce changement ») tant que le jeu
  n'a pas repris ; les joueurs sortis restent visibles, en grisé, sous « Sortis ».

Le noyau avance par pas fixes de 20 ms et n'utilise que l'addition, la multiplication, la division et la racine carrée,
qui donnent le même résultat sur toutes les machines : la même graine redonne le même match au bit près, ce que prouve
une empreinte de l'état (`hashSpatial`).

Mesures sur cet ordinateur, à prendre avec prudence (le processeur était souvent occupé par d'autres programmes) :
entre 3 et 5 secondes pour un match de 90 minutes (270 000 pas), soit environ 1 000 fois plus vite que le temps réel,
mais des centaines de fois plus lent que le moteur actuel (6 ms) : les matchs des autres clubs resteront sur le moteur
actuel. Épreuves d'endurance : 1 000 matchs sans aucun blocage avec les choix provisoires de l'étape 2, puis 50 matchs
avec les vraies décisions de l'étape 3 (pas une remise en jeu forcée, jamais plus d'une seconde de ballon abandonné).

Chaque consigne déplace bien ce qu'elle promet : `npm run tactics` fait jouer l'équipe à domicile avec chacune des
valeurs d'une consigne contre le même adversaire (6 matchs de 30 minutes par valeur, chiffres ramenés à 90 minutes) :

| Consigne | Mesure | Valeurs |
|---|---|---|
| Pressing | part des passes de relance adverses jouées sous la pression (depuis le onzième tour ; avant : l'espace laissé au porteur) | bas 21 % · normal 29 % · haut 33 % |
| Hauteur de la défense | distance de son but au défenseur le plus reculé | basse 22,3 m · normale 27,6 m · haute 28,3 m |
| Piège du hors-jeu | distance de son but au défenseur le plus reculé | sans 27,1 m · avec 28,5 m |
| Largeur | écartement en attaque (écart type) | étroit 11,8 m · normal 14,2 m · large 16,4 m |
| Jeu court ou long | part des passes de plus de 30 mètres | court 1,7 % · mixte 4,2 % · long 9,8 % |
| État d'esprit | tirs | défensif 2,0 · équilibré 6,5 · offensif 14,0 |
| Style | passes par possession | contre 3,2 · pressing 5,5 · possession 7,1 |

Les sept consignes déplacent leur mesure dans l'ordre attendu, après le calibrage (étape 6, plus bas). Deux mesures ont
changé en chemin, parce que les anciennes comptaient trop peu d'événements et sortaient dans le désordre au gré du
hasard : le pressing se mesure à l'espace laissé au porteur (relevé à chaque pas) plutôt qu'aux ballons gagnés près du
but adverse (une dizaine par match), et le style au nombre de passes par possession plutôt qu'au total des passes.
L'état d'esprit, qui compte des tirs (à peine un par match de 30 minutes), reste la mesure la plus bruitée : sur 6 matchs
par valeur, il sort parfois dans le désordre, et se remet dans l'ordre sur 24. Le style aussi demande 24 matchs pour
départager le pressing et la possession, qui ne diffèrent que de quelques dixièmes de passe. `npm run tactics -- --only pressing --matches 24`
refait une seule mesure, plus solidement.

Où en sont les chiffres du jeu (50 matchs entre équipes sans consigne particulière, après la passe en profondeur) :

| Par match | Noyau | Référence (moteur actuel) |
|---|---|---|
| Buts | 3,8 | 2,4 |
| Tirs | 22,8 | 24 |
| Tirs cadrés | 11,3 | 8,4 |
| Passes | 1 580, dont 86 % réussies | non mesuré (environ 900 et 80 % dans le vrai football) |
| Passes en profondeur | 0,4, dont 18 % reprises par le coureur | non mesuré |
| Fautes | 26,1 | non mesuré (environ 22 dans le vrai football) |
| Cartons jaunes | 3,8 | 3,85 |
| Cartons rouges | 0,18 | 0,23 |
| Blessures | 0,4 | 0,55 |
| Changements | 6,2 | non mesuré |
| Penalties | 0,12 | environ 0,35 (15 % des buts) |
| Hors-jeu | 0,1 | non mesuré (environ 4 dans le vrai football) |
| Victoires à domicile | 34 % | 42 % |
| Matchs nuls | 20 % | 27 % |

Les appels de l'avant-centre étirent la défense : les tirs sont presque au niveau de la référence (22,8 contre 15,6
avant la passe en profondeur), mais trop sont cadrés et les buts sont maintenant trop nombreux (3,8 contre 2,7 avant).
La passe en profondeur elle-même reste rare, et ne trouve son coureur qu'une fois sur cinq : les défenseurs se
replacent encore trop vite et le gardien sort trop bien ; d'où aussi presque aucun hors-jeu. Les cartons et les
blessures sont au niveau de la référence ; il y a toujours presque deux fois trop de passes, trop sûres, et trop peu de
penalties. Tout cela est l'objet du calibrage. Épreuve d'endurance : 50 matchs, aucun blocage.

Pour le voir : `npm run spatial`, puis « Revoir un match exporté » et le fichier `sauvegardes/noyau-spatial.json` (cinq
minutes de jeu). `npm run spatial -- --trace 30` affiche les 30 premières décisions d'un porteur du ballon : ce qu'il a
choisi, avec sa chance de réussite et sa valeur, et les meilleures options qu'il a écartées. `npm run spatial --
--matches 250 --from 251` joue un lot d'une épreuve d'endurance.

## Calibrage (étape 6, en cours)

`npm run calibrate` rejoue avec le noyau le championnat type de la référence (les dix clubs d'une division, avec leur
vraie tactique) et l'effet du niveau (deux équipes jumelles, l'une relevée de 10 points), et compare chaque mesure à
`tools/reference.json`. Le noyau étant des centaines de fois plus lent que le moteur actuel, il joue 180 matchs au lieu
de 16 200 : un écart n'est compté que s'il dépasse la tolérance de la référence et deux marges d'erreur de l'échantillon.
Les réglages sont rassemblés dans `src/core/spatial/tune.ts`.

Ce que le calibrage a changé dans le noyau :

- Les qualités d'un joueur se calculent par rapport à la moyenne des 22 titulaires du match, l'écart étant amplifié trois
  fois (`skill`). Comme dans le moteur actuel, seul l'écart entre les équipes compte : sans cela, un meilleur effectif ne
  gagnait pas plus souvent, et en Division 1 tous les joueurs auraient buté contre le plafond.
- L'équipe à domicile gagne 4 points sur chacune de ses qualités (`home`).
- Les tirs sont moins précis et les gardiens meilleurs (`shotSpread`, `saveBase`) ; on tente sa chance d'un peu plus loin
  (`shotMin`).
- Garder ou passer le ballon devant un bloc regroupé vaut moins, comme le tir : une équipe de possession ne tourne plus
  indéfiniment sans tirer.
- Quand le porteur adverse a du temps, la ligne de défense recule pour protéger son dos ; le gardien sort au-devant des
  ballons qui filent vers sa zone et les prend à la main dans sa surface.
- La hauteur de la défense ne décale plus l'équipe quand elle attaque, et une défense haute monte de 2 m (au lieu de 7) ;
  le second presseur d'un pressing haut ne sort que pour harceler la relance adverse.
- Pour rendre aux consignes leur effet : l'état d'esprit avance ou recule aussi l'équipe quand elle attaque (4 m) ; un
  pressing bas fait reculer le bloc de 3 m et n'attaque le porteur qu'à 34 m de son but ; une défense basse ou haute
  pèse plus sur la ligne qui recule quand le porteur a du temps ; et un joueur pressé de près rate plus souvent sa passe
  ou son tir. La possession craint davantage de perdre le ballon, la contre-attaque accepte le risque.
- **Le centre.** Un joueur sur un côté, à moins de 32 m de la ligne de but adverse, peut centrer vers le premier poteau,
  le point de penalty ou le second poteau. Il pèse la chance que le ballon arrive, que le gardien ne sorte pas le
  capter, et qu'un coéquipier gagne le duel aérien ; le centre vaut alors une tête, deux fois moins dangereuse qu'un tir
  du pied. Dès qu'un coéquipier a le ballon sur un côté dans le camp adverse, les attaquants et le milieu le plus avancé
  filent dans la surface. Le ballon part en cloche (sommet vers 3 m) et redescend à hauteur de tête sur le point visé.
  À l'arrivée, l'attaquant et le défenseur au contact sautent : gagné par l'attaque, c'est une tête au but, ou une reprise
  du pied si le ballon arrive bas ; gagné par la défense, elle le renvoie loin de la tête. Le gardien ne sort que sur
  un centre qui tombe près de sa petite surface. Un corner se centre aussi : l'équipe qui le tire monte ses attaquants et
  ses deux défenseurs centraux, l'autre défend en zone devant son but. Une équipe qui joue large, ou long, centre plus
  volontiers (`cross` règle l'attrait du centre, `headSpread` l'imprécision des têtes).
- Les têtes s'ajoutant aux tirs, on tente sa chance de moins loin (`shotMin` : 22 m environ en face du but) et les
  gardiens sont un peu meilleurs (`saveBase`).
- **Les affiches.** `npm run affiches` joue chaque rencontre de deux styles et range les buts selon le début de l'action
  (remise en jeu, ballon gagné dans le camp adverse, contre, action construite), avec les ballons perdus par zone. Il a
  montré deux excès opposés, et ce qu'on y a changé :
  - Face à un bloc bas, l'équipe qui avait le ballon restait groupée dans son camp, à vingt mètres de la défense
    adverse, et tournait sans fin (16 passes par possession, un tir par match). Elle monte maintenant dans l'espace
    qu'on lui laisse, jusqu'à la ligne des défenseurs adverses, quand le bloc adverse attend devant son but (`squeeze`).
    Une possession qui dure sans rien donner rend aussi l'équipe impatiente : elle craint moins de perdre le ballon et
    tente sa chance de plus loin (`patience`, `eager`).
  - Entre deux équipes de pressing, le ballon changeait de camp près de 300 fois par équipe et par match : un défenseur
    au contact gagnait trop souvent son duel (`duel`, de 42 à 30 %), et le pressing haut harcelait jusqu'au gardien
    adverse. Il laisse maintenant relancer le gardien et ses défenseurs, à moins de 35 m de leur but.
  - Les cartons sont un peu plus fréquents sur une faute, et l'expulsion pour une faute de dernier recours aussi.
- **Le second tour sur les affiches.** Les écarts restaient énormes : 4 buts entre deux équipes de pressing, 0,4 à 0,6
  entre deux équipes de contre-attaque (3 tirs chacune, 14 passes par possession sans jamais avancer).
  - Une possession qui ne mène à rien fait maintenant monter toute l'équipe, jusqu'à 8 m de plus (`surge`), et l'écarte
    de 20 % : c'est ce qui débloque les matchs fermés. L'impatience vient plus tôt (12 s au lieu de 15) et plus fort
    (`patience`, `eager`) ; en revanche, elle ne fait presque plus tirer de plus loin.
  - Les blocs sont moins extrêmes : une défense basse recule de 5 m (au lieu de 7), une haute monte de 2 (au lieu de
    3), un pressing bas recule de 2 (au lieu de 3). Le pressing haut laisse relancer jusqu'à 40 m du but adverse (au
    lieu de 35) et se tient à 1,3 m du porteur (au lieu de 0,8). La possession craint un peu moins de perdre le ballon.
  - Un passeur pressé de près estime qu'une passe ratée serait coupée près de lui, là où l'adversaire la récupère.
- Moins de tirs, mieux choisis (`shotMin` : 5,8 % de chance de marquer au moins) et moins précis (`shotSpread`,
  `headSpread`) ; les gardiens un peu meilleurs (`saveBase`), le poids du niveau à 3,05 (`skill`). Comme une parade
  n'est tentée que sur un tir à portée du gardien, et qu'elle plafonne à 94 %, c'est la précision des tirs, plus que le
  gardien, qui règle le nombre de buts.
- Un carton rouge direct pour une faute grossière : rare (0,1 à 0,4 % des fautes, selon le sang-froid du fautif).
- **Les corners** (1 par match, au lieu d'une dizaine dans le vrai football). Un corner suit un ballon touché en dernier
  par un défenseur avant de sortir derrière sa ligne, et presque rien n'y menait : un tir contré repartait vers le
  terrain, une parade aussi, une tête défensive partait toujours vers l'avant. Il y en a maintenant quatre sources :
  le tir contré qui garde sa course mais file de côté, hors du cadre (`deflect`) ; la parade d'un gardien près de sa
  ligne détournée au-dessus de la barre (`tipOver`) ; la tête défensive à peine effleurée près de son but (`glance`) ;
  le centre au ras du sol contré par un défenseur (`crossBlock`). Chaque corner amenant des têtes, le duel aérien sur un
  centre donne maintenant l'avantage au défenseur, qui fait face au jeu et saute avec l'attaquant dès 2,2 m (`aerial` :
  36 % de base pour l'attaquant, au lieu de 42 %, et l'attaquant n'est plus seul dès que le défenseur est à 1,6 m) ; les
  têtes sont moins précises, et le poids du niveau un peu plus faible (`skill` : 2,9).
- **Le troisième tour : trois comportements de vrai football.**
  - **L'état du score.** De la 55e à la 80e minute, de plus en plus, l'équipe menée monte (jusqu'à 5 m, `urgency`) et
    craint moins de perdre le ballon ; celle qui mène recule de moitié et ferme le jeu. Les fins de match sont plus
    disputées : les nuls passent de 21 à 25 %.
  - **La défense haute tient sa ligne.** Un défenseur qui marque suivait son attaquant jusque dans son dos : c'était
    l'attaquant le plus avancé qui fixait la hauteur de la ligne, quelle que soit la consigne. Une défense haute ne
    descend plus sous une hauteur qui suit le ballon (`hold` : 38 % de la distance du ballon à son but, un peu moins
    face à un porteur libre), quitte à laisser l'attaquant hors jeu. Elle se tient maintenant 1,9 m plus haut qu'une
    défense normale (au lieu de 0,6 m).
  - **La frappe de loin face à un bloc bas** : devant une équipe regroupée devant son but, on tente sa chance un peu
    plus loin (`longShot`). Les tirs étant plus nombreux, ils sont un peu moins précis (`shotSpread`, `headSpread`)
    et le seuil de tir un peu plus exigeant (`shotMin` : 6,4 %).
- **Le quatrième tour : le poids du niveau.** Mesuré enfin comme la référence, sur quatre écarts (`--levels 0,5,10,20`,
  400 matchs chacun), il a montré que le défaut n'était pas d'abord le poids du niveau : le test oppose deux équipes
  de possession, et leurs matchs étaient bien trop fermés (1,7 but par match à forces égales, 60 % de nuls). L'équipe
  faible n'y marquait presque jamais, et l'équipe forte gagnait donc presque à coup sûr. La possession est maintenant
  moins frileuse (`possRisk` : elle craint un peu moins de perdre le ballon qu'une équipe sans style, au lieu de
  davantage) et plus vive (`possTempo` : 0,7 s avant de rejouer un ballon, au lieu de 0,95) ; les tirs, plus nombreux,
  sont un peu moins précis (`shotSpread`, `headSpread`). Essais écartés : une possession seulement moins frileuse (le
  niveau juste, mais des matchs de possession encore plus fermés et 34 % de nuls).
- **Le cinquième tour : les tirs.** Il y en avait 27,6 par match (23,6 dans la référence), dont 7,7 de la tête : un
  attaquant qui gagnait un centre en l'air tentait sa tête dès qu'elle avait 3 % de chances de faire mouche. Il ne la
  tente plus qu'à partir de 16 % (`headMin`) et amortit sinon le ballon : 4,2 têtes par match. Le seuil de frappe du
  pied est plus exigeant (`shotMin` : 8 %, environ 16 m en face du but). Les tirs restants étant mieux placés, les
  gardiens en arrêtent un peu plus (`saveBase` : 0,83), et la possession, dont les matchs s'étaient refermés, ose un
  peu plus (`possRisk` : 1,3). Essais écartés : un seuil de tête à 6 % (sans effet : une tête se prend presque
  toujours à moins de 12 m, où elle a plus de 6 % de chances), moins de frappes de loin face à un bloc bas (sans
  effet), une possession plus rapide (`possTempo` 0,55 : le niveau moins juste).
- **Le sixième tour : les buts et les nuls.** Mesuré sur 600 matchs (au lieu de 200), le championnat donnait 2,56 buts
  par match (2,37 dans la référence), 31 % de nuls (27 %) et 27 % de matchs à 4 buts ou plus (22 %), avec trop peu de
  victoires à domicile (39,5 % contre 42 %). Quatre petits réglages ensemble : des gardiens un peu meilleurs
  (`saveBase` : 0,85), un seuil de frappe un peu plus exigeant (`shotMin` : 8,4 %), un avantage du terrain plus marqué
  (`home` : 4 points au lieu de 3), et une équipe menée qui pousse moins en fin de match (`urgency` : 3 m au lieu de 5),
  donc moins d'égalisations. Essais écartés : l'avantage du terrain seul (à 4,5 ou 6 points, il transforme bien des
  nuls en victoires à domicile, mais les victoires à l'extérieur tombent à 26 %). Une leçon de mesure : sur 600 matchs,
  deux essais qui ne différaient que par l'avantage du terrain ont donné 2,55 et 2,37 buts par match ; un écart de
  0,1 but ne se lit qu'au-delà de 900 matchs.

Résultat (900 matchs de championnat pour la dernière colonne, 200 pour les autres ; 200 matchs de niveau par écart) :

| Mesure | Avant le calibrage | Premier tour | Second tour | Corners | Troisième tour | Quatrième tour | Les tirs | Maintenant (sixième tour) | Référence |
|---|---|---|---|---|---|---|---|---|---|
| Buts par match | 10,6 | 2,7 | 2,4 | 2,6 | 2,4 | 2,6 | 2,4 | 2,5 | 2,4 |
| Tirs par match | 52 | 28,5 | 24,2 | 23,8 | 26,8 | 27,6 | 23,8 | 23,1 | 23,6 |
| Tirs cadrés | 27 | 11,2 | 8,7 | 8,6 | 8,7 | 8,9 | 8,4 | 8,3 | 8,4 |
| Victoires à domicile / nuls / extérieur | 37 / 19 / 44 % | 48 / 27 / 26 % | 38 / 29 / 34 % | 45 / 21 / 34 % | 42 / 25 / 33 % | 34 / 31 / 35 % | 38 / 32 / 30 % | 45 / 27 / 28 % | 42 / 27 / 31 % |
| Matchs sans but | 9 % | 12 % | 12 % | 12 % | 7 % | 9 % | 10 % | 10 % | 10 % |
| Matchs à 4 buts ou plus | 52 % | 29 % | 22 % | 27 % | 20 % | 25 % | 21 % | 25 % | 22 % |
| Points par match à forces égales | — | — | — | — | 1,20 | 1,39 | 1,31 | 1,30 | 1,37 |
| Points par match avec 10 points de niveau en plus | 1,77 | 2,37 | 2,63 | 2,67 | 2,76 | 2,54 | 2,54 | 2,56 | 2,44 |
| Buts de cette équipe | — | 1,5 | 2,2 | 2,4 | 2,1 | 2,0 | 1,9 | 1,9 | 2,4 |
| Cartons jaunes / rouges | 4,6 / 0,36 | 3,8 / 0,15 | 4,0 / 0,19 | 4,3 / 0,22 | 4,3 / 0,26 | 4,1 / 0,28 | 4,1 / 0,29 | 4,1 / 0,28 | 3,85 / 0,23 |
| Blessures | 0,43 | 0,53 | 0,61 | 0,42 | 0,44 | 0,48 | 0,50 | 0,46 | 0,55 |
| Corners (sans référence) | — | 2,3 | 1,1 | 8,2 | 8,4 | 8,8 | 8,4 | 8,1 | une dizaine |
| Tirs de la tête (sans référence) | — | — | — | — | — | 7,7 | 4,3 | 4,2 | 3 à 5 |

| Buts par affiche | Avant le travail sur les affiches | Premier tour | Second tour | Corners | Troisième tour | Quatrième tour | Les tirs | Maintenant |
|---|---|---|---|---|---|---|---|---|
| Contre-attaque contre possession | 1,0 | 1,9 | 2,3 | 2,0 | 1,9 | 2,4 | 2,1 | 2,2 |
| Possession contre possession | 1,5 | 1,7 | 2,4 | 2,6 | 2,3 | 2,1 | 2,0 | 2,1 |
| Pressing contre pressing | 5,3 | 4,1 | 2,6 | 3,0 | 3,0 | 3,0 | 2,9 | 3,0 |

Le dernier calibrage (900 matchs de championnat, et 200 matchs pour chacun des écarts 0 et 10) tient la référence sur
les onze mesures du championnat et sur les points du test du niveau ; seuls les buts de ce test restent bas. Les
victoires penchent encore un peu vers le terrain (45 % à domicile et 28 % à l'extérieur, contre 42 et 31 %), dans la
tolérance. Il y a
environ 28 centres et 8 corners par match ; 4 finissent en tête au but (0,4 but de la tête par match). Avec 120 matchs, une mesure bouge d'un tirage à l'autre (les nuls de 21 à 33 %, les blessures
de 0,42 à 0,6, les points du test du niveau de plus ou moins 0,15) : les derniers réglages ont été vérifiés sur 200 et
100 matchs. Les essais écartés : un marquage tenu sur une ligne haute (3,25 buts par match) ; monter seulement les
gardiens (sans effet, voir plus haut) ; un poids du niveau plus faible sur les seules qualités défensives (le tacle, les
arrêts), qui n'a pas fait baisser les points de l'équipe la meilleure et a fait monter tous les scores à 3 buts ; au
troisième tour, une frappe de loin plus fréquente (le niveau tombait à 2,44 points, mais tous les matchs s'ouvraient :
2,75 buts, 30 tirs), et une frappe de loin réservée aux équipes qui jouent bas (sans effet sur leurs matchs).
`npm run calibrate` donne aussi les centres, les têtes, les corners et les buts par affiche, qui n'ont pas de
référence. Ce qui reste :

- **Les buts dans le test du niveau** : à forces égales, les deux équipes de possession du test marquent 0,8 but
  chacune (1,2 dans la référence), et l'équipe plus forte de 10 points 1,9 (2,4) : leurs matchs restent fermés, même si
  les points sont justes (1,31 et 2,54, contre 1,37 et 2,44). Dans ce test, l'avantage du terrain à forces égales sort
  aussi un peu bas (1,29 point contre 1,50), alors qu'il est juste en championnat (38 % de victoires à domicile, 30 %
  à l'extérieur).
  Le diagnostic (60 matchs de ces deux équipes jumelles, à forces égales) : en possession, chacune fait environ 1 100
  passes par match, deux fois plus qu'en vrai, et 4 % seulement de ses possessions finissent par un tir. Le ballon passe
  les trois quarts de la possession dans le camp de l'équipe qui l'a, 5 % dans le dernier tiers adverse ; ce sont les
  milieux qui l'ont (58 % du temps), les attaquants 10 %. Les mêmes équipes en pressing marquent 2,7 buts par match (les
  ballons récupérés haut), en contre-attaque 0,9. La cause probable : au milieu du terrain, gagner du terrain ne
  rapporte presque rien au porteur (la menace d'une position y monte à peine), alors que perdre le ballon dans son camp
  coûte cher ; et chaque attaquant menaçant est marqué à 1,6 m partout sur le terrain. Essais écartés, faute d'effet sur
  ce test : moins de patience, plus de goût du risque ou d'impatience, un seuil de tir plus bas, plus de frappes de loin,
  un jeu plus posé, une prime aux passes qui laissent des adversaires derrière elles (interceptées), des appels dans
  les intervalles (le défenseur suit), un marquage relâché loin du but et une prime au terrain gagné (jusqu'à 1,9 but
  par match sur 60 matchs, mais rien sur 200 : 0,71 à 0,76 but par équipe, et le championnat passait à 26 tirs). Le vrai
  remède demande sans doute de revoir l'organisation d'une équipe en possession face à un bloc qui attend.
  **Le second diagnostic** (`npm run possession`, qui suit chaque décision du porteur) a précisé le mal, sans le guérir :
  - *Ce n'est pas la possession.* Deux équipes jumelles en 4-4-2 se neutralisent quel que soit le style : 12 tirs par
    match en possession, 19 en pressing, 4 en contre-attaque (un but tous les douze matchs). Changer une consigne de la
    possession (jeu mixte, largeur normale, pressing haut) ne change rien : toujours 13 tirs. Chaque attaquant a son
    marqueur attitré, de même niveau ; en championnat, les formations et les niveaux diffèrent, et il y a toujours un
    joueur libre.
  - *Le porteur n'ose pas.* Il garde le ballon sans rien faire dans 41 à 52 % de ses décisions, et une passe vers
    l'avant ne figure parmi ses cinq meilleures options que 9 % du temps dans le camp adverse, 5 % dans le dernier
    tiers. Le ballon passe 74 % du temps de possession dans son propre camp, et 3 % des possessions finissent par un tir.
  - *Il se trompe sur ses passes.* Pour estimer si une passe sera coupée, le noyau compte le marqueur placé derrière
    le receveur comme s'il interceptait le ballon à ses pieds (3 % de chances de passer), alors que le receveur fait
    écran. Mesuré : quand le passeur croit à 53 % de réussite, 59 % des passes arrivent ; à 75 %, 91 %. Toute passe vers
    un joueur marqué est écartée d'office, et c'est ce qui rendait sans effet les essais d'avant (un marquage relâché ne
    sert à rien si le marqueur, même à trois mètres, est encore compté comme intercepteur).
  - *Corriger cette estimation ouvre tout, sauf ce qu'on visait.* Le ballon passe alors 47 % du temps dans le camp
    adverse et les tirs doublent (26 par match entre jumelles). Sur 200 matchs par écart, le test du niveau donne 1,04
    but à forces égales (0,8 avant, 1,23 dans la référence) et 2,57 pour l'équipe plus forte (1,9 avant, 2,40), mais le
    niveau pèse trop (2,72 points contre 2,44). Et le championnat, sur 300 matchs, s'emballe : 3,86 buts et 52 tirs par
    match (2,37 et 23,6 dans la référence), 4,9 buts entre contre-attaque et possession, mais 2,3 seulement entre deux
    équipes de possession. Réservée au style possession : 3,09 buts et 38 tirs, 3,6 entre contre-attaque et possession,
    2,3 entre deux équipes de possession. Accordée seulement aux possessions qui durent sans rien donner : 2,95 buts
    et 33 tirs, et 2,0 entre deux équipes de possession. Les trois versions sont écartées.
  - *Ce qu'il en reste.* L'estimation corrigée est plus juste que l'actuelle (elle reste même un peu prudente : 55 %
    crus pour 59 % de passes reçues, 71 % pour 80 %), mais tout le calibrage a été fait autour de l'ancienne : l'adopter
    demande de recaler le noyau entier (deux fois trop de tirs), et ne relève pas les matchs entre équipes semblables
    par rapport aux autres. Leur vrai verrou est le marquage individuel à niveau égal.
- **Deux équipes de contre-attaque** restent le match le plus fermé (0,7 à 1,1 but par match sur 16 matchs) : entre
  deux blocs bas, le porteur n'approche presque jamais à moins de 30 m du but. Cette affiche n'est pas dans le
  championnat type.
- **Les corners** (8 par match) restent un peu en dessous du vrai football.

## Le septième tour : le temps de jeu effectif (décembre 2026)

`npm run calibrate` donne maintenant aussi, par match : le temps où le ballon est en jeu, les passes et leur réussite,
les passes en profondeur, les hors-jeu, les fautes et les penalties. Il a montré le défaut le plus gros du noyau : **le
ballon était en jeu 87 minutes sur 90** (55 à 60 dans le vrai football), car une remise en jeu se jouait en 2 secondes.
D'où, en partie, les passes deux fois trop nombreuses et le jeu trop sûr.

- **Les temps morts** (`stoppage`, `STOPPAGE` dans `step.ts`) : quand une remise en jeu va être jouée, l'horloge saute
  ce qui reste de l'arrêt de jeu, en moyenne 13 s pour une touche, 24 s pour un six mètres, 33 s pour un corner ou un
  coup franc, 25 s après un hors-jeu, 75 s pour un penalty, 65 s après un but (au hasard, de 70 à 130 % de ces
  durées). Un carton y ajoute 15 s, une blessure 50 s, un changement 25 s (`EXTRA_STOPPAGE` dans `rules.ts`). Le
  terrain n'est pas calculé pendant le saut : un match coûte environ un tiers de calcul en moins. Le saut se fait par secondes
  entières, ne franchit ni la mi-temps ni la fin, et décale les minuteries du jeu (durée de la possession, dernière
  réflexion du porteur). Le pont (`spatialMatch.ts`) garde le terrain immobile pendant ce temps, pour que le ballon et
  les images du fichier de match restent réguliers. `stoppages: false` sur un match rend l'ancien comportement.
- **L'écran du receveur** (`screen`) : le passeur ne compte plus le marqueur placé dans le dos du receveur comme s'il
  pouvait couper la passe à ses pieds (voir le second diagnostic plus haut). Écarté seul, ce changement est maintenant
  le bon : avec un tiers de jeu en moins, le jeu plus direct qu'il donne remet les tirs et les buts à leur niveau.
- Les tirs sont plus exigeants et moins précis (`shotMin` 0,145, `shotSpread` 0,92) ; dans sa surface, un défenseur
  commet bien moins de fautes (`boxFoul` 0,17 : sans cela, l'attaquant qui n'y tire plus se faisait faucher, et il y
  avait un penalty par match) ; l'arbitre expulse moins le dernier défenseur (`lastMan` 0,15) et hésite davantage au
  second jaune (`secondYellow` 0,25). Les fautes étant moins nombreuses, une sur quarante blesse sa victime, au lieu
  d'une sur cinquante (`hurt` 0,024) : 0,52 blessure par match (0,55 dans la référence).

| Par match (480 matchs de championnat ; 300 pour les cartons) | Avant (sixième tour ; passes, hors-jeu, fautes et penalties : `npm run spatial`) | Maintenant | Référence ou vrai football |
|---|---|---|---|
| Ballon en jeu | 87 min | 57 min | 55 à 60 min |
| Passes (réussies) | environ 1 900 (87 %) | 1 290 (78 %) | environ 900 (80 %) |
| Passes en profondeur | 3 | 8 | non mesuré |
| Hors-jeu | 0,3 | 2,0 | environ 4 |
| Fautes | 27 | 24 | environ 22 |
| Penalties | 0,17 | 0,37 | environ 0,3 |
| Buts, tirs, cadrés | 2,5 · 23,1 · 8,3 | 2,39 · 23,9 · 8,7 | 2,37 · 23,6 · 8,4 |
| Victoires à domicile / nuls / extérieur | 45 / 27 / 28 % | 45 / 24 / 32 % | 42 / 27 / 31 % |
| Cartons jaunes / rouges | 4,1 / 0,28 | 4,0 / 0,19 | 3,85 / 0,23 |
| Points avec 10 points de niveau en plus | 2,56 | 2,45 | 2,44 |

Ce qui reste : les passes encore trop nombreuses (de 40 %) et les hors-jeu deux fois trop rares ; et surtout le test du
niveau entre deux équipes jumelles de possession, qui se referme encore (0,55 but chacune à forces égales, contre 1,2
dans la référence, et 1,1 point par match au lieu de 1,37 : trop de nuls), alors que les points avec 10 points de niveau
sont justes. Essais écartés : une possession plus audacieuse (`possRisk` 1,8, `possTempo` 0,6) ou plus vite impatiente
(`patience` 8, `eager` 0,75, `surge` 10) relèvent à peine ces buts et donnent trop de poids au niveau (2,62 et 2,74
points). C'est le verrou déjà connu : le marquage individuel à niveau égal.

## Le huitième tour : les notes détaillées dans le match (décembre 2026)

Jusque-là, le noyau tirait cinq qualités des quatre notes du joueur (vitesse, toucher de balle, récupération, sang-froid,
arrêts). Chaque geste a maintenant sa qualité, tirée des notes détaillées du joueur (`QUALITY`, dans `world.ts`),
toujours comparée à la moyenne des titulaires du match, l'écart amplifié par le poids du niveau :

| Qualité | Notes détaillées | Ce qu'elle change sur le terrain |
|---|---|---|
| Vitesse | vitesse (double), endurance, force | sa vitesse de pointe et son accélération |
| Passe | passe, vision | la précision de ses passes, et ce qu'il en attend |
| Contrôle | dribble, sang-froid | ses contrôles, sa conduite de balle, le ballon qu'on ne lui prend pas |
| Frappe | finition, sang-froid | la précision de ses tirs (de −30 % à +30 % d'imprécision), les tirs qu'il place du côté ouvert du but, ses penalties, et qui tire les coups francs |
| Centre | centre, vision | la précision de ses centres |
| Jeu de tête | jeu de tête, force | les duels aériens, en attaque comme en défense, et la précision de ses têtes au but |
| Tacle | tacle (70 %), force | les ballons qu'il prend au porteur, et les fautes qu'il évite |
| Marquage | marquage | la distance à laquelle il tient son attaquant (de 1,3 à 1,9 m), et la gêne qu'il cause au contrôle de celui qu'il serre (8 points de chance en moins pour le meilleur marqueur) |
| Placement | placement | la portée à laquelle il coupe une passe (de 0,7 à 1,1 m), les tirs qu'il contre |
| Force | force | les duels au contact, la protection du ballon |
| Endurance | endurance | sa fatigue (un tiers plus lente pour le plus endurant) |
| Sang-froid | sang-froid | son hésitation, les cartons |
| Vision | vision | son hésitation, et son goût de la passe en profondeur |
| Activité | activité | la vitesse à laquelle il se propose quand son équipe a le ballon |
| Arrêts | réflexes | la chance d'arrêter un tir à sa portée |
| Sorties | sorties | jusqu'où le gardien sort au-devant d'un ballon (de 16 à 28 m, de 5 à 9 m sur un centre) |

Un geste technique doit autant à la tête qu'au pied (la passe à la vision, le dribble et la frappe au sang-froid) : avec
les seules notes d'attaque, les défenseurs relançaient si mal que les tirs montaient à 37 par match. Un gardien passe et
contrôle avec son jeu au pied. La vitesse seule creusait trop l'écart entre ailiers et défenseurs centraux (31 tirs par
match) : elle compte double, avec l'endurance et la force.

`npm run notes` (`tools/notes.ts`) vérifie que chaque qualité déplace sa mesure : deux équipes jumelles, la qualité
réglée à 0,2 puis 0,8 pour toute l'équipe à domicile. Il a montré un vrai défaut : **la qualité du gardien ne comptait
presque pas**, la chance d'arrêt butant contre son plafond de 94 % quel que soit le gardien. Elle part maintenant de
celle d'un gardien moyen (`saveBase`) et suit ses réflexes (`saveKeep` : 40 points d'écart entre le plus faible et le
meilleur), jusqu'à 98 %. Le placement, d'abord sans effet mesurable, règle maintenant la portée à laquelle on coupe une
passe.

La finition, elle, agissait trop peu (11 % de buts en plus entre un très mauvais et un très bon finisseur) : tous les
tirs visaient au hasard dans la largeur du but. Un tireur place maintenant une part de ses tirs du côté que le gardien
laisse ouvert, entre le milieu de ce côté et le poteau : 30 % pour un tireur moyen (`placed`), de 5 à 55 % selon sa
finition. Avec la précision, cela donne un tiers de buts en plus au très bon finisseur.

| Qualité de toute l'équipe, de 0,2 à 0,8 (`npm run notes`) | Mesure | Effet |
|---|---|---|
| Passe | part de ses passes réussies | 74 % → 81 % |
| Contrôle | ballons que l'adversaire lui prend dans les pieds, par match | 51 → 17 |
| Frappe | buts marqués, par match (120 matchs) | 0,47 → 0,63 |
| Centre | centres repris par un coéquipier, par match (120 matchs) | 2,0 → 2,5 |
| Jeu de tête | têtes au but, par match | 0,4 → 2,0 |
| Tacle | ballons pris dans les pieds de l'adversaire, par match | 16 → 60 |
| Placement | passes adverses coupées, par match | 80 → 87 |
| Force | duels gagnés de plus que l'adversaire, par match | −6 → −1 |
| Endurance | énergie moyenne à la 30e minute | 90 % → 92 % |
| Vision | passes en profondeur tentées, par match | 4,5 → 8,3 |
| Arrêts | buts encaissés, par match | 0,38 → 0 |

Le marquage n'a qu'un effet infime sur sa mesure (la part des passes adverses réussies : 76,7 % → 76,6 %), l'activité et
les sorties du gardien n'ont pas encore de mesure. La part des tirs cadrés ou des centres repris trompe : un bon tireur,
un bon centreur tentent aussi leur chance de moins bonnes positions ; on compte donc les buts et les centres repris.

Recalibrage : tirs plus exigeants (`shotMin` 0,175) et moins précis en moyenne (`shotSpread` 1,4, `headSpread` 0,95 :
ceux qui tirent sont les meilleurs finisseurs), encore moins de fautes dans sa surface (`boxFoul` 0,12), blessures à
une faute sur quarante-cinq (`hurt` 0,022), gardien moyen à `saveBase` 1,04, avantage du terrain à 1,8 point
(`home` 0,018 : avec seize qualités au lieu de cinq, il pesait bien davantage ; à 2,5 points, 47 % de victoires à
domicile, à 1,2 point, 37 %). Sur 420 matchs, le championnat tient la référence sur toutes ses mesures (2,33 buts,
23,7 tirs, 8,3 cadrés, 44 / 27 / 29 % de victoires à domicile, nuls et à l'extérieur, 0,55 blessure, 0,21 rouge), et
le poids du niveau reste dans sa tolérance (2,34 points par match avec 10 points de plus, 2,44 dans la référence). Le
test entre deux équipes jumelles de possession reste le point faible, et s'est encore refermé (0,43 but chacune à
forces égales, 1,11 point par match ; 1,5 but par match entre deux équipes de possession en championnat).

## Le neuvième tour : les duels de styles (décembre 2026)

Dans le moteur par temps forts, les styles se battent comme pierre-feuille-ciseaux : la possession bat la
contre-attaque, qui bat le pressing, qui bat la possession. `npm run styles` (`tools/styles.ts`) mesure ces six duels
dans le noyau, entre deux équipes jumelles en 4-4-2 que seul le style sépare, et sort en erreur si un duel n'est pas
dans l'ordre. Il a montré que le noyau n'avait qu'un des trois duels dans le bon sens :

| Duel (points par match de l'un et de l'autre) | Avant (24 matchs) | Maintenant (48 matchs) | Temps forts |
|---|---|---|---|
| Possession contre contre-attaque | 2,17 – 0,67 (bon sens, trop fort) | 1,52 – 1,08 | 1,70 – 1,10 |
| Contre-attaque contre pressing | 0,17 – 2,67 (à l'envers) | 1,58 – 1,02 | 1,64 – 1,01 |
| Pressing contre possession | 1,25 – 1,25 (nul) | 1,75 – 0,81 | 1,56 – 1,09 |
| Deux équipes du même style | de 0,75 à 1,88 : faussé (voir plus bas) | de 0,96 à 1,65 : le hasard (±0,2 par équipe) | 1,29 à 1,44 |

Ce qui a changé :

- **Les copies d'un joueur gardent son relief** (`Player.detailSeed`). Le poste précis et les notes détaillées sont
  tirés de l'identifiant : les « jumelles » des outils de mesure, copiées avec d'autres identifiants, n'étaient plus
  jumelles (0,88 point contre 1,50 entre deux équipes de possession « identiques »). La copie garde maintenant
  l'identifiant de l'original pour ce tirage. Cela faussait aussi le test du niveau du calibrage.
- **La contre-attaque était un bloc bas sans contre-attaque.** Ses deux attaquants revenaient défendre à 25 mètres de
  la ligne adverse : sur 2 233 récupérations du ballon, 6 passes en profondeur. Maintenant, son avant-centre reste devant
  quand l'équipe défend (`stayUp`, `isOutlet` : à la hauteur de la dernière ligne adverse, jamais hors jeu) ; dans les
  six secondes qui suivent une récupération dans le jeu (`transition`, `counterTime`), il plonge dans le dos de la
  défense même si le porteur est pressé, les milieux de couloir se projettent, et la passe en profondeur part de plus
  loin et vaut davantage. Le passeur voit aussi ce que vaut un coureur lancé seul vers le but (`breakaway`) : avant, il
  ne comptait que la valeur de l'endroit où arrive le ballon, au milieu du terrain, presque rien.
- **Le bloc bas était écrasé devant son but** : l'équipe d'en face montait jusqu'à sa surface et y centrait vingt fois
  par match (19 tirs concédés). Une défense basse recule de 3 m au lieu de 5 et se resserre moins (`lowLine`,
  `lowCompact`) ; et face à une équipe de contre-attaque, qui laisse un attaquant devant, on monte beaucoup moins
  (`wary` : 15 % de la montée habituelle).
- **L'avantage de style** (`styleEdge`, `setEdges` dans `world.ts`) : comme dans le moteur par temps forts (+6 % en
  attaque et au contrôle du jeu), l'équipe dont le style bat celui de l'adversaire gagne quelques points sur ses
  qualités (pas sur sa vitesse). Il suit un changement de style en cours de match. C'est lui qui fait pencher le
  pressing face à la possession : sur le terrain, rien ne les départageait. Depuis le dixième tour (les scores
  réalistes), il se règle duel par duel : 10 points pour la possession face à la contre-attaque (`edgePossession`),
  3 pour le pressing face à la possession (`styleEdge`), rien pour la contre-attaque face au pressing (`edgeContre`),
  qu'elle punit déjà d'elle-même sur le terrain.

Le poids du niveau, mesuré enfin entre de vraies jumelles, était trop fort (2,63 points par match avec 10 points de
plus, 2,44 dans la référence) : `skill` passe de 2,9 à 2,55. Le championnat, que ces changements refermaient (2,1 buts
par match), est recalé : tirs plus précis et moins exigeants (`shotSpread` 1,05, `shotMin` 0,135), centres plus
volontiers (`cross` 1,9), gardien moyen à `saveBase` 0,985. Abaisser seul le seuil de tir donnait plus de tirs mais
moins de buts (des tirs de moins bonne qualité). Sur 420 matchs, le championnat tient la référence sur toutes ses
mesures (2,48 buts, 22,4 tirs, 7,6 cadrés, 45 / 24 / 31 % de victoires à domicile, nuls et à l'extérieur), et le poids
du niveau est juste (2,48 points par match avec 10 points de plus, 160 matchs). Entre deux équipes jumelles de
possession, l'équipe relevée de 10 points marque 1,7 but (2,4 dans la référence) : mieux qu'avant (1,4), encore bas.

Ce qui reste : la possession ne bat la contre-attaque que de peu ; les matchs entre deux équipes du même style restent
pauvres en tirs (6 à 8 chacune) ; et 48 matchs par duel laissent une marge d'erreur de 0,2 point par équipe : un duel
entre deux équipes du même style peut sortir à 0,96 contre 1,65 sans que rien ne les sépare.

## Le dixième tour : des scores réalistes (décembre 2026)

Le but : que les scores ressemblent à ceux du football réel, et qu'une équipe plus faible puisse tenir tête à une plus
forte, voire la battre, selon ses réglages. `npm run realisme` (`tools/realisme.ts`) mesure les deux moteurs et les
compare aux repères des grands championnats européens. L'écart de niveau y est mesuré sur les affiches du championnat
type (formations et styles variés), les deux effectifs ramenés à l'écart voulu : deux équipes jumelles en 4-4-2 se
neutralisent sur le terrain (16 tirs par match) et cachent l'effet du niveau.

| Mesure | Football réel | Temps forts, avant → après | Noyau, avant → après |
|---|---|---|---|
| Buts par match | 2,7 à 2,8 | 2,36 → 2,68 | 2,44 → 2,73 |
| Tirs / cadrés | 25 / 8 à 9 | 23,6 / 8,4 → 24,5 / 8,9 | 25,7 / 9,1 → 26,0 / 8,3 |
| Domicile / nul / extérieur | 44 / 25 / 31 % | 42 / 28 / 30 → 45 / 24 / 31 | 39 / 30 / 31 → 44 / 25 / 31 |
| Matchs à 0-0 | 7 % | 10 % → 7,7 % | 11 % → 8 % |
| Plus de 2,5 buts | 50 % | 42 % → 50 % | 46 % → 51 % |
| 10 points d'écart : favori / nul / plus faible | 75 / 16 / 9 % | 72 / 18 / 10 → 71 / 18 / 11 | 81 / 18 / 1 (jumelles) → 74 / 17 / 9 |
| 20 points d'écart (coupe) | l'exploit existe | 95,5 / 3,7 / 0,8 → 86 / 10 / 4 | — → 87 / 8 / 5 |
| 10 points, le plus faible en bloc bas + contre | — | 75 / 18 / 7 → 54 / 28 / 18 | 89 / 10 / 1 (jumelles) → 56 / 30 / 14 |
| Course, pendant le jeu effectif : vitesse moyenne, temps au-dessus de 5,5 et de 7 m/s | 2,4 m/s, 6 %, 1,5 % | — | 3,2 m/s, 13 %, 2,9 % (après le premier trot) → 2,8 m/s, 7,6 %, 2,1 % |

Les écarts de niveau « avant » ont été mesurés sur deux équipes jumelles, ceux d'après sur les affiches du championnat.

Ce qui a changé :

- **Plus de buts** : dans le moteur par temps forts, un peu plus de tirs (`shotRate` 0,13) et des tirs plus dangereux
  (`shotGoal`), l'avantage du terrain à 7 % (`home`). Dans le noyau, des gardiens moins sûrs (`saveBase` 0,925), des
  tirs plus précis (`shotSpread` 0,72) et tentés d'un peu plus loin (`shotMin` 0,125), des équipes plus vite impatientes
  (`patience` 9 s, `eager` 0,75) et des défenseurs qui gagnent un peu moins de duels (`duel` 0,27).
- **Le niveau pèse moins dans le noyau** : `skill` passe de 2,55 à 1,1, et la vitesse a son propre poids (`pace`, 1,1
  lui aussi : d'un joueur lent à un rapide, l'écart de vitesse de pointe passe de ±18 % à ±6 %, comme chez les vrais
  joueurs). Sur de vraies affiches, dix points d'écart donnaient encore 85 % de victoires au favori avec `skill` 1,6.
  L'effet du score en fin de match est réduit (`urgency` 1,2) : l'équipe menée qui poussait trop transformait en nuls
  les victoires du favori comme celles du plus faible.
- **Les gros écarts sont adoucis**, dans les deux moteurs : au-delà de dix points de niveau entre les deux équipes, le
  surplus ne compte plus que pour 40 % (`gapKnee`, `gapSlope` ; `soften` dans match.ts, `sideCentresOf` dans
  spatial/world.ts). Vingt points d'écart en valent quatorze : l'exploit en coupe existe.
- **Le bloc bas** : une équipe à l'état d'esprit défensif que l'adversaire domine défend d'autant mieux qu'elle est
  dominée ; à forces égales, rien ne change. Temps forts : sa défense vaut plus quand sa part du jeu passe sous 45 %
  (`dominated`, `lowBlock`). Noyau : selon son retard de niveau (`dominance` : compté au-delà de deux points, le style
  qui la bat valant trois points de plus), elle contre plus de tirs, gagne plus de duels à moins de 35 m de son but,
  son gardien arrête mieux et les tirs adverses, dans une surface encombrée, sont moins précis (`lowBlock`, `Spatial.low`).
- **Le contre** : une équipe de contre-attaque dominée attaque mieux avec le peu de ballons qu'elle a (`counterPunch`),
  et un peu mieux encore face à une équipe offensive (`counterOpen`). Le duel des styles reste pierre-feuille-ciseaux :
  face à un favori de possession, la contre-attaque reste punie par le style.
- **Le duel des styles du noyau se règle duel par duel** (`edgePossession` 0,10, `styleEdge` 0,04 pour le pressing,
  `edgeContre` 0) : avec un niveau qui pèse moins, l'avantage unique de 0,09 valait sept points de niveau, et la
  contre-attaque, qui gêne d'elle-même la possession sur le terrain, la battait dès qu'on le baissait. `npm run styles`
  (72 matchs par duel) : possession 1,50 point contre la contre-attaque (1,21 pour elle), contre-attaque 1,79 contre
  le pressing (0,92), pressing 1,46 contre la possession (1,29, avant de porter `styleEdge` de 0,03 à 0,04).
- **Le trot** (`jog` 0,33, `jogFar` 18, `paceTo` dans brain.ts) : un joueur trottine vers un point proche (au tiers
  de sa vitesse de pointe à trois mètres) et ne court à fond que vers un point à dix-huit mètres : sa place dans la
  formation (onze mètres quand son équipe défend), l'espace où il se propose, son attaquant à marquer (huit mètres), la
  couverture. Ceux qui pressent, chassent le ballon ou partent dans le dos de la défense courent toujours à fond.
  Avant, chacun fonçait à sa vitesse de pointe dès trois mètres d'écart : 3,2 m/s en moyenne pendant le jeu, loin du
  ballon comme près.
- **L'état d'esprit défensif attaque encore** (`shyAttack` 2 au lieu de 4 mètres de moins en attaque, `shyRisk` 0,9 au
  lieu de 0,75, `shyLine` 3 inchangé) : une équipe défensive marquait 0,37 but par match et le bloc bas, seul, ne
  l'aidait pas.
- **Le petit chez le gros** (`underdogPlans`, game.ts) : un club de l'ordinateur plus faible que son adversaire de six
  points ou plus (le terrain compte pour un) joue le bloc bas, en championnat, en coupe et en Coupe d'Europe.

Ce que les réglages du plus faible donnent à dix points d'écart, sur les affiches du championnat (favori / nul / plus
faible) : dans le moteur par temps forts, sans réglage 71 / 18 / 11 %, bloc bas 63 / 25 / 12 %, bloc bas et contre
54 / 28 / 18 %, le style qui bat celui du favori 63 / 22 / 15 % ; dans le noyau, 74 / 17 / 9 %, 63 / 27 / 11 %,
56 / 30 / 14 % et 58 / 24 / 18 %. Les deux moteurs disent maintenant la même chose : le bloc bas fait tenir, le contre
et le bon style font gagner.

La référence du moteur par temps forts (`tools/reference.json`) a été réenregistrée sur ces réglages. Six carrières
d'essai de dix saisons au pilote automatique (`npm run career`) : quatre finissent en Division 1 (cinq avant), une
deuxième de Division 2, une première de Division 3 ; un club plus fort que sa division n'y est plus sûr de monter.
Deux points levés le 7 décembre. Les matchs « fermés » entre deux équipes de possession (1,8 but) étaient un effet du
banc : deux équipes strictement jumelles en 4-4-2 se neutralisent ; sur les affiches du championnat, toutes passées en
possession, on compte 2,27 buts et 20 tirs (`npm run realisme -- --moteur noyau --forcer style=possession`). Et les
bancs ont été repassés : `npm run roles` (18 mesures sur 18 ; la consigne « presser », renforcée, se mesure au temps
passé à moins de 5 m du porteur, 8,8 → 9,9 %, et à la fatigue, 8,3 → 12,1 %), `npm run notes` (toutes les qualités et
capacités, avec 32 matchs pour le jeu de tête et les capacités, gestes rares), `npm run calibrate` (le championnat du
noyau dans la référence : 2,60 buts pour 2,68 ; seuls les buts des jumelles en sortent, 0,97 pour 1,31). Reste : la
vitesse moyenne pendant le jeu (2,8 m/s pour 2,4 en vrai) et les 1 370 passes par match (900 en vrai).

## Le onzième tour : le rythme du jeu (décembre 2026)

Les deux restes du dixième tour : 1 350 passes par match (900 dans le vrai football) et 2,8 m/s de moyenne pendant le
jeu (2,4 en vrai). `npm run rythme` (`tools/rythme.ts`) a montré d'où ils venaient : un joueur que personne ne presse
rejouait après 0,8 seconde (trois quarts des passes), et dès qu'un joueur bougeait, c'était au trot, à 2,4 m/s au moins.

| Mesure (160 matchs du championnat type) | Football réel | Avant | Après |
|---|---|---|---|
| Passes par match, part réussie | 900, 80 % | 1 353, 81 % | 901, 80 % |
| Une passe toutes les | 3,8 s | 2,6 s | 4,1 s |
| Temps de balle avant une passe (libre / pressé) | 2 s en moyenne | 0,8 s / 0,8 s | 2,4 s / 1,1 s |
| Vitesse moyenne pendant le jeu | 2,4 m/s | 2,78 m/s | 2,40 m/s |
| Temps au-dessus de 5,5 et de 7 m/s | 6 %, 1,5 % | 7,6 %, 2,1 % | 6,8 %, 2,1 % |
| Buts, tirs / cadrés | 2,7 à 2,8, 25 / 8 à 9 | 2,75, 26,8 / 8,5 | 2,69, 25,7 / 8,5 |
| Domicile / nul / extérieur | 44 / 25 / 31 % | 41 / 27 / 32 % | 41 / 28 / 32 % |
| 10 points d'écart : favori / nul / plus faible | 75 / 16 / 9 % | 76 / 19 / 6 % | 75 / 14 / 11 % |
| … le plus faible en bloc bas | — | 63 / 23 / 14 % | 63 / 25 / 13 % |
| … en bloc bas + contre | — | 55 / 34 / 11 % | 54 / 34 / 11 % |
| … avec le style qui bat celui du favori | — | 56 / 23 / 21 % | 60 / 24 / 16 % |

Les colonnes « avant » et « après » des affiches à dix points d'écart sont jouées sur les mêmes graines (160 matchs
par ligne).

Ce qui a changé :

- **Prendre son temps** (`dwell` 2,8 s, `settles` et `stroll` dans brain.ts) : un joueur de champ que personne ne
  presse (aucun adversaire à moins de 2,5 m) garde le ballon avant de le passer, jusqu'à 2,8 secondes (1,9 pour une
  équipe de contre-attaque, 3 pour une équipe de possession : le rythme du style), en avançant au pas (`stroll` 0,22 :
  1,6 m/s) vers l'avant ou en biais, du côté où il a cinq mètres libres ; sinon il reste où il est. Pressé, il joue
  aussitôt, comme avant. Ne se retardent pas : la passe en profondeur, le centre, le tir, une remise en jeu, la relance
  du gardien, la contre-attaque qui suit une récupération, et tout ce qui se joue à moins de 35 mètres du but adverse
  (`dwellEnd`), où le jeu s'accélère.
- **L'impatience** passe de 9 à 14 secondes (`patience`) : elle se compte en secondes, et la même possession compte
  maintenant moins de passes. Sans cela, le noyau montait à 3,4 buts par match.
- **Marcher** (`jog` 0,2 au lieu de 0,33, `jogFar` 19 au lieu de 18) : vers une place toute proche, un joueur marche
  (1,5 m/s) au lieu de trotter. Le nombre de passes, lui, ne change presque rien à la vitesse des joueurs.

Trois essais écartés, pour mémoire. Laisser jouer sans attendre toute passe qui gagne huit mètres : le jeu devenait
plus direct (31 tirs par match) et il restait 1 090 passes. Garder sa tâche pendant le vol d'une passe au lieu de
reprendre sa place : aucun effet mesurable sur la vitesse. La conduite au petit trot (`stroll` 0,35) : face à une
équipe qui attend (pressing bas, donc personne à moins de 2,5 m du porteur), le favori gagnait le terrain balle au pied
et tirait 26 fois au lieu de 21 ; « bloc bas et contre » n'aidait plus le plus faible.

Les bancs repassés : `npm run calibrate` (le noyau tient la référence sur les treize mesures), `npm run styles` sur 72
matchs par duel (possession 1,97 point contre la contre-attaque, contre-attaque 1,49 contre le pressing, pressing 1,69
contre la possession), `npm run tactics` (7 sur 7), `npm run notes`, `npm run coups-de-pied`, `npm run roles` (17 sur
17). Trois mesures de ces bancs ont changé ; rejouées avec les réglages d'avant ce tour, deux d'entre elles ne
tenaient déjà qu'au hasard :

- **Le pressing** (`npm run tactics`) se mesurait à l'espace moyen laissé au porteur : 5,2 m en pressing normal, 5,15 m
  en pressing haut avant ce tour (le banc passait par chance), 6,9 et 7,0 m après. Il se mesure maintenant à la part
  des passes de relance adverses (à moins de 45 m de son but) jouées sous la pression, un défenseur à moins de 3 mètres
  (`buildN`, `buildTight` dans les chiffres du match) : bas 21 %, normal 29 %, haut 33 % sur 24 matchs (19, 21 et 24 %
  avec les anciens réglages). Le pressing pèse donc davantage qu'avant.
- **L'attaquant de profondeur** (`npm run roles`) se mesurait aux hors-jeu de l'équipe : servi maintenant sur la ligne
  plutôt qu'en pleine course, il n'en provoque plus davantage qu'un point d'appui. Il se mesure aux passes en
  profondeur de l'équipe : 0,75 → 2,25 par match (1,6 → 3,6 avant ce tour).
- **La consigne « Passes »** (`npm run roles`) se mesurait aux passes perdues par les milieux centraux et aux mètres
  gagnés par passe réussie. Sur 96 matchs, ces deux mesures ne bougent pas : 19,3 → 19,7 % de passes perdues avant ce
  tour, 17,7 → 17,4 % après. Ce que la consigne change vraiment, ce sont les passes en profondeur des milieux
  centraux : 0,19 → 0,38 par match (0,25 → 1,00 avant ce tour) ; le banc mesure maintenant cela. La crainte du ballon
  perdu (× 1,3 ou × 0,75) ne se lit dans aucun chiffre : c'est un défaut ancien de la consigne, à reprendre (repris au
  treizième tour).
- **Les mesures rares** du banc des rôles se jouent sur davantage de matchs (`times`) : les tirs des avant-centres
  (« Tirer » : 8,2 → 9,6 par match sur 96 matchs, mais dans le désordre sur 8), les passes en profondeur des milieux,
  l'énergie perdue par ceux qui pressent.

Les bancs `npm run tactics` et `npm run roles` acceptent maintenant `-- --set dwell=0,patience=9,jog=0.33,jogFar=18`
(les réglages d'avant ce tour), comme les autres. Restes connus : 340 possessions par match (le ballon change souvent
d'équipe), un hors-jeu par match (quatre en vrai), et le coup franc joué court sur un côté, qui donne deux fois plus de
tirs que le centré (repris au treizième tour).

## Le douzième tour : le terrain, et plus de pierre-feuille-ciseaux (décembre 2026)

Deux chantiers. Le jeu sur le terrain du noyau, mesuré par `npm run terrain` (`tools/terrain.ts`) et rapproché du vrai
football : ce qui fait sortir le ballon, les centres, les hors-jeu, les tirs contrés, les possessions. Et les styles :
aucun n'en bat plus un autre, dans les deux moteurs.

| Par match (48 matchs du championnat type) | Football réel | Avant | Après |
|---|---|---|---|
| Touches | 33 à 38 | 7,5 | 22 |
| Corners | une dizaine | 4,3 | 7 |
| Six mètres | une quinzaine | 18,6 | 14 |
| Centres | une trentaine | 9,3 | 15 |
| Hors-jeu | 3,5 à 4 | 0,8 | 5 |
| Tirs contrés | 7 (près de trois sur dix) | 0,5 | 5,5 |
| Possessions (le ballon change d'équipe) | un peu moins de 200 | 321 | 244 |

| Mesure (640 matchs du championnat type) | Football réel | Avant (onzième tour) | Après |
|---|---|---|---|
| Buts, tirs / cadrés | 2,7 à 2,8, 25 / 8 à 9 | 2,69, 25,7 / 8,5 | 2,26, 24,5 / 7,3 |
| Matchs sans but | 7 à 8 % | 7 à 8 % | 10 % |
| Domicile / nul / extérieur | 44 / 25 / 31 % | 41 / 28 / 32 % | 41 / 28 / 31 % |
| Passes par match, part réussie | 900, 80 % | 901, 80 % | 928, 78 % |
| Vitesse moyenne pendant le jeu | 2,4 m/s | 2,40 m/s | 2,42 m/s |
| Temps au-dessus de 5,5 et de 7 m/s | 6 %, 1,5 % | 6,8 %, 2,1 % | 6,3 %, 1,9 % |
| 10 points d'écart : favori / nul / plus faible | 75 / 16 / 9 % | 75 / 14 / 11 % | 69 / 19 / 13 % |
| … le plus faible en bloc bas | — | 63 / 25 / 13 % | 58 / 33 / 9 % |
| … en bloc bas + contre | — | 54 / 34 / 11 % | 55 / 34 / 11 % |

Les écarts de niveau sont joués sur 160 matchs par ligne.

Ce qui a changé sur le terrain :

- **La touche fantôme** (`carry`, step.ts) : le tireur d'une remise en jeu se tient souvent derrière la ligne, et le
  ballon « sortait » avec lui : l'adversaire obtenait la touche sans que personne l'ait touché. Le ballon reste sur le
  terrain tant que le porteur ne l'a pas joué.
- **Le tacle près de la touche** (`touchOut` 0,6) : collé à la ligne, le défenseur met le ballon dehors plutôt que de
  chercher à le garder (de moins en moins jusqu'à six mètres d'elle). **Le ballon poussé** par un tacle (`poke` 1,6)
  file à l'opposé du pied du tacleur, de 4 à 8 m/s ; il partait au hasard, toujours à 4,5 m/s.
- **Les tirs contrés** (`shotBlocker`, `shotClose` 1,6, `beatenBlock` 0,3, kicks.ts) : le défenseur qui vient au tireur
  se jette devant le tir, s'il est à moins de quatre mètres et demi sur le chemin du ballon (en retard s'il vient d'être
  dribblé). Un tir sur cinquante était contré, trois sur dix dans le vrai football. Contré près du but, le tir file
  derrière quatre fois sur dix (`deflectBehind`) : un corner sur trois environ vient d'un tir contré.
- **Sur corner**, les buts baissent un peu (sur 400 corners au premier poteau, 4,8 pour 100 au lieu de 7,0 ; autant de
  tirs et de têtes : sans doute les tirs contrés). Le vrai football en compte deux à trois. Le tableau des
  combinaisons (« Ce que contient le jeu ») est remesuré : il n'était plus à jour.
- **Les centres contrés** au départ (`crossBlocker`, `crossClose` 0,9) par un défenseur collé au centreur, dans l'axe de
  son centre (un centre sur cinq en vrai). Pas sur un corner ni un coup franc : l'adversaire est à 9,15 m.
- **Les dégagements** d'un joueur de champ visent le côté où il se trouve (`clearWide` 24 m), quitte à sortir en
  touche ; le gardien dégage plus au centre. La tête défensive renvoie de côté, au jugé : près d'une ligne, le ballon y
  file parfois.
- **Le long ballon** (passe longue, dégagement) est moins précis qu'une passe au sol (`longMiss` 0,12), et quand il
  retombe à hauteur de tête sur un joueur de champ au contact d'un adversaire, les deux sautent : le duel se joue de la
  tête.
- **Les passes coupées** : un défenseur n'en garde que trois sur dix dans les pieds (`cutKeep` 0,3), il dévie les
  autres. Il y avait près de cent interceptions par match (34 maintenant), une vingtaine en vrai.
- **L'appel trop tôt** (`runEarly` 4) : un attaquant au placement moyen part parfois trop tôt, de quelques mètres, et se
  retrouve hors jeu si la passe part à ce moment-là.
- **Les réglages.** On ne tente plus un tir qui a moins de 15 % de chances d'entrer (`shotMin`, 12,5 % avant) : à
  12,5 %, l'équipe qui a le ballon tirait de loin face au bloc bas, et la possession écrasait la contre-attaque
  (1,84 point contre 0,88 sur 96 matchs ; 1,44 contre 1,16 à 15 %). La possession n'a plus de goût du risque à part
  (`possRisk` 1,3 → 1) : elle tirait plus volontiers que les autres styles et battait le pressing (14,8 tirs contre 10,6
  par match). Le trot vers sa place passe de 0,2 à 0,24 (`jog`) : les nouveaux gestes avaient ralenti le jeu à
  2,32 m/s. Le gardien (`saveBase` 0,925) reste celui du onzième tour.

**La leçon du placement.** Un essai comptait l'écart d'un joueur à son poste (`drift`, dans `findSpace`) depuis sa place
d'attaque, montée de l'équipe et consigne d'attaque comprises, plutôt que depuis sa place de formation. Chacun se plaçait
plus haut, il y avait plus de centres et de buts, mais l'équipe qui avait le ballon écrasait la contre-attaque
(2,54 points contre 0,29 sur 48 matchs) et le bloc bas ne protégeait plus le plus faible. Retour à la formule d'avant ;
le poids des centres (`cross`) revient à 1,9, et les essais de joueurs qui s'écartent (`stretch`) ou qui montent
(`climb`) sont abandonnés.

**Plus de pierre-feuille-ciseaux.** Un style battait celui qu'il « contrait » (la possession la contre-attaque, qui
battait le pressing, qui battait la possession). Ce n'est plus le cas : le style est une façon de jouer, pas un choix
qui gagne contre un autre.

- Le moteur par temps forts perd son bonus (+6 % pour le style qui battait l'autre, `BEATS` dans ratings.ts) ; le noyau
  perd le sien (`styleEdge`, `edgePossession`, `edgeContre` dans `setEdges`).
- **Les consignes ne se contrent plus** (`orderMods`, orders.ts) : le jeu long ne gagnait 8 % d'attaque face à un pressing
  haut et une défense haute, le jeu court ne perdait 5 % de contrôle face au pressing haut, le jeu large ne gagnait face
  à un bloc bas, et le jeu étroit face au jeu large, que parce que l'adversaire avait choisi sa consigne ; comme chaque
  style a les siennes, la contre-attaque battait encore le pressing, et la possession la contre-attaque. Chaque consigne
  garde son prix ; seule la vitesse compte encore (une défense haute ou le piège du hors-jeu souffrent face à des
  attaquants plus rapides). Le jeu court (celui de la possession) coûte 3 % d'attaque au lieu de 2, pour 3 % de
  contrôle : sans cela, la possession gardait un petit avantage sur le pressing (0,10 point par match sur 3 000 matchs).
  Les conseils de l'adjoint ne parlent plus que de vitesse.
- **Le contre du plus faible** (moteur par temps forts) se compte à son retard de niveau, comme dans le noyau
  (`counterPunch` 0,12 par tranche de dix points au-delà de deux), et non plus à sa part du jeu : une équipe de
  contre-attaque laisse le ballon par nature, et elle en profitait déjà à forces égales.
- **L'adversaire qui change de plan** (le moment du match) reste, sans avantage : mené ou à égalité, il passe au pressing
  pour aller chercher le match ; quand il mène, il recule en contre-attaque (`switchStyleOf`, match.ts). On peut
  « Garder son plan » (contrôle +4 %) ou « Fermer le jeu ».
- **L'adjoint** garde le style du club au lieu de prendre celui qui contrait l'adversaire. Préparer l'adversaire à
  l'entraînement vaut +2 % quel que soit son style.
- **Les écrans** : le duel des styles (bon ou mauvais pour toi) disparaît de la composition, du match, des consignes et
  de l'écran du jour ; « Les styles » explique que chacun joue à sa façon.

Les duels à niveau égal, deux équipes jumelles que seul le style sépare : l'avance du premier style, ses points par
match moins ceux du second. Avant, dans le noyau, le style qui « contrait » l'autre prenait 1,5 à 2 points par match
(la possession 1,97 contre la contre-attaque, la contre-attaque 1,49 contre le pressing, le pressing 1,69 contre la
possession, sur 72 matchs).

| Duel à niveau égal | Noyau (96 matchs) | Moteur par temps forts (3 000 matchs) |
|---|---|---|
| possession contre contre-attaque | +0,16 ± 0,23 | +0,03 ± 0,05 |
| contre-attaque contre pressing | −0,34 ± 0,28 | −0,06 ± 0,05 |
| pressing contre possession | −0,22 ± 0,25 | −0,07 ± 0,05 |

Tout reste dans le hasard. `npm run styles` juge maintenant l'avance d'une équipe sur l'autre, match par match, avec
sa marge d'erreur (il en tolère deux et demie), et dit quelle avance il aurait pu voir (0,7 point sur 96 matchs) ; il
comptait la marge des points d'une seule équipe et tolérait plus d'un point d'avance sur 48 matchs, assez pour laisser
passer l'ancien pierre-feuille-ciseaux. Il joue 48 matchs par duel par défaut. Dans le moteur par temps forts, la
référence (`tools/reference.json`) est réenregistrée : ses neuf duels de styles y sont notés (de 1,25 à 1,50 point pour
le premier), et un avantage de style qui reviendrait en sortirait.

Les bancs repassés avec les réglages finaux : `npm run tactics` (7 sur 7), `npm run roles` (chaque rôle et chaque
consigne dans le sens attendu), `npm run coups-de-pied` et `npm run notes`. Deux de leurs vérifications ne passent
qu'avec assez d'essais : au point de penalty, le meilleur joueur de tête prend la moitié des têtes sur 400 corners
(51 % avant ce tour), 58 % sur 1 500 ; sur 8 matchs par valeur, la finition semblait sans effet (1,16 → 0,81 but), sur
32 elle en ajoute (0,85 → 1,00). `npm run calibrate` laisse trois mesures sur treize hors de la référence, toutes
liées aux buts qui manquent : les buts par match (2,28 pour 2,57), les tirs cadrés (7,4 pour 8,7) et les buts du favori
à dix points d'écart (1,52 pour 2,32 ; il gagne pourtant autant : 2,32 points par match pour 2,34).

Restes connus : 2,26 buts par match (2,7 en vrai) et un 0-0 sur dix (7 à 8 % en vrai) : seuls 30 % des tirs sont cadrés
(un tiers en vrai). Encore trop peu de touches (22 pour 33 à 38), de corners (7 pour une dizaine) et de centres (15 pour
une trentaine), et un peu trop de hors-jeu (5 pour 3,5 à 4).

## Le treizième tour : aucun choix gagnant d'office (décembre 2026)

Trois choix gagnaient ou perdaient d'office : certaines formations, le coup franc joué court sur un côté et la consigne
« Passes ». Chacun a maintenant un effet et un prix.

**Les formations.** Un nouveau banc, `npm run formations` (`tools/formations.ts`), fait jouer chaque formation contre
le 4-4-2 avec deux équipes jumelles, autant à domicile qu'à l'extérieur, sur des effectifs pris dans trois mondes et
quatre divisions. Comme `npm run styles`, il juge l'avance match par match (3, 0 ou −3 points), avec sa marge d'erreur
(il en tolère deux et demie, et au moins 0,1 point par match).

Dans le moteur par temps forts, chaque formation a ses coefficients d'attaque, de défense et de contrôle
(`src/core/formations.ts`), appliqués à la moyenne de chaque ligne. Avec un seul attaquant, cette moyenne est celle du
meilleur ; avec trois, il y a souvent un ailier plus faible. Les coefficients d'attaque des formations à trois
attaquants ne suffisaient pas à le compenser. Recalibrés, sur 12 effectifs et 800 matchs par effectif (avance sur le
4-4-2, en points par match) :

| Formation | Coefficient changé | Avant (400 matchs) | Après (800 matchs) |
|---|---|---|---|
| 4-3-3 | attaque 1,07 → 1,14 | −0,21 ✗ | +0,02 |
| 3-4-3 | attaque 1,10 → 1,19 | −0,21 ✗ | +0,03 |
| 5-3-2 | défense 1,12 → 1,16 | −0,12 ✗ | +0,02 |
| 3-5-2 | attaque 1,02 → 1,04 | −0,08 | −0,03 |
| 4-2-3-1 | attaque 1,00 → 0,98 | +0,05 | +0,00 |
| 4-3-1-2, 4-1-4-1, 4-5-1, 5-4-1 | aucun | | de −0,04 à +0,01 |

La marge d'erreur est de 0,04 point par match sur 400 matchs, 0,03 sur 800 (le banc tolère 0,10).

Chacune garde son caractère : les formations offensives marquent et encaissent davantage, les défensives moins.

Dans le noyau spatial, les formations n'ont pas de coefficients : les joueurs se placent selon leurs rangées, et le
reste en découle. Le banc y joue 4 effectifs et 24 matchs par effectif (`-- --moteur noyau`, sur 5 processus), et
donne le détail du jeu. Le 5-3-2 perdait nettement : ses trois milieux laissaient les côtés vides, et ses latéraux
restaient à hauteur de défense. Il centrait 3,4 fois par match (14,7 pour le 4-4-2 en face), tirait 4,9 fois (9,0)
et n'avait que 45 % du ballon. Ses latéraux sont maintenant des pistons, comme dans le vrai football : sans rôle
choisi, ils montent tout le couloir quand l'équipe attaque, comme des latéraux offensifs (`postRole`, dans roles.ts).
L'écran des rôles l'affiche : « Selon son poste : piston » (la capture `equipe.compo.532` le montre). Un rôle
choisi, latéral défensif par exemple, passe avant.

Le 5-3-2 centre maintenant 5,3 fois par match, tire 6,3 fois et a la moitié du ballon. Avance sur le 4-4-2, en points
par match, sur 96 matchs :

| Formation | Noyau |
|---|---|
| 5-4-1 | +0,13 |
| 4-3-3 | +0,03 |
| 3-4-3 | −0,06 |
| 3-5-2 | −0,13 |
| 4-1-4-1 | −0,19 |
| 4-5-1 | −0,25 |
| 4-2-3-1 | −0,38 |
| 4-3-1-2 | −0,41 |
| 5-3-2 | −0,47 (−1,09 sans les pistons, hors de la marge) |

Aucune formation ne s'écarte du 4-4-2 plus que le hasard ne l'explique (0,64 point par match sur 96 matchs). Des
pistons qui défendent plus haut (4 à 12 mètres) n'ont rien apporté de plus : l'adversaire centre toujours 14 à 16 fois
par match dans les couloirs du 5-3-2. Un troisième joueur à la réception des centres, pour les formations à un seul
attaquant, n'a rien changé non plus ; il n'a pas été gardé.

**Le coup franc sur un côté.** Il avait deux défauts de réalisme. Le mur renvoyait de la tête neuf coups francs
centrés sur dix : le ballon partait aussi tendu qu'un centre en jeu, et passait le mur à deux mètres de haut. Le
centreur le lève maintenant par-dessus le mur (`crossBall`, dans kicks.ts) : il monte à quatre ou cinq mètres et vole
plus longtemps, ce qui laisse au gardien et aux défenseurs le temps de se placer. Et la défense ne protégeait sa
surface que si l'équipe allait centrer : elle savait d'avance ce que l'équipe ferait du coup franc. Le coup franc joué
court trouvait alors un attaquant seul près du point de penalty (13 tirs pour 100 après deux passes). Elle défend
maintenant sa surface sur tout coup franc sur un côté. Joué court, c'est une vraie combinaison : un coéquipier vient
près du ballon, les attaquants et le milieu le plus avancé montent dans la surface, et les défenseurs centraux
restent couvrir. `npm run coups-de-pied -- --seulement plan`, 800 essais par réglage, pour 100 coups francs :

| Coup franc sur un côté | Buts | Tirs | Têtes | Tirs encaissés en contre |
|---|---|---|---|---|
| Au choix du tireur | 0,5 | 3,8 | 0 | 1,3 |
| Centré | 7,8 | 29,9 | 22,5 | 1,4 |
| Joué court | 4,1 | 37,1 | 19,5 | 0,5 |

Centré, il marque le plus ; joué court, il tire le plus et expose le moins aux contres. Les têtes sur coup franc
centré entrent encore trois fois plus souvent que sur corner (27 à 30 % contre 9 %) : le gardien sort plus loin de sa
ligne. Comme il n'y en a qu'un demi par match, cela pèse peu sur les scores. Le choix
du tireur, le réglage par défaut, reste le plus faible : il garde le ballon sans menacer. Il n'a pas été changé.

**La consigne « Passes ».** Sa crainte du ballon perdu (× 1,3 pour des passes sûres, × 0,75 pour des passes
risquées) ne changeait aucun chiffre. Dans le noyau, loin de son but, un ballon perdu ne coûte presque rien : la passe
vers l'avant valait toujours mieux que la passe sûre. Et la crainte ne jouait que sur les passes : avec des passes
sûres, le joueur gardait le ballon plus longtemps, et le perdait plus souvent. Maintenant :

- la crainte joue sur tout ce qu'il fait (passe, centre, conduite, ballon protégé) ;
- avec des passes sûres, il ne tente pas une passe qui a moins de 55 % de chances de réussir s'il a une passe plus
  sûre qui ne le fait pas reculer. Une passe estimée à une chance sur deux rate six fois sur dix ; à sept sur dix,
  une fois sur dix ;
- avec des passes risquées, il croit davantage à ses passes difficiles : il leur prête la racine carrée de leur
  chance de réussir (`caution`).

Les deux milieux centraux d'un 4-4-2 reçoivent la consigne, contre une équipe jumelle qui n'en a pas ; 400 matchs de
30 minutes par cran, aux mêmes graines (chiffres ramenés à 90 minutes) :

| Passes | Passes réussies des milieux | Mètres gagnés par passe | Vers l'avant (+10 m) | Possession | Écart de tirs | Écart de buts |
|---|---|---|---|---|---|---|
| Sûres | 86 % | 3,3 | 37 | 57 % | +1,8 | +0,34 |
| Sans consigne | 76 % | 8,1 | 61 | 52 % | +2,8 | +0,45 |
| Risquées | 75 % | 8,3 | 74 | 52 % | +2,9 | +0,39 |

(L'équipe qui reçoit a l'avantage du terrain : +0,45 but par match sans consigne.) Avec des passes sûres, l'équipe
garde le ballon et en perd moins, mais tire un peu moins. Avec des passes risquées, elle joue plus vers l'avant et
quatre fois plus de passes en profondeur (1,2 contre 0,3), et perd un peu plus de ballons. Aucun cran ne fait gagner
ni perdre d'office. Une première version comptait aussi la passe sûre en retrait : le milieu rendait sans cesse le
ballon à ses défenseurs, qui le perdaient à leur tour : l'équipe tirait 2,5 fois de moins par match sans en encaisser
moins (écart de buts +0,09). `npm run roles` mesure maintenant aussi le prix des passes risquées : la part
des passes des milieux centraux que l'équipe perd.

En chemin, le tirage des cartes de récompense a été corrigé. Il écartait d'abord les cartes sorties récemment, puis
reprenait n'importe laquelle quand les cartes neuves manquaient : une carte du dernier match pouvait revenir aussitôt,
ce qu'un test interdit. Le nouveau déroulé de la saison du test l'a fait apparaître (« Joueur en feu », deux matchs de
suite). Il prend maintenant d'abord, parmi les autres, celles qui n'étaient pas au dernier match.

Les bancs repassés avec les réglages finaux : `npm run formations` dans les deux moteurs (ci-dessus) ; `npm run roles`
(chaque rôle et chaque consigne dans le sens attendu ; « Passes » : 0,09 → 1,31 passe en profondeur des milieux
centraux par match, 12,3 → 25,4 % de leurs passes perdues) ; `npm run reference` (le moteur par temps forts tient ses
55 mesures) ; `npm run coups-de-pied` (le coup franc sur un côté tient ses cinq promesses ; comme au tour précédent,
une vérification des corners ne passe qu'avec assez d'essais : au point de penalty, le meilleur joueur de tête prend
50 % des têtes sur 400 corners, 58 % sur 1 500) ; `npm run calibrate` (les trois mêmes mesures qu'au tour précédent
restent hors de la référence : 2,28 buts par match pour 2,57, comme avant ; 6,9 tirs cadrés pour 8,7, contre 7,4 ;
1,48 but du favori à dix points d'écart pour 2,32, contre 1,52) ; et les 746 tests. Celui qui chronomètre une journée
des autres pays (une seconde au plus) la dépasse parfois quand tous les tests tournent à la fois (1 003 ms) ; seul, il
passe.

Restes connus : dans le noyau, presque toutes les formations restent un peu sous le 4-4-2 (−0,19 point par match en
moyenne, chacune dans le hasard) ; celles à un seul attaquant centrent deux à trois fois moins que lui et ne jouent
presque aucune passe en profondeur (0,1 à 0,6 par match, contre 4 à 5). Le coup franc sur un côté « au choix du
tireur », le réglage par défaut, ne menace presque jamais (0,5 but pour 100).

## Le quatorzième tour : les formations libres (décembre 2026)

L'entraîneur n'est plus tenu aux dix formations : sur le terrain de composition, il pose chaque joueur de champ où il
veut, comme dans Football Manager (voir « Formations libres », dans ce que contient le jeu). Restait à vérifier qu'aucune
des 3 449 formes que le terrain permet ne gagne d'office, dans les deux moteurs.

**Dans le noyau**, rien à régler : il ne lit que la place de chaque joueur, à la profondeur de son poste, et une forme
libre se place comme une formation toute faite (les joueurs de l'axe d'une bande à égale distance, ceux des couloirs
de part et d'autre ; un joueur de couloir garde son couloir même seul dans sa bande). `npm run formations -- --moteur
noyau --seulement L:…` les mesure contre le 4-4-2, à effectif égal :

| Forme | Avance sur le 4-4-2 (points par match) | Matchs |
|---|---|---|
| 3-2-1-4 (trois défenseurs, quatre attaquants) | +0,72 ± 0,17 | 192 |
| 3-2-5 | +0,41 ± 0,18 | 192 |
| 3-3-4 | +0,31 ± 0,18 | 192 |
| 4-2-4 | −0,13 ± 0,24 | 96 |
| 4-1-1-4 | −0,34 ± 0,17 | 192 |
| 3-1-3-3, 4-1-2-3, 3-2-2-3 (trois attaquants, deux ou trois milieux offensifs) | +0,09, +0,06, +0,05 (± 0,18) | 192 |
| 3-4-3 (la formation toute faite, pour repère) | −0,05 ± 0,18 | 192 |

Un surnombre devant gagnait d'office : quatre ou cinq attaquants devant trois défenseurs, et le 4-4-2 de l'ordinateur ne
sait pas en profiter dans leur dos. À trois attaquants, plus rien, même avec trois défenseurs et trois milieux
offensifs ; à quatre attaquants devant quatre défenseurs non plus. D'où le garde-fou : **pas plus d'attaquants que de
défenseurs** (avec un gardien, trois défenseurs, deux milieux et un attaquant au moins). Le 4-2-4 reste possible.

**Dans le moteur par temps forts**, chaque formation toute faite a trois coefficients (attaque, défense, contrôle),
réglés un à un. Une forme libre n'en a pas : il lui faut une règle. Un premier essai, des pentes tirées des dix
formations, laissait les formes libres entre −0,33 et +0,18 point par match du 4-4-2 : un pour cent d'écart sur un
coefficient vaut 0,03 à 0,04 point, et une règle approchée ne suffit pas. La règle retenue (`FREE_TUNE`,
`src/core/formations.ts`) tient en trois temps :

1. **Ce que la forme fait d'elle-même au jeu**, avant tout coefficient. Dans ce moteur, chaque ligne vaut la moyenne de
   ses joueurs et un attaquant tire cinq fois plus souvent qu'un défenseur : selon le nombre de joueurs à chaque poste,
   les moyennes et les tireurs changent. Cela se calcule sans jouer un match : `npm run formes` le fait pour les 3 449
   formes sur les douze effectifs du banc (deux secondes), et en tire un poids par poste (un second, au carré, pour les
   postes de l'axe). L'erreur de ces treize poids : 0,014 point par match en moyenne, 0,058 au pire.
2. **Le handicap de toute formation qui n'est pas le 4-4-2** : 0,10 point par match, mesuré sur vingt-sept formations
   (les neuf autres toutes faites le portent aussi : leurs coefficients le rattrapent). Une pointe seule coûte 0,08 de
   plus ; trois attaquants ou plus rapportent 0,04 de trop, qu'on retire.
3. **Le caractère** : plus d'attaquants, plus d'attaque et moins de défense ; plus de défenseurs, l'inverse ; plus de
   milieux, plus de contrôle. Les pentes sont celles qui séparent les dix formations toutes faites.

Les trois coefficients prennent leur caractère, puis montent ou descendent ensemble de ce qu'il faut pour que le tout
s'annule. `npm run formations -- --libres` joue trente formes libres, des plus sages aux plus extrêmes (dix-huit ont
servi au réglage, douze sont de contrôle), 4 800 matchs chacune : toutes sont à 0,06 point du 4-4-2 au plus (de −0,06 à
+0,06, pour une marge d'erreur de 0,04). Une forme qui est celle d'une formation toute faite garde ses coefficients.

Restes connus : dans le noyau, les formes à cinq défenseurs et celles qui n'occupent pas les couloirs perdent nettement
(un 5-2-3 à −0,72 ± 0,24, un 5-1-2-1-1 sans milieu de couloir à −0,97 ± 0,25, sur 96 matchs) : comme les formations à
un seul attaquant, elles centrent peu. C'est le prix d'un mauvais choix, pas un choix gagnant. Seul le nombre de
joueurs à chaque poste compte : deux défenseurs centraux se placent toujours l'un à gauche, l'autre à droite (pas de
charnière penchée d'un côté). Le glisser au doigt n'a été essayé qu'avec des gestes simulés, pas encore sur un vrai
téléphone.

## Le match du joueur sur le noyau (le moteur par défaut)

Avant le coup d'envoi, l'écran de match propose deux moteurs : « Noyau spatial » (par défaut) et « Temps forts » (le
moteur d'origine). Le choix est gardé d'une partie à l'autre ; un moteur enregistré sans avoir été choisi (l'ancien
réglage par défaut) passe au noyau. Avec le noyau, le match du joueur est vraiment joué, joueur par joueur, et le
terrain montre ce qui s'est passé ; les autres matchs de la journée restent sur le moteur par temps forts.

- **Sans figer l'écran.** Une minute de match coûte environ 25 ms de calcul sur un ordinateur (un match entier, 2 à
  3 secondes), quatre à six fois plus sur un téléphone d'entrée de gamme. Elle se calcule donc par tranches de 5 ms au
  plus, l'écran se redessinant entre deux : la minute s'arrête en route et reprend exactement où elle en était (le match
  joué est le même, au pas près : un test le vérifie). « Aller au coup de sifflet final » calcule la fin du match de la
  même façon, en affichant la minute en cours, au lieu de figer l'écran plusieurs secondes.

- **Le pont** (`src/core/spatialMatch.ts`) garde l'état habituel du match : score, fil, changements, notes et résultat
  final s'en servent comme avant, et le reste du jeu (classement, statistiques, suspensions, blessures, primes) ne voit
  pas la différence. Chaque minute, il transmet au noyau ce que l'entraîneur a décidé pendant la pause (changements,
  échanges de postes, formation, consignes), et ce que décident l'ordinateur et l'adjoint ; puis le noyau joue les
  60 secondes, et le pont traduit ce qui s'est passé en événements du match : chaque tir avec sa façon d'être amené
  (centre, corner, coup franc, penalty, passe en profondeur, frappe de loin, action collective), ses buts attendus, sa
  passe décisive ; les buts contre son camp ; les cartons, blessures et changements. Il siffle aussi la fin : en coupe,
  une égalité mène à la prolongation (un sixième changement permis), puis aux tirs au but.
- **Le terrain** (`src/ui/spatialLive.ts`) lit les positions que le noyau a gardées, dix fois par seconde, et les relie
  par des courbes lisses (le ballon vole en cloche, les changements de direction s'arrondissent). L'horloge du match
  va bien plus vite que le jeu : le terrain montre donc toujours du vrai jeu, à vitesse presque naturelle (×1,15), par
  extraits de trois à quatre secondes, puis une coupe vers un moment plus récent, avec un bref fondu, comme un résumé
  à la télévision. On voit le ballon circuler et les joueurs courir, au lieu d'un défilement accéléré. Une occasion
  est rejouée telle qu'elle s'est passée, des sept secondes qui la préparent jusqu'à son issue, et un but se revoit
  au ralenti. Chaque frappe connue du noyau (passe, centre, tir, tête) donne son geste au joueur : la jambe s'arme
  avant que le ballon parte, et il saute pour une tête. La frappe s'entend au moment où le tir est vraiment parti.
- **Les décisions du match** (« À toi de décider ») se jouent sur le terrain. Celles qui naissent du jeu viennent du
  noyau : un penalty pour ton équipe interrompt la minute le temps de choisir le tireur ; un blessé reste sur le terrain
  jusqu'à ta décision (le remplacer, ou le laisser jouer diminué) ; un défenseur ou un milieu averti tôt peut s'énerver,
  et tant qu'il est sur les nerfs il accroche et se fait avertir bien plus souvent ; une expulsion adverse ouvre sa
  décision. Celles qui donnent une occasion la font jouer : le coup franc à 22 mètres est frappé par le tireur choisi,
  ou centré pour la tête choisie ; sur le dernier corner, le gardien peut monter dans la surface adverse (le corner
  l'attend), et le contre sur le but vide se joue vraiment s'il rate. Les élans de la causerie ou des consignes de fin
  de match changent le comportement de l'équipe : plus d'attaque, c'est monter et oser davantage ; plus de défense,
  reculer et se resserrer ; plus de contrôle, poser le jeu et garder le ballon. Le repos rend de l'énergie aux joueurs.
  Les chances de but annoncées restent celles du moteur par temps forts : sur le terrain, elles ne sont qu'indicatives.
- **La relecture** : « Revoir le match » et « Exporter le match rejouable » donnent le vrai match, en entier : les
  positions des 22 joueurs et du ballon cinq fois par seconde, au décimètre près, avec les compositions à chaque
  changement, les événements et une scène pour chaque occasion (les sept secondes qui la préparent, puis son issue).
  Le fichier garde le format habituel (`rate` vaut 5 au lieu de 10) : environ 8,5 Mo pour 90 minutes, contre 300 Ko
  pour un match mis en scène. Pour parcourir 90 vraies minutes, la relecture propose aussi les vitesses ×8 et ×30.
- Le noyau garde l'avantage de calibrage décrit plus haut : un peu trop de tirs, et des écarts encore grands entre les
  affiches.
- Aller au coup de sifflet final fait jouer d'un coup le reste du match au noyau : quelques secondes d'attente.
