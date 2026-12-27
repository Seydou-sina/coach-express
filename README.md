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

Elle a été réenregistrée le 6 décembre 2026, avec les scores réalistes (voir « Le dixième tour » plus bas) : 2,68 buts
par match au lieu de 2,37.

`npm run reference` refait la mesure et sort en erreur si une mesure quitte sa tolérance. Les graines sont fixes : le
même moteur redonne exactement les mêmes chiffres. Un autre moteur se branche dans la table `ENGINES` de
`tools/reference.ts` et se mesure avec la variable `ENGINE`. Les tolérances sont un premier choix, à resserrer ou à
desserrer quand le nouveau moteur existera.

Conventions déjà fixées, communes au terrain, au fichier de match et au futur noyau : terrain de 105 × 68 m, x vers le
but de l'équipe à l'extérieur, y vers les bancs, z vers le haut ; le terrain avance par pas fixes de 20 ms (50 fois par
seconde) et le fichier garde une image sur cinq ; tout hasard passe par un tirage à graine.

## Noyau spatial (en chantier)

`src/core/spatial/` est le début d'un moteur qui calcule vraiment où sont les joueurs et le ballon. Il vit à côté du
moteur actuel et ne change rien au jeu tant qu'il ne tient pas la référence ci-dessus.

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
  directement, d'autant plus souvent qu'il est adroit (voir « Coups de pied arrêtés »). Le penalty : tout le monde hors de la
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

### Calibrage (étape 6, en cours)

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

### Le septième tour : le temps de jeu effectif (décembre 2026)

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

### Le huitième tour : les notes détaillées dans le match (décembre 2026)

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

### Le neuvième tour : les duels de styles (décembre 2026)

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

### Le dixième tour : des scores réalistes (décembre 2026)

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

### Le onzième tour : le rythme du jeu (décembre 2026)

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

### Le douzième tour : le terrain, et plus de pierre-feuille-ciseaux (décembre 2026)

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

### Le treizième tour : aucun choix gagnant d'office (décembre 2026)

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

### Le quatorzième tour : les formations libres (décembre 2026)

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

### Le match du joueur sur le noyau (le moteur par défaut)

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
    il est le meilleur. Sur le terrain, une flèche (« → MDC ») dit à quel poste un joueur serait mieux.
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
  davantage (voir « Le huitième tour »). Le moteur par temps forts, lui, ne connaît que le niveau du joueur à sa place.
- Feuille de match : 11 titulaires et 7 remplaçants au plus ; les autres joueurs sont en réserve.
- Navigation rangée par métier : Club · Équipe (Effectif, Composition, Tactique, Entraînement…) · Marché (Acheter, Libres,
  Vendre, Scout, Mercato, Offre reçue) · Staff (Le staff, Délégations, Centre médical, Centre de formation) · Gestion
  (Direction, Finances, Sponsors, Stade) · Compétitions (Classement, Calendrier, Coupe, Coupe d'Europe, Buteurs et notes,
  Statistiques) · Palmarès (Vitrine, Trophées, Records). Ce qui touche à la partie elle-même est derrière le bouton
  **Partie**, à côté des messages : Sauvegarde, Identité, Éditeur. L'écran Club résume le reste et renvoie à la bonne page.
  - Staff › Le staff : les quatre services en tuiles (qui occupe chaque poste, sa note en points, les postes libres) ; le
    service choisi en détail à côté (personnes, stages, candidats).
  - Staff › Délégations : l'adjoint, le négociateur et le chef scout côte à côte, leurs tâches en interrupteurs, et ce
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
  finesse remonte doucement (voir « Un rendu fluide » plus bas) ; « 3D large » montre tout le terrain du haut de la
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
  - Le dernier jour du mercato (`src/core/deadline.ts`, carte de l'écran du club) : avant la 4e et la 11e journée, la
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

## Pas encore fait

Rien de prévu pour l'instant.
