// Équipe › Progression : pour chaque joueur, la note travaillée en priorité et une éventuelle reconversion de poste.
// L'effectif en lignes (du plus jeune au plus âgé), avec sa jauge de progression ; toucher un joueur règle son plan.

import { useState } from 'react';
import {
  canRetrain, FOCUS_SHARE, KEY_STATS, levelIfRetrained, retrainRounds, retrainShare, STAT_LABEL, STATS,
} from '../core/development';
import { GaugeBar, ProgressGauge } from './gauge';
import { squadOf } from '../core/league';
import { ovr, POS_LABEL } from '../core/ratings';
import type { Game, Player, Pos } from '../core/types';
import { useStore } from '../store';
import { Gauge, Head, Icon, Info, Note, Notes, PlayerRow, Potential, Row, Tag } from './ds';

const POSTS: Pos[] = ['D', 'M', 'A'];
const pct = (x: number): string => `${Math.round(x * 100)} %`;
const rounds = (n: number): string => `${n} journée${n > 1 ? 's' : ''}`;

export function DevelopmentPage({ game }: { game: Game }) {
  const squad = squadOf(game, game.userClubId).sort((a, b) => a.age - b.age || b.pot - ovr(b) - (a.pot - ovr(a)));
  const [picked, setPicked] = useState<number | null>(null);
  const selected = squad.find((p) => p.id === picked) ?? [...squad].sort((a, b) => b.pot - ovr(b) - (a.pot - ovr(a)))[0];

  return (
    <div className="screen screen-contracts">
      <div className="col">{selected && <Plan game={game} p={selected} />}</div>
      <div className="col">
        <section className="card fill">
          <Head title="Plan de progression">
            <Tag>du plus jeune au plus âgé</Tag>
          </Head>
          <ul className="ds-list">
            {squad.map((p) => (
              <li key={p.id} className={p.id === selected?.id ? 'contract-picked' : undefined}>
                <PlayerRow
                  p={p}
                  onOpen={() => setPicked(p.id)}
                  sub={
                    <>
                      <span>{p.age} ans</span>
                      <Potential p={p} />
                      {p.retrain ? (
                        <span className="dev-plan">→ {POS_LABEL[p.retrain.to].toLowerCase()}</span>
                      ) : p.focus ? (
                        <span className="dev-plan">{STAT_LABEL[p.focus].toLowerCase()}</span>
                      ) : null}
                    </>
                  }
                  end={
                    <span className="dev-end">
                      <GaugeBar game={game} p={p} />
                      <strong>{ovr(p)}</strong>
                    </span>
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Plan({ game, p }: { game: Game; p: Player }) {
  const setFocus = useStore((s) => s.setFocus);
  const retrain = useStore((s) => s.retrain);
  const openSheet = useStore((s) => s.openSheet);
  const o = ovr(p);
  const advised = KEY_STATS[p.pos];

  return (
    <section className="card ds-section">
      <Head title="Plan de progression">{p.retrain ? <Tag tone="warn">en reconversion</Tag> : p.focus ? <Tag tone="info">{STAT_LABEL[p.focus].toLowerCase()}</Tag> : undefined}</Head>
      <PlayerRow
        p={p}
        full
        size={56}
        onOpen={() => openSheet(p.id)}
        sub={
          <>
            <span>
              {POS_LABEL[p.pos]}, {p.age} ans
            </span>
            <Potential p={p} />
          </>
        }
      />
      <Notes p={p} />
      <ProgressGauge game={game} p={p} />

      <fieldset className="seg">
        <legend>Axe de travail</legend>
        <div className="seg-row">
          <button type="button" className={!p.focus ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={!p.focus} onClick={() => setFocus(p.id, null)}>
            Selon le poste
          </button>
          {STATS.map((k) => (
            <button key={k} type="button" className={p.focus === k ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={p.focus === k} onClick={() => setFocus(p.id, k)}>
              {STAT_LABEL[k]}
              {advised.includes(k) ? ' ★' : ''}
            </button>
          ))}
        </div>
      </fieldset>
      <Note icon="target">
        {p.focus
          ? `${pct(FOCUS_SHARE)} de ses progrès iront en ${STAT_LABEL[p.focus].toLowerCase()}, le reste selon son poste et le programme de la semaine.`
          : 'Ses progrès vont aux notes utiles à son poste, et un peu plus aux familles que travaille le programme de la semaine.'}{' '}
        ★ : ce qui
        compte le plus pour un {POS_LABEL[p.pos].toLowerCase()}.
      </Note>

      <div className="sq-group">
        <h3>Reconversion</h3>
        {p.pos === 'G' ? (
          <Note icon="info">Un gardien reste gardien.</Note>
        ) : p.retrain ? (
          <>
            <Gauge
              label={`Devient ${POS_LABEL[p.retrain.to].toLowerCase()} (niveau ${levelIfRetrained(p, p.retrain.to)})`}
              text={`encore ${rounds(p.retrain.left)}`}
              value={retrainShare(p)}
              max={1}
              tone="warn"
              size="thick"
            />
            <button type="button" className="btn btn-quiet btn-small" onClick={() => retrain(p.id, null)}>
              Arrêter la reconversion
            </button>
          </>
        ) : (
          <ul className="ds-list">
            {POSTS.filter((to) => canRetrain(p, to)).map((to) => {
              const lvl = levelIfRetrained(p, to);
              const diff = lvl - o;
              return (
                <li key={to}>
                  <Row
                    className="advice-row"
                    lead={<Icon name="swap" />}
                    title={
                      <>
                        {POS_LABEL[to]} : niveau {lvl}{' '}
                        <span className={diff > 0 ? 'money-good' : diff < 0 ? 'money-bad' : 'muted'}>
                          ({diff > 0 ? '+' : ''}
                          {diff})
                        </span>
                      </>
                    }
                    sub={`en ${rounds(retrainRounds(game, p))}`}
                    end={
                      <button type="button" className="btn btn-small" onClick={() => retrain(p.id, to)}>
                        Former
                      </button>
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Info label="Comment se passe une reconversion">
        <p>
          Pendant sa reconversion, il joue normalement à son poste actuel. Plus il est jeune, plus elle est rapide ; le centre d'entraînement et un adjoint
          l'accélèrent.
        </p>
      </Info>
    </section>
  );
}
