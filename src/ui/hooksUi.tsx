// Cartes de récompense, petites histoires, enjeu du prochain match et onglet Palmarès.

import { useState } from 'react';
import { CUP_PRIZE, CUP_ROUND_NAMES, cupStatus, tieWinner } from '../core/cup';
import { fanFactor, fmtMoney } from '../core/values';
import { EURO_AT, EURO_PRIZE, EURO_ROUND_NAMES, euroStatus, euroTieWinner, inEuro } from '../core/euro';
import { objectiveStatus } from '../core/objectives';
import { targetBoost } from '../core/game';
import { standings } from '../core/league';
import { BADGES, rewardEffects } from '../core/hooks';
import { effectChips, effectNote } from '../core/press';
import { SECTION_LABEL, sectionItems, type SectionItem } from './sections';
import { choiceArt, ChoiceBody, rewardArt } from './choiceArt';
import type { Game } from '../core/types';
import { DIVISIONS, MOVES, ROUNDS } from '../core/world';
import { useStore } from '../store';
import { Crest, ordinal, SubTabs } from './bits';
import { boardMood, trustOf } from '../core/board';
import { CareerCard } from './coach';
import { ChallengesPage } from './challenges';
import { Fold, Head, Icon, Info, Meter, Note, Ring, Row, Stat, Tag, type IconName } from './ds';
import { leagueName } from '../core/countries';
import { isDerby } from '../core/derby';
import { DerbiesCard, DerbyBand } from './derby';
import { Portrait } from './Portrait';

/**
 * Le parcours du club, saison après saison : une seule courbe, du bas de la Division 4 (40e) au sommet de la
 * Division 1 (1er). Chaque bande est une division ; la saison en cours est un point creux, relié en pointillé.
 */
