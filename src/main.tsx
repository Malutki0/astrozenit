import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './styles/tokens.css';
import './styles/base.css';
import { App } from './App';
import { loadCatalog } from './lib/catalog/loadCatalog';

/* Katalog ruszamy od razu, zanim React narysuje pierwszy ekran. Pliki są już w drodze
 * dzięki podpowiedziom w index.html, więc dekodowanie odbywa się w czasie, w którym
 * React i tak buduje drzewo, a nie dopiero po nim. Wynik zapamiętuje loadCatalog. */
void loadCatalog().catch(() => {
  /* Błąd obsłuży ekran wczytywania: pokaże komunikat i przycisk ponowienia. */
});

const container = document.getElementById('root');
if (!container) throw new Error('Brak elementu montowania aplikacji.');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
