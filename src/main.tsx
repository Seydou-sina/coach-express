import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './styles.css';
import './design.css';
import { setupInstall } from './ui/install';
import { CAPTURE } from './captureMode';

// Le mode capture (« ?capture=<scène> » dans l'adresse) : un écran dans un état fixe, pour le photographier. Tout
// mouvement y est figé dès la première image (voir styles.css), et son code n'est chargé que dans ce mode.
if (CAPTURE !== null) document.documentElement.classList.add('capture');

setupInstall();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (CAPTURE !== null) void import('./capture').then((m) => m.startCapture(CAPTURE!));

// En développement seulement : la planche du prototype MakeHuman (« ?prototype=makehuman », voir ui/protoBench.ts).
if (import.meta.env.DEV && new URLSearchParams(location.search).has('prototype')) void import('./ui/protoBench').then((m) => m.showProto());
