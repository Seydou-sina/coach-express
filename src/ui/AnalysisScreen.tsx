// L'analyse d'un match (voir matchAnalysis.ts), en cinq onglets : les chiffres des deux équipes ; les tirs (leur carte
// et les buts attendus au fil du match) ; les cartes de chaleur (une équipe, ou un joueur) ; le réseau de passes ; les
// chiffres de chaque joueur. Elle s'ouvre à la fin d'un match et depuis la relecture d'un match exporté.
//
// Les deux équipes gardent leurs couleurs (celles des duels de statistiques), et leur nom est toujours écrit à côté : la
// couleur seule ne dit jamais de qui il s'agit. Chaque carte a son tableau (la liste des tirs, les chiffres des joueurs),
// et le survol n'est jamais le seul moyen de lire un chiffre.

import { useMemo, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { SubTabs } from './bits';
import { Duel, Head, Note } from './ds';
import { hexToRgb, teamColors } from './kit';
import { analyzeMatch, HEAT, heatOf, PITCH, type MatchAnalysis, type PlayerFigures, type ShotMark, type ShotOutcome } from './matchAnalysis';
import type { MatchFile } from './replay';

type Tab = 'chiffres' | 'tirs' | 'chaleur' | 'passes' | 'joueurs';
const TABS: { id: Tab; label: string }[] = [
  { id: 'chiffres', label: 'Chiffres' },
  { id: 'tirs', label: 'Tirs' },
  { id: 'chaleur', label: 'Chaleur' },
  { id: 'passes', label: 'Passes' },
  { id: 'joueurs', label: 'Joueurs' },
];
const OUTCOME: Record<ShotOutcome, string> = { goal: 'But', save: 'Arrêté', miss: 'À côté', post: 'Sur le poteau' };
/** La couleur de la chaleur : une seule teinte, de plus en plus présente (et sa légende). */
const HEAT_COLOR = '#ffc857';
const POS_ORDER = { G: 0, D: 1, M: 2, A: 3 } as const;

const fr1 = (n: number): string => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fr2 = (n: number): string => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** « Amadou Traoré » → « A. Traoré ». */
const shortName = (name: string): string => {
  const [first, ...rest] = name.split(' ');
  return rest.length > 0 ? `${first[0]}. ${rest.join(' ')}` : name;
};
/** « Amadou Traoré » → « AT ». */
const initials = (name: string): string => {
  const parts = name.split(' ').filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
};

export function AnalysisScreen({ file, me, onClose, closeLabel }: { file: MatchFile; me?: 0 | 1; onClose: () => void; closeLabel: string }) {
  const a = useMemo(() => analyzeMatch(file), [file]);
  const [tab, setTab] = useState<Tab>('chiffres');
  const [side, setSide] = useState<0 | 1>(me ?? 0);
  const colors = teamColors(file.teams[0].colors, file.teams[1].colors);
  const names: [string, string] = [file.teams[0].short, file.teams[1].short];
  const { score } = file.match;

  const pickSide = (
    <div className="seg-row" role="group" aria-label="Équipe analysée">
      {([0, 1] as const).map((s) => (
        <button key={s} type="button" className={s === side ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={s === side} onClick={() => setSide(s)}>
          <span className="an-swatch" style={{ background: colors[s] }} aria-hidden="true" />
          {file.teams[s].name}
        </button>
      ))}
    </div>
  );

  return (
    <div className="shell shell-match">
      <main className="main">
        <div className="screen screen-analysis">
          <section className="card an-head" aria-label="Analyse du match">
            <p className="kicker">Analyse · {file.match.title}</p>
            <p className="an-score">
              <span>{file.teams[0].name}</span>
              <strong>
                {score[0]} – {score[1]}
              </strong>
              <span>{file.teams[1].name}</span>
            </p>
            <button type="button" className="btn" onClick={onClose}>
              {closeLabel}
            </button>
          </section>
          <SubTabs items={TABS} value={tab} onChange={setTab} label="Analyse du match" />
          {!a.detailed && tab !== 'chiffres' && tab !== 'tirs' ? (
            <section className="card">
              <Note>Les passes, la chaleur et les chiffres de chaque joueur ne sont connus que pour un match joué par le noyau spatial.</Note>
            </section>
          ) : tab === 'chiffres' ? (
            <Figures a={a} colors={colors} />
          ) : tab === 'tirs' ? (
            <Shots a={a} file={file} colors={colors} names={names} />
          ) : tab === 'chaleur' ? (
            <Heat a={a} side={side} pickSide={pickSide} key={side} />
          ) : tab === 'passes' ? (
            <Passes a={a} side={side} color={colors[side]} pickSide={pickSide} />
          ) : (
            <Players a={a} side={side} pickSide={pickSide} />
          )}
        </div>
      </main>
    </div>
  );
}

// ---------- Les chiffres ----------

function Figures({ a, colors }: { a: MatchAnalysis; colors: [string, string] }) {
  const [h, w] = a.teams;
  const pct = (ok: number | null, all: number | null): number => (ok !== null && all ? Math.round((100 * ok) / all) : 0);
  const rows: { label: string; left: number | null; right: number | null; format?: (n: number) => string; best?: 'high' | 'low' | 'none' }[] = [
    { label: 'Possession', left: h.possession, right: w.possession, format: (n) => `${n} %` },
    { label: 'Tirs', left: h.shots, right: w.shots },
    { label: 'Tirs cadrés', left: h.onTarget, right: w.onTarget },
    { label: 'Buts attendus (xG)', left: h.xg, right: w.xg, format: fr1 },
    { label: 'Passes', left: h.passes, right: w.passes },
    { label: 'Passes réussies', left: h.passes === null ? null : pct(h.passesOk, h.passes), right: w.passes === null ? null : pct(w.passesOk, w.passes), format: (n) => `${n} %` },
    { label: 'Corners', left: h.corners, right: w.corners },
    { label: 'Tacles', left: h.tackles, right: w.tackles },
    { label: 'Arrêts du gardien', left: h.saves, right: w.saves },
    { label: 'Distance parcourue', left: h.distance === null ? null : h.distance / 1000, right: w.distance === null ? null : w.distance / 1000, format: (n) => `${fr1(n)} km` },
    { label: 'Cartons jaunes', left: h.yellows, right: w.yellows, best: 'low' },
    { label: 'Cartons rouges', left: h.reds, right: w.reds, best: 'low' },
  ];
  return (
    <section className="card">
      <Head title="Les deux équipes" />
      <div className="match-stats">
        {rows
          .filter((r) => r.left !== null && r.right !== null)
          .map((r) => (
            <Duel key={r.label} label={r.label} left={r.left!} right={r.right!} format={r.format} colors={colors} best={r.best} />
          ))}
      </div>
      {!a.detailed && <Note>Passes, tacles et distances ne sont connus que pour un match joué par le noyau spatial.</Note>}
    </section>
  );
}

// ---------- Le terrain ----------

/** Le terrain vu du dessus, en mètres (x de 0 à 105, y de 0 à 68), ses lignes en filets discrets. */
function Pitch({ label, children, defs }: { label: string; children: ReactNode; defs?: ReactNode }) {
  const { length: L, width: W } = PITCH;
  const box = (x: number, w: number, h: number) => <rect x={x} y={(W - h) / 2} width={w} height={h} />;
  return (
    <svg className="an-pitch" viewBox={`-3 -3 ${L + 6} ${W + 6}`} role="img" aria-label={label}>
      {defs && <defs>{defs}</defs>}
      <rect className="an-turf" x={-3} y={-3} width={L + 6} height={W + 6} />
      <g className="an-lines">
        <rect x={0} y={0} width={L} height={W} />
        <line x1={L / 2} y1={0} x2={L / 2} y2={W} />
        <circle cx={L / 2} cy={W / 2} r={9.15} />
        {box(0, 16.5, 40.32)}
        {box(L - 16.5, 16.5, 40.32)}
        {box(0, 5.5, 18.32)}
        {box(L - 5.5, 5.5, 18.32)}
        {box(-2, 2, 7.32)}
        {box(L, 2, 7.32)}
      </g>
      {children}
    </svg>
  );
}

// ---------- Les tirs ----------

function Shots({ a, file, colors, names }: { a: MatchAnalysis; file: MatchFile; colors: [string, string]; names: [string, string] }) {
  const who = (id?: number): string => {
    const p = file.teams.flatMap((t) => t.players).find((x) => x.id === id);
    return p ? shortName(p.name) : 'Inconnu';
  };
  // Les petites occasions d'abord : une grosse ne cache pas une petite.
  const marks = [...a.shots].sort((p, q) => q.xg - p.xg);
  const radius = (xg: number): number => 0.9 + 3.4 * Math.sqrt(xg);
  const title = (sh: ShotMark): string => `${sh.minute}' · ${who(sh.playerId)} (${names[sh.side]}) · ${fr2(sh.xg)} xG · ${OUTCOME[sh.outcome]}`;
  return (
    <>
      <section className="card">
        <Head title="La carte des tirs" />
        <p className="muted small">
          {file.teams[0].name} attaque vers la droite, {file.teams[1].name} vers la gauche. Plus le rond est grand, plus l'occasion était belle (buts
          attendus) ; plein, c'est un but.
        </p>
        <Pitch label={`Carte des tirs : ${a.teams[0].shots} tirs pour ${names[0]}, ${a.teams[1].shots} pour ${names[1]}`}>
          {marks.map((sh, i) => (
            <circle
              key={i}
              className={sh.outcome === 'goal' ? 'an-shot is-goal' : 'an-shot'}
              cx={sh.x}
              cy={sh.y}
              r={radius(sh.xg)}
              style={{ '--side': colors[sh.side] } as CSSProperties}
              tabIndex={0}
            >
              <title>{title(sh)}</title>
            </circle>
          ))}
        </Pitch>
        <ul className="an-legend" aria-label="Légende">
          {([0, 1] as const).map((s) => (
            <li key={s}>
              <span className="an-dot is-goal" style={{ '--side': colors[s] } as CSSProperties} aria-hidden="true" />
              {file.teams[s].name} : {a.teams[s].goals} but{a.teams[s].goals > 1 ? 's' : ''} sur {a.teams[s].shots} tir{a.teams[s].shots > 1 ? 's' : ''}
            </li>
          ))}
          <li>
            <span className="an-dot" aria-hidden="true" />
            Rond vide : tir arrêté, à côté ou sur le poteau
          </li>
        </ul>
      </section>
      <section className="card">
        <Head title="Les buts attendus au fil du match" />
        <XgChart a={a} colors={colors} names={names} />
      </section>
      <section className="card">
        <Head title="Tous les tirs" />
        <table className="an-table">
          <thead>
            <tr>
              <th scope="col">Min.</th>
              <th scope="col">Tireur</th>
              <th scope="col" className="num">xG</th>
              <th scope="col">Issue</th>
            </tr>
          </thead>
          <tbody>
            {[...a.shots]
              .sort((p, q) => p.minute - q.minute)
              .map((sh, i) => (
                <tr key={i}>
                  <td>{sh.minute}'</td>
                  <td>
                    <span className="an-swatch" style={{ background: colors[sh.side] }} aria-hidden="true" />
                    {who(sh.playerId)} <span className="muted">({names[sh.side]})</span>
                  </td>
                  <td className="num">{fr2(sh.xg)}</td>
                  <td>{sh.outcome === 'goal' ? <strong>But</strong> : OUTCOME[sh.outcome]}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

/** Les buts attendus cumulés des deux équipes, minute après minute ; un point marque chaque but. */
function XgChart({ a, colors, names }: { a: MatchAnalysis; colors: [string, string]; names: [string, string] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 320;
  const H = 150;
  const pad = { l: 28, r: 54, t: 10, b: 22 };
  const top = Math.max(0.5, Math.ceil(Math.max(a.xgByMinute[0][a.minutes], a.xgByMinute[1][a.minutes]) * 2) / 2);
  const x = (m: number): number => pad.l + (m / a.minutes) * (W - pad.l - pad.r);
  const y = (v: number): number => H - pad.b - (v / top) * (H - pad.t - pad.b);
  const step = (s: 0 | 1): string => a.xgByMinute[s].map((v, m) => (m === 0 ? `M${x(0)},${y(v)}` : `H${x(m)}V${y(v)}`)).join('');
  const ticks = Array.from({ length: Math.floor(a.minutes / 15) + 1 }, (_, i) => i * 15);
  const yTicks = Array.from({ length: Math.round(top / 0.5) + 1 }, (_, i) => i * 0.5);
  const goals = a.shots.filter((sh) => sh.outcome === 'goal');
  const pick = (e: ReactPointerEvent<SVGSVGElement>): void => {
    const box = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - box.left) / box.width) * W;
    const m = Math.round(((sx - pad.l) / (W - pad.l - pad.r)) * a.minutes);
    setHover(m >= 0 && m <= a.minutes ? m : null);
  };
  return (
    <>
      <svg
        className="an-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Buts attendus : ${names[0]} ${fr1(a.teams[0].xg)}, ${names[1]} ${fr1(a.teams[1].xg)}`}
        onPointerMove={pick}
        onPointerLeave={() => setHover(null)}
      >
        {yTicks.map((v) => (
          <g key={v}>
            <line className="an-grid" x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} />
            <text className="an-tick" x={pad.l - 4} y={y(v) + 3} textAnchor="end">
              {fr1(v)}
            </text>
          </g>
        ))}
        {ticks.map((m) => (
          <text key={m} className="an-tick" x={x(m)} y={H - 6} textAnchor="middle">
            {m}'
          </text>
        ))}
        {([0, 1] as const).map((s) => (
          <path key={s} className="an-line" d={step(s)} style={{ stroke: colors[s] }} />
        ))}
        {goals.map((g, i) => (
          <circle key={i} className="an-goal" cx={x(Math.min(a.minutes, Math.max(1, g.minute)))} cy={y(a.xgByMinute[g.side][Math.min(a.minutes, Math.max(1, g.minute))])} r={4} style={{ fill: colors[g.side] }} />
        ))}
        {([0, 1] as const).map((s) => (
          <text key={s} className="an-end" x={x(a.minutes) + 6} y={y(a.xgByMinute[s][a.minutes]) + (a.xgByMinute[s][a.minutes] >= a.xgByMinute[1 - s][a.minutes] ? -2 : 10)}>
            {names[s]} {fr1(a.xgByMinute[s][a.minutes])}
          </text>
        ))}
        {hover !== null && (
          <g pointerEvents="none">
            <line className="an-cross" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} />
          </g>
        )}
      </svg>
      <p className="an-readout" aria-live="polite">
        {hover !== null
          ? `${hover}' · ${names[0]} ${fr2(a.xgByMinute[0][hover])} · ${names[1]} ${fr2(a.xgByMinute[1][hover])}`
          : 'Glisse sur la courbe pour lire une minute ; un point marque chaque but.'}
      </p>
    </>
  );
}

// ---------- La chaleur ----------

function Heat({ a, side, pickSide }: { a: MatchAnalysis; side: 0 | 1; pickSide: ReactNode }) {
  const mine = a.players.filter((p) => p.side === side).sort((p, q) => q.minutes - p.minutes);
  const [who, setWho] = useState<number | 'all'>('all');
  // L'équipe sans son gardien : il ne quitte guère sa surface, et sa tache éteindrait toutes les autres.
  const field = mine.filter((p) => p.pos !== 'G').map((p) => p.id);
  const grid = useMemo(() => heatOf(a, who === 'all' ? field : [who]), [a, who, field.join()]);
  const cw = PITCH.length / HEAT.cols;
  const ch = PITCH.width / HEAT.rows;
  const chosen = who === 'all' ? null : mine.find((p) => p.id === who);
  return (
    <section className="card">
      <Head title="Où l'équipe a joué" />
      <div className="an-filters">
        {pickSide}
        <label className="an-select">
          <span>Joueur</span>
          <select value={who} onChange={(e) => setWho(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
            <option value="all">Toute l'équipe (sans le gardien)</option>
            {mine.map((p) => (
              <option key={p.id} value={p.id}>
                {shortName(p.name)} · {p.minutes}'
              </option>
            ))}
          </select>
        </label>
      </div>
      <Pitch
        label={chosen ? `Carte de chaleur de ${chosen.name}` : "Carte de chaleur de l'équipe"}
        defs={
          <filter id="an-soft" x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur stdDeviation="1.1" />
          </filter>
        }
      >
        <g filter="url(#an-soft)">
          {Array.from(grid, (v, i) =>
            v < 0.03 ? null : (
              <rect key={i} x={(i % HEAT.cols) * cw} y={Math.floor(i / HEAT.cols) * ch} width={cw + 0.05} height={ch + 0.05} fill={HEAT_COLOR} fillOpacity={0.88 * Math.pow(v, 0.85)} />
            ),
          )}
        </g>
      </Pitch>
      <div className="an-scale" aria-hidden="true">
        <span>Rarement</span>
        <i style={{ background: `linear-gradient(90deg, transparent, ${HEAT_COLOR})` }} />
        <span>Souvent</span>
      </div>
      <p className="muted small">L'équipe attaque vers la droite. {chosen ? `${chosen.name} a joué ${chosen.minutes} minutes et parcouru ${fr1(chosen.distance / 1000)} km.` : ''}</p>
    </section>
  );
}

// ---------- Les passes ----------

function Passes({ a, side, color, pickSide }: { a: MatchAnalysis; side: 0 | 1; color: string; pickSide: ReactNode }) {
  const mine = a.players.filter((p) => p.side === side && p.at && p.minutes >= 15);
  const ids = new Set(mine.map((p) => p.id));
  const links = a.links[side].filter((l) => l.count >= 3 && ids.has(l.a) && ids.has(l.b));
  const most = Math.max(1, ...links.map((l) => l.count));
  const involved = new Map<number, number>();
  for (const l of a.links[side]) {
    involved.set(l.a, (involved.get(l.a) ?? 0) + l.count);
    involved.set(l.b, (involved.get(l.b) ?? 0) + l.count);
  }
  const busiest = Math.max(1, ...mine.map((p) => involved.get(p.id) ?? 0));
  const at = new Map(mine.map((p) => [p.id, p.at!]));
  const top = links.slice(0, 5);
  const name = (id: number): string => shortName(a.players.find((p) => p.id === id)?.name ?? '');
  const [cr, cg, cb] = hexToRgb(color);
  const light = (0.2126 * cr + 0.7152 * cg + 0.0722 * cb) / 255 > 0.6;
  return (
    <section className="card">
      <Head title="Le réseau de passes" />
      <div className="an-filters">{pickSide}</div>
      <Pitch label={`Réseau de passes : ${links.length} liens d'au moins trois passes`}>
        {links.map((l) => {
          const [ax, ay] = at.get(l.a)!;
          const [bx, by] = at.get(l.b)!;
          return <line key={`${l.a}-${l.b}`} className="an-link" x1={ax} y1={ay} x2={bx} y2={by} strokeWidth={0.25 + 1.6 * (l.count / most)} />;
        })}
        {mine.map((p) => {
          const [x, y] = p.at!;
          const r = 2.3 + 2.3 * Math.sqrt((involved.get(p.id) ?? 0) / busiest);
          return (
            <g key={p.id} tabIndex={0}>
              <title>
                {p.name} : {p.passesOk} passes réussies sur {p.passes}
              </title>
              <circle className="an-node" cx={x} cy={y} r={r} style={{ fill: color }} />
              <text className={light ? 'an-initials is-dark' : 'an-initials'} x={x} y={y + 1} textAnchor="middle">
                {initials(p.name)}
              </text>
            </g>
          );
        })}
      </Pitch>
      <p className="muted small">
        Chaque joueur à sa place moyenne (l'équipe attaque vers la droite) ; plus il a échangé de passes, plus son rond est grand. Un trait relie deux joueurs
        qui se sont fait au moins trois passes, d'autant plus épais qu'ils s'en sont fait.
      </p>
      {top.length > 0 && (
        <>
          <h3 className="an-sub">Les duos qui se sont le plus trouvés</h3>
          <ol className="an-duos">
            {top.map((l) => (
              <li key={`${l.a}-${l.b}`}>
                <span>
                  {name(l.a)} ↔ {name(l.b)}
                </span>
                <strong>{l.count} passes</strong>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

// ---------- Les joueurs ----------

function Players({ a, side, pickSide }: { a: MatchAnalysis; side: 0 | 1; pickSide: ReactNode }) {
  const order = (p: PlayerFigures): number => (p.pos ? POS_ORDER[p.pos] : 4);
  const mine = a.players.filter((p) => p.side === side).sort((p, q) => order(p) - order(q) || q.minutes - p.minutes);
  return (
    <section className="card">
      <Head title="Les chiffres de chaque joueur" />
      <div className="an-filters">{pickSide}</div>
      <div className="an-scroll">
        <table className="an-table">
          <thead>
            <tr>
              <th scope="col">Joueur</th>
              <th scope="col" className="num">Min.</th>
              <th scope="col" className="num">Km</th>
              <th scope="col" className="num" title="Passes réussies sur passes tentées">Passes</th>
              <th scope="col" className="num">Tirs</th>
              <th scope="col" className="num" title="Buts attendus">xG</th>
              <th scope="col" className="num">Tacles</th>
              <th scope="col" className="num">Arrêts</th>
            </tr>
          </thead>
          <tbody>
            {mine.map((p) => (
              <tr key={p.id}>
                <th scope="row">
                  {shortName(p.name)}
                  {p.goals > 0 && <span className="an-goals"> · {p.goals} but{p.goals > 1 ? 's' : ''}</span>}
                </th>
                <td className="num">{p.minutes}</td>
                <td className="num">{fr1(p.distance / 1000)}</td>
                <td className="num">
                  {p.passesOk}/{p.passes}
                </td>
                <td className="num">{p.shots}</td>
                <td className="num">{p.xg > 0 ? fr2(p.xg) : '–'}</td>
                <td className="num">{p.tackles}</td>
                <td className="num">{p.pos === 'G' ? p.saves : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
