// L'écran Gestion, découpé en sous-onglets : un sujet par page.
// Finances (l'argent), Stade (recettes et supporters), Entraînement (progrès, staff d'entraînement),
// Centre médical (blessés, soins, équipe médicale), Centre de formation (jeunes, encadrement) et Sauvegarde.

import {
  DIFFICULTY, DIFFICULTY_LABEL, difficultyOf,
  BUILDING_LABEL, buildingEffect, careCost, careLeft, careSlots, fmtMoney, homeGate, MAX_LEVEL, resultBonus, REVEAL_APPS, seasonPrize, sponsorIncome, SQUAD_MAX,
  staffWages, upgradeCost, upkeep, wageBill, wageOf,
} from '../core/economy';
import { DeptCard } from './staff';
import { IntensityCard } from './gauge';
import { SponsorsPage } from './sponsors';
import { ValueCard } from './owner';
import { subOpen } from '../core/unlocks';
import { ultimatumOf } from '../core/owner';
import { jerseyIncome, jerseyStars, tvFixed, tvShowcase, wageBudget, wageRoom } from '../core/finances';
import { sponsorsWaiting } from '../core/sponsors';
import { squadOf, standings } from '../core/game';
import { ovr, POS_LABEL } from '../core/ratings';
import type { BuildingKey, Game } from '../core/types';
import { DelegateCard } from './assistant';
import { useStore } from '../store';
import { ordinal, SubTabs } from './bits';
import { FansMeter } from './hooksUi';
import { PlayerLine, Potential, ReportCard } from './manage';
import { SaveCard } from './SaveCard';
import { InstallCard } from './InstallCard';
import { CareersCard } from './Careers';
import { TipsCard } from './tips';
import { BoardPage } from './board';
import { LoanCard, WorksCard } from './stadium';
import { capacityOf, crowdOf } from '../core/stadium';
import { STAT_LABEL, STATS } from '../core/development';
import type { Player, Pos, StatKey } from '../core/types';
import { IdentityPage } from './identity';
import { trustOf } from '../core/board';

type Tab = 'direction' | 'finances' | 'sponsors' | 'stade' | 'entrainement' | 'medical' | 'formation' | 'identite' | 'sauvegarde';

