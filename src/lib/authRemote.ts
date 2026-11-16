/*
 * Uwierzytelnianie po stronie serwera.
 *
 * Gotowa implementacja interfejsu AuthProvider, czekająca na adres zaplecza. Kontrakt,
 * który po drugiej stronie trzeba spełnić, jest opisany w server/api.md, a schemat bazy
 * w server/schema.sql.
 *
 * Włączenie sprowadza się do zmiany jednej linii na końcu src/lib/auth.ts:
 *
 *   export const authProvider: AuthProvider = new RemoteAuthProvider('https://api.twoja.pl');
 *
 * Dwie decyzje w tym pliku wymagają uzasadnienia, bo można je łatwo cofnąć przez nieuwagę.
 *
 * Pierwsza: sesja jedzie w ciasteczku, a nie w nagłówku, i klient nigdy nie widzi tokenu.
 * Token trzymany w pamięci przeglądarki jest odczytywalny przez każdy skrypt na stronie,
 * więc pojedynczy błąd prowadzący do wstrzyknięcia kodu oznacza przejęcie wszystkich sesji.
 * Ciasteczko z atrybutem HttpOnly jest dla skryptów niewidoczne. Dlatego każde zapytanie
 * idzie z credentials równym include, a w kodzie nie ma ani jednego miejsca, w którym
 * token byłby zapisywany albo odczytywany.
 *
 * Druga: przy błędzie sieci nie ma cichego przejścia na sprawdzanie lokalne. Zapasowe
 * logowanie w przeglądarce byłoby furtką omijającą całe zaplecze, wystarczyłoby odciąć
 * połączenie z serwerem. Lepiej powiedzieć, że logowanie jest chwilowo niedostępne.
 */

import { LEGAL } from '@/config/legal';

/* Same typy. auth.ts tworzy instancję tej klasy przy wczytaniu modułu, więc import
 * wartości stąd do auth.ts zrobiłby krąg, w którym klasa bywa jeszcze niezdefiniowana.
 * Siłę hasła sprawdza useAuth i formularz nowego hasła, zanim zawołają ten plik. */
import type { AuthProvider, LoginResult, Role, Session } from './auth';

interface ServerUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  emailVerified: boolean;
}

interface ServerError {
  error: string;
  message?: string;
}

/** Role z serwera przepuszczamy przez własną listę, żeby nie ufać cudzemu polu tekstowemu. */
function toRole(value: string): Role {
  return value === 'admin' || value === 'czytelnik' ? value : 'czytelnik';
}

/* Konto rozpoznajemy po adresie poczty, bo nazwa wyświetlana może się powtarzać. Lista
 * ulubionych w pamięci podręcznej przeglądarki też jest kluczowana tym adresem. */
function sesjaZ(user: ServerUser): Session {
  return {
    login: user.email,
    displayName: user.displayName || undefined,
    role: toRole(user.role),
    since: Date.now(),
  };
}

/** Pozycja listy w postaci z server/api.md. Czasy w milisekundach, jak w aplikacji. */
export interface ServerFavourite {
  ref: string;
  label: string;
  kind: string;
  note: string | null;
  observedAt: number | null;
  createdAt?: number;
}

export class RemoteAuthProvider implements AuthProvider {
  readonly id = 'remote';
  readonly local = false;

  constructor(private readonly baseUrl: string) {}

