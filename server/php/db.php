<?php
/*
 * Połączenie z bazą i wspólne pomocnicze.
 */

declare(strict_types=1);

function polacz(array $config): PDO
{
    $dsn = sprintf(
        'mysql:host=%s;dbname=%s;charset=utf8mb4',
        $config['db']['host'],
        $config['db']['name'],
    );

    $pdo = new PDO($dsn, $config['db']['user'], $config['db']['pass'], [
        /* Wyjątek zamiast cichego false przy błędzie. Bez tego zapytanie, które się nie
         * powiodło, zwraca po prostu nieprawdę, a kod leci dalej z pustymi danymi. */
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        /*
         * Prawdziwe zapytania przygotowane, nie udawane po stronie sterownika.
         * Przy udawanych sterownik sam skleja zapytanie z parametrami, więc cała ochrona
         * przed wstrzyknięciem zależy od poprawności jego cudzysłowów. Przy prawdziwych
         * dane nigdy nie stają się częścią zapytania i wstrzyknięcie jest niemożliwe.
         */
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    /* Wszystkie czasy w UTC. Bez tego serwer i baza mogą mieć różne strefy i wygaśnięcie
     * sesji wypada wtedy o dwie godziny wcześniej albo później, zależnie od pory roku. */
    $pdo->exec("SET time_zone = '+00:00'");

    return $pdo;
}

/** Identyfikator w postaci UUID, generowany w PHP, a nie w bazie. */
function uuid(): string
{
    $bajty = random_bytes(16);
    $bajty[6] = chr((ord($bajty[6]) & 0x0f) | 0x40);
    $bajty[8] = chr((ord($bajty[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bajty), 4));
}

/** Skrót adresu IP z solą. Do rozpoznania serii prób z jednego miejsca skrót wystarcza. */
function skrotIp(string $ip, string $sol): string
{
    return hash('sha256', $sol . $ip);
}

function odpowiedz(int $kod, array $dane): never
{
    http_response_code($kod);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($dane, JSON_UNESCAPED_UNICODE);
    exit;
}

function blad(int $kod, string $rodzaj, string $wiadomosc): never
{
    odpowiedz($kod, ['error' => $rodzaj, 'message' => $wiadomosc]);
}

/** Treść żądania w postaci tablicy. Puste albo niepoprawne kończy się błędem 400. */
function cialoZadania(): array
{
    $surowe = file_get_contents('php://input') ?: '';
    $dane = json_decode($surowe, true);
    if (!is_array($dane)) {
        blad(400, 'zle_dane', 'Treść żądania nie jest poprawnym JSON-em.');
    }
    return $dane;
}

/* --------------------------------------------------------------------- skróty haseł */

/*
 * Argon2id, a gdy PHP na serwerze jest zbudowane bez niego, bcrypt z kosztem 12.
 *
 * Hostingi współdzielone nie zawsze mają Argon2 w PHP, a stała PASSWORD_ARGON2ID
 * jest wtedy niezdefiniowana i każda rejestracja kończyłaby się błędem 500. Oba
 * zapisy niosą algorytm w sobie, więc password_verify sprawdzi każdy z nich,
 * a password_needs_rehash przeliczy bcrypt na Argon2id, gdy ten się pojawi.
 */
const SKROT_ZASTEPCZY_ARGON = '$argon2id$v=19$m=65536,t=3,p=1$MHZSVVEwVW53ZWcvbTZTUw$odrkS18uwecvpBgx/ETvd10czU6XYextFexcysoDULU';
const SKROT_ZASTEPCZY_BCRYPT = '$2y$12$Uqx3Bvof0VC.7jq6CAHRfuLSwsyULl0E7hBIoIGzcIGzqNmosQjie';

function algorytmHasla(): array
{
    if (defined('PASSWORD_ARGON2ID')) {
        /* Jeden wątek, bo PHP zbudowane z Argon2 z biblioteki libsodium przyjmuje tylko
         * taką wartość, a przy innej rzuca wyjątkiem. */
        return [PASSWORD_ARGON2ID, ['memory_cost' => 65536, 'time_cost' => 3, 'threads' => 1]];
    }
    return [PASSWORD_BCRYPT, ['cost' => 12]];
}

function skrotHasla(string $haslo): string
{
    [$algorytm, $opcje] = algorytmHasla();
    return password_hash($haslo, $algorytm, $opcje);
}

function wymagaPrzeliczenia(string $skrot): bool
{
    [$algorytm, $opcje] = algorytmHasla();
    return password_needs_rehash($skrot, $algorytm, $opcje);
}

/* Skrót wartości zastępczej tym samym algorytmem, którym liczymy prawdziwe. Sprawdzenie
 * hasła przy nieistniejącym koncie trwa wtedy tyle samo co przy istniejącym. */
function skrotZastepczy(): string
{
    return defined('PASSWORD_ARGON2ID') ? SKROT_ZASTEPCZY_ARGON : SKROT_ZASTEPCZY_BCRYPT;
}

/* ------------------------------------------------------------ limit prób z jednego IP */

/*
 * Licznik na adres sieciowy, obok licznika na konto.
 *
 * Sama blokada konta nie zatrzymuje sprawdzania jednego popularnego hasła na tysiącu
 * kont, bo każde konto dostaje wtedy tylko jedną próbę. Liczymy więc zapisane zdarzenia
 * z tego samego skrótu adresu w oknie czasu. Indeks auth_events_ip_idx obejmuje
 * dokładnie to zapytanie.
 */
function limitIp(PDO $pdo, string $ip, array $rodzaje, int $limit, int $minuty): void
{
    $miejsca = implode(',', array_fill(0, count($rodzaje), '?'));
    $stmt = $pdo->prepare(
        "SELECT COUNT(*) FROM auth_events
         WHERE ip_hash = ? AND kind IN ($miejsca) AND created_at > NOW() - INTERVAL $minuty MINUTE",
    );
    $stmt->execute([$ip, ...$rodzaje]);
    if ((int) $stmt->fetchColumn() >= $limit) {
        blad(429, 'blokada', 'Zbyt wiele prób z tego adresu. Spróbuj za kilkanaście minut.');
    }
}

/* -------------------------------------------------------------------------- poczta */

/*
 * Wysyłka przez funkcję mail, czyli przez serwer pocztowy hostingu.
 *
 * Nadawca należy do domeny serwisu, a domena ma ustawione SPF, DKIM i DMARC na ten sam
 * serwer, więc wiadomość wychodzi podpisana i nie powinna trafiać do spamu. Adres
 * odbiorcy pochodzi zawsze z bazy, gdzie trafił po sprawdzeniu filter_var, nigdy wprost
 * z żądania, więc nie da się nim dokleić własnych nagłówków.
 */
function wyslijMail(array $config, string $do, string $temat, string $tresc): bool
{
    $od = $config['mail_from'];
    $naglowki = implode("\r\n", [
        'From: AstroZenit <' . $od . '>',
        'Reply-To: ' . $od,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ]);
    $tematZakodowany = '=?UTF-8?B?' . base64_encode($temat) . '?=';
    return mail($do, $tematZakodowany, $tresc, $naglowki, '-f' . $od);
}

/* ----------------------------------------------------------------------- sprzątanie */

/* To samo, co robi sprzatanie.php z crona. Wołane z części żądań, żeby obietnica
 * z polityki prywatności nie zależała od tego, czy ktoś ustawi zadanie w panelu. */
function sprzatnij(PDO $pdo): void
{
    $pdo->exec('DELETE FROM auth_events WHERE created_at < NOW() - INTERVAL 90 DAY');
    $pdo->exec('DELETE FROM sessions WHERE expires_at < NOW() - INTERVAL 7 DAY');
    $pdo->exec('DELETE FROM tokens WHERE expires_at < NOW() - INTERVAL 7 DAY');
}
