import type { DetailKey, Spot } from './attributes';
import type { Effect } from './effects';
import type { SessionKey } from './training';
import type { Camp } from './camp';
import type { SoloReport } from './individual';
import type { PlayerOrders, PlayRole } from './roles';
import type { SetPieces } from './setPieces';
import type { ChallengeRecord } from './challenge';
import type { Press, PressBet } from './press';
import type { Dressing } from './dressing';
import type { CountryId } from './countries';
import type { AbilityKey, Grade } from './abilities';

export type Pos = 'G' | 'D' | 'M' | 'A';
export type Style = 'possession' | 'contre' | 'pressing';
export type Mentality = 'defensif' | 'equilibre' | 'offensif';
/** Les dix formations toutes faites : celles des clubs de l'ordinateur, et les raccourcis de l'entraîneur. */
export type PresetId = '4-4-2' | '4-3-3' | '3-5-2' | '5-3-2' | '4-5-1' | '4-2-3-1' | '4-1-4-1' | '4-3-1-2' | '3-4-3' | '5-4-1';
/** Une formation composée à la main : « L: » puis le nombre de joueurs à chaque poste (voir formations.ts). */
export type FreeId = `L:${string}`;
export type FormationId = PresetId | FreeId;

/** Les consignes d'équipe (voir orders.ts). */
export interface Instructions {
  press: 'bas' | 'normal' | 'haut';
  line: 'basse' | 'normale' | 'haute';
  width: 'etroit' | 'normal' | 'large';
  passing: 'court' | 'mixte' | 'long';
  /** Piège du hors-jeu. */
  trap: boolean;
}

export interface Tactic {
  formation: FormationId;
  style: Style;
  mentality: Mentality;
  /** Consignes d'équipe ; absentes = celles qui vont avec le style. */
  orders?: Instructions;
  /** Capitaine choisi ; absent = le joueur au meilleur mental. */
  captain?: number;
  /**
   * Ancien réglage : un seul tireur pour les penaltys et les coups francs (absent = le meilleur). Il vaut encore tant que
   * `setPieces` ne désigne pas les siens (voir setPieces.ts, `takerOf`) ; choisir un tireur le remplace.
   */
  taker?: number;
  /** Les coups de pied arrêtés : tireurs désignés et combinaison sur corner (voir setPieces.ts). */
  setPieces?: SetPieces;
  /**
   * Les rôles demandés à chaque place, pour chaque formation (voir roles.ts) : onze rôles (ou null) dans l'ordre des
   * places. Absents : chacun joue comme le veut son poste.
   */
  roles?: Partial<Record<FormationId, (PlayRole | null)[]>>;
  /** Les consignes individuelles de chaque joueur (voir roles.ts), par identifiant. Absentes : comme d'habitude. */
  playerOrders?: Record<number, PlayerOrders>;
}