function SeasonPath({ game }: { game: Game }) {
  const me = game.clubs[game.userClubId];
  const table = standings(game, me.division);
  const now = { season: game.season, division: me.division, position: table.findIndex((r) => r.clubId === me.id) + 1 };
  const done = game.history.map((h) => ({ season: h.season, division: h.division, position: h.position, outcome: h.outcome, points: h.points }));
  if (done.length === 0) return null;
  const W = 600;
  const H = 250;
  const L = 34;
  const R = 88;
  const T = 8;
  const B = 24;
  const n = done.length + 1;
  const ranks = DIVISIONS * 10;
  const x = (i: number): number => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const y = (division: number, position: number): number => T + ((division * 10 + position - 0.5) / ranks) * (H - T - B);
  const band = (H - T - B) / DIVISIONS;
  const pts = done.map((d, i) => ({ ...d, x: x(i), y: y(d.division, d.position) }));
  const cur = { x: x(done.length), y: y(now.division, now.position) };
  const last = pts[pts.length - 1];
  // Douze noms de saison au plus, comptés depuis la saison en cours (toujours nommée) : assez d'écart pour les lire en
  // grand sur téléphone, et jamais deux noms collés au bout.
  const every = Math.max(1, Math.ceil((n - 1) / 11));
  return (
    <figure className="season-path">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Parcours du club : ${done.map((d) => `saison ${d.season}, ${ordinal(d.position)} de ${leagueName(game, d.division)}`).join(' ; ')}`}>
        {Array.from({ length: DIVISIONS }, (_, d) => (
          <g key={d}>
            <rect x={L} y={T + d * band} width={W - L - R} height={band} fill={d % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.055)'} />
            <text x={L - 8} y={T + d * band + band / 2 + 4} textAnchor="end" className="sp-axis">
              D{d + 1}
            </text>
          </g>
        ))}
        <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <line x1={last.x} y1={last.y} x2={cur.x} y2={cur.y} stroke="var(--accent)" strokeWidth="2" strokeDasharray="4 4" opacity="0.7" />
        {pts.map((p, i) => (
          <g key={p.season} className="sp-point">
            <title>{`Saison ${p.season} : ${ordinal(p.position)} de ${leagueName(game, p.division)}, ${p.points} points${p.outcome === 'champion' ? ' · champion' : p.outcome === 'promu' ? ' · montée' : p.outcome === 'relegue' ? ' · descente' : ''}`}</title>
            <circle cx={p.x} cy={p.y} r="12" fill="transparent" />
            <circle cx={p.x} cy={p.y} r={p.outcome === 'champion' ? 6 : 4.5} fill={p.outcome === 'champion' ? 'var(--warn)' : 'var(--accent)'} stroke="#0e1c16" strokeWidth="2" />
            {(n - 1 - i) % every === 0 && (
              <text x={p.x} y={H - 6} textAnchor="middle" className="sp-axis">
                S{p.season}
              </text>
            )}
          </g>
        ))}
        <g className="sp-point">
          <title>{`Saison ${now.season}, en cours : ${ordinal(now.position)} de ${leagueName(game, now.division)}`}</title>
          <circle cx={cur.x} cy={cur.y} r="12" fill="transparent" />
          <circle cx={cur.x} cy={cur.y} r="4.5" fill="#0e1c16" stroke="var(--accent)" strokeWidth="2" />
          <text x={cur.x} y={H - 6} textAnchor="middle" className="sp-axis">
            S{now.season}
          </text>
          <text x={cur.x + 10} y={cur.y + 4} className="sp-label">
            {ordinal(now.position)}
            <tspan className="sp-label-more"> · en cours</tspan>
          </text>
        </g>
      </svg>
      <figcaption className="muted small">
        Ton parcours : une bande par division, la Division 1 en haut. <span className="sp-key sp-key-gold" aria-hidden="true" /> titre de champion · point creux : la saison en cours.
      </figcaption>
    </figure>
  );
}

const points = (n: number): string => (n <= 1 ? `${n} point` : `${n} points`);
const matches = (n: number): string => (n <= 1 ? `${n} match` : `${n} matchs`);

// ---------- Après le match : la carte à choisir ----------

export function RewardCard() {
  const game = useStore((s) => s.game);
  const rewards = game?.rewards;
  const pick = useStore((s) => s.pickReward);
  if (!game || !rewards) return null;
  // Le joueur d'une carte qui n'en concerne qu'un : son portrait à la place du pictogramme.
  const only = (ids?: number[]) => (ids?.length === 1 ? [...game.players, ...game.youth].find((p) => p.id === ids[0]) : undefined);
  return (
    <section className="card moment" aria-labelledby="reward-title">
      <p className="kicker">Récompense d'après-match</p>
      <h2 id="reward-title">Choisis une carte</h2>
      <p className="lead">Une seule des trois.</p>
      <div className="choices">
        {rewards.map((r, i) => {
          const fx = rewardEffects(game, r);
          const who = only(r.playerIds);
          return (
            <button key={i} type="button" className={`choice has-art reward reward-${r.kind}`} onClick={() => pick(i)} title={r.text}>
              <ChoiceBody label={r.title} detail={r.text} art={rewardArt(r.kind)} given={fx.effects} note={fx.note} picture={who && <Portrait p={who} size={52} />} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function StoryCard() {
  const game = useStore((s) => s.game);
  const story = game?.story;
  const answer = useStore((s) => s.answerStory);
  if (!game || !story) return null;
  // Qui est en scène : le joueur dont parle l'histoire (ou celui qu'un agent propose), et le club qui appelle.
  const who = story.client ?? (story.playerId !== undefined ? game.players.find((p) => p.id === story.playerId) : undefined);
  const caller = story.clubId !== undefined ? game.clubs[story.clubId] : undefined;
  return (
    <section className="card moment story" aria-labelledby="story-title">
      <p className="kicker">Dans les coulisses</p>
      <h2 id="story-title">{story.title}</h2>
      {(who || caller) && (
        <p className="story-scene" aria-hidden="true">
          {who && <Portrait p={who} size={64} />}
          {who && caller && <Icon name="chevron" />}
          {caller && <Crest club={caller} size={48} />}
        </p>
      )}
      <p className="lead">{story.text}</p>
      <div className="choices">
        {(['a', 'b', 'c'] as const).map((k) => {
          const c = story[k];
          return (
            c && (
              <button key={k} type="button" className="choice has-art" onClick={() => answer(k)}>
                <ChoiceBody label={c.label} detail={c.detail} art={choiceArt(c.label)} given={c.effects} note={c.note} />
              </button>
            )
          );
        })}
      </div>
    </section>
  );
}

/**
 * La conférence de presse avant un match qui compte (voir core/press.ts) : deux questions au plus. Facultative : on
 * peut laisser l'adjoint répondre, ou jouer le match sans y répondre.
 */
export function PressCard() {
  const press = useStore((s) => s.game?.press);
  const players = useStore((s) => s.game?.players);
  const answer = useStore((s) => s.answerPress);
  const skip = useStore((s) => s.skipPress);
  if (!press) return null;
  const done = press.questions.every((q) => q.picked !== undefined);
  // Le joueur dont parle une question, par son nom : le jeu donne les effets de chaque réponse en chiffres.
  const whoOf = (id?: number): string | undefined => (id === undefined ? undefined : players?.find((p) => p.id === id)?.last);
  return (
    <section className="card moment press" aria-labelledby="press-title">
      <p className="kicker">Avant le match · facultatif</p>
      <h2 id="press-title">Conférence de presse</h2>
      <p className="muted">{press.why}</p>
      {press.questions.map((q, i) => (
        <div key={q.text} className="press-q">
          <p className="lead">{q.text}</p>
          {q.picked === undefined ? (
            <div className="choices">
              {q.answers.map((a, j) => (
                <button key={a.label} type="button" className="choice has-art" onClick={() => answer(i, j)}>
                  <ChoiceBody label={a.label} detail={a.detail} art={choiceArt(a.label)} given={effectChips(a.effect, whoOf(q.playerId))} note={effectNote(a.effect)} />
                </button>
              ))}
            </div>
          ) : (
            <p className="press-said">
              <Icon name="check" /> <strong>{q.answers[q.picked].label}</strong> <span className="muted">{q.answers[q.picked].detail}</span>
            </p>
          )}
        </div>
      ))}
      <div className="press-end">
        {done ? (
          <>
            <span className="muted small">Conférence terminée : place au match.</span>
            <button type="button" className="btn btn-small" onClick={skip}>
              Fermer
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-small" onClick={skip}>
            Laisser l'adjoint répondre
          </button>
        )}
      </div>
    </section>
  );
}

// ---------- Avant le match : ce qui se joue ----------

/** Dit en une phrase où en est le joueur dans la course à la montée, au titre ou au maintien. */
function stakes(game: Game): string | null {
  if (game.round < 3) return null;
  const div = game.clubs[game.userClubId].division;
  const t = standings(game, div);
  const i = t.findIndex((r) => r.clubId === game.userClubId);
  if (i < 0) return null;
  const pts = t[i].pts;
  const target = div === 0 ? 0 : MOVES - 1;
  if (i <= target) {
    const lead = pts - t[target + 1].pts;
    if (lead === 0) return `Tu es ${div === 0 ? 'en tête' : 'en position de montée'}, mais à égalité de points avec le ${ordinal(target + 2)}.`;
    return `Tu es ${div === 0 ? 'en tête' : 'en position de montée'}, avec ${points(lead)} d'avance sur le ${ordinal(target + 2)}.`;
  }
  if (div < DIVISIONS - 1 && i >= t.length - MOVES) {
    const gap = t[t.length - MOVES - 1].pts - pts;
    if (gap === 0) return 'Tu es en zone de descente, à égalité de points avec le premier club sauvé.';
    return `Tu es en zone de descente, à ${points(gap)} du maintien.`;
  }
  if (t[target].pts === pts) return `Tu es à égalité de points avec le ${ordinal(target + 1)} : ${div === 0 ? 'le titre' : 'la montée'} se joue à la différence de buts.`;
  return `Tu es à ${points(t[target].pts - pts)} ${div === 0 ? 'du titre' : 'de la montée'}.`;
}

