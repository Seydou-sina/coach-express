// Le stage, sur l'écran du club (voir core/camp.ts) : la présaison, ou la trêve au soleil. On choisit l'exercice de la
// séance (l'adjoint en conseille un), on la lance, et on voit ce que chacun y a gagné et laissé ; puis la suivante.

import { useState } from 'react';
import { DETAIL_LABEL } from '../core/attributes';
import {
  adjointDrill, CAMP_DRILLS, CAMP_GROWTH, CAMP_TITLE, campFreshness, campLeft, campRisk, type Camp, type CampDrill, type CampReport, type CampRow,
} from '../core/camp';
import { STAT_LABEL } from '../core/development';
import { userSquad } from '../core/league';
import type { Game, Player } from '../core/types';
import { playerName, plural } from '../core/util';
import { useStore } from '../store';
import { Icon, Info, Meter, PlayerRow, Tag } from './ds';

/** Les exercices, rangés par ce qu'ils font. */
const GROUPS: { label: string; keys: CampDrill[] }[] = [
  { label: 'Le groupe', keys: ['collectif', 'amical'] },
  { label: 'Spécialiser', keys: ['finition', 'passes', 'technique', 'defense', 'physique', 'puissance', 'mental'] },
  { label: 'Souffler', keys: ['repos'] },
];

const INTRO: Record<Camp['kind'], string> = {
  presaison: 'Six séances avant la première journée. Chacune fait progresser ceux qui la suivent et entame leur fraîcheur ; la semaine de repos d’avant le match en rendra une partie.',
  treve: 'Quatre séances au soleil pendant la trêve. Chacune fait progresser ceux qui la suivent et entame leur fraîcheur ; la semaine de repos d’avant la reprise en rendra une partie.',
};

const num = (x: number): string => x.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const signed = (x: number): string => (x > 0 ? `+${num(x)}` : x < 0 ? `−${num(-x)}` : '0');

/** Ce qu'un exercice fait, en quelques mots, sous son nom. */
function drillMeta(k: CampDrill): string {
  const d = CAMP_DRILLS[k];
  if (k === 'repos') return 'fraîcheur, sans progrès';
  return d.details ? d.details.map((x) => DETAIL_LABEL[x].toLowerCase()).join(', ') : k === 'amical' ? 'progrès, mise en place' : 'le plus de progrès';
}

