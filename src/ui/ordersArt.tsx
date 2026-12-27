// Les consignes d'équipe en image : un terrain où l'on voit le bloc de l'équipe prendre la forme de ses consignes (la
// hauteur de la défense, la zone où elle presse, sa largeur, la longueur de ses passes, la ligne du hors-jeu), quatre
// réglages en pictogrammes, et ce que le tout change en pastilles (attaque, défense, contrôle, fatigue, fautes) au
// lieu d'une phrase par réglage. Les phrases restent derrière un « ? ».

import { LINE, ORDER_HELP, ORDER_LABEL, orderMods, PASSING, PRESS, pressDrain, pressFouls, WIDTH } from '../core/orders';
import type { Instructions } from '../core/types';
import { Icon, Info, Tag, type IconName } from './ds';

type Key = 'press' | 'line' | 'width' | 'passing';
const ROWS: { key: Key; legend: string; icon: IconName; options: readonly string[] }[] = [
  { key: 'press', legend: 'Pressing', icon: 'bolt', options: PRESS },
  { key: 'line', legend: 'Défense', icon: 'up', options: LINE },
  { key: 'width', legend: 'Largeur', icon: 'swap', options: WIDTH },
  { key: 'passing', legend: 'Passes', icon: 'ball', options: PASSING },
];

/** Le terrain, en long : notre but à gauche, on attaque vers la droite. */
const W = 300;
const H = 170;
const MID = H / 2;
const DEF_X = { basse: 58, normale: 82, haute: 108 } as const;
const SPREAD = { etroit: 0.52, normal: 0.74, large: 0.96 } as const;
/** Où l'équipe va chercher le ballon : la bande qu'elle presse. */
const PRESS_AT = { bas: [96, 176], normal: [150, 230], haut: [206, 286] } as const;

/** Le bloc de l'équipe, tel que ses consignes le dessinent. `fast` : les attaquants d'en face sont plus rapides que nos défenseurs. */
export function OrdersPitch({ o, fast }: { o: Instructions; fast?: boolean }) {
  const def = DEF_X[o.line];
  const mid = def + 52;
  const att = Math.min(W - 34, def + 104);
  const k = SPREAD[o.width] * (MID - 14);
  const row = (x: number, n: number, wide = 1): { x: number; y: number }[] =>
    Array.from({ length: n }, (_, i) => ({ x, y: MID + (n === 1 ? 0 : ((2 * i) / (n - 1) - 1) * k * wide) }));
  const backs = row(def, 4);
  const mids = row(mid, 4);
  const fronts = row(att, 2, 0.34);
  const [p0, p1] = PRESS_AT[o.press];
  // Les passes : beaucoup de courtes, quelques moyennes, ou une longue par-dessus le milieu.
  const passes =
    o.passing === 'court'
      ? [[backs[1], mids[1]], [mids[1], mids[2]], [mids[2], fronts[1]], [backs[2], mids[2]]]
      : o.passing === 'mixte'
        ? [[backs[1], mids[2]], [mids[1], fronts[0]]]
        : [[backs[2], fronts[0]]];
  const exposed = !!fast && (o.line === 'haute' || o.trap);
  const text = `Le bloc de l'équipe : défense ${ORDER_LABEL.line[o.line].toLowerCase()}, pressing ${ORDER_LABEL.press[o.press].toLowerCase()}, jeu ${ORDER_LABEL.width[o.width].toLowerCase()}, passes ${ORDER_LABEL.passing[o.passing].toLowerCase()}${o.trap ? ', piège du hors-jeu' : ''}${exposed ? ' ; exposé aux attaquants rapides' : ''}.`;
  return (
    <svg className="orders-pitch" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={text}>
      <rect className="op-grass" x="1" y="1" width={W - 2} height={H - 2} rx="6" />
      <g className="op-chalk">
        <line x1={W / 2} y1="1" x2={W / 2} y2={H - 1} />
        <circle cx={W / 2} cy={MID} r="20" />
        <rect x="1" y={MID - 36} width="34" height="72" />
        <rect x={W - 35} y={MID - 36} width="34" height="72" />
      </g>
      {/* La bande que l'équipe presse, et le sens de sa pression. */}
      <rect className="op-press" x={p0} y="6" width={p1 - p0} height={H - 12} rx="5" />
      <g className="op-press-marks">
        {[0.3, 0.7].map((f) => (
          <path key={f} d={`M${p0 + 30} ${H * f - 7}l8 7-8 7M${p0 + 42} ${H * f - 7}l8 7-8 7`} />
        ))}
      </g>
      {o.trap && (
        <g className="op-trap">
          <line x1={def + 9} y1="6" x2={def + 9} y2={H - 6} />
          <path d={`M${def + 9} 6v15M${def + 9} 7h11l-3 4 3 4h-11`} />
        </g>
      )}
      <g className="op-pass">
        {passes.map(([a, b], i) => {
          // Une passe longue passe par-dessus : elle se courbe.
          const lift = o.passing === 'long' ? -34 : 0;
          return <path key={i} d={`M${a.x + 6} ${a.y}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + lift} ${b.x - 7} ${b.y}`} markerEnd="url(#op-arrow)" />;
        })}
      </g>
      <defs>
        <marker id="op-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M1 1l5 3-5 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>
      <g className="op-team">
        <circle cx="16" cy={MID} r="5.5" className="op-keeper" />
        {[...backs, ...mids, ...fronts].map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="5.5" />
        ))}
      </g>
      {exposed && (
        <g className="op-danger">
          <circle cx={def + 26} cy={MID - 26} r="5.5" />
          <path d={`M${def + 18} ${MID - 22}L${def - 22} ${MID - 8}`} markerEnd="url(#op-arrow)" />
        </g>
      )}
    </svg>
  );
}

