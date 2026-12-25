"use client";

import "./shell.css";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LibraryProvider } from "@/lib/library-context";
import { isFocusRoute } from "@/lib/nav";
import { usePageTop } from "@/lib/use-page-top";
import { AuthGate } from "./AuthGate";
import { TopNav } from "./TopNav";
import { BottomNav } from "./BottomNav";
import { OfflineIndicator } from "./OfflineIndicator";
import { CommandPalette } from "./CommandPalette";
import { LibraryNotice } from "./LibraryNotice";
import { OfflinePack } from "./OfflinePack";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const focus = isFocusRoute(pathname);
  usePageTop(pathname);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("Service worker nie wystartował", err);
    });
  }, []);

  return (
    <AuthGate>
      <LibraryProvider>
        <a href="#main" className="skip-link">
          Przejdź do treści
        </a>
        {focus ? (
          children
        ) : (
          <>
            <TopNav />
            <main id="main" tabIndex={-1} className="shell-main">
              <LibraryNotice />
              {children}
            </main>
            <OfflineIndicator />
            <BottomNav />
          </>
        )}
        <CommandPalette />
        <OfflinePack />
      </LibraryProvider>
    </AuthGate>
  );
}
