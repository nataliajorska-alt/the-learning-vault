import { flushSync } from "react-dom";

interface ViewTransition {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition(): void;
}
type Turnable = Document & {
  startViewTransition?: (update: () => void) => ViewTransition;
};

/** Czy da się przewrócić kartkę: otwarta rozkładówka, widoczna od góry, i nikt nie
 *  prosił o mniej ruchu. Szerokość jest ta sama, od której sesja ma dwie strony. */
function canTurn(doc: Turnable): boolean {
  return (
    Boolean(doc.startViewTransition) &&
    doc.visibilityState === "visible" &&
    window.matchMedia("(min-width: 900px) and (prefers-reduced-motion: no-preference)").matches &&
    window.scrollY < 80 &&
    doc.querySelector(".ses-spread:not(.is-single)") !== null
  );
}

/** Treść wchodzi właśnie razem z kartką, więc nie potrzebuje własnego wejścia. */
export const isTurning = (): boolean =>
  typeof document !== "undefined" && document.documentElement.classList.contains("is-turning");

/** Zmienia stronę sesji ruchem przewracanej kartki. Bez wsparcia przeglądarki,
 *  na telefonie i przy wyłączonych animacjach strona zmienia się od razu. */
export function turnPage(update: () => void): void {
  const doc = document as Turnable;
  if (!canTurn(doc)) {
    update();
    return;
  }
  const root = doc.documentElement;
  root.classList.add("is-turning");
  const turn = doc.startViewTransition!(() => flushSync(update));

  // Kto już odpowiada, ten nie czeka na papier.
  const skip = () => turn.skipTransition();
  window.addEventListener("keydown", skip, { capture: true, once: true });
  window.addEventListener("pointerdown", skip, { capture: true, once: true });
  turn.ready.catch(() => {});
  turn.finished
    .catch(() => {})
    .finally(() => {
      window.removeEventListener("keydown", skip, { capture: true });
      window.removeEventListener("pointerdown", skip, { capture: true });
      root.classList.remove("is-turning");
    });
}
