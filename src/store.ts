import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { answerOffer, buyListing, sellNow, signYouth, treatPlayer, upgradeBuilding } from './core/economy';
import { fmtMoney } from './core/values';
import { dismiss, hire, startCourse } from './core/staff';
import { setSession, type SessionKey } from './core/training';
import { startStudy, stopStudy } from './core/study';
import { hireTutor, playSolo } from './core/individual';
import type { AbilityKey } from './core/abilities';
import { negotiateSponsor, signSponsor, type SponsorHaggle } from './core/sponsors';
import { openAll } from './core/unlocks';
import { completeCupRound, completeEuroRound, completeRound, endSeason, startCareer } from './core/game';
import { squadOf, validLineup, type UserFixture, playerMap } from './core/league';
import { answerStory, applyReward, refreshBadges } from './core/hooks';
import { autoCamp, chooseDest, finishCamp, playCampSession, runCampTests, type CampDest, type CampDrill, type FriendlyTier } from './core/camp';
import { resolveCampEvent } from './core/campEvents';
import { advanceDeadline } from './core/deadline';
import { intlOf, playIntl, setKeep } from './core/intl';
import type { MatchResult, PlayerMap } from './core/match';
import { answerPress, makePress, skipPress } from './core/press';
import { answerMeeting, settleRenewals } from './core/president';
import { syncFeed } from './core/feed';
import { captainChosen, clubCaptain } from './core/dressing';
import { agentFee } from './core/agents';
import { completeFriendly, decode, encode, LinkError, receive, rememberCode, startChallenge, type ChallengeMessage, type LevelRule, type Received } from './core/challenge';
import { autoLineup } from './core/ratings';
import { moveInTactic } from './core/roles';
import type { Spot } from './core/attributes';
import { migrate, readSaveFile, SAVE_VERSION, SaveError, saveFileName, toSaveFile } from './core/saveFile';
import type { BuildingKey, DelegateKey, Difficulty, Game, Pos, ScoutBand, ScoutCriteria, StatKey, Tactic } from './core/types';
import { setFocus, startRetrain, stopRetrain } from './core/development';
import { dropFind, setStanding, signFind, startMission } from './core/scout';
import { contractEnd, renew, type RenewOptions } from './core/contracts';
import { signFree } from './core/mercato';
import { markAllRead, markRead, tell } from './core/inbox';
import { ordersOf } from './core/orders';
import { askBoard, type BoardRequest } from './core/board';
import { promiseTime, talkTo } from './core/morale';
import { promiseStarter } from './core/promises';
import { borrowListing, exerciseOption, lendPlayer } from './core/transfers';
import { borrow, repayLoan, startWorks, type WorksKind } from './core/stadium';
import { acceptNational, completeNationsMatch, nationsRunning, playNations, setNationalPicks } from './core/coach';
import { assistantPrepare, setDelegate } from './core/assistant';
import { negotiateSwap, proposeSwap } from './core/swaps';
import { acceptSellerPrice, negotiateBuy, negotiateOffer } from './core/economy';
import type { HaggleOutcome } from './core/haggle';
import { setIdentity, type Identity } from './core/identity';
import { editBudgets, editInfra, editPlayer, editStaff, renameLeagues, type BudgetEdit, type InfraEdit, type PlayerEdit, type StaffEdit } from './core/editor';
import { setForSale } from './core/cellule';
import { readWorldFile, toWorldFile, worldGame, worldOf, WorldError } from './core/worldFile';
import { answerCounter, proposeSale, type ProposalResult } from './core/proposals';
import { ensureForeignClubs } from './core/euro';
import { isStarted, listCareers, newCareerId, removeCareer, storeCareer, takeCareer, type CareerMeta } from './careers';
import { addAbroad, createWorld, ROUNDS } from './core/world';
import { countriesOf, moveHome, type CountryId } from './core/countries';
import type { MatchFile } from './ui/replay';
import { CAPTURE } from './captureMode';

/** La vue du terrain pendant le match : du dessus, ou en 3D (caméra de télévision, ou vue large sur tout le terrain). */
export type PitchView = '2d' | '3d' | '3d-wide';
/** Le moteur du match du joueur : le noyau spatial, qui joue chaque joueur (par défaut), ou le moteur par temps forts. */
export type EngineChoice = 'classic' | 'spatial';

/** Les écrans : les sept onglets (« table » = Compétitions), la Partie (bouton à côté des messages), et le reste. */
export type Screen = 'club' | 'squad' | 'market' | 'staff' | 'manage' | 'table' | 'trophy' | 'partie' | 'match' | 'season' | 'nations' | 'friendly';

/** Ce qu'a apporté le dernier lien de défi ouvert, ou le match du défi qu'on vient de jouer (voir challenge.ts). */
export interface ChallengeNews {
  kind: Received['what'] | 'joue' | 'lance' | 'erreur';
  id?: string;
  /** Pour une erreur : ce qui n'allait pas dans le lien. */
  text?: string;
}

