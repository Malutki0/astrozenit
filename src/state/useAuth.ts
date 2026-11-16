import { create } from 'zustand';

import { authProvider, passwordProblems, readSession, writeSession, type Session } from '@/lib/auth';

interface AuthState {
  session: Session | null;
  /** Trwa sprawdzanie hasła. Wyprowadzenie skrótu zajmuje ułamek sekundy. */
  busy: boolean;
  error: string | null;
  login: (loginName: string, password: string) => Promise<boolean>;
  register: (loginName: string, password: string, displayName: string) => Promise<boolean>;
  logout: () => void;
  /** Usuwa konto i wylogowuje. Zwraca powód porażki albo null przy powodzeniu. */
  deleteAccount: (password: string) => Promise<string | null>;
  clearError: () => void;
}

/*
 * Stan zalogowania.
 *
 * Sesja jest odczytywana z pamięci karty przy starcie, więc odświeżenie strony
 * nie wylogowuje, ale zamknięcie karty już tak. Przy panelu redakcyjnym to
 * właściwe zachowanie, zwłaszcza na wspólnym komputerze.
 */
export const useAuthStore = create<AuthState>((set) => ({
  session: readSession(),
  busy: false,
  error: null,

  login: async (loginName, password) => {
    set({ busy: true, error: null });
    const result = await authProvider.login(loginName, password);
    if (result.ok) {
      writeSession(result.session);
      set({ session: result.session, busy: false, error: null });
      return true;
    }
    set({
      busy: false,
      error:
        result.reason === 'blokada'
          ? `Zbyt wiele nieudanych prób. Spróbuj ponownie za ${result.waitSeconds} sekund.`
          : 'Nieprawidłowa nazwa użytkownika albo hasło.',
    });
    return false;
  },

  /*
   * Założenie konta.
   *
   * Implementacja lokalna od razu loguje, bo nie ma jak wysłać wiadomości potwierdzającej.
   * Zdalna zwróci powodzenie bez sesji, bo konto czeka na potwierdzenie adresu. Oba
   * przypadki obsługujemy tu, żeby po podpięciu serwera nie trzeba było ruszać interfejsu.
   */
  register: async (loginName, password, displayName) => {
    /* Te same reguły co w podpowiedzi pod polem, dla obu dostawców. Serwer sprawdza
     * tylko długość, więc bez tego przepuściłby hasło, które formularz odradza. */
    const problem = passwordProblems(password);
    if (problem) {
      set({ error: problem });
      return false;
    }
    set({ busy: true, error: null });
    const result = await authProvider.register(loginName, password, displayName);
    if (!result.ok) {
      set({ busy: false, error: result.reason });
      return false;
    }
    if (result.session) {
      writeSession(result.session);
      set({ session: result.session, busy: false, error: null });
    } else {
      set({ busy: false, error: null });
    }
    return true;
  },

  logout: () => {
    writeSession(null);
    set({ session: null, error: null });
    /* Przy kontach na serwerze sesja żyje w ciasteczku, więc trzeba ją unieważnić
     * także tam. Samo wyczyszczenie karty zostawiłoby ją czynną na trzydzieści dni. */
    void authProvider.logout?.();
  },

  deleteAccount: async (password) => {
    if (!authProvider.deleteAccount) return 'Usuwanie konta nie jest tu dostępne.';
    set({ busy: true });
    const result = await authProvider.deleteAccount(password);
    if (!result.ok) {
      set({ busy: false });
      return result.reason;
    }
    writeSession(null);
    set({ session: null, busy: false, error: null });
    return null;
  },

  clearError: () => set({ error: null }),
}));

/*
 * Odtworzenie sesji z serwera po otwarciu strony.
 *
 * Ciasteczko sesji żyje trzydzieści dni, a zapis w karcie znika z jej zamknięciem.
 * Bez tego zapytania ktoś zalogowany wczoraj widziałby formularz logowania, choć serwer
 * wciąż go zna, a ktoś, komu sesja wygasła, widziałby się jako zalogowany do pierwszego
 * odrzuconego zapytania.
 */
if (authProvider.currentSession) {
  void authProvider.currentSession().then((session) => {
    const obecna = useAuthStore.getState().session;
    if (session) {
      writeSession(session);
      useAuthStore.setState({ session: obecna ? { ...session, since: obecna.since } : session });
    } else if (obecna) {
      writeSession(null);
      useAuthStore.setState({ session: null });
    }
  });
}

export const useSession = () => useAuthStore((s) => s.session);
export const useIsAdmin = () => useAuthStore((s) => s.session?.role === 'admin');
