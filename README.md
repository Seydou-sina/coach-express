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
| `npm run build` | Vérifie les types et fabrique la version à mettre en ligne dans `dist/` |
| `npm run preview` | Sert la version construite (dans `dist/`) sur http://localhost:4173, avec l'installation et le hors-connexion |
| `npm run icons` | Redessine les icônes de l'application dans `public/` |
| `npm run career` | Fait jouer (en option : `DIFFICULTY=facile` ou `difficile`, `SEASONS=15`, `CAREERS=12`, `DETAIL=1` pour le détail des recettes, `RIVALS=1` pour la caisse des clubs rivaux ; `SIMPLE=1` sans joueurs libres, échanges ni pourcentage à la revente, `NO_FREE=1` ou `NO_SWAPS=1` pour mesurer chacun, `FREE_ORIGINS=1` pour l'origine des joueurs libres signés, `NO_QUICK_PCT=1` sans pourcentage sur les ventes immédiates, `NO_PROPOSE=1` sans propositions de vente) 6 carrières (12 au plus) de 10 saisons à un pilote automatique (depuis la Division 4) : division, caisse, salaires, niveau face aux rivaux, réputation, Coupe des nations (moins d’une minute) |
| `npm run save` | Résume la partie la plus récente du dossier `sauvegardes/` (club, classement, caisse, effectif, trophées) |

## Sauvegardes

La partie est enregistrée automatiquement dans le navigateur où l'on joue. L'onglet Gestion › Sauvegarde permet aussi
d'**exporter la sauvegarde** dans un fichier `.json`, et de **reprendre une sauvegarde** depuis un fichier
(aussi possible depuis l'écran d'accueil). Un fichier déposé dans `sauvegardes/` peut être lu avec `npm run save`.
Ces fichiers ne sont pas enregistrés dans git.

**Plusieurs carrières** : « Nouvelle carrière » (en-tête) range la carrière en cours dans « Mes carrières » au lieu de
l'effacer. On les reprend depuis l'écran d'accueil ou Gestion › Sauvegarde (8 carrières de côté au plus, chacune dans
son propre emplacement du navigateur ; reprendre une sauvegarde depuis un fichier range aussi la carrière en cours).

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

`npm run reference` refait la mesure et sort en erreur si une mesure quitte sa tolérance. Les graines sont fixes : le
même moteur redonne exactement les mêmes chiffres. Un autre moteur se branche dans la table `ENGINES` de
`tools/reference.ts` et se mesure avec la variable `ENGINE`. Les tolérances sont un premier choix, à resserrer ou à
desserrer quand le nouveau moteur existera.

Conventions déjà fixées, communes au terrain, au fichier de match et au futur noyau : terrain de 105 × 68 m, x vers le
but de l'équipe à l'extérieur, y vers les bancs, z vers le haut ; le terrain avance par pas fixes de 20 ms (50 fois par
seconde) et le fichier garde une image sur cinq ; tout hasard passe par un tirage à graine.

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
| `match` | Titre, météo, minutes jouées, prolongation, score, tirs au but, durée du fichier en secondes |
| `teams` | Domicile puis extérieur : nom, sigle, deux couleurs, joueurs de la feuille de match (identifiant, nom, poste) |
| `lineups` | Les compositions à chaque changement : instant, camp, formation, joueurs dans l'ordre de la formation (gardien d'abord) |
| `events` | Tous les événements du match : instant en secondes, minute, type, camp, importance (0 à 2), joueur, passeur, façon de jouer, buts attendus, texte |
| `scenes` | Les occasions jouées sur le terrain : début, frappe, issue et fin en secondes, camp, façon de jouer, issue, tireur |
| `frames` | Pour chaque image : instant, minute, ballon `[x, y, z]`, puis `home` et `away`, une position `[x, y]` par joueur dans l'ordre de la composition en cours (`null` pour un expulsé sorti du terrain) |

Une minute de match sans action dure 0,52 seconde ; une occasion dure de 2,4 à 3,4 secondes, plus 1,5 seconde de fête
après un but. Un match de 90 minutes tient en une minute et demie environ. `parseMatchFile` (`src/ui/replay.ts`) relit le fichier et
refuse une autre sorte de fichier ou une version inconnue.

