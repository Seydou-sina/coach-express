// L'écran Gestion, les affaires du club : Direction, Finances (l'argent), Sponsors, Stade (recettes et supporters).
// Les autres pages de ce fichier vivent ailleurs : Entraînement dans Équipe, Centre médical et Centre de formation dans
// Staff (voir staffScreen.tsx) ; Identité, Éditeur et Sauvegarde dans Partie (voir partie.tsx).

import { BUILDING_LABEL, buildingEffect, careCost, careLeft, careSlots, homeGate, sponsorIncome, staffWages, upkeep } from '../core/economy';
import { fmtMoney, MAX_LEVEL, resultBonus, REVEAL_APPS, seasonPrize, SQUAD_MAX, upgradeCost, wageBill, wageOf } from '../core/values';
import { ProgramCard } from './training';
import { SoloCard } from './individual';
import { programOf, SESSIONS, sessionsOn, type SessionKey } from '../core/training';
import { SponsorsPage } from './sponsors';
import { ValueCard } from './owner';
import { jerseyIncome, jerseyStars, tvFixed, tvShowcase, wageBudget, wageRoom } from '../core/finances';
import { squadOf, standings } from '../core/league';
import { ovr, POS_LABEL } from '../core/ratings';
import type { BuildingKey, Game } from '../core/types';
import { useStore } from '../store';
import { ordinal, SubTabs } from './bits';
import { FansMeter } from './hooksUi';
import { Potential } from './ds';
import { ReportCard } from './marche';
import { Fold, Gauge, Head, Icon, Info, Meter, Note, PlayerFull, PlayerRow, PosBadge, Row, Stat, Tag, useNarrow } from './ds';
import { Portrait } from './Portrait';
import { BoardPage } from './board';
import { LoanCard, WorksCard } from './stadium';
import { capacityOf, crowdOf } from '../core/stadium';
import { FOCUS_SHARE, STAT_LABEL, STATS } from '../core/development';
import type { Player, Pos, StatKey } from '../core/types';
import { boardAnswer, canAsk, REQUEST_COST, REQUEST_TRUST, trustOf, wageRaise } from '../core/board';
import { FansPage } from './feed';
import { SECTION_LABEL, sectionItems, type SectionItem } from './sections';

type Tab = 'direction' | 'finances' | 'sponsors' | 'stade' | 'supporters';

export function ManageScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.manage) as Tab | undefined) ?? 'finances';
  const goSub = useStore((s) => s.goSub);
  const go = useStore((s) => s.go);
  return (
    <div className="subpage">
      <SubTabs
        items={sectionItems(game, 'manage', tab) as (SectionItem & { id: Tab })[]}
        value={tab}
        onChange={(id) => goSub('manage', id)}
        label="Gestion du club"
        back={{ label: SECTION_LABEL.manage, onBack: () => go('manage') }}
      />
      {tab === 'direction' && <BoardPage game={game} />}
      {tab === 'finances' && <Finances game={game} />}
      {tab === 'sponsors' && <SponsorsPage game={game} />}
      {tab === 'stade' && <Stadium game={game} />}
      {tab === 'supporters' && <FansPage game={game} />}
    </div>
  );
}

// ---------- Bloc commun : un bâtiment (le staff de chaque service est dans staff.tsx) ----------


export function BuildingCard({ game, kind, title }: { game: Game; kind: BuildingKey; title?: string }) {
  const upgrade = useStore((s) => s.upgrade);
  const level = game.buildings[kind];
  const cost = upgradeCost(level);
  const maxed = level >= MAX_LEVEL;
  return (
    <section className="card ds-section">
      <Head title={title ?? BUILDING_LABEL[kind]}>
        <Tag tone={maxed ? 'good' : undefined}>
          niveau {level}/{MAX_LEVEL}
        </Tag>
      </Head>
      <Meter value={level} max={MAX_LEVEL} size="thick" tone={maxed ? 'warn' : undefined} label={`Niveau ${level} sur ${MAX_LEVEL}`} />
      <p className="building-now">{buildingEffect(game, kind, level)}</p>
      {maxed ? (
        <Note tone="good" icon="check">
          Niveau maximum atteint.
        </Note>
      ) : (
        <>
          <Note icon="up">
            Au niveau {level + 1} : {buildingEffect(game, kind, level + 1)}
          </Note>
          <button type="button" className="btn btn-primary" disabled={game.cash < cost} onClick={() => upgrade(kind)}>
            Améliorer · {fmtMoney(cost)}
          </button>
          {game.cash < cost && <p className="building-miss money-bad">Il te manque {fmtMoney(Math.round((cost - game.cash) * 10) / 10)}.</p>}
        </>
      )}
    </section>
  );
}

