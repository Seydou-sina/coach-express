// Palmarès › Défis entre amis : lancer un défi, l'envoyer, jouer son match, suivre les défis en cours et l'historique
// (voir core/challenge.ts).

import { useState, type ReactNode } from 'react';
import {
  aggregate, LEVEL_RULE_LABEL, legFor, linkOf, outcomeText, statusOf, verdictOf, type ChallengeRecord, type ChallengeStatus, type LevelRule,
} from '../core/challenge';
import type { Club, Game } from '../core/types';
import { DIV_NAMES } from '../core/world';
import { useStore, type ChallengeNews } from '../store';
import { Crest, Segmented } from './bits';
import { Head, Icon, Info, Note, Row, Stat, Tag } from './ds';

/** L'adresse de la page du jeu, sans ce qui suit le `#` : un lien de défi y mène. */
const base = (): string => window.location.origin + window.location.pathname;

/** Le club d'un ami, tel qu'un blason le dessine. */
const asClub = (f: NonNullable<ChallengeRecord['friend']>): Club => ({
  id: -2, name: f.name, short: f.short, colors: [...f.colors], pattern: f.pattern, division: f.division, lineup: [],
  tactic: { formation: '4-4-2', style: 'possession', mentality: 'equilibre' },
});

const STATUS: Record<ChallengeStatus, { text: string; tone?: 'good' | 'warn' }> = {
  'attente-reponse': { text: 'Lien envoyé : ton ami joue l’aller' },
  'jouer-aller': { text: 'À toi de jouer l’aller, chez toi', tone: 'warn' },
  'attente-retour': { text: 'Aller joué : ton ami joue le retour' },
  'jouer-retour': { text: 'À toi de jouer le retour, chez toi', tone: 'warn' },
  termine: { text: 'Terminé' },
};

/** Le score de chaque match d'un défi, vu de chez moi (mes buts d'abord). */
function scoreText(rec: ChallengeRecord): string {
  const legs: string[] = [];
  // L'aller se joue chez celui qui a reçu le défi, le retour chez celui qui l'a lancé.
  if (rec.leg1) legs.push(`aller : ${outcomeText(legFor(rec, rec.leg1))}, ${rec.mine ? 'chez lui' : 'chez toi'}`);
  if (rec.leg2) legs.push(`retour : ${outcomeText(legFor(rec, rec.leg2))}, ${rec.mine ? 'chez toi' : 'chez lui'}`);
  return legs.join(' · ');
}

/** Envoyer un lien : par le partage du téléphone, en le copiant, ou à la main. */
function Share({ code, text }: { code: string; text: string }) {
  const link = linkOf(base(), code);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return (
    <div className="challenge-share">
      <div className="challenge-share-actions">
        {canShare && (
          <button type="button" className="btn btn-primary" onClick={() => void navigator.share({ title: 'Coach Express', text, url: link }).catch(() => undefined)}>
            Envoyer
          </button>
        )}
        <button
          type="button"
          className={canShare ? 'btn' : 'btn btn-primary'}
          onClick={() =>
            void navigator.clipboard
              ?.writeText(`${text}\n${link}`)
              .then(() => setCopied(true))
              .catch(() => undefined)
          }
        >
          {copied ? 'Lien copié' : 'Copier le lien'}
        </button>
      </div>
      <label className="field">
        <span>Ou copie-le toi-même</span>
        <textarea readOnly rows={3} value={link} onFocus={(e) => e.currentTarget.select()} />
      </label>
    </div>
  );
}

