import { Link } from 'react-router-dom';

import { Panel } from '@/components/shell/Panel';
import { Chip, Icon, Stat } from '@/components/ui';
import { MAP_ATTRIBUTION } from '@/components/map/TileMap';
import { bugReportHref, safeHref, SITE } from '@/config/site';
import { kontaNaSerwerze } from '@/lib/auth';
import { weatherProvider } from '@/lib/weather/openMeteo';

import type { SectionProps } from './shared';
import styles from './sections.module.css';

/*
 * Sekcja "O projekcie".
 *
 * Odpowiada na pytania, które ktoś realnie zadaje po pierwszym wejściu: kto to robi,
 * dlaczego strona, a nie aplikacja, gdzie zgłosić błąd, skąd biorą się liczby i co
 * stanie się z moimi danymi. Ostatnie pytanie ma wagę większą niż zwykle, bo konta
 * mają kiedyś przejść z przeglądarki na serwer, a to zmienia odpowiedź całkowicie.
 *
 * Ta sekcja nie zastępuje polityki prywatności ani regulaminu. Mówi o tym wprost,
 * zamiast udawać dokument, którym nie jest.
 */

const SOURCES: { name: string; licence: string; use: string }[] = [
  {
    name: 'astronomy-engine',
    licence: 'MIT',
    use: 'położenia Słońca, Księżyca i planet, wschody i zachody, fazy, zaćmienia, elongacje',
  },
  {
    name: 'HYG Database v41',
    licence: 'CC BY-SA 4.0',
    use: 'katalog 8920 gwiazd: położenia, jasności, odległości i typy widmowe',
  },
  {
    name: 'Stellarium',
    licence: 'CC BY-SA 4.0 dla danych kultur nieba',
    use: 'figury gwiazdozbiorów, granice Międzynarodowej Unii Astronomicznej, asteryzmy, nazwy i baza miejsc',
  },
  {
    name: 'Europejskie Obserwatorium Południowe',
    licence: 'CC BY 4.0',
    use: 'panorama Drogi Mlecznej, zdjęcie Serge Bruniera z projektu GigaGalaxy Zoom',
  },
  {
    name: 'Solar System Scope',
    licence: 'CC BY 4.0',
    use: 'mapy powierzchni planet i Księżyca',
  },
  { name: 'Celestrak', licence: 'domena publiczna', use: 'elementy orbitalne sztucznych satelitów' },
  { name: 'satellite.js', licence: 'MIT', use: 'model SGP4, czyli propagacja orbit satelitów' },
  { name: 'Open-Meteo', licence: 'CC BY 4.0', use: 'prognoza zachmurzenia i przejrzystości powietrza' },
  { name: 'OpenStreetMap', licence: 'ODbL', use: 'mapa z nazwami miejscowości' },
  { name: 'GeoNames', licence: 'CC BY 4.0', use: 'pisownia nazw miejscowości' },
];

function LinkRow({ channel }: { channel: { label: string; value: string; href?: string } }) {
  const href = safeHref(channel.href);
  return (
    <div className={styles.row}>
      <span className={styles.rowIcon}>
        <Icon name="arrowUpRight" size={15} />
      </span>
      <span className={styles.rowMain}>
        <span className={styles.rowTitle}>{channel.label}</span>
        <span className={styles.rowSub}>
          {href ? (
            <a href={href} className={styles.link} target="_blank" rel="noreferrer noopener">
              {channel.value}
            </a>
          ) : (
            channel.value
          )}
        </span>
      </span>
    </div>
  );
}

