import { squadOf } from '../core/game';
import { autoLineup, levelIn, STYLE_LABEL } from '../core/ratings';
import type { Game } from '../core/types';
import { DIVISIONS } from '../core/world';
import { useStore } from '../store';
import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { Crest } from './bits';
import { DIFFICULTY, DIFFICULTY_LABEL } from '../core/economy';
import type { Difficulty } from '../core/types';
import { ImportButton, OpenMatchButton } from './SaveCard';
import { InstallButton } from './InstallCard';
import { CareersCard } from './Careers';
import { Icon, Info, Level, Note, Tag } from './ds';
import { COUNTRY, COUNTRY_IDS, countriesOf, homeCountry, leagueName } from '../core/countries';
import { WorldEditor, WorldImportButton } from './editor';

/** Le fond animé de l'accueil : téléchargé à part, après l'affichage de la page. */
const StartBackdrop = lazy(() => import('./StartBackdrop'));

/** Niveau moyen du meilleur onze d'un club. */
function clubLevel(g: Game, clubId: number): number {
  const club = g.clubs[clubId];
  const squad = squadOf(g, clubId);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const l = autoLineup(squad, club.tactic.formation);
  return l.reduce((s, id, i) => s + levelIn(byId.get(id)!, club.tactic.formation, i), 0) / l.length;
}

