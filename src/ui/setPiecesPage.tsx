// Équipe › Coups de pied arrêtés : les tireurs et le plan (voir core/setPieces.ts). Chaque situation a son petit terrain,
// qui montre où se placent tes joueurs et ceux du prochain adversaire, selon ses habitudes : nos corners, leurs corners,
// et les coups francs. Peu de texte : un bouton par choix, et son effet en une ligne.

import type { ReactNode } from 'react';
import { detailOf } from '../core/attributes';
import { GRADE_LABEL, gradeOf, type AbilityKey } from '../core/abilities';
import { nextUserMatch, squadOf, validBench, validLineup } from '../core/league';
import { POS_LABEL } from '../core/ratings';
import {
  BOX_SPOTS, clubHabits, CORNER_AIMS, CORNER_DEFENCES, CORNER_UPS, DEFENCE_LABEL, defendOf, MIXED_ZONES, STAY_LABEL, STAY_UPS, stayOf, TAKER_LABEL,
  takerOf, UP_COUNT, UP_LABEL, upOf, WIDE_KICKS, WIDE_LABEL, withCornerAim, withPlan, withTaker, ZONE_SPOTS,
  type CornerAim, type SetPiecePlan, type SetPieces, type StayUp, type TakerKind,
} from '../core/setPieces';
import type { Club, Game, Player } from '../core/types';
import { useStore } from '../store';
import { Crest } from './bits';
import { Head, Info, Tag } from './ds';
import { Portrait } from './Portrait';

// ---------- Le petit terrain ----------

/** Un point du dessin : en mètres, `x` en travers du terrain (0 à 68, le corner à gauche), `y` depuis la ligne de but. */
interface Pt {
  x: number;
  y: number;
}
const MID = 34;
/** Une place d'attaque (voir `BOX_SPOTS`), pour un corner tiré de la gauche. */
const boxPt = (k: number): Pt => ({ x: MID - BOX_SPOTS[k][1], y: BOX_SPOTS[k][0] });
/** Une place de la défense en zone (voir `ZONE_SPOTS`). */
const zonePt = (k: number): Pt => ({ x: MID + ZONE_SPOTS[k][1], y: ZONE_SPOTS[k][0] });
/** Le point de la surface que vise chaque combinaison (sa place d'attaque). */
const AIM_AT: Record<Exclude<CornerAim, 'short'>, number> = { near: 0, spot: 1, far: 2 };

/** Ceux qui montent dans la surface, selon la consigne. */
const runnersOf = (plan: SetPiecePlan): Pt[] => Array.from({ length: UP_COUNT[upOf(plan)] }, (_, k) => boxPt(k));

/** Les défenseurs d'un corner, selon la consigne : en zone, à côté de leur attaquant (côté but), ou les deux. */
function guardsOf(plan: SetPiecePlan, runners: Pt[]): Pt[] {
  const n = Math.min(10 - stayOf(plan), ZONE_SPOTS.length);
  const how = defendOf(plan);
  if (how === 'zone') return Array.from({ length: n }, (_, k) => zonePt(k));
  const out: Pt[] = [];
  const used = new Set<number>();
  let markers = n;
  if (how === 'mixte') {
    for (const z of MIXED_ZONES) {
      out.push(zonePt(z));
      used.add(z);
    }
    markers -= MIXED_ZONES.length;
  }
  for (let k = 0; k < markers; k++) {
    const r = runners[k];
    if (r) {
      // Un peu plus d'un mètre côté but, pour que les deux pastilles se voient.
      const d = Math.max(1, Math.hypot(MID - r.x, r.y));
      out.push({ x: r.x + ((MID - r.x) / d) * 1.9, y: r.y - (r.y / d) * 1.9 });
    } else {
      let z = 0;
      while (used.has(z)) z++;
      used.add(z);
      out.push(zonePt(z));
    }
  }
  return out;
}

/** Les deux équipes du dessin : leurs couleurs. */
interface Kits {
  ours: [string, string];
  theirs: [string, string];
}

function Dots({ pts, kit, star }: { pts: Pt[]; kit: [string, string]; star?: number }) {
  return (
    <g>
      {pts.map((p, k) => (
        <circle key={k} className={k === star ? 'spz-dot is-star' : 'spz-dot'} cx={p.x} cy={p.y} r={1.3} fill={kit[0]} stroke={kit[1]} />
      ))}
    </g>
  );
}

