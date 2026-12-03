// Les crédits des joueurs de la vue 3D, sur l'accueil et sous le terrain : ceux du modèle dessiné (voir playerChoice.ts).
// Les joueurs MakeHuman et leurs ressources sont en CC0 (aucun crédit exigé, on le dit quand même) ; leurs mouvements
// viennent des mêmes captures que ceux du joueur d'avant, en CC BY 4.0.

import type { ReactNode } from 'react';
import { MAKEHUMAN } from './playerChoice';

const Link = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);
const MIXAMO = 'https://www.mixamo.com';
const VINISH = 'https://vinish.dev/free-3d-models/';
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/deed.fr';

/** Les crédits complets (accueil), ou `short` (sous le terrain). */
export function PlayerCredits({ short = false }: { short?: boolean }) {
  const who = MAKEHUMAN ? (
    <>
      fabriqués avec <Link href="https://static.makehumancommunity.org/mpfb.html">MakeHuman</Link> (ressources CC0)
      {short ? ', recolorisés' : ', habillés aux couleurs des équipes'}
    </>
  ) : (
    <>
      « Man Player » par{' '}
      <Link href="https://sketchfab.com/3d-models/man-player-4c7133dbb06e4136891d59231372d818">RiverofCreative</Link>,{' '}
      {short ? 'CC BY 4.0, allégé et recolorisé' : <>licence <Link href={CC_BY}>CC BY 4.0</Link>, allégé et recolorisé aux couleurs des équipes</>}
    </>
  );
  return short ? (
    <>
      Joueurs 3D : {who} ; mouvements <Link href={MIXAMO}>Mixamo</Link> et <Link href={VINISH}>vinish.dev</Link> (CC BY 4.0).
    </>
  ) : (
    <>
      Joueurs de la vue 3D : {who} ; mouvements captés <Link href={MIXAMO}>Mixamo</Link> (Adobe) ; repos, marche et course
      du « Footballer » de <Link href={VINISH}>vinish.dev</Link> (CC BY 4.0).
    </>
  );
}
