"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

/** Klikalna reprodukcja: otwiera obraz w dużym oknie. Fokus, Escape i powrót do
 *  miejsca na stronie daje przeglądarka, bo to zwykłe okno dialogowe. */
export function ZoomTrigger({
  src,
  caption,
  label,
  alt,
  print = false,
  children,
}: {
  src: string;
  caption?: string;
  /** nazwa przycisku, gdy sam podpis nie mówi, co widać */
  label?: string;
  /** opis powiększonego obrazu */
  alt?: string;
  /** rycina to sam atrament, więc w powiększeniu potrzebuje kartki pod spodem */
  print?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={label ?? (caption ? `Powiększ: ${caption}` : "Powiększ ilustrację")}
        onClick={() => setOpen(true)}
        className="block w-full cursor-zoom-in"
      >
        {children}
      </button>
      {open && (
        <Lightbox
          src={src}
          caption={caption}
          alt={alt}
          print={print}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Lightbox({
  src,
  caption,
  alt,
  print,
  onClose,
}: {
  src: string;
  caption?: string;
  alt?: string;
  print: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    // Zamknięcie przed odmontowaniem oddaje fokus przyciskowi, który otworzył okno.
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={`lightbox ${print ? "is-print" : ""}`}
      aria-label={caption ?? "Powiększona ilustracja"}
      onClose={() => {
        // Zdarzenie przychodzi z opóźnieniem, czasem gdy okno jest już znów otwarte.
        if (!dialog.current?.open) onClose();
      }}
      onClick={(e) => {
        // Zawężone do okna, bo sama strona też trzyma ten obraz w <figure>.
        const onArtwork = (e.target as Element).closest(".lightbox img, .lightbox figcaption");
        if (!onArtwork) dialog.current?.close();
      }}
    >
      <button
        type="button"
        className="lightbox-close"
        aria-label="Zamknij podgląd"
        onClick={() => dialog.current?.close()}
      >
        <X className="w-5 h-5" aria-hidden />
      </button>
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt ?? caption ?? "Ilustracja"} />
        {caption && <figcaption>{caption}</figcaption>}
      </figure>
    </dialog>
  );
}
