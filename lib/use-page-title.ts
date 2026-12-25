"use client";

import { useEffect } from "react";

const APP = "The Learning Vault";

/** Tytuł karty przeglądarki. Cała aplikacja żyje za logowaniem i rysuje się
 *  w przeglądarce, więc serwerowe metadane znałyby tylko nazwę aplikacji. */
export function usePageTitle(title: string | null | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} · ${APP}` : APP;
  }, [title]);
}
