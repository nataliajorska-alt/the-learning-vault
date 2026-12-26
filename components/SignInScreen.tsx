"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { signInError, type SignInError } from "@/lib/sign-in-error";
import { VaultMark } from "./ui/VaultMark";

/** Próbka tego, jak działa cała aplikacja: najpierw pytanie, potem odpowiedź. */
const PAINTINGS = [
  {
    src: "/art/friedrich-wedrowiec.jpg",
    alt: "Mężczyzna w ciemnym płaszczu stoi tyłem na skale, przed nim góry w morzu mgły.",
    answer: "Caspar David Friedrich, „Wędrowiec nad morzem mgły”, około 1818",
  },
  {
    src: "/art/vermeer-mleczarka.jpg",
    alt: "Kobieta w żółtym staniku i niebieskim fartuchu nalewa mleko przy oknie.",
    answer: "Johannes Vermeer, „Mleczarka”, około 1658",
  },
  {
    src: "/art/van-gogh-gwiezdzista-noc.jpg",
    alt: "Nocne niebo pełne wirujących gwiazd nad wioską, z przodu ciemny cyprys.",
    answer: "Vincent van Gogh, „Gwiaździsta noc”, 1889",
  },
];

export function SignInScreen() {
  const { signIn } = useAuth();
  const [error, setError] = useState<SignInError | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (e) {
      console.warn("Logowanie się nie udało", e);
      setError(signInError(e));
      setBusy(false);
    }
  }

  return (
    <main className="gate">
      <div className="gate-main">
        <VaultMark className="gate-sign" />
        <h1>The Learning Vault</h1>
        <p>
          Prywatna biblioteka na krótką sesję dziennie. Podsuwa powtórkę, zanim zapomnisz,
          i uczy opowiadać o tym, co już wiesz.
        </p>
        <button type="button" className="btn-primary" onClick={start} disabled={busy}>
          {busy ? "Czekam na Google…" : "Zaloguj się przez Google"}
        </button>
        <div role="alert">
          {error && (
            <p className="alert">
              <span>
                {error.text}
                {error.code && <> Kod błędu: {error.code}.</>}
              </span>
            </p>
          )}
        </div>
        <p className="meta">Twoje tematy i wyniki widzi tylko twoje konto.</p>
      </div>
      <Sample />
    </main>
  );
}

function Sample() {
  const [painting, setPainting] = useState<(typeof PAINTINGS)[number] | null>(null);
  const [shown, setShown] = useState(false);
  // Losowanie po stronie przeglądarki, żeby pierwszy obraz zgadzał się z serwerem.
  useEffect(() => {
    setPainting(PAINTINGS[new Date().getDate() % PAINTINGS.length]!);
  }, []);

  return (
    <section className="slip gate-sample">
      <div className="gate-picture">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {painting && <img src={painting.src} alt={painting.alt} />}
      </div>
      <h2 className="section-title">Kto to namalował?</h2>
      <div aria-live="polite">
        {shown && painting && <p className="gate-answer">{painting.answer}</p>}
      </div>
      {!shown && (
        <button type="button" className="cover" onClick={() => setShown(true)}>
          Odkryj
        </button>
      )}
    </section>
  );
}