/** Où se trouve chaque bâtiment : la page de son service. Le centre de recrutement n'en a pas d'autre que le staff. */
const BUILDING_HOME: Partial<Record<BuildingKey, { screen: 'squad' | 'staff'; sub: string }>> = {
  entrainement: { screen: 'squad', sub: 'entrainement' },
  medical: { screen: 'staff', sub: 'medical' },
  formation: { screen: 'staff', sub: 'formation' },
};

/**
 * Un bâtiment, là où il n'est pas chez lui : son nom, son niveau, et la porte vers la page où on l'améliore. Chaque
 * bâtiment n'a qu'une carte dans tout le jeu (voir `BuildingCard`) ; ailleurs, on y renvoie.
 */
export function BuildingLink({ game, kind }: { game: Game; kind: BuildingKey }) {
  const goSub = useStore((s) => s.goSub);
  const home = BUILDING_HOME[kind];
  if (!home) return <BuildingCard game={game} kind={kind} />;
  const level = game.buildings[kind];
  return (
    <Row
      className="building-link"
      lead={<Icon name="stadium" />}
      title={BUILDING_LABEL[kind]}
      sub={<Meter value={level} max={MAX_LEVEL} size="thin" label={`Niveau ${level} sur ${MAX_LEVEL}`} />}
      end={<Tag>niveau {level}/{MAX_LEVEL}</Tag>}
      onClick={() => goSub(home.screen, home.sub)}
      label={`${BUILDING_LABEL[kind]}, niveau ${level} sur ${MAX_LEVEL} : ouvrir sa page`}
    />
  );
}

// ---------- Finances ----------

interface Money { label: string; value: number; color: string; note?: string }

/**
 * Les recettes et les dépenses d'une journée moyenne, en un seul dessin : deux barres à la même échelle, chacune
 * découpée selon ce qui la compose ; l'écart entre les deux, c'est le solde. La légende dit le reste.
 */
function MoneyChart({ ins, outs }: { ins: Money[]; outs: Money[] }) {
  const sum = (list: Money[]): number => Math.round(list.reduce((t, x) => t + x.value, 0) * 10) / 10;
  const [totalIn, totalOut] = [sum(ins), sum(outs)];
  const scale = Math.max(totalIn, totalOut, 0.1);
  const bar = (list: Money[], total: number) => (
    <span className="money-bar">
      {list.filter((x) => x.value > 0).map((x) => (
        <span key={x.label} style={{ flexGrow: x.value, background: x.color }} title={`${x.label} : ${fmtMoney(x.value)}`} />
      ))}
      {scale - total > 0.05 && <span className="money-void" style={{ flexGrow: scale - total }} />}
    </span>
  );
  const legend = (list: Money[], sign: string) =>
    list.filter((x) => x.value > 0).map((x) => (
      <li key={x.label}>
        <span className="money-dot" style={{ background: x.color }} />
        <span className="money-name">
          {x.label}
          {x.note && <span className="muted small"> · {x.note}</span>}
        </span>
        <strong className={sign === '+' ? 'money-good' : 'money-bad'}>
          {sign}
          {fmtMoney(x.value)}
        </strong>
      </li>
    ));
  return (
    <div className="money">
      <div className="money-chart" role="img" aria-label={`Par journée, en moyenne : ${fmtMoney(totalIn)} de recettes, ${fmtMoney(totalOut)} de dépenses.`}>
        <p className="money-line">
          <span>Recettes</span>
          <strong className="money-good">+{fmtMoney(totalIn)}</strong>
        </p>
        {bar(ins, totalIn)}
        <p className="money-line">
          <span>Dépenses</span>
          <strong className="money-bad">−{fmtMoney(totalOut)}</strong>
        </p>
        {bar(outs, totalOut)}
      </div>
      <ul className="money-legend">
        {legend(ins, '+')}
        {legend(outs, '−')}
      </ul>
    </div>
  );
}