/** La trajectoire du ballon : en cloche (centre) ou au sol (passe courte). */
function Ball({ from, to, high = true, faint }: { from: Pt; to: Pt; high?: boolean; faint?: boolean }) {
  const cx = (from.x + to.x) / 2 + (high ? 2 : 0);
  const cy = (from.y + to.y) / 2 + (high ? 5 : 0);
  return (
    <g className={faint ? 'spz-ball is-faint' : 'spz-ball'}>
      <path d={`M${from.x} ${from.y} Q${cx} ${cy} ${to.x} ${to.y}`} />
      <circle cx={to.x} cy={to.y} r={0.7} />
    </g>
  );
}

/** La moitié de terrain, but en haut : surface, six mètres, point de penalty, arc. */
function MiniPitch({ label, children }: { label: string; children: ReactNode }) {
  const box = 20.16;
  const six = 9.16;
  const arc = Math.sqrt(9.15 ** 2 - 5.5 ** 2);
  return (
    <svg className="spz-pitch" viewBox="-1 -3 70 27" role="img" aria-label={label}>
      <rect className="spz-grass" x={-1} y={-1} width={70} height={25} />
      <g className="spz-lines">
        <path d={`M0 0H68M${MID - box} 0V16.5H${MID + box}V0M${MID - six} 0V5.5H${MID + six}V0`} />
        <path d={`M${MID - arc} 16.5A9.15 9.15 0 0 0 ${MID + arc} 16.5`} />
        <circle cx={MID} cy={11} r={0.35} className="spz-spot" />
        <path d="M0 2.2A2 2 0 0 0 2 0" />
      </g>
      <rect className="spz-goal" x={MID - 3.66} y={-2.2} width={7.32} height={2.2} />
      {children}
    </svg>
  );
}

// ---------- Les choix ----------