export interface Player {
  id: number;
  clubId: number;
  first: string;
  last: string;
  /** Pays d'origine, pour un joueur repéré à l'étranger par le scout. */
  nation?: string;
  /** Sélections en équipe nationale A (voir intl.ts). */
  caps?: number;
  /** Joueur du club : saisons de contrat restantes, celle en cours comprise (1 = dernière année). */
  contract?: number;
  /** Joueur du club : salaire par journée, fixé à la signature ou à la prolongation. */
  wage?: number;
  /** Négociation en cours : une offre refusée le vexe, et il faut attendre la journée suivante. */
  talks?: { season: number; round: number; snub: number };
  /** Joueur du club : la note travaillée en priorité à l'entraînement. */
  focus?: StatKey;
  /** Ce que les séances ont changé à ses notes détaillées, en points (voir training.ts) : de −6 à +6. */
  drill?: Partial<Record<DetailKey, number>>;
  /** Joueur du club : reconversion en cours vers un autre poste. */
  retrain?: { to: Pos; left: number; total: number };
  /**
   * Les capacités spéciales qu'il a apprises à l'entraînement, et leur niveau (1 bronze, 2 argent, 3 or ; voir
   * study.ts). Celle de naissance n'y est pas : elle est tirée de son identifiant (abilities.ts).
   */
  learned?: Partial<Record<AbilityKey, Grade>>;
  /**
   * Élève : la capacité qu'il travaille, ses points vers le niveau suivant, et le club où il la travaille (absent dans
   * une vieille sauvegarde : celui du joueur). Voir study.ts.
   */
  study?: { key: AbilityKey; pts: number; club?: number };
  /** Somme et nombre des notes de match de la saison (moyenne = rsum / rn). */
  rsum?: number;
  rn?: number;
  /** Fois homme du match cette saison. */
  motm?: number;
  /** Joueur du club : moral de 0 à 100 (absent = 60). */
  morale?: number;
  /** Joueur du club : dernier entretien individuel (saison × 100 + journée). */
  talked?: number;
  /** Joueur du club : promesse de temps de jeu (matchs à atteindre avant la fin de la saison indiquée). */
  promise?: { season: number; apps: number; from?: number };
  /**
   * Joueur du club : promesse d'une place de titulaire (voir promises.ts) : titulaire au moins `need` fois sur les
   * `games` prochains matchs de championnat ; `log` dit, match après match, s'il l'a été.
   */
  promiseXi?: { need: number; games: number; log: boolean[] };
  /** Joueur du club : la promesse qu'on ne lui a pas tenue (saison × 100 + journée) : il demande à partir. */
  betrayed?: number;
  /** Prêté par le club du joueur à un autre club, jusqu'à la fin de la saison. */
  loanOut?: { owner: number; season: number };
  /** Emprunté par le club du joueur : prix de l'option d'achat. */
  loanIn?: { season: number; option: number };
  /** Joueur du club marqué « À vendre » : le négociateur le vend, si on le lui confie (voir cellule.ts). */
  forSale?: boolean;
  /** Saison en cours : tirs, buts attendus (xG), passes décisives, arrêts (gardien). */
  shots?: number;
  xg?: number;
  assists?: number;
  saves?: number;
  /** Joueur du club : prime prévue au contrat (par but, par match sans but encaissé, par victoire), en k€. */
  bonus?: { kind: 'but' | 'cleansheet' | 'victoire'; amount: number };
  /** Joueur du club : clause libératoire. Un club qui la paie emmène le joueur, même contre ton avis. */
  clause?: number;
  /** Pourcentage à la revente : le club bénéficiaire touche cette part du prix quand le joueur est revendu. */
  sellOn?: { clubId: number; pct: number };
  /** Star recrutée par un grand club grâce à des investisseurs, qui paient aussi son salaire. */
  investor?: boolean;
  age: number;
  pos: Pos;
  /**
   * Son poste précis, s'il lui a été donné (sinon il est tiré de son identifiant et de sa ligne : voir attributes.ts).
   * Il ne compte que s'il est sur sa ligne `pos`.
   */
  spot?: Spot;
  /**
   * Ce que ton club sait de ses notes cachées (voir character.ts) : les matchs qu'il a joués sous tes ordres, dont les
   * grands matchs, et les notes qu'un rapport lui a déjà apprises (un bit par note).
   */
  seen?: number;
  seenBig?: number;
  told?: number;
  /**
   * L'identifiant dont sont tirés son poste précis et ses notes détaillées, s'il n'est pas le sien : une copie d'un joueur
   * (les équipes jumelles des outils de mesure) garde ainsi le relief de l'original.
   */
  detailSeed?: number;
  /** Les 4 notes, de 1 à 99 : les notes des quatre familles, dont ses notes détaillées s'écartent (attributes.ts). */
  att: number;
  def: number;
  phy: number;
  men: number;
  /** Niveau maximal qu'il peut atteindre à son poste. */
  pot: number;
  /** Statistiques de la saison en cours. */
  goals: number;
  apps: number;
  /**
   * Présent tant que le potentiel n'est pas connu avec précision : c'est l'erreur d'estimation des recruteurs.
   * Il disparaît quand le joueur a assez joué sous tes ordres.
   */
  hidden?: number;
  /** Matchs d'absence restants pour blessure. */
  out?: number;
  /** Matchs de suspension restants. */
  banned?: number;
  /** Cartons jaunes accumulés : au troisième, un match de suspension. */
  yellows?: number;
  /** Nombre de matchs pendant lesquels le joueur est « en feu » (niveau +4). */
  fire?: number;
  /** Joueur du club : sa jauge de progression, de 0 à 100 (pleine, il gagne un point), et ce qu'elle doit aux préparateurs. */
  prog?: number;
  progCoach?: number;
  /** Joueur du club : matchs joués d'affilée (un jeune qui enchaîne progresse plus vite). */
  streak?: number;
  /** Fraîcheur physique, de 0 à 100 (absente : 100). Un match l'entame, le repos la rend : voir fresh.ts. */
  fresh?: number;
  /** La forme du moment (voir form.ts) : l'écart de note avec son équipe, et la note, des 5 derniers matchs joués, du plus récent au plus ancien. */
  form?: number[];
  recent?: number[];
  /** Joueur du club : matchs de championnat d'affilée en tribune alors qu'il est l'un des meilleurs (voir character.ts). */
  benched?: number;
  /** Il réclame du temps de jeu ; puis il demande son transfert. */
  wantsTime?: boolean;
  wantsOut?: boolean;
}

/** Une carte de récompense proposée après un match. Tout ce qu'elle donne est déjà tiré au sort. */
export interface Reward {
  kind: 'cash' | 'fire' | 'camp' | 'fans' | 'scout' | 'discount' | 'drill' | 'heal' | 'video' | 'amnesty' | 'youthfind' | 'loan' | 'mental';
  title: string;
  text: string;
  amount?: number;
  playerIds?: number[];
  stat?: StatKey;
  /** Joueur prêté, déjà créé pour que la carte annonce son niveau exact. */
  player?: Player;
}

/**
 * Une réponse à une histoire : son nom, ce qu'elle change dit en une phrase, et les mêmes effets en chiffres (voir
 * effects.ts) avec ce que les chiffres ne disent pas (jusqu'à quand, à quel risque). Une vieille partie n'a que la phrase.
 */
export interface StoryChoice {
  label: string;
  detail: string;
  effects?: Effect[];
  note?: string;
}

/** Une petite histoire de la vie du club, avec deux réponses possibles. */
export interface Story {
  id:
    | 'star' | 'press' | 'friendly' | 'bonus' | 'patron' | 'tv' | 'charity' | 'dressing'
    | 'agent' | 'provoc' | 'rush' | 'rumor' | 'winter' | 'takeover' | 'ambition' | 'client';
  title: string;
  text: string;
  a: StoryChoice;
  b: StoryChoice;
  /** Troisième réponse, pour les grandes décisions (un ambitieux qui veut partir, l'offre de rachat du club). */
  c?: StoryChoice;
  playerId?: number;
  amount?: number;
  cost?: number;
  /** Le club qui appelle ou qui achète (histoires « star », « ambition », « rumor ») : un vrai club, du pays ou étranger. */
  clubId?: number;
  /** Le joueur qu'un agent propose (histoire « client »), déjà créé pour que l'histoire annonce son niveau exact. */
  client?: Player;
}