/** Ce qu'a apporté le dernier lien ouvert, ou le match qu'on vient de jouer. */
function NewsCard({ game, news }: { game: Game; news: ChallengeNews }) {
  const playFriendly = useStore((s) => s.playFriendly);
  const clear = useStore((s) => s.clearChallengeNews);
  const rec = news.id ? game.challenges?.find((r) => r.id === news.id) : undefined;
  const name = rec?.friend?.name ?? 'ton ami';
  const total = rec ? aggregate(rec) : null;
  let body: ReactNode;
  if (news.kind === 'erreur') body = <Note tone="bad" icon="alert">{news.text}</Note>;
  else if (news.kind === 'mien') body = <Note icon="info">C'est ton propre défi : envoie ce lien à un ami, c'est lui qui l'ouvrira.</Note>;
  else if (news.kind === 'deja') body = <Note icon="info">Tu as déjà ouvert ce lien : le défi est plus bas.</Note>;
  else if (news.kind === 'inconnu')
    body = <Note icon="alert">Ce lien parle d'un défi que cette carrière ne connaît pas : il a peut-être été lancé depuis une autre carrière, ou sur un autre appareil.</Note>;
  else if (news.kind === 'defi' && rec)
    body = (
      <>
        <p className="lead">{name} te défie en aller-retour !</p>
        <p className="ds-tags">
          <Tag tone="info">{LEVEL_RULE_LABEL[rec.rule].label}</Tag>
          <Tag>aller chez toi, en direct</Tag>
          <Tag>retour chez lui, par un lien</Tag>
        </p>
        <Info label="Les règles de ce défi">
          <p>
            {LEVEL_RULE_LABEL[rec.rule].label}. {LEVEL_RULE_LABEL[rec.rule].text} Tu joues l'aller chez toi, en direct ; puis tu lui renvoies un lien, et il jouera le retour.
          </p>
        </Info>
        <button type="button" className="btn btn-primary" onClick={() => playFriendly(rec.id)}>
          Jouer l'aller
        </button>
      </>
    );
  else if (news.kind === 'reponse' && rec && total)
    body = (
      <>
        <p className="lead">
          {name} a joué l'aller, chez lui : {outcomeText(total)} pour ton équipe.
        </p>
        <p className="muted small">À toi de jouer le retour, chez toi : les deux scores s'additionnent.</p>
        <button type="button" className="btn btn-primary" onClick={() => playFriendly(rec.id)}>
          Jouer le retour
        </button>
      </>
    );
  else if (news.kind === 'fin' && rec && total)
    body = <p className="lead">{verdictText(rec, total)}</p>;
  else if (news.kind === 'lance' && rec?.code)
    body = (
      <>
        <p className="lead">Ton défi est prêt : envoie ce lien à un ami.</p>
        <Share code={rec.code} text={`Je te défie sur Coach Express, en aller-retour (${LEVEL_RULE_LABEL[rec.rule].label.toLowerCase()}) !`} />
      </>
    );
  else if (news.kind === 'joue' && rec?.code && total)
    body = (
      <>
        <p className="lead">{rec.leg2 ? verdictText(rec, total) : `Aller joué, chez toi : ${outcomeText(total)}.`}</p>
        <p className="muted small">
          {rec.leg2 ? `Envoie le résultat à ${name} :` : `Renvoie ce lien à ${name} : il y trouvera le score de l'aller et ton équipe, pour jouer le retour.`}
        </p>
        <Share code={rec.code} text={rec.leg2 ? `Notre défi sur Coach Express est terminé : ${outcomeText(total)} pour moi, au cumul.` : `J'ai joué l'aller de ton défi sur Coach Express : ${outcomeText(total)} pour moi. À toi pour le retour !`} />
      </>
    );
  else return null;
  return (
    <section className="card ds-section challenge-news">
      <Head title="Défi entre amis">
        <button type="button" className="btn btn-small" onClick={clear}>
          Fermer
        </button>
      </Head>
      {body}
    </section>
  );
}

function verdictText(rec: ChallengeRecord, total: { mine: number; theirs: number }): string {
  const v = verdictOf(rec);
  const name = rec.friend?.name ?? 'ton ami';
  const score = `${total.mine}-${total.theirs} au cumul`;
  return v === 'gagne' ? `Défi gagné contre ${name}, ${score} !` : v === 'perdu' ? `Défi perdu contre ${name}, ${score}.` : `Égalité avec ${name}, ${score}.`;
}