export function CampCard({ game }: { game: Game }) {
  const camp = game.camp;
  const play = useStore((s) => s.playCamp);
  const auto = useStore((s) => s.autoCamp);
  const finish = useStore((s) => s.finishCamp);
  const advice = adjointDrill(game);
  const [picked, setPicked] = useState<CampDrill | null>(null);
  if (!camp) return null;
  const left = campLeft(camp);
  const n = camp.done.length;
  const fresh = campFreshness(game);
  const drill = picked ?? advice;
  const d = CAMP_DRILLS[drill];
  // Le risque de blessure de l'exercice choisi, pour l'effectif entier : combien de blessés en moyenne.
  const risk = userSquad(game).filter((p) => !p.out).reduce((s, p) => s + campRisk(game, p, drill), 0);
  return (
    <section className="card moment camp" aria-labelledby="camp-title">
      <p className="kicker">{left > 0 ? `Séance ${n + 1} sur ${camp.total}` : 'Stage terminé'}</p>
      <h2 id="camp-title">
        {CAMP_TITLE[camp.kind]}
        {CAMP_GROWTH[camp.kind] > 1 && (
          <Tag tone="good" title="Chaque séance de présaison fait progresser trois fois plus qu'une séance de la trêve">
            progrès ×{CAMP_GROWTH[camp.kind]}
          </Tag>
        )}
      </h2>
      {n === 0 && <p className="lead">{INTRO[camp.kind]}</p>}
      <ol className="camp-steps" aria-label="Les séances du stage">
        {Array.from({ length: camp.total }, (_, i) => (
          <li key={i} className={i < n ? 'is-done' : i === n && left > 0 ? 'is-now' : undefined}>
            {i < n ? CAMP_DRILLS[camp.done[i]].label : `Séance ${i + 1}`}
          </li>
        ))}
      </ol>
      <div className="camp-state">
        <p className="camp-state-line">
          <span>Fraîcheur moyenne</span>
          <strong>{fresh}</strong>
        </p>
        <Meter value={fresh} tone={fresh < 60 ? 'bad' : fresh < 75 ? 'warn' : 'good'} size="thin" label={`Fraîcheur moyenne : ${fresh} sur 100`} />
        <p className="camp-state-sum muted small">
          {plural(camp.points, 'point')} de progression · {camp.hurt > 0 ? plural(camp.hurt, 'blessé') : 'aucun blessé'}
        </p>
      </div>
      {camp.last && <CampReportView game={game} report={camp.last} index={n} />}
      {left > 0 ? (
        <div className="camp-next">
          <h3>Séance {n + 1} : l’exercice</h3>
          {GROUPS.map((group) => (
            <div key={group.label} className="camp-group">
              <p className="camp-group-label">{group.label}</p>
              <div className="camp-drills">
                {group.keys.map((k) => (
                  <button key={k} type="button" className={k === drill ? 'camp-drill is-picked' : 'camp-drill'} aria-pressed={k === drill} onClick={() => setPicked(k)}>
                    <strong>
                      {CAMP_DRILLS[k].label}
                      {k === advice && <Tag tone="info">conseil de l’adjoint</Tag>}
                    </strong>
                    <span>{drillMeta(k)}</span>
                    <span className="camp-drill-load">{CAMP_DRILLS[k].load === 0 ? 'sans charge' : `charge ${num(CAMP_DRILLS[k].load)}`}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="camp-drill-text">
            {d.text}
            {risk >= 0.05 && ` Risque : environ un blessé toutes les ${Math.max(2, Math.round(1 / risk))} séances comme celle-ci.`}
          </p>
          <div className="camp-actions">
            <button
              type="button"
              className="btn btn-primary btn-big"
              onClick={() => {
                play(drill);
                setPicked(null);
              }}
            >
              <Icon name="whistle" /> Lancer la séance
            </button>
            <button type="button" className="btn" onClick={() => auto()}>
              Laisser l’adjoint finir
            </button>
          </div>
        </div>
      ) : (
        <div className="camp-end">
          <p>
            Une semaine de repos avant {camp.kind === 'presaison' ? 'la première journée' : 'la reprise'} rendra une partie de la fraîcheur perdue
            {camp.done.includes('amical') ? ', et les matchs amicaux compteront au premier match' : ''}.
          </p>
          <button type="button" className="btn btn-primary btn-big" onClick={() => finish()}>
            Terminer le stage
          </button>
        </div>
      )}
      <Info label="Comment marche le stage">
        <p>
          Une séance remplit la jauge de progression de chacun : le travail de fond le plus, les exercices de spécialité un peu moins, mais ils
          font aussi monter leurs notes détaillées (les autres notes de la même famille se tassent d’autant). Pendant un exercice de joueurs de
          champ, les gardiens travaillent réflexes et sorties. À chaque séance, un joueur se distingue : sa séance compte double.
        </p>
        <p>
          Chaque séance entame la fraîcheur selon sa charge ; la récupération en rend un tiers de ce qui manque. Les séances chargées (physique,
          puissance, match amical) font courir un petit risque de blessure, plus grand pour un joueur déjà entamé. Les blessés ne s’entraînent pas.
          Les matchs amicaux donnent +2 % au collectif du premier match (deux au plus). Si le match commence avant la fin, l’adjoint finit le stage.
        </p>
      </Info>
    </section>
  );
}

/** Le compte rendu de la dernière séance : le joueur de la séance, les blessés, puis ce que chacun y a gagné et laissé. */
function CampReportView({ game, report, index }: { game: Game; report: CampReport; index: number }) {
  const openSheet = useStore((s) => s.openSheet);
  const byId = new Map(game.players.map((p) => [p.id, p]));
  const d = CAMP_DRILLS[report.drill];
  const rest = report.drill === 'repos';
  // Le joueur de la séance en tête, puis ceux qui ont le plus gagné (ou récupéré, après une récupération).
  const rank = (r: CampRow): number => (r.id === report.star ? 1 : 0);
  const rows = [...report.rows].sort(
    (a, b) => rank(b) - rank(a) || (rest ? b.dfresh - a.dfresh : b.gauge - a.gauge || (b.dv ?? 0) - (a.dv ?? 0)) || a.id - b.id,
  );
  const star = report.star !== undefined ? byId.get(report.star) : undefined;
  const lost = report.rows.length > 0 ? report.rows.reduce((s, r) => s + r.dfresh, 0) / report.rows.length : 0;
  const line = (r: CampRow) => {
    const p = byId.get(r.id);
    return p ? <CampLine key={r.id} p={p} r={r} star={r.id === report.star} onOpen={() => openSheet(p.id)} /> : null;
  };
  return (
    <div className="camp-report" aria-live="polite">
      <p className="camp-report-head">
        <strong>
          Séance {index} · {d.label}
        </strong>
        <span className="muted small">fraîcheur {signed(Math.round(lost))} en moyenne</span>
      </p>
      {star && (
        <p className="camp-star">
          <Icon name="star" /> {playerName(star)} a crevé l’écran : sa séance compte double.
        </p>
      )}
      {report.hurt?.map((h) => {
        const p = byId.get(h.id);
        return p ? (
          <p key={h.id} className="camp-hurt">
            <Icon name="medic" /> {playerName(p)} s’est blessé : {plural(h.out, 'journée')} d’absence.
          </p>
        ) : null;
      })}
      <ul className="camp-rows">{rows.slice(0, 5).map(line)}</ul>
      {rows.length > 5 && (
        <details className="camp-more">
          <summary>{rows.length - 5 > 1 ? `Les ${rows.length - 5} autres` : 'Un autre'}</summary>
          <ul className="camp-rows">{rows.slice(5).map(line)}</ul>
        </details>
      )}
    </div>
  );
}

/** Un joueur dans le compte rendu : sa jauge, sa note travaillée, ses points gagnés, sa fraîcheur. */
function CampLine({ p, r, star, onOpen }: { p: Player; r: CampRow; star: boolean; onOpen: () => void }) {
  const parts: string[] = [];
  if (r.gauge > 0) parts.push(`jauge +${Math.max(1, Math.round(r.gauge))}`);
  if (r.dk && r.dv) parts.push(`${DETAIL_LABEL[r.dk].toLowerCase()} ${signed(r.dv)}`);
  if (parts.length === 0) parts.push(r.dfresh > 0 ? 'récupère' : 'ne progresse plus');
  return (
    <li className={star ? 'camp-row is-star' : 'camp-row'}>
      <PlayerRow
        p={p}
        size={32}
        onOpen={onOpen}
        sub={
          <span className="camp-row-sub">
            {parts.join(' · ')}
            {r.points?.map((s, i) => (
              <Tag key={i} tone="good">
                +1 {STAT_LABEL[s].toLowerCase()}
              </Tag>
            ))}
          </span>
        }
        end={
          <span className="camp-row-fresh" title="Fraîcheur après la séance">
            {Math.round(r.fresh)}
            <small>{signed(Math.round(r.dfresh))}</small>
          </span>
        }
      />
    </li>
  );
}