/** Un effet sur ton équipe pour le prochain match seulement. */
export interface NextBoost {
  att: number;
  def: number;
  ctl: number;
  label: string;
}

/** Un joueur dans l'histoire du club : il y reste même après son départ. */
export interface Legend {
  id: number;
  name: string;
  goals: number;
  apps: number;
}

export interface Records {
  bigWin: { margin: number; text: string } | null;
  /** Victoires de suite en cours, et record. */
  streak: number;
  bestStreak: number;
  /** Matchs sans défaite en cours, et record. */
  unbeaten: number;
  bestUnbeaten: number;
  wins: number;
  played: number;
  /** Défis de période réussis, et périodes aux trois défis réussis (voir period.ts). */
  challengesDone?: number;
  perfectPeriods?: number;
}

export type StatKey = 'att' | 'def' | 'phy' | 'men';
export type BuildingKey = 'stade' | 'entrainement' | 'formation' | 'medical' | 'recrutement';
/** Les quatre services du club. Les trois premiers dépendent d'un bâtiment, le recrutement de la division. */
export type DeptKey = 'medical' | 'entrainement' | 'formation' | 'recrutement';
/** Les métiers du staff. Le premier de chaque service en est le chef. */
export type RoleKey =
  | 'medecin' | 'kine' | 'osteo'
  | 'adjoint' | 'offensif' | 'defensif' | 'physique' | 'mental'
  | 'directeur' | 'educateur' | 'observateur'
  | 'chefscout' | 'scout' | 'analyste' | 'negociateur';
/** Le modèle (la qualification) d'un membre du staff : il fixe la fourchette de sa note, son prix et son salaire. */
export type StaffModel = 'stagiaire' | 'diplome' | 'confirme' | 'expert';

/**
 * Le trait de caractère d'un membre du staff : ce qui distingue deux personnes de même note (voir staff.ts).
 * « ancien » est réservé aux anciens joueurs du club devenus membres du staff.
 */
export type TraitKey = 'pedagogue' | 'ambitieux' | 'modeste' | 'gourmand' | 'meneur' | 'globetrotter' | 'lynx' | 'polyglotte' | 'ancien';

/** Ce que le staff a apporté pendant une saison : le compte se remet à zéro à la saison suivante. */
export interface StaffTally {
  season: number;
  /** Blessures évitées grâce au kiné. */
  spared: number;
  /** Absences raccourcies d'un match par le médecin chef. */
  shortened: number;
  /** Points de progression gagnés grâce aux préparateurs. */
  coached: number;
  /** Argent économisé à l'achat grâce au négociateur, en k€. */
  saved: number;
  /** Argent gagné à la vente au-dessus de la valeur, par le négociateur à qui on les a confiées, en k€. */
  earned?: number;
  /** Argent économisé sur les soins grâce au médecin chef, en k€. */
  care: number;
  /** Joueurs ramenés par les scouts, et joueurs signés parmi eux. */
  found: number;
  signed: number;
}

/** Un membre du staff : une personne, un métier, une spécialité notée de 1 à 5. */
export interface StaffMember {
  id: number;
  role: RoleKey;
  first: string;
  last: string;
  age: number;
  model: StaffModel;
  /** Sa spécialité, de 1 à 5. */
  skill: number;
  /** Chef de service : sa direction, de 1 à 5 (elle augmente l'effet de tout son service). */
  lead?: number;
  /** Salaire par journée, en k€. */
  wage: number;
  /** Stages de qualification déjà suivis. */
  courses: number;
  /** Stage en cours : la note travaillée, et les journées avant son retour. */
  course?: { what: 'skill' | 'lead'; left: number };
  /** Scout : sa connaissance de chaque pays, de 0 à 100. Elle part avec lui. */
  knowledge?: Record<string, number>;
  /** Son trait de caractère, s'il en a un. */
  trait?: TraitKey;
}

/** Un candidat à un poste du staff, avec sa prime d'embauche. */
export interface StaffCandidate {
  member: StaffMember;
  /** Prime d'embauche, en k€. */
  fee: number;
  /** Le candidat du modèle de base : il y en a toujours un par métier. */
  base?: boolean;
  /** Un ancien joueur du club qui vient de prendre sa retraite. */
  legend?: boolean;
}

/** Le staff du club : les personnes en poste, et les candidats du mercato en cours. */
export interface Staff {
  members: StaffMember[];
  candidates: StaffCandidate[];
  /** Le mercato pour lequel les candidats ont été tirés (saison et période). */
  window: string;
  nextId: number;
  /** Ce que le staff a apporté cette saison. */
  tally?: StaffTally;
}
/** Les tâches que l'on peut confier à l'adjoint (voir assistant.ts). */
/**
 * Les tâches qu'on peut confier : à l'adjoint (tactique, composition, changements, conférences de presse, séances
 * individuelles), au négociateur (ventes), au chef scout (pépites), au médecin chef (soins).
 */
export type DelegateKey = 'tactic' | 'lineup' | 'subs' | 'press' | 'solo' | 'sales' | 'youth' | 'care';
/** Un match de Coupe des nations, vu de ta sélection (hg : tes buts). */
export interface NationsGame {
  opp: string;
  hg: number;
  ag: number;
  pens: [number, number] | null;
  aet: boolean;
}
/** Tranche d'âge visée par une mission du scout. */
export type ScoutBand = 'pepites' | 'espoirs' | 'confirmes';

/**
 * Les critères d'une recherche ciblée du scout : il observe plus de joueurs et ne ramène que ceux qui y répondent.
 * Tout est facultatif ; sans aucun critère, c'est une mission ordinaire.
 */