export function AboutSection({ onClose }: SectionProps) {
  const contact = SITE.contact.filter((c) => c.value.trim().length > 0);

  return (
    <Panel title="O projekcie" onClose={onClose} wide photoKey="scene:milky-way">
      <div className={styles.stack}>
        <p className={styles.lead}>
          AstroZenit pokazuje, co widać na niebie z konkretnego miejsca i o konkretnej porze.
          Nie jest to ilustracja ani animacja: każde położenie jest liczone z modeli ruchu
          ciał niebieskich w chwili, w której patrzysz na ekran.
        </p>

        <div className={styles.grid}>
          <Stat label="Gwiazd w katalogu" value="8 920" />
          <Stat label="Gwiazdozbiorów" value="88" />
          <Stat label="Obiektów Messiera" value="110" />
          <Stat label="Miejsc w bazie" value="4 070" />
        </div>

        <div className={styles.divider} />

        <div>
          <p className={styles.sectionTitle}>Kto to robi</p>
          <p className={styles.explainBody}>
            AstroZenit to prywatny projekt jednej osoby, pisany po godzinach. Nie stoi za nim
            firma ani redakcja, więc nie ma tu reklam, śledzenia zachowań ani sprzedaży danych.
            Ma to też drugą stronę: poprawki przychodzą nierówno, za to każde zgłoszenie czyta
            osoba, która napisała kod.
          </p>
          <p className={styles.explainBody}>
            Silnik rysujący niebo jest napisany od zera, a nie oparty na gotowym silniku
            Stellarium, którego licencja wymagałaby otwarcia źródeł całego serwisu. Wszystkie
            wzory, od pozycji planet po ocenę warunków obserwacyjnych, mają w kodzie
            uzasadnienie i zestaw kontroli porównujących wyniki z wartościami wzorcowymi.
          </p>
        </div>

        <div className={styles.divider} />

        <div>
          <p className={styles.sectionTitle}>Wersja beta i zgłaszanie błędów</p>
          <p className={styles.explainBody}>
            To wersja beta. Mapa, kalendarz i prognoza działają, ale serwis wciąż się zmienia
            i na pewno ma błędy, których nikt jeszcze nie zauważył. Jeśli coś liczy się źle,
            wygląda dziwnie na Twoim telefonie albo brakuje Ci jakiejś funkcji, napisz.
            Najbardziej pomaga opis tego, co się stało, nazwa telefonu albo komputera
            i przeglądarki oraz zrzut ekranu.
          </p>
          <div className={styles.chipRow}>
            <a className={styles.link} href={bugReportHref()}>
              Zgłoś błąd albo pomysł: {SITE.domainEmail}
            </a>
          </div>
        </div>

        <div className={styles.divider} />

        <div>
          <p className={styles.sectionTitle}>Dlaczego w przeglądarce, a nie w sklepie z aplikacjami</p>
          <p className={styles.explainBody}>
            Bo do patrzenia w niebo nie trzeba niczego instalować. Ten sam adres działa na
            iPhonie, na Androidzie i na komputerze, bez konta w sklepie i bez zgód na dostęp
            do kontaktów czy zdjęć. Poprawka trafia do wszystkich od razu, a nie po tygodniu
            czekania na zatwierdzenie w sklepie. Kto chce mieć AstroZenit pod ręką, może dodać
            go do ekranu początkowego: w Safari przez menu Udostępnij, w Chrome przez menu
            przeglądarki.
          </p>
        </div>

        <div className={styles.divider} />

        <div>
          <p className={styles.sectionTitle}>Zanim założysz konto</p>
          {kontaNaSerwerze ? (
            <p className={styles.explainBody}>
              AstroZenit liczy wszystko w Twojej przeglądarce. Serwer podaje pliki strony
              i prowadzi konta, więc ta sama lista obserwacyjna jest dostępna na każdym
              urządzeniu, na którym się zalogujesz. Poniżej jest opisane, co to oznacza.
            </p>
          ) : (
            <p className={styles.explainBody}>
              AstroZenit liczy wszystko w Twojej przeglądarce, a serwer tylko podaje pliki strony.
              Konta też żyją dziś w przeglądarce. Trwają prace nad wersją, w której konto będzie
              na serwerze i ta sama lista obserwacyjna będzie dostępna na kilku urządzeniach. Poniżej jest opisane,
              co ta zmiana oznacza, żeby nikt nie zakładał konta w fałszywym przekonaniu.
            </p>
          )}

          <div className={styles.list}>
            <div className={styles.row}>
              <span className={styles.rowMain}>
                <span className={styles.rowTitle}>{kontaNaSerwerze ? 'Co trafia na serwer' : 'Co trafi na serwer'}</span>
                <span className={styles.rowSub}>
                  Adres poczty, nazwa wyświetlana, skrót hasła, lista ulubionych z notatkami,
                  a do ochrony przed zgadywaniem haseł daty logowań z rodzajem przeglądarki
                  i skrótem adresu sieciowego. Nic więcej: mapa nieba, ustawienia warstw
                  i miejsce obserwacji liczą się i zostają na Twoim urządzeniu.
                </span>
              </span>
            </div>
            <div className={styles.row}>
              <span className={styles.rowMain}>
                <span className={styles.rowTitle}>Jak trzymane jest hasło</span>
                <span className={styles.rowSub}>
                  Nigdy w postaci jawnej. Do bazy trafia wyłącznie skrót policzony funkcją
                  Argon2id, zaprojektowaną tak, żeby liczyć się wolno. Znaczy to, że nawet
                  wyciek całej bazy nie daje nikomu Twojego hasła, i że my również nie możemy
                  go odczytać, a jedynie ustawić nowe.
                </span>
              </span>
            </div>
            <div className={styles.row}>
              <span className={styles.rowMain}>
                <span className={styles.rowTitle}>Sesja i ciasteczka</span>
                <span className={styles.rowSub}>
                  Jedno ciasteczko techniczne, niedostępne dla skryptów na stronie, służące
                  wyłącznie do utrzymania zalogowania. Żadnych ciasteczek reklamowych ani
                  analitycznych, więc nie ma tu też okienka proszącego o zgodę na śledzenie.
                </span>
              </span>
            </div>
            <div className={styles.row}>
              <span className={styles.rowMain}>
                <span className={styles.rowTitle}>Twoje prawa</span>
                <span className={styles.rowSub}>
                  Wgląd w swoje dane, poprawienie ich, kopia w pliku na prośbę wysłaną mailem
                  i usunięcie konta razem z listą, przyciskiem w zakładce Konto. Usunięcie
                  jest nieodwracalne i wykonywane bez pytania o powód. Wynika to z przepisów o ochronie danych osobowych i nie jest
                  uprzejmością z naszej strony.
                </span>
              </span>
            </div>
            <div className={styles.row}>
              <span className={styles.rowMain}>
                <span className={styles.rowTitle}>Czego nie robimy</span>
                <span className={styles.rowSub}>
                  Nie sprzedajemy ani nie udostępniamy danych, nie profilujemy zachowań,
                  nie wysyłamy wiadomości innych niż odnośnik do ustawienia nowego hasła. Do serwisu pogodowego trafiają wyłącznie współrzędne zaokrąglone
                  do około kilometra, bez żadnego identyfikatora.
                </span>
              </span>
            </div>
          </div>

          {/*
            * Streszczenie zostaje, bo odpowiada na pytanie zadawane najczęściej i od razu.
            * Zdanie o tym, że dokumentów jeszcze nie ma, zniknęło razem z ich napisaniem,
            * a jego miejsce zajęły odnośniki: kto chce pełnej treści, ma do niej jedno
            * kliknięcie, kto nie chce, czyta streszczenie i idzie dalej.
            */}
          <p className={styles.hint}>
            To streszczenie. Pełną treść znajdziesz w{' '}
            <Link to="/prywatnosc">polityce prywatności</Link> i w{' '}
            <Link to="/regulamin">regulaminie</Link>.
          </p>
        </div>

        <div className={styles.divider} />

        <div>
          <p className={styles.sectionTitle}>Co liczy się na Twoim urządzeniu</p>
          <p className={styles.explainBody}>
            Prawie wszystko, i tak zostanie także po uruchomieniu kont. Położenia gwiazd,
            planet i Księżyca, wschody i zachody, fazy, zaćmienia, ocena warunków
            obserwacyjnych i cała mapa nieba powstają w przeglądarce, z danych wbudowanych
            w aplikację. Po pierwszym wczytaniu mapa nieba działa bez połączenia z internetem.
          </p>
          <p className={styles.explainBody}>
            Sieci wymagają tylko cztery rzeczy, i każda mówi o tym wprost, gdy jej brakuje:
            prognoza zachmurzenia, elementy orbitalne satelitów, kafelki mapy z nazwami
            miejscowości oraz aktualności.
          </p>
          <p className={styles.explainBody}>
            Teksty NASA w aktualnościach tłumaczy na polski model językowy Claude firmy
            Anthropic, raz na dobę, w zadaniu uruchamianym poza serwisem. Trafiają do niego
            wyłącznie teksty NASA, a nie dane osób, które korzystają z AstroZenitu.
          </p>
        </div>

        <div>
          <p className={styles.sectionTitle}>Skąd pochodzą dane</p>
          <div className={styles.list}>
            {SOURCES.map((source) => (
              <div key={source.name} className={styles.row}>
                <span className={styles.rowMain}>
                  <span className={styles.rowTitle}>{source.name}</span>
                  <span className={styles.rowSub}>{source.use}</span>
                </span>
                <span className={styles.rowNumbers}>
                  <span className={styles.rowValueMuted}>{source.licence}</span>
                </span>
              </div>
            ))}
          </div>
          <p className={styles.hint}>
            {MAP_ATTRIBUTION}. {weatherProvider.attribution}.
          </p>
        </div>

        <div className={styles.divider} />

        <div>
          <p className={styles.sectionTitle}>Kontakt</p>
          <div className={styles.list}>
            {contact.map((channel) => (
              <LinkRow key={channel.label} channel={channel} />
            ))}
            {SITE.links.map((channel) => (
              <LinkRow key={channel.label} channel={channel} />
            ))}
          </div>

          <div className={styles.chipRow}>
            <Chip>prywatny projekt</Chip>
            <Chip>wersja beta</Chip>
          </div>
        </div>

        <p className={styles.hint}>
          Znalazłeś błąd w liczbach? To najcenniejsza informacja zwrotna, jaką można tu
          przesłać. Aplikacja ma zestaw kontroli porównujących wyniki z wartościami
          wzorcowymi, ale żadna kontrola nie zastąpi kogoś, kto stanął na dworze
          i porównał mapę z niebem.
        </p>
      </div>
    </Panel>
  );
}