**Revoir un match.** « Revoir le match », en fin de match, rejoue ce fichier à l'écran ; « Revoir un match exporté »
(écran d'accueil et Gestion › Sauvegarde) ouvre un fichier déjà téléchargé. La relecture se regarde en 2D, en 3D ou en
3D large, avec pause, ralenti (×¼, ×½), accéléré (×2), un curseur pour se déplacer dans le match, « Occasion
précédente / suivante », et la liste des temps forts : un clic sur l'un d'eux y saute. Tout ce qu'on voit vient du
fichier (`src/ui/replayPlayer.ts` remet le terrain dans l'état du fichier, `ReplayScreen.tsx` est l'écran) : rien n'est
recalculé, c'est le même chemin que suivrait un autre moteur de rendu.

## Installer le jeu (téléphone, ordinateur)

Une fois `dist/` mis en ligne sur un site en https (n'importe quel hébergement de fichiers statiques, même dans un
sous-dossier), le jeu s'installe comme une application : bouton « Installer le jeu » (Chrome, Edge, Android), ou
menu Partager › « Sur l'écran d'accueil » sur iPhone. Gestion › Sauvegarde explique la marche à suivre.
Une fois installé, il se lance et se joue sans connexion (`public/sw.js`). Sur iPhone, l'application installée a sa
propre sauvegarde : exporter la partie dans le navigateur, puis la reprendre dans l'application.

Sur téléphone, les écrans s'empilent et la page défile ; les onglets sont dans une barre fixe en bas de l'écran.

## Organisation

- `src/core/` — les règles du jeu, sans navigateur ni sauvegarde : hasard reproductible (`rng.ts`),
  création du monde (`world.ts`), calendrier (`schedule.ts`), moteur de match (`match.ts`), saison (`game.ts`).
- `src/core/moments.ts` — les décisions en plein match (causerie, coup franc, fin de match).
- `src/core/economy.ts` — la caisse, la valeur des joueurs, les bâtiments, le marché, les jeunes, les offres.
- `src/core/cup.ts` — la Coupe : tirage au sort, tours, vainqueur.
- `src/core/euro.ts` — la Coupe d'Europe et ses 15 clubs étrangers inventés.
- `src/core/objectives.ts` — les objectifs de la direction pour chaque saison.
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
- `src/core/scout.ts` — le scout : les 13 pays, les missions, les rapports.
- `src/core/jobs.ts` — les offres d'emploi de fin de saison et le changement de club.
- `src/core/hooks.ts` — le rival, les supporters, les cartes de récompense, les petites histoires, les records et les trophées.
- `src/ui/` — les écrans React. `tips.tsx` contient les conseils du guide des premiers pas, `sfx.ts` fabrique les sons,
  `haptics.ts` fait vibrer le téléphone.
- Le terrain animé du match : `src/ui/pitchSim.ts` place les joueurs et le ballon et met en scène les occasions, sans rien
  dessiner ; `Pitch2D.tsx` le dessine vu du dessus, `Pitch3D.tsx` le filme en 3D (three.js) ; `Pitch.tsx` choisit la vue.
  Les deux vues partagent le même terrain : on change de vue en plein match sans que le jeu reparte de zéro.
  `replay.ts` rejoue ce terrain hors de l'écran pour fabriquer le fichier de match rejouable (voir plus bas).
- Les joueurs de la vue 3D : `src/ui/playerModel.ts` charge le modèle animé `public/models/joueur.glb` (2,9 Mo, 28 000
  sommets, 67 os, mouvements immobile, marche et course captés sur de vraies personnes), le peint aux couleurs des
  équipes et y ajoute la frappe et les bras écartés. Ce fichier est `Xbot.glb`, pris dans le dépôt de three.js
  (`examples/models/gltf`, version r187) ; le personnage et ses mouvements viennent de Mixamo (Adobe), dont les
  conditions permettent de l'utiliser gratuitement dans un jeu, mais pas de le redistribuer seul : à relire avant une
  mise en ligne publique.
- `src/store.ts` — l'état du jeu et sa sauvegarde dans le navigateur. `src/careers.ts` range les autres carrières.
- `tools/balance.ts` — l'outil d'équilibrage. Les réglages du moteur sont dans `TUNE` (`src/core/match.ts`).

## Ce que contient le jeu

- 3 niveaux de difficulté, choisis au début de la carrière : facile (caisse 80 k€, recettes +20 %, adversaires −4 %),
  normal, difficile (caisse 35 k€, recettes −10 %, adversaires +4 %). Rappelés dans Gestion › Sauvegarde.
- 4 divisions de 10 clubs inventés, 18 joueurs par club au départ, 4 notes par joueur. Ton effectif peut monter à 30.
- Feuille de match : 11 titulaires et 7 remplaçants au plus ; les autres joueurs sont en réserve.
- Un sujet par page : Gestion (Finances, Stade, Entraînement, Centre médical, Centre de formation, Sauvegarde), Marché (Acheter, Libres,
  Vendre, Scout, Mercato, Offre reçue), Classements (Classement, Buteurs), Calendrier (Championnat, Coupe, Coupe d'Europe), Palmarès (Vitrine,
  Trophées, Records). L'écran Club résume le reste et renvoie à la bonne page.
- Ambiance stade : pelouse tondue en bandes sous les projecteurs, ligne médiane et rond central à la craie, en-tête en
  tableau d'affichage, titres et chiffres en police condensée (Barlow Condensed, livrée avec le jeu : elle marche sans
  connexion). Sur ordinateur, chaque colonne descend jusqu'en bas de l'écran : ton onze sur un terrain (écran Club),
  le onze probable de l'adversaire (Composition), les notes des joueurs à vendre (Marché), la forme des 5 derniers
  matchs (Classement), le classement à côté du calendrier, le parcours du club saison après saison (Palmarès).