export interface ScoutCriteria {
  /** La qualité recherchée : il retient les joueurs les plus forts sur cette note. */
  stat?: StatKey;
  /** Niveau général minimal. */
  minLevel?: number;
  /** Potentiel minimal, en étoiles (1 à 5), d'après l'estimation du scout. */
  minStars?: number;
  /** Prix maximal (prime de signature ou indemnité), en k€. */
  maxPrice?: number;
}

/** Une mission du scout à l'étranger. */
export interface ScoutMission {
  id: number;
  country: string;
  /** Poste recherché ; null = peu importe. */
  pos: Pos | null;
  band: ScoutBand;
  /** Journées avant son retour. */
  left: number;
  /** Recherche ciblée : les critères donnés au scout. */
  criteria?: ScoutCriteria;
  /** Le scout parti en mission. */
  scoutId?: number;
}

/** Un joueur du rapport du scout : une pépite à signer ou une recrue à acheter. */
export interface ScoutFind {
  player: Player;
  kind: 'pepite' | 'recrue';
  /** Prime de signature (pépite) ou indemnité de transfert (recrue). */
  price: number;
  /** Journées avant qu'il signe ailleurs. */
  left: number;
  country: string;
  /** Recherche ciblée : le joueur remplit tous les critères, ou c'est seulement le plus proche de la demande. */
  fit?: 'match' | 'close';
  /** Négociation du prix : en cours, ou rompue (le prix affiché tient toujours). */
  haggle?: Haggle | null;
  noDeal?: boolean;
}

/** Les genres de repreneurs qui peuvent racheter le club (voir owner.ts). */
export type OwnerKind = 'mecene' | 'fonds' | 'magnat';
/** Le propriétaire du club, quand ce ne sont plus ses sociétaires. */
export interface Owner {
  kind: OwnerKind;
  name: string;
  /** La saison de son arrivée. */
  since: number;
}

/** Les emplacements de sponsoring du club. */
export type SponsorSlot = 'maillot' | 'equipementier' | 'stade';

/** Une prime à objectif d'un contrat de sponsoring, versée en fin de saison si l'objectif est rempli. */
export interface SponsorClause {
  kind: 'place' | 'montee' | 'buts' | 'coupe' | 'supporters';
  /** Place à atteindre, buts à marquer, tour de coupe ou niveau de supporters, selon le genre. */
  target: number;
  /** La prime, en k€. */
  bonus: number;
}

/** Un contrat de sponsoring en cours. */
export interface SponsorDeal {
  slot: SponsorSlot;
  name: string;
  /** La somme fixe versée à chaque journée, en k€ : elle ne change pas pendant le contrat. */
  perRound: number;
  clauses: SponsorClause[];
  /** Saisons restantes, celle en cours comprise. */
  seasons: number;
  /** Sans engagement (le sponsor local du début) : on le remplace quand on veut. */
  open?: boolean;
}

/** Une offre de sponsoring qui attend ta réponse. */
export interface SponsorOffer extends Omit<SponsorDeal, 'open'> {
  id: number;
  profile: 'sur' | 'equilibre' | 'ambitieux';
  /** Tu as déjà demandé mieux. */
  asked?: boolean;
}

export interface Sponsors {
  deals: Partial<Record<SponsorSlot, SponsorDeal>>;
  offers: SponsorOffer[];
  nextId: number;
}

/** Niveau de difficulté, choisi au début de la carrière. */
export type Difficulty = 'facile' | 'normal' | 'difficile';

/** Un message du club, gardé dans la boîte de réception. */
/** Les thèmes des périodes de la saison (voir period.ts). */
export type PeriodEventKind = 'rentree' | 'derby' | 'stade' | 'jeunes' | 'gros' | 'noel' | 'sprint';
/** Les défis de période (voir period.ts). */
export type PeriodChallengeKind =
  | 'home_win' | 'goals' | 'late_goal' | 'first_goal'
  | 'away_win' | 'clean_sheet' | 'young_scorer' | 'possession' | 'two_wins' | 'noel'
  | 'score3' | 'unbeaten' | 'brace' | 'big_win' | 'giant' | 'derby';

export interface PeriodChallenge {
  kind: PeriodChallengeKind;
  /** 1 : facile, 2 : moyen, 3 : difficile. */
  level: 1 | 2 | 3;
  text: string;
  /** Ce qu'il faut atteindre (2 victoires, 3 buts…), et où on en est. */
  target: number;
  count: number;
  /** Le club à battre (derby, club mieux classé, choc de Noël). */
  clubId?: number;
  /** La prime, en milliers d'euros. */
  reward: number;
  state: 'open' | 'done' | 'failed';
}

export interface Period {
  season: number;
  /** De 0 (journées 1 à 3) à 5 (journées 16 à 18). */
  index: number;
  event: PeriodEventKind;
  challenges: PeriodChallenge[];
  /** La prime de plus si les trois défis sont réussis, et si elle a été versée. */
  bonus: number;
  perfect?: boolean;
}

export interface InboxItem {
  id: number;
  season: number;
  round: number;
  text: string;
  read: boolean;
  /** À traiter : il reste en haut de la boîte tant qu'il n'est pas marqué comme lu. */
  important?: boolean;
  /** Le résumé d'un match du club (résultat, classement, argent de la journée). */
  summary?: boolean;
}

/** Un joueur sans club, que les clubs (et toi) peuvent signer. */
export interface FreeAgent {
  player: Player;
  /** Son dernier club ; -1 s'il était déjà sans club. */
  from: number;
  season: number;
  round: number;
}

