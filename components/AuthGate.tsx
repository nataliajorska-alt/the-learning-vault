"use client";

import "./gate.css";

import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { SignInScreen } from "./SignInScreen";

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <p className="gate-wait" role="status">
        Otwieram bibliotekę…
      </p>
    );
  }
  return user ? <>{children}</> : <SignInScreen />;
}