- Tes couleurs partout : onglet actif, boutons principaux, liseré de l'en-tête et col des maillots sur le terrain
  prennent les couleurs choisies dans Gestion › Identité (éclaircies si besoin pour rester lisibles).
- Sur téléphone, les 7 onglets sont dans une barre fixe en bas de l'écran, avec un pictogramme chacun.
- Avant-match : la sortie du tunnel, les deux onze face à face (numéro, poste, niveau), l'affluence et l'enjeu ;
  « Entrer sur le terrain » laisse place au coup d'envoi. Places du stade selon son niveau (2 500 à 30 000).
- Stade : la foule remplit les tribunes selon l'humeur des supporters, sous les projecteurs ; places et affluence.
  Entraînement : le terrain des ateliers (Attaque, Défense, Physique, Mental, Collectif). Centre médical : les
  disponibles poste par poste. Scout : la carte des voyages (un clic choisit le pays).
- Composition : à la souris, on glisse un joueur sur un autre pour les échanger (au doigt, on touche l'un puis
  l'autre) ; un joueur hors de son poste est entouré de rouge.
- Petites animations (coupées si le système demande de réduire les animations) : la caisse défile jusqu'au nouveau
  montant, une étoile s'allume pour chaque joueur qui progresse, le dernier trophée descend dans la vitrine.
- Guide des premiers pas : une bulle de conseil explique chaque écran la première fois qu'on y vient (19 conseils ;
  ceux des bases seulement pendant la première saison). On peut les masquer ou les revoir dans Gestion › Sauvegarde.