export function Start() {
  const game = useStore((s) => s.game);
  const startCareer = useStore((s) => s.startCareer);
  const chooseClub = useStore((s) => s.chooseClub);
  const pickCountry = useStore((s) => s.pickCountry);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [diff, setDiff] = useState<Difficulty>('normal');
  // L'éditeur du monde de départ, ouvert à la place de la liste des clubs.
  const [editing, setEditing] = useState(false);
  // Un lien de défi ouvert sans carrière en cours : il attend qu'on en reprenne ou en lance une.
  const incoming = useStore((s) => s.incoming);
  const dare = incoming && <Note icon="users">Un ami te défie ! Reprends ta carrière, ou lances-en une : son défi t'attendra dans le Palmarès.</Note>;

  if (!game) {
    return (
      <main className="start start-home">
        <Suspense fallback={null}>
          <StartBackdrop />
        </Suspense>
        <div className="start-hero">
          <p className="kicker">Jeu de manager de football</p>
          <h1>Coach Express</h1>
          <p className="lead">Prends un petit club de Division 4 et mène-le jusqu'au sommet.</p>
          {dare}
          <ul className="start-points">
            <li>
              <Icon name="chart" />
              <span>
                <strong>4 divisions</strong> à gravir, une Coupe et la Coupe d'Europe
              </span>
            </li>
            <li>
              <Icon name="clock" />
              <span>
                <strong>2 minutes</strong> par match, une petite heure par saison
              </span>
            </li>
            <li>
              <Icon name="users" />
              <span>
                <strong>Chaque joueur</strong> a son visage, son caractère et sa forme
              </span>
            </li>
          </ul>
          <div className="ds-cta start-cta">
            <button type="button" className="btn btn-primary btn-big" onClick={startCareer}>
              <Icon name="play" /> Commencer une carrière
            </button>
            <div className="start-more">
              <ImportButton label="Reprendre une sauvegarde" onDone={(text, ok) => setImportMsg(ok ? null : text)} />
              <WorldImportButton label="Commencer avec un monde" onDone={(text, ok) => setImportMsg(ok ? null : text)} />
              <OpenMatchButton label="Revoir un match exporté" onError={setImportMsg} />
              <InstallButton className="btn" />
            </div>
          </div>
          {importMsg && (
            <div role="alert">
              <Note tone="bad" icon="alert">
                {importMsg}
              </Note>
            </div>
          )}
          <Info label="Les modèles 3D et leurs licences">
          <p>
            Joueurs de la vue 3D : « Man Player » par{' '}
            <a href="https://sketchfab.com/3d-models/man-player-4c7133dbb06e4136891d59231372d818" target="_blank" rel="noopener noreferrer">
              RiverofCreative
            </a>
            , licence{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noopener noreferrer">
              CC BY 4.0
            </a>
            , allégé et recolorisé aux couleurs des équipes ; mouvements captés{' '}
            <a href="https://www.mixamo.com" target="_blank" rel="noopener noreferrer">
              Mixamo
            </a>{' '}
            (Adobe) ; repos, marche et course du « Footballer » de{' '}
            <a href="https://vinish.dev/free-3d-models/" target="_blank" rel="noopener noreferrer">
              vinish.dev
            </a>{' '}
            (CC BY 4.0).
          </p>
          </Info>
        </div>
        <div className="start-careers">
          <CareersCard title="Reprendre une carrière" hideEmpty />
        </div>
      </main>
    );
  }

  const clubs = game.clubs
    .filter((c) => c.division === DIVISIONS - 1)
    .map((c) => ({ club: c, level: clubLevel(game, c.id) }))
    .sort((a, b) => b.level - a.level);

  const standing = (rank: number): { label: string; tone: 'good' | 'warn' | 'bad' } =>
    rank < 3 ? { label: 'favori', tone: 'good' } : rank < 7 ? { label: 'milieu de tableau', tone: 'warn' } : { label: 'outsider', tone: 'bad' };

  const kicker = `${leagueName(game, DIVISIONS - 1)}${game.abroad ? ` · ${homeCountry(game).name}` : ''} · Saison 1${game.custom ? ' · monde personnalisé' : ''}`;
  const alert = importMsg && (
    <div role="alert">
      <Note tone="bad" icon="alert">
        {importMsg}
      </Note>
    </div>
  );

  if (editing) {
    return (
      <main className="start start-editor">
        <div className="start-head">
          <p className="kicker">{kicker}</p>
          <h1>Modifier ce monde</h1>
          <p className="lead">Clubs, joueurs, divisions : tout se retouche avant de commencer.</p>
          <p>
            <button type="button" className="btn btn-primary" onClick={() => setEditing(false)}>
              ← Choisir mon club
            </button>
          </p>
        </div>
        <WorldEditor game={game} />
      </main>
    );
  }

  return (
    <main className="start">
      <div className="start-head">
        <p className="kicker">{kicker}</p>
        <h1>Choisis ton club</h1>
        <p className="lead">Les clubs sont classés du plus fort au plus faible. Plus le club est faible, plus le défi est grand.</p>
        {dare}
        {game.abroad && (
          <fieldset className="seg">
            <legend>Ton pays</legend>
            <div className="seg-row">
              {COUNTRY_IDS.map((c) => (
                <button key={c} type="button" className={c === countriesOf(game)[0] ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={c === countriesOf(game)[0]} onClick={() => pickCountry(c)}>
                  {COUNTRY[c].name}
                </button>
              ))}
            </div>
            <Note icon="info">Les quatre pays ont chacun leur championnat de quatre divisions. Les autres vivent leur saison à côté de la tienne : leurs meilleurs clubs t'attendent en Coupe d'Europe, achètent tes joueurs, et peuvent un jour te proposer un poste.</Note>
          </fieldset>
        )}
        <fieldset className="seg difficulty">
          <legend>Difficulté</legend>
          <div className="seg-row">
            {(['facile', 'normal', 'difficile'] as Difficulty[]).map((d) => (
              <button key={d} type="button" className={d === diff ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={d === diff} onClick={() => setDiff(d)}>
                {DIFFICULTY_LABEL[d]}
              </button>
            ))}
          </div>
          <Note icon="bolt">{DIFFICULTY[diff].text} La difficulté ne change plus ensuite.</Note>
        </fieldset>
      </div>
      <ul className="club-grid">
        {clubs.map(({ club, level }, rank) => {
          const d = standing(rank);
          return (
            <li key={club.id} className="club-card" style={{ '--club-1': club.colors[0] } as CSSProperties}>
              <Crest club={club} size={52} />
              <div className="club-card-body">
                <h2>{club.name}</h2>
                <p>
                  {club.tactic.formation} · {STYLE_LABEL[club.tactic.style]}
                </p>
                <Tag tone={d.tone}>{d.label}</Tag>
              </div>
              <Level value={Math.round(level)} />
              <button type="button" className="btn btn-primary" onClick={() => chooseClub(club.id, diff)} aria-label={`Diriger ${club.name}`}>
                Diriger
              </button>
            </li>
          );
        })}
      </ul>
      <div className="center start-world">
        <button
          type="button"
          className="btn"
          onClick={() => {
            if (!game.custom || window.confirm('Générer un autre monde ? Celui-ci, retouché à la main, sera perdu (exporte-le d’abord depuis « Modifier ce monde » pour le garder).')) startCareer();
          }}
        >
          Générer d'autres clubs
        </button>
        <button type="button" className="btn" onClick={() => setEditing(true)}>
          Modifier ce monde
        </button>
        <WorldImportButton label="Reprendre un monde" onDone={(text, ok) => setImportMsg(ok ? null : text)} />
      </div>
      {alert}
    </main>
  );
}
