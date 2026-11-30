// Cartes de récompense, petites histoires, enjeu du prochain match et onglet Palmarès.

import { useState } from 'react';
import { CUP_PRIZE, CUP_ROUND_NAMES, cupStatus, tieWinner } from '../core/cup';
import { fanFactor, fmtMoney } from '../core/economy';
import { EURO_AT, EURO_PRIZE, EURO_ROUND_NAMES, euroStatus, euroTieWinner, inEuro } from '../core/euro';
import { objectiveStatus } from '../core/objectives';
import { standings, targetBoost } from '../core/game';
import { BADGES } from '../core/hooks';
import type { Game } from '../core/types';
import { DIV_NAMES, DIVISIONS, MOVES, ROUNDS } from '../core/world';
import { useStore } from '../store';
import { Crest, ordinal, SubTabs } from './bits';
import { boardMood, trustOf } from '../core/board';
import { CareerCard } from './coach';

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
  const every = n > 12 ? 2 : 1;
  return (
    <figure className="season-path">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Parcours du club : ${done.map((d) => `saison ${d.season}, ${ordinal(d.position)} de ${DIV_NAMES[d.division]}`).join(' ; ')}`}>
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
            <title>{`Saison ${p.season} : ${ordinal(p.position)} de ${DIV_NAMES[p.division]}, ${p.points} points${p.outcome === 'champion' ? ' · champion' : p.outcome === 'promu' ? ' · montée' : p.outcome === 'relegue' ? ' · descente' : ''}`}</title>
            <circle cx={p.x} cy={p.y} r="12" fill="transparent" />
            <circle cx={p.x} cy={p.y} r={p.outcome === 'champion' ? 6 : 4.5} fill={p.outcome === 'champion' ? 'var(--warn)' : 'var(--accent)'} stroke="#0e1c16" strokeWidth="2" />
            {i % every === 0 && (
              <text x={p.x} y={H - 6} textAnchor="middle" className="sp-axis">
                S{p.season}
              </text>
            )}
          </g>
        ))}
        <g className="sp-point">
          <title>{`Saison ${now.season}, en cours : ${ordinal(now.position)} de ${DIV_NAMES[now.division]}`}</title>
          <circle cx={cur.x} cy={cur.y} r="12" fill="transparent" />
          <circle cx={cur.x} cy={cur.y} r="4.5" fill="#0e1c16" stroke="var(--accent)" strokeWidth="2" />
          <text x={cur.x} y={H - 6} textAnchor="middle" className="sp-axis">
            S{now.season}
          </text>
          <text x={cur.x + 10} y={cur.y + 4} className="sp-label">
            {ordinal(now.position)} · en cours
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
  const rewards = useStore((s) => s.game?.rewards);
  const pick = useStore((s) => s.pickReward);
  if (!rewards) return null;
  return (
    <section className="card moment" aria-labelledby="reward-title">
      <p className="kicker">Récompense d'après-match</p>
      <h2 id="reward-title">Choisis une carte</h2>
      <p className="lead">Une seule des trois. Les deux autres disparaissent.</p>
      <div className="choices">
        {rewards.map((r, i) => (
          <button key={i} type="button" className={`choice reward reward-${r.kind}`} onClick={() => pick(i)}>
            <strong>{r.title}</strong>
            <span>{r.text}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function StoryCard() {
  const story = useStore((s) => s.game?.story);
  const answer = useStore((s) => s.answerStory);
  if (!story) return null;
  return (
    <section className="card moment story" aria-labelledby="story-title">
      <p className="kicker">Dans les coulisses</p>
      <h2 id="story-title">{story.title}</h2>
      <p className="lead">{story.text}</p>
      <div className="choices">
        <button type="button" className="choice" onClick={() => answer('a')}>
          <strong>{story.a.label}</strong>
          <span>{story.a.detail}</span>
        </button>
        <button type="button" className="choice" onClick={() => answer('b')}>
          <strong>{story.b.label}</strong>
          <span>{story.b.detail}</span>
        </button>
        {story.c && (
          <button type="button" className="choice" onClick={() => answer('c')}>
            <strong>{story.c.label}</strong>
            <span>{story.c.detail}</span>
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
  if (oppId === game.rivalId) tags.push({ text: 'Derby : les supporters comptent double', cls: 'tag-bad' });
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
  if (tags.length === 0 && !line && !game.nextBoost) return null;
  return (
    <div className="hype">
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
  return (
    <div className="fans">
      <div className="stat-row">
        <span className="muted">Supporters {mood}</span>
        <strong>{game.fans}/100</strong>
      </div>
      <div className="meter" role="img" aria-label={`Humeur des supporters : ${game.fans} sur 100`}>
        <span style={{ width: `${game.fans}%` }} className={game.fans < 40 ? 'meter-low' : ''} />
      </div>
      <p className="muted small">
        Billetterie {effect >= 0 ? '+' : '−'}
        {Math.abs(effect)} %
      </p>
      <details className="more">
        <summary>Comment ça marche</summary>
        <p>Une victoire fait monter l'humeur, une défaite la fait baisser ; le derby compte double. Plus les supporters sont contents, plus le stade rapporte.</p>
      </details>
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
      <section className="card">
        <h2>Coupe</h2>
        <p className="muted">La Coupe commencera à la saison prochaine.</p>
      </section>
    );
  }
  const last = cup.rounds.length - 1;
  const score = (t: (typeof cup.rounds)[number][number]): string =>
    t.hg === null ? 'à jouer' : `${t.hg} – ${t.ag}${t.aet ? ' a.p.' : ''}${t.pens ? ` (tirs au but ${t.pens[0]} à ${t.pens[1]})` : ''}`;

  return (
    <section className="card">
      <h2>Coupe · saison {game.season}</h2>
      <p className="hype-line">{cupStatus(game)}</p>
      <ol className="fixtures">
        {cup.rounds.map((ties, k) => {
          const tie = ties.find((t) => t.home === me || t.away === me);
          if (!tie) return null;
          const opp = game.clubs[tie.home === me ? tie.away : tie.home];
          const w = tieWinner(tie);
          return (
            <li key={k} className={w === null ? 'is-next' : ''}>
              <span className="fx-cup">{CUP_ROUND_NAMES[k]}</span>
              <span className="club-cell fx-opp">
                <Crest club={opp} size={20} />
                {opp.name}
              </span>
              <span className="fx-score">
                {score(tie)} {w !== null && <span className={`form-dot form-${w === me ? 'V' : 'D'}`}>{w === me ? 'V' : 'D'}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <details className="cup-all">
        <summary>
          {cup.winner !== null ? 'Voir la finale' : `Voir tous les matchs : ${CUP_ROUND_NAMES[last].toLowerCase()}`}
        </summary>
        <ul className="results">
          {cup.rounds[last].map((t) => (
            <li key={`${t.home}-${t.away}`} className={t.home === me || t.away === me ? 'is-me' : ''}>
              <span className="res-home">{game.clubs[t.home].name}</span>
              <span className="res-score">{t.hg === null ? '–' : `${t.hg} – ${t.ag}`}</span>
              <span className="res-away">{game.clubs[t.away].name}</span>
            </li>
          ))}
        </ul>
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
      <section className="card">
        <h2>Coupe d'Europe</h2>
        <p className="muted">{euroStatus(game)}</p>
      </section>
    );
  }
  return (
    <section className="card euro">
      <h2>Coupe d'Europe · saison {game.season}</h2>
      <p className="hype-line">{euroStatus(game)}</p>
      <ol className="fixtures">
        {euro.rounds.map((ties, k) => {
          const tie = ties.find((t) => t.home === me || t.away === me);
          if (!tie) return null;
          const opp = game.clubs[tie.home === me ? tie.away : tie.home];
          const w = euroTieWinner(tie);
          return (
            <li key={k} className={w === null ? 'is-next' : ''}>
              <span className="fx-cup">{EURO_ROUND_NAMES[k]}</span>
              <span className="club-cell fx-opp">
                <Crest club={opp} size={20} />
                <span className="club-name">{opp.name}</span>
              </span>
              <span className="fx-score">
                {tie.hg === null ? <span className="muted">après la J{EURO_AT[k]}</span> : `${tie.home === me ? tie.hg : tie.ag} – ${tie.home === me ? tie.ag : tie.hg}${tie.aet ? ' a.p.' : ''}${tie.pens ? ` (t.a.b. ${tie.home === me ? tie.pens[0] : tie.pens[1]}-${tie.home === me ? tie.pens[1] : tie.pens[0]})` : ''}`}
                {w !== null && <span className={`form-dot form-${w === me ? 'V' : 'D'}`}>{w === me ? 'V' : 'D'}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- Les objectifs de la direction ----------

const STATE_MARK = { ok: '✓', ko: '✗', pending: '•' } as const;
const STATE_WORD = { ok: 'atteint', ko: 'manqué', pending: 'en cours' } as const;

export function ObjectivesCard({ title = 'Objectifs de la direction', trust = false }: { title?: string; trust?: boolean }) {
  const game = useStore((s) => s.game)!;
  const goSub = useStore((s) => s.goSub);
  if (game.objectives.length === 0) return null;
  const t = trustOf(game);
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        {trust && (
          <button type="button" className="linklike small" onClick={() => goSub('manage', 'direction')} title="Confiance de la direction : voir Gestion › Direction">
            Confiance <strong className={boardMood(t).cls}>{t}/100</strong>
          </button>
        )}
      </div>
      <ul className="objectives">
        {game.objectives.map((o) => {
          const st = objectiveStatus(game, o);
          return (
            <li key={o.id} className={`objective obj-${st.state}`}>
              <span className="obj-mark" aria-label={STATE_WORD[st.state]} role="img">
                {STATE_MARK[st.state]}
              </span>
              <span className="obj-text">
                {o.text}
                <span className="muted small"> · {st.progress}</span>
              </span>
              <span className="obj-reward">+{fmtMoney(o.reward)}</span>
            </li>
          );
        })}
      </ul>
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
  const rival = game.rivalId >= 0 ? game.clubs[game.rivalId] : null;
  const scorers = [...game.legends].filter((l) => l.goals > 0).sort((a, b) => b.goals - a.goals || a.apps - b.apps).slice(0, 8);
  const loyal = [...game.legends].sort((a, b) => b.apps - a.apps).slice(0, 5);
  const best = [...game.history].sort((a, b) => a.division - b.division || a.position - b.position)[0];
  // Le nom du club n'apparaît dans la liste des saisons que si l'entraîneur en a dirigé plusieurs.
  const manyClubs = new Set(game.history.map((h) => h.club).filter(Boolean)).size > 1;

  const tab = (useStore((s) => s.sub.trophy) as 'vitrine' | 'trophees' | 'records' | undefined) ?? 'vitrine';
  const goSub = useStore((s) => s.goSub);
  const items = [
    { id: 'vitrine' as const, label: 'Vitrine et saisons' },
    { id: 'trophees' as const, label: `Trophées (${game.badges.length}/${BADGES.length})` },
    { id: 'records' as const, label: 'Records et légendes' },
  ];

  return (
    <div className="subpage">
      <SubTabs items={items} value={tab} onChange={(id) => goSub('trophy', id)} label="Palmarès" />
      {tab === 'vitrine' && (
      <div className="screen screen-two">
      <div className="col">
      <section className="card fill">
        <h2>La vitrine</h2>
        {titles.length === 0 && game.cupWins.length === 0 && game.euroWins.length === 0 && !(game.national?.wins.length) ? (
          <p className="muted">La vitrine est vide pour l'instant. Ta première montée ou ton premier titre viendra s'y ranger.</p>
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
                <strong>{h.outcome === 'champion' ? `Champion de ${DIV_NAMES[h.division]}` : `Montée en ${DIV_NAMES[h.division - 1]}`}</strong>
                <span className="muted">
                  Saison {h.season} · {h.points} points
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <CareerCard game={game} />
      {rival && (
        <section className="card">
          <h2>Ton rival</h2>
          <p className="rival-line">
            <Crest club={rival} size={28} />
            <span>
              <strong>{rival.name}</strong>. Contre lui, l'humeur des supporters et la prime de résultat comptent double.
            </span>
          </p>
        </section>
      )}
      </div>
      <div className="col">
      {/* Après de nombreuses saisons, seule cette liste défile : le reste de l'écran ne bouge pas. */}
      <section className="card fill">
        <h2>Tes saisons</h2>
        <SeasonPath game={game} />
        {game.history.length === 0 ? (
          <p className="muted">Ta première saison est en cours.</p>
        ) : (
          <ul className="history">
            {game.history.map((h) => (
              <li key={h.season}>
                <span>
                  Saison {h.season} · {DIV_NAMES[h.division]} · {ordinal(h.position)} <span className="muted">({h.points} pts)</span>
                  {manyClubs && h.club && <span className="muted"> · {h.club}</span>}
                  {h.best && <span className="muted"> · joueur de la saison : {h.best}</span>}
                  {h.divisionBest && <span className="money-good"> · {h.divisionBest} élu joueur de la saison de la division</span>}
                  {h.inEleven ? <span className="muted"> · {h.inEleven} dans le onze type de la division</span> : null}
                </span>
                {h.outcome !== 'maintenu' && (
                  <span className={`tag ${h.outcome === 'relegue' ? 'tag-bad' : 'tag-good'}`}>{OUTCOME_TAG[h.outcome]}</span>
                )}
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
      <section className="card fill">
        <div className="card-head">
          <h2>Trophées</h2>
          <p className="muted">
            {game.badges.length} débloqués sur {BADGES.length}
          </p>
        </div>
        <ul className="badges badges-wide">
          {BADGES.map((b) => {
            const got = game.badges.includes(b.id);
            return (
              <li key={b.id} className={got ? 'badge is-got' : 'badge'}>
                <strong>{b.title}</strong>
                <span className="badge-text">{b.text}</span>
                <span className="badge-state">{got ? 'Débloqué' : 'À débloquer'}</span>
              </li>
            );
          })}
        </ul>
      </section>
      </div>
      )}

      {tab === 'records' && (
      <div className="screen screen-two">
      <div className="col">
      <section className="card">
        <h2>Records du club</h2>
        <dl className="ledger">
          <div>
            <dt>Victoires</dt>
            <dd>
              {rec.wins} en {matches(rec.played)}
            </dd>
          </div>
          <div>
            <dt>Plus large victoire</dt>
            <dd className="wrap">{rec.bigWin ? rec.bigWin.text : 'Aucune encore'}</dd>
          </div>
          <div>
            <dt>Victoires de suite (record)</dt>
            <dd>{rec.bestStreak}</dd>
          </div>
          <div>
            <dt>Matchs sans défaite (record)</dt>
            <dd>{rec.bestUnbeaten}</dd>
          </div>
          <div>
            <dt>Meilleure saison</dt>
            <dd className="wrap">{best ? `${ordinal(best.position)} de ${DIV_NAMES[best.division]} (saison ${best.season})` : 'Première saison en cours'}</dd>
          </div>
        </dl>
      </section>
      </div>
      <div className="col">
      <section className="card fill">
        <h2>Légendes du club</h2>
        {scorers.length === 0 ? (
          <p className="muted">Les meilleurs buteurs de l'histoire du club s'afficheront ici après ton premier but.</p>
        ) : (
          <>
            <h3 className="sub">Meilleurs buteurs de l'histoire</h3>
            <ol className="scorers">
              {scorers.map((l) => (
                <li key={l.id}>
                  <span>
                    {l.name} <span className="muted">· {matches(l.apps)}</span>
                  </span>
                  <strong>{l.goals}</strong>
                </li>
              ))}
            </ol>
            <h3 className="sub">Les plus fidèles</h3>
            <ol className="scorers">
              {loyal.map((l) => (
                <li key={l.id}>
                  <span>{l.name}</span>
                  <strong>{matches(l.apps)}</strong>
                </li>
              ))}
            </ol>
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