  private async call<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<{ ok: true; data: T } | { ok: false; status: number; body: ServerError }> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      /* Bez tego przeglądarka nie wyśle ciasteczka sesji na inną domenę. */
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });

    if (response.status === 204) return { ok: true, data: undefined as T };

    const body = (await response.json().catch(() => ({}))) as T & ServerError;
    if (!response.ok) {
      return { ok: false, status: response.status, body: body as ServerError };
    }
    return { ok: true, data: body as T };
  }

  async login(loginName: string, password: string): Promise<LoginResult> {
    try {
      const result = await this.call<{ user: ServerUser }>('/api/logowanie', {
        method: 'POST',
        body: JSON.stringify({ email: loginName.trim(), password }),
      });

      if (!result.ok) {
        if (result.body.error === 'blokada') {
          return { ok: false, reason: 'blokada' };
        }
        return { ok: false, reason: 'dane' };
      }

      return { ok: true, session: sesjaZ(result.data.user) };
    } catch {
      /* Brak połączenia nie może otwierać drogi na skróty. */
      return { ok: false, reason: 'dane' };
    }
  }

  async changePassword(
    currentPassword: string,
    nextPassword: string,
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    try {
      const result = await this.call('/api/haslo/zmiana', {
        method: 'POST',
        /* Nazwa pola z server/api.md. Wcześniej szło tu „password”, serwer widział puste
         * nowe hasło i każda zmiana kończyła się komunikatem o za krótkim haśle. */
        body: JSON.stringify({ currentPassword, nextPassword }),
      });
      if (result.ok) return { ok: true };
      return {
        ok: false,
        reason: result.body.message ?? 'Nie udało się zmienić hasła.',
      };
    } catch {
      return { ok: false, reason: 'Brak połączenia z serwerem.' };
    }
  }

  /** Usunięcie konta według server/api.md: DELETE /api/konto z hasłem w treści. */
  async deleteAccount(password: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    try {
      const result = await this.call('/api/konto', {
        method: 'DELETE',
        body: JSON.stringify({ password }),
      });
      if (result.ok) return { ok: true };
      return { ok: false, reason: result.body.message ?? 'Nie udało się usunąć konta.' };
    } catch {
      return { ok: false, reason: 'Brak połączenia z serwerem.' };
    }
  }

  /*
   * Rejestracja nowego konta, a po niej od razu logowanie.
   *
   * Serwer nie wysyła wiadomości z potwierdzeniem adresu, a konto niepotwierdzone może
   * się logować (server/api.md), więc nie ma powodu kazać czekać. Serwer odpowiada tak
   * samo, gdy adres jest zajęty, żeby nie zdradzać, kto ma konto. Wtedy logowanie nowym
   * hasłem się nie uda i mówimy o tym bez wskazywania przyczyny.
   */
  async register(
    email: string,
    password: string,
    displayName: string,
  ): Promise<{ ok: true; session?: Session } | { ok: false; reason: string }> {
    try {
      const result = await this.call('/api/rejestracja', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          documentsVersion: LEGAL.version,
        }),
      });
      if (!result.ok) {
        return { ok: false, reason: result.body.message ?? 'Nie udało się założyć konta.' };
      }
      const zalogowanie = await this.login(email, password);
      if (zalogowanie.ok) return { ok: true, session: zalogowanie.session };
      return {
        ok: false,
        reason:
          'Nie udało się zalogować na nowe konto. Jeśli ten adres ma już konto, zaloguj się albo ustaw nowe hasło.',
      };
    } catch {
      return { ok: false, reason: 'Brak połączenia z serwerem.' };
    }
  }

  /** Prośba o odzyskanie hasła. Odpowiedź jest zawsze taka sama, żeby nie zdradzać, kto ma konto. */
  async requestReset(email: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    try {
      const result = await this.call('/api/haslo/reset', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      if (result.ok) return { ok: true };
      return { ok: false, reason: result.body.message ?? 'Nie udało się wysłać odnośnika.' };
    } catch {
      return { ok: false, reason: 'Brak połączenia z serwerem.' };
    }
  }

  /** Nowe hasło z odnośnika wysłanego pocztą. */
  async confirmReset(
    token: string,
    password: string,
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    try {
      const result = await this.call('/api/haslo/nowe', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      if (result.ok) return { ok: true };
      return { ok: false, reason: result.body.message ?? 'Nie udało się ustawić hasła.' };
    } catch {
      return { ok: false, reason: 'Brak połączenia z serwerem.' };
    }
  }

  /* ------------------------------------------------------------------ ulubione */

  async listFavourites(): Promise<ServerFavourite[] | null> {
    try {
      const result = await this.call<{ items: ServerFavourite[] }>('/api/ulubione');
      return result.ok ? result.data.items : null;
    } catch {
      return null;
    }
  }

  async putFavourite(item: ServerFavourite): Promise<boolean> {
    try {
      const result = await this.call(`/api/ulubione/${encodeURIComponent(item.ref)}`, {
        method: 'PUT',
        body: JSON.stringify(item),
      });
      return result.ok;
    } catch {
      return false;
    }
  }

  async deleteFavourite(ref: string): Promise<boolean> {
    try {
      const result = await this.call(`/api/ulubione/${encodeURIComponent(ref)}`, {
        method: 'DELETE',
      });
      return result.ok;
    } catch {
      return false;
    }
  }

  /** Odtworzenie sesji po odświeżeniu strony. Ciasteczko jedzie samo. */
  async currentSession(): Promise<Session | null> {
    try {
      const result = await this.call<{ user: ServerUser | null }>('/api/ja');
      if (!result.ok || !result.data.user) return null;
      return sesjaZ(result.data.user);
    } catch {
      return null;
    }
  }

  async logout(): Promise<void> {
    await this.call('/api/wylogowanie', { method: 'POST' }).catch(() => undefined);
  }
}
