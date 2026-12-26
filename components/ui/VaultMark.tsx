import { useId } from "react";

/** Obrys dziurki od klucza: ten sam na ikonie, w nagłówku i odciśnięty w laku. */
export const KEYHOLE =
  "M19.7 61.8A30.7 30.7 0 1 1 52.3 61.8Q57.4 79.2 64.6 90.9Q66.5 95.2 62.1 95.7Q36 98.9 9.9 95.7Q5.5 95.2 7.4 90.9Q14.6 79.2 19.7 61.8Z";

const BOOKS = [
  { x: 5, w: 11, top: 37, hide: "#d9a441" },
  { x: 16, w: 11.7, top: 24.5, hide: "#35679f", label: "#ecdaa8" },
  { x: 27.7, w: 12.4, top: 18.6, hide: "#c94c33", label: "#5d150c" },
  { x: 42, w: 11.2, top: 25, hide: "#3f8758", label: "#ecdaa8", lean: 8.5 },
];

/** Znak aplikacji: biblioteka widziana przez dziurkę od klucza. Stoi obok nazwy,
 *  więc czytnik ekranu go pomija. Wysokość ustala klasa. */
export function VaultMark({ className }: { className: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const brass = `url(#${id}-brass)`;
  const band = (x: number, w: number, y: number) => `M${x} ${y}h${w}v1.2h-${w}z`;

  return (
    <svg viewBox="2 2 68 98" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3cf" />
          <stop offset=".2" stopColor="#eecb82" />
          <stop offset=".5" stopColor="#b4823a" />
          <stop offset=".7" stopColor="#ecc880" />
          <stop offset="1" stopColor="#8a6126" />
        </linearGradient>
        <linearGradient id={`${id}-lamp`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6d8" />
          <stop offset=".3" stopColor="#ffdc92" />
          <stop offset=".62" stopColor="#f0a146" />
          <stop offset="1" stopColor="#6e300f" />
        </linearGradient>
        <linearGradient id={`${id}-round`}>
          <stop offset="0" stopOpacity=".6" />
          <stop offset=".14" stopOpacity=".1" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".34" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".03" />
          <stop offset="1" stopOpacity=".6" />
        </linearGradient>
        <linearGradient id={`${id}-dusk`} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".45" stopColor="#1a0702" stopOpacity="0" />
          <stop offset="1" stopColor="#1a0702" stopOpacity=".6" />
        </linearGradient>
        <clipPath id={`${id}-hole`}>
          <path d={KEYHOLE} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${id}-hole)`}>
        <path fill={`url(#${id}-lamp)`} d="M0 0h72v100H0z" />
        {BOOKS.map(({ x, w, top, hide, label, lean }) => {
          const spine = { x, y: top, width: w, height: 100 - top, rx: 1 };
          return (
            <g key={x} transform={lean ? `rotate(${lean} ${x} 100)` : undefined}>
              <rect {...spine} fill={hide} />
              <path
                fill="#ffe09a"
                d={[top + 3, top + 5.4, 73, 91].map((y) => band(x, w, y)).join("")}
              />
              {label && <path fill={label} d={`M${x} ${top + 11}h${w}v9h-${w}z`} />}
              <rect {...spine} fill={`url(#${id}-round)`} />
            </g>
          );
        })}
        <path fill={`url(#${id}-dusk)`} d="M0 0h72v100H0z" />
        <path d={KEYHOLE} fill="none" stroke="#2a1003" strokeWidth="8.4" />
      </g>
      <g fill="none">
        <path d={KEYHOLE} stroke={brass} strokeWidth="5.2" />
        <path d={KEYHOLE} stroke="#7d5520" strokeOpacity=".55" strokeWidth="2.6" />
        <path d={KEYHOLE} stroke={brass} strokeWidth="1.6" />
      </g>
    </svg>
  );
}
