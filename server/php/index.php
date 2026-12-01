<?php
/*
 * Punkt wejścia zaplecza AstroZenitu.
 *
 * Jeden plik obsługujący wszystkie ścieżki, bo tak jest najprościej wystawić to na
 * hostingu współdzielonym: wystarczy przekierować cały ruch tutaj przez .htaccess.
 * Przy sześciu punktach końcowych rozbijanie tego na strukturę katalogów i router
 * z biblioteki byłoby narzutem bez pokrycia.
 *
 * Kontrakt opisuje server/api.md i to on jest źródłem prawdy. Ten plik go wykonuje.
 */

declare(strict_types=1);

$config = require __DIR__ . '/config.php';
require __DIR__ . '/db.php';
require __DIR__ . '/sesja.php';

/* ------------------------------------------------------- zgoda na wywołania z domeny */

/*
 * Przeglądarka pyta o zgodę, zanim wyśle żądanie z ciasteczkiem na inną domenę.
 * Odpowiadamy konkretnym adresem, nigdy gwiazdką: przy żądaniach z danymi
 * uwierzytelniającymi przeglądarka gwiazdki i tak nie przyjmie, a gdyby przyjęła,
 * dowolna strona w sieci mogłaby działać w imieniu zalogowanego użytkownika.
 */
$zrodlo = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($zrodlo === $config['origin']) {
    header('Access-Control-Allow-Origin: ' . $config['origin']);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

/* Bez tego nieudane połączenie kończy się pustą odpowiedzią 500, a aplikacja nie umie
 * jej odczytać. Szczegółów błędu nie odsyłamy, bo zawierają nazwę użytkownika bazy. */
try {
    $pdo = polacz($config);
} catch (PDOException $e) {
    error_log('AstroZenit: brak połączenia z bazą: ' . $e->getMessage());
    blad(503, 'baza', 'Konta są chwilowo niedostępne. Spróbuj za kilka minut.');
}
/* Mniej więcej co pięćdziesiąte żądanie sprząta stare zapisy, patrz sprzatnij w db.php. */
if (random_int(1, 50) === 1) {
    sprzatnij($pdo);
}
$sciezka = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
/* Zdejmujemy tylko początkowe /api. Wcześniej str_replace wycinał ten ciąg z każdego
 * miejsca ścieżki, więc odwołanie do obiektu zawierające „/api” zmieniało się po cichu. */
$sciezka = '/' . trim((string) preg_replace('#^/api(?=/|$)#', '', $sciezka), '/');
$metoda = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$ip = skrotIp($_SERVER['REMOTE_ADDR'] ?? '', $config['ip_salt']);

/** Użytkownik w postaci, której oczekuje aplikacja, wspólnej dla /logowanie i /ja. */
function postacUzytkownika(array $wiersz): array
{
    return [
        'id' => $wiersz['id'],
        'email' => $wiersz['email'],
        'displayName' => $wiersz['display_name'],
        'role' => $wiersz['role'],
        'emailVerified' => ($wiersz['email_verified_at'] ?? null) !== null,
    ];
}

function zapiszZdarzenie(PDO $pdo, ?string $userId, string $rodzaj, string $ip): void
{
    $pdo->prepare('INSERT INTO auth_events (user_id, kind, ip_hash, user_agent) VALUES (?, ?, ?, ?)')
        ->execute([$userId, $rodzaj, $ip, substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255)]);
}

/* ---------------------------------------------------------------------- rejestracja */

