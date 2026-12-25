import { Suspense } from "react";
import { SessionRoute } from "./SessionRoute";

// Strona jest statyczna, a parametry czyta przeglądarka. Dzięki temu jeden
// zapisany w pamięci telefonu dokument otwiera każdą sesję, także bez internetu.
export function generateStaticParams() {
  return [{ id: "new" }];
}

export default function SessionPage() {
  return (
    <Suspense>
      <SessionRoute />
    </Suspense>
  );
}
