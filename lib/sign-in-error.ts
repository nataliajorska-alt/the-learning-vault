/** Co poszło nie tak przy logowaniu i co z tym zrobić. */

const TEXT: Record<string, string> = {
  "auth/popup-closed-by-user": "Okno Google zamknęło się przed zalogowaniem. Spróbuj jeszcze raz.",
  "auth/cancelled-popup-request":
    "Okno Google zamknęło się przed zalogowaniem. Spróbuj jeszcze raz.",
  "auth/popup-blocked":
    "Przeglądarka zablokowała okno Google. Zezwól tej stronie na wyskakujące okna i spróbuj ponownie.",
  "auth/network-request-failed":
    "Nie ma połączenia z internetem. Sprawdź sieć i spróbuj ponownie.",
  "auth/unauthorized-domain":
    "Ten adres nie jest dopisany w Firebase. Dodaj go w Authentication, Settings, Authorized domains.",
  "auth/user-disabled": "To konto jest zablokowane w Firebase.",
};

export interface SignInError {
  text: string;
  /** do zgłoszenia, gdy podpowiedź nie wystarczy */
  code: string | null;
}

export function signInError(e: unknown): SignInError {
  const code =
    typeof e === "object" && e && "code" in e && typeof e.code === "string" ? e.code : null;
  const known = code ? TEXT[code] : undefined;
  return known
    ? { text: known, code: null }
    : { text: "Logowanie się nie udało. Spróbuj ponownie za chwilę.", code };
}
