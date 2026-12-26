"use client";

import "./print.css";

import { useState, type CSSProperties, type ReactNode } from "react";
import { ZoomTrigger } from "@/components/ui/Lightbox";
import { printCaption, printSrc, wholePlate, type Plate, type Print } from "@/lib/prints";

/** Rycina odbita na papierze: ślad płyty, druk i podpis. Bez internetu zamiast
 *  zbliżenia pokazuje całą planszę, a gdy i jej nie ma, to, co dostanie w zamian. */
export function PrintPlate({
  plate,
  focus,
  fallback = null,
}: {
  plate: Plate;
  /** punkt kadru, który ma zostać, gdy rycina jest przycięta do pasa */
  focus?: string;
  fallback?: ReactNode;
}) {
  const { print } = plate;
  const [missing, setMissing] = useState<readonly string[]>([]);
  // Pas ma własny kadr, a cała plansza przycięta w tym samym miejscu gubi głowy.
  const frames = focus ? [plate.frame] : [plate.frame, print.frames[0]!];
  const frame = frames.find((f) => !missing.includes(f.file));

  if (!frame) return <>{fallback}</>;
  const whole = wholePlate(print);
  return (
    <figure
      className={`print ${focus ? "is-strip" : ""}`}
      style={{ "--ratio": frame.w / frame.h } as CSSProperties}
    >
      <ZoomTrigger
        src={printSrc(whole.frame)}
        caption={printCaption(whole)}
        label={`Powiększ rycinę: ${frame.alt}`}
        alt={whole.frame.alt}
        print
      >
        <span className="print-mark">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={frame.file}
            src={printSrc(frame)}
            width={frame.w}
            height={frame.h}
            alt={frame.alt}
            style={{ objectPosition: focus }}
            loading={focus ? "lazy" : undefined}
            decoding="sync"
            onError={() => setMissing((m) => [...m, frame.file])}
          />
        </span>
      </ZoomTrigger>
      <figcaption>{printCaption({ print, frame })}</figcaption>
    </figure>
  );
}

/** Pas z ryciny: szeroki kadr z tym samym podpisem i powiększeniem co cała plansza. */
export function PrintStrip({ print }: { print: Print }) {
  return (
    <PrintPlate
      plate={{ print, frame: print.frames[print.band.frame]! }}
      focus={print.band.focus}
    />
  );
}

/** Finalik: rycina na końcu strony, tylko tam, gdzie zostało na nią miejsce. */
export function Tailpiece({ plate, fallback }: { plate: Plate; fallback?: ReactNode }) {
  return (
    <div className="tailpiece">
      <PrintPlate plate={plate} fallback={fallback} />
    </div>
  );
}
