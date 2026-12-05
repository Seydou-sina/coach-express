// Le guide des premiers pas : une bulle de conseil, au bon moment, sur le bon écran.
// Les conseils de base ne s'affichent que pendant la première saison ; ceux qui présentent un écran
// (scout, mercato, contrats…) s'affichent à la première visite, quelle que soit la saison.
// Chaque conseil n'apparaît qu'une fois ; on peut les couper, ou les revoir depuis le début.

import { expiring } from '../core/contracts';
import { fatigueNote } from '../core/game';
import { nextUserMatch } from '../core/league';
import { formBonus } from '../core/form';
import type { Game } from '../core/types';
import { useStore, type Screen } from '../store';
import { Gauge, Head, Tag } from './ds';

type Where = Screen | 'seasonEnd';

interface Ctx {
  g: Game;
  where: Where;
  sub: string | undefined;
  /** Première saison de la carrière. */
  first: boolean;
}

interface Tip {
  id: string;
  when: (c: Ctx) => boolean;
  title: string;
  text: string;
  go?: { label: string; screen: Screen; sub?: string };
}

/** Sous-onglet affiché par défaut sur chaque écran. */
const DEFAULT_SUB: Partial<Record<Screen, string>> = {
  manage: 'finances',
  market: 'acheter',
  squad: 'compo',
  staff: 'staff',
  table: 'classement',
  partie: 'sauvegarde',
  trophy: 'vitrine',
};

const injured = (g: Game): boolean => g.players.some((p) => p.clubId === g.userClubId && (p.out ?? 0) > 0);

