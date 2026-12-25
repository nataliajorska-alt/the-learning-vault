import Link from "next/link";

export default function NotFound() {
  return (
    <section className="page-message">
      <h1>Karta wypadła z szuflady</h1>
      <p>Pod tym adresem nic nie ma. Mogło zostać usunięte albo wkradła się literówka.</p>
      <div className="page-message-actions">
        <Link href="/" className="btn-primary">
          Wróć na Dziś
        </Link>
        <Link href="/vaults" className="btn-ghost">
          Przejdź do sekcji
        </Link>
      </div>
    </section>
  );
}