function Choice<T extends string | number>({ legend, value, options, onChange }: {
  legend: string; value: T; options: { id: T; label: string; text: string }[]; onChange: (v: T) => void;
}) {
  const now = options.find((o) => o.id === value) ?? options[0];
  return (
    <fieldset className="seg spz-choice">
      <legend>{legend}</legend>
      <div className="seg-row">
        {options.map((o) => (
          <button key={String(o.id)} type="button" className={o.id === value ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="muted small order-help">{now.text}</p>
    </fieldset>
  );
}

const shortName = (p: Player): string => `${p.first[0]}. ${p.last}`;

/** Les notes qui comptent pour chaque sorte de coup de pied arrêté, et la capacité spéciale qui va avec. */
function takerNotes(p: Player, k: TakerKind): string {
  // Sa capacité spéciale qui va avec, et son niveau si elle n'est pas en or.
  const gift = (a: AbilityKey, word: string): string => {
    const grade = gradeOf(p, a);
    return grade === 0 ? '' : ` · ${word}${grade < 3 ? ` (${GRADE_LABEL[grade]})` : ''}`;
  };
  if (k === 'penalty') return `sang-froid ${detailOf(p, 'sfr')} · finition ${detailOf(p, 'fin')}${gift('penalty', 'spécialiste')}`;
  if (k === 'freekick') return `finition ${detailOf(p, 'fin')}${gift('coupfranc', 'spécialiste')}`;
  return `centre ${detailOf(p, 'cen')}${gift('centreur', 'centreur')}`;
}

/** Le tireur désigné d'une sorte de coup de pied arrêté : son portrait, et la liste pour le changer. */
function TakerField({ game, kind, sheet }: { game: Game; kind: TakerKind; sheet: Player[] }) {
  const setTactic = useStore((s) => s.setTactic);
  const tactic = game.clubs[game.userClubId].tactic;
  const id = takerOf(tactic, kind);
  const who = id !== undefined ? sheet.find((p) => p.id === id) : undefined;
  return (
    <label className="field spz-taker">
      <span>{TAKER_LABEL[kind].label}</span>
      <span className="spz-taker-row">
        {who ? <Portrait p={who} size={36} /> : <span className="spz-auto" aria-hidden="true">A</span>}
        <select value={who ? who.id : ''} onChange={(e) => setTactic(withTaker(tactic, kind, e.target.value === '' ? null : Number(e.target.value)))}>
          <option value="">{TAKER_LABEL[kind].auto}</option>
          {sheet
            .filter((p) => p.pos !== 'G')
            .map((p) => (
              <option key={p.id} value={p.id}>
                {shortName(p)} · {POS_LABEL[p.pos].toLowerCase()} · {takerNotes(p, kind)}
              </option>
            ))}
        </select>
      </span>
    </label>
  );
}

/** Ce que fait le prochain adversaire, en une ligne sous le dessin. */
function Facing({ opp, children }: { opp: Club | null; children: ReactNode }) {
  if (!opp) return null;
  return (
    <p className="spz-facing">
      <Crest club={opp} size={22} />
      <span>{children}</span>
    </p>
  );
}

/** La défense du prochain adversaire, en quelques mots. */
const FACING_DEFENCE = { zone: 'défend en zone', homme: 'marque à la culotte', mixte: 'défense mixte' } as const;

const AIM_SHORT: Record<CornerAim | 'auto', string> = { auto: 'Au choix', near: '1er poteau', spot: 'Penalty', far: '2e poteau', short: 'À deux' };
const AIM_TEXT: Record<CornerAim | 'auto', string> = {
  auto: 'Le tireur choisit, à chaque corner, où son centre a le plus de chances.',
  near: 'Ton meilleur joueur de tête au premier poteau : un centre tendu, vite repris.',
  spot: 'Ton meilleur joueur de tête au point de penalty : loin du gardien, mais de plus loin.',
  far: 'Ton meilleur joueur de tête au second poteau : par-dessus la défense.',
  short: 'Un coéquipier vient près du drapeau : le centre part de plus près, d’un autre angle.',
};

// ---------- La page ----------

export function SetPiecesPage({ game }: { game: Game }) {
  const setTactic = useStore((s) => s.setTactic);
  const club = game.clubs[game.userClubId];
  const tactic = club.tactic;
  const plan: SetPieces = tactic.setPieces ?? {};
  const squad = squadOf(game, club.id);
  const on = validLineup(game, club);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const sheet = [...on, ...validBench(game, club, on)].map((id) => byId.get(id)).filter((p): p is Player => !!p);

  // Le prochain adversaire et ses habitudes (un adversaire type s'il n'y a pas de match à venir).
  const uf = nextUserMatch(game);
  const opp = uf ? game.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home] : null;
  const theirs: SetPiecePlan = opp ? clubHabits(game, opp.id) : {};
  const kits: Kits = { ours: club.colors, theirs: opp ? opp.colors : ['#9aa3b5', '#5b6474'] };

  const aim = plan.aim ?? 'auto';
  const flag: Pt = { x: 1, y: 1 };

  // Nos corners : nos joueurs montés, le centre, et la défense du prochain adversaire.
  const ourRunners = runnersOf(plan);
  const target = aim === 'auto' || aim === 'short' ? 1 : AIM_AT[aim];
  const mate: Pt = { x: 8, y: 7 };

  // Leurs corners : ses joueurs montés, et notre défense (avec ceux qui restent devant, en bas).
  const theirRunners = runnersOf(theirs);
  const stay = stayOf(plan);
  const upFront: Pt[] = stay === 2 ? [{ x: 27, y: 22.6 }, { x: 41, y: 22.6 }] : stay === 1 ? [{ x: MID, y: 22.6 }] : [];

  // Le coup franc sur un côté, à une vingtaine de mètres de la ligne, près de la touche.
  const fkBall: Pt = { x: 7, y: 19 };
  const fkMate: Pt = { x: 14, y: 22.5 };
  const wide = plan.wide ?? 'auto';
  // Centré, tes grands montent ; court, tes attaquants seulement ; au choix, personne. L'adversaire défend sa surface.
  const fkRunners: Pt[] = wide === 'centre' ? ourRunners : wide === 'court' ? [0, 1, 2].map(boxPt) : [];

  return (
    <div className="screen screen-setpieces">
      <div className="col">
        <section className="card ds-section">
          <Head title="Nos corners">
            <Tag tone="info">{UP_COUNT[upOf(plan)]} dans la surface</Tag>
          </Head>
          <MiniPitch label={`Nos corners : ${UP_COUNT[upOf(plan)]} joueurs dans la surface, ${AIM_SHORT[aim].toLowerCase()}`}>
            <Dots pts={guardsOf(theirs, ourRunners)} kit={kits.theirs} />
            <Dots pts={ourRunners} kit={kits.ours} star={aim === 'auto' || aim === 'short' ? undefined : target} />
            {aim === 'short' ? (
              <>
                <Dots pts={[mate]} kit={kits.ours} />
                <Ball from={flag} to={mate} high={false} />
                <Ball from={mate} to={boxPt(1)} />
              </>
            ) : (
              <Ball from={flag} to={boxPt(target)} faint={aim === 'auto'} />
            )}
            <Dots pts={[flag]} kit={kits.ours} />
          </MiniPitch>
          <Facing opp={opp}>
            {FACING_DEFENCE[defendOf(theirs)]} · {stayOf(theirs) === 0 ? 'personne devant' : `${stayOf(theirs)} devant`}
          </Facing>
          <Choice legend="Dans la surface" value={upOf(plan)} options={CORNER_UPS.map((u) => ({ id: u, ...UP_LABEL[u] }))} onChange={(v) => setTactic(withPlan(tactic, 'up', v))} />
          <Choice
            legend="Le centre"
            value={aim}
            options={(['auto', ...CORNER_AIMS] as const).map((a) => ({ id: a, label: AIM_SHORT[a], text: AIM_TEXT[a] }))}
            onChange={(v) => setTactic(withCornerAim(tactic, v === 'auto' ? null : v))}
          />
          <TakerField game={game} kind="corner" sheet={sheet} />
        </section>
      </div>

      <div className="col">
        <section className="card ds-section">
          <Head title="Leurs corners">
            <Tag tone="info">{DEFENCE_LABEL[defendOf(plan)].label}</Tag>
          </Head>
          <MiniPitch label={`Leurs corners : défense ${DEFENCE_LABEL[defendOf(plan)].label.toLowerCase()}, ${STAY_LABEL[stay].label.toLowerCase()} devant`}>
            <Dots pts={theirRunners} kit={kits.theirs} />
            <Dots pts={guardsOf(plan, theirRunners)} kit={kits.ours} />
            <Dots pts={upFront} kit={kits.ours} />
            <Dots pts={[flag]} kit={kits.theirs} />
            <Ball from={flag} to={boxPt(1)} faint />
          </MiniPitch>
          <Facing opp={opp}>{UP_COUNT[upOf(theirs)]} dans la surface sur ses corners</Facing>
          <Choice
            legend="Défense"
            value={defendOf(plan)}
            options={CORNER_DEFENCES.map((d) => ({ id: d, ...DEFENCE_LABEL[d] }))}
            onChange={(v) => setTactic(withPlan(tactic, 'defend', v))}
          />
          <Choice<StayUp>
            legend="Restent devant"
            value={stay}
            options={STAY_UPS.map((n) => ({ id: n, ...STAY_LABEL[n] }))}
            onChange={(v) => setTactic(withPlan(tactic, 'stay', v))}
          />
        </section>
      </div>

      <div className="col">
        <section className="card ds-section">
          <Head title="Coups francs et penalties" />
          <MiniPitch label={`Coup franc sur un côté : ${WIDE_LABEL[wide].label.toLowerCase()}`}>
            <Dots pts={guardsOf(theirs, fkRunners)} kit={kits.theirs} />
            <Dots pts={fkRunners} kit={kits.ours} />
            {wide === 'court' && <Dots pts={[fkMate]} kit={kits.ours} />}
            {wide === 'centre' && <Ball from={fkBall} to={boxPt(1)} />}
            {wide === 'court' && (
              <>
                <Ball from={fkBall} to={fkMate} high={false} />
                <Ball from={fkMate} to={boxPt(1)} faint />
              </>
            )}
            {wide === 'auto' && (
              <>
                <Ball from={fkBall} to={boxPt(1)} faint />
                <Ball from={fkBall} to={fkMate} high={false} faint />
              </>
            )}
            <Dots pts={[fkBall]} kit={kits.ours} />
          </MiniPitch>
          <Facing opp={opp}>{theirs.wide === 'centre' ? 'centre ses coups francs' : theirs.wide === 'court' ? 'joue ses coups francs court' : 'coups francs au choix du tireur'}</Facing>
          <Choice
            legend="Sur un côté"
            value={wide}
            options={(['auto', ...WIDE_KICKS] as const).map((k) => ({ id: k, ...WIDE_LABEL[k] }))}
            onChange={(v) => setTactic(withPlan(tactic, 'wide', v === 'auto' ? null : v))}
          />
          <TakerField game={game} kind="freekick" sheet={sheet} />
          <TakerField game={game} kind="penalty" sheet={sheet} />
          <Info label="Comment ça marche ?">
            <p>
              Chaque tireur désigné frappe ses coups de pied arrêtés s'il est sur le terrain. Sorti, expulsé, ou trop loin du ballon, il est remplacé par le choix
              automatique. Bien placé (à moins de 28 mètres, dans l'axe), le tireur de coups francs tente sa chance d'autant plus souvent qu'il est adroit.
            </p>
            <p>
              Plus tu montes de joueurs, plus tu as de têtes, mais moins il reste de monde pour arrêter un contre. Les habitudes du prochain adversaire sont
              dessinées en face des tiennes. Le plan ne compte que dans les matchs joués avec le moteur où chaque joueur est sur le terrain.
            </p>
          </Info>
        </section>
      </div>
    </div>
  );
}
