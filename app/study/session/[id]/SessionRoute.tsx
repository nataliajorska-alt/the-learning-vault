"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { parseSessionParams } from "@/lib/session-persistence";
import { SessionRunner } from "./SessionRunner";

export function SessionRoute() {
  const search = useSearchParams();
  const params = useMemo(() => parseSessionParams(search), [search]);
  return <SessionRunner params={params} />;
}
