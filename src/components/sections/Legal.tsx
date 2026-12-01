import { Panel } from '@/components/shell/Panel';
import { Icon } from '@/components/ui';
import { LEGAL, legalReady, RECIPIENTS } from '@/config/legal';
import { safeHref, SITE } from '@/config/site';
import { kontaNaSerwerze } from '@/lib/auth';

import styles from './sections.module.css';

/*
 * Regulamin i polityka prywatności.
 *
 * Dwa osobne dokumenty, bo odpowiadają na dwa różne pytania. Regulamin mówi, na jakich
 * zasadach wolno korzystać z serwisu. Polityka prywatności mówi, co dzieje się z danymi.
 * Łączenie ich w jeden plik jest wygodne dla piszącego i uciążliwe dla czytającego,
 * który zwykle szuka jednej konkretnej rzeczy.
 *
 * Treść opisuje to, co aplikacja naprawdę robi, i była pisana z kodem obok. Lista
 * odbiorców danych w config/legal.ts odpowiada miejscom, w których aplikacja faktycznie
 * wychodzi na zewnątrz, a nie temu, co się komuś wydaje.
 *
 * Tożsamość administratora, adres i data wejścia w życie są puste, dopóki ktoś ich nie
 * uzupełni. Dokument mówi o tym wprost i przedstawia się jako projekt. Wpisanie tam
 * zmyślonych danych dałoby dokument wyglądający na obowiązujący, a bezwartościowy,
 * i to jest gorsze niż widoczna luka.
 */

function Braki() {
  if (legalReady) return null;
  return (
    <div className={styles.legalDraft}>
      <p className={styles.legalDraftTitle}>
        <Icon name="info" size={15} /> To jest projekt dokumentu, jeszcze nieobowiązujący
      </p>
      <p>
        Brakuje danych, których nie da się wyprowadzić z kodu i których nie wolno zmyślić:
        kto formalnie odpowiada za dane, pod jakim adresem i od kiedy dokument obowiązuje.
        Uzupełnia się je w pliku <code>src/config/legal.ts</code>. Do tego czasu dokument
        opisuje faktyczne działanie serwisu, ale nie jest wiążącym zobowiązaniem.
      </p>
    </div>
  );
}

function Naglowek({ tytul }: { tytul: string }) {
  return <h2 className={styles.sectionTitle}>{tytul}</h2>;
}

function Administrator() {
  if (!legalReady) return null;
  return (
    <p className={styles.explainBody}>
      Administratorem danych jest {LEGAL.administrator}
      {LEGAL.address ? `, ${LEGAL.address}` : ''}. W sprawach dotyczących danych osobowych
      pisz na {LEGAL.contactEmail}. Dokument obowiązuje od {LEGAL.effectiveFrom}, wersja{' '}
      {LEGAL.version}.
    </p>
  );
}

/* ------------------------------------------------------------------ regulamin */