/** Dans l'ordre de priorité : le premier conseil pas encore vu dont la condition est vraie s'affiche. */
export const TIPS: Tip[] = [
  {
    id: 'welcome',
    when: (c) => c.first && c.where === 'club' && c.g.records.played <= 1 && !c.g.rewards && !c.g.story,
    title: 'Bienvenue, coach !',
    text: "Ton club se dévoile match après match : chaque partie qui s'ouvre (marché, staff, sponsors, scout…) est annoncée ici. Avant le prochain match, va voir ton équipe : la composition et la tactique comptent autant que le niveau des joueurs.",
    go: { label: "Voir l'équipe", screen: 'squad', sub: 'compo' },
  },
  {
    id: 'lineup',
    when: (c) => c.first && c.where === 'squad' && c.sub === 'compo',
    title: 'Ta composition',
    text: 'Clique sur un joueur, puis sur un autre, pour les échanger (titulaires, remplaçants, réserve). Les styles se battent comme pierre-feuille-ciseaux : le pressing bat la possession, qui bat la contre-attaque, qui bat le pressing.',
  },
  {
    id: 'match',
    when: (c) => c.first && c.where === 'match',
    title: 'Ton premier match',
    text: "On joue d'abord, la gestion viendra après. Donne le coup d'envoi et accélère si tu veux (×2, ×4) : le match s'arrête tout seul quand une décision t'attend, et « Tactique et changements » le met en pause pour faire tes changements.",
  },
  {
    id: 'reward',
    when: (c) => c.where === 'club' && !!c.g.rewards,
    title: 'Une récompense',
    text: "Après chaque match, choisis une carte parmi trois : de l'argent, un joueur en feu, des soins… Les deux autres disparaissent.",
  },
  {
    id: 'story',
    when: (c) => c.where === 'club' && !!c.g.story,
    title: 'La vie du club',
    text: 'Une petite histoire te demande un choix. Il pèse sur le prochain match, parfois sur la caisse ou sur un joueur.',
  },
  {
    id: 'offer',
    when: (c) => !!c.g.offer && (c.where === 'club' || c.where === 'market'),
    title: 'Une offre pour un de tes joueurs',
    text: "Tu peux l'accepter, la refuser ou demander 20 % de plus. Une offre paie bien mieux qu'une vente immédiate, à 60 % de la valeur. Elle disparaît après le prochain match.",
    go: { label: "Voir l'offre", screen: 'market', sub: 'offre' },
  },
  {
    id: 'cup',
    when: (c) => c.where === 'club' && nextUserMatch(c.g)?.kind === 'cup',
    title: 'La Coupe',
    text: 'Élimination directe, avec les clubs de toutes les divisions. En cas de nul : 30 minutes de prolongation, puis les tirs au but. Chaque tour passé rapporte une prime.',
  },
  {
    id: 'injury',
    when: (c) => (c.where === 'club' || c.where === 'squad') && injured(c.g),
    title: 'Un joueur blessé',
    text: "Un blessé ne peut pas jouer. Au centre médical, tu vois quand il reviendra, et tu peux le soigner pour qu'il revienne plus vite (dès le niveau 2).",
    go: { label: 'Centre médical', screen: 'staff', sub: 'medical' },
  },
  {
    id: 'fatigue',
    when: (c) => (c.where === 'club' || c.where === 'squad') && fatigueNote(c.g) !== null,
    title: 'Des titulaires fatigués',
    text: "Chaque match entame la fraîcheur d'un joueur, une semaine de repos en rend la moitié. Un titulaire fatigué commence le match avec moins d'énergie et se blesse plus. Fais-le souffler un match : c'est la barre sous chaque joueur de la composition.",
    go: { label: 'Composition', screen: 'squad', sub: 'compo' },
  },
  {
    id: 'form',
    when: (c) => c.where === 'squad' && c.g.round >= 4 && c.g.players.some((p) => p.clubId === c.g.userClubId && Math.abs(formBonus(p)) >= 0.6),
    title: 'La forme du moment',
    text: "La flèche à côté d'un joueur, c'est sa forme : ▲ en confiance, ▼ en doute, d'après ses cinq derniers matchs. Elle vaut jusqu'à 2 points de niveau en plus ou en moins. À niveau proche, aligne celui qui est en forme.",
  },
  {
    id: 'character',
    when: (c) => (c.where === 'club' || c.where === 'squad') && c.g.players.some((p) => p.clubId === c.g.userClubId && (p.wantsTime || p.wantsOut)),
    title: 'Un joueur veut jouer',
    text: "Un de tes meilleurs joueurs reste en tribune depuis trop longtemps. Fais-le jouer, ou ouvre sa fiche pour lui promettre du temps de jeu ; sinon il demandera son transfert. Chacun a son caractère : un fidèle patiente, un ambitieux beaucoup moins.",
    go: { label: 'Équipe', screen: 'squad', sub: 'compo' },
  },
  {
    id: 'contracts',
    when: (c) => (c.where === 'club' || c.where === 'squad') && c.g.round >= 4 && expiring(c.g).length > 0,
    title: 'Des contrats se terminent',
    text: 'Les joueurs en dernière année de contrat partiront libres à la fin de la saison. Prolonge ceux que tu veux garder ; leur proposer moins peut les vexer.',
    go: { label: 'Voir les contrats', screen: 'squad', sub: 'contrats' },
  },
  {
    id: 'contractsPage',
    when: (c) => c.where === 'squad' && c.sub === 'contrats',
    title: 'Les contrats',
    text: "Chaque joueur dit ce qu'il demande pour rester, et pourquoi : un jeune promis à un bel avenir ou un remplaçant qui veut jouer demande plus. Un joueur en dernière année vaut 20 % de moins.",
  },
  {
    id: 'progression',
    when: (c) => c.where === 'squad' && c.sub === 'progression',
    title: 'La progression',
    text: "Choisis la note que chaque joueur travaille en priorité, ou reconvertis-le à un autre poste. Jusqu'à 23 ans, les joueurs progressent bien plus vite.",
  },
  {
    id: 'money',
    when: (c) => c.where === 'manage' && c.sub === 'finances',
    title: 'Ta caisse',
    text: "Sponsors, billetterie et primes paient les salaires et l'entretien. Si la caisse finit la saison dans le rouge, la direction vend ton joueur le plus cher.",
  },
  {
    id: 'buildings',
    when: (c) => (c.where === 'manage' && c.sub === 'stade') || (c.where === 'squad' && c.sub === 'entrainement'),
    title: 'Les bâtiments',
    text: "Chaque bâtiment monte jusqu'au niveau 5 : le stade rapporte, le centre d'entraînement fait progresser, le centre médical soigne, le centre de formation sort de meilleurs jeunes.",
  },
  {
    id: 'medical',
    when: (c) => c.where === 'staff' && c.sub === 'medical',
    title: 'Le centre médical',
    text: "Améliore-le pour soigner tes blessés entre deux matchs (un match d'absence en moins par soin) et pour moins te blesser.",
  },
  {
    id: 'youth',
    when: (c) => c.where === 'staff' && c.sub === 'formation',
    title: 'Le centre de formation',
    text: "Trois jeunes en sortent à chaque saison. Les signer ne coûte que leur salaire. Leur potentiel n'est connu qu'à peu près : il se précise en jouant.",
  },
  {
    id: 'scout',
    when: (c) => c.where === 'market' && c.sub === 'scout',
    title: 'Le scout',
    text: "Engage un chef scout parmi les candidats, puis choisis un pays, un poste et un âge : il revient avec des pépites et des joueurs. Chaque scout a ses pays : plus il connaît le pays, meilleurs sont ses rapports. Méfie-toi des fausses pépites !",
  },
  {
    id: 'free',
    when: (c) => c.where === 'market' && c.sub === 'libres',
    title: 'Les joueurs libres',
    text: "Pas d'indemnité de transfert : une prime et un contrat court. Ne traîne pas, les autres clubs les signent aussi.",
  },
  {
    id: 'mercato',
    when: (c) => c.where === 'market' && c.sub === 'mercato',
    title: 'Le mercato',
    text: 'Tous les transferts de la saison. Tes anciens joueurs et les cibles de ton scout sont surlignés : ton rival adore recruter ceux que tu laisses partir.',
  },
  {
    id: 'seasonEnd',
    when: (c) => c.where === 'seasonEnd',
    title: 'Fin de saison',
    text: "Dernière chance de prolonger tes fins de contrat. Ensuite, les joueurs vieillissent, trois jeunes arrivent et la direction fixe de nouveaux objectifs. Après une belle saison, d'autres clubs te proposent parfois un poste.",
  },
];