export function MatchHype({ game, oppId, kind = 'league' }: { game: Game; oppId: number; kind?: 'league' | 'cup' | 'euro' }) {
  const cup = kind === 'cup';
  const div = game.clubs[game.userClubId].division;
  const t = standings(game, div);
  const pos = (id: number): number => t.findIndex((r) => r.clubId === id) + 1;
  const tags: { text: string; cls: string }[] = [];
  if (kind === 'euro') {
    const opp = game.clubs[oppId];
    tags.push({ text: `Soirée européenne · ${opp.country ?? 'étranger'}`, cls: 'tag-good' });
    tags.push({ text: 'Élimination directe : tirs au but en cas de nul', cls: 'tag-mid' });
  } else if (cup) {
    tags.push({ text: 'Élimination directe : tirs au but en cas de nul', cls: 'tag-mid' });
    if (game.clubs[oppId].division < div) tags.push({ text: 'Exploit possible : adversaire de division supérieure', cls: 'tag-good' });
  } else {
    if (game.round >= 3 && pos(game.userClubId) <= 3 && pos(oppId) <= 3) tags.push({ text: 'Choc au sommet', cls: 'tag-mid' });
    if (game.round >= 3 && pos(game.userClubId) >= t.length - 2 && pos(oppId) >= t.length - 2) tags.push({ text: 'Match de la peur', cls: 'tag-mid' });
    if (game.round === ROUNDS - 1) tags.push({ text: 'Dernière journée', cls: 'tag-good' });
    const target = targetBoost(game);
    if (target > 1) tags.push({ text: `Tout le monde veut te battre : adversaire +${Math.round((target - 1) * 100)} %`, cls: 'tag-bad' });
  }
  const line =
    kind === 'euro'
      ? `Une qualification rapporte ${fmtMoney(EURO_PRIZE[game.euro.round])}.`
      : cup
        ? `Une qualification rapporte ${fmtMoney(CUP_PRIZE[game.cup.round])}.`
        : stakes(game);
  const derby = isDerby(game, oppId);
  if (tags.length === 0 && !line && !game.nextBoost && !derby) return null;
  return (
    <div className="hype">
      {derby && <DerbyBand game={game} oppId={oppId} />}
      {tags.length > 0 && (
        <p className="hype-tags">
          {tags.map((x) => (
            <span key={x.text} className={`tag ${x.cls}`}>
              {x.text}
            </span>
          ))}
        </p>
      )}
      {line && <p className="hype-line">{line}</p>}
      {game.nextBoost && <p className="hype-boost">Pour ce match — {game.nextBoost.label}.</p>}
    </div>
  );
}