/** Une ligne du journal du mercato. */
/** Un match d'un joueur du club pendant la trêve internationale, vu de sa sélection. */
export interface IntlGame {
  opp: string;
  gf: number;
  ga: number;
  /** Minutes jouées (0 : sur le banc). */
  min: number;
  goals: number;
}

/** Un joueur du club convoqué : par quelle sélection, s'il part, et ce qu'il en rapporte. */
export interface IntlCall {
  id: number;
  squad: 'A' | 'espoirs' | 'u19';
  /** Le pays (identifiant de pays : fr, es, sn…). */
  nation: string;
  /** Gardé au club (seulement pour les jeunes : les clubs doivent libérer leurs internationaux A). */
  keep?: boolean;
  games?: IntlGame[];
  /** Fraîcheur laissée en sélection, et journées d'absence s'il revient blessé. */
  dfresh?: number;
  hurt?: number;
  /** Sa première sélection en A. */
  first?: boolean;
}

export interface IntlBreak {
  season: number;
  round: number;
  calls: IntlCall[];
  /** La trêve a eu lieu : les matchs sont joués. */
  done?: boolean;
}

/** Le dernier jour d'un mercato : l'heure où l'on en est, et les transferts officialisés depuis le matin. */
export interface DeadlineDay {
  season: number;
  round: number;
  /** 0 : 9 h, l'ouverture ; 4 : 23 h 59, la dernière heure. */
  hour: number;
  feed: MercatoMove[];
}

export interface MercatoMove {
  season: number;
  round: number;
  name: string;
  pos: Pos;
  level: number;
  /** Club de départ : -1 = joueur libre, -2 = l'étranger. */
  from: number;
  /** Club d'arrivée : -1 = libre. */
  to: number;
  /** Montant du transfert (ou prime de signature), en k€ ; 0 = libre. */
  fee: number;
  /** Un ancien joueur de ton club. */
  ex?: boolean;
  /** Un joueur repéré par ton scout, signé par un autre club. */
  scout?: boolean;
  /** Vente forcée : le club vendeur avait la caisse dans le rouge. */
  forced?: boolean;
  /** Un prêt (et non un transfert). */
  loan?: boolean;
  /** Un échange de joueurs. */
  swap?: boolean;
}

/** Une mission permanente : ce que le scout refait de lui-même à chaque retour. */
export type StandingMission = Pick<ScoutMission, 'country' | 'pos' | 'band' | 'criteria'>;

export interface Scouting {
  /** Les missions permanentes, par scout : il repart tout seul, la même mission, tant que la caisse le permet. */
  standing?: Record<number, StandingMission>;
  missions: ScoutMission[];
  finds: ScoutFind[];
  nextId: number;
}

/** Un match de coupe. En cas d'égalité, les tirs au but désignent le vainqueur. */
export interface CupTie {
  home: number;
  away: number;
  hg: number | null;
  ag: number | null;
  pens: [number, number] | null;
  /** Match allé en prolongation. */
  aet?: boolean;
}

export interface Cup {
  /** Prochain tour à jouer (0 = tour préliminaire). 6 = coupe terminée. */
  round: number;
  /** Les matchs de chaque tour déjà tiré au sort. */
  rounds: CupTie[][];
  /** Les clubs qui entrent directement en seizièmes. */
  byes: number[];
  winner: number | null;
}

/** Un joueur à vendre sur le marché. Les montants sont en milliers d'euros. */
export interface Listing {
  player: Player;
  price: number;
  /** Prêt possible : indemnité de prêt et prix de l'option d'achat. */
  loan?: { fee: number; option: number };
  /** Négociation du prix : en cours, ou rompue (le prix affiché tient toujours). */
  haggle?: Haggle | null;
  noDeal?: boolean;
  /** Une affaire du dernier jour du mercato (voir deadline.ts) : elle part à l'heure dite. */
  deadline?: { kind: 'affaire' | 'pret' | 'poker'; until: number };
}

/** Une offre d'un autre club pour l'un de tes joueurs. */
/** Une négociation en cours : propositions faites, dernière position de l'autre partie, historique. */
export interface Haggle {
  tries: number;
  offer: number;
  season: number;
  round: number;
  history: { ask: number; offer: number }[];
}

export interface Offer {
  playerId: number;
  clubId: number;
  amount: number;
  /** Tu as déjà demandé plus : l'offre ne montera pas davantage (ancienne règle). */
  countered: boolean;
  /** L'offre de départ du club, et le plus qu'il paierait (caché). */
  open?: number;
  limit?: number;
  haggle?: Haggle | null;
  /** L'offre panique du dernier jour du mercato : elle expire à l'heure suivante. */
  deadline?: boolean;
}

/** Le bilan de la dernière journée : argent et progrès des joueurs. */
export interface Report {
  season: number;
  round: number;
  tickets: number;
  sponsor: number;
  bonus: number;
  /** Droits télé de la journée (part fixe, et match à l'affiche) ; maillots vendus grâce aux vedettes. */
  tv?: number;
  showcase?: boolean;
  jerseys?: number;
  wages: number;
  upkeep: number;
  /** Échéance de l'emprunt payée cette journée. */
  loan?: number;
  /** Primes de contrat payées cette journée. */
  primes?: number;
  /** Les points gagnés ; `coach` : le point ne serait pas tombé sans le préparateur de cette note. */
  gains: { playerId: number; stat: StatKey; coach?: boolean }[];
  /** Ce que le staff a fait cette journée (blessure évitée, absence raccourcie, retour de stage…). */
  staff?: string[];
  /** Joueurs dont le potentiel vient d'être révélé. */
  revealed: number[];
}