- Boîte de réception (bouton Messages de l'en-tête, avec le nombre de messages non lus) : chaque message du club
  (transferts, blessures, contrats, primes, coupes, trophées) y est gardé, rangé par journée et filtrable par sujet.
- Identité du club (Gestion › Identité) : nom (3 à 24 caractères), abréviation (2 à 4), deux couleurs (palette ou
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
  Classements › Statistiques avec les chiffres de l'équipe sur la saison (buts et xG pour et contre, tirs, possession,
  avec ce que dit l'écart), ceux des joueurs (buts, passes décisives, tirs, xG, arrêts, note) et les meilleurs passeurs.
  Le rapport sur l'adversaire montre aussi sa forme et ses buteurs.
- Notes de match de 3 à 10 pour chaque joueur et homme du match (résultat, buts, passes, buts encaissés, arrêts,
  cartons) : affichées en fin de match, en moyenne de saison dans l'effectif et la fiche joueur, classées dans
  Classements › Buteurs et notes. Une excellente saison fait monter la demande de salaire, une saison ratée la baisse.
- Match minute par minute avec commentaires, pause à la mi-temps, vitesses ×1, ×2 et ×4.
- Trois vues du terrain, au choix pendant le match (boutons 2D, 3D, 3D large ; le choix est gardé d'un match à l'autre) :
  en 3D, un stade sous les projecteurs (tribunes à deux étages aux couleurs du club qui reçoit, ruban lumineux, toit,
  panneaux, buts et filets, pelouse tondue en damier et usée devant les buts), des joueurs aux proportions humaines,
  animés par des mouvements captés sur de vraies personnes (ils respirent à l'arrêt, marchent, courent), habillés aux
  couleurs de leur équipe (maillot, short, chaussettes, cheveux, couleur de peau, numéro dans le dos, manches longues et
  gants du gardien), qui frappent le ballon sur chaque passe (plus fort sur un long ballon) et sur chaque tir, sautent
  pour une tête en ouvrant les bras, plongent bras tendus au-dessus de la tête, fêtent un but bras en croix ou restent
  à terre ; tant que ce modèle n'est pas
  chargé (ou s'il ne peut pas l'être), un corps de secours dessiné par le code le remplace ; leurs ombres douces sur la
  pelouse, le halo des projecteurs, et une caméra de
  télévision qui suit le ballon et serre le plan sur les occasions. Si l'appareil peine (moins de 30 images par
  seconde), le rendu s'allège tout seul : d'abord le halo, puis les ombres et la définition ; « 3D large » montre tout le terrain du haut de la
  tribune (c'est aussi la vue utilisée si le système demande de réduire les animations). La 3D n'est téléchargée que si
  on la choisit ; si elle ne peut pas s'afficher (pas de carte graphique, ou hors connexion avant de l'avoir vue une
  fois), le match continue en 2D.
- Effets « 4D » (bouton « Couper les effets 4D » pendant le match ; le choix est gardé) : la météo du match, tirée à
  l'entrée des joueurs et annoncée dans le tunnel (ciel dégagé, pluie, brouillard ou neige, ces deux derniers plus
  fréquents autour de la trêve hivernale), se voit dans les trois vues ; en 3D, chaque but est rejoué au ralenti, filmé
  de derrière le but, de la préparation du tir jusqu'au ballon au fond des filets (bouton « Passer » ; le terrain garde
  l'action image par image pendant qu'elle se joue, c'est donc exactement celle qu'on vient de voir), puis le match
  reprend par l'engagement ; la caméra tremble sur un but et un peu sur un poteau ; le téléphone vibre sur un but, un poteau, une occasion ou un carton rouge (là où l'appareil sait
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
  rouge direct = 2. Les blessés et suspendus ne peuvent pas être alignés ; le kiné réduit blessures et absences.
- Sons fabriqués par le navigateur (sifflet, frappe, foule), avec un bouton pour les couper.
- 5 formations, 3 styles qui se battent comme pierre-feuille-ciseaux, 3 états d'esprit.
- Consignes d'équipe (Équipe › Consignes, et pendant le match) : pressing, hauteur de la défense, largeur, jeu court ou
  long, piège du hors-jeu. Chaque consigne a un prix et un contre (jeu long contre un pressing haut, jeu large contre un
  bloc bas, prudence face à des attaquants plus rapides). Capitaine (maîtrise, moins de cartons) et tireur désigné.
  Rapport sur le prochain adversaire avec les conseils de l'adjoint, à appliquer d'un clic. Les clubs de l'ordinateur
  ont des consignes qui suivent leur style.