if ($sciezka === '/rejestracja' && $metoda === 'POST') {
    /* Dziesięć zakładanych kont na godzinę z jednego adresu wystarcza rodzinie przy
     * jednym łączu, a zatrzymuje skrypt zakładający konta hurtem. */
    limitIp($pdo, $ip, ['rejestracja', 'rejestracja_zajety_adres'], 10, 60);
    $dane = cialoZadania();
    $email = trim((string) ($dane['email'] ?? ''));
    $haslo = (string) ($dane['password'] ?? '');
    $nazwa = trim((string) ($dane['displayName'] ?? ''));

    /*
     * Sprawdzamy wszystko po swojej stronie, niezależnie od tego, co sprawdziła
     * przeglądarka. Kontrola w przeglądarce jest wygodą dla użytkownika, nie
     * zabezpieczeniem: żądanie da się wysłać z pominięciem całego interfejsu.
     */
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        blad(422, 'zly_adres', 'Adres poczty jest niepoprawny.');
    }
    if (mb_strlen($haslo) < 12) {
        blad(422, 'slabe_haslo', 'Hasło musi mieć co najmniej dwanaście znaków.');
    }
    /* Nazwa wyświetlana jest nieobowiązkowa w formularzu. Bez niej bierzemy część
     * adresu przed małpą, a gdy ta jest za krótka, nazwę ogólną. */
    if ($nazwa === '') {
        $nazwa = mb_substr((string) strstr($email, '@', true), 0, 60);
        if (mb_strlen($nazwa) < 2) {
            $nazwa = 'Obserwator';
        }
    }
    if (mb_strlen($nazwa) < 2 || mb_strlen($nazwa) > 60) {
        blad(422, 'zla_nazwa', 'Nazwa musi mieć od dwóch do sześćdziesięciu znaków.');
    }

    $znormalizowany = mb_strtolower($email);
    $stmt = $pdo->prepare('SELECT id FROM users WHERE email_normalized = ?');
    $stmt->execute([$znormalizowany]);
    $istnieje = (bool) $stmt->fetch();

    if (!$istnieje) {
        $id = uuid();
        $pdo->prepare(
            'INSERT INTO users (id, email, email_normalized, display_name, password_hash)
             VALUES (?, ?, ?, ?, ?)',
        )->execute([
            $id,
            $email,
            $znormalizowany,
            $nazwa,
            /*
             * Argon2id, a bez niego bcrypt (skrotHasla w db.php). Nigdy zwykły skrót:
             * sha256 i podobne są zaprojektowane, żeby liczyć się szybko, a przy hasłach
             * chodzi o dokładną odwrotność. Karta graficzna liczy miliardy skrótów sha256
             * na sekundę i tysiące skrótów argon2id, i na tym polega cała różnica.
             */
            skrotHasla($haslo),
        ]);
        zapiszZdarzenie($pdo, $id, 'rejestracja', $ip);

        /* Założenie konta jest przyjęciem regulaminu i zapoznaniem się z polityką,
         * o czym mówi zdanie pod przyciskiem. Zapisujemy to z numerem wersji, którą
         * widział użytkownik, żeby przy zmianie dokumentów było wiadomo, kto na co przystał. */
        $wersja = mb_substr((string) ($dane['documentsVersion'] ?? ''), 0, 20);
        if ($wersja !== '') {
            $zgoda = $pdo->prepare('INSERT INTO consents (user_id, document, version, ip_hash) VALUES (?, ?, ?, ?)');
            $zgoda->execute([$id, 'regulamin', $wersja, $ip]);
            $zgoda->execute([$id, 'prywatnosc', $wersja, $ip]);
        }
    } else {
        zapiszZdarzenie($pdo, null, 'rejestracja_zajety_adres', $ip);
    }

    /*
     * Odpowiedź jest taka sama niezależnie od tego, czy adres był wolny.
     *
     * Świadoma granica tej ochrony: aplikacja po rejestracji od razu loguje, więc kto
     * spróbuje założyć konto na cudzy adres, pozna po nieudanym logowaniu, że konto
     * już jest. Tak działa większość serwisów z natychmiastowym logowaniem. Pełna
     * ochrona wymagałaby potwierdzenia adresu przed pierwszym logowaniem. Do tego
     * czasu takie sprawdzanie spowalnia limit dziesięciu rejestracji na godzinę
     * z jednego adresu IP.
     */
    odpowiedz(201, ['ok' => true]);
}

/* ------------------------------------------------------------------------ logowanie */

