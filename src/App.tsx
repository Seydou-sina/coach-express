import { useEffect, useRef } from 'react';
import { fmtMoney } from './core/economy';
import { standings } from './core/game';
import { DIV_NAMES, ROUNDS } from './core/world';
import { useStore, type Screen } from './store';
import { Crest, ordinal } from './ui/bits';
import { TrophyScreen } from './ui/hooksUi';
import { ManageScreen } from './ui/gestion';
import { MarketScreen } from './ui/manage';
import { MatchScreen } from './ui/MatchScreen';
import { PlayerSheet } from './ui/PlayerSheet';
import { ClubScreen, FixturesScreen, SeasonEnd, SquadScreen, TableScreen } from './ui/screens';
import { Start } from './ui/Start';
import { expiring } from './core/contracts';
import { WINTER_ROUND } from './core/hooks';
import { InstallButton } from './ui/InstallCard';
import { InboxButton, InboxDialog } from './ui/Inbox';
import { CoachTip } from './ui/tips';
import { SwapDialog } from './ui/swaps';
import { SaleDialog } from './ui/proposals';
import { BuyHaggleDialog } from './ui/haggle';

const TABS: { id: Screen; label: string }[] = [
  { id: 'club', label: 'Club' },
  { id: 'squad', label: 'Équipe' },
  { id: 'market', label: 'Marché' },
  { id: 'manage', label: 'Gestion' },
  { id: 'table', label: 'Classements' },
  { id: 'fixtures', label: 'Calendrier' },
  { id: 'trophy', label: 'Palmarès' },
];

export default function App() {
  const game = useStore((s) => s.game);
  const screen = useStore((s) => s.screen);
  const go = useStore((s) => s.go);
  const newCareer = useStore((s) => s.newCareer);
  const round = game?.round;
  const mainRef = useRef<HTMLElement>(null);

  // Chaque nouvel écran s'ouvre en haut.
  useEffect(() => {
    window.scrollTo(0, 0);
    mainRef.current?.scrollTo(0, 0);
  }, [screen, round]);

  if (!game || game.userClubId < 0) return <Start />;
  if (game.round >= ROUNDS) {
    return (
      <>
        <SeasonEnd />
        <CoachTip where="seasonEnd" />
      </>
    );
  }
  if (screen === 'match') {
    return (
      <>
        <MatchScreen />
        <CoachTip />
      </>
    );
  }

  const current: Screen = screen === 'season' ? 'club' : screen;
  const club = game.clubs[game.userClubId];
  const position = standings(game, club.division).findIndex((r) => r.clubId === club.id) + 1;

  const confirmNew = (): void => {
    if (!window.confirm(`Commencer une nouvelle carrière ? Celle avec ${club.name} est rangée dans « Mes carrières » (Gestion › Sauvegarde) : tu pourras la reprendre.`)) return;
    const err = newCareer();
    if (err) window.alert(err);
  };

  return (
    <div className="shell">
      <header className="top">
        <Crest club={club} size={36} />
        <div className="top-text">
          <h1>{club.name}</h1>
          <p className="muted small">
            Saison {game.season} · {DIV_NAMES[club.division]} · {ordinal(position)} · journée {Math.min(game.round + 1, ROUNDS)}/{ROUNDS}
          </p>
        </div>
        <nav className="nav" aria-label="Sections du jeu">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={t.id === current ? 'nav-btn is-on' : 'nav-btn'}
              aria-current={t.id === current ? 'page' : undefined}
              onClick={() => go(t.id)}
            >
              {t.label}
              {((t.id === 'market' && (game.offer || game.scouting.finds.length > 0)) ||
                (t.id === 'squad' && game.round >= WINTER_ROUND && expiring(game).length > 0) || (t.id === 'manage' && game.youth.length > 0) || (t.id === 'club' && (game.rewards || game.story))) && (
                <span
                  className="nav-dot"
                  role="img"
                  aria-label={t.id === 'market' ? 'une offre ou un rapport du scout à étudier' : t.id === 'squad' ? 'des contrats à prolonger' : t.id === 'manage' ? 'des jeunes à signer' : 'une décision à prendre'}
                />
              )}
            </button>
          ))}
        </nav>
        <p className="top-cash" title="La caisse du club">
          <span className="muted small">Caisse</span>
          <strong className={game.cash < 0 ? 'money-bad' : 'cash'}>{fmtMoney(game.cash)}</strong>
        </p>
        <InboxButton />
        <InstallButton />
        <button type="button" className="btn btn-quiet btn-small" onClick={confirmNew}>
          Nouvelle carrière
        </button>
      </header>
      <main className="main" ref={mainRef}>
        {current === 'club' && <ClubScreen />}
        {current === 'squad' && <SquadScreen />}
        {current === 'market' && <MarketScreen />}
        {current === 'manage' && <ManageScreen />}
        {current === 'table' && <TableScreen />}
        {current === 'fixtures' && <FixturesScreen />}
        {current === 'trophy' && <TrophyScreen />}
      </main>
      <CoachTip />
      <InboxDialog />
      <PlayerSheet />
      <SwapDialog />
      <SaleDialog />
      <BuyHaggleDialog />
    </div>
  );
}