export function ManageScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.manage) as Tab | undefined) ?? 'finances';
  const goSub = useStore((s) => s.goSub);
  const items: { id: Tab; label: string; dot?: boolean }[] = [
    { id: 'direction', label: 'Direction', dot: trustOf(game) < ultimatumOf(game) },
    { id: 'finances', label: 'Finances' },
    { id: 'sponsors', label: 'Sponsors', dot: sponsorsWaiting(game) },
    { id: 'stade', label: 'Stade' },
    { id: 'entrainement', label: 'Entraînement' },
    { id: 'medical', label: 'Centre médical', dot: canTreat(game) },
    { id: 'formation', label: 'Centre de formation', dot: game.youth.length > 0 },
    { id: 'identite', label: 'Identité' },
    { id: 'sauvegarde', label: 'Sauvegarde' },
  ];
  return (
    <div className="subpage">
      <SubTabs items={items.filter((x) => subOpen(game, 'manage', x.id) || x.id === tab)} value={tab} onChange={(id) => goSub('manage', id)} label="Gestion du club" />
      {tab === 'direction' && <BoardPage game={game} />}
      {tab === 'finances' && <Finances game={game} />}
      {tab === 'sponsors' && <SponsorsPage game={game} />}
      {tab === 'stade' && <Stadium game={game} />}
      {tab === 'entrainement' && <Training game={game} />}
      {tab === 'medical' && <Medical game={game} />}
      {tab === 'formation' && <Academy game={game} />}
      {/* Une page neuve à chaque club (après un changement de club, le formulaire repart de son identité). */}
      {tab === 'identite' && <IdentityPage key={game.userClubId} game={game} />}
      {tab === 'sauvegarde' && (
        <div className="screen screen-save">
          <div className="col">
            <SaveCard />
            <CareersCard />
          </div>
          <div className="col">
            <section className="card">
              <h2>Ta partie</h2>
              <p>
                Difficulté : <strong>{DIFFICULTY_LABEL[difficultyOf(game)]}</strong>
              </p>
              <p className="muted small">{DIFFICULTY[difficultyOf(game)].text} Elle se choisit au début d'une carrière.</p>
            </section>
            <InstallCard />
            <TipsCard />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Bloc commun : un bâtiment (le staff de chaque service est dans staff.tsx) ----------

function Pips({ level, max }: { level: number; max: number }) {
  return (
    <span className="pips" role="img" aria-label={`Niveau ${level} sur ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < level ? 'pip is-on' : 'pip'} aria-hidden="true" />
      ))}
    </span>
  );
}

function BuildingCard({ game, kind, title }: { game: Game; kind: BuildingKey; title?: string }) {
  const upgrade = useStore((s) => s.upgrade);
  const level = game.buildings[kind];
  const cost = upgradeCost(level);
  const maxed = level >= MAX_LEVEL;
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title ?? BUILDING_LABEL[kind]}</h2>
        <Pips level={level} max={MAX_LEVEL} />
      </div>
      <p className="big-line">{buildingEffect(game, kind, level)}</p>
      {maxed ? (
        <p className="muted small">Niveau maximum atteint.</p>
      ) : (
        <>
          <p className="muted small">
            Au niveau {level + 1} : {buildingEffect(game, kind, level + 1)}
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" disabled={game.cash < cost} onClick={() => upgrade(kind)}>
              Améliorer · {fmtMoney(cost)}
            </button>
            {game.cash < cost && <span className="muted small">Il te manque {fmtMoney(Math.round((cost - game.cash) * 10) / 10)}.</span>}
          </div>
        </>
      )}
    </section>
  );
}

// ---------- Finances ----------

function Flow({ label, note, value, max, sign }: { label: string; note?: string; value: number; max: number; sign: '+' | '−' }) {
  return (
    <li className="flow">
      <span className="flow-label">
        {label}
        {note && <span className="muted small"> · {note}</span>}
      </span>
      <span className={`flow-bar ${sign === '+' ? 'flow-in' : 'flow-out'}`} aria-hidden="true">
        <span style={{ width: `${Math.max(2, (100 * value) / Math.max(1, max))}%` }} />
      </span>
      <strong className={sign === '+' ? 'money-good' : 'money-bad'}>
        {value > 0 ? sign : ''}
        {fmtMoney(value)}
      </strong>
    </li>
  );
}

function Finances({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const me = game.userClubId;
  const position = standings(game, game.clubs[me].division).findIndex((r) => r.clubId === me) + 1;
  const sponsor = sponsorIncome(game);
  const gate = homeGate(game);
  const win = resultBonus(game, 'win');
  const wages = wageBill(game);
  const staff = staffWages(game);
  const buildings = Math.max(0, Math.round((upkeep(game) - staff) * 10) / 10);
  const loan = game.loan?.perRound ?? 0;
  const tv = tvFixed(game);
  const showcase = tvShowcase(game);
  const jerseys = jerseyIncome(game);
  const stars = jerseyStars(game);
  const budget = wageBudget(game);
  const room = wageRoom(game);
  const frozen = game.wageBudget?.season === game.season && game.wageBudget.frozen;
  const max = Math.max(sponsor, gate, win, tv, jerseys, wages, staff, buildings, loan);
  // Une estimation simple : un match sur deux à domicile, une victoire sur deux, un match sur trois à l'affiche.
  const perRound = Math.round((sponsor + gate / 2 + win / 2 + tv + showcase / 3 + jerseys - wages - staff - buildings - loan) * 10) / 10;
  const topWages = squadOf(game, me)
    .sort((a, b) => wageOf(b) - wageOf(a));

  return (
    <div className="screen screen-fin">
      <div className="col">
        <section className="card">
          <h2>Caisse</h2>
          <p className={`cash-big ${game.cash < 0 ? 'money-bad' : ''}`}>{fmtMoney(game.cash)}</p>
          <dl className="ledger">
            <div>
              <dt>Solde moyen par journée</dt>
              <dd className={perRound >= 0 ? 'money-good' : 'money-bad'}>
                ≈ {perRound >= 0 ? '+' : ''}
                {fmtMoney(perRound)}
              </dd>
            </div>
            <div>
              <dt>Droits télé, part au classement (fin de saison, à ta place actuelle : {ordinal(position)})</dt>
              <dd>+{fmtMoney(seasonPrize(game, position))}</dd>
            </div>
          </dl>
          <details className="more">
            <summary>Comment la caisse évolue</summary>
            <p>
              Le solde moyen suppose un match sur deux à domicile et une victoire sur deux. Si la caisse est dans le rouge à la fin de la saison, la
              direction vend ton joueur le plus cher.
            </p>
          </details>
        </section>
        <ReportCard />
        <ValueCard game={game} />
      </div>

      <div className="col">
        <section className="card">
          <h2>Recettes et dépenses</h2>
          <h3 className="sub">Recettes</h3>
          <ul className="flows">
            <Flow label="Sponsors" note="chaque journée" value={sponsor} max={max} sign="+" />
            <Flow label="Billetterie" note="match à domicile" value={gate} max={max} sign="+" />
            <Flow label="Prime de victoire" note="derby ×2" value={win} max={max} sign="+" />
            <Flow label="Droits télé" note={`chaque journée, +${fmtMoney(showcase)} si le match est à l'affiche`} value={tv} max={max} sign="+" />
            <Flow label="Maillots" note={stars.length > 0 ? `portés par ${stars.map((s) => s.p.last).join(', ')}` : 'aucune vedette'} value={jerseys} max={max} sign="+" />
          </ul>
          <h3 className="sub">Dépenses, chaque journée</h3>
          <ul className="flows">
            <Flow label="Salaires des joueurs" value={wages} max={max} sign="−" />
            <Flow label="Salaires du staff" value={staff} max={max} sign="−" />
            <Flow label="Entretien des bâtiments" value={buildings} max={max} sign="−" />
            {loan > 0 && <Flow label="Emprunt" note={`encore ${game.loan!.left} j.`} value={loan} max={max} sign="−" />}
          </ul>
        </section>
        <LoanCard game={game} />
        <section className="card">
          <h2>Budget de salaires</h2>
          <dl className="ledger">
            <div>
              <dt>Fixé par la direction pour la saison</dt>
              <dd>{fmtMoney(budget)} par journée</dd>
            </div>
            <div>
              <dt>Masse salariale des joueurs</dt>
              <dd>{fmtMoney(wages)} par journée</dd>
            </div>
            <div>
              <dt>Marge pour une recrue</dt>
              <dd className={room > 0.05 ? 'money-good' : 'money-bad'}>{room > 0.05 ? `${fmtMoney(room)} de salaire par journée` : 'aucune'}</dd>
            </div>
          </dl>
          <p className="muted small">
            {frozen
              ? 'La masse salariale dépassait ce que la direction peut payer : elle l’a gelée à ce niveau. Pas de nouvelle recrue sans départ.'
              : 'La direction refuse toute arrivée (achat, joueur libre, prêt, échange) qui ferait dépasser ce budget. Il est fixé à chaque reprise d’après les recettes attendues, et monte quand tu signes un meilleur sponsor ; un propriétaire l’élargit.'}
          </p>
          {stars.length > 0 && (
            <>
              <h3 className="sub">Les maillots les plus vendus</h3>
              <ol className="scorers">
                {stars.map(({ p, amount }) => (
                  <li key={p.id}>
                    <span className="scorer-name">
                      <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                        {p.first[0]}. {p.last}
                      </button>{' '}
                      <span className="muted">· niveau {ovr(p)}, {p.goals} but{p.goals > 1 ? 's' : ''}</span>
                    </span>
                    <strong className="money-good">+{fmtMoney(amount)}/j.</strong>
                  </li>
                ))}
              </ol>
              <p className="muted small">Ce sont tes vedettes qui font vendre les maillots : vendre la star, c’est aussi perdre ces ventes.</p>
            </>
          )}
        </section>
      </div>

      <div className="col">
        <section className="card fill">
          <h2>Masse salariale</h2>
          <p className="muted small">Les salaires de l'effectif ({topWages.length} joueurs), du plus gros au plus petit : {fmtMoney(Math.round(topWages.reduce((s, p) => s + wageOf(p), 0) * 10) / 10)} par journée.</p>
          <ol className="scorers">
            {topWages.map((p) => (
              <li key={p.id}>
                <span className="scorer-name">
                  <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                    {p.first[0]}. {p.last}
                  </button>{' '}
                  <span className="muted">· {POS_LABEL[p.pos]}, niveau {ovr(p)}</span>
                </span>
                <strong>{fmtMoney(wageOf(p))}</strong>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

// ---------- Stade ----------

/** Un stade vu du dessus : les tribunes construites s'ajoutent avec le niveau, et se remplissent avec l'humeur des supporters. */
function StadiumView({ game }: { game: Game }) {
  const club = game.clubs[game.userClubId];
  const [c1, c2] = club.colors;
  const level = game.buildings.stade;
  const stands = [
    { x: 55, y: 24, w: 90, h: 13 },
    { x: 55, y: 93, w: 90, h: 13 },
    { x: 37, y: 40, w: 15, h: 50 },
    { x: 148, y: 40, w: 15, h: 50 },
    { x: 55, y: 8, w: 90, h: 13 },
    { x: 55, y: 109, w: 90, h: 13 },
    { x: 19, y: 40, w: 15, h: 50 },
    { x: 166, y: 40, w: 15, h: 50 },
  ];
  const built = [2, 4, 5, 6, 8][level - 1];
  // La part des sièges occupés un jour de match : elle suit l'humeur des supporters.
  const fill = Math.min(1, 0.4 + 0.55 * (game.fans / 100));
  const seat = (i: number, k: number): number => ((i * 7919 + k * 104729) % 1000) / 1000;
  const fans = [c1, c2, '#ffffff', c1];
  return (
    <svg className="stadium" viewBox="0 0 200 130" role="img" aria-label={`Stade de niveau ${level} sur ${MAX_LEVEL}, rempli à ${Math.round(fill * 100)} % un jour de match`}>
      <defs>
        <radialGradient id="flood" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff8dc" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#fff8dc" stopOpacity="0" />
        </radialGradient>
      </defs>
      {stands.map((s, i) =>
        i === built && game.works?.kind === 'stade' ? (
          <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx="2" fill="#ffc85733" stroke="#ffc857" strokeDasharray="4 2" strokeWidth="1.2" />
        ) : i < built ? (
          <g key={i}>
            <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="2" fill="#16241d" stroke={c1} strokeWidth="1" />
            {/* Les spectateurs : un point par groupe de sièges, aux couleurs du club. */}
            {Array.from({ length: Math.floor((s.w - 3) / 2.6) * Math.floor((s.h - 3) / 2.6) }, (_, k) => {
              const cols = Math.floor((s.w - 3) / 2.6);
              if (seat(i, k) > fill) return null;
              return <circle key={k} cx={s.x + 2.8 + (k % cols) * 2.6} cy={s.y + 2.8 + Math.floor(k / cols) * 2.6} r="0.95" fill={fans[(i + k) % 4]} opacity="0.85" />;
            })}
          </g>
        ) : (
          <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx="2" fill="none" stroke="#ffffff33" strokeDasharray="3 3" />
        ),
      )}
      {/* La pelouse tondue en bandes, et ses lignes. */}
      {Array.from({ length: 10 }, (_, k) => (
        <rect key={k} x={55 + k * 9} y="40" width="9" height="50" fill={k % 2 ? '#1d7542' : '#23864c'} />
      ))}
      <rect x="55" y="40" width="90" height="50" rx="1" fill="none" stroke="#ffffffaa" strokeWidth="0.8" />
      <line x1="100" y1="40" x2="100" y2="90" stroke="#ffffffaa" strokeWidth="0.8" />
      <circle cx="100" cy="65" r="8" fill="none" stroke="#ffffffaa" strokeWidth="0.8" />
      <rect x="55" y="54" width="12" height="22" fill="none" stroke="#ffffffaa" strokeWidth="0.8" />
      <rect x="133" y="54" width="12" height="22" fill="none" stroke="#ffffffaa" strokeWidth="0.8" />
      {/* Les quatre pylônes d'éclairage. */}
      {[
        [10, 6],
        [190, 6],
        [10, 124],
        [190, 124],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="16" fill="url(#flood)" />
          <rect x={x - 3} y={y - 2} width="6" height="4" rx="1" fill="#fff8dc" />
        </g>
      ))}
    </svg>
  );
}

function Stadium({ game }: { game: Game }) {
  const rival = game.rivalId >= 0 ? game.clubs[game.rivalId] : null;
  return (
    <div className="screen screen-stade">
      <div className="col">
        <section className="card">
          <h2>{game.clubs[game.userClubId].name} : ton stade</h2>
          <StadiumView game={game} />
          <dl className="stadium-facts">
            <div>
              <dt>Places</dt>
              <dd>{capacityOf(game).toLocaleString('fr-FR')}</dd>
            </div>
            <div>
              <dt>Prochain match à domicile</dt>
              <dd>{crowdOf(game, true, false).toLocaleString('fr-FR')} spectateurs</dd>
            </div>
            {rival && (
              <div>
                <dt>Derby</dt>
                <dd>{crowdOf(game, true, true).toLocaleString('fr-FR')}</dd>
              </div>
            )}
          </dl>
          <p className="muted small">
            Les pointillés montrent les tribunes que tu peux encore construire
            {game.works?.kind === 'stade' ? ', la tribune orange est en travaux' : ''}.
          </p>
        </section>
      </div>
      <div className="col">
        <WorksCard game={game} />
        <section className="card">
          <h2>Supporters</h2>
          <FansMeter game={game} />
          <dl className="ledger">
            <div>
              <dt>Recette du prochain match à domicile</dt>
              <dd className="money-good">+{fmtMoney(homeGate(game))}</dd>
            </div>
            {rival && (
              <div>
                <dt>Derby contre {rival.name}</dt>
                <dd>humeur et prime × 2</dd>
              </div>
            )}
          </dl>
        </section>
      </div>
    </div>
  );
}

// ---------- Entraînement ----------

/** Le terrain d'entraînement : chaque joueur dans l'atelier de la note qu'il travaille en priorité, les autres au collectif. */
function Workshops({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const goSub = useStore((s) => s.goSub);
  const squad = squadOf(game, game.userClubId).sort((a, b) => ovr(b) - ovr(a));
  const groups: { key: StatKey | 'collectif'; label: string; players: Player[] }[] = [
    ...STATS.map((k) => ({ key: k, label: STAT_LABEL[k], players: squad.filter((p) => p.focus === k) })),
    { key: 'collectif' as const, label: 'Collectif', players: squad.filter((p) => !p.focus) },
  ];
  return (
    <section className="card training-card">
      <div className="card-head">
        <h2>Le terrain d'entraînement</h2>
        <button type="button" className="btn btn-small" onClick={() => goSub('squad', 'progression')}>
          Choisir les ateliers →
        </button>
      </div>
      <p className="muted small">Chaque joueur travaille la note choisie dans Équipe › Progression ; sans choix, il suit le collectif.</p>
      <div className="training">
        {groups.map((g) => (
          <div key={g.key} className={`workshop workshop-${g.key}`}>
            <h3>
              {g.label} <span className="muted">· {g.players.length}</span>
            </h3>
            <ul>
              {g.players.map((p) => (
                <li key={p.id}>
                  <button type="button" className={`trainee pos-${p.pos}`} onClick={() => openSheet(p.id)} title={`${p.first} ${p.last}, niveau ${ovr(p)}`}>
                    {p.first[0]}. {p.last}
                  </button>
                </li>
              ))}
              {g.players.length === 0 && <li className="muted small">Personne</li>}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Training({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const r = game.report && game.report.season === game.season ? game.report : null;
  const name = (id: number): string => {
    const p = game.players.find((x) => x.id === id);
    return p ? `${p.first[0]}. ${p.last}` : 'Joueur parti';
  };
  return (
    <div className="screen screen-two">
      <div className="col">
        <BuildingCard game={game} kind="entrainement" />
        <IntensityCard game={game} />
        <DeptCard game={game} dept="entrainement" />
        <DelegateCard game={game} />
        <section className="card">
          <h2>Derniers progrès</h2>
          {!r || r.gains.length === 0 ? (
            <p className="muted">Aucun joueur n'a progressé lors de la dernière journée.</p>
          ) : (
            <ul className="gains">
              {r.gains.map((x) => (
                <li key={x.playerId}>
                  <span aria-hidden="true" className="gain-star">★</span>{' '}
                  <button type="button" className="linklike" onClick={() => openSheet(x.playerId)}>
                    {name(x.playerId)}
                  </button>{' '}
                  <strong>+1</strong>
                  {x.coach && <span className="tag tag-good">grâce au préparateur</span>}
                </li>
              ))}
            </ul>
          )}
          <details className="more">
            <summary>Comment les joueurs progressent</summary>
            <p>
              Chaque joueur de 28 ans ou moins encore sous son potentiel a une jauge : l'entraînement de chaque journée et chaque match joué la
              remplissent, et pleine, il gagne un point. Jusqu'à 23 ans, elle se remplit trois fois plus vite ; un jeune à potentiel qui enchaîne
              les matchs va plus vite encore, un remplaçant qui ne joue pas avance lentement. Plus un joueur est fort, plus chaque point est long à
              venir. Le centre d'entraînement et l'intensité accélèrent le tout, et chaque préparateur fait progresser sa note plus vite.
            </p>
          </details>
        </section>
      </div>
      <div className="col">
        <Workshops game={game} />
      </div>
    </div>
  );
}

// ---------- Centre médical ----------

const LINES: [Pos, string][] = [
  ['G', 'Gardiens'],
  ['D', 'Défenseurs'],
  ['M', 'Milieux'],
  ['A', 'Attaquants'],
];

/** Le tableau des disponibilités : par ligne, qui peut jouer le prochain match et qui manque. */
function Availability({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const squad = squadOf(game, game.userClubId).sort((a, b) => ovr(b) - ovr(a));
  const out = (p: Player): string | null => ((p.out ?? 0) > 0 ? `blessé ${p.out} m.` : (p.banned ?? 0) > 0 ? 'suspendu' : null);
  return (
    <section className="card">
      <h2>Disponibles pour le prochain match</h2>
      <ul className="avail">
        {LINES.map(([pos, label]) => {
          const line = squad.filter((p) => p.pos === pos);
          const ok = line.filter((p) => !out(p)).length;
          return (
            <li key={pos}>
              <p className="avail-head">
                <span className={`pos-tag pos-${pos}`}>{pos}</span> {label}{' '}
                <strong className={ok < line.length ? 'money-bad' : 'money-good'}>
                  {ok}/{line.length}
                </strong>
              </p>
              <p className="avail-players">
                {line.map((p) => (
                  <button key={p.id} type="button" className={`avail-chip${out(p) ? ' is-out' : ''}`} onClick={() => openSheet(p.id)} title={out(p) ?? 'disponible'}>
                    {p.first[0]}. {p.last}
                    {out(p) ? <span className="sr-only"> ({out(p)})</span> : null}
                  </button>
                ))}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Un blessé peut être soigné tout de suite : sert à signaler la page. */
const canTreat = (g: Game): boolean =>
  careLeft(g) > 0 && g.cash >= careCost(g) && squadOf(g, g.userClubId).some((p) => (p.out ?? 0) > 0);

function Medical({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const treat = useStore((s) => s.treat);
  const go = useStore((s) => s.go);
  const mine = squadOf(game, game.userClubId);
  const injured = mine.filter((p) => (p.out ?? 0) > 0).sort((a, b) => ovr(b) - ovr(a));
  const banned = mine.filter((p) => (p.banned ?? 0) > 0);
  const warned = mine.filter((p) => (p.yellows ?? 0) === 2 && !p.banned);
  const slots = careSlots(game);
  const left = careLeft(game);
  const cost = careCost(game);
  return (
    <div className="screen screen-med">
      <div className="col">
        <BuildingCard game={game} kind="medical" />
        <DeptCard game={game} dept="medical" />
      </div>
      <div className="col">
        <section className="card fill">
          <div className="card-head">
            <h2>Infirmerie</h2>
            <p className="muted small">
              {slots === 0
                ? 'Pas de soins au niveau 1 du bâtiment'
                : `Soins disponibles : ${left} sur ${slots} · ${fmtMoney(cost)} le soin`}
            </p>
          </div>
          {injured.length === 0 ? (
            <p className="muted">Aucun blessé. Toute l'équipe peut jouer.</p>
          ) : (
            <ul className="patients">
              {injured.map((p) => (
                <li key={p.id}>
                  <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
                    {p.pos}
                  </span>
                  <span className="patient-name">
                    <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                      {p.first[0]}. {p.last}
                    </button>{' '}
                    <span className="muted small">niveau {ovr(p)}</span>
                  </span>
                  <span className="tag tag-bad">
                    absent {p.out} match{(p.out ?? 0) > 1 ? 's' : ''}
                  </span>
                  {slots > 0 && (
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={left <= 0 || game.cash < cost}
                      onClick={() => treat(p.id)}
                      aria-label={`Soigner ${p.first} ${p.last} pour ${fmtMoney(cost)} : un match d'absence en moins`}
                    >
                      Soigner · −1 match
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {slots > 0 && left === 0 && injured.length > 0 && (
            <p className="muted small">Tous les soins sont donnés : les prochains seront possibles après le prochain match.</p>
          )}
          {slots === 0 && injured.length > 0 && (
            <p className="muted small">Améliore le centre médical pour pouvoir soigner tes blessés et les faire revenir plus vite.</p>
          )}
          <details className="more">
            <summary>Comment marchent les soins</summary>
            <p>
              Un soin retire un match d'absence à un blessé. Le nombre de soins entre deux matchs dépend du niveau du centre médical. Le médecin
              chef raccourcit les absences et fait baisser le prix des soins, le kiné réduit le risque de blessure, et l'ostéopathe la fatigue en
              match.
            </p>
          </details>
        </section>
        <section className="card">
          <h2>Suspensions</h2>
          {banned.length === 0 ? (
            <p className="muted">Aucun joueur suspendu.</p>
          ) : (
            <ul className="absents">
              {banned.map((p) => (
                <li key={p.id}>
                  <span className={`pos-tag pos-${p.pos}`}>{p.pos}</span>
                  <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                    {p.first[0]}. {p.last}
                  </button>
                  <span className="tag tag-bad">
                    suspendu {p.banned} match{(p.banned ?? 0) > 1 ? 's' : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {warned.length > 0 && (
            <p className="muted small">Menacés de suspension (2 jaunes) : {warned.map((p) => p.last).join(', ')}.</p>
          )}
          <div className="actions">
            <button type="button" className="btn btn-small" onClick={() => go('squad')}>
              Revoir la composition
            </button>
          </div>
        </section>
      </div>
      <div className="col">
        <Availability game={game} />
      </div>
    </div>
  );
}

// ---------- Centre de formation ----------

function Academy({ game }: { game: Game }) {
  const sign = useStore((s) => s.signYouth);
  const openSheet = useStore((s) => s.openSheet);
  const mine = squadOf(game, game.userClubId);
  const full = mine.length >= SQUAD_MAX;
  const kids = mine.filter((p) => p.age <= 21).sort((a, b) => b.pot - a.pot);
  return (
    <div className="screen screen-form">
      <div className="col">
        <BuildingCard game={game} kind="formation" />
        <DeptCard game={game} dept="formation" />
      </div>
      <div className="col">
        <section className="card">
          <div className="card-head">
            <h2>Jeunes à signer</h2>
            <p className="muted small">
              Effectif : {mine.length}/{SQUAD_MAX}
            </p>
          </div>
          {game.youth.length === 0 ? (
            <p className="muted">Plus aucun jeune à signer cette saison. Les prochains arrivent à la saison suivante.</p>
          ) : (
            <ul className="pcards">
              {game.youth.map((p, i) => (
                <li key={p.id} className="pcard">
                  <PlayerLine p={p} />
                  <button type="button" className="btn btn-primary" disabled={full} onClick={() => sign(i)} aria-label={`Signer ${p.first} ${p.last}`}>
                    Signer ce jeune
                  </button>
                  {full && <p className="muted small">Effectif complet : vends un joueur avant.</p>}
                </li>
              ))}
            </ul>
          )}
          <details className="more">
            <summary>Comment marche le centre</summary>
            <p>
              Trois jeunes sortent du centre à chaque saison. Les signer ne coûte que leur salaire. Leur potentiel n'est connu qu'à peu près : il se
              précise après {REVEAL_APPS} matchs joués, ou tout de suite avec un bon observateur. Le directeur du centre relève leur potentiel,
              l'éducateur leur niveau à la sortie.
            </p>
          </details>
        </section>
      </div>
      <div className="col">
        <section className="card fill">
          <h2>Tes jeunes pousses</h2>
          {kids.length === 0 ? (
            <p className="muted">Aucun joueur de 21 ans ou moins dans l'effectif.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Joueur</th>
                  <th scope="col" className="num">Âge</th>
                  <th scope="col" className="num">Niv.</th>
                  <th scope="col">Potentiel</th>
                  <th scope="col" className="num" title="Matchs joués cette saison">MJ</th>
                </tr>
              </thead>
              <tbody>
                {kids.map((p) => (
                  <tr key={p.id}>
                    <td className="name-td">
                      <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                        {p.first[0]}. {p.last}
                      </button>
                    </td>
                    <td className="num">{p.age}</td>
                    <td className="num pts">{ovr(p)}</td>
                    <td>
                      <Potential p={p} />
                    </td>
                    <td className="num">{p.apps}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