if ($sciezka === '/logowanie' && $metoda === 'POST') {
    /* Trzydzieści nieudanych prób w kwadrans z jednego adresu, niezależnie od konta. */
    limitIp($pdo, $ip, ['logowanie_nieudane'], 30, 15);
    $dane = cialoZadania();
    $email = mb_strtolower(trim((string) ($dane['email'] ?? '')));
    $haslo = (string) ($dane['password'] ?? '');

    $stmt = $pdo->prepare(
        'SELECT id, password_hash, failed_attempts, locked_until
         FROM users WHERE email_normalized = ? AND deleted_at IS NULL',
    );
    $stmt->execute([$email]);
    $uzytkownik = $stmt->fetch();

    if ($uzytkownik && $uzytkownik['locked_until'] !== null
        && new DateTimeImmutable($uzytkownik['locked_until']) > new DateTimeImmutable()) {
        zapiszZdarzenie($pdo, $uzytkownik['id'], 'logowanie_zablokowane', $ip);
        blad(429, 'blokada', 'Zbyt wiele nieudanych prób. Spróbuj później.');
    }

    /*
     * Skrót liczymy także wtedy, gdy konta nie ma, na wartości zastępczej.
     * Bez tego odpowiedź przy nieistniejącym adresie wracałaby natychmiast, a przy
     * istniejącym po kilkuset milisekundach potrzebnych na argon2id. Różnica jest
     * mierzalna i wystarczyłaby do sprawdzenia, kto ma tu konto, bez znajomości hasła.
     */
    $skrot = $uzytkownik['password_hash'] ?? skrotZastepczy();
    $pasuje = password_verify($haslo, $skrot);

    if (!$uzytkownik || !$pasuje) {
        if ($uzytkownik) {
            $proby = (int) $uzytkownik['failed_attempts'] + 1;
            /* Blokada rośnie wykładniczo od piątej próby, najwyżej do godziny. */
            $blokada = $proby >= 5
                ? (new DateTimeImmutable())->modify('+' . min(3600, 2 ** ($proby - 4)) . ' seconds')
                : null;
            $pdo->prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?')
                ->execute([$proby, $blokada?->format('Y-m-d H:i:s'), $uzytkownik['id']]);
        }
        zapiszZdarzenie($pdo, $uzytkownik['id'] ?? null, 'logowanie_nieudane', $ip);
        blad(401, 'dane', 'Nieprawidłowy adres albo hasło.');
    }

    /* Skrót policzony starszymi parametrami przeliczamy przy okazji udanego logowania.
     * To jedyna chwila, w której znamy hasło jawnie i możemy to zrobić. */
    if (wymagaPrzeliczenia($skrot)) {
        $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
            ->execute([skrotHasla($haslo), $uzytkownik['id']]);
    }

    $pdo->prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?')
        ->execute([$uzytkownik['id']]);
    zalozSesje($pdo, $config, $uzytkownik['id']);
    zapiszZdarzenie($pdo, $uzytkownik['id'], 'logowanie', $ip);

    $stmt = $pdo->prepare('SELECT id, email, display_name, role, email_verified_at FROM users WHERE id = ?');
    $stmt->execute([$uzytkownik['id']]);
    /* Ta sama postać co w /ja. Wcześniej szła tu surowa kolumna display_name, a aplikacja
     * czyta displayName, więc po zalogowaniu zamiast nazwy pokazywała adres poczty. */
    odpowiedz(200, ['ok' => true, 'user' => postacUzytkownika($stmt->fetch())]);
}

/* ----------------------------------------------------------------------- wylogowanie */

if ($sciezka === '/wylogowanie' && $metoda === 'POST') {
    zakonczSesje($pdo);
    odpowiedz(204, []);
}

/* ------------------------------------------------------------------------------- ja */

if ($sciezka === '/ja' && $metoda === 'GET') {
    $uzytkownik = zalogowany($pdo);
    if ($uzytkownik === null) {
        odpowiedz(200, ['user' => null]);
    }
    odpowiedz(200, ['user' => postacUzytkownika($uzytkownik)]);
}

/* ---------------------------------------------------------------------- zmiana hasła */