interface Store {
  game: Game | null;
  screen: Screen;
  /** Sons du match activés. */
  sound: boolean;
  toggleSound: () => void;
  /** La vue du terrain choisie pendant le match. Gardée d'une partie à l'autre. */
  pitchView: PitchView;
  setPitchView: (v: PitchView) => void;
  /** Effets « 4D » du match : météo à l'écran, caméra qui tremble, vibrations du téléphone. Gardé d'une partie à l'autre. */
  fx: boolean;
  toggleFx: () => void;
  /** Le moteur du match du joueur. Gardé d'une partie à l'autre. */
  engine: EngineChoice;
  /** Le joueur a choisi lui-même son moteur (sinon, c'est le moteur par défaut). */
  engineChosen: boolean;
  setEngine: (e: EngineChoice) => void;
  /** Un match ouvert depuis un fichier, le temps de le revoir. Il n'est pas gardé dans la sauvegarde. */
  replay: MatchFile | null;
  openReplay: (file: MatchFile | null) => void;
  /** Conseils du guide des premiers pas déjà lus, et conseils coupés. Gardés d'une partie à l'autre. */
  seenTips: string[];
  tipsOff: boolean;
  seeTip: (id: string) => void;
  setTipsOff: (off: boolean) => void;
  resetTips: () => void;
  go: (s: Screen) => void;
  /** Sous-onglet ouvert dans chaque écran (affichage seulement, pas sauvegardé). */
  sub: Partial<Record<Screen, string>>;
  /** Sur téléphone : la section est ouverte sur ses tuiles (vrai), ou sur une de ses pages (faux). Affichage seulement. */
  hub: Partial<Record<Screen, boolean>>;
  goSub: (screen: Screen, sub: string) => void;
  /** Crée un nouveau monde ; le joueur choisit ensuite son club. */
  startCareer: () => void;
  /** Avant de choisir son club : le pays où commencer (le monde est refait autour de lui). */
  pickCountry: (country: CountryId) => void;
  chooseClub: (clubId: number, difficulty?: Difficulty) => void;
  setTactic: (t: Tactic) => void;
  /** Pose le titulaire de la place `i` sur une place libre du poste `spot` : la formation change de forme. */
  movePlayer: (i: number, spot: Spot, rank?: number) => void;
  setLineup: (ids: number[]) => void;
  /** Titulaires et remplaçants en une fois (les autres joueurs passent en réserve). */
  setMatchSquad: (on: number[], subs: number[]) => void;
  /** Fiche joueur ouverte (affichage seulement, pas sauvegardé). */
  sheet: number | null;
  openSheet: (playerId: number) => void;
  closeSheet: () => void;
  /** Enregistre le match du joueur et simule le reste de la journée. */
  commitRound: (uf: UserFixture, result: MatchResult) => void;
  /** Lance la saison suivante ; avec un club, le joueur accepte son offre d'emploi. */
  nextSeason: (newClubId?: number) => void;
  buy: (index: number, split?: boolean) => void;
  /** Prête un joueur jusqu'à la fin de la saison. */
  lend: (playerId: number) => void;
  /** Emprunte un joueur du marché, avec option d'achat. */
  borrowPlayer: (index: number) => void;
  /** Lève l'option d'achat d'un joueur emprunté. */
  exerciseOption: (playerId: number) => void;
  signYouth: (index: number) => void;
  sell: (playerId: number, sellOn?: boolean) => void;
  answerOffer: (answer: 'accept' | 'refuse' | 'counter', sellOn?: boolean) => void;
  /** Échange un de tes joueurs contre celui d'un autre club, aux conditions du club. */
  swap: (theirId: number, myId: number, sellOn: boolean, complement?: number) => void;
  /** Le joueur visé par la fenêtre d'échange (null : fermée). */
  swapTarget: number | null;
  openSwap: (playerId: number) => void;
  closeSwap: () => void;
  upgrade: (key: BuildingKey) => void;
  /** Engage un candidat du staff ; avec `replaceId`, il prend la place de cette personne. */
  hireStaff: (candidateId: number, replaceId?: number) => void;
  /** Se sépare d'un membre du staff (il touche son indemnité de départ). */
  dismissStaff: (memberId: number) => void;
  /** Ouvre tout le jeu d'un coup (sans attendre le dévoilement de la première saison). */
  openAll: () => void;
  /** Signe une offre de sponsoring. */
  signSponsor: (offerId: number) => void;
  /** Demande mieux à un sponsor (une fois par offre) ; renvoie sa réponse. */
  negotiateSponsor: (offerId: number) => SponsorHaggle;
  /** Met une séance dans un créneau du programme de la semaine (voir training.ts). */
  setSession: (slot: number, key: SessionKey) => void;
  /** Met un joueur au travail sur une capacité spéciale, ou arrête son travail (voir study.ts). */
  startStudy: (playerId: number, key: AbilityKey) => void;
  stopStudy: (playerId: number) => void;
  /** Donne une séance particulière à un joueur, ou lui engage un entraîneur particulier (voir individual.ts). */
  playSolo: (playerId: number, key: SessionKey) => void;
  hireTutor: (playerId: number) => void;
  /** Envoie un membre du staff en stage de qualification : sa spécialité, ou sa direction pour un chef. */
  trainStaff: (memberId: number, what: 'skill' | 'lead') => void;
  /** Soigne un blessé au centre médical : un match d'absence en moins. */
  treat: (playerId: number) => void;
  /** Prolonge un joueur : au salaire demandé, ou en proposant 15 % de moins. */
  renew: (playerId: number, years: number, mode: 'accept' | 'haggle', options?: RenewOptions) => void;
  /** Entretien individuel avec un joueur. */
  talk: (playerId: number) => void;
  /** Promet du temps de jeu à un joueur qui en réclame. */
  promise: (playerId: number) => void;
  /** Promettre une place de titulaire (voir core/promises.ts). */
  promiseXi: (playerId: number) => void;
  /** Accepte de devenir sélectionneur national. */
  acceptNational: (countryId?: string) => void;
  /** Simule la Coupe des nations de fin de saison (ou ce qu'il en reste à jouer). */
  playNations: () => void;
  /** Enregistre le match de Coupe des nations que le joueur vient de diriger, et revient au bilan de la saison. */
  commitNations: (result: MatchResult) => void;
  /** Confie une tâche à l'adjoint, ou la reprend. */
  setDelegate: (key: DelegateKey, on: boolean) => void;
  /** Le sélectionneur choisit ses 18 joueurs (liste vide : sélection automatique). */
  pickNational: (ids: number[]) => void;
  /** Lance un chantier au stade. */
  build: (kind: WorksKind) => void;
  /** Emprunte à la banque. */
  borrow: (amount: number, plan: number) => void;
  /** Rembourse l'emprunt en avance. */
  repayLoan: () => void;
  /** Une demande à la direction (une par saison). */
  askBoard: (what: BoardRequest) => void;
  /** Choisit la note travaillée en priorité par un joueur (null = selon son poste). */
  setFocus: (playerId: number, focus: StatKey | null) => void;
  /** Lance (ou arrête, avec null) la reconversion d'un joueur à un autre poste. */
  retrain: (playerId: number, to: Pos | null) => void;
  /** Signe un joueur libre. */
  signFree: (index: number) => void;
  /** Envoie un scout en mission à l'étranger ; avec des critères, il ne ramène que les joueurs qui y répondent. */
  sendScout: (country: string, pos: Pos | null, band: ScoutBand, criteria?: ScoutCriteria, scoutId?: number, standing?: boolean) => void;
  /** Rend permanente la mission en cours d'un scout (il repart tout seul à chaque retour), ou l'arrête. */
  setStanding: (scoutId: number, on: boolean) => void;
  /** Signe une pépite ou achète une recrue du rapport du scout. */
  signFind: (index: number) => void;
  /** Laisse filer un joueur du rapport du scout. */
  dropFind: (index: number) => void;
  /** La boîte de réception ouverte (affichage seulement). Le fermer marque tous les messages comme lus. */
  /** Le moment (récompense, histoire, réunion, conférence de presse) remis à plus tard : sa clé (voir ui/moment.tsx). Affichage seulement. */
  momentLater: string | null;
  laterMoment: (key: string) => void;
  /** Rouvre le moment en cours, sur l'écran du club. */
  openMoment: () => void;
  inboxOpen: boolean;
  openInbox: () => void;
  closeInbox: () => void;
  /** Négocie l'offre reçue ; renvoie la réponse du club. */
  negotiateOffer: (ask: number, sellOn: boolean) => HaggleOutcome | null;
  /** L'achat que l'on négocie (marché ou scout ; null : fenêtre fermée). */
  buyHaggle: { source: 'market' | 'scout'; index: number } | null;
  openBuyHaggle: (source: 'market' | 'scout', index: number) => void;
  closeBuyHaggle: () => void;
  negotiateBuy: (source: 'market' | 'scout', index: number, ask: number) => HaggleOutcome | null;
  acceptSellerPrice: (source: 'market' | 'scout', index: number) => void;
  /** Négocie le complément d'un échange (positif : tu ajoutes ; négatif : le club ajoute). */
  negotiateSwap: (theirId: number, myId: number, sellOn: boolean, complement: number) => HaggleOutcome | null;
  /** Le joueur que l'on propose à un club (null : fenêtre fermée). */
  saleTarget: number | null;
  openSale: (playerId: number) => void;
  closeSale: () => void;
  /** Propose un joueur à un club, à ton prix ; renvoie la réponse du club. */
  proposeSale: (playerId: number, clubId: number, price: number, sellOn: boolean) => ProposalResult | null;
  /** Accepte ou refuse la contre-offre du club. */
  answerCounter: (accept: boolean) => void;
  /** Change le nom, l'abréviation, les couleurs et le blason du club. */
  setIdentity: (id: Identity) => void;
  /** L'éditeur (voir editor.ts) : l'identité de n'importe quel club, un joueur, les noms des divisions d'un pays. */
  editClub: (clubId: number, id: Identity) => void;
  editPlayer: (playerId: number, edit: PlayerEdit) => void;
  /** Retouche les budgets d'un club dans l'éditeur (caisse, et budget de salaires du sien). */
  editBudgets: (clubId: number, b: BudgetEdit) => void;
  editInfra: (b: InfraEdit) => void;
  editStaff: (memberId: number, e: StaffEdit) => void;
  /** Marque un joueur « À vendre » pour le négociateur, ou le retire de la vente. */
  setForSale: (playerId: number, on: boolean) => void;
  renameLeagues: (country: CountryId, names: string[]) => void;
  /** Le fichier monde de la partie (voir worldFile.ts) : son contenu et son nom. */
  exportWorld: () => { name: string; text: string };
  /** Repart du monde du fichier, à l'écran « Choisis ton club » ; une carrière en cours part dans Mes carrières. Lève une WorldError si le fichier est illisible. */
  importWorld: (text: string) => Promise<void>;
  /** Marque un message comme lu (et le retire des messages à traiter). */
  readMessage: (id: number) => void;
  /** Marque tous les messages comme lus, y compris ceux à traiter. */
  readAll: () => void;
  pickReward: (index: number) => void;
  answerStory: (choice: 'a' | 'b' | 'c') => void;
  /** Le stage (voir core/camp.ts) : jouer la séance suivante, la laisser à l'adjoint jusqu'au bout, le terminer. */
  playCamp: (drill: CampDrill, tier?: FriendlyTier) => void;
  campDest: (dest: CampDest) => void;
  campTests: () => void;
  campEvent: (choice: 0 | 1) => void;
  /** Le dernier jour du mercato : l'horloge avance d'une heure. */
  deadlineTick: () => void;
  /** La trêve internationale : garder un jeune convoqué, ou jouer la trêve. */
  intlKeep: (id: number, keep: boolean) => void;
  playIntl: () => void;
  autoCamp: () => void;
  finishCamp: () => void;
  /** Le contenu du fichier à télécharger et son nom. */
  exportSave: () => { name: string; text: string };
  /** Remplace la partie en cours par celle du fichier. Lève une SaveError si le fichier est illisible. */
  importSave: (text: string) => Promise<void>;
  quit: () => void;
  /** Défier un ami : le défi dont on joue le match, et ce qu'a apporté le dernier lien ouvert (ou le dernier match joué). */
  friendlyId: string | null;
  challengeNews: ChallengeNews | null;
  /** Le code d'un lien de défi ouvert alors qu'aucune carrière n'était en cours : il attend qu'il y en ait une. */
  incoming: string | null;
  setIncoming: (code: string | null) => void;
  /** Lance un défi : son code, à mettre dans un lien. */
  launchChallenge: (rule: LevelRule) => Promise<string>;
  /** Lit le code d'un lien de défi et range ce qu'il apporte dans la partie, puis ouvre les défis. */
  openChallengeCode: (code: string) => Promise<void>;
  playFriendly: (id: string) => void;
  /** Garde le score du match du défi qu'on vient de jouer, et prépare le lien à renvoyer. */
  commitFriendly: (id: string, result: MatchResult, pm: PlayerMap) => Promise<void>;
  clearChallengeNews: () => void;
  /** Répond à une question de la conférence de presse, ou laisse l'adjoint répondre. */
  answerPress: (question: number, answer: number) => void;
  /** Répond au président, convoqué pour une réunion (voir core/president.ts). */
  answerMeeting: (answer: number) => void;
  skipPress: () => void;
  /** Identifiant de la carrière en cours (pour la ranger dans Mes carrières). */
  careerId: string | null;
  /** Les carrières mises de côté (lues dans le navigateur). */
  careers: CareerMeta[];
  /** Range la carrière en cours et revient à l'accueil. Renvoie un message d'erreur si c'est impossible. */
  newCareer: () => Promise<string | null>;
  /** Range la carrière en cours et reprend celle-ci. */
  switchCareer: (id: string) => Promise<string | null>;
  /** Supprime définitivement une carrière mise de côté. */
  deleteCareer: (id: string) => Promise<void>;
}

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      /** Range la carrière en cours dans Mes carrières (si elle a commencé). Renvoie un message d'erreur, ou null. */
      const shelve = async (): Promise<string | null> => {
        const { game, sound, careerId } = get();
        if (!isStarted(game)) return null;
        try {
          await storeCareer(careerId ?? newCareerId(), game, sound);
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : 'Impossible de ranger la carrière en cours.';
        }
      };

      const update = (fn: (g: Game) => void, screen?: (g: Game) => Screen): void => {
        const cur = get().game;
        if (!cur) return;
        const g = structuredClone(cur);
        fn(g);
        // L'adjoint tient à jour ce qu'on lui a confié (tactique, composition) après chaque action.
        assistantPrepare(g);
        // Une arrivée ou un départ fait réagir les supporters ; une prolongation promise au président est saluée.
        syncFeed(g);
        tell(g, ...settleRenewals(g));
        set(screen ? { game: g, screen: screen(g) } : { game: g });
      };

      return {
        game: null,
        screen: 'club',
        sound: true,
        toggleSound: () => set({ sound: !get().sound }),
        pitchView: '3d',
        setPitchView: (pitchView) => set({ pitchView }),
        fx: true,
        toggleFx: () => set({ fx: !get().fx }),
        engine: 'spatial',
        engineChosen: false,
        setEngine: (engine) => set({ engine, engineChosen: true }),
        replay: null,
        openReplay: (replay) => set({ replay }),
        seenTips: [],
        tipsOff: false,
        seeTip: (id) => set({ seenTips: get().seenTips.includes(id) ? get().seenTips : [...get().seenTips, id] }),
        setTipsOff: (off) => set({ tipsOff: off }),
        resetTips: () => set({ seenTips: [], tipsOff: false }),
        go: (screen) => {
          // Un stage pas fini se termine avant le match : l'adjoint joue les séances qui restent (voir core/camp.ts).
          if (screen === 'match' && get().game?.camp) update((g) => finishCamp(g), () => 'match');
          // Une trêve internationale pas encore jouée : elle a lieu avant le coup d'envoi (voir core/intl.ts).
          else if (screen === 'match' && get().game && intlOf(get().game!) && !intlOf(get().game!)!.done) update((g) => void playIntl(g), () => 'match');
          // Ouvrir une section, c'est (sur téléphone) revenir à ses tuiles ; ouvrir une de ses pages, c'est les quitter.
          else set({ screen, hub: { ...get().hub, [screen]: true } });
        },
        sub: {},
        hub: {},
        goSub: (screen, sub) => set({ screen, sub: { ...get().sub, [screen]: sub }, hub: { ...get().hub, [screen]: false } }),
        // Une nouvelle carrière : un monde de quatre pays (voir countries.ts), le sien choisi ensuite sur l'écran des clubs.
        startCareer: () => {
          // « Générer d'autres clubs » garde le pays déjà choisi.
          const cur = get().game;
          const home = cur && cur.userClubId < 0 ? (cur.countries?.[0] ?? 'fr') : 'fr';
          set({ game: createWorld(Date.now() & 0x7fffffff, home, { abroad: true }), screen: 'club' });
        },
        pickCountry: (country) => {
          const g = get().game;
          const slot = g && g.userClubId < 0 ? countriesOf(g).indexOf(country) : -1;
          if (slot <= 0) return;
          // Le même monde, retouches comprises (voir l'éditeur), avec ce pays comme le sien.
          update((w) => moveHome(w, slot));
        },
        chooseClub: (clubId, difficulty = 'normal') => {
          set({ careerId: newCareerId() });
          // Le premier match se joue tout de suite : la gestion viendra après, une partie à la fois.
          update(
            (g) => {
              startCareer(g, clubId, difficulty);
              g.clubs[clubId].lineup = validLineup(g, g.clubs[clubId]);
            },
            () => 'match',
          );
        },
        setTactic: (t) =>
          update((g) => {
            const club = g.clubs[g.userClubId];
            if (t.formation !== club.tactic.formation) {
              // On garde les mêmes 11 joueurs et on les replace dans la nouvelle formation.
              const ids = new Set(validLineup(g, club));
              club.lineup = autoLineup(squadOf(g, club.id).filter((p) => ids.has(p.id)), t.formation);
            }
            // Le vestiaire réagit au choix d'un nouveau capitaine (voir dressing.ts).
            const captain = clubCaptain(g);
            // Les consignes restent celles affichées, même si le style change ensuite.
            club.tactic = { ...t, orders: t.orders ?? ordersOf(club.tactic) };
            if (t.captain !== undefined) captainChosen(g, captain, clubCaptain(g));
          }),
        movePlayer: (i, spot, rank) =>
          update((g) => {
            const club = g.clubs[g.userClubId];
            const r = moveInTactic(club.tactic, validLineup(g, club), i, spot, rank);
            if (typeof r === 'string') return;
            club.tactic = r.tactic;
            club.lineup = r.on;
          }),
        setLineup: (ids) => update((g) => void (g.clubs[g.userClubId].lineup = [...ids])),
        setMatchSquad: (on, subs) =>
          update((g) => {
            const club = g.clubs[g.userClubId];
            club.lineup = [...on];
            club.subs = [...subs];
          }),
        sheet: null,
        openSheet: (playerId) => set({ sheet: playerId }),
        closeSheet: () => set({ sheet: null }),
        commitRound: (uf, result) =>
          update(
            (g) => {
              if (uf.kind === 'cup') completeCupRound(g, { idx: uf.idx, result });
              else if (uf.kind === 'euro') completeEuroRound(g, { idx: uf.idx, result });
              else completeRound(g, { div: uf.div, idx: uf.idx, result });
              // La conférence de presse avant le prochain match, s'il compte.
              g.press = makePress(g);
            },
            (g) => (g.round >= ROUNDS ? 'season' : 'club'),
          ),
        nextSeason: (newClubId) =>
          update(
            (g) => {
              // Une Coupe des nations commencée se termine avant de tourner la page de la saison.
              if (nationsRunning(g)) playNations(g, playerMap(g));
              endSeason(g, { newClubId });
              // Une partie d'avant les autres pays les reçoit à l'intersaison (voir countries.ts).
              if (!g.abroad) addAbroad(g);
              g.clubs[g.userClubId].lineup = validLineup(g, g.clubs[g.userClubId]);
              g.press = makePress(g);
            },
            () => 'club',
          ),
        lend: (playerId) => update((g) => void lendPlayer(g, playerId)),
        borrowPlayer: (index) => update((g) => void borrowListing(g, index)),
        exerciseOption: (playerId) => update((g) => void exerciseOption(g, playerId)),
        buy: (index, split = false) =>
          update((g) => {
            buyListing(g, index, split);
            refreshBadges(g);
          }),
        pickReward: (index) =>
          update((g) => {
            applyReward(g, index);
            refreshBadges(g);
          }),
        answerStory: (choice) =>
          update((g) => {
            answerStory(g, choice);
            refreshBadges(g);
          }),
        playCamp: (drill, tier) => update((g) => void playCampSession(g, drill, tier)),
        campDest: (dest) => update((g) => void chooseDest(g, dest)),
        campTests: () => update((g) => void runCampTests(g)),
        campEvent: (choice) => update((g) => void resolveCampEvent(g, choice)),
        deadlineTick: () => update((g) => void advanceDeadline(g)),
        intlKeep: (id, keep) => update((g) => void setKeep(g, id, keep)),
        playIntl: () => update((g) => void playIntl(g)),
        autoCamp: () => update((g) => autoCamp(g)),
        finishCamp: () => update((g) => finishCamp(g)),
        signYouth: (index) =>
          update((g) => {
            signYouth(g, index);
            refreshBadges(g);
          }),
        sell: (playerId, sellOn) => update((g) => void sellNow(g, playerId, sellOn)),
        answerOffer: (answer, sellOn) => update((g) => void answerOffer(g, answer, sellOn)),
        swap: (theirId, myId, sellOn, complement) => update((g) => void proposeSwap(g, theirId, myId, sellOn, complement)),
        swapTarget: null,
        openSwap: (playerId) => set({ swapTarget: playerId, sheet: null }),
        closeSwap: () => set({ swapTarget: null }),
        upgrade: (key) =>
          update((g) => {
            upgradeBuilding(g, key);
            refreshBadges(g);
          }),
        treat: (playerId) => update((g) => void treatPlayer(g, playerId)),
        talk: (playerId) => update((g) => void tell(g, talkTo(g, playerId))),
        promise: (playerId) =>
          update((g) => {
            const p = g.players.find((x) => x.id === playerId);
            if (p && promiseTime(g, playerId)) tell(g, `Tu promets du temps de jeu à ${p.first} ${p.last} : il patiente, rassuré.`);
          }),
        promiseXi: (playerId) =>
          update((g) => {
            const p = g.players.find((x) => x.id === playerId);
            if (p && promiseStarter(g, playerId)) tell(g, `Tu promets une place de titulaire à ${p.first} ${p.last} : ${p.promiseXi!.need} matchs sur les ${p.promiseXi!.games} prochains.`);
          }),
        askBoard: (what) => update((g) => void askBoard(g, what)),
        friendlyId: null,
        challengeNews: null,
        incoming: null,
        setIncoming: (incoming) => set({ incoming }),
        launchChallenge: async (rule) => {
          const box: { msg: ChallengeMessage | null } = { msg: null };
          update((g) => void (box.msg = startChallenge(g, rule)));
          if (!box.msg) throw new Error('Aucune carrière en cours.');
          const sent = box.msg;
          const code = await encode(sent);
          update((g) => rememberCode(g, sent.id, code));
          set({ challengeNews: { kind: 'lance', id: sent.id } });
          return code;
        },
        openChallengeCode: async (code) => {
          const defis = (): Partial<Store> => ({ screen: 'trophy', sub: { ...get().sub, trophy: 'defis' } });
          try {
            const msg = await decode(code);
            const box: { got: Received } = { got: { what: 'inconnu' } };
            update((g) => void (box.got = receive(g, msg)));
            set({ ...defis(), challengeNews: { kind: box.got.what, id: box.got.rec?.id } });
          } catch (e) {
            set({ ...defis(), challengeNews: { kind: 'erreur', text: e instanceof LinkError ? e.message : 'Ce lien de défi n’a pas pu être lu.' } });
          }
        },
        playFriendly: (id) => set({ friendlyId: id, screen: 'friendly', challengeNews: null }),
        commitFriendly: async (id, result, pm) => {
          const box: { msg: ChallengeMessage | null } = { msg: null };
          update((g) => void (box.msg = completeFriendly(g, id, result, pm)));
          const msg = box.msg;
          const back: Partial<Store> = { screen: 'trophy', sub: { ...get().sub, trophy: 'defis' }, friendlyId: null };
          if (!msg) {
            set(back);
            return;
          }
          const code = await encode(msg);
          update((g) => rememberCode(g, id, code));
          set({ ...back, challengeNews: { kind: 'joue', id } });
        },
        clearChallengeNews: () => set({ challengeNews: null }),
        answerPress: (question, answer) => update((g) => void answerPress(g, question, answer)),
        answerMeeting: (answer) => update((g) => void answerMeeting(g, answer)),
        skipPress: () => update((g) => skipPress(g)),
        acceptNational: (countryId) => update((g) => void acceptNational(g, countryId)),
        playNations: () => update((g) => void playNations(g, playerMap(g))),
        commitNations: (result) =>
          update(
            (g) => void completeNationsMatch(g, result),
            () => 'season',
          ),
        setDelegate: (key, on) => update((g) => void setDelegate(g, key, on)),
        pickNational: (ids) => update((g) => void setNationalPicks(g, ids)),
        build: (kind) =>
          update((g) => {
            startWorks(g, kind);
            refreshBadges(g);
          }),
        borrow: (amount, plan) => update((g) => void borrow(g, amount, plan)),
        repayLoan: () => update((g) => void repayLoan(g)),
        renew: (playerId, years, mode, options = {}) =>
          update((g) => {
            const p = g.players.find((x) => x.id === playerId);
            const res = renew(g, playerId, years, mode, options);
            if (!p || res === 'impossible') return;
            tell(
              g,
              res === 'signed'
                ? `${p.first} ${p.last} prolonge jusqu'à la fin de la saison ${contractEnd(g, p)}, pour ${fmtMoney(p.wage ?? 0)} par journée${agentFee(p, p.wage ?? 0) > 0 ? ` ; commission de son agent : ${fmtMoney(agentFee(p, p.wage ?? 0))}` : ''}.`
                : `${p.first} ${p.last} refuse ton offre et se vexe : il demande davantage. Tu pourras refaire une offre après le prochain match.`,
            );
          }),
        setFocus: (playerId, focus) => update((g) => void setFocus(g, playerId, focus)),
        retrain: (playerId, to) => update((g) => void (to ? startRetrain(g, playerId, to) : stopRetrain(g, playerId))),
        signFree: (index) =>
          update((g) => {
            signFree(g, index);
            refreshBadges(g);
          }),
        sendScout: (country, pos, band, criteria, scoutId, standing) => update((g) => void startMission(g, country, pos, band, criteria, scoutId, standing)),
        setStanding: (scoutId, on) => update((g) => void setStanding(g, scoutId, on)),
        signFind: (index) =>
          update((g) => {
            signFind(g, index);
            refreshBadges(g);
          }),
        dropFind: (index) => update((g) => void dropFind(g, index)),
        hireStaff: (candidateId, replaceId) =>
          update((g) => {
            hire(g, candidateId, replaceId);
            refreshBadges(g);
          }),
        openAll: () => update((g) => openAll(g)),
        signSponsor: (offerId) => update((g) => void signSponsor(g, offerId)),
        negotiateSponsor: (offerId) => {
          let res = null as SponsorHaggle;
          update((g) => {
            res = negotiateSponsor(g, offerId);
          });
          return res;
        },
        setSession: (slot, key) => update((g) => void setSession(g, slot, key)),
        startStudy: (playerId, key) => update((g) => void startStudy(g, playerId, key)),
        stopStudy: (playerId) => update((g) => void stopStudy(g, playerId)),
        playSolo: (playerId, key) => update((g) => void playSolo(g, playerId, key)),
        hireTutor: (playerId) => update((g) => void hireTutor(g, playerId)),
        dismissStaff: (memberId) => update((g) => void dismiss(g, memberId)),
        trainStaff: (memberId, what) => update((g) => void startCourse(g, memberId, what)),
        momentLater: null,
        laterMoment: (key) => set({ momentLater: key }),
        openMoment: () => set({ momentLater: null, screen: 'club' }),
        inboxOpen: false,
        openInbox: () => set({ inboxOpen: true }),
        closeInbox: () => {
          set({ inboxOpen: false });
          // Les messages à traiter restent à traiter : seul un clic sur « Vu » ou sur leur action les retire.
          update((g) => markAllRead(g, false));
        },
        readMessage: (id) => update((g) => markRead(g, id)),
        setIdentity: (id) => update((g) => void setIdentity(g, g.userClubId, id)),
        // Avant la carrière, une retouche fait du monde de départ un monde fait à la main (voir Start.tsx).
        editClub: (clubId, id) => update((g) => void (setIdentity(g, clubId, id) && g.userClubId < 0 && (g.custom = true))),
        editPlayer: (playerId, edit) => update((g) => void (editPlayer(g, playerId, edit) && g.userClubId < 0 && (g.custom = true))),
        editBudgets: (clubId, b) => update((g) => void editBudgets(g, clubId, b)),
        editInfra: (b) => update((g) => void editInfra(g, b)),
        editStaff: (memberId, e) => update((g) => void editStaff(g, memberId, e)),
        setForSale: (playerId, on) => update((g) => void setForSale(g, playerId, on)),
        renameLeagues: (country, names) => update((g) => void (renameLeagues(g, country, names) && g.userClubId < 0 && (g.custom = true))),
        exportWorld: () => {
          const g = get().game!;
          const day = new Date().toISOString().slice(0, 10);
          return { name: `coach-express-monde-${day}.json`, text: JSON.stringify(toWorldFile(worldOf(g)), null, 1) };
        },
        importWorld: async (text) => {
          const game = worldGame(readWorldFile(text));
          // Une carrière en cours n'est pas perdue : elle part dans Mes carrières (un monde pas encore joué est remplacé).
          const err = await shelve();
          if (err) throw new WorldError(err);
          set({ game, screen: 'club', careerId: null, careers: listCareers(), sub: {} });
        },
        negotiateOffer: (ask, sellOn) => {
          let res = null as HaggleOutcome | null;
          update((g) => {
            res = negotiateOffer(g, ask, sellOn);
          });
          return res;
        },
        buyHaggle: null,
        openBuyHaggle: (source, index) => set({ buyHaggle: { source, index }, sheet: null }),
        closeBuyHaggle: () => set({ buyHaggle: null }),
        negotiateBuy: (source, index, ask) => {
          let res = null as HaggleOutcome | null;
          update((g) => {
            res = negotiateBuy(g, source, index, ask);
          });
          return res;
        },
        acceptSellerPrice: (source, index) => update((g) => void acceptSellerPrice(g, source, index)),
        negotiateSwap: (theirId, myId, sellOn, complement) => {
          let res = null as HaggleOutcome | null;
          update((g) => {
            res = negotiateSwap(g, theirId, myId, sellOn, complement);
          });
          return res;
        },
        saleTarget: null,
        openSale: (playerId) => {
          // Les grands clubs étrangers existent dès qu'on veut leur proposer un joueur.
          update((g) => ensureForeignClubs(g));
          set({ saleTarget: playerId, sheet: null });
        },
        closeSale: () => set({ saleTarget: null }),
        proposeSale: (playerId, clubId, price, sellOn) => {
          let res = null as ProposalResult | null;
          update((g) => {
            res = proposeSale(g, playerId, clubId, price, sellOn);
          });
          return res;
        },
        answerCounter: (accept) => update((g) => void answerCounter(g, accept)),
        readAll: () => update((g) => markAllRead(g)),
        exportSave: () => {
          const { game, sound } = get();
          return { name: saveFileName(game), text: JSON.stringify(toSaveFile({ game, sound }), null, 1) };
        },
        importSave: async (text) => {
          const { game, sound } = readSaveFile(text);
          // La carrière en cours n'est pas perdue : elle part dans Mes carrières.
          const err = await shelve();
          if (err) throw new SaveError(err);
          // Le jeu revient sur l'écran du club ; le message de réussite arrive dans la boîte de réception.
          if (game.userClubId >= 0) {
            tell(game, 'Partie reprise depuis ton fichier de sauvegarde.');
            // Un trophée oublié par une ancienne version du jeu se débloque à la reprise.
            refreshBadges(game);
          }
          set({ game, sound, screen: 'club', careerId: newCareerId(), careers: listCareers() });
        },
        quit: () => set({ game: null, screen: 'club' }),
        careerId: null,
        careers: CAPTURE === null ? listCareers() : [],
        newCareer: async () => {
          const err = await shelve();
          if (err) return err;
          set({ game: null, screen: 'club', careerId: null, careers: listCareers() });
          return null;
        },
        switchCareer: async (id) => {
          const err = await shelve();
          if (err) return err;
          try {
            const game = await takeCareer(id);
            game.notice = null;
            set({ game, screen: 'club', careerId: id, careers: listCareers(), sub: {} });
            return null;
          } catch (e) {
            set({ careers: listCareers() });
            return e instanceof Error ? e.message : 'Impossible de reprendre cette carrière.';
          }
        },
        deleteCareer: async (id) => {
          await removeCareer(id);
          set({ careers: listCareers() });
        },
      };
    },
    {
      // En mode capture (voir captureMode.ts), la vraie sauvegarde n'est ni lue ni écrite : une autre case, jamais relue.
      name: CAPTURE === null ? 'coach-express-sauvegarde' : 'coach-express-capture', skipHydration: CAPTURE !== null,
      version: SAVE_VERSION, migrate,
      partialize: (s) => ({ game: s.game, sound: s.sound, pitchView: s.pitchView, fx: s.fx, engine: s.engine, engineChosen: s.engineChosen, seenTips: s.seenTips, tipsOff: s.tipsOff, careerId: s.careerId }),
      // Le noyau spatial est devenu le moteur par défaut : un moteur enregistré sans avoir été choisi (l'ancien réglage
      // par défaut, le moteur par temps forts) cède la place au noyau. Un choix fait par le joueur est respecté.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Store>;
        const merged = { ...current, ...p };
        if (!p.engineChosen) merged.engine = 'spatial';
        return merged;
      },
    },
  ),
);
