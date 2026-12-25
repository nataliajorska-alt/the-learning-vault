"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const read = () => setOnline(navigator.onLine);
    read();
    window.addEventListener("online", read);
    window.addEventListener("offline", read);
    return () => {
      window.removeEventListener("online", read);
      window.removeEventListener("offline", read);
    };
  }, []);
  return online;
}

export function OfflineIndicator() {
  const online = useOnline();
  return (
    <div role="status" aria-live="polite">
      {!online && (
        <p className="offline-note">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden />
          Bez internetu. Zmiany zapisują się tutaj i wyślą się same.
        </p>
      )}
    </div>
  );
}