if ($sciezka === '/haslo/zmiana' && $metoda === 'POST') {
    $uzytkownik = wymagajZalogowania($pdo);
    $dane = cialoZadania();
    $obecne = (string) ($dane['currentPassword'] ?? '');
    $nowe = (string) ($dane['nextPassword'] ?? '');

    /* Pięć nieudanych zmian na kwadrans. Przejęta sesja nie może służyć do zgadywania
     * obecnego hasła bez ograniczeń. */
    limitIp($pdo, $ip, ['zmiana_hasla_nieudana'], 5, 15);

    if (mb_strlen($nowe) < 12) {
        blad(422, 'slabe_haslo', 'Nowe hasło musi mieć co najmniej dwanaście znaków.');
    }

    $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = ?');
    $stmt->execute([$uzytkownik['id']]);
    if (!password_verify($obecne, (string) $stmt->fetchColumn())) {
        zapiszZdarzenie($pdo, $uzytkownik['id'], 'zmiana_hasla_nieudana', $ip);
        blad(401, 'dane', 'Obecne hasło jest nieprawidłowe.');
    }

    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([
        skrotHasla($nowe),
        $uzytkownik['id'],
    ]);

    /*
     * Zmiana hasła unieważnia wszystkie sesje poza bieżącą. Jeżeli ktoś zmienia hasło,
     * bo podejrzewa, że ktoś inny się do konta dostał, pozostawienie tamtej sesji czynnej
     * czyniłoby całą operację bezcelową.
     */
    $zeton = $_COOKIE[CIASTECZKO] ?? '';
    $pdo->prepare('UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND token_hash <> ?')
        ->execute([$uzytkownik['id'], hash('sha256', $zeton)]);

    zapiszZdarzenie($pdo, $uzytkownik['id'], 'zmiana_hasla', $ip);
    odpowiedz(200, ['ok' => true]);
}

/* ------------------------------------------------------------------ odzyskanie hasła */

if ($sciezka === '/haslo/reset' && $metoda === 'POST') {
    /* Pięć próśb na godzinę z jednego adresu. Bez limitu ten punkt służyłby do zasypywania
     * cudzej skrzynki wiadomościami z naszej domeny. */
    limitIp($pdo, $ip, ['reset_hasla_zamowiony', 'reset_hasla_nieznany'], 5, 60);
    $dane = cialoZadania();
    $email = mb_strtolower(trim((string) ($dane['email'] ?? '')));

    $stmt = $pdo->prepare('SELECT id, email FROM users WHERE email_normalized = ? AND deleted_at IS NULL');
    $stmt->execute([$email]);
    $konto = $stmt->fetch();

    if ($konto) {
        $zeton = bin2hex(random_bytes(32));
        /* Nowa prośba unieważnia poprzednie odnośniki tego konta. */
        $pdo->prepare("UPDATE tokens SET used_at = NOW() WHERE user_id = ? AND purpose = 'reset' AND used_at IS NULL")
            ->execute([$konto['id']]);
        $pdo->prepare(
            'INSERT INTO tokens (id, user_id, purpose, token_hash, expires_at)
             VALUES (?, ?, ?, ?, NOW() + INTERVAL 1 HOUR)',
        )->execute([uuid(), $konto['id'], 'reset', hash('sha256', $zeton)]);
        zapiszZdarzenie($pdo, (string) $konto['id'], 'reset_hasla_zamowiony', $ip);

        /* Sam żeton nie trafia do bazy jawnie i nie wraca w odpowiedzi: jedyną drogą
         * do niego jest ta wiadomość. Aplikacja używa adresów z krzyżykiem. */
        $odnosnik = $config['origin'] . '/#/konto?reset=' . $zeton;
        wyslijMail(
            $config,
            $konto['email'],
            'AstroZenit: ustawienie nowego hasła',
            "Cześć,\n\n"
            . "ktoś poprosił o nowe hasło do konta w AstroZenicie założonego na ten adres. "
            . "Jeśli to Ty, otwórz odnośnik i ustaw nowe hasło:\n\n"
            . $odnosnik . "\n\n"
            . "Odnośnik działa przez godzinę i tylko raz. Jeśli to nie Ty, zignoruj tę wiadomość, "
            . "hasło zostanie bez zmian.\n\n"
            . "AstroZenit\n" . $config['origin'] . "\n",
        );
    } else {
        zapiszZdarzenie($pdo, null, 'reset_hasla_nieznany', $ip);
    }

    /*
     * Odpowiedź jest taka sama niezależnie od tego, czy konto istnieje. Inaczej ten
     * punkt stałby się narzędziem do sprawdzania, kto ma konto w serwisie.
     */
    odpowiedz(200, ['ok' => true]);
}

/* --------------------------------------------------------- nowe hasło z odnośnika */

