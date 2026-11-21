// Équipe › Progression : pour chaque joueur, la note travaillée en priorité et une éventuelle reconversion de poste.

import { useState } from 'react';
import {
  canRetrain, FOCUS_SHARE, KEY_STATS, levelIfRetrained, retrainRounds, retrainShare, STAT_LABEL, STATS,
} from '../core/development';
import { progressChance, trainingBoost } from '../core/economy';
import { squadOf } from '../core/game';
import { ovr, POS_LABEL } from '../core/ratings';
import type { Game, Player, Pos } from '../core/types';
import { useStore } from '../store';
import { Potential } from './manage';

const POSTS: Pos[] = ['D', 'M', 'A'];
const pct = (x: number): string => `${Math.round(x * 100)} %`;
const rounds = (n: number): string => `${n} journée${n > 1 ? 's' : ''}`;

export function DevelopmentPage({ game }: { game: Game }) {
  const squad = squadOf(game, game.userClubId).sort((a, b) => a.age - b.age || b.pot - ovr(b) - (a.pot - ovr(a)));
  const [picked, setPicked] = useState<number | null>(null);
  const selected = squad.find((p) => p.id === picked) ?? [...squad].sort((a, b) => b.pot - ovr(b) - (a.pot - ovr(a)))[0];
  const boost = trainingBoost(game);

  return (
    <div className="screen screen-contracts">
      <div className="col">{selected && <Plan game={game} p={selected} />}</div>
      <div className="col">
        <section className="card fill">
          <div className="card-head">
            <h2>Plan de progression</h2>
            <p className="muted small">Du plus jeune au plus âgé · clique sur un nom pour régler son plan</p>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Poste</th>
                  <th scope="col">Joueur</th>
                  <th scope="col" className="num">Âge</th>
                  <th scope="col" className="num">Niv.</th>
                  <th scope="col">Potentiel</th>
                  <th scope="col" className="num" title="Chance de progresser après un match joué">Progrès</th>
                  <th scope="col">Plan</th>
                </tr>
              </thead>
              <tbody>
                {squad.map((p) => {
                  const chance = progressChance(p, true, boost);
                  return (
                    <tr key={p.id} className={p.id === selected?.id ? 'is-picked' : ''}>
                      <td>
                        <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
                          {p.pos}
                        </span>
                      </td>
                      <td className="name-td">
                        <button type="button" className="linklike" onClick={() => setPicked(p.id)} aria-label={`Régler le plan de ${p.first} ${p.last}`}>
                          {p.first[0]}. {p.last}
                        </button>
                      </td>
                      <td className="num">{p.age}</td>
                      <td className="num pts">{ovr(p)}</td>
                      <td>
                        <Potential p={p} />
                      </td>
                      <td className="num">{chance > 0 ? pct(chance) : <span className="muted">–</span>}</td>
                      <td className="small">
                        {p.retrain ? (
                          <span className="tag tag-mid">→ {POS_LABEL[p.retrain.to].toLowerCase()}</span>
                        ) : p.focus ? (
                          STAT_LABEL[p.focus]
                        ) : (
                          <span className="muted">selon le poste</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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
  const chance = progressChance(p, true, trainingBoost(game));
  const advised = KEY_STATS[p.pos];

  return (
    <section className="card">
      <p className="kicker">Plan de progression</p>
      <h2>
        <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
          {p.first} {p.last}
        </button>
      </h2>
      <p className="muted small">
        {POS_LABEL[p.pos]}, {p.age} ans, niveau {o} · potentiel <Potential p={p} />
      </p>
      <dl className="pstats">
        {STATS.map((k) => (
          <div key={k} className={p.focus === k ? 'pstats-main' : ''}>
            <dt>{STAT_LABEL[k]}</dt>
            <dd>{p[k]}</dd>
          </div>
        ))}
      </dl>
      <p className="muted small">
        {chance > 0
          ? `Chance de progresser après un match joué : ${pct(chance)} (moitié moins s'il ne joue pas).`
          : p.age > 28
            ? 'À plus de 28 ans, il ne progresse plus.'
            : 'Il a atteint son potentiel : il ne progresse plus.'}
      </p>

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
      <p className="muted small">
        {p.focus
          ? `${pct(FOCUS_SHARE)} de ses progrès iront en ${STAT_LABEL[p.focus].toLowerCase()}.`
          : 'Ses progrès vont aux notes utiles à son poste.'}{' '}
        ★ : ce qui compte le plus pour un {POS_LABEL[p.pos].toLowerCase()}.
      </p>

      <h3 className="sub">Reconversion</h3>
      {p.pos === 'G' ? (
        <p className="muted small">Un gardien reste gardien.</p>
      ) : p.retrain ? (
        <>
          <p>
            Devient <strong>{POS_LABEL[p.retrain.to].toLowerCase()}</strong> dans {rounds(p.retrain.left)} : niveau {levelIfRetrained(p, p.retrain.to)} à ce
            poste.
          </p>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(retrainShare(p) * 100)}>
            <span style={{ width: `${retrainShare(p) * 100}%` }} />
          </div>
          <div className="actions">
            <button type="button" className="btn btn-quiet btn-small" onClick={() => retrain(p.id, null)}>
              Arrêter la reconversion
            </button>
          </div>
        </>
      ) : (
        <>
          <ul className="retrain">
            {POSTS.filter((to) => canRetrain(p, to)).map((to) => {
              const lvl = levelIfRetrained(p, to);
              const diff = lvl - o;
              return (
                <li key={to}>
                  <span>
                    {POS_LABEL[to]} : niveau <strong>{lvl}</strong>{' '}
                    <span className={diff > 0 ? 'money-good' : diff < 0 ? 'money-bad' : 'muted'}>
                      ({diff > 0 ? '+' : ''}
                      {diff})
                    </span>
                  </span>
                  <button type="button" className="btn btn-small" onClick={() => retrain(p.id, to)}>
                    Former · {rounds(retrainRounds(game, p))}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="muted small">
            Pendant sa reconversion, il joue normalement à son poste actuel. Plus il est jeune, plus elle est rapide ; le centre
            d'entraînement et un adjoint l'accélèrent.
          </p>
        </>
      )}
    </section>
  );
}
