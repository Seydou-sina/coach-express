import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { fmtMoney } from './core/values';
import { standings } from './core/league';
import { ROUNDS } from './core/world';
import { useStore, type Screen } from './store';
import { CountUp, Crest, ordinal } from './ui/bits';
import { TrophyScreen } from './ui/hooksUi';
import { ManageScreen } from './ui/gestion';
import { MarketScreen } from './ui/marche';
import { nationsFixture } from './core/coach';
import { PlayerSheet } from './ui/PlayerSheet';
import { CompetitionsScreen } from './ui/competitions';
import { StaffScreen } from './ui/staffScreen';
import { PartieScreen } from './ui/partie';
import { ClubScreen } from './ui/club';
import { SquadScreen } from './ui/equipe';
import { SeasonEnd } from './ui/finDeSaison';
import { Start } from './ui/Start';
import { expiring } from './core/contracts';
import { WINTER_ROUND } from './core/hooks';
import { InstallButton } from './ui/InstallCard';
import { InboxButton, InboxDialog } from './ui/Inbox';
import { MomentDialog } from './ui/moment';
import { isSection, SectionHub, useHub } from './ui/sections';
import { CoachTip } from './ui/tips';
import { SwapDialog } from './ui/swaps';
import { SaleDialog } from './ui/proposals';
import { BuyHaggleDialog } from './ui/haggle';
import { clubTheme } from './core/identity';
import { screenOpen } from './core/unlocks';
import { codeIn } from './core/challenge';
import { homeCountry, leagueName } from './core/countries';

/**
 * Un lien de défi ouvert (voir challenge.ts) : son code est retiré de l'adresse (pour ne pas le relire en rechargeant
 * la page), et mis de côté jusqu'à ce qu'une carrière soit en cours. Si le jeu est déjà ouvert, ouvrir un autre lien
 * ne change que la fin de l'adresse : on l'écoute aussi.
 */
