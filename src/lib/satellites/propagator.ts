/*
 * Leniwe wczytanie modelu SGP4.
 *
 * Biblioteka satellite.js służy wyłącznie satelitom, a te pojawiają się dopiero po
 * włączeniu warstwy albo wejściu do sekcji. Wcześniej trafiała do pakietu startowego
 * i przeglądarka pobierała ją przy każdym wejściu na mapę. Teraz moduł przychodzi
 * razem z danymi orbitalnymi: magazyn satelitów czeka na oba, zanim poda listę dalej.
 *
 * Dopóki modułu nie ma, nie ma też satelitów do policzenia, więc miejsca, które
 * z niego korzystają, po prostu pomijają ten krok.
 */

type Propagate = typeof import('./propagate');

let loaded: Propagate | null = null;
let loading: Promise<Propagate> | null = null;

export function loadPropagator(): Promise<Propagate> {
  if (loaded) return Promise.resolve(loaded);
  loading ??= import('./propagate').then((m) => (loaded = m));
  return loading;
}

/** Wczytany moduł albo null, jeśli jeszcze nie dotarł. */
export function propagator(): Propagate | null {
  return loaded;
}
