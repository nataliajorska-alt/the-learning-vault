/** Powody, dla których AI nie odpowiedziało. Wspólne dla serwera i przeglądarki. */
export type AiErrorCode =
  /** brak klucza albo klucz odrzucony */
  | "config"
  /** skończyły się środki na koncie Anthropic */
  | "credits"
  | "limit"
  | "timeout"
  /** odpowiedź nie zmieściła się w limicie długości */
  | "too_long"
  /** filtr bezpieczeństwa modelu zatrzymał odpowiedź */
  | "refused"
  | "unavailable";

/** Ile znaków notatek przyjmuje generator: z większej porcji i tak nie powstanie
 *  jeden temat, a model może nie zdążyć w dwie minuty, które ma na odpowiedź. */
export const MAX_NOTES = 40_000;
export const MIN_NOTES = 60;