export function TermsSection({ onClose }: { onClose: () => void }) {
  const poczta = LEGAL.contactEmail;
  return (
    <Panel title="Regulamin" onClose={onClose} wide>
      <div className={styles.stack}>
        <Braki />
        {legalReady && (
          <p className={styles.explainBody}>
            Usługodawcą jest {LEGAL.administrator}, kontakt: {LEGAL.contactEmail}. Regulamin
            obowiązuje od {LEGAL.effectiveFrom}, wersja {LEGAL.version}.
          </p>
        )}

        <div>
          <Naglowek tytul="1. Czym jest AstroZenit i kto go prowadzi" />
          <p className={styles.explainBody}>
            AstroZenit to bezpłatny serwis do planowania obserwacji nocnego nieba, dostępny pod
            adresem astrozenit.pl. Pokazuje położenie ciał niebieskich, wschody i zachody, fazy
            Księżyca, przeloty satelitów, prognozę zachmurzenia oraz wiadomości astronomiczne.
          </p>
          <p className={styles.explainBody}>
            Serwis prowadzi prywatnie jedna osoba, {LEGAL.administrator}
            {LEGAL.address ? `, ${LEGAL.address}` : ''}, i nie świadczy go w celach zarobkowych.
            W każdej sprawie dotyczącej serwisu można pisać na {poczta}. AstroZenit jest
            w wersji beta, czyli działa, ale nadal się zmienia i może zawierać błędy.
          </p>
        </div>

        <div>
          <Naglowek tytul="2. Wymagania techniczne" />
          <p className={styles.explainBody}>
            Wystarczy urządzenie z dostępem do internetu i aktualna przeglądarka: Chrome, Edge,
            Firefox albo Safari od wersji 16. Przeglądarka musi mieć włączony JavaScript
            i obsługiwać rysowanie na elemencie canvas, bo na nim powstaje mapa nieba.
            {kontaNaSerwerze
              ? ' Ustawienia zapisują się w pamięci przeglądarki, a do logowania potrzebne jest ciasteczko sesji, więc ani jedno, ani drugie nie może być zablokowane dla tej strony.'
              : ' Ustawienia i konto zapisują się w pamięci przeglądarki, więc nie może ona być zablokowana dla tej strony.'}
          </p>
          <p className={styles.explainBody}>
            Celowanie telefonem w niebo działa na urządzeniu z czujnikami ruchu i orientacji,
            po zgodzie na ich odczyt, i tylko przez połączenie szyfrowane. Połączenie
            z internetem jest potrzebne do wczytania serwisu, a potem do prognozy pogody,
            danych satelitów, mapy regionu i aktualności.
          </p>
        </div>

        <div>
          <Naglowek tytul="3. Korzystanie bez konta" />
          <p className={styles.explainBody}>
            Wszystkie obliczenia astronomiczne, mapa nieba, kalendarz i prognoza są dostępne
            bez zakładania konta i bez podawania jakichkolwiek danych. Konto służy wyłącznie
            do zapisywania własnej listy obiektów do obserwacji.
          </p>
        </div>

        <div>
          <Naglowek tytul="4. Konto: zawarcie i rozwiązanie umowy" />
          <p className={styles.explainBody}>
            Umowa o prowadzenie konta zawiera się w chwili, gdy zakładasz konto, czyli podajesz
            {kontaNaSerwerze ? ' adres e-mail' : ' nazwę użytkownika'} i hasło i zatwierdzasz
            formularz. Umowa jest bezpłatna i zawarta na czas nieokreślony. Jedno konto należy
            do jednej osoby, a za zachowanie hasła w tajemnicy odpowiadasz sam.
          </p>
          {kontaNaSerwerze ? (
            <p className={styles.explainBody}>
              Konto jest zapisane na serwerze serwisu, więc działa na każdym urządzeniu, na
              którym się zalogujesz. Zalogowanie trwa trzydzieści dni albo do wylogowania.
              Zapomniane hasło ustawisz na nowo przez odnośnik wysłany na adres konta.
            </p>
          ) : (
            <p className={styles.explainBody}>
              Dziś konto istnieje wyłącznie w przeglądarce, w której je założono. Nie trafia na
              serwer, więc nie przenosi się na inne urządzenia, a wyczyszczenie danych strony
              w przeglądarce kasuje je razem z zapisaną listą.
            </p>
          )}
          <p className={styles.explainBody}>
            Umowę rozwiązujesz w dowolnej chwili, bez podawania powodu i bez kontaktu z nami,
            przyciskiem „Usuń konto” w zakładce Konto. Usunięcie jest nieodwracalne i obejmuje
            wszystkie zapisane obiekty oraz notatki. Możemy rozwiązać umowę i usunąć konto, które
            narusza punkt 5. Zawiadamiamy o tym z podaniem przyczyny na adres poczty podany przy
            koncie, o ile został podany.
          </p>
        </div>

        <div>
          <Naglowek tytul="5. Czego nie wolno" />
          <p className={styles.explainBody}>
            W serwisie nie wolno dostarczać treści o charakterze bezprawnym: naruszających
            przepisy, dobra osobiste albo prawa autorskie innych osób, obraźliwych, nawołujących
            do przemocy ani niezamówionych reklam. Zakaz obejmuje nazwę użytkownika, nazwę
            wyświetlaną, notatki i wszystko inne, co da się wpisać w formularze serwisu.
            Nie wolno też zakłócać działania serwisu ani obchodzić jego zabezpieczeń.
          </p>
        </div>

        <div>
          <Naglowek tytul="6. Dokładność danych astronomicznych" />
          <p className={styles.explainBody}>
            Położenia ciał niebieskich liczy biblioteka astronomy-engine, a katalog gwiazd
            pochodzi z bazy HYG. Wyniki są dokładne na tyle, na ile pozwalają te źródła,
            i wystarczają do obserwacji okiem, lornetką i amatorskim teleskopem. Nie wolno
            ich używać do nawigacji ani do żadnego zastosowania, w którym błąd wyliczenia
            zagraża zdrowiu, życiu albo mieniu.
          </p>
          <p className={styles.explainBody}>
            Prognoza zachmurzenia pochodzi z serwisu Open-Meteo i jest prognozą, a nie
            pomiarem. Liczona jest w siatce o oczku około siedemdziesięciu kilometrów,
            więc mówi o pogodzie w regionie, a nie nad konkretną miejscowością.
          </p>
        </div>

        <div>
          <Naglowek tytul="7. Aktualności i cudze treści" />
          <p className={styles.explainBody}>
            Wiadomości pochodzą z dwóch źródeł i są traktowane różnie, bo różne są prawa
            do nich. Teksty NASA są w Stanach Zjednoczonych dobrem publicznym, więc
            publikujemy je w całości, w tłumaczeniu na polski, z podaniem źródła.
            Z serwisów objętych prawem autorskim, na przykład z AstroNETu, pokazujemy
            wyłącznie tytuł, krótką zajawkę i odnośnik prowadzący do wydawcy.
          </p>
          <p className={styles.explainBody}>
            Za treści u wydawców odpowiadają wydawcy. Jeżeli uważasz, że coś tu narusza
            Twoje prawa, napisz na {poczta}, a materiał zostanie usunięty do czasu wyjaśnienia
            sprawy.
          </p>
        </div>

        <div>
          <Naglowek tytul="8. Dostępność serwisu" />
          <p className={styles.explainBody}>
            Serwis jest udostępniany w takiej postaci, w jakiej jest, bez gwarancji ciągłości
            działania. Może być wyłączony na czas prac albo z powodu awarii u dostawców,
            od których pobiera dane. Nie odpowiadamy za nieudaną obserwację, przejazd
            w wybrane miejsce ani inne skutki oparcia się na prognozie albo na wyliczeniu.
          </p>
        </div>

        <div>
          <Naglowek tytul="9. Reklamacje i zgłoszenia błędów" />
          <p className={styles.explainBody}>
            Jeżeli serwis nie działa tak, jak opisuje ten regulamin, napisz na {poczta}.
            W wiadomości opisz, czego dotyczy problem, kiedy wystąpił i na jakim urządzeniu
            oraz w jakiej przeglądarce. Odpowiadamy pocztą elektroniczną na adres, z którego
            przyszła reklamacja, w ciągu czternastu dni od jej otrzymania. Błąd w obliczeniach
            albo w wyglądzie strony zgłasza się tak samo, najprościej odnośnikiem „Zgłoś błąd”
            w menu serwisu.
          </p>
        </div>

        <div>
          <Naglowek tytul="10. Zmiany regulaminu" />
          <p className={styles.explainBody}>
            O zmianie, która zmienia Twoje prawa albo obowiązki, informujemy w serwisie
            z co najmniej czternastodniowym wyprzedzeniem. Dalsze korzystanie po tym terminie
            oznacza przyjęcie nowej wersji, a jeżeli się na nią nie zgadzasz, możesz usunąć
            konto i korzystać z serwisu dalej bez konta. Zmiany, które tylko uzupełniają opis
            działania serwisu, tak jak wersja 1.1, obowiązują od dnia publikacji.
          </p>
        </div>

        <div>
          <Naglowek tytul="11. Prawo, spory i kontakt" />
          <p className={styles.explainBody}>
            Stosuje się prawo polskie. Nic w tym regulaminie nie ogranicza praw
            przysługujących konsumentowi na podstawie przepisów bezwzględnie obowiązujących.
            Sprawy danych osobowych opisuje osobny dokument, polityka prywatności. Wszystkie
            pozostałe sprawy, także reklamacje i zgłoszenia naruszeń, załatwisz pod adresem{' '}
            {poczta}.
          </p>
        </div>
      </div>
    </Panel>
  );
}