/** Un défi dans la liste : le club de l'ami, où en est le défi, ce qu'on peut faire. */
function ChallengeRow({ rec }: { rec: ChallengeRecord }) {
  const playFriendly = useStore((s) => s.playFriendly);
  const [open, setOpen] = useState(false);
  const status = statusOf(rec);
  const total = aggregate(rec);
  const v = verdictOf(rec);
  const end =
    status === 'jouer-aller' || status === 'jouer-retour' ? (
      <button type="button" className="btn btn-small btn-primary" onClick={() => playFriendly(rec.id)}>
        {status === 'jouer-aller' ? 'Jouer l’aller' : 'Jouer le retour'}
      </button>
    ) : status === 'termine' ? (
      <span className="rank-value">
        <strong>
          {total.mine}-{total.theirs}
        </strong>
        <Tag tone={v === 'gagne' ? 'good' : v === 'perdu' ? 'bad' : undefined}>{v === 'gagne' ? 'gagné' : v === 'perdu' ? 'perdu' : 'nul'}</Tag>
      </span>
    ) : rec.code ? (
      <button type="button" className="btn btn-small" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Masquer le lien' : 'Renvoyer le lien'}
      </button>
    ) : null;
  return (
    <li>
      <Row
        lead={rec.friend ? <Crest club={asClub(rec.friend)} size={36} /> : <Icon name="users" />}
        title={rec.friend ? rec.friend.name : 'Défi envoyé'}
        sub={
          <span>
            {STATUS[status].text}
            {rec.friend && rec.friend.division >= 0 ? ` · ${DIV_NAMES[rec.friend.division]}` : ''}
            {rec.friend?.edited ? ' · monde modifié' : ''} · {LEVEL_RULE_LABEL[rec.rule].label.toLowerCase()}
            {rec.leg1 ? ` · ${scoreText(rec)}` : ''}
          </span>
        }
        end={end}
        wrap
      />
      {open && rec.code && <Share code={rec.code} text="Mon défi sur Coach Express :" />}
    </li>
  );
}

export function ChallengesPage({ game }: { game: Game }) {
  const launch = useStore((s) => s.launchChallenge);
  const news = useStore((s) => s.challengeNews);
  const [rule, setRule] = useState<LevelRule>('tel');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = game.challenges ?? [];
  const running = list.filter((r) => statusOf(r) !== 'termine');
  const done = list.filter((r) => statusOf(r) === 'termine');
  const won = done.filter((r) => verdictOf(r) === 'gagne').length;
  const lost = done.filter((r) => verdictOf(r) === 'perdu').length;

  const start = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await launch(rule);
    } catch {
      setError('Le défi n’a pas pu être préparé. Réessaie.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen screen-two">
      <div className="col">
        {news && <NewsCard game={game} news={news} />}
        <section className="card ds-section">
          <Head title="Défier un ami" />
          <p className="ds-tags">
            <Tag>aller chez lui</Tag>
            <Tag>retour chez toi</Tag>
            <Tag tone="good">les scores s’additionnent</Tag>
          </p>
          <Segmented<LevelRule> legend="Les équipes" options={['tel', 'egal']} label={(o) => LEVEL_RULE_LABEL[o].label} value={rule} onChange={setRule} />
          <p className="muted small order-help">{LEVEL_RULE_LABEL[rule].short}</p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void start()}>
            {busy ? 'Préparation du lien…' : 'Créer le lien du défi'}
          </button>
          {error && <Note tone="bad" icon="alert">{error}</Note>}
          <Info label="Comment ça marche ?">
            <p>
              Le lien emporte ton onze, ton banc et toute ta tactique (rôles, consignes, coups de pied arrêtés). Chez ton ami, ton équipe est menée par l'ordinateur avec cette
              tactique ; chez toi, la sienne aussi. Chacun joue son match en direct, avec ses décisions.
            </p>
            <p>
              Tout passe par les liens : aucun serveur, aucun compte. Les données sont dans le lien lui-même, après le « # ». Ton ami doit avoir le jeu à jour (le lien
              ouvre la page du jeu en ligne).
            </p>
            <p>Dans un défi, chacun joue à ses notes : ni la fraîcheur, ni la forme, ni le moral ne comptent, et rien n'en reste (ni fatigue, ni blessure, ni carton).</p>
          </Info>
        </section>
      </div>
      <div className="col">
        <section className="card ds-section">
          <Head title="Défis en cours">{running.length > 0 && <Tag>{running.length}</Tag>}</Head>
          {running.length === 0 ? (
            <Note icon="users">Aucun défi en cours. Lance-en un, ou ouvre le lien qu'un ami t'a envoyé.</Note>
          ) : (
            <ul className="ds-list">
              {running.map((r) => (
                <ChallengeRow key={r.id} rec={r} />
              ))}
            </ul>
          )}
        </section>
        {done.length > 0 && (
          <section className="card ds-section">
            <Head title="Défis terminés" />
            <div className="ds-stats">
              <Stat label="Joués" icon="users" value={done.length} />
              <Stat label="Gagnés" icon="trophy" value={won} tone={won > 0 ? 'good' : undefined} />
              <Stat label="Nuls" icon="swap" value={done.length - won - lost} />
              <Stat label="Perdus" icon="alert" value={lost} tone={lost > 0 ? 'bad' : undefined} />
            </div>
            <ul className="ds-list">
              {done.map((r) => (
                <ChallengeRow key={r.id} rec={r} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