- 5 changements par match ; les joueurs se fatiguent.
- Saison de 18 journées, 2 montées et 2 descentes, vieillissement des joueurs entre deux saisons.
- Progression après chaque match : les joueurs qui ont une marge gagnent des points, affichés dans le bilan de la journée.
- Plan de progression (Équipe › Progression) : un axe de travail par joueur (attaque, défense, physique ou mental :
  70 % de ses progrès y vont), et la reconversion à un autre poste en 2 à 10 journées selon l'âge, le centre
  d'entraînement et l'adjoint, avec le niveau qu'il aurait à chaque poste. Un gardien reste gardien.
- Une caisse : billetterie, sponsors, primes de résultat et de classement ; salaires et entretien.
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
  Acheteurs : les clubs du pays, les grands clubs étrangers (budget sans limite, mais seulement pour des joueurs à leur
  niveau ; créés à la première ouverture de la fenêtre) et 5 clubs du bout du monde (budget sans limite, toujours
  preneurs ; leur appétit va de 85 % à 135 % de la valeur, +10 % pour un joueur d'exception, et change d'un club et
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
  peut payer (un club très riche surpaie). Budgets de ta division dans Marché › Mercato.
- Salaires et contrats des clubs rivaux (`src/core/rivals.ts`) : chaque joueur a un contrat de 1 à 4 saisons et un
  salaire au prix du marché. Chaque club a une taille (0,75 à 1,3, qui suit peu à peu sa masse salariale) : ses recettes
  valent la masse salariale moyenne de sa division, selon sa taille et sa place (±8 %). En fin de saison : recettes et
  prime de classement, moins les salaires et 6 % de frais de fonctionnement. Un club dont la dette dépasse 10 % de ses
  salaires annuels doit vendre son meilleur joueur. En fin de contrat, il prolonge ses 14 meilleurs et ses jeunes
  prometteurs ; les autres (et 1 fois sur 3 un joueur bien meilleur que son équipe) partent libres, remplacés par un
  jeune un peu sous la moyenne du club. Les meilleurs joueurs libérés arrivent dans la boîte de réception. Les stars
  recrutées par les grands clubs en riposte sont payées par des investisseurs, salaire compris. Un joueur en dernière
  année vaut 20 % de moins.
- Marché de 6 joueurs renouvelé à chaque journée, offres des autres clubs, vente immédiate.
- 3 jeunes par saison, au potentiel d'abord estimé puis révélé après 5 matchs.
  Leur niveau suit la division, et pour un club bien au-dessus de sa division, son effectif : de 14 points sous ses
  16 meilleurs joueurs (centre de niveau 1) à 6 points sous (niveau 5) ; potentiel jusqu'à 6 points au-dessus de
  l'effectif (99 au plus).
- Travaux au stade (Gestion › Stade) : agrandir le stade, des places VIP (+6 % de recette par niveau) et des loges
  (+10 %), 3 niveaux chacune. Chaque chantier se paie au départ et dure de 2 à 6 journées, pendant lesquelles une partie
  du stade est fermée (75 % ouvert pour un agrandissement, 90 % pour des places). Un chantier à la fois.
- Banque (Gestion › Finances) : un emprunt jusqu'à 60 k€ × l'échelle de la division, remboursé à chaque journée sur
  une saison (+10 %) ou deux (+18 %), ou en avance (5 % de réduction). Il faut l'aval de la direction (confiance 30).
- 4 bâtiments à 5 niveaux : stade (recettes), centre d'entraînement (progression), centre de formation (jeunes),
  centre médical (moins de blessures, absences plus courtes, et jusqu'à 3 soins payants entre deux matchs :
  chaque soin retire un match d'absence à un blessé).
- Après chaque match, une carte de récompense à choisir parmi 3, tirées de 13 (argent, joueur en feu, soins express,
  prêt d'un club ami…), sans revoir les mêmes d'un match à l'autre.
- 12 petites histoires à 2 choix (la star veut partir, clash dans le vestiaire, retour précipité…), qui pèsent sur le
  match suivant, et la trêve hivernale après la 9e journée (3 choix).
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
- Humeur des supporters, de 0 à 100, qui fait varier la billetterie de −25 % à +25 %.
- Onglet Palmarès : vitrine des titres, 22 trophées à débloquer, records du club, meilleurs buteurs de l'histoire.
- Une Coupe à élimination directe entre les 40 clubs, intercalée entre les journées. En cas de nul en coupe (et en
  Coupe d'Europe) : 30 minutes de prolongation, avec un 6e changement et une décision (attaquer, tenir pour les tirs
  au but, ou remobiliser les jambes), puis les tirs au but. Environ la moitié des prolongations se décide avant.
- 4 postes de staff à 3 niveaux : adjoint (contrôle du jeu), recruteur (potentiel exact, prix en baisse), kiné (fatigue,
  blessures) et scout.
- Déléguer à l'adjoint (Gestion › Entraînement, ou la case à cocher dans Équipe) : la tactique match après match (le style
  qui contre l'adversaire, l'état d'esprit selon le rapport de force, les consignes conseillées ; la formation reste la
  tienne), la composition (meilleur onze et meilleur banc disponibles) et les changements pendant le match (joueurs épuisés).
  Il faut un adjoint ; chaque tâche se reprend en décochant.
- Recherche ciblée du scout : en plus du pays, du poste et de l'âge, tu lui donnes tes critères (qualité recherchée,
  niveau minimum, potentiel minimum, budget maximum). Il observe plus de joueurs et ne propose que ceux qui les
  remplissent tous, les plus forts sur la qualité demandée d'abord (frais de mission +30 %) ; trop exigeant, il revient
  avec le seul profil le plus proche. Il conseille aussi le pays qui convient le mieux à la recherche.
- Le scout (Marché › Scout) part en mission dans 13 pays : tu choisis le pays, le poste et l'âge (pépites, espoirs,
  confirmés). Il revient au bout de 2 à 4 journées avec 2 à 4 joueurs : des pépites à signer contre une prime, des
  joueurs à acheter. Plus il connaît le pays, meilleurs et moins chers sont les joueurs, et plus son avis sur leur
  potentiel est juste (sinon, gare aux fausses pépites). Chaque mission lui apprend le pays. Un joueur du rapport
  signe ailleurs au bout de 3 journées.
