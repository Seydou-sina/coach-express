// L'écran Gestion, découpé en sous-onglets : un sujet par page.
// Finances (l'argent), Stade (recettes et supporters), Entraînement (progrès, adjoint),
// Centre médical (blessés, soins, kiné), Centre de formation (jeunes, recruteur) et Sauvegarde.

import {
  DIFFICULTY, DIFFICULTY_LABEL, difficultyOf,
  BUILDING_LABEL, buildingEffect, careCost, careLeft, careSlots, fmtMoney, homeGate, MAX_LEVEL, resultBonus, REVEAL_APPS, seasonPrize, sponsorIncome, SQUAD_MAX,
  STAFF_LABEL, STAFF_MAX, staffCost, staffEffect, staffWage, staffWages, upgradeCost, upkeep, wageBill, wageOf,
} from '../core/economy';
import { squadOf, standings } from '../core/game';
import { ovr, POS_LABEL } from '../core/ratings';
import type { BuildingKey, Game, StaffKey } from '../core/types';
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
import { IdentityPage } from './identity';
import { trustOf, ULTIMATUM } from '../core/board';

type Tab = 'direction' | 'finances' | 'stade' | 'entrainement' | 'medical' | 'formation' | 'identite' | 'sauvegarde';

export function ManageScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.manage) as Tab | undefined) ?? 'finances';
  const goSub = useStore((s) => s.goSub);
  const items: { id: Tab; label: string; dot?: boolean }[] = [
    { id: 'direction', label: 'Direction', dot: trustOf(game) < ULTIMATUM },
    { id: 'finances', label: 'Finances' },
    { id: 'stade', label: 'Stade' },
    { id: 'entrainement', label: 'Entraînement' },
    { id: 'medical', label: 'Centre médical', dot: canTreat(game) },
    { id: 'formation', label: 'Centre de formation', dot: game.youth.length > 0 },
    { id: 'identite', label: 'Identité' },
    { id: 'sauvegarde', label: 'Sauvegarde' },
  ];
  return (
    <div className="subpage">
      <SubTabs items={items} value={tab} onChange={(id) => goSub('manage', id)} label="Gestion du club" />
      {tab === 'direction' && <BoardPage game={game} />}
      {tab === 'finances' && <Finances game={game} />}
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

// ---------- Blocs communs : un bâtiment, un membre du staff ----------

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

export function StaffCard({ game, kind }: { game: Game; kind: StaffKey }) {
  const hire = useStore((s) => s.hire);
  const level = game.staff[kind];
  const cost = staffCost(level);
  const maxed = level >= STAFF_MAX;
  return (
    <section className="card">
      <div className="card-head">
        <h2>{STAFF_LABEL[kind]}</h2>
        <Pips level={level} max={STAFF_MAX} />
      </div>
      <p className="big-line">{staffEffect(kind, level)}</p>
      {maxed ? (
        <p className="muted small">Niveau maximum atteint.</p>
      ) : (
        <>
          <p className="muted small">
            Au niveau {level + 1} : {staffEffect(kind, level + 1)} Salaire : {fmtMoney(staffWage(level + 1))} par journée.
          </p>
          <div className="actions">
            <button type="button" className="btn" disabled={game.cash < cost} onClick={() => hire(kind)}>
              {level === 0 ? 'Recruter' : 'Promouvoir'} · {fmtMoney(cost)}
            </button>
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
  const max = Math.max(sponsor, gate, win, wages, staff, buildings, loan);
  // Une estimation simple : un match sur deux à domicile, une victoire sur deux.
  const perRound = Math.round((sponsor + gate / 2 + win / 2 - wages - staff - buildings - loan) * 10) / 10;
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
              <dt>Prime de fin de saison à ta place actuelle ({ordinal(position)})</dt>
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
      </div>

      <div className="col">
        <section className="card">
          <h2>Recettes et dépenses</h2>
          <h3 className="sub">Recettes</h3>
          <ul className="flows">
            <Flow label="Sponsors" note="chaque journée" value={sponsor} max={max} sign="+" />
            <Flow label="Billetterie" note="match à domicile" value={gate} max={max} sign="+" />
            <Flow label="Prime de victoire" note="derby ×2" value={win} max={max} sign="+" />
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
  const crowd = 0.25 + 0.75 * (game.fans / 100);
  return (
    <svg className="stadium" viewBox="0 0 200 130" role="img" aria-label={`Stade de niveau ${level} sur ${MAX_LEVEL}, supporters à ${game.fans} sur 100`}>
      {stands.map((s, i) =>
        i === built && game.works?.kind === 'stade' ? (
          <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx="2" fill="#ffc85733" stroke="#ffc857" strokeDasharray="4 2" strokeWidth="1.2" />
        ) : i < built ? (
          <g key={i}>
            <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="2" fill={c1} stroke={c2} strokeWidth="1" />
            <rect x={s.x + 2} y={s.y + 2} width={s.w - 4} height={s.h - 4} rx="1" fill={c2} opacity={crowd * 0.55} />
          </g>
        ) : (
          <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx="2" fill="none" stroke="#ffffff33" strokeDasharray="3 3" />
        ),
      )}
      <rect x="55" y="40" width="90" height="50" rx="2" fill="#1f7a45" stroke="#ffffff88" strokeWidth="0.8" />
      <line x1="100" y1="40" x2="100" y2="90" stroke="#ffffff88" strokeWidth="0.8" />
      <circle cx="100" cy="65" r="8" fill="none" stroke="#ffffff88" strokeWidth="0.8" />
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
          <p className="muted small">
            Les pointillés montrent les tribunes que tu peux encore construire
            {game.works?.kind === 'stade' ? ', la tribune orange est en travaux' : ''}.
          </p>
        </section>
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
      <div className="col">
        <WorksCard game={game} />
      </div>
    </div>
  );
}

// ---------- Entraînement ----------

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
        <StaffCard game={game} kind="adjoint" />
      </div>
      <div className="col">
        <section className="card">
          <h2>Derniers progrès</h2>
          {!r || r.gains.length === 0 ? (
            <p className="muted">Aucun joueur n'a progressé lors de la dernière journée.</p>
          ) : (
            <ul className="gains">
              {r.gains.map((x) => (
                <li key={x.playerId}>
                  <span aria-hidden="true">▲</span>{' '}
                  <button type="button" className="linklike" onClick={() => openSheet(x.playerId)}>
                    {name(x.playerId)}
                  </button>{' '}
                  <strong>+1</strong>
                </li>
              ))}
            </ul>
          )}
          <details className="more">
            <summary>Comment les joueurs progressent</summary>
            <p>
              Après chaque match, un joueur de 28 ans ou moins encore sous son potentiel peut gagner un point. Jusqu'à 23 ans, il progresse trois
              fois plus souvent ; jouer le match double ses chances ; plus il est fort, plus chaque point est dur. Le centre d'entraînement accélère
              le tout.
            </p>
          </details>
        </section>
      </div>
    </div>
  );
}

// ---------- Centre médical ----------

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
        <StaffCard game={game} kind="kine" />
      </div>
      <div className="col">
        <section className="card fill">
          <div className="card-head">
            <h2>Infirmerie</h2>
            <p className="muted small">
              {slots === 0
                ? 'Pas de soins au niveau 1'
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
              Un soin retire un match d'absence à un blessé. Le nombre de soins entre deux matchs dépend du niveau du centre médical. Le kiné, lui,
              réduit la fatigue en match et le risque de blessure.
            </p>
          </details>
        </section>
      </div>
      <div className="col">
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
        <StaffCard game={game} kind="recruteur" />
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
              précise après {REVEAL_APPS} matchs joués, ou tout de suite avec un recruteur.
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
