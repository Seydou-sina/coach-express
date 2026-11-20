import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { emptyCup } from './core/cup';
import { answerOffer, buyListing, hireStaff, initCareer, sellNow, signYouth, upgradeBuilding } from './core/economy';
import { completeCupRound, completeRound, endSeason, squadOf, startCareer, validLineup, type UserFixture } from './core/game';
import { answerStory, applyReward, initHooks, refreshBadges } from './core/hooks';
import type { MatchResult } from './core/match';
import { autoLineup } from './core/ratings';
import type { BuildingKey, Game, StaffKey, Tactic } from './core/types';
import { createWorld, ROUNDS } from './core/world';

export type Screen = 'club' | 'squad' | 'market' | 'manage' | 'table' | 'fixtures' | 'trophy' | 'match' | 'season';

interface Store {
  game: Game | null;
  screen: Screen;
  /** Sons du match activés. */
  sound: boolean;
  toggleSound: () => void;
  go: (s: Screen) => void;
  /** Crée un nouveau monde ; le joueur choisit ensuite son club. */
  startCareer: () => void;
  chooseClub: (clubId: number) => void;
  setTactic: (t: Tactic) => void;
  setLineup: (ids: number[]) => void;
  /** Enregistre le match du joueur et simule le reste de la journée. */
  commitRound: (uf: UserFixture, result: MatchResult) => void;
  nextSeason: () => void;
  buy: (index: number) => void;
  signYouth: (index: number) => void;
  sell: (playerId: number) => void;
  answerOffer: (answer: 'accept' | 'refuse' | 'counter') => void;
  upgrade: (key: BuildingKey) => void;
  hire: (key: StaffKey) => void;
  dismissNotice: () => void;
  pickReward: (index: number) => void;
  answerStory: (choice: 'a' | 'b') => void;
  quit: () => void;
}

/** Complète une sauvegarde faite avant l'arrivée de la caisse, du marché et des bâtiments. */
function migrate(state: unknown, version: number): unknown {
  const s = state as { game?: Game | null };
  if (version < 2 && s?.game) {
    const g = s.game;
    g.market = [];
    g.youth = [];
    g.offer = null;
    g.report = null;
    g.notice = null;
    g.cash = 0;
    g.buildings = { stade: 1, entrainement: 1, formation: 1 };
    if (g.userClubId >= 0) initCareer(g, g.userClubId);
  }
  if (version < 3 && s?.game) {
    // Sauvegarde d'avant le rival, les supporters, les récompenses et les trophées.
    const g = s.game;
    initHooks(g);
  }
  if (version < 4 && s?.game) {
    // Sauvegarde d'avant la coupe et le staff : la coupe commencera à la saison suivante.
    const g = s.game;
    g.version = 4;
    g.cup = emptyCup();
    g.cupWins = [];
    g.staff = { adjoint: 0, recruteur: 0, kine: 0 };
  }
  return s;
}

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const update = (fn: (g: Game) => void, screen?: (g: Game) => Screen): void => {
        const cur = get().game;
        if (!cur) return;
        const g = structuredClone(cur);
        fn(g);
        set(screen ? { game: g, screen: screen(g) } : { game: g });
      };

      return {
        game: null,
        screen: 'club',
        sound: true,
        toggleSound: () => set({ sound: !get().sound }),
        go: (screen) => set({ screen }),
        startCareer: () => set({ game: createWorld(Date.now() & 0x7fffffff), screen: 'club' }),
        chooseClub: (clubId) =>
          update((g) => {
            startCareer(g, clubId);
            g.clubs[clubId].lineup = validLineup(g, g.clubs[clubId]);
          }),
        setTactic: (t) =>
          update((g) => {
            const club = g.clubs[g.userClubId];
            if (t.formation !== club.tactic.formation) {
              // On garde les mêmes 11 joueurs et on les replace dans la nouvelle formation.
              const ids = new Set(validLineup(g, club));
              club.lineup = autoLineup(squadOf(g, club.id).filter((p) => ids.has(p.id)), t.formation);
            }
            club.tactic = { ...t };
          }),
        setLineup: (ids) => update((g) => void (g.clubs[g.userClubId].lineup = [...ids])),
        commitRound: (uf, result) =>
          update(
            (g) =>
              uf.kind === 'cup'
                ? completeCupRound(g, { idx: uf.idx, result })
                : completeRound(g, { div: uf.div, idx: uf.idx, result }),
            (g) => (g.round >= ROUNDS ? 'season' : 'club'),
          ),
        nextSeason: () =>
          update(
            (g) => {
              endSeason(g);
              g.clubs[g.userClubId].lineup = validLineup(g, g.clubs[g.userClubId]);
            },
            () => 'club',
          ),
        buy: (index) =>
          update((g) => {
            buyListing(g, index);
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
        signYouth: (index) => update((g) => void signYouth(g, index)),
        sell: (playerId) => update((g) => void sellNow(g, playerId)),
        answerOffer: (answer) => update((g) => void answerOffer(g, answer)),
        upgrade: (key) =>
          update((g) => {
            upgradeBuilding(g, key);
            refreshBadges(g);
          }),
        hire: (key) => update((g) => void hireStaff(g, key)),
        dismissNotice: () => update((g) => void (g.notice = null)),
        quit: () => set({ game: null, screen: 'club' }),
      };
    },
    { name: 'coach-express-sauvegarde', version: 4, migrate, partialize: (s) => ({ game: s.game, sound: s.sound }) },
  ),
);
