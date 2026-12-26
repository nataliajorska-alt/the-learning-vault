import Link from "next/link";
import { PageMessage } from "@/components/ui/PageMessage";
import { PRINTS } from "@/lib/prints";

export default function NotFound() {
  return (
    <PageMessage
      title="Ta kartka odfrunęła"
      print={PRINTS.avia}
      actions={
        <>
          <Link href="/" className="btn-primary">
            Wróć na Dziś
          </Link>
          <Link href="/vaults" className="btn-paper">
            Przejdź do sekcji
          </Link>
        </>
      }
    >
      Pod tym adresem nic nie ma. Strona mogła zostać usunięta albo w adres wkradła się
      literówka.
    </PageMessage>
  );
}