/** Le motif du blason d'un club. */
export type CrestPattern = 'uni' | 'rayures' | 'moities' | 'echarpe' | 'chevron';

/** Un derby joué par le club du joueur (voir derby.ts). */
export interface DerbyGame {
  season: number;
  /** Le club que dirigeait le joueur. */
  club: number;
  opp: number;
  gf: number;
  ga: number;
  home: boolean;
  /** Un match de coupe (sinon de championnat). */
  cup?: boolean;
}

/** Les supporters qui écrivent dans le fil du club (voir feed.ts). */
export type FanKey = 'ultras' | 'josette' | 'tactique' | 'gege' | 'lucas' | 'mercato';

/** L'image d'un message du fil : le score, un joueur, une banderole, une signature. */
export type FanImage =
  | { kind: 'score'; home: number; away: number; hg: number; ag: number; cup?: boolean }
  | { kind: 'player'; playerId: number; tag: string }
  | { kind: 'banner'; text: string }
  | { kind: 'official'; playerId: number; arrival: boolean; club: number };

/** Un message du fil des supporters. */
export interface FanPost {
  id: number;
  season: number;
  round: number;
  who: FanKey;
  text: string;
  img?: FanImage;
  likes: number;
  /** Content ou fâché : la couleur du message. */
  mood?: 'up' | 'down';
}

/** Un joueur de l'effectif, tel que le fil l'a vu la dernière fois (pour repérer les arrivées et les départs). */
export interface FanRosterEntry {
  id: number;
  name: string;
  age: number;
  level: number;
}

/** Ce que le président attend de l'entraîneur, après une réunion (voir president.ts). */
export interface Pledge {
  kind: 'win' | 'renew';
  season: number;
  round: number;
  playerId?: number;
}

/** Les effets d'une réponse au président. */
export interface MeetingEffect {
  trust?: number;
  team?: number;
  /** Le budget de salaires de la saison : +0,1 = 10 % de plus. */
  budget?: number;
  pledge?: Pledge['kind'];
  /** Une demande soumise à la confiance : acceptée à partir de ce seuil (effets `ok`), sinon refusée (effets `no`). */
  ask?: { need: number; ok: MeetingEffect; no: MeetingEffect };
}

export interface MeetingAnswer {
  label: string;
  detail: string;
  effect: MeetingEffect;
}

/** Une réunion avec le président : il convoque l'entraîneur, qui répond une fois. */
export interface Meeting {
  kind: 'crise' | 'prolongation' | 'budget';
  season: number;
  round: number;
  text: string;
  playerId?: number;
  answers: MeetingAnswer[];
  picked?: number;
  /** Ce que la réponse a donné. */
  outcome?: string;
}

export interface Club {
  id: number;
  name: string;
  short: string;
  colors: [string, string];
  /** Motif du blason (uni si absent). */
  pattern?: CrestPattern;
  /** 0 = Division 1 (la plus haute). Les clubs étrangers ont une valeur à part (FOREIGN, voir euro.ts). */
  division: number;
  /** Pays d'un club étranger. */
  country?: string;
  tactic: Tactic;
  /** Les 11 titulaires, dans l'ordre des postes de la formation. Vide = composition automatique. */
  lineup: number[];
  /** Les remplaçants choisis pour la feuille de match (7 au plus). Les autres joueurs sont en réserve. */
  subs?: number[];
  /** Caisse d'un club de l'ordinateur, en k€ (celle du club du joueur est Game.cash). */
  cash?: number;
  /**
   * Taille d'un club de l'ordinateur, relative à sa division (0,65 à 1,5 ; de 0,75 à 1,3 au départ) : son public et
   * ses sponsors. Elle grandit avec les résultats et les investissements, et fixe une bonne part de ses recettes.
   */
  stature?: number;
  /** Les comptes de sa dernière saison (voir rivals.ts). */
  books?: ClubBooks;
  /** Sa caisse au début de la saison : ce qui a bougé depuis, ce sont ses transferts. */
  cashStart?: number;
  /** Le repreneur d'un club de l'ordinateur : il gonfle son budget jusqu'à son départ (voir rivals.ts). */
  backer?: { kind: OwnerKind; since: number; until: number };
}

/** Les comptes d'une saison d'un club de l'ordinateur, en k€ : d'où vient son argent, et où il va. */
export interface ClubBooks {
  season: number;
  /** La division où il a joué, et sa place. */
  division: number;
  position: number;
  /** Recettes : billetterie, sponsors, droits télé, primes (classement et résultats). */
  gate: number;
  sponsors: number;
  tv: number;
  prize: number;
  /** Ce que son repreneur a remis dans la caisse. */
  backer: number;
  /** Dépenses : salaires des joueurs, fonctionnement (staff, stade, centre, déplacements). */
  wages: number;
  costs: number;
  /** Le solde de ses transferts de la saison : ventes moins achats. */
  transfers: number;
  /** Ce qu'il a investi dans ses installations (son public et ses sponsors grandissent). */
  invest: number;
  /** Le total de ses recettes, hors repreneur et transferts. */
  income: number;
  /** Le résultat de la saison, hors transferts et investissements. */
  net: number;
}

export interface Fixture {
  round: number;
  home: number;
  away: number;
  hg: number | null;
  ag: number | null;
}

