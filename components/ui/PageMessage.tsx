import type { ReactNode, Ref } from "react";
import { PrintPlate } from "@/components/ui/Print";
import { wholePlate, type Print } from "@/lib/prints";
import { tidy } from "@/lib/typography";

/** Komunikat na całą stronę: otwarta księga, z jednej strony słowa, z drugiej rycina. */
export function PageMessage({
  title,
  titleRef,
  print,
  cover = "",
  actions,
  code,
  children,
}: {
  title: string;
  /** dla ekranów, które po zmianie oddają fokus tytułowi */
  titleRef?: Ref<HTMLHeadingElement>;
  print: Print;
  /** kolor oprawy, zwykle z grzbietu sekcji */
  cover?: string;
  actions: ReactNode;
  code?: string;
  children: string;
}) {
  return (
    <section className={`tome page-message ${cover}`}>
      <div className="tome-spread">
        <div className="tome-page page-message-text">
          <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
            {tidy(title)}
          </h1>
          <p>{tidy(children)}</p>
          <div className="page-message-actions">{actions}</div>
          {code && <p className="page-message-code">Kod błędu: {code}</p>}
        </div>
        <div className="tome-page">
          <PrintPlate plate={wholePlate(print)} />
        </div>
      </div>
    </section>
  );
}