if ($sciezka === '/haslo/nowe' && $metoda === 'POST') {
    limitIp($pdo, $ip, ['reset_hasla_zly_zeton'], 10, 60);
    $dane = cialoZadania();
    $zeton = (string) ($dane['token'] ?? '');
    $nowe = (string) ($dane['password'] ?? '');

    if (mb_strlen($nowe) < 12) {
        blad(422, 'slabe_haslo', 'Hasło musi mieć co najmniej dwanaście znaków.');
    }

    /*
     * Zużycie żetonu jednym zapytaniem warunkowym, w transakcji z resztą.
     *
     * Odczyt, a potem osobny zapis zostawiałby szczelinę: dwa żądania z tym samym
     * odnośnikiem przeszłyby oba przez odczyt, zanim pierwsze oznaczy żeton jako użyty.
     * UPDATE z warunkiem used_at IS NULL wygrywa dokładnie jedno z nich, bo baza blokuje
     * wiersz na czas zapisu, a drugie widzi już zero zmienionych wierszy.
     */
    $skrotZetonu = hash('sha256', $zeton);
    $pdo->beginTransaction();
    $zuzycie = $pdo->prepare(
        "UPDATE tokens t JOIN users u ON u.id = t.user_id
         SET t.used_at = NOW()
         WHERE t.token_hash = ? AND t.purpose = 'reset' AND t.used_at IS NULL
           AND t.expires_at > NOW() AND u.deleted_at IS NULL",
    );
    $zuzycie->execute([$skrotZetonu]);
    if ($zuzycie->rowCount() !== 1) {
        $pdo->rollBack();
        zapiszZdarzenie($pdo, null, 'reset_hasla_zly_zeton', $ip);
        blad(400, 'zly_zeton', 'Odnośnik wygasł albo został już użyty. Poproś o nowy.');
    }
    $stmt = $pdo->prepare('SELECT user_id FROM tokens WHERE token_hash = ?');
    $stmt->execute([$skrotZetonu]);
    $userId = (string) $stmt->fetchColumn();

    $pdo->prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?')
        ->execute([skrotHasla($nowe), $userId]);
    /* Odzyskanie hasła wylogowuje wszędzie. Ktoś, kto znał stare hasło, traci dostęp. */
    $pdo->prepare('UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL')
        ->execute([$userId]);
    $pdo->commit();
    zapiszZdarzenie($pdo, $userId, 'reset_hasla', $ip);
    odpowiedz(200, ['ok' => true]);
}

/* -------------------------------------------------------------------------- ulubione */

if ($sciezka === '/ulubione' && $metoda === 'GET') {
    $uzytkownik = wymagajZalogowania($pdo);
    $stmt = $pdo->prepare(
        'SELECT object_ref AS ref, label, kind, note,
                UNIX_TIMESTAMP(observed_at) AS observedAt, UNIX_TIMESTAMP(created_at) AS createdAt
         FROM favourites WHERE user_id = ? ORDER BY created_at DESC LIMIT 500',
    );
    $stmt->execute([$uzytkownik['id']]);
    /* Aplikacja liczy czas w milisekundach od 1970, tak jak Date.now(). */
    $pozycje = array_map(static fn (array $w): array => [
        'ref' => $w['ref'],
        'label' => $w['label'],
        'kind' => $w['kind'],
        'note' => $w['note'],
        'observedAt' => $w['observedAt'] === null ? null : (int) $w['observedAt'] * 1000,
        'createdAt' => (int) $w['createdAt'] * 1000,
    ], $stmt->fetchAll());
    odpowiedz(200, ['items' => $pozycje]);
}