export interface SeasonSummary {
  season: number;
  /** Club dirigé cette saison-là (l'entraîneur peut en changer). */
  club?: string;
  division: number;
  position: number;
  points: number;
  outcome: 'champion' | 'promu' | 'maintenu' | 'relegue';
  /** L'entraîneur a été licencié à la fin de cette saison. */
  fired?: boolean;
  /** Le joueur de la saison du club. */
  best?: string;
  /** Les prix de la division gagnés par le club : un de ses joueurs élu joueur de la saison, et ses joueurs dans le onze type. */
  divisionBest?: string;
  inEleven?: number;
}

export type ObjectiveId = 'league' | 'cup' | 'euro' | 'youth' | 'rival' | 'fans' | 'cash';

/** Un objectif fixé par la direction pour la saison, récompensé s'il est atteint. */
export interface Objective {
  id: ObjectiveId;
  text: string;
  /** Place, tour de coupe ou montant visé, selon l'objectif. */
  target: number;
  /** Prime versée en fin de saison si l'objectif est atteint (k€). */
  reward: number;
}

export interface Game {
  version: 19;
  seed: number;
  season: number;
  /** Prochaine journée à jouer (0 à 17). 18 = saison terminée. */
  round: number;
  /** -1 tant que le joueur n'a pas choisi son club. */
  userClubId: number;
  nextPlayerId: number;
  clubs: Club[];
  players: Player[];
  /** Les rencontres de la saison, par division. */
  fixtures: Fixture[][];
  history: SeasonSummary[];
  /** La caisse du club, en milliers d'euros. */
  cash: number;
  /** Niveau de chaque bâtiment, de 1 à 5. */
  buildings: Record<BuildingKey, number>;
  /** Soins du centre médical déjà donnés depuis le dernier match. */
  careUsed?: number;
  /** Les joueurs à vendre cette journée. */
  market: Listing[];
  /** Les jeunes du centre de formation qui attendent un contrat. */
  youth: Player[];
  offer: Offer | null;
  /** La trêve internationale en cours : les joueurs du club convoqués, puis leurs matchs (voir intl.ts). */
  intl?: IntlBreak;
  /** Le dernier jour d'un mercato, heure par heure (voir deadline.ts). */
  deadline?: DeadlineDay;
  report: Report | null;
  /** Un message à lire sur l'écran du club (offre retirée, prime de fin de saison…). */
  /** Les derniers messages du club (ils ne s'affichent plus : on les lit dans la boîte de réception). */
  notice: string | null;
  /** Le club ennemi : les derbys comptent double pour les supporters. -1 = aucun. */
  rivalId: number;
  /** Les derbys joués par le club du joueur, contre son rival ou ses voisins, pour le palmarès (voir derby.ts). */
  derbies?: DerbyGame[];
  /** Humeur des supporters, de 0 à 100. Elle fait monter ou baisser la billetterie. */
  fans: number;
  /** Les 3 cartes à choisir après le dernier match. */
  rewards: Reward[] | null;
  story: Story | null;
  nextBoost: NextBoost | null;
  legends: Legend[];
  records: Records;
  /** Trophées débloqués. */
  badges: string[];
  cup: Cup;
  /** Saisons où le joueur a remporté la Coupe. */
  cupWins: number[];
  /** Le staff : les personnes en poste dans chaque service, et les candidats du mercato. */
  staff: Staff;
  /** Les scouts : leurs missions et leurs rapports (la connaissance des pays appartient à chaque scout). */
  scouting: Scouting;
  /** Les joueurs sans club. */
  free: FreeAgent[];
  /** Le journal des transferts. */
  mercato: MercatoMove[];
  /** La boîte de réception : tous les messages du club (absente des vieilles sauvegardes). */
  inbox?: InboxItem[];
  /** Les chiffres du club du joueur sur la saison (championnat et coupes). */
  teamStats?: { season: number; played: number; gf: number; ga: number; xgf: number; xga: number; shots: number; shotsAgainst: number; possession: number };
  /** L'entraîneur est aussi sélectionneur : depuis quand, ses titres, et sa dernière Coupe des nations. */
  national?: {
    since: number;
    /** Le pays de la sélection (la France si absent). */
    country?: string;
    wins: number[];
    /** Les 18 joueurs choisis par le sélectionneur (sinon : sélection automatique). */
    picks?: number[];
    last?: { season: number; champion: boolean; games: NationsGame[] };
    /** La Coupe des nations en cours : les adversaires tirés au sort (un par tour) et les matchs déjà joués. */
    run?: { season: number; rivals: string[]; games: NationsGame[] };
  };
  /** Les tâches confiées à l'adjoint (il en faut un) : tactique d'avant-match, composition, changements en match. */
  delegate?: Partial<Record<DelegateKey, boolean>>;
  /** Niveau de difficulté (normal pour les vieilles sauvegardes). */
  difficulty?: Difficulty;
  /** La direction : sa confiance (0 à 100) et la saison de la dernière demande. */
  board?: { trust: number; asked?: number };
  /** Chantier en cours au stade (un seul à la fois). */
  works?: { kind: 'stade' | 'vip' | 'loges'; left: number; total: number };
  /** Niveaux des places VIP et des loges (0 à 3). */
  seats?: { vip: number; loges: number };
  /** Achats payés en plusieurs fois : reste dû, échéance par journée, journées restantes. */
  debts?: { label: string; due: number; perRound: number; left: number }[];
  /** Emprunt en cours : montant prêté, reste à rembourser, échéance par journée, journées restantes. */
  loan?: { amount: number; total: number; perRound: number; left: number };
  /** La négociation du complément d'un échange en cours. */
  swapHaggle?: (Haggle & { theirId: number; myId: number; sellOn: boolean }) | null;
  /** Les échanges dont le club a rompu la négociation pendant ce mercato. */
  swapBlocked?: { window: string; keys: string[] };
  /** Les propositions de vente déjà faites pendant ce mercato (un club, un joueur : une fois). */
  saleTried?: { window: string; keys: string[] };
  /** Ce que chaque club du bout du monde a déjà dépensé cette saison pour tes joueurs (voir proposals.ts). */
  worldSpent?: { season: number; byClub: Record<number, number> };
  /** La contre-offre d'un club à ta proposition de vente, valable jusqu'au prochain match. */
  saleCounter?: {
    playerId: number;
    clubId: number;
    /** L'offre actuelle du club. */
    amount: number;
    sellOn: boolean;
    season: number;
    round: number;
    /** Propositions déjà faites (4 au plus). */
    tries?: number;
    /** Tes prix et les offres du club, tour après tour. */
    history?: { ask: number; offer: number }[];
  } | null;
  /** Ventes immédiates de la période de mercato en cours (le prix baisse à chacune). */
  quickSold?: { window: string; count: number };
  /** La Coupe d'Europe de la saison : vide si le club ne s'est pas qualifié. */
  euro: Cup;
  /** Saisons où le joueur a remporté la Coupe d'Europe. */
  euroWins: number[];
  /**
   * Les pays de la partie (voir countries.ts), dans l'ordre de leurs numéros de division : le premier est celui du
   * joueur. Absent : la France seule (une partie d'avant les autres pays). `abroad` : les calendriers des autres pays,
   * dans le même ordre (le deuxième pays d'abord) ; `nextAbroadId` : le prochain identifiant de leurs joueurs.
   */
  countries?: CountryId[];
  abroad?: { fixtures: Fixture[][] }[];
  nextAbroadId?: number;
  /** Les noms donnés aux divisions de chaque pays, de la première à la quatrième ('' : le nom d'origine). Voir editor.ts. */
  leagueNames?: Partial<Record<CountryId, string[]>>;
  /**
   * La carrière a été retouchée dans le bac à sable de l'éditeur (âge, poste, notes ou potentiel d'un joueur) : quand,
   * pour la première fois. Elle porte alors la mention « monde modifié ». Voir editor.ts.
   */
  edited?: { season: number; round: number };
  /** Un monde fait à la main avant la carrière : retouché dans l'éditeur, ou repris d'un fichier monde (voir worldFile.ts). */
  custom?: boolean;
  /** Les défis entre amis (voir challenge.ts) : en cours et terminés, les plus récents d'abord. */
  challenges?: ChallengeRecord[];
  /** La conférence de presse avant le prochain match, s'il compte (voir press.ts), et le pari qu'on y a fait. */
  press?: Press | null;
  pressBet?: PressBet | null;
  /** La journée du dernier match précédé d'une conférence de presse (jamais deux de suite, sauf derby ou coupe). */
  pressRound?: number;
  /** Le vestiaire : sa cohésion, et ce qu'il retient de l'effectif et de ses cadres (voir dressing.ts). */
  dressing?: Dressing;
  /** Les objectifs de la direction pour la saison en cours. */
  objectives: Objective[];
  /** Dernières cartes et histoires tirées, pour éviter les répétitions. */
  recent?: string[];
  /** Tout le jeu est ouvert d'emblée (sinon il se dévoile pendant la première saison : voir unlocks.ts). */
  unlockAll?: boolean;
  /** Le propriétaire du club (absent : ses sociétaires), et l'offre de rachat en cours d'examen. */
  owner?: Owner;
  /** Le budget de salaires fixé par la direction pour la saison (voir finances.ts) ; gelé s'il était déjà dépassé. */
  wageBudget?: { season: number; clubId: number; owner: OwnerKind | null; amount: number; frozen: boolean };
  takeover?: { kind: OwnerKind; name: string; cash: number };
  /** La valeur du club et sa caisse au début de la saison, pour mesurer le chemin parcouru. */
  valueStart?: { season: number; value: number; cash: number };
  /** Les contrats de sponsoring et les offres en attente (voir sponsors.ts). */
  sponsors?: Sponsors;
  /** L'intensité d'avant les séances (une vieille sauvegarde) : elle se retrouve dans le programme (voir training.ts). */
  intensity?: 'leger' | 'intense';
  /** Le programme de la semaine : trois séances (absent : trois séances de jeu collectif). Voir training.ts. */
  program?: SessionKey[];
  /** Le stage de présaison en cours, joué séance par séance. Voir camp.ts. */
  camp?: Camp | null;
  /** Les séances particulières de la semaine (voir individual.ts) : la journée et le club où elles ont été données. */
  solo?: { season: number; round: number; club: number; done: SoloReport[] };
  /** L'entraîneur particulier : le joueur qu'il suit, les journées de championnat qui restent à son contrat, et le club. */
  tutor?: { playerId: number; left: number; total: number; club: number };
  /** La période de trois journées en cours : son thème et ses trois défis (voir period.ts). */
  period?: Period | null;
  /** Les étapes franchies au dernier match (`at` : le nombre de matchs joués à la tête du club à ce moment-là). */
  feats?: { at: number; lines: string[] };
  /** Le fil des supporters, le plus récent en dernier (voir feed.ts), et l'effectif tel qu'il l'a vu la dernière fois. */
  feed?: FanPost[];
  feedRoster?: { clubId: number; players: FanRosterEntry[] };
  /** La réunion en cours avec le président, ses engagements en attente, et les réunions déjà tenues (voir president.ts). */
  meeting?: Meeting | null;
  pledges?: Pledge[];
  meetingLog?: { kind: Meeting['kind']; season: number; round: number; playerId?: number }[];
}
