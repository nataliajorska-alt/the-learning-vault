"use client";

import { useLibraryStatus } from "@/lib/firestore-data";

/** Gdy danych nie da się wczytać, ekran ma to powiedzieć, zamiast w nieskończoność
 *  pokazywać szkielet. */
export function LibraryNotice() {
  const { failed, offlineEmpty, retry } = useLibraryStatus();
  if (!failed && !offlineEmpty) return null;

  return (
    <div className="library-notice" role="alert">
      <p>
        <b>
          {failed ? "Nie udało się wczytać biblioteki." : "Nie ma internetu ani kopii na tym urządzeniu."}
        </b>{" "}
        {failed
          ? "Dane są bezpieczne na serwerze. Zwykle pomaga ponowna próba albo zalogowanie się od nowa."
          : "Połącz się raz z siecią, a kolejne wizyty zadziałają też bez niej."}
      </p>
      <button type="button" className="btn-ghost" onClick={retry}>
        Spróbuj ponownie
      </button>
    </div>
  );
}