/* --------------------------------------------------------- polityka prywatności */

export function PrivacySection({ onClose }: { onClose: () => void }) {
  const kontakt = SITE.contact.find((c) => c.href?.startsWith('mailto:'));

  return (
    <Panel title="Polityka prywatności" onClose={onClose} wide>
      <div className={styles.stack}>
        <Braki />
        <Administrator />

        <div>
          <Naglowek tytul="Zasada, na której to stoi" />
          <p className={styles.explainBody}>
            Serwis zbiera tyle danych, ile jest potrzebne, żeby działał, i ani jednej więcej.
            Nie ma tu analityki, nie ma śledzenia, nie ma reklam i nie ma profilowania.
            Wszystkie obliczenia astronomiczne wykonuje Twoja przeglądarka, więc położenie,
            czas i wybrane ustawienia nie muszą nigdzie wyjeżdżać, żeby mapa nieba zadziałała.
          </p>
        </div>

        <div>
          <Naglowek tytul="Co zostaje na Twoim urządzeniu" />
          {kontaNaSerwerze ? (
            <p className={styles.explainBody}>
              W pamięci przeglądarki zapisujemy ustawienia widoku, wybrane miejsce obserwacji
              i kopię listy ulubionych, żeby pokazała się od razu po otwarciu strony. Ustawienia
              i miejsce obserwacji nie są nigdzie wysyłane. Wyczyszczenie danych witryny usuwa
              je z tej przeglądarki, a konto i lista zostają na serwerze.
            </p>
          ) : (
            <p className={styles.explainBody}>
              W pamięci przeglądarki zapisujemy ustawienia widoku, wybrane miejsce obserwacji,
              listę ulubionych obiektów i, po zalogowaniu, informację o trwającej sesji.
              Te dane nie są nigdzie wysyłane. Wyczyszczenie danych witryny usuwa je
              bezpowrotnie, razem z kontem założonym lokalnie.
            </p>
          )}
        </div>

        <div>
          <Naglowek tytul="Konto" />
          {kontaNaSerwerze ? (
            <>
              <p className={styles.explainBody}>
                Konto jest zapisane w bazie danych na serwerze serwisu. Trzymamy w niej adres
                e-mail, nazwę wyświetlaną, skrót hasła, daty założenia konta i ostatniego
                logowania, listę obiektów z notatkami i datami obserwacji oraz zapis, którą
                wersję regulaminu i tej polityki przyjęto przy zakładaniu konta. Samego hasła
                nie zapisujemy, a ze skrótu nie da się go odtworzyć. Podstawą jest wykonanie
                umowy o prowadzenie konta.
              </p>
              <p className={styles.explainBody}>
                Adres e-mail służy do logowania i do wysłania odnośnika, gdy poprosisz o nowe
                hasło. Innych wiadomości nie wysyłamy. Nazwy wyświetlanej ani listy nie widzi
                nikt poza Tobą.
              </p>
            </>
          ) : (
            <p className={styles.explainBody}>
              Konto działa dziś wyłącznie w Twojej przeglądarce. Nazwa użytkownika, nazwa
              wyświetlana, jeżeli ją podasz, skrót hasła i lista obiektów z notatkami i datami
              obserwacji leżą w pamięci tej przeglądarki i nie trafiają na żaden serwer, więc
              ich nie widzimy. Samego hasła nie zapisujemy, a ze skrótu nie da się go odtworzyć.
              Podstawą jest wykonanie umowy o prowadzenie konta. Zanim konta przeniosą się na
              serwer, ta polityka zostanie zmieniona i serwis powie o tym wcześniej.
            </p>
          )}
        </div>

        {kontaNaSerwerze && (
          <div>
            <Naglowek tytul="Ochrona kont przed włamaniem" />
            <p className={styles.explainBody}>
              Przy zakładaniu konta, logowaniu, zmianie hasła i prośbie o nowe hasło zapisujemy
              zdarzenie: jego rodzaj, czas, rodzaj przeglądarki i skrót adresu IP. Skrót liczymy
              z tajną wartością dopisaną do adresu, więc sam adres nie trafia do bazy. Tak
              rozpoznajemy serię prób zgadywania hasła i zatrzymujemy ją. Podstawą jest nasz
              prawnie uzasadniony interes, czyli bezpieczeństwo kont. Te zapisy kasujemy
              automatycznie po dziewięćdziesięciu dniach.
            </p>
          </div>
        )}

        <div>
          <Naglowek tytul="Serwer i jego logi" />
          <p className={styles.explainBody}>
            Strona stoi na serwerze firmy hostingowej{LEGAL.hosting ? `: ${LEGAL.hosting}` : ''}.
            Hostido przetwarza dane na nasze zlecenie, jako podmiot przetwarzający, i nie
            wykorzystuje ich do własnych celów.
            {kontaNaSerwerze
              ? ' Na tym samym serwerze stoi baza kont, a wiadomość z odnośnikiem do nowego hasła wychodzi przez jego serwer pocztowy. Dane nie wyjeżdżają poza Europejski Obszar Gospodarczy.'
              : ''}
          </p>
          <p className={styles.explainBody}>
            Przy każdym wejściu serwer zapisuje w logach adres IP, datę i godzinę, adres
            pobranego pliku, odpowiedź serwera, rodzaj przeglądarki i stronę, z której
            przyszło wejście. Tak działa każdy serwer stron i bez tego nie da się wykryć ataku
            ani znaleźć przyczyny awarii. Podstawą jest nasz prawnie uzasadniony interes,
            czyli bezpieczeństwo serwisu. Logów nie łączymy z innymi danymi i nie robimy z nich
            statystyk odwiedzin.{' '}
            {LEGAL.logRetention
              ? `Serwer kasuje je automatycznie po ${LEGAL.logRetention}.`
              : 'Serwer kasuje je automatycznie po okresie ustawionym przez dostawcę hostingu.'}
          </p>
        </div>

        <div>
          <Naglowek tytul="Dokąd wychodzą dane" />
          <p className={styles.explainBody}>
            Cztery połączenia na zewnątrz i tyle. Każde odpowiada konkretnej funkcji:
          </p>
          <div className={styles.list}>
            {RECIPIENTS.map((r) => (
              <div className={styles.row} key={r.name}>
                <span className={styles.rowMain}>
                  <span className={styles.rowTitle}>{r.name}</span>
                  <span className={styles.rowSub}>
                    {r.purpose}. Przekazywane: {r.data}.{' '}
                    <a href={safeHref(r.url) ?? undefined} target="_blank" rel="noopener noreferrer">
                      zasady tego serwisu
                    </a>
                  </span>
                </span>
              </div>
            ))}
          </div>
          <p className={styles.explainBody}>
            Współrzędne wysyłane do serwisu pogodowego są przycinane do dwóch miejsc po
            przecinku, czyli około 1,1 kilometra. Prognoza i tak jest liczona w siatce
            o oczku kilkunastu kilometrów, więc dokładniejsze położenie niczego by w niej
            nie zmieniło, a wskazywałoby konkretny budynek.
          </p>
        </div>

        <div>
          <Naglowek tytul="Ciasteczka" />
          {kontaNaSerwerze ? (
            <p className={styles.explainBody}>
              Serwis nie używa ciasteczek analitycznych, reklamowych ani śledzących. Po
              zalogowaniu serwer ustawia jedno ciasteczko techniczne, zenit_sesja, niedostępne
              dla skryptów na stronie. Służy wyłącznie do utrzymania zalogowania i znika po
              wylogowaniu albo po trzydziestu dniach. Ciasteczko konieczne do działania
              funkcji, o którą sam prosisz, nie wymaga zgody, wymaga natomiast poinformowania,
              i temu służy ten akapit.
            </p>
          ) : (
            <p className={styles.explainBody}>
              Serwis nie używa ciasteczek analitycznych, reklamowych ani śledzących.
              Po uruchomieniu kont po stronie serwera pojawi się jedno ciasteczko techniczne,
              niedostępne dla skryptów na stronie, służące wyłącznie do utrzymania zalogowania.
              Ciasteczko konieczne do działania funkcji, o którą sam prosisz, nie wymaga zgody,
              wymaga natomiast poinformowania, i temu służy ten akapit.
            </p>
          )}
        </div>

        <div>
          <Naglowek tytul="Jak długo trzymamy dane" />
          {kontaNaSerwerze ? (
            <p className={styles.explainBody}>
              Dane konta trzymamy, dopóki istnieje konto. Usunięcie konta przyciskiem
              w zakładce Konto kasuje z bazy od razu konto, listę i sesje. Zostaje tylko zapis,
              że ktoś przyjął regulamin w danej wersji i danego dnia, już bez powiązania
              z kontem i bez skrótu adresu, więc nikogo nie wskazuje. Odnośnik do nowego hasła
              działa godzinę, a zapisy zdarzeń logowania kasujemy po dziewięćdziesięciu dniach.
              Kopie zapasowe serwera robi Hostido i trzyma je przez okres ustalony przez siebie,
              po którym usunięte konto znika także z nich.
            </p>
          ) : (
            <p className={styles.explainBody}>
              Dane konta leżą w przeglądarce, dopóki istnieje konto. Usunięcie konta przyciskiem
              w zakładce Konto albo wyczyszczenie danych strony kasuje je od razu, bez okresu
              przejściowego. Licznik nieudanych logowań, który spowalnia zgadywanie hasła, też
              zostaje w przeglądarce i zeruje się po udanym logowaniu.
            </p>
          )}
        </div>

        <div>
          <Naglowek tytul="Twoje prawa" />
          <p className={styles.explainBody}>
            Masz prawo do wglądu w swoje dane, ich poprawienia, usunięcia, ograniczenia
            przetwarzania, przeniesienia do innego serwisu oraz do sprzeciwu. Usunięcie konta
            wykonasz sam, bez pytania nas o zgodę i bez podawania powodu. Przysługuje Ci też
            skarga do Prezesa Urzędu Ochrony Danych Osobowych.
          </p>
          <p className={styles.explainBody}>
            {LEGAL.contactEmail
              ? `W sprawach danych osobowych pisz na ${LEGAL.contactEmail}.`
              : kontakt
                ? `Do czasu uruchomienia adresu w domenie serwisu pisz na ${kontakt.value}.`
                : 'Adres do spraw danych osobowych pojawi się razem z domeną serwisu.'}
          </p>
        </div>

        <div>
          <Naglowek tytul="Dzieci" />
          <p className={styles.explainBody}>
            Serwis jest dla każdego, ale konto zakłada się samodzielnie. Osoba poniżej
            szesnastego roku życia powinna zrobić to za wiedzą opiekuna. Bez konta serwis
            działa w pełni i nie zbiera niczego.
          </p>
        </div>
      </div>
    </Panel>
  );
}