export function FansMeter({ game }: { game: Game }) {
  const effect = Math.round((fanFactor(game) - 1) * 100);
  const mood = game.fans >= 75 ? 'en fête' : game.fans >= 55 ? 'contents' : game.fans >= 40 ? 'partagés' : game.fans >= 20 ? 'mécontents' : 'en colère';
  const tone = game.fans >= 55 ? 'good' : game.fans >= 40 ? 'warn' : 'bad';
  return (
    <div className="ds-section">
      <div className="fans-head">
        <Ring value={game.fans} size={64} tone={tone} label={`Humeur des supporters : ${game.fans} sur 100, ${mood}`} />
        <div>
          <strong className={`board-mood is-${tone}`}>{mood}</strong>
          <span className={effect >= 0 ? 'money-good' : 'money-bad'}>
            Billetterie {effect >= 0 ? '+' : '−'}
            {Math.abs(effect)} %
          </span>
        </div>
      </div>
      <Info label="Ce qui fait bouger leur humeur">
        <p>Une victoire fait monter l'humeur, une défaite la fait baisser ; le derby compte double. Plus les supporters sont contents, plus le stade rapporte.</p>
      </Info>
    </div>
  );
}

// ---------- La Coupe ----------

export function CupCard() {
  const game = useStore((s) => s.game)!;
  const me = game.userClubId;
  const cup = game.cup;
  if (cup.rounds.length === 0) {
    return (
      <section className="card ds-section">
        <Head title="Coupe" />
        <Note icon="trophy">La Coupe commencera à la saison prochaine.</Note>
      </section>
    );
  }
  const last = cup.rounds.length - 1;
  const score = (t: (typeof cup.rounds)[number][number]): string =>
    t.hg === null ? 'à jouer' : t.home === me ? `${t.hg} – ${t.ag}${t.aet ? ' a.p.' : ''}` : `${t.ag} – ${t.hg}${t.aet ? ' a.p.' : ''}`;
  const out = cup.rounds.some((ties) => ties.some((t) => (t.home === me || t.away === me) && tieWinner(t) !== null && tieWinner(t) !== me));

  return (
    <section className="card ds-section">
      <Head title={`Coupe · saison ${game.season}`}>{cup.winner === me ? <Tag tone="good" solid>vainqueur</Tag> : out ? <Tag tone="bad">éliminé</Tag> : <Tag tone="good">en course</Tag>}</Head>
      <Note icon="trophy" tone={out ? 'bad' : undefined}>
        {cupStatus(game)}
      </Note>
      <ol className="ds-list fixture-list">
        {cup.rounds.map((ties, k) => {
          const tie = ties.find((t) => t.home === me || t.away === me);
          if (!tie) return null;
          const opp = game.clubs[tie.home === me ? tie.away : tie.home];
          const w = tieWinner(tie);
          return (
            <li key={k} className={w === null ? 'is-next' : 'is-played'}>
              <Row
                lead={<Crest club={opp} size={30} />}
                title={opp.name}
                sub={
                  <>
                    {CUP_ROUND_NAMES[k]} · {tie.home === me ? 'à domicile' : "à l'extérieur"}
                    {tie.pens ? ` · tirs au but ${tie.home === me ? tie.pens[0] : tie.pens[1]} à ${tie.home === me ? tie.pens[1] : tie.pens[0]}` : ''}
                  </>
                }
                end={
                  w === null ? (
                    <Tag tone="warn" solid>
                      à jouer
                    </Tag>
                  ) : (
                    <span className="fx-result">
                      <strong>{score(tie)}</strong>
                      <span className={`form-dot form-${w === me ? 'V' : 'D'}`}>{w === me ? 'V' : 'D'}</span>
                    </span>
                  )
                }
              />
            </li>
          );
        })}
      </ol>
      <details className="ds-info">
        <summary>{cup.winner !== null ? 'Voir la finale' : `Voir tous les matchs : ${CUP_ROUND_NAMES[last].toLowerCase()}`}</summary>
        <div className="ds-info-body">
          <ul className="results">
            {cup.rounds[last].map((t) => (
              <li key={`${t.home}-${t.away}`} className={t.home === me || t.away === me ? 'is-me' : ''}>
                <span className="res-home">{game.clubs[t.home].name}</span>
                <span className="res-score">{t.hg === null ? '–' : `${t.hg} – ${t.ag}`}</span>
                <span className="res-away">{game.clubs[t.away].name}</span>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </section>
  );
}

// ---------- La Coupe d'Europe ----------

export function EuroCard() {
  const game = useStore((s) => s.game)!;
  const me = game.userClubId;
  const euro = game.euro;
  if (!inEuro(game)) {
    return (
      <section className="card ds-section euro">
        <Head title="Coupe d'Europe" />
        <Note icon="star">{euroStatus(game)}</Note>
      </section>
    );
  }
  return (
    <section className="card ds-section euro">
      <Head title={`Coupe d'Europe · saison ${game.season}`} />
      <Note icon="star">{euroStatus(game)}</Note>
      <ol className="ds-list fixture-list">
        {euro.rounds.map((ties, k) => {
          const tie = ties.find((t) => t.home === me || t.away === me);
          if (!tie) return null;
          const opp = game.clubs[tie.home === me ? tie.away : tie.home];
          const w = euroTieWinner(tie);
          const mine = tie.home === me;
          return (
            <li key={k} className={w === null ? 'is-next' : 'is-played'}>
              <Row
                lead={<Crest club={opp} size={30} />}
                title={opp.name}
                sub={
                  <>
                    {EURO_ROUND_NAMES[k]}
                    {opp.country ? ` · ${opp.country}` : ''}
                    {tie.pens ? ` · t.a.b. ${mine ? tie.pens[0] : tie.pens[1]}-${mine ? tie.pens[1] : tie.pens[0]}` : ''}
                  </>
                }
                end={
                  tie.hg === null ? (
                    <Tag tone="warn">après la J{EURO_AT[k]}</Tag>
                  ) : (
                    <span className="fx-result">
                      <strong>
                        {mine ? tie.hg : tie.ag} – {mine ? tie.ag : tie.hg}
                        {tie.aet ? ' a.p.' : ''}
                      </strong>
                      {w !== null && <span className={`form-dot form-${w === me ? 'V' : 'D'}`}>{w === me ? 'V' : 'D'}</span>}
                    </span>
                  )
                }
              />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- Les objectifs de la direction ----------

const STATE_ICON = { ok: 'check', ko: 'alert', pending: 'target' } as const satisfies Record<string, IconName>;
const STATE_WORD = { ok: 'atteint', ko: 'manqué', pending: 'en cours' } as const;

/** Les objectifs de la direction ; `fold` les range dans un volet sur téléphone (l'écran Club, où ils ne sont qu'un rappel). */
export function ObjectivesCard({ title = 'Objectifs de la direction', trust = false, fold = false }: { title?: string; trust?: boolean; fold?: boolean }) {
  const game = useStore((s) => s.game)!;
  const goSub = useStore((s) => s.goSub);
  if (game.objectives.length === 0) return null;
  const t = trustOf(game);
  const list = (
    <ul className="ds-list is-flush">
      {game.objectives.map((o) => {
        const st = objectiveStatus(game, o);
        return (
          <li key={o.id}>
            <Row
              className={`objective obj-${st.state}`}
              lead={
                <span className="obj-mark" role="img" aria-label={STATE_WORD[st.state]}>
                  <Icon name={STATE_ICON[st.state]} />
                </span>
              }
              title={o.text}
              sub={st.progress}
              wrap
              end={<span className="obj-reward">+{fmtMoney(o.reward)}</span>}
            />
          </li>
        );
      })}
    </ul>
  );
  const reached = game.objectives.filter((o) => objectiveStatus(game, o).state === 'ok').length;
  return (
    <section className="card">
      <Head title={title}>
        {trust && (
          <button type="button" className="linklike small" onClick={() => goSub('manage', 'direction')} title="Confiance de la direction : voir Gestion › Direction">
            Confiance <strong className={boardMood(t).cls}>{t}/100</strong>
          </button>
        )}
      </Head>
      {fold ? (
        <Fold label={`Voir les ${game.objectives.length} objectifs`} extra={reached > 0 ? <Tag tone="good">{reached} atteint{reached > 1 ? 's' : ''}</Tag> : undefined}>
          {list}
        </Fold>
      ) : (
        list
      )}
    </section>
  );
}

// ---------- Palmarès ----------

export function TrophyScreen() {
  const game = useStore((s) => s.game)!;
  const rec = game.records;
  const titles = game.history.filter((h) => h.outcome === 'champion' || h.outcome === 'promu');
  // Un trophée gagné depuis la dernière visite de la vitrine y descend en s'animant (une seule fois).
  const won = (game.national?.wins.length ?? 0) + game.euroWins.length + game.cupWins.length + titles.length;
  const newest = Math.max(0, ...(game.national?.wins ?? []), ...game.euroWins, ...game.cupWins, ...titles.map((h) => h.season));
  const [fresh] = useState(() => {
    try {
      const key = `coach-express-vitrine-${game.seed}`;
      const seen = Number(localStorage.getItem(key) ?? '-1');
      localStorage.setItem(key, String(won));
      return seen >= 0 && won > seen ? newest : null;
    } catch {
      return null;
    }
  });
  const drop = (season: number): string => (season === fresh ? ' is-new' : '');
  const scorers = [...game.legends].filter((l) => l.goals > 0).sort((a, b) => b.goals - a.goals || a.apps - b.apps).slice(0, 8);
  const loyal = [...game.legends].sort((a, b) => b.apps - a.apps).slice(0, 5);
  const best = [...game.history].sort((a, b) => a.division - b.division || a.position - b.position)[0];
  // Le nom du club n'apparaît dans la liste des saisons que si l'entraîneur en a dirigé plusieurs.
  const manyClubs = new Set(game.history.map((h) => h.club).filter(Boolean)).size > 1;

  const tab = (useStore((s) => s.sub.trophy) as 'vitrine' | 'trophees' | 'records' | 'defis' | undefined) ?? 'vitrine';
  const goSub = useStore((s) => s.goSub);
  const go = useStore((s) => s.go);

  return (
    <div className="subpage">
      <SubTabs
        items={sectionItems(game, 'trophy', tab) as (SectionItem & { id: typeof tab })[]}
        value={tab}
        onChange={(id) => goSub('trophy', id)}
        label="Palmarès"
        back={{ label: SECTION_LABEL.trophy, onBack: () => go('trophy') }}
      />
      {tab === 'vitrine' && (
      <div className="screen screen-two">
      <div className="col">
      <section className="card ds-section">
        <Head title="La vitrine">{won > 0 && <Tag tone="warn">{won} trophée{won > 1 ? 's' : ''}</Tag>}</Head>
        {game.edited && (
          <Note tone="warn" icon="alert">
            Monde modifié : des joueurs ont été retouchés dans l’éditeur depuis la saison {game.edited.season}, journée {game.edited.round + 1}.
          </Note>
        )}
        {titles.length === 0 && game.cupWins.length === 0 && game.euroWins.length === 0 && !(game.national?.wins.length) ? (
          <Note icon="trophy">Vitrine vide : ta première montée ou ton premier titre s’y rangera.</Note>
        ) : (
          <ul className="cups">
            {(game.national?.wins ?? []).map((season) => (
              <li key={`nations-${season}`} className={`cup cup-gold cup-euro${drop(season)}`}>
                <strong>Coupe des nations (France)</strong>
                <span className="muted">Saison {season}</span>
              </li>
            ))}
            {game.euroWins.map((season) => (
              <li key={`europe-${season}`} className={`cup cup-gold cup-euro${drop(season)}`}>
                <strong>Champion d'Europe</strong>
                <span className="muted">Saison {season}</span>
              </li>
            ))}
            {game.cupWins.map((season) => (
              <li key={`coupe-${season}`} className={`cup cup-gold${drop(season)}`}>
                <strong>Vainqueur de la Coupe</strong>
                <span className="muted">Saison {season}</span>
              </li>
            ))}
            {titles.map((h) => (
              <li key={h.season} className={`${h.outcome === 'champion' ? 'cup cup-gold' : 'cup'}${drop(h.season)}`}>
                <strong>{h.outcome === 'champion' ? `Champion de ${leagueName(game, h.division)}` : `Montée en ${leagueName(game, h.division - 1)}`}</strong>
                <span className="muted">
                  Saison {h.season} · {h.points} points
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <CareerCard game={game} />
      <DerbiesCard game={game} />
      </div>
      <div className="col">
      {/* Après de nombreuses saisons, seule cette liste défile : le reste de l'écran ne bouge pas. */}
      <section className="card fill">
        <Head title="Tes saisons">{game.history.length > 0 && <Tag>{game.history.length} terminée{game.history.length > 1 ? 's' : ''}</Tag>}</Head>
        <SeasonPath game={game} />
        {game.history.length === 0 ? (
          <Note icon="calendar">Ta première saison est en cours.</Note>
        ) : (
          <ul className="ds-list season-list">
            {[...game.history].reverse().map((h) => (
              <li key={h.season}>
                <Row
                  className={`season-row is-${h.outcome}`}
                  lead={<span className="season-num">S{h.season}</span>}
                  title={
                    <>
                      {ordinal(h.position)} de {leagueName(game, h.division)} <span className="season-pts">· {h.points} pts</span>
                    </>
                  }
                  wrap
                  sub={
                    <>
                      {manyClubs && h.club ? `${h.club} · ` : ''}
                      {h.best ? `joueur de la saison : ${h.best}` : ''}
                      {h.divisionBest ? ` · ${h.divisionBest} élu joueur de la saison de la division` : ''}
                      {h.inEleven ? ` · ${h.inEleven} dans le onze type` : ''}
                    </>
                  }
                  end={h.outcome !== 'maintenu' ? <Tag tone={h.outcome === 'relegue' ? 'bad' : h.outcome === 'champion' ? 'warn' : 'good'}>{OUTCOME_TAG[h.outcome]}</Tag> : undefined}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
      </div>
      )}

      {tab === 'trophees' && (
      <div className="screen screen-one">
      <section className="card fill ds-section">
        <Head title="Trophées">
          <Tag tone="warn">
            {game.badges.length} sur {BADGES.length}
          </Tag>
        </Head>
        <Meter value={game.badges.length} max={BADGES.length} tone="warn" size="thick" label={`${game.badges.length} trophées débloqués sur ${BADGES.length}`} />
        <ul className="trophy-grid">
          {BADGES.map((b) => {
            const got = game.badges.includes(b.id);
            return (
              <li key={b.id} className={got ? 'is-got' : undefined}>
                <span className="trophy-icon">
                  <Icon name={got ? 'trophy' : 'target'} />
                </span>
                <span className="trophy-text">
                  <strong>{b.title}</strong>
                  <span>{b.text}</span>
                </span>
                <span className="sr-only">{got ? "Débloqué" : "À débloquer"}</span>
              </li>
            );
          })}
        </ul>
      </section>
      </div>
      )}

      {tab === 'defis' && <ChallengesPage game={game} />}
      {tab === 'records' && (
      <div className="screen screen-two">
      <div className="col">
      <section className="card ds-section">
        <Head title="Records du club" />
        <div className="ds-stats">
          <Stat label="Victoires" icon="star" value={rec.wins} note={`en ${matches(rec.played)}`} />
          <Stat label="Série" icon="bolt" value={rec.bestStreak} note="victoires de suite" />
          <Stat label="Invaincu" icon="check" value={rec.bestUnbeaten} note="matchs sans défaite" />
          <Stat label="Meilleure saison" icon="trophy" value={best ? ordinal(best.position) : '–'} note={best ? `${leagueName(game, best.division)}, saison ${best.season}` : 'première saison en cours'} />
        </div>
        <Row className="owner-row" lead={<Icon name="ball" />} title="Plus large victoire" sub={rec.bigWin ? rec.bigWin.text : 'Aucune encore'} wrap />
        <Row
          className="owner-row"
          lead={<Icon name="target" />}
          title="Défis de la période"
          sub={`${rec.challengesDone ?? 0} réussi${(rec.challengesDone ?? 0) > 1 ? 's' : ''} · ${rec.perfectPeriods ?? 0} période${(rec.perfectPeriods ?? 0) > 1 ? 's' : ''} sans faute`}
          wrap
        />
      </section>
      </div>
      <div className="col">
      <section className="card fill">
        <Head title="Légendes du club" />
        {scorers.length === 0 ? (
          <Note icon="ball">Les meilleurs buteurs de l'histoire du club s'afficheront ici après ton premier but.</Note>
        ) : (
          <>
            <div className="sq-group">
              <h3>Meilleurs buteurs de l'histoire</h3>
              <ol className="ds-list rank-list">
                {scorers.map((l, i) => (
                  <li key={l.id}>
                    <span className="rank-num">{i + 1}</span>
                    <Row
                      title={l.name}
                      sub={matches(l.apps)}
                      end={
                        <span className="rank-value">
                          <strong>{l.goals}</strong>
                          <small>but{l.goals > 1 ? 's' : ''}</small>
                        </span>
                      }
                    />
                  </li>
                ))}
              </ol>
            </div>
            <div className="sq-group">
              <h3>Les plus fidèles</h3>
              <ol className="ds-list rank-list">
                {loyal.map((l, i) => (
                  <li key={l.id}>
                    <span className="rank-num">{i + 1}</span>
                    <Row
                      title={l.name}
                      end={
                        <span className="rank-value">
                          <strong>{l.apps}</strong>
                          <small>matchs</small>
                        </span>
                      }
                    />
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </section>
      </div>
      </div>
      )}
    </div>
  );
}

const OUTCOME_TAG = { champion: 'Champion', promu: 'Montée', relegue: 'Descente', maintenu: '' } as const;