function useChallengeLinks(ready: boolean): void {
  const incoming = useStore((s) => s.incoming);
  const setIncoming = useStore((s) => s.setIncoming);
  const openChallengeCode = useStore((s) => s.openChallengeCode);
  useEffect(() => {
    const read = (): void => {
      const code = codeIn(window.location.hash);
      if (!code) return;
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setIncoming(code);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [setIncoming]);
  useEffect(() => {
    if (!incoming || !ready) return;
    setIncoming(null);
    void openChallengeCode(incoming);
  }, [incoming, ready, setIncoming, openChallengeCode]);
}

// Le match (son écran, le noyau spatial, le terrain) et la relecture ne sont téléchargés qu'à leur première ouverture :
// le jeu démarre plus vite. Une fois l'application installée, ils sont déjà dans le cache (voir public/sw.js).
const MatchScreen = lazy(() => import('./ui/MatchScreen').then((m) => ({ default: m.MatchScreen })));
const NationsMatchScreen = lazy(() => import('./ui/MatchScreen').then((m) => ({ default: m.NationsMatchScreen })));
const FriendlyMatchScreen = lazy(() => import('./ui/MatchScreen').then((m) => ({ default: m.FriendlyMatchScreen })));
const ReplayScreen = lazy(() => import('./ui/ReplayScreen').then((m) => ({ default: m.ReplayScreen })));

/** En attendant qu'un écran téléchargé à la demande arrive. */
function Loading({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="page">
          <p className="muted" role="status">
            Chargement du match…
          </p>
        </main>
      }
    >
      {children}
    </Suspense>
  );
}

/** Les couleurs du club habillent toute l'interface (onglets, boutons, liseré de l'en-tête, maillots). */
function useClubColors(colors: [string, string] | undefined): void {
  const key = colors?.join(',');
  useEffect(() => {
    const root = document.documentElement.style;
    const names = ['--club', '--club-ink', '--club-glow', '--club-1', '--club-2'];
    if (!colors) {
      for (const n of names) root.removeProperty(n);
      return;
    }
    const t = clubTheme(colors);
    [t.accent, t.ink, t.glow, t.c1, t.c2].forEach((v, i) => root.setProperty(names[i], v));
  }, [key]);
}

/** Les pictogrammes des onglets (barre du bas sur téléphone), tracés au trait. */
const NAV_ICONS: Record<string, string> = {
  club: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  squad: 'M8 4l-5 3 2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-2.5 3-4 3S9 6 8 4z',
  staff: 'M3 10h11a5 5 0 1 1-4.500 7L3 14zM14 10V7h4',
  market: 'M4 8h13l-3-3M20 16H7l3 3',
  manage: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  table: 'M4 6h16M4 12h16M4 18h16M8 3v18',
  fixtures: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8',
};

/** Le pictogramme du bouton Partie : un engrenage. */
const PARTIE_ICON =
  'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM12 2.5l1.6 2.3 2.7-.7.7 2.7 2.5 1.2-1 2.6 1 2.6-2.5 1.2-.7 2.7-2.7-.7L12 21.5l-1.6-2.3-2.7.7-.7-2.7-2.5-1.2 1-2.6-1-2.6 2.5-1.2.7-2.7 2.7.7z';

function NavIcon({ id }: { id: string }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d={NAV_ICONS[id]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const TABS: { id: Screen; label: string; short?: string }[] = [
  { id: 'club', label: 'Club' },
  { id: 'squad', label: 'Équipe' },
  { id: 'market', label: 'Marché' },
  { id: 'staff', label: 'Staff' },
  { id: 'manage', label: 'Gestion' },
  { id: 'table', label: 'Compétitions', short: 'Compét.' },
  { id: 'trophy', label: 'Palmarès' },
];

export default function App() {
  const game = useStore((s) => s.game);
  const screen = useStore((s) => s.screen);
  const go = useStore((s) => s.go);
  const replay = useStore((s) => s.replay);
  const openReplay = useStore((s) => s.openReplay);
  const round = game?.round;
  const mainRef = useRef<HTMLElement>(null);
  // Sur téléphone, une section s'ouvre sur ses tuiles (voir ui/sections.tsx).
  const hub = useHub(screen === 'season' ? 'club' : screen);
  useClubColors(game && game.userClubId >= 0 ? game.clubs[game.userClubId].colors : undefined);
  // Un défi se relève pendant la saison : pas avant d'avoir choisi son club, ni pendant le bilan de fin de saison.
  useChallengeLinks(!!game && game.userClubId >= 0 && game.round < ROUNDS);

  // Chaque nouvel écran s'ouvre en haut.
  useEffect(() => {
    window.scrollTo(0, 0);
    mainRef.current?.scrollTo(0, 0);
  }, [screen, round, hub]);

  // Un match ouvert depuis un fichier se revoit par-dessus tout le reste, même sans carrière en cours.
  if (replay) {
    return (
      <Loading>
        <ReplayScreen key={replay.match.title + replay.match.duration} file={replay} onClose={() => openReplay(null)} closeLabel="Fermer la relecture" />
      </Loading>
    );
  }
  if (!game || game.userClubId < 0) return <Start />;
  // Fin de saison : un match de la Coupe des nations, dirigé par le sélectionneur.
  if (game.round >= ROUNDS && screen === 'nations' && nationsFixture(game)) {
    return (
      <>
        <Loading>
          <NationsMatchScreen />
        </Loading>
        <CoachTip />
      </>
    );
  }
  if (game.round >= ROUNDS) {
    return (
      <>
        <SeasonEnd />
        <CoachTip where="seasonEnd" />
      </>
    );
  }
  if (screen === 'friendly') {
    return (
      <Loading>
        <FriendlyMatchScreen />
      </Loading>
    );
  }
  if (screen === 'match') {
    return (
      <>
        <Loading>
          <MatchScreen />
        </Loading>
        <CoachTip />
      </>
    );
  }

  const current: Screen = screen === 'season' ? 'club' : screen;
  const club = game.clubs[game.userClubId];
  const position = standings(game, club.division).findIndex((r) => r.clubId === club.id) + 1;

  return (
    <div className="shell">
      <header className="top">
        <Crest club={club} size={36} />
        <div className="top-text">
          <h1>{club.name}</h1>
          <p className="muted small">
            Saison {game.season} · {leagueName(game, club.division)}{game.abroad ? ` · ${homeCountry(game).name}` : ''} · {ordinal(position)} · journée {Math.min(game.round + 1, ROUNDS)}/{ROUNDS}
          </p>
        </div>
        <nav className="nav" aria-label="Sections du jeu">
          {TABS.filter((t) => screenOpen(game, t.id) || t.id === current).map((t) => (
            <button
              key={t.id}
              type="button"
              className={t.id === current ? 'nav-btn is-on' : 'nav-btn'}
              aria-current={t.id === current ? 'page' : undefined}
              onClick={() => go(t.id)}
            >
              <NavIcon id={t.id} />
              <span className="nav-label">{t.label}</span>
              {t.short && <span className="nav-short">{t.short}</span>}
              {((t.id === 'market' && (game.offer || game.scouting.finds.length > 0)) ||
                (t.id === 'squad' && game.round >= WINTER_ROUND && expiring(game).length > 0) || (t.id === 'staff' && game.youth.length > 0) || (t.id === 'club' && (game.rewards || game.story || game.camp))) && (
                <span
                  className="nav-dot"
                  role="img"
                  aria-label={t.id === 'market' ? 'une offre ou un rapport du scout à étudier' : t.id === 'squad' ? 'des contrats à prolonger' : t.id === 'staff' ? 'des jeunes à signer' : 'une décision à prendre'}
                />
              )}
            </button>
          ))}
        </nav>
        <p className="top-cash" title="La caisse du club">
          <span className="muted small">Caisse</span>
          <strong className={game.cash < 0 ? 'money-bad' : 'cash'}>
            <CountUp id="caisse" value={game.cash} format={fmtMoney} />
          </strong>
        </p>
        <InboxButton />
        <button
          type="button"
          className={current === 'partie' ? 'btn btn-small partie-btn is-on' : 'btn btn-small partie-btn'}
          aria-current={current === 'partie' ? 'page' : undefined}
          onClick={() => go('partie')}
          title="Sauvegarde, identité du club, éditeur du monde"
        >
          <svg className="partie-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d={PARTIE_ICON} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Partie
        </button>
        <InstallButton />
      </header>
      {/* Chaque écran arrive en fondu (rien si le système demande de réduire les animations). */}
      <main key={current} className="main ds-screen" ref={mainRef}>
        {current === 'club' && <ClubScreen />}
        {hub && isSection(current) && <SectionHub screen={current} />}
        {!hub && current === 'squad' && <SquadScreen />}
        {!hub && current === 'market' && <MarketScreen />}
        {!hub && current === 'staff' && <StaffScreen />}
        {!hub && current === 'manage' && <ManageScreen />}
        {!hub && current === 'table' && <CompetitionsScreen />}
        {!hub && current === 'trophy' && <TrophyScreen />}
        {!hub && current === 'partie' && <PartieScreen />}
      </main>
      <CoachTip />
      <InboxDialog />
      <MomentDialog />
      <PlayerSheet />
      <SwapDialog />
      <SaleDialog />
      <BuyHaggleDialog />
    </div>
  );
}
