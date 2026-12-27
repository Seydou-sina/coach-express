# Coach Express

Jeu de manager de football, solo, dans le navigateur. Les 5 étapes du plan sont faites : moteur de match, championnat, match animé avec décisions, progression et argent, rival, récompenses et trophées.

## Commandes

Le plus simple sur Windows : double-cliquer sur **`init.bat`**. La première fois, il installe ce dont le jeu a besoin
(`npm install`), puis propose : jouer (`npm run dev`, le navigateur s'ouvre tout seul), installer l'application
(`npm run build` puis `npm run preview`), ou lancer les tests.

| Commande | Effet |
|---|---|
| `npm run dev` | Lance le jeu sur http://localhost:5173 |
| `npm test` | Lance les tests du cœur du jeu (environ 20 à 50 secondes : plusieurs tests jouent des saisons entières) |
| `npm run balance` | Simule plus de 10 000 matchs et compare avec le vrai football (quelques minutes) |
| `npm run reference` | Mesure la « signature » du moteur de match sur 16 200 matchs et la compare à `tools/reference.json` (2 minutes environ ; `-- --write` pour l'enregistrer) |
| `npm run calibrate` | Rejoue avec le noyau spatial le championnat type et l'effet du niveau de la référence, sur 4 processus, et compare chaque mesure à `tools/reference.json` (6 minutes environ ; `-- --set skill=3,home=0.03` pour essayer d'autres réglages ; `-- --league 0 --levels 0,5,10,20 --level 400` pour l'effet du niveau seul, sur plusieurs écarts, comme la référence) |
| `npm run tactics` | Vérifie que chaque consigne tactique déplace sa mesure dans le noyau spatial (quelques minutes ; `-- --only pressing` pour une seule consigne, `-- --matches 24` pour plus de matchs) |
| `npm run realisme` | Compare les scores des deux moteurs au football réel : buts, tirs, répartition des scores, victoires du favori selon l'écart de niveau, effet du bloc bas et du contre pour le plus faible, allures de course (`-- --moteur noyau --n 75 --part 0` pour une tranche de matchs du noyau, `-- --lire fichiers` pour les rassembler ; voir l'en-tête de `tools/realisme.ts`) |
| `npm run rythme` | Mesure le rythme du jeu dans le noyau spatial : une passe toutes les combien de secondes, combien de temps un joueur garde le ballon (libre ou pressé), le vol du ballon, et l'allure des joueurs selon leur tâche (10 secondes par match ; `-- --n 16` pour plus de matchs, `-- --set dwell=0` pour essayer un réglage) |
| `npm run terrain` | Mesure le jeu sur le terrain dans le noyau spatial, à comparer au football réel : touches, corners, six mètres, hors-jeu, centres, tirs contrés, possessions ; ce qui fait sortir le ballon (le dernier geste avant l'arrêt), où se joue le ballon, d'où viennent les hors-jeu (24 matchs, deux minutes environ ; `-- --n 48` pour plus de matchs, `-- --set shotClose=0` pour essayer un réglage) |
| `npm run styles` | Vérifie qu'aucun style n'en bat un autre dans le noyau spatial : les six duels entre deux équipes jumelles, avec l'avance de chacune et sa marge d'erreur (six à dix minutes ; `-- --matches 144` pour voir une avance d'un demi-point, `-- --plus 10` pour voir l'effet du niveau selon le style, `-- --set wary=0.3` pour essayer un réglage) |
| `npm run formations` | Vérifie qu'aucune formation ne gagne ni ne perd d'office : chacune affronte le 4-4-2 avec deux équipes jumelles, autant à domicile qu'à l'extérieur, sur 12 effectifs (trois mondes, quatre divisions), dans le moteur par temps forts (une minute) ; `-- --moteur noyau` dans le noyau spatial, sur 5 processus, avec le détail du jeu : tirs, centres, têtes, passes en profondeur, possession (vingt minutes environ) ; `-- --seulement 4-3-3,5-3-2`, `-- --matches 800`, `-- --set 4-3-3.att=1.1` pour essayer d'autres coefficients ; `-- --libres` pour trente formations libres, des plus sages aux plus extrêmes (dix minutes ; `-- --seulement` accepte aussi leur identifiant, `-- --libre handicap=0.12` essaie d'autres réglages) |
| `npm run formes` | Calcule, sans jouer un match, ce que la forme d'une formation fait d'elle-même au moteur par temps forts (les moyennes des lignes, qui tire), pour les 3 449 formes que le terrain de l'entraîneur permet, et vérifie que les poids des formations libres (`FREE_TUNE.lines`, `src/core/formations.ts`) sont à jour (quelques secondes ; `-- --detail` pour les dix formations toutes faites) |
| `npm run coups-de-pied` | Rejoue des centaines de penalties, coups francs et corners pour vérifier les tireurs désignés, chaque combinaison sur corner et le plan (combien montent, la défense, combien restent devant, les coups francs sur un côté) (cinq minutes environ ; `-- --essais 1500` pour plus d'essais, `-- --seulement tireurs`, `combinaisons` ou `plan`) |
| `npm run roles` | Vérifie que chaque rôle (latéral offensif, ailier intérieur, attaquant de profondeur…) et chaque consigne individuelle (tirer, dribbler, passes, presser) change ce qu'il promet dans le noyau spatial (quelques minutes ; `-- --only lat` pour un seul duel de rôles, `-- --only press` pour une seule consigne, `-- --matches 16` pour plus de matchs) |
| `npm run notes` | Vérifie que chaque qualité des joueurs (passe, dribble, finition, tacle, réflexes du gardien…) déplace sa mesure dans le noyau spatial (un quart d'heure environ ; `-- --only finish` pour une seule qualité, `-- --matches 16` pour plus de matchs, `-- --capacites` pour les capacités spéciales seulement) |
| `npm run affiches` | Joue chaque rencontre de deux styles dans le noyau spatial et dit d'où viennent les buts et les tirs (quelques minutes ; `-- --only contre/possession` pour une seule affiche, `-- --matches 16` pour plus de matchs) |
| `npm run possession` | Joue le match de deux équipes jumelles dans le noyau spatial et dit où va le ballon, ce que choisit le porteur selon sa place, ce que valent ses estimations et comment finissent les possessions (5 secondes par match ; `-- --matches 12`, `-- --style pressing`, `-- --orders passing=mixte`, `-- --set possRisk=1.1`) |
| `npm run spatial` | Banc d'essai du noyau spatial : joue 5 matchs de 90 minutes sans écran, compte ce qui s'y passe, mesure le temps par match, vérifie qu'aucun ne se bloque et qu'une graine redonne le même match, et écrit un extrait à revoir dans `sauvegardes/noyau-spatial.json` (une vingtaine de secondes ; `-- --matches 250` pour une épreuve d'endurance) |
| `npm run mouvements` | Convertit les mouvements Mixamo bruts du dossier `mouvements-mixamo/` (FBX sans personnage, 30 images par seconde ; hors du dépôt) en mouvements du joueur, y ajoute le repos, la marche et la course de l'ancien footballeur (`tools/assets/footballer.glb`), nettoie les allures (le pied d'appui ne glisse plus), en tire le trot et calcule les pas de côté et le recul, dans `public/models/mouvements.json` (quelques secondes ; il affiche la vitesse, le cycle et le glissement de chaque allure) |
| `npm run joueur` | Prépare le joueur de la vue 3D à partir du modèle brut du dossier `modeles-bruts/man-player/` (hors du dépôt) : une seule image pour toutes ses parties, dix-sept os, dans `public/models/athlete.glb` (quelques secondes ; relancer ensuite `npm run mouvements`) |
| `npm run build` | Vérifie les types et fabrique la version à mettre en ligne dans `dist/` |
| `npm run preview` | Sert la version construite (dans `dist/`) sur http://localhost:4173, avec l'installation et le hors-connexion |
| `npm run icons` | Redessine les icônes de l'application dans `public/` |
| `npm run career` | Fait jouer (en option : `DIFFICULTY=facile` ou `difficile`, `SEASONS=15`, `CAREERS=12`, `DETAIL=1` pour le détail des recettes et les acheteurs de tes joueurs (clubs du pays, clubs étrangers, bout du monde et histoires), `RIVALS=1` pour la caisse des clubs rivaux ; `SIMPLE=1` sans joueurs libres, échanges ni pourcentage à la revente, `NO_FREE=1` ou `NO_SWAPS=1` pour mesurer chacun, `FREE_ORIGINS=1` pour l'origine des joueurs libres signés, `NO_QUICK_PCT=1` sans pourcentage sur les ventes immédiates, `NO_PROPOSE=1` sans propositions de vente) 6 carrières (12 au plus) de 10 saisons à un pilote automatique (depuis la Division 4) : division, caisse, salaires, niveau face aux rivaux, réputation, Coupe des nations (moins d’une minute) |
| `npm run monde` | Fait vivre le monde 15 saisons sans que le joueur s'en mêle (`SEASONS=20`, `SEED=7`, `CLUBS=1` pour le détail de la Division 1) : niveau, âge, caisse, recettes et salaires des clubs de l'ordinateur, division par division, puis les champions, les ascensions et les chutes (4 à 5 minutes) |
| `npm run save` | Résume la partie la plus récente du dossier `sauvegardes/` (club, classement, caisse, effectif, trophées) |
| `npm run captures` | Photographie chaque écran du jeu dans un état fixe (69 écrans, taille téléphone et ordinateur) et les neuf planches du banc d'essai des mouvements, et compare à la dernière référence : voir « Captures des écrans » (2 à 3 minutes ; `-- --accepter` pour prendre ces images comme référence, avec `--seulement=…` pour n'accepter que ces écrans, `-- --seulement=marche` pour une partie des écrans, `-- --seulement=mouvement` pour les planches) |

## Captures des écrans

Le filet de sécurité de l'interface : `npm run captures` photographie chaque écran du jeu, toujours dans le même état,
et dit lesquels ont changé depuis la dernière référence, et où. À lancer avant et après un changement d'interface.

- **Le texte de chaque écran** : avec `--mots` (et `--tailles=telephone`), l'outil compte aussi ce que chaque écran donne à
  lire et classe les écrans du plus bavard au moins bavard (voir « Moins à lire, moins à refaire »).
- **Les scènes** (`src/captureScenes.ts`) : 69 écrans (accueil, système de design, club, équipe, marché, gestion, classements, calendrier,
  palmarès, match, fiche d'un joueur, messages, négociations), chacun à partir d'une des quatre parties de départ
  (petit club de Division 4 à mi-saison, club de Division 1 au staff complet, fin de saison, début de la saison 2),
  toujours les mêmes : même graine, mêmes journées jouées. Ajouter un écran au jeu, c'est ajouter sa scène ici.
  S'y ajoutent neuf planches du banc d'essai des mouvements (groupe « Mouvement », à la taille ordinateur seulement,
  la page entière) : voir « Le mouvement des joueurs en 3D ».
- **Si le navigateur « se ferme tout de suite »** : sur certaines machines, Edge lancé depuis un terminal Bash (Git Bash)
  passe la main à un navigateur détaché et s'arrête aussitôt ; l'outil croit qu'il a échoué, et le navigateur détaché
  reste ouvert. Lancé depuis PowerShell, tout marche. Les planches de mouvements peuvent alors rester bloquées : on
  les écarte en nommant les groupes d'écrans du jeu (`-- --seulement=accueil,design,club,…,match`).
- **Le mode capture** (`src/captureMode.ts`, `src/capture.ts`) : l'adresse `?capture=<scène>` affiche une scène
  (`?capture=` en donne la liste). Dans ce mode, le jeu ne lit ni n'écrit la vraie sauvegarde, n'installe pas le service
  hors connexion, coupe toutes ses animations, arrête l'horloge du terrain 2D et cache ce qui dépend du moment ou de la
  machine (conseils du guide, bouton d'installation, météo). Le terrain 2D y tire son hasard d'une graine fixe, et le
  ballon y attend au centre au coup de sifflet final. Son code n'est chargé que dans ce mode. On peut s'en
  servir à la main pour retrouver un écran dans un état précis, y compris sur le jeu publié.
- **L'outil** (`tools/captures.ts`) : il construit le jeu comme pour le publier (dans `captures/site`), prépare les
  quatre parties une fois, lance Edge ou Chrome sans fenêtre (ceux de la machine : rien à télécharger, aucune
  bibliothèque de plus) et le pilote par son protocole de mise au point. Deux tailles par défaut : téléphone
  (390 × 844, la page entière) et ordinateur (1366 × 768, ce que montre l'écran) ; `--tailles=tablette` en ajoute une.
- **La comparaison** (`tools/pixels.ts`) : point par point, avec une tolérance pour le grain de l'anticrénelage. Deux
  passes de suite sans rien changer donnent 99 images identiques sur 99 (une poignée de points à peine changés, au bord
  d'un portrait dessiné en 3D, est tenue pour du bruit de dessin). Une scène changée a son image des écarts (les
  points changés en rose) ; une scène sans référence la reçoit d'office.
- **Le résultat**, dans `captures/` (hors du dépôt, refait à la demande) : `planche-telephone.png` et
  `planche-ordinateur.png` (tous les écrans sur une image), `index.html` (la page qui montre tout, les écrans changés
  en tête, avec la référence, l'image du jour et les écarts côte à côte), et les images elles-mêmes (`actuel/`,
  `reference/`, `ecarts/`). L'outil se termine en erreur si un écran a changé ou n'a pas pu s'afficher.
- Ce que les captures ne couvrent pas : la vue 3D d'un match entier (son image dépend de la carte graphique et du
  moment ; les planches de mouvements en montrent les joueurs, dans des situations fixes), et ce que donne un vrai
  téléphone (les captures viennent d'un navigateur d'ordinateur réglé à la taille d'un téléphone). Les planches passent
  après les écrans du jeu : dessinées en même temps qu'eux, elles en retardaient un (la fin de match).

Dès sa première passe, l'outil a montré deux défauts de la fiche d'un joueur sur téléphone, corrigés depuis : une ligne
trop longue (« récupère moins vite à 29 ans ») poussait tout le contenu hors de la fenêtre, et une fiche plus haute que
l'écran s'ouvrait défilée jusqu'à ses boutons du bas (`src/ui/dialog.ts` : toute fenêtre s'ouvre désormais en haut).

## Système de design

Toute l'interface se compose avec les mêmes briques, bâties sur les mêmes valeurs. Une valeur qui n'est pas un jeton n'a
rien à faire dans un écran, et un écran nouveau se fait avec les briques existantes.

- **Les jetons** (`src/design.css`, en tête) : les couleurs (surfaces, texte en trois niveaux, rôles — l'accent est la
  couleur du club —, les quatre postes), neuf tailles de texte (aucune sous 11 points), une grille d'espaces de 4 points,
  cinq arrondis, trois ombres, trois durées et une courbe de mouvement, la taille minimale d'une cible au doigt (44 points).
- **Le confort sur téléphone** (`src/design.css`, en fin de fichier) : sous 700 points de large, une seule règle relève
  ce que les écrans avaient resserré. Aucun texte de l'interface sous 11 points, et tout ce qui se touche (boutons,
  onglets, listes, champs, interrupteurs, volets) à 44 points de haut au moins, et de large pour les boutons d'un seul
  signe. Un nom de joueur dans un tableau garde sa taille, mais répond au doigt 12 points au-dessus et au-dessous, et une
  ligne de liste à choix se touche en entier, pas seulement son petit rond. Mesuré sur les 84 écrans du téléphone
  (décembre 2026) : 807 textes sous 11 points et 1 178 cibles sur 2 796 sous 40 points avant ; après, il n'en reste que
  sur la carte du scout (ses 14 noms et ses 13 points), dessinée à l'échelle : plus grands, les noms se chevaucheraient,
  et la liste des pays au-dessus offre le même choix en grands boutons. Les autres dessins qui rétrécissent sur
  téléphone (le parcours du club, le réseau de passes) grossissent leurs textes d'autant. Les trois écrans les plus
  longs rangent leur détail dans des volets : Composition passe de 5,4 à 2,6 hauteurs d'écran (leur onze, les rôles, la
  liste de l'effectif), Club de 4,8 à 3,4 (le classement, les résultats, ton onze, les objectifs), Finances de 4,6 à
  3,1 (de quoi la valeur est faite, l'emprunt, les salaires au-delà des trois plus gros).
- **Les briques** (`src/ui/ds.tsx`, classes `ds-…`) :
  - la **carte de joueur**, partout la même, en trois tailles : sur le terrain (son visage, son niveau en coin, son nom,
    sa jauge de fraîcheur ou d'énergie, la mention qui compte : hors poste, fatigué, blessé), en ligne (effectif, notes
    d'un match, salaires, progrès) et en grand (marché, joueurs libres, scout, centre de formation : ses quatre notes, ses
    étiquettes, ses boutons) ; le visage est cerclé de la couleur de son poste ;
  - la **ligne de liste** et la **décision à prendre** (un pictogramme, ce qu'il y a à faire, combien, et la porte vers
    l'écran où le faire) ;
  - le **chiffre clé** (une valeur, son nom, sa tendance, et un petit graphique), la **jauge**, le **duel** (la même
    mesure pour les deux équipes, à leurs couleurs) ;
  - les **graphiques** : une courbe, des barres, un anneau ;
  - l'**étiquette**, la pastille de poste, la case de niveau, le **bandeau** d'état, l'**aide à la demande** (l'explication
    derrière un « ? », au lieu d'un paragraphe), l'**affiche de match** (deux blasons face à face), les pictogrammes ;
  - le **volet** du téléphone : sur un écran de téléphone, le détail d'une carte se range derrière une ligne à toucher,
    avec une étiquette quand quelque chose mérite l'attention (« 7 à surveiller ») ; sur un écran plus large, il
    s'affiche tel quel.
- **La planche** (`src/ui/dsBoard.tsx`) : chaque brique dans tous ses états, sur une page. C'est leur documentation, et
  la scène de capture « design » la photographie à chaque passe : une brique qui change se voit.
- **Les écrans refaits avec le système** :
  - **Club › Aujourd'hui** (`src/ui/today.tsx`) : le prochain match en grand (les deux blasons, la place et la forme de
    chacun, l'enjeu, le plan de l'adversaire) et un seul gros bouton, « Jouer le match » ; « À décider » : les décisions
    qui attendent (une offre, un joueur qui veut partir, des contrats, des titulaires fatigués, des absents, le rapport du
    scout, des jeunes à signer), chacune menant au bon écran ; les chiffres du club (classement avec la courbe des points,
    caisse, vestiaire, supporters), chacun menant à son écran ; puis la division, ton onze, la direction.
  - **Équipe › Composition** : le terrain de l'entraîneur et ses vingt-deux places, les onze joueurs avec leur visage,
    les places libres en pointillé. On glisse un joueur sur un autre pour les échanger, ou sur une place libre pour
    changer son poste ; on peut aussi toucher l'un, puis l'autre. Le joueur en main allume les places où il peut
    aller, avec le niveau qu'il y aurait ; la formation que dessinent les joueurs s'écrit au-dessus du terrain. Le banc
    avec les visages ; l'effectif en lignes groupées (titulaires, remplaçants, réserve), avec la fraîcheur et le moral
    en petites jauges et la mention qui compte ; les explications derrière un « ? ».
  - **Marché** : chaque joueur à vendre (et chaque joueur libre, chaque rapport du scout, chaque jeune du centre) en carte
    de joueur en grand ; la caisse, l'effectif et la marge de salaires en tête.
  - **Match** : le visage de chaque joueur à la sortie du tunnel ; les commandes rangées (jouer et la tactique en grand,
    la vitesse et la vue dessous, le reste en petit) ; les statistiques en duels aux couleurs des deux clubs ; et un
    rapport d'après-match : le verdict, l'homme du match (son visage, sa note dans un anneau), la suite en un bouton,
    puis la note de chaque joueur (en vert à partir de 7, en rouge sous 5,5).
  - **Gestion › Finances** : la caisse, le solde par journée et la part télé de fin de saison en chiffres clés ; le
    budget de salaires en jauge, avec la demande à la direction pour le relever ; les salaires avec les visages ; la
    valeur du club et ses parts en jauges ; la banque (l'échéance et le reste à payer en chiffres clés).
  - **Gestion › Direction** : la confiance dans un anneau, ses deux seuils (licenciement, ultimatum) en étiquettes, ce
    que donnerait le bilan aujourd'hui en bandeau ; le propriétaire et ce qu'il attend ; les objectifs en lignes
    cochées ; les trois demandes (transferts, salaires, stade), chacune avec ce qu'elle apporte, la confiance requise
    (en vert ou en rouge) et son coût, et la réponse de la direction.
  - **Gestion › Sponsors** : ce qu'ils rapportent en chiffres clés ; chaque contrat en ligne, ses primes cochées une à
    une ; les offres en cartes à comparer (sûre en vert, équilibrée en bleu, ambitieuse en orange).
  - **Gestion › Stade** : le plan du stade, les places, l'affluence et la recette en chiffres clés ; chaque chantier
    avec son niveau en jauge ; les supporters dans un anneau.
  - **Équipe › Contrats** : l'effectif en trois groupes (fin de contrat cette saison, peuvent prolonger, sous
    contrat), avec le visage de chacun et ce qu'il demande ; toucher un joueur ouvre la négociation, avec son agent et sa
    commission, ses raisons fléchées et son salaire actuel et demandé en chiffres clés.
  - **Marché › Scout** : les missions en lignes, le pays choisi et le conseil du scout en bandeaux, le départ en gros
    bouton, les explications à la demande.
  - **Classements** : la division en quatre boutons courts ; ta place, tes points, tes buts et ta forme en chiffres
    clés ; les buteurs, les meilleures notes et les passeurs avec leur visage et leur rang ; les chiffres de l'équipe en
    duels (tirs, buts attendus, buts).
  - **Calendrier** : chaque match en ligne (blason, journée, domicile ou extérieur), le score et son résultat à
    droite, le prochain en avant ; la saison en chiffres clés avec la courbe des points ; la Coupe et la Coupe
    d'Europe sur le même modèle.
  - **Palmarès** : les saisons en lignes (la plus récente en haut, colorée selon le titre, la montée ou la descente) ;
    les trophées en tuiles et leur avancée en jauge ; les records en chiffres clés ; la réputation dans un anneau. Les
    défis entre amis : lancer un défi et l'envoyer, les défis en cours avec leur bouton de match, les défis terminés et
    leur bilan.
  - **La fiche d'un joueur** : son visage, son niveau, son poste précis (et son second poste) et son potentiel en tête ;
    son état en étiquettes ; ses quinze notes détaillées en jauges, famille par famille (la note de la famille en tête,
    ses deux points forts étoilés ; pour un gardien, son métier d'abord) ; sa valeur, son salaire et son contrat en chiffres clés ; sa fraîcheur et son moral en jauges ; sa
    saison avec la courbe de ses dernières notes ; son caractère et ses engagements en lignes.
  - **Équipe › Entraînement** : les visages sur le terrain d'entraînement, les progrès en lignes, les explications à la
    demande ; et l'adjoint, dont les tâches tiennent en trois cases à cocher. La carte de l'entraînement individuel :
    les visages des joueurs qui progressent encore en bande, les exercices en tuiles (la jauge gagnée, la fraîcheur
    perdue, le risque en pastille), la séance faite en une ligne, et l'entraîneur particulier avec ses journées.
  - **Le staff** (médical, entraînement, formation, recrutement) : une carte par personne, son métier en pictogramme,
    ses notes en jauges sur 5, ce qu'elle apporte ; les candidats dans un volet qui se déplie. Le bâtiment de chaque
    service avec son niveau en jauge ; l'infirmerie, les suspensions et les disponibles avec les visages.
  - **Équipe › Consignes** : le prochain adversaire en ligne et en chiffres clés (pressing, défense, jeu, vitesse,
    ses coups de pied arrêtés), ses joueurs à capacité en pastilles, ses buteurs avec leur visage, les conseils de l'adjoint en lignes à appliquer ; le
    capitaine.
  - **Équipe › Coups de pied arrêtés** : trois petits terrains dessinés (nos corners, leurs corners, les coups francs)
    qui montrent les places de tes joueurs face à celles du prochain adversaire, selon ses habitudes ; un bouton par
    choix et son effet en une ligne ; les tireurs avec leur visage.
  - **Équipe › Vestiaire** : la cohésion en jauge, avec son effet en match et ce qui l'a fait bouger ; les trois cadres
    avec leur visage, ce qui fait leur influence et leur humeur ; l'ambiance (moral moyen, heureux, mécontents).
  - **Club, avant un match qui compte** : la conférence de presse, sous la carte du prochain match.
  - **Équipe › Progression** : l'effectif en lignes avec la jauge de progression de chacun ; le plan du joueur choisi,
    ses notes en jauges et sa reconversion en jauge.
  - **Équipe › Capacités** : les places d'élève en tuiles (le visage, le pictogramme de la capacité, trois médailles
    bronze, argent, or dont la suivante se remplit, le temps qu'il reste) ; les capacités de l'équipe, qui les a et à
    quel niveau ; les joueurs qui apprendraient le plus vite, chacun avec ce qu'il peut travailler et le temps qu'il
    lui faudrait pour l'or.
  - **Marché** : les échanges, les prêts et les pourcentages à la revente avec les visages ; le mercato en lignes (d'où
    vers où, montant) et les budgets des clubs en jauges ; les négociations avec leurs tours en lignes et les
    propositions restantes en jauge.
  - **Partie › Identité, Sauvegarde** et **les messages** : en-têtes, bandeaux et explications à la demande ; les
    carrières rangées en lignes ; un pictogramme et une couleur par sujet de message.
  - **L'accueil** : trois promesses en pictogrammes, un gros bouton « Commencer une carrière », les crédits des modèles
    3D à la demande ; le choix du club en cartes à ses couleurs, avec son niveau en grand.
  - **Le bilan de fin de saison** : le verdict en grand avec le blason, la place, les points, la prime et la confiance
    de la direction en chiffres clés, un seul gros bouton ; la cérémonie avec le visage de chaque lauréat ; les offres
    d'emploi en lignes.
  - **Le match en direct** : les deux gros boutons, la vitesse et la vue en sélecteurs compacts, le son, les effets 4D
    et la fin du match en interrupteurs, le reste dans un volet « Plus d'options » ; la décision à prendre en carte du
    moment ; le fil du match et les statistiques avec leurs en-têtes.
- Tous les écrans du jeu sont refaits avec le système.

### Une place pour chaque chose (décembre 2026)

Chaque sorte de chose a un endroit, et un seul. Sur téléphone, un écran se lit toujours dans le même ordre :

1. **Le repère**, en haut : le club, la caisse, et la cloche.
2. **L'image** de l'écran : le prochain match, le terrain, le stade, un graphique.
3. **Les chiffres** : quatre au plus, sur une rangée (deux par deux sur un petit écran).
4. **Le détail**, en tuiles ou en volets.
5. **L'action** : un seul gros bouton par écran.

- **La cloche** (`src/ui/Inbox.tsx`) est le seul endroit des décisions. Le bouton porte le nombre de décisions qui
  attendent (sans décision, un point dit qu'un message est arrivé). Sa fenêtre s'ouvre sur « À décider » : un moment
  remis à plus tard, une offre, un joueur qui veut partir, des contrats, des titulaires fatigués, des absents, le
  rapport du scout, des jeunes à signer ; chaque ligne mène à l'écran où cela se règle. Dessous, les messages du club,
  chacun avec le pictogramme de son sujet et trois lignes de texte au plus (on le touche pour le lire en entier). La
  carte « À décider » a quitté l'écran du club.
- **Les moments** (`src/ui/moment.tsx`) : la carte de récompense d'après-match, une histoire des coulisses, une réunion
  avec le président, une conférence de presse. Chacun s'ouvre en grand par-dessus l'écran du club (tout l'écran sur
  téléphone) et disparaît une fois réglé. « Plus tard » le range dans la cloche ; tant qu'un moment qui engage le club
  attend (tous, sauf la conférence de presse), le bouton du prochain match dit « D'abord : … » et le rouvre. L'écran du
  club garde ainsi toujours la même carte en tête : le prochain match, ou le stage.
- **Les tuiles d'une section** (`src/ui/sections.tsx`) : sur téléphone, les sous-onglets ne tenaient pas dans la largeur
  (huit pour l'Équipe, dont trois cachés). Une section s'ouvre maintenant sur ses tuiles : une par page, avec son
  pictogramme, son nom et ce qu'il y a à y voir (la formation, « 4 en fin », « 6 à vendre », la confiance de la
  direction, la caisse, le nombre de places…), et un point quand quelque chose y attend. Chaque page a en tête un bouton
  de retour vers les tuiles ; le bouton de la section, dans la barre du bas, y ramène toujours. Sur un grand écran, les
  onglets restent : ils tiennent tous. Les pages de toutes les sections sont décrites à un seul endroit
  (`sectionItems`) : les onglets, les tuiles et le plan du club en sortent.
- **Un sujet, un endroit** : chaque bâtiment n'a qu'une carte dans tout le jeu, sur la page de son service (le centre
  d'entraînement dans Équipe › Entraînement, l'infirmerie et le centre de formation dans leurs pages du Staff) ;
  ailleurs, une ligne donne son niveau et y renvoie.

### Le dessin remplace le texte (décembre 2026)

- **Équipe › Consignes** (`src/ui/ordersArt.tsx`) : un terrain où le bloc de l'équipe prend la forme de ses consignes
  (la ligne de défense avance ou recule, le bloc s'élargit ou se resserre, une bande montre où l'équipe presse, des
  flèches la longueur de ses passes, une ligne le piège du hors-jeu ; un attaquant rouge file dans le dos de la défense
  quand ceux d'en face sont plus rapides et qu'elle joue haut). Quatre réglages en pictogrammes à trois crans, et
  l'effet du tout en pastilles (« Défense −2 % », « Contrôle +3 % », « Fatigue +10 % ») au lieu d'une phrase par
  réglage ; les phrases restent derrière un « ? ».
- **Équipe › Entraînement, le programme de la semaine** (`src/ui/training.tsx`) : trois créneaux en tuiles, chacun avec
  la vignette de sa séance et sa charge en points ; toucher un créneau ouvre la palette des douze séances. La charge de
  la semaine et ses effets en pastilles (progression, blessures, fatigue, récupération).
- **Gestion › Finances** : les recettes et les dépenses d'une journée moyenne en un seul dessin, deux barres à la même
  échelle découpées selon ce qui les compose ; l'écart entre les deux, c'est le solde.
- **Le staff** (`src/ui/staffFace.tsx`) : chaque membre a son visage, dessiné en code d'après son numéro et son nom, dans
  la tenue de son métier (le survêtement du club, la blouse, la casquette, la veste) ; chaque service montre ses
  visages et un siège vide par poste libre.
- **Les choix** (`src/ui/choiceArt.tsx`) : les cartes de récompense, la causerie d'avant-match, les décisions du match,
  la conférence de presse, la réunion avec le président et les histoires des coulisses. Chaque choix porte un
  pictogramme dans sa couleur et ses effets en pastilles, vertes pour ce qu'il donne, rouges pour ce qu'il coûte
  (« Direction +6 », « Moral du groupe −5 ») ; ce que la phrase dit de plus (jusqu'à quand, à quel risque) reste écrit
  dessous, en petit.

### Le club dessiné (décembre 2026)

Sur l'écran du club, sous les quatre chiffres : le plan du club (`src/ui/clubMap.tsx`), dessiné en code. Onze bâtiments,
chacun une porte vers sa page : la direction, le stade (aux couleurs du club), la boutique des supporters, le terrain
d'entraînement, le vestiaire (la composition), l'infirmerie, le centre de formation, la salle des trophées, la banque
(les finances), la gare du mercato et le tableau du classement, qui affiche la place du club. Une pastille dit ce qui
attend derrière une porte (trois jeunes à signer, un rapport du scout), et des points le niveau du bâtiment. Il se
parcourt au clavier comme au doigt.

### Des écrans courts sur téléphone (décembre 2026)

Sur téléphone, un écran montre d'abord ce qui sert tout de suite ; le reste attend derrière un volet (`Fold`, replié
sur téléphone seulement : l'ordinateur garde tout ouvert). Hauteurs mesurées sur les captures, en écrans de téléphone :

| Écran | Avant | Après | Ce qui a changé |
|---|---|---|---|
| Club | 3,3 | 2,1 | le classement, les résultats du jour et « Ton onze » ne s'y répètent plus (le plan du club y mène) |
| Bilan de fin de saison | 6,5 | 3,4 | classement final, objectifs, étapes, prix et onze type en volets ; les prix sur deux colonnes |
| Stage de présaison | 4,7 | 2,3 | le joueur de la séance seul en vue ; quatre exercices par rangée ; pendant le stage, le club ne montre que le stage, ses chiffres et son plan |
| Dernier jour du mercato | 4,2 | 2,9 | une ligne par joueur en fin de contrat, l'offre dans le bouton |
| Trêve internationale | 3,9 | 2,5 | deux convoqués en vue, les défis de la période en volet |
| Marché › Acheter | 2,5 | 1,8 | les quatre notes sur une rangée ; un seul bouton, les autres derrière « ⋯ » |
| Équipe › Contrats | 3,2 | 2,4 | les joueurs sous contrat en volet ; l'agent en deux étiquettes, son portrait derrière « ? » ; les chances d'une offre en pastille |
| Équipe › Entraînement | 3,3 | 2,5 | le terrain des ateliers et ses dix-huit joueurs en volet |

- **La grande carte de joueur** (`PlayerFull`, marché, joueurs libres, scout, centre de formation) : sur téléphone, dès
  qu'elle porte trois boutons, seul le premier (l'action principale) reste en vue ; « ⋯ » révèle les autres (en plusieurs
  fois, négocier, prêt). Le bouton principal se met donc toujours en premier.
- **Direction, vestiaire** : ce qu'une demande exige et coûte, et ce que la cohésion donne en match, sont des pastilles
  (« confiance 62/55 », « −10 points », « En match : niveau +1 ») au lieu de phrases.
- **Le joueur qu'on glisse** (`LineupBoard`) : son double flotte au-dessus de tout l'écran (`.drag-ghost`, posé dans
  `document.body`), et lui reste à sa place, pâli. Avant, il passait derrière le cadre du terrain dès qu'il en sortait.
- **L'avis de l'adjoint** : au-dessus du terrain libre, deux mots par constat (`shapeNotes` dans
  `src/core/formations.ts`) : « Couloir gauche vide », « Couloirs vides », « Personne devant tes latéraux », « Deux
  milieux seulement », et « 3 joueurs loin de leur poste ». Des constats, pas des interdits.
- **Les effets des choix, donnés par le jeu** (`src/core/effects.ts`) : chaque choix donne ses effets en chiffres, un par
  pastille (verte ce qu'il donne, rouge ce qu'il coûte), avec ce que les chiffres ne disent pas en note (jusqu'à quand,
  à quel risque). Une conférence de presse (`effectChips`), une réunion avec le président (`meetingChips`), toutes les
  décisions du match (`Choice.effects`), les histoires des coulisses (`StoryChoice.effects`), les cartes de récompense
  (`rewardEffects`, tiré de ce que la carte porte) et les affaires du dernier jour du mercato (`dealEffects`). Un test
  vérifie que les chiffres d'une histoire sont bien ceux de sa phrase. L'écran ne lit plus une phrase (`effectsOf`) que
  pour une partie enregistrée avant ce changement.

### Moins à lire, moins à refaire (décembre 2026)

- **Le dernier jour du mercato, comme une conférence de presse** (`src/ui/deadline.tsx`, `src/ui/moment.tsx`) : ce
  n'est plus une carte de l'écran du club mais un moment, qui s'ouvre en grand et attend dans la cloche si on le remet
  à plus tard. L'horloge en tête ; chaque affaire en carte, le joueur en image et ses effets en pastilles (« Face à ton
  onze +1 », « Prix −42 % », « Caisse −14 k€ », « Salaires +0,4 k€ ») ; l'offre panique en deux réponses. Tout nouvel
  événement qui demande une réponse suit ce modèle.
- **Les tâches qui se font toutes seules** (Staff › Délégations, `staffRoutine` dans `src/core/assistant.ts`) : trois
  de plus se confient au staff (les conférences de presse et les séances individuelles à l'adjoint, les soins au
  médecin chef), et un scout peut repartir tout seul (« Il repart tout seul », Marché › Scout ; `standingMissions` dans
  `src/core/scout.ts`). Garde-fou commun : la caisse garde de quoi payer une journée de salaires. Ce qui a été fait est
  dit dans les messages. Le détail est dans [docs/contenu-du-jeu.md](docs/contenu-du-jeu.md).
- **Le texte se mesure** : `npm run captures -- --tailles=telephone --mots` classe les écrans du téléphone du plus bavard
  au moins bavard (mots à lire, phrases de plus de douze mots, images, hauteur) et écrit `captures/mots.json`, avec le
  début de chaque phrase. Sur les 93 écrans du jeu : 12 047 mots et 97 phrases avant ce chantier, 10 709 mots et
  47 phrases après. Ce qui s'explique est passé derrière un « ? », ce qui se compte est devenu une pastille (les règles
  d'un défi, d'un échange, l'installation du jeu, la fin d'un contrat), les messages déjà lus des journées passées se
  rangent dans un volet, et les pays du scout portent leur drapeau.

## Sauvegardes

La partie est enregistrée automatiquement dans le navigateur où l'on joue. Partie › Sauvegarde permet aussi
d'**exporter la sauvegarde** dans un fichier `.json`, et de **reprendre une sauvegarde** depuis un fichier
(aussi possible depuis l'écran d'accueil). Un fichier déposé dans `sauvegardes/` peut être lu avec `npm run save`.
Ces fichiers ne sont pas enregistrés dans git.

**Plusieurs carrières** : « Nouvelle carrière » (en-tête) range la carrière en cours dans « Mes carrières » au lieu de
l'effacer. On les reprend depuis l'écran d'accueil ou Partie › Sauvegarde (8 carrières de côté au plus, chacune dans
son propre emplacement du navigateur ; reprendre une sauvegarde depuis un fichier range aussi la carrière en cours).
Les carrières de côté sont rangées dans IndexedDB, le grand stockage du navigateur (des centaines de Mo) ; leur liste et
la carrière en cours restent dans le stockage local, qui se lit tout de suite au démarrage. Une partie pèse environ
250 Ko (720 joueurs), et environ 560 Ko avec les quatre pays (voir « Les autres pays ») : huit carrières de côté ne tiendraient plus dans
le stockage local (environ 5 Mo pour tout le site). Une carrière rangée avant ce changement est relue à son ancienne
place, puis déplacée à la prochaine sauvegarde ; sans IndexedDB (navigateur ancien, tests), le stockage local sert de
secours. Ranger, reprendre et importer une partie prennent donc un instant (`src/careers.ts`).

## Les autres pays

Le monde compte quatre pays : la France, l'Espagne, l'Italie et l'Allemagne, chacun avec son championnat de 4 divisions
de 10 clubs, ses noms de club (« Real », « CD », « UD » ; « AC », « Virtus » ; « FC », « VfB », « Borussia »…), ses
prénoms et ses noms de joueurs. L'Espagne et l'Italie sont un peu plus fortes (+1 de niveau dans chaque division),
l'Allemagne vaut la France (`src/core/countries.ts`).

- **De vraies villes, des clubs inventés** : chaque club porte le nom d'une vraie ville (« Unión Barcelona », « Racing
  Marseille », « Calcio Roma », « SV Berlin »), mais aucun n'est un vrai club : pour chaque ville, les préfixes de ses
  vrais clubs sont écartés (pas d'« Olympique » à Marseille, ni de « Real » à Madrid). Les joueurs restent inventés.
- **Selon leur taille** : les villes sont rangées de la plus grande à la plus petite, et le hasard ne bouscule cet ordre
  que de quelques places. Les trois plus grandes de chaque pays commencent toujours en Division 1, et les villes
  au-delà de la 17e jamais. En France, les 4 villes sur 44 qui n'ont pas de club sont parmi les plus petites. Une graine
  donne toujours les mêmes joueurs qu'avant : seuls les noms des clubs ont changé.

- **Choisir son pays** : l'écran « Choisis ton club » commence par « Ton pays ». En changer garde le même monde (et ses
  retouches, voir « L'éditeur du monde ») : ce pays devient le tien, le tien part à l'étranger. Le pays est rappelé dans
  l'en-tête du jeu.
- **Leurs saisons** : les trois autres championnats jouent leur journée en même temps que le tien. Leurs matchs ne sont
  pas simulés : le score est tiré des niveaux des deux onze (une loi de Poisson ; sur une saison, 2,41 buts par match et
  27 % de nuls), si bien qu'une journée des quatre pays prend le même temps qu'une journée d'un seul (environ 0,1 s).
  Montées, descentes, retraites et jeunes de leur pays suivent les mêmes règles que chez toi. Compétitions › Classement
  et Buteurs ont un choix du pays, sous celui de la division.
- **La Coupe d'Europe** se tire parmi les cinq premiers de chaque Division 1 étrangère (15 clubs, plus le tien) : de
  vrais clubs, dont on a suivi la saison, à la place des 15 grands clubs étrangers inventés.
- **Les transferts** : en Division 1 et 2, les clubs étrangers de ta division font aussi des offres pour tes joueurs ;
  Marché › Proposer à un club liste aussi les 30 clubs des Divisions 1 étrangères.
- **Les offres d'emploi** : un entraîneur de Division 1 sur le podium (ou avec 60 de réputation) peut recevoir l'offre
  d'un club étranger de Division 1, le plus fort parmi ceux de son niveau (de 4 de moins à 10 de plus), qui n'est pas
  descendu. L'accepter change de pays : ses championnats deviennent les tiens, le tien part à l'étranger, avec son nom.
- **Les numéros de division** : ton pays garde les divisions 0 à 3, comme avant ; tout ce qui concerne ton championnat
  (classement, coupe, objectifs, direction, récompenses) n'a pas bougé. Les autres pays ont les numéros 10 à 13, 20 à 23
  et 30 à 33 (le rang du pays, puis la division) ; leurs joueurs, des identifiants à partir de 10 000 000.
- **Une partie d'avant** reçoit les trois autres pays au début de sa saison suivante, une seule fois. Le pays d'origine
  est exactement celui de la graine : les outils (`tools/`) et les tests qui créent un monde sans les autres pays
  donnent les mêmes résultats qu'avant.

## L'éditeur du monde

Partie › Éditeur pendant une carrière, et « Modifier ce monde » sur l'écran « Choisis ton club » avant
(`src/core/editor.ts`, `src/core/worldFile.ts`, `src/ui/editor.tsx`). Trois parties :

- **Clubs et joueurs** : on choisit un pays et une division, puis un club (son nom, son abréviation, ses couleurs, son
  blason : le formulaire de Partie › Identité, pour n'importe quel club), puis un de ses joueurs : son prénom et son nom,
  et dans le **bac à sable** son âge (15 à 45 ans), son poste précis, ses quatre notes (5 à 99 ; ses notes détaillées
  suivent) et son potentiel (jamais sous son niveau à son poste). Son visage et son caractère, tirés de son identifiant,
  ne changent pas. Changer de poste refait la composition de son club.
  - **Budgets**, sur la page d'un club, pendant une carrière seulement : la caisse de n'importe quel club (0 à
    999 999 k€ ; pour le tien, c'est aussi ton budget de transferts) et, pour ton club, le budget de salaires par
    journée (0,1 à 9 999 k€, avec la masse salariale en jauge), valable jusqu'à la fin de la saison. Retoucher un budget
    marque la carrière « monde modifié », comme retoucher un joueur.
  - **Installations** et **Staff**, sur la page de ton club (la colonne de droite choisit Joueurs, Budgets,
    Installations ou Staff) : le niveau de chaque bâtiment (le stade dit son nombre de places), les places VIP et les
    loges ; chaque membre du staff, son nom, sa note et, pour un chef de service, sa direction. Un bâtiment ne descend
    pas sous les postes occupés ; un chantier en cours sur ce qu'on fixe est annulé. Renommer ne marque rien, le reste
    marque la carrière « monde modifié ».
- **Noms des divisions** : les quatre divisions de chaque pays (« Ligue des Étoiles » au lieu de « Division 1 ») ; un nom
  vide garde le nom d'origine. Les nouveaux noms remplacent « Division n » partout (`leagueName`, dans countries.ts), et
  suivent leur pays quand l'entraîneur en change.
- **Fichier monde** : « Exporter ce monde » télécharge un fichier `.json` avec les 160 clubs (identité, division,
  formation, style), les noms des divisions et tous les joueurs (nom, âge, poste, notes, potentiel, identifiant), sans la
  carrière (ni caisse, ni contrats, ni statistiques, ni palmarès). Exporté en cours de carrière, c'est le monde du
  moment. « Reprendre un monde » (aussi « Commencer avec un monde » sur l'accueil) en refait un monde neuf, saison 1, à
  l'écran « Choisis ton club » ; une carrière en cours part d'abord dans Mes carrières. Le fichier est relu avec
  méfiance : chaque champ est vérifié (dix clubs par division, de 14 à 40 joueurs par club dont un gardien, notes de 5 à
  99, identifiants uniques…), et un fichier abîmé ou mal retouché est refusé avec la raison. On peut le retoucher dans un
  éditeur de texte.

**La marque « monde modifié »** : renommer ne change rien au jeu et ne marque jamais. Le bac à sable, si : pendant une
carrière, la première retouche de l'âge, du poste, des notes ou du potentiel d'un joueur la marque pour de bon
(`Game.edited`, avec la saison et la journée). La mention apparaît dans l'éditeur, dans Mes carrières, au Palmarès
(Vitrine), et chez l'ami d'un défi (l'équipe envoyée la porte). Avant la carrière, rien n'est marqué : c'est le monde de
départ, comme une base de données qu'on se serait faite ; l'écran des clubs dit seulement « monde personnalisé », et
« Générer d'autres clubs » demande confirmation avant de le remplacer.

## Les joueurs MakeHuman

Le chantier « 3D réaliste » : des joueurs tous différents, d'aspect humain, au lieu d'un seul modèle (« Man Player ») pour
tous. Ce sont les joueurs du jeu depuis le 3 décembre 2026 (vue 3D, portraits, planches du banc d'essai). Ils sont fabriqués avec MakeHuman (son module pour Blender, MPFB), dont les personnages et les ressources de base
sont en **CC0** : utilisables même dans un jeu payant, sans crédit obligé (FAQ de MPFB, « Can I sell models made with
MPFB? » : « Yes. »). Les packs en CC BY (coiffures Hair 02 et 03, vêtements 02 et 03, yeux 03…) ne sont pas utilisés.
Écartés au repérage : Ready Player Me (fermé le 31 janvier 2026), Reallusion (ses fichiers ne doivent pas pouvoir être
extraits, ce qu'un jeu web ne peut pas garantir), MetaHuman (trop lourd pour un téléphone).

**Par défaut** (`src/ui/playerChoice.ts`), après un essai d'une journée sur téléphone : ils ne coûtent pas plus que
« Man Player » en vue normale, et nettement moins de près (plan serré, même match : 60 images par seconde contre 50 sans
flou, 49 contre 29 avec). Deux réglages de l'adresse, pour comparer : `?joueurs=athlete` rend le joueur d'avant
(et ses crédits), `?joueurs=makehuman-3` remplace tous les joueurs par le troisième MakeHuman, pour l'examiner. Les
portraits de chacun sont gardés à part. Le cache hors connexion (`vite.config.ts`) garde les huit joueurs et leurs
mouvements (4,6 Mo) ; le joueur d'avant et ses mouvements (3,7 Mo) n'y sont plus, puisqu'ils ne servent qu'à comparer,
et le nom du cache a changé (`public/sw.js`) pour que les téléphones s'en défassent. Le fichier des mouvements n'est lu qu'une fois pour les huit
(`loadMoves`), et le studio des portraits ne charge que les modèles des joueurs qu'il photographie : un écran qui ne
montre qu'un portrait n'attend qu'un modèle. Les crédits (accueil, sous le terrain) disent le modèle dessiné
(`src/ui/playerCredits.tsx`). Les captures de référence ont été refaites (67 écrans sur 120 changent, par leurs seuls
portraits) ; l'outil de captures attend désormais deux minutes un écran plein de portraits (sans carte graphique, la 3D
des portraits y est dessinée par le processeur). Les planches de mouvements des captures, qui suivent le premier joueur
MakeHuman, n'ont pas été refaites.

**Huit visages** (`src/ui/makehumanVariants.ts`) : quatre origines (africaine, européenne, asiatique, mélangée), quatre
peaux, quatre coiffures, des sourcils et une douzaine de traits du visage tirés de la graine. Chacun dit les teints du jeu
qui lui vont ; un joueur du jeu prend toujours le même d'entre eux, d'après son teint et un tirage qui lui est propre
(`visage`, dans son apparence, tiré en dernier : aucun visage existant n'a changé). Tous ont la même carrure et la même
stature dans leur fichier (1,80 m : `fabriquer.py` cherche pour chacun le réglage de taille qui la donne, car l'origine la
change de dix centimètres) ; leurs squelettes ne diffèrent que de quelques centimètres (les genoux) et leurs hanches de
moins de 1,5 cm, si bien qu'**un seul fichier de mouvements** sert aux huit. Ils gardent leur coiffure : les coupes du jeu
en changent la longueur (rasés, courts) et la couleur, pas la forme (`ownHair` dans le fichier). Deux coiffures du pack
sont écartées : « afro01 » (une grille sombre une fois réduite) et « short03 » (sa mèche cache un œil).

**Les outils** (dossier `outils-3d/`, hors du dépôt, environ 2 Go) : Blender 5.2.5 LTS en version portable (un dossier
`portable` à côté de `blender.exe` : rien n'est installé dans Windows), le module MPFB 2.0.18 et le pack
`makehuman_system_assets_cc0` (peaux, yeux, sourcils, coiffures, versions allégées du corps, chaussures). Sous Windows,
`blender --command extension install-file` échoue sur un renommage refusé (« Accès refusé ») : on décompresse alors le
module dans `portable/extensions/user_default/mpfb` et on l'active (`bpy.ops.preferences.addon_enable`) ; le pack se
charge avec `bpy.ops.mpfb.load_pack`.

**La chaîne** : `npx tsx tools/makehuman/tous.ts` refait les huit (environ deux minutes), puis leurs mouvements, et
compare leurs squelettes. Pour un joueur, elle passe par :
1. `blender -b --python tools/makehuman/fabriquer.py -- --graine 1 --peau young_african_male --cheveux short04 --origine
   african --sortie modeles-bruts/makehuman/joueur-1.glb` : un homme d'une vingtaine d'années, athlétique, de l'origine
   demandée, mesurant 1,80 m, une douzaine de traits du visage tirés de la graine (nez, menton, mâchoire, pommettes, yeux,
   bouche, front, oreilles), le squelette « mixamo », la version allégée du corps, la peau, les yeux, les sourcils, la
   coiffure, des chaussures de sport, et les bras en croix devenus la pose de repos (celle du joueur du jeu). `--apercu`
   en tire des images (avec un chemin absolu : Blender ne lit pas les chemins relatifs comme le terminal).
2. `npx tsx tools/makehuman/preparer.ts modeles-bruts/makehuman/joueur-1.glb public/models/makehuman-1.glb` : le rend
   semblable au joueur du jeu. Le corps est découpé en parties à ses noms (tête, cou, bras, jambes, maillot, short), selon
   l'os qui porte chaque triangle et sa place sur un joueur de 1,80 m bras en croix ; les yeux, les cheveux, les sourcils
   (une partie à part, `Brows`, de la couleur des cheveux mais qui ne suit pas leur coupe), les chaussures (allégées par
   meshoptimizer, leur bout de chaussette rangé avec les jambes). Le maillot et le short reçoivent un tissu neutre (le jeu
   tire le modelé d'une partie de son image : la peau se verrait sous le maillot). Une seule image (2048 × 1024, WebP),
   dix-sept os, et dans le fichier : sa licence, son fichier de mouvements et la hauteur du col (que le jeu trace au
   point près sur le cou, `kitCollar`).
3. `npm run mouvements -- --cible public/models/makehuman-1.glb --sortie public/models/mouvements-makehuman.json` : les
   mêmes mouvements que le joueur du jeu, transposés sur le squelette du premier, une fois pour les huit (sans paramètres,
   l'outil refait à l'identique ceux du joueur du jeu).

**Ce qu'on a mesuré** (graine 1) : 390 Ko et 5 800 triangles, contre 3 Mo et 37 000 pour « Man Player », dix-sept os
tous les deux. Le jeu l'habille exactement comme l'autre (motifs, numéro, chaussettes et revers, brassard, coupes et
couleurs de cheveux, teint). Sur le téléphone de l'essai (Android, terrain de 344 × 223 points), le test de l'image
tient 58 à 60 images par seconde avec l'un comme avec l'autre ; la part des joueurs dans la préparation du dessin
passe d'environ 3,9 ms à 2,0 ms.

**La barbe.** Celle de « Man Player » est dans l'image de sa peau, que le jeu rase plus ou moins (« barbu »,
« trois-jours », « rasé ») ; la peau MakeHuman n'en a pas. Le fichier le dit (`paintBeard`), et le jeu la dessine
(`kitBeard`, `src/ui/playerModel.ts`), de la couleur des cheveux : sous le nez, sur le menton et les joues, montant en
favoris devant les oreilles, un peu sous la mâchoire, jamais sur les lèvres. Elle se place d'après des repères mesurés
sur chaque modèle à son chargement (le bout du nez, la bouche, le bas du menton, les oreilles : mesurés sur les huit,
la bouche est aux deux cinquièmes du menton au nez, à 5 mm près). Un grain fin la rend drue (« barbu ») ou légère
(« trois-jours ») ; sur le terrain, quand un point de l'image couvre plus de quelques millimètres du visage, il prend
sa teinte moyenne, pour ne pas scintiller. Les joueurs rasés de près gardent enfin leurs lèvres : le rasage du joueur
d'avant aplatissait le bas du visage, lèvres comprises.

**Les traits du visage.** Huit modèles pour tout un championnat (chaque teint en a de deux à cinq) donnaient des sosies
dans une même équipe. En plus des trois traits que le jeu donne à tous (tête plus ou moins large, bas du visage plus ou
moins long, mâchoire), chaque joueur MakeHuman en a six autres (`Face`, `src/core/looks.ts`) : le nez plus ou moins
fort et long, le menton fuyant ou avancé, les pommettes, les lèvres, les oreilles. Le programme de dessin déplace pour
chacun les points d'une petite zone autour des repères du visage (ceux de la barbe), de quelques millimètres à un
centimètre, en s'effaçant vers son bord (`faceTraits`, `src/ui/playerModel.ts`). Ils sont tirés après tout le reste
(aucun visage existant ne change : vérifié sur 5 000 joueurs) et également répartis de −1 à 1 : tirés en cloche comme
les trois premiers, la plupart restaient près de la moyenne et ne se voyaient pas sur un portrait. Les pommettes ne se
creusent qu'un peu, loin des favoris : creusées, elles laissaient voir les mèches qui passent sous la peau. Le joueur
d'avant n'a que ses trois traits.

**La peau.** Les peaux du pack n'ont qu'une image de couleur (2048 × 2048), sans relief, et la version allégée du corps
(1 600 faces) a des creux trop doux pour faire de l'ombre : le joueur paraissait en plastique à côté de la photo de
« Man Player ». `fabriquer.py` projette donc le corps de base de MakeHuman (13 000 points : paupières, lèvres, arcades,
narines, oreilles) sur la version allégée, au repos, dans deux images sur les coordonnées de la peau (`bake_skin`,
Blender) : le relief (une carte de normales) et les ombres des creux (occlusion ambiante, jusqu'à 12 cm), sans les
cheveux ni les sourcils (le jeu peut les raser : leur ombre resterait sur le crâne). `preparer.ts` mêle les ombres à
la couleur de la peau, creusées (faibles telles quelles : 95 % de la tête restait au-dessus de 91 % de lumière), et
range le relief dans la case de la peau de l'image de relief, renforcé (2,5) : 45 Ko de plus par joueur. Le jeu y
ajoute un grain fin (une clarté qui varie de 8 % d'un millimètre à l'autre, `kitPores`), effacé de loin. Et le cou se
raccorde à la tête : au-dessus du col, la peau du corps est peinte comme celle de la tête (avant, une différence
d'éclat dessinait des dents de scie le long des triangles).

**Ce qui reste** : la peau reste moins contrastée que la photo de « Man Player », dont l'image porte ses propres ombres ;
les yeux et la bouche gardent la forme de leur modèle.

**La planche du prototype** (en développement seulement : `?prototype=makehuman`, `src/ui/protoBench.ts`) montre côte à
côte le joueur du jeu et les joueurs MakeHuman tels que sortis de Blender. À retenir : un modèle MakeHuman se dessine des
deux côtés de ses faces (paupières, lèvres, mèches), sinon il paraît chauve, la bouche ouverte et les yeux exorbités.

## Référence du moteur de match

Le moteur actuel calcule les occasions minute par minute, sans position des joueurs ; ce qu'on voit sur le terrain est
une mise en scène. Un moteur qui calculerait vraiment les positions (le « noyau spatial ») devra, avant de le remplacer,
redonner les mêmes chiffres : l'économie et la progression du jeu sont réglées dessus.

`tools/reference.json` garde donc la signature du moteur actuel, 55 mesures avec pour chacune l'écart toléré :

- un championnat type (3 000 matchs entre les dix clubs d'une division) : buts, tirs, tirs cadrés, buts attendus,
  cartons, blessures, victoires à domicile, nuls, matchs sans but ou à 4 buts et plus, part du jeu, répartition des buts
  par quart d'heure et par façon de marquer ;
- l'effet du niveau (deux équipes jumelles, l'une relevée de 0, 5, 10 ou 20 points) : c'est ce qui fait la valeur d'un
  recrutement ou d'une progression ;
- l'avantage du terrain, les neuf duels de styles et les trois états d'esprit.

Elle a été réenregistrée le 6 décembre 2026, avec les scores réalistes (voir « Le dixième tour » dans [docs/noyau-spatial.md](docs/noyau-spatial.md)) : 2,68 buts
par match au lieu de 2,37.

`npm run reference` refait la mesure et sort en erreur si une mesure quitte sa tolérance. Les graines sont fixes : le
même moteur redonne exactement les mêmes chiffres. Un autre moteur se branche dans la table `ENGINES` de
`tools/reference.ts` et se mesure avec la variable `ENGINE`. Les tolérances sont un premier choix, à resserrer ou à
desserrer quand le nouveau moteur existera.

Conventions déjà fixées, communes au terrain, au fichier de match et au futur noyau : terrain de 105 × 68 m, x vers le
but de l'équipe à l'extérieur, y vers les bancs, z vers le haut ; le terrain avance par pas fixes de 20 ms (50 fois par
seconde) et le fichier garde une image sur cinq ; tout hasard passe par un tirage à graine.

## Noyau spatial

`src/core/spatial/` est le moteur qui calcule vraiment où sont les joueurs et le ballon. C'est lui qui joue ton
match par défaut (l'écran de match propose aussi « Temps forts », le moteur d'origine) ; les autres matchs de la
journée restent sur le moteur par temps forts. Les bancs `npm run styles`, `npm run formations` et `npm run roles`
mesurent dans les deux moteurs (`--moteur noyau`) ce que vaut chaque choix tactique ; ce qui reste à régler dans le
noyau (2,26 buts par match, quelques formes perdantes) est noté dans le document.

Tout le détail est dans [docs/noyau-spatial.md](docs/noyau-spatial.md) : les fichiers du noyau, ses étapes, son
calibrage, le match du joueur sur le noyau, et le journal des tours de réglage :

- Le septième tour : le temps de jeu effectif
- Le huitième tour : les notes détaillées dans le match
- Le neuvième tour : les duels de styles
- Le dixième tour : des scores réalistes
- Le onzième tour : le rythme du jeu
- Le douzième tour : le terrain, et plus de pierre-feuille-ciseaux
- Le treizième tour : aucun choix gagnant d'office
- Le quatorzième tour : les formations libres

## Fichier de match rejouable

En fin de match, « Exporter le match rejouable » télécharge un fichier `.json` (environ 300 Ko) qui permet de remontrer
le match ailleurs que dans le jeu : une autre vue, un autre moteur de rendu. Il est fabriqué en rejouant le terrain hors
de l'écran, avec une horloge et un hasard fixés par la graine du match : le même match donne toujours le même fichier,
qu'il ait été regardé ou joué en accéléré. Les compositions sont notées minute par minute pendant le match.

| Champ | Contenu |
|---|---|
| `format`, `version` | `coach-express-match`, version 1 |
| `pitch` | Terrain de 105 × 68 m. x va du but de l'équipe à domicile (0) à celui de l'équipe à l'extérieur (105), y de 0 à 68 (bancs du côté 68), z est la hauteur du ballon. L'équipe à domicile attaque vers les x croissants pendant tout le match |
| `rate` | 10 images par seconde |
| `match` | Titre, météo, stade (places, part des places occupées et de la tribune des visiteurs), minutes jouées, prolongation, score, tirs au but, durée du fichier en secondes, possession de l'équipe à domicile en % (absente des fichiers plus anciens) |
| `teams` | Domicile puis extérieur : nom, sigle, deux couleurs, joueurs de la feuille de match (identifiant, nom, poste) |
| `lineups` | Les compositions à chaque changement : instant, camp, formation, joueurs dans l'ordre de la formation (gardien d'abord) |
| `events` | Tous les événements du match : instant en secondes, minute, type, camp, importance (0 à 2), joueur, passeur, façon de jouer, buts attendus, texte |
| `scenes` | Les occasions jouées sur le terrain : début, frappe, issue et fin en secondes, camp, façon de jouer, issue, tireur |
| `kicks` | Match joué par le noyau seulement : chaque frappe dans l'ordre du temps (instant, camp, joueur, long ballon, tête). La relecture en tire le geste du joueur qui frappe, comme en direct |
| `gestures` | Match joué par le noyau seulement : les gestes de duel dans l'ordre du temps (instant du contact, camp, joueur, `tacle` ou `chute`) |
| `frames` | Pour chaque image : instant, minute, ballon `[x, y, z]`, puis `home` et `away`, une position `[x, y]` par joueur dans l'ordre de la composition en cours (`null` pour un expulsé sorti du terrain) |
| `ball` | Match joué par le noyau seulement (absent des fichiers plus anciens) : le ballon plus finement que dans les images, `rate` (25) positions par seconde depuis le coup d'envoi, à la suite dans `xyz` (x, y, hauteur, au centimètre). La relecture le montre de préférence aux images ; une piste abîmée est laissée de côté. Il ajoute environ 2 Mo à un fichier de 9 Mo |

Une minute de match sans action dure 0,52 seconde ; une occasion dure de 2,4 à 3,4 secondes, plus 1,5 seconde de fête
après un but. Un match de 90 minutes tient en une minute et demie environ. `parseMatchFile` (`src/ui/replay.ts`) relit le fichier et
refuse une autre sorte de fichier ou une version inconnue.

**Revoir un match.** « Revoir le match », en fin de match, rejoue ce fichier à l'écran ; « Revoir un match exporté »
(écran d'accueil et Partie › Sauvegarde) ouvre un fichier déjà téléchargé. La relecture se regarde en 2D, en 3D ou en
3D large, avec pause, ralenti (×¼, ×½), accéléré (×2), un curseur pour se déplacer dans le match, « Occasion
précédente / suivante », et la liste des temps forts : un clic sur l'un d'eux y saute. Tout ce qu'on voit vient du
fichier (`src/ui/replayPlayer.ts` remet le terrain dans l'état du fichier, `ReplayScreen.tsx` est l'écran) : rien n'est
recalculé, c'est le même chemin que suivrait un autre moteur de rendu.

## L'analyse du match

« Analyse du match », en fin de match et dans toute relecture, ouvre une analyse tirée du seul fichier de match
(`src/ui/matchAnalysis.ts` pour les calculs, `AnalysisScreen.tsx` pour l'écran) : elle vaut pour un match qu'on vient
de jouer comme pour un match exporté puis revu. Cinq onglets :

- **Chiffres** : les deux équipes face à face (possession, tirs, tirs cadrés, buts attendus, passes, passes réussies,
  corners, tacles, arrêts du gardien, distance parcourue, cartons). La possession est celle que l'écran de match a
  montrée (`match.possession` dans le fichier, absente des fichiers plus anciens).
- **Tirs** : la carte des tirs (chaque équipe tire vers le but qu'elle attaque ; un rond d'autant plus grand que
  l'occasion était belle, plein pour un but), les buts attendus cumulés minute après minute (un point par but, une
  minute à lire en glissant le doigt), et la liste de tous les tirs.
- **Chaleur** : où l'équipe a joué (sans son gardien, qui éteindrait tout le reste), ou un joueur choisi ; l'équipe
  attaque vers la droite, une seule teinte de plus en plus présente, l'échelle réglée sur les cases les plus fréquentées.
- **Passes** : le réseau de passes (chaque joueur à sa place moyenne, un rond d'autant plus grand qu'il a échangé de
  passes, un trait entre deux joueurs qui s'en sont fait au moins trois) et les duos qui se sont le plus trouvés.
- **Joueurs** : minutes, kilomètres, passes réussies sur tentées, tirs, buts attendus, tacles, arrêts.

Comment les chiffres sont tirés : un tir part du dernier coup de pied du tireur avant son issue ; une passe est
réussie quand le premier à toucher le ballon ensuite (d'une frappe, d'un contrôle, d'un arrêt ou d'un tacle) est un
coéquipier, manquée s'il est adverse ou si le ballon sort ; un arrêt du gardien est le geste qui suit de près un tir
arrêté (il capte aussi des centres, qui ne comptent pas) ; la distance additionne les déplacements d'une image à
l'autre, sans les sauts de la mise en scène. Pas de sprints : les joueurs du noyau courent à pleine vitesse deux fois
plus souvent que de vrais joueurs (4,6 % du temps au-dessus de 7 m/s), et leur compte tromperait. Un match qui n'a pas
été joué par le noyau n'a ni frappes ni gestes dans son fichier : son analyse s'en tient aux chiffres et aux tirs.
Mesuré sur un match du noyau : 109 et 116 km par équipe, 30 tirs ; les passes reflètent le moteur (une équipe à 70 %
de possession en tente plus de mille).

Les captures ont deux scènes de plus, `match.analyse` (les chiffres) et `match.analyse.passes` (le réseau de passes),
sur un match joué par le noyau : marquées lourdes (`heavy`), elles passent en dernier, une seule à la fois (deux à la
fois ont déjà fait tomber un onglet du navigateur de capture), et attendent jusqu'à 90 s la fin du match. Chaque
commande envoyée à ce navigateur attend sa réponse deux minutes au plus : un onglet figé faisait attendre l'outil des
heures.

## Installer le jeu (téléphone, ordinateur)

Le jeu est en ligne sur **https://seydou-sina.github.io/coach-express/**. Chaque envoi sur la branche `main` du
dépôt GitHub lance les tests, le reconstruit et, si les deux ont réussi, le republie (`.github/workflows/publier.yml`,
onglet Actions du dépôt). Un test qui échoue arrête la publication : la version en ligne reste celle d'avant.

Une fois `dist/` mis en ligne sur un site en https (n'importe quel hébergement de fichiers statiques, même dans un
sous-dossier), le jeu s'installe comme une application : bouton « Installer le jeu » (Chrome, Edge, Android), ou
menu Partager › « Sur l'écran d'accueil » sur iPhone. Partie › Sauvegarde explique la marche à suivre.
Une fois installé, il se lance et se joue sans connexion (`public/sw.js`). Sur iPhone, l'application installée a sa
propre sauvegarde : exporter la partie dans le navigateur, puis la reprendre dans l'application.

**Chargement.** Au démarrage, la page ne télécharge que l'essentiel (environ 200 Ko compressés : le jeu, React et
les écrans du club) ; le match (son écran, le noyau spatial, le terrain), la relecture et la vue 3D (three.js, à
lui seul 165 Ko compressés) arrivent à leur première ouverture. React et three.js ont leur propre fichier : une mise à
jour du jeu ne les retélécharge pas. À la construction, `vite.config.ts` dresse la liste de tous les fichiers du jeu
(`dist/precache.json`, avec le modèle des joueurs, leurs mouvements et la pelouse, mais pas le mannequin de secours) ;
le service hors connexion les met tous en cache dès l'installation : un match en 3D se joue sans connexion même s'il
n'a jamais été ouvert avant. À chaque ouverture en ligne, il relit cette liste : les fichiers d'une nouvelle version
sont gardés aussitôt, en arrière-plan, et ceux des anciennes versions sont retirés. Quand un fichier au nom fixe change (modèle, mouvements, textures), changer le nom du
cache dans `public/sw.js` le fait renouveler.

**Un rendu fluide.** Mesuré sur une Surface (puce graphique Intel Iris Plus), image de 1630 × 1056 pixels, en dessinant
la même scène 40 fois d'affilée : la version d'avant coûtait 23 ms par image pour la scène et 34 ms avec le halo
(29 images par seconde au mieux), avec 477 dessins et 617 000 triangles par image ; la version actuelle, 6,5 ms et
15,5 ms (plus de 60 images par seconde), avec 143 dessins et 100 000 triangles. Quatre changements :
- **Un joueur d'un seul tenant** (`src/ui/playerModel.ts`) : les parties du joueur (alors les neuf du footballeur ;
  aujourd'hui dix : tête, cou, bras, jambes, ongles, yeux, maillot, short, chaussures, cheveux) sont fondues en un seul
  corps à la lecture du modèle, et une seule matière les peint toutes, en reconnaissant la partie de chaque point (sa
  couleur découpée en zones, sa rugosité). Un joueur coûte un dessin au lieu d'un par partie, et un seul squelette à
  envoyer à la carte graphique. Son flocage (le dos et la poitrine) ne fait plus qu'un dessin lui aussi.
- **Un joueur allégé quand il est petit à l'écran** : à la lecture du modèle, la bibliothèque meshoptimizer (licence
  MIT) en tire une version allégée (alors 2 000 triangles au lieu de 14 000 ; aujourd'hui 3 500 au lieu de 37 000,
  pour moins d'un centimètre d'écart), qui partage ses points avec le corps complet. Elle sert dès qu'un joueur mesure
  moins de 150 pixels à l'écran (le plan large). Son ombre, portée par un double invisible que seule la lumière des
  ombres voit, se contente d'une version plus légère encore (1 400 triangles).
- **La finesse de l'image suit l'appareil** : elle baisse par marches de 10 % quand les images tardent (moins de 45 par
  seconde pendant une seconde), jusqu'à 60 % de la définition de l'écran, avant de couper le flou puis les ombres ;
  elle remonte de 5 % après cinq secondes de marge (plus de 55 images par seconde), jamais dans les quinze
  secondes qui suivent une baisse, et jamais plus haut qu'une finesse qui a déjà échoué. Une pause de l'affichage
  (onglet en arrière-plan) ne compte pas.
- **Le plan large se dessine directement.** Mesuré poste par poste en match (même Surface, image de 1008 × 653, en
  ôtant chaque poste tour à tour) : sur une image de 28 ms, le halo des projecteurs en coûtait près de 6 (treize passes
  de flou sur toute l'image), le lissage des contours sur l'image intermédiaire plus de 5, les ombres 4 ; les objets du
  décor eux-mêmes, presque rien. Le halo est donc devenu un éclat peint autour de chaque projecteur (un cœur vif, puis
  une lueur large), qui se mêle à l'image sans jamais dépasser le blanc : beaucoup sur le sombre, peu sur un ciel de
  brouillard. Sans halo à calculer, le plan large n'a plus besoin de la chaîne de post-traitement : il se dessine
  directement à l'écran, et cette chaîne ne sert plus qu'aux plans serrés, pour leur flou d'arrière-plan. L'image
  complète passe d'environ 28,7 ms à 18,5 à 22,8 ms selon l'instant, soit un quart à un tiers de temps en moins, pour
  une image très proche. Essayés et écartés, parce qu'ils ne gagnaient presque rien : un lissage à deux échantillons au
  lieu de quatre (1 ms), un halo calculé sur une image deux fois plus petite (1 ms), des ombres plus simples ou moins
  fines (1 ms), une image intermédiaire plus légère (aucun gain), et ôter le lissage de la toile elle-même (aucun gain).
- **Ce que valent ces temps.** Toutes les mesures ci-dessus attendent la carte graphique après chaque image (on lit un
  point de l'image, ce qui la force à finir) : c'est juste pour comparer deux versions, mais cela ajoute environ 7 ms à
  chaque image. Dessinées à la suite, en n'attendant la carte qu'à la fin, les images du plan large coûtent environ
  11 ms chacune sur la même Surface (image de 1008 × 653, machine reposée), soit de quoi tenir 60 images par seconde. À
  ce rythme, c'est la carte qui limite, pas le calcul : celui-ci prend 7 ms par image (presque tout dans le moteur de
  dessin ; le match lui-même, 0,13 ms), et le réduire ne change rien. Essayé : donner aux 22 joueurs une seule matière
  au lieu d'une chacun gagne 1,5 ms de calcul, et pas une fraction de milliseconde sur l'image. Le flou d'arrière-plan
  des plans serrés, lui, coûte moins de 1 ms : un plan serré ne pèse pas plus qu'un plan large. (Sur le téléphone de
  l'essai, ce n'était pas vrai : le flou y coûtait 5 à 6 ms de préparation par image, parce qu'il redessinait toute la
  scène pour en mesurer les distances. Il lit désormais la profondeur que l'image vient d'écrire : voir « Le test de
  l'image ».)
  Compté à l'écran, enfin (plan large, image de 1008 × 653 à pleine finesse, fenêtre au premier plan) : 60 images par
  seconde tenues, une image sur cent seulement dépassant 20 ms (12 sur 1 102, puis 8 sur 588), et la finesse n'a jamais
  eu à baisser. Les plans serrés et le plein jeu n'ont pas pu être comptés ainsi : l'aperçu repassait au ralenti.
- **Un compteur d'images dans le jeu.** En ajoutant « ?ips » à la fin de l'adresse du jeu, la vue 3D affiche en bas à
  gauche du terrain, deux fois par seconde : les images par seconde, la part d'images lentes (plus de 20 ms), la finesse
  tenue et la définition de l'image, et ce que le jeu a coupé pour tenir le rythme (« sans flou », « sans ombres ») ; il
  signale aussi les plans serrés. De quoi juger la fluidité en plein jeu, sur n'importe quel appareil, sans outil.
- **Le test de l'image** (bouton « Tester l'image », sous le compteur) : pendant vingt-cinq secondes environ, la même
  scène est dessinée avec neuf réglages, deux secondes mesurées chacun (tout ; sans le stade ; sans les joueurs ; sans
  les ombres ; finesse à 60 % ; puis un plan serré imposé derrière le ballon, comme pour un coup franc, sans flou puis
  avec les trois versions du flou d'arrière-plan), et le terrain affiche pour chacun les images par seconde, la part
  d'images lentes et le temps de préparation du dessin par le processeur, ainsi que la taille du terrain et la densité
  de l'écran. Pour comparer deux versions sur un téléphone, une scène figée sert de banc d'essai :
  « ?capture=match.terrain.grand&ips » (un grand stade avant le coup d'envoi ; toucher « 3D large », puis « Tester
  l'image »). Pour essayer un autre stade, « &stade=graine,places,vip,loges,chantier » remplace celui de la scène
  (par exemple « &stade=7,9000,2,1,loges » : la graine 7, 9 000 places, VIP au niveau 2, loges au niveau 1, des loges
  en chantier ; le chantier vaut « stade », « vip » ou « loges », et ce qui manque reste celui du match). Un sixième
  terme impose une forme de toit, pour comparer sur un même stade : « &stade=3,30000,0,0,,haubans » (« poutre »,
  « treillis », « haubans » ou « courbe » ; pas de courbe sous 6 000 places). Ce qui fait
  gagner le plus d'images sur un téléphone donné dit ce qu'il faut alléger en premier. L'allègement automatique est
  suspendu pendant le test et repart de zéro après. Sur un ordinateur de bureau, tout tient 60 images par seconde (3 à
  6 ms de dessin). Chaque réglage commence par une demi-seconde de mise en route qui ne compte pas, et la mesure attend
  que les programmes de dessin soient compilés : couper les ombres oblige three.js à les recompiler tous (jusqu'à une
  seconde sur un téléphone), et cette image comptait avant dans la mesure — « sans les ombres » sortait alors plus lent
  que « tout ». Ce test a montré, sur le téléphone de l'essai, que le flou des plans serrés coûtait 5 à 6 ms de
  préparation par image (plan serré avec le joueur du jeu : 43 images par seconde sans flou, 32 avec) : le filtre de
  three.js redessinait toute la scène une seconde fois pour en mesurer les distances. Le jeu a maintenant son propre
  filtre (`src/ui/focusPass.ts`), qui lit la profondeur que l'image vient d'écrire (une texture de profondeur jointe à
  l'image intermédiaire) : sur l'ordinateur, le flou est passé de 7,6 ms à 1,8 ms de préparation, pour une image
  presque identique (la foule est un rien plus floue : les trous entre ses silhouettes ne comptent plus comme de la
  profondeur, pas plus que ceux des filets). La pluie, la neige et la traînée du ballon n'écrivent pas leur profondeur,
  pour ne pas compter dans la mesure. Le téléphone a ensuite montré que la carte graphique limitait encore (49 images
  par seconde avec flou, pour moins de 10 ms de préparation) : le filtre lisait l'image 41 fois par point. Il laisse
  maintenant tels quels les points déjà nets (un flou de moins d'un demi-pixel) et lit 19 fois les autres ; mesuré seul,
  en attendant la carte graphique de l'ordinateur (1600 × 1000 points, une pelouse, une tribune et des joueurs) : environ
  2,5 ms par image contre 6 à 8 ms, pour une image à l'œil identique (écart moyen 0,5 sur 255). Sur le téléphone, deux
  tests successifs se sont contredits (31 puis 37 images par seconde avec flou, quand le précédent filtre en donnait 49
  puis 29) : la chauffe pèse plus que l'écart entre filtres. Le test essaie donc les trois versions l'une après l'autre,
  dans les mêmes conditions : « Plan serré avec flou » (celle du jeu), « Flou sans tri » (19 lectures partout, sans
  l'embranchement qui saute les points nets, qui peut coûter sur certaines cartes de téléphone) et « Flou d'origine »
  (les 41 lectures de three.js). Les trois dessinent la même image (écart moyen inférieur à 0,1 sur 255).
  Pour l'essayer sur un téléphone du même réseau Wi-Fi : la configuration `coach-express-telephone` de
  `.claude/launch.json` sert la version construite (`npm run build`) sur le port 4174, visible depuis le réseau local
  (adresse de l'ordinateur, par exemple `http://192.168.1.11:4174/?ips` ; la box peut la changer, à relire dans les
  réglages Wi-Fi de l'ordinateur) ; ou, une fois publié, le jeu en ligne avec `?ips` à la fin de l'adresse.
- **Le calcul du match entre deux images** : une minute du noyau se calcule par tranches de 5 ms (au lieu de 12), et
  l'écran du match (score, statistiques, fil) ne se met à jour qu'une fois la minute finie : entre deux tranches, seul
  le terrain se redessine.

**Le ballon exact.** Le noyau garde les joueurs dix fois par seconde, mais le ballon à chacun de ses pas (cinquante fois
par seconde, `ballAt` dans `src/core/spatialMatch.ts`) : le terrain le montre là où le noyau l'a vu, au lieu d'une
courbe arrondie tracée entre deux images. Mesuré sur un match entier (2 300 frappes), la courbe d'avant montrait le
ballon à 32 cm de sa vraie place à l'instant de la frappe (95 cm une fois sur dix, jusqu'à 1,7 m) : il partait avant le
pied, ou après. Il part maintenant au contact, à 20 ms près, et le ralenti d'un but rejoue ce même ballon. Le fichier
d'un match exporté le garde 25 fois par seconde (champ `ball`). En vol, le ballon ne roule plus dans le vide : il tourne
à l'envers de sa course, moins vite (l'effet rétro d'un ballon frappé sous lui), et passe de l'un à l'autre à chaque
rebond. Au-delà de 18 m/s (une frappe, un long ballon), un voile clair étiré le suit, comme sur une image de télévision.

**La qualité de l'image** (`src/ui/Pitch3D.tsx`) :
- **Les lignes à la craie** ne sont plus peintes dans l'image de la pelouse (16 points par mètre, floues de près) : ce
  sont de vraies bandes de 15 cm posées sur l'herbe (`chalkLines`), nettes à toutes les distances et qui reçoivent les
  ombres, jusqu'aux arcs des corners.
- **Le reflet de la tonte** : les brins d'une bande sont couchés dans un sens, ceux de la suivante dans l'autre ; une
  bande paraît plus claire vue dans le sens où elle est couchée, plus sombre à contresens, et les bandes s'inversent quand
  la caméra passe d'un but à l'autre.
- **Les ombres suivent le plan** : la lumière qui les porte ne couvre que la part du terrain que la caméra voit (plus une
  marge de 6 m), et ses 2048 points y sont d'autant plus serrés : nettes dans un plan serré, comme avant dans le plan
  large. Ses bords et sa taille sont calés sur une grille, pour qu'elles ne scintillent pas quand la caméra bouge.
- **Le reflet du stade** : une petite scène de lumière (ciel de nuit, quatre rampes de projecteurs, pelouse) donne une
  image de reflets au ballon, aux poteaux et aux tubes des buts, et aux tenues et à la peau des joueurs. La pelouse et
  les tribunes, qui couvrent presque toute l'image, ne la reçoivent pas : ce calcul y coûtait 4 ms par image.
- **Le ballon** : une image quatre fois plus fine (512 × 256 points), des coutures en creux (une carte de relief tirée
  des mêmes panneaux) et un vernis brillant.
- **Les filets** : un vrai maillage (seules les cordes se dessinent, leurs bords lissés par l'anticrénelage) au lieu d'un
  voile transparent à moitié, une maille plus fine avec ses nœuds, et ils portent leur ombre sur la pelouse ; un filet
  qui tremble après un but s'éclaire sous les projecteurs.
Mesuré sur la même image, avec et sans ces changements : aucun écart au-delà du bruit de mesure.

**Les gestes qui se suivent.** Un geste capté (une frappe, une tête, un tacle, une fête) qui en remplace un autre ne
coupe plus net celui d'avant : l'ancien s'efface en 0,2 s en continuant son mouvement, pendant que le nouveau monte
(`src/ui/playerModel.ts`). Chaque geste a deux exemplaires, sur les mêmes pistes : un même geste qui recommence (deux
passes de suite) se fond dans le précédent au lieu de sauter à son début. Sur un match entier, 18 gestes sur 2 372
(0,8 %) commencent avant que le précédent du même joueur soit fini : ce sont eux qui sautaient.

Sur téléphone, les écrans s'empilent et la page défile ; les onglets sont dans une barre fixe en bas de l'écran.

## Organisation

- `docs/` — ce qui était trop long pour ce fichier : `noyau-spatial.md` (le moteur spatial et le journal de ses
  réglages) et `contenu-du-jeu.md` (tout ce que le jeu sait faire, règle par règle).
- `src/core/` — les règles du jeu, sans navigateur ni sauvegarde : hasard reproductible (`rng.ts`),
  création du monde (`world.ts`), calendrier (`schedule.ts`), moteur de match (`match.ts`), saison (`game.ts`).
- `src/core/league.ts` — la lecture de la partie, sans rien y changer : effectifs, compositions valables, calendriers,
  classements, forme, buteurs, bilan de la saison, prochain match du joueur.
- `src/core/values.ts` — les valeurs de base de l'économie : l'argent affiché, la valeur et le salaire d'un joueur,
  l'échelle des montants selon la division, la difficulté, la billetterie et les primes.
- `src/core/util.ts` — les petites aides, écrites une seule fois : bornes, jauges, arrondis, pluriels, nom d'un joueur.
- **Les dépendances du cœur**, de la base vers le haut : les règles de base (`rng`, `types`, `util`, `countries`,
  `ratings`, `world`, `league`, `values`, `cup`, `euro`, `match`…) ne dépendent pas des modules qui font vivre la
  partie ; `game.ts` les orchestre tous et personne ne l'importe dans le cœur. Seul le cœur économique forme encore une
  boucle d'imports (`economy`, `finances`, `contracts`, `mercato`, `transfers`, `staff`, `scout`, `sponsors`, `rivals`,
  `owner`, `perks`, `progress`, `development`, `objectives`, `coach`) : ses modules s'appellent réellement les uns les
  autres (un transfert touche aux contrats, à la caisse, au journal du marché…). S'y ajoutent deux paires
  (`hooks`/`milestones`, et `kicks`/`rules` dans le noyau spatial).
- `src/core/moments.ts` — les décisions en plein match (causerie, coup franc, fin de match).
- `src/core/economy.ts` — la caisse, les bâtiments, le marché, les jeunes, les offres, et l'économie de chaque journée
  et de chaque saison (la valeur des joueurs et les autres valeurs de base sont dans `values.ts`).
- `src/core/cup.ts` — la Coupe : tirage au sort, tours, vainqueur.
- `src/core/countries.ts` — les quatre pays : leurs noms, leurs numéros de division, le changement de pays.
- `src/core/editor.ts` — l'éditeur : renommer les joueurs et les divisions, le bac à sable et la marque « monde modifié ».
- `src/core/worldFile.ts` — les fichiers monde : exporter le monde d'une partie, le relire et le vérifier, en refaire un monde neuf.
- `src/core/euro.ts` — la Coupe d'Europe : les cinq premiers de chaque Division 1 étrangère (15 clubs inventés pour une
  partie d'avant les autres pays).
- `src/core/objectives.ts` — les objectifs de la direction pour chaque saison.
- `src/core/period.ts` — le rythme de la saison : six périodes de trois journées, chacune avec son thème et trois défis
  (la carte est dans `src/ui/period.tsx`).
- `src/core/contracts.ts` — les contrats : durée, demandes de salaire, prolongations, départs libres.
- `src/core/mercato.ts` — le marché vivant : transferts entre clubs, joueurs libres, journal.
- `src/core/development.ts` — le plan de progression : axe de travail, reconversion de poste.
- `src/core/inbox.ts` — la boîte de réception : tous les messages du club passent par `tell()`.
- `src/core/orders.ts` — les consignes d'équipe, leurs effets et les conseils face à l'adversaire.
- `src/core/board.ts` et `src/core/morale.ts` — la confiance de la direction et le moral des joueurs.
- `src/core/stadium.ts` — les chantiers du stade, les places VIP et les loges, l'emprunt.
- `src/core/transfers.ts` — périodes de mercato, prêts et achats en plusieurs fois.
- `src/core/swaps.ts` — échanges de joueurs (le pourcentage à la revente est dans `mercato.ts`).
- `src/core/rivals.ts` — salaires, recettes et contrats des clubs de l'ordinateur.
- `src/core/identity.ts` — l'identité du club du joueur : nom, abréviation, couleurs, motif du blason.
- `src/core/proposals.ts` — proposer un joueur à un club, à son prix (acceptation, négociation ou refus).
- `src/core/haggle.ts` — la négociation commune : offres reçues, achats, échanges.
- `src/core/stats.ts` — buts attendus et statistiques des joueurs et de l'équipe.
- `src/core/perks.ts` — les primes de contrat et les clauses libératoires.
- `src/core/coach.ts` — la réputation de l'entraîneur et l'équipe nationale.
- `src/core/scout.ts` — les scouts : les 13 pays, les missions (une par scout), les rapports.
- `src/core/seasonCard.ts` — ce que dit la carte de fin de saison à partager (le dessin : `src/ui/seasonCard.tsx`).
- `src/core/unlocks.ts` — le dévoilement du club pendant la première saison.
- `src/ui/demoMatch.ts`, `src/ui/StartBackdrop.tsx` — le match de démonstration de l'accueil et son affichage en fond.
- `src/ui/highlights.ts` — le choix des temps forts du résumé d'un match.
- `src/core/progress.ts` — la jauge de progression des joueurs du club.
- `src/core/training.ts` — le programme de la semaine : les séances, leur charge, la spécialisation des notes détaillées et la préparation du prochain match (l'écran : `src/ui/training.tsx`).
- `src/core/individual.ts` — l'entraînement individuel : les séances particulières (un joueur, un exercice, sa jauge et sa fraîcheur), l'entraîneur particulier, et les séances des clubs de l'ordinateur (l'écran : `src/ui/individual.tsx`, dans Équipe › Entraînement).
- `src/core/camp.ts` — le stage de présaison, joué séance par séance : les exercices, le compte rendu de chaque séance, l'adjoint qui finit, le bilan (l'écran : `src/ui/camp.tsx`).
- `src/core/fresh.ts` — la fraîcheur physique entre les matchs : ce qu'un match coûte, ce que le repos rend.
- `src/core/form.ts`, `src/ui/formMark.tsx` — la forme du moment, tirée des dernières notes, et sa flèche à l'écran.
- `src/core/character.ts` — le caractère des joueurs : les traits, leurs effets, la patience en tribune ; et ses notes cachées (régularité, grands matchs, robustesse), avec ce que le club en sait.
- `src/core/finances.ts` — droits télé, maillots des vedettes, budget de salaires de la direction.
- `src/core/looks.ts` — l'apparence de chaque joueur (teint, cheveux, barbe, visage, taille, carrure), tirée de son identifiant.
- `src/core/formations.ts` — les dix formations toutes faites et les formations libres : leurs rangées de postes précis, d'où viennent la ligne, le poste et la place sur le terrain de chacune de leurs onze places ; le terrain de l'entraîneur (cinq bandes, vingt et une places de champ), le joueur qu'on pose sur une place libre, les garde-fous, et la règle qui donne ses coefficients à une formation libre.
- `src/core/roles.ts`, `src/ui/roles.tsx` — les rôles : ceux de chaque poste, ce que chacun change dans le noyau, où ils se rangent dans la tactique, et la carte où on les choisit ; et les consignes individuelles de chaque joueur (tirer, dribbler, passes, presser), qu'on donne sur sa fiche (`src/ui/PlayerSheet.tsx`).
- `src/core/agents.ts` — les agents : qui ils sont (nom et profil, tirés de l'identifiant d'origine du joueur), leur commission.
- `src/core/press.ts`, `src/core/dressing.ts`, `src/ui/dressing.tsx` — la vie du club : les conférences de presse (quand, quelles questions, ce que font les réponses, le pari) ; le vestiaire (cadres, cohésion, réactions aux décisions) et sa page.
- `src/core/challenge.ts`, `src/core/origin.ts`, `src/ui/challenges.tsx` — défier un ami : l'équipe qui voyage, le lien (code, empreinte, compression), le match amical et l'historique ; les identifiants des joueurs invités ; l'onglet du Palmarès.
- `src/core/setPieces.ts` — les coups de pied arrêtés : les tireurs désignés (penalties, coups francs, corners), la combinaison sur corner, l'ancien tireur unique, le plan (combien montent, la défense des corners adverses, combien restent devant, les coups francs sur un côté) et les habitudes des clubs de l'ordinateur.
- `src/ui/setPiecesPage.tsx` — Équipe › Coups de pied arrêtés : les petits terrains, les choix et les tireurs.
- `src/core/abilities.ts` — les capacités spéciales : qui en a une (tirée de son identifiant, selon son poste précis), leurs niveaux (bronze, argent, or) et ce que chacune change dans les deux moteurs de match.
- `src/core/study.ts`, `src/ui/abilitiesPage.tsx`, `src/ui/abilityArt.tsx` — les capacités à entraîner : les places d'élève, le rythme d'apprentissage, les niveaux, et l'onglet Équipe › Capacités avec les pictogrammes et les médailles.
- `src/core/attributes.ts` — le joueur en détail : son poste précis (douze postes, parfois un second) et ses quinze notes
  détaillées (avec trois notes de gardien), tirés de son identifiant et de sa ligne, comme l'apparence. Les quatre notes
  du joueur sont celles de quatre familles ; chaque note détaillée s'en écarte selon son poste et lui-même, et la
  moyenne d'une famille reste sa note : l'économie, la progression et les matchs n'y voient aucune différence, et les
  anciennes sauvegardes n'ont rien à convertir. Un poste précis enregistré (`Player.spot`) l'emporte sur le tirage.
- `src/design.css`, `src/ui/ds.tsx`, `src/ui/dsBoard.tsx` — le système de design : ses jetons, ses briques, et leur planche.
- `src/ui/today.tsx` — l'accueil « Aujourd'hui » : le prochain match, les chiffres du club, et la liste des décisions qui attendent (affichée par la cloche).
- `src/ui/Inbox.tsx`, `src/ui/moment.tsx` — la cloche (« À décider », puis les messages du club) et les moments qui s'ouvrent en grand (récompense, histoire, réunion, conférence de presse).
- `src/ui/sections.tsx` — la carte du jeu : les pages de chaque section, d'où sortent les onglets (grand écran), les tuiles (téléphone) et les points du plan du club.
- `src/ui/clubMap.tsx` — le plan du club, sur son écran d'accueil : onze bâtiments dessinés, chacun une porte vers sa page.
- `src/ui/ordersArt.tsx`, `src/ui/choiceArt.tsx`, `src/ui/staffFace.tsx` — le dessin à la place du texte : les consignes d'équipe sur un terrain, les choix en image (pictogramme et effets en pastilles), le visage des membres du staff.
- `src/ui/gait.ts`, `src/ui/locomotion.ts`, `src/ui/dribble.ts`, `src/ui/rig.ts` — le mouvement des joueurs en 3D : le choix de l'allure, l'orientation du corps et ses appuis, la conduite de balle, et le joueur du terrain (avec le geste du gardien face à un tir et le duel à l'épaule).
- `src/ui/moveBench.ts`, `src/ui/paths.ts` — le banc d'essai des mouvements (les planches du mode capture) et ses trajets.
- `tools/allures.ts`, `tools/squelette.ts` — le nettoyage et le calcul des allures, sur le squelette du joueur hors du navigateur.
- `src/ui/portraits.ts`, `src/ui/portraitStudio.ts`, `src/ui/Portrait.tsx`, `src/ui/kit.ts` — les portraits (leur file d'attente et leur garde dans le navigateur), le studio 3D qui les dessine (chargé à part), leur composant, et les tenues (motif, gardien, brassard).
- `src/core/sponsors.ts` — les contrats de sponsoring : emplacements, offres, primes, négociation.
- `src/core/owner.ts` — le propriétaire du club, les offres de rachat et la valeur du club.
- `src/core/milestones.ts` — les prochaines étapes du club et les étapes franchies.
- `src/core/awards.ts` — les prix et les chiffres de la cérémonie de fin de saison.
- `src/core/staff.ts` — le staff : services, métiers, modèles, candidats du mercato, embauche, départ, stages de qualification.
- `src/core/jobs.ts` — les offres d'emploi de fin de saison et le changement de club.
- `src/core/effects.ts` — ce qu'un choix change, en chiffres (ce qui bouge, de combien, bon ou mauvais) : la presse, le
  président et la causerie donnent ainsi leurs effets, que l'écran montre en pastilles.
- `src/core/hooks.ts` — le rival, les supporters, les cartes de récompense, les petites histoires, les records et les trophées.
- `src/ui/` — les écrans React. `tips.tsx` contient les conseils du guide des premiers pas, `sfx.ts` fabrique les sons,
  `haptics.ts` fait vibrer le téléphone.
- Les écrans de la barre de navigation, un fichier chacun : `club.tsx` (Club, et le onze de départ sur un terrain),
  `equipe.tsx` (Équipe : effectif et composition), `marche.tsx` (Marché ; ses petites pièces communes dans
  `marcheCommun.tsx`), `staffScreen.tsx` (Staff : le staff en tuiles, les délégations ; le centre médical et le centre
  de formation viennent de `gestion.tsx`), `gestion.tsx` (Gestion, et les pages Entraînement, Centre médical et Centre
  de formation), `competitions.tsx` (Compétitions, qui réunit les pages de `classements.tsx` — et le classement d'une
  division que reprennent les autres écrans — et de `calendrier.tsx`), `hooksUi.tsx` (Palmarès), `partie.tsx` (le
  bouton Partie : Sauvegarde, Identité, Éditeur) ; et `finDeSaison.tsx` (le bilan de fin de saison).
- `src/core/cellule.ts` — la cellule de recrutement quand on lui confie le travail : le négociateur vend les joueurs
  « À vendre », le chef scout signe les pépites utiles ; les besoins de l'effectif ligne par ligne.
- Le terrain animé du match : `src/ui/pitchSim.ts` place les joueurs et le ballon et met en scène les occasions, sans rien
  dessiner ; `Pitch2D.tsx` le dessine vu du dessus, `Pitch3D.tsx` le filme en 3D (three.js) ; `Pitch.tsx` choisit la vue.
  `opening.ts` trace le survol du stade avant le coup d'envoi (le plan d'ouverture).
  Les deux vues partagent le même terrain : on change de vue en plein match sans que le jeu reparte de zéro.
  `replay.ts` rejoue ce terrain hors de l'écran pour fabriquer le fichier de match rejouable (voir plus bas).
- Les joueurs de la vue 3D : ce sont les huit joueurs MakeHuman (voir « Les joueurs MakeHuman »), qui suivent le
  contrat du joueur d'avant, décrit ici. `src/ui/playerModel.ts` charge le joueur d'avant `public/models/athlete.glb`
  (avec `?joueurs=athlete` : 3 Mo, 37 082 triangles, 17 os, sans mouvement à lui : tous viennent du fichier des
  mouvements) et le peint aux couleurs des équipes. Ce modèle est « Man Player » par RiverofCreative
  (https://sketchfab.com/3d-models/man-player-4c7133dbb06e4136891d59231372d818), sous licence CC BY 4.0
  (https://creativecommons.org/licenses/by/4.0/) : utilisation commerciale permise, à condition de citer l'auteur ; il
  est ici allégé et recolorisé. Son crédit figure dans le fichier lui-même et, quand il est dessiné, sur l'écran
  d'accueil et sous le terrain (`?joueurs=athlete`).
  - **La préparation** (`npm run joueur`, `tools/joueur.ts`) : le modèle brut (11,6 Mo, 102 os) perd ce qu'on ne voit
    jamais (dents, langue, cornée, cils) ; les textures de ses dix parties sont regroupées en deux images de
    2048 × 1024 (les couleurs, le relief) ; son squelette est réduit aux dix-sept os que le jeu anime. Les autres
    (doigts, visage, orteils, os de torsion) ne bougent jamais par rapport à l'os principal qui les porte : leurs points
    lui sont rattachés, et l'image reste la même à un millimètre près. C'est ce qui garde le jeu fluide : 22 joueurs et
    leurs ombres, dessinés seuls 40 fois d'affilée sur la même Surface, coûtaient 10 ms par image avec l'ancien
    footballeur, 16 ms avec les 102 os, et 12 ms avec dix-sept. Le modèle brut laissait aussi dans chaque joueur une
    cinquantaine de nœuds vides (des nœuds de compensation entre les os, sept nœuds empilés au-dessus du bassin), que le
    jeu replaçait à chaque image pour rien : la scène d'un match comptait 2 372 objets, contre 1 184 avec l'ancien
    footballeur. L'outil les retire et range le bassin et les maillages sous une racine unique : 1 162 objets.
  - **Ce que coûte le joueur en match** (mesuré sur la même Surface, même scène, image de 1242 × 805, en dessinant
    l'image complète plusieurs dizaines de fois d'affilée et en alternant les deux versions) : les 22 joueurs et leurs
    ombres pèsent environ 3,5 ms sur une image de 26 à 28 ms, contre 3 ms pour l'ancien footballeur ; l'image complète
    coûte 1,5 à 4 ms de plus qu'avec lui, selon l'état de la machine, dont les temps varient du simple au double d'une
    minute à l'autre. Le reste de l'image pesait alors six fois plus que les joueurs (voir « Le plan large se dessine
    directement », plus haut, pour ce qui en a été repris).
  - **L'habillage** : l'image du modèle ne donne plus que le modelé (les plis du maillot, les traits du visage, les
    mèches) ; sa clarté, rapportée à la clarté moyenne de la partie, éclaircit ou assombrit la couleur voulue. La peau,
    les cheveux et les chaussures prennent ainsi la couleur de chaque joueur, le maillot et le short celles du club. Le
    maillot porte ses motifs (rayures, cerceaux, mi-parti, écharpe, manches) selon la place de chaque point sur le
    corps au repos ; les chaussettes et leur revers sont peints sur les jambes, du haut de la chaussure jusque sous le
    genou ; un gardien a des manches longues et des gants, peints sur ses bras et ses mains. La peau cachée sous le
    short et sous les manches prend la couleur du tissu : elle ne le perce jamais, même dans un geste ample.
  - **Les cheveux** sont des mèches découpées dans leur image ; de loin, où l'image se brouille, on les découpe de moins
    en moins, pour qu'ils deviennent une chevelure pleine au lieu de se clairsemer.
  - **Chacun son allure** : le modèle n'a qu'un visage, mais chaque joueur en tire le sien, toujours le même d'un match
    à l'autre (tout se déduit de son numéro d'identité). Sa coupe : pleine pour un sur deux, courte pour un sur trois (les
    mèches se resserrent vers le crâne), le crâne rasé pour un sur six (les mèches y rentrent, et le cuir chevelu tire
    vers la couleur des cheveux). Sa barbe : celle de l'image, une barbe de trois jours, ou rasé de près (la barbe n'est
    que le sombre de l'image sous le nez : on y relève la clarté). Sa stature : de 1,71 m à 1,91 m (un gardien, au moins
    1,84 m), plus ou moins large d'épaules ; ses pas s'allongent avec sa taille. Le blanc des yeux est éclairci : sans la
    cornée du modèle d'origine, leur image était sombre.
  - Le modèle est ramené à 1,80 m à sa lecture, avant la stature de chacun.
- Les mouvements captés (Mixamo, Adobe) : vingt-trois gestes enregistrés sur de vrais acteurs, transposés sur le squelette
  du joueur (17 os, contre 65 pour Mixamo) : chaque membre pointe dans la même direction que dans le mouvement capté,
  le reste suit sa rotation depuis le repos, et chaque main suit le pli du poignet par rapport à l'avant-bras
  (`ui/retarget.ts`). Le repos, la marche et la course sont ceux de l'ancien footballeur (« Footballer » par vinish.dev,
  https://vinish.dev/free-3d-models/, CC BY 4.0, gardé dans `tools/assets/`), transposés de la même façon. `npm run
  mouvements` convertit le tout une fois pour toutes en un fichier de 602 Ko, qui mesure aussi l'instant du contact avec le
  ballon dans chaque frappe (le pied le plus rapide), dans la tête (la tête au plus haut) et dans un lancer (la main la
  plus rapide), ou le prend tel qu'il a été fixé à l'œil (`at` : le ballon sur la poitrine, le tour d'une feinte), et
  ne garde qu'une seconde avant et après ce contact. En match, ils se jouent
  par-dessus la foulée et prennent le pas sur les gestes faits à la main : la passe, le tir et la tête sont calés sur
  l'instant où le joueur touche le ballon, le penalty sur sa course d'élan ; le gardien plonge ou capte le ballon (voir plus bas ce qu'il fait désormais face à
  un tir) ; un blessé se tord au sol ; après un but, l'équipe qui marque fête et l'autre accuse le
  coup ; un joueur arrêté attend, debout, la tête haute, prêt à jouer, et le gardien sur ses appuis (l'enregistrement
  d'attente dure dix secondes et le joueur y regarde souvent ses pieds : l'outil n'en garde que le passage où il a la
  tête haute, rapproche ses bras du corps de dix degrés, et fait glisser les dernières images de chaque attente vers la
  première, pour que la boucle recommence sans à-coup). Dans un match joué par le noyau,
  le fautif tacle en glissant et le joueur fauché tombe puis se relève (le noyau note la victime de chaque faute), et un
  tacle réussi sur trois se fait en glissant ; la glissade est calée sur le moment où le bassin est le plus bas, la chute
  sur celui où il descend le plus vite. Lancé au-delà de 4,9 m/s, un joueur passe peu à peu au sprint, qui se mêle à la
  course sur la même foulée (voir « Le mouvement des joueurs en 3D »). Une touche se joue à deux mains, au-dessus
  de la tête ; un corner, un coup franc, un six mètres ou un penalty avec la course d'élan du penalty ; le gardien
  relance à la main dans sa surface, ou dégage au pied quand il frappe loin (le noyau signale désormais chaque
  dégagement, et le pont reconnaît la première frappe d'une remise en jeu). Ces gestes commencent 0,8 s avant le
  contact, le temps de l'élan. Après un but, chacun fête à sa façon : trois célébrations, réparties selon le joueur.
  Le ballon reçu a aussi son geste : à hauteur de poitrine, le joueur l'amortit de la poitrine ; au sol, un joueur
  presque arrêté le contrôle du pied (un joueur lancé le prend dans sa course) ; et le porteur qui garde le ballon face
  à son défenseur le passe une fois sur deux d'une feinte, un tour sur lui-même (le noyau signale désormais ce duel
  gagné, sans rien changer au match joué). Sur un match : environ 380 contrôles, une vingtaine de feintes et quelques
  amortis. Le corner a son propre geste (« Goalkeeper Placing Ball To Long Pass ») : le tireur pose le ballon au pied du
  poteau, se relève, recule, prend son élan et frappe un long ballon ; pour qu'il ait le temps de le faire, le noyau le
  laisse 4,9 s au ballon avant de le frapper (`CORNER_SETTLE`, dans `src/core/spatial/step.ts` ; un vrai corner se tire
  en 20 à 40 secondes), et le pont donne ce temps aux vues avec la frappe (`lead`), qui y calent le geste. Seule
  l'attente change, mais elle décale la suite de chaque match : mesuré sur 600 matchs de championnat, 2,56 buts par
  match contre 2,46 avec le corner frappé dès l'arrivée du tireur (un écart de l'ordre de la marge d'erreur, qui ne
  vient pas des corners : 0,33 but de la tête par match, contre 0,36), et les mêmes nuls (31 %). Le noyau signale aussi
  chaque arrêt du jeu (`dead`) : l'issue d'un tir dévié en corner est notée quand le ballon sort, et non quand le
  corner est frappé, quelques secondes plus tard.
  Sans le fichier (ou avec le mannequin de secours), les gestes restent faits à la main. Le crédit est sur l'écran
  d'accueil et sous le terrain.
- Le mouvement des joueurs en 3D : ce qui fait qu'un joueur a l'air de courir sur la pelouse, et non de glisser dessus.
  Aucun mouvement capté nouveau : tout vient des vingt-trois d'origine, nettoyés, et de mouvements calculés.
  - **Les appuis ne patinent plus** (`tools/allures.ts`, `tools/squelette.ts`) : `npm run mouvements` nettoie chaque
    allure. Tant qu'un pied porte le joueur, le point de sa semelle qui touche l'herbe (le talon quand la pointe est
    levée, l'avant-pied ensuite) y reste fixe : vu du corps, il recule à vitesse constante, celle du joueur. Les
    jambes sont reposées par le calcul (cuisse et tibia pliés pour mettre la cheville où il faut) ; l'appui est
    recentré sous le bassin, qui descend d'un rien quand la jambe est trop courte ; le pied en l'air ne rase plus
    l'herbe. Avant : le sprint capté couvrait 2,8 m par cycle et le jeu le faisait avancer de 4,3 m (le pied d'appui
    glissait de plusieurs dizaines de centimètres à chaque foulée), et le pied d'appui de la marche reculait de 0,9 à
    2,3 m/s au lieu d'une vitesse fixe. Après : moins d'un centimètre et demi de dérive sur tout un appui, pour les dix
    allures (c'est un test : `tools/allures.test.ts`).
  - **Quatre allures vers l'avant**, chacune avec sa vitesse naturelle et la distance de son cycle, rangées dans le
    fichier des mouvements : la marche (1,45 m/s, 1,57 m), le trot (3 m/s, 2,16 m : tiré de la course, la foulée
    raccourcie, le pied moins haut, le buste droit, les bras abaissés à la taille), la course (4,9 m/s, 3,27 m) et le
    sprint (7,4 m/s, 3,70 m : sa foulée allongée de ce que la jambe permet). Le choix (`src/ui/gait.ts`) : on marche
    jusqu'à 1,9 m/s, on trotte à partir de 2,5 (avant, de 1,9 à 3,6 m/s, un joueur faisait une marche étirée mêlée de
    course) ; entre deux allures voisines, les deux se mêlent, et la distance du cycle est toujours celle du mélange :
    c'est ce qui empêche le pied de patiner à toute vitesse. Les allures sont calées les unes sur les autres par le
    moment où le pied gauche passe sous la hanche (le sprint était décalé d'un dixième de cycle sur la course).
  - **Un joueur dessiné plus grand que nature** (une fois et demie en vue télé) garde la cadence d'un vrai joueur et
    fait des pas plus petits pour sa taille. Avant, ses jambes tournaient au ralenti, et l'allure était choisie sur sa
    vitesse divisée par sa taille : un sprint à 8 m/s se voyait comme une course à 5,3.
  - **Face au jeu** (`src/ui/locomotion.ts`) : à moins de 3,1 m/s et à moins de trente mètres du ballon (toujours,
    pour le gardien), un joueur ne se tourne plus vers sa course pour faire trois mètres. Selon l'angle entre sa course
    et le ballon, il avance (moins de 50°), fait des pas chassés (de 50° à 130°) ou recule (au-delà), le corps tourné
    vers le jeu, sans hésiter à la limite entre deux secteurs. Les pas chassés et le recul n'existaient dans aucun
    mouvement capté : l'outil les calcule à partir de la pose d'attente (les pieds se déplacent l'un après l'autre, les
    jambes suivent, le joueur penché sur ses appuis), et de celle du gardien pour ses déplacements sur sa ligne
    (`pas-g`, `pas-d`, `recul`, `garde-g`, `garde-d`, `garde-recul`). Au-delà, ou loin du jeu, il se tourne et court.
    Le porteur du ballon court où il l'emmène.
  - **Les demi-tours et les appuis** : le corps devance sa course (il se tourne vers là où sa vitesse sera dans deux
    dixièmes de seconde) et pivote comme un ressort amorti, jamais à plus de 8,5 radians par seconde. Dans un
    demi-tour en pleine course, il freine penché en arrière, ne pivote qu'une fois presque arrêté (en un quart de seconde à une seconde), puis
    repart penché en avant ; avant, il se retournait d'un coup. Il penche selon ce que font ses jambes : en avant
    quand il accélère, en arrière quand il freine, vers l'intérieur de ses virages (avant : selon sa seule vitesse).
    Après une coupe de la réalisation, chacun regarde déjà le ballon au lieu de pivoter vers lui.
  - **La conduite de balle** (`src/ui/dribble.ts`) : le match tient le ballon collé à 70 cm devant son porteur ; à
    l'écran, le porteur le pousse du pied qui avance et le retouche plus loin. En marchant : une touche à chaque pas,
    un pied après l'autre ; au trot et en course : une touche par foulée, de son bon pied (un joueur sur cinq est
    gaucher, d'après son numéro), le ballon à moins d'un mètre ; au-delà de 5,8 m/s : une foulée sur deux, le ballon
    poussé à plus de deux mètres. Le ballon roule du côté du pied qui le pousse. Les vues savent quand tombe la
    prochaine frappe : le ballon revient dans les pieds à temps pour chaque passe et chaque tir, et retrouve sa vraie
    place dès qu'il change de pieds. Rien ne change dans le match : ce n'est que l'endroit où l'on dessine le ballon.
  - **Le gardien** : le match note désormais ce qu'il fait face à chaque tir (il capte, il détourne, ou il plonge
    sans l'atteindre), et où le ballon lui arrive (de côté, en hauteur). La vue en tire son geste (`src/ui/rig.ts`) :
    il plonge du côté où passe le ballon (le plongeon de l'autre côté est fabriqué par l'outil en retournant le geste
    capté : plus de corps vu dans un miroir, le numéro reste à l'endroit), au moment où le ballon arrive (le geste est
    calé sur l'instant où il est à l'horizontale), à la bonne hauteur (au ras du sol, à mi-hauteur, vers la lucarne),
    et fait le pas de côté qu'il faut pour que ses mains aillent au ballon ; battu, il arrive trop court. Un ballon
    sur lui se prend debout, en sautant s'il est haut, penché s'il est bas. Il ne plonge plus pour un tir qui passe à
    plus de 4,5 m de lui (avant, il plongeait à chaque occasion, du côté où il marchait). Et le ballon qu'il tient
    dans sa surface est dans ses mains, de sa prise jusqu'à sa relance, au lieu d'être posé devant ses pieds.
  - **Les duels** : deux tacles sur trois se font debout, le pied en opposition (le geste de la passe, sans son
    ampleur) ; dans un duel de la tête, celui qui le perd saute lui aussi ; et deux adversaires qui courent côte à
    côte près du ballon s'appuient l'un sur l'autre, épaule contre épaule.
  - **Le banc d'essai** (`src/ui/moveBench.ts`) : neuf planches où un joueur est photographié à intervalles
    réguliers pendant qu'il marche, court, tourne, conduit le ballon, plonge ou lutte (`?capture=mouvement.allures`,
    `.appuis`, `.virages`, `.placements`, `.balle`, `.duels`, `.gestes`, `.gardien`, `.arrets`). Les joueurs y sont
    animés par le même code que ceux du match, nourris comme eux de dix positions par seconde reliées par une courbe.
    `npm run captures -- --seulement=mouvement` les refait et dit ce qui a changé.
  - **Les mouvements captés qui manquent** : le trot, le recul et les pas chassés sont calculés, donc plus sages que
    ceux d'un acteur. Si l'un de ces fichiers est déposé dans `mouvements-mixamo/` (un cycle qui boucle, sans
    personnage, 30 images par seconde), `npm run mouvements` le prend à la place du mouvement calculé, le nettoie
    comme les autres et mesure sa vitesse : `trot.fbx`, `recul.fbx`, `pas-gauche.fbx` (retourné pour la droite),
    `gardien-pas-gauche.fbx`, `gardien-recul.fbx`. L'essai a été fait avec un fichier de test, pas avec ces
    mouvements-là.
  - Ce que cela ne fait pas : il n'y a pas de geste propre au freinage ni au demi-tour (le corps penche et pivote,
    les jambes restent celles de la course) ; le tacle debout emprunte le geste de la passe ; le gardien qui se penche
    sur un ballon bas se penche d'un bloc ; le duel à l'épaule est un appui, pas une bousculade. Le tout a été jugé
    sur des planches d'images fixes et sur un match regardé image par image, pas sur une vidéo ni sur un téléphone.
- Le plein écran du match (bouton « Plein écran », en vue 3D) : le terrain couvre toute la fenêtre (et tout l'écran quand
  le navigateur le permet), filmé par une caméra de télévision basse et proche qui accompagne le ballon et serre le plan
  sur les occasions ; les joueurs y sont presque à leur taille réelle (×1,2 au lieu de ×1,5). Par-dessus, un bandeau de
  score comme à la télévision (clubs, score, minute), le nom du joueur qui a le ballon, le dernier temps fort, et les
  commandes utiles (pause, vitesse, quitter). On en sort tout seul pour une décision, la tactique ou la fin du match.
- Le stade vivant, en 3D (`ui/stands.ts`) : sa taille suit le nombre de places du club qui reçoit (le stade du joueur
  gagne des rangées à chaque agrandissement ; celui d'un club de l'ordinateur dépend de sa division et de son
  importance, à l'étranger comme en France). Sous 6 000 places, une tribune couverte, plus courte, des gradins bas
  derrière les buts et des projecteurs sur quatre pylônes ; jusqu'à 16 000, un étage couvert ; au-delà, deux étages.
  Chaque club a son stade, tiré de son nom et toujours le même : les sièges à ses couleurs, à sa seconde couleur ou d'un
  gris neutre ; un béton vert, gris, brique ou bleu ; un toit sombre, clair ou à ses couleurs ; un bandeau blanc ou à
  ses couleurs. Un stade moyen ferme ses coins par des virages, ou les laisse ouverts, avec alors des pylônes et
  parfois un kop, une tribune plus haute derrière le but de droite ; un petit stade sur deux a aussi son kop, couvert
  quand il approche des 6 000 places ; un grand stade peut avoir une tribune d'honneur, deux étages face à des
  tribunes d'un seul derrière les buts. Il porte un nom à la manière de son pays (« Stade municipal du Mans », « Estadio
  Valdemora », « Glenmorrow Park »), en lettres sur la poutre du toit de la tribune principale et dans le tunnel avant
  le match. Ce que le club a bâti se voit : les places VIP, un bloc au centre de la tribune principale aux sièges de
  l'autre couleur, plus large à chaque niveau ; les loges, une galerie vitrée éclairée entre deux étages (une tribune
  d'un étage en gagne un second), plus longue à chaque niveau ; pendant un chantier, la partie fermée est vide et
  bâchée (« AGRANDISSEMENT DU STADE », « TRAVAUX · NOUVELLES LOGES »), une grue derrière elle (hors du champ des
  caméras pour l'instant). Les clubs de l'ordinateur ont leurs VIP et leurs loges selon leur division et leur
  importance. Les places vides suivent l'affluence,
  par blocs, et les rangs du fond se vident d'abord. Les visiteurs ont
  leur tribune derrière le but de gauche, remplie selon le nombre de supporters venus. La foule se balance, se lève
  quand une occasion se dessine, et les supporters de l'équipe qui marque sautent pendant une dizaine de secondes.
  Au bord du terrain : les deux bancs de touche (celui de l'équipe à domicile à gauche, du côté où entrent les
  remplaçants), sept remplaçants assis à ses couleurs sous un abri transparent, l'entraîneur debout dans sa zone
  technique ; derrière chaque but, six photographes à genoux, l'objectif vers la surface. Le fichier de match garde le
  stade, pour le revoir tel quel.
  L'architecture du stade (`ui/stadiumMesh.ts`, la géométrie seule, testée à part ; `ui/stadium3d.ts`, sa construction
  dans la scène, avec ses matières, ses projecteurs et le ciel) : les gradins sont de vraies marches, un plat puis une
  contremarche par rangée, montant à 30°. Un escalier de béton coupe la foule en blocs tous les 15 m, de la même
  largeur dans les virages, du bord au fond. Sur les grandes tribunes, des vomitoires (les entrées des spectateurs)
  s'ouvrent à mi-hauteur, au-dessus d'un palier de béton entre deux murets. Sous un toit, les projecteurs sont serrés
  et leurs halos s'additionnent : chacun y est plus petit et plus faible que celui d'un pylône. Les spectateurs sont peints à cheval sur le plat et la contremarche, dans la part que la caméra voit de chacun : ils
  paraissent entiers d'en haut comme du bord du terrain. Le stade moyen et le grand ferment leurs coins par des
  virages qui prolongent exactement les tribunes, panneaux et ruban lumineux compris. Le petit stade garde quatre
  tribunes séparées, fermées sur les côtés par le profil de leurs marches. Les toits ont une charpente : une poutre
  de rive, des fermes tous les 9 m et les projecteurs dessous. Chaque club a sa forme de toit, tirée de son nom et la
  même sur toutes ses tribunes : la poutre seule ; un treillis, montants et diagonales en V et en Λ dressés sur la
  poutre, jusque dans les virages ; des haubans, un mât derrière la tribune tous les trente mètres environ, deux câbles vers le
  bord du toit, un vers son milieu et un hauban arrière ancré au sol ; ou un toit courbe, qui se relève vers le
  terrain comme une aile (jusqu'à 5 m sur un grand toit), virages compris, ses nervures suivant la courbe dessous et
  dessus. Un petit
  stade promis à un toit courbe garde une simple poutre jusqu'à ce qu'il grandisse : la forme reste au club, quelle
  que soit la taille de son stade. Mâts, câbles et treillis sont de l'acier de la poutre, fondus avec elle : aucune
  commande de dessin de plus (316 dans les quatre cas), au plus 5 000 triangles. Côté caméra, une tribune sans toit, pour ne pas cacher
  les bancs dans la vue large, et sous elle le tunnel des joueurs et son auvent aux couleurs du club. Au-dessus, un
  ciel de nuit plus clair à l'horizon, des étoiles et la silhouette d'une ville aux fenêtres éclairées, visibles par
  temps clair seulement. Toutes les pièces d'une même matière sont fondues en un seul objet : le grand stade
  demande moins de commandes de dessin que l'ancien (310 par image en vue large contre 326, pour 59 000 triangles
  contre 48 000 ; 316 avec trois niveaux de places VIP et de loges, et le nom du stade).
- Le plan d'ouverture, en 3D (`ui/opening.ts`, la trajectoire seule, testée à part) : à chaque match, en entrant sur le
  terrain, la caméra survole le stade pendant huit secondes avant le coup d'envoi. Elle part haut au-dessus du coin
  droit, derrière la tribune principale (et la grue de ses travaux), passe au-dessus du virage de droite (le kop, ou la
  tribune qu'on agrandit), puis descend se poser sans coupe à la place de la caméra choisie (télévision, vue large ou
  plein écran). Un tour de 144° au plus, à 45° par seconde au plus : plus large, il donnait le tournis. Un bandeau de
  télévision donne le nom du stade, ses places et son affluence. Un toucher sur le terrain, le bouton « Passer », le
  coup d'envoi, la pause tactique ou le test de l'image l'interrompent ; il ne se rejoue pas pendant le match, même
  après un passage par la 2D. Rien en 2D, ni si l'appareil demande de réduire les animations. Le survol avance à
  l'heure réelle, pas à celle du terrain : il se joue aussi dans les scènes figées du mode capture.
- La réalisation télé, en 3D (vue proche et plein écran) : certaines actions ont leur plan, avec une coupe franche d'un
  plan à l'autre. Un penalty ou un coup franc se filme derrière le ballon, dans l'axe du but ; un corner, du poteau de
  corner, le tireur au premier plan, jusqu'à ce que le ballon soit parti (dans un match joué par le noyau, seulement si
  l'extrait montre le ballon posé). Après un but, la caméra reste un instant sur les filets puis passe à un plan serré
  sur le buteur qui fête son but, qu'elle suit de près ; ses coéquipiers lèvent les bras. Dans ces plans serrés et au
  ralenti, l'arrière-plan devient flou, comme avec un téléobjectif (la mise au point suit le ballon ou le buteur ; les
  trous des filets, la pluie et les noms n'entrent pas dans la mesure des distances, et les noms restent nets). Ce flou
  est le premier effet retiré si l'appareil peine. Dans un match joué par le noyau, la trace du tir suit la vraie trajectoire.
- L'apparence des joueurs (`src/core/looks.ts`) : chaque joueur de chaque club a la sienne, tirée une fois pour toutes
  de son identifiant, la même sur le terrain en 3D et sur son portrait. Chaque caractéristique a son propre tirage
  (avant, la couleur des cheveux et la barbe découlaient du teint : il n'y avait que cinq têtes).
  - Cinq teints ; la couleur naturelle des cheveux selon le teint (noir, brun, châtain, blond, roux), 6 % de cheveux
    décolorés, et des cheveux qui grisonnent à un âge propre à chacun (entre 30 et 37 ans).
  - Six coiffures (pleine, courte, crâne rasé, en volume, en brosse, en crête), trois barbes (un jeune est plus souvent
    rasé de près), trois traits de visage (largeur, longueur, mâchoire), un bandeau pour 7 % des joueurs aux cheveux
    longs, des manches longues sous le maillot pour 12 %.
  - La taille suit le poste (gardiens de 1,83 à 1,98 m, défenseurs de 1,74 à 1,95 m, milieux de 1,66 à 1,90 m,
    attaquants de 1,68 à 1,94 m) et s'affiche sur la fiche ; la largeur d'épaules est de naissance, la musculature suit
    la note physique (un joueur qui la travaille s'étoffe).
  - En 3D (`src/ui/playerModel.ts`) : tout cela se règle dans le dessin du même modèle, sans fichier de plus : les
    traits du visage et la musculature déplacent les points du corps au repos, les coiffures étirent les cheveux autour
    du crâne, le bandeau et le brassard de capitaine (au bras gauche, d'une couleur qui se voit sur le maillot) sont
    peints. Un joueur remplacé garde sa tête en regagnant le banc (il en changeait).
  - Ce que cela ne fait pas : il n'y a toujours qu'un seul visage de base (mêmes yeux, même nez, même bouche) ; de vrais
    visages différents demandent d'autres modèles de tête.
- Les portraits (`src/ui/portraits.ts`, `src/ui/Portrait.tsx`) : le visage de chaque joueur, dessiné avec le modèle 3D
  du match et le maillot de son club, sur sa fiche, sur les cartes du marché, du scout, des joueurs libres et du centre de
  formation, et dans le tableau de l'effectif. Les portraits demandés sont dessinés ensemble, quand le navigateur est au
  repos, puis gardés dans le navigateur : à la visite suivante, ils s'affichent sans rien recharger. Le modèle 3D n'est
  chargé que s'il manque un portrait, jamais si l'appareil demande d'économiser ses données ; en attendant, ou sans 3D,
  le joueur a une silhouette à ses couleurs. La scène de capture « portraits » montre trois clubs entiers, et six joueurs
  en pied : c'est le contrôle de la variété.
- Les tenues en 3D : chaque club a son motif de maillot, tiré de ses deux couleurs (uni une fois sur trois, sinon rayures,
  cerceaux, mi-parti, écharpe, manches de l'autre couleur ou fines rayures) ; les chaussettes ont un revers ; le gardien
  porte des manches longues et des gants ; chacun a ses chaussures (noires, blanches ou de couleur vive). Le modèle n'a
  qu'une matière par partie de tenue : le rendu la découpe en zones de couleur selon la place de chaque point sur le
  corps au repos, sans toucher à ses textures. Dans le dos, le nom du joueur au-dessus de son numéro ; un petit numéro
  sur la poitrine.
- Les mouvements des joueurs en 3D : la foulée avance avec la distance parcourue, et non avec le temps (les cycles de
  marche et de course du modèle, mesurés sur son fichier, couvrent 1,52 m et 3,4 m), si bien que les pieds ne patinent
  plus ; la marche et la course restent calées sur le même pied quand elles se mélangent. Un joueur qui s'éloigne du
  ballon à petite allure recule sans le quitter des yeux ; il se penche en accélérant et dans ses virages ; sa tête suit
  le ballon. La frappe a un armé (la cuisse part en arrière, le genou plié) avant le fouetté, et les bras s'écartent
  pour l'équilibre.
- Le ballon : douze pentagones noirs et vingt hexagones blancs avec leurs coutures, peints d'après la géométrie d'un
  vrai ballon ; il roule selon son déplacement, et une ombre au sol dit s'il roule ou s'il vole, et à quelle hauteur.
- La pelouse de la vue 3D : les bandes de tonte et les lignes sont peintes, le grain, le relief et le reflet des brins
  viennent de la texture « Grass001 » d'ambientCG (https://ambientcg.com/view?id=Grass001, licence CC0, sans crédit
  obligatoire), dans `public/textures/` : couleur et relief en 1024 px, rugosité en 512 px, 770 Ko en tout. Elle est
  répétée tous les deux mètres pour les brins, et quatre fois plus grand pour les plaques visibles de loin ; sa couleur
  n'entre que comme un grain, rapporté à sa moyenne, pour garder la teinte des bandes, et s'efface sur les lignes.
- Les buts de la vue 3D (`src/ui/goalNet.ts`) : poteaux et barre, et l'armature du fond d'un vrai but (tubes du toit, montants,
  tubes du haut et du sol). Le toit et le fond du filet sont une toile de mailles reliées par des ressorts, avec un peu
  de mou, tenue par la barre, le tube du haut, le sol et les côtés. Le ballon qui entre la creuse là où il arrive (en
  largeur et en hauteur) : environ 75 cm au plus fort, puis elle retombe en une seconde sans rebondir. Le calcul
  (soixante pas par seconde) ne tourne que pendant les quelques secondes qui suivent un but ; au ralenti, le filet bouge
  au ralenti.
- Les panneaux LED du bord du terrain (`src/ui/ledBoards.ts`) : une image redessinée pendant le match (vingt fois par
  seconde au plus) et répétée tous les 40 mètres. Toutes les sept secondes, un autre message : les couleurs du club qui
  reçoit, deux sponsors qui entrent en glissant (des commerces inventés : boulangerie, garage, café des sports…), le nom
  du jeu balayé par un reflet, un bandeau qui défile (étiré pour se raccorder d'un panneau au suivant). Après un but,
  pendant douze secondes, ralenti compris : « BUT ! », le nom du buteur et le score, sur un fond qui clignote aux
  couleurs de l'équipe qui a marqué. Si le système demande moins d'animations, les messages changent sans défiler ni
  clignoter.
- En secours, si le footballeur ne se charge pas : `public/models/joueur.glb` (2,9 Mo, 67 os), peint sommet par sommet.
  Ce fichier est `Xbot.glb`, pris dans le dépôt de three.js (`examples/models/gltf`, version r187) ; le personnage et
  ses mouvements viennent de Mixamo (Adobe), dont les conditions permettent de l'utiliser gratuitement dans un jeu,
  mais pas de le redistribuer seul : à relire avant une mise en ligne publique.
- `src/store.ts` — l'état du jeu et sa sauvegarde dans le navigateur. `src/careers.ts` range les autres carrières.
- `tools/balance.ts` — l'outil d'équilibrage. Les réglages du moteur sont dans `TUNE` (`src/core/match.ts`).

## Ce que contient le jeu

Une carrière d'entraîneur dans 4 pays de 4 divisions : la composition et la tactique (formations toutes faites ou
libres, consignes, rôles, coups de pied arrêtés), le match joué sous tes yeux, l'entraînement et les capacités, le
marché et les contrats, le staff, le stade et les finances, la direction et le président, la présaison, les coupes,
les sélections, le palmarès.

La liste complète, règle par règle et avec ses chiffres, est dans [docs/contenu-du-jeu.md](docs/contenu-du-jeu.md).

## Pas encore fait

Rien de prévu pour l'instant.