- Coupe d'Europe : les 2 premiers de Division 1 affrontent la saison suivante 15 grands clubs étrangers (4 tours, grosses primes).
- Direction (Gestion › Direction) : sa confiance (0 à 100) bouge à chaque match et avec le bilan de fin de saison
  (objectifs, titre, montée, descente). Ultimatum à la trêve sous 35 ; sous 25 après le bilan, l'entraîneur est remercié
  et repart dans un club en difficulté de la même division. Une demande par saison : budget de transferts ou
  agrandissement du stade, acceptée si la confiance est assez haute.
- Moral des joueurs (0 à 100) : victoires, temps de jeu et homme du match le font monter, la tribune pour un bon joueur
  le fait baisser. En match, il vaut jusqu'à +2 ou −3 points de niveau. Entretien individuel depuis la fiche joueur
  (toutes les 3 journées) ; promesse de temps de jeu lors d'une prolongation (−10 % sur la demande), à tenir.
- Objectifs de la direction : 3 ou 4 par saison (place visée, parcours en coupe, défi du club), chacun récompensé.
- Riposte des grands clubs : dès que tu es au niveau du meilleur rival de Division 1, les 3 meilleurs clubs recrutent
  des stars de ton niveau (3, 2 et 2), payées par de nouveaux investisseurs ; à la trêve, si tu mènes, les deux premiers
  recrutent encore. Tout le monde veut battre le champion : en championnat, l'adversaire joue à +4 % contre le champion
  en titre (+2 % par titre de plus d'affilée, jusqu'à +8 %) et +2 % contre le leader.
- La vente immédiate exige un club capable de payer : l'argent des transferts vient des caisses des clubs. Un club de l'ordinateur garde la moitié de sa caisse quand il t'achète un joueur, et au-delà de 2 ventes immédiates par mercato, chaque vente fait baisser de 20 % le prix des suivantes (sinon, en Division 1, revendre ses jeunes en série ruinait les rivaux et faisait exploser la caisse).

## Pas encore fait

Mise en ligne de la version installable.