function Finances({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const askBoard = useStore((s) => s.askBoard);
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
  // Une estimation simple : un match sur deux à domicile, une victoire sur deux, un match sur trois à l'affiche.
  const perRound = Math.round((sponsor + gate / 2 + win / 2 + tv + showcase / 3 + jerseys - wages - staff - buildings - loan) * 10) / 10;
  const topWages = squadOf(game, me)
    .sort((a, b) => wageOf(b) - wageOf(a));
  // Sur téléphone, les trois plus gros salaires, et les autres dans un volet (la liste entière faisait 1,3 écran).
  const narrow = useNarrow();
  const TOP = 3;
  const wageRow = (p: (typeof topWages)[number]) => (
    <li key={p.id}>
      <PlayerRow
        p={p}
        size={32}
        onOpen={() => openSheet(p.id)}
        sub={<Meter value={wageOf(p)} max={wageOf(topWages[0]) || 1} tone="muted" className="fin-wage-bar" />}
        end={<strong className="fin-wage">{fmtMoney(wageOf(p))}</strong>}
      />
    </li>
  );

  return (
    <div className="screen screen-fin">
      <div className="col">
        <section className="card ds-section">
          <h2>Caisse</h2>
          <div className="ds-stats fin-stats">
            <Stat label="En caisse" icon="euro" value={fmtMoney(game.cash)} tone={game.cash < 0 ? 'bad' : 'warn'} />
            <Stat label="Par journée" icon="calendar" value={`${perRound >= 0 ? '+' : ''}${fmtMoney(perRound)}`} tone={perRound >= 0 ? 'good' : 'bad'} note="solde moyen" />
            <Stat label="Fin de saison" icon="trophy" value={`+${fmtMoney(seasonPrize(game, position))}`} note={`télé, à la ${ordinal(position)} place`} />
          </div>
          <Info label="Comment la caisse évolue">
            <p>
              Le solde moyen suppose un match sur deux à domicile et une victoire sur deux. Les droits télé de fin de saison dépendent de ta place au
              classement. Si la caisse est dans le rouge à la fin de la saison, la direction vend ton joueur le plus cher.
            </p>
          </Info>
        </section>
        <ReportCard />
        <ValueCard game={game} />
      </div>

      <div className="col">
        <section className="card">
          <Head title="Recettes et dépenses">
            <span className="muted small">par journée, en moyenne</span>
          </Head>
          <MoneyChart
            ins={[
              { label: 'Sponsors', value: sponsor, color: '#3ccf8e' },
              { label: 'Billetterie', value: Math.round(gate * 5) / 10, color: '#7cc4ff', note: 'un match sur deux' },
              { label: 'Primes de victoire', value: Math.round(win * 5) / 10, color: '#ffc857', note: 'une sur deux' },
              { label: 'Droits télé', value: Math.round((tv + showcase / 3) * 10) / 10, color: '#b79cff' },
              { label: 'Maillots', value: jerseys, color: '#ff9bd2', note: stars.length > 0 ? stars.map((x) => x.p.last).join(', ') : undefined },
            ]}
            outs={[
              { label: 'Salaires des joueurs', value: wages, color: '#ff6b6b' },
              { label: 'Salaires du staff', value: staff, color: '#ff9b4a' },
              { label: 'Entretien', value: buildings, color: '#c9a27a' },
              { label: 'Emprunt', value: loan, color: '#9aa5b1', note: game.loan ? `encore ${game.loan.left} j.` : undefined },
            ]}
          />
          <Info label="Ce que valent une recette, une prime">
            <p>
              Un match à domicile rapporte {fmtMoney(gate)} de billetterie ; une victoire, {fmtMoney(win)} de prime (le double pour un derby) ; un match à
              l'affiche, {fmtMoney(showcase)} de droits télé en plus des {fmtMoney(tv)} de chaque journée. Le dessin compte un match sur deux à domicile,
              une victoire sur deux et un match sur trois à l'affiche.
            </p>
          </Info>
        </section>
        <LoanCard game={game} />
        <section className="card ds-section">
          <h2>Budget de salaires</h2>
          <Gauge
            label="Salaires / budget"
            text={`${fmtMoney(wages)} sur ${fmtMoney(budget)} par j.`}
            value={wages}
            max={Math.max(budget, wages)}
            tone={room > 0.05 ? (wages / Math.max(0.1, budget) > 0.9 ? 'warn' : undefined) : 'bad'}
            size="thick"
          />
          <p className={room > 0.05 ? 'fin-room money-good' : 'fin-room money-bad'}>
            {room > 0.05 ? `${fmtMoney(room)} de salaire par journée pour une recrue` : 'Aucune marge pour une recrue'}
          </p>
          <Row
            className="board-ask"
            lead={<Icon name="users" />}
            title="Demander plus à la direction"
            wrap
            sub={
              <>
                <span>+{fmtMoney(wageRaise(game))} par journée jusqu'à la fin de la saison</span>
                <span className="board-ask-cost">
                  <span className={trustOf(game) >= REQUEST_TRUST.salaires ? 'money-good' : 'money-bad'}>
                    confiance {REQUEST_TRUST.salaires} requise (elle est à {trustOf(game)})
                  </span>
                  {' · '}coûte {REQUEST_COST.salaires} points
                </span>
              </>
            }
            end={
              <button type="button" className="btn btn-small" disabled={!canAsk(game)} onClick={() => askBoard('salaires')}>
                Demander
              </button>
            }
          />
          {!canAsk(game) && (
            <Note tone={/^La direction refuse/.test(boardAnswer(game) ?? '') ? 'bad' : undefined}>
              {boardAnswer(game) ?? 'Tu as déjà fait ta demande à la direction cette saison.'}
            </Note>
          )}
          <Info label={frozen ? 'Pourquoi la masse salariale est gelée' : 'Ce que fait ce budget'}>
            <p>
              {frozen
                ? 'La masse salariale dépassait ce que la direction peut payer : elle l’a gelée à ce niveau. Pas de nouvelle recrue sans départ.'
                : 'La direction refuse toute arrivée (achat, joueur libre, prêt, échange) qui ferait dépasser ce budget. Il est fixé à chaque reprise d’après les recettes attendues, et monte quand tu signes un meilleur sponsor ; un propriétaire l’élargit.'}
            </p>
          </Info>
          {stars.length > 0 && (
            <>
              <h3 className="sub">Les maillots les plus vendus</h3>
              <ul className="ds-list">
                {stars.map(({ p, amount }) => (
                  <li key={p.id}>
                    <PlayerRow
                      p={p}
                      size={34}
                      onOpen={() => openSheet(p.id)}
                      sub={<span>{p.goals} but{p.goals > 1 ? 's' : ''} cette saison</span>}
                      end={<strong className="money-good">+{fmtMoney(amount)}/j.</strong>}
                    />
                  </li>
                ))}
              </ul>
              <p className="muted small">Vendre la star, c’est aussi perdre ces ventes.</p>
            </>
          )}
        </section>
      </div>

      <div className="col">
        <section className="card fill">
          <div className="card-head">
            <h2>Masse salariale</h2>
            <strong className="fin-total">{fmtMoney(Math.round(topWages.reduce((s, p) => s + wageOf(p), 0) * 10) / 10)}/j.</strong>
          </div>
          <ul className="ds-list is-flush">{(narrow ? topWages.slice(0, TOP) : topWages).map(wageRow)}</ul>
          {narrow && topWages.length > TOP && (
            <Fold label={`Voir les ${topWages.length - TOP} autres`}>
              <ul className="ds-list is-flush">{topWages.slice(TOP).map(wageRow)}</ul>
            </Fold>
          )}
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
        <section className="card ds-section">
          <Head title={`${game.clubs[game.userClubId].name} : ton stade`}>
            <Tag>niveau {game.buildings.stade}/{MAX_LEVEL}</Tag>
          </Head>
          <StadiumView game={game} />
          <div className="ds-stats">
            <Stat label="Places" icon="stadium" value={capacityOf(game).toLocaleString('fr-FR')} />
            <Stat label="À domicile" icon="users" value={crowdOf(game, true, false).toLocaleString('fr-FR')} note="au prochain match" />
            <Stat label="Recette" icon="euro" value={`+${fmtMoney(homeGate(game))}`} tone="good" note="au prochain match" />
            {rival && <Stat label="Derby" icon="fans" value={crowdOf(game, true, true).toLocaleString('fr-FR')} note={`contre ${rival.name}`} />}
          </div>
          <Info label="Que montre ce plan ?">
            <p>
              Les tribunes pleines sont construites, et se remplissent avec l'humeur des supporters. Les pointillés montrent celles que tu peux encore construire
              {game.works?.kind === 'stade' ? ' ; la tribune orange est en travaux' : ''}.
            </p>
          </Info>
        </section>
      </div>
      <div className="col">
        <WorksCard game={game} />
        <section className="card ds-section">
          <Head title="Supporters" />
          <FansMeter game={game} />
          {rival && (
            <Row lead={<Icon name="fans" />} className="owner-row" title={`Derby contre ${rival.name}`} sub="L'humeur des supporters et la prime de victoire comptent double." wrap />
          )}
        </section>
      </div>
    </div>
  );
}

// ---------- Entraînement ----------

/** « Finition (séance 1) », « Finition (séances 1 et 3) ». */
const sessionWithSlots = (s: { key: SessionKey; slots: number[] }): string =>
  `${SESSIONS[s.key].label} (${s.slots.length > 1 ? `séances ${s.slots.slice(0, -1).join(', ')} et ${s.slots[s.slots.length - 1]}` : `séance ${s.slots[0]}`})`;

/**
 * Le terrain d'entraînement : chaque joueur dans l'atelier de son axe de travail (Équipe › Progression), les autres
 * « selon le poste ». Chaque atelier dit quelles séances du programme de la semaine le renforcent : le programme fait
 * le travail de toute l'équipe, l'atelier dit où vont les points de chacun.
 */
function Workshops({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const goSub = useStore((s) => s.goSub);
  const squad = squadOf(game, game.userClubId).sort((a, b) => ovr(b) - ovr(a));
  const groups: { key: StatKey | 'poste'; label: string; players: Player[]; note: string; on: boolean }[] = [
    ...STATS.map((k) => {
      const boost = sessionsOn(game, k);
      return {
        key: k,
        label: STAT_LABEL[k],
        players: squad.filter((p) => p.focus === k),
        note: boost.length > 0 ? `Renforcé par ${boost.map(sessionWithSlots).join(', ')}` : 'Aucune séance dédiée cette semaine',
        on: boost.length > 0,
      };
    }),
    { key: 'poste' as const, label: 'Selon le poste', players: squad.filter((p) => !p.focus), note: 'Leurs progrès suivent leur poste et les séances de la semaine', on: false },
  ];
  return (
    <section className="card training-card">
      <div className="card-head">
        <h2>Le terrain d'entraînement</h2>
        <button type="button" className="btn btn-small" onClick={() => goSub('squad', 'progression')}>
          Choisir les ateliers →
        </button>
      </div>
      <p className="muted small workshop-week">Cette semaine : {programOf(game).map((k) => SESSIONS[k].label).join(' · ')}</p>
      {/* Sur téléphone, le terrain et ses dix-huit joueurs attendent dans un volet : la page reste courte. */}
      <Fold label={`Voir les ${squad.length} joueurs à l’atelier`}>
      <div className="training">
        {groups.map((g) => (
          <div key={g.key} className={`workshop workshop-${g.key}`}>
            <h3>
              {g.label} <span className="muted">· {g.players.length}</span>
            </h3>
            <p className={g.on ? 'workshop-note is-on' : 'workshop-note'}>{g.note}</p>
            <ul>
              {g.players.map((p) => (
                <li key={p.id}>
                  <button type="button" className={`trainee pos-${p.pos}`} onClick={() => openSheet(p.id)} title={`${p.first} ${p.last}, niveau ${ovr(p)}`}>
                    <Portrait p={p} size={26} />
                    {p.first[0]}. {p.last}
                  </button>
                </li>
              ))}
              {g.players.length === 0 && <li className="muted small">Personne</li>}
            </ul>
          </div>
        ))}
      </div>
      </Fold>
    </section>
  );
}

/**
 * L'entraînement (Équipe › Entraînement) : l'entraînement individuel et le programme de la semaine ; puis le terrain des
 * ateliers, le centre et les derniers progrès.
 */
export function Training({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const r = game.report && game.report.season === game.season ? game.report : null;
  const name = (id: number): string => {
    const p = game.players.find((x) => x.id === id);
    return p ? `${p.first[0]}. ${p.last}` : 'Joueur parti';
  };
  return (
    <div className="screen screen-two">
      <div className="col">
        <SoloCard game={game} />
        <ProgramCard game={game} />
      </div>
      <div className="col">
        <Workshops game={game} />
        <BuildingCard game={game} kind="entrainement" />
        <section className="card">
          <h2>Derniers progrès</h2>
          {!r || r.gains.length === 0 ? (
            <p className="muted">Aucun joueur n'a progressé lors de la dernière journée.</p>
          ) : (
            <ul className="ds-list">
              {r.gains.map((x) => {
                const p = game.players.find((y) => y.id === x.playerId);
                return (
                  <li key={x.playerId}>
                    {p ? (
                      <PlayerRow
                        p={p}
                        size={34}
                        onOpen={() => openSheet(x.playerId)}
                        sub={x.coach ? <Tag tone="good">grâce au préparateur</Tag> : <span>niveau {ovr(p)}</span>}
                        end={<strong className="gain-plus">+1</strong>}
                      />
                    ) : (
                      <span className="muted">{name(x.playerId)} : +1</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <Info label="Comment les joueurs progressent">
            <p>
              Chaque joueur de 28 ans ou moins encore sous son potentiel a une jauge : l'entraînement de chaque journée et chaque match joué la
              remplissent, et pleine, il gagne un point. Jusqu'à 23 ans, elle se remplit trois fois plus vite ; un jeune à potentiel qui enchaîne
              les matchs va plus vite encore, un remplaçant qui ne joue pas avance lentement. Plus un joueur est fort, plus chaque point est long à
              venir. Le centre d'entraînement et la charge du programme accélèrent le tout, et chaque préparateur fait progresser sa note plus vite.
            </p>
            <p>
              Le programme de la semaine fait le travail de toute l'équipe. L'atelier de chaque joueur (son axe de travail, dans Équipe › Progression)
              dit en plus où vont ses points : {Math.round(FOCUS_SHARE * 100)} % à la famille choisie, le reste selon son poste et les séances. Sans atelier, tout suit
              son poste et les séances.
            </p>
          </Info>
        </section>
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
    <section className="card ds-section">
      <Head title="Disponibles pour le prochain match" />
      <ul className="avail">
        {LINES.map(([pos, label]) => {
          const line = squad.filter((p) => p.pos === pos);
          const ok = line.filter((p) => !out(p)).length;
          return (
            <li key={pos}>
              <p className="avail-head">
                <PosBadge pos={pos} /> <span>{label}</span>
                <strong className={ok < line.length ? 'money-bad' : 'money-good'}>
                  {ok}/{line.length}
                </strong>
              </p>
              <Meter value={ok} max={Math.max(1, line.length)} size="thin" tone={ok < line.length ? 'bad' : undefined} />
              <p className="avail-players">
                {line.map((p) => (
                  <button key={p.id} type="button" className={`avail-chip${out(p) ? ' is-out' : ''}`} onClick={() => openSheet(p.id)} title={out(p) ?? 'disponible'}>
                    <Portrait p={p} size={22} />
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
export const canTreat = (g: Game): boolean =>
  careLeft(g) > 0 && g.cash >= careCost(g) && squadOf(g, g.userClubId).some((p) => (p.out ?? 0) > 0);

/** Le centre médical (Staff › Centre médical) : le bâtiment, les soins et les disponibilités. */
export function Medical({ game }: { game: Game }) {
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
      </div>
      <div className="col">
        <section className="card fill ds-section">
          <Head title="Infirmerie">
            <Tag tone={slots === 0 ? undefined : left > 0 ? 'good' : 'warn'}>{slots === 0 ? 'pas de soins' : `${left}/${slots} soins · ${fmtMoney(cost)}`}</Tag>
          </Head>
          {injured.length === 0 ? (
            <Note tone="good" icon="check">
              Aucun blessé. Toute l'équipe peut jouer.
            </Note>
          ) : (
            <ul className="ds-list">
              {injured.map((p) => (
                <li key={p.id} className="lastcall">
                  <PlayerRow
                    p={p}
                    onOpen={() => openSheet(p.id)}
                    sub={<span>{POS_LABEL[p.pos]} · niveau {ovr(p)}</span>}
                    end={
                      <Tag tone="bad">
                        absent {p.out} match{(p.out ?? 0) > 1 ? 's' : ''}
                      </Tag>
                    }
                  />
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
            <Note tone="warn" icon="clock">
              Tous les soins sont donnés : les prochains seront possibles après le prochain match.
            </Note>
          )}
          {slots === 0 && (
            <Note icon="up">Pas de soins au niveau 1 : améliore le centre médical.</Note>
          )}
          <Info label="Comment marchent les soins">
            <p>
              Un soin retire un match d'absence à un blessé. Le nombre de soins entre deux matchs dépend du niveau du centre médical. Le médecin
              chef raccourcit les absences et fait baisser le prix des soins, le kiné réduit le risque de blessure, et l'ostéopathe la fatigue en
              match.
            </p>
          </Info>
        </section>
        <section className="card ds-section">
          <Head title="Suspensions">{banned.length > 0 && <Tag tone="bad">{banned.length}</Tag>}</Head>
          {banned.length === 0 ? (
            <Note tone="good" icon="check">
              Aucun joueur suspendu.
            </Note>
          ) : (
            <ul className="ds-list">
              {banned.map((p) => (
                <li key={p.id}>
                  <PlayerRow
                    p={p}
                    onOpen={() => openSheet(p.id)}
                    end={
                      <Tag tone="bad">
                        suspendu {p.banned} match{(p.banned ?? 0) > 1 ? 's' : ''}
                      </Tag>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          {warned.length > 0 && (
            <Note tone="warn" icon="alert">
              Menacés de suspension (2 jaunes) : {warned.map((p) => p.last).join(', ')}.
            </Note>
          )}
          <button type="button" className="btn" onClick={() => go('squad')}>
            Revoir la composition
          </button>
        </section>
      </div>
      <div className="col">
        <Availability game={game} />
      </div>
    </div>
  );
}

// ---------- Centre de formation ----------

/** Le centre de formation (Staff › Centre de formation) : le bâtiment, les jeunes à signer et ceux de l'effectif. */
export function Academy({ game }: { game: Game }) {
  const sign = useStore((s) => s.signYouth);
  const openSheet = useStore((s) => s.openSheet);
  const mine = squadOf(game, game.userClubId);
  const full = mine.length >= SQUAD_MAX;
  const kids = mine.filter((p) => p.age <= 21).sort((a, b) => b.pot - a.pot);
  return (
    <div className="screen screen-form">
      <div className="col">
        <BuildingCard game={game} kind="formation" />
      </div>
      <div className="col">
        <section className="card ds-section">
          <Head title="Jeunes à signer">
            <Tag tone={full ? 'bad' : undefined}>
              effectif {mine.length}/{SQUAD_MAX}
            </Tag>
          </Head>
          {game.youth.length === 0 ? (
            <Note icon="cap">Plus aucun jeune à signer cette saison. Les prochains arrivent à la saison suivante.</Note>
          ) : (
            <ul className="ds-pcs">
              {game.youth.map((p, i) => (
                <li key={p.id}>
                  <PlayerFull p={p} onOpen={() => openSheet(p.id)} why={full && 'Effectif complet : vends un joueur avant.'}>
                    <button type="button" className="btn btn-primary" disabled={full} onClick={() => sign(i)} aria-label={`Signer ${p.first} ${p.last}`}>
                      Signer ce jeune
                    </button>
                  </PlayerFull>
                </li>
              ))}
            </ul>
          )}
          <Info label="Comment marche le centre">
            <p>
              Trois jeunes sortent du centre à chaque saison. Les signer ne coûte que leur salaire. Leur potentiel n'est connu qu'à peu près : il se
              précise après {REVEAL_APPS} matchs joués, ou tout de suite avec un bon observateur. Le directeur du centre relève leur potentiel,
              l'éducateur leur niveau à la sortie.
            </p>
          </Info>
        </section>
      </div>
      <div className="col">
        <section className="card fill">
          <Head title="Tes jeunes pousses">{kids.length > 0 && <Tag tone="good">{kids.length}</Tag>}</Head>
          {kids.length === 0 ? (
            <Note icon="cap">Aucun joueur de 21 ans ou moins dans l'effectif.</Note>
          ) : (
            <ul className="ds-list">
              {kids.map((p) => (
                <li key={p.id}>
                  <PlayerRow
                    p={p}
                    onOpen={() => openSheet(p.id)}
                    sub={
                      <>
                        <span>{p.age} ans</span>
                        <Potential p={p} />
                        <span>
                          {p.apps} match{p.apps > 1 ? 's' : ''}
                        </span>
                      </>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
