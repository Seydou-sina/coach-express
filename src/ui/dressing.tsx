// Équipe › Vestiaire : la cohésion du groupe et ce qui l'a fait bouger, les cadres et leur humeur, l'ambiance
// (voir core/dressing.ts).

import { cadresOf, cohesionOf, cohesionTarget, cohesionWord, spiritOf } from '../core/dressing';
import { squadOf } from '../core/league';
import { moraleOf, moraleWord } from '../core/morale';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { Gauge, Head, Info, Note, PlayerRow, Stat, Tag } from './ds';

const toneOf = (m: number): 'good' | 'warn' | 'bad' | undefined => (m >= 70 ? 'good' : m <= 35 ? 'bad' : m <= 45 ? 'warn' : undefined);
const fmt = (x: number): string => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const signed = (x: number): string => (x > 0 ? `+${fmt(x)}` : `−${fmt(Math.abs(x))}`);

export function DressingPage({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const cohesion = cohesionOf(game);
  const word = cohesionWord(cohesion);
  const spirit = spiritOf(game);
  const cadres = cadresOf(game);
  const squad = squadOf(game, game.userClubId).filter((p) => !p.loanIn);
  const mood = squad.reduce((s, p) => s + moraleOf(p), 0) / Math.max(1, squad.length);
  const happy = squad.filter((p) => moraleOf(p) >= 70).length;
  const unhappy = squad.filter((p) => moraleOf(p) <= 40).sort((a, b) => moraleOf(a) - moraleOf(b));
  const cadreMood = cadres.reduce((s, c) => s + moraleOf(c.p), 0) / Math.max(1, cadres.length);
  const log = game.dressing?.log ?? [];
  const target = cohesionTarget(game);

  return (
    <div className="screen screen-two">
      <div className="col">
        <section className="card ds-section">
          <Head title="La cohésion">
            <Tag tone={word.tone}>{word.word}</Tag>
          </Head>
          <Gauge label="Cohésion du groupe" text={`${fmt(cohesion)}/100`} value={cohesion} tone={word.tone} />
          {/* Ce que la cohésion donne en match, en pastille. */}
          <p className="ds-tags">
            {spirit === 0 ? (
              <Tag title="La cohésion est à son niveau de départ : aucun effet en match pour l’instant.">En match : sans effet</Tag>
            ) : (
              <Tag tone={spirit > 0 ? 'good' : 'bad'} title={`${signed(spirit)} point${Math.abs(spirit) >= 2 ? 's' : ''} de niveau pour chacun de tes joueurs, à chaque match.`}>
                En match : niveau {signed(spirit)}
              </Tag>
            )}
          </p>
          {log.length > 0 && (
            <div className="sq-group">
              <h3>Ce qui l'a fait bouger</h3>
              <ul className="ds-list dressing-log">
                {log.map((s, i) => (
                  <li key={`${s.season}-${s.round}-${i}`}>
                    <span className={s.delta > 0 ? 'money-good' : 'money-bad'}>{signed(s.delta)}</span>
                    <span>{s.text}</span>
                    <span className="muted small dressing-when">{s.round > 0 ? `après la journée ${s.round}` : 'avant la saison'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Info label="Comment elle bouge">
            <p>
              Chaque journée, elle fait un cinquième du chemin vers sa cible : {fmt(target)} aujourd'hui. La cible dépend de l'humeur des cadres et de la forme
              des cinq derniers matchs (une victoire +2, une défaite −2) : une équipe qui gagne, aux cadres heureux, va vers 70 ; une équipe en crise vers 30.
            </p>
            <p>
              Par-dessus, des chocs : les arrivées (−2 chacune, −8 au plus d'un coup), les départs (−1 chacun), et bien plus quand un cadre s'en va (−8, et le moral
              de tous −3) ; un capitaine pris parmi les cadres (+2) ou hors d'eux (−3) ; une bagarre sanctionnée (+3) ou impunie (−5).
            </p>
            <p>De 50 à 80, elle donne jusqu'à un point de niveau à chacun en match ; de 50 à 20, elle en coûte jusqu'à un. À l'intersaison, elle s'en garde une partie.</p>
          </Info>
        </section>
      </div>
      <div className="col">
        <section className="card ds-section">
          <Head title="Les cadres" />
          <Info label="Qui sont les cadres ?">
            <p>Les trois joueurs les plus influents du vestiaire : leur humeur déteint sur tout le groupe.</p>
          </Info>
          <ul className="ds-list">
            {cadres.map((c) => {
              const m = moraleOf(c.p);
              return (
                <li key={c.p.id}>
                  <PlayerRow
                    p={c.p}
                    full
                    onOpen={() => openSheet(c.p.id)}
                    sub={<span>{c.why.length > 0 ? c.why.join(' · ') : 'influent'}</span>}
                    end={<Tag tone={toneOf(m)}>{moraleWord(m).word}</Tag>}
                  />
                </li>
              );
            })}
          </ul>
          {cadreMood >= 70 ? (
            <Note tone="good" icon="users">
              Des cadres heureux : chaque journée, le moral des autres monte d'un point, et la cohésion vise plus haut.
            </Note>
          ) : cadreMood <= 40 ? (
            <Note tone="bad" icon="alert">
              Des cadres mécontents : chaque journée, le moral des autres baisse d'un point, et la cohésion vise plus bas. Un entretien individuel peut les relever.
            </Note>
          ) : null}
        </section>
        <section className="card ds-section">
          <Head title="L'ambiance" />
          <div className="ds-stats">
            <Stat label="Moral moyen" icon="heart" value={Math.round(mood)} note={moraleWord(mood).word} tone={toneOf(mood)} />
            <Stat label="Heureux" icon="check" value={happy} tone={happy > 0 ? 'good' : undefined} />
            <Stat label="Mécontents" icon="alert" value={unhappy.length} tone={unhappy.length > 0 ? 'bad' : undefined} />
          </div>
          {unhappy.length > 0 && (
            <ul className="ds-list">
              {unhappy.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <PlayerRow
                    p={p}
                    onOpen={() => openSheet(p.id)}
                    sub={<span>{p.wantsOut ? 'demande son transfert' : p.wantsTime ? 'réclame du temps de jeu' : 'moral au plus bas'}</span>}
                    end={<Tag tone="bad">{moraleWord(moraleOf(p)).word}</Tag>}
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
