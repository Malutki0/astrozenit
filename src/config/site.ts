/*
 * Dane serwisu pokazywane w sekcji "O projekcie".
 *
 * Wydzielone do osobnego pliku, bo to jedyne miejsce w aplikacji z treścią, której
 * nie da się wyliczyć ani sprawdzić: adresy kontaktowe i odnośniki. Pola zostawione
 * puste po prostu się nie pokażą, więc nic nie jest zmyślone.
 */

export interface ContactChannel {
  label: string;
  /** Treść widoczna dla czytelnika. */
  value: string;
  /**
   * Adres odnośnika. Dozwolone są wyłącznie schematy http, https i mailto.
   * Wartość pusta oznacza kanał do odczytania, ale bez odnośnika.
   */
  href?: string;
}

export interface SiteInfo {
  contact: ContactChannel[];
  /** Odnośniki do innych rzeczy autorów. */
  links: ContactChannel[];
  /** Adres poczty w domenie serwisu. */
  domainEmail: string;
}

/*
 * Adres poczty w domenie serwisu. Rekordy poczty dla astrozenit.pl są ustawione,
 * ale samą skrzynkę trzeba założyć w panelu hostingu (DirectAdmin, E-mail Accounts).
 * Dopóki jej nie ma, wiadomości na ten adres wracają do nadawcy.
 */
const POCZTA = 'kontakt@astrozenit.pl';

export const SITE: SiteInfo = {
  domainEmail: POCZTA,
  contact: [{ label: 'Poczta', value: POCZTA, href: `mailto:${POCZTA}` }],
  links: [
    {
      label: 'Inne projekty',
      value: 'piotrbanach.site',
      href: 'https://piotrbanach.site/',
    },
  ],
};

/*
 * Odnośnik do zgłoszenia błędu: wiadomość z gotowym tematem i trzema pytaniami.
 * Pytania są te same, które i tak padłyby w odpowiedzi na zgłoszenie bez szczegółów,
 * a adres strony mówi, w której sekcji coś poszło nie tak. Nic więcej się nie dokleja,
 * więc w treści nie ma żadnych danych, których piszący sam nie zobaczy przed wysłaniem.
 */
export function bugReportHref(): string {
  const temat = 'AstroZenit: zgłoszenie błędu';
  const tresc = [
    'Co się stało?',
    '',
    '',
    'Co powinno się stać?',
    '',
    '',
    'Telefon albo komputer i przeglądarka:',
    '',
    '',
    `Strona: ${window.location.href}`,
  ].join('\n');
  return `mailto:${POCZTA}?subject=${encodeURIComponent(temat)}&body=${encodeURIComponent(tresc)}`;
}

/** Odnośnik przepuszczamy tylko wtedy, gdy ma bezpieczny schemat. */
export function safeHref(href: string | undefined): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, window.location.origin);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? href : null;
  } catch {
    return null;
  }
}