/** Le pictogramme d'un cran : trois barres pour un niveau, l'écart de deux flèches pour une largeur, la longueur d'une flèche pour une passe. */
function Glyph({ k, step }: { k: Key; step: number }) {
  if (k === 'width') {
    // Étroit : deux flèches qui se resserrent ; normal : une double flèche courte ; large : une double flèche d'un bord à l'autre.
    const d = step === 0 ? 'M3 10h9m-4-4l4 4-4 4M29 10h-9m4-4l-4 4 4 4' : step === 1 ? 'M9 10h14M13 6l-4 4 4 4M19 6l4 4-4 4' : 'M3 10h26M7 6l-4 4 4 4M25 6l4 4-4 4';
    return (
      <svg viewBox="0 0 32 20" width="32" height="20" aria-hidden="true" className="og">
        <path d={d} />
      </svg>
    );
  }
  if (k === 'passing') {
    // Une passe courte, une moyenne, ou une longue qui passe par-dessus.
    const d = step === 2 ? 'M3 15q13-16 26 0m-6-1l6 1 1-6' : `M3 10h${[10, 19][step]}m-4-4l4 4-4 4`;
    return (
      <svg viewBox="0 0 32 20" width="32" height="20" aria-hidden="true" className="og">
        <path d={d} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 20" width="32" height="20" aria-hidden="true" className="og og-bars">
      {[0, 1, 2].map((i) => (
        <rect key={i} x={6 + i * 8} y={14 - i * 5} width="5" height={4 + i * 5} rx="1" className={i <= step ? 'is-on' : undefined} />
      ))}
    </svg>
  );
}

const pct = (x: number): number => Math.round((x - 1) * 100);

/** Ce que les consignes changent, en pastilles : vert ce qu'elles donnent, rouge ce qu'elles coûtent. */
function Effects({ o, fast }: { o: Instructions; fast?: boolean }) {
  const m = orderMods(o, !!fast);
  const items: { label: string; v: number; good: boolean }[] = [
    { label: 'Attaque', v: pct(m.att), good: m.att > 1 },
    { label: 'Défense', v: pct(m.def), good: m.def > 1 },
    { label: 'Contrôle', v: pct(m.ctl), good: m.ctl > 1 },
    // La fatigue et les fautes : moins, c'est mieux.
    { label: 'Fatigue', v: pct(pressDrain(o)), good: pressDrain(o) < 1 },
    { label: 'Fautes', v: pct(pressFouls(o)), good: pressFouls(o) < 1 },
  ].filter((x) => x.v !== 0);
  return (
    <p className="orders-effects" aria-live="polite">
      {items.length === 0 ? (
        <Tag>L’équilibre : rien en plus, rien en moins</Tag>
      ) : (
        items.map((x) => (
          <Tag key={x.label} tone={x.good ? 'good' : 'bad'}>
            {x.label} {x.v > 0 ? '+' : '−'}
            {Math.abs(x.v)} %
          </Tag>
        ))
      )}
    </p>
  );
}

/**
 * Les cinq consignes d'équipe : le terrain qui les montre, quatre réglages à trois crans, le piège du hors-jeu, et leur
 * effet. En version compacte (pendant le match) : sans le terrain ni l'aide, le match est sous les yeux.
 */
export function OrdersControls({ value, onChange, compact, disabled, fast }: {
  value: Instructions; onChange: (o: Instructions) => void; compact?: boolean; disabled?: boolean;
  /** Les attaquants adverses sont plus rapides que nos défenseurs : la défense haute et le piège du hors-jeu se paient. */
  fast?: boolean;
}) {
  return (
    <div className={compact ? 'orders orders-drawn orders-compact' : 'orders orders-drawn'}>
      {!compact && <OrdersPitch o={value} fast={fast} />}
      <Effects o={value} fast={fast} />
      <div className="orders-tiles">
        {ROWS.map((r) => (
          <fieldset key={r.key} className="orders-tile" disabled={disabled}>
            <legend>
              <Icon name={r.icon} /> {r.legend} <strong>{(ORDER_LABEL[r.key] as Record<string, string>)[value[r.key]]}</strong>
            </legend>
            <div className="orders-steps">
              {r.options.map((o, step) => (
                <button
                  key={o}
                  type="button"
                  className={value[r.key] === o ? 'orders-step is-on' : 'orders-step'}
                  aria-pressed={value[r.key] === o}
                  aria-label={`${r.legend} : ${(ORDER_LABEL[r.key] as Record<string, string>)[o]}`}
                  title={`${(ORDER_LABEL[r.key] as Record<string, string>)[o]} : ${(ORDER_HELP[r.key] as Record<string, string>)[o]}`}
                  onClick={() => onChange({ ...value, [r.key]: o } as Instructions)}
                >
                  <Glyph k={r.key} step={step} />
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <button
        type="button"
        className={value.trap ? 'orders-trap is-on' : 'orders-trap'}
        aria-pressed={value.trap}
        disabled={disabled}
        title={ORDER_HELP.trap}
        onClick={() => onChange({ ...value, trap: !value.trap })}
      >
        <Icon name="flag" /> Piège du hors-jeu <strong>{value.trap ? 'oui' : 'non'}</strong>
      </button>
      {!compact && (
        <Info label="Ce que fait chaque consigne">
          {ROWS.map((r) => (
            <p key={r.key}>
              <strong>{r.legend}</strong> ({(ORDER_LABEL[r.key] as Record<string, string>)[value[r.key]].toLowerCase()}) : {(ORDER_HELP[r.key] as Record<string, string>)[value[r.key]]}
            </p>
          ))}
          <p>{ORDER_HELP.trap}</p>
        </Info>
      )}
    </div>
  );
}