/** La bulle de conseil, en bas de l'écran. `where` vaut pour les écrans qui ne suivent pas la navigation (fin de saison). */
export function CoachTip({ where }: { where?: Where }) {
  const game = useStore((s) => s.game);
  const screen = useStore((s) => s.screen);
  const subs = useStore((s) => s.sub);
  const seen = useStore((s) => s.seenTips);
  const off = useStore((s) => s.tipsOff);
  const seeTip = useStore((s) => s.seeTip);
  const setTipsOff = useStore((s) => s.setTipsOff);
  const goSub = useStore((s) => s.goSub);
  const go = useStore((s) => s.go);
  if (!game || off) return null;
  const at: Where = where ?? (screen === 'season' ? 'club' : screen);
  const ctx: Ctx = {
    g: game,
    where: at,
    sub: at === 'seasonEnd' ? undefined : (subs[at] ?? DEFAULT_SUB[at]),
    first: game.history.length === 0,
  };
  const tip = TIPS.find((t) => !seen.includes(t.id) && t.when(ctx));
  if (!tip) return null;
  return (
    <aside className="coach-tip" aria-labelledby={`tip-${tip.id}`}>
      <p className="kicker">Conseil</p>
      <h2 id={`tip-${tip.id}`}>{tip.title}</h2>
      <p>{tip.text}</p>
      <div className="actions">
        {tip.go && (
          <button
            type="button"
            className="btn btn-small btn-primary"
            onClick={() => {
              seeTip(tip.id);
              if (tip.go!.sub) goSub(tip.go!.screen, tip.go!.sub);
              else go(tip.go!.screen);
            }}
          >
            {tip.go.label}
          </button>
        )}
        <button type="button" className={tip.go ? 'btn btn-small' : 'btn btn-small btn-primary'} onClick={() => seeTip(tip.id)}>
          Compris
        </button>
        <button type="button" className="linklike small" onClick={() => setTipsOff(true)}>
          Ne plus afficher les conseils
        </button>
      </div>
    </aside>
  );
}

/** Réglages des conseils, dans Partie › Sauvegarde. */
export function TipsCard() {
  const seen = useStore((s) => s.seenTips);
  const off = useStore((s) => s.tipsOff);
  const setTipsOff = useStore((s) => s.setTipsOff);
  const resetTips = useStore((s) => s.resetTips);
  return (
    <section className="card ds-section">
      <Head title="Conseils">{off ? <Tag>masqués</Tag> : <Tag tone="good">affichés</Tag>}</Head>
      <Gauge label="Bulles d'aide lues" text={`${seen.length} sur ${TIPS.length}`} value={seen.length} max={TIPS.length} size="thin" />
      <div className="ds-pc-actions">
        <button type="button" className="btn btn-small" onClick={() => setTipsOff(!off)}>
          {off ? 'Afficher les conseils' : 'Masquer les conseils'}
        </button>
        <button type="button" className="btn btn-small btn-quiet" disabled={seen.length === 0 && !off} onClick={resetTips}>
          Revoir tous les conseils
        </button>
      </div>
    </section>
  );
}