if (preg_match('#^/ulubione/(.+)$#', $sciezka, $dopasowanie) && $metoda === 'PUT') {
    $uzytkownik = wymagajZalogowania($pdo);
    $ref = urldecode($dopasowanie[1]);
    /* Ten sam wzorzec co w schemacie. Identyfikatory obiektów mają wielkie litery
     * i spacje, na przykład dso:M31 albo dso:NGC 7000. */
    if (!preg_match('/^[a-z]+:[A-Za-z0-9 _.+-]{1,56}$/', $ref)) {
        blad(422, 'zle_odwolanie', 'Odwołanie do obiektu ma niepoprawną postać.');
    }
    $dane = cialoZadania();
    $obserwacja = isset($dane['observedAt']) && is_numeric($dane['observedAt'])
        ? gmdate('Y-m-d H:i:s', intdiv((int) $dane['observedAt'], 1000))
        : null;

    /* Limit listy jak w aplikacji. Nowa pozycja ponad limit nie wchodzi, istniejąca
     * może się dalej zmieniać. */
    $liczba = $pdo->prepare('SELECT COUNT(*) FROM favourites WHERE user_id = ? AND object_ref <> ?');
    $liczba->execute([$uzytkownik['id'], $ref]);
    if ((int) $liczba->fetchColumn() >= 500) {
        blad(422, 'limit', 'Lista ma już pięćset pozycji.');
    }

    /*
     * PUT, a nie POST, i to jest wybór, nie przypadek. Dodanie obiektu do listy jest
     * bezpieczne przy powtórzeniu: dwa razy wysłane żądanie ma dać ten sam skutek co
     * jedno. Przy zawodnym połączeniu, a takie jest w terenie w nocy, ponowienie żądania
     * musi być bezpieczne, bo inaczej ta sama gwiazda ląduje na liście dwa razy.
     */
    $pdo->prepare(
        'INSERT INTO favourites (user_id, object_ref, label, kind, note, observed_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE label = VALUES(label), kind = VALUES(kind),
                                 note = VALUES(note), observed_at = VALUES(observed_at)',
    )->execute([
        $uzytkownik['id'],
        $ref,
        mb_substr((string) ($dane['label'] ?? $ref), 0, 120),
        mb_substr((string) ($dane['kind'] ?? 'inne'), 0, 16),
        isset($dane['note']) ? mb_substr((string) $dane['note'], 0, 500) : null,
        $obserwacja,
    ]);
    odpowiedz(200, ['ok' => true]);
}

if (preg_match('#^/ulubione/(.+)$#', $sciezka, $dopasowanie) && $metoda === 'DELETE') {
    $uzytkownik = wymagajZalogowania($pdo);
    $pdo->prepare('DELETE FROM favourites WHERE user_id = ? AND object_ref = ?')
        ->execute([$uzytkownik['id'], urldecode($dopasowanie[1])]);
    odpowiedz(204, []);
}

/* ----------------------------------------------------------------------------- zgody */

if ($sciezka === '/zgody' && $metoda === 'POST') {
    $uzytkownik = wymagajZalogowania($pdo);
    $dane = cialoZadania();
    $dokument = (string) ($dane['document'] ?? '');
    if (!in_array($dokument, ['regulamin', 'prywatnosc'], true)) {
        blad(422, 'zly_dokument', 'Nieznany dokument.');
    }
    /* Czas i adres wstawia serwer, nie przyjmujemy ich od klienta: byłby to dowód
     * napisany przez stronę, której ten dowód dotyczy. */
    $pdo->prepare('INSERT INTO consents (user_id, document, version, ip_hash) VALUES (?, ?, ?, ?)')
        ->execute([$uzytkownik['id'], $dokument, mb_substr((string) ($dane['version'] ?? '1.0'), 0, 20), $ip]);
    odpowiedz(201, ['ok' => true]);
}

/* ------------------------------------------------------------------- usunięcie konta */

if ($sciezka === '/konto' && $metoda === 'DELETE') {
    $uzytkownik = wymagajZalogowania($pdo);
    $dane = cialoZadania();

    /* Hasło mimo trwającej sesji. Operacja jest nieodwracalna, a przejęta sesja
     * nie może wystarczyć do skasowania cudzych danych. */
    $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = ?');
    $stmt->execute([$uzytkownik['id']]);
    if (!password_verify((string) ($dane['password'] ?? ''), (string) $stmt->fetchColumn())) {
        blad(401, 'dane', 'Nieprawidłowe hasło.');
    }

    /* Zgody odcinamy od osoby zamiast kasować: dowód przyjęcia regulaminu jest potrzebny
     * także po odejściu użytkownika, a odcięty nikogo już nie wskazuje. Reszta znika
     * kaskadą zapisaną w schemacie. */
    $pdo->prepare('UPDATE consents SET user_id = NULL, ip_hash = NULL WHERE user_id = ?')
        ->execute([$uzytkownik['id']]);
    $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$uzytkownik['id']]);
    zakonczSesje($pdo);
    odpowiedz(204, []);
}

blad(404, 'nieznana_sciezka', 'Nie ma takiego punktu końcowego.');
